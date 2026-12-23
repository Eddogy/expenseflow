import { execFileSync, spawn, type ChildProcess } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { request } from 'node:https';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// Paleidžia laikiną SQL Server konteinerį ir API testams, o po testų viską sustabdo ir išvalo.

const CONTAINER = 'expenseflow-e2e-db';
const DB_PORT = 14333; // ne 1433, kad nesikirstų su vietiniu SQL Server
const API_HTTPS = 'https://localhost:7080'; // čia Vite persiunčia API užklausas

const children: ChildProcess[] = [];

function log(message: string): void {
  process.stdout.write(`[e2e] ${message}\n`);
}

function docker(...args: string[]): string {
  return execFileSync('docker', args, { encoding: 'utf8' });
}

/** Sustabdo procesą kartu su vaikiniais (dotnet run paleidžia dar vieną procesą). */
function killTree(child: ChildProcess): void {
  if (child.pid === undefined) return;
  try {
    if (process.platform === 'win32') execFileSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
    else process.kill(-child.pid, 'SIGKILL'); // minus: the whole group that "detached" created
  } catch {
    // procesas jau baigėsi
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Ar API veikia. Kūrimo sertifikatas pasirašytas paties kompiuterio, todėl netikrinamas. */
function apiIsHealthy(): Promise<boolean> {
  return new Promise((resolve) => {
    const req = request(`${API_HTTPS}/api/v1/health`, { rejectUnauthorized: false }, (res) => {
      res.resume();
      resolve(res.statusCode === 200);
    });
    req.on('error', () => resolve(false));
    req.setTimeout(2000, () => req.destroy());
    req.end();
  });
}

async function waitUntil(what: string, check: () => boolean | Promise<boolean>, seconds: number): Promise<void> {
  for (let i = 0; i < seconds; i++) {
    if (await check()) return;
    await sleep(1000);
  }
  throw new Error(`Nesulaukta: ${what} (${seconds} s)`);
}

export default async function globalSetup(): Promise<() => void> {
  if (await apiIsHealthy()) {
    throw new Error('Prievade 7080 jau veikia API. Sustabdykite jį ir paleiskite testus iš naujo (testai turi savo laikiną API).');
  }

  // Slaptažodžiai atsitiktiniai ir niekur neįrašomi.
  const sqlPassword = `Aa1!${randomBytes(12).toString('hex')}`;
  const demoPassword = `Aa1!${randomBytes(8).toString('hex')}`;
  const receipts = mkdtempSync(join(tmpdir(), 'expenseflow-e2e-'));

  const cleanup = (): void => {
    for (const child of children) killTree(child);
    try {
      docker('rm', '-f', CONTAINER);
    } catch {
      // konteinerio gali ir nebūti
    }
    rmSync(receipts, { recursive: true, force: true });
  };
  process.on('exit', cleanup); // išvaloma ir nutrūkus anksčiau

  try {
    docker('rm', '-f', CONTAINER); // likutis nuo ankstesnio nutrūkusio paleidimo
  } catch {
    // nebuvo
  }
  log('Paleidžiama laikina SQL Server dėžė…');
  docker(
    'run', '-d', '--name', CONTAINER,
    '-e', 'ACCEPT_EULA=Y', '-e', `MSSQL_SA_PASSWORD=${sqlPassword}`, '-e', 'MSSQL_MEMORY_LIMIT_MB=2048',
    '-p', `127.0.0.1:${DB_PORT}:1433`,
    'mcr.microsoft.com/mssql/server:2025-latest',
  );
  await waitUntil('SQL Server paruoštas', () => docker('logs', '--tail', '60', CONTAINER).includes('ready for client connections'), 120);

  log('Paleidžiamas API (migracijos ir testiniai duomenys įkeliami patys)…');
  const api = spawn('dotnet', ['run', '--project', '../src/ExpenseFlow.Api', '--no-launch-profile'], {
    cwd: process.cwd(),
    detached: process.platform !== 'win32',
    stdio: 'ignore',
    env: {
      ...process.env,
      ASPNETCORE_ENVIRONMENT: 'Development', // įjungia Swagger, Scalar ir testinius duomenis
      ASPNETCORE_URLS: `${API_HTTPS};http://localhost:5080`,
      ConnectionStrings__DefaultConnection: `Server=127.0.0.1,${DB_PORT};Database=ExpenseFlowE2E;User Id=sa;Password=${sqlPassword};TrustServerCertificate=True`,
      Seed__DemoPassword: demoPassword,
      Storage__ReceiptsPath: receipts,
      RateLimiting__LoginPermitLimit: '1000', // visi testų prisijungimai ateina iš to paties adreso
    },
  });
  children.push(api);
  await waitUntil('API paruoštas', apiIsHealthy, 180);

  // Testų procesai paveldi šį kintamąjį.
  process.env.E2E_PASSWORD = demoPassword;
  log('Aplinka paruošta.');
  return cleanup;
}

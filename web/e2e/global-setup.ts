import { execFileSync, spawn, type ChildProcess } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { request } from 'node:https';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { API, API_HTTP_PORT, API_PORT, BANK, BANK_PORT, CONTAINER, DB_PORT, WEB } from './ports.ts';

// Starts a temporary SQL Server container, the test bank and the API for the tests, then stops and removes everything.

const children: ChildProcess[] = [];

function log(message: string): void {
  process.stdout.write(`[e2e] ${message}\n`);
}

function docker(...args: string[]): string {
  return execFileSync('docker', args, { encoding: 'utf8' });
}

/** Stops the process with its children (dotnet run starts one more process). */
function killTree(child: ChildProcess): void {
  if (child.pid === undefined) return;
  try {
    if (process.platform === 'win32') execFileSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
    else process.kill(-child.pid, 'SIGKILL'); // minus: the whole group that "detached" created
  } catch {
    // the process has already ended
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Is the API up? The development certificate is signed by the computer itself, so it is not checked. */
function apiIsHealthy(): Promise<boolean> {
  return new Promise((resolve) => {
    const req = request(`${API}/api/v1/health`, { rejectUnauthorized: false }, (res) => {
      res.resume();
      resolve(res.statusCode === 200);
    });
    req.on('error', () => resolve(false));
    req.setTimeout(2000, () => req.destroy());
    req.end();
  });
}

async function bankIsHealthy(): Promise<boolean> {
  try {
    return (await fetch(`${BANK}/health`, { signal: AbortSignal.timeout(2000) })).ok;
  } catch {
    return false;
  }
}

/** Starts one of our servers from its source. */
function startProject(name: string, settings: Record<string, string>): void {
  const built = process.env.E2E_BUILT ? ['--no-build'] : [];
  children.push(
    spawn('dotnet', ['run', '--project', `../src/${name}`, '--no-launch-profile', ...built], {
      cwd: process.cwd(),
      detached: process.platform !== 'win32',
      stdio: 'ignore',
      env: { ...process.env, ...settings },
    }),
  );
}

async function waitUntil(what: string, check: () => boolean | Promise<boolean>, seconds: number): Promise<void> {
  for (let i = 0; i < seconds; i++) {
    if (await check()) return;
    await sleep(1000);
  }
  throw new Error(`Waited too long: ${what} (${seconds} s)`);
}

export default async function globalSetup(): Promise<() => void> {
  if (await apiIsHealthy()) {
    throw new Error(`An API is already running on port ${API_PORT}. Stop it and run the tests again: they start their own.`);
  }

  if (await bankIsHealthy()) {
    throw new Error(`A test bank is already running on port ${BANK_PORT}. Stop it and run the tests again: they start their own.`);
  }

  // Random passwords, written nowhere.
  const sqlPassword = `Aa1!${randomBytes(12).toString('hex')}`;
  const demoPassword = `Aa1!${randomBytes(8).toString('hex')}`;
  const bankKey = randomBytes(24).toString('hex');
  const receipts = mkdtempSync(join(tmpdir(), 'expenseflow-e2e-'));

  const cleanup = (): void => {
    for (const child of children) killTree(child);
    try {
      docker('rm', '-f', CONTAINER);
    } catch {
      // there may be no container
    }
    rmSync(receipts, { recursive: true, force: true });
  };
  process.on('exit', cleanup); // also when interrupted

  try {
    docker('rm', '-f', CONTAINER); // left from an interrupted run
  } catch {
    // there was none
  }
  log('Starting a temporary SQL Server…');
  docker(
    'run', '-d', '--name', CONTAINER,
    '-e', 'ACCEPT_EULA=Y', '-e', `MSSQL_SA_PASSWORD=${sqlPassword}`, '-e', 'MSSQL_MEMORY_LIMIT_MB=2048',
    '-p', `127.0.0.1:${DB_PORT}:1433`,
    'mcr.microsoft.com/mssql/server:2025-latest',
  );
  try {
    // The whole log: many lines follow the one we wait for, so its end would not be enough
    await waitUntil('SQL Server is ready', () => docker('logs', CONTAINER).includes('ready for client connections'), 120);
  } catch (error) {
    log(`The last lines of SQL Server:\n${docker('logs', '--tail', '15', CONTAINER)}`);
    throw error;
  }

  log('Starting the test bank…');
  startProject('ExpenseFlow.TestBank', { ASPNETCORE_URLS: BANK, Bank__ApiKey: bankKey, Bank__PublicUrl: BANK });
  await waitUntil('the test bank is ready', bankIsHealthy, 120);

  log('Starting the API (it applies the migrations and the demo data itself)…');
  startProject('ExpenseFlow.Api', {
    ASPNETCORE_ENVIRONMENT: 'Development', // turns on Swagger, Scalar and the demo data
    ASPNETCORE_URLS: `${API};http://localhost:${API_HTTP_PORT}`,
    ConnectionStrings__DefaultConnection: `Server=127.0.0.1,${DB_PORT};Database=ExpenseFlowE2E;User Id=sa;Password=${sqlPassword};TrustServerCertificate=True`,
    Seed__DemoPassword: demoPassword,
    Storage__ReceiptsPath: receipts,
    RateLimiting__LoginPermitLimit: '1000', // all sign-ins of the tests come from one address
    VatRegistry__Url: '', // the companies of the demo are answered without the internet
    Bank__BaseUrl: BANK,
    Bank__ApiKey: bankKey,
    Bank__ReturnUrl: `${WEB}/payments/orders`,
  });
  await waitUntil('the API is ready', apiIsHealthy, 180);

  // The test processes inherit this variable.
  process.env.E2E_PASSWORD = demoPassword;
  log('Everything is ready.');
  return cleanup;
}

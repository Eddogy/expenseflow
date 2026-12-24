import { execFileSync, type ChildProcess } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ACCOUNTS, ACCOUNTS_PORT, API, API_HTTP_PORT, API_PORT, BANK, BANK_PORT, CONTAINER, DB_PORT, WEB } from './ports.ts';
import { apiIsHealthy, killTree, log, siteIsHealthy, startProject, waitUntil } from './servers.ts';

// Starts a temporary SQL Server container, the test bank, the test accounts and the API for the tests, then stops and removes everything.

const children: ChildProcess[] = [];

function docker(...args: string[]): string {
  return execFileSync('docker', args, { encoding: 'utf8' });
}

const bankIsHealthy = () => siteIsHealthy(`${BANK}/health`);
const accountsAreHealthy = () => siteIsHealthy(`${ACCOUNTS}/health`);

export default async function globalSetup(): Promise<() => void> {
  if (await apiIsHealthy(API)) {
    throw new Error(`An API is already running on port ${API_PORT}. Stop it and run the tests again: they start their own.`);
  }

  if (await bankIsHealthy()) {
    throw new Error(`A test bank is already running on port ${BANK_PORT}. Stop it and run the tests again: they start their own.`);
  }

  if (await accountsAreHealthy()) {
    throw new Error(`Test accounts are already running on port ${ACCOUNTS_PORT}. Stop them and run the tests again: they start their own.`);
  }

  // Random passwords, written nowhere.
  const sqlPassword = `Aa1!${randomBytes(12).toString('hex')}`;
  const demoPassword = `Aa1!${randomBytes(8).toString('hex')}`;
  const bankKey = randomBytes(24).toString('hex');
  const accountsKey = randomBytes(24).toString('hex');
  const receipts = mkdtempSync(join(tmpdir(), 'expenseflow-e2e-'));
  // Every API of the tests gets it, also the one a test starts by itself: a computer that has only cloned the project has no key yet
  process.env.Jwt__Key = randomBytes(48).toString('base64');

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
  children.push(startProject('ExpenseFlow.TestBank', { ASPNETCORE_URLS: BANK, Bank__ApiKey: bankKey, Bank__PublicUrl: BANK }));
  await waitUntil('the test bank is ready', bankIsHealthy, 120);

  log('Starting the test accounts…');
  children.push(startProject('ExpenseFlow.TestIdentity', {
    ASPNETCORE_URLS: ACCOUNTS,
    Identity__PublicUrl: ACCOUNTS,
    Identity__ClientSecret: accountsKey,
    Identity__ReturnUrls__0: `${WEB}/api/v1/auth/company/callback`,
  }));
  await waitUntil('the test accounts are ready', accountsAreHealthy, 120);

  log('Starting the API (it applies the migrations and the demo data itself)…');
  const server = `Server=127.0.0.1,${DB_PORT};User Id=sa;Password=${sqlPassword};TrustServerCertificate=True`;
  let printed = '';
  children.push(startProject('ExpenseFlow.Api', {
    ASPNETCORE_ENVIRONMENT: 'Development', // turns on the API description and the demo data
    ASPNETCORE_URLS: `${API};http://localhost:${API_HTTP_PORT}`,
    ConnectionStrings__DefaultConnection: `${server};Database=ExpenseFlowE2E`,
    Seed__DemoPassword: demoPassword,
    Storage__ReceiptsPath: receipts,
    RateLimiting__LoginPermitLimit: '1000', // all sign-ins of the tests come from one address
    VatRegistry__Url: '', // the companies of the demo are answered without the internet
    Bank__BaseUrl: BANK,
    Bank__ApiKey: bankKey,
    Bank__ReturnUrl: `${WEB}/payments/orders`,
    CompanySignIn__Authority: ACCOUNTS,
    CompanySignIn__ClientId: 'expenseflow',
    CompanySignIn__ClientSecret: accountsKey,
    CompanySignIn__Name: 'Microsoft', // what the button says
    CompanySignIn__SiteUrl: WEB,
  }, { onText: (text) => (printed = (printed + text).slice(-4000)) }));
  try {
    await waitUntil('the API is ready', () => apiIsHealthy(API), 180);
  } catch (error) {
    log(`The last lines of the API:\n${printed}`);
    throw error;
  }

  // The test processes inherit these variables.
  process.env.E2E_PASSWORD = demoPassword;
  process.env.E2E_SQL_SERVER = server; // the test of the first start needs an empty database of its own
  log('Everything is ready.');
  return cleanup;
}

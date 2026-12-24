import { execFileSync, spawn, type ChildProcess } from 'node:child_process';
import { request } from 'node:https';

// Starting and stopping our own servers for the tests.

export function log(message: string): void {
  process.stdout.write(`[e2e] ${message}\n`);
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function waitUntil(what: string, check: () => boolean | Promise<boolean>, seconds: number): Promise<void> {
  for (let i = 0; i < seconds; i++) {
    if (await check()) return;
    await sleep(1000);
  }
  throw new Error(`Waited too long: ${what} (${seconds} s)`);
}

interface StartOptions {
  /** Receives what the server prints, also its errors. */
  onText?: (text: string) => void;
  /**
   * The same server is already running, so it is built. A second build could not replace the files it holds open,
   * and one commit during the tests is enough to ask for it: the number of the commit is written into the program.
   */
  alreadyRunning?: boolean;
}

/** Starts one of our servers from its source. */
export function startProject(name: string, settings: Record<string, string>, { onText, alreadyRunning = false }: StartOptions = {}): ChildProcess {
  const built = alreadyRunning || process.env.E2E_BUILT ? ['--no-build'] : [];
  return start('dotnet', ['run', '--project', `../src/${name}`, '--no-launch-profile', ...built], settings, onText);
}

export function start(command: string, args: readonly string[], settings: Record<string, string>, onText?: (text: string) => void): ChildProcess {
  const child = spawn(command, args, {
    cwd: process.cwd(),
    detached: process.platform !== 'win32',
    stdio: ['ignore', onText ? 'pipe' : 'ignore', onText ? 'pipe' : 'ignore'], // why a server did not start is written to the second one
    env: { ...process.env, ...settings },
  });
  for (const stream of [child.stdout, child.stderr]) stream?.on('data', (text) => onText?.(String(text)));
  return child;
}

/** Stops the process with its children (dotnet run starts one more process). */
export function killTree(child: ChildProcess): void {
  if (child.pid === undefined) return;
  try {
    if (process.platform === 'win32') execFileSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
    else process.kill(-child.pid, 'SIGKILL'); // minus: the whole group that "detached" created
  } catch {
    // the process has already ended
  }
}

/** Is the API up? The development certificate is signed by the computer itself, so it is not checked. */
export function apiIsHealthy(api: string): Promise<boolean> {
  return new Promise((resolve) => {
    const req = request(`${api}/api/v1/health`, { rejectUnauthorized: false }, (res) => {
      res.resume();
      resolve(res.statusCode === 200);
    });
    req.on('error', () => resolve(false));
    req.setTimeout(2000, () => req.destroy());
    req.end();
  });
}

export async function siteIsHealthy(url: string): Promise<boolean> {
  try {
    return (await fetch(url, { signal: AbortSignal.timeout(2000) })).ok;
  } catch {
    return false;
  }
}

import { execFileSync, spawn } from 'node:child_process';

// Runs the browser tests in two halves at once: about half the time, but two databases (4 GB of memory).
// CI and a slower computer use "npm run e2e", which does the same one after another.
const PARTS = [
  ['01', '02', '03', '04', '05', '06'],
  ['07', '08', '09'],
];

// One build for both: two "dotnet run" at once would write the same files
execFileSync('dotnet', ['build', '../src/ExpenseFlow.Api', '-v', 'q', '--nologo'], { stdio: 'inherit' });

const codes = await Promise.all(
  PARTS.map((files, slot) => {
    const args = ['node_modules/@playwright/test/cli.js', 'test', ...files.map((n) => `e2e/${n}-`), '--output', `test-results/part-${slot + 1}`];
    const run = spawn(process.execPath, args, { env: { ...process.env, E2E_SLOT: String(slot), E2E_BUILT: '1' } });
    for (const stream of [run.stdout, run.stderr]) stream.on('data', (text) => process.stdout.write(String(text).replace(/^(?=.)/gm, `${slot + 1}| `)));
    return new Promise((resolve) => run.on('exit', (code) => resolve(code ?? 1)));
  }),
);
process.exit(Math.max(...codes));

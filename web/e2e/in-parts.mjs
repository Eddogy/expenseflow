import { execFileSync, spawn } from 'node:child_process';

// Runs the browser tests in three parts at once: about a third of the time, but three databases (6 GB of memory).
// CI and a slower computer use "npm run e2e", which does the same one after another.
const PARTS = [
  ['01', '02', '03', '04', '05', '12'],
  ['06', '07', '10', '13'],
  ['08', '09', '11', '14'],
];

// One build for all: two "dotnet run" at once would write the same files
for (const project of ['ExpenseFlow.Api', 'ExpenseFlow.TestBank']) {
  execFileSync('dotnet', ['build', `../src/${project}`, '-v', 'q', '--nologo'], { stdio: 'inherit' });
}

const codes = await Promise.all(
  PARTS.map((files, slot) => {
    const args = ['node_modules/@playwright/test/cli.js', 'test', ...files.map((n) => `e2e/${n}-`), '--output', `test-results/part-${slot + 1}`];
    const run = spawn(process.execPath, args, { env: { ...process.env, E2E_SLOT: String(slot), E2E_BUILT: '1' } });
    for (const stream of [run.stdout, run.stderr]) stream.on('data', (text) => process.stdout.write(String(text).replace(/^(?=.)/gm, `${slot + 1}| `)));
    return new Promise((resolve) => run.on('exit', (code) => resolve(code ?? 1)));
  }),
);
process.exit(Math.max(...codes));

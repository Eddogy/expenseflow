import { execFileSync, spawn } from 'node:child_process';
import { readdirSync } from 'node:fs';

// Runs the browser tests in three parts at once: about a third of the time, but three databases (6 GB of memory).
// CI and a slower computer use "npm run e2e", which does the same one after another.
const PARTS = [
  ['02', '07', '16', '18'],
  ['01', '08', '10'],
  ['03', '04', '05', '06', '09', '11', '12', '13', '14', '15', '17'],
];

// A new file that is in no part would never run, and nobody would notice
const forgotten = readdirSync('e2e').filter((file) => file.endsWith('.spec.ts') && !PARTS.flat().includes(file.slice(0, 2)));
if (forgotten.length > 0) throw new Error(`Add to a part in e2e/in-parts.mjs: ${forgotten.join(', ')}`);

// One build for all: two "dotnet run" at once would write the same files
for (const project of ['ExpenseFlow.Api', 'ExpenseFlow.TestBank', 'ExpenseFlow.TestIdentity']) {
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

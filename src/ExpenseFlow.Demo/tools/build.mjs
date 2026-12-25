// Puts the demonstration together: a folder of plain files that works anywhere, for example on GitHub Pages.
//   cd web && npm run build:demo        (DEMO_BASE=/expenseflow/ – the folder of the address it will live in)
import { spawnSync } from 'node:child_process';
import { copyFileSync, cpSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../..', import.meta.url));
const web = join(root, 'web');
const out = join(web, 'dist-demo');
const published = join(root, 'src/ExpenseFlow.Demo/bin/demo');

function run(program, args, folder = root) {
  const { status } = spawnSync(program, args, { cwd: folder, stdio: 'inherit' });
  if (status !== 0) throw new Error(`${program} ${args.join(' ')} failed`);
}

// 1. The website; Vite empties the folder first
run(process.execPath, [join(web, 'node_modules/vite/bin/vite.js'), 'build', '--mode', 'demo'], web);

// 2. The server, compiled for a browser. Its file names change with their content, so the old ones must go
rmSync(published, { recursive: true, force: true });
run('dotnet', ['publish', 'src/ExpenseFlow.Demo', '-c', 'Release', '-o', published, '--nologo', '-v', 'q']);
const server = join(out, '_framework');
cpSync(join(published, 'wwwroot/_framework'), server, { recursive: true, filter: (file) => !/\.(br|gz)$/.test(file) }); // the hosting packs files itself

// 3. The receipts, with dates counted from today
run('dotnet', ['run', '--file', 'src/ExpenseFlow.Demo/tools/make-samples.cs', '--', join(out, 'samples')]);

// 4. The styles of the bank; its pages are made by the server
cpSync(join(root, 'src/ExpenseFlow.TestBank/wwwroot'), join(out, 'bank'), { recursive: true });

// 5. The picture in the preview of a link
copyFileSync(join(root, 'docs/screenshots/v3/share.jpg'), join(out, 'share.jpg'));

// 6. An address like /expenses/5 is not a file, and GitHub Pages then shows 404.html. It also skips folders with "_" without .nojekyll
copyFileSync(join(out, 'index.html'), join(out, '404.html'));
writeFileSync(join(out, '.nojekyll'), '');

const files = readdirSync(out, { recursive: true, withFileTypes: true }).filter((file) => file.isFile());
const size = files.reduce((sum, file) => sum + statSync(join(file.parentPath, file.name)).size, 0);
console.log(`\n${files.length} files, ${(size / 1e6).toFixed(1)} MB in ${out}`);

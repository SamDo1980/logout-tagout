// The site loads its pictures from GitHub, so the files live outside the project, in ../lockout-tagout-images.
// Git is told to keep them in the repository (skip-worktree), so committing does not delete them from GitHub.
//   node scripts/pictures.mjs out    move the pictures out of the project
//   node scripts/pictures.mjs back   copy them back (before committing new or changed pictures, then run "out" again)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const store = path.resolve(root, '..', 'lockout-tagout-images');
const isPicture = file => /\.(png|jpe?g|webp|svg|ico)$/i.test(file);
const FOLDERS = ['src/assets', 'assets'];
const KEEP = 'assets/ico/'; // manifest.json and browserconfig.xml read these icons from the project

const list = base => FOLDERS.flatMap(folder => !fs.existsSync(path.join(base, folder)) ? [] :
  fs.readdirSync(path.join(base, folder), { recursive: true })
    .map(name => `${folder}/${name.replaceAll(path.sep, '/')}`)
    .filter(file => isPicture(file) && !file.startsWith(KEEP)));

const git = (args, input) => execFileSync('git', args, { cwd: root, input, encoding: 'utf8', maxBuffer: 1 << 26 });
const mark = (flag, files) => {
  const tracked = new Set(git(['ls-files', '-z']).split('\0'));
  const known = files.filter(file => tracked.has(file));
  if (known.length) git(['update-index', flag, '-z', '--stdin'], known.join('\0') + '\0');
};

const command = process.argv[2];
if (command === 'out') {
  const files = list(root);
  const changed = new Set(git(['status', '--porcelain', '-z', '-uall']).split('\0').map(line => line.slice(3)));
  const unpublished = files.filter(file => changed.has(file));
  for (const file of files) {
    const to = path.join(store, file);
    fs.mkdirSync(path.dirname(to), { recursive: true });
    fs.renameSync(path.join(root, file), to);
  }
  mark('--skip-worktree', files);
  console.log(`${files.length} pictures moved to ${store}`);
  if (unpublished.length) console.log(`NOT on GitHub yet (${unpublished.length}), they will not show on the site:\n  ${unpublished.join('\n  ')}`);
} else if (command === 'back') {
  const files = list(store);
  for (const file of files) {
    const to = path.join(root, file);
    fs.mkdirSync(path.dirname(to), { recursive: true });
    fs.copyFileSync(path.join(store, file), to);
  }
  mark('--no-skip-worktree', files);
  console.log(`${files.length} pictures copied back into the project`);
} else {
  throw new Error('Use: node scripts/pictures.mjs out | back');
}

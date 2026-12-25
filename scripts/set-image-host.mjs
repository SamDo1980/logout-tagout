// Where the site loads its pictures from. One command moves every picture link:
//   node scripts/set-image-host.mjs https://raw.githubusercontent.com/<account>/<repo>/main/
//   node scripts/set-image-host.mjs --local
// The host must hold the same folders as this project (assets/ and src/assets/).
// Fonts and the catalogue PDFs always stay with the site.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const settingFile = path.join(root, 'data-source/image-host.json');
const arg = process.argv[2];
if (!arg || (arg !== '--local' && !/^https:\/\/\S+$/.test(arg))) throw new Error('Give an https:// address or --local');
const next = arg === '--local' ? '' : arg.replace(/\/*$/, '/');
if (!next && !fs.existsSync(path.join(root, 'src/assets/products/loto/hero.webp'))) throw new Error('Pictures are outside the project. Run: node scripts/pictures.mjs back');
const prev = fs.existsSync(settingFile) ? JSON.parse(fs.readFileSync(settingFile, 'utf8')).base : '';

const edit = (file, change) => {
  const full = path.join(root, file);
  const before = fs.readFileSync(full, 'utf8');
  const after = change(before);
  if (after !== before) { fs.writeFileSync(full, after); console.log('updated', file); }
};
const image = String.raw`(?=[^"'()\s]+\.(?:png|jpe?g|webp|svg|ico)["')])`;
// [how the file writes it locally, the folder it points to in the project]
const swap = (text, pairs) => pairs.reduce((out, [local, folder]) => {
  const from = prev ? prev + folder : local;
  return out.replace(new RegExp(from.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + image, 'g'), () => next ? next + folder : local);
}, text);

edit('index.html', text => swap(text, [['./src/assets/', 'src/assets/'], ['./assets/', 'assets/']]));
for (const name of fs.readdirSync(path.join(root, 'src/styles')).filter(f => f.endsWith('.css'))) {
  edit('src/styles/' + name, text => swap(text, [['../assets/', 'src/assets/']]));
}
edit('src/lib/image-host.js', text => text.replace(/IMAGE_HOST = '[^']*'/, `IMAGE_HOST = '${next}'`));
fs.writeFileSync(settingFile, JSON.stringify({ base: next }, null, 2) + '\n');
execFileSync(process.execPath, [path.join(root, 'scripts/build-loto-data.mjs')], { cwd: root, stdio: 'inherit' });
console.log('Pictures now load from', next || 'the project folder');

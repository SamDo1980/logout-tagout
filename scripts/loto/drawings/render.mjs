// Renders each drawing in this folder to a 500 x 500 JPG next to the product pictures.
//   node scripts/loto/drawings/render.mjs <output folder> [file ...]
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath, pathToFileURL } from 'node:url';
const [out, ...names] = process.argv.slice(2);
const dir = path.dirname(fileURLToPath(import.meta.url));
const { chromium } = await import(pathToFileURL('C:/Users/Latitude 5410/Documents/leadpage/IMO-Signs/hyperion-catalogue/node_modules/playwright-core/index.mjs').href);
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe' });
const page = await browser.newPage({ viewport: { width: 500, height: 500 } });
for (const file of (names.length ? names : fs.readdirSync(dir).filter(f => f.endsWith('.svg')))) {
  await page.setContent(`<body style="margin:0">${fs.readFileSync(path.join(dir, file), 'utf8')}</body>`);
  await page.screenshot({ path: path.join(out, file.replace(/\.svg$/, '.jpg')), type: 'jpeg', quality: 90 });
  console.log('drew', file);
}
await browser.close();

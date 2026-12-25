// Excel (Odoo export with weight and size) -> functions/_lib/loto-items.json, read only by the server.
// Matched to the website by Public Reference (= product barcode). Holds internal refs: never move it under src/.
//   node scripts/odoo/build-shipping-data.mjs [file.xlsx]
import fs from 'node:fs';
import { readXlsx, rowsToObjects } from './xlsx-read.mjs';

const file = process.argv[2] || 'data-source/loto-shipping-odoo.xlsx';
const rows = rowsToObjects(readXlsx(file));
const products = JSON.parse(fs.readFileSync('src/data/products.json', 'utf8'));
const byRef = new Map(rows.map(row => [row['Public Reference'], row]));
const items = {}, problems = [];
for (const { barcode } of products) {
  const row = byRef.get(barcode);
  if (!row) { problems.push(`${barcode}: not in the Excel file`); continue; }
  const [kg, l, w, h] = ['Weight', 'Length (cm)', 'Width (cm)', 'Height (cm)'].map(key => Number(row[key]));
  if (!row['Internal Reference'] || !(kg > 0 && l > 0 && w > 0 && h > 0)) { problems.push(`${barcode}: missing internal reference, weight or size`); continue; }
  items[barcode] = { ref: row['Internal Reference'], name: row.Name, kg, cm: [l, w, h] };
}
if (problems.length) { console.error(problems.slice(0, 30).join('\n')); process.exit(1); }
fs.writeFileSync('functions/_lib/loto-items.json', JSON.stringify(items));
console.log(`${Object.keys(items).length} products -> functions/_lib/loto-items.json`);

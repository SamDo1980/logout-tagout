// Odoo import file that updates the 17 existing products whose Public Reference / category move (user list, 12 Oct).
// Fields = product import template (15 columns). ID stays blank (collected from Odoo separately). Internal Reference stays as it is now (the HANDYMAN. prefix comes with the full import).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readXlsx, rowsToObjects } from './xlsx-read.mjs';
import { writeXlsx } from '../catalog/xlsx.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const loto = path.resolve(root, '../LOTO');
const WANT = [   // Internal Reference now -> expected new Public Reference (from the user's list)
  ['GS-LTS-9C', '23.7.4.5.61'], ['GS-LTS 6', '23.7.4.5.62'], ['GS-LTS 6+GLB', '23.7.4.5.63'], ['GS PS-12', '23.7.4.5.64'], ['GS PS-18', '23.7.4.5.65'], ['GS PS-6', '23.7.4.5.66'], ['GS LH-T-A27', '23.7.4.9.52'], ['ELOCK-FA', '23.7.4.2.81'],
  ['65396', '23.7.4.2.82'], ['65397', '23.7.4.2.83'], ['102724', '23.7.4.2.84'], ['50940', '23.7.4.1.15'], ['65392', '23.7.4.2.85'], ['102723', '23.7.4.2.86'], ['66321', '23.7.4.2.87'],
  ['HANDYMAN.65564', '23.7.4.12.84'], ['65564', '23.7.4.12.85'],
];
const book = path.join(loto, 'LOTO_Odoo_Import_v3.xlsx');
const existing = rowsToObjects(readXlsx(book, { sheet: 3 }));            // Existing in Odoo
const moves = rowsToObjects(readXlsx(book, { sheet: 4 }));               // Public Reference moves
const tpl = readXlsx([path.join(loto, 'product import template.xlsx'), path.join(loto, '..', 'product import template.xlsx')].find(f => fs.existsSync(f)))[0];
// IDs, cost and tax of the products that are in the newest Odoo export (Odoo-existing-All-LOTO and LOTO Devices-23.7.4.xlsx); the others are in other categories (32.5.x, 23.9.x) and need an export of those
const EXPORT = path.join(loto, 'Odoo-existing-All-LOTO and LOTO Devices-23.7.4.xlsx');
const odoo = new Map(fs.existsSync(EXPORT) ? rowsToObjects(readXlsx(EXPORT)).filter(r => r['Internal Reference']).map(r => [r['Internal Reference'], r]) : []);
const problems = [], rows = [], change = [], noId = [];
for (const [ref, pub] of WANT) {
  const e = existing.find(r => r['Internal Reference (now)'] === ref), m = moves.find(r => r['Internal Reference (now)'] === ref);
  if (!e) { problems.push(`${ref}: not found in the import file`); continue; }
  if (e['Public Reference'] !== pub) problems.push(`${ref}: import file has ${e['Public Reference']}, your list says ${pub}`);
  const v = {
    'ID': odoo.get(ref)?.ID ?? '', 'Name': e.Name, 'Internal Reference': ref, 'Public Reference': pub, 'Cost': odoo.get(ref)?.Cost ? Number(odoo.get(ref).Cost) : '', 'Sales Price': e['Sales Price'] === '' ? '' : Number(e['Sales Price']),
    'Sales Taxes/External ID': odoo.get(ref)?.['Sales Taxes/ID'] ?? '', 'Producer': e.Producer, 'Origin': e.Origin, 'Description': '', 'eCommerce Description': '', 'Product Category/ID': e['Product Category/ID'],
    'Website URL': '', 'Image': '', 'Is Published': 1,
  };
  if (!v.ID) noId.push(ref);
  rows.push(tpl.map(h => v[h] ?? ''));
  change.push([ref, e.Name, m?.['Public Reference (Odoo now)'] ?? '', pub, m?.['Category now'] ?? e['Category now'], m?.['Category new'] ?? e['Category (import)']]);
}
if (problems.length) { console.log('PROBLEMS\n' + problems.join('\n')); process.exitCode = 1; }
const hi = new Set(rows.map((_, i) => i));
writeXlsx(path.join(loto, 'LOTO_Odoo_Update_Moves.xlsx'), [
  { name: 'Import', headers: tpl, rows, highlight: hi, widths: [34, 80, 26, 20, 12, 14, 26, 14, 12, 24, 24, 44, 30, 12, 12] },
  { name: 'Changes', headers: ['Internal Reference', 'Name', 'Public Reference (Odoo now)', 'Public Reference (new)', 'Category now', 'Category new'], rows: change, widths: [26, 80, 24, 22, 44, 44] },
  { name: 'Notes', headers: ['Item', 'Detail'], rows: [
    ['Purpose', '17 existing products move to the right branch: new Public Reference and category. Nothing else changes.'],
    ['ID column', `Filled from the Odoo export for ${rows.length - noId.length} products. STILL WITHOUT ID (${noId.length}): ${noId.join(', ')}. They are in other categories (32.5.x, 23.9.x), so they are not in the LOTO export. Without an ID Odoo creates a duplicate instead of updating: send an export of those 10 and I will fill the IDs, or import only the rows that have an ID.`],
    ['Cost / tax', 'For the rows with an ID, Cost and Sales Taxes are copied from the Odoo export so that nothing is blanked or changed by the import.'],
    ['Internal Reference', 'Kept as it is now so the rows can be matched. The HANDYMAN. / BRADY. / SPACEAGE. prefix is part of the full import.'],
    ['Names', 'As in Odoo. Eight of them still carry "Brady" or a long all-caps description (65396 to 66321, 65564): rename before they appear on the website.'],
    ['Duplicate', '65564 and HANDYMAN.65564 are the same Brady XL gate valve lockout at two prices; both are moved as they are.'],
    ['Numbers', 'Follow the highest number of each branch in your lists; yellow rows are the products being changed.'],
  ], widths: [24, 140] },
]);
console.log(rows.length, 'rows written', problems.length ? 'WITH PROBLEMS' : 'all numbers match your list');

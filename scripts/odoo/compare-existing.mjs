// Compares the new Odoo export (all LOTO + LOTO Devices, 23.7.4) with the v3 import file and the catalogue data.
// Output: ../LOTO/LOTO_Odoo_Existing_Comparison.xlsx
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readXlsx, rowsToObjects } from './xlsx-read.mjs';
import { writeXlsx } from '../catalog/xlsx.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const loto = path.resolve(root, '../LOTO');
const strip = r => { const { Image, ...rest } = r; return { ...rest, hasImage: Image ? 'yes' : '' }; };
const E = rowsToObjects(readXlsx(path.join(loto, 'Odoo-existing-All-LOTO and LOTO Devices-23.7.4.xlsx'))).map(strip).filter(r => r['Internal Reference'] || r.Name);
const book = path.join(loto, 'LOTO_Odoo_Import_v3.xlsx');
const imp = rowsToObjects(readXlsx(book, { sheet: 1 }));
const notIn = rowsToObjects(readXlsx(book, { sheet: 2 }));
const cross = rowsToObjects(readXlsx(book, { sheet: 5 }));
const cat = JSON.parse(fs.readFileSync(path.resolve(root, '../lockout-tagout-catalogue/build/data-en.json'), 'utf8'));
const catPubs = new Map(); for (const s of cat.sections) for (const b of s.blocks) if (b.rows) for (const r of b.rows) catPubs.set(r.pub, { name: r.name, sec: s.name, group: b.title });
const pubOf = r => r['Public Reference'], refOf = r => r['Internal Reference'];

const impByRef = new Map(imp.map(r => [refOf(r), r])), impByPub = new Map(imp.map(r => [pubOf(r), r]));
const norm = s => String(s ?? '').normalize('NFC').toLowerCase().replace(/[\s‐-―]+/g, '-');
const impByNormRef = new Map(imp.map(r => [norm(refOf(r).replace(/^[A-Za-z]+\./, '')), r]));
const eByRef = new Map(E.map(r => [refOf(r), r])), eByPub = new Map(); for (const r of E) eByPub.set(pubOf(r), [...(eByPub.get(pubOf(r)) ?? []), r]);

const rows = { A: [], B: [], C: [], D: [], F: [], G: [] }, stats = {};
const branch = p => p.split('.').slice(0, -1).join('.');
const inc = (k, n = 1) => stats[k] = (stats[k] ?? 0) + n;

for (const e of E) {
  const ref = refOf(e), pub = pubOf(e), name = e.Name;
  const match = (impByPub.get(pub)?.Name && norm(impByPub.get(pub)['Internal Reference'].replace(/^[A-Za-z]+./, '')) === norm(ref.replace(/^[A-Za-z]+./, '')) ? impByPub.get(pub) : null) ?? (/^brandy./i.test(ref) ? impByPub.get(pub) : null) ?? impByPub.get(pub) ?? impByRef.get(ref) ?? impByRef.get('HANDYMAN.' + ref) ?? impByNormRef.get(norm(ref));
  const inCat = catPubs.has(pub);
  if (!match) {
    // in Odoo, not in the import file: foreign branch products or leftovers
    rows.F.push([ref, name, pub, e.Producer, e['Sales Price'], 'In Odoo, not in the import file']);
    inc('odoo_only');
    continue;
  }
  const diff = [];
  if (pubOf(match) !== pub) diff.push(`Public Reference: Odoo ${pub} / import ${pubOf(match)}`);
  if (refOf(match) !== ref) diff.push(`Internal Reference: Odoo ${ref} / import ${refOf(match)}`);
  if (match.Name !== name) diff.push(`Name: Odoo "${name.slice(0, 60)}" / import "${match.Name.slice(0, 60)}"`);
  if ((match['Product Category/ID'] ?? '') !== (e['Product Category/ID'] ?? '')) diff.push(`Category: Odoo ${e['Product Category/ID']} / import ${match['Product Category/ID']}`);
  if ((match.Producer ?? '') && (e.Producer ?? '') !== match.Producer) diff.push(`Producer: Odoo ${e.Producer} / import ${match.Producer}`);
  if (diff.length) { rows.B.push([ref, pub, e['Sales Price'], diff.join(' | '), inCat ? 'yes' : 'no']); inc('differs'); } else inc('identical');
  rows.A.push([ref, refOf(match), pub, pubOf(match), pub === pubOf(match) ? 'same' : 'DIFFERENT', e['Sales Price'], e.hasImage]);
}
// import rows whose Public Reference collides with a different product in Odoo (the dangerous case)
for (const r of imp) {
  const hit = eByPub.get(pubOf(r));
  if (hit && !hit.some(e => refOf(e) === refOf(r) || refOf(e) === refOf(r).replace(/^[A-Za-z]+\./, '') || norm(refOf(e).replace(/^[A-Za-z]+\./, '')) === norm(refOf(r).replace(/^[A-Za-z]+\./, '')))) {
    rows.C.push([pubOf(r), refOf(r), r.Name.slice(0, 70), hit.map(e => `${refOf(e)} | ${e.Name.slice(0, 50)}`).join('; '), 'Public Reference already used by another Odoo product']);
    inc('pub_collision');
  }
}
// new SKUs in the import (not in Odoo) that sit in numbering already used
const impNew = imp.filter(r => !E.some(e => pubOf(e) === pubOf(r) || norm(refOf(e).replace(/^[A-Za-z]+\./, '')) === norm(refOf(r).replace(/^[A-Za-z]+\./, ''))));
inc('import_new_not_in_odoo', impNew.length);
// numbering: highest per branch in Odoo vs lowest new number
const maxOdoo = {}; for (const e of E) { const p = pubOf(e).split('.'); if (p.length < 2) continue; const k = branch(pubOf(e)); maxOdoo[k] = Math.max(maxOdoo[k] ?? 0, Number(p.at(-1)) || 0); }
const newByBranch = {}; for (const r of impNew) { const k = branch(pubOf(r)); (newByBranch[k] ??= []).push(Number(pubOf(r).split('.').at(-1))); }
for (const [k, list] of Object.entries(newByBranch).sort()) {
  const mn = Math.min(...list), mx = Math.max(...list);
  rows.D.push([k, maxOdoo[k] ?? 0, mn, mx, list.length, mn <= (maxOdoo[k] ?? 0) ? 'OVERLAP: new numbers start inside the numbers Odoo already uses' : (mn === (maxOdoo[k] ?? 0) + 1 ? 'continues exactly' : `gap of ${mn - (maxOdoo[k] ?? 0) - 1}`)]);
}
// catalogue vs Odoo: catalogue Public References that Odoo does not know / Odoo products absent from the catalogue
const odooPubs = new Set(E.map(pubOf));
for (const [pub, c] of catPubs) if (!odooPubs.has(pub)) rows.G.push([pub, c.name.slice(0, 80), c.sec, c.group, 'Printed in the catalogue, not in Odoo yet (new SKU)']);
inc('catalogue_not_in_odoo', rows.G.length);
const odooNotCat = E.filter(e => !catPubs.has(pubOf(e)));
inc('odoo_not_in_catalogue', odooNotCat.length);
for (const e of odooNotCat) rows.E = [...(rows.E ?? []), [refOf(e), e.Name.slice(0, 80), pubOf(e), e.Producer, e['Sales Price'], e.hasImage]];
// duplicate names / refs inside Odoo
const dupName = new Map(); for (const e of E) dupName.set(e.Name, [...(dupName.get(e.Name) ?? []), e]);
const dupRows = [...dupName].filter(([, v]) => v.length > 1).map(([n, v]) => [n.slice(0, 80), v.map(e => `${refOf(e)} (${pubOf(e)})`).join('; ')]);
// quality of the Odoo records themselves
const q = [];
for (const e of E) {
  const issues = [];
  if (!/^23\.7\.4(\.\d+){2}$/.test(pubOf(e))) issues.push(`Public Reference ${pubOf(e) || '(blank)'} not 23.7.4.x.n`);
  if (!e['Product Category/ID']) issues.push('no category');
  else if (branch(pubOf(e)) && !String(e['Product Category/ID']).endsWith(branch(pubOf(e)).replace(/\./g, '_').replace(/^23_7_4$/, '23_7_4'))) issues.push(`category ${e['Product Category/ID']} does not match ${branch(pubOf(e))}`);
  if (!/^HANDYMAN\./i.test(refOf(e)) && /^handyman/i.test(e.Producer ?? '')) issues.push('Handyman product, Internal Reference lacks HANDYMAN. prefix');
  if (!/^handyman/i.test(e.Name) && /^handyman/i.test(e.Producer ?? '')) issues.push('name does not start with Handyman');
  if (/brady|sofamel|allegro|space age/i.test(e.Name)) issues.push('producer name in the product name');
  if (!e['Sales Price']) issues.push('no sales price');
  if (e['Is Published'] !== '1' && e['Is Published'] !== 'True' && e['Is Published'] !== 'TRUE') issues.push(`Is Published = ${e['Is Published'] || 'blank'}`);
  if (issues.length) q.push([refOf(e), e.Name.slice(0, 70), pubOf(e), issues.join('; ')]);
}
const summary = [
  ['Products in the Odoo export', E.length], ['  with an image', E.filter(e => e.hasImage).length], ['Rows in the import file (v3)', imp.length],
  ['Odoo products found in the import file', stats.identical + stats.differs], ['  identical on Public Ref, Internal Ref, name, category', stats.identical], ['  differ on at least one field (sheet 2)', stats.differs],
  ['Odoo products not in the import file (sheet 6)', stats.odoo_only], ['Import rows whose Public Reference belongs to another Odoo product (sheet 3)', stats.pub_collision ?? 0],
  ['Import rows that are new (not in Odoo)', stats.import_new_not_in_odoo], ['Catalogue Public References not in Odoo (sheet 7)', stats.catalogue_not_in_odoo], ['Odoo products not in the catalogue (sheet 8)', stats.odoo_not_in_catalogue],
  ['Odoo records with a quality issue (sheet 9)', q.length], ['Duplicate names inside Odoo', dupRows.length],
];
writeXlsx(path.join(loto, 'LOTO_Odoo_Existing_Comparison.xlsx'), [
  { name: 'Summary', headers: ['Item', 'Count'], rows: summary, widths: [90, 12] },
  { name: 'Odoo vs import: differences', headers: ['Odoo Internal Reference', 'Public Reference', 'Sales Price', 'What differs', 'In catalogue'], rows: rows.B, widths: [28, 18, 14, 120, 12] },
  { name: 'Public Ref collisions', headers: ['Public Reference', 'Import Internal Reference', 'Import name', 'Odoo product(s) using it', 'Problem'], rows: rows.C, widths: [18, 28, 60, 90, 50] },
  { name: 'Numbering per branch', headers: ['Branch', 'Highest in Odoo', 'First new number', 'Last new number', 'New SKUs', 'Check'], rows: rows.D, widths: [16, 16, 16, 16, 10, 70] },
  { name: 'Odoo vs import: all matches', headers: ['Odoo Internal Reference', 'Import Internal Reference', 'Odoo Public Reference', 'Import Public Reference', 'Public Ref', 'Sales Price', 'Image'], rows: rows.A, widths: [28, 28, 18, 18, 12, 14, 8] },
  { name: 'Odoo, not in import', headers: ['Internal Reference', 'Name', 'Public Reference', 'Producer', 'Sales Price', 'Note'], rows: rows.F, widths: [28, 70, 18, 14, 12, 40] },
  { name: 'Catalogue, not in Odoo', headers: ['Public Reference', 'Name', 'Section', 'Group', 'Note'], rows: rows.G, widths: [18, 70, 26, 36, 50] },
  { name: 'Odoo, not in catalogue', headers: ['Internal Reference', 'Name', 'Public Reference', 'Producer', 'Sales Price', 'Image'], rows: rows.E ?? [], widths: [28, 70, 18, 14, 12, 8] },
  { name: 'Odoo record quality', headers: ['Internal Reference', 'Name', 'Public Reference', 'Issues'], rows: q, widths: [28, 70, 18, 110] },
  { name: 'Duplicate names in Odoo', headers: ['Name', 'Internal References (Public Reference)'], rows: dupRows, widths: [80, 100] },
]);
console.log(summary.map(s => s.join(': ')).join('\n'));
console.log('numbering', rows.D.map(r => r.join(' ')).join('\n'));

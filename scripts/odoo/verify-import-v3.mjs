// Reads LOTO_Odoo_Import_v3.xlsx back and checks the 9 Oct rules.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readXlsx, rowsToObjects } from './xlsx-read.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const loto = path.resolve(root, '../LOTO');
const rows = rowsToObjects(readXlsx(path.join(loto, 'LOTO_Odoo_Import_v3.xlsx')));
const headers = readXlsx(path.join(loto, 'LOTO_Odoo_Import_v3.xlsx'))[0];
const template = readXlsx([path.join(loto, 'product import template.xlsx'), path.join(loto, '..', 'product import template.xlsx')].find(f => fs.existsSync(f)))[0];
const official = new Map(rowsToObjects(readXlsx(path.join(loto, 'Official Product Category including ID.xlsx'))).map(r => [r.ID, r.Name]));
const msc = new Set(readXlsx(path.join(loto, 'MSC Master Data.xlsx'), { sheet: 23 }).map(r => (r[0] ?? '').toString().trim()).filter(c => /^23(\.\d+)*$/.test(c)));
const problems = [], info = [];
const check = (ok, msg) => { if (!ok) problems.push(msg); };
check(JSON.stringify(headers) === JSON.stringify(template), `headers differ: ${headers}`);

// folder maxima = the current Odoo lists
const max = {};
for (const f of fs.readdirSync(path.join(loto, '23.7.4')).filter(f => /\.xlsx$/.test(f) && !f.startsWith('.'))) for (const r of rowsToObjects(readXlsx(path.join(loto, '23.7.4', f)))) {
  if (!r['Internal Reference']) continue;   // scratch rows (Public Reference typed ahead for new SKUs) are not products
  const p = r['Public Reference'].split('.'); const k = p.slice(0, -1).join('.'); max[k] = Math.max(max[k] ?? 0, Number(p.at(-1)) || 0);
}
max['23.2.8'] = 105;
const folderPub = new Set(); for (const f of fs.readdirSync(path.join(loto, '23.7.4')).filter(f => /\.xlsx$/.test(f) && !f.startsWith('.'))) for (const r of rowsToObjects(readXlsx(path.join(loto, '23.7.4', f)))) folderPub.add(`${r['Internal Reference']}|${r['Public Reference']}`);

const seenRef = new Set(), seenPub = new Set();
let unchanged = 0, newer = 0;
for (const [i, r] of rows.entries()) {
  const at = `row ${i + 2} (${r['Internal Reference']})`;
  const ref = r['Internal Reference'], pub = r['Public Reference'], catName = official.get(r['Product Category/ID']);
  check(catName, `${at}: category ID not in the official file`);
  const code = (catName?.match(/^([\d.]+)\s/) ?? [])[1];
  const prefix = pub.split('.').slice(0, -1).join('.');
  check(prefix === code, `${at}: Public Reference ${pub} does not follow its category ${code}`);
  check(msc.has(code) && ![...msc].some(c => c.startsWith(code + '.')), `${at}: ${code} is not the smallest branch in MSC Master Data`);
  check(!seenRef.has(ref), `${at}: duplicate Internal Reference`); seenRef.add(ref);
  check(!seenPub.has(pub), `${at}: duplicate Public Reference ${pub}`); seenPub.add(pub);
  const producerOk = r.Producer === 'Handyman' ? /^HANDYMAN\./.test(ref) : ref.toUpperCase().startsWith(r.Producer.toUpperCase().replace(/ /g, '').slice(0, 4));
  check(producerOk || r.Producer === '' || /^(BRADY|SPACEAGE|SOFAMEL)\./.test(ref), `${at}: Internal Reference ${ref} does not start with its producer (${r.Producer})`);
  if (r['Sales Price'] === '' && r.Producer === 'Handyman' && r.Origin === 'China') {   // new SKU
    newer++;
    check(r.Name.startsWith('Handyman '), `${at}: new name does not start with Handyman`);
    check(!/brady|sofamel|allegro|space age|velocity|slimview|batteryblock|hubbell/i.test(r.Name), `${at}: producer or product-line name in a new SKU name`);
    check((Number(pub.split('.').at(-1)) || 0) > (max[prefix] ?? 0), `${at}: ${pub} is not above the branch maximum ${max[prefix] ?? 0}`);
    check(/^HANDYMAN\./.test(ref), `${at}: new SKU Internal Reference must start with HANDYMAN.`);
  }
}
info.push(`rows ${rows.length}: ${newer} new SKUs; Internal Reference starting HANDYMAN.: ${rows.filter(r => /^HANDYMAN\./.test(r['Internal Reference'])).length}`);
const segs = {}; rows.forEach(r => { const n = r['Public Reference'].split('.').length; segs[n] = (segs[n] ?? 0) + 1; }); info.push('Public Reference segments: ' + JSON.stringify(segs));
console.log(info.join('\n'));
console.log(problems.length ? `PROBLEMS (${problems.length}):\n` + problems.slice(0, 30).join('\n') : 'ALL CHECKS PASSED');
process.exitCode = problems.length ? 1 : 0;

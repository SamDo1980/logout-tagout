// data-source/sizes.csv: the measurement shown next to every vague size word (Small / Large / ...). Only measurements printed in the
// supplier catalogues are filled in; rows with an empty measurement are for the business to complete. A filled cell is never overwritten.
//   node scripts/loto/make-sizes.mjs   then   apply-book.mjs, copy-item-photos.mjs, build-loto-data.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readXlsx, rowsToObjects } from '../odoo/xlsx-read.mjs';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const book = rowsToObjects(readXlsx(path.resolve(root, '..', 'LOTO', 'LOTO_and_devices_23.7.4_full_catalog_price_blank.xlsx')));
const mm = v => Math.round(v * 25.4);
const dec = (v, vi) => vi ? String(v).replace('.', ',') : String(v);
const box = (...d) => ({ en: `${d.join(' × ')} in. (${d.map(mm).join(' × ')} mm)`, vi: `${d.map(mm).join(' × ')} mm (${d.map(v => dec(v, true)).join(' × ')} in.)` });
const B = 'Brady catalogue', G = 'Globalite catalogue', N = 'product name';
const KNOWN = {
  'BRADY.105714': [box(7, 8, 2.25), B], 'BRADY.105715': [box(7, 16, 2.25), B],
  'BRADY.105905': [box(7.1, 14, 5.5), B], 'BRADY.105906': [box(7.8, 16.2, 7.3), B],
  'BRADY.121504': [{ en: 'handle thickness 0.125–2.25 in. (3–57 mm)', vi: 'tay gạt dày 3–57 mm' }, B], 'BRADY.121505': [{ en: 'handle thickness 2–4 in. (51–102 mm)', vi: 'tay gạt dày 51–102 mm' }, B],
  'BRADY.65690': [{ en: 'fits 6–14 mm fuses (0.25–0.56 in.)', vi: 'cho cầu chì 6–14 mm' }, B], 'BRADY.65691': [{ en: 'fits 17–21 mm and blade fuses (0.68–0.81 in.)', vi: 'cho cầu chì 17–21 mm và cầu chì dao' }, B],
  'BRADY.65695': [{ en: '4.25 × 7.31 in. (108 × 186 mm), cord up to 30 mm', vi: '108 × 186 mm, dây tới 30 mm' }, B], 'BRADY.65968': [{ en: '6.31 × 12.47 in. (160 × 317 mm), cord up to 37 mm', vi: '160 × 317 mm, dây tới 37 mm' }, B],
  'BRADY.50994': [box(26, 19.5, 5), N], 'BRADY.50996': [box(26, 19.5, 5), N], 'BRADY.121509': [box(26, 19.5, 5), N], 'BRADY.50997': [box(23.25, 12.25, 4), N], 'BRADY.50993': [box(30, 25, 5.25), N], 'BRADY.50995': [box(30, 25, 5.25), N],
  'BRADY.50924': [{ en: 'handle up to 25 mm wide, 15 mm thick', vi: 'tay gạt rộng tới 25 mm, dày 15 mm' }, N], 'BRADY.50899': [{ en: 'handle up to 41 mm wide, 28 mm thick', vi: 'tay gạt rộng tới 41 mm, dày 28 mm' }, N],
  'BRADY.50979': [box(8, 7, 3), B],
};
for (const c of ['GS-SLP-25-KA', 'GS-SLP-25-KD', 'GS-SLP-25-KD+M']) KNOWN[c] = [{ en: 'shackle 25 mm', vi: 'còng 25 mm' }, G];
for (const c of ['GS-SLP-KA', 'GS-SLP-KD', 'GS-SLP-KD+M', 'GS-SLPDE KA', 'GS-SLPDE KD', 'GS-SLPDE KD + M']) KNOWN[c] = [{ en: 'shackle 46 mm', vi: 'còng 46 mm' }, G];
for (const c of ['GS-SLP-85-KA', 'GS-SLP-85-KD', 'GS-SLP-85-KD+M', 'GS-SLPDE-85 KA', 'GS-SLPDE-85 KD', 'GS-SLPDE-85 KD + M']) KNOWN[c] = [{ en: 'shackle 85 mm', vi: 'còng 85 mm' }, G];
for (const c of ['GS-CBLS-L', 'GS-CBLS-LTS', 'GS-CBLS-LH']) KNOWN[c] = [{ en: 'lever up to 76 mm wide, 23 mm thick', vi: 'cần gạt rộng tới 76 mm, dày 23 mm' }, G];

const bare = r => r.replace(/^HANDYMAN\./, '');
const VAGUE = /\b(x-?small|small|medium|large|x-?large|big)\b/i, MEASURE = /\d\s*(mm|cm|in\b|in\.|"|”|ft|V\b)/i;
const file = path.join(root, 'data-source/sizes.csv');
const parse = line => [...line.matchAll(/("(?:[^"]|"")*"|[^,]*)(,|$)/g)].map(m => m[1].replace(/^"|"$/g, '').replace(/""/g, '"'));
const before = new Map(fs.existsSync(file) ? fs.readFileSync(file, 'utf8').replace(/^﻿/, '').split(/\r?\n/).slice(1).filter(Boolean).map(l => { const c = parse(l); return [c[0], c]; }) : []);
const q = v => `"${String(v).replace(/"/g, '""')}"`;
const out = [];
for (const r of book) {
  const ref = r['Internal Reference'], known = KNOWN[bare(ref)];
  if (!known && !(VAGUE.test(r.Name) && !MEASURE.test(r.Name))) continue;
  const old = before.get(ref);
  const en = old?.[3] || known?.[0].en || '', vi = old?.[4] || known?.[0].vi || '';
  out.push([ref, r['Public Reference'], r.Name, en, vi, old?.[5] || known?.[1] || '']);
}
out.sort((a, b) => Number(Boolean(a[3])) - Number(Boolean(b[3])) || a[2].localeCompare(b[2]));
fs.writeFileSync(file, '﻿' + ['Internal Reference,Public Reference,Name,Size (English),Size (Vietnamese),Source', ...out.map(r => r.map(q).join(','))].join('\r\n'));
console.log(`${out.length} products with a vague size word or a catalogue measurement; ${out.filter(r => r[3]).length} filled, ${out.filter(r => !r[3]).length} still need a measurement`);

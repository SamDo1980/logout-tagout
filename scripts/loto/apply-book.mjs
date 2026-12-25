// Brings the site's product source (data-source/loto.json) in line with the user's product book
// (LOTO_and_devices_23.7.4_full_catalog_price_blank.xlsx) -> data-source/loto-book.json, then run build-loto-data.mjs.
//   node scripts/loto/apply-book.mjs
// Inputs: the old source (website list: type / design / size / pack of the 836 products it knows), the catalogue builder's
// build/data-{en,vi}.json (every book row placed in a product type, with the Vietnamese names of the 169 extras) and the book (prices).
// Product code shown on the site = the book's Public Reference. Prices: book Sales Price where filled, else the old price, else the
// median of the same product type (flagged as estimate).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { readXlsx, rowsToObjects } from '../odoo/xlsx-read.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const CAT = path.resolve(root, '..', 'lockout-tagout-catalogue');
const BOOK = path.resolve(root, '..', 'LOTO_and_devices_23.7.4_full_catalog_PRICED.xlsx');   // same 1,005 rows as the price_blank book, every Sales Price filled
const old = JSON.parse(fs.readFileSync(path.join(root, 'data-source/loto.json'), 'utf8'));
const en = JSON.parse(fs.readFileSync(path.join(CAT, 'build/data-en.json'), 'utf8'));
const vi = JSON.parse(fs.readFileSync(path.join(CAT, 'build/data-vi.json'), 'utf8'));
const { SECTIONS } = await import(pathToFileURL(path.join(CAT, 'scripts/structure.mjs')).href);
const book = new Map(rowsToObjects(readXlsx(BOOK)).map(r => [r['Public Reference'], r]));
// sheet 3 of the priced book lists the prices that were worked out (not Odoo's own): they stay flagged as estimates
const worked = new Map(rowsToObjects(readXlsx(BOOK, { sheet: 3 })).map(r => [r['Public Reference'], r]));
const oldById = new Map(old.products.map(p => [p.id, p]));
const groupTitle = new Map(SECTIONS.flatMap(s => s.blocks).filter(b => b.kind === 'group').map(b => [b.id, b.title]));
const viRow = new Map(vi.categories.flatMap(c => c.types.flatMap(t => t.rows.map(r => [r.pub, r]))));
const slug = s => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const median = list => { const s = [...list].sort((a, b) => a - b); return s.length ? s[Math.floor(s.length / 2)] : 0; };
const roundPrice = v => v >= 1e6 ? Math.round(v / 10000) * 10000 : Math.round(v / 1000) * 1000;

const sizeFile = path.join(root, 'data-source/sizes.csv');
const cells = line => [...line.matchAll(/("(?:[^"]|"")*"|[^,]*)(,|$)/g)].map(m => m[1].replace(/^"|"$/g, '').replace(/""/g, '"'));
const sizes = new Map(fs.readFileSync(sizeFile, 'utf8').split(/\r?\n/).slice(1).filter(Boolean).map(cells).filter(c => c[3]).map(c => [c[1], { en: c[3], vi: c[4] || c[3] }]));
const concepts = [], products = [], problems = [];
const oldConcepts = new Map(old.concepts.map(c => [c.id, c]));
for (const cat of en.categories) {
  for (const type of cat.types) {
    if (!type.rows.length) continue;
    let concept = oldConcepts.get(type.id);
    if (!concept) {
      const title = groupTitle.get(type.id); if (!title) { problems.push(`no title for type ${type.id}`); continue; }
      concept = { id: type.id, category_id: cat.id, en: title.en, vi: title.vi };
    }
    concepts.push({ ...concept, category_id: cat.id });
    const typePrices = [];
    const items = type.rows.map(r => {
      const b = book.get(r.pub); if (!b) problems.push(`${r.pub} is not in the book`);
      const sales = Number(b?.['Sales Price']) || 0;
      let item;
      if (!r.extra) {
        const o = oldById.get(r.code); if (!o) { problems.push(`${r.code}: no old item`); return null; }
        item = { ...o, concept_id: type.id };
      } else {
        const v = viRow.get(r.pub);
        const designEn = r.nameEn.replace(/^Handyman\s+/, ''), designVi = (v?.name ?? r.name).replace(/^Handyman\s+/, '');
        item = { id: `HM-${r.pub}`, source: 'book', concept_id: type.id, family_id: `${type.id}:${slug(r.pub)}`, fam: { en: designEn, vi: designVi },
          dim: { en: 'Standard', vi: 'Tiêu chuẩn' }, ed: { en: 'Single', vi: 'Chiếc lẻ' }, qty: 1, price_vnd: 0, name_en: r.nameEn, name_vi: `Handyman ${designVi}` };
      }
      item.pub = r.pub;
      // a size word never stands alone: add the measurement from data-source/sizes.csv (to the size option, or to the design name)
      const size = sizes.get(r.pub);
      if (size && !item.sized) {
        item.sized = true;
        if (item.dim.en !== 'Standard') item.dim = { en: `${item.dim.en} · ${size.en}`, vi: `${item.dim.vi} · ${size.vi}` };
        else item.fam = { en: item.fam.en === 'Standard' ? size.en : `${item.fam.en} (${size.en})`, vi: item.fam.en === 'Standard' ? size.vi : `${item.fam.vi} (${size.vi})` };
        if (item.name_en) { item.name_en = `${item.name_en} (${size.en})`; item.name_vi = `${item.name_vi} (${size.vi})`; }
      }
      if (sales > 0) { const w = worked.get(r.pub); item.price_vnd = sales; item.price_basis = w ? `priced book: ${w['Basis / note'] ?? ''} (${w.Confidence ?? ''})` : 'Odoo sales price (priced book)'; item.price_estimate = Boolean(w); }
      if (item.price_vnd > 0) typePrices.push(item.price_vnd);
      return item;
    }).filter(Boolean);
    const fallback = median(typePrices);
    for (const item of items) {
      if (!(item.price_vnd > 0)) { item.price_vnd = roundPrice(fallback || 250000); item.price_basis = fallback ? 'median of the same product type' : 'default'; item.price_estimate = true; }
      products.push(item);
    }
  }
}
// a few concepts share a type name across categories: ids must stay unique
const seen = new Set(); for (const c of concepts) { if (seen.has(c.id)) problems.push(`duplicate concept ${c.id}`); seen.add(c.id); }
const ids = new Set(); for (const p of products) { if (ids.has(p.id)) problems.push(`duplicate id ${p.id}`); ids.add(p.id); }
if (products.length !== book.size) problems.push(`products ${products.length} vs book ${book.size}`);
if (problems.length) { console.error(problems.join('\n')); process.exit(1); }
const out = { ...old, generated_by: 'scripts/loto/apply-book.mjs', concepts, products, book: path.basename(BOOK) };
fs.writeFileSync(path.join(root, 'data-source/loto-book.json'), JSON.stringify(out));
const est = products.filter(p => p.price_estimate).length;
console.log(`${products.length} products, ${concepts.length} product types; real prices ${products.length - est}, estimated ${est}`);
// list of estimated prices for the business to confirm
fs.writeFileSync(path.join(root, 'docs/price-estimates-loto.csv'), ['Public Reference,Name,Price VND,Basis', ...products.filter(p => p.price_estimate).map(p => `${p.pub},"${(p.name_en ?? p.fam.en).replace(/"/g, '""')}",${p.price_vnd},${p.price_basis}`)].join('\n'));

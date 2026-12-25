// A thumbnail for every product (8 Dec: no blank thumbnails). Order of preference:
//   1 the product's own photo (user files / Odoo export)            5 the photo of its product type   (third-party catalogue)
//   2 the legend / design photo of that exact variant               6 the first picture of its catalogue group
//   3 our own photo of a sister product (same design)               7 any picture of its section
//   4 our own photo of a sister product (same product type)
// Reads the catalogue builder's build/data-en.json (run its 2-prepare-data and 3-render first) and photos/own-index.json.
// Writes src/assets/products/loto/items/<photo>.jpg, data-source/item-photos.json (product id -> file, used by build-loto-data.mjs)
// and docs/product-photos-loto.csv (which products show a stand-in picture, to be replaced).
//   node scripts/loto/copy-item-photos.mjs   then   node scripts/build-loto-data.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { readXlsx, rowsToObjects } from '../odoo/xlsx-read.mjs';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const CAT = path.resolve(root, '..', 'lockout-tagout-catalogue');
const book = rowsToObjects(readXlsx(path.resolve(root, '..', 'LOTO', 'LOTO_and_devices_23.7.4_full_catalog_price_blank.xlsx')));
const irefByPub = new Map(book.map(r => [r['Public Reference'], r['Internal Reference']]));
const own = JSON.parse(fs.readFileSync(path.join(CAT, 'photos/own-index.json'), 'utf8'));
const data = JSON.parse(fs.readFileSync(path.join(CAT, 'build/data-en.json'), 'utf8'));
const photoMap = JSON.parse(fs.readFileSync(path.join(CAT, 'photo-map.json'), 'utf8'));
const source = JSON.parse(fs.readFileSync(path.join(root, 'data-source/loto-book.json'), 'utf8'));

const webFile = id => path.join(CAT, 'photos/web', `${id}.jpg`);
const usable = id => id && fs.existsSync(webFile(id));
const ownOf = pub => { const id = own.refs[irefByPub.get(pub)]; return usable(id) ? id : null; };
const typeRows = new Map(), place = new Map();
for (const cat of data.categories) for (const type of cat.types) for (const row of type.rows) { place.set(row.pub, { type, row }); (typeRows.get(type.id) ?? typeRows.set(type.id, []).get(type.id)).push(row); }
const blockOf = new Map(), sectionPics = new Map();
for (const sec of data.sections) for (const b of sec.blocks) if (b.kind === 'group') {
  const pics = [...(b.gallery ?? []), b.photo].filter(usable);
  if (pics.length) (sectionPics.get(sec.id) ?? sectionPics.set(sec.id, []).get(sec.id)).push(...pics);
  for (const r of b.rows) blockOf.set(r.pub, { sec, pics });
}

function pick(pub) {
  const mine = ownOf(pub); if (mine) return [mine, mine.startsWith('sup-') ? 'supplier picture (Globalite)' : mine.startsWith('gs-') ? 'supplier catalogue picture' : 'own photo'];
  const { type, row } = place.get(pub);
  const design = type.designPhotos?.[row.fam] ?? photoMap.designs?.[row.fam]; if (usable(design)) return [design, 'stand-in: variant picture from the third-party catalogue'];
  const sisters = typeRows.get(type.id);
  const sameDesign = sisters.filter(r => r.fam && r.fam === row.fam).map(r => ownOf(r.pub)).find(Boolean); if (sameDesign) return [sameDesign, 'stand-in: our photo of the same design'];
  const sameType = sisters.map(r => ownOf(r.pub)).find(Boolean); if (sameType) return [sameType, 'stand-in: our photo of the same product type'];
  const typePic = type.photo ?? photoMap.types?.[type.id]; if (usable(typePic)) return [typePic, 'stand-in: product-type picture from the third-party catalogue'];
  const block = blockOf.get(pub);
  if (block?.pics.length) return [block.pics[0], 'stand-in: group picture'];
  const secPic = sectionPics.get(block?.sec.id)?.[0]; if (secPic) return [secPic, 'stand-in: section picture'];
  return [null, 'none'];
}

const store = path.resolve(root, '..', 'lockout-tagout-images');   // see scripts/pictures.mjs
const dir = path.join(fs.existsSync(store) ? store : root, 'src/assets/products/loto/items');
fs.mkdirSync(dir, { recursive: true });
const map = {}, report = ['Public Reference,Name,Picture,Source'], count = {};
for (const product of source.products) {
  const [id, how] = pick(product.pub);
  count[how] = (count[how] ?? 0) + 1;
  if (!id) continue;
  fs.copyFileSync(webFile(id), path.join(dir, `${id}.jpg`));
  map[product.id] = `${id}.jpg`;
  report.push(`${product.pub},"${(product.name_en ?? `${product.fam.en}`).replace(/"/g, '""')}",${id}.jpg,${how}`);
}
fs.writeFileSync(path.join(root, 'data-source/item-photos.json'), JSON.stringify(map, null, 1));
fs.writeFileSync(path.join(root, 'docs/product-photos-loto.csv'), report.join('\n'));
console.log(count);
console.log(`${Object.keys(map).length} of ${source.products.length} products have a thumbnail`);

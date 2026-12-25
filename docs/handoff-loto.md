# Hand-off: Lockout Tagout landing page

Built from the Calibration Gas repo (`Downloads/calibration-gas`, template of 3 Oct 2026, `docs/landing-page-template.md`). Same header, footer, order steps, Order Summary, checkout, payment rows and VAT invoice. Product data is generated, never hand-edited.

**Run locally:** start `lockout-tagout` from `.claude/launch.json` (bundled node, `tools/serve.mjs`, port 8096), then open http://localhost:8096 (Vietnamese: `?lang=vi`).
**Rebuild data:** `node scripts/merge-loto-sources.mjs` (reads the source files from `../LOTO` by default, writes `data-source/loto.json`, `docs/price-estimates-loto.csv` and `../LOTO/reports/merge-report-loto.csv`), then `node scripts/build-loto-data.mjs`.
**Other scripts:** `node scripts/check-translations.mjs`, `node scripts/make-translation-review.mjs`.

## What is on sale
851 products in 11 categories (padlocks 179 · group lockout 77 · kits & stations 85 · cable 46 · valve 82 · electrical 87 · switch/gas/air 36 · fuse & terminal 13 · plug & vehicle 26 · confined space 15 · tags 205).

| Source | Items | Price |
|---|---:|---|
| Odoo exports (9 files, 193 rows) | 115 unique | Odoo sales price (VND), real |
| Price-list PDF | 42 of 58 models (16 were the same product as an Odoo item, so Odoo wins) | Estimate: PDF price × 7,547 VND (the median Odoo ÷ PDF ratio over the 16 overlaps). The PDF currency is assumed USD. |
| Brady-range catalogue | 694 of 728 SKUs | Estimate (see below) |

Rules applied (full list in `../LOTO/reports/merge-report-loto.csv`):
- **One product once.** 40 items were dropped as duplicates (16 PDF models, 24 catalogue SKUs: same type and size as a Handyman product, or the same product listed twice in the catalogue). The Handyman item is kept.
- **11 skipped:** 10 "custom key-code" padlock sets (made to order) and 1 heading row.
- **No producer names.** Producer names, logos and part numbers of the catalogue and of Sofamel, Allegro and Space Age are not shown anywhere on the page or in `src/` or `data-source/loto.json`. Their items use neutral names and Handyman product codes (`HM-…` for the four Odoo items that carried a producer prefix, `LOTO-…` for catalogue items). A few Sofamel / Allegro model designations remain as plain variant labels (for example "Industrial hasp, model EN-6/25", "Lockout station, model LS-10", "Lockout tagout wall case, model 4400-L"). Remove them if you do not want them shown.
- **Names, sizes and Vietnamese are generated** from the technical facts by `scripts/loto/rules-*.mjs`; they have not been checked against the products.

## Needs your input or review
| # | Item | Detail |
|---|---|---|
| 1 | **Estimated prices (736 of 851)** | `docs/price-estimates-loto.csv` lists every estimate with its basis (median of similar Handyman products × a factor × pack size). Fill the last column, put the numbers into `loto.json` (or an Odoo import) and rebuild. Examples: padlock pack of 24 about 4.1M ₫, 50-pack of breaker lockouts about 5.6M ₫. |
| 2 | **Currency of the price-list PDF** | Assumed USD (the file shows "$"). Odoo prices are VND and are about 1/7 of the PDF numbers for the same products, so confirm which list is current. |
| 3 | **One Odoo padlock at 1,400,000 ₫** | Odoo lists a red keyed-different nylon padlock at 1.4M ₫ (the other Handyman padlocks are 185–200k ₫). Used as listed; please check. |
| 4 | **Images (none supplied)** | Hero (2400×900), feature visual (1400×1050) and 851 product photos. The page shows the standard "Image unavailable" boxes. `docs/missing-images.md` and `docs/missing-images-loto.csv`. |
| 5 | **Catalogue PDF (built 5 Oct)** | `assets/lockout-tagout-catalogue-en.pdf` (46 pages) and `-vi.pdf` (47 pages), about 4.5 MB each, every one of the 851 products with its Handyman code and the site price. CATALOGUE nav link, hero DOWNLOAD CATALOGUE button and "View Catalogue" link are on and pick the language. Built by `../lockout-tagout-catalogue` (see its README). Photos in it come from Brady's catalogue (your choice): see items 11 and 12. Rebuild after any data or price change. |
| 11 | **Photos in the catalogue show third-party branding risk** | 102 photos cut from the Brady PDF (96 of 105 product types; the 9 without a photo print without one: insulated-jacket padlocks, key boxes, ball valve arm, gate valve cylinder lockout, cable + butterfly set, fire alarm kit, round/square panel lockouts, pin & sleeve lockouts, customised tags). I painted over the logo on 6 photos and trimmed stray caption fragments on 6, but small embossed marks (for example on the toolbox lid, group lock boxes, padlock bodies) can still be seen on some photos when zoomed in. The landing page itself does not use these photos. |
| 12 | **Catalogue prices** | Same as the site (list x 0.9: USD on the EN PDF, VND on the VI PDF), so 736 of 851 are still estimates. They are printed with no "estimate" mark. Examples that look odd side by side: red keyed-different padlock (single) US$48.47 vs the other colours US$6.92, hasp HM-764102 US$122.54. |
| 6 | **Standard tag designs** | The 90 standard tags come in 10 front designs; the legends are images in the source PDF, so they show as "Design 1 … Design 10". Give each its real name (`scripts/loto/rules-brady.mjs`, `standardTags`). |
| 7 | **Unverified product groupings** | Hasp "Style 1–4" and tag "Style 1 / Language set A, B / Roll style 1, 2" groups, the two ready-access stations' dimensions, and the Odoo GVL-04…10 sizes (taken from the price-list model numbers V-04…V-10). |
| 8 | **Odoo data problems** | See the Data Notes sheet in `LOTO_Full_Catalog.xlsx` (wrong categories, duplicate names, misspellings). They are not carried onto the site. |
| 9 | **Vietnamese copy** | `docs/translation-review-loto.md` (page copy, 105 product types, 456 size/pack labels). Needs a Vietnamese speaker. |
| 10 | **Publishing** | `scripts/loto/rules-brady.mjs` and `scripts/merge-loto-sources.mjs` contain catalogue part numbers and producer names for mapping. Do not publish the `scripts/` and `docs/` folders (this hand-off names the producers): publish only `index.html`, `assets/` (includes the two catalogue PDFs), `src/`, `favicon.png`. The builder folder `../lockout-tagout-catalogue` is internal too (its `photos/` are from a third-party catalogue). |

## Deviations from the template
- **Hero:** standard hero (eyebrow, two-line H1, FIND YOUR PRODUCT + DOWNLOAD CATALOGUE). Copy is mine (EN + VI), not yet approved.
- **Configurator:** the engine shows fixed steps, used here as 1 Category · 2 Product · 3 Design (colour / model) · 4 Size or option · 5 Pack or keying, then Contact & Shipping and Payment. Design is skipped when a product has one design, and size is skipped when it is the plain "Standard". Size options are drawn per product (a global size matrix would have hundreds of greyed buttons). The pack step hides its button when there is only one pack.
- **Heading:** "FIND YOUR PRODUCT" (template wording), nav link ORDER, no product lookup section (as on Calibration Gas).
- **Inherited:** some non-token font sizes and the 1.7–2.6 MB PNG theme backgrounds are still those of Hyperion / Calibration Gas (template Appendix A).

## Checks run (template §15 subset)
- ✅ Section order header → hero (dark) → feature (light) → shop (light) → footer (dark).
- ✅ Order flow, English: Valve lockouts → Gate valve lockout → Yellow → 1–2.5 in. → Add to order (US$4.91 = list × 0.9) → Contact & Shipping typed by keyboard (Country "viet" ↵, City "hue" ↓ ↵, address) → Payment unlocked with no Continue button; four payment rows (Card, PayPal, ZaloPay, Bank Transfer).
- ✅ Sweep of all 105 product types in 11 categories (scripted clicks, English): every one reaches a priced, resolved product in the purchase card; no console errors.
- ✅ Exactly one locked step marked as next at every state seen (nothing chosen, product chosen, design chosen, size chosen, item in order).
- ✅ Vietnamese: hero, feature section, categories, padlock flow, pack labels all in Vietnamese; `check-translations.mjs` clean.
- ✅ No horizontal scroll at 390, 768 and 1024px (and 1440). Hero H1 lines do not wrap at 1024px.
- ✅ No producer or catalogue names in `src/`, `index.html`, `data-source/loto.json` (grep for the producer names, part-number prefixes and the catalogue line name returns nothing; checked after the last data build).
- ⬜ **Not run:** payment pop-ups, PayPal removal on the VND page, VAT invoice tests, glide-scroll sampling, reduced-motion, widths 360 / 1280 / 1920, bilingual `innerText` sweep of every state, a full font-size audit, a real mouse / keyboard test in every category (only valves and padlocks were opened by hand), screenshots of every section.

## Odoo import file (5 Oct)
`../LOTO/LOTO_Odoo_Import.xlsx` (built by `scripts/odoo/make-import.mjs`, checked by `scripts/odoo/verify-import.mjs`; both internal, they hold Brady numbers). Sheet `Import` = template columns + ID, 858 rows: 733 new SKUs (generated ID `loto.<Internal Reference>`, Sales Price blank) + 125 existing Odoo items (current name and price, **ID empty**). Importing the existing rows without an ID creates duplicates: import only the rows that have an ID, or send an Odoo export with "External ID" + "Internal Reference" and run `node scripts/odoo/make-import.mjs --ids <file>`. Other sheets: `Existing in Odoo` (what changed), `Cross-reference` (Internal Reference <-> website / PDF code), `Notes`. Website and PDF still show LOTO-xxx codes.

## Odoo import file v2 (6 Oct)
`../LOTO/LOTO_Odoo_Import_v2.xlsx` (builder `scripts/odoo/make-import-v2.mjs`, check `scripts/odoo/verify-import-v2.mjs`; internal). Template columns only (no ID column). Reads the branch exports in `../23.7.4` as the current Odoo state: existing rows keep their Public Reference and Product Category/ID, Internal Reference becomes the catalogue code. 858 rows = 125 existing + 733 new; new SKUs numbered after each branch maximum (23.7.4.4 starts at .11, 23.7.4.1 at .2, .6 / .11 / 23.2 at .1). 170 Odoo items in the folder that are not in the catalogue are left out (sheet "Odoo items not in catalogue"). Without an External ID Odoo cannot update existing rows (they would be created again): run with `--ids <export with External ID>` to add the ID column.

## Catalogue v2 (6 Oct)
New layout (cover band, 11 full-page section openers, photo cards with "From" price, name-based tables). Core rules: every row prints the **Odoo product name** and the **Public Reference** from `LOTO_Odoo_Import_v2.xlsx`; Internal Reference never printed. Names with a producer / product-line / part number are cleaned for print only (`../lockout-tagout-catalogue/build/names-sanitised.txt`, 37 names; they still differ from Odoo until renamed there). Rebuild: `2-prepare-data.mjs`, `3-render.mjs --preview`, `4-verify.mjs` (needs pdftotext on PATH; checks every Public Reference/name/price once in body and index, no producer or internal reference text). EN 62 pages / 5.3 MB, VI 61 pages / 5.5 MB. Photos unchanged (see `LOTO_PDF_Catalogue_Audit.xlsx`).

## Odoo import v3 + catalogue v6 (9 Oct)
Rules in `memory/loto-odoo-workflow-rules.md` (smallest MSC branch, HANDYMAN. internal refs, name rule, footer with address + links). `../LOTO/LOTO_Odoo_Import_v3.xlsx` (builder `scripts/odoo/make-import-v3.mjs` from `make-import-v2.mjs` + `patch-v3.mjs`; check `verify-import-v3.mjs`): existing items in a wrong branch are renumbered inside the right one (sheet "Public Reference moves"), every Internal Reference is PRODUCER.<code>, the user's pre-typed Public References in `LOTO/23.7.4/23.7.4.10.xlsx` (rows with blank name) are honoured for the 10 new .10 SKUs. Catalogue PDFs read Import v3 (sheet 5 = Cross-reference), footer on every page has address and mailto / website / wa.me links.

## Catalogue v12: new structure (11 Oct)
Rebuilt from `LOTO-catalogue-structure.txt`: cover, 3 intro pages (lockout tagout means a lot, section map, common equipment by industry), two-level contents, 8 sections (padlocks, group lockout, kits, stations, storage, devices, additional devices, tagout), index, back cover. Structure + bilingual copy: `../lockout-tagout-catalogue/scripts/structure.mjs` (every product type is claimed once; build fails otherwise). Layout: compact group cards (small 3-column cards, wide cards with photo column + table), guidance blocks. Build: `2-prepare-data.mjs`, `7-extra-images.mjs` (supplied images), `3-render.mjs`, `4-verify.mjs`, `8-image-risk.mjs` -> `LOTO/LOTO_Catalogue_Image_Risk_List.xlsx`. No letters or numbers in headings. 49 pages, EN 4.4 MB / VI 4.6 MB.

## Catalogue v13: open layout (11 Oct)
Framed cards, tinted boxes and tilted tiles removed. Groups are open: floating photo, bold title, bullets, navy-header table (`template/catalogue-v4.css`, last stylesheet). Small groups flow into three independent columns (shortest first); large groups are photo + text above a full-width table; section openers lose the white list card. 53 pages, EN 4.0 MB / VI 4.1 MB.

## Catalogue v14 (11 Oct)
No "From $x". Brady photos reused as they are (re-extracted at 360 dpi, max 1600 px; no painting over brand marks; every group has its own photo except where Brady has none: kits share the closest kit shots, fire alarm kit has none). Layout balance: small groups are placed in bands of 2-3 columns chosen so the columns can be levelled (photo areas grow to the picture's real height); a group that cannot be levelled stands alone full width; a leftover single group is never orphaned; `fillPages()` spends leftover page height on table rows, wide photos, bands and gaps. Audit with `node scripts/layout-check.mjs en|vi`. 53 pages EN / 52 VI, 5.8 / 5.9 MB.

## Catalogue v15 (11 Oct): no prices
No price column, no price wording (cover, intro, back cover, tables, index). Tables are Public Reference + product name only. `4-verify.mjs` now fails if a price appears. Rule: the printed catalogue carries no prices; prices live on the website only.

## Catalogue v16: picture galleries (10 Oct)
Each group now shows 2-9 Brady pictures (`scripts/gallery.mjs`: lifestyle hero + close-ups + variant shots, curated on the contact sheets; mosaic on wide groups, hero + 3 thumbnails on small cards, picture strip in the padlock features block). 295 photos used (was 116). Web photos 640 px / q0.78. 52 pages EN / 54 VI, 11 MB. Risk list has one row per picture.

## Catalogue v18: Brady-style tables (10 Oct)
Tables are Ref. | Description | Color | Keying | Qty. (`scripts/table-attrs.mjs` splits each Odoo name; words shared by a group go to an italic caption under the group title; the brand prefix is not repeated). The full Odoo name is printed in the index only. `4-verify.mjs` checks every printed attribute and caption. Sections that would end on a nearly empty page are paginated again tighter (`tight1/2`). 49 pages EN / 47 VI.

## Landing page rebuilt on the Calibration Gas template (7 Dec)
Same theme and layout as `calibration-gas` (read-only reference): Inter + Oswald, header (SEARCH · PRODUCTS · CATALOGUE · NEED SUPPORT?), hero with photo + two facts, "Why Handyman" story strip, search card, one-step-at-a-time wizard (`purchase-stepper.js`, steps rebuilt from the visible ones), ZaloPay Gateway only, footer with legal row, closing sales line. Vietnamese is the default language (`?lang=en` for English). Previous version: `../lockout-tagout-old-landing`.
- **Products:** the 1,005 rows of `LOTO/LOTO_and_devices_23.7.4_full_catalog_price_blank.xlsx`. `node scripts/loto/apply-book.mjs` (needs the catalogue builder's `build/data-*.json`) -> `data-source/loto-book.json`, then `node scripts/build-loto-data.mjs`, then `node scripts/loto/copy-item-photos.mjs` and build again. Product code shown = Public Reference; every name starts with Handyman.
- **Prices:** 227 from the book, 778 estimated (list in `docs/price-estimates-loto.csv`); the site shows list x 0.9.
- **Photos:** hero + story tiles from `LOTO/LOTO image for catalogue` (`../lockout-tagout-catalogue/scripts/9-site-images.mjs`); 225 products have their own photo (user files + Odoo thumbnails), the rest show "Image unavailable". Brady photos are NOT used on the site.
- **Open:** hero and story photos show third-party marks in places (Brady tags, Quincy compressor); slogan pictures not supplied; Vietnamese copy needs review.

## Thumbnails for every product (8 Dec)
Supersedes the earlier note "Brady photos are NOT used on the site": on the user request that no product has a blank thumbnail, 627 products now show a third-party catalogue picture as a stand-in, 153 show our photo of a sister product, 225 their own. List per product: `docs/product-photos-loto.csv`. Rebuild: `scripts/loto/copy-item-photos.mjs`, then `scripts/build-loto-data.mjs`.

## Sharper pictures (8 Dec)
`../lockout-tagout-catalogue/scripts/1c-gs-photos.mjs` cuts 46 GS-range pictures from the Globalite catalogues (run after 1b, then copy-item-photos.mjs and build-loto-data.mjs). The Brady PDF images are only 80-200 px at source, so those stay soft until better originals are supplied.

## Product pictures replaced from the web (8 Dec, user authorised)
Build order in `../lockout-tagout-catalogue`: 1b, 1c, 1d (Globalite site, saved by 9a/9b), 1e (BOZZYS pictures + drawn tags/signs); then copy-item-photos.mjs and build-loto-data.mjs here. Counts: Globalite 629, BOZZYS 128, drawn 85, Globalite PDF 41, own 34, Brady catalogue 88. Some colours are recoloured from the red picture. 60 products still have a low-resolution picture: `../LOTO/LOTO_Photos_still_needed.csv`. The PDF catalogue has not been rebuilt with these pictures. Permission to publish BOZZYS pictures has not been obtained.

## Pictures load from GitHub raw
- All site pictures now load from `raw.githubusercontent.com/thanhtrucNG/lockout-tagout/main/` (setting: `data-source/image-host.json`). Fonts and catalogue PDFs stay with the site.
- A new or changed picture shows only after it is committed and pushed (GitHub caches for about 5 minutes).
- Move to another host or back: `node scripts/set-image-host.mjs <https address>` or `--local`. The host needs the same `assets/` and `src/assets/` folders.
- Keep the picture files in the repository: the links point at them. If the repository is made private, the pictures stop loading.

## Picture files live outside the project
- The 822 picture files were moved to `../lockout-tagout-images` (same folders). `assets/ico` stays.
- Git keeps them in the repository (skip-worktree), so committing does not delete them from GitHub.
- New or changed pictures: `node scripts/pictures.mjs back`, commit and push, then `node scripts/pictures.mjs out`.
- A fresh clone has all pictures; run `out` there to move them again.

## Cleanup
- Unused code, one-off scripts, old docs, tmp/ and 467 unused product pictures were moved to ../lockout-tagout-removed (not deleted).
- tests/product-search.test.mjs still expects old product ids (3 of 10 fail).

## Design step thumbnails
- Design choices always show picture cards. 34 of the 81 products with a design step use one photo for every design; separate photos per design/colour are still needed.

## Our own drawings
- `scripts/loto/drawings/*.svg` are original drawings; `render.mjs <folder>` makes 500 x 500 JPGs. `data-source/photo-overrides.json` ({productId: file}) picks them over the automatic photo.
- First one: red push-button cover for LOTO-SGA-003 to 006 (the clear-cover photo was misleading for "Red cover").

## Catalogue v29 (9 Dec 2026)
- Rebuilt with the new product pictures: 61 pages, 1005 rows, both languages pass the checks. PDFs are about 24 MB each (v28: 15 MB).
- Search tests updated to current product codes; 10 of 10 pass.

## Size step thumbnails
- Each size card shows the picture of its first product (`size-matrix.js`). Sizes of one design usually share one photo.

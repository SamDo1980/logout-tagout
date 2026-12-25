// Prices come straight from the storefront's own catalogue and discount rule, so the
// amount charged can never drift from the price shown. The browser only sends sku + quantity.
import products from "../../src/data/products.json";
import odooData from "./loto-items.json";
import { discounted } from "../../src/lib/pricing.js";

const bySku = new Map(products.map((product) => [product.id, product]));

// rawItems: [{ sku, quantity }, ...] -> { items, subtotal (VND), subtotalUsd }
// Any unknown sku rejects the whole order (empty result) rather than charging for part of a cart.
export function resolveOrderItems(rawItems) {
  const empty = { items: [], subtotal: 0, subtotalUsd: 0 };
  if (!Array.isArray(rawItems)) return empty;

  let subtotal = 0;
  let subtotalUsdCents = 0;
  const items = [];
  for (const raw of rawItems) {
    const product = bySku.get(String(raw?.sku || ""));
    const odoo = product && odooData[product.barcode];
    if (!odoo) return empty;

    const quantity = Math.max(1, Math.round(Number(raw.quantity) || 1));
    const prices = discounted(product.prices);
    const unitPrice = prices.VND;
    const unitUsdCents = Math.round(prices.USD * 100);
    const lineTotal = unitPrice * quantity;
    subtotal += lineTotal;
    subtotalUsdCents += unitUsdCents * quantity;

    items.push({
      sku: product.id, // website id
      publicReference: product.barcode, // the code shown to the customer
      internalReference: odoo.ref, // Odoo "Internal Reference"
      name: odoo.name, // product name in Odoo
      variant: `${product.dimensions_display} · ${product.edition}`,
      quantity,
      unitPrice,
      lineTotal,
      unitPriceUsd: unitUsdCents / 100,
    });
  }

  return { items, subtotal, subtotalUsd: subtotalUsdCents / 100 };
}

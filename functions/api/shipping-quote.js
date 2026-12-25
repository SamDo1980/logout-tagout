import { quoteShipping } from "../_lib/shipping.js";

// POST { currency, items: [{ sku, quantity }], shipping: { city, countryCode, postalCode } }
export async function onRequestPost({ request, env }) {
  let body;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const quote = await quoteShipping(env, { items: body?.items, shipping: body?.shipping, currency: body?.currency });
  return Response.json(quote);
}

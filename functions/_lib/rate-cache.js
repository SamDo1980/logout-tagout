// Remembers FedEx's answers in D1 for 24 hours. The quote shown to the customer and the check made when they
// pay then use the same answer, so a FedEx outage in between does not block the payment.
// Only FedEx's own prices are stored: exchange rate and company support are applied at each quote.
// The table is created on the first write, so there is no migration to run.
const MAX_AGE_MS = 24 * 60 * 60 * 1000;

// What was asked (FedEx account, destination, parcels) -> hash, so no address is stored.
async function cacheKey(request) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify(request)));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function read(db, key) {
  try {
    const row = await db.prepare("SELECT rates FROM shipping_rate_cache WHERE key = ? AND created_at > ?").bind(key, Date.now() - MAX_AGE_MS).first();
    return row ? JSON.parse(row.rates) : null;
  } catch (err) {
    // Expected until the first answer is stored; otherwise FedEx is simply asked again.
    if (!/no such table/i.test(String(err?.message))) console.error("Đọc phí ship đã nhớ lỗi:", err);
    return null;
  }
}

async function write(db, key, rates) {
  try {
    const now = Date.now();
    await db.prepare("CREATE TABLE IF NOT EXISTS shipping_rate_cache (key TEXT PRIMARY KEY, rates TEXT NOT NULL, created_at INTEGER NOT NULL)").run();
    await db.batch([
      db.prepare("DELETE FROM shipping_rate_cache WHERE created_at <= ?").bind(now - MAX_AGE_MS),
      db.prepare("INSERT OR REPLACE INTO shipping_rate_cache (key, rates, created_at) VALUES (?, ?, ?)").bind(key, JSON.stringify(rates), now),
    ]);
  } catch (err) {
    console.error("Lưu phí ship lỗi:", err);
  }
}

// request: everything the price depends on. fetchRates: asks FedEx. Failures and empty answers are never stored.
export async function rememberRates(env, request, fetchRates) {
  if (!env.DB) return fetchRates();
  const key = await cacheKey(request);
  const known = await read(env.DB, key);
  if (known) return known;
  const rates = await fetchRates();
  if (rates.some((rate) => rate.charges.length)) await write(env.DB, key, rates);
  return rates;
}

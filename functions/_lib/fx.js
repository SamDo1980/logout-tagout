// VND per USD at the moment of the quote / order.
// 1. Vietcombank's selling rate (updated through the day)  2. currency-api (daily mid-market rate, free, no attribution)
// 3. SHIPPING_FX_VND_PER_USD in wrangler.toml, so a source being down never blocks an order.
const SOURCES = [
  ["vietcombank", "https://portal.vietcombank.com.vn/Usercontrols/TVPortal.TyGia/pXML.aspx?b=10", async (res) => {
    const tag = (await res.text()).match(/<Exrate[^>]*CurrencyCode="USD"[^>]*>/)?.[0] || "";
    return Number(tag.match(/Sell="([\d.,]+)"/)?.[1].replace(/,/g, ""));
  }],
  ["currency-api", "https://latest.currency-api.pages.dev/v1/currencies/usd.json", async (res) => Number((await res.json()).usd?.vnd)],
];
const REFRESH_MS = 10 * 60 * 1000;
// A source that changes format must not produce absurd fees: reject rates far from the configured one.
const MAX_DRIFT = 0.2;

let cached = null;
export async function vndPerUsd(env) {
  if (cached && cached.expiresAt > Date.now()) return cached.rate;
  const fallback = Number(env.SHIPPING_FX_VND_PER_USD);
  for (const [name, url, read] of SOURCES) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(3000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const rate = await read(res);
      if (!(rate > 0) || (fallback > 0 && Math.abs(rate / fallback - 1) > MAX_DRIFT)) throw new Error(`tỉ giá không hợp lệ: ${rate}`);
      cached = { rate, expiresAt: Date.now() + REFRESH_MS };
      return rate;
    } catch (err) {
      console.error(`Tỉ giá ${name} lỗi: ${err.message}`);
    }
  }
  // Not for long: try the live sources again a minute later.
  cached = { rate: fallback, expiresAt: Date.now() + 60 * 1000 };
  return fallback;
}

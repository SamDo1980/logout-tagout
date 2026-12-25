// FedEx Rate API (rates only: no labels, no pickups). Docs: developer.fedex.com > APIs > Rates and Transit Times.
// Env:
//   FEDEX_ENV               "live" for production; anything else = sandbox
//   FEDEX_API_KEY           secret: project API key (client_id)
//   FEDEX_SECRET_KEY        secret: project secret key (client_secret)
//   FEDEX_ACCOUNT_NUMBER    secret: 9-digit FedEx shipping account, gives the company's negotiated rates
// The warehouse address (origin) comes from SHIPPING in src/data/products.js.
// FEDEX_API_BASE: only for local testing against a mock server.
const apiBase = (env) => env.FEDEX_API_BASE || (env.FEDEX_ENV === "live" ? "https://apis.fedex.com" : "https://apis-sandbox.fedex.com");

export const fedexConfigured = (env) => Boolean(env.FEDEX_API_KEY && env.FEDEX_SECRET_KEY && env.FEDEX_ACCOUNT_NUMBER);

// US / CA rates need a 2-letter state code; the checkout stores the full name.
const STATE_CODES = {
  US: { Alabama: "AL", Alaska: "AK", Arizona: "AZ", Arkansas: "AR", California: "CA", Colorado: "CO", Connecticut: "CT", Delaware: "DE",
    "District of Columbia": "DC", Florida: "FL", Georgia: "GA", Hawaii: "HI", Idaho: "ID", Illinois: "IL", Indiana: "IN", Iowa: "IA",
    Kansas: "KS", Kentucky: "KY", Louisiana: "LA", Maine: "ME", Maryland: "MD", Massachusetts: "MA", Michigan: "MI", Minnesota: "MN",
    Mississippi: "MS", Missouri: "MO", Montana: "MT", Nebraska: "NE", Nevada: "NV", "New Hampshire": "NH", "New Jersey": "NJ",
    "New Mexico": "NM", "New York": "NY", "North Carolina": "NC", "North Dakota": "ND", Ohio: "OH", Oklahoma: "OK", Oregon: "OR",
    Pennsylvania: "PA", "Rhode Island": "RI", "South Carolina": "SC", "South Dakota": "SD", Tennessee: "TN", Texas: "TX", Utah: "UT",
    Vermont: "VT", Virginia: "VA", Washington: "WA", "West Virginia": "WV", Wisconsin: "WI", Wyoming: "WY" },
  CA: { Alberta: "AB", "British Columbia": "BC", Manitoba: "MB", "New Brunswick": "NB", "Newfoundland and Labrador": "NL",
    "Northwest Territories": "NT", "Nova Scotia": "NS", Nunavut: "NU", Ontario: "ON", "Prince Edward Island": "PE", Quebec: "QC",
    Saskatchewan: "SK", Yukon: "YT" },
};

// Error carrying which step FedEx refused ("login" / "rates"), the HTTP status and FedEx's own codes.
function fedexError(step, res, json) {
  const label = step === "login" ? "đăng nhập" : "báo giá";
  const error = new Error(`FedEx ${label} lỗi: ${res.status} ${JSON.stringify(json.errors || json)}`);
  error.fedexErrors = Array.isArray(json.errors) ? json.errors : [];
  error.fedexDetail = { step, status: res.status, codes: error.fedexErrors.map((e) => String(e.code)) };
  return error;
}

// FedEx (the sandbox above all) often answers 500 / 503 and then works on the very next try, so those
// and network failures are retried; 4xx answers are final. No new try starts after RETRY_UNTIL_MS.
const RETRY_DELAYS_MS = [300, 600, 1200];
const RETRY_UNTIL_MS = 8000;
async function fetchWithRetry(url, init) {
  const startedAt = Date.now();
  for (let attempt = 0; ; attempt++) {
    const last = attempt >= RETRY_DELAYS_MS.length || Date.now() - startedAt > RETRY_UNTIL_MS;
    try {
      const res = await fetch(url, { ...init, signal: AbortSignal.timeout(6000) });
      if (res.status < 500 || last) return res;
      await res.body?.cancel();
    } catch (err) {
      if (last) throw err;
    }
    await new Promise((resolve) => setTimeout(resolve, RETRY_DELAYS_MS[attempt]));
  }
}

// One OAuth token per Worker isolate, reused until shortly before it expires (FedEx gives ~1 hour).
let cachedToken = null;
async function accessToken(env) {
  const key = `${apiBase(env)}|${env.FEDEX_API_KEY}`;
  if (cachedToken?.key === key && cachedToken.expiresAt > Date.now()) return cachedToken.value;
  const res = await fetchWithRetry(`${apiBase(env)}/oauth/token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "client_credentials", client_id: env.FEDEX_API_KEY, client_secret: env.FEDEX_SECRET_KEY }),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || !json.access_token) throw fedexError("login", res, json);
  cachedToken = { key, value: json.access_token, expiresAt: Date.now() + (Number(json.expires_in || 3600) - 120) * 1000 };
  return json.access_token;
}

// FedEx uses a few non-ISO currency codes.
const FEDEX_CURRENCY = { GBP: "UKL", CHF: "SFR", JPY: "JYE", SGD: "SID" };
const fromFedexCurrency = (code) => Object.entries(FEDEX_CURRENCY).find(([, value]) => value === code)?.[0] || code;

// Ask FedEx for every service it offers for this shipment.
// packages: [{ count, weightKg, lengthCm, widthCm, heightCm }]
// commodities (international only): [{ description, quantity, weightKg, valueUsd }]
// Returns [{ service, name, transitDays, charges: [{ amount, currency, account: bool }] }]
export async function fedexRates(env, { origin, recipient, packages, commodities, preferredCurrency }) {
  const shipperCountry = origin.countryCode;
  const international = recipient.countryCode !== shipperCountry;
  const stateCode = STATE_CODES[recipient.countryCode]?.[recipient.city];
  const requestedShipment = {
    shipper: { address: { countryCode: shipperCountry, postalCode: origin.postalCode || undefined, city: origin.city || undefined } },
    recipient: { address: {
      countryCode: recipient.countryCode,
      postalCode: recipient.postalCode || undefined,
      // For US / CA the checkout's "City / Province" is the state, so it goes in stateOrProvinceCode.
      ...(stateCode ? { stateOrProvinceCode: stateCode } : { city: recipient.city || undefined }),
    } },
    pickupType: "DROPOFF_AT_FEDEX_LOCATION",
    rateRequestType: ["ACCOUNT", "LIST", ...(preferredCurrency ? ["PREFERRED"] : [])],
    ...(preferredCurrency ? { preferredCurrency: FEDEX_CURRENCY[preferredCurrency] || preferredCurrency } : {}),
    requestedPackageLineItems: packages.map((p) => ({
      groupPackageCount: p.count,
      weight: { units: "KG", value: p.weightKg },
      dimensions: { length: p.lengthCm, width: p.widthCm, height: p.heightCm, units: "CM" },
    })),
    ...(international ? {
      customsClearanceDetail: {
        // The Rate API accepts only SENDER here (RATE.PAYMENTTYPE.NOTALLOWED otherwise). It is for the
        // quote only: who really pays import duties is set when the shipment is booked.
        dutiesPayment: { paymentType: "SENDER" },
        commodities: commodities.map((c) => ({
          description: c.description,
          quantity: c.quantity,
          quantityUnits: "PCS",
          weight: { units: "KG", value: c.weightKg },
          customsValue: { amount: c.valueUsd, currency: "USD" },
        })),
      },
    } : {}),
  };

  const res = await fetchWithRetry(`${apiBase(env)}/rate/v1/rates/quotes`, {
    method: "POST",
    headers: { Authorization: `Bearer ${await accessToken(env)}`, "Content-Type": "application/json", "X-locale": "en_US" },
    body: JSON.stringify({
      accountNumber: { value: env.FEDEX_ACCOUNT_NUMBER },
      rateRequestControlParameters: { returnTransitTimes: true },
      requestedShipment,
    }),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw fedexError("rates", res, json);

  return (json.output?.rateReplyDetails || []).map((detail) => ({
    service: detail.serviceType,
    name: detail.serviceName || detail.serviceType,
    transitDays: transitDays(detail),
    charges: (detail.ratedShipmentDetails || [])
      .map((rated) => ({
        amount: Number(rated.totalNetCharge ?? rated.totalNetFedExCharge),
        currency: fromFedexCurrency(rated.currency || rated.shipmentRateDetail?.currency),
        account: /ACCOUNT/.test(rated.rateType || ""),
      }))
      .filter((charge) => charge.amount > 0 && charge.currency),
  }));
}

const TRANSIT_WORDS = { ONE: 1, TWO: 2, THREE: 3, FOUR: 4, FIVE: 5, SIX: 6, SEVEN: 7, EIGHT: 8, NINE: 9, TEN: 10 };
function transitDays(detail) {
  const raw = detail.commit?.transitDays?.minimumTransitTime || detail.operationalDetail?.transitTime || detail.commit?.transitTime || "";
  const word = String(raw).replace(/_DAYS?$/, "");
  return TRANSIT_WORDS[word] ?? null;
}

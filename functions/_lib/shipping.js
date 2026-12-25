// Shipping fee: Viettel Post inside Vietnam, FedEx everywhere else. Only the fee is quoted and charged;
// no waybill is booked. The company may cover part of a FedEx fee (SHIPPING_SUBSIDY_CAP_VND / _USD).
import products from "../../src/data/products.json";
import shippingData from "./loto-items.json";
import { discounted } from "../../src/lib/pricing.js";
import { regionByCode } from "../../src/checkout/regions.js";
import { fedexConfigured, fedexRates } from "./fedex.js";
import { hasVtpCredentials, vtpPost } from "./vtp-auth.js";
import { vndPerUsd } from "./fx.js";
import { rememberRates } from "./rate-cache.js";

// Warehouse: 29 Nguyễn Văn Quỳ, Ho Chi Minh City.
const ORIGIN = { countryCode: "VN", city: "Ho Chi Minh", postalCode: "700000" };

// Weight and packed size per product: functions/_lib/loto-items.json (from the Excel file, see
// scripts/odoo/build-shipping-data.mjs). Parcels are split at MAX_PARCEL_KG or MAX_PARCEL_CM3.
const MAX_PARCEL_KG = 20;
const PARCEL_BASE_CM = [40, 30];
const MAX_PARCEL_CM3 = 40 * 30 * 40;

const VTP_SERVICE_NAMES = {
  VTK: "Economy", LCOD: "E-commerce economy", VCN: "Express", NCOD: "E-commerce express", VBAY: "Express saver", VHT: "Rush"
};
const VTP_MAX_BYTES = 150;

const bySku = new Map(products.map((product) => [product.id, product]));
const quantityOf = (raw) => Math.max(1, Math.round(Number(raw?.quantity) || 1));
const round2 = (value) => Math.round(value * 100) / 100;
const roundMoney = (amount, currency) => (currency === "VND" ? Math.round(amount) : round2(amount));

// rawItems: [{ sku, quantity }] -> { weightKg, packages (FedEx parcels), commodities } or null.
export function shipmentFor(rawItems) {
  let totalKg = 0, totalCm3 = 0, count = 0, stackedCm = 0, longest = 0, widest = 0;
  const commodities = [];
  for (const raw of Array.isArray(rawItems) ? rawItems : []) {
    const product = bySku.get(String(raw?.sku || ""));
    const packed = product && shippingData[product.barcode];
    if (!packed) return null;
    const quantity = quantityOf(raw);
    const [length, width, height] = packed.cm;
    totalKg += packed.kg * quantity;
    totalCm3 += length * width * height * quantity;
    count += quantity;
    stackedCm += height * quantity;
    longest = Math.max(longest, length);
    widest = Math.max(widest, width);
    commodities.push({
      description: "Lockout tagout safety device",
      quantity,
      weightKg: round2(packed.kg * quantity),
      valueUsd: round2(discounted(product.prices).USD * quantity),
    });
  }
  if (!count) return null;
  const parcels = Math.max(1, Math.ceil(totalKg / MAX_PARCEL_KG), Math.ceil(totalCm3 / MAX_PARCEL_CM3));
  // A few units are stacked on their own footprint; more than that fills a 40 x 30 carton.
  const stack = Math.ceil(stackedCm / parcels);
  const [lengthCm, widthCm, heightCm] = stack <= 40
    ? [longest, widest, stack]
    : [...PARCEL_BASE_CM, Math.ceil(totalCm3 / parcels / (PARCEL_BASE_CM[0] * PARCEL_BASE_CM[1]))];
  const parcelKg = Math.max(0.1, round2(totalKg / parcels));
  return {
    weightKg: round2(parcelKg * parcels),
    packages: [{ count: parcels, weightKg: parcelKg, lengthCm, widthCm, heightCm }],
    commodities,
  };
}

const vtpCodes = (env) => [...new Set(String(env.VTP_SERVICES || "").split(",").map((code) => code.trim()).filter(Boolean))];

// Every Viettel Post service listed in VTP_SERVICES that accepts this address.
async function viettelPostQuote(env, { shipment, shipping, items, currency }) {
  const codes = vtpCodes(env);
  if (!env.VTP_SENDER_ADDRESS || !codes.length || !hasVtpCredentials(env)) return { available: false, reason: "not_configured" };

  const street = String(shipping.address || "").trim();
  // Viettel Post reads Vietnamese addresses, whatever language the page is in.
  const province = regionByCode("VN", shipping.cityCode)?.name_vi || String(shipping.city || "").trim();
  if (!street || !province) return { available: false, reason: "address" };
  const receiver = `${street}, ${province}`;
  if (new TextEncoder().encode(receiver).length > VTP_MAX_BYTES) return { available: false, reason: "address_too_long" };

  const goodsVnd = items.reduce((sum, raw) => sum + discounted(bySku.get(String(raw.sku)).prices).VND * quantityOf(raw), 0);
  const [pack] = shipment.packages;
  const results = await Promise.allSettled(codes.map(async (code) => {
    const { json } = await vtpPost(env, "/v2/order/getPriceNlp", {
      SENDER_ADDRESS: env.VTP_SENDER_ADDRESS,
      RECEIVER_ADDRESS: receiver,
      PRODUCT_TYPE: "HH",
      PRODUCT_WEIGHT: Math.round(shipment.weightKg * 1000),
      PRODUCT_PRICE: goodsVnd,
      MONEY_COLLECTION: 0,
      NATIONAL_TYPE: 1,
      PRODUCT_LENGTH: pack.lengthCm,
      PRODUCT_WIDTH: pack.widthCm,
      PRODUCT_HEIGHT: pack.heightCm * pack.count,
      ORDER_SERVICE: code,
      ORDER_SERVICE_ADD: "",
    });
    const fee = Number(json?.data?.MONEY_TOTAL);
    if (json?.error || json?.status !== 200 || !(fee >= 0)) throw new Error(`Viettel Post ${code}: ${JSON.stringify(json?.message)}`);
    return { code, fee: Math.round(fee) };
  }));
  results.filter((result) => result.status === "rejected").forEach((result) => console.error(result.reason?.message || result.reason));
  const priced = results.filter((result) => result.status === "fulfilled").map((result) => result.value).sort((a, b) => a.fee - b.fee);
  if (!priced.length) return { available: false, reason: "carrier_error" };

  // USD is always needed too: PayPal charges USD also when the page shows VND.
  const usdFx = await vndPerUsd(env);
  const fx = currency === "USD" ? usdFx : 1;
  if (!(usdFx > 0)) return { available: false, reason: "not_configured" };
  return {
    available: true,
    currency,
    options: priced.map(({ code, fee }) => {
      const shown = roundMoney(fee / fx, currency);
      return { carrier: "viettelpost", service: `VTP_${code}`, name: `Viettel Post · ${VTP_SERVICE_NAMES[code] || code}`, transitDays: null, carrierFee: shown, subsidy: 0, customerFee: shown, customerFeeVnd: fee, customerFeeUsd: round2(fee / usdFx) };
    }),
  };
}

// The price the company actually pays (account rate), in the page's currency if FedEx gave it.
function feeIn(charges, currency, fx) {
  const ordered = [...charges].sort((a, b) => Number(b.account) - Number(a.account));
  const exact = ordered.find((charge) => charge.currency === currency);
  if (exact) return exact.amount;
  const other = ordered.find((charge) => ["VND", "USD"].includes(charge.currency));
  if (!other || !(fx > 0)) return null;
  return currency === "VND" ? other.amount * fx : other.amount / fx;
}

const subsidyCap = (env, currency) => Math.max(0, Number(env[`SHIPPING_SUBSIDY_CAP_${currency}`]) || 0);

async function fedexQuote(env, { shipment, shipping, countryCode, currency }) {
  if (!fedexConfigured(env)) return { available: false, reason: "not_configured" };
  let rates;
  try {
    const request = {
      origin: ORIGIN,
      recipient: {
        countryCode,
        // US / CA: fedex.js turns the English state name into its 2-letter code.
        city: String(regionByCode(countryCode, shipping.cityCode)?.name_en || shipping.city || "").slice(0, 35),
        postalCode: String(shipping.postalCode || "").trim().slice(0, 10),
      },
      packages: shipment.packages,
      commodities: shipment.commodities,
      // Always USD: asking for VND returns no usable prices. feeIn() converts when needed.
      preferredCurrency: "USD",
    };
    // FedEx's answer is reused for 24 hours for the same parcels, destination and FedEx account.
    rates = await rememberRates(env, { ...request, fedexEnv: env.FEDEX_ENV, account: env.FEDEX_ACCOUNT_NUMBER }, () => fedexRates(env, request));
  } catch (err) {
    console.error(err);
    const postal = (err.fedexErrors || []).some((e) => /POSTAL/i.test(`${e.code} ${e.message}`));
    return { available: false, reason: postal ? "postal_code" : "carrier_error", detail: err.fedexDetail || { step: "network" } };
  }

  const fx = await vndPerUsd(env);
  const priceIn = (rate, target) => {
    const raw = feeIn(rate.charges, target, fx);
    if (raw == null) return null;
    const carrierFee = roundMoney(raw, target);
    const subsidy = roundMoney(Math.min(subsidyCap(env, target), carrierFee), target);
    return { carrierFee, subsidy, customerFee: roundMoney(carrierFee - subsidy, target) };
  };
  const options = rates
    .map((rate) => {
      const price = priceIn(rate, currency), vnd = priceIn(rate, "VND"), usd = priceIn(rate, "USD");
      return price && vnd && usd && { carrier: "fedex", service: rate.service, name: rate.name, transitDays: rate.transitDays, ...price, customerFeeVnd: vnd.customerFee, customerFeeUsd: usd.customerFee };
    })
    .filter(Boolean)
    .sort((a, b) => a.carrierFee - b.carrierFee);

  return options.length ? { available: true, currency, options } : { available: false, reason: "no_service" };
}

// customerFeeVnd: the same fee as charged by ZaloPay, which takes VND whatever currency the page shows.
// -> { available: true, currency, options: [{ carrier, service, name, transitDays, carrierFee, subsidy, customerFee, customerFeeVnd, customerFeeUsd }] }
//  | { available: false, reason }
export async function quoteShipping(env, { items, shipping, currency }) {
  if (!["VND", "USD"].includes(currency)) return { available: false, reason: "currency" };
  const countryCode = String(shipping?.countryCode || "").toUpperCase();
  if (!/^[A-Z]{2}$/.test(countryCode)) return { available: false, reason: "address" };
  const shipment = shipmentFor(items);
  if (!shipment) return { available: false, reason: "empty" };
  try {
    return countryCode === ORIGIN.countryCode
      ? await viettelPostQuote(env, { shipment, shipping, items, currency })
      : await fedexQuote(env, { shipment, shipping, countryCode, currency });
  } catch (err) {
    console.error(err);
    return { available: false, reason: "carrier_error" };
  }
}

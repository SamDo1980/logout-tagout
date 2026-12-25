import { countryByCode, countryByName } from './countries.js';
import { hasRegionList, regionByCode } from './regions.js';
import { vatOf } from '../lib/pricing.js';
export const DRAFT_KEY = 'lockout-tagout.order-draft.v1';
export const CUSTOMER_FIELDS = ['fullName', 'company', 'email', 'phone', 'taxCode'];
// Company and tax code are needed only when the customer asks for a VAT invoice (optional checkbox).
const INVOICE_FIELDS = ['company', 'taxCode'];
// cityProvinceCode: picked region (listed countries only); cityProvinceCountry: country the City / Province was entered for.
export const SHIPPING_FIELDS = ['country', 'countryCode', 'cityProvince', 'cityProvinceCode', 'cityProvinceCountry', 'address', 'postalCode'];
const INTERNAL_SHIPPING_FIELDS = ['countryCode', 'cityProvinceCode', 'cityProvinceCountry'];
// Optional: FedEx asks for a postal code only where the destination country uses them.
const OPTIONAL_SHIPPING_FIELDS = [...INTERNAL_SHIPPING_FIELDS, 'postalCode'];
// Orders are always paid in full (the deposit option was removed 2026-10-03). The payload keeps
// `amountOption: 'full'` so the payment service receives the same order shape as before.
export const AMOUNT_OPTION = 'full';
export const PAYMENT_METHODS = ['card', 'paypal', 'zalopay', 'bank_transfer'];
// Both methods are offered on both pages. ZaloPay always charges VND and PayPal always charges USD (it cannot take VND).
// Keep in step with METHOD_CURRENCY in functions/_lib/payments.js.
const METHOD_CURRENCIES = {};
const CHARGE_CURRENCY = { zalopay: 'VND', paypal: 'USD' };
// Goods + VAT in `currency`. VAT is rounded per line in the smallest unit (dong / cent), as the server does.
function goodsTotals(items, currency) {
  const factor = currency === 'VND' ? 1 : 100;
  let goods = 0, vat = 0;
  for (const item of items) {
    const line = Math.round(item.prices[currency] * factor) * item.quantity;
    goods += line; vat += vatOf(line);
  }
  return { goods: goods / factor, vat: vat / factor, total: (goods + vat) / factor };
}
export const methodOffered = (method, currency) => METHOD_CURRENCIES[method]?.includes(currency) ?? true;
const cleanFields = (value, fields) => Object.fromEntries(fields.map(key => [key, typeof value?.[key] === 'string' ? value[key].slice(0, 500) : '']));

export function restoreDraft(storage) {
  let saved;
  try { saved = JSON.parse(storage?.getItem(DRAFT_KEY)); } catch { /* Session-only draft. */ }
  const shipping = cleanFields(saved?.shipping, SHIPPING_FIELDS);
  const country = countryByCode(shipping.countryCode) || (!shipping.countryCode && countryByName(shipping.country));
  if (country) { shipping.countryCode = country.code; shipping.country = country.name; }
  // A City / Province saved for a different country (or an unknown region) is not restored.
  if (shipping.cityProvinceCountry && shipping.cityProvinceCountry !== shipping.countryCode) Object.assign(shipping, { cityProvince: '', cityProvinceCode: '', cityProvinceCountry: '' });
  if (shipping.cityProvinceCode && !regionByCode(shipping.countryCode, shipping.cityProvinceCode)) shipping.cityProvinceCode = '';
  return {
    customer: cleanFields(saved?.customer, CUSTOMER_FIELDS),
    shipping,
    wantsInvoice: saved?.wantsInvoice === true,
    method: PAYMENT_METHODS.includes(saved?.method) ? saved.method : null,
  };
}

export function validateContact(customer, shipping, wantsInvoice = false) {
  const errors = {};
  for (const key of [...CUSTOMER_FIELDS.filter(key => wantsInvoice || !INVOICE_FIELDS.includes(key)), ...SHIPPING_FIELDS.filter(key => !OPTIONAL_SHIPPING_FIELDS.includes(key))]) {
    if (!(customer[key] ?? shipping[key] ?? '').trim()) errors[key] = 'Required field';
  }
  if (wantsInvoice) {
    if (customer.company?.trim() && !/[\p{L}\p{N}]/u.test(customer.company)) errors.company = 'Enter a valid value';
    // Vietnamese tax codes (MST) are 10 digits, or 10 + 3 for a branch; other countries vary, so
    // there only something that looks like a registration number (4–20 letters / digits) is required.
    const taxCode = customer.taxCode?.trim() ?? '';
    const valid = shipping.countryCode === 'VN' ? /^\d{10}(-?\d{3})?$/.test(taxCode) : /^[\p{L}\p{N}][\p{L}\p{N} ./-]{3,19}$/u.test(taxCode);
    if (taxCode && !valid) errors.taxCode = shipping.countryCode === 'VN' ? 'Enter a valid tax code (10 or 13 digits)' : 'Enter a valid tax code';
  }
  if (customer.email?.trim() && !/^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$/.test(customer.email.trim())) errors.email = 'Enter a valid email address';
  const phone = customer.phone?.trim() ?? '';
  const digits = phone.replace(/\D/g, '');
  if (phone && (!/^\+?[\d\s().-]+$/.test(phone) || digits.length < 7 || digits.length > 15)) errors.phone = 'Enter a valid international phone number';
  for (const [key, value] of [['fullName', customer.fullName], ['address', shipping.address], ['cityProvince', shipping.cityProvince]]) {
    if (value?.trim() && !/[\p{L}\p{N}]/u.test(value)) errors[key] = 'Enter a valid value';
  }
  const postalCode = shipping.postalCode?.trim() ?? '';
  if (postalCode && !/^[A-Za-z0-9][A-Za-z0-9 -]{1,9}$/.test(postalCode)) errors.postalCode = 'Enter a valid postal code';
  if (!countryByCode(shipping.countryCode) || countryByCode(shipping.countryCode)?.name !== shipping.country) errors.country = 'Select a country from the list';
  // Listed countries: City / Province must be one of that country's regions, picked from the list.
  if (shipping.cityProvince?.trim() && hasRegionList(shipping.countryCode) && !regionByCode(shipping.countryCode, shipping.cityProvinceCode)) errors.cityProvince = 'Select a province from the list';
  return errors;
}

// shippingOption: the carrier option the customer picked, or null while there is no fee yet (payment stays locked).
export function buildOrderDraft(items, fields, currency, session = {}, shippingOption = null) {
  const factor = currency === 'VND' ? 1 : 100;
  const orderItems = items.map(item => ({
    barcode: item.id, displayName: item.display_name,
    size: item.dimensions, edition: item.edition, quantity: item.quantity,
    unitPrice: item.prices[currency], lineSubtotal: Math.round(item.prices[currency] * factor) * item.quantity / factor,
  }));
  const { goods: merchandiseSubtotal, vat, total: goodsWithVat } = goodsTotals(items, currency);
  const add = (a, b, unit) => unit === 'VND' ? a + b : Math.round((a + b) * 100) / 100;
  const shippingFee = shippingOption?.customerFee ?? 0;
  const amountDueNow = add(goodsWithVat, shippingFee, currency);
  // What the gateway really takes: as shown, except ZaloPay on the USD page (VND) and PayPal on the VND page (USD).
  const chargeCurrency = CHARGE_CURRENCY[fields.method] ?? currency;
  const converted = chargeCurrency !== currency;
  const chargeFee = !converted ? shippingFee : (chargeCurrency === 'VND' ? shippingOption?.customerFeeVnd : shippingOption?.customerFeeUsd) ?? 0;
  const charge = { currency: chargeCurrency, shippingFee: chargeFee,
    amount: converted ? add(goodsTotals(items, chargeCurrency).total, chargeFee, chargeCurrency) : amountDueNow };
  return {
    orderId: session.orderId ?? null, currency, items: orderItems,
    // The tax code is sent only with an invoice request (it stays in the form if the box is unticked).
    customer: { ...cleanFields(fields.customer, CUSTOMER_FIELDS), ...(fields.wantsInvoice ? {} : { taxCode: '' }) },
    shipping: { ...cleanFields(fields.shipping, SHIPPING_FIELDS), ...(shippingOption
      ? { feeStatus: 'quoted', carrier: shippingOption.carrier, service: shippingOption.service, serviceName: shippingOption.name,
        fee: shippingOption.customerFee, carrierFee: shippingOption.carrierFee, subsidy: shippingOption.subsidy }
      : { feeStatus: 'to_be_confirmed', carrier: null, service: null, serviceName: null, fee: null, carrierFee: null, subsidy: null }) },
    vatInvoice: fields.wantsInvoice === true,
    merchandiseSubtotal, vat,
    payment: {
      amountOption: AMOUNT_OPTION, amountDueNow, charge,
      method: fields.method, status: session.status ?? 'idle',
      transactionId: session.transactionId ?? null, amountPaid: session.amountPaid ?? null,
    },
  };
}

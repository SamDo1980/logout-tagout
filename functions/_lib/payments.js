import { createPaymentKit, PaymentError, zalopayProvider, paypalProvider } from "../../payment-kit/server/index.js";
import { resolveOrderItems } from "./catalog.js";
import { vatOf } from "../../src/lib/pricing.js";
import { nextOrderId } from "./order-id.js";
import { handlePaymentSuccess } from "./order-success.js";
import { quoteShipping } from "./shipping.js";

// Currency each payment method charges in (must match the provider's currency()).
const METHOD_CURRENCY = { zalopay: "VND", paypal: "USD" };

// The exchange rate is live, so a fee may move a little between the quote and the payment.
const FEE_TOLERANCE = 0.02;

// ZALOPAY_TEST_AMOUNT (wrangler.toml): while it is set, every Zalopay payment takes only this many đồng, to
// record or try a real payment. The page keeps showing the full price. Remove it before selling.
const zalopayTestAmount = (env) => Math.max(0, Math.round(Number(env.ZALOPAY_TEST_AMOUNT) || 0));

export const payments = createPaymentKit({
  providers: { zalopay: zalopayProvider(), paypal: paypalProvider() },
  returnPath: "/#order-payment",
  returnPagePath: "/api/payment-return",
  nextOrderId,
  onPaid: handlePaymentSuccess,

  async prepareOrder(body, env) {
    const shipping = body.shipping || {};

    const { items, subtotal, subtotalUsd } = resolveOrderItems(body.items);
    if (!items.length) throw new PaymentError("Giỏ hàng trống hoặc sản phẩm không hợp lệ");

    const currency = METHOD_CURRENCY[body.method];
    if (!currency) throw new PaymentError("Phương thức không hỗ trợ");

    // The fee is worked out again here; the fee the customer saw must still match it.
    const quote = await quoteShipping(env, { items: body.items, shipping, currency });
    if (!quote.available) {
      console.error(`Từ chối đơn: chưa có phí ship (${quote.reason})`);
      throw new PaymentError("Chưa có phí vận chuyển cho đơn hàng này, chưa thể thanh toán", 409);
    }
    const current = quote.options.find((option) => option.service === body.shippingService);
    const shownFee = Number(body.shippingFee);
    if (!current || !Number.isFinite(shownFee) || shownFee < 0 || Math.abs(shownFee - current.customerFee) > current.customerFee * FEE_TOLERANCE) {
      console.error(`Từ chối đơn: phí ship không khớp, khách thấy ${body.shippingService} ${body.shippingFee}, hiện tại ${current?.customerFee ?? "không còn dịch vụ"} ${currency}`);
      throw new PaymentError("Phí vận chuyển đã thay đổi, vui lòng chọn lại", 409);
    }
    const customerFee = currency === "VND" ? Math.round(shownFee) : Math.round(shownFee * 100) / 100;

    // VND is what Odoo books (SO, invoice, payment), whichever currency the gateway charges.
    const vatVnd = items.reduce((sum, i) => sum + vatOf(i.lineTotal), 0);
    const feeVnd = currency === "VND" ? customerFee : current.customerFeeVnd;
    const totalVnd = subtotal + vatVnd + feeVnd;
    const usdCents = items.reduce((sum, i) => {
      const line = Math.round(i.unitPriceUsd * 100) * i.quantity;
      return sum + line + vatOf(line);
    }, 0) + Math.round(currency === "USD" ? customerFee * 100 : 0);
    const total = currency === "VND" ? totalVnd : usdCents / 100;

    const units = items.reduce((sum, item) => sum + item.quantity, 0);
    const lines = items.map((i) => `${i.quantity}x ${i.publicReference} (${i.variant})`).join("; ");
    const testAmount = body.method === "zalopay" ? zalopayTestAmount(env) : 0;
    return {
      amounts: { [currency]: testAmount || total },
      ...(testAmount ? { quotedAmount: total } : {}),
      // Shown on the gateway's page; a cart can hold many items, so it stays a short summary.
      description: `LOCKOUT TAGOUT - ${items.length} san pham / ${units} don vi`,
      columns: {
        payment_type: testAmount ? "test" : "full",
        order_total_vnd: totalVnd, // goods + VAT 10% + shipping
        shipping_fee_vnd: feeVnd,
        customer_name: body.customerName || null,
        customer_email: body.customerEmail || null,
        customer_phone: body.customerPhone || null,
        company_name: body.company || null,
        tax_code: body.vatInvoice ? body.taxCode || null : null,
        vat_invoice: body.vatInvoice ? 1 : 0,
        shipping_address: shipping.address || null,
        shipping_city: shipping.city || null,
        shipping_country: shipping.country || null,
        shipping_postal_code: shipping.postalCode || null,
        shipping_carrier: current.carrier,
        shipping_service: current.service,
        shipping_currency: currency,
        shipping_subsidy: current.subsidy,
        shipping_fee_customer: customerFee,
        items_json: JSON.stringify(items),
        note: `${lines}; Ship ${current.name}: khách trả ${customerFee} ${currency}${current.subsidy ? ` (công ty hỗ trợ ${current.subsidy})` : ""}`
      }
    };
  }
});

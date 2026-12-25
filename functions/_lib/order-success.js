import { runAfterPaid, odooSaleOrderStep, googleSheetStep } from "../../payment-kit/server/after-paid/index.js";
import { setOdooResult } from "../../payment-kit/server/orders.js";
import { VAT_PERCENT } from "../../src/lib/pricing.js";

function parseItems(order) {
  try {
    const items = JSON.parse(order.items_json || "[]");
    return Array.isArray(items) ? items : [];
  } catch {
    return [];
  }
}

const CARRIERS = { viettelpost: "Viettel Post", fedex: "FedEx" };

// SO -> confirm -> invoice -> post -> register payment, all in VND; the result is kept in table odoo_sync.
const forwardOrder = runAfterPaid([
  odooSaleOrderStep({
    record: (env, order, result) => setOdooResult(env.DB, order.id, result),
    toSaleOrder: (order, env) => {
      const carrier = CARRIERS[order.shipping_carrier] || "";
      const fee = Number(order.shipping_fee_vnd) || 0;
      return {
        reference: order.id,
        paidAmount: order.order_total_vnd,
        journalId: Number(order.method === "paypal" ? env.ODOO_JOURNAL_PAYPAL : env.ODOO_JOURNAL_ZALOPAY) || null,
        origin: `Website Lockout Tagout ${order.id}`,
        note: [
          order.shipping_service ? `Vận chuyển ${carrier} ${order.shipping_service}: phí ${fee} VND khách đã thanh toán (vận đơn tạo tay)` : "",
          order.currency === "USD" ? `Khách trả ${order.amount} USD qua PayPal; số trên đơn là giá trị VND theo bảng giá` : "",
          order.vat_invoice ? `Yêu cầu xuất hoá đơn VAT — Công ty: ${order.company_name || ""} — MST: ${order.tax_code || ""}` : "",
        ].filter(Boolean).join("\n"),
        customer: {
          name: order.customer_name || order.customer_email || `Khách hàng ${order.id}`,
          email: order.customer_email,
          phone: order.customer_phone,
          company: order.company_name,
          street: order.shipping_address,
          city: order.shipping_city,
          country: order.shipping_country,
        },
        lines: parseItems(order).map((item) => ({
          sku: item.internalReference,
          productName: item.name,
          description: `${item.name} — ${item.variant} [${item.publicReference}]`,
          quantity: item.quantity,
          unitPrice: item.unitPrice,
          taxPercent: VAT_PERCENT,
          taxId: env.ODOO_SALE_TAX_ID,
        })).concat(fee > 0 ? [{
          productName: `Phí vận chuyển ${carrier}`.trim(),
          description: `Phí vận chuyển ${carrier}`.trim(),
          quantity: 1,
          unitPrice: fee,
          // The carrier's fee is charged as quoted: no tax added on top.
          taxPercent: 0,
          taxId: env.ODOO_SHIPPING_TAX_ID,
        }] : []),
      };
    },
  }),

  googleSheetStep({
    toPayload: (order) => ({
      orderId: order.id,
      method: order.method,
      paymentType: "Thanh toán đầy đủ",
      amount: order.order_total_vnd ?? order.amount,
      amountUsd: order.currency === "USD" ? order.amount : "",
      fxRate: "",
      status: order.status,
      customerName: order.customer_name || "",
      customerEmail: order.customer_email || "",
      customerPhone: order.customer_phone || "",
    }),
  }),
]);

// Payments made with ZALOPAY_TEST_AMOUNT are not sales: they stay out of Odoo (which also emails the customer)
// and the Google Sheet.
export const handlePaymentSuccess = async (env, order) => {
  if (order.payment_type === "test") return;
  await forwardOrder(env, order);
};

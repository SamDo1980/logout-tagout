import { createPaymentClient, PaymentClientError, secureURL, openPaymentPopup, onPaymentReturn } from '../../payment-kit/client/payment-client.js';

export { PaymentClientError as PaymentServiceError, secureURL, openPaymentPopup, onPaymentReturn };

const METHODS = ['card', 'paypal', 'zalopay', 'bank_transfer'];
const CACHE_KEY = 'lockout-tagout.payment-order.v1';

export function createPaymentService({ apiBase = null, methods = {} } = {}, fetcher = globalThis.fetch) {
  const client = createPaymentClient({ apiBase, fetcher });
  let current = null;
  try { current = JSON.parse(localStorage.getItem(CACHE_KEY)); } catch {}
  const remember = data => {
    current = data;
    try { localStorage.setItem(CACHE_KEY, JSON.stringify(data)); } catch {}
  };
  const known = orderId => {
    if (current?.orderId !== orderId) throw new PaymentClientError('order_expired');
    return current;
  };
  const paymentResponse = (order, status) => ({
    orderId: order.orderId, transactionId: order.orderId, status,
    currency: order.currency, amountDueNow: order.amountDueNow,
    amountPaid: status === 'confirmed' ? order.amountDueNow : null,
    checkoutURL: order.payUrl
  });

  return {
    configured: client.configured,
    capabilities: Object.fromEntries(METHODS.map(method => [method, client.configured && methods[method] === true])),

    // Carrier quote for the cart and address: { available, options: [...] }.
    async quoteShipping(draft) {
      if (!client.configured) return { available: false, reason: 'not_configured' };
      const { shipping } = draft;
      return client.quoteShipping({
        currency: draft.currency,
        items: draft.items.map(item => ({ sku: item.barcode, quantity: item.quantity })),
        shipping: { address: shipping.address, city: shipping.cityProvince, cityCode: shipping.cityProvinceCode, countryCode: shipping.countryCode, postalCode: shipping.postalCode },
      });
    },

    async createOrderDraft(draft) {
      const { customer, shipping, payment } = draft;
      const result = await client.createOrder({
        method: payment.method,
        customerName: customer.fullName, customerEmail: customer.email, customerPhone: customer.phone,
        company: customer.company || null, taxCode: customer.taxCode || null, vatInvoice: draft.vatInvoice === true,
        shipping: { address: shipping.address, city: shipping.cityProvince, cityCode: shipping.cityProvinceCode, country: shipping.country, countryCode: shipping.countryCode, postalCode: shipping.postalCode },
        shippingService: shipping.service, shippingFee: payment.charge.shippingFee,
        items: draft.items.map(item => ({ sku: item.barcode, quantity: item.quantity })),
      });
      // The server works the total out itself; it must be the charge the customer was shown (quotedAmount:
      // sent when ZALOPAY_TEST_AMOUNT makes the gateway take less than that).
      if (Number(result.quotedAmount ?? result.amount) !== payment.charge.amount || result.currency !== payment.charge.currency) throw new PaymentClientError('shipping_changed');
      remember({ orderId: result.orderId, payUrl: result.payUrl, currency: draft.currency, amountDueNow: draft.payment.amountDueNow });
      return { orderId: result.orderId };
    },

    async createPayment(orderId) {
      return paymentResponse(known(orderId), 'pending');
    },

    async getPaymentStatus(orderId, transactionId, options) {
      const order = known(orderId);
      const row = await client.getOrderStatus(orderId, options);
      return paymentResponse(order, row?.status === 'PAID' ? 'confirmed' : row?.status === 'FAILED' ? 'failed' : 'pending');
    },
  };
}

export function validatePaymentResponse(response, draft, transactionId = null) {
  if (!response || !['pending', 'awaiting_confirmation', 'confirmed', 'failed'].includes(response.status)
    || response.orderId !== draft.orderId || typeof response.transactionId !== 'string' || !response.transactionId
    || (transactionId && response.transactionId !== transactionId)
    || response.currency !== draft.currency || response.amountDueNow !== draft.payment.amountDueNow
    || (response.status === 'confirmed' && response.amountPaid !== draft.payment.amountDueNow)) {
    throw new PaymentClientError('invalid_response');
  }
  return response;
}

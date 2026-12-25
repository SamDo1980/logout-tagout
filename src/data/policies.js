import { language } from '../lib/locale.js';

// The sales policies, in the order they are listed. The text (policies-content.js) is copied from
// handypad.handyman.vn: when a new version is published there, copy that file here too.
export const POLICIES = Object.freeze([
  { id: 'privacy', label: 'Privacy Policy' },
  { id: 'shipping', label: 'Shipping Policy' },
  { id: 'refund', label: 'Cancellation and Refund Policy' },
  { id: 'complaints', label: 'Complaint Handling Policy' },
]);

// Pages sit side by side at the site root; the language travels in the URL.
const query = params => { const text = new URLSearchParams({ ...params, ...(language === 'vi' ? { lang: 'vi' } : {}) }).toString(); return text ? `?${text}` : ''; };
export const policyHref = id => `./policies${query(id ? { policy: id } : {})}`;
export const homeHref = (hash = '') => `./${query({})}${hash}`;

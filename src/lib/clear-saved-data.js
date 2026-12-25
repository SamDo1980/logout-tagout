import { t } from './locale.js';

// Everything this site keeps in the browser starts with this prefix: cart, product selection, shipping / invoice
// draft and the last payment attempt (see the *_KEY constants).
const PREFIX = 'lockout-tagout.';

/** Ask, then remove all of this site's saved data from local and session storage and reload the page. */
export function clearSavedData() {
  if (!window.confirm(t('Clear your cart and shipping details from this browser? This cannot be undone.'))) return;
  for (const name of ['localStorage', 'sessionStorage']) {
    try {
      const store = window[name];
      for (const key of Object.keys(store)) if (key.startsWith(PREFIX)) store.removeItem(key);
    } catch { /* Storage blocked: nothing saved to clear. */ }
  }
  // start clean: without the remembered category, search or anchor in the address (the language stays)
  const url = new URL(window.location.href);
  url.searchParams.delete('group');
  url.searchParams.delete('q');
  url.hash = '';
  window.location.replace(url.href);
}

/** Keyboard shortcut: Alt+Shift+C (Option+Shift+C on Mac) clears saved data. Not used by Chrome, Edge,
 *  Firefox or Safari. Works everywhere on the page, also while typing (8 Dec); the confirm question guards against accidents. */
export function installClearShortcut() {
  document.addEventListener('keydown', event => {
    if (!event.altKey || !event.shiftKey || event.ctrlKey || event.metaKey || event.code !== 'KeyC') return;
    event.preventDefault();
    clearSavedData();
  });
}

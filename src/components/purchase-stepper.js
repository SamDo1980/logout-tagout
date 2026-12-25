import { element } from '../lib/dom.js';
import { t } from '../lib/locale.js';
import { scrollToElement } from '../lib/scroll.js';

// Horizontal step wizard (calibration-gas template, spec 2026-12-04). The bar mirrors the data-state ("current" /
// "complete" / "locked") each step's fieldset already carries, and only ONE step is shown at a time below it.
// Lockout Tagout differs from calibration gas in one respect: the product steps depend on the chosen product (a
// design, size or pack step is skipped when there is nothing to choose), so the bar is rebuilt from the steps that
// are currently visible instead of using a fixed list.
const SHOW_EVENT = 'purchase:show-step';
const STEP_LABELS = { customer_category_id: 'Category', config_concept: 'Product', product_family_id: 'Design', dimensions_display: 'Size', edition: 'Review', 'contact-shipping': 'Shipping', 'order-payment': 'Payment' };
// Next-button wording by step (the last step has only Back: it ends with the pay button).
const NEXT_LABELS = { edition: 'PROCEED TO CHECKOUT', 'contact-shipping': 'CONTINUE TO PAYMENT' };
const kindOf = step => step.dataset.field ?? step.id;

/** Ask the wizard to open the step that contains `node` (e.g. the cart's "Proceed to checkout"). */
export function showStep(node) {
  document.dispatchEvent(new CustomEvent(SHOW_EVENT, { detail: node }));
}

export function createStepper(section, watch = section) {
  section.classList.add('is-wizard');
  const nav = element('nav', 'purchase-stepper');
  nav.setAttribute('aria-label', t('Purchase steps'));
  const list = element('ol', 'purchase-stepper-list');
  nav.append(list);

  const fieldsets = () => [...section.querySelectorAll('.configuration-step')].filter(step => !step.hidden && !step.closest('[hidden]'));
  let active = null; // the step on screen; null = follow the flow
  let signature = '', items = [];
  const firstOpen = steps => {
    const current = steps.findIndex(step => step.dataset.state === 'current');
    if (current >= 0) return current;
    const lastDone = steps.map(step => step.dataset.state).lastIndexOf('complete');
    return Math.max(0, lastDone);
  };

  // Back / Next row at the foot of every step. Next opens once the following step is unlocked.
  const pagers = new Map();
  function pager(step) {
    let entry = pagers.get(step);
    if (!entry) {
      const row = element('div', 'wizard-pager');
      const back = element('button', 'button wizard-back', `← ${t('BACK')}`);
      back.type = 'button';
      const next = element('button', 'button button-primary wizard-next');
      next.type = 'button';
      row.append(back, next);
      entry = { row, back, next };
      pagers.set(step, entry);
      back.addEventListener('click', () => {
        const steps = fieldsets(), index = steps.indexOf(step);
        for (let i = index - 1; i >= 0; i -= 1) if (steps[i].dataset.state !== 'locked') return go(steps[i]);
      });
      next.addEventListener('click', () => { const steps = fieldsets(); go(steps[steps.indexOf(step) + 1]); });
    }
    // Steps re-render their contents (replaceChildren): keep the row as the last child.
    if (entry.row.parentNode !== step || step.lastElementChild !== entry.row) step.append(entry.row);
    return entry;
  }

  function buildItems(steps) {
    const next = steps.map(step => `${kindOf(step)}`).join('|');
    if (next === signature) return;
    signature = next;
    list.replaceChildren();
    items = steps.map((step, index) => {
      const item = element('li', 'purchase-stepper-item');
      const button = element('button', 'purchase-stepper-button');
      button.type = 'button';
      const dot = element('span', 'purchase-stepper-dot', String(index + 1));
      dot.setAttribute('aria-hidden', 'true');
      button.append(dot, element('span', 'purchase-stepper-label', t(STEP_LABELS[kindOf(step)] ?? 'Product')));
      button.addEventListener('click', () => go(step));
      item.append(button);
      list.append(item);
      return { item, button, dot, number: String(index + 1) };
    });
  }

  let syncing = false;
  function sync() {
    if (syncing) return;
    syncing = true;
    const steps = fieldsets();
    buildItems(steps);
    steps.forEach((step, index) => {
      const { back, next } = pager(step);
      // Only changed values are written: setting `hidden` again would queue a mutation record and wake the observer for ever.
      if (back.hidden !== (index === 0)) back.hidden = index === 0;
      const last = index >= steps.length - 1;
      if (next.hidden !== last) next.hidden = last;
      const label = `${t(NEXT_LABELS[kindOf(step)] ?? 'NEXT')} →`;
      if (next.textContent !== label) next.textContent = label;   // unchanged text is not rewritten: the observer below would see it
      next.disabled = last || steps[index + 1].dataset.state === 'locked';
    });
    // A step that became locked or hidden (e.g. after Reset) cannot stay on screen.
    if (active === null || !steps.includes(active) || active.dataset.state === 'locked') active = steps[firstOpen(steps)] ?? null;
    document.querySelectorAll('.is-active-step').forEach(step => { if (step !== active) step.classList.remove('is-active-step'); });
    active?.classList.add('is-active-step');
    items.forEach((entry, index) => {
      const state = steps[index]?.dataset.state ?? 'locked';
      const shown = steps[index] === active ? 'current' : state === 'complete' ? 'complete' : 'pending';
      entry.item.dataset.progress = shown;
      entry.dot.textContent = shown === 'complete' ? '✓' : entry.number;
      entry.button.disabled = state === 'locked';
      if (shown === 'current') entry.button.setAttribute('aria-current', 'step'); else entry.button.removeAttribute('aria-current');
      // Keep the active step visible inside the bar on narrow screens (horizontal only, never the page).
      if (shown === 'current' && nav.scrollWidth > nav.clientWidth) nav.scrollLeft = Math.max(0, entry.item.offsetLeft - 16);
    });
    syncing = false;
  }

  function go(step) {
    if (!step || step.dataset.state === 'locked') return;
    active = step;
    sync();
    // Bring the bar back into view if the page has scrolled past it; then focus the step heading.
    if (nav.getBoundingClientRect().top < 60) scrollToElement(nav);
    step.querySelector('legend')?.focus({ preventScroll: true });
  }

  document.addEventListener(SHOW_EVENT, event => {
    const target = fieldsets().find(step => step === event.detail || step.contains(event.detail));
    if (target) go(target);
  });
  // `watch` is the steps area, not the bar, so the bar's own updates never retrigger it; the pager rows only change when a step re-renders.
  new MutationObserver(() => sync()).observe(watch, { subtree: true, childList: true, attributes: true, attributeFilter: ['data-state', 'hidden'] });
  queueMicrotask(sync);
  return nav;
}

import { element, icon } from '../lib/dom.js';
import { t } from '../lib/locale.js';
import { productProfile } from '../lib/product-profile.js';
import { scrollToElement } from '../lib/scroll.js';

// Hero (template §1.1, calibration-gas layout): eyebrow, headline, one intro paragraph and two buttons.
// The hero photo is optional until supplied; without it the designed navy motif stays (see marine-theme.css).
export function createHero() {
  const hero = element('section', 'hero');
  hero.setAttribute('aria-labelledby', 'hero-title');
  const probe = new Image();
  probe.addEventListener('load', () => {
    // Absolute URL: a relative url() inside a custom property resolves against the stylesheet, not the page.
    hero.style.setProperty('--hero-photo', `url('${new URL(productProfile.heroPhoto, document.baseURI).href}')`);
    hero.classList.add('hero-has-photo');
  });
  probe.src = productProfile.heroPhoto;

  // Photo layer (shown once the photo loads) under the navy overlay.
  const backdrop = element('div', 'hero-backdrop');
  backdrop.setAttribute('aria-hidden', 'true');
  backdrop.append(element('div', 'hero-backdrop-photo'));
  hero.append(backdrop);

  const inner = element('div', 'container hero-inner');
  const copy = element('div', 'hero-copy');
  const eyebrow = element('p', 'eyebrow');
  eyebrow.append(`${productProfile.brand} `, element('span', 'eyebrow-accent', 'BY HANDYMAN'));
  const title = element('h1', '', t('Lockout Tagout for safe maintenance'));
  title.id = 'hero-title';
  const intro = element('p', 'hero-intro', t('Padlocks, hasps, valve, breaker and cable lockouts, kits, stations and tags to isolate energy and keep every maintenance job safe.'));

  const actions = element('div', 'hero-actions');
  const order = element('a', 'button button-primary hero-action');
  order.append(element('span', '', t('Order')), icon('arrow'));
  order.href = '#find-your-sign';
  order.addEventListener('click', event => {
    const target = document.querySelector('#find-your-sign');
    if (!target) return;
    event.preventDefault();
    scrollToElement(target, { focus: true });
    history.replaceState(null, '', '#find-your-sign');
  });
  const catalogue = element('a', 'button hero-action hero-action-secondary');
  catalogue.append(element('span', '', t('View catalogue')), icon('arrow'));
  catalogue.href = `./${productProfile.catalogueURL}`;
  catalogue.target = '_blank';
  catalogue.rel = 'noopener';
  actions.append(order, catalogue);
  copy.append(eyebrow, title, intro, actions);   // the facts strip was removed (8 Dec)
  inner.append(copy);
  hero.append(inner);
  return hero;
}

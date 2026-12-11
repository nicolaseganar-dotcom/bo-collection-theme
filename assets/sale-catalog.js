/**
 * @bo/sale-catalog — sale catalogue (templates/collection.bo-black.liquid). OWNER: agent 2.
 * Port of Horizon bo-sale-catalog: #hash filters by price tier and discount with live count and
 * aria-current, density (sessionStorage `bo:black:columns:mobile|desktop`) and photo mode
 * (`bo:catalog:photo`). Card image `sizes` follow the density.
 */
const compact = window.matchMedia('(max-width: 749px)');

const read = (key) => {
  try {
    return sessionStorage.getItem(key);
  } catch {
    return null;
  }
};
const write = (key, value) => {
  try {
    sessionStorage.setItem(key, value);
  } catch {
    /* private mode */
  }
};

class SaleCatalog {
  constructor(root, signal) {
    this.root = root;
    const tools = root.querySelector('[data-tools]');
    if (!tools) return;
    tools.hidden = false;
    const photoTools = root.querySelector('[data-photo-tools]');
    if (photoTools) photoTools.hidden = !root.querySelector('.bo-card__img--product');
    this.cards = [...root.querySelectorAll('.bo-sale__item')];
    this.filters = [...root.querySelectorAll('.bo-sale__filters a, .bo-sale__percentages a')];
    this.restoreView();
    compact.addEventListener('change', () => this.restoreView(), { signal });
    root.addEventListener('click', (event) => this.act(event), { signal });
    window.addEventListener('hashchange', () => this.syncFilter(), { signal });
    this.syncFilter();
  }

  syncFilter() {
    const current = this.filters.find((link) => link.hash === window.location.hash) || this.filters[0];
    if (!current) return;
    this.root.toggleAttribute('data-filter-ready', true);
    for (const link of this.filters) {
      if (link === current) link.setAttribute('aria-current', 'true');
      else link.removeAttribute('aria-current');
    }
    const { maxTier, percentage } = current.dataset;
    let count = 0;
    for (const card of this.cards) {
      card.hidden = Boolean((maxTier && Number(card.dataset.tier) > Number(maxTier)) || (percentage && card.dataset.saving !== percentage));
      if (!card.hidden) count += 1;
    }
    this.root.toggleAttribute('data-filter-empty', this.cards.length > 0 && count === 0);
    const status = this.root.querySelector('[data-offer-count]');
    if (status) status.textContent = count === 1 ? status.dataset.one : status.dataset.many.replace('__COUNT__', String(count));
  }

  densityKey() {
    return `bo:black:columns:${compact.matches ? 'mobile' : 'desktop'}`;
  }

  restoreView() {
    this.setDensity(read(this.densityKey()) || '2');
    this.setPhoto(read('bo:catalog:photo') || 'model');
  }

  setDensity(value) {
    const density = ['1', '2', '3'].includes(value) ? value : '2';
    this.root.dataset.columns = density;
    for (const control of this.root.querySelectorAll('[data-density]')) {
      control.setAttribute('aria-pressed', String(control.dataset.density === density));
    }
    const d = Number(density) * 2;
    const m = Number(density);
    const sizes = `(min-width: 750px) calc((100vw - ${32 + (d - 1) * 12}px) / ${d}), calc((100vw - ${32 + (m - 1) * 12}px) / ${m})`;
    for (const img of this.root.querySelectorAll('.bo-card img[sizes]')) {
      if (img.getAttribute('sizes') !== sizes) img.setAttribute('sizes', sizes);
    }
  }

  setPhoto(value) {
    const photo = value === 'product' ? 'product' : 'model';
    for (const control of this.root.querySelectorAll('[data-photo]')) {
      control.setAttribute('aria-pressed', String(control.dataset.photo === photo));
    }
    this.root.dataset.imageMode = photo;
  }

  act(event) {
    const link = event.target.closest('a[href^="#"]');
    if (link && !event.defaultPrevented && event.button === 0 && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey) {
      if (this.filters.some((filter) => filter.hash === link.hash)) {
        event.preventDefault();
        if (window.location.hash !== link.hash) history.pushState(history.state, '', link.hash);
        this.syncFilter();
        if (!link.getClientRects().length) this.filters[0]?.focus({ preventScroll: true });
        return;
      }
    }
    const button = event.target.closest('button');
    if (!button || !this.root.contains(button)) return;
    if (button.dataset.density) {
      this.setDensity(button.dataset.density);
      write(this.densityKey(), button.dataset.density);
    } else if (button.dataset.photo) {
      this.setPhoto(button.dataset.photo);
      write('bo:catalog:photo', button.dataset.photo);
    }
  }
}

/** Loader hook (once per element). */
export function init(element, { signal } = {}) {
  new SaleCatalog(element, signal);
}

export default { init };

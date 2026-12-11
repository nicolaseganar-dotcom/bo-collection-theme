/**
 * @bo/product-listing — collection and search listing (snippets/product-listing.liquid).
 * OWNER: agent 2.
 *
 *  - Density 2·4·6 (desktop) / 1·2·3 (mobile) and model / product photo mode, saved in
 *    localStorage (`bo-eme-density-d`, `bo-eme-density-m`, `bo-eme-image-mode`). Card `sizes`
 *    follow the density so the browser picks the right image width.
 *  - Filters and sorting: the drawer form updates live (fragments `?view=grid`), the URL follows
 *    with history.pushState; back / forward re-render the matching state. Any size filter adds
 *    `filter.v.availability=1` (sizes are only useful in stock), removing the last one drops it.
 *  - Infinite scroll (or "Ver más productos"): next pages are appended from the same fragment.
 *    One request at a time; a newer filter request aborts an older one (AbortController).
 *  - Return from a product: the pages loaded and the scroll position are kept per URL in
 *    sessionStorage (`bo-eme-listing:<path+search>`) and restored on back navigation.
 *  Without JS the snippet works with links and a GET form.
 */
import { EVENTS, emit } from '@bo/events';
import { fragments } from '@bo/fragments';
import { dialog } from '@bo/dialog';

const KEY_D = 'bo-eme-density-d';
const KEY_M = 'bo-eme-density-m';
const KEY_IMAGE = 'bo-eme-image-mode';
const STATE_PREFIX = 'bo-eme-listing:';
const VIEW = 'grid';
const SIZE_PARAM = /^filter\.v\.(?:m\.[\w-]+\.|option\.)?(?:talla|talle|size)$/i;
const AVAILABILITY = 'filter.v.availability';
const RESULT_REGIONS = ['listing-results', 'listing-tools', 'listing-filters', 'listing-submit'];
const mobile = window.matchMedia('(max-width: 749px)');

const store = {
  get(storage, key) {
    try {
      return storage.getItem(key);
    } catch {
      return null;
    }
  },
  set(storage, key, value) {
    try {
      if (value == null) storage.removeItem(key);
      else storage.setItem(key, value);
    } catch {
      /* private mode / quota */
    }
  },
};

const stateKey = (url = window.location) => {
  const target = new URL(url, window.location.origin);
  target.searchParams.delete('page');
  target.searchParams.delete('view');
  target.searchParams.delete('preview_theme_id');
  return STATE_PREFIX + target.pathname + target.search;
};

/** Size filter on → availability on; no size → drop availability only if we added it. */
function normaliseParams(params, { hadSize = false } = {}) {
  const hasSize = [...params.keys()].some((key) => SIZE_PARAM.test(key));
  if (hasSize && !params.has(AVAILABILITY)) params.set(AVAILABILITY, '1');
  if (!hasSize && hadSize && params.getAll(AVAILABILITY).every((v) => v === '1')) params.delete(AVAILABILITY);
  params.delete('page');
  params.delete('view');
  return params;
}

class Listing {
  constructor(root, signal) {
    this.root = root;
    this.signal = signal;
    this.loading = false;
    this.controller = null;
    this.observer = null;

    this.bindTools();
    this.bindFilters();
    this.bindPaging();
    this.syncTools();
    this.applySizes();

    window.addEventListener('popstate', (event) => this.onPopState(event), { signal });
    window.addEventListener('pagehide', () => this.saveState(), { signal });
    mobile.addEventListener('change', () => this.syncTools(), { signal });
    signal.addEventListener('abort', () => {
      this.observer?.disconnect();
      this.controller?.abort();
    });

    if (!history.state?.boListing) history.replaceState({ ...history.state, boListing: true }, '');
    this.restore();
  }

  get grid() {
    return this.root.querySelector('[data-bo-fragment="listing-grid"]');
  }

  get form() {
    return this.root.querySelector('[data-bo-filter-form]');
  }

  /* ---------- density + photo mode ---------- */

  bindTools() {
    this.root.addEventListener(
      'click',
      (event) => {
        const density = event.target.closest('[data-bo-density]');
        if (density && this.root.contains(density)) {
          if (mobile.matches) {
            this.root.dataset.densityM = density.dataset.mobile;
            store.set(localStorage, KEY_M, density.dataset.mobile);
          } else {
            this.root.dataset.densityD = density.dataset.boDensity;
            store.set(localStorage, KEY_D, density.dataset.boDensity);
          }
          this.syncTools();
          this.applySizes();
          return;
        }
        const mode = event.target.closest('[data-bo-image-mode]');
        if (mode && this.root.contains(mode)) {
          this.root.dataset.imageMode = mode.dataset.boImageMode;
          store.set(localStorage, KEY_IMAGE, mode.dataset.boImageMode);
          this.syncTools();
        }
      },
      { signal: this.signal }
    );
  }

  syncTools() {
    const { densityD, densityM, imageMode } = this.root.dataset;
    for (const button of this.root.querySelectorAll('[data-bo-density]')) {
      const value = mobile.matches ? button.dataset.mobile : button.dataset.boDensity;
      button.setAttribute('aria-pressed', String(value === (mobile.matches ? densityM : densityD)));
    }
    for (const button of this.root.querySelectorAll('[data-bo-image-mode]')) {
      button.setAttribute('aria-pressed', String(button.dataset.boImageMode === (imageMode || 'model')));
    }
  }

  sizes() {
    const d = Number(this.root.dataset.densityD) || 4;
    const m = Number(this.root.dataset.densityM) || 2;
    return `(min-width: 750px) calc((100vw - ${32 + (d - 1) * 12}px) / ${d}), calc((100vw - ${32 + (m - 1) * 12}px) / ${m})`;
  }

  applySizes(scope = this.grid) {
    if (!scope) return;
    const value = this.sizes();
    for (const img of scope.querySelectorAll('.bo-card img[sizes]')) {
      if (img.getAttribute('sizes') !== value) img.setAttribute('sizes', value);
    }
  }

  /* ---------- filters + sorting ---------- */

  bindFilters() {
    const { signal } = this;
    let timer = 0;
    this.root.addEventListener(
      'change',
      (event) => {
        const form = event.target.closest('[data-bo-filter-form]');
        if (!form) return;
        if (event.target.type === 'number') return; // handled on input (debounced)
        this.submit({ live: true });
      },
      { signal }
    );
    this.root.addEventListener(
      'input',
      (event) => {
        if (event.target.type !== 'number' || !event.target.closest('[data-bo-filter-form]')) return;
        clearTimeout(timer);
        timer = setTimeout(() => this.submit({ live: true }), 500);
      },
      { signal }
    );
    this.root.addEventListener(
      'submit',
      (event) => {
        const form = event.target.closest('[data-bo-filter-form]');
        if (!form) return;
        event.preventDefault();
        clearTimeout(timer);
        this.submit({ live: false });
      },
      { signal }
    );
    this.root.addEventListener(
      'click',
      (event) => {
        const link = event.target.closest('a[data-bo-filter-link]');
        if (!link || event.defaultPrevented || event.metaKey || event.ctrlKey || event.shiftKey || event.button) return;
        event.preventDefault();
        this.navigate(link.href, { push: true });
      },
      { signal }
    );
  }

  /** URL for the current state of the filter form. */
  formUrl() {
    const form = this.form;
    const url = new URL(form.action, window.location.origin);
    const params = new URLSearchParams();
    for (const [key, value] of new FormData(form)) {
      if (String(value).trim() !== '') params.append(key, value);
    }
    if (form.dataset.defaultSort && params.get('sort_by') === form.dataset.defaultSort) params.delete('sort_by');
    const before = new URLSearchParams(window.location.search);
    const hadSize = [...before.keys()].some((key) => SIZE_PARAM.test(key));
    // A disabled availability checkbox is not in FormData; keep it while sizes are active.
    normaliseParams(params, { hadSize });
    url.search = params.toString();
    return url.toString();
  }

  async submit({ live }) {
    const url = this.formUrl();
    const sheet = this.root.querySelector('#FiltersSheet');
    if (!live && sheet) {
      dialog(sheet).close('submit');
      if (url === window.location.href) return;
    }
    await this.navigate(url, { push: true });
  }

  async navigate(href, { push = false } = {}) {
    const url = new URL(href, window.location.origin);
    normaliseParams(url.searchParams, {
      hadSize: [...new URLSearchParams(window.location.search).keys()].some((key) => SIZE_PARAM.test(key)),
    });
    this.controller?.abort();
    const controller = new AbortController();
    this.controller = controller;
    const results = this.root.querySelector('[data-bo-fragment="listing-results"]');
    const submit = this.root.querySelector('[data-bo-fragment="listing-submit"]');
    results?.setAttribute('aria-busy', 'true');
    submit?.setAttribute('aria-busy', 'true');
    try {
      const doc = await fragments.fetch(url.toString(), { view: VIEW, key: 'listing', signal: controller.signal });
      if (controller.signal.aborted) return;
      for (const name of RESULT_REGIONS) fragments.apply(doc, name);
      if (push && url.toString() !== window.location.href) history.pushState({ boListing: true }, '', url);
      this.afterRender();
      emit(EVENTS.cardsAdded, { root: this.grid }, { target: this.grid || this.root });
    } catch (error) {
      if (error?.name === 'AbortError') return;
      // Network or server error: fall back to a full page load (the server renders everything).
      window.location.assign(url.toString());
    } finally {
      if (this.controller === controller) {
        results?.removeAttribute('aria-busy');
        submit?.removeAttribute('aria-busy');
        this.controller = null;
      }
    }
  }

  async onPopState() {
    if (!this.root.isConnected) return;
    await this.navigate(window.location.href);
  }

  /** Fragment responses build their links from the ?view=grid request: drop the view param. */
  cleanLinks(scope = this.root) {
    for (const link of scope.querySelectorAll('a[href*="view="]')) {
      const url = new URL(link.href, window.location.origin);
      if (!url.searchParams.has('view')) continue;
      url.searchParams.delete('view');
      link.setAttribute('href', url.pathname + url.search + url.hash);
    }
    const grid = this.grid;
    if (grid?.dataset.nextUrl) {
      const next = new URL(grid.dataset.nextUrl, window.location.origin);
      next.searchParams.delete('view');
      grid.dataset.nextUrl = next.pathname + next.search;
    }
  }

  afterRender() {
    this.cleanLinks();
    this.syncTools();
    this.applySizes();
    this.watchPager();
  }

  /* ---------- paging ---------- */

  bindPaging() {
    this.root.addEventListener(
      'click',
      (event) => {
        const more = event.target.closest('[data-bo-load-more]');
        if (more) {
          event.preventDefault();
          this.loadMore();
          return;
        }
        // Leaving for a product: remember pages + scroll for the way back.
        if (event.target.closest('.bo-card a[href]')) this.saveState();
      },
      { signal: this.signal }
    );
    this.watchPager();
  }

  watchPager() {
    this.observer?.disconnect();
    if (this.root.dataset.loadMode !== 'infinite' || !('IntersectionObserver' in window)) return;
    const more = this.root.querySelector('[data-bo-load-more]');
    if (!more) return;
    this.observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) this.loadMore();
      },
      { rootMargin: '0px 0px 900px 0px' }
    );
    this.observer.observe(more);
  }

  async loadMore() {
    const grid = this.grid;
    const next = grid?.dataset.nextUrl;
    if (!next || this.loading) return false;
    this.loading = true;
    const more = this.root.querySelector('[data-bo-load-more]');
    more?.setAttribute('aria-busy', 'true');
    try {
      const doc = await fragments.fetch(next, { view: VIEW, key: 'listing-page', signal: this.signal });
      const incoming = doc.querySelector('[data-bo-fragment="listing-grid"]');
      if (!incoming || !this.grid) return false;
      const before = this.grid.children.length;
      // Cards already on the page (a product moved between pages) are skipped.
      for (const item of [...incoming.children]) {
        const key = item.getAttribute('data-bo-key');
        if (key && this.grid.querySelector(`[data-bo-key="${CSS.escape(key)}"]`)) item.remove();
      }
      fragments.apply(doc, 'listing-grid', { mode: 'append' });
      for (const attr of ['data-page', 'data-pages', 'data-count']) {
        const value = incoming.getAttribute(attr);
        if (value != null) this.grid.setAttribute(attr, value);
      }
      if (incoming.dataset.nextUrl) this.grid.dataset.nextUrl = incoming.dataset.nextUrl;
      else delete this.grid.dataset.nextUrl;
      fragments.apply(doc, 'listing-pager');
      this.cleanLinks();
      const added = [...this.grid.children].slice(before);
      for (const item of added) this.applySizes(item);
      emit(EVENTS.cardsAdded, { root: this.grid, items: added }, { target: this.grid });
      this.watchPager();
      return true;
    } catch (error) {
      if (error?.name !== 'AbortError' && more) window.location.assign(more.href);
      return false;
    } finally {
      this.loading = false;
      this.root.querySelector('[data-bo-load-more]')?.removeAttribute('aria-busy');
    }
  }

  /* ---------- back-button restore ---------- */

  saveState() {
    const page = Number(this.grid?.dataset.page) || 1;
    const first = Number(new URLSearchParams(window.location.search).get('page')) || 1;
    store.set(sessionStorage, stateKey(), JSON.stringify({ pages: page - first + 1, y: Math.round(window.scrollY) }));
  }

  async restore() {
    const nav = performance.getEntriesByType?.('navigation')?.[0];
    const raw = store.get(sessionStorage, stateKey());
    if (!raw) return;
    if (nav && nav.type !== 'back_forward') {
      store.set(sessionStorage, stateKey(), null);
      return;
    }
    let state;
    try {
      state = JSON.parse(raw);
    } catch {
      return;
    }
    const pages = Math.min(Number(state.pages) || 1, 20);
    if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
    for (let i = 1; i < pages; i += 1) {
      if (!(await this.loadMore())) break;
    }
    const y = Number(state.y) || 0;
    window.scrollTo({ top: y, behavior: 'instant' });
    // Once more after layout settles (late images, fonts).
    requestAnimationFrame(() => window.scrollTo({ top: y, behavior: 'instant' }));
  }
}

/** Loader hook (once per element). */
export function init(element, { signal } = {}) {
  new Listing(element, signal);
}

export default { init };

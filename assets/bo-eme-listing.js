// BO · EME product listing (snippets/bo-eme-listing.liquid): density + photo mode (persisted),
// filter drawer with live results (Section Rendering API), load more / infinite scroll,
// and restoring loaded pages + scroll position when coming back from a product.
// The window is the scroller. Everything degrades to plain links/forms without JS.

const D_KEY = 'bo-eme-density-d';
const M_KEY = 'bo-eme-density-m';
const MODE_KEY = 'bo-eme-image-mode';
const RESTORE_PREFIX = 'bo-eme-listing:';
const mobile = window.matchMedia('(max-width: 749px)');

const store = {
  get(key) { try { return localStorage.getItem(key); } catch (_) { return null; } },
  set(key, value) { try { localStorage.setItem(key, value); } catch (_) { /* private mode */ } },
};
const session = {
  get(key) { try { return JSON.parse(sessionStorage.getItem(key) || 'null'); } catch (_) { return null; } },
  set(key, value) { try { sessionStorage.setItem(key, JSON.stringify(value)); } catch (_) { /* quota */ } },
  remove(key) { try { sessionStorage.removeItem(key); } catch (_) { /* noop */ } },
};

const sectionUrl = (url, sectionId) => {
  const target = new URL(url, location.href);
  target.searchParams.set('section_id', sectionId);
  return target.toString();
};
const cleanUrl = (url) => {
  const target = new URL(url, location.href);
  target.searchParams.delete('section_id');
  return `${target.pathname}${target.search}`;
};
const fetchSection = async (url, sectionId, signal) => {
  const response = await fetch(sectionUrl(url, sectionId), { signal, headers: { Accept: 'text/html' } });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const html = await response.text();
  return new DOMParser().parseFromString(html, 'text/html');
};

class Listing {
  constructor(root) {
    this.root = root;
    this.sectionId = root.dataset.sectionId;
    this.drawer = root.querySelector('[data-bo-drawer]');
    this.controller = null;
    this.loading = false;
    this.restoreKey = RESTORE_PREFIX + location.pathname + location.search;
    this.syncControls();
    this.revealActivePill();
    this.bind();
    this.observe();
    this.restore();
  }

  // Scroll the category pill row so the current category is visible (no page scroll).
  revealActivePill() {
    const row = this.root.querySelector('.bo-eme-listing__pills');
    const active = row?.querySelector('.bo-eme-listing__pill--active');
    if (!row || !active || row.scrollWidth <= row.clientWidth) return;
    const left = active.offsetLeft - row.offsetLeft;
    if (left + active.offsetWidth > row.clientWidth) row.scrollLeft = left - 16;
  }

  /* ---------- density / photo mode ---------- */
  syncControls() {
    const root = this.root;
    const d = root.dataset.densityD;
    const m = root.dataset.densityM;
    root.querySelectorAll('[data-bo-density]').forEach((button) => {
      const pressed = mobile.matches ? button.dataset.mobile === m : button.dataset.boDensity === d;
      button.setAttribute('aria-pressed', String(pressed));
    });
    root.querySelectorAll('[data-bo-image-mode]').forEach((button) => {
      button.setAttribute('aria-pressed', String(button.dataset.boImageMode === root.dataset.imageMode));
    });
    const cols = mobile.matches ? Number(m) || 2 : Number(d) || 4;
    const sizes = `(min-width: 750px) ${Math.round(100 / (Number(d) || 4))}vw, ${Math.round(100 / (Number(m) || 2))}vw`;
    if (this.cols !== cols) {
      this.cols = cols;
      root.querySelectorAll('.bo-eme-card__img[srcset]').forEach((img) => { img.sizes = sizes; });
    }
  }

  setDensity(button) {
    if (mobile.matches) {
      this.root.dataset.densityM = button.dataset.mobile;
      store.set(M_KEY, button.dataset.mobile);
    } else {
      this.root.dataset.densityD = button.dataset.boDensity;
      store.set(D_KEY, button.dataset.boDensity);
    }
    this.syncControls();
  }

  setMode(mode) {
    this.root.dataset.imageMode = mode;
    store.set(MODE_KEY, mode);
    this.syncControls();
  }

  /* ---------- events ---------- */
  bind() {
    const root = this.root;
    root.addEventListener('click', (event) => {
      const target = event.target instanceof Element ? event.target : null;
      if (!target) return;
      const density = target.closest('[data-bo-density]');
      if (density) return this.setDensity(density);
      const mode = target.closest('[data-bo-image-mode]');
      if (mode) return this.setMode(mode.dataset.boImageMode);
      if (target.closest('[data-bo-filter-open]')) return this.openDrawer(target.closest('[data-bo-filter-open]'));
      if (target.closest('[data-bo-filter-close]')) return this.drawer?.close();
      const more = target.closest('[data-bo-load-more]');
      if (more) {
        event.preventDefault();
        this.loadMore();
        return;
      }
      const filterLink = target.closest('[data-bo-filter-link]');
      if (filterLink && !event.metaKey && !event.ctrlKey && !event.shiftKey) {
        event.preventDefault();
        this.render(filterLink.href, { push: true, closeDrawer: true });
        return;
      }
      if (target.closest('a[data-bo-card-link]')) this.saveState();
    });

    if (this.drawer) {
      const form = this.drawer.querySelector('[data-bo-filter-form]');
      this.drawer.addEventListener('click', (event) => {
        if (event.target === this.drawer) this.drawer.close();
      });
      this.drawer.addEventListener('close', () => {
        const back = this.drawerReturn?.isConnected
          ? this.drawerReturn
          : [...this.root.querySelectorAll('[data-bo-filter-open]')].find((button) => button.offsetParent !== null);
        back?.focus({ preventScroll: true });
      });
      form?.addEventListener('change', (event) => {
        if (event.target.matches('input[type="number"]')) return;
        this.applyForm(form, false);
      });
      form?.addEventListener('input', (event) => {
        if (!event.target.matches('input[type="number"]')) return;
        clearTimeout(this.priceTimer);
        this.priceTimer = setTimeout(() => this.applyForm(form, false), 600);
      });
      form?.addEventListener('submit', (event) => {
        event.preventDefault();
        clearTimeout(this.priceTimer);
        if (this.pendingFetch) this.pendingFetch.finally(() => this.drawer.close());
        else if (cleanUrl(this.formUrl(form)) === location.pathname + location.search) this.drawer.close();
        else this.applyForm(form, true);
      });
    }

    mobile.addEventListener('change', () => this.syncControls());
    window.addEventListener('popstate', () => {
      if (!document.contains(this.root)) return;
      this.render(location.href, { push: false });
    });
    window.addEventListener('pagehide', () => this.saveState());
  }

  openDrawer(trigger) {
    if (!this.drawer || this.drawer.open) return;
    this.drawerReturn = trigger;
    // Live changes made while the drawer is open share one history entry.
    this.drawerEntry = false;
    this.drawer.showModal();
    this.drawer.querySelector('[data-bo-filter-close]')?.focus();
  }

  formUrl(form) {
    const url = new URL(form.action, location.href);
    const params = new URLSearchParams();
    for (const [key, value] of new FormData(form)) {
      if (value === '') continue;
      params.append(key, value);
    }
    url.search = params.toString();
    return url.toString();
  }

  applyForm(form, close) {
    this.render(this.formUrl(form), { live: true, closeDrawer: close });
  }

  /* ---------- render filtered / sorted results ---------- */
  async render(url, { push = false, live = false, closeDrawer = false } = {}) {
    this.controller?.abort();
    const controller = new AbortController();
    this.controller = controller;
    const results = this.root.querySelector('[data-bo-results]');
    results?.setAttribute('aria-busy', 'true');
    const submit = this.drawer?.querySelector('[data-bo-filter-submit]');
    submit?.setAttribute('aria-busy', 'true');
    const task = (async () => {
      try {
        const doc = await fetchSection(url, this.sectionId, controller.signal);
        const fresh = doc.querySelector('[data-bo-eme-listing]');
        if (!fresh || controller.signal.aborted) return;
        // Keep the drawer inputs (and focus) while the shopper is still choosing.
        this.swap(fresh, { keepDrawerBody: live && !closeDrawer });
        const target = cleanUrl(url);
        if (live && this.drawerEntry) {
          history.replaceState({ boEme: true }, '', target);
        } else if (live || push) {
          history.pushState({ boEme: true }, '', target);
          if (live) this.drawerEntry = true;
        }
        this.restoreKey = RESTORE_PREFIX + location.pathname + location.search;
        if (closeDrawer && this.drawer?.open) this.drawer.close();
        if (closeDrawer) {
          // Bring the top of the new results into view if the user had scrolled past it.
          const top = this.root.getBoundingClientRect().top + window.scrollY;
          if (window.scrollY > top) window.scrollTo({ top, behavior: 'instant' });
        }
      } catch (error) {
        if (error.name !== 'AbortError') location.assign(cleanUrl(url));
      } finally {
        if (this.controller === controller) {
          this.root.querySelector('[data-bo-results]')?.setAttribute('aria-busy', 'false');
          this.drawer?.querySelector('[data-bo-filter-submit]')?.removeAttribute('aria-busy');
        }
      }
    })();
    this.pendingFetch = task;
    await task;
    if (this.pendingFetch === task) this.pendingFetch = null;
  }

  swap(fresh, { keepDrawerBody = false } = {}) {
    const replace = (selector) => {
      const current = this.root.querySelector(selector);
      const next = fresh.querySelector(selector);
      if (current && next) current.replaceWith(next);
    };
    // Keep the same role="status" node so screen readers announce the new count.
    const status = this.root.querySelector('[data-bo-count]');
    replace('[data-bo-results]');
    const freshStatus = this.root.querySelector('[data-bo-count]');
    if (status && freshStatus && status !== freshStatus) {
      const text = freshStatus.textContent;
      freshStatus.replaceWith(status);
      if (status.textContent !== text) status.textContent = text;
    }
    replace('[data-bo-tools]');
    const submit = this.drawer?.querySelector('[data-bo-filter-submit]');
    const freshSubmit = fresh.querySelector('[data-bo-filter-submit]');
    if (submit && freshSubmit) submit.textContent = freshSubmit.textContent;
    if (keepDrawerBody) this.syncFacets(fresh);
    else replace('[data-bo-drawer-body]');
    this.root.dataset.page = fresh.dataset.page || '1';
    this.cols = null;
    this.syncControls();
    this.observe();
    this.root.dispatchEvent(new CustomEvent('bo:cards:added', { bubbles: true }));
  }

  // Update facet counts and availability in place (inputs and focus stay untouched).
  syncFacets(fresh) {
    const body = this.root.querySelector('[data-bo-drawer-body]');
    const freshBody = fresh.querySelector('[data-bo-drawer-body]');
    if (!body || !freshBody) return;
    const key = (input) => input.name + '\u0000' + input.value;
    const next = new Map();
    freshBody.querySelectorAll('.bo-eme-drawer__choice input').forEach((input) => next.set(key(input), input.closest('label')));
    body.querySelectorAll('.bo-eme-drawer__choice input').forEach((input) => {
      const label = input.closest('label');
      const match = next.get(key(input));
      if (!match) {
        if (!input.checked) label.hidden = true;
        return;
      }
      label.hidden = match.hidden && !input.checked;
      const count = label.querySelector('[data-bo-facet-count]');
      const freshCount = match.querySelector('[data-bo-facet-count]');
      if (count && freshCount && count.textContent !== freshCount.textContent) count.textContent = freshCount.textContent;
    });
  }

  /* ---------- load more / infinite scroll ---------- */
  observe() {
    this.observer?.disconnect();
    if (this.root.dataset.loadMode !== 'infinite' || !('IntersectionObserver' in window)) return;
    const more = this.root.querySelector('[data-bo-load-more]');
    if (!more) return;
    this.observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) this.loadMore();
    }, { rootMargin: '0px 0px 900px 0px' });
    this.observer.observe(more);
  }

  async loadMore() {
    const more = this.root.querySelector('[data-bo-load-more]');
    if (!more || this.loading) return false;
    this.loading = true;
    more.setAttribute('aria-busy', 'true');
    try {
      const doc = await fetchSection(more.href, this.sectionId);
      const fresh = doc.querySelector('[data-bo-eme-listing]');
      const grid = this.root.querySelector('[data-bo-grid]');
      const items = fresh?.querySelectorAll('[data-bo-grid] > li');
      if (!grid || !items) throw new Error('missing grid');
      const sizes = this.root.querySelector('.bo-eme-card__img[srcset]')?.sizes;
      items.forEach((item) => {
        if (sizes) item.querySelectorAll('.bo-eme-card__img[srcset]').forEach((img) => { img.sizes = sizes; });
        grid.append(item);
      });
      const pager = this.root.querySelector('[data-bo-pager]');
      const freshPager = fresh.querySelector('[data-bo-pager]');
      freshPager?.querySelector('.bo-eme-listing__prev')?.remove();
      if (pager && freshPager) pager.replaceWith(freshPager);
      this.root.dataset.page = fresh.dataset.page || String(Number(this.root.dataset.page || 1) + 1);
      grid.dispatchEvent(new CustomEvent('bo:cards:added', { bubbles: true }));
      this.observe();
      return true;
    } catch (_) {
      location.assign(more.href);
      return false;
    } finally {
      this.loading = false;
      more.removeAttribute('aria-busy');
    }
  }

  /* ---------- back navigation: restore pages + position ---------- */
  saveState() {
    const page = Number(this.root.dataset.page || 1);
    const first = Number(new URL(location.href).searchParams.get('page') || 1);
    session.set(this.restoreKey, { pages: page - first, y: Math.round(window.scrollY) });
  }

  async restore() {
    const state = session.get(this.restoreKey);
    const nav = performance.getEntriesByType?.('navigation')?.[0];
    if (!state || nav?.type !== 'back_forward') {
      session.remove(this.restoreKey);
      return;
    }
    session.remove(this.restoreKey);
    if (state.pages > 0) {
      if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
      this.observer?.disconnect();
      for (let i = 0; i < Math.min(state.pages, 10); i += 1) {
        if (!(await this.loadMore())) break;
      }
      this.observe();
    }
    // 'instant': the theme sets scroll-behavior: smooth on <html>.
    window.scrollTo({ top: state.y || 0, behavior: 'instant' });
    if ('scrollRestoration' in history) history.scrollRestoration = 'auto';
  }
}

const init = (scope = document) => {
  scope.querySelectorAll('[data-bo-eme-listing]').forEach((root) => {
    if (root.boListing) return;
    root.boListing = new Listing(root);
  });
};
init();
document.addEventListener('shopify:section:load', (event) => init(event.target));

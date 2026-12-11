// BO · EME product listing (snippets/bo-eme-listing.liquid): density + photo mode (persisted),
// filter drawer with live results (Section Rendering API), load more / infinite scroll,
// and restoring loaded pages + scroll position when coming back from a product.
// The window is the scroller. Everything degrades to plain links/forms without JS.

const D_KEY = 'bo-eme-density-d';
const M_KEY = 'bo-eme-density-m';
const MODE_KEY = 'bo-eme-image-mode';
const RESTORE_PREFIX = 'bo-eme-listing:';
// Size facets (metafield bo_filters.talla or a Talla/Size option). Choosing a size also
// applies availability, so the results are the products buyable in that size.
const SIZE_PARAM = /^filter\.v\.(?:m\.[\w-]+\.|option\.)?(?:talla|talle|size)$/i;
const AVAILABILITY = 'filter.v.availability';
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
    this.loadController = null;
    this.generation = 0;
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
    // Card width = (viewport - 2 x 16px gutter - 12px gaps) / columns.
    const width = (n) => `calc((100vw - ${(n - 1) * 12 + 32}px) / ${n})`;
    const sizes = `(min-width: 750px) ${width(Math.max(1, Number(d) || 4))}, ${width(Math.max(1, Number(m) || 2))}`;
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
      if (target.closest('[data-bo-filter-close]')) return this.closeDrawer();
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
        if (event.target === this.drawer) this.closeDrawer();
      });
      // Escape closes the dialog natively; the 'close' event finishes the job there.
      this.drawer.addEventListener('close', () => this.afterDrawerClose());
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
        if (this.pendingFetch) this.pendingFetch.finally(() => this.closeDrawer());
        else if (cleanUrl(this.formUrl(form)) === location.pathname + location.search) this.closeDrawer();
        else this.applyForm(form, true);
      });
    }

    mobile.addEventListener('change', () => this.syncControls());
    window.addEventListener('popstate', async () => {
      if (!document.contains(this.root)) return;
      // Restore the saved position only once the matching results are in the page
      // (assets/scroll-container.js skips entries marked boEme).
      const y = history.state?.scrollTop;
      const ok = await this.render(location.href, { push: false });
      if (ok && Number.isFinite(y)) window.scrollTo({ top: y, behavior: 'instant' });
    });
    window.addEventListener('pagehide', () => this.saveState());
  }

  openDrawer(trigger) {
    if (!this.drawer || this.drawer.open) return;
    this.drawerReturn = trigger;
    // Live changes made while the drawer is open share one history entry.
    this.drawerEntry = false;
    this.drawerChanged = false;
    this.drawerClosing = true;
    this.drawer.showModal();
    this.drawer.querySelector('[data-bo-filter-close]')?.focus();
  }

  closeDrawer() {
    if (this.drawer?.open) this.drawer.close();
    this.afterDrawerClose();
  }

  afterDrawerClose() {
    if (!this.drawerClosing || !this.drawer || this.drawer.open) return;
    this.drawerClosing = false;
    const back = this.drawerReturn?.isConnected
      ? this.drawerReturn
      : [...this.root.querySelectorAll('[data-bo-filter-open]')].find((button) => button.offsetParent !== null);
    back?.focus({ preventScroll: true });
    // Results changed while the drawer was open: start the shopper at the top of them.
    if (this.drawerChanged) {
      this.drawerChanged = false;
      this.scrollToResults();
    }
  }

  formUrl(form) {
    const url = new URL(form.action, location.href);
    const params = new URLSearchParams();
    for (const [key, value] of new FormData(form)) {
      if (value === '') continue;
      params.append(key, value);
    }
    if ([...params.keys()].some((key) => SIZE_PARAM.test(key))) {
      params.delete(AVAILABILITY);
      params.append(AVAILABILITY, '1');
    }
    url.search = params.toString();
    return url.toString();
  }

  // Mirror the server rule in the open drawer: availability is locked "in stock" while a size is checked.
  lockAvailability(form) {
    const sized = [...form.querySelectorAll('input[type="checkbox"]:checked')].some((input) => SIZE_PARAM.test(input.name));
    form.querySelectorAll(`input[name="${AVAILABILITY}"]`).forEach((input) => {
      if (sized) {
        if (!input.disabled) input.dataset.boWasChecked = String(input.checked);
        input.checked = input.value === '1';
        input.disabled = true;
      } else if (input.disabled) {
        input.disabled = false;
        input.checked = input.dataset.boWasChecked === 'true';
      }
    });
  }

  applyForm(form, close) {
    this.lockAvailability(form);
    this.render(this.formUrl(form), { live: true, closeDrawer: close });
  }

  /* ---------- render filtered / sorted results ---------- */
  scrollToResults() {
    const top = this.root.getBoundingClientRect().top + window.scrollY;
    if (window.scrollY > top) window.scrollTo({ top, behavior: 'instant' });
  }

  async render(url, { push = false, live = false, closeDrawer = false } = {}) {
    this.controller?.abort();
    // A pending "load more" belongs to the old results: cancel it.
    this.loadController?.abort();
    this.generation += 1;
    const controller = new AbortController();
    this.controller = controller;
    let applied = false;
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
        applied = true;
        if (this.drawer?.open) this.drawerChanged = true;
        const target = cleanUrl(url);
        if (live && this.drawerEntry) {
          history.replaceState({ ...history.state, boEme: true }, '', target);
        } else if (live || push) {
          // Mark the entry we leave as ours too, so Back re-renders it before restoring scroll.
          try { history.replaceState({ ...history.state, boEme: true }, ''); } catch (_) { /* size limit */ }
          history.pushState({ boEme: true }, '', target);
          if (live) this.drawerEntry = true;
        }
        this.restoreKey = RESTORE_PREFIX + location.pathname + location.search;
        if (closeDrawer) {
          this.drawerChanged = false;
          this.closeDrawer();
          this.scrollToResults();
        }
      } catch (error) {
        if (error.name !== 'AbortError' && !controller.signal.aborted) location.assign(cleanUrl(url));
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
    return applied;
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
    // Keep the drawer's own scroll position (no jump while choosing filters).
    const bodyTop = this.root.querySelector('[data-bo-drawer-body]')?.scrollTop || 0;
    if (keepDrawerBody) this.syncFacets(fresh);
    else replace('[data-bo-drawer-body]');
    const body = this.root.querySelector('[data-bo-drawer-body]');
    if (body && body.scrollTop !== bodyTop) body.scrollTop = bodyTop;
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
    const generation = this.generation;
    const controller = new AbortController();
    this.loadController = controller;
    try {
      const doc = await fetchSection(more.href, this.sectionId, controller.signal);
      // The results were re-rendered (filter/sort/back) while this page loaded: drop it.
      if (controller.signal.aborted || generation !== this.generation) return false;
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
    } catch (error) {
      if (error?.name !== 'AbortError' && !controller.signal.aborted && generation === this.generation) location.assign(more.href);
      return false;
    } finally {
      if (this.loadController === controller) {
        this.loadController = null;
        this.loading = false;
      }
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

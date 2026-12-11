/**
 * @bo/header — BO floating header (blocks/header.liquid). Loaded by @bo/loader at idle, or
 * earlier on the first interaction with the bar (clicks made before it is ready are replayed).
 *
 *  - writes `--bo-header-height` on :root and emits `bo:header:resize` { height };
 *  - keeps the Christmas countdown in the ticker ticking and positions the express popover;
 *  - desktop hover panels (Hombre / Mujer / Colecciones / idioma) with 90 ms hover intent,
 *    120 ms close grace, click / keyboard support and drag-to-scroll on the collections rail;
 *  - mobile menu under the bar: scroll lock (@bo/dialog lockScroll), focus trap with the bar,
 *    Escape, backdrop, tabs;
 *  - live cart and wishlist counts (`eme:cart:updated`, `eme:wishlist:updated`);
 *  - opens the cart drawer, search overlay and wishlist drawer modules on demand
 *    ([data-bo-cart-open], [data-bo-search-open], [data-bo-wishlist-open], `eme:cart:open`,
 *    `bo:search:open`, `eme:wishlist:open`, add-to-cart `shopify:cart:lines-update`,
 *    Ctrl/Cmd + K and `?cart=open`).
 */
import { EVENTS, emit } from '@bo/events';
import { load } from '@bo/loader';

const HOVER_INTENT_MS = 90;
const CLOSE_GRACE_MS = 120;
const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), summary, [tabindex]:not([tabindex="-1"])';

let ready = false;
let root;
const desktop = window.matchMedia('(min-width: 1024px)');
const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)');

/* ---------------- Module openers ---------------- */

const openModule = (specifier, trigger, detail) =>
  load(specifier)
    .then((mod) => mod.open?.(trigger, detail))
    .catch(() => {});

export const openCart = (trigger) => openModule('@bo/cart-drawer', trigger);
export const openSearch = (trigger, query) => openModule('@bo/search-overlay', trigger, { query });
export const openWishlist = (trigger) => openModule('@bo/wishlist-drawer', trigger);

/* ---------------- Header height ---------------- */

function watchHeight(shell) {
  let last = 0;
  const write = () => {
    // Layout values (not getBoundingClientRect) so the intro animation's transform is ignored.
    const header = shell.closest('.bo-header');
    const height = Math.round((parseFloat(getComputedStyle(header).top) || 0) + shell.offsetTop + shell.offsetHeight);
    if (!height || height === last) return;
    last = height;
    document.documentElement.style.setProperty('--bo-header-height', `${height}px`);
    emit(EVENTS.headerResize, { height });
  };
  new ResizeObserver(write).observe(shell);
  window.addEventListener('resize', write, { passive: true });
  write();
}

/* ---------------- Christmas countdown ---------------- */

const pad = (value) => String(value).padStart(2, '0');

function countdown(header) {
  const items = header.querySelectorAll('[data-bo-xmas]');
  const regiones = Date.parse(header.dataset.xmasRegiones || '');
  const rm = Date.parse(header.dataset.xmasRm || '');
  if (!items.length || Number.isNaN(rm) || Number.isNaN(regiones)) return;
  const tick = () => {
    const now = Date.now();
    let message = '';
    let left = 0;
    if (now < regiones) {
      message = header.dataset.xmasBefore || '';
      left = regiones - now;
    } else if (now < rm) {
      message = header.dataset.xmasAfter || '';
      left = rm - now;
    }
    const seconds = Math.floor(left / 1000);
    const days = Math.floor(seconds / 86400);
    const time =
      days > 0
        ? `${days}D ${pad(Math.floor((seconds % 86400) / 3600))}H ${pad(Math.floor((seconds % 3600) / 60))}M`
        : `${pad(Math.floor(seconds / 3600))}H ${pad(Math.floor((seconds % 3600) / 60))}M ${pad(seconds % 60)}S`;
    const text = message ? `${message.replace('{tiempo}', time).toUpperCase()} · ` : '';
    for (const item of items) {
      if (item.textContent !== text) item.textContent = text;
      item.hidden = !text;
    }
    if (!message) {
      header.querySelectorAll('[data-bo-xmas-sr]').forEach((el) => (el.hidden = true));
      return;
    }
    // Seconds only matter during the last day.
    window.setTimeout(tick, days > 0 ? 1000 * ((seconds % 60) + 1) : 1000);
  };
  tick();
}

/* ---------------- Express popover ---------------- */

function expressPopover(header, shell) {
  const popover = document.getElementById('BoExpressPopover');
  if (!popover) return;
  popover.addEventListener('beforetoggle', (event) => {
    if (event.newState !== 'open') return;
    const rect = shell.getBoundingClientRect();
    popover.style.setProperty('--bo-express-top', `${Math.round(rect.bottom + 8)}px`);
    popover.style.setProperty('--bo-express-left', `${Math.round(rect.left)}px`);
  });
  // The header hides while a dialog is open; never leave the popover floating alone.
  document.addEventListener('bo:dialog:open', () => popover.matches(':popover-open') && popover.hidePopover());
}

/* ---------------- Desktop panels ---------------- */

function panels(header) {
  const triggers = [...header.querySelectorAll('[data-bo-panel-trigger]')];
  const panelOf = (trigger) => document.getElementById(trigger.getAttribute('aria-controls'));
  let current = null;
  let openedBy = '';
  let intentTimer = 0;
  let closeTimer = 0;

  const clearTimers = () => {
    window.clearTimeout(intentTimer);
    window.clearTimeout(closeTimer);
  };

  const close = () => {
    clearTimers();
    if (!current) return;
    current.setAttribute('aria-expanded', 'false');
    const panel = panelOf(current);
    if (panel) panel.hidden = true;
    current = null;
  };

  const open = (trigger, by) => {
    clearTimers();
    if (current === trigger) return;
    close();
    const panel = panelOf(trigger);
    if (!panel) return;
    const start = trigger.getBoundingClientRect().left - header.getBoundingClientRect().left - 16;
    header.style.setProperty('--bo-panel-start', `${Math.max(0, Math.round(start))}px`);
    panel.hidden = false;
    trigger.setAttribute('aria-expanded', 'true');
    current = trigger;
    openedBy = by;
  };

  const scheduleClose = () => {
    window.clearTimeout(intentTimer);
    window.clearTimeout(closeTimer);
    if (current) closeTimer = window.setTimeout(close, CLOSE_GRACE_MS);
  };

  const hoverable = () => desktop.matches && finePointer.matches;

  for (const trigger of triggers) {
    trigger.addEventListener('pointerenter', (event) => {
      if (event.pointerType !== 'mouse' || !hoverable()) return;
      window.clearTimeout(closeTimer);
      if (current) {
        open(trigger, 'hover'); // a sibling is open: switch instantly
        return;
      }
      window.clearTimeout(intentTimer);
      intentTimer = window.setTimeout(() => {
        if (trigger.matches(':hover')) open(trigger, 'hover');
      }, HOVER_INTENT_MS);
    });
    trigger.addEventListener('click', () => {
      if (current === trigger && openedBy !== 'hover') close();
      else open(trigger, 'click');
      openedBy = openedBy === 'hover' ? 'click' : openedBy;
    });
    trigger.addEventListener('keydown', (event) => {
      if (event.key !== 'ArrowDown') return;
      event.preventDefault();
      open(trigger, 'keyboard');
      panelOf(trigger)?.querySelector(FOCUSABLE)?.focus();
    });
  }

  // Leaving the header (bar + panels) closes after a short grace; other bar links close too.
  header.addEventListener('pointerleave', (event) => event.pointerType === 'mouse' && scheduleClose());
  header.addEventListener('pointerover', (event) => {
    if (event.pointerType !== 'mouse' || !current) return;
    const onTrigger = event.target.closest('[data-bo-panel-trigger]');
    const inPanel = event.target.closest('[data-bo-panel]');
    const inBar = event.target.closest('.bo-header__bar');
    if (onTrigger || inPanel) window.clearTimeout(closeTimer);
    else if (inBar && event.target.closest('a, button')) scheduleClose();
    else if (!inBar) window.clearTimeout(closeTimer);
  });

  document.addEventListener('pointerdown', (event) => {
    if (current && !header.contains(event.target)) close();
  });
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || !current) return;
    const trigger = current;
    close();
    trigger.focus();
  });
  header.addEventListener('focusout', (event) => {
    if (current && event.relatedTarget && !header.contains(event.relatedTarget)) close();
  });
  desktop.addEventListener('change', close);
  document.addEventListener('bo:dialog:open', close);

  header.querySelectorAll('[data-bo-rail]').forEach(dragScroll);
}

/** Mouse drag-to-scroll for horizontal rails (touch scrolls natively). */
export function dragScroll(rail) {
  let start = null;
  let moved = false;
  rail.addEventListener('pointerdown', (event) => {
    if (event.pointerType !== 'mouse' || event.button !== 0) return;
    start = { x: event.clientX, left: rail.scrollLeft };
    moved = false;
  });
  rail.addEventListener('pointermove', (event) => {
    if (!start) return;
    const dx = event.clientX - start.x;
    if (!moved && Math.abs(dx) < 5) return;
    if (!moved) {
      moved = true;
      rail.classList.add('is-dragging');
      rail.setPointerCapture(event.pointerId);
    }
    rail.scrollLeft = start.left - dx;
  });
  const end = () => {
    start = null;
    rail.classList.remove('is-dragging');
  };
  rail.addEventListener('pointerup', end);
  rail.addEventListener('pointercancel', end);
  rail.addEventListener(
    'click',
    (event) => {
      if (!moved) return;
      event.preventDefault();
      event.stopPropagation();
      moved = false;
    },
    true
  );
  rail.addEventListener('dragstart', (event) => event.preventDefault());
}

/* ---------------- Mobile menu ---------------- */

function mobileMenu(header) {
  const toggle = header.querySelector('[data-bo-drawer-toggle]');
  const drawer = document.getElementById('BoHeaderDrawer');
  const backdrop = document.querySelector('[data-bo-header-backdrop]');
  if (!toggle || !drawer) return { close() {} };
  let release = null;
  let isOpen = false;

  const visible = (el) => el.getClientRects().length > 0 && !el.closest('[hidden], [inert]');
  const focusables = () => [...header.querySelectorAll(FOCUSABLE)].filter(visible);

  const onKeydown = (event) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      close();
      return;
    }
    if (event.key !== 'Tab') return;
    const items = focusables();
    if (!items.length) return;
    const first = items[0];
    const last = items[items.length - 1];
    if (!header.contains(document.activeElement)) {
      event.preventDefault();
      first.focus();
    } else if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  };

  const open = () => {
    if (isOpen) return;
    isOpen = true;
    drawer.hidden = false;
    if (backdrop) backdrop.hidden = false;
    drawer.scrollTop = 0;
    toggle.setAttribute('aria-expanded', 'true');
    toggle.setAttribute('aria-label', toggle.dataset.labelClose || '');
    header.dataset.drawerOpen = '';
    document.addEventListener('keydown', onKeydown);
    load('@bo/dialog').then(({ lockScroll }) => {
      if (isOpen && !release) release = lockScroll();
    });
    (drawer.querySelector('[role="tab"][aria-selected="true"]') || drawer.querySelector(FOCUSABLE))?.focus({ preventScroll: true });
  };

  function close({ restoreFocus = true } = {}) {
    if (!isOpen) return;
    isOpen = false;
    drawer.hidden = true;
    if (backdrop) backdrop.hidden = true;
    toggle.setAttribute('aria-expanded', 'false');
    toggle.setAttribute('aria-label', toggle.dataset.labelOpen || '');
    delete header.dataset.drawerOpen;
    document.removeEventListener('keydown', onKeydown);
    release?.();
    release = null;
    if (restoreFocus) toggle.focus({ preventScroll: true });
  }

  toggle.addEventListener('click', () => (isOpen ? close() : open()));
  backdrop?.addEventListener('click', () => close());
  // iOS: a drag on the backdrop must not scroll the locked page.
  backdrop?.addEventListener('touchmove', (event) => event.cancelable && event.preventDefault(), { passive: false });
  desktop.addEventListener('change', (event) => event.matches && close({ restoreFocus: false }));

  // Tabs (roving tabindex, arrow keys).
  const tabs = [...drawer.querySelectorAll('[role="tab"]')];
  const select = (tab) => {
    for (const other of tabs) {
      const selected = other === tab;
      other.setAttribute('aria-selected', String(selected));
      other.tabIndex = selected ? 0 : -1;
      const panel = document.getElementById(other.getAttribute('aria-controls'));
      if (panel) panel.hidden = !selected;
    }
  };
  for (const tab of tabs) {
    tab.addEventListener('click', () => select(tab));
    tab.addEventListener('keydown', (event) => {
      const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
      if (!step) return;
      event.preventDefault();
      const next = tabs[(tabs.indexOf(tab) + step + tabs.length) % tabs.length];
      select(next);
      next.focus();
    });
  }

  return { close, get isOpen() { return isOpen; } };
}

/* ---------------- Counts ---------------- */

function counts(header) {
  const cartLink = header.querySelector('[data-bo-cart-open]');
  const cartCount = header.querySelector('[data-bo-cart-count]');
  const wishlistButton = header.querySelector('.bo-header__wishlist');

  document.addEventListener(EVENTS.cartUpdated, (event) => {
    const count = Number(event.detail?.cart?.item_count ?? NaN);
    if (Number.isNaN(count) || !cartLink) return;
    if (cartCount) cartCount.textContent = String(count);
    cartLink.toggleAttribute('data-filled', count > 0);
    const label = cartLink.dataset[count === 1 ? 'labelOne' : 'labelOther'];
    if (label) cartLink.setAttribute('aria-label', label.replace('[count]', count));
  });

  const setWishlist = (count) => wishlistButton?.toggleAttribute('data-filled', count > 0);
  document.addEventListener(EVENTS.wishlistUpdated, (event) => setWishlist(Number(event.detail?.count) || 0));
  try {
    const stored = JSON.parse(window.localStorage.getItem('eme_wishlist_v1') || '[]');
    setWishlist(Array.isArray(stored) ? stored.length : 0);
  } catch {
    /* storage unavailable */
  }
}

/* ---------------- Init ---------------- */

export function init() {
  if (ready) return;
  root = document.getElementById('BoHeader');
  if (!root) return;
  ready = true;
  const shell = root.querySelector('.bo-header__shell');

  watchHeight(shell);
  countdown(root);
  expressPopover(root, shell);
  panels(root);
  const menu = mobileMenu(root);
  counts(root);

  // Openers (delegated: buttons outside the header may use the same attributes).
  document.addEventListener('click', (event) => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey) return;
    const cartTrigger = event.target.closest('[data-bo-cart-open]');
    const searchTrigger = event.target.closest('[data-bo-search-open]');
    const wishlistTrigger = event.target.closest('[data-bo-wishlist-open]');
    const trigger = cartTrigger || searchTrigger || wishlistTrigger;
    if (!trigger) return;
    event.preventDefault();
    // From the mobile menu, return focus to the menu button once the dialog closes.
    const returnTo = root.querySelector('#BoHeaderDrawer')?.contains(trigger) ? root.querySelector('[data-bo-drawer-toggle]') : trigger;
    if (menu.isOpen) menu.close({ restoreFocus: false });
    if (cartTrigger) openCart(returnTo);
    else if (searchTrigger) openSearch(returnTo);
    else openWishlist(returnTo);
  });

  document.addEventListener(EVENTS.cartOpen, (event) => openCart(event.detail?.trigger));
  document.addEventListener(EVENTS.searchOpen, (event) => openSearch(event.detail?.trigger, event.detail?.query));
  document.addEventListener(EVENTS.wishlistOpen, (event) => openWishlist(event.detail?.trigger));
  document.addEventListener(EVENTS.cartLinesUpdate, (event) => {
    if (event.action !== 'add' || event.openCart === false) return;
    if (typeof window.__boPostCartUpsellMatches === 'function' && window.__boPostCartUpsellMatches(event)) return;
    openCart(event.trigger);
  });

  // Ctrl/Cmd + K toggles the search overlay.
  document.addEventListener('keydown', (event) => {
    if (event.key?.toLowerCase() !== 'k' || !(event.metaKey || event.ctrlKey) || event.altKey) return;
    event.preventDefault();
    load('@bo/search-overlay').then((mod) => mod.toggle?.(document.activeElement));
  });

  // ?cart=open (e.g. from the cart page or an email) opens the drawer once.
  const url = new URL(window.location.href);
  if (url.searchParams.get('cart') === 'open') {
    url.searchParams.delete('cart');
    window.history.replaceState(window.history.state, '', url);
    openCart(root.querySelector('[data-bo-cart-open]'));
  }

  // Warm the drawers' modules when the customer shows intent.
  root.addEventListener(
    'pointerover',
    (event) => {
      if (event.target.closest('[data-bo-cart-open]')) load('@bo/cart-drawer');
      else if (event.target.closest('[data-bo-search-open]')) load('@bo/search-overlay');
    },
    { passive: true }
  );
}

export default { init, openCart, openSearch, openWishlist, dragScroll };

/**
 * @bo/cart-drawer — the cart drawer (snippets/cart-drawer-dialog.liquid). Loaded at idle by
 * @bo/loader and on demand by @bo/header, which calls `open(trigger)`.
 *
 * Content is the server-rendered `cart-drawer` fragment (templates/cart.drawer.liquid), morphed
 * in with @bo/fragments at load and after every `eme:cart:updated`, so prices, discounts,
 * delivery estimate and recommendations always come from Liquid. Mutations go through @bo/cart
 * only: quantity steps are applied optimistically and coalesced per line (rapid taps send one
 * request), remove = quantity 0, recommendations add with the size sheet.
 */
import { cart } from '@bo/cart';
import { dialog } from '@bo/dialog';
import { fragments } from '@bo/fragments';
import { EVENTS } from '@bo/events';
import { t } from '@bo/config';
import { syncToggles } from '@bo/wishlist-drawer';

let el = null;
let drawer = null;
let cssReady = Promise.resolve();
let loading = null;
let stale = true;
let sheetTrigger = null;

const $ = (selector, scope = el) => scope?.querySelector(selector);

function loadCss(href) {
  if (!href || document.querySelector(`link[data-bo-css="${href}"]`)) return Promise.resolve();
  return new Promise((resolve) => {
    const link = Object.assign(document.createElement('link'), { rel: 'stylesheet', href });
    link.dataset.boCss = href;
    link.onload = link.onerror = () => resolve();
    document.head.append(link);
  });
}

const announce = (message) => {
  const live = $('[data-cart-live]');
  if (!live) return;
  live.textContent = '';
  window.setTimeout(() => (live.textContent = message), 50);
};

function notice(message) {
  const box = $('[data-cart-notice]');
  if (!box) return;
  box.hidden = !message;
  $('[data-cart-notice-text]', box).textContent = message || '';
}

/** Re-renders the drawer body from the server. */
function refresh() {
  if (!el) return Promise.resolve();
  stale = false;
  loading = fragments
    .refresh('cart-drawer', { url: el.dataset.cartUrl, view: 'drawer', key: 'cart-drawer' })
    .then(() => {
      el.removeAttribute('data-busy');
      updateRail();
      syncToggles(el);
    })
    .catch((error) => {
      if (error?.name === 'AbortError') return;
      stale = true;
      notice(t('cart_uncertain'));
    })
    .finally(() => {
      loading = null;
    });
  return loading;
}

/* ---------------- Quantities ---------------- */

function setQuantity(line, quantity, row) {
  const value = Math.max(0, Number(quantity) || 0);
  const input = row?.querySelector('[data-cart-input]');
  if (input && document.activeElement !== input) input.value = String(value);
  row?.setAttribute('aria-busy', 'true');
  if (value === 0) row?.classList.add('is-removing');
  el.setAttribute('data-busy', '');
  notice('');
  cart.change({ line, quantity: value }, { source: 'drawer', sourceId: 'CartDrawer' }).catch((error) => {
    if (error?.name === 'AbortError') return; // superseded by a newer tap on the same line
    row?.removeAttribute('aria-busy');
    row?.classList.remove('is-removing');
    el.removeAttribute('data-busy');
    notice(error?.message || t('cart_update_error'));
  });
}

function onClick(event) {
  const target = event.target;

  const stepButton = target.closest('[data-cart-step]');
  if (stepButton) {
    const row = stepButton.closest('[data-bo-key]');
    const input = row?.querySelector('[data-cart-input]');
    const step = Number(input?.step) || 1;
    const max = Number(input?.max) || Infinity;
    const next = Math.min(max, Math.max(0, (Number(input?.value) || 0) + step * Number(stepButton.dataset.cartStep)));
    setQuantity(stepButton.dataset.cartLine, next, row);
    return;
  }

  const removeButton = target.closest('[data-cart-quantity]');
  if (removeButton) {
    setQuantity(removeButton.dataset.cartLine, removeButton.dataset.cartQuantity, removeButton.closest('[data-bo-key]'));
    return;
  }

  const railStep = target.closest('[data-rail-step]');
  if (railStep) {
    const rail = $('[data-cart-rail]');
    const card = rail?.firstElementChild;
    if (rail && card) rail.scrollBy({ left: Number(railStep.dataset.railStep) * (card.getBoundingClientRect().width + 8), behavior: 'smooth' });
    return;
  }

  const addButton = target.closest('[data-rec-add]');
  if (addButton) {
    addVariant(addButton.dataset.recAdd, addButton);
    return;
  }

  const chooseButton = target.closest('[data-rec-choose]');
  if (chooseButton) {
    openSheet(chooseButton);
    return;
  }

  if (target.closest('[data-cart-sheet-close]')) {
    closeSheet();
    return;
  }

  const option = target.closest('[data-variant-id]');
  if (option && option.closest('[data-cart-sheet]')) {
    addVariant(option.dataset.variantId, option).then((ok) => ok && closeSheet());
    return;
  }

  if (target.closest('[data-cart-recheck]')) {
    notice('');
    cart.refresh().then(refresh).catch(() => notice(t('network_error')));
  }
}

function onChange(event) {
  const input = event.target.closest('[data-cart-input]');
  if (!input) return;
  setQuantity(input.dataset.cartLine, input.value, input.closest('[data-bo-key]'));
}

/* ---------------- Recommendations ---------------- */

async function addVariant(id, button) {
  button.setAttribute('aria-busy', 'true');
  button.disabled = true;
  try {
    await cart.add({ id, quantity: 1 }, { source: 'recommendations', sourceId: 'CartDrawer', trigger: button, openCart: false });
    announce(t('cart_added'));
    return true;
  } catch (error) {
    if (error?.name !== 'AbortError') {
      const sheetNotice = $('[data-cart-sheet-notice]');
      if (sheetNotice && !$('[data-cart-sheet]').hidden) sheetNotice.textContent = error?.message || t('cart_add_error');
      else notice(error?.message || t('cart_add_error'));
    }
    return false;
  } finally {
    if (button.isConnected) {
      button.removeAttribute('aria-busy');
      button.disabled = false;
    }
  }
}

function openSheet(trigger) {
  const sheet = $('[data-cart-sheet]');
  const card = trigger.closest('[data-bo-key]');
  let variants = [];
  try {
    variants = JSON.parse(card?.querySelector('[data-rec-variants]')?.textContent || '[]');
  } catch {
    variants = [];
  }
  if (!sheet || !variants.length) return;
  sheetTrigger = trigger;
  $('[data-cart-sheet-title]', sheet).textContent = trigger.dataset.recTitle || '';
  $('[data-cart-sheet-notice]', sheet).textContent = '';
  const options = $('[data-cart-sheet-options]', sheet);
  options.replaceChildren(
    ...variants.map((variant) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'bo-cart__sheet-option';
      button.dataset.variantId = variant.id;
      button.disabled = !variant.available;
      const name = document.createElement('span');
      name.textContent = variant.title;
      const price = document.createElement('small');
      price.textContent = variant.available ? variant.price : t('sold_out');
      button.append(name, price);
      return button;
    })
  );
  options.classList.toggle('is-long', variants.some((variant) => String(variant.title).length > 6));
  sheet.hidden = false;
  (options.querySelector('button:not(:disabled)') || $('.bo-cart__sheet-panel', sheet)).focus();
}

function closeSheet() {
  const sheet = $('[data-cart-sheet]');
  if (!sheet || sheet.hidden) return;
  sheet.hidden = true;
  if (sheetTrigger?.isConnected) sheetTrigger.focus();
  else $('.bo-cart__panel')?.focus();
  sheetTrigger = null;
}

function updateRail() {
  const rail = $('[data-cart-rail]');
  if (!rail) return;
  const [prev, next] = el.querySelectorAll('[data-rail-step]');
  const max = rail.scrollWidth - rail.clientWidth - 1;
  if (prev) prev.disabled = rail.scrollLeft <= 0;
  if (next) next.disabled = rail.scrollLeft >= max;
  rail.closest('.bo-cart__recs')?.toggleAttribute('data-scrollable', max > 0);
  if (!rail.dataset.bound) {
    rail.dataset.bound = '';
    rail.addEventListener('scroll', updateRail, { passive: true });
  }
}

/* ---------------- Setup ---------------- */

function setup() {
  if (el) return true;
  el = document.getElementById('CartDrawer');
  if (!el) return false;
  cssReady = loadCss(el.dataset.css);
  drawer = dialog(el);

  el.addEventListener('click', onClick);
  el.addEventListener('change', onChange);
  el.addEventListener('keydown', (event) => {
    // Escape closes the size sheet first, not the drawer.
    if (event.key === 'Escape' && !$('[data-cart-sheet]').hidden) {
      event.preventDefault();
      event.stopPropagation();
      closeSheet();
    }
    if (event.key === 'Enter' && event.target.matches?.('[data-cart-input]')) {
      event.preventDefault();
      event.target.blur();
    }
  });
  el.addEventListener('cancel', (event) => {
    if (!$('[data-cart-sheet]').hidden) {
      event.preventDefault();
      event.stopImmediatePropagation();
      closeSheet();
    }
  }, true);
  el.addEventListener('bo:dialog:close', closeSheet);

  let queued = false;
  document.addEventListener(EVENTS.cartUpdated, () => {
    if (queued) return;
    queued = true;
    queueMicrotask(() => {
      queued = false;
      if (drawer.isOpen || !loading) refresh();
      else stale = true;
    });
  });
  document.addEventListener(EVENTS.cartLinesUpdate, (event) => {
    if (event.action === 'add') el.setAttribute('data-busy', '');
  });
  document.addEventListener(EVENTS.cartUncertain, () => {
    el.removeAttribute('data-busy');
    notice(t('cart_uncertain'));
  });
  document.addEventListener(EVENTS.cartError, (event) => {
    if (event.source === 'drawer' || event.source === 'recommendations') return; // shown inline
    if (drawer.isOpen) notice(event.message || t('cart_add_error'));
    el.removeAttribute('data-busy');
  });
  window.addEventListener('resize', updateRail, { passive: true });

  refresh();
  return true;
}

export function init() {
  setup();
}

/** Opens the drawer (re-fetching first when the cart changed while it was closed). */
export async function open(trigger) {
  if (!setup()) {
    window.location.href = window.Shopify?.routes?.root ? `${window.Shopify.routes.root}cart` : '/cart';
    return;
  }
  await cssReady;
  if (stale && !loading) refresh();
  await drawer.open(trigger);
  updateRail();
}

export function close() {
  return drawer?.close('api');
}

export default { init, open, close };

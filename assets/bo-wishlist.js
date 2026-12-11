/**
 * @bo/wishlist — owner of the `eme_wishlist_v1` localStorage store (kept from the Horizon theme
 * so real customers keep their saved items). Item shape: { handle, title, url, image, price }.
 * Max 60 items, newest first. Falls back to memory when storage is unavailable.
 *
 *   import { wishlist } from '@bo/wishlist';
 *   wishlist.toggle({ handle, title, url, image, price });   // → { saved, full }
 *   wishlist.has(handle); wishlist.items(); wishlist.open(trigger);
 *
 * Events (document):
 *  - listens `eme:wishlist:toggle` { product } — any module may emit it instead of importing this
 *    one; it is handled (preventDefault) here.
 *  - emits  `eme:wishlist:updated` { items, count, action: 'add'|'remove'|'restore'|'sync', handle, full? }
 *  - emits  `eme:wishlist:open` { trigger } via wishlist.open() — the wishlist drawer listens.
 * Cross-tab changes (storage event) emit `eme:wishlist:updated` with action 'sync'.
 */
import { EVENTS, emit } from '@bo/events';

export const STORAGE_KEY = 'eme_wishlist_v1';
export const MAX_ITEMS = 60;

let memory = [];
let storageFailed = false;
let sessionOnly = false;

const normalizeUrl = (url, handle) => {
  try {
    const parsed = new URL(url || `/products/${encodeURIComponent(handle)}`, window.location.origin);
    if (!['http:', 'https:'].includes(parsed.protocol) || parsed.origin !== window.location.origin) return '#';
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return '#';
  }
};

/** Validates, de-duplicates and caps a list of items. */
export const sanitize = (items) => {
  if (!Array.isArray(items)) return [];
  const seen = new Set();
  const clean = [];
  for (const item of items) {
    if (!item || typeof item !== 'object') continue;
    const handle = String(item.handle || '').trim();
    if (!handle || seen.has(handle)) continue;
    seen.add(handle);
    clean.push({
      handle,
      title: String(item.title || '').trim(),
      url: normalizeUrl(item.url, handle),
      image: String(item.image || '').trim(),
      price: String(item.price || '').trim(),
    });
    if (clean.length >= MAX_ITEMS) break;
  }
  return clean;
};

const read = () => {
  if (storageFailed) return [...memory];
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    memory = sanitize(stored ? JSON.parse(stored) : []);
  } catch {
    /* corrupted or blocked storage: keep memory */
  }
  return [...memory];
};

const write = (items, meta) => {
  memory = sanitize(items);
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(memory));
  } catch {
    storageFailed = true;
    sessionOnly = true;
  }
  emit(EVENTS.wishlistUpdated, { items: [...memory], count: memory.length, sessionOnly, ...meta });
  return [...memory];
};

export const wishlist = {
  MAX_ITEMS,
  /** @returns {Array<{handle,title,url,image,price}>} */
  items: () => read(),
  get count() {
    return read().length;
  },
  /** True when storage failed and items only live for this visit. */
  get sessionOnly() {
    return sessionOnly;
  },
  has: (handle) => read().some((item) => item.handle === handle),

  /** Adds (newest first). Returns { saved, full }. */
  add(product) {
    const items = read();
    if (!product?.handle) return { saved: false, full: false };
    if (items.some((item) => item.handle === product.handle)) return { saved: true, full: false };
    if (items.length >= MAX_ITEMS) {
      emit(EVENTS.wishlistUpdated, { items, count: items.length, action: 'add', handle: product.handle, full: true, sessionOnly });
      return { saved: false, full: true };
    }
    write([product, ...items], { action: 'add', handle: product.handle });
    return { saved: true, full: false };
  },

  /** Removes by handle. Returns { item, index } for undo, or null. */
  remove(handle) {
    const items = read();
    const index = items.findIndex((item) => item.handle === handle);
    if (index < 0) return null;
    const [item] = items.splice(index, 1);
    write(items, { action: 'remove', handle });
    return { item, index };
  },

  /** Re-inserts a removed item at its old position (undo). */
  restore({ item, index }) {
    const items = read();
    if (!item || items.some((saved) => saved.handle === item.handle) || items.length >= MAX_ITEMS) return false;
    items.splice(Math.min(index, items.length), 0, item);
    write(items, { action: 'restore', handle: item.handle });
    return true;
  },

  /** Toggles a product. Returns { saved, full }. */
  toggle(product) {
    if (!product?.handle) return { saved: false, full: false };
    if (this.has(product.handle)) {
      this.remove(product.handle);
      return { saved: false, full: false };
    }
    return this.add(product);
  },

  /** Asks the wishlist drawer to open. */
  open(trigger = null) {
    emit(EVENTS.wishlistOpen, { trigger });
  },
};

document.addEventListener(EVENTS.wishlistToggle, (event) => {
  const product = event.detail?.product || event.detail;
  if (!product?.handle || event.defaultPrevented) return;
  if (event.cancelable) event.preventDefault();
  wishlist.toggle(product);
});

window.addEventListener('storage', (event) => {
  if (event.key !== STORAGE_KEY && event.key !== null) return;
  storageFailed = false;
  const items = read();
  emit(EVENTS.wishlistUpdated, { items, count: items.length, action: 'sync', sessionOnly });
});

export default wishlist;

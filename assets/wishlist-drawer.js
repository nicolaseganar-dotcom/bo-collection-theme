/**
 * @bo/wishlist-drawer — saved items drawer (snippets/header-wishlist-drawer.liquid) on top of
 * @bo/wishlist (the only owner of `eme_wishlist_v1`). Loaded at idle; @bo/header calls
 * `open(trigger)`. Also owns the `[data-bo-wishlist-toggle]` bookmarks of the header areas
 * (search overlay cards, cart recommendations): delegated click → wishlist.toggle, and
 * `syncToggles(scope)` keeps aria-pressed in step with the store.
 */
import { wishlist } from '@bo/wishlist';
import { dialog } from '@bo/dialog';
import { EVENTS } from '@bo/events';
import { t } from '@bo/config';

let el = null;
let drawer = null;
let cssReady = Promise.resolve();
let lastRemoved = null;
let feedbackTimer = 0;

const announce = (message) => {
  const live = document.getElementById('BoLive');
  if (!live) return;
  live.textContent = '';
  window.setTimeout(() => (live.textContent = message), 50);
};

function loadCss(href) {
  if (!href || document.querySelector(`link[data-bo-css="${href}"]`)) return Promise.resolve();
  return new Promise((resolve) => {
    const link = Object.assign(document.createElement('link'), { rel: 'stylesheet', href });
    link.dataset.boCss = href;
    link.onload = link.onerror = () => resolve();
    document.head.append(link);
  });
}

/** Marks every `[data-bo-wishlist-toggle]` in `scope` as saved / not saved. */
export function syncToggles(scope = document, items = wishlist.items()) {
  const saved = new Set(items.map((item) => item.handle));
  for (const button of scope.querySelectorAll('[data-bo-wishlist-toggle]')) {
    const isSaved = saved.has(button.dataset.handle);
    button.setAttribute('aria-pressed', String(isSaved));
    button.classList.toggle('is-saved', isSaved);
  }
}

document.addEventListener('click', (event) => {
  const button = event.target.closest?.('[data-bo-wishlist-toggle]');
  if (!button) return;
  event.preventDefault();
  const { handle, title, url, image, price } = button.dataset;
  const { saved, full } = wishlist.toggle({ handle, title, url, image, price });
  if (full) announce(t('wishlist_full'));
  else announce(t(saved ? 'wishlist_saved' : 'wishlist_removed'));
});

/* ---------------- Drawer ---------------- */

function summary(count) {
  const template = count === 1 ? el.dataset.countOne : el.dataset.countOther;
  return (template || '[count]').replace('[count]', count);
}

function render(items = wishlist.items()) {
  if (!el) return;
  const list = el.querySelector('[data-wishlist-items]');
  const template = el.querySelector('[data-wishlist-item-template]');
  el.querySelector('[data-wishlist-summary]').textContent = summary(items.length);
  el.querySelector('[data-wishlist-empty]').hidden = items.length > 0;
  list.hidden = items.length === 0;

  const focusedHandle = el.contains(document.activeElement) ? document.activeElement.closest('[data-handle]')?.dataset.handle : null;
  list.replaceChildren(
    ...items.map((item) => {
      const node = template.content.firstElementChild.cloneNode(true);
      node.dataset.handle = item.handle;
      for (const link of node.querySelectorAll('[data-item-link]')) link.href = item.url;
      node.querySelector('[data-item-title]').textContent = item.title || item.handle;
      node.querySelector('[data-item-price]').textContent = item.price;
      const image = node.querySelector('[data-item-image]');
      if (item.image) {
        image.src = item.image;
        node.querySelector('[data-item-placeholder]').remove();
      } else {
        image.remove();
      }
      const remove = node.querySelector('[data-wishlist-remove]');
      remove.dataset.handle = item.handle;
      remove.setAttribute('aria-label', (remove.dataset.label || '').replace('[title]', item.title || item.handle));
      return node;
    })
  );
  if (focusedHandle) list.querySelector(`[data-handle="${CSS.escape(focusedHandle)}"] [data-wishlist-remove]`)?.focus();
}

function feedback(message, { undo = false } = {}) {
  const box = el.querySelector('[data-wishlist-feedback]');
  box.hidden = false;
  el.querySelector('[data-wishlist-status]').textContent = message;
  el.querySelector('[data-wishlist-undo]').hidden = !undo;
  window.clearTimeout(feedbackTimer);
  feedbackTimer = window.setTimeout(() => {
    box.hidden = true;
    lastRemoved = null;
  }, 6000);
}

function setup() {
  if (el) return true;
  el = document.getElementById('WishlistDrawer');
  if (!el) return false;
  cssReady = loadCss(el.dataset.css);
  drawer = dialog(el);

  el.addEventListener('click', (event) => {
    const remove = event.target.closest('[data-wishlist-remove]');
    if (remove) {
      const row = remove.closest('li');
      const nextHandle = (row?.nextElementSibling || row?.previousElementSibling)?.dataset.handle || '';
      lastRemoved = wishlist.remove(remove.dataset.handle);
      if (lastRemoved) feedback(t('wishlist_removed'), { undo: true });
      const nextButton = nextHandle && el.querySelector(`li[data-handle="${CSS.escape(nextHandle)}"] [data-wishlist-remove]`);
      (nextButton || el.querySelector('[data-wishlist-undo]'))?.focus();
      return;
    }
    if (event.target.closest('[data-wishlist-undo]') && lastRemoved) {
      const handle = lastRemoved.item?.handle || '';
      if (wishlist.restore(lastRemoved)) feedback(t('wishlist_restored'));
      lastRemoved = null;
      (el.querySelector(`[data-handle="${CSS.escape(handle)}"] [data-wishlist-remove]`) || el.querySelector('.bo-wishlist__panel'))?.focus();
    }
  });
  el.addEventListener('bo:dialog:close', () => {
    el.querySelector('[data-wishlist-feedback]').hidden = true;
    lastRemoved = null;
  });
  render();
  return true;
}

document.addEventListener(EVENTS.wishlistUpdated, (event) => {
  const items = event.detail?.items || wishlist.items();
  syncToggles(document, items);
  render(items);
});
document.addEventListener(EVENTS.fragmentUpdated, (event) => event.target && syncToggles(event.target));

export function init() {
  setup();
  syncToggles(document);
}

export async function open(trigger) {
  if (!setup()) return;
  await cssReady;
  render();
  await drawer.open(trigger);
}

export default { init, open, syncToggles };

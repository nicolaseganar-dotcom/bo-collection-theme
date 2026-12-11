/**
 * @bo/product-card — behaviour of snippets/product-card.liquid. OWNER: agent 2.
 *
 * Loading: every card carries `data-bo-module="@bo/product-card" data-bo-load="interaction"`
 * (first hover / touch / focus loads it and replays the click), and the i18n script of the first
 * card of each grid carries `data-bo-load="idle"` so saved wishlist items are marked soon after
 * load. All listeners are delegated on document (module scope, registered once), so cards added
 * later (infinite scroll, filters, tab panels, search overlay) work without re-initialisation.
 *
 *  - wishlist bookmark → @bo/wishlist (`eme_wishlist_v1`), synced on `eme:wishlist:updated`,
 *    `bo:cards:added`, `bo:fragment:updated` and bfcache restores;
 *  - desktop: size buttons on hover add with @bo/cart (drawer opens via shopify:cart:lines-update);
 *  - touch / keyboard: the "+" opens the size bottom sheet (@bo/dialog, swipe down to close);
 *  - colour dots switch image, price, sizes and link to that colour's variant.
 */
import { config, t as configT } from '@bo/config';
import { EVENTS, emit } from '@bo/events';
import { cart } from '@bo/cart';
import { wishlist } from '@bo/wishlist';
import { dialog } from '@bo/dialog';

/* ---------------- strings ---------------- */

let strings = null;
const t = (key) => {
  if (!strings) {
    strings = {};
    const source = document.querySelector('script[data-bo-card-i18n]');
    if (source) {
      try {
        // `| t` HTML-escapes its output: decode entities back to plain text.
        const decoder = document.createElement('textarea');
        for (const [name, value] of Object.entries(JSON.parse(source.textContent))) {
          decoder.innerHTML = String(value);
          strings[name] = decoder.value;
        }
      } catch {
        /* keep server-rendered labels */
      }
    }
  }
  return strings[key] || '';
};

const announce = (message) => {
  const live = document.getElementById('BoLive');
  if (!live || !message) return;
  live.textContent = '';
  requestAnimationFrame(() => {
    live.textContent = message;
  });
};

/* ---------------- wishlist ---------------- */

const syncWishlist = (scope = document, handles = null) => {
  const set = handles || new Set(wishlist.items().map((item) => item.handle));
  for (const button of scope.querySelectorAll('[data-bo-card-wishlist]')) {
    const saved = set.has(button.dataset.productHandle);
    if (button.getAttribute('aria-pressed') !== String(saved)) button.setAttribute('aria-pressed', String(saved));
    const label = t(saved ? 'unsave' : 'save');
    if (label) button.setAttribute('aria-label', label.replace('[title]', button.dataset.productTitle || ''));
  }
};

const toggleWishlist = (button) => {
  const { productHandle: handle, productTitle: title, productUrl: url, productImage: image, productPrice: price } = button.dataset;
  const { saved, full } = wishlist.toggle({ handle, title, url, image, price });
  if (full) announce(configT('wishlist_full'));
  else announce(configT(saved ? 'wishlist_saved' : 'wishlist_removed'));
};

/* ---------------- add to cart ---------------- */

let busy = false;

/**
 * Adds one unit of a variant. From the sheet the drawer is opened only after the sheet has
 * closed, so the two modals never stack and focus ends in the drawer.
 */
const addToCart = async (button) => {
  const variantId = Number(button.dataset.boCardAdd);
  if (busy || !variantId || button.disabled) return;
  busy = true;
  button.setAttribute('aria-busy', 'true');
  const inSheet = Boolean(sheet && sheet.element.contains(button));
  const card = inSheet ? sheetCard : button.closest('[data-bo-card]');
  const status = inSheet ? sheet.element.querySelector('.bo-card-sheet__status') : null;
  if (status) status.textContent = '';
  const autoOpen = config.settings?.autoOpenCart !== false;
  try {
    const result = await cart.add(
      { id: variantId, quantity: 1 },
      {
        source: 'product-card',
        sourceId: card?.dataset.productId || '',
        trigger: inSheet ? sheetTrigger : button,
        openCart: autoOpen && !inSheet,
      }
    );
    if (inSheet) {
      const trigger = sheetTrigger;
      await sheet.close('added');
      if (autoOpen) emit(EVENTS.cartOpen, { cart: result, trigger });
    }
    if (!autoOpen) announce(t('added') || configT('cart_added'));
  } catch (error) {
    const message = error?.definite && error.message ? error.message : t('error') || configT('cart_add_error');
    if (status) status.textContent = message;
    else announce(message);
  } finally {
    busy = false;
    button.removeAttribute('aria-busy');
  }
};

/* ---------------- quick-add sheet ---------------- */

let sheet = null;
let sheetCard = null;
let sheetTrigger = null;

const getSheet = () => {
  if (sheet) return sheet;
  const element = document.createElement('dialog');
  element.id = 'QuickAddSheet';
  element.className = 'bo-dialog bo-dialog--sheet bo-card-sheet';
  element.setAttribute('aria-labelledby', 'QuickAddSheetTitle');
  element.innerHTML = `
    <div class="bo-dialog__panel" tabindex="-1">
      <span class="bo-dialog__handle" data-bo-sheet-handle aria-hidden="true"></span>
      <div class="bo-card-sheet__head">
        <div>
          <p class="bo-card-sheet__title" id="QuickAddSheetTitle"></p>
          <p class="bo-card-sheet__price"></p>
        </div>
        <button type="button" class="bo-card-sheet__close" data-bo-dialog-close>
          <svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true" focusable="false"><path d="m1 1 10 10M11 1 1 11" stroke="currentColor" stroke-width="1.2"/></svg>
        </button>
      </div>
      <div class="bo-dialog__body">
        <p class="bo-card-sheet__label"></p>
        <div class="bo-card-sheet__sizes" role="group"></div>
        <p class="bo-card-sheet__status" role="status"></p>
        <a class="bo-card-sheet__link" href="#"></a>
      </div>
    </div>`;
  // textContent / setAttribute keep translated text out of the HTML parser.
  element.querySelector('.bo-card-sheet__close').setAttribute('aria-label', t('close') || configT('close'));
  element.querySelector('.bo-card-sheet__label').textContent = t('choose');
  element.querySelector('.bo-card-sheet__link').textContent = t('view');
  document.body.append(element);
  sheet = dialog(element, {
    onClose: () => {
      sheetCard = null;
      sheetTrigger = null;
    },
  });
  return sheet;
};

const openSheet = (card, trigger) => {
  const instance = getSheet();
  const el = instance.element;
  const title = card.querySelector('.bo-card__title a');
  el.querySelector('.bo-card-sheet__title').textContent = title?.textContent.trim() || '';
  const price = el.querySelector('.bo-card-sheet__price');
  const cardPrice = card.querySelector('[data-bo-card-price]');
  price.className = `bo-card-sheet__price ${cardPrice?.className || ''}`;
  price.replaceChildren(...(cardPrice ? [...cardPrice.childNodes].map((node) => node.cloneNode(true)) : []));
  el.querySelector('.bo-card-sheet__link').href = card.dataset.productUrl || title?.href || '#';
  el.querySelector('.bo-card-sheet__status').textContent = '';
  const sizes = el.querySelector('.bo-card-sheet__sizes');
  sizes.replaceChildren(
    ...[...card.querySelectorAll('[data-bo-card-quick] [data-bo-card-add]')]
      .filter((button) => !button.hidden)
      .map((button) => {
        const clone = button.cloneNode(true);
        clone.removeAttribute('aria-busy');
        return clone;
      })
  );
  sizes.setAttribute('aria-label', el.querySelector('.bo-card-sheet__label').textContent);
  const single = sizes.children.length === 1 && sizes.firstElementChild.classList.contains('bo-card__size--single');
  el.querySelector('.bo-card-sheet__label').hidden = single;
  // First available size gets focus (dialog focuses [data-bo-autofocus]).
  sizes.querySelector('button:not(:disabled)')?.setAttribute('data-bo-autofocus', '');
  sheetCard = card;
  sheetTrigger = trigger;
  instance.open(trigger);
};

/* ---------------- colour dots ---------------- */

const renderPrice = (card, price, compare) => {
  const box = card.querySelector('[data-bo-card-price]');
  if (!box) return;
  const label = (text) => {
    const span = document.createElement('span');
    span.className = 'visually-hidden';
    span.textContent = `${text} `;
    return span;
  };
  const current = document.createElement('span');
  current.className = 'bo-card__current';
  if (compare) {
    const s = document.createElement('s');
    s.className = 'bo-card__compare';
    s.append(label(t('regular')), compare.trim());
    current.append(label(t('sale')), price.trim());
    box.replaceChildren(s, current);
  } else {
    current.textContent = price.trim();
    box.replaceChildren(current);
  }
  box.classList.toggle('bo-card__price--sale', Boolean(compare));
};

const selectColor = (card, dot) => {
  const color = dot.dataset.boCardColor;
  // The server-rendered colour is the one the hover / flat-shot images belong to.
  if (card.dataset.initialColor === undefined) card.dataset.initialColor = card.dataset.color || '';
  card.dataset.color = color;
  for (const other of card.querySelectorAll('[data-bo-card-color]')) {
    const active = other === dot;
    other.classList.toggle('bo-card__dot--active', active);
    other.setAttribute('aria-pressed', String(active));
  }
  for (const button of card.querySelectorAll('.bo-card__size[data-color]')) button.hidden = button.dataset.color !== color;
  const url = dot.dataset.variantUrl;
  if (url) {
    card.dataset.productUrl = url;
    for (const link of card.querySelectorAll('[data-bo-card-link]')) link.href = url;
  }
  const img = card.querySelector('.bo-card__img--primary');
  if (img && img.dataset.originalSrc === undefined) {
    img.dataset.originalSrcset = img.getAttribute('srcset') || '';
    img.dataset.originalSrc = img.getAttribute('src') || '';
  }
  const original = color === card.dataset.initialColor;
  if (img) {
    if (original) {
      img.srcset = img.dataset.originalSrcset;
      img.src = img.dataset.originalSrc;
    } else if (dot.dataset.srcset) {
      img.srcset = dot.dataset.srcset;
      img.src = dot.dataset.src;
    }
  }
  // Hover and flat-shot images show the default colour: hide them for another colour.
  for (const el of card.querySelectorAll('.bo-card__img--alt, .bo-card__img--product')) {
    el.toggleAttribute('hidden', !original && Boolean(dot.dataset.srcset));
  }
  if (dot.dataset.price) renderPrice(card, dot.dataset.price, dot.dataset.compare);
};

/* ---------------- delegation (registered once) ---------------- */

document.addEventListener('click', (event) => {
  const target = event.target instanceof Element ? event.target : null;
  if (!target) return;

  const add = target.closest('[data-bo-card-add]');
  if (add && (add.closest('[data-bo-card]') || add.closest('#QuickAddSheet'))) {
    event.preventDefault();
    addToCart(add);
    return;
  }
  const plus = target.closest('[data-bo-card-plus]');
  if (plus) {
    event.preventDefault();
    const card = plus.closest('[data-bo-card]');
    if (card) openSheet(card, plus);
    return;
  }
  const heart = target.closest('[data-bo-card-wishlist]');
  if (heart) {
    event.preventDefault();
    toggleWishlist(heart);
    return;
  }
  const dot = target.closest('[data-bo-card-color]');
  if (dot) {
    event.preventDefault();
    const card = dot.closest('[data-bo-card]');
    if (card) selectColor(card, dot);
  }
});

document.addEventListener(EVENTS.wishlistUpdated, (event) => {
  const items = event.detail?.items;
  syncWishlist(document, Array.isArray(items) ? new Set(items.map((item) => item.handle)) : null);
});
for (const name of [EVENTS.cardsAdded, EVENTS.fragmentUpdated]) {
  document.addEventListener(name, (event) => syncWishlist(event.target instanceof Element ? event.target : document));
}
window.addEventListener('pageshow', (event) => {
  if (event.persisted) syncWishlist();
});

syncWishlist();

/** Loader hook: runs once per armed element (card or i18n script). */
export function init(element) {
  if (element.matches('[data-bo-card]')) syncWishlist(element);
}

export default { init };

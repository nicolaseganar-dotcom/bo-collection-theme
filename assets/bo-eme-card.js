// BO · EME product card behaviour (snippets/bo-eme-card.liquid) and EME tab headings.
// Loaded as a module by every section that renders cards; modules run once per page.
// Everything is event-delegated on document, so cards appended later (load more,
// filters, tab panels) work without re-initialisation.

const WISHLIST_KEY = 'eme_wishlist_v1';
const root = () => window.Shopify?.routes?.root || '/';

// Translated strings come from the storefront locales: the first card of each grid renders
// <script type="application/json" data-bo-eme-card-i18n> (snippets/bo-eme-card.liquid).
// FALLBACK covers grids whose first card is not rendered (or pages without cards yet).
const FALLBACK = {
  save: 'Guardar [title]',
  unsave: 'Quitar [title] de guardados',
  choose: 'Selecciona tu talla',
  view: 'Ver producto',
  close: 'Cerrar',
  error: 'No pudimos agregar el producto. Inténtalo de nuevo.',
  regular: 'Precio habitual',
  sale: 'Precio de oferta',
};
let strings;
const t = (key) => {
  if (!strings) {
    const source = document.querySelector('script[data-bo-eme-card-i18n]');
    if (!source) return FALLBACK[key] || '';
    try {
      // The `t` filter HTML-escapes its output; decode entities (e.g. &#39;) back to plain text.
      const decoder = document.createElement('textarea');
      strings = Object.fromEntries(
        Object.entries(JSON.parse(source.textContent)).map(([key, value]) => {
          decoder.innerHTML = String(value);
          return [key, decoder.value];
        }),
      );
    } catch (_) {
      strings = {};
    }
  }
  return strings[key] || FALLBACK[key] || '';
};

/* ---------------- wishlist state (header owns storage + drawer) ---------------- */
const savedHandles = () => {
  try {
    const items = JSON.parse(localStorage.getItem(WISHLIST_KEY) || '[]');
    return new Set(Array.isArray(items) ? items.map((item) => item && item.handle) : []);
  } catch (_) {
    return new Set();
  }
};
const syncWishlist = (scope = document, handles) => {
  const set = handles || savedHandles();
  scope.querySelectorAll('.bo-eme-card [data-eme-wishlist-toggle]').forEach((button) => {
    const saved = set.has(button.dataset.productHandle);
    button.setAttribute('aria-pressed', String(saved));
    const label = t(saved ? 'unsave' : 'save');
    // Without the strings, keep the server-rendered label rather than guessing a language.
    if (label) button.setAttribute('aria-label', label.replace('[title]', button.dataset.productTitle || ''));
  });
};

/* ---------------- cart ---------------- */
let busy = false;
const addToCart = async (variantId, trigger) => {
  if (busy || !variantId) return;
  busy = true;
  trigger?.setAttribute('aria-busy', 'true');
  const status = trigger?.closest('.bo-eme-sheet')?.querySelector('.bo-eme-sheet__status');
  try {
    const response = await fetch(`${root()}cart/add.js`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ items: [{ id: Number(variantId), quantity: 1 }] }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.description || data.message || t('error'));
    // The item is in the cart now; a failed refresh below must not look like a failed add.
    let cart = null;
    try {
      cart = await fetch(`${root()}cart.js`, { headers: { Accept: 'application/json' } }).then((r) => (r.ok ? r.json() : null));
    } catch (_) { /* listeners re-read the cart */ }
    const sheet = trigger?.closest('dialog');
    // From the sheet, focus goes back to the card's "+" when the cart drawer closes.
    const fromSheet = sheet?.classList.contains('bo-eme-sheet');
    const returnTo = fromSheet ? sheetReturn || trigger : trigger;
    if (fromSheet) closeSheet();
    else if (sheet?.open) sheet.close();
    document.dispatchEvent(new CustomEvent('eme:cart:updated', { detail: { cart } }));
    document.dispatchEvent(new CustomEvent('cart:updated', { detail: { cart } }));
    document.dispatchEvent(new CustomEvent('eme:cart:open', { detail: { cart, trigger: returnTo } }));
  } catch (error) {
    const message = error?.message || t('error');
    if (status) status.textContent = message;
    else announce(message);
  } finally {
    busy = false;
    trigger?.removeAttribute('aria-busy');
  }
};

let liveRegion;
const announce = (message) => {
  if (!liveRegion) {
    liveRegion = document.createElement('p');
    liveRegion.className = 'bo-eme-card__status';
    liveRegion.setAttribute('role', 'status');
    document.body.append(liveRegion);
  }
  liveRegion.textContent = '';
  requestAnimationFrame(() => { liveRegion.textContent = message; });
};

/* ---------------- quick-add sheet (mobile "+") ---------------- */
let sheet;
let sheetReturn;
const getSheet = () => {
  if (sheet) return sheet;
  sheet = document.createElement('dialog');
  sheet.className = 'bo-eme-sheet';
  sheet.setAttribute('aria-labelledby', 'BoEmeSheetTitle');
  sheet.innerHTML = `
    <div class="bo-eme-sheet__handle" aria-hidden="true"></div>
    <div class="bo-eme-sheet__head">
      <div><p class="bo-eme-sheet__title" id="BoEmeSheetTitle"></p><p class="bo-eme-sheet__price"></p></div>
      <button type="button" class="bo-eme-sheet__close" aria-label="">×</button>
    </div>
    <p class="bo-eme-sheet__label"></p>
    <div class="bo-eme-sheet__sizes" role="group"></div>
    <p class="bo-eme-sheet__status" role="status"></p>
    <a class="bo-eme-sheet__link" href="#"></a>`;
  // textContent / setAttribute keep translated text out of the HTML parser.
  sheet.querySelector('.bo-eme-sheet__close').setAttribute('aria-label', t('close'));
  sheet.querySelector('.bo-eme-sheet__label').textContent = t('choose');
  sheet.querySelector('.bo-eme-sheet__link').textContent = t('view');
  sheet.querySelector('.bo-eme-sheet__close').addEventListener('click', () => closeSheet());
  sheet.addEventListener('click', (event) => {
    // Only a click on the ::backdrop closes it (clicks on the sheet's own padding also target the dialog).
    if (event.target !== sheet) return;
    const rect = sheet.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) closeSheet();
  });
  // Escape closes the dialog natively; 'close' then runs the same clean-up.
  sheet.addEventListener('close', () => afterSheetClose());
  bindSwipe(sheet);
  document.body.append(sheet);
  return sheet;
};

const afterSheetClose = () => {
  if (!sheet || sheet.open) return;
  sheet.style.transform = '';
  sheet.classList.remove('is-dragging', 'is-settling');
  const target = sheetReturn;
  sheetReturn = null;
  target?.focus({ preventScroll: true });
};
const closeSheet = () => {
  if (sheet?.open) sheet.close();
  afterSheetClose();
};

// Swipe down on the handle/header to dismiss (phones). Follows the finger; closes past
// a distance or a quick flick, otherwise settles back.
const bindSwipe = (dialog) => {
  let startY = 0;
  let startT = 0;
  let dy = 0;
  let pointer = null;
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  dialog.addEventListener('pointerdown', (event) => {
    if (event.pointerType === 'mouse' || !event.target.closest('.bo-eme-sheet__handle, .bo-eme-sheet__head')) return;
    if (event.target.closest('button, a')) return;
    pointer = event.pointerId;
    startY = event.clientY;
    startT = event.timeStamp;
    dy = 0;
    dialog.setPointerCapture?.(pointer);
    dialog.classList.add('is-dragging');
  });
  dialog.addEventListener('pointermove', (event) => {
    if (event.pointerId !== pointer) return;
    dy = Math.max(0, event.clientY - startY);
    dialog.style.transform = `translateY(${dy}px)`;
  }, { passive: true });
  const end = (event) => {
    if (event.pointerId !== pointer) return;
    pointer = null;
    dialog.classList.remove('is-dragging');
    const velocity = dy / Math.max(1, event.timeStamp - startT);
    const shouldClose = event.type === 'pointerup' && (dy > Math.min(120, dialog.offsetHeight * 0.3) || (dy > 24 && velocity > 0.5));
    if (shouldClose) {
      if (reduce.matches) return closeSheet();
      dialog.classList.add('is-settling');
      dialog.style.transform = `translateY(${dialog.offsetHeight}px)`;
      setTimeout(closeSheet, 200);
      return;
    }
    dialog.classList.add('is-settling');
    dialog.style.transform = '';
    setTimeout(() => dialog.classList.remove('is-settling'), 220);
  };
  dialog.addEventListener('pointerup', end);
  dialog.addEventListener('pointercancel', end);
};
const openSheet = (card, trigger) => {
  const dialog = getSheet();
  const title = card.querySelector('.bo-eme-card__title a');
  dialog.querySelector('.bo-eme-sheet__title').textContent = title?.textContent.trim() || '';
  const sheetPrice = dialog.querySelector('.bo-eme-sheet__price');
  const cardPrice = card.querySelector('[data-bo-card-price]');
  sheetPrice.className = 'bo-eme-sheet__price ' + (cardPrice?.className || '');
  sheetPrice.replaceChildren(...(cardPrice ? [...cardPrice.childNodes].map((node) => node.cloneNode(true)) : []));
  dialog.querySelector('.bo-eme-sheet__link').href = card.dataset.productUrl || title?.href || '#';
  dialog.querySelector('.bo-eme-sheet__status').textContent = '';
  const sizes = dialog.querySelector('.bo-eme-sheet__sizes');
  sizes.replaceChildren(
    ...[...card.querySelectorAll('[data-bo-card-add]')]
      .filter((button) => !button.hidden)
      .map((button) => {
        const clone = button.cloneNode(true);
        clone.removeAttribute('aria-busy');
        return clone;
      }),
  );
  const single = sizes.children.length === 1 && sizes.firstElementChild.classList.contains('bo-eme-card__size--single');
  dialog.querySelector('.bo-eme-sheet__label').hidden = single;
  sheetReturn = trigger;
  dialog.showModal();
  (sizes.querySelector('button:not(:disabled)') || dialog.querySelector('.bo-eme-sheet__close')).focus();
};

/* ---------------- colour dots ---------------- */
const selectColor = (card, dot) => {
  const color = dot.dataset.boCardColor;
  // The server-rendered colour (data-color) is the one the hover/flat-shot images belong to.
  if (card.dataset.initialColor === undefined) card.dataset.initialColor = card.dataset.color || '';
  card.dataset.color = color;
  card.querySelectorAll('[data-bo-card-color]').forEach((other) => {
    const active = other === dot;
    other.classList.toggle('bo-eme-card__dot--active', active);
    other.setAttribute('aria-pressed', String(active));
  });
  card.querySelectorAll('.bo-eme-card__size[data-color]').forEach((button) => {
    button.hidden = button.dataset.color !== color;
  });
  const url = dot.dataset.variantUrl;
  if (url) {
    card.dataset.productUrl = url;
    card.querySelectorAll('[data-bo-card-link]').forEach((link) => { link.href = url; });
  }
  const img = card.querySelector('.bo-eme-card__img--primary');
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
  // Hover and flat-shot images show the default colour: hide them for another colour, restore on return.
  card.querySelectorAll('.bo-eme-card__img--alt, .bo-eme-card__img--product').forEach((el) => {
    el.toggleAttribute('hidden', !original && Boolean(dot.dataset.srcset));
  });
  if (dot.dataset.price) renderPrice(card, dot.dataset.price, dot.dataset.compare);
};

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
  current.className = 'bo-eme-card__current';
  if (compare) {
    const s = document.createElement('s');
    s.className = 'bo-eme-card__compare';
    s.append(label(t('regular')), compare.trim());
    current.append(label(t('sale')), price.trim());
    box.replaceChildren(s, current);
  } else {
    current.textContent = price.trim();
    box.replaceChildren(current);
  }
  box.classList.toggle('bo-eme-card__price--sale', Boolean(compare));
};

/* ---------------- tabs ([data-bo-eme-tabs]) ---------------- */
const activateTab = (tab, focus = false) => {
  const group = tab.closest('[data-bo-eme-tabs]');
  if (!group) return;
  const tabs = [...group.querySelectorAll('[role="tab"]')];
  tabs.forEach((other) => {
    const active = other === tab;
    other.setAttribute('aria-selected', String(active));
    other.tabIndex = active ? 0 : -1;
    const panel = document.getElementById(other.getAttribute('aria-controls'));
    if (!panel) return;
    if (active) {
      const template = panel.querySelector(':scope > template');
      if (template) {
        panel.append(template.content.cloneNode(true));
        template.remove();
        syncWishlist(panel);
      }
    }
    panel.hidden = !active;
  });
  const viewAll = group.querySelector('[data-bo-eme-view-all]');
  if (viewAll && tab.dataset.url) viewAll.href = tab.dataset.url;
  if (focus) tab.focus();
};

/* ---------------- delegation ---------------- */
document.addEventListener('click', (event) => {
  const target = event.target instanceof Element ? event.target : null;
  if (!target) return;

  const add = target.closest('[data-bo-card-add]');
  if (add && (add.closest('.bo-eme-card') || add.closest('.bo-eme-sheet'))) {
    event.preventDefault();
    if (!add.disabled) addToCart(add.dataset.boCardAdd, add);
    return;
  }
  const plus = target.closest('[data-bo-card-plus]');
  if (plus) {
    event.preventDefault();
    const card = plus.closest('[data-bo-eme-card]');
    if (card) openSheet(card, plus);
    return;
  }
  const dot = target.closest('[data-bo-card-color]');
  if (dot) {
    event.preventDefault();
    const card = dot.closest('[data-bo-eme-card]');
    if (card) selectColor(card, dot);
    return;
  }
  const tab = target.closest('[data-bo-eme-tabs] [role="tab"]');
  if (tab) activateTab(tab);
});

document.addEventListener('keydown', (event) => {
  const tab = event.target instanceof Element ? event.target.closest('[data-bo-eme-tabs] [role="tab"]') : null;
  if (!tab) return;
  const tabs = [...tab.closest('[role="tablist"]').querySelectorAll('[role="tab"]')];
  const index = tabs.indexOf(tab);
  let next = null;
  if (event.key === 'ArrowRight') next = tabs[(index + 1) % tabs.length];
  else if (event.key === 'ArrowLeft') next = tabs[(index - 1 + tabs.length) % tabs.length];
  else if (event.key === 'Home') next = tabs[0];
  else if (event.key === 'End') next = tabs[tabs.length - 1];
  if (next) {
    event.preventDefault();
    activateTab(next, true);
  }
});

document.addEventListener('eme:wishlist:updated', (event) => {
  const items = event.detail?.items;
  syncWishlist(document, Array.isArray(items) ? new Set(items.map((item) => item.handle)) : undefined);
});
document.addEventListener('bo:cards:added', (event) => syncWishlist(event.target instanceof Element ? event.target : document));
document.addEventListener('shopify:section:load', (event) => syncWishlist(event.target));
window.addEventListener('storage', (event) => { if (event.key === WISHLIST_KEY) syncWishlist(); });
window.addEventListener('pageshow', (event) => { if (event.persisted) syncWishlist(); });

syncWishlist();

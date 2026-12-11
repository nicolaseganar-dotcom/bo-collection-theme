// BO · EME product card behaviour (snippets/bo-eme-card.liquid) and EME tab headings.
// Loaded as a module by every section that renders cards; modules run once per page.
// Everything is event-delegated on document, so cards appended later (load more,
// filters, tab panels) work without re-initialisation.

const WISHLIST_KEY = 'eme_wishlist_v1';
const root = () => window.Shopify?.routes?.root || '/';
const lang = (document.documentElement.lang || 'es').toLowerCase();
const T = lang.startsWith('en')
  ? { add: 'Add', choose: 'Choose your size', view: 'View product', close: 'Close', added: 'Added to cart', error: 'We could not add this product. Please try again.', soldout: 'Sold out' }
  : { add: 'Añadir', choose: 'Selecciona tu talla', view: 'Ver producto', close: 'Cerrar', added: 'Añadido al carrito', error: 'No pudimos añadir el producto. Inténtalo de nuevo.', soldout: 'Agotado' };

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
    const title = button.dataset.productTitle || '';
    button.setAttribute('aria-label', saved ? `Quitar ${title} de guardados` : `Guardar ${title}`);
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
    if (!response.ok) throw new Error(data.description || data.message || T.error);
    const cart = await fetch(`${root()}cart.js`, { headers: { Accept: 'application/json' } }).then((r) => r.json());
    const sheet = trigger?.closest('dialog');
    if (sheet?.open) sheet.close();
    document.dispatchEvent(new CustomEvent('eme:cart:updated', { detail: { cart } }));
    document.dispatchEvent(new CustomEvent('cart:updated', { detail: { cart } }));
    document.dispatchEvent(new CustomEvent('eme:cart:open', { detail: { cart, trigger } }));
  } catch (error) {
    const message = error?.message || T.error;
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
    <div class="bo-eme-sheet__head">
      <div><p class="bo-eme-sheet__title" id="BoEmeSheetTitle"></p><p class="bo-eme-sheet__price"></p></div>
      <button type="button" class="bo-eme-sheet__close" aria-label="${T.close}">×</button>
    </div>
    <p class="bo-eme-sheet__label">${T.choose}</p>
    <div class="bo-eme-sheet__sizes" role="group"></div>
    <p class="bo-eme-sheet__status" role="status"></p>
    <a class="bo-eme-sheet__link" href="#">${T.view}</a>`;
  sheet.querySelector('.bo-eme-sheet__close').addEventListener('click', () => sheet.close());
  sheet.addEventListener('click', (event) => { if (event.target === sheet) sheet.close(); });
  sheet.addEventListener('close', () => { sheetReturn?.focus({ preventScroll: true }); sheetReturn = null; });
  document.body.append(sheet);
  return sheet;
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
  if (dot.dataset.srcset) {
    const img = card.querySelector('.bo-eme-card__img--primary');
    if (img) {
      img.srcset = dot.dataset.srcset;
      img.src = dot.dataset.src;
    }
    // The secondary image belongs to the default colour: hide it for the swapped colour.
    card.querySelector('.bo-eme-card__img--alt')?.remove();
  }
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
  if (tab) {
    activateTab(tab);
    return;
  }
  const opener = target.closest('[data-bo-dialog-open]');
  if (opener) {
    const dialog = document.getElementById(opener.dataset.boDialogOpen);
    if (dialog instanceof HTMLDialogElement && !dialog.open) {
      event.preventDefault();
      syncWishlist(dialog);
      dialog.showModal();
      dialog.addEventListener('close', () => opener.focus({ preventScroll: true }), { once: true });
    }
    return;
  }
  if (target.closest('[data-bo-dialog-close]')) {
    target.closest('dialog')?.close();
    return;
  }
  if (target instanceof HTMLDialogElement && target.matches('.bo-eme-look-dialog') && target.open) {
    // Click on the ::backdrop area lands on the dialog element itself.
    const rect = target.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) target.close();
  }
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

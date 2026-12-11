// BO header controller (EME glass header). Loaded as a module by sections/header.liquid.
// Each header renders its settings/strings in <script type="application/json" data-bo-header-config>.
const initHeader = async (rootElement, config) => {
const StandardEvents = {cartLinesUpdate:'shopify:cart:lines-update'};
const eventGid = (type,id) => String(id).startsWith('gid://shopify/') ? String(id) : `gid://shopify/${type}/${id}`;
const eventCartLine = (id,cartId) => {
let value = String(id);
if (/^gid:\/\/shopify\/CartLine\/[-A-Za-z0-9?=]+$/.test(value) && !value.includes('?cart=')) {
const cookie = document.cookie.match(/(?:^|;\s*)cart=([^;]*)/);
const token = String(cartId ?? (cookie ? decodeURIComponent(cookie[1]) : '')).replace('gid://shopify/Cart/','').split('?',1)[0];
if (token) value += `?cart=${token}`;
}
return value;
};
const eventMoney = (amount,currency) => {
const digits = new Intl.NumberFormat('en',{style:'currency',currency}).resolvedOptions().maximumFractionDigits;
return new Intl.NumberFormat('en',{style:'decimal',minimumFractionDigits:digits,maximumFractionDigits:digits,useGrouping:false}).format(Number(amount)/100);
};
const eventCartResult = result => ({...result,cart:result.cart ? {...result.cart,id:eventGid('Cart',result.cart.id),lines:result.cart.lines.map(line=>({...line,id:eventCartLine(line.id,result.cart.id)}))} : null});
let CartLinesUpdateEvent = class extends Event {
static eventName = StandardEvents.cartLinesUpdate;
constructor(data) {
super(StandardEvents.cartLinesUpdate,{bubbles:true,cancelable:true});
const field = data.action === 'add' ? 'merchandiseId' : 'id';
const promise = data.promise?.then(eventCartResult);
promise?.catch(() => {});
Object.assign(this,{...data,lines:data.lines?.map(line=>({quantity:line.quantity,[field]:field==='merchandiseId' ? eventGid('ProductVariant',line[field]) : eventCartLine(line[field])})),promise});
}
static createPromise() { let resolve,reject; const promise=new Promise((yes,no)=>{resolve=yes;reject=no;}); promise.catch(()=>{}); return {promise,resolve,reject}; }
static createCartFromAjaxResponse(cart) {
return {id:eventGid('Cart',cart.token),totalQuantity:cart.item_count,cost:{totalAmount:{amount:eventMoney(cart.total_price,cart.currency),currencyCode:cart.currency}},lines:cart.items.map(item=>({id:eventCartLine(item.key ?? item.id),quantity:item.quantity,cost:{totalAmount:{amount:eventMoney(item.final_line_price,cart.currency),currencyCode:cart.currency}}})),discountCodes:(Array.isArray(cart.discount_codes)?cart.discount_codes:[]).map(discount=>({applicable:discount.applicable,code:discount.code}))};
}
};
let CartErrorEvent = class extends Event {
static eventName = 'shopify:cart:error';
constructor(data) { super('shopify:cart:error',{bubbles:true,cancelable:true}); Object.assign(this,data); }
};
import('@shopify/events').then(eventModule => {
if (typeof eventModule.CartLinesUpdateEvent === 'function') CartLinesUpdateEvent = eventModule.CartLinesUpdateEvent;
if (typeof eventModule.CartErrorEvent === 'function') CartErrorEvent = eventModule.CartErrorEvent;
}).catch(() => {});
const root = rootElement;
if (!root) return;
if (root.dataset.ready === 'true') return;
root.dataset.ready = 'true';
window.__emeHeaderControllers = window.__emeHeaderControllers || new Map();
window.__emeHeaderControllers.get(root.id)?.abort();
const listenerController = new AbortController();
const { signal } = listenerController;
const controllerToken = `${root.id}-${Date.now()}-${Math.random().toString(36).slice(2)}`;
window.__emeHeaderControllers.set(root.id, listenerController);
const body = document.body;
const triggers = root.querySelectorAll('[data-eme-panel-trigger]');
const panels = root.querySelectorAll('[data-eme-panel]');
const closePanelButtons = root.querySelectorAll('[data-eme-close-panel]');
const drawer = root.querySelector('.eme-header__drawer');
const drawerOpenButton = root.querySelector('[data-eme-open-drawer]');
const drawerCloseButtons = root.querySelectorAll('[data-eme-close-drawer]');
const referenceNavigation = root.classList.contains('eme-header--reference');
const desktopNavigation = window.matchMedia(referenceNavigation ? '(min-width: 1024px)' : '(min-width: 990px)');
const navigationShell = root.querySelector('.eme-header__shell');
const desktopNav = root.querySelector('.eme-header__desktop-nav');
const navigationPanelNames = new Set([...desktopNav.querySelectorAll('[data-eme-panel-trigger]')].map(trigger => trigger.dataset.emePanelTrigger));
const drawerTabs = [...root.querySelectorAll('.bo-header-tabs [role="tab"]')];
const cartDrawer = root.querySelector('#' + CSS.escape(config.cartId));
const cartButtons = root.querySelectorAll('[data-eme-open-cart]');
const cartCloseButtons = root.querySelectorAll('[data-eme-close-cart]');
const cartState = root.querySelector('[data-eme-cart-state]');
const cartEmpty = root.querySelector('[data-eme-cart-empty]');
const cartFilled = root.querySelector('[data-eme-cart-filled]');
const cartItems = root.querySelector('[data-eme-cart-items]');
const cartFooter = root.querySelector('[data-eme-cart-footer]');
const cartTotal = root.querySelector('[data-eme-cart-total]');
const cartNotice = root.querySelector('[data-eme-cart-notice]');
const cartRecovery = root.querySelector('[data-eme-cart-recovery]');
const cartRecheck = root.querySelector('[data-eme-cart-recheck]');
const cartReload = root.querySelector('[data-eme-cart-reload]');
const cartAddWarning = root.querySelector('[data-eme-cart-add-uncertain]');
const shippingBox = root.querySelector('[data-eme-cart-shipping]');
const preorderNote = root.querySelector('[data-eme-cart-preorder-note]');
const preorderLabel = config.preorderLabel;
let preorderTags = {};
try { preorderTags = JSON.parse(root.querySelector('[data-eme-cart-preorder-tags]')?.textContent || '{}'); } catch (_) {}
// Variant compare-at prices (cart.js lines omit them): seeded from Liquid, then fetched per new handle.
const cartCompareAt = new Map();
try { Object.entries(JSON.parse(root.querySelector('[data-eme-cart-compare]')?.textContent || '{}')).forEach(([id,value]) => cartCompareAt.set(String(id), Number(value) || 0)); } catch (_) {}
const cartCompareRequested = new Set();
const isPreorderItem = item => /preventa|pre-?order/i.test(String(item.product_title || item.title || '') + ',' + String(preorderTags[item.product_id] || '')) || (!Object.hasOwn(preorderTags, String(item.product_id)) && item.properties?._bo_preorder === 'true');
const cartSummary = root.querySelector('[data-eme-cart-summary]');
const cartFooterCount = root.querySelector('[data-eme-cart-footer-count]');
const recommendationsSection = root.querySelector('[data-eme-cart-recommendations]');
const recommendationsCount = root.querySelector('[data-eme-cart-recommendations-count]');
const recommendationsTitle = root.querySelector('[data-eme-cart-recommendations-title]');
const freeShipping = root.querySelector('[data-eme-cart-free-shipping]');
const freeShippingText = freeShipping?.querySelector('[data-eme-cart-free-text]');
const freeShippingBar = freeShipping?.querySelector('[data-eme-cart-free-bar]');
let cartSyncTimer = 0;
const setCartSyncing = (active) => {
window.clearTimeout(cartSyncTimer);
cartDrawer?.classList.toggle('is-syncing', active);
if (active) cartSyncTimer = window.setTimeout(() => cartDrawer?.classList.remove('is-syncing'), 12000);
};
const variantSheet = root.querySelector('[data-eme-variant-sheet]');
const variantSheetOptions = root.querySelector('[data-eme-variant-sheet-options]');
const variantSheetProduct = root.querySelector('[data-eme-variant-sheet-product]');
const variantSheetInstruction = root.querySelector('[data-eme-variant-sheet-instruction]');
const variantSheetCloseButtons = root.querySelectorAll('[data-eme-close-variant-sheet]');
const wishlistDrawer = root.querySelector('[data-eme-wishlist-drawer]');
const wishlistCloseButtons = root.querySelectorAll('[data-eme-close-wishlist]');
const wishlistItems = root.querySelector('[data-eme-wishlist-items]');
const wishlistEmpty = root.querySelector('[data-eme-wishlist-empty]');
const wishlistSummary = root.querySelector('[data-eme-wishlist-summary]');
const wishlistOpenButtons = root.querySelectorAll(
'.eme-header__wishlist, .eme-header__mobile-wishlist, .eme-header__drawer-icon[aria-label="Favoritos"], [data-bo-mobile-wishlist]'
);
const wishlistStorageKey = 'eme_wishlist_v1';
const wishlistMaxItems = 60;
let wishlistMemory = [];
let wishlistReturnFocus = null;
let wishlistMenuPosition = null;
let wishlistStorageFailed = false;
let wishlistRemoved = null;
const wishlistFeedback = root.querySelector('[data-eme-wishlist-feedback]');
const wishlistStatus = root.querySelector('[data-eme-wishlist-status]');
const wishlistUndo = root.querySelector('[data-eme-wishlist-undo]');
const announceWishlist = (message, undo = false) => {
if (wishlistFeedback) wishlistFeedback.hidden = false;
if (wishlistStatus) wishlistStatus.textContent = message;
if (wishlistUndo) wishlistUndo.hidden = !undo;
};
let cartReturnFocus = null;
let cartOpening = 0;
const routeRootRaw = window.Shopify?.routes?.root || config.rootUrl || '/';
const routeRoot = routeRootRaw.endsWith('/') ? routeRootRaw : `${routeRootRaw}/`;
const cartUrl = `${routeRoot}cart.js`;
const cartChangeUrl = `${routeRoot}cart/change.js`;
const cartAddUrl = `${routeRoot}cart/add.js`;
const moneyFormat = config.moneyFormat;
const currency = config.currency;
const locale = config.locale;
const autoOpenCart = config.autoOpenCart;
let currentCart = {
item_count: 0,
total_price: 0,
items: []
};
let hasInitialCart = false;
try {
if (cartState) {
const initialCart = JSON.parse(cartState.textContent);
if (Array.isArray(initialCart?.items) && Number.isFinite(initialCart?.item_count) && Number.isFinite(initialCart?.total_price)) {
currentCart = initialCart;
hasInitialCart = true;
}
}
} catch (error) {
console.warn('No fue posible cargar el carrito inicial.', error);
}
let cartReadPromise = null;
let cartReadController = null;
let cartRevision = 0;
let cartDirty = !hasInitialCart;
let cartSyncedAt = Date.now();
let cartMutationBusy = false;
// Latest requested quantity per line key; applied one request at a time so rapid taps are never dropped.
const cartQuantityQueue = new Map();
const cartQuantityInflight = new Map();
let pendingCartSync = false;
let pendingExternalCartUpdates = 0;
let cartUncertain = false;
let recommendationAddUncertain = false;
let externalCartSequence = 0;
let externalCartOverlap = false;
let externalReconcileSequence = 0;
let externalReconcilePromise = null;
const externalCartUpdates = new Map();
let lastRenderedCart = '';
const cartCacheLifetime = 15000;
const moneyFormatters = new Map();
const invalidateCartRead = () => {
cartDirty = true;
cartRevision += 1;
cartReadController?.abort();
cartReadController = null;
cartReadPromise = null;
};
signal.addEventListener('abort', () => cartReadController?.abort(), { once: true });
const cartFromResult = (result) => {
const candidates = [result, result?.cart, result?.detail?.cart];
for (const candidate of candidates) {
if (
Array.isArray(candidate?.items) &&
Number.isFinite(candidate.item_count) &&
Number.isFinite(candidate.total_price)
) return candidate;
}
const items = result?.detail?.items;
const standardCart = result?.cart;
const amount = standardCart?.cost?.totalAmount;
if (!Array.isArray(items) || !amount || !Array.isArray(standardCart?.lines)) return null;
const total = Number(amount.amount);
const itemCount = items.reduce((count, item) => count + Number(item.quantity || 0), 0);
if (
!Number.isFinite(total) || total < 0 ||
!Number.isFinite(itemCount) || itemCount !== Number(standardCart.totalQuantity) ||
items.length !== standardCart.lines.length
) return null;
return {
...currentCart,
items,
item_count: itemCount,
total_price: Math.round(total * 100),
currency: amount.currencyCode || currentCart.currency || currency
};
};
const syncLock = () => {
const panelOpen = Boolean(root.dataset.openPanel);
const drawerOpen = root.classList.contains('is-drawer-open');
const cartOpen = root.classList.contains('is-cart-open');
const wishlistOpen = root.classList.contains('is-wishlist-open');
const variantSheetOpen = root.classList.contains('is-variant-sheet-open');
body.classList.toggle(
'eme-header-lock',
panelOpen || drawerOpen || cartOpen || wishlistOpen || variantSheetOpen
);
};
const visibleFocusTarget = (...candidates) => candidates.flat().find(element => element instanceof HTMLElement && document.contains(element) && element.getClientRects().length && getComputedStyle(element).visibility === 'visible' && !element.disabled && !element.closest('[inert],[hidden]'));
const escapeHtml = (value) => {
return String(value || '').replace(/[&<>"']/g, (character) => {
const map = {
'&': '&amp;',
'<': '&lt;',
'>': '&gt;',
'"': '&quot;',
"'": '&#039;'
};
return map[character];
});
};
const optimizedShopifyImage = (value, width = 180) => {
const source = String(value || '').trim();
if (!source) return '';
try {
const normalized = source.startsWith('//') ? `${window.location.protocol}${source}` : source;
const url = new URL(normalized, window.location.origin);
const isShopifyImage = /(^|\.)cdn\.shopify\.com$/i.test(url.hostname) || url.pathname.includes('/cdn/shop/');
if (!isShopifyImage) return source;
url.searchParams.set('width', String(width));
return source.startsWith('//') ? url.toString().replace(/^https?:/, '') : url.toString();
} catch (_) {
return source;
}
};
const sanitizeWishlistItems = (items) => {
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
title: String(item.title || 'Producto').trim(),
url: normalizeProductUrl(item.url || `/products/${encodeURIComponent(handle)}`),
image: String(item.image || '').trim(),
price: String(item.price || '').trim()
});
if (clean.length >= wishlistMaxItems) break;
}
return clean;
};
const readWishlist = () => {
if (wishlistStorageFailed) return [...wishlistMemory];
try {
const stored = window.localStorage.getItem(wishlistStorageKey);
const parsed = stored ? JSON.parse(stored) : [];
wishlistMemory = sanitizeWishlistItems(parsed);
return [...wishlistMemory];
} catch (error) {
console.warn('[EME Guardados] localStorage no disponible; usando memoria de sesión.', error);
return [...wishlistMemory];
}
};
const writeWishlist = (items) => {
const clean = sanitizeWishlistItems(items);
wishlistMemory = clean;
try {
window.localStorage.setItem(wishlistStorageKey, JSON.stringify(clean));
} catch (error) {
wishlistStorageFailed = true;
const footer = wishlistDrawer?.querySelector('.eme-wishlist__footer');
if (footer) footer.textContent = 'Guardados durante esta visita.';
console.warn('[EME Guardados] No fue posible persistir en localStorage.', error);
}
document.dispatchEvent(new CustomEvent('eme:wishlist:updated', {
detail: { items: [...clean], count: clean.length }
}));
};
const normalizeProductUrl = (url) => {
if (!url) return '#';
try {
const parsed = new URL(url, window.location.origin);
if (!['http:', 'https:'].includes(parsed.protocol) || parsed.origin !== window.location.origin) return '#';
return `${parsed.pathname}${parsed.search}${parsed.hash}`;
} catch (_) {
return '#';
}
};
const productFromWishlistButton = (button) => {
if (!button) return null;
const handle = String(button.dataset.productHandle || '').trim();
if (!handle) return null;
return {
handle,
title: String(button.dataset.productTitle || 'Producto').trim(),
url: normalizeProductUrl(button.dataset.productUrl || '#'),
image: String(button.dataset.productImage || '').trim(),
price: String(button.dataset.productPrice || '').trim()
};
};
const syncWishlistButtons = () => {
const savedHandles = new Set(readWishlist().map((item) => item.handle));
document.querySelectorAll('[data-eme-wishlist-toggle]').forEach((button) => {
const handle = String(button.dataset.productHandle || '').trim();
const saved = Boolean(handle && savedHandles.has(handle));
button.classList.toggle('is-saved', saved);
button.setAttribute('aria-pressed', saved ? 'true' : 'false');
const title = button.dataset.productTitle || 'producto';
button.setAttribute('aria-label', saved ? `Quitar ${title} de guardados` : `Guardar ${title}`);
});
};
const ensureWishlistCounters = () => {
wishlistOpenButtons.forEach((button) => {
button.dataset.emeOpenWishlist = '';
if (button.querySelector('[data-eme-wishlist-count]')) return;
const counter = document.createElement('span');
counter.className = 'eme-wishlist-count';
counter.dataset.emeWishlistCount = '';
counter.hidden = true;
counter.textContent = '0';
counter.setAttribute('aria-hidden', 'true');
button.appendChild(counter);
});
};
const renderWishlist = () => {
const items = readWishlist();
const count = items.length;
ensureWishlistCounters();
root.querySelectorAll('[data-eme-wishlist-count]').forEach((counter) => {
counter.textContent = count > 99 ? '99+' : String(count);
counter.hidden = count < 1;
});
wishlistOpenButtons.forEach((button) => {
button.setAttribute('aria-label', count > 0 ? `Favoritos, ${count} guardados` : 'Favoritos');
button.toggleAttribute('data-bo-saved-items', count > 0);
});
if (wishlistSummary) {
wishlistSummary.textContent = `${count} ${count === 1 ? 'producto' : 'productos'}`;
}
if (wishlistEmpty) wishlistEmpty.hidden = count > 0;
if (wishlistItems) {
const focusedRow = document.activeElement?.closest('[data-eme-wishlist-item]');
const rowIndex = Array.from(wishlistItems.children).indexOf(focusedRow);
const itemControlIndex = rowIndex < 0 ? -1 : Array.from(focusedRow.querySelectorAll('a,button')).indexOf(document.activeElement);
const scrollTop = wishlistDrawer?.querySelector('.eme-wishlist__body')?.scrollTop || 0;
wishlistItems.innerHTML = items.map((item) => {
const safeTitle = escapeHtml(item.title);
const safeUrl = escapeHtml(item.url || '#');
const imageHtml = item.image
? `<img src="${escapeHtml(optimizedShopifyImage(item.image, 240))}" alt="${safeTitle}" loading="lazy" decoding="async" width="240" height="240">`
: `<span class="eme-wishlist__item-placeholder">Sin imagen</span>`;
const priceHtml = item.price
? `<span class="eme-wishlist__item-price">${escapeHtml(item.price)}</span>`
: '';
return `
<article class="eme-wishlist__item" data-eme-wishlist-item="${escapeHtml(item.handle)}">
<a class="eme-wishlist__item-image" href="${safeUrl}">${imageHtml}</a>
<div class="eme-wishlist__item-info">
<a class="eme-wishlist__item-title" href="${safeUrl}">${safeTitle}</a>
${priceHtml}
<div class="eme-wishlist__item-actions">
<a class="eme-wishlist__item-view" href="${safeUrl}">Ver producto</a>
<button type="button" class="eme-wishlist__item-remove" data-eme-wishlist-remove="${escapeHtml(item.handle)}" aria-label="Quitar ${safeTitle} de guardados">Quitar</button>
</div>
</div>
</article>
`;
}).join('');
if (itemControlIndex >= 0) {
const rows = Array.from(wishlistItems.children);
const nextRow = rows.find(row => row.dataset.emeWishlistItem === focusedRow.dataset.emeWishlistItem) || rows[Math.min(rowIndex, rows.length - 1)];
const nextControl = nextRow?.querySelectorAll('a,button')[itemControlIndex] || wishlistEmpty?.querySelector('a');
nextControl?.focus({ preventScroll: true });
}
const body = wishlistDrawer?.querySelector('.eme-wishlist__body');
if (body) body.scrollTop = scrollTop;
}
syncWishlistButtons();
};
const toggleWishlistProduct = (product) => {
if (!product?.handle) return;
const items = readWishlist();
const index = items.findIndex((item) => item.handle === product.handle);
if (index >= 0) {
items.splice(index, 1);
} else {
if (items.length >= wishlistMaxItems) {
announceWishlist('Tu lista tiene 60 productos. Quita uno para guardar otro.');
openWishlist();
return;
}
items.unshift(product);
}
writeWishlist(items);
};
const removeWishlistProduct = (handle) => {
if (!handle) return;
const items = readWishlist();
const index = items.findIndex(item => item.handle === handle);
if (index < 0) return;
wishlistRemoved = { item: items[index], index };
const restoreFocus = wishlistDrawer?.contains(document.activeElement);
items.splice(index, 1);
writeWishlist(items);
announceWishlist('Producto quitado de guardados.', true);
if (restoreFocus) {
const buttons = wishlistItems?.querySelectorAll('[data-eme-wishlist-remove]');
(buttons?.[Math.min(index, buttons.length - 1)] || wishlistUndo)?.focus({ preventScroll: true });
}
};
const formatMoney = (minorUnits,cartCurrency,withCurrency = false) => {
const amount = Number(minorUnits || 0);
const code = String(cartCurrency || currency || 'CLP').toUpperCase();
const formatterLocale = code === 'CLP' ? 'es-CL' : (locale || 'es');
const key = `${formatterLocale}-${code}`;
if (!moneyFormatters.has(key)) moneyFormatters.set(key,new Intl.NumberFormat(formatterLocale,{style:'currency',currency:code,currencyDisplay:'narrowSymbol'}));
const value = moneyFormatters.get(key).format(amount/100);
return withCurrency ? `${value} ${code}` : value;
};
const setNotice = (message = '') => {
if (cartNotice) {
cartNotice.textContent = message;
}
};
const cartUpdatingText = config.cartUpdating;
const cartUncertainText = config.cartUncertain;
const cartUpdatedReviewText = config.cartUpdatedReview;
const cartAddUnconfirmedText = config.cartAddUnconfirmed;
const cartAddedRefreshPendingText = config.cartAddedRefreshPending;
const cartAddingText = config.addingToCart;
let cartLineReturnFocus = null;
const syncCartLineControlsBusy = () => {
const updating = cartMutationBusy || pendingExternalCartUpdates > 0;
const busy = updating || cartUncertain || cartDirty;
const checkout = cartFooter?.querySelector('[name=checkout]');
if (checkout) checkout.disabled = busy;
const checkoutLabel = checkout?.querySelector('[data-eme-checkout-label]');
if (checkoutLabel) checkoutLabel.textContent = updating ? cartUpdatingText : checkoutLabel.dataset.emeCheckoutLabel;
if (cartRecovery) cartRecovery.hidden = !cartUncertain && !recommendationAddUncertain && (!cartDirty || updating);
if (cartReload) cartReload.hidden = !recommendationAddUncertain;
if (cartAddWarning) cartAddWarning.hidden = !recommendationAddUncertain;
variantSheetOptions?.setAttribute('aria-busy',String(updating));
variantSheetOptions?.querySelectorAll('[data-eme-sheet-variant-id]').forEach(option => {
if (busy || recommendationAddUncertain) {
if (!option.hasAttribute('data-eme-cart-was-disabled')) option.setAttribute('data-eme-cart-was-disabled',String(option.disabled));
option.disabled = true;
} else if (option.hasAttribute('data-eme-cart-was-disabled')) {
option.disabled = option.getAttribute('data-eme-cart-was-disabled') === 'true';
option.removeAttribute('data-eme-cart-was-disabled');
}
});
if (cartRecheck) cartRecheck.disabled = updating;
if (busy && !cartLineReturnFocus && cartItems?.contains(document.activeElement)) {
const focused = document.activeElement;
const focusedItem = focused.closest('[data-cart-key]');
if (focusedItem && focused.matches('[data-eme-cart-action], [data-eme-cart-quantity]')) cartLineReturnFocus = { key: focusedItem.dataset.cartKey, action: focused.dataset.emeCartAction, quantity: focused.hasAttribute('data-eme-cart-quantity') };
}
cartItems?.setAttribute('aria-busy', String(busy));
cartItems?.querySelectorAll('[data-eme-cart-action="remove"]').forEach(control => {
if (busy) {
if (!control.hasAttribute('data-eme-cart-was-disabled')) control.setAttribute('data-eme-cart-was-disabled', String(control.disabled));
control.disabled = true;
} else if (control.hasAttribute('data-eme-cart-was-disabled')) {
control.disabled = control.getAttribute('data-eme-cart-was-disabled') === 'true';
control.removeAttribute('data-eme-cart-was-disabled');
}
});
if (!busy && cartLineReturnFocus) {
const targetItem = [...(cartItems?.children || [])].find(item => item.dataset.cartKey === cartLineReturnFocus.key);
const target = cartLineReturnFocus.quantity ? targetItem?.querySelector('[data-eme-cart-quantity]') : [...(targetItem?.querySelectorAll('[data-eme-cart-action]') || [])].find(control => control.dataset.emeCartAction === cartLineReturnFocus.action);
if (root.classList.contains('is-cart-open') && (document.activeElement === document.body || cartItems?.contains(document.activeElement))) (target && !target.disabled ? target : cartDrawer?.querySelector('[data-eme-close-cart]'))?.focus({ preventScroll: true });
cartLineReturnFocus = null;
}
};
let navigationCloseTimer = 0;
let navigationOpenTimer = 0;
let navigationOpenedByHover = false;
let suppressNavigationFocus = false;
let panelOpener = null;
const clearNavigationTimers = () => {
window.clearTimeout(navigationCloseTimer);
navigationCloseTimer = 0;
window.clearTimeout(navigationOpenTimer);
navigationOpenTimer = 0;
};
signal.addEventListener('abort', clearNavigationTimers, { once: true });
const boSearchInput = root.querySelector('[data-eme-search-input]');
const boSearchForm = boSearchInput?.closest('form');
const boSearchBackground = new Set();
const isolateSearchBackground = () => {
  if (navigationShell && !navigationShell.inert) {
    navigationShell.inert = true;
    boSearchBackground.add(navigationShell);
  }
  for (let branch = root; branch.parentElement && branch !== document.body; branch = branch.parentElement) {
    for (const sibling of branch.parentElement.children) {
      if (sibling === branch || !(sibling instanceof HTMLElement) || sibling.inert || sibling.matches('script,style,link,template,meta')) continue;
      sibling.inert = true;
      boSearchBackground.add(sibling);
    }
  }
};
const restoreSearchBackground = () => {
  for (const sibling of boSearchBackground) sibling.inert = false;
  boSearchBackground.clear();
};
signal.addEventListener('abort', restoreSearchBackground, { once: true });
const boSearchDefault = root.querySelector('[data-eme-search-default]');
const boSearchLive = root.querySelector('[data-eme-search-live]');
const boSearchCategories = root.querySelector('[data-eme-search-live-collections]');
const boSearchProducts = root.querySelector('[data-eme-search-live-products]');
const boSearchCollectionList = root.querySelector('[data-eme-search-collection-list]');
const boSearchProductList = root.querySelector('[data-eme-search-product-list]');
const boSearchFeedback = root.querySelector('[data-eme-search-feedback]');
const boSearchAnnouncement = root.querySelector('[data-eme-search-announcement]');
const boSearchAll = root.querySelector('[data-eme-search-all]');
// The default best-sellers card doubles as no-results suggestions, shown under the live results.
if (boSearchDefault && boSearchLive && boSearchDefault.parentElement === boSearchLive.parentElement) boSearchLive.after(boSearchDefault);
const boSearchSetSuggestions = (show) => {
if (!boSearchDefault) return;
boSearchDefault.toggleAttribute('data-eme-search-suggestions', show);
boSearchDefault.hidden = !show;
};
const boSearchQueryList = root.querySelector('[data-eme-search-query-list]');
const boSearchClear = root.querySelector('[data-eme-search-clear]');
const boSearchGhost = root.querySelector('[data-eme-search-ghost]');
const boSearchGhostTyped = root.querySelector('[data-eme-search-ghost-typed]');
const boSearchSaveIcon = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 3.75h11A1.75 1.75 0 0 1 19.25 5.5v15.75L12 17.5l-7.25 3.75V5.5A1.75 1.75 0 0 1 6.5 3.75Z"/></svg>';
const boSearchSetGhost = (suffix = '') => {
if (boSearchGhostTyped) boSearchGhostTyped.textContent = suffix ? boSearchInput?.value || '' : '';
if (boSearchGhost) boSearchGhost.textContent = suffix;
};
const boSearchSyncClear = () => { if (boSearchClear) boSearchClear.hidden = !boSearchInput?.value; };
const boSearchSkeleton = () => {
boSearchFeedback?.classList.remove('is-visible');
if (boSearchProducts) boSearchProducts.hidden = false;
if (boSearchProductList) boSearchProductList.innerHTML = '<div class="eme-header__search-skeleton" aria-hidden="true"><span></span><i></i></div>'.repeat(4);
if (boSearchAnnouncement) boSearchAnnouncement.textContent = 'Buscando productos...';
};
const boSearchCache = new Map();
const boSearchPageUrl = config.searchUrl;
const boSearchUnavailableText = config.searchUnavailable;
const boSearchCurrency = String(currency || 'CLP').toUpperCase();
const boSearchMoney = new Intl.NumberFormat(boSearchCurrency === 'CLP' ? 'es-CL' : (locale || 'es'), {
style: 'currency', currency: boSearchCurrency,
maximumFractionDigits: boSearchCurrency === 'CLP' ? 0 : 2
});
let boSearchTimer = 0;
let boSearchAbort = null;
let boSearchComposing = false;
let boSearchGeneration = 0;
const boSearchCancel = () => {
++boSearchGeneration;
window.clearTimeout(boSearchTimer);
boSearchAbort?.abort();
boSearchAbort = null;
};
signal.addEventListener('abort', boSearchCancel, { once: true });
const boSearchReset = () => {
boSearchCancel();
restoreSearchBackground();
if (boSearchInput) boSearchInput.value = '';
boSearchComposing = false;
boSearchSetGhost('');
boSearchSyncClear();
if (boSearchQueryList) boSearchQueryList.innerHTML = '';
if (boSearchDefault) { boSearchDefault.hidden = false; boSearchDefault.removeAttribute('data-eme-search-suggestions'); }
if (boSearchLive) boSearchLive.hidden = true;
if (boSearchCategories) boSearchCategories.hidden = true;
if (boSearchProducts) boSearchProducts.hidden = true;
boSearchFeedback?.classList.remove('is-visible');
if (boSearchAnnouncement) boSearchAnnouncement.textContent = '';
if (boSearchAll) boSearchAll.hidden = true;
};
const boSearchUrl = (value) => normalizeProductUrl(value || '');
const boSearchImage = (value) => {
const raw = String(value || '').trim();
if (!raw) return '';
try {
const url = new URL(raw.startsWith('//') ? `https:${raw}` : raw, window.location.origin);
if (url.protocol !== 'https:' && url.origin !== window.location.origin) return '';
if (url.origin !== window.location.origin && !/(^|\.)cdn\.shopify\.com$/i.test(url.hostname)) return '';
return optimizedShopifyImage(url.toString(), 420);
} catch (_) { return ''; }
};
const boSearchRender = (results, query) => {
const products = Array.isArray(results?.products) ? results.products.slice(0, 8) : [];
const collections = Array.isArray(results?.collections) ? results.collections.slice(0, 4) : [];
const queries = Array.isArray(results?.queries) ? results.queries.slice(0, 6) : [];
if (boSearchCollectionList) {
boSearchCollectionList.innerHTML = collections.map((collection) => {
const href = boSearchUrl(collection.url);
if (href === '#') return '';
return `<a href="${escapeHtml(href)}">${escapeHtml(String(collection.title || 'Colección'))}</a>`;
}).join('');
}
const typed = query.toLocaleLowerCase();
if (boSearchQueryList) {
boSearchQueryList.innerHTML = queries.map((item) => {
const text = String(item?.text || '').trim();
if (!text) return '';
const params = new URLSearchParams({ q: text, type: 'product', 'options[prefix]': 'last' });
const label = text.toLocaleLowerCase().startsWith(typed)
? `<b>${escapeHtml(text.slice(0, query.length))}</b>${escapeHtml(text.slice(query.length))}`
: escapeHtml(text);
return `<a href="${escapeHtml(`${boSearchPageUrl}?${params.toString()}`)}">${label}</a>`;
}).join('');
}
const current = boSearchInput?.value || '';
const completion = queries.map(item => String(item?.text || '')).find(text => text.length > current.length && text.toLocaleLowerCase().startsWith(current.toLocaleLowerCase()));
boSearchSetGhost(completion && current.trim() === query ? completion.slice(current.length) : '');
if (boSearchProductList) {
boSearchProductList.innerHTML = products.map((product) => {
const href = boSearchUrl(product.url);
if (href === '#') return '';
const name = String(product.title || 'Producto');
const image = boSearchImage(product.featured_image?.url || product.image);
// Predictive Search devuelve importes decimales en la moneda de la tienda, no centavos.
const price = Number(product.price_min ?? product.price);
const compareAt = Number(product.compare_at_price_min || 0);
const isSale = Number.isFinite(price) && price >= 0 && Number.isFinite(compareAt) && compareAt > price;
const available = product.available !== false;
const salePct = isSale ? Math.round((compareAt - price) / compareAt * 100) : 0;
const badge = !available ? 'Agotado' : (salePct > 0 ? `${salePct}% OFF` : '');
const priceLabel = Number.isFinite(price) && price >= 0 ? boSearchMoney.format(price) : '';
const priceHtml = isSale ? `<s class="eme-header__search-product-compare"><span class="eme-header__visually-hidden">Precio normal </span>${escapeHtml(boSearchMoney.format(compareAt))}</s><span class="eme-header__search-product-sale"><span class="eme-header__visually-hidden">Precio de oferta </span>${escapeHtml(priceLabel)}</span>` : escapeHtml(priceLabel);
const colorOption = Array.isArray(product.options) ? product.options.find(option => /^(color|colour)$/i.test(String(option?.name || ''))) : null;
const colors = Array.isArray(colorOption?.values) ? colorOption.values.slice(0, 5) : [];
const swatches = colors.length > 1 ? `<span class="eme-header__search-swatches" aria-label="${colors.length} colores">${colors.map(value => `<span title="${escapeHtml(value)}" data-color="${escapeHtml(String(value).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-'))}"></span>`).join('')}</span>` : '';
return `<article class="eme-header__search-product-card${available ? '' : ' is-unavailable'}">
<a class="eme-header__search-product-image" href="${escapeHtml(href)}" tabindex="-1" aria-hidden="true">${badge ? `<em${available ? ' class="eme-header__search-product-badge--sale"' : ''}>${badge}</em>` : ''}${image ? `<img src="${escapeHtml(image)}" alt="" width="224" height="224" loading="lazy" decoding="async">` : ''}</a>
<button type="button" class="eme-header__search-save" data-eme-wishlist-toggle data-product-handle="${escapeHtml(product.handle || '')}" data-product-title="${escapeHtml(name)}" data-product-url="${escapeHtml(href)}" data-product-image="${escapeHtml(image)}" data-product-price="${escapeHtml(priceLabel)}" aria-pressed="false" aria-label="Guardar ${escapeHtml(name)}">${boSearchSaveIcon}</button>
<a class="eme-header__search-product-meta" href="${escapeHtml(href)}"><strong>${escapeHtml(name)}</strong><small class="eme-header__search-product-price">${priceHtml}</small></a>
${swatches}
</article>`;
}).join('');
}
syncWishlistButtons();
const collectionCount = boSearchCollectionList?.childElementCount || 0;
const productCount = boSearchProductList?.childElementCount || 0;
if (boSearchCategories) boSearchCategories.hidden = !collectionCount;
if (boSearchProducts) boSearchProducts.hidden = false;
const count = productCount + collectionCount;
const emptyMessage = `No encontramos coincidencias para “${query}”. Prueba otro término.`;
if (boSearchAll) boSearchAll.hidden = !count;
boSearchSetSuggestions(!count);
// One live node: visible for the empty message, visually hidden for result counts.
boSearchFeedback?.classList.toggle('is-visible', !count);
if (boSearchAnnouncement) {
boSearchAnnouncement.textContent = count
  ? `${productCount} ${productCount === 1 ? 'producto' : 'productos'} y ${collectionCount} ${collectionCount === 1 ? 'colección' : 'colecciones'}.`
  : emptyMessage;
}
};
const boSearchShowStatus = (message) => {
if (boSearchCategories) boSearchCategories.hidden = true;
if (boSearchProductList) boSearchProductList.innerHTML = '';
boSearchFeedback?.classList.add('is-visible');
if (boSearchAnnouncement) boSearchAnnouncement.textContent = message;
};
const boSearchRun = async (query, generation) => {
const key = query.toLocaleLowerCase().trim();
const cached = boSearchCache.get(key);
if (cached && Date.now() - cached.time < 30000) {
if (generation === boSearchGeneration) boSearchRender(cached.results, query);
return;
}
const request = new AbortController();
boSearchAbort = request;
let searchTimedOut = false;
const searchTimeout = window.setTimeout(() => { searchTimedOut = true; request.abort(); }, 8000);
const params = new URLSearchParams({
q: query,
'resources[type]': 'product,collection,query',
'resources[limit]': '8',
'resources[limit_scope]': 'each',
'resources[options][unavailable_products]': 'last'
});
try {
const response = await fetch(`${routeRoot}search/suggest.json?${params.toString()}`, {
signal: request.signal,
credentials: 'same-origin',
headers: { Accept: 'application/json' }
});
if (!response.ok) throw new Error(`Predictive Search HTTP ${response.status}`);
const data = await response.json();
if (generation !== boSearchGeneration || root.dataset.openPanel !== 'search') return;
const results = data?.resources?.results;
if (!results || !Array.isArray(results.products)) throw new Error('Respuesta incompleta de Shopify');
boSearchCache.set(key, { time: Date.now(), results });
if (boSearchCache.size > 15) boSearchCache.delete(boSearchCache.keys().next().value);
boSearchRender(results, query);
} catch (error) {
if (generation !== boSearchGeneration || (error?.name === 'AbortError' && !searchTimedOut)) return;
if (root.dataset.openPanel === 'search') boSearchShowStatus(boSearchUnavailableText);
} finally {
window.clearTimeout(searchTimeout);
if (boSearchAbort === request) boSearchAbort = null;
}
};
const boSearchOnInput = () => {
if (!boSearchInput || boSearchComposing) return;
boSearchCancel();
boSearchSyncClear();
const typedValue = boSearchInput.value;
const ghostText = boSearchGhost?.textContent || '';
const ghostBase = boSearchGhostTyped?.textContent || '';
const ghostFull = ghostBase + ghostText;
boSearchSetGhost(ghostText && typedValue.length > ghostBase.length && ghostFull.toLocaleLowerCase().startsWith(typedValue.toLocaleLowerCase()) ? ghostFull.slice(typedValue.length) : '');
const query = boSearchInput.value.trim();
if (query.length < 2) {
boSearchSetGhost('');
if (boSearchDefault) { boSearchDefault.hidden = false; boSearchDefault.removeAttribute('data-eme-search-suggestions'); }
if (boSearchLive) boSearchLive.hidden = true;
if (boSearchAnnouncement) boSearchAnnouncement.textContent = '';
return;
}
boSearchSetSuggestions(false);
if (boSearchLive) boSearchLive.hidden = false;
const params = new URLSearchParams({ q: query, type: 'product', 'options[prefix]': 'last' });
if (boSearchAll) {
boSearchAll.href = `${boSearchPageUrl}?${params.toString()}`;
boSearchAll.hidden = true;
}
boSearchSkeleton();
const generation = boSearchGeneration;
boSearchTimer = window.setTimeout(() => boSearchRun(query, generation), 220);
};
boSearchInput?.addEventListener('input', boSearchOnInput, { signal });
boSearchInput?.addEventListener('compositionstart', () => { boSearchComposing = true; }, { signal });
boSearchInput?.addEventListener('compositionend', () => { boSearchComposing = false; boSearchOnInput(); }, { signal });
boSearchInput?.addEventListener('keydown', (event) => {
const suffix = boSearchGhost?.textContent || '';
if (!suffix || !['Tab', 'ArrowRight'].includes(event.key) || event.shiftKey) return;
if (boSearchInput.selectionStart !== boSearchInput.value.length) return;
event.preventDefault();
boSearchInput.value += suffix;
boSearchSetGhost('');
boSearchOnInput();
}, { signal });
boSearchClear?.addEventListener('click', () => {
if (!boSearchInput) return;
boSearchInput.value = '';
boSearchOnInput();
boSearchInput.focus({ preventScroll: true });
}, { signal });
boSearchForm?.addEventListener('submit', (event) => {
if (!boSearchInput?.value.trim()) event.preventDefault();
}, { signal });
const closePanel = () => {
if (root.dataset.openPanel === 'search') boSearchReset();
clearNavigationTimers();
navigationOpenedByHover = false;
root.dataset.openPanel = '';
root.classList.remove('is-panel-open');
panelOpener = null;
triggers.forEach((trigger) => {
trigger.setAttribute('aria-expanded', 'false');
});
panels.forEach((panel) => {
panel.setAttribute('aria-hidden', 'true');
panel.inert = true;
});
syncLock();
};
const closeDrawer = () => {
if (referenceNavigation && root.classList.contains('is-drawer-open')) {
  root.removeAttribute('role');
  root.removeAttribute('aria-modal');
  root.removeAttribute('aria-label');
}
root.classList.remove('is-drawer-open');
if (drawer) {
drawer.setAttribute('aria-hidden', 'true');
drawer.inert = true;
}
if (drawerOpenButton) {
drawerOpenButton.setAttribute('aria-expanded', 'false');
drawerOpenButton.setAttribute('aria-label', 'Abrir menú');
}
syncLock();
};
const closeCart = (options = {}) => {
const restoreFocus = options?.restoreFocus !== false;
const wasOpen = root.classList.contains('is-cart-open');
root.classList.remove('is-cart-open');
if (wasOpen) cancelRecommendationRequest();
if (cartDrawer) {
cartDrawer.setAttribute('aria-hidden', 'true');
cartDrawer.inert = true;
}
cartButtons.forEach((button) => {
button.setAttribute('aria-expanded', 'false');
});
if (typeof closeVariantSheet === 'function') {
closeVariantSheet({restoreFocus:false});
}
syncLock();
if (wasOpen && restoreFocus) {
visibleFocusTarget(cartReturnFocus,[...cartButtons],drawerOpenButton)?.focus({ preventScroll: true });
}
cartReturnFocus = null;
};
const closeWishlist = (options = {}) => {
const restoreFocus = options?.restoreFocus !== false;
const wasOpen = root.classList.contains('is-wishlist-open');
const origin = wishlistReturnFocus;
const menuPosition = wishlistMenuPosition;
wishlistReturnFocus = null;
wishlistMenuPosition = null;
root.classList.remove('is-wishlist-open');
if (wishlistDrawer) { wishlistDrawer.setAttribute('aria-hidden', 'true'); wishlistDrawer.inert = true; }
wishlistOpenButtons.forEach((button) => button.setAttribute('aria-expanded', 'false'));
syncLock();
if (wasOpen && restoreFocus) {
if (menuPosition !== null && !desktopNavigation.matches && drawer?.contains(origin)) {
  openDrawer({ returnTo: origin, scrollTop: menuPosition });
} else {
  visibleFocusTarget(origin, [...wishlistOpenButtons], drawerOpenButton)?.focus({ preventScroll: true });
}
}
};
const openWishlist = (event) => {
if (!wishlistDrawer) return;
if (event?.currentTarget instanceof HTMLAnchorElement && (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)) return;
if (event) event.preventDefault();
wishlistReturnFocus = event?.currentTarget instanceof HTMLElement
? event.currentTarget
: (document.activeElement instanceof HTMLElement ? document.activeElement : null);
wishlistMenuPosition = referenceNavigation && root.classList.contains('is-drawer-open') && drawer?.contains(wishlistReturnFocus) ? drawer.scrollTop : null;
closePanel();
closeDrawer();
closeCart({ restoreFocus: false });
renderWishlist();
root.removeAttribute('data-bo-initially-closed');
root.classList.add('is-wishlist-open');
wishlistDrawer.inert = false;
wishlistDrawer.setAttribute('aria-hidden', 'false');
wishlistOpenButtons.forEach((button) => button.setAttribute('aria-expanded', 'true'));
syncLock();
window.requestAnimationFrame(() => {
wishlistDrawer.querySelector('[data-eme-close-wishlist]')?.focus({ preventScroll: true });
});
};
const openPanel = (panelName, opener) => {
clearNavigationTimers();
if (panelName !== 'search' && root.dataset.openPanel === 'search') boSearchReset();
closeDrawer();
closeCart({ restoreFocus: false });
closeWishlist({ restoreFocus: false });
root.dataset.openPanel = panelName;
panelOpener = opener || visibleFocusTarget([...triggers].filter(trigger => trigger.dataset.emePanelTrigger === panelName));
if (panelOpener && desktopNav?.contains(panelOpener)) updateNavigationPosition();
root.removeAttribute('data-bo-initially-closed');
root.classList.add('is-panel-open');
triggers.forEach((trigger) => {
const isActive = trigger.dataset.emePanelTrigger === panelName;
trigger.setAttribute('aria-expanded', isActive ? 'true' : 'false');
});
panels.forEach((panel) => {
panel.inert = panel.dataset.emePanel !== panelName;
panel.setAttribute(
'aria-hidden',
panel.dataset.emePanel === panelName ? 'false' : 'true'
);
});
syncLock();
if (panelName === 'search') {
boSearchOnInput();
boSearchInput?.focus({ preventScroll: true });
isolateSearchBackground();
}
};
const openDrawer = ({ returnTo = null, scrollTop = 0 } = {}) => {
closePanel();
closeCart({ restoreFocus: false });
closeWishlist({ restoreFocus: false });
root.removeAttribute('data-bo-initially-closed');
root.classList.add('is-drawer-open');
if (referenceNavigation) {
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  root.setAttribute('aria-label', 'Menú principal');
}
if (drawer) {
drawer.setAttribute('aria-hidden', 'false');
drawer.inert = false;
if (referenceNavigation) {
  if (!returnTo && drawerTabs.length) activateDrawerTab(drawerTabs[0]);
  drawer.scrollTop = scrollTop;
}
}
if (drawerOpenButton) {
drawerOpenButton.setAttribute('aria-expanded', 'true');
drawerOpenButton.setAttribute('aria-label', 'Cerrar menú');
}
syncLock();
window.requestAnimationFrame(() => {
  if (!root.classList.contains('is-drawer-open')) return;
  const target = returnTo || (referenceNavigation
    ? drawerTabs.find(tab => tab.getAttribute('aria-selected') === 'true')
    : drawer?.querySelector('[data-eme-close-drawer]'));
  target?.focus({ preventScroll: true });
});
};
const recRail = recommendationsSection?.querySelector('.eme-cart__recommendations-grid');
const recLimit = Number(config.recLimit);
const recChooseSize = config.recChooseSize;
const recChooseOptions = config.recChooseOptions;
const recFromPrice = config.recFromPrice;
const recCountOne = config.recCountOne;
const recCountOther = config.recCountOther;
const recSoldOut = config.soldOut;
const recUnavailable = config.unavailable;
const recTapSize = config.recTapSize;
const recTapOption = config.recTapOption;
const recQuantityTotal = config.recQuantityTotal;
let recSeed = { manual: false, products: [] };
try { recSeed = JSON.parse(root.querySelector('[data-eme-cart-recommendation-seed]')?.textContent || '{}'); } catch (_) {}
let recSignature = '';
let recAnchorId = '';
let recLoadingFor = '';
let recRequestController = null;
const recCache = new Map();
const recCacheTtl = 30000;
const cancelRecommendationRequest = () => {
recRequestController?.abort();
recRequestController = null;
recLoadingFor = '';
};
const productCache = new Map();
let variantReturnFocus = null;
let variantRequestId = 0;
let variantRequestController = null;
const sheetNotice = root.querySelector('[data-eme-variant-sheet-notice]');
const safeProductUrl = (value, handle = '') => {
try {
const parsed = new URL(value || `${routeRoot}products/${encodeURIComponent(handle)}`, location.origin);
return parsed.origin === location.origin ? `${parsed.pathname}${parsed.search}` : `${routeRoot}products/${encodeURIComponent(handle)}`;
} catch (_) { return `${routeRoot}products/${encodeURIComponent(handle)}`; }
};
const recommendationCategory = (product) => {
const name = [product.product_type || product.type, product.product_title || product.title].join(' ').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
if (/\b(?:hoodies?|sweatshirts?|sudaderas?|poleron(?:es)?)\b/.test(name)) return 'hoodie';
if (/\b(?:pantalon(?:es)?|pants|joggers?|jeans?|denim|shorts?)\b/.test(name)) return 'pants';
if (/\b(?:poleras?|t-?shirts?|tees?|camisetas?)\b/.test(name)) return 'tee';
if (/\b(?:camisas?|shirts?)\b/.test(name)) return 'shirt';
return '';
};
const blockedCartRecommendation = (product) => product.gift_card === true || product.requires_selling_plan === true || /preventa|pre[-\s]?order/i.test([product.title,product.tags].join(','));
const verifiedUnavailableRecommendation = (product) => blockedCartRecommendation(product) || (product.variants?.length > 0 && product.variants.every(variant => variant?.available === false || variant?.requires_selling_plan === true));
const recommendationSizeOnly = (options) => {
const option = Array.isArray(options) && options.length === 1 ? options[0] : null;
return /^(talla|size)$/i.test(String(option?.name || option || '').trim());
};
const recommendationGender = (handle = '') => /-(?:mujer|women|girls?)$/.test(handle) ? 'f' : /-(?:hombre|men)$/.test(handle) ? 'm' : '';
const recommendationFamily = (handle = '') => String(handle).replace(/-(?:mujer|women|girls?|hombre|men)$/,'');
const rankCartRecommendations = ({items,manual,seed,curated,complementary,related,limit,unavailableHandles = []}) => {
const cartIds = new Set(items.map(item => String(item.product_id || '')));
const excludedHandles = new Set([...items.map(item => item.handle).filter(Boolean),...unavailableHandles]);
const categories = new Set(items.map(recommendationCategory));
const preferred = [];
if (!categories.has('tee') && (categories.has('hoodie') || (categories.has('pants') && !categories.has('shirt')))) preferred.push('tee');
if (!categories.has('pants') && ['hoodie','tee','shirt'].some(category => categories.has(category))) preferred.push('pants');
const curatedByCategory = preferred.flatMap(category => curated.filter(product => product && recommendationCategory(product) === category));
const candidates = manual ? seed : items.length ? [...complementary,...curatedByCategory,...related,...seed] : [...seed,...curated];
// The catalogue duplicates styles per gender (handle-hombre / handle-mujer): show one product per
// style and, when the cart leans to one gender, rank the other gender's copies last.
const cartGenders = new Set(items.map(item => recommendationGender(item.handle)).filter(Boolean));
const offGender = (product) => cartGenders.size === 1 && !!recommendationGender(product?.handle) && !cartGenders.has(recommendationGender(product?.handle));
const ordered = cartGenders.size === 1 ? [...candidates.filter(product => !offGender(product)),...candidates.filter(offGender)] : candidates;
const seenIds = new Set();
const seenHandles = new Set();
const seenFamilies = new Set(items.map(item => recommendationFamily(item.handle)).filter(Boolean));
return ordered.filter(product => {
const id = String(product?.id || '');
const handle = product?.handle;
const family = recommendationFamily(handle);
if (!id || !handle || !product.available || !(Number(product.price) > 0) || blockedCartRecommendation(product) || cartIds.has(id) || excludedHandles.has(handle) || seenIds.has(id) || seenHandles.has(handle) || seenFamilies.has(family)) return false;
seenIds.add(id);
seenHandles.add(handle);
seenFamilies.add(family);
return true;
}).slice(0,limit);
};
const recommendationAnchorFromAdd = (event, cart) => {
if (event.action !== 'add' || !Array.isArray(event.lines)) return '';
const variants = new Set(event.lines.map(line => String(line?.merchandiseId || '').match(/^(?:gid:\/\/shopify\/ProductVariant\/)?(\d+)$/)?.[1]).filter(Boolean));
const item = cart.items?.find(line => variants.has(String(line.variant_id || '')) && line.product_id);
return String(item?.product_id || '');
};
const recommendationContext = () => {
const items = currentCart.items || [];
const anchor = items.some(item => String(item.product_id || '') === recAnchorId) ? recAnchorId : String(items.find(item => item.product_id)?.product_id || '');
return {anchor,key:anchor ? `${currentCart.currency}:${anchor}` : ''};
};
const cartRecommendationVaries = (product) => product.price_varies === true || (Number(product.price_max) > Number(product.price_min));
// Recommendations (and their images) are not rendered until the drawer is opened the first time.
let cartRecommendationsArmed = false;
const renderRecommendations = () => {
if (!recommendationsSection || !recRail || signal.aborted || !cartRecommendationsArmed) return;
const entry = recCache.get(recommendationContext().key);
const sources = entry && Date.now() - entry.fetchedAt < recCacheTtl ? entry : {};
const unavailableHandles = [...productCache].filter(([,product]) => Date.now() - product.fetchedAt <= recCacheTtl && verifiedUnavailableRecommendation(product.data)).map(([handle]) => handle);
const visible = rankCartRecommendations({
items: currentCart.items || [],
manual: recSeed.manual,
seed: Array.isArray(recSeed.products) ? recSeed.products : [],
curated: Array.isArray(recSeed.curated) ? recSeed.curated : [],
complementary: sources.complementary || [],
related: sources.related || [],
limit: recLimit,
unavailableHandles
});
recommendationsSection.hidden = !visible.length;
const hasCartItems = Boolean(currentCart.items?.length);
if (recommendationsTitle) recommendationsTitle.textContent = hasCartItems ? recommendationsTitle.dataset.titleFilled : recommendationsTitle.dataset.titleEmpty;
if (recommendationsCount) recommendationsCount.textContent = ` ${(visible.length === 1 ? recCountOne : recCountOther).replace('__COUNT__',String(visible.length))}`;
const signature = JSON.stringify(visible.map(p => [p.id,p.price,p.price_min,p.price_max,p.price_varies,p.image,p.featured_image,p.url,p.title,p.options,p.tags])) + currentCart.currency;
if (signature !== recSignature) {
recSignature = signature;
const previousFocus = document.activeElement;
const previousCard = recRail.contains(previousFocus) ? previousFocus?.closest('[data-eme-recommendation-card]') : null;
const previousControl = previousCard && ['[data-eme-rec-toggle]','.eme-cart__recommendation-image','.eme-cart__recommendation-meta a'].find(selector => previousFocus.matches(selector));
recRail.innerHTML = visible.map(p => {
const imageData = p.image || p.featured_image || p.images?.[0];
const imageUrl = typeof imageData === 'string' ? imageData : imageData?.src || imageData?.url;
const imageMarkup = imageUrl ? `<img src="${escapeHtml(optimizedShopifyImage(imageUrl, 220))}" srcset="${[110,220,330].map(w => `${escapeHtml(optimizedShopifyImage(imageUrl, w))} ${w}w`).join(', ')}" sizes="(max-width: 749px) calc(50vw - 28px), 210px" alt="" loading="lazy" decoding="async" width="220" height="220" draggable="false">` : '';
const tags = (Array.isArray(p.tags) ? p.tags : String(p.tags || '').split(',')).map(tag => String(tag).trim().toLowerCase());
const badge = tags.some(tag => /^(new|new[-\s]?in|nuevo|novedad(es)?)$/.test(tag)) ? '<span class="eme-cart__recommendation-badge">New in</span>' : '';
const productUrl = safeProductUrl(p.url, p.handle);
const label = recommendationSizeOnly(p.options) ? recChooseSize : recChooseOptions;
const money = formatMoney(p.price_min ?? p.price,currentCart.currency);
const price = cartRecommendationVaries(p) ? recFromPrice.replace('__PRICE__',money) : money;
const recCompare = Number(p.compare_at_price_min ?? p.compare_at_price ?? 0);
const recOnSale = recCompare > Number(p.price_min ?? p.price ?? 0);
const priceHtml = recOnSale ? `<s><span class="eme-cart__visually-hidden">Precio normal </span>${escapeHtml(formatMoney(recCompare,currentCart.currency))}</s><span class="eme-cart__recommendation-sale">${escapeHtml(price)}</span>` : escapeHtml(price);
const control = `<button type="button" class="eme-cart__recommendation-choice" data-eme-rec-toggle aria-label="${escapeHtml(`${label} · ${p.title}`)}" aria-expanded="false" aria-haspopup="dialog">${escapeHtml(label)}</button>`;
const bookmark = `<button type="button" class="eme-cart__recommendation-save" data-eme-wishlist-toggle data-product-handle="${escapeHtml(p.handle)}" data-product-title="${escapeHtml(p.title)}" data-product-url="${escapeHtml(productUrl)}" data-product-image="${escapeHtml(imageUrl ? optimizedShopifyImage(imageUrl, 360) : '')}" data-product-price="${escapeHtml(price)}" aria-pressed="false" aria-label="Guardar ${escapeHtml(p.title)}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 3.75h11A1.75 1.75 0 0 1 19.25 5.5v15.75L12 17.5l-7.25 3.75V5.5A1.75 1.75 0 0 1 6.5 3.75Z"/></svg></button>`;
return `<article class="eme-cart__recommendation-card" data-eme-recommendation-card data-product-id="${escapeHtml(p.id)}" data-product-handle="${escapeHtml(p.handle)}"><div class="eme-cart__recommendation-media"><a class="eme-cart__recommendation-image" href="${escapeHtml(productUrl)}" tabindex="-1" aria-hidden="true">${imageMarkup}</a>${badge}${bookmark}</div><div class="eme-cart__recommendation-meta"><a href="${escapeHtml(productUrl)}" title="${escapeHtml(p.title)}"><strong>${escapeHtml(p.title)}</strong></a><small>${priceHtml}</small></div>${control}</article>`;
}).join('');
syncWishlistButtons();
recRail.scrollLeft = 0;
syncRecRailButtons();
if (previousControl) {
const card = [...recRail.querySelectorAll('[data-eme-recommendation-card]')].find(item => item.dataset.productHandle === previousCard.dataset.productHandle);
visibleFocusTarget(card?.querySelector(previousControl),cartDrawer?.querySelector('[data-eme-close-cart]'))?.focus({preventScroll:true});
}
}
};
const loadRecommendations = async () => {
if (!recommendationsSection || signal.aborted) return;
const {anchor,key} = recommendationContext();
if (anchor !== recAnchorId) recAnchorId = '';
if (recRequestController && recLoadingFor !== key) cancelRecommendationRequest();
renderRecommendations();
if (!key || !root.classList.contains('is-cart-open') || recSeed.manual || recLoadingFor === key) return;
for (const [cachedKey,entry] of recCache) {
if (Date.now() - entry.fetchedAt >= recCacheTtl) recCache.delete(cachedKey);
}
if (recCache.has(key)) return;
const request = new AbortController();
recRequestController = request;
recLoadingFor = key;
const timeout = window.setTimeout(() => request.abort(), 8000);
try {
const [complementary,related] = await Promise.allSettled(['complementary','related'].map(async intent => {
const url = new URL(`${routeRoot}recommendations/products.json`,location.origin);
url.searchParams.set('product_id',anchor); url.searchParams.set('limit','10'); url.searchParams.set('intent',intent);
const response = await fetch(url,{signal:request.signal,credentials:'same-origin',headers:{Accept:'application/json'}});
if (!response.ok) throw new Error('Recomendaciones no disponibles');
const data = await response.json(); return Array.isArray(data.products) ? data.products : [];
}));
if (recRequestController !== request || signal.aborted || !root.isConnected || !root.classList.contains('is-cart-open') || recommendationContext().key !== key) return;
recCache.set(key,{fetchedAt:Date.now(),complementary:complementary.value || [],related:related.value || []});
renderRecommendations();
} finally {
window.clearTimeout(timeout);
if (recRequestController === request) {
recRequestController = null;
recLoadingFor = '';
}
}
};
// Desktop (pointer: fine) prev/next arrows so the third card is discoverable.
const recRailButtons = [...(recommendationsSection?.querySelectorAll('[data-eme-rail-step]') || [])];
const syncRecRailButtons = () => {
if (!recRail || !recRailButtons.length) return;
const max = recRail.scrollWidth - recRail.clientWidth - 2;
recRailButtons.forEach(button => { button.disabled = Number(button.dataset.emeRailStep) < 0 ? recRail.scrollLeft <= 2 : recRail.scrollLeft >= max; });
recommendationsSection?.toggleAttribute('data-rail-scrollable', max > 0);
};
recRailButtons.forEach(button => button.addEventListener('click', () => {
const card = recRail?.querySelector('[data-eme-recommendation-card]');
const step = card ? card.getBoundingClientRect().width + 8 : recRail.clientWidth * .7;
recRail?.scrollBy({ left: Number(button.dataset.emeRailStep) * step, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
}, { signal }));
recRail?.addEventListener('scroll', syncRecRailButtons, { passive: true, signal });
if (recRail && 'ResizeObserver' in window) { const recRailObserver = new ResizeObserver(syncRecRailButtons); recRailObserver.observe(recRail); signal.addEventListener('abort', () => recRailObserver.disconnect(), { once: true }); }
recRail?.addEventListener('keydown',event => {
if (event.target !== recRail || !['ArrowLeft','ArrowRight'].includes(event.key)) return;
event.preventDefault(); recRail.scrollBy({left:(event.key === 'ArrowRight' ? 1 : -1)*recRail.clientWidth*.7,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth'});
},{signal});
signal.addEventListener('abort',() => recRequestController?.abort(),{once:true});
const ensureCartCompareAt = (items) => {
const missing = items.filter(item => item?.handle && !cartCompareAt.has(String(item.variant_id)) && !cartCompareRequested.has(item.handle));
if (!missing.length) return;
missing.forEach(item => cartCompareRequested.add(item.handle));
Promise.all(missing.map(item => fetch(`${routeRoot}products/${encodeURIComponent(item.handle)}.js`, { credentials: 'same-origin', headers: { Accept: 'application/json' }, signal }).then(response => response.ok ? response.json() : null).catch(() => null))).then(products => {
if (signal.aborted) return;
let changed = false;
products.forEach(product => (product?.variants || []).forEach(variant => {
const key = String(variant.id);
const value = Number(variant.compare_at_price || 0);
if (cartCompareAt.has(key)) return;
cartCompareAt.set(key, value);
if (value > 0 && (currentCart.items || []).some(line => String(line.variant_id) === key)) changed = true;
}));
missing.forEach(item => { if (!cartCompareAt.has(String(item.variant_id))) cartCompareAt.set(String(item.variant_id), 0); });
if (changed) { lastRenderedCart = ''; renderCart(currentCart); }
});
};
const renderCart = (cart) => {
if (signal.aborted || !root.isConnected) return;
currentCart = cart || currentCart;
cartDirty = false; cartSyncedAt = Date.now();
setCartSyncing(false);
const delivery = shippingBox?.querySelector('bo-delivery-region');
if (delivery) {
const {total_price,currency} = currentCart;
if (Number.isSafeInteger(total_price) && total_price >= 0) delivery.dataset.deliveryCartTotal = String(total_price);
else delete delivery.dataset.deliveryCartTotal;
if (typeof currency === 'string' && /^[A-Z]{3}$/.test(currency)) delivery.dataset.deliveryCartCurrency = currency;
else delete delivery.dataset.deliveryCartCurrency;
}
const signature = JSON.stringify({items:currentCart.items,item_count:currentCart.item_count,total_price:currentCart.total_price,currency:currentCart.currency,discounts:currentCart.cart_level_discount_applications});
if (signature === lastRenderedCart) { syncCartLineControlsBusy(); return; }
lastRenderedCart = signature;
const items = Array.isArray(currentCart.items) ? currentCart.items : [];
const itemCount = Number(currentCart.item_count || 0);
const totalPrice = Number(currentCart.total_price || 0);
const hasItems = itemCount > 0;
root.querySelectorAll('[data-eme-cart-count]').forEach(counter => {
counter.textContent = itemCount;
counter.closest('[data-eme-open-cart]')?.toggleAttribute('data-bo-cart-filled', hasItems);
});
root.querySelectorAll('[data-eme-open-cart]').forEach(opener => opener.setAttribute('aria-label', `Abrir carrito, ${itemCount} ${itemCount === 1 ? 'artículo' : 'artículos'}`));
if (cartSummary) cartSummary.textContent = hasItems ? `${itemCount} ${itemCount === 1 ? 'artículo' : 'artículos'}` : 'Vacío';
if (cartFooterCount) cartFooterCount.textContent = `${itemCount} ${itemCount === 1 ? 'artículo' : 'artículos'}`;
if (freeShipping) {
const baseThreshold = Number(freeShipping.dataset.threshold || 0);
const sameCurrency = !currentCart.currency || currentCart.currency === currency;
const rate = sameCurrency ? 1 : Number(window.Shopify?.currency?.rate || 0);
const threshold = Math.round(baseThreshold * rate);
freeShipping.hidden = !(threshold > 0);
if (threshold > 0) {
const remaining = Math.max(0, threshold - totalPrice);
const text = !hasItems ? freeShipping.dataset.textEmpty : remaining > 0 ? freeShipping.dataset.textRemaining : freeShipping.dataset.textReached;
if (freeShippingText) freeShippingText.textContent = String(text || '').replace('__AMOUNT__', formatMoney(hasItems ? remaining : threshold, currentCart.currency));
freeShippingBar?.style.setProperty('--bo-free-progress', `${hasItems ? Math.min(100, Math.floor(totalPrice / threshold * 100)) : 0}%`);
}
}
if (cartEmpty) cartEmpty.hidden = hasItems;
if (cartFilled) cartFilled.hidden = !hasItems;
if (cartFooter) cartFooter.hidden = !hasItems;
if (cartTotal) cartTotal.textContent = formatMoney(totalPrice,currentCart.currency);
const discounts = root.querySelector('[data-eme-cart-discounts]');
if (discounts) {
const applications = currentCart.cart_level_discount_applications || [];
discounts.hidden = !applications.length;
discounts.innerHTML = applications.map(d=>`<div>${escapeHtml(d.title)} <span>−${escapeHtml(formatMoney(d.total_allocated_amount,currentCart.currency))}</span></div>`).join('');
}
if (shippingBox) shippingBox.hidden = !hasItems || items.every(item => item.requires_shipping === false);
if (preorderNote) preorderNote.hidden = !items.some(isPreorderItem);
loadRecommendations();
if (!cartItems) return;
const previousFocus = document.activeElement;
const previousItem = previousFocus?.closest('[data-cart-key]');
const previousKey = previousItem?.dataset.cartKey;
const previousAction = previousFocus?.dataset.emeCartAction;
const wasQuantity = previousFocus?.hasAttribute('data-eme-cart-quantity');
ensureCartCompareAt(items);
cartItems.innerHTML = items.map((item,index) => {
const line = index+1;
const title = escapeHtml(item.product_title || item.title);
const preorder = isPreorderItem(item) ? `<span class="eme-cart__item-property eme-cart__item-preorder">${escapeHtml(preorderLabel)}</span>` : '';
const url = safeProductUrl(item.url,item.handle);
const imageUrl = item.image || item.featured_image?.url;
const image = imageUrl ? `<img src="${escapeHtml(optimizedShopifyImage(imageUrl,280))}" alt="" loading="lazy" decoding="async" width="140" height="140">` : '';
const optionValues = Array.isArray(item.options_with_values) ? item.options_with_values.filter(option => option?.value && option.value !== 'Default Title') : [];
const variantText = optionValues.length ? optionValues.map(option => `${/^(size|tamaño)$/i.test(String(option.name)) ? 'Talla' : option.name} ${option.value}`).join(' · ') : (item.variant_title && item.variant_title !== 'Default Title' ? item.variant_title : '');
const variant = variantText ? `<span class="eme-cart__item-variant">${escapeHtml(variantText)}</span>` : '';
const properties = Object.entries(item.properties || {}).filter(([key,value])=>!key.startsWith('_') && value != null && value !== '').map(([key,value])=>`<span class="eme-cart__item-property">${escapeHtml(key)}: ${escapeHtml(value)}</span>`).join('');
const plan = item.selling_plan_allocation?.selling_plan?.name ? `<span class="eme-cart__item-property">${escapeHtml(item.selling_plan_allocation.selling_plan.name)}</span>` : '';
const lineDiscounts = (item.line_level_discount_allocations || []).map(d=>`<span class="eme-cart__item-discount">${escapeHtml(d.discount_application?.title || 'Descuento')} −${escapeHtml(formatMoney(d.amount,currentCart.currency))}</span>`).join('');
const quantity = Number(item.quantity || 1);
const rule = item.quantity_rule || {};
const increment = Number(rule.increment || 1), minimum = Number(rule.min || 1);
const less = quantity-increment < minimum ? 0 : quantity-increment;
const price = Number(item.final_price ?? item.price ?? 0);
const original = Number(item.original_price ?? price);
const variantCompare = Number(cartCompareAt.get(String(item.variant_id)) || 0);
const regular = Math.max(original, variantCompare);
const onSale = regular > price;
const compare = onSale ? `<s><span class="eme-cart__visually-hidden">Precio normal </span>${escapeHtml(formatMoney(regular,currentCart.currency))}</s>` : '';
return `<article class="eme-cart__item" data-cart-line="${line}" data-cart-key="${escapeHtml(item.key)}"><a href="${escapeHtml(url)}" class="eme-cart__item-image" tabindex="-1" aria-hidden="true">${image}</a><div class="eme-cart__item-info"><div class="eme-cart__item-top"><a href="${escapeHtml(url)}" class="eme-cart__item-title">${title}</a><button type="button" class="eme-cart__remove" data-eme-cart-action="remove" data-line="${line}" aria-label="Eliminar ${title} del carrito">Eliminar</button></div><span class="eme-cart__item-price${onSale ? ' is-sale' : ''}">${compare}<span class="eme-cart__item-current">${onSale ? '<span class="eme-cart__visually-hidden">Precio de oferta </span>' : ''}${escapeHtml(formatMoney(price,currentCart.currency))}</span></span>${variant}${preorder}${properties}${plan}${lineDiscounts}<div class="eme-cart__item-controls"><div class="eme-cart__quantity"><button type="button" aria-label="Restar una unidad de ${title}" data-eme-cart-action="decrease" data-line="${line}" data-quantity="${less}">−</button><input type="number" inputmode="numeric" min="0" step="${increment}"${rule.max ? ` max="${Number(rule.max)}"` : ''} value="${quantity}" data-eme-cart-quantity data-line="${line}" aria-label="Cantidad de ${title}"><button type="button" aria-label="Agregar una unidad de ${title}" data-eme-cart-action="increase" data-line="${line}" data-quantity="${quantity+increment}"${rule.max && quantity+increment>rule.max ? ' disabled' : ''}>+</button></div></div><span class="eme-cart__visually-hidden">Total de este producto: ${escapeHtml(formatMoney(item.final_line_price,currentCart.currency,true))}</span></div></article>`;
}).join('');
syncCartLineControlsBusy();
if (previousKey && root.classList.contains('is-cart-open')) {
const item = [...cartItems.children].find(node=>node.dataset.cartKey === previousKey);
const replacement = wasQuantity ? item?.querySelector('input') : [...(item?.querySelectorAll('[data-eme-cart-action]') || [])].find(node=>node.dataset.emeCartAction === previousAction);
(replacement || cartItems.querySelector('button') || cartDrawer.querySelector('[data-eme-close-cart]'))?.focus({preventScroll:true});
}
const live = root.querySelector('[data-eme-cart-live]');
if (live) live.textContent = `${itemCount} ${itemCount === 1 ? 'artículo' : 'artículos'}. Subtotal: ${formatMoney(totalPrice,currentCart.currency,true)}`;
cartQuantityQueue.forEach((quantity, key) => {
const input = [...cartItems.children].find(node => node.dataset.cartKey === key)?.querySelector('[data-eme-cart-quantity]');
if (input) input.value = String(quantity);
});
if (cartQuantityQueue.size) window.setTimeout(flushCartQuantityQueue, 0);
};
const flushCartQuantityQueue = () => {
if (cartMutationBusy || pendingExternalCartUpdates > 0 || cartUncertain || cartDirty || !cartQuantityQueue.size) return;
for (const [key, quantity] of cartQuantityQueue) {
cartQuantityQueue.delete(key);
cartQuantityInflight.set(key, quantity);
const index = (currentCart.items || []).findIndex(item => item.key === key);
if (index < 0 || Number(currentCart.items[index].quantity) === quantity) { cartQuantityInflight.delete(key); continue; }
changeCartLine(index + 1, quantity, { removedFromDrawer: quantity === 0 });
if (!cartMutationBusy) cartQuantityInflight.delete(key);
return;
}
};
const queueCartQuantity = (key, quantity) => {
const item = (currentCart.items || []).find(line => line.key === key);
if (!item) return;
const rule = item.quantity_rule || {};
const max = Number(rule.max || 0);
const next = Math.max(0, max ? Math.min(quantity, max) : quantity);
cartQuantityQueue.set(key, next);
const input = [...(cartItems?.children || [])].find(node => node.dataset.cartKey === key)?.querySelector('[data-eme-cart-quantity]');
if (input) input.value = String(next);
flushCartQuantityQueue();
};
const isAjaxCartSnapshot = (cart) => (
Array.isArray(cart?.items) &&
Number.isInteger(cart.item_count) && cart.item_count >= 0 &&
Number.isFinite(cart.total_price) && cart.total_price >= 0 &&
(cart.item_count === 0) === (cart.items.length === 0) &&
cart.items.every(item => typeof item?.key === 'string' && item.key && Number.isInteger(item.quantity) && item.quantity > 0)
);
const refreshCart = (options = {}) => {
if (signal.aborted || !root.isConnected) return Promise.resolve(null);
if (cartReadPromise) return cartReadPromise;
if (options.cached && !cartDirty && Date.now() - cartSyncedAt < cartCacheLifetime) {
return Promise.resolve(currentCart);
}
const revision = cartRevision;
const requestController = new AbortController();
cartReadController = requestController;
const request = Promise.resolve().then(async () => {
let timedOut = false;
const timeout = window.setTimeout(() => { timedOut = true; requestController.abort(); },10000);
try {
if (requestController.signal.aborted) return null;
const response = await fetch(cartUrl, {
cache: 'no-store',
credentials: 'same-origin',
headers: { Accept: 'application/json' },
signal: requestController.signal
});
if (!response.ok) throw new Error('No fue posible actualizar el carrito.');
const cart = await response.json();
if (!isAjaxCartSnapshot(cart)) {
throw new Error('La respuesta del carrito no es válida.');
}
if (signal.aborted || requestController.signal.aborted || revision !== cartRevision) return null;
renderCart(cart);
setNotice('');
return cart;
} catch (error) {
if (signal.aborted || (!timedOut && (error?.name === 'AbortError' || requestController.signal.aborted))) return null;
cartDirty = true;
shippingBox?.querySelector('bo-delivery-region')?.removeAttribute('data-delivery-cart-total');
console.error(error);
setNotice('No fue posible actualizar el carrito. Intenta nuevamente.');
syncCartLineControlsBusy();
return null;
} finally {
window.clearTimeout(timeout);
if (cartReadController === requestController) {
cartReadController = null;
cartReadPromise = null;
}
}
});
cartReadPromise = request;
return request;
};
const markCartUncertain = (message = cartUncertainText) => {
cartUncertain = true;
cartDirty = true;
shippingBox?.querySelector('bo-delivery-region')?.removeAttribute('data-delivery-cart-total');
setNotice(message);
syncCartLineControlsBusy();
};
const reconcileExternalCart = (options = {}) => {
if (signal.aborted || !root.isConnected) return Promise.resolve(null);
if (externalReconcilePromise && !options.force) return externalReconcilePromise;
if (cartMutationBusy || pendingExternalCartUpdates > 0) {
markCartUncertain();
return Promise.resolve(null);
}
const sequence = ++externalReconcileSequence;
markCartUncertain(cartUpdatingText);
invalidateCartRead();
const request = (async () => {
try {
const cart = await refreshCart();
if (signal.aborted || sequence !== externalReconcileSequence) return null;
if (cart && !cartMutationBusy && pendingExternalCartUpdates === 0) {
const recoveryWasFocused = cartRecovery && !cartRecovery.hidden && cartRecovery.contains(document.activeElement);
cartUncertain = false;
externalCartOverlap = false;
setNotice(cartUpdatedReviewText);
syncCartLineControlsBusy();
if (recoveryWasFocused && cartRecovery.hidden && root.classList.contains('is-cart-open')) {
visibleFocusTarget(cartDrawer?.querySelector('.eme-cart__head [data-eme-close-cart]'),
[...(cartItems?.querySelectorAll('[data-eme-cart-action],[data-eme-cart-quantity]') || [])],
cartFooter?.querySelector('[name=checkout]'))?.focus({preventScroll:true});
}
return cart;
}
markCartUncertain();
return null;
} finally {
if (sequence === externalReconcileSequence) externalReconcilePromise = null;
}
})();
externalReconcilePromise = request;
return request;
};
cartRecheck?.addEventListener('click', () => { reconcileExternalCart(); }, { signal });
cartReload?.addEventListener('click', () => { location.reload(); }, { signal });
const dispatchCartError = (error, code = 'SERVICE_UNAVAILABLE', detail = {}) => {
root.dispatchEvent(
new CartErrorEvent({
error: error?.message || String(error || 'Error de carrito'),
code,
detail
})
);
};
const cartResponseMessage = (responseData, fallback) => (
responseData?.description || responseData?.message || fallback
);
const isCartValidationResponse = (response) => (
response.status >= 400 && response.status < 500 && response.status !== 429
);
const standardValidationError = (message) => ({
code: 'VALIDATION_CUSTOM',
field: [],
message
});
const cartWriteJson = async (url, body) => {
const request = new AbortController();
const timeout = window.setTimeout(() => request.abort(),15000);
try {
const response = await fetch(url,{
method:'POST',credentials:'same-origin',signal:request.signal,
headers:{Accept:'application/json','Content-Type':'application/json'},
body:JSON.stringify(body)
});
const responseData = await response.json().catch(() => null);
return {response,responseData};
} finally {
window.clearTimeout(timeout);
}
};
const cartAddResponseMatches = (data, variantId) => {
const items = Array.isArray(data?.items) ? data.items : data ? [data] : [];
return items.length === 1 && String(items[0]?.variant_id || items[0]?.id || '') === String(variantId) && Number.isInteger(Number(items[0]?.quantity)) && Number(items[0]?.quantity) > 0;
};
const addRecommendationToCart = async (variantId, button, quantity = 1) => {
if (recommendationAddUncertain) { setNotice(cartAddUnconfirmedText); cartReload?.focus({preventScroll:true}); return; }
if (cartUncertain || cartDirty) {
setNotice(cartUncertainText);
if (sheetNotice) sheetNotice.textContent = cartUncertainText;
return;
}
if (!variantId || !button || button.disabled || button.classList.contains('is-loading') || cartMutationBusy || pendingExternalCartUpdates > 0) return;
const productHandle = activeRecommendationCard?.dataset.productHandle || '';
const sheetRequestId = variantRequestId;
const sameSheet = () => Boolean(productHandle && variantRequestId === sheetRequestId && variantSheet?.classList.contains('is-open'));
const rejectedOptionRemainsInCart = cart => cart?.items?.some(item => String(item.variant_id || '') === String(variantId));
cartMutationBusy = true;
syncCartLineControlsBusy();
invalidateCartRead();
let addRequestAccepted = false;
let definiteRejection = false;
const addEvent = {action:'add',lines:[{merchandiseId:String(variantId),quantity}]};
const anchorRecommendation = (cart) => {
const anchor = recommendationAnchorFromAdd(addEvent,cart);
if (!anchor || anchor === recAnchorId) return;
recAnchorId = anchor;
loadRecommendations();
};
const deferredEventPromise = CartLinesUpdateEvent.createPromise();
root.dispatchEvent(new CartLinesUpdateEvent({
...addEvent,
context: 'cart',
promise: deferredEventPromise.promise
}));
button.classList.add('is-loading');
button.disabled = true;
cartDrawer.classList.add('is-updating');
cartDrawer.setAttribute('aria-busy','true');
cartFooter?.querySelector('[name=checkout]')?.setAttribute('disabled','');
if (sheetNotice) sheetNotice.textContent = cartAddingText;
setNotice(cartUpdatingText);
try {
const recommendation = productCache.get(productHandle)?.data;
const recommendationIsPreorder = recommendation && /preventa|pre-?order/i.test(String(recommendation.title || '') + ',' + String(recommendation.tags || ''));
const {response,responseData} = await cartWriteJson(cartAddUrl,{items:[{id:Number(variantId),quantity,...(recommendationIsPreorder ? {properties:{_bo_preorder:'true'}} : {})}]});
if (!response.ok || responseData?.status) {
const message = cartResponseMessage(responseData, 'No fue posible añadir este producto.');
if ([400,422].includes(response.status) && Number(responseData?.status) === response.status && [responseData?.description,responseData?.message].some(value => typeof value === 'string' && value.trim())) {
definiteRejection = true;
productCache.delete(productHandle);
if (sameSheet() && sheetNotice) sheetNotice.textContent = message;
const cart = await refreshCart();
if (sameSheet()) {
if (rejectedOptionRemainsInCart(cart)) closeVariantSheet();
else await loadVariantSheetOptions(productHandle,sheetRequestId,{notice:message});
}
if (!cart) throw new Error(message);
deferredEventPromise.resolve({
cart: CartLinesUpdateEvent.createCartFromAjaxResponse(cart),
userErrors: [standardValidationError(message)],
warnings: [],
detail: {
items: cart.items,
itemCount: cart.item_count,
source: 'eme-header-cart-recommendation',
sourceId: root.id,
didError: true
}
});
lastRenderedCart = ''; renderCart(cart);
setNotice(message);
return;
}
throw new Error(message);
}
if (!cartAddResponseMatches(responseData, variantId)) throw new Error(cartAddUnconfirmedText);
addRequestAccepted = true;
const cart = await refreshCart();
if (!cart) throw new Error('El producto se añadió, pero no se pudo actualizar la vista. Cierra y vuelve a abrir el carrito.');
anchorRecommendation(cart);
closeVariantSheet({restoreFocus:false});
cartDrawer.querySelector('[data-eme-close-cart]')?.focus({preventScroll:true});
deferredEventPromise.resolve({
cart: CartLinesUpdateEvent.createCartFromAjaxResponse(cart),
detail: { items: cart.items, itemCount: cart.item_count, source: 'eme-header-cart-recommendation', sourceId: root.id, didError: false }
});
} catch (error) {
if (!addRequestAccepted && !definiteRejection) {
recommendationAddUncertain = true;
closeVariantSheet({restoreFocus:false});
setNotice(cartAddUnconfirmedText);
syncCartLineControlsBusy();
cartReload?.focus({preventScroll:true});
}
invalidateCartRead();
const reconciled = await refreshCart();
if (definiteRejection && sameSheet() && rejectedOptionRemainsInCart(reconciled)) closeVariantSheet();
if (addRequestAccepted && reconciled) {
anchorRecommendation(reconciled);
closeVariantSheet({restoreFocus:false});
deferredEventPromise.resolve({cart:CartLinesUpdateEvent.createCartFromAjaxResponse(reconciled),detail:{items:reconciled.items,itemCount:reconciled.item_count,source:'eme-header-cart-recommendation',sourceId:root.id,didError:false}});
return;
}
if (addRequestAccepted || recommendationAddUncertain) closeVariantSheet({restoreFocus:false});
deferredEventPromise.reject(error);
dispatchCartError(error, definiteRejection ? 'INVALID' : 'SERVICE_UNAVAILABLE');
cartDirty = !reconciled;
const message = recommendationAddUncertain ? cartAddUnconfirmedText : addRequestAccepted ? cartAddedRefreshPendingText : error?.message || 'No fue posible añadir este producto.';
if (sheetNotice && !definiteRejection) sheetNotice.textContent = message;
setNotice(message);
if (recommendationAddUncertain) { syncCartLineControlsBusy(); cartReload?.focus({preventScroll:true}); }
} finally {
cartMutationBusy = false;
button.classList.remove('is-loading');
button.disabled = recommendationAddUncertain;
cartDrawer.classList.remove('is-updating');
cartDrawer.setAttribute('aria-busy','false');
if (cartNotice?.textContent === cartUpdatingText) setNotice('');
syncCartLineControlsBusy();
if (pendingCartSync) { pendingCartSync = false; invalidateCartRead(); refreshCart(); }
}
};
let activeRecommendationCard = null;
const closeVariantSheet = (options = {}) => {
if (!variantSheet) return;
const wasOpen = variantSheet.classList.contains('is-open');
const returnHandle = activeRecommendationCard?.dataset.productHandle || '';
variantRequestId += 1;
variantRequestController?.abort();
variantRequestController = null;
variantSheet.classList.remove('is-open');
variantSheet.setAttribute('aria-hidden','true');
variantSheet.inert = true;
root.classList.remove('is-variant-sheet-open');
if (activeRecommendationCard) activeRecommendationCard.querySelector('[data-eme-rec-toggle]')?.setAttribute('aria-expanded','false');
activeRecommendationCard = null;
if (variantSheetOptions) variantSheetOptions.innerHTML = '';
if (variantSheetProduct) variantSheetProduct.textContent = '';
if (variantSheetInstruction) variantSheetInstruction.hidden = true;
if (sheetNotice) sheetNotice.textContent = '';
if (cartDrawer) {
cartDrawer.querySelector('.eme-cart__scroll').inert = false;
cartDrawer.querySelector('.eme-cart__head').inert = false;
}
syncLock();
if (wasOpen && options?.restoreFocus !== false && root.classList.contains('is-cart-open')) {
const equivalentButtons = returnHandle ? [...(recommendationsSection?.querySelectorAll('[data-eme-recommendation-card]') || [])]
.filter(card => card.dataset.productHandle === returnHandle)
.map(card => card.querySelector('[data-eme-rec-toggle]')) : [];
visibleFocusTarget(equivalentButtons,
cartDrawer?.querySelector('.eme-cart__head [data-eme-close-cart]'),
cartDrawer?.querySelector('[name="checkout"]'))?.focus({preventScroll:true});
}
variantReturnFocus = null;
};
const loadVariantSheetOptions = async (handle, requestId, {notice = '',focus = false} = {}) => {
const loadError = 'No fue posible cargar las opciones. Cierra el selector e inténtalo de nuevo.';
let request, timeout;
const abortRequest = () => request?.abort();
try {
let product = productCache.get(handle);
if (!product || Date.now()-product.fetchedAt > 30000) {
request = new AbortController();
variantRequestController = request;
signal.addEventListener('abort', abortRequest, { once: true });
timeout = window.setTimeout(abortRequest, 8000);
const response = await fetch(`${routeRoot}products/${encodeURIComponent(handle)}.js`,{credentials:'same-origin',signal:request.signal,headers:{Accept:'application/json'}});
if (!response.ok) throw new Error(loadError);
const data = await response.json();
if (requestId !== variantRequestId || signal.aborted) return;
if (request.signal.aborted || !Array.isArray(data?.variants)) throw new Error(loadError);
product = {data,fetchedAt:Date.now()}; productCache.set(handle,product);
}
if (requestId !== variantRequestId || signal.aborted) return;
const data = product.data;
if (verifiedUnavailableRecommendation(data)) renderRecommendations();
if (blockedCartRecommendation(data)) {
variantSheetOptions.innerHTML = '';
if (variantSheetInstruction) variantSheetInstruction.hidden = true;
if (sheetNotice) sheetNotice.textContent = [notice,recUnavailable].filter(Boolean).join(' ');
return;
}
if (data.id != null) preorderTags[String(data.id)] = Array.isArray(data.tags) ? data.tags.join(',') : String(data.tags || '');
const variants = Array.isArray(data.variants) ? data.variants : [];
const canAdd = (variant) => variant.available && !variant.requires_selling_plan && Number.isSafeInteger(variant.price) && variant.price >= 0;
variantSheetOptions.classList.toggle('is-multiple',(data.options?.length || 1)>1);
variantSheetOptions.innerHTML = variants.map(variant => {
const available = canAdd(variant);
const label = variant.title === 'Default Title' ? 'Añadir' : variant.title;
const minimum = Number(variant.quantity_rule?.min || 1);
const quantity = Number.isSafeInteger(minimum) && minimum > 0 ? minimum : 1;
const exactPrice = Number.isSafeInteger(variant.price) && variant.price >= 0 ? formatMoney(variant.price,currentCart.currency) : '';
const total = exactPrice && quantity > 1 ? recQuantityTotal.replace('__QUANTITY__',String(quantity)).replace('__PRICE__',formatMoney(variant.price*quantity,currentCart.currency)) : '';
const disabledLabel = [label,exactPrice,total,variant.available ? recUnavailable : recSoldOut].filter(Boolean).join(', ');
return `<button type="button" class="eme-cart__variant-sheet-option" data-eme-sheet-variant-id="${escapeHtml(variant.id)}" data-quantity="${quantity}"${available ? '' : ` aria-label="${escapeHtml(disabledLabel)}" disabled`}>${escapeHtml(label)}${exactPrice ? `<span class="eme-cart__variant-price">${escapeHtml(exactPrice)}</span>` : ''}${total ? `<span class="eme-cart__variant-price">${escapeHtml(total)}</span>` : ''}</button>`;
}).join('');
const hasOptions = variants.some(canAdd);
if (variantSheetInstruction) {
variantSheetInstruction.hidden = !hasOptions;
variantSheetInstruction.textContent = recommendationSizeOnly(data.options) ? recTapSize : recTapOption;
}
if (sheetNotice) sheetNotice.textContent = notice || (hasOptions ? '' : variants.some(variant => variant.available) ? recUnavailable : recSoldOut);
syncCartLineControlsBusy();
if (focus) variantSheetOptions.querySelector('button:not([disabled])')?.focus({preventScroll:true});
} catch {
if (requestId !== variantRequestId || signal.aborted) return;
variantSheetOptions.innerHTML = '';
if (variantSheetInstruction) variantSheetInstruction.hidden = true;
if (sheetNotice) sheetNotice.textContent = [notice,loadError].filter(Boolean).join(' ');
} finally {
if (request) {
window.clearTimeout(timeout);
signal.removeEventListener('abort', abortRequest);
if (variantRequestController === request) variantRequestController = null;
}
}
};
const openVariantSheet = async (card) => {
if (recommendationAddUncertain) { setNotice(cartAddUnconfirmedText); cartReload?.focus({preventScroll:true}); return; }
if (cartUncertain || cartDirty) { setNotice(cartUncertainText); return; }
if (signal.aborted || !variantSheet || !variantSheetOptions || !card || cartMutationBusy || pendingExternalCartUpdates > 0) return;
const handle = card.dataset.productHandle;
if (!handle) return;
activeRecommendationCard = card;
variantReturnFocus = card.querySelector('[data-eme-rec-toggle]');
const requestId = ++variantRequestId;
variantRequestController?.abort();
variantRequestController = null;
if (variantSheetProduct) variantSheetProduct.textContent = card.querySelector('strong')?.textContent || '';
variantSheetOptions.innerHTML = '';
variantSheetOptions.classList.remove('is-multiple');
if (variantSheetInstruction) variantSheetInstruction.hidden = true;
if (sheetNotice) sheetNotice.textContent = 'Cargando opciones…';
variantSheet.classList.add('is-open'); variantSheet.inert = false;
variantSheet.setAttribute('aria-hidden','false'); root.classList.add('is-variant-sheet-open');
variantReturnFocus?.setAttribute('aria-expanded','true');
cartDrawer.querySelector('.eme-cart__scroll').inert = true;
cartDrawer.querySelector('.eme-cart__head').inert = true;
syncLock();
variantSheet.querySelector('.eme-cart__variant-sheet-close')?.focus({preventScroll:true});
await loadVariantSheetOptions(handle,requestId,{focus:true});
};
const changeCartLine = async (line, quantity, { removedFromDrawer = false } = {}) => {
if (!line && line !== 0) return;
if (!cartDrawer || cartMutationBusy || pendingExternalCartUpdates > 0 || cartUncertain || cartDirty) return;
const lineNumber = Number(line);
const nextQuantity = Number(quantity);
if (!Number.isInteger(lineNumber) || lineNumber < 1 || !Number.isInteger(nextQuantity) || nextQuantity < 0) return;
const cartLine = currentCart.items?.[lineNumber - 1];
if (!cartLine) return;
const openingBeforeRemoval = referenceNavigation && removedFromDrawer && currentCart.items.length === 1 &&
  root.classList.contains('is-cart-open') ? cartOpening : null;
const rule = cartLine.quantity_rule || {};
if (nextQuantity > 0 && (nextQuantity < Number(rule.min || 1) || (nextQuantity-Number(rule.min || 1)) % Number(rule.increment || 1) !== 0 || (rule.max && nextQuantity > Number(rule.max)))) {
setNotice('La cantidad no está disponible para este producto.');
lastRenderedCart = ''; renderCart(currentCart); return;
}
cartMutationBusy = true;
syncCartLineControlsBusy();
invalidateCartRead();
const action = nextQuantity <= 0 ? 'remove' : 'update';
const deferredEventPromise = cartLine?.key
? CartLinesUpdateEvent.createPromise()
: null;
if (deferredEventPromise) {
root.dispatchEvent(
new CartLinesUpdateEvent({
action,
context: 'cart',
lines: [{ id: String(cartLine.key), quantity: Math.max(nextQuantity, 0) }],
promise: deferredEventPromise.promise
})
);
}
cartDrawer.classList.add('is-updating');
cartDrawer.setAttribute('aria-busy','true');
cartFooter?.querySelector('[name=checkout]')?.setAttribute('disabled','');
setNotice(cartUpdatingText);
let uncertainError = null;
try {
const {response,responseData} = await cartWriteJson(cartChangeUrl,
cartLine?.key
? { id: String(cartLine.key), quantity: nextQuantity }
: { line: lineNumber, quantity: nextQuantity }
);
if (!response.ok || responseData?.status) {
const message = cartResponseMessage(responseData, 'No fue posible modificar el carrito.');
if (isCartValidationResponse(response)) {
const cart = await refreshCart();
if (!cart) throw new Error('No fue posible actualizar el carrito.');
deferredEventPromise?.resolve({
cart: CartLinesUpdateEvent.createCartFromAjaxResponse(cart),
userErrors: [standardValidationError(message)],
warnings: [],
detail: {
items: cart.items,
itemCount: cart.item_count,
source: 'eme-header-cart',
sourceId: root.id,
didError: true
}
});
cartQuantityQueue.clear();
lastRenderedCart = ''; renderCart(cart);
setNotice(message);
if (sheetNotice && variantSheet?.classList.contains('is-open')) { sheetNotice.textContent = message; productCache.delete(activeRecommendationCard?.dataset.productHandle || ''); }
return;
}
throw new Error(message);
}
const cart = responseData;
if (!isAjaxCartSnapshot(cart)) throw new Error(cartUncertainText);
const eventCart = deferredEventPromise ? CartLinesUpdateEvent.createCartFromAjaxResponse(cart) : null;
renderCart(cart);
if (openingBeforeRemoval === cartOpening && cart.item_count === 0 && cart.items.length === 0 &&
    root.classList.contains('is-cart-open') && !externalCartOverlap && pendingExternalCartUpdates === 0) {
  // Keep the drawer open on its empty state and keep focus inside it (first empty-state link, else close).
  (cartDrawer.querySelector('[data-eme-cart-empty]:not([hidden]) a') || cartDrawer.querySelector('[data-eme-close-cart]'))?.focus({ preventScroll: true });
}
deferredEventPromise?.resolve({
cart: eventCart,
detail: {
items: cart.items,
itemCount: cart.item_count,
source: 'eme-header-cart',
sourceId: root.id,
didError: false
}
});
} catch (error) {
console.error(error);
cartQuantityQueue.clear();
uncertainError = error || new Error(cartUncertainText);
lastRenderedCart = '';
markCartUncertain();
dispatchCartError(uncertainError);
} finally {
if (cartLine?.key) cartQuantityInflight.delete(cartLine.key);
cartMutationBusy = false;
cartDrawer.classList.remove('is-updating');
cartDrawer.setAttribute('aria-busy','false');
if (cartNotice?.textContent === cartUpdatingText) setNotice('');
syncCartLineControlsBusy();
if (uncertainError) {
pendingCartSync = false;
const cart = pendingExternalCartUpdates === 0 ? await reconcileExternalCart() : null;
if (cart && deferredEventPromise) {
try {
deferredEventPromise.resolve({
cart: CartLinesUpdateEvent.createCartFromAjaxResponse(cart),
detail: { items: cart.items, itemCount: cart.item_count, source: 'eme-header-cart', sourceId: root.id, didError: true }
});
} catch (error) { deferredEventPromise.reject(error); }
} else deferredEventPromise?.reject(uncertainError);
} else if (pendingCartSync) { pendingCartSync = false; invalidateCartRead(); refreshCart(); }
}
};
const openCart = (options = {}) => {
if (signal.aborted || !root.isConnected) return;
const shouldRefresh = options?.refresh !== false;
const wasOpen = root.classList.contains('is-cart-open');
const focusOrigin = document.activeElement;
if (options?.trigger instanceof HTMLElement) cartReturnFocus = options.trigger;
else if (!wasOpen) cartReturnFocus = focusOrigin instanceof HTMLElement && focusOrigin !== document.body ? focusOrigin : null;
if (!wasOpen) {
cartOpening += 1;
closePanel();
closeDrawer();
closeWishlist({ restoreFocus: false });
}
root.removeAttribute('data-bo-initially-closed');
root.classList.add('is-cart-open');
if (cartDrawer) {
cartDrawer.setAttribute('aria-hidden', 'false');
cartDrawer.inert = false;
}
cartButtons.forEach((button) => {
button.setAttribute('aria-expanded', 'true');
});
syncLock();
cartRecommendationsArmed = true;
loadRecommendations();
syncRecRailButtons();
if (shouldRefresh && !cartMutationBusy && pendingExternalCartUpdates === 0) {
window.requestAnimationFrame(() => {
if (!signal.aborted && !cartMutationBusy && pendingExternalCartUpdates === 0) {
if (cartUncertain) reconcileExternalCart();
else refreshCart();
}
});
}
if (!wasOpen) {
window.requestAnimationFrame(() => {
if (!root.classList.contains('is-cart-open')) return;
if (referenceNavigation) cartDrawer?.querySelector('.eme-cart__scroll')?.scrollTo({ top: 0, behavior: 'instant' });
cartDrawer?.querySelector('[data-eme-close-cart]')?.focus({ preventScroll: true });
});
}
};
const getHorizonThemeDrawer = () =>
document.querySelector('theme-drawer#cart-drawer');
const getHorizonCartComponent = () =>
document.querySelector('#shopify-section-cart-drawer-section cart-drawer-component');
const clearStoredHorizonCart = () => {
try {
const stored = (window.sessionStorage.getItem('theme-drawer-open') || '')
.split(',')
.map((id) => id.trim())
.filter((id) => id && id !== 'cart-drawer');
if (stored.length) {
window.sessionStorage.setItem('theme-drawer-open', stored.join(','));
} else {
window.sessionStorage.removeItem('theme-drawer-open');
}
} catch (_) {}
};
const disableHorizonAutoOpen = () => {
getHorizonCartComponent()?.removeAttribute('auto-open');
};
const releaseNativeCartSqueeze = () => {
const otherOpenDrawer = document.querySelector('theme-drawer[open]:not(#cart-drawer)');
if (!otherOpenDrawer) {
document.querySelector('.page-wrapper')?.classList.remove('page-wrapper--drawer-open');
}
};
const forceHorizonCartClosed = () => {
disableHorizonAutoOpen();
clearStoredHorizonCart();
const nativeDrawer = getHorizonThemeDrawer();
if (!nativeDrawer) {
releaseNativeCartSqueeze();
return;
}
const nativeDialog = nativeDrawer.querySelector('dialog');
if (nativeDrawer.hasAttribute('open') && typeof nativeDrawer.close === 'function') {
try {
const closePromise = nativeDrawer.close();
closePromise?.catch?.(() => {});
} catch (_) {}
}
nativeDrawer.removeAttribute('open');
nativeDrawer.style.removeProperty('--drawer-stack-order');
if (nativeDialog) {
nativeDialog.classList.remove(
'theme-drawer__dialog--opening',
'theme-drawer__dialog--opening-inline-start',
'theme-drawer__dialog--closing',
'theme-drawer__dialog-instant'
);
if (nativeDialog.open && typeof nativeDialog.close === 'function') {
try { nativeDialog.close(); } catch (_) {}
}
nativeDialog.removeAttribute('open');
}
releaseNativeCartSqueeze();
};
const configureCustomCartAction = () => {
const openCartAction = window.Shopify?.actions?.openCart;
if (!openCartAction?.configure) return false;
try {
openCartAction.configure({
async handler() {
if (signal.aborted || !root.isConnected) return;
forceHorizonCartClosed();
openCart();
}
});
return true;
} catch (error) {
console.warn('[EME Header] No fue posible configurar Shopify.actions.openCart.', error);
return false;
}
};
const nativeDrawerMethods = new Map();
signal.addEventListener('abort', () => {
nativeDrawerMethods.forEach((descriptors, nativeDrawer) => {
if (nativeDrawer.dataset.emeCartGuard !== controllerToken) return;
for (const method of ['open', 'toggle']) {
if (descriptors[method]) Object.defineProperty(nativeDrawer, method, descriptors[method]);
else delete nativeDrawer[method];
}
delete nativeDrawer.dataset.emeCartGuard;
});
nativeDrawerMethods.clear();
}, { once: true });
const hijackHorizonDrawerMethods = () => {
const nativeDrawer = getHorizonThemeDrawer();
if (!nativeDrawer) return false;
if (nativeDrawer.dataset.emeCartGuard === controllerToken) return true;
if (!nativeDrawerMethods.has(nativeDrawer)) {
nativeDrawerMethods.set(nativeDrawer, {
open: Object.getOwnPropertyDescriptor(nativeDrawer, 'open'),
toggle: Object.getOwnPropertyDescriptor(nativeDrawer, 'toggle')
});
}
nativeDrawer.dataset.emeCartGuard = controllerToken;
try {
Object.defineProperty(nativeDrawer, 'open', {
configurable: true,
value: async () => {
if (signal.aborted || !root.isConnected) return;
forceHorizonCartClosed();
openCart();
}
});
Object.defineProperty(nativeDrawer, 'toggle', {
configurable: true,
value: async () => {
if (signal.aborted || !root.isConnected) return;
forceHorizonCartClosed();
if (root.classList.contains('is-cart-open')) {
closeCart();
} else {
openCart();
}
}
});
} catch (error) {
console.warn('[EME Header] No fue posible interceptar el drawer nativo de Horizon.', error);
return false;
}
return true;
};
const neutralizeHorizonCart = () => {
if (signal.aborted || !root.isConnected) return;
forceHorizonCartClosed();
hijackHorizonDrawerMethods();
configureCustomCartAction();
};
clearStoredHorizonCart();
neutralizeHorizonCart();
if (window.customElements?.whenDefined) {
customElements.whenDefined('theme-drawer')
.then(neutralizeHorizonCart)
.catch(() => {});
}
if (document.readyState === 'loading') {
document.addEventListener('DOMContentLoaded', neutralizeHorizonCart, { once: true, signal });
} else {
queueMicrotask(neutralizeHorizonCart);
}
window.addEventListener('load', neutralizeHorizonCart, { once: true, signal });
document.addEventListener('theme-drawer:open', (event) => {
const nativeDrawer = event.target;
if (!(nativeDrawer instanceof Element) || nativeDrawer.id !== 'cart-drawer') return;
event.stopImmediatePropagation();
forceHorizonCartClosed();
if (!root.classList.contains('is-cart-open')) {
openCart();
}
}, { capture: true, signal });
const horizonCartSection = document.querySelector('#shopify-section-cart-drawer-section');
if (horizonCartSection) {
const horizonCartObserver = new MutationObserver(() => {
disableHorizonAutoOpen();
hijackHorizonDrawerMethods();
});
horizonCartObserver.observe(horizonCartSection, {
childList: true,
subtree: true,
attributes: true,
attributeFilter: ['auto-open', 'open']
});
signal.addEventListener('abort', () => horizonCartObserver.disconnect(), { once: true });
}
const canHoverNavigation = () => desktopNavigation.matches && window.matchMedia('(any-hover: hover)').matches;
const isNavigationPanel = name => navigationPanelNames.has(name);
const isBarDisclosure = name => isNavigationPanel(name) || name === 'language';
const focusableControls = container => [...container.querySelectorAll('a[href],button:not([disabled]),input:not([disabled]),select,summary,[tabindex="0"]')]
  .filter(node => node.tabIndex >= 0 && node.getClientRects().length && !node.closest('[inert],[hidden]') && getComputedStyle(node).visibility === 'visible');
const focusWithoutOpening = target => {
  suppressNavigationFocus = true;
  target?.focus({ preventScroll: true });
  suppressNavigationFocus = false;
};
document.addEventListener('bo:search-shortcut', (event) => {
  if (event.defaultPrevented || !boSearchInput) return;
  const barTriggers = [...triggers].filter(item => item.dataset.emePanelTrigger === 'search' && !drawer?.contains(item));
  if (root.dataset.openPanel === 'search') {
    event.preventDefault();
    const opener = panelOpener;
    closePanel();
    focusWithoutOpening(visibleFocusTarget(opener, barTriggers));
  } else {
    const trigger = visibleFocusTarget(barTriggers);
    if (!trigger && !root.matches('.is-cart-open,.is-wishlist-open,.is-drawer-open')) return;
    event.preventDefault();
    const previousFocus = document.activeElement;
    openPanel('search', previousFocus && previousFocus !== document.body && previousFocus !== document.documentElement ? previousFocus : trigger);
  }
}, { signal });
function updateNavigationPosition() {
  if (!referenceNavigation || !navigationShell) return;
  root.style.setProperty('--bo-estudio-shell-height', navigationShell.offsetHeight + 'px');
  if (panelOpener && desktopNav.contains(panelOpener)) {
    const offset = panelOpener.getBoundingClientRect().left - root.getBoundingClientRect().left - 16;
    root.style.setProperty('--bo-panel-start', Math.max(0, Math.round(offset)) + 'px');
  }
}
updateNavigationPosition();
if (referenceNavigation && navigationShell) {
  const shellObserver = new ResizeObserver(updateNavigationPosition);
  shellObserver.observe(navigationShell);
  signal.addEventListener('abort', () => shellObserver.disconnect(), { once: true });
}
const queueNavigationClose = event => {
  if (!canHoverNavigation() || !isNavigationPanel(root.dataset.openPanel)) return;
  const active = root.querySelector('[data-eme-panel][aria-hidden="false"]');
  if (referenceNavigation && active && panelOpener) {
    const bounds = active.getBoundingClientRect();
    const triggerBottom = panelOpener.getBoundingClientRect().bottom;
    if (event.clientY >= triggerBottom && event.clientY < bounds.top &&
        event.clientX >= bounds.left && event.clientX < bounds.right) {
      clearNavigationTimers();
      return;
    }
  }
  if (navigationCloseTimer) return;
  navigationCloseTimer = window.setTimeout(() => {
    navigationCloseTimer = 0;
    if (!active?.contains(document.activeElement) && !panelOpener?.matches(':focus-visible')) closePanel();
  }, 120);
};
triggers.forEach((trigger) => {
  const name = trigger.dataset.emePanelTrigger;
  const inNavigation = desktopNav.contains(trigger);
  trigger.addEventListener('click', () => {
    if (inNavigation && referenceNavigation && canHoverNavigation()) {
      clearNavigationTimers();
      if (root.dataset.openPanel !== name) openPanel(name, trigger);
      return;
    }
    if (root.dataset.openPanel === name && !navigationOpenedByHover) closePanel();
    else openPanel(name, trigger);
    navigationOpenedByHover = false;
  }, { signal });
  if (inNavigation) {
    const disclose = () => {
      clearNavigationTimers();
      if (root.dataset.openPanel === name) return;
      openPanel(name, trigger);
      navigationOpenedByHover = true;
    };
    trigger.addEventListener('pointermove', event => {
      if (event.pointerType !== 'mouse' || !canHoverNavigation()) return;
      // Hover intent: a cursor merely crossing the bar must not flash a panel. Once a
      // menu is open, moving to a sibling trigger switches instantly (as on EME).
      if (isNavigationPanel(root.dataset.openPanel)) { disclose(); return; }
      if (navigationOpenTimer) return;
      navigationOpenTimer = window.setTimeout(() => {
        navigationOpenTimer = 0;
        if (trigger.matches(':hover')) disclose();
      }, 90);
    }, { signal });
    trigger.addEventListener('focus', () => {
      if (!suppressNavigationFocus && desktopNavigation.matches) disclose();
    }, { signal });
    trigger.addEventListener('pointerleave', event => {
      window.clearTimeout(navigationOpenTimer);
      navigationOpenTimer = 0;
      queueNavigationClose(event);
    }, { signal });
  }
  trigger.addEventListener('keydown', event => {
    const enterPanel = event.key === 'Tab' && !event.shiftKey && isBarDisclosure(name) && root.dataset.openPanel === name;
    if (event.key !== 'ArrowDown' && !enterPanel) return;
    openPanel(name, trigger);
    const panel = document.getElementById(trigger.getAttribute('aria-controls'));
    const first = panel && focusableControls(panel)[0];
    if (first) {
      event.preventDefault();
      first.focus({ preventScroll: true });
    }
  }, { signal });
});
root.addEventListener('pointerleave', queueNavigationClose, { signal });
const navigationOverlay = root.querySelector('.eme-header__overlay');
navigationOverlay?.addEventListener('pointerenter', queueNavigationClose, { signal });
navigationOverlay?.addEventListener('pointermove', queueNavigationClose, { signal });
navigationOverlay?.addEventListener('pointerleave', queueNavigationClose, { signal });
panels.forEach(panel => {
  if (!isBarDisclosure(panel.dataset.emePanel)) return;
  if (isNavigationPanel(panel.dataset.emePanel)) {
    panel.addEventListener('pointerenter', clearNavigationTimers, { signal });
    panel.addEventListener('pointerleave', queueNavigationClose, { signal });
  }
  panel.addEventListener('keydown', event => {
    if (event.key !== 'Tab' || !panelOpener) return;
    const controls = focusableControls(panel);
    if (event.shiftKey && event.target === controls[0]) {
      event.preventDefault();
      panelOpener.focus();
    } else if (!event.shiftKey && event.target === controls.at(-1)) {
      const barControls = focusableControls(navigationShell);
      const next = barControls[barControls.indexOf(panelOpener) + 1];
      if (next) {
        event.preventDefault();
        closePanel();
        next.focus();
      }
    }
  }, { signal });
});
document.addEventListener('focusin', event => {
  if (!isBarDisclosure(root.dataset.openPanel)) return;
  const active = root.querySelector('[data-eme-panel][aria-hidden="false"]');
  if (event.target !== panelOpener && !active?.contains(event.target)) closePanel();
}, { signal });
document.addEventListener('pointerdown', (event) => {
if (!root.dataset.openPanel) return;
if (!root.contains(event.target)) closePanel();
}, { signal });
closePanelButtons.forEach((button) => {
button.addEventListener('click', () => {
const opener = panelOpener;
const panelName = root.dataset.openPanel;
closePanel();
focusWithoutOpening(visibleFocusTarget(opener, [...triggers].filter(el => el.dataset.emePanelTrigger === panelName),drawerOpenButton));
}, { signal });
});
if (drawerOpenButton) {
drawerOpenButton.addEventListener('click', () => {
  if (root.classList.contains('is-drawer-open')) closeDrawer();
  else openDrawer();
}, { signal });
}
const activateDrawerTab = selected => {
  drawerTabs.forEach(tab => {
    const active = tab === selected;
    tab.setAttribute('aria-selected', String(active));
    tab.tabIndex = active ? 0 : -1;
    const panel = document.getElementById(tab.getAttribute('aria-controls'));
    if (panel) panel.hidden = !active;
  });
};
drawerTabs.forEach((tab, index) => {
  tab.addEventListener('click', () => activateDrawerTab(tab), { signal });
  tab.addEventListener('keydown', event => {
    const count = drawerTabs.length;
    const positions = { Home: 0, End: count - 1, ArrowRight: (index + 1) % count, ArrowLeft: (index - 1 + count) % count };
    if (!Object.hasOwn(positions, event.key)) return;
    event.preventDefault();
    const selected = drawerTabs[positions[event.key]];
    activateDrawerTab(selected);
    selected.focus();
  }, { signal });
});
drawerCloseButtons.forEach((button) => {
button.addEventListener('click', () => { closeDrawer(); drawerOpenButton?.focus({ preventScroll: true }); }, { signal });
});
cartButtons.forEach((button) => {
button.addEventListener('click', (event) => {
event.preventDefault();
event.stopPropagation();
event.stopImmediatePropagation();
forceHorizonCartClosed();
openCart({ trigger: button });
}, { capture: true, signal });
});
cartCloseButtons.forEach((button) => {
button.addEventListener('click', closeCart, { signal });
});
wishlistOpenButtons.forEach((button) => {
if (!wishlistDrawer) return;
button.setAttribute('aria-controls', 'eme-wishlist-' + config.sectionId);
button.setAttribute('aria-expanded', 'false');
button.addEventListener('click', openWishlist, { signal });
});
wishlistCloseButtons.forEach((button) => {
button.addEventListener('click', () => closeWishlist(), { signal });
});
document.addEventListener('click', (event) => {
const wishlistToggle = event.target.closest('[data-eme-wishlist-toggle]');
if (wishlistToggle) {
event.preventDefault();
event.stopPropagation();
const product = productFromWishlistButton(wishlistToggle);
if (product) toggleWishlistProduct(product);
return;
}
const removeButton = event.target.closest('[data-eme-wishlist-remove]');
if (removeButton && root.contains(removeButton)) {
event.preventDefault();
removeWishlistProduct(removeButton.dataset.emeWishlistRemove || '');
}
}, { signal });
document.addEventListener('eme:wishlist:toggle', (event) => {
const product = event.detail?.product || event.detail;
if (!product?.handle || event.defaultPrevented) return;
if (event.cancelable) {
  if (!wishlistDrawer) return;
  event.preventDefault();
}
toggleWishlistProduct(product);
}, { signal });
wishlistUndo?.addEventListener('click', () => {
if (!wishlistRemoved) return;
const items = readWishlist();
const { item, index } = wishlistRemoved;
if (!items.some(saved => saved.handle === item.handle) && items.length < wishlistMaxItems) {
items.splice(Math.min(index, items.length), 0, item);
writeWishlist(items);
announceWishlist('Producto restaurado.');
[...wishlistItems.querySelectorAll('[data-eme-wishlist-remove]')].find(el => el.dataset.emeWishlistRemove === item.handle)?.focus({ preventScroll: true });
} else {
announceWishlist('No se pudo restaurar: el producto ya está guardado o la lista está llena.');
wishlistDrawer.querySelector('[data-eme-close-wishlist]')?.focus({ preventScroll: true });
}
wishlistRemoved = null;
}, { signal });
wishlistItems?.addEventListener('error', (event) => {
if (event.target instanceof HTMLImageElement) {
const placeholder = document.createElement('span');
placeholder.className = 'eme-wishlist__item-placeholder';
placeholder.textContent = 'Sin imagen';
event.target.replaceWith(placeholder);
}
}, { capture: true, signal });
document.addEventListener('eme:wishlist:updated', renderWishlist, { signal });
window.addEventListener('storage', (event) => {
if (event.key === wishlistStorageKey || event.key === null) { wishlistStorageFailed = false; renderWishlist(); }
}, { signal });
document.addEventListener('shopify:section:load', () => {
window.requestAnimationFrame(syncWishlistButtons);
}, { signal });
if (cartDrawer) {
cartDrawer.addEventListener('click', (event) => {
const toggleButton = event.target.closest('[data-eme-rec-toggle]');
if (toggleButton) {
event.preventDefault();
const card = toggleButton.closest('[data-eme-recommendation-card]');
if (!card) return;
openVariantSheet(card);
return;
}
const button = event.target.closest('[data-eme-cart-action]');
if (!button) return;
const action = button.dataset.emeCartAction;
const line = button.dataset.line;
if (action === 'remove') changeCartLine(line, 0, { removedFromDrawer: true });
if (action === 'increase' || action === 'decrease') {
const key = button.closest('[data-cart-key]')?.dataset.cartKey;
const item = (currentCart.items || []).find(entry => entry.key === key);
if (!item) return;
const step = Number(item.quantity_rule?.increment || 1);
const base = cartQuantityQueue.has(key) ? cartQuantityQueue.get(key) : cartQuantityInflight.has(key) ? cartQuantityInflight.get(key) : Number(item.quantity || 0);
queueCartQuantity(key, base + (action === 'increase' ? step : -step));
}
if (action === 'change') changeCartLine(line, button.dataset.quantity);
}, { signal });
}
cartDrawer?.addEventListener('change',event => {
const input=event.target.closest('[data-eme-cart-quantity]');
if (!input) return;
const quantity=Number(input.value);
const key = input.closest('[data-cart-key]')?.dataset.cartKey;
if (!Number.isInteger(quantity) || quantity<0 || input.value==='' || !key) { cartQuantityQueue.delete(key); input.value=currentCart.items[Number(input.dataset.line)-1]?.quantity || 1; return; }
queueCartQuantity(key, quantity);
},{signal});
root.querySelector('[data-eme-cart-checkout-form]')?.addEventListener('submit',event => {
if (cartMutationBusy || pendingExternalCartUpdates>0 || cartDirty || cartUncertain) {
event.preventDefault();
setNotice(cartUncertain ? cartUncertainText : 'Espera a que termine de actualizarse el carrito e intenta nuevamente.');
if (!cartMutationBusy && pendingExternalCartUpdates===0) {
if (cartUncertain) reconcileExternalCart();
else refreshCart();
}
}
},{signal});
variantSheetCloseButtons.forEach((button) => {
button.addEventListener('click', closeVariantSheet, { signal });
});
if (variantSheetOptions) {
variantSheetOptions.addEventListener('click', (event) => {
const choice = event.target.closest('[data-eme-sheet-variant-id]');
if (!choice || choice.disabled) return;
const variantId = choice.dataset.emeSheetVariantId || '';
addRecommendationToCart(variantId, choice, Number(choice.dataset.quantity || 1));
}, { signal });
}
root.querySelectorAll('.eme-cart__recommendations-grid, [data-bo-collections-rail]').forEach((rail) => {
let isDragging = false;
let didDrag = false;
let pointerId = null;
let startX = 0;
let startScrollLeft = 0;
rail.querySelectorAll('img').forEach((image) => image.setAttribute('draggable', 'false'));
rail.addEventListener('pointerdown', (event) => {
if (event.pointerType !== 'mouse' || event.button !== 0 || event.target.closest('button')) return;
isDragging = true; didDrag = false; pointerId = event.pointerId; startX = event.clientX; startScrollLeft = rail.scrollLeft;
}, { signal });
rail.addEventListener('pointermove', (event) => {
if (!isDragging || event.pointerId !== pointerId) return;
if (!(event.buttons & 1)) { isDragging = false; pointerId = null; rail.classList.remove('is-dragging'); return; }
const distance = event.clientX - startX;
if (!didDrag && Math.abs(distance) < 5) return;
// Capture only once a drag has begun: capturing on pointerdown retargets a plain click to the rail and breaks card links.
if (!didDrag && !rail.hasPointerCapture(pointerId)) rail.setPointerCapture(pointerId);
didDrag = true; rail.classList.add('is-dragging'); rail.scrollLeft = startScrollLeft - distance; event.preventDefault();
}, { signal });
const finishDrag = (event) => {
if (!isDragging || event.pointerId !== pointerId) return;
isDragging = false; rail.classList.remove('is-dragging');
if (rail.hasPointerCapture(pointerId)) rail.releasePointerCapture(pointerId);
pointerId = null;
};
rail.addEventListener('pointerup', finishDrag, { signal });
rail.addEventListener('pointercancel', (event) => { finishDrag(event); didDrag = false; }, { signal });
rail.addEventListener('click', (event) => {
if (!didDrag) return;
event.preventDefault(); event.stopImmediatePropagation(); didDrag = false;
}, { signal, capture: true });
rail.addEventListener('dragstart', (event) => event.preventDefault(), { signal });
});
// Christmas countdown in the ticker. Cutoffs are absolute ISO instants (with offset), so the
// visitor's timezone is irrelevant. Ticks once per second, only while the page is visible;
// writes textContent only when the string changes. Every marquee copy is updated.
const boXmasTicker = root.querySelector('.eme-header__ticker[data-bo-xmas-rm]');
if (boXmasTicker) {
const regiones = Date.parse(boXmasTicker.dataset.boXmasRegiones || '');
const rm = Date.parse(boXmasTicker.dataset.boXmasRm || '');
const before = boXmasTicker.dataset.boXmasBefore || '';
const after = boXmasTicker.dataset.boXmasAfter || '';
const pad = (value) => String(value).padStart(2, '0');
const formatLeft = (ms) => {
const total = Math.max(0, Math.floor(ms / 1000));
const days = Math.floor(total / 86400);
const hours = pad(Math.floor((total % 86400) / 3600));
const minutes = pad(Math.floor((total % 3600) / 60));
return days > 0 ? `${days}D ${hours}H ${minutes}M` : `${hours}H ${minutes}M ${pad(total % 60)}S`;
};
const textAt = (now) => {
if (Number.isFinite(regiones) && now < regiones && before) return `${before.replace('{tiempo}', formatLeft(regiones - now)).toLocaleUpperCase('es-CL')} · `;
if (Number.isFinite(rm) && now < rm && after) return `${after.replace('{tiempo}', formatLeft(rm - now)).toLocaleUpperCase('es-CL')} · `;
return '';
};
let xmasTimer = 0;
const dayMonth = (ms) => new Intl.DateTimeFormat('es-CL', { day: 'numeric', month: 'long', timeZone: 'America/Santiago' }).format(ms);
const srAt = (now) => {
if (Number.isFinite(regiones) && now < regiones && before) return `Pedidos para Navidad: RM hasta el ${dayMonth(rm)}, regiones hasta el ${dayMonth(regiones)}. `;
if (Number.isFinite(rm) && now < rm && after) return `Pedidos para Navidad: solo RM, hasta el ${dayMonth(rm)}. `;
return '';
};
let xmasSr = null;
const render = (now = Date.now()) => {
const text = textAt(now);
const sr = srAt(now);
if (sr !== xmasSr) {
xmasSr = sr;
boXmasTicker.querySelectorAll('[data-bo-xmas-sr]').forEach((node) => { node.textContent = sr; node.hidden = !sr; });
}
const items = boXmasTicker.querySelectorAll('[data-bo-xmas]');
items.forEach((item) => {
if (item.textContent !== text) item.textContent = text;
if (item.hidden !== !text) item.hidden = !text;
});
if (!text) { window.clearInterval(xmasTimer); xmasTimer = 0; }
return text;
};
const start = () => {
window.clearInterval(xmasTimer); xmasTimer = 0;
if (document.hidden || !boXmasTicker.querySelector('[data-bo-xmas]')) return;
if (render()) xmasTimer = window.setInterval(render, 1000);
};
// Console/QA hook: boXmasTicker.boXmasRender(Date.parse('2026-12-21T12:00:00-03:00')).
boXmasTicker.boXmasRender = render;
document.addEventListener('visibilitychange', start, { signal });
signal.addEventListener('abort', () => window.clearInterval(xmasTimer), { once: true });
start();
}
// Express popover: open below the floating bar (never over its controls), aligned with its ticker trigger.
root.querySelectorAll('.bo-express-popover').forEach((popover) => popover.addEventListener('beforetoggle', (event) => {
if (event.newState !== 'open') return;
const bar = root.querySelector('.eme-header__shell') || root;
const trigger = root.querySelector(`[popovertarget="${popover.id}"]`) || bar;
const barBox = bar.getBoundingClientRect();
const triggerBox = trigger.getBoundingClientRect();
const width = Math.min(310, window.innerWidth - 32);
popover.style.setProperty('--bo-express-top', `${Math.round(barBox.bottom + 8)}px`);
popover.style.setProperty('--bo-express-left', `${Math.round(Math.min(Math.max(16, triggerBox.left), window.innerWidth - 16 - width))}px`);
}, { signal }));
document.addEventListener('keydown', (event) => {
if (typeof HTMLElement.prototype.showPopover === 'function' && root.querySelector('.bo-express-popover:popover-open')) return;
if (event.key === 'Escape') {
const focusedDetails = document.activeElement?.closest('details[open]');
if (focusedDetails && root.contains(focusedDetails)) {
event.preventDefault();
focusedDetails.open = false;
focusedDetails.querySelector('summary')?.focus({ preventScroll: true });
return;
}
}
if (event.key === 'Tab' && root.classList.contains('is-drawer-open') && drawer) {
const focusables = referenceNavigation
  ? [...focusableControls(navigationShell), ...focusableControls(drawer)]
  : focusableControls(drawer);
const first = focusables[0], last = focusables[focusables.length - 1];
if (event.shiftKey && (document.activeElement === first || !focusables.includes(document.activeElement))) {
event.preventDefault(); last?.focus();
} else if (!event.shiftKey && (document.activeElement === last || !focusables.includes(document.activeElement))) {
event.preventDefault(); first?.focus();
}
}
const activeModal = variantSheet?.classList.contains('is-open') ? variantSheet.querySelector('.eme-cart__variant-sheet-panel') : (root.classList.contains('is-cart-open') ? cartDrawer : (root.classList.contains('is-wishlist-open') ? wishlistDrawer : (root.dataset.openPanel === 'search' ? root.querySelector('[data-eme-panel="search"]') : null)));
if (event.key === 'Tab' && activeModal) {
const focusables=[...activeModal.querySelectorAll('a[href],button:not([disabled]),input:not([disabled]),[tabindex="0"]')].filter(node=>node.getClientRects().length && !node.closest('[inert],[hidden]'));
const first=focusables[0],last=focusables[focusables.length-1];
if (event.shiftKey && (document.activeElement===first || !activeModal.contains(document.activeElement))) {event.preventDefault(); last?.focus();}
else if (!event.shiftKey && (document.activeElement===last || !activeModal.contains(document.activeElement))) {event.preventDefault(); first?.focus();}
}
if (event.key === 'Escape' && variantSheet?.classList.contains('is-open')) { event.preventDefault(); closeVariantSheet(); return; }
if (event.key === 'Escape') {
const headerIsOpen = root.dataset.openPanel || root.classList.contains('is-drawer-open') || root.classList.contains('is-cart-open') || root.classList.contains('is-wishlist-open');
if (!headerIsOpen) return;
event.preventDefault();
if (root.classList.contains('is-cart-open')) closeCart();
else if (root.classList.contains('is-wishlist-open')) closeWishlist();
else if (root.classList.contains('is-drawer-open')) {
  closeDrawer();
  drawerOpenButton?.focus({ preventScroll: true });
} else {
  const opener = panelOpener;
  const name = root.dataset.openPanel;
  closePanel();
  const returnTo = visibleFocusTarget(opener, [...triggers].filter(trigger => trigger.dataset.emePanelTrigger === name), drawerOpenButton);
  focusWithoutOpening(returnTo);
}
}
}, { signal });
let legacyCartUpdateQueued = false;
let legacyCartResult = null;
const onLegacyCartUpdate = (event) => {
legacyCartResult = cartFromResult(event.detail);
if (legacyCartUpdateQueued) return;
legacyCartUpdateQueued = true;
queueMicrotask(() => {
legacyCartUpdateQueued = false;
if (signal.aborted) return;
if (cartMutationBusy || pendingExternalCartUpdates > 0) { pendingCartSync = true; return; }
invalidateCartRead();
if (cartUncertain) reconcileExternalCart();
else if (legacyCartResult) renderCart(legacyCartResult);
else refreshCart();
legacyCartResult = null;
});
};
document.addEventListener('cart:updated', onLegacyCartUpdate, { signal });
document.addEventListener('cart:refresh', onLegacyCartUpdate, { signal });
document.addEventListener('eme:cart:updated', onLegacyCartUpdate, { signal });
document.addEventListener(StandardEvents.cartLinesUpdate, (event) => {
if (root.contains(event.target)) return;
const sourceForm = event.action === 'add' && event.target instanceof Element
  ? event.target.closest('product-form-component, form[action*="/cart/add"]')
  : null;
const detailTrigger = event.detail?.trigger || event.detail?.source?.trigger;
const addTrigger = detailTrigger instanceof HTMLElement ? detailTrigger : sourceForm?.querySelector('button[data-add-button],button[name="add"],button[type="submit"]');
const sequence = ++externalCartSequence;
externalReconcileSequence += 1;
externalReconcilePromise = null;
invalidateCartRead();
pendingExternalCartUpdates += 1;
if (pendingExternalCartUpdates > 1) externalCartOverlap = true;
syncCartLineControlsBusy();
let settled = false;
let timedOut = false;
let deadline = 0;
const releasePendingUpdate = () => {
if (settled) return;
settled = true;
window.clearTimeout(deadline);
externalCartUpdates.delete(sequence);
pendingExternalCartUpdates = Math.max(0, pendingExternalCartUpdates - 1);
syncCartLineControlsBusy();
};
const expire = () => {
if (settled || signal.aborted) return;
timedOut = true;
markCartUncertain();
releasePendingUpdate();
if (pendingExternalCartUpdates === 0) reconcileExternalCart();
};
const sourceId = event.target instanceof Element ? event.target.closest('[data-eme-pdp]')?.id || event.target.id || '' : '';
// No optimistic open: a failed add (422 limit, sold out) must leave the PDP error visible.
// The drawer opens in settle() only once the add has succeeded.
if (root.classList.contains('is-cart-open')) setCartSyncing(true);
externalCartUpdates.set(sequence,{sourceId,expire,cancel:() => { settled = true; window.clearTimeout(deadline); }});
deadline = window.setTimeout(expire,20000);
const settle = async (result = {}) => {
releasePendingUpdate();
if (signal.aborted || !root.isConnected) return;
const userErrors = Array.isArray(result?.userErrors) ? result.userErrors : [];
const warnings = Array.isArray(result?.warnings) ? result.warnings : [];
const didError = result?.detail?.didError || userErrors.length > 0;
let cart = cartFromResult(result);
const needsFreshRead = timedOut || externalCartOverlap || sequence !== externalCartSequence || cartUncertain || !cart;
if (needsFreshRead) {
markCartUncertain(cartUpdatingText);
if (pendingExternalCartUpdates > 0) return;
cart = await reconcileExternalCart({force:timedOut});
if (!cart || signal.aborted) return;
} else {
if (!didError && event.action === 'add') recAnchorId = recommendationAnchorFromAdd(event,cart);
invalidateCartRead();
renderCart(cart);
}
if (didError) {
setCartSyncing(false);
if (userErrors[0]?.message) setNotice(userErrors[0].message);
return;
}
const boUpsellWillHandle =
event.action === 'add' &&
typeof window.__boPostCartUpsellMatches === 'function' &&
window.__boPostCartUpsellMatches(event);
const openAfterSuccess = () => {
if (!signal.aborted && root.isConnected) openCart({ refresh: false, trigger: addTrigger });
};
if (autoOpenCart && event.action === 'add' && !boUpsellWillHandle && !timedOut && sequence === externalCartSequence) {
const sourceModal = event.target instanceof Element ? event.target.closest('dialog:modal') : null;
if (sourceModal?.open) {
sourceModal.addEventListener('close', openAfterSuccess, { once: true, signal });
} else {
openAfterSuccess();
}
}
if (cart && !needsFreshRead) setNotice('');
if (warnings[0]?.message) setNotice(warnings[0].message);
};
if (event.promise?.then) {
event.promise.then(settle).catch((error) => {
releasePendingUpdate();
setCartSyncing(false);
if (signal.aborted) return;
markCartUncertain();
if (pendingExternalCartUpdates === 0) reconcileExternalCart({force:timedOut});
if (error?.name !== 'AbortError') {
console.warn('[EME Header] No fue posible sincronizar el carrito de Horizon.', error);
}
});
} else {
window.setTimeout(() => settle(event.detail || {}), 0);
}
}, { signal });
document.addEventListener('eme:cart:uncertain', event => {
markCartUncertain();
const sourceId = String(event.detail?.sourceId || '');
if (sourceId) for (const update of [...externalCartUpdates.values()]) if (update.sourceId === sourceId) update.expire();
if (pendingExternalCartUpdates === 0) reconcileExternalCart();
}, { signal });
signal.addEventListener('abort', () => {
externalCartUpdates.forEach(update => update.cancel());
externalCartUpdates.clear();
pendingExternalCartUpdates = 0;
externalReconcileSequence += 1;
externalReconcilePromise = null;
}, { once: true });
// Re-read /cart.js on every pageshow (incl. bfcache restores) so the badge never shows a stale count.
window.addEventListener('pageshow', (event) => {
if (!event.persisted && !document.querySelector('cart-items-component, .bo-cart')) return;
if (cartMutationBusy || pendingExternalCartUpdates > 0) { pendingCartSync = true; return; }
invalidateCartRead();
if (cartUncertain) reconcileExternalCart();
else refreshCart();
}, { signal });
document.addEventListener('visibilitychange', () => {
if (document.visibilityState !== 'visible') return;
cartDirty = true;
if (!cartMutationBusy && pendingExternalCartUpdates === 0) {
if (cartUncertain) reconcileExternalCart();
else refreshCart();
}
}, { signal });
// Dispatchers may pass the element that triggered the add (detail.trigger) so focus returns to it on close.
document.addEventListener('eme:cart:open', (event) => {
const trigger = event?.detail?.trigger;
const options = trigger instanceof HTMLElement ? { trigger } : {};
// detail.cart may be missing or null (the sender's cart.js read failed): open anyway and re-read /cart.js.
const snapshot = event?.detail?.cart;
if (isAjaxCartSnapshot(snapshot) && !cartMutationBusy && pendingExternalCartUpdates === 0) { invalidateCartRead(); renderCart(snapshot); }
openCart(options);
if (!isAjaxCartSnapshot(snapshot) && (cartMutationBusy || pendingExternalCartUpdates > 0)) pendingCartSync = true;
}, { signal });
desktopNavigation.addEventListener('change', () => {
  const active = document.activeElement;
  if (desktopNavigation.matches && root.classList.contains('is-drawer-open')) {
    const restore = drawer.contains(active) || navigationShell.contains(active);
    closeDrawer();
    if (restore) focusWithoutOpening(focusableControls(desktopNav)[0]);
  } else if (!desktopNavigation.matches && isNavigationPanel(root.dataset.openPanel)) {
    const restore = root.contains(active);
    closePanel();
    if (restore) drawerOpenButton?.focus({ preventScroll: true });
  } else if (!desktopNavigation.matches && root.dataset.openPanel === 'language') {
    closePanel();
    drawerOpenButton?.focus({ preventScroll: true });
  }
  updateNavigationPosition();
}, { signal });
document.addEventListener('shopify:section:unload', (event) => {
if (event.detail?.sectionId !== config.sectionId) return;
listenerController.abort();
window.__emeHeaderControllers?.delete(root.id);
body.classList.remove('eme-header-lock');
}, { signal });
closePanel();
closeDrawer();
closeCart({ restoreFocus: false });
closeWishlist({ restoreFocus: false });
renderCart(currentCart);
if (!hasInitialCart) cartDirty = true;
renderWishlist();
if (referenceNavigation && !window.Shopify?.designMode) {
  const address = new URL(window.location.href);
  if (address.searchParams.get('cart') === 'open') {
    address.searchParams.delete('cart');
    history.replaceState(history.state, '', address);
    openCart({ trigger: visibleFocusTarget(...cartButtons) });
  }
}
};

const bootHeaders = (scope = document) => {
  const roots = scope.matches?.('[data-eme-header]') ? [scope] : [...scope.querySelectorAll('[data-eme-header]')];
  for (const root of roots) {
    const source = root.querySelector('script[data-bo-header-config]');
    if (!source) continue;
    let config;
    try { config = JSON.parse(source.textContent); } catch (error) { console.warn('[EME Header] Invalid configuration.', error); continue; }
    initHeader(root, config).catch((error) => console.error('[EME Header]', error));
  }
};

bootHeaders();
document.addEventListener('shopify:section:load', (event) => {
  if (event.target instanceof Element) bootHeaders(event.target);
});

const ROOT = '[data-bo-whatsapp-root]';
const STICKY = '[data-sticky-purchase]';
const PDP_LINK = '.eme-pdp__whatsapp[data-eme-whatsapp-link]';
const OVERLAYS = [
  'body.eme-header-lock', 'body.eme-mobile-sheet-open',
  '.eme-header.is-panel-open', '.eme-header.is-drawer-open',
  '.eme-header.is-cart-open', '.eme-header.is-wishlist-open',
  '.eme-header[data-open-panel="search"]', '[data-eme-mobile-sheet].is-open',
  '.eme-collection-grid.is-mobile-sheet-open', '.eme-collection-grid.is-filter-open',
  '[data-eme-cart-items][aria-busy="true"]',
  '[data-bo-size-alternatives][open]', '[data-delivery-details][open]'
].join(',');
const WATCHED = `body, dialog, .eme-header, [data-eme-mobile-sheet], .eme-collection-grid, [data-eme-cart-items], [data-bo-size-alternatives], [data-delivery-details], ${STICKY}, ${PDP_LINK}`;
const BLOCKED_ROUTES = new Set(['cart', 'cart.js', 'checkout', 'checkouts', 'account', 'accounts', 'customer', 'customers', 'challenge', 'password', 'order', 'orders', 'order-status']);
const CONTACT = /^contact(?:o|os|anos|enos|-us|-form)?(?:-|$)/i;

export function whatsAppRouteAllowed(pathname) {
  let path;
  try { path = decodeURIComponent(pathname).toLowerCase(); } catch { return false; }
  if (!path.startsWith('/') || path.startsWith('//') || /[\\\u0000-\u001f\u007f]|%(?:2f|5c)/i.test(path)) return false;
  const parts = path.split('/').filter(Boolean);
  if (/^[a-z]{2}(?:-[a-z]{2})?$/.test(parts[0] || '')) parts.shift();
  const [route = '', handle = ''] = parts;
  return !BLOCKED_ROUTES.has(route) && !CONTACT.test(route) && !(route === 'pages' && CONTACT.test(handle));
}

const validNumber = number => /^[1-9]\d{7,14}$/.test(number || '');
const label = value => String(value || '').replace(/\s+/g, ' ').trim();

export function whatsAppContext(href, canonical, productTitle, variantValue, options = []) {
  const context = {title: label(productTitle), options: [], url: ''};
  try {
    const page = new URL(href);
    const url = new URL(canonical || page.pathname, page.origin);
    if (url.origin !== page.origin || url.username || url.password || !whatsAppRouteAllowed(url.pathname)) return context;
    url.search = '';
    url.hash = '';
    const variant = page.searchParams.get('variant');
    const selectedOptions = options.map(label).filter(value => value && value !== 'Default Title');
    if (context.title && selectedOptions.length && /^\d+$/.test(variant || '') && variant === variantValue) {
      url.searchParams.set('variant', variant);
      context.options = selectedOptions;
    }
    context.url = url.href;
  } catch {}
  return context;
}

export function whatsAppHref(number, question, context) {
  if (!validNumber(number)) return '';
  const url = new URL(`https://wa.me/${number}`);
  url.searchParams.set('text', [label(question), context.title, context.options.join(' / '), context.url].filter(Boolean).join('\n'));
  return url.href;
}

export function mountWhatsAppHelp(root) {
  const trigger = root.querySelector('[data-bo-whatsapp-trigger]');
  const dialog = root.querySelector('[data-bo-whatsapp-dialog]');
  const closeButton = root.querySelector('[data-bo-whatsapp-close]');
  const links = [...root.querySelectorAll('[data-bo-whatsapp-message]')];
  const {number, canonical, productTitle} = root.dataset;
  if (!trigger || !dialog || !closeButton || !validNumber(number) || typeof dialog.showModal !== 'function') return null;

  const controller = new AbortController();
  const {signal} = controller;
  const on = (target, event, callback, options = {}) => target?.addEventListener(event, callback, {...options, signal});
  const sticky = document.querySelector(STICKY);
  const pdp = productTitle ? document.querySelector('[data-eme-pdp]') : null;
  const pdpLink = pdp?.querySelector(PDP_LINK);
  const viewport = window.visualViewport;
  let frame = 0;
  let returnFocus = false;

  const visibleRect = element => {
    if (!element || element.hidden) return null;
    const rect = element.getBoundingClientRect();
    const bottom = viewport ? viewport.height + viewport.offsetTop : window.innerHeight;
    return rect.width > 0 && rect.height > 0 && rect.bottom > 0 && rect.top < bottom && getComputedStyle(element).visibility === 'visible' ? rect : null;
  };
  const blocked = () => {
    if (!whatsAppRouteAllowed(window.location.pathname) || document.visibilityState !== 'visible') return true;
    if (document.activeElement?.closest('input, textarea, select, [contenteditable]:not([contenteditable="false"])')) return true;
    if (viewport && viewport.scale === 1 && window.innerHeight - viewport.height > 140) return true;
    return Boolean(document.querySelector(OVERLAYS)) || [...document.querySelectorAll('dialog[open]')].some(other => other !== dialog);
  };
  function close(restore = true) {
    returnFocus = restore;
    if (dialog.open) dialog.close();
  }
  function update() {
    frame = 0;
    if (signal.aborted || !root.isConnected) return;
    const isBlocked = blocked();
    if (isBlocked && dialog.open) close(false);
    const hide = isBlocked || dialog.open || Boolean(visibleRect(pdpLink));
    if (trigger.hidden !== hide) trigger.hidden = hide;
    if (!hide) {
      const rect = visibleRect(sticky);
      const offset = rect ? Math.max(0, window.innerHeight - rect.top) : 0;
      root.style.setProperty('--bo-whatsapp-sticky-offset', `${Math.ceil(offset)}px`);
    }
  }
  function schedule() {
    if (!frame && !signal.aborted) frame = window.requestAnimationFrame(update);
  }
  function readContext() {
    const input = pdp?.querySelector('[data-variant-id]:not(:disabled)');
    const groups = [...(pdp?.querySelectorAll('[data-option-group]') || [])].filter(group => group.querySelectorAll('[data-option-value]').length > 1);
    const choices = groups.map(group => ({group, option:group.querySelector('[data-option-value][aria-pressed="true"]')}));
    const hasChosenSize = choices.some(({group,option}) => option && group.matches('.is-size'));
    const options = hasChosenSize ? choices.map(({option}) => option?.dataset.value) : [];
    return whatsAppContext(window.location.href, canonical, productTitle, input?.value, options);
  }
  function setLink(link, context) {
    link.href = whatsAppHref(number, link.dataset.boWhatsappMessage, context);
  }

  on(trigger, 'click', () => {
    if (dialog.open || trigger.hidden || blocked()) return;
    const context = readContext();
    links.forEach(link => setLink(link,context));
    dialog.showModal();
    returnFocus = true;
    closeButton.focus({preventScroll:true});
    update();
  });
  links.forEach(link => on(link, 'click', () => setLink(link,readContext())));
  on(closeButton, 'click', () => close());
  on(dialog, 'cancel', event => { event.preventDefault(); close(); });
  on(dialog, 'click', event => {
    if (event.target !== dialog) return;
    const bounds = dialog.getBoundingClientRect();
    if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) close();
  });
  on(dialog, 'close', () => {
    links.forEach(link => link.removeAttribute('href'));
    update();
    if (returnFocus && !trigger.hidden) trigger.focus({preventScroll:true});
    returnFocus = false;
  });
  on(document, 'focusin', schedule);
  on(document, 'focusout', schedule);
  on(document, 'visibilitychange', schedule);
  on(window, 'resize', schedule);
  // The desktop storefront scrolls inside .page-wrapper.
  on(document, 'scroll', schedule, {capture:true, passive:true});
  on(viewport, 'resize', schedule);
  on(window, 'pagehide', () => close(false));
  on(window, 'pageshow', schedule);

  const observer = new MutationObserver(records => {
    if (records.some(record => record.target !== dialog && record.target.matches(WATCHED))) schedule();
  });
  observer.observe(document.body, {subtree:true, attributes:true, attributeFilter:['open','hidden','class','data-open-panel','aria-busy']});
  const resize = sticky && typeof ResizeObserver === 'function' ? new ResizeObserver(schedule) : null;
  resize?.observe(sticky);
  update();
  return () => {
    controller.abort();
    observer.disconnect();
    resize?.disconnect();
    if (frame) window.cancelAnimationFrame(frame);
    close(false);
  };
}

if (typeof document !== 'undefined') {
  const instances = new WeakMap();
  const mount = container => container.querySelectorAll(ROOT).forEach(root => {
    if (instances.has(root)) return;
    const destroy = mountWhatsAppHelp(root);
    if (destroy) instances.set(root, destroy);
  });
  mount(document);
  document.addEventListener('shopify:section:load', event => mount(event.target));
  document.addEventListener('shopify:section:unload', event => event.target.querySelectorAll(ROOT).forEach(root => {
    instances.get(root)?.();
    instances.delete(root);
  }));
}

/**
 * @bo/whatsapp-help — OWNER: agent 4. Ported from Horizon assets/bo-whatsapp-help.js.
 *
 * The floating button is hidden while:
 *  - any other <dialog> is open (cart drawer, search, wishlist, quick add, size guide, popup…)
 *    or the page is scroll-locked by @bo/dialog;
 *  - an input is focused or the on-screen keyboard is up (visualViewport ≥ 140 px shorter);
 *  - the route is cart / checkout / account / contact / password;
 *  - the PDP's own WhatsApp link (blocks/product-whatsapp: `.bo-pdp__whatsapp[data-whatsapp-link]`) is on screen.
 * It sits above the sticky buy bar (`[data-sticky-purchase]` / `[data-bo-sticky-buy]`).
 * Links are built on open: wa.me/<number>?text=<topic>\n<product>\n<size>\n<canonical URL>.
 */
const STICKY = '[data-sticky-purchase],[data-bo-sticky-buy]';
const PDP_LINK = '.bo-pdp__whatsapp[data-whatsapp-link],[data-bo-pdp-whatsapp],[data-eme-whatsapp-link]';
const BUSY = '[data-bo-fragment^="cart"][aria-busy="true"],[data-bo-cart-page][aria-busy="true"]';
const BLOCKED_ROUTES = new Set(['cart', 'cart.js', 'checkout', 'checkouts', 'account', 'accounts', 'customer', 'customers', 'challenge', 'password', 'order', 'orders', 'order-status']);
const CONTACT = /^contact(?:o|os|anos|enos|-us|-form)?(?:-|$)/i;

export function whatsAppRouteAllowed(pathname) {
  let path;
  try {
    path = decodeURIComponent(pathname).toLowerCase();
  } catch {
    return false;
  }
  if (!path.startsWith('/') || path.startsWith('//') || /[\\\u0000-\u001f\u007f]|%(?:2f|5c)/i.test(path)) return false;
  const parts = path.split('/').filter(Boolean);
  if (/^[a-z]{2}(?:-[a-z]{2})?$/.test(parts[0] || '')) parts.shift();
  const [route = '', handle = ''] = parts;
  return !BLOCKED_ROUTES.has(route) && !CONTACT.test(route) && !(route === 'pages' && CONTACT.test(handle));
}

const validNumber = (number) => /^[1-9]\d{7,14}$/.test(number || '');
const label = (value) => String(value || '').replace(/\s+/g, ' ').trim();

export function whatsAppContext(href, canonical, productTitle, variantValue, options = []) {
  const context = { title: label(productTitle), options: [], url: '' };
  try {
    const page = new URL(href);
    const url = new URL(canonical || page.pathname, page.origin);
    if (url.origin !== page.origin || url.username || url.password || !whatsAppRouteAllowed(url.pathname)) return context;
    url.search = '';
    url.hash = '';
    const variant = page.searchParams.get('variant');
    const selected = options.map(label).filter((value) => value && value !== 'Default Title');
    if (context.title && selected.length && /^\d+$/.test(variant || '') && variant === variantValue) {
      url.searchParams.set('variant', variant);
      context.options = selected;
    }
    context.url = url.href;
  } catch {
    /* keep empty context */
  }
  return context;
}

export function whatsAppHref(number, question, context) {
  if (!validNumber(number)) return '';
  const url = new URL(`https://wa.me/${number}`);
  url.searchParams.set('text', [label(question), context.title, context.options.join(' / '), context.url].filter(Boolean).join('\n'));
  return url.href;
}

export function init(root, { signal }) {
  const trigger = root.querySelector('[data-bo-whatsapp-trigger]');
  const dialog = root.querySelector('[data-bo-whatsapp-dialog]');
  const closeButton = root.querySelector('[data-bo-whatsapp-close]');
  const links = [...root.querySelectorAll('[data-bo-whatsapp-message]')];
  const { number, canonical, productTitle } = root.dataset;
  if (!trigger || !dialog || !closeButton || !validNumber(number) || typeof dialog.showModal !== 'function') return;

  const on = (target, type, handler, options = {}) => target?.addEventListener(type, handler, { ...options, signal });
  const viewport = window.visualViewport;
  let frame = 0;
  let returnFocus = false;

  const visibleRect = (element) => {
    if (!element || element.hidden) return null;
    const rect = element.getBoundingClientRect();
    const bottom = viewport ? viewport.height + viewport.offsetTop : window.innerHeight;
    return rect.width > 0 && rect.height > 0 && rect.bottom > 0 && rect.top < bottom && getComputedStyle(element).visibility === 'visible' ? rect : null;
  };
  const keyboardUp = () => Boolean(viewport && Math.abs(viewport.scale - 1) < 0.02 && window.innerHeight - viewport.height > 140);
  const blocked = () => {
    if (!whatsAppRouteAllowed(window.location.pathname) || document.visibilityState !== 'visible') return true;
    if (document.activeElement?.closest('input, textarea, select, [contenteditable]:not([contenteditable="false"])')) return true;
    if (keyboardUp()) return true;
    if ([...document.querySelectorAll('dialog[open]')].some((other) => other !== dialog)) return true;
    if (document.documentElement.hasAttribute('data-bo-scroll-lock') && !dialog.open) return true;
    return Boolean(document.querySelector(BUSY));
  };
  const close = (restore = true) => {
    returnFocus = restore;
    if (dialog.open) dialog.close();
  };
  const update = () => {
    frame = 0;
    if (signal.aborted || !root.isConnected) return;
    const isBlocked = blocked();
    if (isBlocked && dialog.open) close(false);
    const pdpLink = productTitle ? [...document.querySelectorAll(PDP_LINK)].find((link) => visibleRect(link)) : null;
    const hide = isBlocked || dialog.open || Boolean(pdpLink);
    if (trigger.hidden !== hide) trigger.hidden = hide;
    if (!hide) {
      const sticky = [...document.querySelectorAll(STICKY)].map(visibleRect).find(Boolean);
      const offset = sticky ? Math.max(0, window.innerHeight - sticky.top) : 0;
      const value = `${Math.ceil(offset)}px`;
      if (root.style.getPropertyValue('--bo-whatsapp-sticky-offset') !== value) root.style.setProperty('--bo-whatsapp-sticky-offset', value);
    }
  };
  const schedule = () => {
    if (frame || signal.aborted) return;
    frame = window.requestAnimationFrame(update);
    // Frames can stall in background or hidden views: settle the state anyway.
    window.setTimeout(() => {
      if (!frame) return;
      window.cancelAnimationFrame(frame);
      update();
    }, 150);
  };

  const readContext = () => {
    const form = document.querySelector('[data-bo-pdp] form[action*="/cart/add"], form[action*="/cart/add"][data-bo-product-form]');
    const variantInput = form?.querySelector('[name="id"]');
    const options = [...(form?.querySelectorAll('input[type="radio"]:checked') || [])].map((input) => input.value);
    return whatsAppContext(window.location.href, canonical, productTitle, variantInput?.value, options);
  };
  const setLink = (link, context) => {
    link.href = whatsAppHref(number, link.dataset.boWhatsappMessage, context);
  };

  on(trigger, 'click', () => {
    if (dialog.open || trigger.hidden || blocked()) return;
    const context = readContext();
    links.forEach((link) => setLink(link, context));
    dialog.showModal();
    returnFocus = true;
    closeButton.focus({ preventScroll: true });
    update();
  });
  links.forEach((link) => on(link, 'click', () => setLink(link, readContext())));
  on(closeButton, 'click', () => close());
  on(dialog, 'cancel', (event) => {
    event.preventDefault();
    close();
  });
  on(dialog, 'click', (event) => {
    if (event.target !== dialog) return;
    const bounds = dialog.getBoundingClientRect();
    if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) close();
  });
  on(dialog, 'close', () => {
    links.forEach((link) => link.removeAttribute('href'));
    update();
    if (returnFocus && !trigger.hidden) trigger.focus({ preventScroll: true });
    returnFocus = false;
  });
  on(document, 'focusin', schedule);
  on(document, 'focusout', schedule);
  on(document, 'visibilitychange', schedule);
  on(document, 'bo:dialog:open', schedule, { capture: true });
  on(document, 'bo:dialog:close', schedule, { capture: true });
  on(window, 'resize', schedule);
  on(window, 'scroll', schedule, { passive: true });
  on(viewport, 'resize', schedule);
  on(window, 'pagehide', () => close(false));
  on(window, 'pageshow', schedule);

  const observer = new MutationObserver((records) => {
    if (records.some((record) => record.target !== dialog)) schedule();
  });
  observer.observe(document.body, { subtree: true, attributes: true, attributeFilter: ['open', 'hidden', 'aria-busy'] });
  const htmlObserver = new MutationObserver(schedule);
  htmlObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['data-bo-scroll-lock'] });
  const resize = 'ResizeObserver' in window ? new ResizeObserver(schedule) : null;
  document.querySelectorAll(STICKY).forEach((sticky) => resize?.observe(sticky));
  update();

  signal.addEventListener('abort', () => {
    observer.disconnect();
    htmlObserver.disconnect();
    resize?.disconnect();
    if (frame) window.cancelAnimationFrame(frame);
    close(false);
  });
}

/**
 * @bo/newsletter-popup — OWNER: agent 4. Ported from Horizon assets/bo-newsletter-popup.js.
 *
 * Rules kept from Horizon (learned fixes):
 *  - Automatic open only on "browse" routes (home, pages, blogs): never on product / collection /
 *    search on mobile, never on cart, checkout, account, contact or password routes.
 *  - Needs 12 s on the page AND a trusted engagement (scroll, pointer, key) followed by 1 s quiet.
 *  - One automatic attempt per page and per session (sessionStorage, 24 h); an obstructed
 *    opportunity is discarded, never queued behind a purchase dialog.
 *  - Never over another open <dialog> (cart drawer, search, wishlist, quick add, size guide…),
 *    while the page is scroll-locked, while an input is focused, or while a cart update is busy.
 *  - Suppressed for the session once the cart was opened or a product was added
 *    (`eme:cart:open`, `shopify:cart:lines-update` add, cart drawer `bo:dialog:open`, purchase
 *    buttons/forms) or when the cart already has items.
 *  - Dismissed → 7 days; subscribed → 180 days (localStorage + sessionStorage + memory).
 *  - The "10% OFF" reopen pill hides near the footer form, over the sticky buy bar, on mobile
 *    shopping pages and while anything else is open; it stacks above the WhatsApp button.
 *  - Native form post: return_to keeps the page without PII; the response reopens the dialog.
 *  - iOS keyboard: the dialog follows the visual viewport.
 */
import { config } from '@bo/config';
import { lockScroll } from '@bo/dialog';

const PREFERENCE_KEY = 'bo:newsletter:preference:v1';
const AUTOMATIC_SESSION_KEY = 'bo:newsletter:auto-suppressed:v1';
const DAY = 86400000;
const DELAY = 12000;
const INTERACTIVE_TARGETS = 'a,button,input,textarea,select,summary,label,[role="button"],[contenteditable="true"]';
const PURCHASE_TARGETS = [
  '[data-bo-dialog-open="CartDrawer"]',
  '[data-bo-cart-open]',
  '[data-bo-add]',
  '[data-bo-quick-add]',
  '[data-bo-sticky-buy]',
  '[data-sticky-purchase]',
  '[name="add"]',
  '[name="checkout"]',
  '[data-bo-whatsapp-root]',
].join(',');
const PURCHASE_FORMS = 'form[action*="/cart/add"],form[action$="/cart"]';
const STICKY = '[data-sticky-purchase],[data-bo-sticky-buy]';
const BUSY = '.bo-footer__form[aria-busy="true"],[data-bo-fragment^="cart"][aria-busy="true"],[data-bo-cart-page][aria-busy="true"]';

export function newsletterRoute(pathname) {
  let path;
  try {
    path = decodeURIComponent(pathname).toLowerCase();
  } catch {
    return 'blocked';
  }
  if (!path.startsWith('/') || path.startsWith('//') || path.includes('\\') || /%(?:2f|5c)/i.test(path)) return 'blocked';
  const parts = path.split('/').filter(Boolean);
  if (/^[a-z]{2}(?:-[a-z]{2})?$/.test(parts[0] || '')) parts.shift();
  if (['cart', 'checkout', 'checkouts', 'account', 'accounts', 'customer', 'customers', 'challenge', 'contact', 'password', 'orders'].includes(parts[0])) return 'blocked';
  if (parts[0] === 'pages' && ['contacto', 'contact'].includes(parts[1])) return 'blocked';
  if (parts.includes('products')) return 'product';
  if (parts[0] === 'collections' || parts[0] === 'search') return 'catalog';
  return 'browse';
}

export function newsletterPreference(raw, now = Date.now()) {
  try {
    const value = JSON.parse(raw || '{}');
    const valid = (stamp, days) => typeof stamp === 'number' && Number.isFinite(stamp) && stamp > 0 && stamp <= now && now - stamp < days * DAY;
    return { dismissed: valid(value.dismissedAt, 7), requested: valid(value.requestedAt, 180) };
  } catch {
    return { dismissed: false, requested: false };
  }
}

/** Return and discount links for the current page, without e-mail / phone parameters. */
export function newsletterLinks(href, origin, discountPath = '/discount/BOCLUB') {
  const url = new URL(href, origin);
  const decodedPath = decodeURIComponent(url.pathname);
  if (url.origin !== origin || !decodedPath.startsWith('/') || decodedPath.startsWith('//') || /[\\\u0000-\u001f]|%(?:2f|5c)/i.test(decodedPath)) {
    throw Error('Invalid return path');
  }
  url.searchParams.delete('bo_newsletter_popup');
  url.searchParams.delete('customer_posted');
  for (const [key, value] of [...url.searchParams]) {
    const name = key.toLowerCase();
    const query = name === 'q' ? value.trim() : '';
    const emailQuery = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(query);
    const phoneQuery = /^\+?[\d().\s-]+$/.test(query) && /^\d{9,15}$/.test(query.replace(/\D/g, ''));
    if (['email', 'e-mail', 'phone', 'tel', 'telephone', 'contact[email]', 'customer[email]', 'contact[phone]', 'customer[phone]'].includes(name) || emailQuery || phoneQuery) {
      url.searchParams.delete(key);
    }
  }
  const context = url.pathname + url.search;
  const returning = new URL(context, origin);
  returning.searchParams.set('bo_newsletter_popup', '1');
  return {
    returnTo: `${returning.pathname}${returning.search}#BoNewsletterPopupStatus`,
    apply: `${discountPath}?redirect=${encodeURIComponent(context)}`,
    clean: context,
  };
}

export function newsletterAutoAllowed({ route, elapsed, engaged, blocked, suppressed, storageAvailable, designMode }) {
  return route === 'browse' && elapsed >= DELAY && engaged && !blocked && !suppressed && storageAvailable && !designMode;
}

const sessionFresh = (value, now) => {
  const stamp = Number(value);
  return Number.isSafeInteger(stamp) && String(stamp) === value && stamp > 0 && stamp <= now && now - stamp < DAY;
};

function automaticSessionSuppressed() {
  try {
    const value = window.sessionStorage.getItem(AUTOMATIC_SESSION_KEY);
    if (sessionFresh(value, Date.now())) return true;
    if (value !== null) window.sessionStorage.removeItem(AUTOMATIC_SESSION_KEY);
    return false;
  } catch {
    return true;
  }
}

function rememberAutomaticSuppression() {
  try {
    const now = Date.now();
    if (sessionFresh(window.sessionStorage.getItem(AUTOMATIC_SESSION_KEY), now)) return false;
    window.sessionStorage.setItem(AUTOMATIC_SESSION_KEY, String(now));
    return true;
  } catch {
    return false;
  }
}

function preferenceStores() {
  const stores = [];
  for (const name of ['localStorage', 'sessionStorage']) {
    try {
      const storage = window[name];
      const probe = `${PREFERENCE_KEY}:probe`;
      storage.setItem(probe, '1');
      storage.removeItem(probe);
      stores.push(storage);
    } catch {
      /* storage blocked */
    }
  }
  const memory = {};
  const read = () => {
    const now = Date.now();
    const states = [newsletterPreference(JSON.stringify(memory), now)];
    for (const storage of stores) {
      try {
        states.push(newsletterPreference(storage.getItem(PREFERENCE_KEY), now));
      } catch {
        /* ignore */
      }
    }
    return { dismissed: states.some((x) => x.dismissed), requested: states.some((x) => x.requested) };
  };
  const save = (field) => {
    const now = Date.now();
    memory[field] = now;
    for (const storage of stores) {
      try {
        let prior;
        try {
          prior = JSON.parse(storage.getItem(PREFERENCE_KEY) || '{}');
        } catch {
          prior = {};
        }
        const value = {};
        for (const key of ['dismissedAt', 'requestedAt']) {
          if (typeof prior?.[key] === 'number' && Number.isFinite(prior[key]) && prior[key] > 0 && prior[key] <= now) value[key] = prior[key];
        }
        value[field] = now;
        storage.setItem(PREFERENCE_KEY, JSON.stringify(value));
      } catch {
        /* ignore */
      }
    }
  };
  return { read, save, available: stores.length > 0 };
}

function bindKeyboard(dialog, email, signal) {
  const viewport = window.visualViewport;
  if (!email || !viewport) return;
  let previousHeight = 0;
  let previousTop = 0;
  const clear = () => {
    if (!previousHeight) return;
    previousHeight = 0;
    dialog.removeAttribute('data-newsletter-keyboard');
    dialog.style.removeProperty('--bo-newsletter-viewport-height');
    dialog.style.removeProperty('--bo-newsletter-viewport-top');
  };
  const update = () => {
    const { height, offsetTop, scale } = viewport;
    const layoutHeight = Math.max(window.innerHeight, document.documentElement.clientHeight || 0);
    if (!dialog.open || document.activeElement !== email || Math.abs(scale - 1) > 0.02 || height < 1 || layoutHeight - height < 140) {
      clear();
      return;
    }
    const nextHeight = Math.floor(height);
    const nextTop = Math.max(0, Math.round(offsetTop));
    if (!previousHeight || nextTop !== previousTop) dialog.style.setProperty('--bo-newsletter-viewport-top', `${nextTop}px`);
    if (nextHeight !== previousHeight) dialog.style.setProperty('--bo-newsletter-viewport-height', `${nextHeight}px`);
    if (!previousHeight) dialog.setAttribute('data-newsletter-keyboard', '');
    previousHeight = nextHeight;
    previousTop = nextTop;
  };
  const options = { signal };
  viewport.addEventListener('resize', update, options);
  viewport.addEventListener('scroll', update, options);
  window.addEventListener('resize', update, options);
  email.addEventListener('focus', update, options);
  email.addEventListener('blur', clear, options);
  dialog.addEventListener('close', clear, options);
  signal.addEventListener('abort', clear, { once: true });
}

export function init(root, { signal }) {
  const dialog = root.querySelector('[data-bo-newsletter-dialog]');
  const form = root.querySelector('[data-bo-newsletter-form]');
  const trigger = root.querySelector('[data-newsletter-reopen]');
  const status = root.querySelector('[data-newsletter-status]');
  if (!dialog || !form || !trigger || !status || typeof dialog.showModal !== 'function') return;

  const on = (target, type, handler, extra = {}) => target?.addEventListener(type, handler, { ...extra, signal });
  const prefs = preferenceStores();
  const email = form.querySelector('[data-newsletter-email]');
  const submit = form.querySelector('[data-newsletter-submit]');
  const feedback = form.querySelector('[data-newsletter-feedback]');
  const returnTo = form.querySelector('[data-newsletter-return]');
  const useLink = form.querySelector('[data-newsletter-use]');
  const discountPath = root.dataset.discountUrl || '/discount/BOCLUB';
  const knownSubscriber = root.dataset.acceptsMarketing === 'true';
  const nativeStatus = status.dataset.newsletterStatus;
  const initialURL = new URL(window.location.href);
  const fromPopup =
    initialURL.searchParams.get('bo_newsletter_popup') === '1' || initialURL.hash === '#BoNewsletterPopupStatus' || initialURL.hash === `#${form.id}`;

  if (config.designMode) {
    // Theme editor: never auto-open, never submit.
    on(form, 'submit', (event) => event.preventDefault(), { capture: true });
    return;
  }
  bindKeyboard(dialog, email, signal);

  let pendingReturn = fromPopup && ['success', 'error'].includes(nativeStatus);
  let automaticAttempted = false;
  let engaged = false;
  let submitting = false;
  let opener = null;
  let release = null;
  let timer = 0;
  let quietTimer = 0;
  let resetTimer = 0;
  let frame = 0;
  let lifecycle = 0;
  let lastEngagement = 0;
  // Measure from navigation start so a late (idle) module load does not extend the 12 s.
  const started = Date.now() - Math.round(performance.now());
  const shoppingAreas = [...document.querySelectorAll('[data-bo-newsletter-shopping-area]')];
  const visibleShoppingAreas = new Set();
  let shoppingMeasured = false;
  const isMobile = () => window.innerWidth <= 767;
  const shoppingAreaVisible = () => {
    if (!isMobile()) return false;
    if (shoppingMeasured) return visibleShoppingAreas.size > 0;
    return shoppingAreas.some((area) => {
      const rect = area.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0 && rect.top < window.innerHeight && rect.bottom > 0;
    });
  };
  const feedbackText = (text) => {
    if (!feedback) return;
    feedback.textContent = text;
    feedback.hidden = !text;
  };
  const busy = (value) => {
    submitting = value;
    if (submit) submit.disabled = value;
    if (value) form.setAttribute('aria-busy', 'true');
    else form.removeAttribute('aria-busy');
  };
  const editing = () => document.activeElement?.matches('input,textarea,select,[contenteditable="true"]') && !dialog.contains(document.activeElement);
  const otherOverlay = () => {
    if ([...document.querySelectorAll('dialog[open]')].some((element) => element !== dialog)) return true;
    if (document.documentElement.hasAttribute('data-bo-scroll-lock') && !dialog.open) return true;
    return Boolean(document.querySelector(BUSY));
  };
  const blocked = () => document.visibilityState !== 'visible' || otherOverlay() || editing();

  const syncContext = () => {
    try {
      const links = newsletterLinks(window.location.href, window.location.origin, discountPath);
      if (returnTo) returnTo.value = links.returnTo;
      if (useLink) useLink.href = links.apply;
    } catch {
      /* keep server values */
    }
  };

  function discardAutomatic(remember = false) {
    automaticAttempted = true;
    window.clearTimeout(timer);
    window.clearTimeout(quietTimer);
    if (remember) rememberAutomaticSuppression();
  }

  function open(reason) {
    const route = newsletterRoute(window.location.pathname);
    if (dialog.open || document.visibilityState !== 'visible' || otherOverlay()) return false;
    if (reason !== 'return' && (route === 'blocked' || knownSubscriber || prefs.read().requested)) return false;
    if (editing()) return false;
    if (reason === 'auto' && !rememberAutomaticSuppression()) return false;
    opener = document.activeElement;
    syncContext();
    dialog.showModal();
    release = lockScroll();
    automaticAttempted = true;
    pendingReturn = false;
    (reason === 'return' ? status : dialog.querySelector('[data-newsletter-close]'))?.focus({ preventScroll: true });
    update();
    return true;
  }

  function update() {
    frame = 0;
    if (signal.aborted || !root.isConnected) return;
    if (pendingReturn && !blocked()) open('return');
    const footer = document.querySelector('.bo-footer__form');
    const rect = footer?.getBoundingClientRect();
    const footerVisible = Boolean(rect && rect.top < window.innerHeight && rect.bottom > 0);
    const sticky = [...document.querySelectorAll(STICKY)].find((element) => !element.hidden);
    const stickyRect = sticky?.getBoundingClientRect();
    const stickyVisible = Boolean(stickyRect && stickyRect.width > 0 && stickyRect.height > 0 && stickyRect.top < window.innerHeight && stickyRect.bottom > 0);
    const overlay = otherOverlay();
    const inputFocused = editing();
    const shoppingVisible = shoppingAreaVisible();
    const route = newsletterRoute(window.location.pathname);
    if (!automaticAttempted && (overlay || inputFocused || shoppingVisible)) discardAutomatic();
    const mobileShopping = isMobile() && (route === 'product' || route === 'catalog' || shoppingVisible);
    const hide =
      knownSubscriber || prefs.read().requested || route === 'blocked' || dialog.open || overlay || inputFocused || footerVisible || stickyVisible || mobileShopping;
    if (trigger.hidden !== Boolean(hide)) trigger.hidden = Boolean(hide);
    const offset = `${stickyVisible ? Math.ceil(window.innerHeight - stickyRect.top) + 18 : 18}px`;
    if (root.style.getPropertyValue('--bo-newsletter-offset') !== offset) root.style.setProperty('--bo-newsletter-offset', offset);
  }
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

  function attemptAuto() {
    if (automaticAttempted || signal.aborted) return;
    const elapsed = Date.now() - started;
    if (elapsed < DELAY || !engaged) return;
    const quietRemaining = 1000 - (Date.now() - lastEngagement);
    if (quietRemaining > 0) {
      window.clearTimeout(quietTimer);
      quietTimer = window.setTimeout(attemptAuto, quietRemaining);
      return;
    }
    // An obstructed opportunity is discarded, not queued behind a purchase dialog.
    discardAutomatic();
    const preference = prefs.read();
    if (
      newsletterAutoAllowed({
        route: newsletterRoute(window.location.pathname),
        elapsed,
        engaged,
        blocked: blocked() || shoppingAreaVisible(),
        suppressed: knownSubscriber || preference.dismissed || preference.requested,
        storageAvailable: prefs.available,
        designMode: Boolean(config.designMode),
      })
    ) {
      open('auto');
    }
  }

  function engage(event) {
    if (!event.isTrusted || signal.aborted) return;
    const target = event.target instanceof Element ? event.target : null;
    if (target?.closest(PURCHASE_TARGETS)) {
      discardAutomatic(true);
      return;
    }
    if (automaticAttempted) return;
    if (target?.closest(INTERACTIVE_TARGETS)) {
      discardAutomatic();
      return;
    }
    engaged = true;
    lastEngagement = Date.now();
    window.clearTimeout(quietTimer);
    if (Date.now() - started < DELAY) return;
    quietTimer = window.setTimeout(attemptAuto, 1000);
  }

  const close = () => {
    if (dialog.open) dialog.close();
  };
  root.querySelectorAll('[data-newsletter-close]').forEach((button) => on(button, 'click', close));
  on(trigger, 'click', () => {
    if (!trigger.hidden) open('manual');
  });
  on(dialog, 'close', () => {
    release?.();
    release = null;
    prefs.save('dismissedAt');
    automaticAttempted = true;
    update();
    if (opener?.isConnected && !opener.closest('[inert]') && !opener.disabled && opener.getClientRects().length) opener.focus({ preventScroll: true });
  });
  on(dialog, 'click', (event) => {
    if (event.target !== dialog) return;
    const rect = dialog.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) close();
  });
  on(form, 'submit', (event) => {
    if (event.defaultPrevented) return;
    if (submitting || !form.checkValidity()) {
      event.preventDefault();
      if (!submitting) form.reportValidity();
      return;
    }
    syncContext();
    const current = lifecycle;
    // A captcha may cancel and later resume the native submission: do not lock that flow.
    window.setTimeout(() => {
      if (signal.aborted || current !== lifecycle || event.defaultPrevented) return;
      busy(true);
      feedbackText(root.dataset.submitting || '');
      window.clearTimeout(resetTimer);
      resetTimer = window.setTimeout(() => {
        if (signal.aborted) return;
        busy(false);
        feedbackText(root.dataset.statusPending || '');
      }, 45000);
    }, 0);
  });
  on(useLink, 'click', syncContext);
  on(form.querySelector('[data-newsletter-copy]'), 'click', async () => {
    try {
      await navigator.clipboard.writeText('BOCLUB');
      if (!signal.aborted) feedbackText(root.dataset.copied || '');
    } catch {
      if (!signal.aborted) feedbackText(root.dataset.copyError || '');
    }
  });

  on(document, 'pointerdown', engage, { capture: true, passive: true });
  on(document, 'click', engage, { capture: true, passive: true });
  on(document, 'keydown', engage, { capture: true });
  on(
    document,
    'submit',
    (event) => {
      if (event.target?.matches?.(PURCHASE_FORMS) || event.submitter?.closest?.(PURCHASE_TARGETS)) discardAutomatic(true);
    },
    { capture: true }
  );
  // Cart opened or product added → no automatic popup for the rest of the session.
  on(
    document,
    'shopify:cart:lines-update',
    (event) => {
      if (event.action === 'add' || event.detail?.action === 'add') discardAutomatic(true);
    },
    { capture: true }
  );
  on(document, 'eme:cart:open', () => discardAutomatic(true), { capture: true });
  on(
    document,
    'bo:dialog:open',
    (event) => {
      if (event.target?.id === 'CartDrawer') discardAutomatic(true);
      schedule();
    },
    { capture: true }
  );
  on(document, 'bo:dialog:close', schedule, { capture: true });
  on(
    window,
    'scroll',
    (event) => {
      engage(event);
      schedule();
    },
    { passive: true }
  );
  on(document, 'focusin', schedule);
  on(document, 'focusout', schedule);
  on(document, 'visibilitychange', schedule);
  on(window, 'resize', schedule);
  on(window, 'pageshow', () => {
    lifecycle += 1;
    window.clearTimeout(resetTimer);
    busy(false);
    feedbackText('');
    syncContext();
    schedule();
  });

  let shoppingObserver = null;
  if (shoppingAreas.length && 'IntersectionObserver' in window) {
    shoppingObserver = new IntersectionObserver((entries) => {
      if (signal.aborted) return;
      shoppingMeasured = true;
      for (const entry of entries) {
        if (entry.isIntersecting) visibleShoppingAreas.add(entry.target);
        else visibleShoppingAreas.delete(entry.target);
      }
      if (!automaticAttempted && shoppingAreaVisible()) discardAutomatic();
      schedule();
    });
    shoppingAreas.forEach((area) => shoppingObserver.observe(area));
  }
  const observer = new MutationObserver(schedule);
  observer.observe(document.body, { subtree: true, attributes: true, attributeFilter: ['open', 'hidden', 'aria-busy'] });
  const htmlObserver = new MutationObserver(schedule);
  htmlObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['data-bo-scroll-lock'] });

  if (nativeStatus === 'success') prefs.save('requestedAt');
  if (fromPopup) {
    try {
      window.history.replaceState(window.history.state, '', newsletterLinks(window.location.href, window.location.origin, discountPath).clean);
    } catch {
      /* ignore */
    }
  }
  if (root.dataset.cartHasItems === 'true') discardAutomatic(true);
  else if (nativeStatus !== 'idle' || automaticSessionSuppressed()) discardAutomatic();
  syncContext();
  update();
  if (!automaticAttempted) timer = window.setTimeout(attemptAuto, Math.max(0, DELAY - (Date.now() - started)));

  signal.addEventListener('abort', () => {
    window.clearTimeout(timer);
    window.clearTimeout(quietTimer);
    window.clearTimeout(resetTimer);
    if (frame) window.cancelAnimationFrame(frame);
    observer.disconnect();
    htmlObserver.disconnect();
    shoppingObserver?.disconnect();
    if (dialog.open) dialog.close();
    release?.();
  });
}

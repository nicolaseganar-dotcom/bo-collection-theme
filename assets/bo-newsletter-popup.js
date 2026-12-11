const PREFERENCE_KEY = 'bo:newsletter:preference:v1';
const AUTOMATIC_SESSION_KEY = 'bo:newsletter:auto-suppressed:v1';
const DAY = 86400000;
const INTERACTIVE_TARGETS = 'a,button,input,textarea,select,summary,label,[role="button"],[contenteditable="true"]';
const PURCHASE_TARGETS = '[data-bo-shopping-entry],[data-eme-open-cart],[data-eme-mobile-toggle],[data-eme-add-button],[data-sticky-add],[data-sticky-review],[name="add"],[name="checkout"],[data-eme-cart-action],[data-eme-cart-quantity],[data-eme-rec-toggle],[data-eme-sheet-variant-id],[data-bo-whatsapp-root],[data-bo-whatsapp-trigger]';
const PURCHASE_FORMS = '[data-eme-cart-checkout-form],form[action$="/cart/add"],form[action$="/cart/add.js"]';

export function newsletterRoute(pathname) {
  let path;
  try { path = decodeURIComponent(pathname).toLowerCase(); } catch { return 'blocked'; }
  if (!path.startsWith('/') || path.startsWith('//') || path.includes('\\') || /%(?:2f|5c)/i.test(path)) return 'blocked';
  const parts = path.split('/').filter(Boolean);
  if (/^[a-z]{2}(?:-[a-z]{2})?$/.test(parts[0] || '')) parts.shift();
  if (['cart','checkout','checkouts','account','accounts','customer','customers','challenge','contact','password','orders'].includes(parts[0])) return 'blocked';
  if (parts[0] === 'pages' && ['contacto','contact'].includes(parts[1])) return 'blocked';
  if (parts.includes('products')) return 'product';
  if (parts[0] === 'collections' || parts[0] === 'search') return 'catalog';
  return 'browse';
}

export function newsletterPreference(raw, now = Date.now()) {
  try {
    const value = JSON.parse(raw || '{}');
    const valid = (stamp, days) => typeof stamp === 'number' && Number.isFinite(stamp) && stamp > 0 && stamp <= now && now - stamp < days * DAY;
    return {dismissed:valid(value.dismissedAt,7), requested:valid(value.requestedAt,180)};
  } catch { return {dismissed:false,requested:false}; }
}

export function newsletterLinks(href, origin) {
  const url = new URL(href, origin);
  const decodedPath = decodeURIComponent(url.pathname);
  if (url.origin !== origin || !decodedPath.startsWith('/') || decodedPath.startsWith('//') || /[\\\u0000-\u001f]|%(?:2f|5c)/i.test(decodedPath)) throw Error('Invalid return path');
  url.searchParams.delete('bo_newsletter_popup');
  url.searchParams.delete('customer_posted');
  for (const [key,value] of [...url.searchParams]) {
    const name = key.toLowerCase();
    const query = name === 'q' ? value.trim() : '';
    const emailQuery = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(query);
    const phoneQuery = /^\+?[\d().\s-]+$/.test(query) && /^\d{9,15}$/.test(query.replace(/\D/g,''));
    if (['email','e-mail','phone','tel','telephone','contact[email]','customer[email]','contact[phone]','customer[phone]'].includes(name) || emailQuery || phoneQuery) url.searchParams.delete(key);
  }
  const context = url.pathname + url.search;
  const returning = new URL(context, origin);
  returning.searchParams.set('bo_newsletter_popup','1');
  return {returnTo:returning.pathname + returning.search + '#BoNewsletterPopupStatus', apply:'/discount/BOCLUB?redirect=' + encodeURIComponent(context), clean:context};
}

export function newsletterAutoAllowed({route,elapsed,engaged,blocked,suppressed,storageAvailable,designMode}) {
  return route === 'browse' && elapsed >= 12000 && engaged && !blocked && !suppressed && storageAvailable && !designMode;
}

function automaticSessionFresh(value, now) {
  const stamp = Number(value);
  return Number.isSafeInteger(stamp) && String(stamp) === value && stamp > 0 && stamp <= now && now - stamp < DAY;
}

function automaticSessionSuppressed() {
  try {
    const storage = window.sessionStorage;
    const value = storage.getItem(AUTOMATIC_SESSION_KEY);
    if (automaticSessionFresh(value,Date.now())) return true;
    if (value !== null) storage.removeItem(AUTOMATIC_SESSION_KEY);
    return false;
  } catch { return true; }
}

function rememberAutomaticSuppression() {
  try {
    const storage = window.sessionStorage, now = Date.now();
    if (automaticSessionFresh(storage.getItem(AUTOMATIC_SESSION_KEY),now)) return false;
    storage.setItem(AUTOMATIC_SESSION_KEY,String(now));
    return true;
  } catch { return false; }
}

function preferenceStores() {
  const stores = [];
  for (const name of ['localStorage','sessionStorage']) {
    try {
      const storage = window[name], probe = PREFERENCE_KEY + ':probe';
      storage.setItem(probe,'1'); storage.removeItem(probe);
      stores.push(storage);
    } catch {}
  }
  let memory = {};
  const read = () => {
    const now = Date.now();
    const states = [newsletterPreference(JSON.stringify(memory),now)];
    for (const storage of stores) { try { states.push(newsletterPreference(storage.getItem(PREFERENCE_KEY),now)); } catch {} }
    return {dismissed:states.some(x=>x.dismissed), requested:states.some(x=>x.requested)};
  };
  const save = field => {
    const now = Date.now(); memory[field] = now;
    for (const storage of stores) {
      try {
        let prior; try { prior = JSON.parse(storage.getItem(PREFERENCE_KEY) || '{}'); } catch { prior = {}; }
        const value = {};
        for (const key of ['dismissedAt','requestedAt']) if (typeof prior?.[key] === 'number' && Number.isFinite(prior[key]) && prior[key] > 0 && prior[key] <= now) value[key] = prior[key];
        value[field] = now; storage.setItem(PREFERENCE_KEY,JSON.stringify(value));
      } catch {}
    }
  };
  return {read,save,available:stores.length > 0};
}

function bindNewsletterKeyboard(dialog, email, signal) {
  const viewport = window.visualViewport;
  if (!email || !viewport) return;
  const heightProperty = '--bo-newsletter-viewport-height';
  const topProperty = '--bo-newsletter-viewport-top';
  let previousHeight = 0, previousTop = 0;
  const clear = () => {
    if (!previousHeight) return;
    previousHeight = 0;
    dialog.removeAttribute('data-newsletter-keyboard');
    dialog.style.removeProperty(heightProperty);
    dialog.style.removeProperty(topProperty);
  };
  const update = () => {
    const {height, offsetTop, scale} = viewport;
    const layoutHeight = Math.max(window.innerHeight, document.documentElement?.clientHeight || 0);
    if (!dialog.open || document.activeElement !== email || !Number.isFinite(height) || !Number.isFinite(offsetTop) || !Number.isFinite(scale) || Math.abs(scale - 1) > .02 || height < 1 || layoutHeight - height < 140) {
      clear();
      return;
    }
    const nextHeight = Math.floor(height), nextTop = Math.max(0, Math.round(offsetTop));
    if (!previousHeight || nextTop !== previousTop) dialog.style.setProperty(topProperty, `${nextTop}px`);
    if (nextHeight !== previousHeight) dialog.style.setProperty(heightProperty, `${nextHeight}px`);
    if (!previousHeight) dialog.setAttribute('data-newsletter-keyboard','');
    previousHeight = nextHeight; previousTop = nextTop;
  };
  const options = {signal};
  viewport.addEventListener('resize',update,options);
  viewport.addEventListener('scroll',update,options);
  window.addEventListener('resize',update,options);
  window.addEventListener('pagehide',clear,options);
  email.addEventListener('focus',update,options);
  email.addEventListener('blur',clear,options);
  dialog.addEventListener('close',clear,options);
  signal.addEventListener('abort',clear,{once:true});
}

function mountNewsletterEditor(root, dialog, form) {
  const controller = new AbortController(), {signal} = controller;
  form.addEventListener('submit', event => {
    event.preventDefault();
    event.stopImmediatePropagation();
  }, {capture:true,signal});

  if (root.dataset.newsletterPreview !== 'true') return {destroy(){controller.abort();}};
  bindNewsletterKeyboard(dialog,form.querySelector('[data-newsletter-email]'),signal);

  const unlock = () => document.body.classList.remove('bo-newsletter-is-open');
  root.querySelectorAll('[data-newsletter-close]').forEach(button => {
    button.addEventListener('click', () => dialog.close(), {signal});
  });
  dialog.addEventListener('close', unlock, {signal});
  dialog.showModal();
  document.body.classList.add('bo-newsletter-is-open');
  dialog.querySelector('[data-newsletter-close]')?.focus({preventScroll:true});

  return {destroy(){
    controller.abort();
    if (dialog.open) dialog.close();
    unlock();
  }};
}

export function mountNewsletterPopup(root) {
  const dialog = root.querySelector('[data-bo-newsletter-dialog]');
  const form = root.querySelector('[data-bo-newsletter-form]');
  const trigger = root.querySelector('[data-newsletter-reopen]');
  const status = root.querySelector('[data-newsletter-status]');
  if (!dialog || !form || !trigger || !status || typeof dialog.showModal !== 'function') return {destroy(){}};
  if (root.dataset.newsletterDesignMode === 'true' || window.Shopify?.designMode) return mountNewsletterEditor(root,dialog,form);
  const controller = new AbortController(), {signal} = controller;
  const on = (target,type,handler,extra={}) => target?.addEventListener(type,handler,{...extra,signal});
  const prefs = preferenceStores();
  const labels = JSON.parse(root.querySelector('[data-bo-newsletter-labels]').textContent);
  const email = form.querySelector('[data-newsletter-email]');
  bindNewsletterKeyboard(dialog,email,signal);
  const submit = form.querySelector('[data-newsletter-submit]');
  const feedback = form.querySelector('[data-newsletter-feedback]');
  const returnTo = form.querySelector('[data-newsletter-return]');
  const useLink = form.querySelector('[data-newsletter-use]');
  const knownSubscriber = root.dataset.acceptsMarketing === 'true';
  const nativeStatus = status.dataset.newsletterStatus;
  const initialURL = new URL(window.location.href);
  const fromPopup = initialURL.searchParams.get('bo_newsletter_popup') === '1' || initialURL.hash === '#BoNewsletterPopupStatus' || initialURL.hash === '#' + form.id;
  let pendingReturn = fromPopup && ['success','error'].includes(nativeStatus);
  let automaticAttempted = false, engaged = false, submitting = false, opener = null;
  let timer = 0, quietTimer = 0, resetTimer = 0, frame = 0, lifecycle = 0, lastEngagement = 0;
  const started = Date.now();
  const shoppingAreas = [...document.querySelectorAll('[data-bo-newsletter-shopping-area]')];
  const intersectingShoppingAreas = new Set();
  let shoppingObserver, shoppingAreasMeasured = false;
  const isMobile = () => window.innerWidth <= 767;
  const shoppingAreaVisible = () => {
    if (!isMobile()) return false;
    if (shoppingAreasMeasured) return intersectingShoppingAreas.size > 0;
    return shoppingAreas.some(area => {
      const rect = area.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0 && rect.top < window.innerHeight && rect.bottom > 0;
    });
  };
  const feedbackText = text => { if (feedback) { feedback.textContent = text; feedback.hidden = !text; } };
  const busy = value => {
    submitting = value;
    if (submit) submit.disabled = value;
    if (value) form.setAttribute('aria-busy','true'); else form.removeAttribute('aria-busy');
  };
  const editing = () => document.activeElement?.matches('input,textarea,select,[contenteditable="true"]');
  const otherOverlay = () => {
    if ([...document.querySelectorAll('dialog[open]')].some(element=>element !== dialog)) return true;
    return Boolean(document.querySelector('body.eme-header-lock,body.eme-mobile-sheet-open,.eme-header.is-panel-open,.eme-header.is-drawer-open,.eme-header.is-cart-open,.eme-header.is-wishlist-open,[data-eme-mobile-sheet].is-open,.eme-collection-grid.is-mobile-sheet-open,.eme-collection-grid.is-filter-open,.bo-footer__form[aria-busy="true"],[data-eme-cart-items][aria-busy="true"],[data-bo-size-alternatives][open],[data-delivery-details][open]'));
  };
  const blocked = () => document.visibilityState !== 'visible' || otherOverlay() || editing();
  function syncContext() {
    try { const links = newsletterLinks(window.location.href,window.location.origin); if (returnTo) returnTo.value = links.returnTo; if (useLink) useLink.href = links.apply; } catch {}
  }
  function open(reason) {
    const route = newsletterRoute(window.location.pathname);
    if (dialog.open || document.visibilityState !== 'visible' || otherOverlay()) return false;
    if (reason !== 'return' && (route === 'blocked' || knownSubscriber || prefs.read().requested)) return false;
    if (editing()) return false;
    if (reason === 'auto' && !rememberAutomaticSuppression()) return false;
    opener = document.activeElement;
    syncContext();
    dialog.showModal(); document.body.classList.add('bo-newsletter-is-open');
    automaticAttempted = true; pendingReturn = false;
    (reason === 'return' ? status : dialog.querySelector('[data-newsletter-close]'))?.focus({preventScroll:true});
    update(); return true;
  }
  function update() {
    frame = 0;
    if (signal.aborted || !root.isConnected) return;
    if (pendingReturn && !blocked()) open('return');
    const footer = document.querySelector('.bo-footer__form');
    const rect = footer?.getBoundingClientRect();
    const footerVisible = rect && rect.top < window.innerHeight && rect.bottom > 0;
    const sticky = document.querySelector('[data-sticky-purchase]');
    const stickyRect = sticky && !sticky.hidden ? sticky.getBoundingClientRect() : null;
    const stickyVisible = Boolean(stickyRect && stickyRect.width > 0 && stickyRect.height > 0 && stickyRect.top < window.innerHeight && stickyRect.bottom > 0);
    const overlay = otherOverlay(), inputFocused = editing(), shoppingVisible = shoppingAreaVisible();
    const route = newsletterRoute(window.location.pathname);
    if (!automaticAttempted && (overlay || inputFocused || shoppingVisible)) discardAutomatic();
    const mobileShopping = isMobile() && (route === 'product' || route === 'catalog' || shoppingVisible);
    const hide = knownSubscriber || prefs.read().requested || route === 'blocked' || dialog.open || overlay || inputFocused || footerVisible || stickyVisible || mobileShopping;
    if (trigger.hidden !== Boolean(hide)) trigger.hidden = Boolean(hide);
    const offset = `${stickyVisible ? Math.ceil(window.innerHeight - stickyRect.top) + 18 : 18}px`;
    if (root.style.getPropertyValue('--bo-newsletter-offset') !== offset) root.style.setProperty('--bo-newsletter-offset',offset);
  }
  const schedule = () => { if (!frame && !signal.aborted) frame = requestAnimationFrame(update); };
  function discardAutomatic(remember = false) {
    automaticAttempted = true;
    clearTimeout(timer);
    clearTimeout(quietTimer);
    if (remember) rememberAutomaticSuppression();
  }
  function attemptAuto() {
    if (automaticAttempted || signal.aborted) return;
    const elapsed = Date.now() - started;
    if (elapsed < 12000 || !engaged) return;
    const quietRemaining = 1000 - (Date.now() - lastEngagement);
    if (quietRemaining > 0) { clearTimeout(quietTimer); quietTimer = setTimeout(attemptAuto,quietRemaining); return; }
    // An obstructed opportunity is discarded, not queued behind a purchase dialog.
    discardAutomatic();
    const preference = prefs.read();
    if (newsletterAutoAllowed({route:newsletterRoute(window.location.pathname),elapsed,engaged,blocked:blocked() || shoppingAreaVisible(),suppressed:knownSubscriber || preference.dismissed || preference.requested,storageAvailable:prefs.available,designMode:Boolean(window.Shopify?.designMode)})) open('auto');
  }
  function engage(event) {
    if (!event.isTrusted || signal.aborted) return;
    if (event.target?.closest?.(PURCHASE_TARGETS)) { discardAutomatic(true); return; }
    if (automaticAttempted) return;
    if (event.target?.closest?.(INTERACTIVE_TARGETS)) { discardAutomatic(); return; }
    engaged = true; lastEngagement = Date.now(); clearTimeout(quietTimer);
    if (Date.now() - started < 12000) return;
    quietTimer = setTimeout(attemptAuto,1000);
  }
  const close = () => { if (dialog.open) dialog.close(); };
  root.querySelectorAll('[data-newsletter-close]').forEach(button=>on(button,'click',close));
  on(trigger,'click',()=>{if (!trigger.hidden) open('manual');});
  on(dialog,'close',()=>{
    document.body.classList.remove('bo-newsletter-is-open');
    prefs.save('dismissedAt'); automaticAttempted = true;
    update();
    if (opener?.isConnected && !opener.closest('[inert]') && !opener.disabled && opener.getClientRects().length) opener.focus({preventScroll:true});
  });
  on(dialog,'click',event=>{
    if (event.target !== dialog) return;
    const rect = dialog.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) close();
  });
  on(form,'submit',event=>{
    if (event.defaultPrevented) return;
    if (submitting || !form.checkValidity()) { event.preventDefault(); if (!submitting) form.reportValidity(); return; }
    syncContext();
    const submissionLifecycle = lifecycle;
    // Captcha may cancel and later resume native submission. Do not lock that flow.
    setTimeout(()=>{
      if (signal.aborted || submissionLifecycle !== lifecycle || event.defaultPrevented) return;
      busy(true); feedbackText(labels.submitting);
      clearTimeout(resetTimer);
      resetTimer = setTimeout(()=>{ if (!signal.aborted) { busy(false); feedbackText(labels.statuspending); } },45000);
    },0);
  });
  on(useLink,'click',syncContext);
  on(form.querySelector('[data-newsletter-copy]'),'click',async()=>{
    try { await navigator.clipboard.writeText('BOCLUB'); if (!signal.aborted) feedbackText(labels.copied); }
    catch { if (!signal.aborted) feedbackText(labels.copy_error); }
  });
  on(document,'pointerdown',engage,{capture:true,passive:true});
  on(document,'click',engage,{capture:true,passive:true});
  on(document,'keydown',engage,{capture:true});
  on(document,'submit',event=>{
    if (event.target?.matches?.(PURCHASE_FORMS) || event.submitter?.closest?.(PURCHASE_TARGETS)) discardAutomatic(true);
  },{capture:true});
  on(document,'shopify:cart:lines-update',event=>{
    if (event.action === 'add' || event.detail?.action === 'add') discardAutomatic(true);
  },{capture:true});
  on(document,'eme:cart:open',()=>discardAutomatic(true),{capture:true});
  on(window,'scroll',event=>{ engage(event); schedule(); },{passive:true});
  on(document,'focusin',schedule); on(document,'focusout',schedule);
  on(document,'visibilitychange',schedule);
  on(window,'resize',schedule);
  on(window,'pageshow',()=>{ lifecycle += 1; clearTimeout(resetTimer); busy(false); feedbackText(''); syncContext(); schedule(); });
  if (shoppingAreas.length && typeof window.IntersectionObserver === 'function') {
    shoppingObserver = new window.IntersectionObserver(entries => {
      if (signal.aborted) return;
      shoppingAreasMeasured = true;
      for (const entry of entries) {
        if (entry.isIntersecting) intersectingShoppingAreas.add(entry.target);
        else intersectingShoppingAreas.delete(entry.target);
      }
      if (!automaticAttempted && shoppingAreaVisible()) discardAutomatic();
      schedule();
    });
    shoppingAreas.forEach(area => shoppingObserver.observe(area));
  }
  const observer = new MutationObserver(schedule);
  observer.observe(document.body,{subtree:true,attributes:true,attributeFilter:['open','hidden','class','aria-busy']});
  if (nativeStatus === 'success') prefs.save('requestedAt');
  if (fromPopup) {
    try { history.replaceState(history.state,'',newsletterLinks(window.location.href,window.location.origin).clean); } catch {}
  }
  if (root.dataset.cartHasItems === 'true') discardAutomatic(true);
  else if (nativeStatus !== 'idle' || automaticSessionSuppressed()) discardAutomatic();
  syncContext(); update();
  if (!automaticAttempted) timer = setTimeout(attemptAuto,12000);
  return {destroy(){
    controller.abort(); clearTimeout(timer); clearTimeout(quietTimer); clearTimeout(resetTimer); if(frame) cancelAnimationFrame(frame); observer.disconnect(); shoppingObserver?.disconnect();
    if(dialog.open) dialog.close(); document.body.classList.remove('bo-newsletter-is-open');
  }};
}

const instances = new WeakMap();
function rootsIn(scope) { return [...(scope.matches?.('[data-bo-newsletter-popup]') ? [scope] : []),...scope.querySelectorAll('[data-bo-newsletter-popup]')]; }
function boot(scope=document) { for(const root of rootsIn(scope)) if(!instances.has(root)) instances.set(root,mountNewsletterPopup(root)); }
boot();
document.addEventListener('shopify:section:load',event=>boot(event.target));
document.addEventListener('shopify:section:unload',event=>{for(const root of rootsIn(event.target)){instances.get(root)?.destroy();instances.delete(root);}});
window.addEventListener('pagehide',event=>{if(!event.persisted) for(const root of rootsIn(document)) instances.get(root)?.destroy();});

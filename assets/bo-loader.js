/**
 * @bo/loader — loads feature modules on demand. The only module the layout starts on every page.
 *
 * Markup:
 *   <div data-bo-module="@bo/product-card" data-bo-load="interaction">…</div>
 *   data-bo-load: 'interaction' (default; first hover/touch/focus/click), 'visible' (near the
 *   viewport), 'idle' (requestIdleCallback after load) or 'eager' (now).
 *   Several modules: data-bo-module="@bo/a @bo/b".
 *
 * Module contract: the module may export `init(element, { signal, event })`. It is called once per
 * element (after the import resolves). `event` is the triggering event for 'interaction'.
 * Prefer event delegation on `document` inside modules so that fragment swaps need no re-init.
 * A click on a <button> that arrives before the module is ready is replayed once it is.
 *
 * Built-in wiring (no module needed in the page):
 *   [data-bo-dialog-open="<dialog id>"] → imports @bo/dialog and opens it.
 *
 *   import { load, scan, idle } from '@bo/loader';
 *   const { cart } = await load('@bo/cart');
 */
const modules = new Map();
const started = new WeakSet();
const elementControllers = new WeakMap();

/** Imports a module once (by import-map specifier). */
export function load(specifier) {
  if (!modules.has(specifier)) {
    const promise = import(specifier).catch((error) => {
      modules.delete(specifier);
      console.error(`[bo-loader] ${specifier}`, error);
      throw error;
    });
    modules.set(specifier, promise);
  }
  return modules.get(specifier);
}

/** Runs `callback` when the main thread is idle (max `timeout` ms). */
export function idle(callback, timeout = 2500) {
  const run = () =>
    'requestIdleCallback' in window ? window.requestIdleCallback(callback, { timeout }) : window.setTimeout(callback, 200);
  if (document.readyState === 'complete') run();
  else window.addEventListener('load', run, { once: true });
}

async function start(element, event) {
  if (started.has(element)) return;
  started.add(element);
  const controller = new AbortController();
  elementControllers.set(element, controller);
  const specifiers = (element.dataset.boModule || '').split(/\s+/).filter(Boolean);
  for (const specifier of specifiers) {
    try {
      const mod = await load(specifier);
      if (typeof mod.init === 'function') await mod.init(element, { signal: controller.signal, event });
    } catch {
      /* logged in load() */
    }
  }
  element.dataset.boReady = '';
}

/** Aborts the `signal` passed to init() for this element. */
export function destroy(element) {
  elementControllers.get(element)?.abort();
  elementControllers.delete(element);
  started.delete(element);
  delete element.dataset.boReady;
}

let observer = null;
const observe = (element) => {
  observer ||= new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        observer.unobserve(entry.target);
        start(entry.target);
      }
    },
    { rootMargin: '300px 0px' }
  );
  observer.observe(element);
};

const INTENT = ['pointerenter', 'touchstart', 'focusin'];

const armInteraction = (element) => {
  const intent = new AbortController();
  const clicks = new AbortController();
  let pending = null;
  const begin = (event) => {
    intent.abort();
    pending ||= start(element, event).finally(() => clicks.abort());
    return pending;
  };
  for (const type of INTENT) element.addEventListener(type, begin, { passive: true, signal: intent.signal });
  // A click before the module is ready: hold it on buttons and replay it once ready.
  element.addEventListener(
    'click',
    (event) => {
      const button = event.target.closest('button, [role="button"]');
      if (!button || element.dataset.boReady !== undefined) {
        begin(event);
        return;
      }
      event.preventDefault();
      event.stopPropagation();
      begin(event).then(() => button.click());
    },
    { capture: true, signal: clicks.signal }
  );
};

/** Arms every `[data-bo-module]` inside `root` (call after inserting server HTML). */
export function scan(root = document) {
  const elements = root.matches?.('[data-bo-module]') ? [root, ...root.querySelectorAll('[data-bo-module]')] : root.querySelectorAll('[data-bo-module]');
  for (const element of elements) {
    if (started.has(element) || element.dataset.boArmed !== undefined) continue;
    element.dataset.boArmed = '';
    const strategy = element.dataset.boLoad || 'interaction';
    if (strategy === 'eager') start(element);
    else if (strategy === 'visible') observe(element);
    else if (strategy === 'idle') idle(() => start(element));
    else armInteraction(element);
  }
}

function wireGlobal() {
  document.addEventListener('click', (event) => {
    const trigger = event.target.closest?.('[data-bo-dialog-open]');
    if (!trigger) return;
    event.preventDefault();
    load('@bo/dialog').then(({ openFromTrigger }) => openFromTrigger(trigger));
  });
  // Warm up the dialog module when the user shows intent.
  document.addEventListener(
    'pointerover',
    (event) => {
      if (event.target.closest?.('[data-bo-dialog-open]')) load('@bo/dialog');
    },
    { passive: true }
  );
}

let booted = false;
/** Starts the loader once per page (called by layout/theme.liquid). */
export function boot() {
  if (booted) return;
  booted = true;
  wireGlobal();
  scan(document);
}

export default { load, scan, idle, boot, destroy };

/**
 * @bo/cart — the ONLY module allowed to call the Ajax Cart API (/cart.js, /cart/add.js,
 * /cart/change.js, /cart/update.js). Cards, PDP, recommendations, drawer and cart page all go
 * through it so that requests are serialized, events are consistent and the "uncertain" state is
 * shared.
 *
 *   import { cart } from '@bo/cart';
 *   await cart.add({ id: variantId, quantity: 1 }, { source: 'card', sourceId, trigger: button });
 *   await cart.change({ line: key, quantity: 0 }, { source: 'drawer' });
 *   await cart.update({ note: 'Regalo' });
 *   const current = await cart.get();
 *
 * Every mutation:
 *  1. is queued (one mutation in flight at a time). Mutations with the same `key` replace each
 *     other while still queued (stale quantity clicks are dropped, never sent);
 *  2. dispatches `shopify:cart:lines-update` (CartLinesUpdateEvent with `promise`) when it starts,
 *     on `opts.target` (default document). The cart drawer opens from that event when
 *     `event.action === 'add' && event.openCart !== false`;
 *  3. on success dispatches `eme:cart:updated` { cart, source, sourceId, action } and
 *     `cart:updated` { cart } on document and resolves with the full Ajax cart;
 *  4. after 20 s without an answer, or on a network failure, marks the cart "uncertain" and
 *     dispatches `eme:cart:uncertain` { sourceId, action }. The next successful read clears it
 *     (`eme:cart:updated` with `reconciled: true`);
 *  5. on a definite rejection (HTTP 4xx with a description, e.g. sold out) rejects with a
 *     `CartError` (`definite: true`) and dispatches `shopify:cart:error`.
 */
import { config, route } from '@bo/config';
import { EVENTS, CartLinesUpdateEvent, CartErrorEvent, emit } from '@bo/events';

export const UNCERTAIN_AFTER_MS = 20000;

export class CartError extends Error {
  constructor(message, { status = 0, definite = false, uncertain = false, cause } = {}) {
    super(message, { cause });
    this.name = 'CartError';
    this.status = status;
    this.definite = definite;
    this.uncertain = uncertain;
  }
}

const state = {
  cart: null,
  busy: false,
  uncertain: false,
};

const strings = () => config.strings || {};

const jsonHeaders = {
  'Content-Type': 'application/json',
  Accept: 'application/json',
  'X-Requested-With': 'XMLHttpRequest',
};

const signature = (data) => (data ? `${data.token}|${data.item_count}|${data.total_price}|${data.items?.map((i) => `${i.key}:${i.quantity}`).join(',')}` : '');

const setCart = (data, meta = {}) => {
  const changed = signature(data) !== signature(state.cart);
  const wasUncertain = state.uncertain;
  state.cart = data;
  state.uncertain = false;
  if (changed || meta.force || wasUncertain) {
    const detail = { cart: data, reconciled: wasUncertain, ...meta };
    delete detail.force;
    emit(EVENTS.cartUpdated, detail);
    emit(EVENTS.cartUpdatedLegacy, { cart: data });
  }
  return data;
};

const markUncertain = (meta) => {
  if (!state.uncertain) {
    state.uncertain = true;
  }
  emit(EVENTS.cartUncertain, { sourceId: meta.sourceId || '', action: meta.action || '' });
};

/* ---------------- Reads ---------------- */

const fetchCart = async (signal) => {
  const response = await fetch(`${route('cart')}.js`, { headers: { Accept: 'application/json' }, signal, cache: 'no-store' });
  if (!response.ok) throw new CartError(strings().cart_update_error || 'Cart error', { status: response.status });
  return response.json();
};

let readController = null;
let readPromise = null;

/**
 * Reads /cart.js. Concurrent calls share one request; `force: true` aborts an older in-flight
 * read and starts a fresh one (use after a mutation or when the tab becomes visible).
 * @param {{ force?: boolean, signal?: AbortSignal }} [options]
 * @returns {Promise<object>} Ajax cart
 */
async function get({ force = false, signal } = {}) {
  if (!force && state.cart && !state.uncertain && !readPromise) return state.cart;
  if (readPromise && !force) return readPromise;
  readController?.abort();
  const controller = new AbortController();
  readController = controller;
  signal?.addEventListener('abort', () => controller.abort(), { once: true });
  const promise = fetchCart(controller.signal)
    .then((data) => setCart(data, { source: 'read', action: 'read' }))
    .finally(() => {
      if (readController === controller) {
        readController = null;
        readPromise = null;
      }
    });
  readPromise = promise;
  return promise;
}

/** Re-reads the cart and emits `eme:cart:updated` only if it changed (or was uncertain). */
const refresh = () => get({ force: true }).catch(() => state.cart);

/* ---------------- Mutations ---------------- */

const queue = [];
let running = false;

const actionFor = (kind, body) => {
  if (kind === 'add') return 'add';
  if (kind === 'change' && Number(body.quantity) === 0) return 'remove';
  return 'update';
};

const linesFor = (kind, body) => {
  if (kind === 'add') return (body.items || []).map((item) => ({ merchandiseId: item.id, quantity: Number(item.quantity || 1) }));
  if (kind === 'change') return [{ id: body.id ?? body.line, quantity: Number(body.quantity) }];
  if (body.updates && !Array.isArray(body.updates)) {
    return Object.entries(body.updates).map(([id, quantity]) => ({ id, quantity: Number(quantity) }));
  }
  return [];
};

const readError = async (response) => {
  let data = null;
  try {
    data = await response.json();
  } catch {
    /* not JSON */
  }
  const message = [data?.description, data?.message].find((value) => typeof value === 'string' && value.trim());
  return { data, message };
};

async function execute(job) {
  const { kind, body, opts } = job;
  const action = actionFor(kind, body);
  const source = opts.source || 'bo';
  const sourceId = opts.sourceId || '';
  const meta = { source, sourceId, action };

  const deferred = CartLinesUpdateEvent.createPromise();
  const event = new CartLinesUpdateEvent({
    action,
    lines: linesFor(kind, body),
    context: opts.context || 'cart',
    promise: deferred.promise,
  });
  Object.assign(event, {
    source,
    sourceId,
    trigger: opts.trigger || null,
    openCart: action === 'add' ? opts.openCart ?? config.settings?.autoOpenCart !== false : false,
  });
  (opts.target || document).dispatchEvent(event);

  const url = `${route(kind === 'add' ? 'cart_add' : kind === 'change' ? 'cart_change' : 'cart_update')}.js`;
  let timedOut = false;
  const timer = window.setTimeout(() => {
    timedOut = true;
    markUncertain(meta);
  }, UNCERTAIN_AFTER_MS);

  state.busy = true;
  try {
    let response;
    try {
      response = await fetch(url, { method: 'POST', headers: jsonHeaders, body: JSON.stringify(body), signal: job.controller.signal });
    } catch (cause) {
      if (cause?.name === 'AbortError') throw cause;
      // Network failure: the server may or may not have applied the change.
      markUncertain(meta);
      throw new CartError(strings().network_error || 'Network error', { uncertain: true, cause });
    }

    if (!response.ok) {
      const { message } = await readError(response);
      const definite = [400, 404, 409, 422].includes(response.status) && Boolean(message);
      const error = new CartError(
        message || strings()[kind === 'add' ? 'cart_add_error' : 'cart_update_error'] || 'Cart error',
        { status: response.status, definite, uncertain: !definite }
      );
      if (!definite) markUncertain(meta);
      throw error;
    }

    let data = await response.json();
    // add.js answers with the added items only: read the full cart.
    if (kind === 'add' || !Array.isArray(data?.items) || data.token === undefined) {
      readController?.abort();
      data = await fetchCart();
    }
    setCart(data, { ...meta, force: true });
    deferred.resolve({
      cart: CartLinesUpdateEvent.createCartFromAjaxResponse(data),
      detail: { items: data.items, itemCount: data.item_count, source, sourceId, didError: false },
    });
    return data;
  } catch (error) {
    if (error?.name !== 'AbortError') {
      deferred.reject(error);
      document.dispatchEvent(
        new CartErrorEvent({
          error,
          message: error.message,
          code: error.definite ? 'INVALID' : 'SERVICE_UNAVAILABLE',
          source,
          sourceId,
          action,
        })
      );
      // Reconcile the UI with the server after any failure.
      refresh();
    } else {
      deferred.reject(error);
    }
    throw error;
  } finally {
    window.clearTimeout(timer);
    if (timedOut) refresh();
    state.busy = false;
  }
}

async function pump() {
  if (running) return;
  running = true;
  while (queue.length) {
    const job = queue.shift();
    if (job.controller.signal.aborted) {
      job.reject(new DOMException('Superseded', 'AbortError'));
      continue;
    }
    try {
      job.resolve(await execute(job));
    } catch (error) {
      job.reject(error);
    }
  }
  running = false;
}

function enqueue(kind, body, opts = {}) {
  const controller = new AbortController();
  opts.signal?.addEventListener('abort', () => controller.abort(), { once: true });
  if (opts.key) {
    for (const queued of queue) {
      if (queued.opts.key === opts.key) queued.controller.abort();
    }
  }
  return new Promise((resolve, reject) => {
    queue.push({ kind, body, opts, controller, resolve, reject });
    pump();
  });
}

/**
 * Adds one or more variants.
 * @param {{id:number|string, quantity?:number, properties?:object, selling_plan?:number}|Array} items
 * @param {CartOptions} [opts]
 * @returns {Promise<object>} full Ajax cart
 */
const add = (items, opts = {}) => {
  const list = (Array.isArray(items) ? items : [items]).map((item) => ({
    ...item,
    id: Number(item.id),
    quantity: Number(item.quantity || 1),
  }));
  return enqueue('add', { items: list }, opts);
};

/**
 * Changes one line. Pass `line` (line item key, preferred) or `id`. Same-line changes coalesce:
 * the default `key` is the line, so only the last queued quantity is sent.
 * @param {{line?:string, id?:string|number, quantity:number, properties?:object}} change
 * @param {CartOptions} [opts]
 */
const change = (lineChange, opts = {}) => {
  const body = { quantity: Number(lineChange.quantity) };
  body.id = String(lineChange.line ?? lineChange.id);
  if (lineChange.properties) body.properties = lineChange.properties;
  return enqueue('change', body, { key: `line:${body.id}`, ...opts });
};

/**
 * /cart/update.js — quantities by key/variant (`updates`), `note`, `attributes`, `discount`.
 * @param {{updates?:object|Array, note?:string, attributes?:object, discount?:string}} body
 * @param {CartOptions} [opts]
 */
const update = (body, opts = {}) => enqueue('update', body, opts);

/**
 * @typedef {object} CartOptions
 * @property {string} [source]    who made the change ('card' | 'pdp' | 'drawer' | 'cart-page' | 'recommendations' …)
 * @property {string} [sourceId]  DOM id of the emitting component (for uncertain matching)
 * @property {Element} [trigger]  element to return focus to (drawer reads event.trigger)
 * @property {EventTarget} [target] where to dispatch shopify:cart:lines-update (default document)
 * @property {boolean} [openCart] add only: false keeps the drawer closed
 * @property {string} [key]       coalescing key for queued mutations
 * @property {AbortSignal} [signal] drops the job if aborted before it starts
 */

export const cart = {
  get,
  refresh,
  add,
  change,
  update,
  /** Last known cart (may be null before the first read). */
  get current() {
    return state.cart;
  },
  get busy() {
    return state.busy || queue.length > 0;
  },
  get uncertain() {
    return state.uncertain;
  },
};

// Keep counts honest after bfcache restores and when the tab comes back.
window.addEventListener('pageshow', (event) => {
  if (event.persisted) refresh();
});
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && state.cart && !cart.busy) refresh();
});

export default cart;

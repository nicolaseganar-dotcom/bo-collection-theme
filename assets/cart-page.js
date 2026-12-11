/**
 * @bo/cart-page — OWNER: agent 4. Enhances templates/cart.liquid.
 *
 *  - Quantity −/+ , typed quantities and ELIMINAR go through the @bo/cart queue
 *    (`cart.change({ id: key })`, coalesced per line key: rapid taps send only the last value).
 *  - After any cart change — ours or another surface's (drawer, quick add) — the whole
 *    `cart-page` fragment is re-rendered from /cart, so Liquid stays the single source of truth
 *    for prices, discounts, preorder notices and the delivery estimate.
 *  - Discount codes: `cart.update({ discount })` keeps codes already applied; an unknown code is
 *    reported inline (Shopify accepts any string and simply does not apply it).
 *  - Order note: saved on change through `cart.update({ note })`.
 *  - Optimistic count/quantity feedback; on a definite error the line shows the message and the
 *    fragment is refreshed to the real state. The checkout button waits while a change is busy.
 */
import { config, route, reducedMotion } from '@bo/config';
import { cart, CartError } from '@bo/cart';
import { fragments } from '@bo/fragments';

const strings = () => config.strings || {};

export function init(root, { signal }) {
  const cartUrl = root.dataset.cartUrl || route('cart');
  let pending = 0;
  let refreshTimer = 0;
  let refreshing = null;
  const inputTimers = new Map();

  const status = (text) => {
    const node = root.querySelector('[data-bo-cart-status]');
    if (node) node.textContent = text || '';
  };
  const busy = (value) => {
    pending = Math.max(0, pending + (value ? 1 : -1));
    if (pending) root.setAttribute('aria-busy', 'true');
    else root.removeAttribute('aria-busy');
  };

  const refresh = () => {
    window.clearTimeout(refreshTimer);
    return new Promise((resolve) => {
      refreshTimer = window.setTimeout(async () => {
        if (signal.aborted) return resolve(null);
        try {
          refreshing = fragments.fetch(cartUrl, { key: 'cart-page', signal });
          const doc = await refreshing;
          if (signal.aborted) return resolve(null);
          fragments.apply(doc, 'cart-page');
          syncDelivery();
          resolve(doc);
        } catch (error) {
          if (error?.name !== 'AbortError') status(strings().cart_update_error || '');
          resolve(null);
        } finally {
          refreshing = null;
        }
      }, 60);
    });
  };

  // The delivery estimate is morph-skipped (it keeps its own chosen region): feed it the totals.
  const syncDelivery = (data = cart.current) => {
    const element = root.querySelector('[data-bo-delivery-slot] [data-delivery-context="cart"], [data-bo-delivery-slot] bo-delivery-region');
    if (!element || !data) return;
    if (Number.isSafeInteger(data.total_price)) element.dataset.deliveryCartTotal = String(data.total_price);
    if (typeof data.currency === 'string' && /^[A-Z]{3}$/.test(data.currency)) element.dataset.deliveryCartCurrency = data.currency;
  };

  const lineOf = (element) => element.closest('[data-bo-key]');
  const lineError = (line, message) => {
    const node = line?.querySelector('[data-bo-line-error]');
    if (!node) return;
    node.textContent = message || '';
    node.hidden = !message;
  };

  async function setQuantity(line, quantity) {
    const key = line.dataset.boKey;
    const max = line.dataset.max ? Number(line.dataset.max) : Infinity;
    const next = Math.max(0, Math.min(Number.isFinite(quantity) ? Math.round(quantity) : 0, max));
    const input = line.querySelector('[data-bo-qty-input]');
    if (input) input.value = String(next);
    lineError(line, '');
    line.setAttribute('aria-busy', 'true');
    busy(true);
    status(strings().cart_updating || '');
    try {
      await cart.change({ id: key, quantity: next }, { source: 'cart-page', sourceId: key, key: `cart-page:${key}`, signal });
      status('');
    } catch (error) {
      if (error?.name === 'AbortError') return;
      lineError(line, error instanceof CartError && error.definite ? error.message : strings().cart_update_error || error.message);
      cart.refresh();
    } finally {
      busy(false);
      line.removeAttribute('aria-busy');
      // eme:cart:updated triggers the refresh on success; refresh anyway to restore values on errors.
      if (!pending) refresh();
    }
  }

  root.addEventListener(
    'click',
    (event) => {
      const qty = event.target.closest('[data-bo-qty]');
      const remove = event.target.closest('[data-bo-remove]');
      const removeCode = event.target.closest('[data-bo-discount-remove]');
      const viewSummary = event.target.closest('[data-bo-view-summary]');
      if (qty || remove) {
        event.preventDefault();
        const line = lineOf(qty || remove);
        if (!line || qty?.getAttribute('aria-disabled') === 'true') return;
        if (remove) return setQuantity(line, 0);
        const input = line.querySelector('[data-bo-qty-input]');
        const step = Number(line.dataset.step) || 1;
        const current = Number(input?.value ?? line.dataset.quantity) || 0;
        return setQuantity(line, current + Number(qty.dataset.boQty) * step);
      }
      if (removeCode) {
        event.preventDefault();
        return applyDiscount(removeCode.dataset.boDiscountRemove, true);
      }
      if (viewSummary) {
        event.preventDefault();
        const summary = root.querySelector('#BoCartSummary');
        summary?.scrollIntoView({ behavior: reducedMotion() ? 'auto' : 'smooth', block: 'start' });
        summary?.focus({ preventScroll: true });
      }
    },
    { signal }
  );

  // Typed quantities: commit after a pause, on change, or on Enter (never submit to checkout).
  const commitInput = (input) => {
    window.clearTimeout(inputTimers.get(input.id));
    inputTimers.delete(input.id);
    const line = lineOf(input);
    if (!line || input.value === '' || Number(input.value) === Number(line.dataset.quantity)) return;
    setQuantity(line, Number(input.value));
  };
  root.addEventListener(
    'input',
    (event) => {
      const input = event.target.closest('[data-bo-qty-input]');
      if (!input) return;
      window.clearTimeout(inputTimers.get(input.id));
      inputTimers.set(input.id, window.setTimeout(() => commitInput(input), 700));
    },
    { signal }
  );
  root.addEventListener(
    'change',
    (event) => {
      const input = event.target.closest('[data-bo-qty-input]');
      if (input) commitInput(input);
      const note = event.target.closest('[data-bo-cart-note]');
      if (note) {
        busy(true);
        cart
          .update({ note: note.value }, { source: 'cart-page', key: 'cart-page:note', signal })
          .catch(() => status(strings().cart_update_error || ''))
          .finally(() => busy(false));
      }
    },
    { signal }
  );
  root.addEventListener(
    'keydown',
    (event) => {
      const input = event.target.closest?.('[data-bo-qty-input]');
      if (input && event.key === 'Enter') {
        event.preventDefault();
        commitInput(input);
      }
    },
    { signal }
  );

  async function applyDiscount(code, removing = false) {
    const value = String(code || '').trim();
    if (!value) return;
    const errorNode = root.querySelector('[data-bo-discount-error]');
    if (errorNode) errorNode.hidden = true;
    const current = (root.dataset.discountCodes || '').split(',').map((x) => x.trim()).filter(Boolean);
    const lower = value.toLowerCase();
    const codes = removing ? current.filter((x) => x.toLowerCase() !== lower) : [...new Set([...current, value])];
    busy(true);
    try {
      await cart.update({ discount: codes.join(',') }, { source: 'cart-page', key: 'cart-page:discount', signal });
      const doc = await refresh();
      if (!removing && doc) {
        const applied = (root.dataset.discountCodes || '').toLowerCase().split(',');
        if (!applied.includes(lower)) {
          const node = root.querySelector('[data-bo-discount-error]');
          if (node) {
            node.textContent = root.dataset.discountInvalid || '';
            node.hidden = false;
          }
        } else {
          const field = root.querySelector('#BoCartDiscountCode');
          if (field) field.value = '';
        }
      }
    } catch (error) {
      if (error?.name !== 'AbortError') status(error?.message || strings().cart_update_error || '');
    } finally {
      busy(false);
    }
  }
  root.addEventListener(
    'submit',
    (event) => {
      const form = event.target.closest('[data-bo-discount-form]');
      if (!form) {
        // #BoCartForm sits inside root (buttons use form=): checkout waits for in-flight changes.
        if (pending && event.submitter?.name === 'checkout') {
          event.preventDefault();
          const submitter = event.submitter;
          const wait = window.setInterval(() => {
            if (pending || signal.aborted) return;
            window.clearInterval(wait);
            submitter.form?.requestSubmit(submitter);
          }, 100);
        }
        return;
      }
      event.preventDefault();
      applyDiscount(new FormData(form).get('discount'));
    },
    { signal, capture: true }
  );
  // Any successful cart change anywhere on the page (drawer, quick add, other tab via refresh).
  document.addEventListener(
    'eme:cart:updated',
    (event) => {
      syncDelivery(event.detail?.cart);
      if (!pending) refresh();
    },
    { signal }
  );
  document.addEventListener(
    'visibilitychange',
    () => {
      if (document.visibilityState === 'visible') cart.refresh();
    },
    { signal }
  );
  window.addEventListener(
    'pageshow',
    (event) => {
      if (event.persisted) cart.refresh();
    },
    { signal }
  );

  signal.addEventListener('abort', () => {
    window.clearTimeout(refreshTimer);
    inputTimers.forEach((timer) => window.clearTimeout(timer));
  });
}

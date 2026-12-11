/**
 * @bo/product-recommendations — "También te puede gustar" under the PDP
 * (blocks/product-recommendations.liquid, owner agent 3).
 *
 * The platform's recommendations HTML endpoint needs a section id, so this reads the JSON
 * endpoint (intent=related, same algorithm as the Horizon section) and renders every card from
 * the product's `?view=card` fragment, which uses the shared product card (quick add, wishlist,
 * badges). Cards are fetched in parallel and inserted in recommendation order; failures skip
 * a card. The block hides itself when nothing comes back.
 */
import { route } from '@bo/config';
import { scan } from '@bo/loader';
import { emit } from '@bo/events';

const TIMEOUT_MS = 10000;

const withTimeout = (signal) => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  signal?.addEventListener('abort', () => controller.abort(), { once: true });
  controller.signal.addEventListener('abort', () => clearTimeout(timer), { once: true });
  return controller.signal;
};

async function fetchRelated(productId, limit, signal) {
  const url = new URL(`${route('product_recommendations')}.json`, location.origin);
  url.searchParams.set('product_id', productId);
  url.searchParams.set('limit', String(limit));
  url.searchParams.set('intent', 'related');
  const response = await fetch(url, { headers: { Accept: 'application/json' }, credentials: 'same-origin', signal });
  if (!response.ok) throw new Error(`recommendations ${response.status}`);
  const data = await response.json();
  return Array.isArray(data?.products) ? data.products : [];
}

async function fetchCard(product, signal) {
  const url = new URL(product.url || `/products/${product.handle}`, location.origin);
  url.search = '';
  url.searchParams.set('view', 'card');
  const response = await fetch(url, { credentials: 'same-origin', signal });
  if (!response.ok) return null;
  const doc = new DOMParser().parseFromString(await response.text(), 'text/html');
  const item = doc.querySelector('[data-bo-fragment="pdp-card"] > li');
  return item ? document.importNode(item, true) : null;
}

export async function init(root, { signal } = {}) {
  const grid = root.querySelector('[data-rec-grid]');
  const productId = root.dataset.productId;
  const limit = Math.min(10, Math.max(1, Number(root.dataset.limit) || 8));
  if (!grid || !/^\d+$/.test(productId || '')) return;
  const requestSignal = withTimeout(signal);
  let shown = false;
  try {
    const related = (await fetchRelated(productId, limit, requestSignal))
      .filter((product) => product && String(product.id) !== productId && product.available !== false && product.handle)
      .slice(0, limit);
    if (!related.length || signal?.aborted) return;
    const cards = await Promise.all(related.map((product) => fetchCard(product, requestSignal).catch(() => null)));
    if (signal?.aborted) return;
    const items = cards.filter(Boolean);
    if (!items.length) return;
    grid.replaceChildren(...items);
    shown = true;
    scan(grid);
    emit('bo:cards:added', { root: grid });
  } catch (error) {
    if (error?.name !== 'AbortError') console.warn('[bo-pdp] recommendations failed', error);
  } finally {
    root.removeAttribute('aria-busy');
    if (!shown && !signal?.aborted) root.hidden = true;
  }
}

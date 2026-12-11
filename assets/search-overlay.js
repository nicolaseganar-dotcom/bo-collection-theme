/**
 * @bo/search-overlay — full-screen search (snippets/header-search-overlay.liquid).
 * Loaded on the first interaction with the overlay or by @bo/header (`open`, `toggle`).
 *
 * Predictive results from `search/suggest.json` (products, collections, queries): 220 ms
 * debounce, 2+ characters, 30 s cache of 15 queries, abort on new input, 8 s timeout, skeleton
 * cards while loading. Ghost autocompletion from the first matching query (Tab / → accepts).
 * Without results it falls back to the server-rendered default state. The form submits to the
 * search page (type=product, prefix search) so Enter always works.
 */
import { dialog } from '@bo/dialog';
import { config } from '@bo/config';
import { syncToggles } from '@bo/wishlist-drawer';

const DEBOUNCE_MS = 220;
const MIN_CHARS = 2;
const CACHE_MS = 30000;
const CACHE_SIZE = 15;
const TIMEOUT_MS = 8000;

let el = null;
let overlay = null;
let input = null;
let strings = {};
let cssReady = Promise.resolve();
let timer = 0;
let controller = null;
let lastQuery = '';
let ghostSuggestion = '';
const cache = new Map();

const $ = (selector) => el.querySelector(selector);
const escapeHtml = (value) =>
  String(value ?? '').replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
const fill = (template, values) => String(template || '').replace(/\[(\w+)\]/g, (_, key) => values[key] ?? '');

const currency = config.currency || 'CLP';
const money = new Intl.NumberFormat(config.locale === 'en' ? 'en-US' : 'es-CL', {
  style: 'currency',
  currency,
  maximumFractionDigits: currency === 'CLP' ? 0 : 2,
});
const formatMoney = (amount) => money.format(Number(amount) || 0);

function loadCss(href) {
  if (!href || document.querySelector(`link[data-bo-css="${href}"]`)) return Promise.resolve();
  return new Promise((resolve) => {
    const link = Object.assign(document.createElement('link'), { rel: 'stylesheet', href });
    link.dataset.boCss = href;
    link.onload = link.onerror = () => resolve();
    document.head.append(link);
  });
}

/* ---------------- Rendering ---------------- */

const BOOKMARK =
  '<svg class="bo-icon bo-icon--bookmark" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M6.5 3.75h11v16.5L12 16.4l-5.5 3.85V3.75Z"/></svg>';

function card(product) {
  const price = Number(product.price) || 0;
  const compare = Number(product.compare_at_price_max) || 0;
  const onSale = compare > price;
  const percent = onSale ? Math.round(((compare - price) / compare) * 100) : 0;
  const badge = product.available === false ? strings.sold_out : percent > 0 ? fill(strings.discount, { percent }) : '';
  const image = product.featured_image?.url || product.image || '';
  const src = image ? `${image}${image.includes('?') ? '&' : '?'}width=448` : '';
  const priceHtml = onSale
    ? `<span class="bo-price bo-price--sale bo-search-card__price"><bdi class="bo-price__current">${escapeHtml(formatMoney(price))}</bdi><s class="bo-price__compare"><bdi>${escapeHtml(formatMoney(compare))}</bdi></s></span>`
    : `<bdi class="bo-price bo-search-card__price">${escapeHtml(formatMoney(price))}</bdi>`;
  return `<article class="bo-search-card" data-bo-key="product-${escapeHtml(product.id)}">
    <a class="bo-search-card__media" href="${escapeHtml(product.url)}" tabindex="-1" aria-hidden="true">${
      src ? `<img src="${escapeHtml(src)}" alt="" loading="lazy" width="448" height="448">` : ''
    }${badge ? `<span class="bo-search-card__badge">${escapeHtml(badge)}</span>` : ''}</a>
    <button type="button" class="bo-search-card__save" aria-pressed="false" aria-label="${escapeHtml(fill(strings.save, { title: product.title }))}"
      data-bo-wishlist-toggle data-handle="${escapeHtml(product.handle)}" data-title="${escapeHtml(product.title)}"
      data-url="${escapeHtml(product.url)}" data-image="${escapeHtml(image ? `${image}${image.includes('?') ? '&' : '?'}width=400` : '')}"
      data-price="${escapeHtml(formatMoney(price))}">${BOOKMARK}</button>
    <a class="bo-search-card__meta" href="${escapeHtml(product.url)}"><span class="bo-search-card__title">${escapeHtml(product.title)}</span>${priceHtml}</a>
  </article>`;
}

const highlight = (text, query) => {
  const value = String(text || '');
  if (value.toLowerCase().startsWith(query.toLowerCase())) {
    return `<b>${escapeHtml(value.slice(0, query.length))}</b>${escapeHtml(value.slice(query.length))}`;
  }
  return escapeHtml(value);
};

function searchUrl(query) {
  const url = new URL(el.dataset.searchUrl || '/search', window.location.origin);
  url.searchParams.set('q', query);
  url.searchParams.set('type', 'product');
  url.searchParams.set('options[prefix]', 'last');
  return `${url.pathname}${url.search}`;
}

function showDefault() {
  const heading = $('[data-search-heading]');
  const viewAll = $('[data-search-view-all]');
  heading.textContent = heading.dataset.default;
  viewAll.href = viewAll.dataset.default;
  $('[data-search-links]').hidden = true;
  $('[data-search-default-links]').hidden = false;
  $('[data-search-empty]').hidden = true;
  const rail = $('[data-search-rail]');
  if (rail.dataset.defaultHtml !== undefined) rail.innerHTML = rail.dataset.defaultHtml;
  rail.hidden = false;
  rail.removeAttribute('aria-busy');
  input.setAttribute('aria-expanded', 'false');
  syncToggles(el);
}

function showSkeleton() {
  const rail = $('[data-search-rail]');
  rail.setAttribute('aria-busy', 'true');
  rail.hidden = false;
  $('[data-search-empty]').hidden = true;
  rail.innerHTML = '<div class="bo-search-card bo-search-card--skeleton" aria-hidden="true"><span></span><i></i></div>'.repeat(4);
  $('[data-search-status]').textContent = strings.loading || '';
}

function showResults(query, data) {
  const products = (data.products || []).slice(0, 8);
  const collections = (data.collections || []).slice(0, 4);
  const queries = (data.queries || []).slice(0, 6);
  const rail = $('[data-search-rail]');
  const empty = $('[data-search-empty]');
  const links = $('[data-search-links]');

  $('[data-search-heading]').textContent = strings.results || '';
  $('[data-search-view-all]').href = searchUrl(query);
  rail.removeAttribute('aria-busy');
  rail.innerHTML = products.map(card).join('');
  rail.hidden = products.length === 0;
  rail.scrollLeft = 0;
  empty.hidden = products.length > 0;
  empty.textContent = products.length ? '' : fill(strings.empty, { terms: query });

  if (collections.length || queries.length) {
    links.innerHTML =
      (collections.length
        ? `<nav class="bo-search__primary-links">${collections.map((c) => `<a href="${escapeHtml(c.url)}">${highlight(c.title, query)}</a>`).join('')}</nav>`
        : '') +
      (queries.length
        ? `<nav class="bo-search__secondary-links">${queries.map((q) => `<a href="${escapeHtml(searchUrl(q.text))}">${highlight(q.text, query)}</a>`).join('')}</nav>`
        : '');
    links.hidden = false;
    $('[data-search-default-links]').hidden = true;
  } else {
    links.hidden = true;
    $('[data-search-default-links]').hidden = false;
  }

  const productCount = fill(products.length === 1 ? strings.products_one : strings.products_other, { count: products.length });
  const collectionCount = fill(collections.length === 1 ? strings.collections_one : strings.collections_other, { count: collections.length });
  $('[data-search-status]').textContent = products.length || collections.length ? fill(strings.summary, { products: productCount, collections: collectionCount }) : empty.textContent;
  input.setAttribute('aria-expanded', 'true');

  // Ghost completion: first query that extends what was typed.
  const typed = input.value;
  const match = queries.map((q) => q.text).find((text) => text.toLowerCase().startsWith(typed.toLowerCase()) && text.length > typed.length);
  setGhost(match || '');
  syncToggles(el);
}

function setGhost(suggestion) {
  ghostSuggestion = suggestion;
  const typed = input.value;
  $('[data-ghost-typed]').textContent = suggestion ? typed : '';
  $('[data-ghost-rest]').textContent = suggestion ? suggestion.slice(typed.length) : '';
}

/* ---------------- Fetching ---------------- */

async function suggest(query) {
  const key = query.toLowerCase();
  const hit = cache.get(key);
  if (hit && Date.now() - hit.time < CACHE_MS) return hit.data;
  controller?.abort();
  controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), TIMEOUT_MS);
  const url = new URL(`${el.dataset.suggestUrl || '/search/suggest'}.json`, window.location.origin);
  url.searchParams.set('q', query);
  url.searchParams.set('resources[type]', 'product,collection,query');
  url.searchParams.set('resources[limit]', '8');
  url.searchParams.set('resources[limit_scope]', 'each');
  url.searchParams.set('resources[options][unavailable_products]', 'last');
  try {
    const response = await fetch(url, { signal: controller.signal, headers: { Accept: 'application/json' } });
    if (!response.ok) throw new Error(String(response.status));
    const json = await response.json();
    const data = json?.resources?.results || {};
    cache.set(key, { data, time: Date.now() });
    if (cache.size > CACHE_SIZE) cache.delete(cache.keys().next().value);
    return data;
  } finally {
    window.clearTimeout(timeout);
  }
}

function onInput() {
  const query = input.value.trim();
  $('[data-search-clear]').hidden = input.value.length === 0;
  window.clearTimeout(timer);
  if (query.length < MIN_CHARS) {
    controller?.abort();
    lastQuery = '';
    setGhost('');
    showDefault();
    return;
  }
  if (ghostSuggestion && !ghostSuggestion.toLowerCase().startsWith(input.value.toLowerCase())) setGhost('');
  else if (ghostSuggestion) setGhost(ghostSuggestion);
  timer = window.setTimeout(async () => {
    if (query === lastQuery) return;
    lastQuery = query;
    const cached = cache.get(query.toLowerCase());
    if (!cached) showSkeleton();
    try {
      const data = await suggest(query);
      if (input.value.trim() === query) showResults(query, data);
    } catch (error) {
      if (input.value.trim() !== query) return;
      lastQuery = '';
      const rail = $('[data-search-rail]');
      rail.removeAttribute('aria-busy');
      rail.innerHTML = '';
      rail.hidden = true;
      const empty = $('[data-search-empty]');
      empty.hidden = false;
      empty.textContent = strings.unavailable || '';
      $('[data-search-view-all]').href = searchUrl(query);
    }
  }, DEBOUNCE_MS);
}

function acceptGhost() {
  if (!ghostSuggestion) return false;
  input.value = ghostSuggestion;
  setGhost('');
  onInput();
  return true;
}

/* ---------------- Setup / API ---------------- */

function setup() {
  if (el) return true;
  el = document.getElementById('SearchOverlay');
  if (!el) return false;
  cssReady = loadCss(el.dataset.css);
  try {
    strings = JSON.parse(el.querySelector('[data-search-strings]')?.textContent || '{}');
  } catch {
    strings = {};
  }
  input = el.querySelector('#SearchOverlayInput');
  const rail = $('[data-search-rail]');
  rail.dataset.defaultHtml = rail.innerHTML;
  overlay = dialog(el);

  input.addEventListener('input', onInput);
  input.addEventListener('keydown', (event) => {
    const atEnd = input.selectionStart === input.value.length;
    if ((event.key === 'Tab' && !event.shiftKey) || (event.key === 'ArrowRight' && atEnd)) {
      if (acceptGhost()) event.preventDefault();
    }
  });
  $('[data-search-clear]').addEventListener('click', () => {
    input.value = '';
    onInput();
    input.focus();
  });
  el.querySelector('form').addEventListener('submit', (event) => {
    if (!input.value.trim()) {
      event.preventDefault();
      input.focus();
    }
  });
  import('@bo/header').then(({ dragScroll }) => dragScroll?.(rail)).catch(() => {});
  syncToggles(el);
  return true;
}

export function init() {
  setup();
}

export async function open(trigger, { query } = {}) {
  if (!setup()) return;
  await cssReady;
  if (typeof query === 'string' && query) {
    input.value = query;
    onInput();
  }
  await overlay.open(trigger);
  input.focus();
  input.select();
}

export function close() {
  return overlay?.close('api');
}

export function toggle(trigger) {
  if (overlay?.isOpen) return close();
  return open(trigger);
}

export default { init, open, close, toggle };

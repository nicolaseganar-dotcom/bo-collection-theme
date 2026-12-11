/**
 * @bo/fragments — server-rendered fragment refresh without sections or {% partial %}.
 *
 * Contract (docs/ARCHITECTURE.md §Fragments):
 *  - A fragment is an alternate Liquid template with `{% layout none %}` requested with `?view=`:
 *      /cart?view=drawer · /collections/<handle>?view=grid · /products/<handle>?view=quick ·
 *      /search?view=results
 *  - Its root element (and the live region it replaces) carry `data-bo-fragment="<name>"`.
 *    Optional children with `data-bo-fragment="<name>"` can be addressed individually.
 *  - Build URLs from the current URL or `routes.*` (passed through data attributes) so locale
 *    and market routing are preserved. The current `preview_theme_id` is forwarded automatically
 *    on unpublished themes.
 *
 *   import { fragments } from '@bo/fragments';
 *   await fragments.refresh('cart-drawer', { url: '/cart', view: 'drawer' });
 *   const doc = await fragments.fetch('/collections/hombre?page=2', { view: 'grid', key: 'listing' });
 *   fragments.apply(doc, 'listing-grid', { mode: 'append' });
 *
 * Concurrency: one in-flight request per `key` (default: fragment name); a new request aborts the
 * previous one. `apply` keeps window scroll, inner scroll positions (`data-bo-keep-scroll`) and
 * focus (by id, name or `data-bo-key`), and preserves values of controls the user is editing.
 * After applying it dispatches `bo:fragment:updated` { name, element, url } and rescans
 * `data-bo-module` elements through @bo/loader.
 */
import { EVENTS, emit } from '@bo/events';

const controllers = new Map();

/** Adds `view` (and preview_theme_id on unpublished themes) to a URL. */
export function fragmentUrl(url, view) {
  const target = new URL(url || window.location.href, window.location.origin);
  if (view) target.searchParams.set('view', view);
  const theme = window.Shopify?.theme;
  if (theme && theme.role !== 'main' && theme.id && !target.searchParams.has('preview_theme_id')) {
    target.searchParams.set('preview_theme_id', String(theme.id));
  }
  return target.toString();
}

/**
 * Fetches a fragment and returns the parsed Document.
 * @param {string} url
 * @param {{ view?: string, key?: string, signal?: AbortSignal, init?: RequestInit }} [options]
 */
async function fetchFragment(url, { view, key, signal, init } = {}) {
  const requestKey = key || `${url}|${view}`;
  controllers.get(requestKey)?.abort();
  const controller = new AbortController();
  controllers.set(requestKey, controller);
  signal?.addEventListener('abort', () => controller.abort(), { once: true });
  try {
    const response = await fetch(fragmentUrl(url, view), {
      credentials: 'same-origin',
      headers: { Accept: 'text/html' },
      ...init,
      signal: controller.signal,
    });
    if (!response.ok) throw new Error(`Fragment ${view || ''} ${response.status}`);
    const html = await response.text();
    const doc = new DOMParser().parseFromString(html, 'text/html');
    doc.boUrl = response.url;
    return doc;
  } finally {
    if (controllers.get(requestKey) === controller) controllers.delete(requestKey);
  }
}

/* ---------------- Morph ---------------- */

const keyOf = (node) =>
  node.nodeType === Node.ELEMENT_NODE
    ? node.id || node.getAttribute('data-bo-key') || (node.matches('input, select, textarea') && node.name ? `${node.tagName}:${node.name}:${node.value}` : '')
    : '';

const isEditing = (el) => el === document.activeElement && el.matches('input, textarea, select');

function morphAttributes(from, to) {
  for (const { name } of [...from.attributes]) {
    if (!to.hasAttribute(name)) from.removeAttribute(name);
  }
  for (const { name, value } of [...to.attributes]) {
    if (from.getAttribute(name) !== value) from.setAttribute(name, value);
  }
  // Form state lives in properties.
  if (from.matches('input, textarea, select') && !isEditing(from)) {
    if ('value' in to && from.value !== to.value && !to.hasAttribute('data-bo-keep-value')) from.value = to.getAttribute('value') ?? to.value;
    if ('checked' in to) from.checked = to.hasAttribute('checked');
  }
}

function sameNode(a, b) {
  if (a.nodeType !== b.nodeType) return false;
  if (a.nodeType !== Node.ELEMENT_NODE) return true;
  if (a.tagName !== b.tagName) return false;
  const ka = keyOf(a);
  const kb = keyOf(b);
  return !ka || !kb || ka === kb;
}

/** Morphs `from` children into `to` children, reusing nodes by key and position. */
export function morph(from, to) {
  if (from.nodeType === Node.ELEMENT_NODE) {
    if (from.hasAttribute('data-bo-morph-skip')) return;
    morphAttributes(from, to);
    if (from.tagName === 'TEMPLATE') {
      from.innerHTML = to.innerHTML;
      return;
    }
  } else if (from.nodeValue !== to.nodeValue) {
    from.nodeValue = to.nodeValue;
    return;
  }

  const keyed = new Map();
  for (const child of from.childNodes) {
    const key = keyOf(child);
    if (key) keyed.set(key, child);
  }

  let cursor = from.firstChild;
  for (const next of [...to.childNodes]) {
    const key = keyOf(next);
    let match = key ? keyed.get(key) : null;
    if (match && match !== cursor) {
      from.insertBefore(match, cursor);
    } else if (!match && cursor && sameNode(cursor, next) && !(keyOf(cursor) && keyOf(cursor) !== key)) {
      match = cursor;
    }
    if (match) {
      if (key) keyed.delete(key);
      morph(match, next);
      cursor = match.nextSibling;
    } else {
      from.insertBefore(document.importNode(next, true), cursor);
    }
  }
  while (cursor) {
    const next = cursor.nextSibling;
    cursor.remove();
    cursor = next;
  }
}

/* ---------------- Apply ---------------- */

const focusSelector = (el) => {
  if (!el || el === document.body) return null;
  if (el.id) return `#${CSS.escape(el.id)}`;
  const key = el.getAttribute('data-bo-key');
  if (key) return `[data-bo-key="${CSS.escape(key)}"]`;
  if (el.name) return `${el.tagName.toLowerCase()}[name="${CSS.escape(el.name)}"]`;
  return null;
};

/**
 * Applies a fetched fragment to the live region(s).
 * @param {Document} doc        result of fetch()
 * @param {string} name         value of data-bo-fragment
 * @param {{ mode?: 'morph'|'replace'|'append', target?: Element }} [options]
 *        'append' moves the new region's children to the end of the live region (infinite scroll).
 * @returns {Element|null} the live region
 */
function apply(doc, name, { mode = 'morph', target } = {}) {
  const selector = `[data-bo-fragment="${CSS.escape(name)}"]`;
  const live = target || document.querySelector(selector);
  const incoming = doc.querySelector(selector);
  if (!live || !incoming) return null;

  const windowY = window.scrollY;
  const kept = [...live.querySelectorAll('[data-bo-keep-scroll]'), live].map((el) => [focusSelector(el) || el, el.scrollTop, el.scrollLeft]);
  const active = live.contains(document.activeElement) ? document.activeElement : null;
  const activeSelector = focusSelector(active);
  const selection = active && 'selectionStart' in active ? [active.selectionStart, active.selectionEnd] : null;

  if (mode === 'append') {
    const fragment = document.createDocumentFragment();
    for (const child of [...incoming.childNodes]) fragment.append(document.importNode(child, true));
    live.append(fragment);
  } else if (mode === 'replace') {
    live.replaceChildren(...[...incoming.childNodes].map((child) => document.importNode(child, true)));
    for (const { name: attr, value } of [...incoming.attributes]) live.setAttribute(attr, value);
  } else {
    morph(live, incoming);
  }

  // Restore focus, inner scroll and window scroll.
  if (active && !live.contains(document.activeElement)) {
    const replacement = activeSelector ? live.querySelector(activeSelector) : null;
    (replacement || live).focus?.({ preventScroll: true });
    if (replacement && selection && 'setSelectionRange' in replacement) {
      try {
        replacement.setSelectionRange(...selection);
      } catch {
        /* not a text control */
      }
    }
  }
  for (const [ref, top, left] of kept) {
    const el = typeof ref === 'string' ? live.querySelector(ref) || (live.matches(ref) ? live : null) : ref.isConnected ? ref : null;
    if (el) {
      el.scrollTop = top;
      el.scrollLeft = left;
    }
  }
  if (mode !== 'append' && Math.abs(window.scrollY - windowY) > 1) window.scrollTo({ top: windowY, behavior: 'instant' });

  emit(EVENTS.fragmentUpdated, { name, element: live, url: doc.boUrl || '' }, { target: live });
  import('@bo/loader').then(({ scan }) => scan(live)).catch(() => {});
  return live;
}

/**
 * Fetch + apply with aria-busy on the live region.
 * @param {string|string[]} names  fragment name(s) present in the response
 * @param {{ url?: string, view: string, key?: string, mode?: string, signal?: AbortSignal }} options
 */
async function refresh(names, { url = window.location.href, view, key, mode = 'morph', signal } = {}) {
  const list = Array.isArray(names) ? names : [names];
  const regions = list.map((name) => document.querySelector(`[data-bo-fragment="${CSS.escape(name)}"]`)).filter(Boolean);
  regions.forEach((region) => region.setAttribute('aria-busy', 'true'));
  try {
    const doc = await fetchFragment(url, { view, key: key || list.join('|'), signal });
    return list.map((name) => apply(doc, name, { mode }));
  } finally {
    regions.forEach((region) => region.removeAttribute('aria-busy'));
  }
}

export const fragments = { fetch: fetchFragment, apply, refresh, morph, url: fragmentUrl };
export default fragments;

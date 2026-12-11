/**
 * @bo/config — reads the JSON emitted by layout/theme.liquid in
 * <script type="application/json" id="bo-config"> once and exposes it.
 *
 * Shape: { routes: { root, cart, cart_add, cart_change, cart_update, search, predictive_search,
 *          all_products }, locale, country, currency, theme: { id, role }, designMode,
 *          settings: { autoOpenCart, expressRm, freeShippingRm, xmas: { enabled, rm, regiones } },
 *          strings: { key: text } }
 */
const read = () => {
  try {
    return JSON.parse(document.getElementById('bo-config')?.textContent || '{}');
  } catch {
    return {};
  }
};

export const config = read();

const root = config.routes?.root || window.Shopify?.routes?.root || '/';

/** Storefront route helper. `route('cart_add')` → '/cart/add' (locale-aware). */
export const route = (name) => config.routes?.[name] ?? `${root.endsWith('/') ? root : `${root}/`}${name}`;

/** Translated UI string rendered by Liquid (`| t`). Returns the key when missing. */
export const t = (key, vars = {}) =>
  String(config.strings?.[key] ?? key).replace(/{{\s*(\w+)\s*}}/g, (_, name) => vars[name] ?? '');

/** True when the user asked the OS for less motion. */
export const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

# BO Skeleton — Architecture and contracts

Theme for BO COLLECTION ® (bamboochile.myshopify.com, CLP, Spanish first) built on the
block-first Shopify Skeleton (Oct 2026). It reproduces the look and behaviour of the customized
Horizon theme (`../bo-collection-theme`, an emestudios.com look-alike). Read `AGENTS.md` (Skeleton
dialect) first, then this file. The parity checklist is §8 of
`../bo-collection-theme/docs/SKELETON-MIGRATION.md`; design tokens are in
`../bo-collection-theme/DESIGN.md`; old module behaviour in `../bo-collection-theme/docs/AGENTS-BO.md`.

Draft theme: **BO Skeleton · borrador**, id `191546097891`. Push only there:
`shopify theme push --store bamboochile.myshopify.com --theme 191546097891 --nodelete --only <file>`.
Preview: `https://bamboochile.myshopify.com/?preview_theme_id=191546097891` (the param drops on
in-page navigation; add it again). Never touch 190942806243 (live), 191530238179, 159054102755.

---

## 1. Feasibility findings (probed on the store, 2026-12-11)

### 1a. How merchants edit content in the block-first model

Probe: `blocks/dev-probe.liquid` rendered three times by `templates/index.probe.liquid`
(`/?view=probe`), plus opening the theme editor for 191546097891 read-only.

- **Template-called blocks get stable ids** derived from the template and call order, e.g.
  `AemRER…__block_dev-probe_1`. Without editor values `block.settings.<id>` returns the schema
  default (`"Schema default"`).
- **A parameter whose name matches a schema setting sets `block.settings.<id>`**: call B
  (`heading: 'Template value'`) printed `block.settings.heading=Template value`. The docs say so
  too ("the parameter also sets that setting"). The template value is applied at render time, so
  **treat it as overriding anything a merchant could save**. Never pass a parameter with the same
  name as a merchant-editable setting.
- **The theme editor does not expose template-called blocks on this shop.** In the editor the home
  page shows "Esta página no tiene secciones" and hovering the preview selects nothing. The only
  editable surface is *Configuración del tema* (`config/settings_schema.json`). The block
  `{% schema %}` settings (`image_picker`, `collection`, `text`, `link_list`) are valid and do return
  defaults, but a merchant cannot change them today. Shopify's agentic editor (the feature that
  also enables `{% partial %}`) is the intended editing surface for these blocks. We do not depend
  on it.
- `{% partial %}` currently **does** render on this shop: the pristine Skeleton home emitted
  `<?start name="liquid-tip">…<?end>` and an import map for `@shopify/partial-rendering`. It is
  gated by `shop.features.agentic_editor_enabled?`, so the theme must not depend on it. We use
  `?view=` fragments instead (§1b).

**Chosen pattern for editable merchant content (mandatory):**

| Content | Where the merchant edits it | How the theme reads it |
|---|---|---|
| Hero images and texts, banner texts, ticker text, campaign links, cut-off dates | **Theme settings groups** in `config/settings_schema.json`, one group per area, ids prefixed by area (`home_hero_image`, `home_banner_text`, `header_ticker_text`, `pdp_…`, `footer_…`) | `settings.<id>` in blocks, templates and snippets |
| Collections per home tab, Hombre/Mujer tiles, gift tiles | Theme settings of type `collection` / `collection_list` / `url` (e.g. `home_tabs_a_collection`) | `settings.<id>` |
| Menus (header columns, footer, social links) | **Online Store → Navigation** (menus) referenced by a `link_list` theme setting with a sensible default handle (`main-menu`, `footer`, `redes-sociales`) | `linklists[settings.<id>]` or `settings.<id>.links` |
| Product data (card images, colour groups, size guide, release dates) | Product metafields / metaobjects (unchanged from Horizon, see `docs/AGENTS-BO.md §8`) | `product.metafields.*` |
| Long-form page content | Pages (B2B, contact, about) + metafields | `page.content`, `page.metafields.*` |

Rules:
1. Blocks keep `{% schema %}` (Skeleton requires it) with structural settings only. Blocks read
   merchant content from `settings.*` passed **by value** with a parameter whose name is **not**
   a schema setting, or read `settings.*` directly. Example:
   `{% block 'hero', image: settings.home_hero_image %}{% endblock %}` where the hero schema has no
   `image` setting.
2. Every merchant-facing string default comes from a locale (`t:` in schema labels). Storefront
   text typed by the merchant lives in theme settings; fixed UI text uses `| t`.
3. If, later, a structured content model is needed (several heroes, scheduled banners), use
   **metaobjects** (`shop.metaobjects.<type>.<handle>`). Creating the definitions is a store data
   change: it needs the merchant's approval and is out of scope for agents.
4. Theme settings groups are appended by each area owner (see §2). Keep ids prefixed, labels in
   `locales/*.schema.json` (`t:`), and the current live values in `config/settings_data.json`.

### 1b. Fragment refresh without sections or partials — works

Alternate Liquid templates with `{% layout none %}` respond to `?view=` with only their HTML
(no `<head>`, no `content_for_header`). Verified on the preview with `@bo/fragments`:

| URL | Template | Result |
|---|---|---|
| `/cart?view=drawer` | `templates/cart.drawer.liquid` | `[data-bo-fragment="cart-drawer"]` with lines and `data-item-count`, updated right after `/cart/add.js` |
| `/collections/all?view=grid&page=2` | `templates/collection.grid.liquid` | 24 items, `data-page=2`, `data-pages=3`, `data-next-url`; `listing-filters` with 16 Search & Discovery filters |
| `/products/<handle>?view=quick` | `templates/product.quick.liquid` | variant buttons with `data-variant-id` / availability |
| `/search?q=poleron&type=product&view=results` | `templates/search.results.liquid` | `data-count=90`, 24 results |

The full fragment contract is in §5.

### 1c. `content_for_header` and apps

- `content_for_header` works as usual in `layout/theme.liquid` (Shopify analytics, the storefront
  import map, preview bar).
- **App embeds work**: the three embeds active on the live theme (Microsoft Clarity, AB Google
  Analytics and the YouTube store widget) were copied to `config/settings_data.json` →
  `current.blocks`. Clarity's scripts load on the preview.
- **Search & Discovery filters** come from the platform (`collection.filters`,
  `search.filters`) and work in any template. 16 filters were returned (Talla, Tipo de prenda,
  Color, Calce, Disponibilidad, Precio, …). Filter URLs are plain GET params (`filter.*`).
- **Reviews**: no reviews app is installed (GraphQL `appInstallations`). `reviews.rating` and
  `reviews.rating_count` are standard metafields and can be read if present.
- **Inbox / chat**: the "Messaging" app (Shopify Inbox) is installed but its embed is not enabled
  on the live theme. Horizon rendered `snippets/chat-drawer.liquid`. When the merchant enables the
  embed in this theme it injects itself through `content_for_header` / the body. Nothing to build.
- **Locales**: the shop has `es` (primary, published) and `en` (unpublished). The theme ships
  `locales/en.default.json` + `locales/es.json` with **identical key sets**. Storefront requests are
  served from `es.json` because `es` is the shop's primary language. `en.default.json` stays the
  default file because Skeleton uploaded it to the draft first and pushes with `--nodelete` cannot
  remove a remote default ("Los temas deben tener un único archivo de región predeterminado").
  Schema translations: `en.default.schema.json` + `es.schema.json`. **Every new storefront key goes
  into both files.**

---

## 2. File ownership

One owner per file. Do not edit files you do not own. To get a change into a foundation file,
describe it in your report: the foundation owner (or the integrator) applies it. The **append-only
shared files** are the exception: in those, add only your own lines inside your area.

| Area | Owner | Files |
|---|---|---|
| **Foundation** | agent 0 (this work) | `layout/*`, `blocks/container.liquid`, `blocks/dev-probe.liquid`, `templates/index.probe.liquid`, `snippets/{css-variables,meta-tags,image,format-price,color-value,importmap}.liquid`, `assets/{critical.css,base.css,bo-config.js,bo-events.js,bo-loader.js,bo-cart.js,bo-wishlist.js,bo-dialog.js,bo-fragments.js}`, `docs/ARCHITECTURE.md` |
| **1 · Header, cart drawer, search, wishlist** | agent 1 | `blocks/header.liquid`, `assets/header.css` (loaded in `<head>`), `assets/header.js`, `assets/cart-drawer.{js,css}`, `assets/search-overlay.{js,css}`, `assets/wishlist-drawer.{js,css}`, `templates/cart.drawer.liquid`, `templates/search.results.liquid`, `snippets/header-*.liquid`, `snippets/cart-drawer-*.liquid`, `snippets/express-*.liquid` |
| **2 · Home, product card, listing (collection / search / sale)** | agent 2 | `templates/index.liquid`, `templates/collection.liquid`, `templates/collection.*.liquid` (incl. `collection.grid`, sale catalogue `collection.bo-black`), `templates/search.liquid`, `templates/product.quick.liquid`, `templates/list-collections.liquid`, `blocks/{hero,product-tabs,split-tiles,shop-the-look,price-tiles,display-banner,listing-*}.liquid`, `snippets/{product-card,product-listing,badge-*,mixed-order,collection-description}.liquid`, `assets/{product-card,product-listing,home,sale-catalog}.{js,css}` |
| **3 · PDP, recommendations, size finder** | agent 3 | `templates/product.liquid` (+ `product.*` except `product.quick`), `blocks/product-*.liquid`, `snippets/{size-alternatives,product-measurements,delivery-region}.liquid`, `assets/{product,product-recommendations,size-alternatives,delivery-region}.{js,css}` |
| **4 · Footer, pages, cart page, 404, blog, password** | agent 4 | `blocks/footer.liquid`, `assets/footer.css` (linked from the footer block), `templates/{cart,page,page.*,404,blog,article,password,gift_card}.liquid`, `snippets/{newsletter-popup,whatsapp-help}.liquid`, `assets/{cart-page,newsletter-popup,whatsapp-help,pages}.{js,css}` |

**Append-only shared files** (add your lines only, inside your area, keep the order):
- `snippets/importmap.liquid`: one `"@bo/<name>": "{{ '<file>.js' | asset_url }}"` line per module
  you create, **in the same push as the asset** (a missing asset breaks theme check).
- `config/settings_schema.json`: add your own settings groups (ids prefixed `header_`, `home_`,
  `listing_`, `pdp_`, `footer_`, `cart_`) after the foundation groups. Mirror defaults in
  `config/settings_data.json` only when the live value differs from the default.
- `locales/en.default.json`, `locales/es.json`: your own namespace (`bo_header.*`, `bo_card.*`,
  `bo_listing.*`, `bo_pdp.*`, `bo_footer.*`, …). Existing `bo_conversion.*`, `bo_card.*`,
  `bo_cart.*` keys were copied verbatim from Horizon, so reuse them. Same keys in both files.
- `locales/en.default.schema.json`, `locales/es.schema.json`: your own labels.

---

## 3. Conventions

**Liquid**
- Skeleton rules apply (AGENTS.md): no sections, no JSON templates, no presets, no
  `{% stylesheet %}` / `{% javascript %}`, `{% doc %}` + `{% schema %}` in every block, `| t` for
  every UI string, `routes.*` for every URL, `{% block %}` calls only in `layout/` and `templates/`.
- Theme Check: `shopify theme check` must report **0 offenses**. `.theme-check.yml` stays
  pristine. Known quirks: `class` is a reserved doc-param name (use `classes`, as the container
  does), and `OrphanedSnippet` ignores references made from `layout/` files.
- Do not depend on `{% partial %}`. Use `?view=` fragments (§5).
- Use `{% render 'image' %}` for every image, `{% render 'format-price' %}` for every price, and
  `{% render 'color-value', name: … %}` for colour dots without a native swatch.
- The Product JSON-LD, breadcrumbs, Organization/WebSite and canonical tags are owned by
  `snippets/meta-tags.liquid`. **Do not print them again** (Horizon's PDP had
  `output_structured_data`: drop it).
- DOM ids: one instance per page, so use plain ids (`CartDrawer`, `SearchOverlay`, `WishlistDrawer`,
  `QuickAddSheet`, `FiltersSheet`, `SizeGuide`).

**CSS**
- Mobile first. Breakpoints: `750px` (mobile ↔ tablet/desktop) and `1024px` (header and PDP
  layout). Hover-only UI behind `@media (hover: hover) and (pointer: fine)`.
- Tokens only, no hard-coded brand hex values: `--bo-beige`, `--bo-sale`, `--bo-compare`,
  `--bo-tile`, `--bo-gutter` (16), `--bo-gap` (12), `--bo-gap-y` (24), `--bo-radius` (4),
  `--bo-radius-pill` (6), `--bo-radius-panel` (10), `--bo-ink`, `--color-foreground`,
  `--color-background`, `--color-muted`, `--color-line`, `--bo-glass`, `--bo-glass-blur`,
  `--bo-ease`, `--bo-header-height` (written by header.js), and the fonts `--font-body--family` /
  `--font-heading--family`. Defined in `snippets/css-variables.liquid`.
- Class prefix per area: `.bo-header*`, `.bo-cart*`, `.bo-search*`, `.bo-wishlist*`, `.bo-card*`,
  `.bo-listing*`, `.bo-home-*`, `.bo-pdp*`, `.bo-footer*`, `.bo-page-*`. Shared primitives from the
  foundation: `.bo-grid` (`--bo-cols`), `.bo-tile`, `.bo-heading`, `.bo-button` (`--dark`),
  `.bo-price`, `.visually-hidden`, `.bo-gutter`, `.full-width` (inside a container), and
  `.bo-dialog*` (base.css).
- No `!important` (exception: `[hidden]` and reduced motion). No `@layer` overrides: there is no
  legacy CSS to beat.
- **The window is the page scroller.** Never put `overflow` on page wrappers. Use
  `position: sticky`, `window.scrollY` and viewport `IntersectionObserver`s.
- Stylesheets: `header.css` is linked in `<head>` (render-blocking, keep it small). Every other
  area links its CSS **from its own block or template** with `{{ 'x.css' | asset_url | stylesheet_tag }}`
  at the top of the markup. Drawer and sheet CSS that is not needed at first paint is loaded with
  `media="print" onload="this.media='all'"` or imported by JS when the drawer is opened.
- `prefers-reduced-motion` is handled globally in critical.css. Do not add long transitions that
  ignore it.

**JavaScript**
- ES modules in `assets/`, no framework, no dependencies, imported through the import map
  (`@bo/<name>`). Never `<script src>` without `type="module"`, never inline business logic.
- Start feature modules with **`@bo/loader`**: put `data-bo-module="@bo/<name>"` and
  `data-bo-load="interaction|visible|idle|eager"` on the component root. Export
  `init(element, { signal, event })`. Prefer delegated listeners on `document` so fragment swaps
  need no re-init.
- UI strings: read `t('key')` from `@bo/config` (rendered by the layout in `#bo-config` → `strings`)
  or `data-*` attributes rendered with `| t`. No es/en strings in JS.
- Editor: `request.design_mode` is exposed as `config.designMode`. There are no section events.
  Make modules idempotent: `init` runs once per element, and the loader rescans after fragments.
- Storage keys kept from Horizon: `eme_wishlist_v1`, `bo-eme-density-d|m`, `bo-eme-image-mode`,
  `bo-eme-listing:<url>`, `bo:delivery:region:v1`, `bo:newsletter:*`.

---

## 4. Foundation JS APIs

Import map (`snippets/importmap.liquid`): `@bo/config`, `@bo/events`, `@bo/loader`, `@bo/cart`,
`@bo/wishlist`, `@bo/dialog`, `@bo/fragments`. Each one is documented in its file header.

### `@bo/config`
`config` (parsed `#bo-config`: `routes{root,cart,cart_add,cart_change,cart_update,search,predictive_search,all_products,product_recommendations}`,
`locale`, `country`, `currency`, `designMode`, `pageType`,
`settings{autoOpenCart, expressRm, freeShippingRm (cents), xmas{enabled, rm, regiones}}`, `strings`) ·
`route(name)` · `t(key, vars)` · `reducedMotion()`.

### `@bo/events`
`EVENTS` names, `CartLinesUpdateEvent` (same shape as `@shopify/events`: `action`, `lines`,
`context`, `promise`, plus `createPromise()` and `createCartFromAjaxResponse(cart)`), `CartErrorEvent`,
`emit(name, detail, { target, cancelable })`.

| Event | Emitted by | Detail / properties | Listened by |
|---|---|---|---|
| `shopify:cart:lines-update` | `@bo/cart` when a mutation starts (on `opts.target`, default document) | `action` (`add`/`update`/`remove`), `lines`, `promise` → `{ cart, detail{items,itemCount,source,sourceId,didError} }`, plus `source`, `sourceId`, `trigger`, `openCart` | cart drawer (opens when `action==='add' && openCart`), newsletter (suppress), PDP |
| `shopify:cart:error` | `@bo/cart` | `error`, `message`, `code` (`INVALID`/`SERVICE_UNAVAILABLE`), `source`, `sourceId`, `action` | callers / drawer |
| `eme:cart:updated` | `@bo/cart` after every confirmed change or changed read | `{ cart, source, sourceId, action, reconciled }` | header count, drawer, cart page |
| `cart:updated` | `@bo/cart` (legacy alias) | `{ cart }` | legacy listeners |
| `eme:cart:uncertain` | `@bo/cart` after 20 s without an answer or on a network failure | `{ sourceId, action }` | drawer / PDP show "no confirmado"; the next read clears it (`reconciled: true`) |
| `eme:cart:open` | anyone | `{ cart?, trigger? }` | cart drawer opens |
| `eme:wishlist:toggle` | cards, PDP, recommendations (cancelable) | `{ product }` | `@bo/wishlist` (handles + `preventDefault`) |
| `eme:wishlist:updated` | `@bo/wishlist` | `{ items, count, action, handle, full?, sessionOnly }` | header counter, drawer, cards, PDP |
| `eme:wishlist:open` | `wishlist.open(trigger)` | `{ trigger }` | wishlist drawer |
| `bo:cards:added` | listing / fragments after inserting cards | `{ root }` | product card (sync wishlist icons) |
| `bo:fragment:updated` | `@bo/fragments.apply` (on the region) | `{ name, element, url }` | any |
| `bo:search:open` | header buttons / shortcut | `{ trigger?, query? }` | search overlay |
| `bo:header:resize` | header.js (also writes `--bo-header-height` on `:root`) | `{ height }` | PDP, listing sticky bar, pages |
| `bo:dialog:open` / `bo:dialog:close` | `@bo/dialog` (on the `<dialog>`) | `{ reason }` | newsletter, analytics |
| `eme:pdp:show-media`, `bo:pdp:selection-state`, `bo:delivery:region-changed` | PDP-internal (agent 3), same as Horizon | — | PDP modules |

Hook kept: `window.__boPostCartUpsellMatches(event)` → if it returns true the drawer does not open.

### `@bo/cart` — the only Ajax Cart API client
```js
import { cart, CartError, UNCERTAIN_AFTER_MS } from '@bo/cart';
cart.get({ force?, signal? })            // → Promise<AjaxCart>; shared in-flight read, force aborts older reads
cart.refresh()                           // force read; emits eme:cart:updated only if it changed
cart.add(items, opts)                    // items: {id, quantity?, properties?, selling_plan?} | [...] → full cart
cart.change({ line|id, quantity, properties? }, opts)   // coalesces queued changes of the same line
cart.update({ updates?, note?, attributes?, discount? }, opts)
cart.current / cart.busy / cart.uncertain
// opts: { source, sourceId, trigger, target, openCart (add), key (coalescing), signal, context }
```
Mutations are serialized (one in flight). Queued jobs with the same `key` are dropped in favour of
the newest. In-flight writes are never aborted. Definite 4xx rejections (sold out, …) reject with
`CartError{definite:true}`. Network failures and 20 s timeouts set `uncertain` and emit
`eme:cart:uncertain`; a later read reconciles. `pageshow` (bfcache) and `visibilitychange`
re-read the cart.

### `@bo/wishlist`
```js
import { wishlist, STORAGE_KEY /* 'eme_wishlist_v1' */, MAX_ITEMS /* 60 */, sanitize } from '@bo/wishlist';
wishlist.items(); wishlist.count; wishlist.has(handle); wishlist.sessionOnly;
wishlist.add(product) → { saved, full }; wishlist.remove(handle) → { item, index } | null;
wishlist.restore({ item, index }) → boolean; wishlist.toggle(product) → { saved, full }; wishlist.open(trigger);
```
Item: `{ handle, title, url, image, price }`. Cross-tab sync through the `storage` event.

### `@bo/dialog`
```js
import { dialog, Dialog, lockScroll, openFromTrigger } from '@bo/dialog';
const d = dialog(document.getElementById('CartDrawer'), { onOpen, onClose, closeOnBackdrop });
await d.open(trigger); await d.close(reason); d.toggle(trigger); d.isOpen; d.destroy();
const release = lockScroll(); release();
```
Markup: `<dialog class="bo-dialog bo-dialog--drawer|--drawer-start|--sheet|--modal">` →
`.bo-dialog__panel[tabindex=-1]` → optional `.bo-dialog__handle[data-bo-sheet-handle]`,
`[data-bo-dialog-close]`, `.bo-dialog__body` (the scroller). Open buttons:
`[data-bo-dialog-open="<id>"]`, which work with no page JS (the loader wires them). Provides native
modal and inert page, ref-counted scroll lock (html overflow + scrollY restore), Tab trap, focus
return, Escape, backdrop click, swipe down to close on sheets (only from the handle or when the
inner scroller is at the top), no page rubber-banding, safe-area padding and reduced motion.
Verified on the preview: open, lock, Escape, unlock, scroll kept, focus returned.

### `@bo/fragments`
```js
import { fragments } from '@bo/fragments';
const doc = await fragments.fetch(url, { view, key, signal });     // aborts the previous request with the same key
fragments.apply(doc, name, { mode: 'morph'|'replace'|'append', target });
await fragments.refresh(names, { url, view, key, mode, signal });   // fetch + apply with aria-busy
fragments.url(url, view); fragments.morph(fromEl, toEl);
```
Keeps window scroll, inner scroll (`data-bo-keep-scroll`), focus and selection (by `id`,
`data-bo-key` or `name`). It does not overwrite a control the user is editing and updates
server-corrected values otherwise. Key list items with `data-bo-key`. Use
`data-bo-morph-skip` for islands JS owns. Adds `preview_theme_id` automatically on unpublished
themes. Rescans `data-bo-module` after applying.

### `@bo/loader`
`boot()` (layout) · `scan(root)` · `load(specifier)` · `idle(callback, timeout)` · `destroy(el)`.

---

## 5. Fragment contract

| Name(s) | URL | Template | Owner | Notes |
|---|---|---|---|---|
| `cart-drawer` (`cart-lines`, `cart-summary`, …) | `routes.cart_url ?view=drawer` | `templates/cart.drawer.liquid` | agent 1 | Refresh after `eme:cart:updated` (`fragments.refresh('cart-drawer', { url: routes.cart, view: 'drawer' })`). Render the same snippets the cart page uses. |
| `listing-grid`, `listing-filters`, `listing-count` | `collection.url ?view=grid&page=N&filter.*&sort_by` | `templates/collection.grid.liquid` | agent 2 | `append` mode for infinite scroll. Grid root: `data-page`, `data-pages`, `data-next-url`, `data-count`. Filters are a GET form without JS. |
| `search-results` (+ `listing-*` for the search page) | `routes.search_url ?view=results&q=&type=product&page=N` | `templates/search.results.liquid` | agent 1 (overlay); agent 2 may add listing regions | Same card snippet as the listing |
| `quick-add` | `product.url ?view=quick` | `templates/product.quick.liquid` | agent 2 | Variant buttons with `data-variant-id`, availability, size labels; add with `cart.add` |
| `pdp-*` (variant swap, recommendations) | `product.url ?view=<name>` | `templates/product.<name>.liquid` | agent 3 | The platform recommendations HTML endpoint needs `section_id` (no sections here). Use either `routes.product_recommendations_url` + `.json?product_id=&limit=&intent=related` (JSON → handles) followed by a `?view=` card fragment, or a `product.recommendations` fragment that reads the Search & Discovery metafields `shopify--discovery--product_recommendation.related_products` / `complementary_products`. Verify the chosen option on the preview. |

Rules: every fragment template starts with `{% layout none %}` and a `{%- comment -%}` that names
its URL and owner. Its root carries `data-bo-fragment`. Use the same snippets as the full page so
the markup is identical. No `<html>`, no `<head>`, no scripts. Cache-safe: the content depends
only on the URL and the cart.

---

## 6. Performance budget

- **Critical CSS < 15 KB**: `assets/critical.css` is inlined with `inline_asset_content`, which
  refuses 15 KB or more. Currently ~6 KB raw (about 4 KB once inlined).
- **No render-blocking JS.** Only module scripts (deferred by nature) and two tiny inline scripts
  (delivery zone flag; `boot()`). `header.css` is the only render-blocking stylesheet besides the
  inline critical CSS. `base.css` loads non-blocking.
- **Fonts**: only Arimo 500 and 700 are preloaded (`font_display: swap`). Do not preload other faces.
- **LCP image**: exactly one per page with `loading: 'eager', fetchpriority: 'high'` (optionally
  `preload: true`). Home: hero image. PDP: first gallery image. Listing: first card row only
  (`eager` for the first 2 on mobile / 4 on desktop, `high` only on the first).
- **Everything below the fold is lazy** (the `image` snippet default) with accurate `sizes`.
- Feature JS loads on interaction / visibility / idle through `@bo/loader`. Target ≤ 20 KB
  (uncompressed) of JS executed before the first interaction on any page.
- No layout shift: fixed header height reserved in CSS, images with width/height, fragments with
  `aria-busy` instead of skeleton swaps.
- Mobile: no horizontal overflow, `touch-action: manipulation` on controls, scroll-snap
  carousels with native scrolling (no JS scroll hijacking), `overscroll-behavior: contain` in
  drawers and sheets.

Measured on the foundation (collection page, desktop preview): DOMContentLoaded ≈ 0.9 s, LCP is
the first card image.

---

## 7. Foundation inventory

- `layout/theme.liquid`: `lang` from the request (falls back to `es`), meta-tags, import map, favicon,
  Arimo 500/700 preload, css-variables, inline critical CSS, `header.css`, non-blocking `base.css`,
  CL-only `data-bo-delivery-zone` early script + express badge rule, `#bo-config` JSON,
  `@bo/loader` boot, `content_for_header`, skip link → `#MainContent`, header container
  (`.bo-header-slot`), `<main id="MainContent">`, footer container (`.bo-footer-slot`),
  `#BoLive` polite live region.
- `layout/password.liquid`: minimal shell with the same head essentials.
- Theme settings: logo/favicon, Arimo body (`arimo_n5`) / heading (`arimo_n7`), colours, BO tokens,
  `bo_express_rm_enabled`, `bo_free_shipping_rm_threshold` (80000 CLP), Christmas cut-offs
  (`bo_xmas_enabled`, `bo_xmas_cutoff_rm` 2026-12-22T23:59-03:00, `bo_xmas_cutoff_regiones`
  2026-12-19T23:59-03:00), cart (`auto_open_cart`, `empty_cart_button_link`,
  `currency_code_enabled`), and social links.
- Locale keys copied from Horizon: `bo_conversion.*` (75), `bo_card.*`, `bo_cart.*`, `actions.close`,
  `actions.continue_shopping`, `actions.log_in_html`, `content.price_regular`, `content.price_sale`,
  `products.product.adding_to_cart|sold_out|unavailable`, `content.pagination.page`,
  `content.quantity_per_item`. New: `bo_header.express_*` (was `sections.header.express_*` in the
  Horizon schema locales), `bo_seo.*`, `bo_ui.*`, `accessibility.*`, `products.product.add_to_cart`.
- Diagnostics: `/?view=probe` (`templates/index.probe.liquid` + `blocks/dev-probe.liquid`).
- Placeholders that owners replace: `templates/index.liquid` (product grid), the Skeleton
  `header` / `footer` blocks, and the other Skeleton templates.
- Remote-only leftovers on the draft (because of `--nodelete`): `blocks/hello-world.liquid`,
  `blocks/liquid-tips.liquid`, `assets/liquid-tips.js`. They are not rendered anywhere and can be
  deleted from the admin code editor when convenient.

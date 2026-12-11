# AGENTS-BO.md — Cómo está construido el tema BO COLLECTION

> El `AGENTS.md` de la raíz es la guía **genérica de Horizon 4.2** (framework `Component`,
> section rendering, etc.) y se mantiene tal cual. Este documento describe **lo específico de
> BO**: qué está en vivo, cómo se conectan los módulos custom y las reglas de trabajo.
> Tokens visuales: `DESIGN.md`. Settings de cada sección: `docs/SECTIONS.md`.
> Plan de migración: `docs/SKELETON-MIGRATION.md`.

Tienda: BO COLLECTION (streetwear chileno, CLP, mercado principal CL, idioma es).
Base: Horizon 4.2.0 (commit inicial `7bee94a` «Import live theme»), personalizado para verse y
comportarse como emestudios.com. Specs medidas de EME: `../eme-reference/*.md`.

---

## 1. Qué está en vivo en cada plantilla

Fuente: `templates/*.json` y `sections/*-group.json`. «(off)» = sección presente pero `disabled: true`.

| Plantilla | Secciones (en orden) | Notas |
|---|---|---|
| **Grupo header** `sections/header-group.json` | `header-announcements` (off), **`header`** (bloque `collection_card`) | El header BO dibuja su propio ticker; la barra de anuncios Horizon está apagada. |
| **Grupo footer** `sections/footer-group.json` | **`footer-bo-eme`** | Incluye popup newsletter y botón WhatsApp. |
| `index.json` (home) | `bo-banner` → `bo-productos-edit` (tabs) → `bo-categorias` (Hombre/Mujer) → `bo-floating-looks` → `bo-navidad-regalos` → `eme-back-in-stock-fixed` → `novedades-eme-horizon`; (off): `bo-productos-edit` 2.ª instancia, `eme-shop-the-look-auditado`, `grid-8-productos-horizon-auditado` | Todas las grillas usan `snippets/bo-eme-product-tabs` + `bo-eme-card`. |
| `collection.json` | **`eme-collection-reference`** (bloques `category`); `main-collection` Horizon (off) | Render real en `snippets/bo-eme-listing.liquid`. |
| `collection.bo-black.json` | `bo-black-catalog` | Catálogo de ofertas (usa `bo-mixed-order`, `bo-sale-catalog.js`). |
| `search.json` | **`main-search-eme`**; `search-header` y `search-results` Horizon (off) | Mismo listing que colecciones (`bo-eme-listing`). |
| `product.json` | **`eme-pdp-color-fixed`** → **`eme-recomendados`**; `product-information` Horizon (off) | PDP 100 % custom. |
| `cart.json` | `main-cart` (**reescrito por BO**: «Carrito BO Glass»); `product-list` (off) | Conserva el nombre de archivo Horizon. |
| `page.b2b.json` | `bo-b2b-eme` (bloques `benefit`); `main-page` (off) | Fuentes por URL propias. |
| `page.contact.json` | `contacto-eme-studios`; `main-page` (off) | |
| `page.sobre-nosotros-eme.json` | `eme-sobre-nosotros` (11 tipos de bloque) | |
| `404`, `article`, `blog`, `list-collections`, `page`, `password` | Secciones Horizon estándar | Sin personalizar. |

Secciones custom **sin uso** en ninguna plantilla: `sections/bo-collection-description.liquid`,
`sections/productos-estilo-eme.liquid` (legado).

---

## 2. Sistema de header

Archivos:
- `sections/header.liquid` — sección «EME Header» (~100 KB, ~90 settings). Renderiza barra, ticker,
  mega-menú, drawer móvil, búsqueda a pantalla completa, **drawer de carrito propio** y
  **drawer de wishlist**. Su `{% schema %}` incluye un bloque `"locales"` (es/en) para las claves
  `sections.header.express_*` (traducción local de la sección, no está en `locales/*.json`).
- `snippets/bo-header-critical.liquid` — CSS crítico inline antes del markup (evita FOUC/logo
  gigante) y, con `hide_native_header`, oculta el `#header-component` nativo de Horizon.
- `snippets/bo-reference-header.liquid` — estilos del modo referencia (colores del ticker, link de
  evento, overlay de búsqueda). `snippets/bo-reference-cart-style.liquid` — estilos del carrito
  (tarjetas flotantes apiladas). Ambos sólo si `match_eme_header`.
- `assets/bo-estudio-header.css` — capa `@layer bo-estudio-header` con los overrides EME (vidrio
  blur 26px, 16px de inset, ticker 30px + barra 50px, paneles radio 10px). Se carga sólo si
  `match_eme_header`.
- `assets/bo-header-controller.js` — módulo único (~118 KB). `layout/theme.liquid` lo
  precarga con `modulepreload`; la sección lo ejecuta. Lee su configuración de
  `<script type="application/json" data-bo-header-config>` y arranca en cada `[data-eme-header]`
  (`bootHeaders`), de nuevo en `shopify:section:load`, y se aborta en `shopify:section:unload`
  (un `AbortController` por header en `window.__emeHeaderControllers`).
- Snippets auxiliares: `bo-header-express` (envío express RM en el ticker, sólo CL y
  `settings.bo_express_rm_enabled`), `bo-mobile-campaign-link`, `bo-delivery-region`.

Settings clave (sección `header`, valores en `sections/header-group.json`):
| Setting | Valor en vivo | Efecto |
|---|---|---|
| `match_eme_header` | `true` | Activa el modo referencia EME (CSS + snippets + navegación ≥1024px). En `false` vuelve al header «legado» (breakpoint 990px). |
| `hide_native_header` | `true` | Oculta el header Horizon. |
| `fixed_header` | `true` | Barra flotante fija (`.eme-header--fixed`). |
| `auto_open_cart` | `true` | Abre el drawer BO tras añadir al carrito. |
| `nav_opacity` / `panel_opacity` | 78 / 88 | → `--bo-nav-opacity` / `--bo-panel-opacity`. |
| `ticker_text` / `ticker_background` | «REGALOS DE NAVIDAD · …» / `#f1ede7` | Ticker. |
| `cart_free_shipping_threshold` | (sin valor → 0, barra de envío gratis desactivada) | Se multiplica ×100 (centavos) en `sections/header.liquid`. |
| `show_cart_recommendations`, `cart_rec_limit`, `cart_smart_upsell_products`, `cart_recommended_products`, `cart_recommendations_collection` | | Recomendaciones dentro del carrito (se descartan gift cards, planes de venta y preventas). |
| `nav_men` / `nav_women` | `hombre` / `mujer` | Colecciones de las pestañas. |

**El header «secuestra» el carrito de Horizon** (`bo-header-controller.js`, `neutralizeHorizonCart`):
fuerza cerrado `theme-drawer#cart-drawer`, reemplaza sus métodos `open`/`toggle`, reconfigura
`Shopify.actions.openCart` para abrir el drawer BO, intercepta `theme-drawer:open` en captura y
limpia `sessionStorage['theme-drawer-open']`. Horizon sigue renderizando su drawer
(`{% render 'cart-drawer' %}` en `layout/theme.liquid`); el BO es el visible.

---

## 3. Product card

- `snippets/bo-eme-card.liquid` — card única para home, colección, búsqueda, ofertas y shop the
  look. Parámetros (`{% doc %}`): `card_product`, `context` (`general|mujer|hombre`),
  `card_variant`, `index`, `eager_count`, `sizes`, `show_badges`, `show_discount`, …
  Imagen «modelo» desde metafield `custom.card_<context>` (fallback `custom.card_general`),
  imagen «producto» = destacada; sin metafields usa 1.ª/2.ª imagen. Colores hermanos desde
  `custom.grupo_de_productos` (metaobjeto → `productos`). Su `{% stylesheet %}` también define
  `.bo-eme-heading`, `.bo-eme-grid` y el bottom-sheet de quick-add.
- `snippets/bo-eme-color.liquid` — nombre de color (es/en) → color CSS para puntos y swatches.
- `snippets/bo-action-badge.liquid` (lanzamiento/preventa con `bo_catalog.release_at`),
  `snippets/bo-express-badge.liquid` (express RM; usa `bo_filters.modalidad_compra`, `custom.preventa`).
- `assets/bo-eme-card.js` — módulo, todo delegado en `document` (sirve para cards añadidas
  después). Wishlist (lee `eme_wishlist_v1`), quick-add desktop (tallas al hover) y sheet móvil
  («+»). **Añade al carrito con `fetch('/cart/add.js')`** (no usa el `product-form` de Horizon) y
  luego emite `eme:cart:updated`, `cart:updated`, `eme:cart:open`. Textos de UI en JS
  (es/en según `<html lang>`), no en locales.
- `snippets/bo-eme-product-tabs.liquid` — grilla de home con pestañas «Título A / B»; paneles
  inactivos en `<template>` hasta abrirse.

## 4. Listing (colección y búsqueda)

- `snippets/bo-eme-listing.liquid` — barra sticky con píldoras (menú o bloques `category`),
  densidad (2/4/6 desktop, 1/2/3 móvil), modelo/producto, botón filtros, título + conteo, chips
  activos, grilla de `bo-eme-card`, «Cargar más» (paginación plana sin JS) y drawer de filtros
  (Search & Discovery + orden) como formulario GET. Un script inline aplica la densidad guardada
  antes del primer pintado.
- `assets/bo-eme-listing.js` — densidad/modo persistidos, filtros en vivo y carga infinita vía
  **Section Rendering API** (`?section_id=`), restauración de páginas cargadas + scroll al volver
  de un producto (sessionStorage `bo-eme-listing:*`). Emite `bo:cards:added`.
- Llamado desde `sections/eme-collection-reference.liquid` y `sections/main-search-eme.liquid`.

## 5. PDP

- `sections/eme-pdp-color-fixed.liquid` (~112 KB, ~65 settings, sin bloques). Galería con
  miniaturas (desktop 3 columnas ≥1024px; slider + tira de miniaturas en móvil), colores como
  miniaturas de productos hermanos (`color_products` = fuente dinámica
  `product.metafields.custom.grupo_de_productos.value.productos.value`), presentaciones
  hombre/mujer (`bo_catalog.canonical_product`), tallas, guía de tallas
  (`bo_conversion.size_guide` + `snippets/bo-product-measurements`), stock bajo, alternativas de
  talla (`snippets/bo-size-alternatives` + `assets/bo-size-alternatives.js`), estimación de
  despacho (`bo-delivery-region`), cuotas, WhatsApp, acordeones, barra sticky móvil.
- **Usa el `<product-form-component>` / `<add-to-cart-component>` de Horizon** para enviar el
  formulario (`assets/product-form.js`) y renderiza `add-to-cart-button-styles`.
- `assets/bo-pdp.js` — lógica de variantes/tallas, galería (`eme:pdp:show-media`), envío con
  bloqueo y estado «no confirmado» a 20 s, wishlist, guía de tallas. Se reinicia en
  `shopify:section:load` y en `eme:pdp:refresh`.
- `sections/eme-recomendados.liquid` — grilla «Recomendado» con su propio quick-add
  (`fetch` a `routes.cart_add_url`), JS en `{% javascript %}`, refresca `cart-items-component`
  si existe.

## 6. Eventos entre módulos

| Evento | Emisor | Oyente | Propósito |
|---|---|---|---|
| `shopify:cart:lines-update` (`CartLinesUpdateEvent` de `@shopify/events`, con `event.promise`) | Horizon `product-form` (PDP), carrito BO | `bo-header-controller.js` (abre drawer si `auto_open_cart`), `bo-pdp.js`, `bo-newsletter-popup.js`, `main-cart.liquid` | **Añadir al carrito → abrir drawer BO** |
| `shopify:cart:error` / `cart:error` | Horizon / header | `bo-pdp.js` | Errores de añadir |
| `cart:update` | Horizon | `bo-pdp.js`, `main-cart.liquid` | Liberar envío |
| `eme:cart:open` | `bo-eme-card.js` | header (abre drawer), newsletter (descarta popup) | Quick-add de card |
| `eme:cart:updated`, `cart:updated`, `cart:refresh` | `bo-eme-card.js`, `eme-recomendados` | header (re-render carrito), `main-cart` | Sincronizar carrito |
| `eme:cart:uncertain` | `bo-pdp.js`, `eme-recomendados` | header, `eme-recomendados` | Respuesta de carrito no confirmada → reconciliar |
| `eme:wishlist:toggle` (cancelable) | `bo-pdp.js` | header (dueño del storage) | Guardar/quitar |
| `eme:wishlist:updated` `{items,count}` | header, `bo-pdp.js`, `eme-recomendados` | header, cards, PDP, recomendados | Sincronizar iconos |
| `eme:wishlist:change` | `eme-recomendados` | `eme-recomendados` | Legado |
| `eme:wishlist:open` | (sin emisor actual) | header | Abrir drawer wishlist |
| `eme:mobile-sheet:opening` | `eme-recomendados` | `eme-recomendados` | Un solo sheet abierto |
| `eme:pdp:show-media` | `bo-pdp.js` (variante) | `bo-pdp.js` (galería) | Cambiar imagen |
| `bo:pdp:selection-state` | `bo-pdp.js` | `bo-size-alternatives.js` | Talla agotada → alternativas |
| `eme:pdp:refresh` | (sin emisor actual) | `bo-pdp.js` | Re-inicializar PDP |
| `bo:cards:added` | `bo-eme-listing.js` | `bo-eme-card.js` | Sincronizar wishlist en cards nuevas |
| `bo:search-shortcut` (cancelable) | `assets/predictive-search.js` (**Horizon modificado**) | header | Atajo de teclado abre la búsqueda BO |
| `bo:delivery:region-changed` | `bo-delivery-region.js` | `bo-delivery-region.js` | Zona RM / regiones |
| `theme-drawer:open` | Horizon `theme-drawer` | header (captura, lo anula para `#cart-drawer`) | Ver §2 |
| `shopify:section:load/unload`, `shopify:block:select` | Editor | todos los módulos | Re-init / limpieza |

Hook global: `window.__boPostCartUpsellMatches(event)` — si existe y devuelve `true`, el header no
abre el drawer tras añadir (reservado para un upsell post-carrito).

## 7. Almacenamiento local

| Clave | Tipo | Dueño | Contenido |
|---|---|---|---|
| `eme_wishlist_v1` | localStorage | `bo-header-controller.js` (también leen/escriben `bo-pdp.js`, `bo-eme-card.js`, `eme-recomendados`) | `[{handle, title, url, image, price…}]` |
| `eme-recommended-wishlist`, `eme_recommended_migrated_v2` | localStorage | `eme-recomendados` | Wishlist legada + flag de migración |
| `bo-eme-density-d` / `bo-eme-density-m` / `bo-eme-image-mode` | localStorage | `bo-eme-listing.js` (+ script inline del snippet) | Densidad desktop/móvil, foto modelo/producto |
| `bo-eme-listing:<url>` | sessionStorage | `bo-eme-listing.js` | Páginas cargadas + scroll para restaurar |
| `bo:black:columns:mobile|desktop`, `bo:catalog:photo` | sessionStorage | `bo-sale-catalog.js` | Catálogo de ofertas |
| `bo:delivery:region:v1` | sessionStorage | `bo-delivery-region.js` (+ script en `layout/theme.liquid`) | `regions` oculta badges express |
| `bo:newsletter:preference:v1` / `bo:newsletter:auto-suppressed:v1` | local / session | `bo-newsletter-popup.js` | Preferencia y supresión del popup |
| `bo-wholesale-pending` | sessionStorage | `bo-b2b-eme` | Envío pendiente del formulario B2B |
| `theme-drawer-open` | sessionStorage | Horizon (el header BO lo borra para el carrito) | |

## 8. Metafields y datos que el tema espera
`custom.card_general|card_mujer|card_hombre` (imágenes de card), `custom.grupo_de_productos`
(metaobjeto con `productos`), `custom.preventa`, `bo_catalog.canonical_product`,
`bo_catalog.release_at`, `bo_filters.seleccion`, `bo_filters.modalidad_compra`,
`bo_details.calce`, `bo_conversion.size_guide`, `reviews.rating(_count)`, `shopify.disclosure`.
Collections por handle: `hombre`, `mujer`.

## 9. Convenciones

- **La ventana es el scroller** en todos los anchos. Horizon 4.2 usaba `.page-wrapper` como
  contenedor de scroll en desktop; BO lo revirtió en `assets/base.css` (comentario «BO:») y
  `assets/scroll-container.js`. No usar `overflow` en contenedores de página; usar
  `window.scrollY`, `IntersectionObserver` sobre el viewport, `position: sticky`.
- **Sin fuentes escritas a mano**: usar `var(--font-body--family)` (Arimo desde settings).
  Excepciones documentadas en `DESIGN.md §2`.
- **Un `{% stylesheet %}` por archivo** para CSS estático; valores dinámicos por variables CSS
  inline o `{% style %}`. Deuda conocida: varios archivos aún usan `<style>` inline
  (`bo-header-critical` a propósito; además `header`, `footer-bo-eme`, `bo-b2b-eme`,
  `bo-black-catalog`, `bo-floating-looks`, `eme-pdp-color-fixed`, `eme-recomendados`,
  `eme-sobre-nosotros`, `contacto-eme-studios`, `bo-newsletter-popup`, `bo-size-alternatives`,
  `bo-whatsapp-help`, `bo-reference-*`).
- **Textos de storefront en locales**: namespace propio `bo_conversion.*` (presente en los 34
  `locales/*.json`). Los esquemas custom usan **etiquetas en español escritas en el JSON** (sin
  `t:`). Deuda: `bo-eme-card.js` y `bo-header-controller.js` tienen textos es/en en JS.
- IDs de DOM únicos con `section.id`; JS idempotente con `AbortController`, re-init en
  `shopify:section:load`, limpieza en `shopify:section:unload`.
- Módulos BO **no importan** `@theme/*`; la única importación es dinámica de `@shopify/events`
  (con clase de respaldo inline) en `bo-header-controller.js`. La dependencia con Horizon es por
  **DOM/eventos** (ver `docs/SKELETON-MIGRATION.md §3`).
- `prefers-reduced-motion` respetado en CSS y JS.
- **Theme Check: 0 ofensas** (verificado 2026-12-11 con `shopify theme check`, CLI 4.7.1). Mantenerlo.

## 10. Flujo de trabajo

1. Editar en local (este repo). Leer el archivo completo antes de tocarlo; varios agentes
   pueden trabajar en paralelo, así que tocar sólo los archivos asignados.
2. `shopify theme check` → debe quedar en 0.
3. Subir **sólo lo cambiado** a un **tema borrador**, nunca al publicado:
   `shopify theme push --theme <ID_BORRADOR> --only sections/x.liquid --only assets/y.js`
   (agregar `--nodelete`; no subir `config/settings_data.json` ni templates sin querer pisar
   la configuración del editor).
4. Revisar en preview: desktop 1536px y móvil 390px (ver checklist en
   `docs/SKELETON-MIGRATION.md §8`).
5. Commit en git. **La rama `main` está conectada a Shopify vía la integración de GitHub**: lo
   que llega a `main` se sincroniza con el tema conectado. Los cambios hechos en el editor
   también vuelven a `main` como commits del bot de Shopify → hacer `git pull` antes de empezar.

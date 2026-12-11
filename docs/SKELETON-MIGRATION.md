# Plan de migración: BO COLLECTION (Horizon 4.2) → Shopify Skeleton

Objetivo: llevar todo lo que hoy se ve y funciona (estilo EME) a un tema limpio basado en
[`Shopify/skeleton-theme`](https://github.com/Shopify/skeleton-theme) (`layout/theme.liquid`,
`sections`, `blocks`, `snippets`, `assets`, `config`, `locales`, `templates`; arquitectura de
theme blocks), **sin depender de archivos de Horizon**.

Lectura previa: `docs/AGENTS-BO.md` (arquitectura actual), `DESIGN.md` (tokens),
`docs/SECTIONS.md` (settings de cada sección).

> Skeleton es deliberadamente mínimo: no trae framework JS (`@theme/component`, import map),
> drawer de carrito, product form, búsqueda predictiva ni filtros. Todo lo que hoy BO toma de
> Horizon (§3) hay que reescribirlo o eliminarlo. Revisar el repo de Skeleton al momento de
> empezar por si cambió su estructura.

---

## 1. Inventario de lo custom → destino en Skeleton

Tamaños aproximados al 2026-12-11. «Sección» = `sections/*.liquid` con schema; «Bloque» =
`blocks/*.liquid` (theme block reutilizable); «Snippet» = sin schema.

### 1.1 Secciones
| Archivo actual | KB | En vivo | Destino Skeleton | Comentario |
|---|---|---|---|---|
| `sections/header.liquid` | 101 | header-group | **Sección** `header` + snippets `header-mega-menu`, `header-search`, `cart-drawer`, `wishlist-drawer` + **bloques** `_header-promo` (hoy `promo_one_*`/`promo_two_*`), `_header-payment-benefit` (hoy `payment_mp_*`/`payment_venti_*`), `collection_card` existente | 90 settings: separar contenido repetido en bloques; quitar todo el modo legado (`match_eme_header = false`) y las ramas para ocultar el header Horizon. |
| `sections/footer-bo-eme.liquid` | 40 | footer-group | **Sección** `footer` + snippets `newsletter-popup`, `whatsapp-help` (o bloques `_footer-newsletter`, `_footer-whatsapp`) | |
| `sections/bo-banner.liquid` | 7 | index | **Sección** `hero` | Sin bloques; directo. |
| `sections/bo-productos-edit.liquid` | 6 | index (×2, una off) | **Sección** `product-tabs` + **bloque** `product-tab` (label, collection, view_all_url, card_presentation) | Absorbe el snippet `bo-eme-product-tabs`. |
| `sections/novedades-eme-horizon.liquid` | 5 | index | = `product-tabs` (otra instancia) | Mismo snippet; no portar como archivo aparte. |
| `sections/productos-estilo-eme.liquid` | 5 | — | **Eliminar** | Legado sin uso. |
| `sections/grid-8-productos-horizon-auditado.liquid` | 5 | index (off) | **Eliminar** | Legado. |
| `sections/bo-categorias.liquid` | 6 | index | **Sección** `split-tiles` + **bloque** `split-tile` | Bloques `category` actuales. |
| `sections/bo-floating-looks.liquid` | 11 | index | **Sección** `shop-the-look` + **bloque** `look` | |
| `sections/eme-shop-the-look-auditado.liquid` | 11 | index (off) | **Eliminar** (reemplazada por la anterior) | Usa `{% javascript %}`. |
| `sections/bo-navidad-regalos.liquid` | 8 | index | **Sección** `price-tiles` + **bloque** `price-tile` | Estacional. |
| `sections/eme-back-in-stock-fixed.liquid` | 6 | index | **Sección** `display-banner` (bloque `image_panel` → setting o bloque estático) | |
| `sections/eme-collection-reference.liquid` | 6 | collection | **Sección** `main-collection` + **bloque** `listing-pill` (hoy `category`) | Render en snippet `product-listing`. |
| `sections/main-search-eme.liquid` | 5 | search | **Sección** `main-search` | Mismo snippet de listing. |
| `sections/bo-black-catalog.liquid` | 13 | collection.bo-black | **Sección** `sale-catalog` | Depende de `bo-mixed-order`. |
| `sections/eme-pdp-color-fixed.liquid` | 112 | product | **Sección** `main-product` con **bloques estáticos/dinámicos**: `product-gallery`, `product-title-price`, `product-model-info`, `color-picker`, `size-picker` (+ guía de tallas), `buy-buttons`, `delivery-estimate`, `payment-installments`, `whatsapp-cta`, `product-accordion` (×3), `size-alternatives` | ~65 settings hoy. Conservar sólo la **capa final de CSS** (ver `DESIGN.md §2`). |
| `sections/eme-recomendados.liquid` | 57 | product | **Sección** `product-recommendations` reutilizando `product-card` y `assets/product-card.js` | Hoy duplica card, wishlist y quick-add propios → unificar. |
| `sections/main-cart.liquid` (Horizon reescrito) | — | cart | **Sección** `main-cart` propia (sin `cart-items-component`) | |
| `sections/bo-b2b-eme.liquid` | 54 | page.b2b | **Sección** `b2b` + bloque `benefit` | Usa `{% javascript %}` y fuentes por URL. |
| `sections/contacto-eme-studios.liquid` | 20 | page.contact | **Sección** `contact` | |
| `sections/eme-sobre-nosotros.liquid` | 65 | page.sobre-nosotros-eme | **Sección** `about` + 11 bloques (`opening`, `origins`, …) | Fuentes por URL. |
| `sections/bo-collection-description.liquid` | 1 | — | **Eliminar** (el snippet homónimo sí se usa) | |

### 1.2 Snippets
| Snippet | Destino | Notas |
|---|---|---|
| `bo-eme-card` (26 KB) | **Snippet** `product-card` | Contrato `{% doc %}` ya definido; mantener parámetros. Necesita `format-price`. |
| `bo-eme-color` | Snippet `color-value` | Puro Liquid. |
| `bo-eme-listing` (30 KB) | Snippet `product-listing` | Lee settings de la sección que llama (documentado en su `{% doc %}`). |
| `bo-eme-product-tabs` | Fusionar en sección `product-tabs` | |
| `bo-action-badge`, `bo-express-badge` | Snippets `badge-release`, `badge-express` | |
| `bo-mixed-order` | Snippet (sin cambios) | |
| `bo-collection-description` | Snippet | |
| `bo-delivery-region` | Snippet + bloque PDP `delivery-estimate` | También en carrito. |
| `bo-size-alternatives`, `bo-product-measurements` | Snippets usados por bloques del PDP | |
| `bo-header-critical` | Snippet `header-critical-css` | Quitar la parte que oculta `#header-component` de Horizon. |
| `bo-header-express`, `bo-mobile-campaign-link` | Snippets del header | |
| `bo-reference-header`, `bo-reference-cart-style` | **Fusionar en `assets/header.css` / `assets/cart-drawer.css`** | Hoy son `<style>` inline. |
| `bo-newsletter-popup`, `bo-whatsapp-help` | Snippets del footer (o bloques) | |
| Horizon usados por custom: `format-price`, `add-to-cart-button-styles`, `cart-items-component`, `contrast-override`, `spacing-style` | Reescribir `format-price` (pequeño). El resto **no se porta**. | |

### 1.3 Assets
| Asset | Destino | Cambios necesarios |
|---|---|---|
| `bo-header-controller.js` (118 KB) | Dividir: `header.js` (navegación, paneles, drawer móvil), `search-overlay.js`, `cart-drawer.js`, `wishlist.js` | Eliminar `neutralizeHorizonCart`, `hijackHorizonDrawerMethods`, `configureCustomCartAction`, manejo de `theme-drawer-open`. Mantener contrato de eventos (§4). |
| `bo-estudio-header.css` | `header.css` | Quitar `!important` y la `@layer` de override: ya no hay CSS legado que vencer. |
| `bo-eme-card.js` | `product-card.js` | Mover textos es/en a locales (`data-*` o `<script type="application/json">`). |
| `bo-eme-listing.js` | `product-listing.js` | Sin dependencias de Horizon (usa Section Rendering API). |
| `bo-pdp.js` (54 KB) | `product.js` | **Reemplazar el envío vía `product-form-component`** por `fetch('/cart/add.js')` propio que emita `shopify:cart:lines-update` (ver §3). |
| `bo-size-alternatives.js`, `bo-delivery-region.js`, `bo-sale-catalog.js`, `bo-newsletter-popup.js`, `bo-whatsapp-help.js` | Igual nombre | Sin dependencias Horizon. |
| `bo-express-truck.svg` | Igual | |
| Horizon modificados: `base.css` (scroll en window), `scroll-container.js`, `predictive-search.js` (`bo:search-shortcut`) | **No portar** | En Skeleton la ventana ya es el scroller; el atajo de búsqueda lo maneja `search-overlay.js` directamente. |

---

## 2. Settings globales a recrear (`config/settings_schema.json`)

El código custom lee muy pocos settings globales; la mayoría está en settings de sección.

| Grupo | Settings a crear | Usado por |
|---|---|---|
| Logo y favicon | `logo`, `favicon` (+ `logo_height` si se usa) | header (fallback `settings.logo`), layout |
| Tipografía | `type_body_font` (Arimo n5), `type_heading_font` (Arimo n7) | Emitir `--font-body--family` y `--font-heading--family` en un snippet `css-variables` (40+ reglas custom dependen de `--font-body--family`). Precargar 500 y 700 como hoy `snippets/fonts.liquid`. |
| Colores | `color_palette` o simple `background`/`foreground` | layout / CSS base |
| Badges / envío | `bo_express_rm_enabled` (checkbox, default `true`) | `bo-express-badge`, `bo-header-express`, header |
| Carrito | `empty_cart_button_link` (url, `/collections/all`), `add_to_cart_animation` | `main-cart`, PDP |
| Precios | `currency_code_enabled_product_pages` (y equivalentes que use el nuevo `format-price`) | `format-price` |
| **Nuevo recomendado** | Grupo «BO · Tokens»: `bo_beige` (#f1ede7), `bo_sale_color` (#142ce6), `bo_tile_color` (#efefef), `bo_gutter` (16), `bo_grid_gap` (12) | Convertir los hex repetidos de `DESIGN.md` en variables globales |

Grupos de Horizon que **no** hace falta recrear (sólo afectaban bloques Horizon): botones,
inputs, popovers, swatches, variant pickers, product cards de Horizon, animaciones de página,
drawers, iconos.

---

## 3. Dependencias de Horizon que hay que reemplazar

Los módulos BO **no hacen `import` de `@theme/*`** (verificado con grep). La dependencia es por
**DOM, eventos y snippets**:

| Dependencia Horizon | Quién la usa | Reemplazo |
|---|---|---|
| `<product-form-component>` / `<add-to-cart-component>` (`assets/product-form.js`, `@theme/product-form`) | `sections/eme-pdp-color-fixed.liquid`, `assets/bo-pdp.js` (escucha su `submit`, `shopify:cart:lines-update`, `cart:update`, `shopify:cart:error`) | `<form action="/cart/add">` + submit propio en `product.js` con `fetch('/cart/add.js')` → emitir `CartLinesUpdateEvent` con `promise` (misma forma que hoy crea el header). |
| `theme-drawer#cart-drawer`, `theme-drawer:open`, `sessionStorage['theme-drawer-open']`, `snippets/cart-drawer.liquid`, `sections/cart-drawer-section` | `bo-header-controller.js` (lo neutraliza) | Nada: el drawer BO pasa a ser el único. Borrar el código de neutralización. |
| `Shopify.actions.openCart` (standard actions + `assets/standard-actions-override.js`) | header | Si se quiere soportar apps/acciones estándar, configurar `Shopify.actions.openCart` desde `cart-drawer.js`; si no, omitir. |
| `@shopify/events` (entrada del import map en `snippets/scripts.liquid`) | `bo-header-controller.js` (import dinámico con clase de respaldo inline) | Añadir import map mínimo en `layout/theme.liquid` **o** usar sólo la clase de respaldo. |
| `cart-items-component` + `assets/component-cart-items.js` | `sections/main-cart.liquid`, `sections/eme-recomendados.liquid` (refresca si existe) | Página de carrito propia (Section Rendering API `?sections=main-cart`). |
| `#header-component`, `measureHeaderHeights()`, `--header-height` (script en `layout/theme.liquid`) | `bo-header-critical` (oculta), `bo-pdp.js`, `contacto-eme-studios` | Hoy `bo-pdp.js` mide `'[data-eme-header], #header-component'` y `contacto-eme-studios` busca `header, header-component, #header-group…`; cada sección calcula su propia reserva (`--eme-header-clearance` en PDP, `header_space_*` en B2B). En Skeleton: que `header.js` publique una sola variable (p. ej. `--bo-header-height`) y que las secciones la consuman. |
| `predictive-search.js` → `bo:search-shortcut` | header | Atajo de teclado dentro de `search-overlay.js`. |
| `assets/base.css` (reset: `img{display:block;max-width:100%}`, box-sizing, etc.) y fix «window scroller» | Todo el CSS custom asume ese reset | Incluir un reset equivalente en `assets/critical.css` de Skeleton. |
| `snippets/theme-styles-variables.liquid` / `color-palette.liquid` → `--font-body--family`, `--font-heading--family` | CSS de header, cards, listing, PDP, carrito | Snippet `css-variables` en Skeleton (§2). |
| Snippets `format-price`, `add-to-cart-button-styles`, `contrast-override`, `spacing-style` | cards, PDP, carrito | Reescribir `format-price`; eliminar los otros. |
| `snippets/meta-tags.liquid` (modificado por BO: título/descr. SEO de home y canónico `bo_catalog.canonical_product`) | layout | Portar esa lógica al `meta-tags` de Skeleton. |
| `snippets/chat-drawer.liquid` (Shopify Inbox), `search-modal`, `quick-add-modal` | layout | Inbox: usar el app embed. Los otros no se usan en el flujo BO. |
| `assets/events.js` (`data-events-url` en `eme-recomendados`) | Atributo presente pero sin `import()` encontrado | Verificar y eliminar. |

---

## 4. Contratos que deben sobrevivir

- **Eventos** (tabla completa en `docs/AGENTS-BO.md §6`). Mínimo: `shopify:cart:lines-update`
  (con `promise`) → abre drawer; `eme:cart:open`, `eme:cart:updated`, `cart:updated`,
  `eme:cart:uncertain`; `eme:wishlist:toggle|updated|open`; `bo:cards:added`;
  `eme:pdp:show-media`; `bo:pdp:selection-state`. Opcional: renombrar a un solo prefijo
  (`bo:`) dejando alias durante una versión.
- **Almacenamiento**: conservar `eme_wishlist_v1` (wishlist de clientes reales) y las claves de
  densidad `bo-eme-density-d|m`, `bo-eme-image-mode`. Eliminar la migración legada
  `eme-recommended-wishlist` / `eme_recommended_migrated_v2` sólo tras confirmar que ya no hay datos.
- **Metafields / metaobjetos**: `custom.card_general|card_mujer|card_hombre`,
  `custom.grupo_de_productos` (metaobjeto → `productos`), `custom.preventa`,
  `bo_catalog.canonical_product`, `bo_catalog.release_at`, `bo_filters.seleccion`,
  `bo_filters.modalidad_compra`, `bo_details.calce`, `bo_conversion.size_guide`,
  `reviews.rating`, `reviews.rating_count`, `shopify.disclosure`. Colecciones `hombre`, `mujer`.
- **Fuente dinámica** en `templates/product.json`: `color_products` =
  `{{ product.metafields.custom.grupo_de_productos.value.productos.value }}`. Recrear en el
  bloque `color-picker`.

---

## 5. Templates JSON a portar

| Template | Secciones destino |
|---|---|
| `sections/header-group.json` | `header` (con todos los valores actuales de settings: ver `docs/SECTIONS.md`) |
| `sections/footer-group.json` | `footer` |
| `templates/index.json` | `hero` → `product-tabs` → `split-tiles` → `shop-the-look` → `price-tiles` → `display-banner` → `product-tabs` |
| `templates/collection.json` | `main-collection` (+ bloques `listing-pill`) |
| `templates/collection.bo-black.json` | `sale-catalog` |
| `templates/search.json` | `main-search` |
| `templates/product.json` | `main-product` (bloques) → `product-recommendations` |
| `templates/cart.json` | `main-cart` |
| `templates/page.b2b.json`, `page.contact.json`, `page.sobre-nosotros-eme.json` | `b2b`, `contact`, `about` |
| `404`, `article`, `blog`, `list-collections`, `page`, `password`, `gift_card.liquid` | Versiones mínimas de Skeleton con estilo BO |

Los **IDs de setting cambian** al pasar a bloques: los valores guardados en
`settings_data.json` / templates **no se migran solos**. Preparar un script que lea los JSON
actuales y genere los nuevos (o recargarlos a mano en el editor, siguiendo `docs/SECTIONS.md`).

---

## 6. Locales

- Storefront (`| t`): 117 claves usadas por código custom; **105 en `bo_conversion.*`** (ya
  presentes en los 34 `locales/*.json`) + Horizon: `actions.close`,
  `actions.continue_shopping`, `actions.log_in_html`, `content.price_regular`,
  `content.price_sale`, `products.product.adding_to_cart`, `products.product.sold_out`,
  `products.product.unavailable`. Copiar `bo_conversion` completo y esas 8 claves.
- Claves `sections.header.express_header|express_title|express_coverage|express_more`: hoy
  viven en el bloque `"locales"` del schema de `sections/header.liquid` → pasarlas a
  `locales/es.json` / `en.default.json`.
- Schemas: las secciones custom usan **etiquetas en español en el JSON** (sin `t:`). En Skeleton,
  decidir: mantener literal (más simple) o crear `locales/es.schema.json` + `en.default.schema.json`.
- Textos en JS (`bo-eme-card.js`, `bo-header-controller.js`: «Descuento», mensajes de error,
  etc.) → pasar por `data-*` desde Liquid con `| t`.
- Idiomas publicados: confirmar en Shopify Admin cuáles se usan antes de copiar los 34 archivos.

---

## 7. Orden de migración

0. **Preparación**: rama nueva y **tema nuevo no publicado** (no conectar a `main`, que hoy
   sincroniza el tema actual). Exportar `settings_data.json` y templates. Lista de apps / app
   embeds activos (Search & Discovery, reviews, Inbox, etc.).
1. **Base**: `layout/theme.liquid`, reset CSS, `css-variables` (fuentes Arimo, tokens BO),
   `settings_schema.json` (§2), locales (§6), `format-price`, `color-value`, `meta-tags` con la
   lógica SEO de BO. Theme check en 0.
2. **Product card** (`product-card` + `product-card.js`) y **home**: `hero`, `product-tabs`,
   `split-tiles`, `display-banner`, `price-tiles`, `shop-the-look`.
3. **Header** + **drawer de carrito** + wishlist + búsqueda (sin código de neutralización).
   Probar quick-add de card → drawer.
4. **Footer** (newsletter, WhatsApp).
5. **Listing**: colección, búsqueda, catálogo de ofertas (filtros Search & Discovery,
   densidad, carga infinita, restauración de scroll).
6. **PDP** por bloques + `product.js` con add-to-cart propio + recomendaciones.
7. **Carrito** (página) + estimación de despacho.
8. **Páginas**: B2B, contacto, sobre nosotros; 404/blog/artículo/password.
9. **Paridad y lanzamiento**: checklist §8 en desktop 1536px y móvil 390px, Lighthouse,
   theme check 0, revisión de SEO (títulos, canónicos, datos estructurados del PDP
   `output_structured_data`), luego publicar.

---

## 8. Checklist de paridad (marcar desktop 1536 / móvil 390)

**Global**
- [ ] / [ ] Arimo 500/700 cargada; sin FOUC ni logo gigante al cargar.
- [ ] / [ ] Gutters 16px, gap 12px, radios 4px, beige `#f1ede7`, azul oferta `rgb(20,44,230)`, compare-at negro 20 %.
- [ ] / [ ] La página hace scroll en `window` (sticky y restauración de scroll funcionan).
- [ ] / [ ] `prefers-reduced-motion` desactiva animaciones.

**Header**
- [ ] / [ ] Barra flotante vidrio (blanco 78 %, blur 26px), inset 16px, ticker 30px con texto y fondo de settings; en PDP fondo blanco sólido.
- [ ] / — Mega-menú (≥1024px): columnas destacadas/hombre/mujer/accesorios, promos, beneficios de pago.
- [ ] / [ ] Drawer móvil con pestañas Hombre/Mujer, link de campaña, cuenta, idioma.
- [ ] / [ ] Búsqueda a pantalla completa (atajo de teclado en desktop), resultados con cards.
- [ ] / [ ] Wishlist: guardar desde card/PDP, contador, drawer, quitar, persiste tras recargar (`eme_wishlist_v1`).
- [ ] / [ ] Carrito: abre al añadir (PDP, quick-add de card, recomendados), cambiar cantidad, eliminar, recomendaciones, barra envío gratis si hay umbral, `?cart=open` abre el drawer.
- [ ] / [ ] Envío express RM en el ticker sólo con país CL.

**Home**
- [ ] / [ ] Hero 100svh con wordmark y captions; imagen LCP con prioridad alta.
- [ ] / [ ] Grillas con pestañas (inactivas al 30 %), 4 / 2 columnas, «Ver todo».
- [ ] / [ ] Tiles Hombre/Mujer con botón vidrio (apilados 630px en móvil).
- [ ] / [ ] Shop the look (scroll-snap), regalos por precio, banner de texto gigante.

**Product card**
- [ ] / [ ] Imagen 3:4 sobre `#efefef`, segunda imagen al hover (desktop), badges, wishlist.
- [ ] / [ ] Título 14/12px una línea; precio 14/12px w700; oferta azul + tachado 20 %.
- [ ] / [ ] Puntos de color 10px desde grupo de productos.
- [ ] / [ ] Quick-add: tallas al hover (desktop) / botón «+» y bottom-sheet (móvil).

**Colección / búsqueda / ofertas**
- [ ] / [ ] Barra sticky con píldoras (scroll horizontal en móvil), densidad 2·4·6 / 1·2·3 persistida, foto modelo/producto.
- [ ] / [ ] Drawer de filtros y orden; chips activos; conteo.
- [ ] / [ ] Carga infinita / «Cargar más»; volver desde un producto restaura páginas y scroll.
- [ ] / [ ] Sin JS: paginación y filtros funcionan como links/formulario GET.

**PDP**
- [ ] / [ ] Desktop: miniaturas sticky, galería, panel de info sticky con scroll interno. Móvil: slider + tira de miniaturas.
- [ ] / [ ] Colores como miniaturas de productos hermanos; presentación hombre/mujer.
- [ ] / [ ] Tallas: seleccionada subrayada, agotadas grises tachadas, «Últ. unids», alternativas de talla.
- [ ] / [ ] Añadir sin talla muestra aviso; botón beige `#f1ede7` radio 4px; estados «Añadiendo…» / «no confirmado». (El PDP actual no renderiza botón de pago dinámico.)
- [ ] / [ ] Guía de tallas (tabla / imagen / medidas), acordeones, cuotas, WhatsApp, estimación de despacho.
- [ ] / [ ] Barra de compra sticky en móvil.
- [ ] / [ ] Recomendados con quick-add.

**Carrito (página)**: [ ] / [ ] líneas, descuentos, nota, estimación de despacho, iconos de pago, checkout.
**Footer**: [ ] / [ ] columnas, idiomas, newsletter popup (no aparece tras abrir carrito), WhatsApp flotante.
**Páginas**: [ ] / [ ] B2B (formulario), contacto, sobre nosotros, 404.
**Técnico**: [ ] theme check 0 · [ ] sin errores de consola · [ ] editor: re-render de cada sección sin listeners duplicados.

---

## 9. Riesgos

1. **Flujo de carrito acoplado a Horizon.** Hoy el PDP envía con el `product-form-component` de
   Horizon y el header escucha su `shopify:cart:lines-update` para abrir un drawer propio,
   mientras neutraliza el drawer nativo. En Skeleton no existe nada de eso: hay que escribir
   add-to-cart, drawer y página de carrito propios respetando el contrato de eventos
   (`promise`, estado «no confirmado» a 20 s, sin dobles envíos).
2. **Archivos monolíticos y configuración guardada.** `header.liquid` (101 KB, 90 settings) +
   `bo-header-controller.js` (118 KB) y el PDP (112 KB, ~65 settings, dos capas de CSS con
   `!important`). Al dividir en bloques cambian los IDs y **se pierde la configuración del
   editor** si no se migra con script o se recarga a mano.
3. **Contratos de datos.** Cards, PDP, badges y ordenamiento dependen de metafields/metaobjetos
   (`custom.card_*`, `custom.grupo_de_productos`, `bo_catalog.*`, `bo_filters.*`,
   `bo_conversion.size_guide`), de la fuente dinámica `color_products`, de las colecciones
   `hombre`/`mujer` y de los filtros de Search & Discovery. Si falta uno, el tema falla en
   silencio (cards sin colores, PDP sin presentación/guía).
4. **Supuestos globales de CSS/JS heredados de Horizon.** `--font-body--family`, reset de
   `base.css`, scroll en `window`, altura de header medida, `format-price` y settings de moneda.
   Sin ellos aparecen regresiones visuales sutiles (tipografía de sistema, imágenes inline,
   sticky roto).
5. **i18n, SEO y apps.** Etiquetas de schema en español literal, traducciones locales en el
   schema del header, textos en JS; personalizaciones SEO en `meta-tags.liquid` (título/descr.
   de home, canónico por `bo_catalog.canonical_product`), datos estructurados del PDP y app
   embeds (reviews, Inbox, filtros). Además, la integración GitHub ↔ `main` puede sincronizar
   trabajo a medias al tema conectado: trabajar en otra rama / tema.

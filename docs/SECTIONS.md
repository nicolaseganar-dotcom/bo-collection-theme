# SECTIONS.md — Secciones custom de BO COLLECTION

Referencia de **todas las secciones custom** (BO / EME) y de las secciones Horizon reescritas
por BO (`header`, `main-cart`): propósito, settings y bloques.

- Las tablas de settings/bloques se **generan automáticamente** parseando el JSON de cada
  `{% schema %}` (script Node fuera del repo; no editar a mano: regenerar). Generado el
  2026-12-11.
- Las etiquetas son las del editor (las secciones custom tienen etiquetas en español escritas en
  el JSON; las `t:` se resuelven con `locales/es.schema.json`). «default» vacío = sin default.
- «En uso en» se calcula leyendo `templates/*.json` y `sections/*-group.json`.
- Arquitectura y eventos: `docs/AGENTS-BO.md`. Migración: `docs/SKELETON-MIGRATION.md`.

## Resumen

| Sección | Nombre en editor | Propósito | En uso | Bloques |
|---|---|---|---|---|
| `header` | EME Header | Header flotante de vidrio estilo EME: ticker, navegación con mega-menú, drawer móvil, búsqueda a pantalla completa, drawer de carrito BO (con recomendaciones) y wishlist. JS: `assets/bo-header-controller.js`. | header-group | `collection_card` |
| `footer-bo-eme` | Footer BO estilo EME | Footer con columnas (políticas/general), redes, idioma, wordmark recortado, popup newsletter y botón WhatsApp flotante. | footer-group | — |
| `bo-banner` | BO · Hero EME | Hero a pantalla completa con wordmark gigante y dos captions; todo el hero es un link. Imagen LCP. | index | — |
| `bo-productos-edit` | BO · Grilla con pestañas | Grilla de cards con encabezado de pestañas («Título Mujer / Hombre»). | index (2.ª instancia off) | `tab` |
| `novedades-eme-horizon` | BO · Novedades | Segunda grilla de home; mismo snippet que la anterior. | index | `tab` |
| `bo-categorias` | BO · Hombre y Mujer | Dos tiles de imagen a altura completa con botón de vidrio «Ver todo …». | index | `category` |
| `bo-floating-looks` | BO · Shop the look | Pares de productos con fotos de prenda sola, carrusel scroll-snap. | index | `look` |
| `bo-navidad-regalos` | BO · Regalos por precio | Tiles 3:4 que enlazan a catálogo filtrado por precio (estacional). | index | `card` |
| `eme-back-in-stock-fixed` | BO · Banner texto gigante | Banner full-bleed con una palabra gigante blanca (216px). | index | `image_panel` |
| `eme-collection-reference` | BO · Colección EME | Página de colección: barra sticky de píldoras, densidad, filtros, grilla, carga infinita (snippet `bo-eme-listing`). | collection | `category` |
| `main-search-eme` | BO · Búsqueda EME | Resultados de búsqueda (sólo productos) con el mismo listing. | search | — |
| `bo-black-catalog` | BO · Catálogo de ofertas | Catálogo de ofertas ordenado por audiencia/tallas (`bo-mixed-order`), densidad y foto. | collection.bo-black | — |
| `eme-pdp-color-fixed` | Ficha de producto BO | PDP completa estilo EME (galería, colores, tallas, guía, compra, despacho, cuotas, WhatsApp, acordeones, sticky móvil). JS: `assets/bo-pdp.js`. | product | — |
| `eme-recomendados` | Recomendados EME Horizon | Grilla «Recomendado» bajo el PDP con quick-add y wishlist propios. | product | — |
| `main-cart` | Carrito BO Glass | Página /cart reescrita (estilo vidrio, estimación de despacho, iconos de pago). Archivo Horizon reemplazado. | cart | — |
| `bo-b2b-eme` | BO B2B Studio | Landing mayorista con formulario de contacto y beneficios. | page.b2b | `benefit` |
| `contacto-eme-studios` | Contacto estilo Eme | Página de contacto con formulario. | page.contact | — |
| `eme-sobre-nosotros` | Sobre nosotros · EME | Página «Sobre nosotros» editorial (11 tipos de bloque). | page.sobre-nosotros-eme | 11 tipos |
| `productos-estilo-eme` | BO · Productos estilo EME | **Legado**, sin uso. | — | `tab` |
| `grid-8-productos-horizon-auditado` | BO · Grilla 8 productos | **Legado**, apagada. | index (off) | `tab` |
| `eme-shop-the-look-auditado` | BO · Shop the look | **Legado**, apagada (reemplazada por `bo-floating-looks`). | index (off) | `look` |
| `bo-collection-description` | Descripción de colección | Sección sin uso (el snippet homónimo sí se usa en colecciones). | — | — |

---

## `sections/header.liquid`

- **Nombre en editor:** EME Header
- **En uso en:** sections/header-group.json
- **Meta:** tag=section, class=section-eme-header, max_blocks=12, enabled_on={"groups":["header"]}
- **Presets:** EME Header

### Settings (90)

| id | tipo | default | etiqueta | notas |
|---|---|---|---|---|
| `match_eme_header` | checkbox | true | Diseño de navegación EME |  |
| `nav_men` | collection |  | Colección de hombre en la navegación |  |
| `nav_women` | collection |  | Colección de mujer en la navegación |  |
| `hide_native_header` | checkbox | true | Ocultar header actual |  |
| `fixed_header` | checkbox | true | Header flotante |  |
| `auto_open_cart` | checkbox | true | Abrir carrito al añadir producto |  |
| `ticker_opacity` | range | 95 | Opacidad ticker superior | 0–100 paso 1 % |
| `nav_opacity` | range | 78 | Opacidad barra principal | 0–100 paso 1 % |
| `header_blur` | range | 18 | Desenfoque del header | 0–40 paso 1 px |
| `panel_opacity` | range | 88 | Opacidad menús y buscador | 0–100 paso 1 % |
| `panel_blur` | range | 22 | Desenfoque de paneles | 0–40 paso 1 px |
| `border_opacity` | range | 48 | Opacidad del borde | 0–100 paso 1 % |
| `overlay_opacity` | range | 13 | Oscurecimiento al abrir menú | 0–60 paso 1 % |
| `show_ticker` | checkbox | true | Mostrar ticker |  |
| `ticker_text` | text | ENVÍOS A TODO CHILE · SIEMPRE AGRADECIDOS | Texto ticker |  |
| `ticker_background` | color | #080808 | Color de fondo del ticker |  |
| `ticker_text_color` | color | #ffffff | Color de texto del ticker |  |
| `event_link_color` | color | #971c23 | Color del enlace de temporada |  |
| `logo` | image_picker |  | Logo |  |
| `logo_width` | range | 130 | Ancho logo | 80–230 paso 5 px |
| `shop_label` | text | Tienda | Texto tienda |  |
| `collections_label` | text | Colecciones | Texto colecciones |  |
| `collections_url` | url |  | Enlace página de colecciones |  |
| `mobile_secondary_link_1_label` | text | COLECCIÓN MUJER | Texto enlace móvil 1 |  |
| `mobile_secondary_link_1_url` | url |  | Enlace móvil 1 |  |
| `mobile_secondary_link_2_label` | text | FOOTWEAR STUDIO | Texto enlace móvil 2 |  |
| `mobile_secondary_link_2_url` | url |  | Enlace móvil 2 |  |
| `mobile_secondary_link_3_label` | text | COLECCIÓN COMPLETA | Texto enlace móvil 3 |  |
| `mobile_secondary_link_3_url` | url |  | Enlace móvil 3 |  |
| `archive_label` | text | Sample Archive | Texto archivo |  |
| `archive_url` | url |  | Link archivo |  |
| `about_label` | text | Sobre Nosotros | Texto nosotros |  |
| `about_url` | url |  | Link nosotros |  |
| `account_label` | text | Cuenta | Texto cuenta |  |
| `search_label` | text | Buscar | Texto buscar |  |
| `cart_label` | text | Carrito | Texto carrito |  |
| `show_wishlist` | checkbox | true | Mostrar favoritos |  |
| `wishlist_url` | url |  | Link favoritos |  |
| `show_language` | checkbox | true | Mostrar idioma |  |
| `search_categories_menu` | link_list |  | Menú categorías de búsqueda |  |
| `search_products_collection` | collection |  | Colección best sellers búsqueda |  |
| `search_card_badge` | text | BACK IN STOCK | Badge productos búsqueda |  |
| `cart_trust_text` | text | Cambios y devoluciones • Envíos a todo Chile • Compra segura | Texto de la barra de confianza |  |
| `cart_empty_menu` | link_list |  | Categorías del carrito vacío |  |
| `cart_free_shipping_threshold` | number | 0 | Envío gratis desde (monto) |  |
| `show_cart_recommendations` | checkbox | true | Mostrar productos recomendados |  |
| `cart_rec_title` | text | Completa tu pedido | Título recomendados |  |
| `cart_rec_limit` | range | 3 | Cantidad de recomendaciones | 1–10 paso 1 |
| `cart_smart_upsell_products` | product_list |  | Complementos del carrito |  |
| `cart_recommendations_collection` | collection |  | Colección de respaldo |  |
| `cart_recommended_products` | product_list |  | Productos recomendados |  |
| `show_featured_column` | checkbox | true | Mostrar columna Destacados |  |
| `show_men_column` | checkbox | true | Mostrar columna Hombre |  |
| `show_women_column` | checkbox | true | Mostrar columna Mujer |  |
| `show_accessories_column` | checkbox | true | Mostrar columna Accesorios |  |
| `show_column_titles` | checkbox | true | Mostrar títulos de columnas |  |
| `show_menu_promos` | checkbox | true | Mostrar imágenes del mega menú |  |
| `show_mobile_secondary` | checkbox | true | Mostrar enlaces secundarios móvil |  |
| `featured_menu` | link_list |  | Menú destacado |  |
| `featured_new_collection` | collection |  | Colección de novedades |  |
| `men_title` | text | Hombre | Título columna uno |  |
| `accessories_title` | text | Accesorios | Título columna accesorios |  |
| `accessories_menu` | link_list |  | Menú accesorios |  |
| `men_menu` | link_list |  | Menú columna uno |  |
| `women_title` | text | Mujer | Título columna dos |  |
| `women_menu` | link_list |  | Menú columna dos |  |
| `menu_promo_columns` | select | 2 | Cantidad de imágenes del menú | opciones: 1 / 2 |
| `promo_one_image` | image_picker |  | Imagen promo uno |  |
| `promo_one_title` | text | Camisetas | Título promo uno |  |
| `promo_one_collection` | collection |  | Colección imagen uno |  |
| `promo_one_url` | url |  | Link promo uno |  |
| `promo_two_image` | image_picker |  | Imagen promo dos |  |
| `promo_two_title` | text | Pantalones | Título promo dos |  |
| `promo_two_collection` | collection |  | Colección imagen dos |  |
| `promo_two_url` | url |  | Link promo dos |  |
| `show_payment_benefits` | checkbox | true | Mostrar beneficios de pago |  |
| `payment_heading` | text | Beneficios al pagar | Título de beneficios |  |
| `show_payment_mp` | checkbox | true | Mostrar Mercado Pago |  |
| `payment_mp_logo` | image_picker |  | Imagen de tarjetas Mercado Pago |  |
| `payment_mp_title` | text | Hasta 6 cuotas sin interés | Beneficio Mercado Pago |  |
| `payment_mp_note` | text | Con tarjetas participantes | Detalle Mercado Pago |  |
| `show_payment_venti` | checkbox | true | Mostrar Venti |  |
| `payment_venti_logo` | image_picker |  | Imagen de promoción Venti |  |
| `payment_venti_title` | text | 3 cuotas sin interés | Beneficio Venti |  |
| `payment_venti_note` | text | Con débito y crédito | Detalle Venti |  |
| `payment_terms_label` | text | Ver condiciones | Texto desplegable |  |
| `payment_terms` | richtext | Las cuotas disponibles dependen de tu tarjeta, banco y de… | Condiciones de los beneficios |  |
| `menu_media_max` | range | 520 | Ancho máximo por foto escritorio | 240–720 paso 20 px |
| `featured_primary_label` | text | Colecciones | Título grupo de colecciones |  |
| `featured_category_label` | text | Categorías | Título grupo de categorías |  |

### Bloques

#### Bloque `collection_card` — Tarjeta colección

| id | tipo | default | etiqueta | notas |
|---|---|---|---|---|
| `image` | image_picker |  | Imagen |  |
| `heading` | text | Nueva colección | Título |  |
| `subheading` | text | SS26 | Subtítulo |  |
| `url` | url |  | Link colección |  |

## `sections/footer-bo-eme.liquid`

- **Nombre en editor:** Footer BO estilo EME
- **En uso en:** sections/footer-group.json
- **Presets:** Footer BO estilo EME

### Settings (54)

| id | tipo | default | etiqueta | notas |
|---|---|---|---|---|
| `background_color` | color | #F1EDE7 | Fondo |  |
| `text_color` | color | #000000 | Texto |  |
| `mobile_box_color` | color | #EAE6DE | Fondo acordeones móvil |  |
| `wordmark_color` | color | #D2CBC0 | Color logo inferior |  |
| `focus_color` | color | #000000 | Color foco accesibilidad |  |
| `show_newsletter` | checkbox | true | Mostrar newsletter |  |
| `newsletter_title` | text | Suscríbete y obtén un 10% de descuento | Título |  |
| `newsletter_subtitle` | text | *tu código no será acumulable a otras promociones. | Texto secundario |  |
| `email_placeholder` | text | Correo electrónico | Placeholder correo |  |
| `submit_label` | text | Enviar | Etiqueta botón enviar |  |
| `success_message` | text | Gracias por suscribirte. | Mensaje de éxito |  |
| `show_consent` | checkbox | true | Mostrar privacidad |  |
| `consent_before` | text | He leído y acepto la | Texto privacidad |  |
| `consent_link` | text | Política de Privacidad | Texto enlace privacidad |  |
| `privacy_url` | url |  | URL privacidad |  |
| `general_menu` | link_list |  | Menú general |  |
| `policies_menu` | link_list |  | Menú políticas |  |
| `social_menu` | link_list |  | Menú redes sociales |  |
| `desktop_policies_title` | text | POLÍTICAS | Políticas desktop |  |
| `desktop_general_title` | text | GENERAL | General desktop |  |
| `desktop_social_title` | text | RRSS | Redes desktop |  |
| `mobile_general_title` | text | BOCOLLECTION | Título móvil uno |  |
| `mobile_policies_title` | text | POLÍTICAS | Título móvil dos |  |
| `mobile_social_title` | text | SOCIAL | Título móvil tres |  |
| `single_open_mobile` | checkbox | true | Un acordeón abierto a la vez |  |
| `legal_url` | url |  | Canal legal |  |
| `help_url` | url |  | Centro de ayuda |  |
| `cookies_url` | url |  | Cookies |  |
| `contact_url` | url |  | Contacto |  |
| `instagram_url` | url |  | Instagram |  |
| `youtube_url` | url |  | YouTube |  |
| `tiktok_url` | url |  | TikTok |  |
| `whatsapp_url` | url |  | WhatsApp |  |
| `show_wordmark` | checkbox | true | Mostrar logo inferior |  |
| `wordmark_image` | image_picker |  | Logo horizontal |  |
| `wordmark_alt` | text | BO COLLECTION | Texto alternativo logo |  |
| `wordmark_text` | text | BO COLLECTION | Logo de texto |  |
| `wordmark_mobile_scale` | range | 100 | Tamaño BO COLLECTION móvil | 60–140 paso 5 % |
| `wordmark_desktop_scale` | range | 100 | Tamaño BO COLLECTION desktop | 60–140 paso 5 % |
| `wordmark_word_spacing` | range | 10 | Espacio entre BO y COLLECTION | 0–30 paso 1 % |
| `show_languages` | checkbox | true | Mostrar idiomas |  |
| `show_copyright` | checkbox | true | Mostrar copyright |  |
| `copyright_text` | text | BOCOLLECTION | Marca del copyright |  |
| `show_reviews_tab` | checkbox | false | Mostrar enlace lateral de reseñas |  |
| `reviews_label` | text | REVIEWS | Texto superior |  |
| `reviews_brand` | text | BOCOLLECTION | Texto inferior |  |
| `reviews_url` | url |  | Enlace pestaña |  |
| `newsletter_popup_enabled` | checkbox | true | Activar popup de suscripción con 10% BOCLUB |  |
| `popup_image` | image_picker |  | Imagen del popup |  |
| `popup_image_mobile` | image_picker |  | Imagen alternativa para celular |  |
| `popup_logo` | image_picker |  | Logo del popup |  |
| `popup_preview` | checkbox | false | Previsualizar popup en el editor |  |
| `whatsapp_help_enabled` | checkbox | false | Mostrar botón discreto de WhatsApp |  |
| `whatsapp_number` | text |  | Número de WhatsApp |  |

## `sections/bo-banner.liquid`

- **Nombre en editor:** BO · Hero EME
- **Contrato (texto del archivo):** EME-style full-bleed hero: viewport-height image (separate mobile crop), a giant wordmark-style headline and two small captions under it. No button: the whole hero is one link. The image is the LCP element (eager, fetchpriority high).
- **En uso en:** templates/index.json
- **Meta:** tag=section, class=bo-eme-section
- **Presets:** BO · Hero EME

### Settings (13)

| id | tipo | default | etiqueta | notas |
|---|---|---|---|---|
| `image_desktop` | image_picker |  | Imagen escritorio |  |
| `image_mobile` | image_picker |  | Imagen móvil |  |
| `link` | url |  | Enlace del hero |  |
| `link_label` | text | Ver regalos de Navidad | Texto accesible del enlace |  |
| `heading` | text | BO COLLECTION | Titular gigante |  |
| `eyebrow` | text | Navidad 2026 | Texto inferior izquierdo |  |
| `caption_right` | text | Envío express RM | Texto inferior derecho |  |
| `content_position` | select | center | Posición del texto | opciones: center / bottom |
| `heading_scale` | range | 9.5 | Tamaño titular (escritorio) | 4–20 paso 0.5 vw |
| `heading_size` | range | 200 | Tamaño máximo titular | 60–320 paso 4 px |
| `heading_scale_mobile` | range | 15 | Tamaño titular (móvil) | 8–30 paso 0.5 vw |
| `text_color` | color | #ffffff | Color del texto |  |
| `overlay_opacity` | range | 0 | Oscurecer imagen | 0–60 paso 5 % |

## `sections/bo-productos-edit.liquid`

- **Nombre en editor:** BO · Grilla con pestañas
- **Contrato (texto del archivo):** EME product grid with tab heading ("Regalos más pedidos Todo / Mujer / Hombre"). Cards come from snippets/bo-eme-card.
- **En uso en:** templates/index.json, templates/index.json (desactivada)
- **Meta:** tag=section, class=bo-eme-section
- **Presets:** BO · Grilla con pestañas

### Settings (17)

| id | tipo | default | etiqueta | notas |
|---|---|---|---|---|
| `heading` | text | Regalos más pedidos | Título |  |
| `collection` | collection |  | Colección (sin pestañas) |  |
| `card_presentation` | select | auto | Fotos de las tarjetas | opciones: auto / general / mujer / hombre |
| `product_limit` | range | 8 | Productos por pestaña | 4–24 paso 4 |
| `show_view_all` | checkbox | true | Mostrar enlace "Ver todo" |  |
| `view_all_text` | text | Ver todo | Texto del enlace |  |
| `view_all_url` | url |  | Enlace "Ver todo" (sin pestañas) |  |
| `enable_quick_add` | checkbox | true | Añadir rápido con tallas |  |
| `show_badge` | checkbox | true | Mostrar etiquetas |  |
| `badge_text` | text | NUEVO | Texto etiqueta novedad |  |
| `new_days` | range | 30 | Días como novedad | 0–90 paso 5 d |
| `show_automatic_discount` | checkbox | true | Mostrar % de descuento |  |
| `discount_badge_format` | text | [porcentaje]% OFF | Formato etiqueta descuento |  |
| `padding_top` | range | 8 | Margen superior | 0–120 paso 4 px |
| `padding_bottom` | range | 40 | Margen inferior | 0–120 paso 4 px |
| `mobile_padding_top` | range | 8 | Margen superior móvil | 0–120 paso 4 px |
| `mobile_padding_bottom` | range | 32 | Margen inferior móvil | 0–120 paso 4 px |

### Bloques

#### Bloque `tab` — Pestaña (límite 4)

| id | tipo | default | etiqueta | notas |
|---|---|---|---|---|
| `label` | text |  | Nombre |  |
| `collection` | collection |  | Colección |  |
| `view_all_url` | url |  | Enlace "Ver todo" |  |
| `card_presentation` | select | auto | Fotos de las tarjetas | opciones: auto / general / mujer / hombre |

## `sections/novedades-eme-horizon.liquid`

- **Nombre en editor:** BO · Novedades
- **Contrato (texto del archivo):** Second EME home product grid ("Nueva colección"), same tab grid and cards as bo-productos-edit.
- **En uso en:** templates/index.json
- **Meta:** tag=section, class=bo-eme-section
- **Presets:** BO · Novedades

### Settings (17)

| id | tipo | default | etiqueta | notas |
|---|---|---|---|---|
| `heading` | text | Nueva colección | Título |  |
| `collection` | collection |  | Colección (sin pestañas) |  |
| `card_presentation` | select | auto | Fotos de las tarjetas | opciones: auto / general / mujer / hombre |
| `product_limit` | range | 8 | Productos por pestaña | 4–24 paso 4 |
| `show_view_all` | checkbox | true | Mostrar enlace "Ver todo" |  |
| `view_all_text` | text | Ver todo | Texto del enlace |  |
| `view_all_url` | url |  | Enlace "Ver todo" (sin pestañas) |  |
| `enable_quick_add` | checkbox | true | Añadir rápido con tallas |  |
| `show_badge` | checkbox | true | Mostrar etiquetas |  |
| `badge_text` | text | NUEVO | Texto etiqueta novedad |  |
| `new_days` | range | 30 | Días como novedad | 0–90 paso 5 d |
| `show_automatic_discount` | checkbox | true | Mostrar % de descuento |  |
| `discount_badge_format` | text | [porcentaje]% OFF | Formato etiqueta descuento |  |
| `padding_top` | range | 8 | Margen superior | 0–120 paso 4 px |
| `padding_bottom` | range | 40 | Margen inferior | 0–120 paso 4 px |
| `mobile_padding_top` | range | 8 | Margen superior móvil | 0–120 paso 4 px |
| `mobile_padding_bottom` | range | 32 | Margen inferior móvil | 0–120 paso 4 px |

### Bloques

#### Bloque `tab` — Pestaña (límite 4)

| id | tipo | default | etiqueta | notas |
|---|---|---|---|---|
| `label` | text |  | Nombre |  |
| `collection` | collection |  | Colección |  |
| `view_all_url` | url |  | Enlace "Ver todo" |  |
| `card_presentation` | select | auto | Fotos de las tarjetas | opciones: auto / general / mujer / hombre |

## `sections/bo-categorias.liquid`

- **Nombre en editor:** BO · Hombre y Mujer
- **Contrato (texto del archivo):** EME split tiles: full-height image tiles side by side on desktop (stacked on mobile), each a link to a collection with a glass button ("Ver todo Mujer") at the bottom centre.
- **En uso en:** templates/index.json
- **Meta:** tag=section, class=bo-eme-section, max_blocks=3
- **Presets:** BO · Hombre y Mujer

### Settings (3)

| id | tipo | default | etiqueta | notas |
|---|---|---|---|---|
| `accessibility_label` | text | Comprar por colección | Nombre accesible de la sección |  |
| `text_color` | color | #ffffff | Color del texto |  |
| `overlay_opacity` | range | 0 | Oscurecer imagen | 0–60 paso 5 % |

### Bloques

#### Bloque `category` — Mosaico

| id | tipo | default | etiqueta | notas |
|---|---|---|---|---|
| `title` | text | Mujer | Nombre |  |
| `button_label` | text | Ver todo | Texto del botón |  |
| `collection` | collection |  | Colección |  |
| `custom_link` | url |  | Enlace personalizado |  |
| `desktop_image` | image_picker |  | Imagen escritorio |  |
| `mobile_image` | image_picker |  | Imagen móvil |  |
| `image_position` | select | center center | Encuadre | opciones: center top / center center / center bottom |

## `sections/bo-floating-looks.liquid`

- **Nombre en editor:** BO · Shop the look
- **Contrato (texto del archivo):** Merchants pair two products with dedicated garment-only photos. Each complete pair is a scroll-snap stop. No product photo is substituted.
- **En uso en:** templates/index.json
- **Meta:** max_blocks=8
- **Presets:** BO · Shop the look

### Settings (3)

| id | tipo | default | etiqueta | notas |
|---|---|---|---|---|
| `title` | text | Shop the look | Título |  |
| `previous_label` | text | Look anterior | Texto accesible flecha anterior |  |
| `next_label` | text | Look siguiente | Texto accesible flecha siguiente |  |

### Bloques

#### Bloque `look` — Look

| id | tipo | default | etiqueta | notas |
|---|---|---|---|---|
| `name` | text |  | Nombre del look |  |
| `outer_product` | product |  | Prenda principal |  |
| `outer_photo` | image_picker |  | Foto de la prenda principal |  |
| `inner_product` | product |  | Segunda prenda |  |
| `inner_photo` | image_picker |  | Foto de la segunda prenda |  |

## `sections/bo-navidad-regalos.liquid`

- **Nombre en editor:** BO · Regalos por precio
- **Contrato (texto del archivo):** Christmas gifts by price in EME language: 22px heading row with "Ver todo", then image tiles (3:4, radius 4px) each linking to a filtered catalogue (e.g. price ≤ $19.990) with the price as a white headline and a glass button. Mobile: swipeable row.
- **En uso en:** templates/index.json
- **Meta:** tag=section, class=bo-eme-section, max_blocks=4
- **Presets:** BO · Regalos por precio

### Settings (10)

| id | tipo | default | etiqueta | notas |
|---|---|---|---|---|
| `heading` | text | Regalos por precio | Título |  |
| `text` | text |  | Bajada |  |
| `view_all_label` | text | Ver todo | Texto del enlace |  |
| `view_all_url` | url |  | Enlace |  |
| `background` | color | #ffffff | Fondo |  |
| `text_color` | color | #000000 | Texto |  |
| `card_background` | color | #efefef | Fondo de imagen |  |
| `image_scrim` | range | 40 | Sombra bajo el texto | 0–80 paso 5 % |
| `padding_top` | range | 24 | Margen superior | 0–120 paso 4 px |
| `padding_bottom` | range | 40 | Margen inferior | 0–120 paso 4 px |

### Bloques

#### Bloque `card` — Rango de precio

| id | tipo | default | etiqueta | notas |
|---|---|---|---|---|
| `image` | image_picker |  | Imagen |  |
| `heading` | text | Hasta $19.990 | Precio |  |
| `text` | text | Poleras y básicos | Bajada |  |
| `link` | url |  | Enlace |  |
| `link_label` | text | Ver regalos | Texto del botón |  |

## `sections/eme-back-in-stock-fixed.liquid`

- **Nombre en editor:** BO · Banner texto gigante
- **Contrato (texto del archivo):** EME "Back in Stock" display banner: full-bleed image with one giant white word (216px on a 1536px screen, scaled with the viewport). The whole banner links to the image panel link.
- **En uso en:** templates/index.json
- **Meta:** tag=section, class=bo-eme-section, max_blocks=1
- **Presets:** BO · Banner texto gigante

### Settings (5)

| id | tipo | default | etiqueta | notas |
|---|---|---|---|---|
| `title` | text | Ver catálogo | Texto gigante |  |
| `title_color` | color | #ffffff | Color del texto |  |
| `title_size` | select | l | Tamaño del texto | opciones: l / m / s |
| `overlay_opacity` | range | 15 | Oscurecer imagen | 0–60 paso 5 % |
| `background_color` | color | #e6dfdc | Color de fondo (sin imagen) |  |

### Bloques

#### Bloque `image_panel` — Imagen

| id | tipo | default | etiqueta | notas |
|---|---|---|---|---|
| `desktop_image` | image_picker |  | Imagen escritorio |  |
| `mobile_image` | image_picker |  | Imagen móvil |  |
| `link` | url |  | Enlace |  |
| `link_label` | text | Ver catálogo completo | Texto accesible del enlace |  |
| `image_position` | select | center center | Encuadre | opciones: center top / center center / center bottom |

## `sections/eme-collection-reference.liquid`

- **Nombre en editor:** BO · Colección EME
- **Contrato (texto del archivo):** EME collection page: sticky pill bar, density / photo toggles, filter drawer, title + count, bo-eme-card grid with infinite scroll or "Cargar más" (plain pagination without JS). All markup lives in snippets/bo-eme-listing; this section resolves the collection context.
- **En uso en:** templates/collection.json
- **Meta:** tag=section, class=bo-eme-section, enabled_on={"templates":["collection"]}
- **Presets:** BO · Colección EME

### Settings (32)

| id | tipo | default | etiqueta | notas |
|---|---|---|---|---|
| `show_pills` | checkbox | true | Mostrar categorías (pills) |  |
| `pills_menu` | link_list |  | Menú de categorías |  |
| `sticky_top` | range | 92 | Distancia fija bajo el header (escritorio) | 0–200 paso 2 px |
| `sticky_top_mobile` | range | 92 | Distancia fija bajo el header (móvil) | 0–200 paso 2 px |
| `show_filters` | checkbox | true | Mostrar filtros y orden |  |
| `show_view_controls` | checkbox | true | Mostrar vista (2/4/6) y tipo de foto |  |
| `default_view` | select | 4 | Columnas en escritorio | opciones: 2 / 4 / 6 |
| `mobile_columns` | select | 2 | Columnas en móvil | opciones: 1 / 2 / 3 |
| `products_per_page` | range | 24 | Productos por página | 12–48 paso 4 |
| `load_mode` | select | infinite | Más productos | opciones: infinite / button |
| `card_image_context` | select | auto | Fotos de las tarjetas | opciones: auto / general / mujer / hombre |
| `enable_quick_add` | checkbox | true | Añadir rápido con tallas |  |
| `show_wishlist` | checkbox | true | Mostrar guardar (favoritos) |  |
| `show_badges` | checkbox | true | Mostrar etiquetas |  |
| `badge_text` | text | NUEVO | Texto etiqueta novedad |  |
| `new_days` | range | 30 | Días como novedad | 0–90 paso 5 d |
| `show_automatic_discount` | checkbox | true | Mostrar % de descuento |  |
| `discount_badge_format` | text | [porcentaje]% OFF | Formato etiqueta descuento |  |
| `text_all_title` | text | Todos los productos | Título de la colección "todos los productos" |  |
| `text_filter` | text | Filtrar | Botón filtrar |  |
| `text_drawer_title` | text | Filtrar y ordenar | Título del panel de filtros |  |
| `text_sort` | text | Ordenar por | Título del orden |  |
| `text_price_min` | text | Desde ($) | Precio mínimo |  |
| `text_price_max` | text | Hasta ($) | Precio máximo |  |
| `text_reset` | text | Borrar filtros | Borrar filtros |  |
| `text_submit` | text | Ver | Botón ver resultados |  |
| `text_shown` | text | [mostrados] de [total] | Productos mostrados |  |
| `text_previous` | text | Página anterior | Página anterior |  |
| `text_catalog` | text | Ver todo el catálogo | Enlace al catálogo |  |
| `text_per_row` | text | por fila | Texto accesible de columnas |  |
| `text_photo_model` | text | Fotos con modelo | Texto accesible foto modelo |  |
| `text_photo_product` | text | Fotos de producto | Texto accesible foto producto |  |

### Bloques

#### Bloque `category` — Categoría

| id | tipo | default | etiqueta | notas |
|---|---|---|---|---|
| `label` | text |  | Nombre |  |
| `category_collection` | collection |  | Colección |  |
| `custom_link` | url |  | Enlace personalizado |  |
| `link_all_products` | checkbox | false | Enlazar a todos los productos |  |

## `sections/main-search-eme.liquid`

- **Nombre en editor:** BO · Búsqueda EME
- **Contrato (texto del archivo):** Search results in the same EME listing as collections (cards, density, photo toggle, filters, sorting, load more). Results are limited to products (type=product).
- **En uso en:** templates/search.json
- **Meta:** tag=section, class=bo-eme-section, enabled_on={"templates":["search"]}
- **Presets:** BO · Búsqueda EME

### Settings (36)

| id | tipo | default | etiqueta | notas |
|---|---|---|---|---|
| `show_pills` | checkbox | true | Mostrar categorías (pills) |  |
| `heading` | text | Buscar | Título sin búsqueda |  |
| `pills_menu` | link_list |  | Menú de categorías |  |
| `sticky_top` | range | 92 | Distancia fija bajo el header (escritorio) | 0–200 paso 2 px |
| `sticky_top_mobile` | range | 92 | Distancia fija bajo el header (móvil) | 0–200 paso 2 px |
| `show_filters` | checkbox | true | Mostrar filtros y orden |  |
| `show_view_controls` | checkbox | true | Mostrar vista (2/4/6) y tipo de foto |  |
| `default_view` | select | 4 | Columnas en escritorio | opciones: 2 / 4 / 6 |
| `mobile_columns` | select | 2 | Columnas en móvil | opciones: 1 / 2 / 3 |
| `products_per_page` | range | 24 | Productos por página | 12–48 paso 4 |
| `load_mode` | select | infinite | Más productos | opciones: infinite / button |
| `card_image_context` | select | auto | Fotos de las tarjetas | opciones: auto / general / mujer / hombre |
| `enable_quick_add` | checkbox | true | Añadir rápido con tallas |  |
| `show_wishlist` | checkbox | true | Mostrar guardar (favoritos) |  |
| `show_badges` | checkbox | true | Mostrar etiquetas |  |
| `badge_text` | text | NUEVO | Texto etiqueta novedad |  |
| `new_days` | range | 30 | Días como novedad | 0–90 paso 5 d |
| `show_automatic_discount` | checkbox | true | Mostrar % de descuento |  |
| `discount_badge_format` | text | [porcentaje]% OFF | Formato etiqueta descuento |  |
| `text_search_placeholder` | text | Buscar | Buscador: texto de ayuda |  |
| `text_search_button` | text | Buscar | Buscador: botón |  |
| `text_no_results` | text | No encontramos productos para “[terminos]”. Prueba con ot… | Sin resultados |  |
| `text_prompt` | text | Escribe lo que buscas: poleras, hoodies, pantalones… | Búsqueda vacía |  |
| `text_filter` | text | Filtrar | Botón filtrar |  |
| `text_drawer_title` | text | Filtrar y ordenar | Título del panel de filtros |  |
| `text_sort` | text | Ordenar por | Título del orden |  |
| `text_price_min` | text | Desde ($) | Precio mínimo |  |
| `text_price_max` | text | Hasta ($) | Precio máximo |  |
| `text_reset` | text | Borrar filtros | Borrar filtros |  |
| `text_submit` | text | Ver | Botón ver resultados |  |
| `text_shown` | text | [mostrados] de [total] | Productos mostrados |  |
| `text_previous` | text | Página anterior | Página anterior |  |
| `text_catalog` | text | Ver todo el catálogo | Enlace al catálogo |  |
| `text_per_row` | text | por fila | Texto accesible de columnas |  |
| `text_photo_model` | text | Fotos con modelo | Texto accesible foto modelo |  |
| `text_photo_product` | text | Fotos de producto | Texto accesible foto producto |  |

## `sections/bo-black-catalog.liquid`

- **Nombre en editor:** BO · Catálogo de ofertas
- **Contrato (texto del archivo):** BO campaign assortment. Each price, photograph and destination use the same purchasable variant.
- **En uso en:** templates/collection.bo-black.json

### Settings (5)

| id | tipo | default | etiqueta | notas |
|---|---|---|---|---|
| `title` | text | Ofertas | Título |  |
| `all_collection` | collection |  | Colección completa |  |
| `categories` | collection_list |  | Categorías de la barra |  |
| `empty` | text | Por ahora no hay ofertas disponibles. | Catálogo vacío |  |
| `empty_budget` | text | Por ahora no hay prendas disponibles en este rango. | Presupuesto sin ofertas |  |

## `sections/eme-pdp-color-fixed.liquid`

- **Nombre en editor:** Ficha de producto BO
- **En uso en:** templates/product.json
- **Meta:** tag=section, class=section-eme-product, enabled_on={"templates":["product"]}
- **Presets:** Eme PDP · Horizon

### Settings (64)

| id | tipo | default | etiqueta | notas |
|---|---|---|---|---|
| `show_saving_percent` | checkbox | true | Mostrar porcentaje de ahorro |  |
| `reserve_header_space` | checkbox | true | Reservar espacio para header solo en producto |  |
| `header_safe_gap` | range | 12 | Aire bajo el header | 0–40 paso 1 px |
| `show_breadcrumb` | checkbox | true | Mostrar breadcrumb |  |
| `hide_theme_announcement` | checkbox | true | Ocultar barra superior solo en esta PDP |  |
| `home_url` | url |  | Enlace Home |  |
| `home_label` | text | Home | Texto Home |  |
| `output_structured_data` | checkbox | true | Emitir datos estructurados del producto |  |
| `desktop_media_scale` | range | 88 | Escala de imagen escritorio (sin recorte) | 70–100 paso 1 % |
| `mobile_media_scale` | range | 92 | Escala de imagen móvil (sin recorte) | 72–100 paso 1 % |
| `model_info` | richtext | Modelo (hombre) 192 cm de altura y talla 42Modelo (mujer)… | Información de modelo |  |
| `color_products` | product_list |  | Productos del mismo modelo en otros colores |  |
| `size_option_display` | select | original | Mostrar nombre de talla como | opciones: original / size / talla |
| `size_guide_dynamic_image` | image_picker |  | Imagen guía desktop |  |
| `size_guide_dynamic_image_mobile` | image_picker |  | Imagen móvil guía (opcional) |  |
| `size_guide_modal_title` | text | Guía de tallas | Título ventana guía |  |
| `show_low_stock` | checkbox | true | Mostrar últimas unidades |  |
| `low_stock_threshold` | range | 5 | Límite últimas unidades | 1–20 paso 1 |
| `low_stock_label` | text | Últ. unids | Texto últimas unidades |  |
| `add_label` | text | Añadir al carrito | Texto añadir |  |
| `soldout_label` | text | Agotado | Texto agotado |  |
| `added_label` | text | Producto añadido al carrito | Texto añadido |  |
| `add_button_animation` | select | bounce | Animación del botón | opciones: none / bounce / pulse / shake / lift |
| `add_button_animation_duration` | range | 500 | Duración animación | 300–900 paso 50 ms |
| `gift_note` | text |  | Mensaje de temporada |  |
| `show_payment_options` | checkbox | true | Mostrar opciones de pago |  |
| `show_payment_mp` | checkbox | false | Mostrar Mercado Pago |  |
| `payment_mp_title` | text | Hasta 6 cuotas sin interés | Beneficio Mercado Pago |  |
| `payment_mp_detail` | text | Con tarjetas de crédito participantes | Detalle Mercado Pago |  |
| `payment_mp_image` | image_picker |  | Banner Mercado Pago (opcional) |  |
| `show_payment_venti` | checkbox | false | Mostrar Venti |  |
| `payment_venti_title` | text | 3 cuotas sin interés | Beneficio Venti |  |
| `payment_venti_detail` | text | Con tarjetas de débito y crédito | Detalle Venti |  |
| `payment_venti_image` | image_picker |  | Banner Venti (opcional) |  |
| `payment_terms` | text | Sujeto a condiciones del proveedor y disponibilidad en el… | Condiciones del pago |  |
| `show_whatsapp` | checkbox | true | Mostrar botón de WhatsApp |  |
| `whatsapp_number` | text |  | Número de WhatsApp |  |
| `whatsapp_brand` | text | INYECTAOS INC. | Texto superior |  |
| `whatsapp_text` | text | ¿TIENES DUDAS? ESCRÍBENOS | Texto principal |  |
| `whatsapp_text_font` | font_picker | assistant_n4 | Tipografía |  |
| `whatsapp_text_size` | range | 13 | Tamaño escritorio | 10–24 paso 1 px |
| `whatsapp_text_size_mobile` | range | 12 | Tamaño móvil | 9–22 paso 1 px |
| `whatsapp_text_weight` | select | 800 | Grosor | opciones: 400 / 500 / 600 / 700 / 800 / 900 |
| `whatsapp_text_letter_spacing` | range | -0.4 | Espaciado entre letras | -1–2 paso 0.1 px |
| `whatsapp_text_line_height` | range | 110 | Altura de línea | 90–150 paso 5 % |
| `whatsapp_text_transform` | select | uppercase | Mayúsculas | opciones: uppercase / none |
| `whatsapp_status` | text | Escríbenos | Texto de estado (sin afirmar disponibilidad en vivo) |  |
| `whatsapp_message` | text | Hola, tengo una consulta sobre: | Mensaje inicial |  |
| `whatsapp_color` | color | #21C45D | Color botón WhatsApp |  |
| `open_first_accordion` | checkbox | false | Abrir primer acordeón |  |
| `details_heading` | text | Detalles del producto | Título detalles |  |
| `use_product_description` | checkbox | true | Usar descripción del producto |  |
| `details_text` | richtext | Agrega aquí los detalles principales del producto. | Texto detalles alternativo |  |
| `care_heading` | text | Guía de cuidado de ropa | Título cuidados |  |
| `care_text` | richtext | Revisa la etiqueta interior antes de lavar. Lava con colo… | Texto cuidados |  |
| `shipping_heading` | text | Envíos y devoluciones | Título envíos |  |
| `shipping_text` | richtext | Las opciones y costos de despacho se informan en el check… | Texto envíos |  |
| `canvas_color` | color | #f1f1f1 | Fondo galería |  |
| `panel_color` | color | #ffffff | Fondo ficha |  |
| `text_color` | color | #0b0b0b | Color texto |  |
| `muted_color` | color | #9a9a9a | Color secundario |  |
| `line_color` | color | #e8e8e8 | Color líneas |  |
| `button_color` | color | #efebe5 | Fondo botón |  |
| `button_text_color` | color | #0b0b0b | Texto botón |  |

## `sections/eme-recomendados.liquid`

- **Nombre en editor:** Recomendados EME Horizon
- **En uso en:** templates/product.json
- **Presets:** Recomendados EME Horizon

### Settings (17)

| id | tipo | default | etiqueta | notas |
|---|---|---|---|---|
| `heading` | text | Recomendado | Título |  |
| `product_source` | select | automatic | Productos | opciones: automatic / collection |
| `collection` | collection |  | Colección elegida o respaldo |  |
| `products_to_show` | range | 10 | Productos a mostrar | 1–10 paso 1 |
| `enable_quick_add` | checkbox | true | Activar añadir rápido |  |
| `open_cart_after_add` | checkbox | true | Abrir carrito al añadir |  |
| `show_wishlist` | checkbox | true | Mostrar guardar en escritorio |  |
| `show_swatches` | checkbox | true | Mostrar colores en escritorio |  |
| `show_badges` | checkbox | true | Mostrar etiquetas |  |
| `show_automatic_discount` | checkbox | false | Mostrar porcentaje de descuento |  |
| `discount_badge_background` | color | #ffffff | Fondo descuento |  |
| `discount_badge_text` | color | #000000 | Texto descuento |  |
| `section_background` | color | #efefef | Fondo exterior |  |
| `shell_background` | color | #ffffff | Fondo interior |  |
| `card_background` | color | #efefef | Fondo de imagen |  |
| `text_color` | color | #000000 | Texto |  |
| `sale_price_color` | color | #142ce6 | Precio con descuento |  |

## `sections/main-cart.liquid`

- **Nombre en editor:** Carrito BO Glass
- **Contrato (texto del archivo):** BO Collection Glass — sección única para la página /cart. Reemplaza el contenido de la sección original; conserva su nombre de archivo. Los estilos del lateral incluidos se aplican mientras esta sección está cargada. Requiere los bloques y snippets nativos existentes del tema, igual que el original.
- **En uso en:** templates/cart.json
- **Meta:** disabled_on={"groups":["header","footer"]}

### Settings (15)

| id | tipo | default | etiqueta | notas |
|---|---|---|---|---|
| `bo_canvas` | color | #ffffff | Fondo Glass |  |
| `section_width` | select | full-width | Ancho | opciones: page-width / full-width |
| `background_color` | color | #f1efeb | Fondo de página |  |
| `text_color` | color | #171717 | Texto |  |
| `header_gap` | range | 8 | Aire bajo el header | 0–100 paso 2 px |
| `continue_link` | url |  | Enlace para seguir comprando |  |
| `summary_message` | text | El envío se confirma al ingresar tu dirección. | Texto bajo checkout |  |
| `trust_one` | text | Envíos a todo Chile | Beneficio 1 |  |
| `trust_two` | text | Pago seguro | Beneficio 2 |  |
| `trust_three` | text | BO COLLECTION | Beneficio 3 |  |
| `payment_image` | image_picker |  | Imagen de promociones o tarjetas |  |
| `payment_caption` | text | Medios de pago | Texto sobre la imagen |  |
| `payment_alt` | text | Medios de pago disponibles | Texto alternativo |  |
| `padding-block-start` | range | 10 | Espacio superior | 0–80 paso 2 px |
| `padding-block-end` | range | 64 | Espacio inferior | 0–120 paso 2 px |

### Bloques

- `@theme` (acepta bloques de tema)

- `@app` (acepta bloques de apps)

#### Bloque `text` — 

_Sin settings._

#### Bloque `icon` — 

_Sin settings._

#### Bloque `image` — 

_Sin settings._

#### Bloque `button` — 

_Sin settings._

#### Bloque `video` — 

_Sin settings._

#### Bloque `group` — 

_Sin settings._

#### Bloque `spacer` — 

_Sin settings._

## `sections/bo-b2b-eme.liquid`

- **Nombre en editor:** BO B2B Studio
- **En uso en:** templates/page.b2b.json
- **Meta:** tag=section, class=section-bo-wholesale, max_blocks=12
- **Presets:** BO B2B Studio

### Settings (40)

| id | tipo | default | etiqueta | notas |
|---|---|---|---|---|
| `image_desktop` | image_picker |  | Imagen de computadora |  |
| `image_mobile` | image_picker |  | Imagen de celular |  |
| `image_position_desktop` | select | center center | Posición imagen desktop | opciones: left center / center center / right center / center top / center bottom |
| `image_position_mobile` | select | center center | Posición imagen móvil | opciones: left center / center center / right center / center top / center bottom |
| `reserve_header_space` | checkbox | true | Reservar espacio para header flotante |  |
| `header_space_desktop` | range | 140 | Reserva si no se detecta el header (PC) | 0–250 paso 5 px |
| `header_space_mobile` | range | 105 | Reserva si no se detecta el header (móvil) | 0–200 paso 5 px |
| `header_gap_desktop` | range | 16 | Separación bajo header (PC) | 0–50 paso 2 px |
| `header_gap_mobile` | range | 10 | Separación bajo header (móvil) | 0–40 paso 2 px |
| `top_left` | text | B2B PROGRAM OPEN | Texto superior izquierdo |  |
| `top_center` | text | BO COLLECTION® / WHOLESALE | Texto superior centro |  |
| `top_right` | text | CHILE / 2026 | Texto superior derecho |  |
| `eyebrow` | text | RETAIL PARTNERS / WHOLESALE | Texto sobre el título |  |
| `title` | textarea | LLEVA BO A TU TIENDA | Título |  |
| `text` | richtext | ¿Tienes una tienda física u online? Forma parte de nuestr… | Descripción |  |
| `button_label` | text | SOLICITAR CATÁLOGO B2B | Botón principal |  |
| `whatsapp_label` | text | HABLAR CON VENTAS | Texto WhatsApp |  |
| `whatsapp_url` | url |  | Link WhatsApp |  |
| `panel_overline` | text | BO / RETAIL PROGRAM | Texto superior panel |  |
| `panel_title` | text | WHY BO? | Título panel |  |
| `proof_label` | text | BO / RETAIL NETWORK | Etiqueta métricas |  |
| `metric_1_number` | text | BO | Métrica 1 |  |
| `metric_1_label` | text | COLLECTION | Texto métrica 1 |  |
| `metric_2_number` | text | B2B | Métrica 2 |  |
| `metric_2_label` | text | CATÁLOGO MAYORISTA | Texto métrica 2 |  |
| `metric_3_number` | text | CL | Métrica 3 |  |
| `metric_3_label` | text | DESPACHOS CHILE | Texto métrica 3 |  |
| `form_title` | text | QUIERO VENDER BO | Título formulario |  |
| `form_intro` | textarea | Cuéntanos sobre tu tienda. Nuestro equipo revisará tu sol… | Introducción formulario |  |
| `height_desktop` | range | 660 | Altura mínima de fotografía (PC) | 440–1300 paso 20 px |
| `height_mobile` | range | 650 | Altura mínima de fotografía (móvil) | 450–1700 paso 25 px |
| `text_color` | color | #ffffff | Color texto |  |
| `overlay_color` | color | #000000 | Color overlay |  |
| `overlay_opacity` | range | 16 | Oscurecer imagen | 0–70 paso 2 % |
| `button_background` | color | #111111 | Fondo botón principal |  |
| `button_text_color` | color | #ffffff | Texto botón principal |  |
| `show_marquee` | checkbox | true | Mostrar cinta inferior |  |
| `font_regular_url` | url |  | Archivo de fuente Regular (URL) |  |
| `font_bold_url` | url |  | Archivo de fuente Bold (URL) |  |
| `font_medium_url` | url |  | Archivo de fuente Medium (URL) |  |

### Bloques

#### Bloque `benefit` — Beneficio B2B

| id | tipo | default | etiqueta | notas |
|---|---|---|---|---|
| `title` | text | PRECIOS B2B | Título |  |
| `text` | text | Condiciones comerciales para tiendas y retailers. | Descripción |  |

## `sections/contacto-eme-studios.liquid`

- **Nombre en editor:** Contacto estilo Eme
- **En uso en:** templates/page.contact.json
- **Meta:** disabled_on={"groups":["header","footer"]}
- **Presets:** Contacto estilo Eme

### Settings (29)

| id | tipo | default | etiqueta | notas |
|---|---|---|---|---|
| `heading` | text | CONTACTO | Título |  |
| `heading_tag` | select | h1 | Nivel del título | opciones: h1 / h2 |
| `name_label` | text | NOMBRE | Etiqueta nombre |  |
| `email_label` | text | EMAIL | Etiqueta email |  |
| `message_label` | text | MENSAJE | Etiqueta mensaje |  |
| `button_label` | text | ENVIAR MENSAJE | Texto botón |  |
| `success_message` | text | Gracias. Tu mensaje fue enviado correctamente. | Mensaje enviado correctamente |  |
| `show_legal_text` | checkbox | true | Mostrar textos inferiores |  |
| `legal_text` | textarea | Al enviar este formulario aceptas recibir comunicaciones … | Texto legal |  |
| `privacy_label` | text | Política de privacidad. | Texto link privacidad |  |
| `privacy_url` | url |  | Link política de privacidad |  |
| `whatsapp_text` | textarea | ¿Tu consulta no aparece aquí? Escríbenos directamente por | Texto de ayuda |  |
| `whatsapp_label` | text | WhatsApp. | Texto link WhatsApp |  |
| `whatsapp_url` | url |  | Link WhatsApp |  |
| `use_theme_font` | checkbox | true | Usar tipografía del tema |  |
| `background_color` | color | #FFFFFF | Color de fondo |  |
| `text_color` | color | #000000 | Color de texto |  |
| `line_color` | color | #979797 | Color líneas campos |  |
| `button_background` | color | #F1EDE7 | Fondo botón |  |
| `button_text_color` | color | #000000 | Texto botón |  |
| `button_hover_background` | color | #000000 | Fondo botón al pasar |  |
| `button_hover_text_color` | color | #FFFFFF | Texto botón al pasar |  |
| `content_width` | range | 500 | Ancho del formulario | 420–700 paso 10 px |
| `protect_from_header` | checkbox | true | Proteger contenido del header |  |
| `header_safety_gap` | range | 24 | Margen extra bajo el header | 0–80 paso 4 px |
| `desktop_top_spacing` | range | 156 | Separación superior escritorio | 40–360 paso 4 px |
| `desktop_bottom_spacing` | range | 88 | Separación inferior escritorio | 40–360 paso 4 px |
| `mobile_top_spacing` | range | 124 | Separación superior móvil | 24–240 paso 4 px |
| `mobile_bottom_spacing` | range | 64 | Separación inferior móvil | 24–240 paso 4 px |

## `sections/eme-sobre-nosotros.liquid`

- **Nombre en editor:** Sobre nosotros · EME
- **En uso en:** templates/page.sobre-nosotros-eme.json
- **Meta:** tag=section, class=ea-shopify-section, limit=1, max_blocks=20, enabled_on={"templates":["page"]}
- **Presets:** Sobre nosotros · EME

### Settings (24)

| id | tipo | default | etiqueta | notas |
|---|---|---|---|---|
| `page_heading` | text | Sobre nosotros | Título accesible de la página |  |
| `reference_media` | checkbox | true | Mostrar medios de referencia |  |
| `scroll_screens` | range | 18 | Duración del recorrido | 6–30 paso 1 |
| `parallax` | checkbox | true | Movimiento de imágenes |  |
| `smoothing` | checkbox | true | Suavizar el desplazamiento |  |
| `show_controls` | checkbox | false | Mostrar flechas de navegación |  |
| `previous_label` | text | Retroceder en nuestra historia | Etiqueta de flecha anterior |  |
| `next_label` | text | Avanzar en nuestra historia | Etiqueta de flecha siguiente |  |
| `auto_header` | checkbox | true | Detectar altura del header |  |
| `header_space_desktop` | range | 120 | Espacio mínimo en escritorio | 0–300 paso 4 px |
| `header_space_mobile` | range | 100 | Espacio mínimo en móvil | 0–240 paso 4 px |
| `header_gap` | range | 20 | Separación extra | 0–40 paso 2 px |
| `header_selector` | text | header.eme-header .eme-header__shell, .shopify-section-gr… | Selector del header |  |
| `font_regular_url` | url |  | Fuente Regular: URL del archivo |  |
| `font_bold_url` | url |  | Fuente Bold: URL del archivo |  |
| `show_watermark` | checkbox | true | Mostrar marca central |  |
| `watermark_image` | image_picker |  | Logo de tu marca |  |
| `watermark_text` | text |  | Nombre alternativo |  |
| `watermark_opacity` | range | 60 | Opacidad de la marca | 0–100 paso 2 % |
| `background` | color | #FFFFFF | Fondo general |  |
| `intro_background` | color | #F1EDE7 | Fondo del primer tramo |  |
| `text_color` | color | #000000 | Color del texto |  |
| `watermark_color` | color | #E4DCD1 | Color de la marca central |  |
| `video_autoplay` | checkbox | true | Reproducir video al entrar |  |

### Bloques

#### Bloque `opening` — 01 · Comienzo

| id | tipo | default | etiqueta | notas |
|---|---|---|---|---|
| `gap_before` | range | 0 | Espacio anterior | 0–400 paso 4 px |
| `heading` | text | De apuesta personal a construir nuestro propio camino. | Título |  |
| `body` | richtext | (1) CADA PERSONA TIENE SU PROPIO LENGUAJE CREATIVO. EL NU… | Texto |  |
| `image` | image_picker |  | Imagen |  |
| `media_url` | url |  | URL alternativa |  |
| `image_alt` | text |  | Descripción de la imagen |  |

#### Bloque `origins` — 02 · Primeros pasos

| id | tipo | default | etiqueta | notas |
|---|---|---|---|---|
| `gap_before` | range | 268 | Espacio anterior | 0–400 paso 4 px |
| `body` | richtext | (2) CONSTRUIR ALGO PROPIO SIGNIFICA DAR EL PRIMER PASO SI… | Texto |  |
| `image` | image_picker |  | Imagen |  |
| `media_url` | url |  | URL alternativa |  |
| `image_alt` | text |  | Descripción de la imagen |  |
| `secondary_image` | image_picker |  | Imagen secundaria |  |
| `secondary_url` | url |  | URL alternativa |  |
| `secondary_alt` | text |  | Descripción de la imagen |  |

#### Bloque `travel` — Foto de viaje

| id | tipo | default | etiqueta | notas |
|---|---|---|---|---|
| `gap_before` | range | 200 | Espacio anterior | 0–400 paso 4 px |
| `image` | image_picker |  | Imagen |  |
| `media_url` | url |  | URL alternativa |  |
| `image_alt` | text |  | Descripción de la imagen |  |

#### Bloque `creative` — 03 · Creatividad y GIF

| id | tipo | default | etiqueta | notas |
|---|---|---|---|---|
| `gap_before` | range | 100 | Espacio anterior | 0–400 paso 4 px |
| `heading` | text | Las prendas son nuestras canciones; los eventos, conciert… | Título |  |
| `body` | richtext | (3) PENSAMOS CADA COLECCIÓN COMO UNA NUEVA MANERA DE COMP… | Texto |  |
| `image` | image_picker |  | Imagen |  |
| `media_url` | url |  | URL alternativa |  |
| `image_alt` | text |  | Descripción de la imagen |  |
| `secondary_image` | image_picker |  | GIF o imagen secundaria |  |
| `secondary_url` | url |  | URL alternativa |  |
| `secondary_alt` | text |  | Descripción de la imagen |  |

#### Bloque `values` — 04 · Nuestros valores

| id | tipo | default | etiqueta | notas |
|---|---|---|---|---|
| `gap_before` | range | 100 | Espacio anterior | 0–400 paso 4 px |
| `body` | richtext | (4) CREAR TAMBIÉN ES APRENDER. REVISAMOS LO QUE HACEMOS, … | Texto |  |
| `image` | image_picker |  | Imagen |  |
| `media_url` | url |  | URL alternativa |  |
| `image_alt` | text |  | Descripción de la imagen |  |

#### Bloque `campaign` — Campaña y detalle

| id | tipo | default | etiqueta | notas |
|---|---|---|---|---|
| `gap_before` | range | 100 | Espacio anterior | 0–400 paso 4 px |
| `image` | image_picker |  | Imagen |  |
| `media_url` | url |  | URL alternativa |  |
| `image_alt` | text |  | Descripción de la imagen |  |
| `show_overlay` | checkbox | true | Mostrar detalle superpuesto |  |
| `overlay_image` | image_picker |  | Detalle superpuesto |  |
| `overlay_url` | url |  | URL alternativa |  |
| `overlay_alt` | text |  | Descripción de la imagen |  |

#### Bloque `community` — 05 · Comunidad

| id | tipo | default | etiqueta | notas |
|---|---|---|---|---|
| `gap_before` | range | 100 | Espacio anterior | 0–400 paso 4 px |
| `body` | richtext | (5) UNA MARCA CRECE CON LAS PERSONAS QUE LA HACEN SUYA.DE… | Texto |  |
| `image` | image_picker |  | Imagen |  |
| `media_url` | url |  | URL alternativa |  |
| `image_alt` | text |  | Descripción de la imagen |  |
| `secondary_image` | image_picker |  | Imagen secundaria |  |
| `secondary_url` | url |  | URL alternativa |  |
| `secondary_alt` | text |  | Descripción de la imagen |  |

#### Bloque `portrait` — Retrato grande

| id | tipo | default | etiqueta | notas |
|---|---|---|---|---|
| `gap_before` | range | 100 | Espacio anterior | 0–400 paso 4 px |
| `image` | image_picker |  | Imagen |  |
| `media_url` | url |  | URL alternativa |  |
| `image_alt` | text |  | Descripción de la imagen |  |

#### Bloque `future` — 06 · Video y futuro

| id | tipo | default | etiqueta | notas |
|---|---|---|---|---|
| `gap_before` | range | 100 | Espacio anterior | 0–400 paso 4 px |
| `heading` | text | El futuro es nuestro. | Título |  |
| `body` | richtext | (6) QUEREMOS SEGUIR EXPLORANDO, MEJORANDO LO QUE HACEMOS … | Texto |  |
| `video` | video |  | Video de Shopify |  |
| `video_link` | video_url | https://www.youtube.com/watch?v=_B7GlFNuHio | YouTube o Vimeo |  |
| `video_title` | text | Conoce nuestra historia | Título accesible del video |  |

#### Bloque `closing_detail` — Foto del cierre

| id | tipo | default | etiqueta | notas |
|---|---|---|---|---|
| `gap_before` | range | 100 | Espacio anterior | 0–400 paso 4 px |
| `image` | image_picker |  | Imagen |  |
| `media_url` | url |  | URL alternativa |  |
| `image_alt` | text |  | Descripción de la imagen |  |

#### Bloque `closing_full` — Imagen final

| id | tipo | default | etiqueta | notas |
|---|---|---|---|---|
| `gap_before` | range | 100 | Espacio anterior | 0–400 paso 4 px |
| `image` | image_picker |  | Imagen |  |
| `media_url` | url |  | URL alternativa |  |
| `image_alt` | text |  | Descripción de la imagen |  |

## `sections/productos-estilo-eme.liquid`

- **Nombre en editor:** BO · Productos estilo EME
- **Contrato (texto del archivo):** Legacy EME product grid; now the shared EME tab grid and cards (snippets/bo-eme-product-tabs).
- **En uso en:** ninguna plantilla / grupo
- **Meta:** tag=section, class=bo-eme-section
- **Presets:** BO · Productos estilo EME

### Settings (17)

| id | tipo | default | etiqueta | notas |
|---|---|---|---|---|
| `heading` | text | Productos | Título |  |
| `collection` | collection |  | Colección (sin pestañas) |  |
| `card_presentation` | select | auto | Fotos de las tarjetas | opciones: auto / general / mujer / hombre |
| `product_limit` | range | 8 | Productos por pestaña | 4–24 paso 4 |
| `show_view_all` | checkbox | true | Mostrar enlace "Ver todo" |  |
| `view_all_text` | text | Ver todo | Texto del enlace |  |
| `view_all_url` | url |  | Enlace "Ver todo" (sin pestañas) |  |
| `enable_quick_add` | checkbox | true | Añadir rápido con tallas |  |
| `show_badge` | checkbox | true | Mostrar etiquetas |  |
| `badge_text` | text | NUEVO | Texto etiqueta novedad |  |
| `new_days` | range | 30 | Días como novedad | 0–90 paso 5 d |
| `show_automatic_discount` | checkbox | true | Mostrar % de descuento |  |
| `discount_badge_format` | text | [porcentaje]% OFF | Formato etiqueta descuento |  |
| `padding_top` | range | 8 | Margen superior | 0–120 paso 4 px |
| `padding_bottom` | range | 40 | Margen inferior | 0–120 paso 4 px |
| `mobile_padding_top` | range | 8 | Margen superior móvil | 0–120 paso 4 px |
| `mobile_padding_bottom` | range | 32 | Margen inferior móvil | 0–120 paso 4 px |

### Bloques

#### Bloque `tab` — Pestaña (límite 4)

| id | tipo | default | etiqueta | notas |
|---|---|---|---|---|
| `label` | text |  | Nombre |  |
| `collection` | collection |  | Colección |  |
| `view_all_url` | url |  | Enlace "Ver todo" |  |
| `card_presentation` | select | auto | Fotos de las tarjetas | opciones: auto / general / mujer / hombre |

## `sections/grid-8-productos-horizon-auditado.liquid`

- **Nombre en editor:** BO · Grilla 8 productos
- **Contrato (texto del archivo):** Legacy home grid kept for saved templates; now the same EME tab grid and cards as bo-productos-edit.
- **En uso en:** templates/index.json (desactivada)
- **Meta:** tag=section, class=bo-eme-section
- **Presets:** BO · Grilla 8 productos

### Settings (17)

| id | tipo | default | etiqueta | notas |
|---|---|---|---|---|
| `heading` | text | Productos | Título |  |
| `collection` | collection |  | Colección (sin pestañas) |  |
| `card_presentation` | select | auto | Fotos de las tarjetas | opciones: auto / general / mujer / hombre |
| `product_limit` | range | 8 | Productos por pestaña | 4–24 paso 4 |
| `show_view_all` | checkbox | true | Mostrar enlace "Ver todo" |  |
| `view_all_text` | text | Ver todo | Texto del enlace |  |
| `view_all_url` | url |  | Enlace "Ver todo" (sin pestañas) |  |
| `enable_quick_add` | checkbox | true | Añadir rápido con tallas |  |
| `show_badge` | checkbox | true | Mostrar etiquetas |  |
| `badge_text` | text | NUEVO | Texto etiqueta novedad |  |
| `new_days` | range | 30 | Días como novedad | 0–90 paso 5 d |
| `show_automatic_discount` | checkbox | true | Mostrar % de descuento |  |
| `discount_badge_format` | text | [porcentaje]% OFF | Formato etiqueta descuento |  |
| `padding_top` | range | 8 | Margen superior | 0–120 paso 4 px |
| `padding_bottom` | range | 40 | Margen inferior | 0–120 paso 4 px |
| `mobile_padding_top` | range | 8 | Margen superior móvil | 0–120 paso 4 px |
| `mobile_padding_bottom` | range | 32 | Margen inferior móvil | 0–120 paso 4 px |

### Bloques

#### Bloque `tab` — Pestaña (límite 4)

| id | tipo | default | etiqueta | notas |
|---|---|---|---|---|
| `label` | text |  | Nombre |  |
| `collection` | collection |  | Colección |  |
| `view_all_url` | url |  | Enlace "Ver todo" |  |
| `card_presentation` | select | auto | Fotos de las tarjetas | opciones: auto / general / mujer / hombre |

## `sections/eme-shop-the-look-auditado.liquid`

- **Nombre en editor:** BO · Shop the look
- **En uso en:** templates/index.json (desactivada)
- **Meta:** tag=div, class=section-eme-shop-look, max_blocks=8
- **Presets:** BO · Shop the look

### Settings (2)

| id | tipo | default | etiqueta | notas |
|---|---|---|---|---|
| `heading` | text | Shop the look | Título |  |
| `accessible_label` | text | Looks destacados | Descripción accesible |  |

### Bloques

#### Bloque `look` — Look con producto

| id | tipo | default | etiqueta | notas |
|---|---|---|---|---|
| `desktop_image` | image_picker |  | Imagen escritorio |  |
| `mobile_image` | image_picker |  | Imagen celular |  |
| `desktop_image_position` | select | center center | Encuadre escritorio | opciones: center top / center center / center bottom |
| `mobile_image_position` | select | center center | Encuadre celular | opciones: center top / center center / center bottom |
| `product` | product |  | Producto |  |
| `card_image` | image_picker |  | Imagen tarjeta |  |
| `additional_products` | product_list |  | Otras prendas del look |  |

## `sections/bo-collection-description.liquid`

- **Nombre en editor:** Descripción de colección
- **En uso en:** ninguna plantilla / grupo
- **Meta:** tag=section, enabled_on={"templates":["collection"]}

### Settings (0)

_Sin settings._

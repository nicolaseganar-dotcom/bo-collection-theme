# DESIGN.md — BO COLLECTION (lenguaje visual estilo EME Studios)

Tokens de diseño **realmente usados** en el tema, extraídos del código (no del editor ni de una
guía externa). Cada valor cita el archivo donde vive. La referencia visual medida de EME está en
`../eme-reference/EME-HOME-COLLECTION-SPEC.md` y `../eme-reference/EME-PDP-SPEC.md`.

> Importante para quien porte el tema: la mayoría de estos valores están **escritos en CSS dentro
> de cada sección/snippet** (no centralizados en `settings_schema.json`). Solo tipografía, logo,
> paleta base y algunos colores por sección son editables por la tienda. En la migración a
> Skeleton conviene convertir esta tabla en variables CSS globales (`--bo-*`) en un único
> snippet de estilos (ver `docs/SKELETON-MIGRATION.md`).

---

## 1. Color

### Paleta base (global)
| Token | Valor | Dónde |
|---|---|---|
| Texto / tinta | `#000` (`--bo-eme-ink`) | `snippets/bo-eme-card.liquid` (`.bo-eme-scope`) |
| Fondo página | `#ffffff` / texto `#000000` | `config/settings_data.json` → `color_palette` |
| Tinta casi negra (header, PDP) | `#080808`, `#0b0b0b`, `#111`, `#171717` | `assets/bo-estudio-header.css`, PDP `text_color` en `templates/product.json` |

### Superficies
| Token | Valor | Uso | Dónde |
|---|---|---|---|
| **Beige BO / EME** | `#f1ede7` (rgb 241,237,231) | Botón «Añadir al carrito» PDP, «Cargar más», botón filtro móvil, ticker del header, beige del carrito | PDP `button_color` (`templates/product.json`), `snippets/bo-eme-listing.liquid` (`.bo-eme-listing__more`, `.bo-eme-tools__filter` móvil), `sections/header-group.json` `ticker_background`, `snippets/bo-reference-cart-style.liquid` `--bo-cart-beige` |
| Tile de imagen (fondo de foto) | `#efefef` (`--bo-eme-tile`) | Fondo detrás de fotos de card, chips de filtro, tiles de regalos | `snippets/bo-eme-card.liquid`, `bo-eme-listing.liquid`, `sections/bo-navidad-regalos.liquid` |
| Lienzo PDP | `#efefef` (`--eme-canvas`, setting `canvas_color`) | Fondo de galería PDP | `sections/eme-pdp-color-fixed.liquid` + valor en `templates/product.json` |
| Panel PDP | `#ffffff` (`--eme-panel`) | Columna de info PDP | idem |
| Caja «modelo» PDP | `#f7f7f7` | `.eme-pdp__model-info` | `sections/eme-pdp-color-fixed.liquid` |
| Media carrito | `#f1f1f1` (`--bo-cart-media`) | Miniaturas del cart drawer | `snippets/bo-reference-cart-style.liquid` |
| Líneas | `#e8e8e8` (PDP `line_color`), `rgba(0,0,0,.08–.14)` | Separadores | PDP, header, carrito |
| Muted | `#575757` (PDP `muted_color` en vivo), `#606060` / `rgba(23,23,23,.6)` (`--bo-muted`) | Texto secundario | PDP, carrito |

### Precio y estados
| Token | Valor | Dónde |
|---|---|---|
| **Precio oferta (azul EME)** | `rgb(20,44,230)` = `#142ce6` (`--bo-eme-sale`) | `.bo-eme-card__price--sale .bo-eme-card__current`, `.bo-eme-card__badge--sale` en `snippets/bo-eme-card.liquid` |
| **Precio tachado (compare-at)** | `rgba(0,0,0,.2)` (negro 20 %) | `.bo-eme-card__compare` |
| Talla agotada en card | `rgba(0,0,0,.3)` | `.bo-eme-card__size:disabled` |
| Hover talla | `rgba(0,0,0,.06)` | `.bo-eme-card__size:hover` |
| Pestaña inactiva | `opacity: .3` (hover `.6`) | `snippets/bo-eme-product-tabs.liquid` |
| Link de evento (ticker) | `#971c23` | header `event_link_color` |
| WhatsApp PDP | `#21c45d` | PDP `whatsapp_color` |

### Vidrio (glass)
| Elemento | Fondo | Blur | Dónde |
|---|---|---|---|
| Barra del header | `rgb(255 255 255 / var(--bo-nav-opacity, .8))` — `nav_opacity` = 78 → `.78` | `blur(26px)` (forzado con `!important` en modo referencia) | `assets/bo-estudio-header.css` (`.eme-header__shell`), variable en `sections/header.liquid` l.434 |
| Paneles de menú / mega-menú | `rgb(255 255 255 / var(--bo-panel-opacity, .88))` | `blur(26px)` | `assets/bo-estudio-header.css` |
| Panel categoría sin promo | `rgb(255 255 255 / 80%)` | `blur(26px)` | idem (≥1024px) |
| Backdrop drawer móvil | `rgb(233 233 233 / 80%)` | `blur(26px)` | idem (≤1023px) |
| Backdrop wishlist | `rgb(245 245 245 / 30%)` | `blur(6.5px)` | idem |
| Píldoras de categoría / filtro / buscador | `rgba(255,255,255,.8)`; activa `#000` | — | `snippets/bo-eme-listing.liquid` |
| Grupo densidad | `rgba(239,239,239,.85)`; segmento activo `#fff` | — | idem |
| Botones sobre foto («Ver todo Mujer») | `rgba(120,120,120,.35)`, hover `rgba(80,80,80,.5)` | `blur(16px) saturate(140%)` | `sections/bo-categorias.liquid`, `bo-navidad-regalos.liquid` |
| Badge de card | `rgba(255,255,255,.9)` | — | `snippets/bo-eme-card.liquid` |
| Quick-add (tallas al hover) | `rgba(255,255,255,.94)` | — | idem |
| Header en PDP | `#fff` sólido, sin blur (`.eme-header--product`) | — | `assets/bo-estudio-header.css` |

Los settings `header_blur` (18) y `panel_blur` (22) de la sección header **sólo aplican al header
legado** (`match_eme_header = false`); en modo referencia `bo-estudio-header.css` los fija en 26px.

---

## 2. Tipografía

- **Familia única:** Arimo, elegida en *Configuración del tema → Tipografía*
  (`config/settings_data.json`: `type_body_font = arimo_n5`, `type_heading_font`, `type_subheading_font`,
  `type_accent_font = arimo_n7`). El CSS custom la consume vía `var(--font-body--family)`
  (`--bo-font`, `--eme-font`). **No hay familias escritas a mano** en header/cards/listing/PDP.
- Pesos usados: **400**, **500** (texto base Arimo n5) y **700** (labels, precios, títulos).
- Precarga: `snippets/fonts.liquid` precarga sólo cuerpo (500), su variante bold (700) y heading.
- **Excepciones** (fuentes por URL/selector dentro de una sección):
  `sections/bo-b2b-eme.liquid` (`font_regular_url`, `font_medium_url`, `font_bold_url` → `@font-face 'BOHelvetica-<id>'`),
  `sections/eme-sobre-nosotros.liquid` (`font_regular_url`, `font_bold_url`),
  PDP `whatsapp_text_font` (`font_picker`, default `assistant_n4`).

### Escala por elemento (desktop / móvil ≤749px)
| Elemento | Desktop | Móvil | Archivo / selector |
|---|---|---|---|
| Ticker del header | 10/14 w700, `letter-spacing .5px`, mayúsculas | igual | `bo-estudio-header.css` `.eme-header__ticker-track span` |
| Links de navegación | 12/16 w700, `-0.06px` | menú móvil 14/22 w700 | idem `.eme-header__nav-link`, `.eme-header__mobile-*` |
| Mega-menú links primarios / secundarios | 18/20 w700 / 14/18 w700 | — | `.bo-header-links--primary/--secondary` |
| Contador carrito | 12 w500 en burbuja `#080808` de 20px | — | `.eme-header__cart-count` |
| **Título de sección** (Novedades, Regalos…) | 22/24 w700, `-0.5px` | igual | `.bo-eme-heading` (`bo-eme-card.liquid`), `.bo-eme-gifts__heading` |
| Card: título | 14/18 w400, 1 línea con ellipsis | 12/16 | `.bo-eme-card__title` |
| Card: precio | 14/18 w700 | 12/16 (en su propia línea) | `.bo-eme-card__price` |
| Card: badge | 10/12 w700, mayúsculas | igual | `.bo-eme-card__badge` |
| Card: tallas quick-add | 12/16 w700 | sheet móvil: botones 44px alto | `.bo-eme-card__size` |
| Listing: píldoras / densidad / filtro | 12/16 w700, `-0.06px` | igual | `bo-eme-listing.liquid` |
| Listing: contador / «mostrando» | 12/16 w500 | igual | `.bo-eme-listing__count` |
| Hero: wordmark | `min(var(--hero-size), var(--hero-max))`, lh .88, w700, `-0.045em` | `var(--hero-size-m)` | `sections/bo-banner.liquid` |
| Hero: captions | 18/22 w700 | 14/18 | idem |
| Banner texto gigante | `clamp(56px, 14.0625vw, 216px)`, lh .9074, w700, `-0.0463em` (variantes m/s) | `clamp(56px, 17vw, 96px)` | `sections/eme-back-in-stock-fixed.liquid` |
| Botón vidrio sobre foto | 14/18 w700 | igual | `bo-categorias`, `bo-navidad-regalos` |
| Regalos: precio | `clamp(28px, 3.2vw, 48px)` w700 | 32px | `bo-navidad-regalos.liquid` |
| PDP: título | 18/20 w500, `-.025em` | `clamp(22px, 5.5vw, 27px)` (≤1023px, regla anterior en cascada) | `sections/eme-pdp-color-fixed.liquid` `.eme-pdp__title` |
| PDP: precio / compare | 16/22 w700 | igual | `.eme-pdp__price` |
| PDP: labels (COLOR, TALLAS), acordeones | 11px w700, `-.045em/-.048em`, mayúsculas | igual | `.eme-pdp__option-label`, `.eme-pdp__accordion summary` |
| PDP: tallas | 11px w600 | 14px (≤749px y ≥1024px en grupo talla) | `.eme-pdp__option-value` |
| PDP: botón añadir | 14px w700 | sticky móvil 12px | `.eme-pdp__add-button`, `.eme-pdp__sticky-button` |
| PDP: «Tabla de tallas» | 13px w500 subrayado | 12px | `.eme-pdp__guide-link` |
| PDP: caja modelo | 13/18 w400 | — | `.eme-pdp__model-info` |
| PDP: cuerpo de acordeón | 12/1.5 | — | `.eme-pdp__accordion-body` |

> En `eme-pdp-color-fixed.liquid` hay **dos capas** de reglas (estilo original + capa de paridad
> EME más abajo en el mismo `{% stylesheet %}`); la tabla muestra la regla que gana en cascada.
> Al portar, conservar sólo la capa final.

---

## 3. Espaciado y layout

| Token | Valor | Dónde |
|---|---|---|
| Gutter exterior | **16px** (`--bo-eme-gutter`) desktop y móvil | `bo-eme-card.liquid`, `bo-eme-listing.liquid` (`.bo-eme-listing__grid { padding: 0 16px }`), header inset 16px |
| Gap de grilla | **12px** horizontal (`--bo-eme-gap`), **24px** vertical | `.bo-eme-grid { gap: 24px var(--bo-eme-gap, 12px) }` |
| Columnas | `--bo-cols`: 4 desktop / 2 móvil; densidad listing 2·4·6 desktop, 1·2·3 móvil | `bo-eme-card.liquid`, `bo-eme-listing.liquid` |
| Card: imagen → info | 8px; puntos de color +6px; ratio imagen **3:4** | `.bo-eme-card__info`, `.bo-eme-card__media` |
| Overlays de card | 8px desde bordes (6px móvil) | badges, wishlist (28px; 24px móvil), «+» 28px |
| Barra sticky listing | `top: var(--sticky-top, 92px)` / móvil `var(--sticky-top-m, 82px)`, padding `8px 16px` | `bo-eme-listing.liquid` |
| Header | Flotante con inset `max(16px, safe-area)`; ticker 30px + barra 50px; iconos móvil 44px | `bo-estudio-header.css` |
| Header → contenido | Reserva `--eme-header-fallback` 104/136px, `header_safe_gap` 12 (PDP) | PDP / B2B |
| Carrito | `--bo-cart-inset` 16px (8 móvil), `--bo-cart-gap` 12px (8 móvil) | `bo-reference-cart-style.liquid` |
| Ancho máx. contenido carrito | `--bo-page-max: 1480px` | `sections/main-cart.liquid` |
| Alto de foto PDP | `--eme-viewport-height: clamp(520px, calc(100svh - header - 16px), 920px)` desktop; clamps menores en tablet/móvil | `eme-pdp-color-fixed.liquid` |

## 4. Radios
| Valor | Uso |
|---|---|
| **4px** (el más usado, 50+ reglas) | Fotos de card, badges, botones, wishlist, botón PDP, tiles |
| 6px | Píldoras, segmentos de densidad, botón filtro, chips |
| 8px | Barra del header, grupo de densidad, bottom-sheet de quick-add (`8px 8px 0 0` en móvil) |
| 10px | Paneles del mega-menú, drawer móvil, wishlist, tabs del header |
| 5px | Panel info y thumbs PDP (capa original) |
| 50% / 999px | Puntos de color (10px), botón «+», burbuja contador, filtro móvil |
| 0 | Panel info PDP en móvil, miniaturas color PDP (capa final) |

Settings Horizon relacionados (aplican sólo a bloques Horizon restantes): `card_corner_radius 4`,
`inputs_border_radius 4`, `button_border_radius_primary 14`, `popover_border_radius 14`.

## 5. Sombras
Estética plana: **la mayoría de reglas son `box-shadow: none`** (28 ocurrencias).
Las pocas sombras reales:
- Tarjetas flotantes del carrito: `0 2px 2px rgba(0,0,0,.10)` (`--bo-shadow`, `bo-reference-cart-style.liquid`).
- Popovers: `0 8px 25px rgb(0 0 0 / 10%)`.
- Botones vidrio legados: `inset 0 1px 0 rgba(255,255,255,.30), 0 4px 15px rgba(0,0,0,.11)`.
- Bordes por sombra interna: `inset 0 0 0 1px rgba(0,0,0,.12)` / `.06`.

## 6. Movimiento
| Uso | Valor | Dónde |
|---|---|---|
| Micro-interacciones (hover, opacidad) | `.16s ease`, `.18s ease`, `.2s ease`, `150–180ms ease` | cards, listing, header |
| Drawer móvil del header | `transform .28s cubic-bezier(.2,.75,.25,1)` + `visibility 0s linear .28s` | `bo-estudio-header.css` |
| Carrito | `--bo-cart-motion: 600ms` | `bo-reference-cart-style.liquid` |
| Animación botón añadir PDP | setting `add_button_animation` (en vivo: `none`), duración 500ms | PDP |
| Ticker | marquee CSS | header |
| Reducción de movimiento | `@media (prefers-reduced-motion: reduce)` en 18+ bloques; JS consulta `matchMedia` antes de animar/scroll suave | header, PDP (`bo-pdp.js`), cards |

Transiciones de página de Horizon **desactivadas** (`page_transition_enabled = false`,
`transition_to_main_product = false`, `card_hover_effect = none`).

## 7. Breakpoints
| Corte | Significado | Dónde |
|---|---|---|
| **≤749 / ≥750px** | Móvil vs. tablet/desktop (cards, listing, home, PDP sticky) | casi todos los archivos custom |
| **≤1023 / ≥1024px** | Header de referencia (menú desktop vs. drawer) y PDP (3 columnas vs. apilado) | `bo-estudio-header.css`, `bo-header-controller.js` (`(min-width: 1024px)`), PDP |
| ≤989 / ≥990px | Header legado y núcleo Horizon (`base.css`) | `sections/header.liquid` (modo no-referencia) |
| 990–1300px | Ajustes de header intermedio | `sections/header.liquid` |
| ≤420 / ≤380 / ≤359px | Pantallas pequeñas (WhatsApp PDP, medios de pago) | PDP |
| `(hover: hover) and (pointer: fine)` | Hover de cards (tallas al pasar el mouse) vs. botón «+» táctil | `bo-eme-card.liquid` |

## 8. Iconografía y componentes recurrentes
- Wishlist = marcador («bookmark»), estado en `localStorage` `eme_wishlist_v1` (ver `docs/AGENTS-BO.md`).
- Badges: «NUEVO»/«BACK IN STOCK»/descuento (`bo-eme-card`), «Envío express RM» (`snippets/bo-express-badge.liquid`, icono `assets/bo-express-truck.svg`), preventa/lanzamiento (`snippets/bo-action-badge.liquid`).
- Puntos de color: 10px, color desde swatch nativo o nombre → `snippets/bo-eme-color.liquid`.

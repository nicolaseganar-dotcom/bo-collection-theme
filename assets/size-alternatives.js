/**
 * @bo/size-alternatives — "¿Buscas otra talla?" lookup (snippets/size-alternatives.liquid,
 * owner agent 3). Port of Horizon assets/bo-size-alternatives.js; the matching logic and the
 * exported helpers are unchanged. It listens for `bo:pdp:selection-state` on the
 * [data-bo-pdp] root (dispatched by @bo/product) and reads its data-bo-size-alternatives-state.
 * Loaded by @bo/loader at idle (the <details> stays hidden until a size is unavailable).
 */
const ROOT = '[data-bo-size-alternatives]';
const STATE_EVENT = 'bo:pdp:selection-state';
const SIZE_NAMES = new Set(['talla', 'talle', 'size', 'medida', 'tamaño', 'tamano']);
const text = value => typeof value === 'string' ? value.trim() : '';
const key = value => text(value).normalize('NFC').toLowerCase();
const validHandle = value => /^[a-z0-9][a-z0-9-]*$/.test(value || '');
const validId = value => /^[1-9]\d*$/.test(String(value || ''));
const productType = product => key(product.type || product.product_type);
const blockedProduct = product => product.gift_card === true || product.requires_selling_plan === true || /preventa|pre[-\s]?order/i.test([product.title, product.tags].join(' '));

function variantValues(variant, index) {
  return text(variant.options?.[index] || variant[`option${index + 1}`]);
}

export function exactAvailableSize(product, requestedSize) {
  if (blockedProduct(product) || !Array.isArray(product.options) || !Array.isArray(product.variants) || !key(requestedSize)) return null;
  const names = product.options.map(option => text(option?.name || option));
  const sizes = names.flatMap((name, index) => SIZE_NAMES.has(key(name)) ? [index] : []);
  if (sizes.length !== 1) return null;
  const sizeIndex = sizes[0];
  const variant = product.variants.find(variant => variant?.available === true && variant.requires_selling_plan !== true && validId(variant.id) && key(variantValues(variant, sizeIndex)) === key(requestedSize));
  if (!variant) return null;
  const options = names.map((name, index) => ({name, value:variantValues(variant,index)}))
    .filter(({name,value}) => name && value && key(name) !== 'title' && key(value) !== 'default title');
  const colorIndex = names.findIndex(name => /color|colour|tono/i.test(name));
  const singleColor = colorIndex < 0 || new Set(product.variants.filter(Boolean).map(item => variantValues(item,colorIndex))).size < 2;
  const image = variant.featured_image || (singleColor ? product.featured_image || product.images?.[0] : null);
  return {id:String(variant.id), options, price:variant.price, image};
}

export function rankSizeCandidates(source, size, seed, related) {
  const catalog = new Map(seed.filter(candidate => candidate && validHandle(candidate.handle)).map(candidate => [candidate.handle,candidate]));
  const candidates = new Map();
  function add(product, tier) {
    if (!product || !validHandle(product.handle) || !validId(product.id) || product.handle === source.handle || String(product.id) === source.id || productType(product) !== source.type || blockedProduct(product)) return;
    const fit = key(catalog.get(product.handle)?.fit || product.fit);
    if (source.fit && fit && source.fit !== fit) return;
    const priority = fit && fit === source.fit ? Math.min(tier,1) : tier;
    const existing = candidates.get(product.handle);
    if (!existing || priority < existing.tier) candidates.set(product.handle,{handle:product.handle,id:String(product.id),tier:priority});
  }
  for (const product of seed) {
    if (Array.isArray(product?.sizes) && product.sizes.some(value => key(value) === key(size))) add(product,product.group ? 0 : 3);
  }
  for (const product of related) {
    if (product && exactAvailableSize(product,size)) add(product,2);
  }
  return [...candidates.values()].sort((a,b) => a.tier-b.tier).slice(0,2);
}

function localRoot(route, origin) {
  try {
    const url = new URL(route,origin);
    if (url.origin !== origin || url.username || url.password || url.search || url.hash || !/^\/(?:[a-z]{2}(?:-[a-z]{2})?\/?)?$/i.test(url.pathname)) return null;
    if (!url.pathname.endsWith('/')) url.pathname += '/';
    return url;
  } catch { return null; }
}

export function sizeAlternativeImage(image,origin) {
  const src = text(typeof image === 'string' ? image : image?.src || image?.url);
  if (!src) return '';
  try {
    const url = new URL(src,origin);
    const allowed = (url.origin === origin && url.pathname.startsWith('/cdn/shop/')) || (url.hostname === 'cdn.shopify.com' && !url.port && url.pathname.startsWith('/s/files/'));
    if (url.protocol !== 'https:' || url.username || url.password || !allowed) return '';
    const version = url.searchParams.get('v');
    url.search = '';
    url.hash = '';
    if (version && /^\d+$/.test(version)) url.searchParams.set('v',version);
    url.searchParams.set('width','160');
    return url.href;
  } catch { return ''; }
}

export async function fetchSizeAlternatives({base,source,size,seed,signal,request = fetch}) {
  const read = async url => {
    const response = await request(url,{signal,credentials:'same-origin',redirect:'error',cache:'no-store',headers:{Accept:'application/json'}});
    if (!response.ok) throw new Error('Shopify request failed');
    const data = await response.json();
    if (signal.aborted) throw new Error('Shopify request timed out');
    return data;
  };
  let ranked = rankSizeCandidates(source,size,seed,[]);
  let incomplete = false;
  if (ranked.length < 2) {
    const recommendationUrl = new URL('recommendations/products.json',base);
    recommendationUrl.search = new URLSearchParams({product_id:source.id,intent:'related',limit:'10'});
    try {
      const data = await read(recommendationUrl);
      if (!Array.isArray(data?.products)) throw new Error('Invalid recommendations');
      ranked = rankSizeCandidates(source,size,seed,data.products);
    } catch { incomplete = true; }
  }
  if (signal.aborted) return {items:[],incomplete:true};

  const checked = await Promise.allSettled(ranked.map(async candidate => {
    const product = await read(new URL(`products/${candidate.handle}.js`,base));
    if (!product || String(product.id) !== candidate.id || !Array.isArray(product.variants)) throw new Error('Invalid product');
    if (productType(product) !== source.type || !text(product.title)) return null;
    const variant = exactAvailableSize(product,size);
    if (!variant) return null;
    if (!Number.isSafeInteger(variant.price) || variant.price < 0) throw new Error('Invalid price');
    const url = new URL(`products/${candidate.handle}`,base);
    url.searchParams.set('variant',variant.id);
    return {title:text(product.title),options:variant.options,price:variant.price,image:sizeAlternativeImage(variant.image,base.origin),url:`${url.pathname}${url.search}`};
  }));
  const items = checked.flatMap(result => result.status === 'fulfilled' && result.value ? [result.value] : []);
  return {items,incomplete:incomplete || checked.some(result => result.status === 'rejected')};
}

function parse(value, fallback) {
  try { return JSON.parse(value || '') ?? fallback; } catch { return fallback; }
}

export function mountSizeAlternatives(root) {
  const pdp = root.closest('[data-bo-pdp]');
  const select = root.querySelector('[data-size-alternatives-size]');
  const button = root.querySelector('[data-size-alternatives-search]');
  const status = root.querySelector('[data-size-alternatives-status]');
  const results = root.querySelector('[data-size-alternatives-results]');
  const heading = root.querySelector('[data-size-alternatives-title]');
  const list = root.querySelector('[data-size-alternatives-list]');
  const labels = parse(root.querySelector('[data-size-alternatives-labels]')?.textContent,{});
  const rawSeed = parse(root.querySelector('[data-size-alternatives-seed]')?.textContent,[]);
  const seed = Array.isArray(rawSeed) ? rawSeed : [];
  const source = {id:root.dataset.productId,handle:root.dataset.productHandle,type:key(root.dataset.productType),fit:key(root.dataset.productFit)};
  const base = localRoot(root.dataset.routeRoot,window.location.origin);
  if (!pdp || !select || !button || !status || !results || !heading || !list || !base || !source.type || !validId(source.id) || !validHandle(source.handle)) return null;
  const currency = /^[A-Z]{3}$/.test(root.dataset.currency || '') ? root.dataset.currency : 'CLP';
  const locale = currency === 'CLP' ? 'es-CL' : (document.documentElement.lang || 'es-CL');
  const money = new Intl.NumberFormat(locale,{style:'currency',currency,maximumFractionDigits:currency === 'CLP' ? 0 : 2});

  const life = new AbortController();
  const on = (element,event,fn) => element.addEventListener(event,fn,{signal:life.signal});
  const placeholder = select.firstElementChild;
  let active = null;
  let sizes = [];
  let busy = false;
  let signature = '';

  function setStatus(message) {
    status.textContent = message || '';
    status.hidden = !message;
  }
  function syncButton() {
    select.disabled = busy;
    button.disabled = busy || Boolean(active) || !sizes.includes(select.value);
  }
  function reset() {
    if (active) {
      clearTimeout(active.timer);
      active.request.abort();
      active = null;
    }
    root.removeAttribute('aria-busy');
    list.replaceChildren();
    results.hidden = true;
    setStatus('');
    syncButton();
  }
  function receive(state) {
    if (String(state?.productId || '') !== source.id) return;
    const nextSizes = Array.isArray(state.unavailableSizes) ? [...new Set(state.unavailableSizes.map(text).filter(Boolean))] : [];
    const nextBusy = state.busy === true;
    const next = JSON.stringify([nextSizes,state.selectedSize || '',state.contextKey || '',nextBusy]);
    if (next === signature) return;
    const choicesChanged = JSON.stringify(sizes) !== JSON.stringify(nextSizes);
    sizes = nextSizes;
    busy = nextBusy;
    signature = next;
    if (choicesChanged) {
      const options = sizes.map(size => {
        const option = document.createElement('option');
        option.value = size;
        option.textContent = size;
        return option;
      });
      select.replaceChildren(placeholder,...options);
      select.value = '';
    }
    root.hidden = sizes.length === 0;
    if (root.hidden) root.open = false;
    reset();
  }
  function render(items,size) {
    heading.textContent = labels.resultsTitle.replaceAll('__SIZE__',size);
    const cards = items.map(item => {
      const card = document.createElement('li');
      const body = document.createElement('div');
      const price = document.createElement('strong');
      const link = document.createElement('a');
      if (item.image) {
        const image = document.createElement('img');
        image.alt = '';
        image.loading = 'lazy';
        image.decoding = 'async';
        image.width = 52;
        image.height = 65;
        image.src = item.image;
        card.append(image);
      }
      price.textContent = money.format(item.price/100);
      link.href = item.url;
      link.textContent = item.title;
      link.setAttribute('aria-label', labels.view.replaceAll('__PRODUCT__',item.title).replaceAll('__SIZE__',size));
      body.append(link,price);
      if (item.options.length > 1) {
        const options = document.createElement('p');
        const selection = item.options.map(({name,value}) => `${SIZE_NAMES.has(key(name)) ? labels.sizeName || name : name}: ${value}`).join(' / ');
        options.textContent = labels.selection.replaceAll('__OPTIONS__',selection);
        body.append(options);
      }
      card.append(body);
      return card;
    });
    list.replaceChildren(...cards);
    results.hidden = false;
  }
  async function search() {
    const size = select.value;
    if (active || busy || root.hidden || !root.open || !sizes.includes(size)) return;
    reset();
    const request = new AbortController();
    const task = {request,timer:setTimeout(() => request.abort(),8000)};
    active = task;
    root.setAttribute('aria-busy','true');
    setStatus(labels.loading);
    syncButton();
    try {
      const {items,incomplete} = await fetchSizeAlternatives({base,source,size,seed,signal:request.signal});
      if (active !== task || life.signal.aborted || !root.isConnected || !root.open) return;
      setStatus(items.length ? '' : incomplete ? labels.error : labels.noResults);
      if (items.length) render(items,size);
    } catch {
      if (active === task && root.open) setStatus(labels.error);
    } finally {
      clearTimeout(task.timer);
      if (active === task) {
        active = null;
        root.removeAttribute('aria-busy');
        syncButton();
      }
    }
  }

  const readState = () => receive(parse(pdp.dataset.boSizeAlternativesState,null));
  on(pdp,STATE_EVENT,event => { if (event.target === pdp) receive(event.detail); });
  on(root,'toggle',() => { if (!root.open) reset(); });
  on(select,'change',reset);
  on(button,'click',search);
  on(window,'pagehide',reset);
  on(window,'pageshow',readState);
  readState();
  return () => { life.abort(); reset(); };
}

/** @bo/loader contract. */
export function init(root, { signal } = {}) {
  const cleanup = mountSizeAlternatives(root);
  if (cleanup) signal?.addEventListener('abort', cleanup, { once: true });
}

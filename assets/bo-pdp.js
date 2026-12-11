(() => {
  function validProductData(data) {
    if (!data || !Array.isArray(data.variants) || !Array.isArray(data.options) || !Array.isArray(data.optionValues)) return false;
    const optionCount = data.options.length;
    const validVariant = variant => variant && variant.id != null && Array.isArray(variant.options) && variant.options.length === optionCount && (!variant.sellingPlans || Array.isArray(variant.sellingPlans));
    return data.productId != null && typeof data.productUrl === 'string' &&
      data.optionValues.length === optionCount && data.optionValues.every(values => Array.isArray(values) && values.every(value => value && typeof value.name === 'string')) &&
      data.variants.every(validVariant) && (data.selectedVariant === null || validVariant(data.selectedVariant)) &&
      data.labels && ['add', 'soldout', 'added'].every(key => typeof data.labels[key] === 'string') &&
      data.wishlistProduct && typeof data.wishlistProduct.handle === 'string';
  }
  function initializePdp(section) {
    let productData;
    try {
      productData = JSON.parse(section.querySelector('[data-eme-product-json]').textContent);
      if (!validProductData(productData)) return;
    } catch (error) {
      console.warn('No se pudo inicializar la ficha de producto.', error);
      return;
    }

    const controller = new AbortController();
    const { signal } = controller;
    const on = (target, type, listener, options = {}) => target?.addEventListener(type, listener, { ...options, signal });
    const guideDialog = section.querySelector('[data-pdp-guide-dialog]');
    const guideLinks = [...section.querySelectorAll('.eme-pdp__guide-link')];
    const measurements = section.querySelector('.bo-measurements');
    if (guideLinks.length && measurements && typeof guideDialog?.showModal === 'function') {
      const content = guideDialog.querySelector('[data-pdp-guide-content]');
      const close = guideDialog.querySelector('[data-pdp-guide-close]');
      let guideOrigin = null;
      content.append(measurements);
      const openGuide = link => {
        if (guideDialog.open) return;
        guideOrigin = link;
        guideDialog.showModal();
        content.scrollTop = 0;
        close.focus({ preventScroll: true });
        scheduleStickyOverlay();
      };
      for (const link of guideLinks) {
        link.setAttribute('aria-haspopup', 'dialog');
        link.setAttribute('aria-controls', guideDialog.id);
        on(link, 'click', event => {
          if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
          event.preventDefault();
          openGuide(link);
        });
      }
      on(close, 'click', () => guideDialog.close());
      on(guideDialog, 'click', event => {
        if (event.target !== guideDialog) return;
        const rect = guideDialog.getBoundingClientRect();
        if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) guideDialog.close();
      });
      on(guideDialog, 'close', () => {
        guideOrigin?.focus({ preventScroll: true });
        scheduleStickyOverlay();
      });
      const openLinkedGuide = () => {
        if (window.location.hash === '#' + measurements.id) openGuide(guideLinks[0]);
      };
      on(window, 'hashchange', openLinkedGuide);
      queueMicrotask(() => { if (!signal.aborted) openLinkedGuide(); });
      signal.addEventListener('abort', () => {
        if (guideDialog.open) guideDialog.close();
        guideDialog.before(measurements);
        guideLinks.forEach(link => { link.removeAttribute('aria-haspopup'); link.removeAttribute('aria-controls'); });
      }, { once: true });
    }
    const timers = new Set();
    const later = (callback, ms) => {
      const id = window.setTimeout(() => { timers.delete(id); if (!signal.aborted) callback(); }, ms);
      timers.add(id);
      return id;
    };
    const cancelTimer = (id) => { window.clearTimeout(id); timers.delete(id); };
    const variantInput = section.querySelector('[data-variant-id]');
    const quantityInput = section.querySelector('[data-quantity-input]');
    const formComponent = section.querySelector('product-form-component');
    const form = section.querySelector('form');
    const addButton = section.querySelector('[data-add-button]');
    const addText = section.querySelector('[data-add-button-text]');
    const addContainer = section.querySelector('add-to-cart-component');
    const sizePromptButton = section.querySelector('[data-size-prompt-button]');
    const price = section.querySelector('[data-product-price]');
    const comparePrice = section.querySelector('[data-compare-price]');
    const priceRow = section.querySelector('[data-price-row]');
    const expressLabel = section.querySelector('[data-bo-pdp-express]');
    const status = section.querySelector('[data-selection-status]');
    const errorBox = section.querySelector('[data-form-error]');
    const errorText = section.querySelector('[data-form-error-text]');
    const addRecovery = section.querySelector('[data-add-recovery]');
    const productReload = section.querySelector('[data-product-reload]');
    const planSelect = section.querySelector('[data-selling-plan]');
    const whatsappLinks = [...section.querySelectorAll('[data-eme-whatsapp-link]')];
    const groups = [...section.querySelectorAll('[data-option-group]')];
    const slides = [...section.querySelectorAll('[data-gallery-slide]')];
    // Indexamos las opciones una sola vez: su markup no cambia al elegir una talla.
    const optionGroups = groups.map(group => ({
      group,
      index: Number(group.dataset.optionIndex),
      buttons: [...group.querySelectorAll('[data-option-value]')].map(button => ({
        button,
        lowStock: button.querySelector('[data-low-stock]')
      }))
    }));
    const stickyPurchase = section.querySelector('[data-sticky-purchase]');
    const stickyButton = section.querySelector('[data-sticky-add]');
    const stickyReview = section.querySelector('[data-sticky-review]');
    const stickyPrice = section.querySelector('[data-sticky-price]');
    const stickySelection = section.querySelector('[data-sticky-selection]');
    const sizeGroups = optionGroups.filter(({ group, buttons }) => /talla|talle|size|medida/i.test(group.dataset.optionName || '') && buttons.length > 1);
    const pendingSizeIndexes = new Set(productData.requiresSizeSelection ? sizeGroups.map(({ index }) => index) : []);
    let stickyFrame = 0;

    const pageFooter = document.querySelector('#footer-group, .shopify-section-group-footer-group, main ~ footer, body > footer');
    const wishlistProduct = productData.wishlistProduct;
    let selectedOptions = productData.selectedVariant?.options?.slice() || productData.optionValues.map(values => values.find(value => value.selected)?.name || values[0]?.name || '');
    let currentVariant = productData.selectedVariant || null;
    let resolving = false;
    let submitting = false;
    let submissionUncertain = false;
    let variantRequest = null;
    let requestSequence = 0;
    let submissionSequence = 0;
    let submitTimer = 0;
    let buttonTimer = 0;
    let headerFrame = 0;
    let initialMedia = true;
    let previousVariantId = null;
    let previousWhatsappKey = '';
    let previousPlanSignature = '';
    let previousAlternativesState = '';
    const sizeAlternativesRoot = section.querySelector('[data-bo-size-alternatives]');


    const serverMode = Number(productData.variantCount) >= 250;
    const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const announce = message => { if (status) status.textContent = message; };
    const showError = message => {
      if (errorText) errorText.textContent = message;
      errorBox?.classList.remove('hidden');
      announce(message);
    };
    const clearError = () => { errorBox?.classList.add('hidden'); if (errorText) errorText.textContent = ''; };

    function syncAnnouncement() {
      const hide = [...document.querySelectorAll('[data-eme-pdp]')].some(pdp => pdp.dataset.hideThemeAnnouncement === 'true');
      document.documentElement.classList.toggle('eme-pdp-page--no-announcement', hide);
    }
    syncAnnouncement();

    // Medimos el header únicamente si el editor exige reservar su espacio.
    // En la PDP publicada esta opción está activada, por lo que se conserva el layout.
    const reserveHeader = section.dataset.reserveHeaderSpace === 'true';
    const headerSelector = '[data-eme-header], #header-component';
    const observed = new Set();
    const headerResize = reserveHeader && 'ResizeObserver' in window ? new ResizeObserver(() => scheduleHeader()) : null;
    let needsHeaderDiscovery = false;
    const headerMutation = reserveHeader && 'MutationObserver' in window ? new MutationObserver(records => {
      let discover = false;
      for (const record of records) {
        if (record.type === 'attributes') { scheduleHeader(); return; }
        for (const node of [...record.addedNodes, ...record.removedNodes]) {
          if (node instanceof Element &&
              (node.matches(headerSelector + ', .eme-header__shell') || node.querySelector(headerSelector + ', .eme-header__shell'))) {
            discover = true;
            break;
          }
        }
        if (discover) break;
      }
      if (discover) scheduleHeader(true);
    }) : null;
    function measureHeader() {
      if (!reserveHeader) return;
      const sectionTop = section.getBoundingClientRect().top + window.scrollY;
      const gap = Math.max(0, Number(section.dataset.headerSafeGap) || 0);
      let clearance = 0;
      for (const header of observed) {
        if (!header.isConnected) continue;
        const shell = header.querySelector('.eme-header__shell') || header;
        const rect = shell.getBoundingClientRect();
        const shellStyle = getComputedStyle(shell);
        if (shellStyle.display === 'none' || shellStyle.visibility === 'hidden' ||
            rect.height <= 0 || rect.width <= 0) continue;
        let positioning = shell;
        let overlayPosition = '';
        while (positioning && positioning !== document.body) {
          const position = getComputedStyle(positioning).position;
          if (position === 'fixed' || position === 'absolute') {
            overlayPosition = position;
            break;
          }
          positioning = positioning.parentElement;
        }
        if (!overlayPosition) continue;
        const headerBottom = rect.bottom + (overlayPosition === 'fixed' ? 0 : window.scrollY);
        const overlap = Math.max(0, headerBottom - sectionTop + gap);
        const maxClearance = rect.height + gap * 2;
        clearance = Math.max(clearance, Math.min(overlap, maxClearance));
      }
      const value = `${Math.ceil(clearance)}px`;
      if (section.style.getPropertyValue('--eme-header-clearance') !== value) {
        section.style.setProperty('--eme-header-clearance', value);
      }
    }
    function observeHeaders() {
      for (const header of [...observed]) if (!header.isConnected) observed.delete(header);
      for (const header of document.querySelectorAll(headerSelector)) {
        if (observed.has(header)) continue;
        observed.add(header);
        headerResize?.observe(header);
        const shell = header.querySelector('.eme-header__shell');
        if (shell) headerResize?.observe(shell);
        headerMutation?.observe(header, { attributes: true, attributeFilter: ['style', 'class', 'transparent', 'hidden'] });
        if (shell) headerMutation?.observe(shell, { attributes: true, attributeFilter: ['style', 'class', 'hidden'] });
      }
    }
    function scheduleHeader(discover = false) {
      if (!reserveHeader || signal.aborted) return;
      if (discover === true) needsHeaderDiscovery = true;
      if (headerFrame) return;
      headerFrame = requestAnimationFrame(() => {
        headerFrame = 0;
        if (signal.aborted) return;
        try {
          // No volver a buscar headers en cada resize/animación de la página.
          if (needsHeaderDiscovery) { needsHeaderDiscovery = false; observeHeaders(); }
          measureHeader();
        } catch (error) {}
      });
    }
    if (reserveHeader) {
      try { observeHeaders(); measureHeader(); } catch (error) {}
      const headerHost = document.querySelector('#header-group');
      if (headerHost) headerMutation?.observe(headerHost, { childList: true, subtree: true });
      else if (document.body) headerMutation?.observe(document.body, { childList: true });
      ['resize', 'orientationchange', 'pageshow', 'load'].forEach(type => on(window, type, () => scheduleHeader(), { passive: true }));
      ['shopify:section:load', 'shopify:section:reorder'].forEach(type => on(document, type, () => scheduleHeader(true)));
      document.fonts?.ready.then(() => scheduleHeader()).catch(() => {});
    }


    function updateGallery(mediaId, scroll = false) {
      section.dispatchEvent(new CustomEvent('eme:pdp:show-media', { detail: { mediaId, scroll } }));
    }
    const matches = (variant, values) => values.every((value, index) => String(variant.options[index]) === String(value));
    const optionKey = values => JSON.stringify(values.map(String));
    // Para catálogos bajo el límite de Shopify: búsquedas exactas O(1).
    // Se mantienen el orden y las reglas de disponibilidad originales.
    const variantsByOptions = new Map();
    if (!serverMode) {
      for (const variant of productData.variants) variantsByOptions.set(optionKey(variant.options), variant);
    }
    function optionVariant(index, value) {
      const values = selectedOptions.slice();
      values[index] = value;
      const exact = variantsByOptions.get(optionKey(values));
      if (exact?.available) return exact;
      const prefix = values.slice(0, index + 1);
      return productData.variants.find(variant => variant.available && matches(variant, prefix));
    }
    function updateOptions() {
      const threshold = Math.max(1, Number(productData.lowStockThreshold) || 1);
      for (const { index, buttons } of optionGroups) {
        for (const { button, lowStock } of buttons) {
          const selected = !pendingSizeIndexes.has(index) && String(selectedOptions[index]) === button.dataset.value;
          const variant = serverMode ? null : optionVariant(index, button.dataset.value);
          const serverValue = serverMode ? productData.optionValues[index]?.find(value => String(value.name) === button.dataset.value) : null;
          const available = serverMode ? Boolean(serverValue?.available) : Boolean(variant);
          if (button.disabled === available) button.disabled = !available;
          button.classList.toggle('is-selected', selected);
          if (button.getAttribute('aria-pressed') !== String(selected)) button.setAttribute('aria-pressed', String(selected));
          if (lowStock) {
            const exactOptions = selectedOptions.slice();
            exactOptions[index] = button.dataset.value;
            const exact = serverMode
              ? (selected && currentVariant ? currentVariant : null)
              : variantsByOptions.get(optionKey(exactOptions));
            const units = Number(exact?.inventoryQuantity);
            const low = Boolean(exact?.available && exact.inventoryManaged && exact.inventoryPolicy !== 'continue' &&
              Number.isFinite(units) && units >= Math.max(1, Number(exact.quantityMin) || 1) && units <= threshold);
            if (lowStock.hidden === low) lowStock.hidden = !low;
          }
        }
      }
    }
    function syncSizeAlternatives() {
      if (!sizeAlternativesRoot) return;
      const group = sizeGroups.length === 1 ? sizeGroups[0] : null;
      const unavailableSizes = [];
      if (group && !serverMode) {
        for (const {button} of group.buttons) {
          const tuple = selectedOptions.slice();
          tuple[group.index] = button.dataset.value;
          const exact = variantsByOptions.get(optionKey(tuple));
          if (exact && exact.available === false) unavailableSizes.push(String(button.dataset.value));
        }
      }
      const detail = {
        productId: String(productData.productId), unavailableSizes,
        selectedSize: group && !pendingSizeIndexes.has(group.index) ? String(selectedOptions[group.index]) : null,
        contextKey: optionKey(selectedOptions),
        busy: Boolean(submitting || resolving || submissionUncertain)
      };
      const serialized = JSON.stringify(detail);
      if (serialized === previousAlternativesState) return;
      previousAlternativesState = serialized;
      section.setAttribute('data-bo-size-alternatives-state', serialized);
      section.dispatchEvent(new CustomEvent('bo:pdp:selection-state', {detail}));
    }
    function updatePlanOptions(variant) {
      if (!planSelect) return;
      const signature = JSON.stringify([productData.requiresSellingPlan, variant?.id || '', variant?.sellingPlans || []]);
      if (signature === previousPlanSignature) return;
      previousPlanSignature = signature;
      const previous = planSelect.value;
      const options = [];
      if (!productData.requiresSellingPlan) options.push(new Option('Compra única', ''));
      for (const plan of variant?.sellingPlans || []) options.push(new Option(plan.name, String(plan.id)));
      planSelect.replaceChildren(...options);
      if (options.some(option => option.value === previous)) planSelect.value = previous;
    }
    function updatePrice() {
      const allocation = currentVariant?.sellingPlans?.find(plan => String(plan.id) === planSelect?.value);
      const resource = allocation || currentVariant;
      const priceText = resource?.priceFormatted || '';
      if (price && price.textContent !== priceText) price.textContent = priceText;
      const sale = Boolean(resource && Number(resource.compareAtPrice) > Number(resource.price));
      if (comparePrice) {
        const compareText = sale ? resource.compareAtPriceFormatted : '';
        if (comparePrice.textContent !== compareText) comparePrice.textContent = compareText;
        comparePrice.classList.toggle('is-hidden', !sale);
      }
      priceRow?.classList.toggle('is-sale', sale);
      const badge = priceRow?.querySelector('[data-bo-saving]');
      if (badge) {
        const percent = sale && currentVariant?.available ? Math.round(100 * (resource.compareAtPrice - resource.price) / resource.compareAtPrice) : 0;
        badge.hidden = percent < 1;
        const label = percent > 0 ? percent + '% OFF' : '';
        if (badge.textContent !== label) badge.textContent = label;
      }
    }
    function validQuantityForVariant(variant, rawQuantity) {
      if (!variant?.available) return false;
      const quantity = Number(rawQuantity);
      const minimum = Math.max(1, Number(variant.quantityMin) || 1);
      const increment = Math.max(1, Number(variant.quantityIncrement) || 1);
      const maximum = Number(variant.quantityMax);
      if (!Number.isSafeInteger(quantity) || quantity < minimum || (quantity - minimum) % increment !== 0) return false;
      if (Number.isFinite(maximum) && maximum > 0 && quantity > maximum) return false;
      if (variant.inventoryManaged && variant.inventoryPolicy !== 'continue') {
        const remaining = Number(variant.inventoryQuantity);
        if (Number.isFinite(remaining) && quantity > remaining) return false;
      }
      return true;
    }
    function canPurchase() {
      if (submissionUncertain || pendingSizeIndexes.size || !currentVariant?.available || resolving || !validQuantityForVariant(currentVariant, quantityInput?.value)) return false;
      return !productData.requiresSellingPlan || Boolean(currentVariant.sellingPlans?.some(plan => String(plan.id) === planSelect?.value));
    }
    function syncExpressLabel() {
      if (!expressLabel) return;
      const hasPhysicalStock = variant => Boolean(variant?.available && variant.requiresShipping &&
        variant.inventoryManaged && Number(variant.inventoryQuantity) > 0);
      let eligible = false;
      if (!resolving && currentVariant) {
        if (pendingSizeIndexes.size) {
          eligible = productData.variants.some(variant => hasPhysicalStock(variant) &&
            selectedOptions.every((option, index) =>
              pendingSizeIndexes.has(index) || String(variant.options[index]) === String(option)));
        } else {
          eligible = hasPhysicalStock(currentVariant);
        }
      }
      expressLabel.hidden = !eligible;
    }
    function updateSelectedVariant({ media = true, url = true, plans = true } = {}) {
      if (!serverMode) currentVariant = productData.variants.find(variant => matches(variant, selectedOptions)) || null;
      if (variantInput) {
        const previous = variantInput.value;
        variantInput.value = currentVariant ? String(currentVariant.id) : '';
        variantInput.disabled = submissionUncertain || pendingSizeIndexes.size > 0 || !currentVariant?.available || resolving;
        if (previous !== variantInput.value) variantInput.dispatchEvent(new Event('change', { bubbles: true }));
      }
      if (quantityInput) {
        const min = Math.max(1, Number(currentVariant?.quantityMin) || 1);
        const variantId = currentVariant?.id != null ? String(currentVariant.id) : '';
        // Una actualización de precio, modalidad o carrito no debe reiniciar
        // una cantidad válida para la misma variante.
        if (previousVariantId !== variantId || !validQuantityForVariant(currentVariant, quantityInput.value)) {
          quantityInput.value = String(min);
        }
        previousVariantId = variantId;
        if (formComponent && formComponent.dataset.quantityDefault !== quantityInput.value) {
          formComponent.dataset.quantityDefault = quantityInput.value;
        }
      }
      if (plans) updatePlanOptions(currentVariant);
      syncExpressLabel();
      updatePrice();
      if (addContainer) addContainer.dataset.productVariantMedia = currentVariant?.featuredImage || productData.wishlistProduct?.image || '';
      if (addButton) addButton.disabled = submitting || !canPurchase();
      if (addText) {
        const waitingForPlan = Boolean(currentVariant?.available && productData.requiresSellingPlan && !planSelect?.value);
        addText.textContent = submissionUncertain ? productData.labels.reviewCart : resolving ? 'Actualizando…' : pendingSizeIndexes.size ? productData.labels.chooseSize : !currentVariant?.available ? productData.labels.soldout : waitingForPlan ? 'Selecciona modalidad de compra' : canPurchase() ? productData.labels.add : 'Revisa tu selección';
      }
      updateOptions();
      syncSizeAlternatives();
      updateWhatsappLink();
      syncStickyPurchase();

      if (media && currentVariant?.featuredMediaId) updateGallery(currentVariant.featuredMediaId, !initialMedia);
      initialMedia = false;
      if (url && !ShopifyDesignMode()) {
        try {
          const address = new URL(window.location.href);
          if (currentVariant && !pendingSizeIndexes.size) { address.searchParams.set('variant', currentVariant.id); address.searchParams.delete('option_values'); address.searchParams.delete('bo_color'); }
          else address.searchParams.delete('variant');
          if (address.href !== window.location.href) window.history.replaceState(window.history.state, '', address);
        } catch (error) {}
      }
    }
    function displayOptionName(name) {
      return /talla|talle|size|medida|tamaño|tamano/i.test(name) ? productData.labels.size : name;
    }
    function updateWhatsappLink() {
      if (!whatsappLinks.length) return;
        const currentKey = JSON.stringify([currentVariant?.id || '', selectedOptions, [...pendingSizeIndexes]]);
      if (currentKey === previousWhatsappKey) return;
      whatsappLinks.forEach(whatsappLink => { try {
        const destination = new URL(whatsappLink.href);
        // La selección siempre corresponde a la PDP visible; no inferir stock ni tallas.
        const variantDetails = productData.options
          .map((name, index) => ({ name: String(name || '').trim(), value: pendingSizeIndexes.has(index) ? '' : String(selectedOptions[index] || '').trim() }))
          .filter(item => item.value && item.value !== 'Default Title' && item.name.toLowerCase() !== 'title')
          .map(item => `${displayOptionName(item.name)}: ${item.value}`);
        const productUrl = new URL(productData.productUrl, productData.canonicalUrl || window.location.origin);
        if (currentVariant?.id && !pendingSizeIndexes.size) productUrl.searchParams.set('variant', String(currentVariant.id));
        const intro = String(whatsappLink.dataset.messageIntro || whatsappLink.dataset.sizeHelpIntro || productData.whatsappIntro || '').trim();
        const message = [intro, wishlistProduct.title, ...variantDetails, productUrl.toString()].filter(Boolean).join('\n');
        destination.searchParams.set('text', message);
        whatsappLink.href = destination.toString();
        if (!whatsappLink.dataset.messageIntro) whatsappLink.setAttribute('aria-label', `Consultar por WhatsApp sobre ${wishlistProduct.title}${variantDetails.length ? ', ' + variantDetails.join(', ') : ''} (abre otra pestaña)`);
      } catch (error) {
        // En caso de URL mal configurada, permanece el enlace inicial de Liquid.
      } });
      previousWhatsappKey = currentKey;
    }
    function ShopifyDesignMode() { return Boolean(window.Shopify?.designMode); }
    function applyColorContext(address) {
      const explicitVariant = productData.variants.find(variant => String(variant.id) === address.searchParams.get('variant'));
      if (explicitVariant) return false;
      const color = address.searchParams.get('bo_color');
      const colorIndex = productData.options.findIndex(name => /color|colour|tono/i.test(name));
      if (!color || colorIndex < 0 || !productData.optionValues[colorIndex]?.some(value => value.name === color)) return false;
      const candidates = productData.variants.filter(variant => String(variant.options[colorIndex]) === color);
      const nextOptions = selectedOptions.slice();
      nextOptions[colorIndex] = color;
      const candidate = candidates.find(variant => variant.available && matches(variant, nextOptions)) || candidates.find(variant => variant.available) || candidates[0];
      if (!candidate && !serverMode) return false;
      selectedOptions = candidate ? candidate.options.slice() : nextOptions;
      currentVariant = candidate || null;
      return true;
    }
    async function resolveServerVariant() {
      const sequence = ++requestSequence;
      variantRequest?.abort();
      const request = new AbortController();
      variantRequest = request;
      resolving = true;
      clearError();
      updateSelectedVariant({ media: false, url: false, plans: false });
      const timeout = later(() => request.abort(), 12000);
      try {
        const address = new URL(productData.productUrl, window.location.origin);
        const ids = productData.optionValues.map((values, index) => values.find(value => String(value.name) === String(selectedOptions[index]))?.id);
        if (ids.some(id => !id)) throw new Error('No se pudo resolver la selección.');
        address.searchParams.set('section_id', section.dataset.sectionId);
        address.searchParams.set('option_values', ids.join(','));
        const response = await fetch(address, { credentials: 'same-origin', signal: request.signal });
        if (!response.ok) throw new Error('No se pudo actualizar la variante.');
        const html = new DOMParser().parseFromString(await response.text(), 'text/html');
        const node = html.querySelector('[data-eme-product-json]');
        const next = JSON.parse(node?.textContent || 'null');
        if (!validProductData(next) || String(next.productId) !== String(productData.productId) || next.options.length !== productData.options.length) throw new Error('Respuesta de producto inválida.');
        if (signal.aborted || sequence !== requestSequence) return;
        productData = next;
        currentVariant = next.selectedVariant;
        if (currentVariant) selectedOptions = currentVariant.options.slice();
        resolving = false;
        updateSelectedVariant();
        announce(currentVariant?.available ? `Seleccionado: ${selectedOptions.join(' / ')}` : 'Esta combinación no está disponible.');
      } catch (error) {
        if (signal.aborted || sequence !== requestSequence) return;
        resolving = false;
        currentVariant = null;
        updateSelectedVariant({ media: false, url: false, plans: false });
        showError('No se pudo actualizar la selección. Vuelve a elegir una opción para reintentar.');
      } finally {
        cancelTimer(timeout);
      }
    }
    groups.forEach(group => on(group, 'click', event => {
      const button = event.target.closest('[data-option-value]');
      if (!button || !group.contains(button) || button.disabled || submitting) return;
      const index = Number(group.dataset.optionIndex);
      if (selectedOptions[index] === button.dataset.value && !resolving && currentVariant && !pendingSizeIndexes.has(index)) return;
      pendingSizeIndexes.delete(index);
      selectedOptions[index] = button.dataset.value;
      clearError();
      if (serverMode) { resolveServerVariant(); return; }
      const prefix = selectedOptions.slice(0, index + 1);
      const candidates = productData.variants.filter(variant => variant.available && matches(variant, prefix));
      if (!candidates.some(variant => matches(variant, selectedOptions))) {
        const score = variant => selectedOptions.reduce((sum, value, i) => sum + (String(variant.options[i]) === String(value) ? 1 : 0), 0);
        candidates.sort((a, b) => score(b) - score(a));
        if (candidates[0]) {
          const nextOptions = candidates[0].options.slice();
          sizeGroups.forEach(({ index: sizeIndex }) => {
            if (sizeIndex !== index && String(nextOptions[sizeIndex]) !== String(selectedOptions[sizeIndex])) pendingSizeIndexes.add(sizeIndex);
          });
          selectedOptions = nextOptions;
        }
      }
      updateSelectedVariant();
      announce(`Seleccionado: ${selectedOptions.join(' / ')}`);
    }));
    on(planSelect, 'change', () => { if (!submitting) updateSelectedVariant({ media: false, plans: false }); });
    function getPendingSizeChoice() {
      if (!pendingSizeIndexes.size || submitting || resolving || submissionUncertain) return null;
      const group = sizeGroups.find(({ index }) => pendingSizeIndexes.has(index))?.group;
      const button = group?.querySelector('button[data-option-value]:not(:disabled)');
      return button ? { group, button } : null;
    }
    function focusPendingSize() {
      const choice = getPendingSizeChoice();
      if (!choice) return;
      choice.group.scrollIntoView({ block: 'center', behavior: reducedMotion() ? 'auto' : 'smooth' });
      choice.button.focus({ preventScroll: true });
      announce(productData.labels.sizePrompt);
    }
    on(sizePromptButton, 'click', focusPendingSize);
    function syncStickyPurchase() {
      const pendingChoice = getPendingSizeChoice();
      const promptVisible = Boolean(pendingChoice && sizePromptButton && addContainer);
      sizePromptButton?.toggleAttribute('hidden', !promptVisible);
      addContainer?.toggleAttribute('hidden', promptVisible);
      if (!stickyPurchase || !stickyButton || !addButton) return;
      // Runs on state changes only (never on scroll); write only what changed.
      const stickyPriceText = price?.textContent || '';
      if (stickyPrice && stickyPrice.textContent !== stickyPriceText) stickyPrice.textContent = stickyPriceText;
      const stickySelectionText = pendingSizeIndexes.size
        ? productData.labels.chooseSize
        : productData.options.map((name, index) => `${displayOptionName(name)}: ${selectedOptions[index] || ''}`).filter(value => !value.startsWith('Title:')).join(' / ');
      if (stickySelection && stickySelection.textContent !== stickySelectionText) stickySelection.textContent = stickySelectionText;
      const stickyText = submitting || (resolving && submissionUncertain) ? productData.labels.updating : addText?.textContent || productData.labels.add;
      if (stickyButton.textContent !== stickyText) stickyButton.textContent = stickyText;
      const stickyDisabled = submitting || resolving || submissionUncertain || (pendingSizeIndexes.size ? !pendingChoice : !canPurchase());
      if (stickyButton.disabled !== stickyDisabled) stickyButton.disabled = stickyDisabled;
      const reviewHadFocus = stickyReview && document.activeElement === stickyReview;
      if (stickyReview) {
        const showReview = submissionUncertain && !submitting && !resolving;
        stickyReview.toggleAttribute('hidden', !showReview);
        stickyButton.toggleAttribute('hidden', showReview);
      }
      const stickyBusy = String(submitting || resolving);
      if (stickyPurchase.getAttribute('aria-busy') !== stickyBusy) stickyPurchase.setAttribute('aria-busy', stickyBusy);
      updateStickyVisibility();
      if (reviewHadFocus && stickyReview.hidden && !stickyPurchase.hidden && !stickyButton.disabled && stickyButton.getClientRects().length) {
        const active = document.activeElement;
        if (active === stickyReview || active === document.body) stickyButton.focus({ preventScroll: true });
      }
    }
    // Visibility of the sticky bar (phones and tablets): shown while the main add button
    // (or the size prompt that replaces it) is outside the viewport, hidden while the
    // footer is in view or a header panel/dialog is open. Observers, no scroll handlers.
    const stickyQuery = window.matchMedia('(max-width: 1023px)');
    const stickyInView = new Map();
    let stickyFooterInView = false;
    let stickyOverlayOpen = false;
    function readStickyOverlay() {
      stickyOverlayOpen = Boolean(document.querySelector('dialog[open], .eme-header.is-cart-open, .eme-header.is-drawer-open, .eme-header.is-wishlist-open, .eme-header[data-open-panel="search"], [data-eme-mobile-sheet].is-open'));
    }
    function updateStickyVisibility() {
      if (!stickyPurchase || !stickyButton || !addButton) return;
      const target = sizePromptButton && !sizePromptButton.hidden ? sizePromptButton : addButton;
      // Until the observer reports, treat the main button as visible (no flash on load).
      const mainInView = stickyInView.has(target) ? stickyInView.get(target) : true;
      const hidden = !stickyQuery.matches || mainInView || stickyFooterInView || stickyOverlayOpen;
      if (stickyPurchase.hidden !== hidden) stickyPurchase.hidden = hidden;
    }
    const stickyIntersection = stickyPurchase && 'IntersectionObserver' in window ? new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (entry.target === pageFooter) stickyFooterInView = entry.isIntersecting;
        else stickyInView.set(entry.target, entry.isIntersecting);
      });
      updateStickyVisibility();
    }) : null;
    [addButton, sizePromptButton, pageFooter].forEach(element => { if (element) stickyIntersection?.observe(element); });
    on(stickyQuery, 'change', updateStickyVisibility);
    function scheduleStickyOverlay() {
      if (stickyFrame || signal.aborted) return;
      stickyFrame = requestAnimationFrame(() => { stickyFrame = 0; if (!signal.aborted) { readStickyOverlay(); updateStickyVisibility(); } });
    }
    readStickyOverlay();
    const stickyOverlayObserver = 'MutationObserver' in window ? new MutationObserver(scheduleStickyOverlay) : null;
    const stickyHeader = document.querySelector('[data-eme-header]');
    if (stickyHeader) stickyOverlayObserver?.observe(stickyHeader, { attributes: true, attributeFilter: ['class', 'data-open-panel'] });
    stickyOverlayObserver?.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    // "¿Cuál es mi talla?": bo-size-finder.js is fetched on first intent (hover, focus, tap) or,
    // when this device already saved its measurements, at idle time to label the saved size.
    const finderTrigger = section.querySelector('[data-size-finder-trigger]');
    const finderDialog = section.querySelector('[data-size-finder]');
    if (finderTrigger && finderDialog && typeof finderDialog.showModal === 'function' && finderTrigger.dataset.src) {
      finderTrigger.hidden = false;
      let finderReady = null;
      const loadFinder = () => {
        finderReady ||= import(finderTrigger.dataset.src)
          .then(module => module.mount(section, { signal, onToggle: scheduleStickyOverlay }))
          .catch(error => { finderReady = null; throw error; });
        return finderReady;
      };
      const warmFinder = () => { loadFinder().catch(() => {}); };
      on(finderTrigger, 'pointerenter', warmFinder, { once: true, passive: true });
      on(finderTrigger, 'focus', warmFinder, { once: true });
      on(finderTrigger, 'click', async () => {
        try { (await loadFinder())?.open(finderTrigger); }
        catch (error) { console.warn('No se pudo abrir el buscador de talla.', error); }
      });
      let saved = false;
      try { saved = Boolean(localStorage.getItem('bo_size_finder_v1')); } catch (error) {}
      if (saved) {
        if ('requestIdleCallback' in window) requestIdleCallback(() => { if (!signal.aborted) warmFinder(); }, { timeout: 2500 });
        else later(warmFinder, 1200);
      }
      signal.addEventListener('abort', () => { finderTrigger.hidden = true; if (finderDialog.open) finderDialog.close(); }, { once: true });
    }
    on(stickyButton, 'click', () => {
      if (submitting || resolving || submissionUncertain) return;
      if (pendingSizeIndexes.size) {
        focusPendingSize();
        return;
      }
      if (canPurchase()) form?.requestSubmit(addButton);
    });
    section.querySelectorAll('[data-preorder-details], [data-product-details-open]').forEach(link => on(link, 'click', () => {
      const details = section.querySelector('[data-product-details]');
      if (details) details.open = true;
    }));
    on(window, 'popstate', () => {
      if (submitting) return;
      const id = new URL(location.href).searchParams.get('variant');
      const variant = productData.variants.find(item => String(item.id) === String(id));
      if (variant) { pendingSizeIndexes.clear(); selectedOptions = variant.options.slice(); currentVariant = variant; updateSelectedVariant(); }
      else if (serverMode && id) window.location.reload();
      else {
        if (productData.variants.some(item => item.available)) sizeGroups.forEach(({ index }) => pendingSizeIndexes.add(index));
        const colorApplied = applyColorContext(new URL(location.href));
        updateSelectedVariant({ url: false });
        if (colorApplied && serverMode) resolveServerVariant();
      }
    });

    function releaseSubmission(success = false, sequence = submissionSequence) {
      if (signal.aborted || !submitting || sequence !== submissionSequence) return;
      submitting = false;
      cancelTimer(submitTimer);
      form?.removeAttribute('aria-busy');
      if (planSelect) planSelect.disabled = false;
      updateSelectedVariant({ media: false, url: false, plans: false });
      if (success) announce(productData.labels.added);
    }
    function markSubmissionUncertain(sequence = submissionSequence) {
      if (signal.aborted || sequence !== submissionSequence || submissionUncertain || !submitting) return;
      submissionUncertain = true;
      if (addRecovery) addRecovery.hidden = false;
      if (productReload) productReload.href = window.location.href;
      releaseSubmission(false, sequence);
      announce(productData.labels.addUnconfirmed);
      document.dispatchEvent(new CustomEvent('eme:cart:uncertain', { detail: { sourceId: section.id } }));
    }
    function settleSubmission(result, sequence) {
      if (signal.aborted || sequence !== submissionSequence) return;
      if (!result?.cart || typeof result.detail?.didError !== 'boolean') { markSubmissionUncertain(sequence); return; }
      const success = result?.detail?.didError !== true;
      if (submissionUncertain) {
        submissionUncertain = false;
        if (addRecovery) addRecovery.hidden = true;
        clearError();
        updateSelectedVariant({ media: false, url: false, plans: false });
        if (success) announce(productData.labels.added);
      } else releaseSubmission(success, sequence);
    }
    on(window, 'submit', event => {
      if (event.target !== form) return;
      if (submitting || !canPurchase() || String(variantInput?.value) !== String(currentVariant?.id) || !form.checkValidity()) {
        event.preventDefault();
        event.stopImmediatePropagation();
        if (!submitting) showError(submissionUncertain ? productData.labels.addUnconfirmed : pendingSizeIndexes.size ? productData.labels.sizePrompt : resolving ? 'Espera a que se actualice la selección.' : 'Revisa la variante y la modalidad de compra antes de añadir.');
        return;
      }
      clearError();
      if (!customElements.get('product-form-component')) return;
      submitting = true;
      syncSizeAlternatives();
      const sequence = ++submissionSequence;
      form.setAttribute('aria-busy', 'true');
      if (addText) addText.textContent = productData.labels.updating;
      syncStickyPurchase();
      submitTimer = later(() => markSubmissionUncertain(sequence), 20000);
      requestAnimationFrame(() => { if (!signal.aborted && submitting && sequence === submissionSequence) { addButton.disabled = true; if (planSelect) planSelect.disabled = true; } });
    }, { capture: true });
    on(section, 'shopify:cart:lines-update', event => {
      if (!formComponent?.contains(event.target) || !submitting) return;
      const promise = event.promise || event.detail?.promise;
      if (promise?.then) {
        const sequence = submissionSequence;
        promise.then(result => settleSubmission(result, sequence), () => markSubmissionUncertain(sequence));
      }
    });
    ['shopify:cart:error', 'cart:error'].forEach(type => on(section, type, event => {
      if (!formComponent?.contains(event.target)) return;
      const code = event.code || event.detail?.code;
      if (submitting && code !== 'INVALID') { markSubmissionUncertain(); return; }
      if (submissionUncertain) {
        if (code !== 'INVALID') { announce(productData.labels.addUnconfirmed); return; }
        submissionUncertain = false;
        if (addRecovery) addRecovery.hidden = true;
        updateSelectedVariant({ media: false, url: false, plans: false });
      }
      releaseSubmission();
      const message = event.detail?.description || event.error || event.detail?.message;
      const errorMessage = typeof message === 'string' && message ? message : 'No se pudo añadir el producto. Vuelve a intentarlo.';
      if (code === 'INVALID') {
        const sequence = submissionSequence;
        queueMicrotask(() => {
          if (!signal.aborted && sequence === submissionSequence && !submitting && !submissionUncertain) showError(errorMessage);
        });
      } else showError(errorMessage);
    }));
    on(section, 'cart:update', event => { if (formComponent?.contains(event.target)) releaseSubmission(true); });
    on(addButton, 'click', () => {
      if (addButton.disabled || submitting || reducedMotion() || addButton.dataset.emeCartAnimation === 'none') return;
      cancelTimer(buttonTimer);
      addButton.classList.remove('is-eme-cart-animating');
      void addButton.offsetWidth;
      addButton.classList.add('is-eme-cart-animating');
      buttonTimer = later(() => addButton.classList.remove('is-eme-cart-animating'), (parseInt(getComputedStyle(addButton).getPropertyValue('--eme-cart-animation-duration'), 10) || 500) + 80);
    });

    let wishlistMemory = [];
    let storageBlocked = false;
    const wishlistKey = 'eme_wishlist_v1';
    const wishButton = section.querySelector('[data-wishlist-button]');
    function sanitizeWishlist(items) {
      if (!Array.isArray(items)) return [];
      const seen = new Set();
      return items.filter(item => item && typeof item === 'object' && typeof item.handle === 'string' && item.handle.trim() && !seen.has(item.handle) && seen.add(item.handle)).slice(0, 60).map(item => ({ handle: item.handle.trim(), title: String(item.title || 'Producto'), url: String(item.url || '#'), image: String(item.image || ''), price: String(item.price || '') }));
    }
    function readWishlist() {
      try {
        if (!storageBlocked) wishlistMemory = sanitizeWishlist(JSON.parse(localStorage.getItem(wishlistKey) || '[]'));
      } catch (error) { storageBlocked = true; }
      return wishlistMemory.slice();
    }
    function syncWishlist(items = readWishlist()) {
      if (!wishButton) return;
      const saved = items.some(item => item.handle === wishlistProduct.handle);
      wishButton.classList.toggle('is-saved', saved);
      wishButton.setAttribute('aria-pressed', String(saved));
      wishButton.setAttribute('aria-label', `${saved ? 'Quitar de guardados' : 'Guardar'} ${wishlistProduct.title}`);
    }
    on(wishButton, 'click', () => {
      const toggle = new CustomEvent('eme:wishlist:toggle', {cancelable: true, detail: {product: wishlistProduct}});
      if (!document.dispatchEvent(toggle)) return;
      const items = readWishlist();
      const index = items.findIndex(item => item.handle === wishlistProduct.handle);
      if (index < 0 && items.length >= 60) {
        announce('Tu lista tiene 60 productos. Quita uno para guardar otro.');
        return;
      }
      if (index >= 0) items.splice(index, 1); else items.unshift(wishlistProduct);
      wishlistMemory = sanitizeWishlist(items);
      try { localStorage.setItem(wishlistKey, JSON.stringify(wishlistMemory)); } catch (error) { storageBlocked = true; }
      syncWishlist(wishlistMemory);
      document.dispatchEvent(new CustomEvent('eme:wishlist:updated', { detail: { items: wishlistMemory.slice(), count: wishlistMemory.length } }));
    });
    on(document, 'eme:wishlist:updated', event => { wishlistMemory = Array.isArray(event.detail?.items) ? sanitizeWishlist(event.detail.items) : readWishlist(); syncWishlist(wishlistMemory); });
    on(window, 'storage', event => { if (event.key === wishlistKey || event.key === null) syncWishlist(); });
    syncWishlist();

    if (currentVariant && !productData.variants.some(variant => String(variant.id) === String(currentVariant.id))) productData.variants.push(currentVariant);
    const initialAddress = new URL(window.location.href);
    const initialExplicitVariant = productData.variants.some(variant => String(variant.id) === initialAddress.searchParams.get('variant'));
    const initialColorApplied = applyColorContext(initialAddress);
    // initializeGallery ya mostró el medio inicial; la variante decide si cambiarlo.
    updateSelectedVariant({ url: initialExplicitVariant || Boolean(initialColorApplied && !pendingSizeIndexes.size && currentVariant?.available) });
    if (initialColorApplied && serverMode) resolveServerVariant();
    return () => {
      controller.abort();
      variantRequest?.abort();
      if (headerFrame) cancelAnimationFrame(headerFrame);
      if (stickyFrame) cancelAnimationFrame(stickyFrame);
      stickyOverlayObserver?.disconnect();
      stickyIntersection?.disconnect();
      headerResize?.disconnect();
      headerMutation?.disconnect();
      timers.forEach(id => clearTimeout(id));

      if (form) form.removeAttribute('aria-busy');
      observed.clear();
      queueMicrotask(syncAnnouncement);
    };
  }
  function initializeGallery(root) {
    const gallery = root.querySelector('[data-gallery]');
    if (!gallery) return { show() {}, destroy() {} };
    const controller = new AbortController();
    const { signal } = controller;
    const slideItems = [...gallery.querySelectorAll('[data-gallery-slide]')];
    const thumbItems = [...gallery.querySelectorAll('[data-gallery-thumb]')];
    const slideIndex = new Map(slideItems.map((slide, i) => [String(slide.dataset.mediaId), i]));
    let currentIndex = -1;
    let visibleIndex = -1;
    const stage = gallery.querySelector('[data-gallery-stage]');
    const counter = gallery.querySelector('[data-gallery-count]');
    const thumbsById = new Map(thumbItems.map(thumb => [String(thumb.dataset.mediaId), thumb]));
    let touch = null;
    let ignoreClickUntil = 0;
    const on = (target, type, listener, options = {}) => target?.addEventListener(type, listener, { ...options, signal });
    const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const pause = slide => {
      slide.querySelectorAll('video, model-viewer').forEach(media => {
        try { media.pause?.(); } catch (error) {}
      });
      slide.querySelectorAll('iframe').forEach(frame => {
        try {
          const address = new URL(frame.src, location.href);
          if (['www.youtube.com', 'www.youtube-nocookie.com'].includes(address.hostname)) frame.contentWindow?.postMessage(JSON.stringify({ event: 'command', func: 'pauseVideo', args: [] }), address.origin);
          if (address.hostname === 'player.vimeo.com') frame.contentWindow?.postMessage({ method: 'pause' }, address.origin);
        } catch (error) {}
      });
    };
    function revealImage(image) {
      const deferredSource = image.dataset.src || image.dataset.lazySrc;
      const deferredSet = image.dataset.srcset || image.dataset.lazySrcset;
      if (deferredSource && (!image.getAttribute('src') || image.getAttribute('src').startsWith('data:'))) image.src = deferredSource;
      if (deferredSet && !image.getAttribute('srcset')) image.srcset = deferredSet;
      image.loading = 'eager';
    }
    function keepThumbVisible(thumb) {
      const rail = thumb?.parentElement;
      if (!rail || !thumb) return;
      const rect = thumb.getBoundingClientRect();
      const railRect = rail.getBoundingClientRect();
      const behavior = reducedMotion() ? 'auto' : 'smooth';
      // Absolute targets (scrollTo) so rapid key/arrow presses during a smooth
      // scroll still land on the active thumbnail instead of accumulating deltas.
      if (rail.scrollWidth > rail.clientWidth) {
        if (rect.left < railRect.left) rail.scrollTo({ left: rail.scrollLeft + rect.left - railRect.left - 4, behavior });
        else if (rect.right > railRect.right) rail.scrollTo({ left: rail.scrollLeft + rect.right - railRect.right + 4, behavior });
      } else {
        if (rect.top < railRect.top) rail.scrollTo({ top: rail.scrollTop + rect.top - railRect.top - 4, behavior });
        else if (rect.bottom > railRect.bottom) rail.scrollTo({ top: rail.scrollTop + rect.bottom - railRect.bottom + 4, behavior });
      }
    }
    function setSlideVisible(slide, visible) {
      if (!slide) return;
      const wasActive = slide.classList.contains('is-active');
      slide.classList.toggle('is-active', visible);
      slide.hidden = !visible;
      slide.inert = !visible;
      slide.setAttribute('aria-hidden', String(!visible));
      if (visible) slide.querySelectorAll('img').forEach(revealImage);
      else if (wasActive) pause(slide);
    }
    const mainImage = slide => slide?.querySelector('img.eme-pdp__main-image') || null;
    // While a main image downloads, paint its (already loaded) thumbnail underneath as a
    // low-res placeholder. object-fit: contain and background-size: contain place both
    // in the same rectangle, so the swap is seamless.
    function withPlaceholder(index) {
      const image = mainImage(slideItems[index]);
      if (!image) return;
      if (!(image.complete && image.naturalWidth > 0) && !image.style.backgroundImage) {
        const thumbImage = thumbsById.get(String(slideItems[index].dataset.mediaId))?.querySelector('img');
        const source = thumbImage && thumbImage.complete && thumbImage.naturalWidth > 0 ? thumbImage.currentSrc || thumbImage.src : '';
        if (source) {
          image.style.backgroundImage = `url("${source.replace(/"/g, '%22')}")`;
          image.style.backgroundSize = 'contain';
          image.style.backgroundPosition = 'center';
          image.style.backgroundRepeat = 'no-repeat';
          const clear = () => ['background-image', 'background-size', 'background-position', 'background-repeat'].forEach(name => image.style.removeProperty(name));
          image.addEventListener('load', clear, { once: true, signal });
        }
      }
      revealImage(image);
    }
    // Starts the download of a slide's image (hover/focus on its thumbnail, neighbours
    // of the current slide) so switching rarely needs the placeholder at all.
    function warm(index) {
      const image = mainImage(slideItems[index]);
      if (image && image.loading !== 'eager') revealImage(image);
    }
    function warmNeighbours(index) {
      if (slideItems.length < 2) return;
      // The touch scroller does not wrap around: only warm slides a swipe can reach.
      if (scroller) {
        if (index + 1 < slideItems.length) warm(index + 1);
        if (index > 0) warm(index - 1);
        return;
      }
      warm((index + 1) % slideItems.length);
      warm((index - 1 + slideItems.length) % slideItems.length);
    }

    // Phones/tablets: the stage is a native scroll-snap scroller (see bo-pdp.css), so the
    // image follows the finger; counter and thumbnails follow the scroll position.
    const scrollerQuery = window.matchMedia('(max-width: 1023px)');
    let scroller = false;
    let scrollTarget = null;
    let scrollTargetTimer = 0;
    let scrollFrame = 0;
    let lastPointerType = 'mouse';
    const stageWidth = () => stage?.clientWidth || 1;

    function applyCurrent(index, scrollThumb = false) {
      const changed = index !== currentIndex || !gallery.dataset.galleryReady;
      if (scroller) {
        slideItems.forEach((slide, position) => {
          const active = position === index;
          if (!active && slide.classList.contains('is-active')) pause(slide);
          slide.classList.toggle('is-active', active);
          slide.hidden = false;
          slide.inert = !active;
          slide.setAttribute('aria-hidden', String(!active));
        });
        visibleIndex = index;
        withPlaceholder(index);
      } else if (visibleIndex === -1) {
        withPlaceholder(index);
        slideItems.forEach((slide, position) => setSlideVisible(slide, position === index));
        visibleIndex = index;
      } else if (visibleIndex !== index) {
        withPlaceholder(index);
        setSlideVisible(slideItems[visibleIndex], false);
        setSlideVisible(slideItems[index], true);
        visibleIndex = index;
      }
      if (gallery.dataset.galleryReady) warmNeighbours(index);
      else if ('requestIdleCallback' in window) requestIdleCallback(() => { if (!signal.aborted) warmNeighbours(currentIndex); }, { timeout: 3000 });
      if (changed) {
        thumbItems.forEach(thumb => {
          const active = String(thumb.dataset.mediaId) === String(slideItems[index].dataset.mediaId);
          thumb.classList.toggle('is-active', active);
          thumb.setAttribute('aria-current', String(active));
        });
        if (counter) counter.textContent = `${index + 1} / ${slideItems.length}`;
      }
      currentIndex = index;
      if (scrollThumb) keepThumbVisible(thumbsById.get(String(slideItems[index].dataset.mediaId)));
    }
    function clearScrollTarget() {
      scrollTarget = null;
      clearTimeout(scrollTargetTimer);
    }
    function scrollStageTo(index, smooth) {
      if (!stage) return;
      clearScrollTarget();
      if (smooth) {
        scrollTarget = index;
        // Safari has no scrollend: release the lock even if the event never arrives.
        scrollTargetTimer = setTimeout(() => { scrollTarget = null; syncFromScroll(); }, 900);
      }
      stage.scrollTo({ left: index * stageWidth(), behavior: smooth ? 'smooth' : 'auto' });
    }
    function syncFromScroll() {
      if (!scroller || signal.aborted) return;
      if (scrollTarget !== null) {
        if (Math.abs(stage.scrollLeft - scrollTarget * stageWidth()) > 2) return;
        clearScrollTarget();
      }
      const index = Math.max(0, Math.min(slideItems.length - 1, Math.round(stage.scrollLeft / stageWidth())));
      if (index !== currentIndex) applyCurrent(index, true);
    }
    function onStageScroll() {
      if (!scroller || scrollFrame) return;
      scrollFrame = requestAnimationFrame(() => { scrollFrame = 0; syncFromScroll(); });
    }
    function setMode() {
      const next = Boolean(stage) && slideItems.length > 1 && scrollerQuery.matches;
      if (next === scroller) return;
      scroller = next;
      clearScrollTarget();
      stage.classList.toggle('is-scroller', scroller);
      const index = currentIndex >= 0 ? currentIndex : 0;
      visibleIndex = -1;
      applyCurrent(index);
      if (scroller) scrollStageTo(index, false);
    }

    function show(mediaId, scroll = false) {
      if (!slideItems.length) return;
      let index = slideIndex.has(String(mediaId)) ? slideIndex.get(String(mediaId)) : -1;
      if (index < 0) index = currentIndex >= 0 ? currentIndex : Math.max(0, slideItems.findIndex(slide => slide.classList.contains('is-active')));
      if (scroller && gallery.dataset.galleryReady && index !== currentIndex) scrollStageTo(index, !reducedMotion());
      applyCurrent(index, scroll);
    }
    function move(direction) {
      if (slideItems.length < 2) return;
      const current = currentIndex >= 0 ? currentIndex : 0;
      show(slideItems[(current + direction + slideItems.length) % slideItems.length].dataset.mediaId, true);
    }
    const interactive = target => target.closest('video, iframe, model-viewer, button, a, input, select, textarea');
    on(gallery, 'pointerdown', event => { lastPointerType = event.pointerType || 'mouse'; }, { capture: true, passive: true });
    on(gallery, 'click', event => {
      const target = event.target instanceof Element ? event.target : event.target.parentElement;
      if (!target) return;
      const thumb = target.closest('[data-gallery-thumb]');
      const prev = target.closest('[data-gallery-prev]');
      const next = target.closest('[data-gallery-next]');
      if (thumb || prev || next) {
        event.preventDefault();
        event.stopPropagation();
        if (thumb) show(thumb.dataset.mediaId, true);
        else move(prev ? -1 : 1);
        return;
      }
      // Mouse click on the image advances (desktop); a tap never does.
      if (stage?.contains(target) && !interactive(target) && !scroller && lastPointerType !== 'touch' && lastPointerType !== 'pen' && performance.now() >= ignoreClickUntil) {
        event.preventDefault();
        event.stopPropagation();
        move(1);
      }
    }, { capture: true });
    if (stage && slideItems.length > 1) {
      stage.tabIndex = 0;
      stage.classList.add('is-clickable');
      on(stage, 'keydown', event => {
        if (event.target !== stage || !['ArrowLeft', 'ArrowRight', 'Enter', ' '].includes(event.key)) return;
        event.preventDefault();
        event.stopPropagation();
        move(event.key === 'ArrowLeft' ? -1 : 1);
      }, { capture: true });
      on(stage, 'scroll', onStageScroll, { passive: true });
      on(stage, 'scrollend', () => { clearScrollTarget(); syncFromScroll(); }, { passive: true });
      on(stage, 'touchstart', clearScrollTarget, { passive: true });
      on(window, 'resize', () => { if (scroller && currentIndex >= 0) stage.scrollTo({ left: currentIndex * stageWidth(), behavior: 'auto' }); }, { passive: true });
      // Touch screens wider than 1023px (no scroller): swipe gesture on the single slide.
      on(stage, 'pointerdown', event => {
        if (scroller || event.pointerType !== 'touch' || !event.isPrimary || interactive(event.target)) return;
        touch = { x: event.clientX, y: event.clientY, id: event.pointerId };
        try { stage.setPointerCapture(event.pointerId); } catch (error) {}
      }, { passive: true });
      on(stage, 'pointerup', event => {
        if (!touch || touch.id !== event.pointerId) return;
        const dx = event.clientX - touch.x;
        const dy = event.clientY - touch.y;
        touch = null;
        try { stage.releasePointerCapture(event.pointerId); } catch (error) {}
        if (Math.abs(dx) >= 42 && Math.abs(dx) > Math.abs(dy)) {
          ignoreClickUntil = performance.now() + 650;
          move(dx < 0 ? 1 : -1);
        } else if (Math.abs(dy) > 12) ignoreClickUntil = performance.now() + 650;
      }, { passive: true });
      on(stage, 'pointercancel', () => { touch = null; ignoreClickUntil = performance.now() + 650; }, { passive: true });
    }
    const warmFromThumb = event => {
      const thumb = event.target instanceof Element ? event.target.closest('[data-gallery-thumb]') : null;
      if (thumb && slideIndex.has(String(thumb.dataset.mediaId))) warm(slideIndex.get(String(thumb.dataset.mediaId)));
    };
    on(gallery, 'pointerover', warmFromThumb, { passive: true });
    on(gallery, 'focusin', warmFromThumb);
    on(root, 'eme:pdp:show-media', event => show(event.detail?.mediaId, Boolean(event.detail?.scroll)));
    scroller = Boolean(stage) && slideItems.length > 1 && scrollerQuery.matches;
    stage?.classList.toggle('is-scroller', scroller);
    show(slideItems.find(slide => slide.classList.contains('is-active'))?.dataset.mediaId);
    if (scroller && currentIndex > 0) scrollStageTo(currentIndex, false);
    gallery.dataset.galleryReady = 'true';
    on(scrollerQuery, 'change', setMode);
    return {
      show,
      destroy() {
        controller.abort();
        clearScrollTarget();
        if (scrollFrame) cancelAnimationFrame(scrollFrame);
        stage?.classList.remove('is-scroller');
        slideItems.forEach(pause);
        delete gallery.dataset.galleryReady;
      }
    };
  }

  const runtimeKey = '__emePdpRuntimeV7';
  if (window[runtimeKey]) {
    window[runtimeKey].refresh();
    return;
  }
  const mounted = new Map();
  function mount(root) {
    if (!(root instanceof HTMLElement) || mounted.has(root)) return;
    const gallery = initializeGallery(root);
    const entry = { gallery, cleanup: null };
    mounted.set(root, entry);
    try { entry.cleanup = initializePdp(root); }
    catch (error) { console.warn('No se pudo inicializar la información de producto.', error); }
  }
  function unmount(root) {
    const entry = mounted.get(root);
    if (!entry) return;
    entry.cleanup?.();
    entry.gallery.destroy();
    mounted.delete(root);
  }
  function refresh() {
    for (const root of mounted.keys()) if (!root.isConnected) unmount(root);
    document.querySelectorAll('[data-eme-pdp]').forEach(mount);
    const hide = [...document.querySelectorAll('[data-eme-pdp]')].some(root => root.dataset.hideThemeAnnouncement === 'true');
    document.documentElement.classList.toggle('eme-pdp-page--no-announcement', hide);
  }
  window[runtimeKey] = { refresh };
  document.addEventListener('shopify:section:load', refresh);
  document.addEventListener('shopify:section:unload', event => {
    for (const root of mounted.keys()) {
      if (event.target === root || event.target.contains?.(root)) unmount(root);
    }
    queueMicrotask(refresh);
  });
  // En el storefront la sección es estática: evitar un MutationObserver de
  // TODO el documento mientras el usuario navega, abre el carrito o busca.
  // El editor Shopify mantiene el observer para soportar secciones dinámicas.
  if (window.Shopify?.designMode && 'MutationObserver' in window) {
    const observer = new MutationObserver(records => {
      if (records.some(record => [...record.addedNodes, ...record.removedNodes].some(node => node instanceof Element && (node.matches('[data-eme-pdp]') || node.querySelector('[data-eme-pdp]'))))) refresh();
    });
    observer.observe(document.documentElement, { childList: true, subtree: true });
  }
  document.addEventListener('DOMContentLoaded', refresh, { once: true });
  window.addEventListener('pageshow', refresh);
  refresh();
})();

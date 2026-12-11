if (!customElements.get('bo-sale-catalog')) {
  class BoSaleCatalog extends HTMLElement {
    connectedCallback() {
      this.life?.abort();
      this.life = new AbortController();
      const options = {signal: this.life.signal};
      this.tools = this.querySelector('[data-tools]');
      if (!this.tools) return;
      this.tools.hidden = false;
      this.querySelector('[data-photo-tools]').hidden = !this.querySelector('template[data-product-image]');
      this.cards = [...this.querySelectorAll('.bo-offer')];
      this.filters = [...this.querySelectorAll('.bo-offers__filters a, .bo-offers__percentages a')];
      this.compact = window.matchMedia('(max-width: 749px)');
      this.restoreView();
      this.compact.addEventListener('change', () => this.restoreView(), options);
      this.querySelectorAll('[data-save]').forEach(button => button.hidden = false);
      this.refreshSaved();
      this.addEventListener('click', event => this.act(event), options);
      document.addEventListener('eme:wishlist:updated', event => this.refreshSaved(event.detail?.items), options);
      window.addEventListener('storage', event => { if (event.key === 'eme_wishlist_v1' || event.key === null) this.refreshSaved(); }, options);
      window.addEventListener('hashchange', () => this.syncFilter(), options);
      this.syncFilter();
    }
    disconnectedCallback() { this.life?.abort(); }
    syncFilter() {
      const current = this.filters.find(link => link.hash === location.hash) || this.filters[0];
      if (!current) return;
      this.toggleAttribute('data-filter-ready', true);
      for (const link of this.filters) {
        if (link === current) link.setAttribute('aria-current', 'true');
        else link.removeAttribute('aria-current');
      }
      const {maxTier, percentage} = current.dataset;
      let count = 0;
      for (const card of this.cards) {
        card.hidden = Boolean((maxTier && Number(card.dataset.tier) > Number(maxTier)) || (percentage && card.dataset.saving !== percentage));
        if (!card.hidden) count++;
      }
      this.toggleAttribute('data-filter-empty', this.cards.length > 0 && count === 0);
      const status = this.querySelector('[data-offer-count]');
      if (status) status.textContent = count === 1 ? status.dataset.one : status.dataset.many.replace('__COUNT__', String(count));
    }
    restoreView() {
      let density = '2', photo = 'model';
      try {
        density = sessionStorage.getItem(this.densityKey()) || density;
        photo = sessionStorage.getItem('bo:catalog:photo') || photo;
      } catch {}
      this.setDensity(density);
      this.setPhoto(photo);
    }
    densityKey() { return 'bo:black:columns:' + (this.compact.matches ? 'mobile' : 'desktop'); }
    setDensity(value) {
      const density = ['1','2','3'].includes(value) ? value : '2';
      this.dataset.columns = density;
      this.querySelectorAll('[data-density]').forEach(control => control.setAttribute('aria-pressed',String(control.dataset.density === density)));
      const columns = Number(density) * (this.compact.matches ? 1 : 2);
      this.imageSize = Math.ceil(100 / columns) + 'vw';
      this.querySelectorAll('.bo-offer__media img').forEach(img => { img.sizes = this.imageSize; });
    }
    setPhoto(value) {
      const photo = value === 'product' ? 'product' : 'model';
      this.querySelectorAll('[data-photo]').forEach(control => control.setAttribute('aria-pressed',String(control.dataset.photo === photo)));
      for (const tpl of this.querySelectorAll('template[data-product-image]')) {
        const link = tpl.parentElement;
        let still = link.querySelector('.bo-offer__still');
        if (!still && photo === 'product') {
          still = tpl.content.firstElementChild.cloneNode(true);
          still.sizes = this.imageSize;
          link.append(still);
        }
        link.querySelector('.bo-offer__model').hidden = photo === 'product';
        if (still) still.hidden = photo !== 'product';
      }
    }
    readSaved() {
      try {
        const list = JSON.parse(localStorage.getItem('eme_wishlist_v1') || '[]');
        return Array.isArray(list) ? list.filter(item => item && item.handle) : [];
      } catch { return []; }
    }
    refreshSaved(items) {
      const saved = new Set((Array.isArray(items) ? items : this.readSaved()).map(item => item.handle));
      for (const button of this.querySelectorAll('[data-save]')) {
        const active = saved.has(button.dataset.handle);
        button.setAttribute('aria-pressed',String(active));
        button.setAttribute('aria-label',(active ? 'Quitar de guardados ' : 'Guardar ') + button.dataset.title);
      }
    }
    act(event) {
      const link = event.target.closest('a[href^="#"]');
      if (link && !event.defaultPrevented && event.button === 0 && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey && this.filters.some(filter => filter.hash === link.hash)) {
        event.preventDefault();
        if (location.hash !== link.hash) history.pushState(history.state, '', link.hash);
        this.syncFilter();
        if (!link.getClientRects().length) this.filters[0]?.focus({preventScroll:true});
        return;
      }
      const button = event.target.closest('button');
      if (!button || !this.contains(button)) return;
      if (button.hasAttribute('data-save')) {
        const {handle,title,url,image,price} = button.dataset;
        const product = {handle,title,url,image,price};
        const feedback = this.querySelector('[data-feedback]');
        const wasSaved = button.getAttribute('aria-pressed') === 'true';
        const toggle = new CustomEvent('eme:wishlist:toggle', {cancelable:true,detail:{product}});
        if (!document.dispatchEvent(toggle)) {
          if (wasSaved !== (button.getAttribute('aria-pressed') === 'true')) {
            feedback.textContent = wasSaved ? 'Producto eliminado de guardados.' : 'Producto guardado.';
          }
          return;
        }
        const old = this.readSaved();
        const removing = old.some(item => item.handle === handle);
        if (!removing && old.length >= 60) {
          feedback.textContent = 'Tu lista tiene 60 productos. Quita uno para guardar otro.';
          return;
        }
        const items = removing ? old.filter(item => item.handle !== handle) : [product,...old];
        try {
          localStorage.setItem('eme_wishlist_v1', JSON.stringify(items));
          document.dispatchEvent(new CustomEvent('eme:wishlist:updated',{detail:{items}}));
          feedback.textContent = removing ? 'Producto eliminado de guardados.' : 'Producto guardado.';
        } catch { feedback.textContent = 'No se pudo guardar en este navegador.'; }
        return;
      }
      if (button.dataset.density) {
        this.setDensity(button.dataset.density);
        try { sessionStorage.setItem(this.densityKey(), button.dataset.density); } catch {}
        return;
      }
      if (button.dataset.photo) {
        this.setPhoto(button.dataset.photo);
        try { sessionStorage.setItem('bo:catalog:photo', button.dataset.photo); } catch {}
      }
    }
  }
  customElements.define('bo-sale-catalog',BoSaleCatalog);
}

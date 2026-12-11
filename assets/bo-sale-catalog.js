if (!customElements.get('bo-sale-catalog')) {
  class BoSaleCatalog extends HTMLElement {
    connectedCallback() {
      this.life?.abort();
      this.life = new AbortController();
      const options = {signal: this.life.signal};
      this.tools = this.querySelector('[data-tools]');
      if (!this.tools) return;
      this.tools.hidden = false;
      this.querySelector('[data-photo-tools]').hidden = !this.querySelector('.bo-eme-card__img--alt');
      this.cards = [...this.querySelectorAll('.bo-offer')];
      this.filters = [...this.querySelectorAll('.bo-offers__filters a, .bo-offers__percentages a')];
      this.compact = window.matchMedia('(max-width: 749px)');
      this.restoreView();
      this.compact.addEventListener('change', () => this.restoreView(), options);
            this.addEventListener('click', event => this.act(event), options);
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
      this.querySelectorAll('.bo-eme-card__img[srcset]').forEach(img => { img.sizes = this.imageSize; });
    }
    setPhoto(value) {
      const photo = value === 'product' ? 'product' : 'model';
      this.querySelectorAll('[data-photo]').forEach(control => control.setAttribute('aria-pressed',String(control.dataset.photo === photo)));
      this.dataset.imageMode = photo;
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

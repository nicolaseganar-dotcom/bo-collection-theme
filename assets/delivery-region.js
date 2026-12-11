/**
 * @bo/delivery-region — custom element <bo-delivery-region> for snippets/delivery-region.liquid
 * (owner: agent 3). Ported from Horizon assets/bo-delivery-region.js without behaviour changes:
 * sessionStorage `bo:delivery:region:v1`, document event `bo:delivery:region-changed` { zone },
 * <html data-bo-delivery-zone> (read early by layout/theme.liquid to hide express badges).
 * Loaded by @bo/loader (data-bo-module on the element); importing it defines the element, so
 * every instance — also those inserted later by cart-drawer fragments — upgrades itself.
 */
const STORAGE_KEY = 'bo:delivery:region:v1';
const CHANGE_EVENT = 'bo:delivery:region-changed';
const TAG = 'bo-delivery-region';
const FREE_SHIPPING_RM = 8_000_000; // Fallback (CLP cents); the snippet passes the theme setting in data-delivery-free-rm.
const clp = new Intl.NumberFormat('es-CL', {style:'currency', currency:'CLP', maximumFractionDigits:0});
const validZone = zone => zone === 'rm' || zone === 'regions';
const setAttribute = (element,name,value) => {
  if (element.getAttribute(name) !== value) element.setAttribute(name,value);
};
let rememberedZone = '';
let memoryOnly = false;

function readZone() {
  if (!memoryOnly) {
    try {
      const stored = window.sessionStorage.getItem(STORAGE_KEY);
      rememberedZone = validZone(stored) ? stored : '';
    } catch {}
  }
  return rememberedZone;
}

function shareZone(zone) {
  rememberedZone = zone;
  document.documentElement.dataset.boDeliveryZone = zone;
  try {
    window.sessionStorage.setItem(STORAGE_KEY,zone);
    memoryOnly = false;
  } catch {
    memoryOnly = true;
  }
  document.dispatchEvent(new CustomEvent(CHANGE_EVENT,{detail:{zone}}));
}

window.addEventListener('pageshow', () => {
  document.documentElement.dataset.boDeliveryZone = readZone();
});

class BoDeliveryRegion extends HTMLElement {
  connectedCallback() {
    if (this.controller) return;
    this.controller = new AbortController();
    const {signal} = this.controller;
    this.design = this.dataset.designMode === 'true' || Boolean(window.Shopify?.designMode);
    this.zone = this.design ? '' : readZone();
    this.editing = false;
    this.addEventListener('click',event => this.handleClick(event),{signal});
    this.addEventListener('keydown',event => {
      if (event.key !== 'Escape' || !this.editing) return;
      event.preventDefault();
      event.stopPropagation();
      this.endEditing();
    },{signal});
    if (!this.design) {
      document.addEventListener(CHANGE_EVENT,event => {
        if (!validZone(event.detail?.zone) || this.zone === event.detail.zone) return;
        this.zone = event.detail.zone;
        this.render();
      },{signal});
      window.addEventListener('pageshow',event => {
        if (!event.persisted) return;
        this.zone = readZone();
        this.render();
      },{signal});
    }
    this.observer = new MutationObserver(() => this.render());
    this.observer.observe(this,{subtree:true,childList:true,attributes:true,attributeFilter:[
      'data-delivery-ready','data-delivery-zone','data-delivery-editing','open','data-delivery-context',
      'data-delivery-estimate','data-delivery-change','data-delivery-choice','data-rm','data-regions',
      'data-delivery-cart-total','data-delivery-cart-currency','data-delivery-free-rm','data-delivery-rm-paid','data-rm-missing','data-rm-free'
    ]});
    this.render();
  }

  disconnectedCallback() {
    this.controller?.abort();
    this.observer?.disconnect();
    this.controller = null;
    this.observer = null;
  }

  handleClick(event) {
    const control = event.target.closest?.('[data-delivery-change],[data-delivery-choice]');
    if (!control || !this.contains(control) || !this.hasAttribute('data-delivery-ready')) return;
    if (control.hasAttribute('data-delivery-change')) {
      if (this.editing) {
        this.endEditing();
        return;
      }
      this.editing = true;
      const {choices} = this.render();
      (choices.find(choice => choice.dataset.deliveryChoice === this.zone) || choices[0])?.focus({preventScroll:true});
      return;
    }
    const zone = control.dataset.deliveryChoice;
    if (!validZone(zone)) return;
    this.zone = zone;
    this.endEditing();
    if (!this.design) shareZone(zone);
  }

  endEditing() {
    this.editing = false;
    this.render().change?.focus({preventScroll:true});
  }

  remainingToFreeShipping() {
    if (this.zone !== 'rm' || this.dataset.deliveryContext !== 'cart' || this.dataset.deliveryCartCurrency !== 'CLP') return null;
    const rawTotal = this.dataset.deliveryCartTotal;
    if (!/^\d+$/.test(rawTotal || '')) return null;
    const total = Number(rawTotal);
    if (!Number.isSafeInteger(total)) return null;
    const threshold = /^\d+$/.test(this.dataset.deliveryFreeRm || '') && Number(this.dataset.deliveryFreeRm) > 0 ? Number(this.dataset.deliveryFreeRm) : FREE_SHIPPING_RM;
    return Math.max(0, Math.ceil((threshold - total) / 100));
  }

  render() {
    const change = this.querySelector('[data-delivery-change]');
    const estimate = this.querySelector('[data-delivery-estimate]');
    const choices = [...this.querySelectorAll('[data-delivery-choice]')].filter(choice => validZone(choice.dataset.deliveryChoice));
    const ready = Boolean(change && estimate && choices.some(choice => choice.dataset.deliveryChoice === 'rm') && choices.some(choice => choice.dataset.deliveryChoice === 'regions'));
    const remaining = this.remainingToFreeShipping();
    this.toggleAttribute('data-delivery-ready',ready);
    this.toggleAttribute('data-delivery-editing',ready && this.editing);
    this.toggleAttribute('open',ready && this.editing && this.dataset.deliveryContext === 'product');
    this.toggleAttribute('data-delivery-rm-paid',ready && !this.editing && remaining > 0);
    if (ready && this.zone) {
      setAttribute(this,'data-delivery-zone',this.zone);
    } else if (this.hasAttribute('data-delivery-zone')) {
      this.removeAttribute('data-delivery-zone');
    }
    if (!ready) return {change,choices};
    setAttribute(change,'aria-expanded',String(this.editing));
    for (const choice of choices) setAttribute(choice,'aria-pressed',String(choice.dataset.deliveryChoice === this.zone));
    let copy = estimate.dataset[this.zone] || '';
    if (remaining === 0 && estimate.dataset.rmFree) copy = estimate.dataset.rmFree;
    if (remaining > 0 && estimate.dataset.rmMissing) copy = estimate.dataset.rmMissing.replace('__AMOUNT__',clp.format(remaining));
    if (estimate.textContent !== copy) estimate.textContent = copy;
    return {change,choices};
  }
}

if (!customElements.get(TAG)) customElements.define(TAG,BoDeliveryRegion);

/** @bo/loader contract: the element defines itself on import; nothing to do per element. */
export function init() {}

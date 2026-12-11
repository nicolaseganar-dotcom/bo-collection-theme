/**
 * @bo/events — event names shared by every BO module, plus the Shopify standard cart events.
 * Contract kept from the Horizon theme (docs/ARCHITECTURE.md §Events). Dispatch on `document`
 * unless stated otherwise; all bubble.
 */
export const EVENTS = Object.freeze({
  cartLinesUpdate: 'shopify:cart:lines-update', // CartLinesUpdateEvent, has `promise`
  cartError: 'shopify:cart:error', // CartErrorEvent
  cartUpdated: 'eme:cart:updated', // detail { cart, source, sourceId, action }
  cartUpdatedLegacy: 'cart:updated', // detail { cart }
  cartUncertain: 'eme:cart:uncertain', // detail { sourceId, action }
  cartOpen: 'eme:cart:open', // detail { cart?, trigger? } → cart drawer opens
  wishlistToggle: 'eme:wishlist:toggle', // detail { product } (cancelable)
  wishlistUpdated: 'eme:wishlist:updated', // detail { items, count }
  wishlistOpen: 'eme:wishlist:open', // detail { trigger? }
  cardsAdded: 'bo:cards:added', // detail { root } after fragments insert cards
  fragmentUpdated: 'bo:fragment:updated', // detail { name, element, url }
  searchOpen: 'bo:search:open', // detail { trigger?, query? }
  headerResize: 'bo:header:resize', // detail { height }
});

const gid = (type, id) => (String(id).startsWith('gid://shopify/') ? String(id) : `gid://shopify/${type}/${id}`);

const cartToken = (cartId) => {
  const cookie = document.cookie.match(/(?:^|;\s*)cart=([^;]*)/);
  return String(cartId ?? (cookie ? decodeURIComponent(cookie[1]) : ''))
    .replace('gid://shopify/Cart/', '')
    .split('?', 1)[0];
};

const lineGid = (id, cartId) => {
  let value = String(id);
  if (!value.startsWith('gid://')) value = `gid://shopify/CartLine/${value}`;
  if (!value.includes('?cart=')) {
    const token = cartToken(cartId);
    if (token) value += `?cart=${token}`;
  }
  return value;
};

const decimal = (cents, currency) => {
  const digits = new Intl.NumberFormat('en', { style: 'currency', currency }).resolvedOptions().maximumFractionDigits;
  return new Intl.NumberFormat('en', {
    style: 'decimal',
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
    useGrouping: false,
  }).format(Number(cents) / 100);
};

/**
 * Same shape as `CartLinesUpdateEvent` from `@shopify/events` (Horizon used it):
 * { action: 'add'|'update'|'remove', lines, context, promise } — `promise` resolves to
 * { cart, userErrors?, warnings?, detail } or rejects when the request failed.
 */
export class CartLinesUpdateEvent extends Event {
  static eventName = EVENTS.cartLinesUpdate;

  constructor(data) {
    super(EVENTS.cartLinesUpdate, { bubbles: true, cancelable: true });
    const field = data.action === 'add' ? 'merchandiseId' : 'id';
    const promise = data.promise;
    promise?.catch(() => {});
    Object.assign(this, {
      ...data,
      lines: data.lines?.map((line) => ({
        quantity: line.quantity,
        [field]: field === 'merchandiseId' ? gid('ProductVariant', line[field]) : lineGid(line[field]),
      })),
      promise,
    });
  }

  static createPromise() {
    let resolve;
    let reject;
    const promise = new Promise((yes, no) => {
      resolve = yes;
      reject = no;
    });
    promise.catch(() => {});
    return { promise, resolve, reject };
  }

  /** Converts an Ajax API cart (cart.js) to the Storefront-API-like shape used by the event. */
  static createCartFromAjaxResponse(cart) {
    return {
      id: gid('Cart', cart.token),
      totalQuantity: cart.item_count,
      cost: { totalAmount: { amount: decimal(cart.total_price, cart.currency), currencyCode: cart.currency } },
      lines: cart.items.map((item) => ({
        id: lineGid(item.key ?? item.id, cart.token),
        quantity: item.quantity,
        cost: { totalAmount: { amount: decimal(item.final_line_price, cart.currency), currencyCode: cart.currency } },
      })),
      discountCodes: (Array.isArray(cart.discount_codes) ? cart.discount_codes : []).map((discount) => ({
        applicable: discount.applicable,
        code: discount.code,
      })),
    };
  }
}

export class CartErrorEvent extends Event {
  static eventName = EVENTS.cartError;

  constructor(data) {
    super(EVENTS.cartError, { bubbles: true, cancelable: true });
    Object.assign(this, data);
  }
}

/** Dispatches a CustomEvent on `target` (document by default) and returns it. */
export const emit = (name, detail = {}, { target = document, cancelable = false } = {}) => {
  const event = new CustomEvent(name, { bubbles: true, cancelable, detail });
  target.dispatchEvent(event);
  return event;
};

/**
 * @bo/dialog — accessible drawers, modals and bottom sheets on top of native <dialog>.
 *
 * Markup (styles in assets/base.css):
 *   <dialog class="bo-dialog bo-dialog--drawer|--drawer-start|--sheet|--modal" id="CartDrawer"
 *           aria-labelledby="CartDrawerTitle">
 *     <div class="bo-dialog__panel" tabindex="-1">
 *       <span class="bo-dialog__handle" data-bo-sheet-handle aria-hidden="true"></span>  (sheets)
 *       <h2 id="CartDrawerTitle">…</h2>
 *       <button type="button" data-bo-dialog-close aria-label="{{ 'accessibility.close' | t }}">…</button>
 *       <div class="bo-dialog__body">…scrollable…</div>
 *     </div>
 *   </dialog>
 *   <button type="button" data-bo-dialog-open="CartDrawer" aria-haspopup="dialog">…</button>
 *
 * `data-bo-dialog-open` buttons work without any page JS: @bo/loader imports this module on the
 * first click. From JS:
 *   import { dialog } from '@bo/dialog';
 *   const cartDrawer = dialog(document.getElementById('CartDrawer'));
 *   await cartDrawer.open(triggerButton); await cartDrawer.close('done');
 *
 * Behaviour: showModal() (top layer, inert page), ref-counted iOS-safe scroll lock (html overflow
 * + scrollY restore), Tab focus trap, focus return to the trigger, Escape and backdrop click,
 * swipe-down-to-close for `--sheet` that never fights inner scroll, safe-area padding (CSS) and
 * prefers-reduced-motion (no animation wait).
 * Events on the <dialog>: `bo:dialog:open` and `bo:dialog:close` { reason }.
 */
import { reducedMotion } from '@bo/config';

/* ---------------- Scroll lock ---------------- */

let lockCount = 0;
let savedScrollY = 0;

/** Locks page scroll; returns a release function. Nested locks are ref-counted. */
export function lockScroll() {
  if (lockCount === 0) {
    savedScrollY = window.scrollY;
    const html = document.documentElement;
    html.dataset.boScrollLock = '';
    html.style.overflow = 'hidden';
  }
  lockCount += 1;
  let released = false;
  return () => {
    if (released) return;
    released = true;
    lockCount = Math.max(0, lockCount - 1);
    if (lockCount === 0) {
      const html = document.documentElement;
      html.style.overflow = '';
      delete html.dataset.boScrollLock;
      // iOS Safari may jump when overflow toggles: restore the exact position.
      if (Math.abs(window.scrollY - savedScrollY) > 1) window.scrollTo({ top: savedScrollY, behavior: 'instant' });
    }
  };
}

/* ---------------- Helpers ---------------- */

const FOCUSABLE =
  'a[href], area[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), iframe, summary, [tabindex]:not([tabindex="-1"]), [contenteditable="true"]';

const focusables = (root) =>
  [...root.querySelectorAll(FOCUSABLE)].filter((el) => !el.closest('[inert]') && el.getClientRects().length > 0);

/** Nearest ancestor of `node` (inside `boundary`) that can scroll vertically. */
const scrollableAncestor = (node, boundary) => {
  for (let el = node instanceof Element ? node : node?.parentElement; el && el !== boundary.parentElement; el = el.parentElement) {
    const style = getComputedStyle(el);
    if (/(auto|scroll)/.test(style.overflowY) && el.scrollHeight > el.clientHeight + 1) return el;
    if (el === boundary) break;
  }
  return null;
};

const waitForTransition = (element, ms) =>
  new Promise((resolve) => {
    if (reducedMotion() || ms <= 0) return resolve();
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      element.removeEventListener('transitionend', onEnd);
      resolve();
    };
    const onEnd = (event) => {
      if (event.target === element) finish();
    };
    element.addEventListener('transitionend', onEnd);
    window.setTimeout(finish, ms + 80);
  });

const motionMs = (el) => {
  const value = getComputedStyle(el).getPropertyValue('--bo-dialog-motion').trim();
  return value.endsWith('ms') ? parseFloat(value) : parseFloat(value) * 1000 || 280;
};

/* ---------------- Dialog ---------------- */

const instances = new WeakMap();

export class Dialog {
  /**
   * @param {HTMLDialogElement} element
   * @param {{ sheet?: boolean, closeOnBackdrop?: boolean, onOpen?: Function, onClose?: Function }} [options]
   */
  constructor(element, options = {}) {
    if (!(element instanceof HTMLDialogElement)) throw new TypeError('@bo/dialog needs a <dialog> element');
    this.element = element;
    this.panel = element.querySelector('.bo-dialog__panel') || element;
    this.options = { closeOnBackdrop: true, sheet: element.classList.contains('bo-dialog--sheet'), ...options };
    this.trigger = null;
    this.release = null;
    this.state = 'closed';
    this.controller = new AbortController();
    this.#bind();
  }

  get isOpen() {
    return this.state === 'open' || this.state === 'opening';
  }

  /** Opens the dialog. `trigger` receives focus back on close. */
  async open(trigger = document.activeElement) {
    if (this.isOpen) return;
    this.trigger = trigger instanceof HTMLElement ? trigger : null;
    this.state = 'opening';
    this.release = lockScroll();
    this.element.dataset.state = 'closed';
    this.element.style.removeProperty('--bo-sheet-drag');
    if (!this.element.open) this.element.showModal();
    this.trigger?.setAttribute('aria-expanded', 'true');
    // Next frame: flip to open so the CSS transition runs.
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    if (this.state !== 'opening') return;
    this.element.dataset.state = 'open';
    this.#focusInitial();
    await waitForTransition(this.panel, motionMs(this.element));
    if (this.state !== 'opening') return;
    this.state = 'open';
    this.options.onOpen?.(this);
    this.element.dispatchEvent(new CustomEvent('bo:dialog:open', { bubbles: true }));
  }

  /** Closes the dialog and returns focus. `reason`: 'escape' | 'backdrop' | 'swipe' | 'button' | any. */
  async close(reason = 'api') {
    if (this.state === 'closed' || this.state === 'closing') return;
    this.state = 'closing';
    this.element.dataset.state = 'closing';
    await waitForTransition(this.panel, motionMs(this.element));
    if (this.state !== 'closing') return;
    this.element.close();
    this.element.dataset.state = 'closed';
    this.element.removeAttribute('data-dragging');
    this.element.style.removeProperty('--bo-sheet-drag');
    this.state = 'closed';
    this.release?.();
    this.release = null;
    this.trigger?.setAttribute('aria-expanded', 'false');
    if (this.trigger?.isConnected) this.trigger.focus({ preventScroll: true });
    this.trigger = null;
    this.options.onClose?.(this, reason);
    this.element.dispatchEvent(new CustomEvent('bo:dialog:close', { bubbles: true, detail: { reason } }));
  }

  toggle(trigger) {
    return this.isOpen ? this.close('toggle') : this.open(trigger);
  }

  destroy() {
    this.controller.abort();
    if (this.isOpen) {
      this.element.close();
      this.release?.();
    }
    instances.delete(this.element);
  }

  #focusInitial() {
    const target =
      this.panel.querySelector('[autofocus], [data-bo-autofocus]') ||
      (this.options.sheet ? null : focusables(this.panel)[0]) ||
      this.panel;
    target.focus({ preventScroll: true });
  }

  #bind() {
    const { signal } = this.controller;
    const el = this.element;

    // Escape → animated close (native cancel would close instantly).
    el.addEventListener(
      'cancel',
      (event) => {
        event.preventDefault();
        this.close('escape');
      },
      { signal }
    );

    el.addEventListener(
      'click',
      (event) => {
        if (event.target.closest('[data-bo-dialog-close]')) {
          event.preventDefault();
          this.close('button');
        } else if (this.options.closeOnBackdrop && event.target === el) {
          this.close('backdrop');
        }
      },
      { signal }
    );

    // Focus trap (native modal lets Tab reach the browser chrome; keep it inside the panel).
    el.addEventListener(
      'keydown',
      (event) => {
        if (event.key !== 'Tab') return;
        const items = focusables(this.panel);
        if (!items.length) {
          event.preventDefault();
          this.panel.focus({ preventScroll: true });
          return;
        }
        const first = items[0];
        const last = items[items.length - 1];
        if (event.shiftKey && (document.activeElement === first || document.activeElement === this.panel)) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      },
      { signal }
    );

    this.#bindTouch(signal);
  }

  /**
   * Touch handling for every dialog: blocks page rubber-banding (iOS) when the touch can't scroll
   * anything inside the panel; for sheets, turns a downward drag into a swipe-to-close only when
   * it starts on the handle or the inner scroller is already at the top.
   */
  #bindTouch(signal) {
    const el = this.element;
    let start = null;

    el.addEventListener(
      'touchstart',
      (event) => {
        if (event.touches.length !== 1 || this.state !== 'open') {
          start = null;
          return;
        }
        const touch = event.touches[0];
        start = {
          x: touch.clientX,
          y: touch.clientY,
          t: performance.now(),
          scroller: scrollableAncestor(event.target, this.panel),
          onHandle: Boolean(event.target.closest('[data-bo-sheet-handle], .bo-dialog__handle')),
          mode: null, // 'drag' | 'scroll'
          dy: 0,
        };
      },
      { passive: true, signal }
    );

    el.addEventListener(
      'touchmove',
      (event) => {
        if (!start) return;
        const touch = event.touches[0];
        const dx = touch.clientX - start.x;
        const dy = touch.clientY - start.y;

        if (!start.mode) {
          if (Math.abs(dx) < 6 && Math.abs(dy) < 6) return;
          const vertical = Math.abs(dy) > Math.abs(dx);
          const atTop = !start.scroller || start.scroller.scrollTop <= 0;
          start.mode = this.options.sheet && vertical && dy > 0 && (start.onHandle || atTop) ? 'drag' : 'scroll';
          if (start.mode === 'drag') el.setAttribute('data-dragging', '');
        }

        if (start.mode === 'drag') {
          event.preventDefault();
          start.dy = Math.max(0, dy);
          el.style.setProperty('--bo-sheet-drag', `${start.dy}px`);
          return;
        }

        // Scroll mode: let inner scrollers scroll; block chaining to the page.
        const scroller = start.scroller;
        if (!scroller) {
          if (event.cancelable) event.preventDefault();
          return;
        }
        const atTop = scroller.scrollTop <= 0 && dy > 0;
        const atBottom = scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 1 && dy < 0;
        if ((atTop || atBottom) && event.cancelable && Math.abs(dy) > Math.abs(dx)) event.preventDefault();
      },
      { passive: false, signal }
    );

    const end = () => {
      if (!start) return;
      const { mode, dy, t } = start;
      start = null;
      if (mode !== 'drag') return;
      const velocity = dy / Math.max(1, performance.now() - t);
      const height = this.panel.getBoundingClientRect().height || 1;
      el.removeAttribute('data-dragging');
      if (dy > Math.min(140, height * 0.25) || velocity > 0.6) {
        this.close('swipe');
      } else {
        el.style.setProperty('--bo-sheet-drag', '0px');
      }
    };
    el.addEventListener('touchend', end, { passive: true, signal });
    el.addEventListener('touchcancel', end, { passive: true, signal });
  }
}

/** Returns the (cached) Dialog controller for a <dialog> element. */
export function dialog(element, options) {
  if (!element) return null;
  let instance = instances.get(element);
  if (!instance) {
    instance = new Dialog(element, options);
    instances.set(element, instance);
  }
  return instance;
}

/** Opens the dialog referenced by a `[data-bo-dialog-open="<id>"]` trigger. */
export function openFromTrigger(trigger) {
  const target = document.getElementById(trigger?.dataset.boDialogOpen || '');
  if (target instanceof HTMLDialogElement) return dialog(target).open(trigger);
  return undefined;
}

export default dialog;

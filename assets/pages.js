/**
 * @bo/pages — OWNER: agent 4. Behaviour for the page templates, chosen by `data-bo-page`:
 *  - contact: textarea auto-resize, focus on the server response, no double submit.
 *  - about:   horizontal story rail (native scroll): wheel → horizontal with page release at
 *             both ends, mouse drag, ←/→/Home/End, prev/next buttons, parallax pieces,
 *             rotating badge, lazy YouTube that plays only while visible (and never with
 *             reduced motion).
 *  - b2b:     the inline form panel moves into a right-hand drawer (<dialog> + @bo/dialog scroll
 *             lock), reopens on the server response, pausable marquee, no double submit.
 */
import { reducedMotion } from '@bo/config';
import { lockScroll } from '@bo/dialog';

function guardSubmit(form, signal) {
  if (!form) return;
  const button = form.querySelector('[data-bo-submit]');
  let timer = 0;
  const reset = () => {
    window.clearTimeout(timer);
    button?.removeAttribute('aria-busy');
  };
  form.addEventListener(
    'submit',
    (event) => {
      if (button?.getAttribute('aria-busy') === 'true') {
        event.preventDefault();
        return;
      }
      // Let a captcha cancel the submit first; lock only a submission that goes ahead.
      window.setTimeout(() => {
        if (event.defaultPrevented || signal.aborted) return;
        button?.setAttribute('aria-busy', 'true');
        timer = window.setTimeout(reset, 15000);
      }, 0);
    },
    { signal }
  );
  window.addEventListener('pageshow', reset, { signal });
}

function initContact(root, signal) {
  const textarea = root.querySelector('[data-bo-autoresize]');
  if (textarea) {
    const resize = () => {
      textarea.style.height = 'auto';
      textarea.style.height = `${Math.max(40, textarea.scrollHeight)}px`;
    };
    textarea.addEventListener('input', resize, { signal });
    resize();
  }
  root.querySelector('[data-bo-form-response]')?.focus({ preventScroll: false });
  guardSubmit(root.querySelector('form'), signal);
}

function initAbout(root, signal) {
  const viewport = root.querySelector('[data-bo-about-viewport]');
  if (!viewport) return;
  const on = (target, type, handler, options = {}) => target.addEventListener(type, handler, { ...options, signal });
  const parallaxItems = [...root.querySelectorAll('[data-parallax-factor]')];
  const frames = [...root.querySelectorAll('iframe[data-video-src]')];
  const visible = new WeakMap();
  let distance = 0;
  let data = [];
  let frame = 0;
  let drag = null;

  const measure = () => {
    root.style.setProperty('--about-viewport-width', `${viewport.clientWidth}px`);
    distance = Math.max(0, viewport.scrollWidth - viewport.clientWidth);
    data = parallaxItems.map((item) => {
      const panel = item.closest('[data-chapter]');
      return { item, left: panel.offsetLeft, width: panel.offsetWidth, elementWidth: item.offsetWidth, amount: item.offsetWidth * Number(item.dataset.parallaxFactor) };
    });
    tick();
  };
  const updateControls = () => {
    const position = viewport.scrollLeft;
    root.querySelectorAll('[data-story-prev]').forEach((button) => (button.disabled = position <= 1));
    root.querySelectorAll('[data-story-next]').forEach((button) => (button.disabled = position >= distance - 1));
  };
  function tick() {
    frame = 0;
    const current = viewport.scrollLeft;
    if (!reducedMotion()) {
      for (const entry of data) {
        if (entry.item.dataset.scrollMotion === 'rotate') {
          const progress = Math.max(0, Math.min(1, current / Math.max(1, distance)));
          entry.item.style.transform = `translate3d(${(entry.elementWidth * (1 - 6 * progress)).toFixed(3)}px,0,0) rotate(${(1800 * progress).toFixed(3)}deg)`;
          continue;
        }
        const center = entry.left + entry.width / 2 - current;
        const relative = Math.max(-1, Math.min(1, (center - viewport.clientWidth / 2) / (viewport.clientWidth / 2 + entry.width / 2)));
        const shift = relative > 0 && entry.item.hasAttribute('data-entrance-parallax') ? Math.min(0.5, relative * 1.45) * entry.elementWidth : relative * entry.amount;
        entry.item.style.transform = `translate3d(${shift.toFixed(3)}px,0,0)`;
      }
    } else {
      data.forEach((entry) => entry.item.style.removeProperty('transform'));
    }
    updateControls();
  }
  const requestTick = () => {
    if (!frame) frame = window.requestAnimationFrame(tick);
  };
  const goTo = (left, smooth = true) => {
    viewport.scrollTo({ left: Math.max(0, Math.min(distance, left)), behavior: smooth && !reducedMotion() ? 'smooth' : 'auto' });
  };
  const goRelative = (direction) => goTo(viewport.scrollLeft + direction * viewport.clientWidth * 0.8);

  root.querySelectorAll('[data-story-prev]').forEach((button) => on(button, 'click', () => goRelative(-1)));
  root.querySelectorAll('[data-story-next]').forEach((button) => on(button, 'click', () => goRelative(1)));
  on(viewport, 'scroll', requestTick, { passive: true });
  on(window, 'resize', measure, { passive: true });
  on(root, 'keydown', (event) => {
    if (event.target.closest('input, textarea, select, button, a, iframe, [contenteditable="true"]') || event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
      event.preventDefault();
      goRelative(event.key === 'ArrowRight' ? 1 : -1);
    } else if (event.key === 'Home' || event.key === 'End') {
      event.preventDefault();
      goTo(event.key === 'Home' ? 0 : distance);
    }
  });
  // Vertical wheel scrolls the story; the page scroll is released at either end.
  on(
    root,
    'wheel',
    (event) => {
      if (event.ctrlKey || event.metaKey || !distance || !event.cancelable || event.target.closest('iframe, input, textarea, select')) return;
      const delta = Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY;
      const position = viewport.scrollLeft;
      if (!delta || (delta < 0 && position <= 1) || (delta > 0 && position >= distance - 1)) return;
      const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? viewport.clientWidth : 1;
      event.preventDefault();
      viewport.scrollLeft = Math.max(0, Math.min(distance, position + delta * unit));
    },
    { passive: false, capture: true }
  );
  on(viewport, 'pointerdown', (event) => {
    if (event.pointerType !== 'mouse' || event.button !== 0 || event.target.closest('a, button, iframe')) return;
    drag = { id: event.pointerId, x: event.clientX, left: viewport.scrollLeft };
    viewport.setPointerCapture(event.pointerId);
    viewport.classList.add('is-dragging');
    event.preventDefault();
  });
  on(viewport, 'pointermove', (event) => {
    if (!drag || drag.id !== event.pointerId) return;
    viewport.scrollLeft = drag.left + drag.x - event.clientX;
  });
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((type) =>
    on(viewport, type, () => {
      drag = null;
      viewport.classList.remove('is-dragging');
    })
  );
  on(root, 'focusin', (event) => {
    const chapter = event.target.closest('[data-chapter]');
    if (!chapter) return;
    const rect = chapter.getBoundingClientRect();
    const view = viewport.getBoundingClientRect();
    if (rect.right < view.left + 24 || rect.left > view.right - 24) goTo(chapter.offsetLeft, false);
  });

  // Lazy YouTube: load when 12% visible; play/pause with visibility (muted autoplay).
  const command = (iframe, play) => {
    if (!iframe.contentWindow || !iframe.hasAttribute('src')) return;
    const url = new URL(iframe.src);
    iframe.contentWindow.postMessage(JSON.stringify({ event: 'command', func: play ? 'playVideo' : 'pauseVideo', args: [] }), url.origin);
  };
  const autoplay = () => root.dataset.autoplay === 'true' && !reducedMotion() && !document.hidden;
  const syncMedia = () =>
    frames.forEach((iframe) => {
      if (document.hidden || visible.get(iframe) !== true) command(iframe, false);
      else if (autoplay()) command(iframe, true);
    });
  const load = (iframe) => {
    const url = new URL(iframe.dataset.videoSrc);
    url.searchParams.set('autoplay', autoplay() ? '1' : '0');
    iframe.src = url.href;
    on(iframe, 'load', syncMedia);
  };
  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const isVisible = entry.isIntersecting && entry.intersectionRatio >= 0.12;
          visible.set(entry.target, isVisible);
          if (isVisible && !entry.target.hasAttribute('src')) load(entry.target);
        }
        syncMedia();
      },
      { threshold: [0, 0.12, 0.5] }
    );
    frames.forEach((iframe) => observer.observe(iframe));
    signal.addEventListener('abort', () => observer.disconnect());
  } else {
    frames.forEach(load);
  }
  on(document, 'visibilitychange', syncMedia);

  if ('ResizeObserver' in window) {
    const resize = new ResizeObserver(measure);
    resize.observe(viewport);
    signal.addEventListener('abort', () => resize.disconnect());
  }
  root.querySelectorAll('img').forEach((img) => {
    if (!img.complete) on(img, 'load', measure, { once: true });
  });
  measure();
  signal.addEventListener('abort', () => window.cancelAnimationFrame(frame));
}

function initB2B(root, signal) {
  const dialog = root.querySelector('[data-bo-b2b-dialog]');
  const panel = root.querySelector('[data-bo-b2b-panel]');
  const close = root.querySelector('[data-bo-b2b-close]');
  const form = root.querySelector('#BoB2BForm');
  const triggers = [...root.querySelectorAll('[data-bo-b2b-open]')];
  const on = (target, type, handler, options = {}) => target?.addEventListener(type, handler, { ...options, signal });
  guardSubmit(form, signal);

  const pause = root.querySelector('[data-bo-pause]');
  if (pause) {
    pause.hidden = false;
    on(pause, 'click', () => {
      const paused = pause.getAttribute('aria-pressed') !== 'true';
      pause.setAttribute('aria-pressed', String(paused));
      pause.closest('[data-bo-ticker]')?.classList.toggle('bo-page-b2b__ticker--paused', paused);
    });
  }
  root.setAttribute('data-enhanced', '');
  if (!dialog || !panel || !close || typeof dialog.showModal !== 'function') return;

  dialog.append(panel);
  close.hidden = false;
  let release = null;
  let opener = null;
  const open = (trigger) => {
    if (dialog.open) return;
    opener = trigger || document.activeElement;
    dialog.showModal();
    release = lockScroll();
    triggers.forEach((item) => item.setAttribute('aria-expanded', 'true'));
    (panel.querySelector('[data-bo-form-response]') || close).focus({ preventScroll: true });
  };
  const dismiss = () => {
    if (dialog.open) dialog.close();
  };
  triggers.forEach((trigger) => {
    trigger.setAttribute('aria-haspopup', 'dialog');
    trigger.setAttribute('aria-controls', dialog.id);
    trigger.setAttribute('aria-expanded', 'false');
    on(trigger, 'click', (event) => {
      event.preventDefault();
      open(trigger);
    });
  });
  on(close, 'click', dismiss);
  on(dialog, 'close', () => {
    release?.();
    release = null;
    triggers.forEach((item) => item.setAttribute('aria-expanded', 'false'));
    if (opener?.isConnected) opener.focus({ preventScroll: true });
    opener = null;
  });
  let outside = false;
  on(dialog, 'pointerdown', (event) => {
    outside = event.target === dialog;
  });
  on(dialog, 'click', (event) => {
    if (outside && event.target === dialog) dismiss();
    outside = false;
  });
  on(form, 'submit', () => {
    try {
      window.sessionStorage.setItem('bo-wholesale-pending', JSON.stringify({ time: Date.now() }));
    } catch {
      /* storage blocked */
    }
  });

  // Server response (success or errors): reopen the drawer so the message is seen.
  if (panel.querySelector('[data-bo-form-response]')) {
    let pending = null;
    try {
      pending = JSON.parse(window.sessionStorage.getItem('bo-wholesale-pending'));
    } catch {
      /* ignore */
    }
    const fresh = pending && Date.now() - pending.time < 1800000;
    if (fresh || window.location.hash === '#BoB2BForm' || window.location.search.includes('contact_posted=')) {
      open();
      try {
        window.sessionStorage.removeItem('bo-wholesale-pending');
      } catch {
        /* ignore */
      }
    }
  }
  signal.addEventListener('abort', () => {
    dismiss();
    release?.();
  });
}

export function init(root, { signal }) {
  switch (root.dataset.boPage) {
    case 'contact':
      return initContact(root, signal);
    case 'about':
      return initAbout(root, signal);
    case 'b2b':
      return initB2B(root, signal);
    default:
      return undefined;
  }
}

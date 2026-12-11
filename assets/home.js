/**
 * @bo/home — home page behaviour. OWNER: agent 2.
 *  - `[data-bo-home-tabs]` (blocks/product-tabs.liquid): ARIA tabs; an inactive panel's cards live
 *    in a <template> and are inserted on first open (then armed with @bo/loader and announced
 *    with `bo:cards:added`). "Ver todo" follows the active tab. Loaded on interaction.
 *  - `[data-bo-home-looks]` (blocks/shop-the-look.liquid): previous / next buttons for the native
 *    scroll-snap track, shown only when it can scroll. Loaded when visible.
 */
import { EVENTS, emit } from '@bo/events';
import { reducedMotion } from '@bo/config';
import { scan } from '@bo/loader';

/* ---------------- tabs ---------------- */

const activateTab = (tab, focus = false) => {
  const group = tab.closest('[data-bo-home-tabs]');
  if (!group) return;
  for (const other of group.querySelectorAll('[role="tab"]')) {
    const active = other === tab;
    other.setAttribute('aria-selected', String(active));
    other.tabIndex = active ? 0 : -1;
    const panel = document.getElementById(other.getAttribute('aria-controls'));
    if (!panel) continue;
    if (active) {
      const template = panel.querySelector(':scope > template');
      if (template) {
        panel.append(template.content.cloneNode(true));
        template.remove();
        scan(panel);
        emit(EVENTS.cardsAdded, { root: panel }, { target: panel });
      }
    }
    panel.hidden = !active;
  }
  const viewAll = group.querySelector('[data-bo-view-all]');
  if (viewAll && tab.dataset.url) viewAll.href = tab.dataset.url;
  if (focus) tab.focus();
};

const initTabs = (group, signal) => {
  group.addEventListener(
    'click',
    (event) => {
      const tab = event.target.closest?.('[role="tab"]');
      if (tab && group.contains(tab)) activateTab(tab);
    },
    { signal }
  );
  group.addEventListener(
    'keydown',
    (event) => {
      const tab = event.target.closest?.('[role="tab"]');
      if (!tab) return;
      const tabs = [...group.querySelectorAll('[role="tab"]')];
      const index = tabs.indexOf(tab);
      const next = {
        ArrowRight: tabs[(index + 1) % tabs.length],
        ArrowLeft: tabs[(index - 1 + tabs.length) % tabs.length],
        Home: tabs[0],
        End: tabs[tabs.length - 1],
      }[event.key];
      if (next) {
        event.preventDefault();
        activateTab(next, true);
      }
    },
    { signal }
  );
};

/* ---------------- shop the look ---------------- */

const initLooks = (root, signal) => {
  const track = root.querySelector('.bo-home-looks__track');
  const controls = root.querySelector('.bo-home-looks__controls');
  if (!track || !controls) return;
  const [prev, next] = controls.querySelectorAll('button');
  const update = () => {
    const remaining = track.scrollWidth - track.clientWidth;
    controls.hidden = remaining < 3;
    const progress = Math.abs(track.scrollLeft);
    prev.disabled = progress < 3;
    next.disabled = progress > remaining - 3;
  };
  controls.addEventListener(
    'click',
    (event) => {
      const button = event.target.closest('button[data-step]');
      if (!button || button.disabled) return;
      const looks = track.querySelectorAll('[data-bo-look]');
      if (looks.length < 2) return;
      const step = Math.abs(looks[1].offsetLeft - looks[0].offsetLeft) * Number(button.dataset.step);
      const direction = getComputedStyle(track).direction === 'rtl' ? -1 : 1;
      track.scrollBy({ left: step * direction, behavior: reducedMotion() ? 'instant' : 'smooth' });
    },
    { signal }
  );
  // One layout read per frame while swiping (scroll fires many times per frame on touch).
  let frame = 0;
  track.addEventListener(
    'scroll',
    () => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        if (!signal.aborted) update();
      });
    },
    { passive: true, signal }
  );
  const observer = new ResizeObserver(update);
  observer.observe(track);
  signal.addEventListener('abort', () => {
    cancelAnimationFrame(frame);
    observer.disconnect();
  });
  update();
};

/** Loader hook (once per element). */
export function init(element, { signal } = {}) {
  // A click on a tab before the module was ready is replayed by the loader.
  if (element.matches('[data-bo-home-tabs]')) initTabs(element, signal);
  if (element.matches('[data-bo-home-looks]')) initLooks(element, signal);
}

export default { init };

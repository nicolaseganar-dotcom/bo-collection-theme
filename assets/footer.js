/**
 * @bo/footer — OWNER: agent 4. Progressive enhancement for blocks/footer.liquid.
 * Without JS the footer still works: native <details name> accordions, native form validation.
 *  - Mobile accordions: height animation and single-open (Horizon learned fix: animate with
 *    WAAPI and keep `open` until the close animation ends so the content does not jump).
 *  - Newsletter form: inline validation message (aria-invalid + described-by), no double
 *    submit (reset on pageshow / after 15 s for captcha flows), clean `return_to` without PII.
 *  - Country select submits on change.
 * Loaded by @bo/loader (`data-bo-load="interaction"`), so it costs nothing until the footer is touched.
 */
import { reducedMotion } from '@bo/config';

const PII_KEYS = ['email', 'contact[email]', 'customer[email]', 'phone', 'contact[phone]', 'customer[phone]'];

function toggleDetail(detail, opening, animations) {
  const start = detail.getBoundingClientRect().height;
  const running = animations.get(detail);
  if (running) {
    running.onfinish = null;
    running.cancel?.();
  }
  detail.dataset.targetOpen = String(opening);
  detail.toggleAttribute('data-closing', !opening);
  detail.open = true;
  const end = opening ? detail.getBoundingClientRect().height : detail.querySelector('summary').getBoundingClientRect().height;
  let fallback = 0;
  const finish = () => {
    window.clearTimeout(fallback);
    if (animations.get(detail)?.finishToken !== token) return;
    animations.get(detail).onfinish = null;
    animations.get(detail).cancel?.();
    detail.open = opening;
    detail.removeAttribute('data-closing');
    delete detail.dataset.targetOpen;
    animations.delete(detail);
  };
  const token = {};
  if (reducedMotion() || !detail.animate) {
    animations.set(detail, { finishToken: token });
    return finish();
  }
  const animation = detail.animate({ height: [`${start}px`, `${end}px`] }, { duration: 200, easing: 'ease-out' });
  animation.finishToken = token;
  animations.set(detail, animation);
  animation.onfinish = finish;
  // Background tabs may never advance the animation timeline: settle the state anyway.
  fallback = window.setTimeout(finish, 280);
}

function initAccordions(footer, signal) {
  const details = [...footer.querySelectorAll('[data-bo-accordions] details')];
  const animations = new Map();
  const singleOpen = footer.dataset.singleOpen === 'true';
  for (const detail of details) {
    // JS owns exclusivity from here (the native `name` grouping would close others instantly).
    detail.removeAttribute('name');
    detail.querySelector('summary')?.addEventListener(
      'click',
      (event) => {
        event.preventDefault();
        const opening = !(detail.dataset.targetOpen === 'true' || (detail.open && !detail.hasAttribute('data-closing')));
        if (opening && singleOpen) {
          details.filter((other) => other !== detail && other.open).forEach((other) => toggleDetail(other, false, animations));
        }
        toggleDetail(detail, opening, animations);
      },
      { signal }
    );
  }
  signal.addEventListener('abort', () => animations.forEach((animation) => animation.cancel()));
}

function initNewsletter(footer, signal) {
  const form = footer.querySelector('.bo-footer__form');
  const submit = form?.querySelector('[type="submit"]');
  const feedback = form?.querySelector('.bo-footer__feedback');
  if (!form || !submit || !feedback) return;

  let submitting = false;
  let lifecycle = 0;
  let resetTimer = 0;
  const reset = () => {
    window.clearTimeout(resetTimer);
    submitting = false;
    form.removeAttribute('aria-busy');
    submit.disabled = false;
  };

  const syncReturnTo = () => {
    const returnTo = form.querySelector('input[name="return_to"]');
    if (!returnTo) return;
    try {
      const current = new URL(window.location.href);
      if (current.pathname.startsWith('//') || current.pathname.includes('\\')) return;
      current.searchParams.delete('bo_newsletter_popup');
      current.searchParams.delete('customer_posted');
      for (const key of [...current.searchParams.keys()]) {
        if (PII_KEYS.includes(key.toLowerCase())) current.searchParams.delete(key);
      }
      current.hash = form.id;
      returnTo.value = current.pathname + current.search + current.hash;
    } catch {
      /* keep the server value */
    }
  };

  form.addEventListener(
    'invalid',
    (event) => {
      const field = event.target;
      if (!field.matches('input') || field !== form.querySelector('input:invalid')) return;
      field.setAttribute('aria-invalid', 'true');
      feedback.textContent = field.validationMessage;
      feedback.hidden = false;
    },
    { signal, capture: true }
  );
  form.addEventListener(
    'input',
    (event) => {
      const field = event.target;
      if (!field.hasAttribute('aria-invalid')) return;
      if (field.validity.valid) {
        field.removeAttribute('aria-invalid');
        feedback.hidden = true;
      } else {
        feedback.textContent = field.validationMessage;
      }
    },
    { signal }
  );
  form.addEventListener(
    'submit',
    (event) => {
      if (event.defaultPrevented) return;
      if (submitting || !form.checkValidity()) {
        event.preventDefault();
        form.reportValidity();
        return;
      }
      syncReturnTo();
      const current = lifecycle;
      // A captcha may cancel this submit and resume it later: lock only after the event settles.
      window.setTimeout(() => {
        if (signal.aborted || current !== lifecycle || event.defaultPrevented || !form.isConnected) return;
        submitting = true;
        form.setAttribute('aria-busy', 'true');
        submit.disabled = true;
        resetTimer = window.setTimeout(reset, 15000);
      }, 0);
    },
    { signal }
  );
  window.addEventListener(
    'pageshow',
    () => {
      lifecycle += 1;
      reset();
      syncReturnTo();
    },
    { signal }
  );
  syncReturnTo();
}

export function init(footer, { signal }) {
  initAccordions(footer, signal);
  initNewsletter(footer, signal);
  footer.addEventListener(
    'change',
    (event) => {
      if (event.target.matches('[data-bo-autosubmit]')) event.target.form?.requestSubmit();
    },
    { signal }
  );
}

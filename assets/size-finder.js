// @bo/size-finder — "¿Cuál es mi talla?" for the BO PDP (blocks/product-size-finder.liquid, owner agent 3).
// Ported unchanged from Horizon assets/bo-size-finder.js (algorithm, storage key bo_size_finder_v1,
// strings); only the class names moved from eme-pdp__* to bo-pdp__*. Imported by @bo/product on intent.
// Loaded on demand by bo-pdp.js. Recommends a size from height, weight, body type and
// preferred fit, using this garment's own measurement table when it has one and a general
// chart otherwise. Inputs stay in localStorage on this device and apply to every product.

const STORAGE_KEY = 'bo_size_finder_v1';
const LIMITS = { height: [100, 250], weight: [25, 300] };
// Extra (or less) garment circumference wanted for each fit preference, in cm.
const FIT_EASE = { regular: 0, tight: -6, loose: 8 };
// Reference bodies: a size chart's middle size is assumed to be cut for this body.
const REFERENCE = {
  men: { chest: 98, waist: 82, height: 176, bmi: 23.5 },
  women: { chest: 90, waist: 72, height: 164, bmi: 22 }
};
// General charts (body circumference in cm at the centre of each size).
const GENERIC = {
  top: {
    men: { XS: 87, S: 93, M: 99, L: 105, XL: 111, XXL: 117, XXXL: 123 },
    women: { XXS: 76, XS: 80, S: 86, M: 92, L: 98, XL: 104, XXL: 110 }
  },
  bottom: {
    men: { XS: 72, S: 77, M: 82, L: 87, XL: 92, XXL: 97, XXXL: 102 },
    women: { XXS: 58, XS: 62, S: 67, M: 72, L: 77, XL: 82, XXL: 87 }
  }
};
const ALIASES = { '2XL': 'XXL', '3XL': 'XXXL', XXXXL: '4XL', 'EXTRA LARGE': 'XL', LARGE: 'L', MEDIUM: 'M', SMALL: 'S', 'TALLA ÚNICA': 'U' };

const normalize = label => {
  const key = String(label || '').trim().toUpperCase().replace(/\s+/g, ' ');
  return ALIASES[key] || key;
};
const fill = (template, values) => String(template || '').replace(/__(\w+)__/g, (match, name) => (name in values ? values[name] : match));
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

const readSaved = () => {
  try {
    const data = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
    if (!data || !['men', 'women'].includes(data.gender) || !(data.fit in FIT_EASE)) return null;
    if (!(data.height >= LIMITS.height[0] && data.height <= LIMITS.height[1])) return null;
    if (!(data.weight >= LIMITS.weight[0] && data.weight <= LIMITS.weight[1])) return null;
    return data;
  } catch (error) {
    return null;
  }
};
const writeSaved = data => {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...data, savedAt: Date.now() })); } catch (error) {}
};
const clearSaved = () => {
  try { localStorage.removeItem(STORAGE_KEY); } catch (error) {}
};

// Body estimate from height, weight and body type (circumferences in cm).
function estimateBody({ gender, height, weight }) {
  const ref = REFERENCE[gender];
  const bmi = weight / ((height / 100) ** 2);
  const men = gender === 'men';
  return {
    chest: ref.chest + (bmi - ref.bmi) * (men ? 2.3 : 2.2) + (height - ref.height) * (men ? 0.15 : 0.12),
    waist: ref.waist + (bmi - ref.bmi) * (men ? 2.6 : 2.4) + (height - ref.height) * 0.1,
    height
  };
}

// Size steps a fit preference moves (at most one). Oversized cuts are already roomy, so
// "Holgado" adds half as much there.
function fitShift(fit, grade, oversize) {
  const ease = FIT_EASE[fit] * (oversize && fit === 'loose' ? 0.5 : 1);
  return clamp(ease / grade, -1, 1);
}

// Continuous position of `target` along ascending `values` (0 = first size), extrapolated outside.
function position(target, values) {
  const n = values.length;
  if (n === 1) return 0;
  if (target <= values[0]) return (target - values[0]) / Math.max(1, values[1] - values[0]);
  if (target >= values[n - 1]) return n - 1 + (target - values[n - 1]) / Math.max(1, values[n - 1] - values[n - 2]);
  for (let i = 0; i < n - 1; i += 1) {
    if (target <= values[i + 1]) return i + (target - values[i]) / Math.max(0.01, values[i + 1] - values[i]);
  }
  return n - 1;
}

const numberFrom = text => {
  const numbers = String(text || '').replace(/,/g, '.').match(/\d+(?:\.\d+)?/g);
  if (!numbers) return NaN;
  const values = numbers.slice(0, 2).map(Number);
  return values.reduce((sum, value) => sum + value, 0) / values.length;
};

// Reads the garment table shown in the size guide (description table or verified chart).
function readChart(section) {
  const table = section.querySelector('.bo-measurements table');
  if (!table) return null;
  const headRow = table.tHead?.rows[0] || table.rows[0];
  if (!headRow) return null;
  const headers = [...headRow.cells].map(cell => cell.textContent.trim().toLowerCase());
  const bodyRows = [...(table.tBodies[0]?.rows || [])].filter(row => row !== headRow);
  const rows = bodyRows.map(row => [...row.cells].map(cell => cell.textContent.trim())).filter(cells => cells.length === headers.length);
  if (rows.length < 2) return null;
  const find = test => headers.findIndex((header, index) => index > 0 && test(header));
  const chest = find(h => /pecho|busto|t[oó]rax|contorno|chest|bust/.test(h) || (/ancho/.test(h) && !/cintura|cadera|manga|hombro|pierna|basta/.test(h)));
  const waist = find(h => /cintura|waist/.test(h));
  const length = find(h => /largo|length/.test(h) && !/manga|sleeve|tiro|entrepierna/.test(h));
  const column = (index, flatBelow) => {
    if (index < 0) return null;
    const values = rows.map(cells => numberFrom(cells[index]));
    if (values.some(value => !Number.isFinite(value))) return null;
    // Half measurements ("ancho", laid flat) become circumferences.
    const flat = /ancho|flat|1\/2|mitad/.test(headers[index]) || values[Math.floor(values.length / 2)] < flatBelow;
    return flat ? values.map(value => value * 2) : values;
  };
  return {
    sizes: rows.map(cells => normalize(cells[0])),
    chest: column(chest, 75),
    waist: column(waist, 55),
    length: length >= 0 ? rows.map(cells => numberFrom(cells[length])) : null
  };
}

function recommend(section, dialog, data) {
  const buttons = [...section.querySelectorAll('.bo-pdp__option-group.is-size [data-option-value]')];
  if (!buttons.length) return null;
  const sizes = buttons.map(button => ({ label: button.dataset.value, key: normalize(button.dataset.value), button }));
  const cut = dialog.dataset.cut === 'women' ? 'women' : 'men';
  const kind = dialog.dataset.kind === 'bottom' ? 'bottom' : 'top';
  const oversize = dialog.dataset.oversize === 'true';
  const body = estimateBody(data);
  const notes = [];
  let p = null;
  let source = 'generic';
  let positions = sizes;

  const chart = readChart(section);
  if (chart) {
    const measure = kind === 'bottom' ? (chart.waist ? 'waist' : null) : (chart.chest ? 'chest' : chart.waist ? 'waist' : null);
    // Only the chart rows this product sells (in chart order, which runs small to large).
    const matched = chart.sizes.map((key, index) => ({ key, index, size: sizes.find(size => size.key === key) })).filter(item => item.size);
    const values = measure ? matched.map(item => chart[measure][item.index]) : null;
    const ascending = values && values.every((value, i) => i === 0 || value >= values[i - 1]);
    if (values && ascending && matched.length >= 2) {
      const keys = matched.map(item => item.key);
      const refIndex = keys.includes('M') ? keys.indexOf('M') : Math.floor((keys.length - 1) / 2);
      const designEase = values[refIndex] - REFERENCE[cut][measure];
      // Fit preference: EME's ease in cm, converted to this chart's grading and capped at one size.
      const grade = Math.max(1, (values[values.length - 1] - values[0]) / (values.length - 1));
      p = position(body[measure] + designEase, values) + fitShift(data.fit, grade, oversize);
      const lengths = chart.length ? matched.map(item => chart.length[item.index]) : null;
      if (lengths && lengths.every(Number.isFinite) && lengths.every((value, i) => i === 0 || value >= lengths[i - 1])) {
        const perCm = kind === 'bottom' ? 0.55 : 0.36;
        const targetLength = lengths[refIndex] + perCm * (data.height - REFERENCE[cut].height);
        const pLength = position(targetLength, lengths);
        // Tall bodies move up a size only when the body length clearly would not cover them.
        if (kind === 'top') p = Math.max(p, pLength - 0.75);
        else if (targetLength > lengths[lengths.length - 1] + 2) notes.push('runsShort');
      }
      positions = matched.map(item => item.size);
      source = 'chart';
    }
  }

  if (p === null) {
    const numeric = sizes.every(size => /^\d+(\.\d+)?$/.test(size.key));
    const ease = FIT_EASE[data.fit] * (oversize && data.fit === 'loose' ? 0.5 : 1);
    let centres;
    let target;
    let shift = 0;
    if (numeric) {
      const values = sizes.map(size => Number(size.key));
      if (cut === 'women' && values.every(value => value >= 32 && value <= 50)) {
        // EU women's sizes: 38 ≈ 70 cm waist, one size every 4 cm.
        target = 38 + ((body.waist + ease * 0.5) - 70) / 2;
      } else {
        // Waist in inches (jeans, trousers).
        target = (body.waist + ease * 0.5) / 2.54;
      }
      centres = values;
    } else {
      const chartCentres = GENERIC[kind][cut];
      const known = sizes.filter(size => size.key in chartCentres);
      if (known.length < 2) return { error: 'noMatch' };
      positions = known;
      centres = known.map(size => chartCentres[size.key]);
      target = kind === 'bottom' ? body.waist : body.chest;
      shift = fitShift(data.fit, 6, oversize);
    }
    p = position(target, centres) + shift;
  }

  const count = positions.length;
  if (p < -0.5) notes.push('below');
  if (p > count - 0.5) notes.push('above');
  const index = clamp(Math.round(p), 0, count - 1);
  const recommended = positions[index];
  let other = null;
  const fraction = p - Math.floor(p);
  if (p > 0 && p < count - 1 && fraction > 0.3 && fraction < 0.7) {
    const otherIndex = index > p ? index - 1 : index + 1;
    other = positions[otherIndex] || null;
    if (other) notes.push(otherIndex > index ? 'betweenLarger' : 'betweenSmaller');
  }
  const available = size => Boolean(size && !size.button.disabled);
  let choice = recommended;
  let alternative = null;
  if (!available(recommended)) {
    notes.push('soldOut');
    const ranked = positions
      .map((size, i) => ({ size, distance: Math.abs(i - p) + (i < p ? 0.01 : 0) }))
      .filter(item => available(item.size) && item.size !== recommended)
      .sort((a, b) => a.distance - b.distance);
    alternative = ranked[0]?.size || null;
    choice = alternative;
    notes.push(alternative ? 'soldOutAlternative' : 'allSoldOut');
  }
  if (oversize) notes.push('oversize');
  notes.push(source === 'chart' ? 'basedOnChart' : 'basedOnGeneric');
  return { recommended, other, choice, alternative, notes };
}

export function mount(section, { signal, onToggle } = {}) {
  const dialog = section.querySelector('[data-size-finder]');
  const trigger = section.querySelector('[data-size-finder-trigger]');
  if (!dialog || !trigger) return null;
  const strings = (() => {
    try { return JSON.parse(dialog.querySelector('[data-size-finder-strings]')?.textContent || '{}'); } catch (error) { return {}; }
  })();
  const $ = selector => dialog.querySelector(selector);
  const form = $('[data-size-finder-form]');
  const result = $('[data-size-finder-result]');
  const lead = $('[data-size-finder-lead]');
  const sizeLine = $('[data-size-finder-size]');
  const notesList = $('[data-size-finder-notes]');
  const selectButton = $('[data-size-finder-select]');
  const errorLine = $('[data-size-finder-error]');
  const status = $('[data-size-finder-status]');
  const label = trigger.querySelector('[data-size-finder-label]');
  const guideLink = $('[data-size-finder-guide]');
  const pageGuideLink = section.querySelector('.bo-pdp__option-tools .bo-pdp__guide-link');
  const listen = (target, type, listener, options = {}) => target?.addEventListener(type, listener, { ...options, signal });
  let opener = null;
  let current = null;

  if (guideLink && !section.querySelector('.bo-measurements')) guideLink.hidden = true;

  const announce = message => {
    status.textContent = '';
    requestAnimationFrame(() => { status.textContent = message; });
  };

  const updateTrigger = () => {
    const saved = readSaved();
    const outcome = saved ? recommend(section, dialog, saved) : null;
    if (outcome?.recommended) {
      label.textContent = fill(strings.linkResult, { size: outcome.recommended.label }) + ' · ';
      const edit = document.createElement('span');
      edit.className = 'bo-pdp__finder-edit';
      edit.textContent = strings.edit || '';
      label.append(edit);
      trigger.classList.add('has-result');
    } else {
      label.textContent = strings.link || label.textContent;
      trigger.classList.remove('has-result');
    }
  };

  const fillForm = data => {
    if (!data) return;
    form.elements.gender.value = data.gender;
    form.elements.fit.value = data.fit;
    form.elements.height.value = data.height;
    form.elements.weight.value = data.weight;
  };

  const showForm = () => {
    result.hidden = true;
    form.hidden = false;
    lead.textContent = strings.description || lead.textContent;
  };

  const showResult = (data, fromSaved) => {
    const outcome = recommend(section, dialog, data);
    current = outcome;
    notesList.replaceChildren();
    if (!outcome || outcome.error) {
      errorLine.textContent = strings.noMatch || '';
      return false;
    }
    lead.textContent = strings.yourSize + (fromSaved ? ' ' + strings.basedOnSaved : '');
    sizeLine.textContent = outcome.recommended.label;
    const text = {
      betweenLarger: () => fill(strings.betweenLarger, { size: outcome.recommended.label, other: outcome.other?.label }),
      betweenSmaller: () => fill(strings.betweenSmaller, { size: outcome.recommended.label, other: outcome.other?.label }),
      soldOut: () => fill(strings.soldOut, { size: outcome.recommended.label }),
      soldOutAlternative: () => fill(strings.soldOutAlternative, { size: outcome.alternative?.label }),
      allSoldOut: () => strings.allSoldOut,
      above: () => strings.above,
      below: () => strings.below,
      runsShort: () => strings.runsShort,
      oversize: () => strings.oversize,
      basedOnChart: () => strings.basedOnChart,
      basedOnGeneric: () => strings.basedOnGeneric
    };
    outcome.notes.forEach(note => {
      const item = document.createElement('li');
      item.textContent = text[note]?.() || '';
      if (['soldOut', 'soldOutAlternative', 'allSoldOut', 'above', 'below', 'runsShort'].includes(note)) item.className = 'is-warning';
      if (item.textContent) notesList.append(item);
    });
    selectButton.hidden = !outcome.choice;
    if (outcome.choice) selectButton.textContent = fill(strings.select, { size: outcome.choice.label });
    form.hidden = true;
    result.hidden = false;
    return true;
  };

  const close = () => { if (dialog.open) dialog.close(); };

  const open = from => {
    opener = from || trigger;
    errorLine.textContent = '';
    const saved = readSaved();
    fillForm(saved);
    if (!(saved && showResult(saved, true))) showForm();
    dialog.classList.remove('is-dragging', 'is-settling');
    dialog.style.transform = '';
    dialog.showModal();
    trigger.setAttribute('aria-expanded', 'true');
    const body = $('[data-size-finder-body]');
    if (body) body.scrollTop = 0;
    (result.hidden ? form.elements.height : selectButton.hidden ? $('[data-size-finder-change]') : selectButton)?.focus({ preventScroll: true });
    onToggle?.();
  };

  listen(form, 'submit', event => {
    event.preventDefault();
    const height = Math.round(Number(form.elements.height.value));
    const weight = Math.round(Number(form.elements.weight.value));
    const valid = height >= LIMITS.height[0] && height <= LIMITS.height[1] && weight >= LIMITS.weight[0] && weight <= LIMITS.weight[1];
    form.elements.height.setAttribute('aria-invalid', String(!(height >= LIMITS.height[0] && height <= LIMITS.height[1])));
    form.elements.weight.setAttribute('aria-invalid', String(!(weight >= LIMITS.weight[0] && weight <= LIMITS.weight[1])));
    if (!valid) {
      errorLine.textContent = strings.errorRange || '';
      (form.elements.height.getAttribute('aria-invalid') === 'true' ? form.elements.height : form.elements.weight).focus();
      return;
    }
    errorLine.textContent = '';
    const data = { gender: form.elements.gender.value, fit: form.elements.fit.value, height, weight };
    writeSaved(data);
    updateTrigger();
    if (showResult(data, false)) {
      (selectButton.hidden ? $('[data-size-finder-change]') : selectButton).focus({ preventScroll: true });
      announce(`${strings.yourSize} ${current.recommended.label}`);
    }
  });

  listen($('[data-size-finder-reset]'), 'click', () => {
    form.reset();
    ['height', 'weight'].forEach(name => form.elements[name].removeAttribute('aria-invalid'));
    errorLine.textContent = '';
    clearSaved();
    updateTrigger();
    announce(strings.cleared || '');
    form.elements.height.focus();
  });

  listen($('[data-size-finder-change]'), 'click', () => {
    showForm();
    form.elements.height.focus();
  });

  listen(selectButton, 'click', () => {
    const choice = current?.choice;
    if (!choice || choice.button.disabled) return;
    // The picker announces the selection in the product status region.
    if (choice.button.getAttribute('aria-pressed') !== 'true') choice.button.click();
    close();
  });

  listen(guideLink, 'click', event => {
    if (!pageGuideLink) return;
    event.preventDefault();
    close();
    pageGuideLink.click();
  });

  listen($('[data-size-finder-close]'), 'click', close);
  listen(dialog, 'click', event => {
    if (event.target !== dialog) return;
    const rect = dialog.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) close();
  });
  listen(dialog, 'close', () => {
    trigger.setAttribute('aria-expanded', 'false');
    dialog.style.transform = '';
    dialog.classList.remove('is-dragging', 'is-settling');
    // After the dialog's own focus restoration (which lands on <body> when a tap did not focus the trigger).
    const target = opener;
    opener = null;
    window.setTimeout(() => { if (target?.isConnected && !dialog.open) target.focus({ preventScroll: true }); }, 0);
    onToggle?.();
  });

  // Bottom sheet (phones): drag the handle or header down to dismiss.
  const sheetQuery = window.matchMedia('(max-width: 749px)');
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let drag = null;
  listen(dialog, 'pointerdown', event => {
    if (!sheetQuery.matches || event.pointerType === 'mouse' || !event.isPrimary) return;
    if (!event.target.closest('.bo-pdp__finder-handle, .bo-pdp__finder-title') || event.target.closest('button, a, input')) return;
    drag = { id: event.pointerId, y: event.clientY, t: event.timeStamp, dy: 0 };
    try { dialog.setPointerCapture(event.pointerId); } catch (error) {}
    dialog.classList.add('is-dragging');
  });
  listen(dialog, 'pointermove', event => {
    if (!drag || event.pointerId !== drag.id) return;
    drag.dy = Math.max(0, event.clientY - drag.y);
    dialog.style.transform = `translateY(${drag.dy}px)`;
  }, { passive: true });
  const endDrag = event => {
    if (!drag || event.pointerId !== drag.id) return;
    const { dy, t } = drag;
    drag = null;
    dialog.classList.remove('is-dragging');
    const velocity = dy / Math.max(1, event.timeStamp - t);
    if (event.type === 'pointerup' && (dy > Math.min(140, dialog.offsetHeight * 0.3) || (dy > 24 && velocity > 0.5))) {
      if (reduceMotion.matches) return close();
      dialog.classList.add('is-settling');
      dialog.style.transform = `translateY(${dialog.offsetHeight}px)`;
      window.setTimeout(close, 200);
      return;
    }
    dialog.classList.add('is-settling');
    dialog.style.transform = '';
    window.setTimeout(() => dialog.classList.remove('is-settling'), 220);
  };
  listen(dialog, 'pointerup', endDrag);
  listen(dialog, 'pointercancel', endDrag);

  // Same measurements on every product page, also from other tabs.
  listen(window, 'storage', event => { if (event.key === STORAGE_KEY || event.key === null) updateTrigger(); });
  // Colour or variant changes can sell sizes out: refresh after the picker settles.
  listen(section, 'click', event => {
    if (event.target instanceof Element && event.target.closest('[data-option-value]') && !dialog.open) requestAnimationFrame(updateTrigger);
  });
  signal?.addEventListener('abort', () => { close(); label.textContent = strings.link || label.textContent; trigger.classList.remove('has-result'); }, { once: true });

  trigger.setAttribute('aria-expanded', 'false');
  updateTrigger();
  return { open, close, refresh: updateTrigger };
}

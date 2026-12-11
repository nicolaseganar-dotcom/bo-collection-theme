// Pure garment-to-garment comparison. This module never chooses a product variant.
const token = value => String(value ?? '').trim().normalize('NFKC').toUpperCase();
const productToken = value => ['string','number','bigint'].includes(typeof value) && (typeof value !== 'number' || Number.isFinite(value)) ? String(value).trim().replace(/^gid:\/\/shopify\/Product\//, '') : '';
const positive = value => typeof value === 'number' && Number.isFinite(value) && value > 0;
const absolute = value => value < 0n ? -value : value;

function empty(status, codes) {
  return {status, issues:codes.map(code => ({code})), comparisons:[], allClosest:[], frontierAll:[], preferenceCandidates:[], availableCandidates:[], range:null};
}

// Use the decimal values supplied by the reviewed JSON, without a fit tolerance.
// Integer scaling prevents arithmetic noise from breaking mathematical ties.
function decimal(value) {
  const [coefficient, exponent = '0'] = String(value).toLowerCase().split('e');
  const [whole, fraction = ''] = coefficient.split('.');
  return {digits:BigInt(whole + fraction), places:fraction.length - Number(exponent)};
}
function decimalNumber(units, places) {
  const sign = units < 0n ? '-' : '';
  const digits = absolute(units).toString().padStart(places + 1, '0');
  return Number(sign + (places ? digits.slice(0, -places) + '.' + digits.slice(-places) : digits));
}

function metricColumn(chart, kind, mappingKey) {
  const mapped = chart.metricIds?.[mappingKey];
  const matches = chart.columns.filter(column => (column.kind || column.id) === kind && (!mapped || column.id === mapped));
  return matches.length === 1 ? matches[0] : null;
}

/**
 * Input: reviewed chart for this exact product; numeric garment measurements in cm.
 * Variant adapter: [{id, size, color?, available:boolean}]. No label aliases inferred.
 * Preferences describe direction relative to the reference garment, never body fit.
 */
export function compareGarmentSize(input = {}) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return empty('invalid_reference', ['reference_requires_flat_garment_cm']);
  const {chart, reference, variants, selectedColor} = input;
  if (!reference || reference.kind !== 'garment' || reference.unit !== 'cm' || !positive(reference.width) || !positive(reference.length)) {
    return empty('invalid_reference', ['reference_requires_flat_garment_cm']);
  }
  if (chart?.source?.verified !== true) return empty('no_comparable_data', ['unverified_source']);
  if (!productToken(input.productId) || productToken(input.productId) !== productToken(chart.productId)) {
    return empty('no_comparable_data', ['product_context_mismatch']);
  }
  if (!Array.isArray(chart.columns) || !Array.isArray(chart.rows) || !chart.rows.length) {
    return empty('no_comparable_data', ['missing_chart_data']);
  }
  if (chart.columns.some(column => typeof column?.id !== 'string' || !column.id.trim()) || new Set(chart.columns.map(column => column.id)).size !== chart.columns.length) {
    return empty('no_comparable_data', ['ambiguous_columns']);
  }
  const widthColumn = metricColumn(chart, 'chest_flat', 'width');
  const lengthColumn = metricColumn(chart, 'garment_length', 'length');
  if (!widthColumn || !lengthColumn) return empty('no_comparable_data', ['missing_or_ambiguous_garment_metrics']);
  if (widthColumn.unit !== 'cm' || lengthColumn.unit !== 'cm') return empty('no_comparable_data', ['metric_unit_unverified']);
  if (chart.rows.some(row => !token(row?.size) || !positive(row.values?.[widthColumn.id]) || !positive(row.values?.[lengthColumn.id]))) {
    return empty('no_comparable_data', ['invalid_chart_row']);
  }
  const preference = {width:input.preference?.width ?? 'any', length:input.preference?.length ?? 'any'};
  if (!['any','wider','narrower'].includes(preference.width) || !['any','longer','shorter'].includes(preference.length)) {
    return empty('invalid_reference', ['unsupported_direction_preference']);
  }
  if (variants !== undefined && !Array.isArray(variants)) return empty('no_comparable_data', ['invalid_variant_context']);
  const variantRows = variants || [];
  const variantColors = new Set(variantRows.map(variant => token(variant?.color)).filter(Boolean));
  const rowColors = new Set(chart.rows.map(row => token(row.color)).filter(Boolean));
  let color = token(selectedColor);
  if (!color) {
    if (variantColors.size > 1 || rowColors.size > 1) return empty('no_comparable_data', ['color_context_required']);
    color = [...variantColors][0] || [...rowColors][0] || '';
  }
  if (variantColors.size && !variantColors.has(color)) return empty('no_comparable_data', ['unknown_color_context']);
  const rows = chart.rows.filter(row => !token(row.color) || token(row.color) === color);
  if (!rows.length) return empty('no_comparable_data', ['no_measurements_for_color']);
  if (new Set(rows.map(row => token(row.size))).size !== rows.length) return empty('no_comparable_data', ['duplicate_size_rows_for_color']);

  const measurements = [reference.width, reference.length, ...rows.flatMap(row => [row.values[widthColumn.id], row.values[lengthColumn.id]])];
  const places = Math.max(0, ...measurements.map(value => decimal(value).places));
  const units = value => {const part = decimal(value); return part.digits * 10n ** BigInt(places - part.places);};
  const measured = rows.map((row, index) => {
    const width = row.values[widthColumn.id], length = row.values[lengthColumn.id];
    const dw = units(width) - units(reference.width), dl = units(length) - units(reference.length);
    const forSize = variantRows.filter(variant => token(variant?.size) === token(row.size));
    const matches = forSize.filter(variant => !variantColors.size || token(variant.color) === color);
    const validId = variant => variant.id !== undefined && variant.id !== null && String(variant.id).trim() !== '';
    const ids = matches.filter(validId).map(variant => String(variant.id));
    const availableIds = matches.filter(variant => variant.available === true && validId(variant)).map(variant => String(variant.id));
    const unknown = variants === undefined || matches.some(variant => typeof variant.available !== 'boolean' || !validId(variant)) || forSize.some(variant => variantColors.size && !token(variant.color));
    const availability = availableIds.length ? 'available' : unknown ? 'unknown' : matches.length ? 'sold_out' : 'not_offered';
    const matchesPreference = (preference.width === 'any' || (preference.width === 'wider' ? dw > 0n : dw < 0n)) && (preference.length === 'any' || (preference.length === 'longer' ? dl > 0n : dl < 0n));
    return {index, dw, dl, squared:dw * dw + dl * dl, public:{size:String(row.size).trim(), color:row.color || selectedColor || color || null, widthCm:width, lengthCm:length, deltaWidthCm:decimalNumber(dw, places), deltaLengthCm:decimalNumber(dl, places), distanceCm:Math.hypot(decimalNumber(dw, places), decimalNumber(dl, places)), availability, variantIds:[...new Set(ids)], availableVariantIds:[...new Set(availableIds)], matchesPreference}};
  });
  if (measured.some(row => !Number.isFinite(row.public.distanceCm))) return empty('no_comparable_data', ['numeric_range_exceeded']);
  const ranked = [...measured].sort((a,b) => a.squared < b.squared ? -1 : a.squared > b.squared ? 1 : a.index - b.index);
  const closest = items => {
    const sorted = ranked.filter(row => items.includes(row));
    const cutoff = sorted[Math.min(1, sorted.length - 1)]?.squared;
    return cutoff === undefined ? [] : sorted.filter(row => row.squared <= cutoff).map(row => row.public);
  };
  const frontier = measured.filter(row => !measured.some(other => absolute(other.dw) <= absolute(row.dw) && absolute(other.dl) <= absolute(row.dl) && (absolute(other.dw) < absolute(row.dw) || absolute(other.dl) < absolute(row.dl))));
  const axisRange = (key, value) => {const values = rows.map(row => row.values[key]); const min = Math.min(...values), max = Math.max(...values); return {minCm:min, maxCm:max, referenceCm:value, position:value < min ? 'below' : value > max ? 'above' : 'within'};};
  const range = {width:axisRange(widthColumn.id, reference.width), length:axisRange(lengthColumn.id, reference.length)};
  const preferred = measured.filter(row => row.public.matchesPreference);
  const available = preferred.filter(row => row.public.availability === 'available');
  const issues = [];
  if (!preferred.length) issues.push({code:'no_direction_preference_match'});
  if (!available.length) issues.push({code:variants === undefined ? 'availability_unverified' : 'no_available_candidates'});
  return {
    status:Object.values(range).some(axis => axis.position !== 'within') ? 'outside_range' : 'ok',
    productId:productToken(input.productId), selectedColor:selectedColor || color || null,
    reference:{...reference}, preference, issues, range,
    comparisons:measured.map(row => row.public),
    allClosest:closest(measured), frontierAll:frontier.map(row => row.public),
    preferenceCandidates:closest(preferred), availableCandidates:closest(available)
  };
}

// Loaded only when the customer opens a guide with reviewed measurements.
export function parseGarmentMeasurement(value) {
  const raw = String(value ?? '').trim();
  if (raw.length > 9 || !/^(?:\d+(?:[.,]\d{1,2})?|[.,]\d{1,2})$/.test(raw)) return null;
  const number = Number(raw.replace(',', '.'));
  return Number.isFinite(number) && number > 0 ? number : null;
}

export function mountSizeGuide({root, signal, getContext, chooseSize}) {
  const form = root.querySelector('[data-bo-size-form]');
  const submit = form?.querySelector('[data-size-compare]');
  const widthInput = form?.querySelector('[data-measure-width]');
  const lengthInput = form?.querySelector('[data-measure-length]');
  const results = root.querySelector('[data-size-results]');
  const heading = root.querySelector('[data-size-result-heading]');
  const explanation = root.querySelector('[data-size-result-explanation]');
  const list = root.querySelector('[data-size-result-list]');
  const alternatives = root.querySelector('[data-size-alternatives]');
  const alternativeList = alternatives?.querySelector('[data-size-alternative-list]');
  const template = root.querySelector('[data-size-result-template]');
  const error = root.querySelector('[data-size-error]');
  let labels, chart;
  try { labels = JSON.parse(root.querySelector('[data-bo-size-labels]').textContent); chart = JSON.parse(root.querySelector('[data-bo-size-chart]').textContent); } catch { throw Error('Invalid sizing data'); }
  if (!form || !submit || !widthInput || !lengthInput || !results || !heading || !explanation || !list || !template || !error) throw Error('Incomplete size guide');
  const listen = (element,type,fn) => element.addEventListener(type,fn,{signal});
  const formatter = new Intl.NumberFormat(root.lang || document.documentElement.lang || 'es', {maximumFractionDigits:2});
  const describeDelta = (value, positive, negative, same) => value === 0
    ? same
    : (value > 0 ? positive : negative).replace('__VALUE__', formatter.format(Math.abs(value)));
  let lastReference = null;
  function showError(message) { error.textContent = message; error.hidden = false; }
  function clearResult() {
    results.hidden = true;
    list.replaceChildren();
    alternativeList?.replaceChildren();
    if (alternatives) alternatives.open = false;
    lastReference = null;
  }
  function showComparison(reference) {
    const context = getContext();
    const result = compareGarmentSize({productId:context.productId,chart,reference,variants:context.variants});
    error.hidden = true;
    if (!['ok','outside_range'].includes(result.status)) { clearResult(); showError(labels.no_result); return false; }
    list.replaceChildren();
    alternativeList?.replaceChildren();
    const outside = result.status === 'outside_range';
    const closest = !outside && result.frontierAll.length === 1 ? result.frontierAll[0] : null;
    const tied = !outside && result.frontierAll.length > 1 && result.frontierAll.every(row => Math.abs(row.deltaWidthCm) === Math.abs(result.frontierAll[0].deltaWidthCm) && Math.abs(row.deltaLengthCm) === Math.abs(result.frontierAll[0].deltaLengthCm));
    heading.textContent = outside ? labels.outside_range : closest ? (closest.deltaWidthCm === 0 && closest.deltaLengthCm === 0 ? labels.exact : labels.closest) : tied ? labels.tie : labels.tradeoff;
    explanation.textContent = outside ? labels.outside_range_help : closest ? '' : tied ? labels.tie_help : labels.tradeoff_help;
    explanation.hidden = !explanation.textContent;
    const primaryRows = outside ? [] : result.frontierAll;
    const primarySizes = new Set(primaryRows.map(row => row.size));
    const alternativeRows = result.comparisons.filter(row => !primarySizes.has(row.size));
    if (alternatives) alternatives.hidden = !alternativeList || !alternativeRows.length;
    for (const row of [...primaryRows, ...alternativeRows]) {
      const fragment = template.content.cloneNode(true);
      const article = fragment.querySelector('.bo-size-result');
      const isPrimary = primarySizes.has(row.size);
      article.classList.toggle('bo-size-result--closest',isPrimary);
      fragment.querySelector('[data-size-result-title]').textContent = `${labels.title_size} ${row.size}`;
      const width = describeDelta(row.deltaWidthCm, labels.width_wider, labels.width_narrower, labels.width_same);
      const length = describeDelta(row.deltaLengthCm, labels.length_longer, labels.length_shorter, labels.length_same);
      fragment.querySelector('[data-size-result-differences]').textContent = `${width} · ${length}`;
      fragment.querySelector('[data-size-result-availability]').textContent = labels[row.availability] || labels.unknown;
      const button = fragment.querySelector('[data-size-pick]');
      button.dataset.sizePick = row.size;
      button.textContent = labels.choose_size.replace('__SIZE__',row.size);
      button.disabled = row.availability !== 'available' || !context.canChoose;
      listen(button,'click',event => {
        event.preventDefault(); event.stopPropagation();
        // The PDP rechecks its current combination and stock before an explicit choice.
        if (!chooseSize(row.size)) {
          showComparison(reference);
          showError(labels.choose_error);
          error.focus();
        }
      });
      const target = isPrimary ? list : alternativeList || list;
      target.append(fragment);
    }
    results.hidden = false;
    return true;
  }
  listen(form,'submit',event => {
    event.preventDefault(); event.stopPropagation();
    clearResult(); error.hidden = true;
    const width = parseGarmentMeasurement(widthInput.value), length = parseGarmentMeasurement(lengthInput.value);
    widthInput.setAttribute('aria-invalid',String(width === null));
    lengthInput.setAttribute('aria-invalid',String(length === null));
    if (width === null || length === null) {
      showError(labels.invalid); (width === null ? widthInput : lengthInput).focus(); return;
    }
    lastReference = {kind:'garment',unit:'cm',width,length};
    if (showComparison(lastReference)) heading.focus();
  });
  for (const input of [widthInput,lengthInput]) listen(input,'input',() => { clearResult(); error.hidden = true; input.removeAttribute('aria-invalid'); });
  submit.disabled = false;
  return { refresh() { if(lastReference) showComparison(lastReference); } };
}

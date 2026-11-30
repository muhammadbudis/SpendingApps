import { t as tr } from '../core/i18n.js';
import { saveSettings, state } from '../core/state.js';
import { $, esc } from '../core/utils.js';

const savedOrders = () => {
  const orders = state.settings.sortOrders;
  return orders && typeof orders === 'object' && !Array.isArray(orders) ? orders : {};
};

export function currentSortOrder(key, options, fallback) {
  const value = savedOrders()[key];
  return options.some(([option]) => option === value) ? value : fallback;
}

export function sortSelectMarkup(id, key, options, fallback) {
  const selected = currentSortOrder(key, options, fallback);
  return `<label class="sort-select"><span>${tr('Urutkan')}</span><select id="${esc(id)}">${options.map(([value, label]) => `<option value="${esc(value)}" ${value === selected ? 'selected' : ''}>${tr(label)}</option>`).join('')}</select></label>`;
}

export function bindSortSelect(page, id, key, onChange) {
  $(`#${id}`, page).addEventListener('change', async (event) => {
    state.settings.sortOrders = { ...savedOrders(), [key]: event.target.value };
    await saveSettings();
    onChange(event.target.value);
  });
}

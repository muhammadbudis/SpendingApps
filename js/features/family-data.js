import { cleanFamilyData } from '../core/sanitize.js';
import * as db from '../core/db.js';
import * as cloud from '../services/cloud.js';
import { state } from '../core/state.js';
import { today } from '../core/format.js';
import { newId } from '../core/model.js';

export const familyData = () => cleanFamilyData(state.familyData);
export const familyId = () => newId();

export async function saveFamilyData(value) {
  const cleaned = cleanFamilyData(value);
  await db.setKV('familyData', cleaned);
  state.familyData = cleaned;
  cloud.saveMeta();
  return cleaned;
}

function nextDate(date, repeat) {
  const d = new Date(`${date}T00:00:00Z`);
  const day = d.getUTCDate();
  if (repeat === 'monthly') {
    d.setUTCDate(1);
    d.setUTCMonth(d.getUTCMonth() + 1);
  } else {
    d.setUTCDate(1);
    d.setUTCFullYear(d.getUTCFullYear() + 1);
  }
  const lastDay = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(day, lastDay));
  return d.toISOString().slice(0, 10);
}

export function nextMaintenanceDate(date, repeat, after = today()) {
  if (!['monthly', 'yearly'].includes(repeat)) return '';
  let next = date;
  for (let i = 0; i < 1200 && next <= after; i++) next = nextDate(next, repeat);
  return next;
}

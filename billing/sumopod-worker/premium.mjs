// Sandbox Premium compatibility helpers + multi-plan catalog validation.
import { matchCatalogAmount, matchesAmount } from './catalog.mjs';

export const price = 59000;
export const qrisFee = 713;

export function validPremium(payload) {
  return matchesAmount(payload, price, qrisFee);
}

export function validPlanPayment(payload, allowedFee = qrisFee) {
  return matchCatalogAmount(payload, allowedFee);
}

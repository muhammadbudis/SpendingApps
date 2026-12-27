// Server-side single source of truth for Ragad pricing and launch promo windows.
// Never trust prices, plans, or discounts sent from the browser at checkout.
export const CATALOG = Object.freeze({
  basic: Object.freeze({ regular: 39000, launch: 29000 }),
  premium: Object.freeze({ regular: 59000, launch: 49000 }),
});

export const LAUNCH_WINDOW_MS = 7 * 86400000;

export function offer(tier, opensAt, now = Date.now()) {
  if (
    !Object.hasOwn(CATALOG, tier) ||
    !Number.isSafeInteger(opensAt) ||
    !Number.isSafeInteger(now) ||
    opensAt <= 0 ||
    now < opensAt
  ) {
    return null;
  }
  const endsAt = opensAt + LAUNCH_WINDOW_MS;
  const phase = now < endsAt ? 'launch' : 'regular';
  return {
    tier,
    phase,
    amount: CATALOG[tier][phase],
    currency: 'IDR',
    endsAt: phase === 'launch' ? endsAt : null,
  };
}

export function expectedAmount(tier, phase = 'regular') {
  if (!Object.hasOwn(CATALOG, tier)) return null;
  if (phase !== 'launch' && phase !== 'regular') return null;
  return CATALOG[tier][phase];
}

// Accepts either merchant-absorbed exact amount or customer-paid exact surcharge.
export function matchesAmount({ amount, fee, net_amount }, baseAmount, allowedFee = null) {
  if (!Number.isSafeInteger(baseAmount) || baseAmount <= 0) return false;
  if (amount === baseAmount) return true;
  if (
    Number.isSafeInteger(allowedFee) &&
    allowedFee > 0 &&
    amount === baseAmount + allowedFee &&
    fee === allowedFee &&
    (net_amount == null || net_amount === baseAmount)
  ) {
    return true;
  }
  return false;
}

export function matchCatalogAmount(payload, allowedFee = null) {
  for (const tier of Object.keys(CATALOG)) {
    for (const phase of ['regular', 'launch']) {
      const base = CATALOG[tier][phase];
      if (matchesAmount(payload, base, allowedFee)) {
        return { tier, phase, base };
      }
    }
  }
  return null;
}

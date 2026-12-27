// Public previews only. Never accept totals from a browser at checkout.
export const catalog = Object.freeze({
  basic: Object.freeze({ regular:39000, launch:29000 }),
  premium: Object.freeze({ regular:59000, launch:49000 })
});

export function offer(tier, opensAt, now) {
  if (!Object.hasOwn(catalog,tier) || !Number.isSafeInteger(opensAt) ||
      !Number.isSafeInteger(now) || opensAt <= 0 || now < opensAt) return null;
  const endsAt = opensAt + 7 * 86400000;
  const phase = now < endsAt ? 'launch' : 'regular';
  return { tier, phase, amount: catalog[tier][phase], currency:'IDR' };
}

export const COIN_PACKS = Object.freeze([
  Object.freeze({ id: 'bibit', name: 'Bibit', coins: 30, price: 15000, popular: false }),
  Object.freeze({ id: 'tumbuh', name: 'Tumbuh', coins: 100, price: 39000, popular: true }),
  Object.freeze({ id: 'mekar', name: 'Mekar', coins: 300, price: 99000, popular: false }),
  Object.freeze({ id: 'panen', name: 'Panen', coins: 700, price: 199000, popular: false }),
]);

export function routePlan(route, tier) {
  if (tier === 'legacy' || tier === 'premium') return '';
  if (['family','calendar','maintenance','couple','fitrah'].includes(route)) return 'Premium';
  return tier !== 'basic' && ['goals','reports'].includes(route) ? 'Basic' : '';
}

// Sandbox Premium only. Require the exact customer surcharge and check settlement if provided.
export const price = 59000;
export const qrisFee = 713;
export function validPremium({amount, fee, net_amount}) {
  if (amount === price) return true;
  return amount === price + qrisFee && fee === qrisFee &&
    (net_amount == null || net_amount === price);
}

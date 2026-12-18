// Packaging selects the edition. Legacy preserves the rights of this web build.
export const plans = {
  free: { price: 0, charity: false, advisor: false, automation: false },
  basic: { price: 39000, charity: false, advisor: false, automation: false },
  premium: { price: 59000, charity: true, advisor: true, automation: true },
  legacy: { charity: true, advisor: false, automation: false }
};

const edition = plans.legacy;
export const hasCharityTools = edition.charity;
export const hasAdvisor = edition.advisor;
export const hasAutomation = edition.automation;

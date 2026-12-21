// URL opt-in. A separate database root keeps even fallback namespaces away from personal data.
export const demo =
  typeof location !== 'undefined' && new URLSearchParams(location.search).get('demo') === '1';

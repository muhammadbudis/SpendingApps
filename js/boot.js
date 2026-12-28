// Runs before the CSS paints: apply the saved theme and sidebar width so the page doesn't flash.
// (A separate file, not an inline <script>, so the Content-Security-Policy can forbid inline scripts.)
try {
  const root = document.documentElement;
  if (localStorage.getItem('palette') === 'burgundy') root.dataset.palette = 'burgundy';
  if (localStorage.getItem('typeface') === 'native') root.dataset.typeface = 'native';
  const t = localStorage.getItem('theme');
  if (t === 'light' || t === 'dark') document.documentElement.dataset.theme = t;
  // Default to an icon rail; an explicit expanded preference is retained.
  document.documentElement.classList.toggle('side-mini', localStorage.getItem('sideMini') !== '');
} catch {}

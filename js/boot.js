// Runs before the CSS paints: apply the saved theme and sidebar width so the page doesn't flash.
// (A separate file, not an inline <script>, so the Content-Security-Policy can forbid inline scripts.)
try {
  const t = localStorage.getItem('theme');
  if (t === 'light' || t === 'dark') document.documentElement.dataset.theme = t;
  if (localStorage.getItem('sideMini')) document.documentElement.classList.add('side-mini');
} catch {}

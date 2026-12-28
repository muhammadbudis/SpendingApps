import { releases, VERSION } from '../config/releases.js';
import { lang, t as tr } from '../core/i18n.js';
import { esc } from '../core/utils.js';
import { isNewer, UPDATE_GUARD } from '../services/update.js';
import { ic } from './icons.js';

const seenKey = 'ragad:release:' + new URL('./', location.href).pathname;

function notes(release) {
  const copy = release[lang] || release.id;
  const section = (entries, title, icon) => entries?.length ? `
    <section>
      <h3>${ic(icon)}${tr(title)}</h3>
      <ul>${entries.map(entry => `<li>${esc(entry)}</li>`).join('')}</ul>
    </section>` : '';
  return section(copy.features, 'Yang baru', 'spark') + section(copy.fixes, 'Perbaikan', 'check');
}

export function showReleaseNotes(automatic = false) {
  if (document.querySelector('.release-notes')) return;
  const dialog = document.createElement('dialog');
  dialog.className = 'release-notes';
  dialog.setAttribute('aria-labelledby', 'release-title');
  // Keep the full release log in source; the dialog shows only the five newest.
  const [latest, ...history] = releases.slice(0, 5);
  dialog.innerHTML = `
    <header>
      <div>
        <span>Ragad v${esc(VERSION)}</span>
        <h2 id="release-title">${tr(automatic ? 'Ragad telah diperbarui' : 'Riwayat pembaruan')}</h2>
      </div>
      <button class="icon-btn" aria-label="${tr('Tutup')}" autofocus>${ic('close')}</button>
    </header>
    <div class="release-body" tabindex="0">
      ${notes(latest)}
      ${history.length ? `<h3 class="release-older">${tr('Versi sebelumnya')}</h3>` : ''}
      ${history.map(release => `<details>
        <summary>Ragad v${esc(release.version)}</summary>${notes(release)}
      </details>`).join('')}
    </div>
    <footer><button class="btn primary block">${tr(automatic ? 'Mengerti' : 'Tutup')}</button></footer>`;
  document.body.append(dialog);
  dialog.querySelectorAll('button').forEach(button => { button.onclick = () => dialog.close(); });
  dialog.onclose = () => dialog.remove();
  dialog.showModal();
}

export function initReleaseNotes(hasAccountOrData) {
  try {
    const seen = localStorage.getItem(seenKey);
    const reloadedFor = sessionStorage.getItem(UPDATE_GUARD);
    if (reloadedFor === VERSION) sessionStorage.removeItem(UPDATE_GUARD);
    if (seen && !isNewer(VERSION, seen)) return;

    // v6.5.3 and earlier did not store a release marker.
    if (!seen && !hasAccountOrData && !localStorage.getItem('welcomeSkip') && reloadedFor !== VERSION) {
      localStorage.setItem(seenKey, VERSION);
      return;
    }
  } catch {
    return; // Manual history remains available if browser storage is blocked.
  }

  function present() {
    if (document.hidden || document.querySelector('#welcome, dialog[open]')) return;
    observer.disconnect();
    document.removeEventListener('visibilitychange', present);
    try {
      const seen = localStorage.getItem(seenKey);
      if (seen && !isNewer(VERSION, seen)) return;
      showReleaseNotes(true);
      localStorage.setItem(seenKey, VERSION);
    } catch {
      // Storage permissions can change while waiting for sign-in.
    }
  }
  const observer = new MutationObserver(present);
  observer.observe(document.body, { childList: true, attributes: true, attributeFilter: ['open'], subtree: true });
  document.addEventListener('visibilitychange', present);
  present();
}

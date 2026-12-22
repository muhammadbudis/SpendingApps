import { lang, t } from '../core/i18n.js';
import { monthName } from '../core/format.js';

export function advisorCard(month) {
  return `<details class="card home-advisor"><summary>${t('Saran AI')} · Premium</summary>
    <p class="muted small">${t('Kirim total pemasukan dan pengeluaran {month} ke Anthropic untuk mendapatkan saran anggaran. Biaya API memakai akun Anda.', { month: monthName(month) })}</p>
    <form><label>${t('Kunci API Anthropic')}<input class="input" type="password" required autocomplete="off" spellcheck="false"></label>
    <button class="btn primary">${t('Minta saran')}</button></form>
    <p class="advisor-result" role="status"></p></details>`;
}

export function bindAdvisor(page, stats) {
  const form = page.querySelector('.home-advisor form');
  if (!form) return;
  const result = page.querySelector('.advisor-result');
  form.onsubmit = async event => {
    event.preventDefault();
    const button = form.querySelector('button');
    if (button.disabled) return;
    button.disabled = true;
    const input = form.querySelector('input');
    const key = input.value.trim();
    input.value = '';
    result.textContent = t('Menyiapkan saran…');
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 30000);
    try {
      const response = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST', credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer', cache: 'no-store', signal: controller.signal,
        headers: { 'content-type': 'application/json', 'anthropic-version': '2023-06-01',
          'anthropic-dangerous-direct-browser-access': 'true', 'x-api-key': key },
        body: JSON.stringify({ model: 'claude-haiku-4-5-20251001', max_tokens: 450,
          system: 'Give two concise, practical household budgeting suggestions in ' + (lang === 'en' ? 'English' : 'Indonesian') + '. Use only the provided monthly totals in IDR. Do not infer debts, commitments or causes. Do not recommend investments. Plain text.',
          messages: [{ role: 'user', content: JSON.stringify({ income: stats.income, spending: stats.expense }) }] })
      });
      if (!response.ok) {
        result.textContent = [401,403].includes(response.status) ? t('Periksa kunci API dan izin model Anda.') : t('Saran belum tersedia. Periksa koneksi dan kuota API, lalu coba lagi.');
        return;
      }
      const data = await response.json();
      const advice = data.content?.filter(block => block.type === 'text').map(block => block.text).join('\n').trim();
      if (!advice) throw new Error('empty');
      result.textContent = advice;
    } catch {
      result.textContent = t('Saran belum tersedia. Periksa koneksi dan kuota API, lalu coba lagi.');
    } finally {
      clearTimeout(timer);
      button.disabled = false;
    }
  };
}

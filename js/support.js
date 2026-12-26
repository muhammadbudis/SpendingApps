import { classify, answer } from './support-model.js';

const trigger = document.querySelector('#support-open');
const panel = document.createElement('dialog');
panel.id = 'ragad-support';
panel.setAttribute('aria-labelledby','support-title');
document.body.append(panel);
trigger.hidden = false;

function localize() {
  const en = document.documentElement.lang === 'en';
  const l = (id,english) => en ? english : id;
  trigger.querySelector('span').textContent = l('Tanya Ragad','Ask Ragad');
  trigger.setAttribute('aria-label',l('Buka chat bantuan Ragad','Open Ragad support chat'));
  panel.innerHTML = `
    <header><div><strong id="support-title">${l('Bantuan Ragad','Ragad support')}</strong>
    <small>${l('Asisten AI otomatis','Automated AI assistant')}</small></div>
    <button type="button" aria-label="${l('Tutup dan hapus chat','Close and clear chat')}">&times;</button></header>
    <div class="support-feed" role="log" aria-live="polite" aria-label="${l('Percakapan','Conversation')}" tabindex="0"></div>
    <div class="support-topics"></div>
    <form autocomplete="off">
      <input required maxlength="320" aria-label="${l('Pertanyaan','Question')}" placeholder="${l('Tulis pertanyaan singkat','Ask a short question')}" autocomplete="off" spellcheck="false" enterkeyhint="send">
      <button type="submit">${l('Kirim','Send')}</button>
    </form>
    <div class="support-contact">
      <small>${l('Butuh bantuan tim CS? Email tidak menyertakan chat.','Need a person? Chat is not attached to email.')}</small>
      <a href="mailto:csragad@gmail.com?subject=Ragad%20%7C%20Support">csragad@gmail.com</a>
    </div>`;
  const feed = panel.querySelector('.support-feed');
  const input = panel.querySelector('input');
  function bubble(text,mine=false,link) {
    const p = document.createElement('p');
    if(mine) p.className = 'support-mine';
    p.textContent = text;
    if (link?.href) {
      const a = document.createElement('a');
      a.href = link.href;
      a.textContent = link.label;
      a.onclick = () => panel.close();
      p.append(a);
    }
    feed.append(p);
    while (feed.children.length>31) feed.firstElementChild.remove();
    feed.scrollTop = feed.scrollHeight;
  }
  bubble(l('Halo! Mau tanya apa tentang Ragad? Saya menjawab dari panduan Ragad dan tidak bisa melihat akunmu.','Hi! Ask me about Ragad. I use the Ragad guide and cannot see your account.'));
  bubble(l('Chat hanya di perangkat ini dan dihapus saat ditutup. Jangan masukkan sandi, OTP atau data keuangan.','Chat stays here and clears on close. Never enter passwords, codes or financial data.'));
  function ask(text,id) {
    input.value = '';
    if (!text) return;
    if (/[@]|\d(?:[ .-]?\d){3}|\b(?:otp|pin|password|sandi|token|api.key)\b/i.test(text)) {
      bubble(l('Pesan disembunyikan. Ulangi tanpa angka pribadi, email atau kredensial.','Message hidden. Try again without personal numbers, email or credentials.'));
      return;
    }
    bubble(text,true);
    const reply = answer(id || classify(text),en);
    bubble(reply.text,false,reply);
  }
  for(const [id,title] of [['start',l('Mulai gratis','Get started')],['login',l('Gagal masuk','Sign-in help')],['missing',l('Data hilang','Missing data')],['price',l('Harga','Prices')]]) {
    const chip = document.createElement('button');
    chip.textContent = title;
    chip.onclick = () => ask(title,id);
    panel.querySelector('.support-topics').append(chip);
  }
  panel.querySelector('form').onsubmit = e => {
    e.preventDefault();
    ask(input.value.trim());
    input.focus();
  };
  panel.querySelector('header button').onclick = () => panel.close();
}
trigger.onclick = () => {
  localize();
  panel.showModal();
  panel.querySelector('.support-feed').focus();
};
panel.onclose = () => { if (!panel.open) panel.replaceChildren(); };
window.addEventListener('pagehide',()=>{ if(panel.open) panel.close(); panel.replaceChildren(); });
document.addEventListener('landing-language-change',localize);
localize();

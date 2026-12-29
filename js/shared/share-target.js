// Service worker only. A POST share is never forwarded, cached or persisted.
// One-time handoff is tied to the resulting navigation client and expires in RAM.
(() => {
  const MAX_IMAGE = 8 * 1024 * 1024, MAX_BODY = MAX_IMAGE + 65536, TTL = 120000;
  const pending = new Map();
  const endpoint = new URL('share-target', self.registration.scope);
  const destination = new URL('index.html', self.registration.scope);
  const sensitive = /\b(?:otp|pin|cvv|cvc|password|passcode|sandi|kata\s+sandi|verification|verifikasi|kode\s+(?:akses|rahasia|keamanan|otentikasi|autentikasi)|one[- ]time)\b/i;
  const prune = () => { for (const [key, value] of pending) if (value.expires <= Date.now()) pending.delete(key); };
  const redirect = marker => Response.redirect(destination.href + '#' + marker, 303);
  async function boundedForm(request) {
    if (!/^multipart\/form-data\s*;/i.test(request.headers.get('content-type') || '')) throw Error('format');
    const len = Number(request.headers.get('content-length') || 0);
    if (len > MAX_BODY || !request.body) throw Error('size');
    const stream = request.body.getReader(), parts = [];
    let length = 0;
    try {
      while (true) {
        const { done, value } = await stream.read();
        if (done) break;
        length += value.byteLength;
        if (length > MAX_BODY) { await stream.cancel(); throw Error('size'); }
        parts.push(value);
      }
    } finally { stream.releaseLock(); }
    return new Response(new Blob(parts), {headers:{'Content-Type':request.headers.get('content-type')}}).formData();
  }
  async function imagePayload(file) {
    if (!(file instanceof Blob) || file.size < 12 || file.size > MAX_IMAGE || !/^image\/(jpeg|png|webp)$/.test(file.type)) throw Error('format');
    const b = new Uint8Array(await file.slice(0,12).arrayBuffer());
    const png = [137,80,78,71,13,10,26,10].every((v,i)=>b[i]===v);
    const jpg = b[0]===255 && b[1]===216 && b[2]===255;
    const webp = b[0]===82 && b[1]===73 && b[2]===70 && b[3]===70 && b[8]===87 && b[9]===69 && b[10]===66 && b[11]===80;
    if (!(file.type==='image/png'&&png || file.type==='image/jpeg'&&jpg || file.type==='image/webp'&&webp)) throw Error('format');
    return {image:file.slice(0,file.size,file.type)}; // do not retain the source filename
  }
  async function capture(e) {
    prune();
    if (e.request.mode !== 'navigate' || new URL(e.request.url).search || !e.resultingClientId || pending.size >= 2) return redirect('share-unavailable');
    // Native shares may have no Origin header; reject an explicitly foreign origin.
    const origin = e.request.headers.get('origin');
    if (origin && origin !== 'null' && origin !== endpoint.origin) return redirect('share-unavailable');
    try {
      const form = await boundedForm(e.request);
      const images = form.getAll('image'), texts = form.getAll('text'), titles = form.getAll('title');
      if ([...form.keys()].some(k=>!['image','text','title'].includes(k)) || images.length>1 || texts.length>1 || titles.length>1) throw Error('format');
      const text = [texts[0], titles[0]].find(x=>typeof x==='string' && x.trim()) || '';
      if (text.length > 2000 || sensitive.test(text.normalize('NFKC'))) return redirect('share-rejected');
      let data;
      if (images.length && images[0].size) data = await imagePayload(images[0]);
      else if (text.trim()) data = {text:text.normalize('NFKC').trim()};
      else return redirect('share-rejected');
      prune();
      if (pending.size>=2) return redirect('share-unavailable');
      const token=crypto.randomUUID();
      pending.set(token,{clientId:e.resultingClientId,expires:Date.now()+TTL,data});
      setTimeout(()=>pending.delete(token),TTL);
      return redirect('share-' + token);
    } catch { return redirect('share-rejected'); }
  }
  self.addEventListener('fetch', e => {
    const u = new URL(e.request.url);
    if (u.origin!==endpoint.origin || u.pathname!==endpoint.pathname || e.request.method!=='POST') return;
    e.respondWith(capture(e));
  });
  self.addEventListener('message', e => {
    if(e.data?.type!=='ragad-claim-share'||!e.ports?.[0])return;
    prune();
    const key=String(e.data.token||''), entry=pending.get(key), port=e.ports[0];
    if(!entry || !e.source || e.source.id!==entry.clientId){port.postMessage({ok:false});return;}
    pending.delete(key); // consume before delivery; replay cannot obtain anything
    port.postMessage({ok:true,...entry.data});
  });
})();

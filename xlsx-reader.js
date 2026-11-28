// Minimal, dependency-free .xlsx reader.
// Unzips with the browser's DecompressionStream and reads the first worksheet
// into an array of rows (arrays of cell values).

async function inflateRaw(bytes) {
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

async function unzip(buffer) {
  const view = new DataView(buffer);
  const u8 = new Uint8Array(buffer);
  // Find End Of Central Directory record.
  let eocd = -1;
  for (let i = u8.length - 22; i >= Math.max(0, u8.length - 65557); i--) {
    if (view.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error('Bukan file .xlsx yang valid (zip tidak terbaca).');
  const count = view.getUint16(eocd + 10, true);
  let p = view.getUint32(eocd + 16, true);
  const dec = new TextDecoder();
  const files = {};
  for (let n = 0; n < count; n++) {
    if (view.getUint32(p, true) !== 0x02014b50) break;
    const method = view.getUint16(p + 10, true);
    const csize = view.getUint32(p + 20, true);
    const nameLen = view.getUint16(p + 28, true);
    const extraLen = view.getUint16(p + 30, true);
    const commentLen = view.getUint16(p + 32, true);
    const localOff = view.getUint32(p + 42, true);
    const name = dec.decode(u8.subarray(p + 46, p + 46 + nameLen));
    files[name] = { method, csize, localOff };
    p += 46 + nameLen + extraLen + commentLen;
  }
  return {
    has: (name) => name in files,
    async text(name) {
      const f = files[name];
      if (!f) return null;
      const lh = f.localOff;
      const start = lh + 30 + view.getUint16(lh + 26, true) + view.getUint16(lh + 28, true);
      const raw = u8.subarray(start, start + f.csize);
      const data = f.method === 0 ? raw : f.method === 8 ? await inflateRaw(raw) : null;
      if (!data) throw new Error('Kompresi zip tidak didukung: ' + f.method);
      return dec.decode(data);
    },
  };
}

const parseXml = (s) => new DOMParser().parseFromString(s, 'application/xml');
const byTag = (node, tag) => Array.from(node.getElementsByTagNameNS('*', tag));

function colIndex(ref) {
  let n = 0;
  for (const ch of ref) {
    const c = ch.charCodeAt(0);
    if (c < 65 || c > 90) break;
    n = n * 26 + (c - 64);
  }
  return n - 1;
}

function resolvePath(target) {
  if (target.startsWith('/')) return target.slice(1);
  const parts = ('xl/' + target).split('/');
  const out = [];
  for (const part of parts) {
    if (part === '..') out.pop(); else if (part && part !== '.') out.push(part);
  }
  return out.join('/');
}

/** Returns { sheetName, rows } for the first worksheet (or one named `preferred`). */
export async function readXlsx(buffer, preferred = 'Transactions') {
  const zip = await unzip(buffer);
  const wb = parseXml(await zip.text('xl/workbook.xml'));
  const sheets = byTag(wb, 'sheet').map((s) => ({
    name: s.getAttribute('name'),
    rid: s.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id') || s.getAttribute('r:id'),
  }));
  if (!sheets.length) throw new Error('Workbook tidak punya sheet.');
  const sheet = sheets.find((s) => s.name === preferred) || sheets[0];
  const rels = parseXml(await zip.text('xl/_rels/workbook.xml.rels'));
  const rel = byTag(rels, 'Relationship').find((r) => r.getAttribute('Id') === sheet.rid);
  const sheetPath = rel ? resolvePath(rel.getAttribute('Target')) : 'xl/worksheets/sheet1.xml';

  let shared = [];
  if (zip.has('xl/sharedStrings.xml')) {
    const sst = parseXml(await zip.text('xl/sharedStrings.xml'));
    shared = byTag(sst, 'si').map((si) => byTag(si, 't').map((t) => t.textContent).join(''));
  }

  const doc = parseXml(await zip.text(sheetPath));
  const rows = [];
  for (const row of byTag(doc, 'row')) {
    const r = Number(row.getAttribute('r')) - 1;
    const out = [];
    let next = 0;
    for (const c of byTag(row, 'c')) {
      const ref = c.getAttribute('r');
      const ci = ref ? colIndex(ref) : next;
      next = ci + 1;
      const t = c.getAttribute('t');
      const v = byTag(c, 'v')[0]?.textContent;
      let val = null;
      if (t === 's') val = shared[Number(v)] ?? null;
      else if (t === 'inlineStr') val = byTag(c, 't').map((x) => x.textContent).join('');
      else if (t === 'str' || t === 'e') val = v ?? null;
      else if (t === 'b') val = v === '1';
      else if (v != null && v !== '') val = Number(v);
      out[ci] = val;
    }
    rows[Number.isFinite(r) ? r : rows.length] = out;
  }
  return { sheetName: sheet.name, rows: Array.from(rows, (r) => r || []) };
}

// Photo -> canvas images: a clean grey copy for OCR and a small JPEG for the AI reader / preview.
// createImageBitmap with imageOrientation fixes photos taken sideways on phones.
async function bitmap(file) {
  try { return await createImageBitmap(file, { imageOrientation: 'from-image' }); }
  catch {
    const url = URL.createObjectURL(file);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      return img;
    } finally { URL.revokeObjectURL(url); }
  }
}

function draw(src, maxSide) {
  const w = src.width, h = src.height;
  const k = Math.min(1, maxSide / Math.max(w, h));
  const c = document.createElement('canvas');
  c.width = Math.round(w * k);
  c.height = Math.round(h * k);
  c.getContext('2d').drawImage(src, 0, 0, c.width, c.height);
  return c;
}

// grey + stretched contrast: thermal receipts are faint and yellowish
function forOcr(canvas) {
  const ctx = canvas.getContext('2d');
  const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const d = img.data;
  let lo = 255, hi = 0;
  for (let i = 0; i < d.length; i += 4) {
    const g = d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114;
    d[i] = g;
    if (g < lo) lo = g;
    if (g > hi) hi = g;
  }
  const span = Math.max(1, hi - lo);
  for (let i = 0; i < d.length; i += 4) { const v = ((d[i] - lo) / span) * 255; d[i] = d[i + 1] = d[i + 2] = v; }
  ctx.putImageData(img, 0, 0);
  return canvas;
}

export async function prepareImage(file) {
  const src = await bitmap(file);
  const ocr = forOcr(draw(src, 2000));
  const small = draw(src, 1568); // the size the AI reader works best with
  const jpeg = small.toDataURL('image/jpeg', 0.85);
  src.close?.();
  return { ocr, jpeg, base64: jpeg.split(',')[1], mediaType: 'image/jpeg' };
}

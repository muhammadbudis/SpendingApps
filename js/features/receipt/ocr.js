// On-device text reading (OCR) with Tesseract.js. Loaded only when the user scans a receipt,
// so the app stays small. The first scan downloads the engine and the Indonesian + English
// language data (~6 MB); the language data is kept in the browser afterwards.
const CDN = 'https://cdn.jsdelivr.net/npm';
const TESSERACT = `${CDN}/tesseract.js@6.0.1/dist/tesseract.esm.min.js`;
const WORKER = `${CDN}/tesseract.js@6.0.1/dist/worker.min.js`;
const CORE = `${CDN}/tesseract.js-core@6.0.0`;

let workerPromise = null;
let onStep = () => {};

async function getWorker() {
  if (!workerPromise) {
    workerPromise = (async () => {
      const { default: Tesseract } = await import(TESSERACT);
      return Tesseract.createWorker(['ind', 'eng'], 1, {
        workerPath: WORKER,
        corePath: CORE,
        logger: (m) => onStep(m),
      });
    })().catch((e) => { workerPromise = null; throw e; });
  }
  return workerPromise;
}

// progress(0..1, label) is called while the engine loads and while it reads
export async function readText(image, progress = () => {}) {
  onStep = (m) => {
    const p = typeof m.progress === 'number' ? m.progress : 0;
    if (m.status === 'recognizing text') progress(0.3 + p * 0.7, 'read');
    else progress(Math.min(0.3, p * 0.3), 'load');
  };
  const worker = await getWorker();
  const { data } = await worker.recognize(image);
  return data.text || '';
}

// free the ~100 MB the engine holds once the user is done scanning
export async function stopOcr() {
  const w = workerPromise;
  workerPromise = null;
  if (w) try { (await w).terminate(); } catch {}
}

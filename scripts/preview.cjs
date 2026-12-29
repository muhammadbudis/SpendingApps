// Local product preview. No cloud credentials, personal backups or repository metadata.
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const types = {
  html: 'text/html',
  css: 'text/css',
  js: 'text/javascript',
  webmanifest: 'application/manifest+json',
  json: 'application/json',
  jpg: 'image/jpeg',
  svg: 'image/svg+xml',
  png: 'image/png',
  woff2: 'font/woff2',
  mp4: 'video/mp4',
  vtt: 'text/vtt; charset=utf-8',
};
const files = new Set([
  'landing.html',
  'paket.html',
  'index.html',
  'privasi.html',
  'syarat.html',
  'version.json',
  'sw.js',
  'manifest.webmanifest',
  'data/gold.json',
]);
for (const dir of ['js', 'assets', 'css']) {
  for (const file of fs.readdirSync(path.join(root, dir), { recursive: true })) {
    if (/\.(?:js|css|png|jpg|svg|woff2|mp4|vtt)$/.test(file)) files.add(dir + '/' + file.replaceAll('\\', '/'));
  }
}
function preview(req, res, mode) {
    const file = req.url.split('?')[0].slice(1) || 'landing.html';
    if (!files.has(file) || !['GET', 'HEAD'].includes(req.method)) {
      res.writeHead(404);
      return res.end();
    }
    res.setHeader('Content-Type', types[path.extname(file).slice(1)]);
    res.setHeader('Cache-Control', 'no-cache');
    if (file === 'js/config/firebase-config.js')
      return res.end('export const firebaseConfig=null,vapidKey=""');
    const src = path.join(root, file);
    if (mode === 'capture-local' && file === 'index.html') {
      const host=String(req.headers.host||'');
      if(!/^127\.0\.0\.1:[0-9]{1,5}$/.test(host)){res.writeHead(403);return res.end();}
      res.setHeader('Cache-Control','no-store');
      res.setHeader('Content-Security-Policy',"worker-src 'none'");
      return res.end(fs.readFileSync(src,'utf8').replace('<head>','<head><meta name="ragad-capture-test" content="http://'+host+'">'));
    }
    if (mode === 'sumopod-local' && file === 'index.html') {
      res.setHeader('Cache-Control','no-store');
      res.setHeader('Content-Security-Policy',"worker-src 'none'");
      return res.end(fs.readFileSync(src,'utf8').replace('name="ragad-billing" content="off"', 'name="ragad-billing" content="sumopod-local"'));
    }
    const size = fs.statSync(src).size;
    const range = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range || '');
    const start = range ? Number(range[1]) : 0,
      end = range && range[2] ? Math.min(size - 1, Number(range[2])) : size - 1;
    if (start > end) {
      res.writeHead(416);
      return res.end();
    }
    if (range) {
      res.statusCode = 206;
      res.setHeader('Content-Range', `bytes ${start}-${end}/${size}`);
    }
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Content-Length', end - start + 1);
    if (req.method === 'HEAD') return res.end();
    fs.createReadStream(src, { start, end }).pipe(res);
}
module.exports = { preview };
if (require.main === module) http.createServer(preview).listen(4173, '127.0.0.1');

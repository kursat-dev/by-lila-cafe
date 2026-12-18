/* Yerel geliştirme / kendi sunucunuzda çalıştırma: node server.mjs
   Aynı API çekirdeğini dosya sistemi üzerinde çalıştırır (veriler ./data içinde). */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { handle } from './lib/api.mjs';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC = path.join(ROOT, 'public');
const DATA = process.env.DATA_DIR || path.join(ROOT, 'data');
const IMG = path.join(DATA, 'img');
const PORT = process.env.PORT || 3000;
fs.mkdirSync(IMG, { recursive: true });

const file = key => path.join(DATA, key.replace(/[^a-z0-9-]/gi, '_') + '.json');
const store = {
  get: async key => { try { return JSON.parse(fs.readFileSync(file(key), 'utf8')); } catch { return null; } },
  set: async (key, obj) => { const f = file(key); fs.writeFileSync(f + '.tmp', JSON.stringify(obj, null, 1)); fs.renameSync(f + '.tmp', f); },
  putImage: async (name, buf) => fs.writeFileSync(path.join(IMG, name), buf),
  getImage: async name => { try { return fs.readFileSync(path.join(IMG, name)); } catch { return null; } },
  delImage: async name => fs.promises.unlink(path.join(IMG, name)),
};

const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.ico': 'image/x-icon' };
function serveStatic(res, p) {
  if (p === '/') p = '/index.html'; else if (p === '/admin' || p === '/admin/') p = '/admin/index.html';
  const f = path.normalize(path.join(PUBLIC, p));
  if (!f.startsWith(PUBLIC + path.sep)) { res.writeHead(403).end(); return; }
  fs.stat(f, (err, st) => {
    if (err || !st.isFile()) { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }).end('Bulunamadı'); return; }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(f).toLowerCase()] || 'application/octet-stream', 'Content-Length': st.size, 'Cache-Control': p.startsWith('/uploads/') ? 'public, max-age=604800' : 'no-cache', 'X-Content-Type-Options': 'nosniff' });
    fs.createReadStream(f).pipe(res);
  });
}

http.createServer(async (req, res) => {
  let p; try { p = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch { res.writeHead(400).end(); return; }
  if (!p.startsWith('/api/') && !p.startsWith('/img/')) {
    if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405).end(); return; }
    return serveStatic(res, p);
  }
  const out = await handle({
    method: req.method, path: p, headers: req.headers,
    ip: (req.headers['x-forwarded-for'] || '').split(',')[0].trim() || req.socket.remoteAddress,
    secure: req.headers['x-forwarded-proto'] === 'https',
    readJson: max => new Promise((resolve, reject) => {
      let size = 0; const chunks = [];
      req.on('data', c => { size += c.length; if (size > max) { reject(Object.assign(new Error('too large'), { tooLarge: true })); req.destroy(); } else chunks.push(c); });
      req.on('end', () => { try { resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {}); } catch (e) { reject(e); } });
      req.on('error', reject);
    }),
  }, store);
  res.writeHead(out.status, out.headers); res.end(out.body);
}).listen(PORT, () => console.log(`by Lila Cafe → http://localhost:${PORT}  (panel: /admin)`));

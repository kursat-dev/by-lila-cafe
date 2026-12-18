/* Vercel işlevi: /api/* ve /img/* istekleri vercel.json içindeki yönlendirmeyle buraya gelir. */
import { handle } from '../lib/api.mjs';
import { store } from '../lib/store-vercel.mjs';

function routeOf(req) {
  const url = new URL(req.url, 'http://x');
  const q = url.searchParams.get('route');
  if (q) return q;
  return url.pathname === '/api/index' ? '/' : url.pathname;
}

export default async function handler(req, res) {
  let path;
  try { path = decodeURIComponent(routeOf(req)); } catch { res.statusCode = 400; return res.end(); }
  const out = await handle({
    method: req.method,
    path,
    headers: req.headers,
    ip: String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || req.headers['x-real-ip'] || '',
    secure: req.headers['x-forwarded-proto'] !== 'http',
    readJson: async () => {
      const b = req.body; // Vercel JSON gövdeyi kendisi ayrıştırır; bozuksa erişimde hata fırlatır
      if (b && typeof b === 'object' && !Buffer.isBuffer(b)) return b;
      const text = Buffer.isBuffer(b) ? b.toString('utf8') : typeof b === 'string' ? b : '';
      return text ? JSON.parse(text) : {};
    },
  }, store);
  res.statusCode = out.status;
  for (const [k, v] of Object.entries(out.headers)) res.setHeader(k, v);
  res.end(out.body);
}

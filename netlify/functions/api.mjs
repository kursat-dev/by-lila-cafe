/* Netlify işlevi: /api/* ve /img/* isteklerini karşılar; veriler Netlify Blobs'ta tutulur. */
import { getStore } from '@netlify/blobs';
import { handle } from '../../lib/api.mjs';

export const config = { path: ['/api/*', '/img/*'] };

export default async (request, context) => {
  const data = getStore({ name: 'bylila-data', consistency: 'strong' });
  const images = getStore({ name: 'bylila-images', consistency: 'strong' });
  const store = {
    get: key => data.get(key, { type: 'json' }),
    set: (key, obj) => data.setJSON(key, obj),
    putImage: (name, buf) => images.set(name, new Blob([buf])),
    getImage: async name => { const ab = await images.get(name, { type: 'arrayBuffer' }); return ab ? Buffer.from(ab) : null; },
    delImage: name => images.delete(name),
  };
  const url = new URL(request.url);
  const res = await handle({
    method: request.method,
    path: decodeURIComponent(url.pathname),
    headers: Object.fromEntries(request.headers),
    ip: context.ip,
    secure: url.protocol === 'https:',
    readJson: async max => {
      const text = await request.text();
      if (text.length > max) throw Object.assign(new Error('too large'), { tooLarge: true });
      return text ? JSON.parse(text) : {};
    },
  }, store);
  return new Response(res.body, { status: res.status, headers: res.headers });
};

/* Vercel Blob üzerinde depolama. Blob deposu "Private" erişimle oluşturulmalıdır
   (parola özeti de burada tutulur). Kimlik bilgisi BLOB_READ_WRITE_TOKEN ortam
   değişkeninden okunur; depo projeye bağlanınca Vercel bunu kendisi ekler. */
import { get, put, del } from '@vercel/blob';

const access = process.env.BLOB_ACCESS === 'public' ? 'public' : 'private';
const IMG_TYPES = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };

async function read(pathname, useCache) {
  const res = await get(pathname, { access, useCache });
  if (!res || res.statusCode !== 200) return null;
  return Buffer.from(await new Response(res.stream).arrayBuffer());
}

export const store = {
  // Menü/parola her zaman kaynaktan okunur: art arda yapılan kayıtlar birbirini ezmesin.
  get: async key => { const buf = await read(`data/${key}.json`, false); return buf ? JSON.parse(buf.toString('utf8')) : null; },
  set: (key, obj) => put(`data/${key}.json`, JSON.stringify(obj), { access, addRandomSuffix: false, allowOverwrite: true, contentType: 'application/json' }),
  putImage: (name, buf) => put(`img/${name}`, buf, { access, addRandomSuffix: false, contentType: IMG_TYPES[name.split('.').pop()] }),
  getImage: name => read(`img/${name}`, true),
  delImage: name => del(`img/${name}`),
};

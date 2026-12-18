/* Vercel işlevini, @vercel/blob yerine bellek içi bir taklitle uçtan uca dener:
   node --test --experimental-test-module-mocks test/ */
import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const blobs = new Map();
mock.module('@vercel/blob', { namedExports: {
  get: async (pathname, opts) => {
    assert.equal(opts.access, 'private');
    const b = blobs.get(pathname); if (!b) return null;
    return { statusCode: 200, stream: new Blob([b.body]).stream(), headers: new Headers(), blob: { pathname, contentType: b.contentType } };
  },
  put: async (pathname, body, opts) => {
    assert.equal(opts.access, 'private'); assert.equal(opts.addRandomSuffix, false);
    if (blobs.has(pathname) && !opts.allowOverwrite) throw new Error('blob already exists');
    blobs.set(pathname, { body: Buffer.from(body), contentType: opts.contentType }); return { pathname, url: 'https://x/' + pathname };
  },
  del: async pathname => { blobs.delete(pathname); },
} });
process.env.ADMIN_PASSWORD = 'test-parola-1';
const { default: handler } = await import('../api/index.js');

let cookie = '';
async function call(method, url, body) {
  const req = { method, url, headers: { 'x-forwarded-proto': 'https', 'x-forwarded-for': '1.2.3.4', ...(body ? { 'content-type': 'application/json' } : {}), ...(cookie ? { cookie } : {}) }, body };
  const out = { headers: {} };
  const res = { set statusCode(v) { out.status = v; }, setHeader: (k, v) => { out.headers[k.toLowerCase()] = v; }, end: b => { out.body = b; } };
  await handler(req, res);
  if (out.headers['set-cookie']) cookie = out.headers['set-cookie'].split(';')[0];
  out.json = () => JSON.parse(out.body);
  return out;
}
const via = route => '/api/index?route=' + encodeURIComponent(route); // vercel.json yönlendirmesinin ürettiği biçim

test('herkese açık menü başlangıç verisiyle gelir ve CDN başlığı taşır', async () => {
  const r = await call('GET', via('/api/menu'));
  assert.equal(r.status, 200); assert.equal(r.json().products.length, 200); assert.match(r.headers['cache-control'], /s-maxage=10/);
});
test('giriş yapılmadan panel verisi verilmez; yanlış parola reddedilir', async () => {
  assert.equal((await call('GET', via('/api/admin/data'))).status, 401);
  assert.equal((await call('POST', via('/api/login'), { password: 'yanlis' })).status, 401);
});
test('giriş, fiyat güncelleme, görsel yükleme ve okuma', async () => {
  const login = await call('POST', via('/api/login'), { password: 'test-parola-1' });
  assert.equal(login.status, 200); assert.match(login.headers['set-cookie'], /HttpOnly; SameSite=Strict; Path=\/; Max-Age=\d+; Secure/);
  const id = (await call('GET', via('/api/admin/data'))).json().products[0].id;
  assert.equal((await call('PUT', via('/api/admin/products/' + id), { price: '2345' })).json().price, 2345);
  const file = fs.readFileSync(new URL('../public/uploads/' + fs.readdirSync(new URL('../public/uploads/', import.meta.url))[0], import.meta.url));
  const up = await call('POST', via(`/api/admin/products/${id}/image`), { dataUrl: 'data:image/jpeg;base64,' + file.toString('base64') });
  assert.match(up.json().image, /^\/img\/[a-f0-9]{20}\.jpg$/);
  const img = await call('GET', via(up.json().image));
  assert.equal(img.status, 200); assert.equal(img.headers['content-type'], 'image/jpeg'); assert.ok(Buffer.compare(img.body, file) === 0);
  const menu = (await call('GET', via('/api/menu'))).json().products[0];
  assert.equal(menu.price, 2345); assert.equal(menu.image, up.json().image);
  // ikinci yükleme eskisini siler
  const up2 = await call('POST', via(`/api/admin/products/${id}/image`), { dataUrl: 'data:image/jpeg;base64,' + file.toString('base64') });
  assert.equal([...blobs.keys()].filter(k => k.startsWith('img/')).length, 1); assert.ok(blobs.has(up2.json().image.slice(1)));
  assert.ok(blobs.has('data/menu.json') && blobs.has('data/auth.json'));
});
test('parola değişince eski oturum geçersiz olur', async () => {
  const old = cookie;
  assert.equal((await call('POST', via('/api/admin/password'), { current: 'test-parola-1', next: 'yeni-parola-2' })).status, 200);
  const fresh = cookie; cookie = old;
  assert.equal((await call('GET', via('/api/admin/data'))).status, 401);
  cookie = fresh; assert.equal((await call('GET', via('/api/admin/data'))).status, 200);
});
test('yönlendirme parametresi olmadan da yol çözülür; geçersiz görsel adı 404', async () => {
  assert.equal((await call('GET', '/api/menu')).status, 200);
  assert.equal((await call('GET', via('/img/../data/auth.json'))).status, 404);
});

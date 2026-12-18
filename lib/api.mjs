/* by Lila Cafe — API çekirdeği. Depolama katmanından bağımsızdır:
   yerelde dosya sistemi (server.mjs), Vercel'de Blob (api/index.js + lib/store-vercel.mjs). */
import crypto from 'node:crypto';
import seed from './seed.mjs';

const SESSION_MS = 12 * 60 * 60 * 1000;
const MAX_BODY = 4 * 1024 * 1024; // Vercel işlev gövde sınırının (4,5 MB) altında

class HttpError extends Error { constructor(status, msg) { super(msg); this.status = status; } }
const bad = (status, msg) => { throw new HttpError(status, msg); };
const json = (status, body, headers = {}) => ({ status, body: JSON.stringify(body), headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...headers } });
const newId = () => crypto.randomBytes(6).toString('hex');
const str = (v, max = 300) => String(v ?? '').trim().slice(0, max);
const price = v => { const n = Math.round(Number(String(v).replace(',', '.')) * 100) / 100; return Number.isFinite(n) && n >= 0 && n < 1e7 ? n : null; };

/* ---------- parola ve oturum ---------- */
const hashPw = (pw, salt = crypto.randomBytes(16).toString('hex')) => ({ salt, hash: crypto.scryptSync(pw, salt, 64).toString('hex') });
const checkPw = (pw, rec) => { const a = crypto.scryptSync(pw, rec.salt, 64), b = Buffer.from(rec.hash, 'hex'); return a.length === b.length && crypto.timingSafeEqual(a, b); };
async function getAuth(store) {
  let auth = await store.get('auth');
  if (!auth) {
    const pw = process.env.ADMIN_PASSWORD;
    if (!pw) bad(503, 'Panel parolası tanımlı değil: ADMIN_PASSWORD ortam değişkenini ayarlayın.');
    auth = { ...hashPw(pw), secret: crypto.randomBytes(32).toString('hex') };
    await store.set('auth', auth);
  }
  return auth;
}
const sign = (exp, auth) => crypto.createHmac('sha256', auth.secret + auth.hash).update(String(exp)).digest('hex');
const makeToken = auth => { const exp = Date.now() + SESSION_MS; return `${exp}.${sign(exp, auth)}`; };
function validToken(token, auth) {
  const [exp, sig] = String(token || '').split('.');
  if (!exp || !sig || !(Number(exp) > Date.now())) return false;
  const good = Buffer.from(sign(exp, auth)), got = Buffer.from(sig);
  return good.length === got.length && crypto.timingSafeEqual(good, got);
}
const cookieOf = headers => Object.fromEntries(String(headers.cookie || '').split(';').map(c => c.trim().split('=')).filter(p => p[0]));
const setCookie = (value, maxAge, secure) => `lila_sid=${value}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${maxAge}${secure ? '; Secure' : ''}`;

/* ---------- menü verisi ---------- */
async function loadDb(store) { return (await store.get('menu')) || structuredClone(seed); }
const publicMenu = db => {
  const cats = [...db.categories].sort((a, b) => a.order - b.order);
  const prods = db.products.filter(p => p.visible !== false).sort((a, b) => a.order - b.order);
  return { settings: db.settings, categories: cats.filter(c => prods.some(p => p.categoryId === c.id)), products: prods };
};

/* ---------- görsel ---------- */
function decodeImage(dataUrl) {
  const m = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(String(dataUrl || ''));
  if (!m) bad(400, 'Yalnızca JPG, PNG veya WEBP yüklenebilir');
  const buf = Buffer.from(m[2], 'base64'), sig = buf.subarray(0, 12).toString('hex');
  const ok = (m[1] === 'jpeg' && sig.startsWith('ffd8ff')) || (m[1] === 'png' && sig.startsWith('89504e47')) || (m[1] === 'webp' && sig.startsWith('52494646') && sig.slice(16) === '57454250');
  if (!ok) bad(400, 'Görsel dosyası bozuk');
  return { buf, name: crypto.randomBytes(10).toString('hex') + '.' + (m[1] === 'jpeg' ? 'jpg' : m[1]) };
}
const IMG_TYPES = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };
const IMG_NAME = /^[a-f0-9]{20}\.(jpg|png|webp)$/;
// Yalnızca panelden yüklenenler (/img/…) silinir; depodaki başlangıç görselleri (/uploads/…) dosya olarak kalır.
const dropImage = (store, url) => (url && url.startsWith('/img/') && IMG_NAME.test(url.slice(5)) ? store.delImage(url.slice(5)).catch(() => {}) : null);

/* ---------- istek işleyici ----------
   req: { method, path, headers (küçük harf anahtarlar), ip, secure, readJson() }
   store: { get(key), set(key, obj), putImage(name, buf), getImage(name), delImage(name) }
   dönen: { status, body (string|Buffer), headers } */
export async function handle(req, store) {
  try { return await route(req, store); }
  catch (e) {
    if (e instanceof HttpError) return json(e.status, { error: e.message });
    console.error(e);
    return json(500, { error: 'Sunucu hatası' });
  }
}

async function route(req, store) {
  const p = req.path, M = req.method;

  if (p.startsWith('/img/')) {
    const name = p.slice(5);
    if (M !== 'GET' || !IMG_NAME.test(name)) bad(404, 'Bulunamadı');
    const buf = await store.getImage(name);
    if (!buf) bad(404, 'Bulunamadı');
    return { status: 200, body: buf, headers: { 'Content-Type': IMG_TYPES[name.split('.')[1]], 'Cache-Control': 'public, max-age=31536000, s-maxage=31536000, immutable', 'X-Content-Type-Options': 'nosniff' } };
  }

  // Ziyaretçi isteği kısa süre CDN'de tutulur; panel değişiklikleri siteye birkaç saniye içinde yansır.
  if (p === '/api/menu' && M === 'GET') return json(200, publicMenu(await loadDb(store)), { 'Cache-Control': 'public, max-age=0, s-maxage=10, stale-while-revalidate=30' });

  const auth = await getAuth(store);
  const authed = validToken(cookieOf(req.headers).lila_sid, auth);
  const body = async () => {
    if (!String(req.headers['content-type'] || '').includes('application/json')) bad(415, 'Geçersiz istek');
    try { return (await req.readJson(MAX_BODY)) || {}; } catch (e) { bad(e.tooLarge ? 413 : 400, e.tooLarge ? 'Dosya çok büyük' : 'Geçersiz istek'); }
  };

  if (p === '/api/session' && M === 'GET') return json(200, { authed });
  if (p === '/api/login' && M === 'POST') {
    const key = 'attempts-' + crypto.createHash('sha256').update(String(req.ip || 'x')).digest('hex').slice(0, 24);
    const a = (await store.get(key)) || { n: 0, until: 0 };
    if (a.until > Date.now()) bad(429, 'Çok fazla deneme. Birkaç dakika sonra tekrar deneyin.');
    const { password } = await body();
    if (!checkPw(String(password || ''), auth)) {
      a.n++; if (a.n >= 5) { a.until = Date.now() + 5 * 60 * 1000; a.n = 0; }
      await store.set(key, a);
      bad(401, 'Parola hatalı');
    }
    if (a.n || a.until) await store.set(key, { n: 0, until: 0 });
    return json(200, { ok: true }, { 'Set-Cookie': setCookie(makeToken(auth), SESSION_MS / 1000, req.secure) });
  }
  if (p === '/api/logout' && M === 'POST') return json(200, { ok: true }, { 'Set-Cookie': setCookie('', 0, req.secure) });

  if (!p.startsWith('/api/admin/')) bad(404, 'Bulunamadı');
  if (!authed) bad(401, 'Oturum açmanız gerekiyor');

  const seg = p.split('/').slice(3);
  const db = await loadDb(store);
  const save = () => store.set('menu', db);
  if (seg[0] === 'data' && M === 'GET') return json(200, db);
  const b = await body();

  /* ayarlar */
  if (seg[0] === 'settings' && M === 'PUT') {
    for (const k of ['tagline', 'about', 'announcement', 'address', 'phone', 'instagram', 'email', 'open', 'close', 'mapUrl']) if (k in b) db.settings[k] = str(b[k], k === 'about' ? 1500 : 300);
    await save(); return json(200, db.settings);
  }
  if (seg[0] === 'password' && M === 'POST') {
    if (!checkPw(String(b.current || ''), auth)) bad(400, 'Mevcut parola hatalı');
    if (String(b.next || '').length < 8) bad(400, 'Yeni parola en az 8 karakter olmalı');
    const next = { ...hashPw(String(b.next)), secret: auth.secret };
    await store.set('auth', next); // diğer cihazlardaki oturumlar geçersiz olur
    return json(200, { ok: true }, { 'Set-Cookie': setCookie(makeToken(next), SESSION_MS / 1000, req.secure) });
  }

  /* kategoriler */
  if (seg[0] === 'categories') {
    if (M === 'POST' && !seg[1]) {
      const name = str(b.name, 60); if (!name) bad(400, 'Kategori adı gerekli');
      const c = { id: newId(), name, group: str(b.group, 40), order: db.categories.length };
      db.categories.push(c); await save(); return json(200, c);
    }
    if (M === 'POST' && seg[1] === 'reorder') {
      (Array.isArray(b.ids) ? b.ids : []).forEach((id, i) => { const c = db.categories.find(x => x.id === id); if (c) c.order = i; });
      await save(); return json(200, { ok: true });
    }
    const c = db.categories.find(x => x.id === seg[1]);
    if (!c) bad(404, 'Kategori bulunamadı');
    if (M === 'PUT') {
      if ('name' in b) { const name = str(b.name, 60); if (!name) bad(400, 'Kategori adı gerekli'); c.name = name; }
      if ('group' in b) c.group = str(b.group, 40);
      await save(); return json(200, c);
    }
    if (M === 'DELETE') {
      const gone = db.products.filter(x => x.categoryId === c.id);
      db.products = db.products.filter(x => x.categoryId !== c.id);
      db.categories = db.categories.filter(x => x !== c);
      await save(); await Promise.all(gone.map(x => dropImage(store, x.image)));
      return json(200, { ok: true });
    }
  }

  /* ürünler */
  if (seg[0] === 'products') {
    const apply = (prod, v) => {
      if ('name' in v) { const n = str(v.name, 100); if (!n) bad(400, 'Ürün adı gerekli'); prod.name = n; }
      if ('desc' in v) prod.desc = str(v.desc, 400);
      if ('price' in v) { const pr = price(v.price); if (pr === null) bad(400, 'Fiyat geçersiz'); prod.price = pr; }
      if ('categoryId' in v) { if (!db.categories.some(c => c.id === v.categoryId)) bad(400, 'Kategori bulunamadı'); prod.categoryId = v.categoryId; }
      if ('visible' in v) prod.visible = !!v.visible;
      if ('badge' in v) prod.badge = str(v.badge, 20);
    };
    if (M === 'POST' && !seg[1]) {
      const prod = { id: newId(), categoryId: '', name: '', desc: '', price: 0, image: '', badge: '', visible: true, order: Date.now() };
      apply(prod, b);
      if (!prod.name || !prod.categoryId) bad(400, 'Ürün adı ve kategori gerekli');
      db.products.push(prod); await save(); return json(200, prod);
    }
    if (M === 'POST' && seg[1] === 'reorder') {
      (Array.isArray(b.ids) ? b.ids : []).forEach((id, i) => { const x = db.products.find(y => y.id === id); if (x) x.order = i; });
      await save(); return json(200, { ok: true });
    }
    if (M === 'POST' && seg[1] === 'bulk-price') {
      const pct = Number(b.percent), step = [1, 5, 10].includes(Number(b.round)) ? Number(b.round) : 5;
      if (!Number.isFinite(pct) || pct <= -90 || pct > 500 || pct === 0) bad(400, 'Yüzde değeri geçersiz');
      let n = 0;
      for (const x of db.products) if (!b.categoryId || x.categoryId === b.categoryId) { x.price = Math.max(0, Math.round(x.price * (1 + pct / 100) / step) * step); n++; }
      await save(); return json(200, { updated: n, products: db.products });
    }
    const prod = db.products.find(x => x.id === seg[1]);
    if (!prod) bad(404, 'Ürün bulunamadı');
    if (seg[2] === 'image') {
      const old = prod.image;
      if (M === 'POST') { const { buf, name } = decodeImage(b.dataUrl); await store.putImage(name, buf); prod.image = '/img/' + name; await save(); await dropImage(store, old); return json(200, prod); }
      if (M === 'DELETE') { prod.image = ''; await save(); await dropImage(store, old); return json(200, prod); }
    }
    if (M === 'PUT') { apply(prod, b); await save(); return json(200, prod); }
    if (M === 'DELETE') { db.products = db.products.filter(x => x !== prod); await save(); await dropImage(store, prod.image); return json(200, { ok: true }); }
  }
  bad(404, 'Bulunamadı');
}

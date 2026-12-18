/* by Lila Cafe — yönetim paneli */
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const fmt = n => '₺' + Number(n).toLocaleString('tr-TR', { maximumFractionDigits: 2 });
  let db = { settings: {}, categories: [], products: [] };

  /* ---------- yardımcılar ---------- */
  let toastT;
  function toast(msg, bad) { const t = $('#toast'); t.textContent = msg; t.className = 'toast show' + (bad ? ' bad' : ''); clearTimeout(toastT); toastT = setTimeout(() => t.className = 'toast', 2600); }
  async function api(method, url, body) {
    const r = await fetch(url, { method, headers: body ? { 'Content-Type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined, credentials: 'same-origin' });
    const j = await r.json().catch(() => ({}));
    if (r.status === 401 && url !== '/api/login') { showLogin(); throw new Error('Oturum süresi doldu, tekrar giriş yapın'); }
    if (!r.ok) throw new Error(j.error || 'İşlem başarısız');
    return j;
  }
  const run = fn => async (...a) => { try { await fn(...a); } catch (e) { toast(e.message, true); } };
  const cats = () => [...db.categories].sort((a, b) => a.order - b.order);
  const prodsOf = id => db.products.filter(p => p.categoryId === id).sort((a, b) => a.order - b.order);
  function fillCats(sel, withAll) {
    const v = sel.value; sel.textContent = '';
    if (withAll) sel.appendChild(new Option('Tüm kategoriler', ''));
    cats().forEach(c => sel.appendChild(new Option(c.name, c.id)));
    if ([...sel.options].some(o => o.value === v)) sel.value = v;
  }

  /* ---------- giriş ---------- */
  function showLogin() { $('#app').hidden = true; $('#login').hidden = false; $('#loginPw').focus(); }
  async function showApp() { db = await api('GET', '/api/admin/data'); $('#login').hidden = true; $('#app').hidden = false; renderAll(); }
  $('#login').addEventListener('submit', async e => {
    e.preventDefault(); $('#loginErr').textContent = '';
    try { await api('POST', '/api/login', { password: $('#loginPw').value }); $('#loginPw').value = ''; await showApp(); }
    catch (err) { $('#loginErr').textContent = err.message; }
  });
  $('#logout').addEventListener('click', run(async () => { await api('POST', '/api/logout', {}); showLogin(); }));

  /* ---------- sekmeler ---------- */
  $('#views').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    [...$('#views').children].forEach(x => x.classList.toggle('on', x === b));
    ['products', 'categories', 'settings'].forEach(v => $('#v-' + v).hidden = v !== b.dataset.view);
  });

  /* ---------- görsel küçültme ---------- */
  function shrink(file, max = 1400) {
    return new Promise((res, rej) => {
      if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return rej(new Error('Yalnızca JPG, PNG veya WEBP yüklenebilir'));
      const img = new Image(), url = URL.createObjectURL(file);
      img.onload = () => {
        const k = Math.min(1, max / Math.max(img.width, img.height));
        const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
        const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url); res(c.toDataURL('image/jpeg', 0.86));
      };
      img.onerror = () => { URL.revokeObjectURL(url); rej(new Error('Görsel okunamadı')); };
      img.src = url;
    });
  }
  const replaceProd = p => { const i = db.products.findIndex(x => x.id === p.id); if (i >= 0) db.products[i] = p; else db.products.push(p); };

  /* ---------- ürün listesi ---------- */
  const quickFile = Object.assign(document.createElement('input'), { type: 'file', accept: 'image/jpeg,image/png,image/webp' });
  let quickTarget = null;
  quickFile.addEventListener('change', run(async () => {
    const f = quickFile.files[0]; quickFile.value = ''; if (!f || !quickTarget) return;
    toast('Görsel yükleniyor…');
    replaceProd(await api('POST', `/api/admin/products/${quickTarget}/image`, { dataUrl: await shrink(f) }));
    renderProducts(); toast('Görsel yüklendi');
  }));

  function productRow(p) {
    const row = el('div', 'rowi' + (p.visible === false ? ' off' : ''));
    const th = el('button', 'thumb' + (p.image ? ' has' : ''), p.image ? '' : '＋'); th.type = 'button'; th.title = 'Görsel yükle';
    if (p.image) th.style.backgroundImage = `url("${p.image}")`;
    th.addEventListener('click', () => { quickTarget = p.id; quickFile.click(); });
    const info = el('div', 'info'); info.append(el('b', '', p.name + (p.badge ? ' · ' + p.badge : '')), el('span', '', p.desc || '—'));
    const pb = el('div', 'pricebox'); const inp = el('input'); inp.type = 'number'; inp.min = 0; inp.step = '0.01'; inp.value = p.price; inp.setAttribute('aria-label', p.name + ' fiyatı');
    const savePrice = run(async () => {
      if (inp.value === '' || Number(inp.value) === p.price) { inp.value = p.price; return; }
      try { const u = await api('PUT', '/api/admin/products/' + p.id, { price: inp.value }); replaceProd(u); p.price = u.price; inp.value = u.price; inp.classList.add('saved'); setTimeout(() => inp.classList.remove('saved'), 1200); toast(`${p.name}: ${fmt(u.price)}`); }
      catch (e) { inp.value = p.price; throw e; }
    });
    inp.addEventListener('change', savePrice);
    inp.addEventListener('keydown', e => { if (e.key === 'Enter') inp.blur(); });
    pb.append(inp, el('span', '', '₺'));
    const sw = el('label', 'switch'); sw.title = 'Sitede göster'; const cb = el('input'); cb.type = 'checkbox'; cb.checked = p.visible !== false; cb.setAttribute('aria-label', p.name + ' sitede görünsün');
    cb.addEventListener('change', run(async () => { replaceProd(await api('PUT', '/api/admin/products/' + p.id, { visible: cb.checked })); row.classList.toggle('off', !cb.checked); }));
    sw.append(cb, el('i'));
    const up = el('button', 'btn icon', '↑'), down = el('button', 'btn icon', '↓'); up.title = 'Yukarı taşı'; down.title = 'Aşağı taşı';
    up.addEventListener('click', () => moveProd(p, -1)); down.addEventListener('click', () => moveProd(p, 1));
    const ed = el('button', 'btn', 'Düzenle'); ed.addEventListener('click', () => openProduct(p));
    row.append(th, info, pb, sw, up, down, ed);
    return row;
  }
  const moveProd = run(async (p, dir) => {
    const list = prodsOf(p.categoryId), i = list.indexOf(p), j = i + dir;
    if (j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j], list[i]]; list.forEach((x, k) => x.order = k);
    renderProducts();
    await api('POST', '/api/admin/products/reorder', { ids: list.map(x => x.id) });
  });
  function renderProducts() {
    const box = $('#pList'), fc = $('#fCat').value, q = $('#fSearch').value.trim().toLocaleLowerCase('tr-TR');
    box.textContent = '';
    let n = 0;
    cats().filter(c => !fc || c.id === fc).forEach(c => {
      const ps = prodsOf(c.id).filter(p => !q || p.name.toLocaleLowerCase('tr-TR').includes(q));
      if (!ps.length) return;
      box.appendChild(el('h3', 'group', `${c.name} (${ps.length})`));
      ps.forEach(p => { box.appendChild(productRow(p)); n++; });
    });
    if (!n) box.appendChild(el('p', 'empty', db.categories.length ? 'Ürün bulunamadı.' : 'Önce Kategoriler sekmesinden bir kategori ekleyin.'));
  }
  $('#fCat').addEventListener('change', renderProducts);
  $('#fSearch').addEventListener('input', renderProducts);

  /* ---------- ürün penceresi ---------- */
  const pDialog = $('#pDialog'), pForm = $('#pForm');
  let editing = null, pendingImg = null, removeImg = false;
  function preview(url) { const b = $('#pPreview'); b.style.backgroundImage = url ? `url("${url}")` : ''; b.classList.toggle('has', !!url); b.textContent = url ? '' : 'Görsel yok'; b.style.fontSize = '.75rem'; $('#pImgRemove').hidden = !url; }
  function openProduct(p) {
    if (!db.categories.length) return toast('Önce bir kategori ekleyin', true);
    editing = p; pendingImg = null; removeImg = false;
    $('#pTitle').textContent = p ? 'Ürünü Düzenle' : 'Yeni Ürün';
    fillCats(pForm.categoryId);
    pForm.name.value = p?.name || ''; pForm.desc.value = p?.desc || ''; pForm.price.value = p?.price ?? '';
    pForm.categoryId.value = p?.categoryId || $('#fCat').value || cats()[0].id;
    pForm.badge.value = p?.badge || ''; pForm.visible.checked = p ? p.visible !== false : true;
    $('#pDelete').hidden = !p; preview(p?.image || '');
    pDialog.showModal();
  }
  $('#addProduct').addEventListener('click', () => openProduct(null));
  $('#pCancel').addEventListener('click', () => pDialog.close());
  $('#pFile').addEventListener('change', run(async e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; pendingImg = await shrink(f); removeImg = false; preview(pendingImg); }));
  $('#pImgRemove').addEventListener('click', () => { pendingImg = null; removeImg = true; preview(''); });
  pForm.addEventListener('submit', run(async e => {
    e.preventDefault();
    const body = { name: pForm.name.value, desc: pForm.desc.value, price: pForm.price.value, categoryId: pForm.categoryId.value, badge: pForm.badge.value, visible: pForm.visible.checked };
    let p = editing ? await api('PUT', '/api/admin/products/' + editing.id, body) : await api('POST', '/api/admin/products', body);
    if (pendingImg) p = await api('POST', `/api/admin/products/${p.id}/image`, { dataUrl: pendingImg });
    else if (removeImg && p.image) p = await api('DELETE', `/api/admin/products/${p.id}/image`, {});
    replaceProd(p); pDialog.close(); renderProducts(); toast('Kaydedildi');
  }));
  $('#pDelete').addEventListener('click', run(async () => {
    if (!editing || !confirm(`“${editing.name}” silinsin mi?`)) return;
    await api('DELETE', '/api/admin/products/' + editing.id, {});
    db.products = db.products.filter(x => x.id !== editing.id); pDialog.close(); renderProducts(); toast('Ürün silindi');
  }));

  /* ---------- toplu fiyat ---------- */
  const bDialog = $('#bDialog'), bForm = $('#bForm');
  function bPreview() {
    const pct = Number(bForm.percent.value), n = db.products.filter(p => !bForm.categoryId.value || p.categoryId === bForm.categoryId.value).length;
    $('#bPreview').textContent = pct ? `${n} ürünün fiyatı %${Math.abs(pct)} ${pct > 0 ? 'artırılacak' : 'azaltılacak'}. Örnek: ₺100 → ${fmt(Math.round(100 * (1 + pct / 100) / bForm.round.value) * bForm.round.value)}` : `${n} ürün etkilenecek.`;
  }
  $('#bulkBtn').addEventListener('click', () => { fillCats(bForm.categoryId, true); bForm.categoryId.value = $('#fCat').value; bForm.percent.value = ''; bPreview(); bDialog.showModal(); });
  bForm.addEventListener('input', bPreview);
  $('#bCancel').addEventListener('click', () => bDialog.close());
  bForm.addEventListener('submit', run(async e => {
    e.preventDefault();
    if (!confirm($('#bPreview').textContent + '\n\nBu işlem geri alınamaz. Devam edilsin mi?')) return;
    const r = await api('POST', '/api/admin/products/bulk-price', { categoryId: bForm.categoryId.value, percent: bForm.percent.value, round: bForm.round.value });
    db.products = r.products; bDialog.close(); renderProducts(); toast(`${r.updated} ürünün fiyatı güncellendi`);
  }));

  /* ---------- kategoriler ---------- */
  function renderCategories() {
    const box = $('#cList'); box.textContent = '';
    const dl = $('#groupList'); dl.textContent = ''; [...new Set(db.categories.map(c => c.group).filter(Boolean))].forEach(g => dl.appendChild(new Option(g, g)));
    const list = cats();
    list.forEach((c, i) => {
      const row = el('div', 'rowi'), inp = el('input'); inp.value = c.name; inp.maxLength = 60; inp.setAttribute('aria-label', 'Kategori adı');
      inp.addEventListener('change', run(async () => { const u = await api('PUT', '/api/admin/categories/' + c.id, { name: inp.value }); c.name = u.name; renderAll(); toast('Kategori güncellendi'); }));
      const count = el('span', 'hint', prodsOf(c.id).length + ' ürün'); count.style.cssText = 'margin:0;flex:none';
      const up = el('button', 'btn icon', '↑'), down = el('button', 'btn icon', '↓'); up.disabled = i === 0; down.disabled = i === list.length - 1;
      const move = dir => run(async () => { [list[i], list[i + dir]] = [list[i + dir], list[i]]; list.forEach((x, k) => x.order = k); renderAll(); await api('POST', '/api/admin/categories/reorder', { ids: list.map(x => x.id) }); });
      up.addEventListener('click', move(-1)); down.addEventListener('click', move(1));
      const del = el('button', 'btn danger-ghost', 'Sil');
      del.addEventListener('click', run(async () => {
        const n = prodsOf(c.id).length;
        if (!confirm(n ? `“${c.name}” kategorisi ve içindeki ${n} ürün silinecek. Emin misiniz?` : `“${c.name}” silinsin mi?`)) return;
        await api('DELETE', '/api/admin/categories/' + c.id, {});
        db.categories = db.categories.filter(x => x.id !== c.id); db.products = db.products.filter(x => x.categoryId !== c.id); renderAll(); toast('Kategori silindi');
      }));
      const grp = el('input'); grp.value = c.group || ''; grp.maxLength = 40; grp.placeholder = 'Bölüm'; grp.setAttribute('list', 'groupList'); grp.setAttribute('aria-label', 'Bölüm'); grp.style.cssText = 'flex:0 1 170px';
      grp.addEventListener('change', run(async () => { const u = await api('PUT', '/api/admin/categories/' + c.id, { group: grp.value }); c.group = u.group; renderAll(); toast('Bölüm güncellendi'); }));
      const wrap = el('div', 'info'); wrap.appendChild(inp);
      row.append(wrap, grp, count, up, down, del); box.appendChild(row);
    });
    if (!list.length) box.appendChild(el('p', 'empty', 'Henüz kategori yok.'));
  }
  $('#addCat').addEventListener('submit', run(async e => {
    e.preventDefault(); db.categories.push(await api('POST', '/api/admin/categories', { name: $('#newCat').value, group: $('#newCatGroup').value })); $('#newCat').value = ''; renderAll(); toast('Kategori eklendi');
  }));

  /* ---------- ayarlar ---------- */
  const sForm = $('#settingsForm');
  function renderSettings() { for (const elx of sForm.elements) if (elx.name) elx.value = db.settings[elx.name] || ''; }
  sForm.addEventListener('submit', run(async e => {
    e.preventDefault(); const body = {}; for (const elx of sForm.elements) if (elx.name) body[elx.name] = elx.value;
    db.settings = await api('PUT', '/api/admin/settings', body); toast('Ayarlar kaydedildi');
  }));
  $('#pwForm').addEventListener('submit', run(async e => {
    e.preventDefault(); const f = e.target;
    await api('POST', '/api/admin/password', { current: f.current.value, next: f.next.value }); f.reset(); toast('Parola güncellendi');
  }));

  function renderAll() { fillCats($('#fCat'), true); renderProducts(); renderCategories(); renderSettings(); }

  fetch('/api/session').then(r => r.json()).then(s => s.authed ? showApp() : showLogin()).catch(showLogin);
})();

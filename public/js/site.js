/* by Lila Cafe — site */
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const body = document.body;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- açılış ---------- */
  let introEnded = false;
  const endIntro = () => {
    if (introEnded) return; introEnded = true;
    body.classList.add('intro-done'); body.classList.remove('is-intro');
    setTimeout(() => body.classList.add('is-ready'), reduced ? 0 : 350);
    setTimeout(() => body.classList.add('intro-gone'), 1400);
  };
  if (reduced || location.hash.length > 1) endIntro();
  else {
    setTimeout(endIntro, 3500);
    $('#introSkip').addEventListener('click', endIntro);
    addEventListener('keydown', endIntro, { once: true });
    $('#intro').addEventListener('click', endIntro);
  }

  /* ---------- üst menü ---------- */
  const nav = $('#nav');
  const onScroll = () => nav.classList.toggle('is-solid', scrollY > innerHeight * 0.72);
  addEventListener('scroll', onScroll, { passive: true }); onScroll();

  /* ---------- erguvan yaprakları ---------- */
  if (!reduced) {
    const petals = $('#petals');
    for (let i = 0; i < 14; i++) {
      const p = el('i', 'petal');
      p.style.left = Math.random() * 100 + '%';
      p.style.setProperty('--dx', (Math.random() * 160 - 40) + 'px');
      p.style.animationDuration = 9 + Math.random() * 10 + 's';
      p.style.animationDelay = -Math.random() * 18 + 's';
      p.style.opacity = .35 + Math.random() * .45;
      petals.appendChild(p);
    }
  }

  /* ---------- kaydırınca belirme ---------- */
  const io = new IntersectionObserver(es => es.forEach(e => {
    if (!e.isIntersecting) return;
    e.target.classList.add('in'); io.unobserve(e.target);
    if (e.target.querySelector && e.target.querySelector('iframe[data-src]')) { const f = e.target.querySelector('iframe'); f.src = f.dataset.src; f.removeAttribute('data-src'); }
  }), { rootMargin: '0px 0px -8% 0px' });
  document.querySelectorAll('.fade-up').forEach((e, i) => { e.style.transitionDelay = (i % 4) * 70 + 'ms'; io.observe(e); });

  $('#year').textContent = new Date().getFullYear();

  /* ---------- menü ---------- */
  const fmt = n => '₺' + Number(n).toLocaleString('tr-TR', { maximumFractionDigits: 2 });
  const norm = s => (s || '').toLocaleLowerCase('tr-TR').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ı/g, 'i');
  const tabs = $('#tabs'), menuBody = $('#menuBody'), search = $('#search');
  let data = { categories: [], products: [], settings: {} }, active = null;

  function itemNode(p, i) {
    const row = el('article', 'item'); row.style.setProperty('--i', Math.min(i, 14));
    if (p.image) {
      const b = el('button', 'item__img'); b.type = 'button'; b.setAttribute('aria-label', p.name + ' görselini büyüt');
      const img = el('img'); img.src = p.image; img.alt = p.name; img.loading = 'lazy';
      b.appendChild(img); b.addEventListener('click', () => openLightbox(p)); row.appendChild(b);
    }
    const main = el('div', 'item__main'), line = el('div', 'item__row'), name = el('h4', 'item__name', p.name);
    if (p.badge) name.appendChild(el('span', 'badge', p.badge));
    line.append(name, el('span', 'item__dots'), el('span', 'item__price', fmt(p.price)));
    main.appendChild(line);
    if (p.desc) main.appendChild(el('p', 'item__desc', p.desc));
    row.appendChild(main);
    return row;
  }
  function section(cat, prods, withTitle) {
    const frag = document.createDocumentFragment();
    if (withTitle) frag.appendChild(el('h3', 'cat__title', cat.name));
    const grid = el('div', 'items'); prods.forEach((p, i) => grid.appendChild(itemNode(p, i)));
    frag.appendChild(grid); return frag;
  }
  function render() {
    const q = norm(search.value.trim());
    menuBody.textContent = '';
    if (!data.categories.length) { menuBody.appendChild(el('p', 'menu__state', 'Menümüz yakında burada.')); return; }
    if (q) {
      let any = false;
      data.categories.forEach(c => {
        const ps = data.products.filter(p => p.categoryId === c.id && (norm(p.name).includes(q) || norm(p.desc).includes(q)));
        if (ps.length) { any = true; menuBody.appendChild(section(c, ps, true)); }
      });
      if (!any) menuBody.appendChild(el('p', 'menu__state', '“' + search.value.trim() + '” için sonuç bulunamadı.'));
      [...tabs.children].forEach(t => t.setAttribute('aria-selected', 'false'));
      return;
    }
    const cat = data.categories.find(c => c.id === active) || data.categories.find(c => activeGroup === null || groupOf(c) === activeGroup) || data.categories[0];
    [...tabs.children].forEach(t => t.setAttribute('aria-selected', String(t.dataset.id === cat.id)));
    menuBody.appendChild(section(cat, data.products.filter(p => p.categoryId === cat.id), true));
  }
  const groupsEl = $('#groups');
  const groupOf = c => c.group || '';
  let activeGroup = null;
  function buildGroups() {
    const names = [...new Set(data.categories.map(groupOf))];
    groupsEl.textContent = '';
    if (names.length < 2) { activeGroup = null; return; }
    if (!names.includes(activeGroup)) activeGroup = names[0];
    names.forEach(n => {
      const g = el('button', 'group', n || 'Diğer'); g.type = 'button'; g.setAttribute('role', 'tab'); g.setAttribute('aria-selected', String(n === activeGroup));
      g.addEventListener('click', () => {
        activeGroup = n; active = data.categories.find(c => groupOf(c) === n).id; search.value = '';
        buildGroups(); buildTabs(); render();
        g.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
      });
      groupsEl.appendChild(g);
    });
  }
  function buildTabs() {
    tabs.textContent = '';
    data.categories.filter(c => activeGroup === null || groupOf(c) === activeGroup).forEach(c => {
      const t = el('button', 'tab', c.name); t.type = 'button'; t.dataset.id = c.id; t.setAttribute('role', 'tab');
      t.addEventListener('click', () => {
        active = c.id; search.value = ''; render();
        t.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
        if (tabs.getBoundingClientRect().top < 70) scrollTo({ top: scrollY + menuBody.getBoundingClientRect().top - 140, behavior: 'smooth' });
      });
      tabs.appendChild(t);
    });
  }
  search.addEventListener('input', render);

  /* ---------- görsel büyütme ---------- */
  const lb = $('#lightbox');
  function openLightbox(p) {
    $('#lbImg').src = p.image; $('#lbImg').alt = p.name;
    $('#lbName').textContent = p.name; $('#lbDesc').textContent = p.desc || ''; $('#lbPrice').textContent = fmt(p.price);
    lb.hidden = false;
  }
  lb.addEventListener('click', e => { if (e.target === lb || e.target.closest('.lightbox__close')) lb.hidden = true; });
  addEventListener('keydown', e => { if (e.key === 'Escape') lb.hidden = true; });

  /* ---------- ayarlar ---------- */
  function isOpenNow(open, close) {
    const m = s => { const r = /^(\d{1,2})[:.](\d{2})$/.exec(s || ''); return r ? +r[1] * 60 + +r[2] : null; };
    const o = m(open), c = m(close); if (o == null || c == null) return null;
    const parts = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Istanbul', hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(new Date());
    const now = (+parts.find(x => x.type === 'hour').value % 24) * 60 + +parts.find(x => x.type === 'minute').value;
    return o === c ? true : o < c ? now >= o && now < c : now >= o || now < c;
  }
  function applySettings(s) {
    if (s.tagline) $('#tagline').textContent = s.tagline;
    if (s.about) $('#about').textContent = s.about;
    if (s.announcement) { const a = $('#announce'); a.textContent = s.announcement; a.hidden = false; }
    $('#vAddress').textContent = s.address || ''; $('#fAddress').textContent = s.address || '';
    $('#vHours').textContent = s.open && s.close ? `Her gün ${s.open} – ${s.close}` : '';
    const tel = (s.phone || '').replace(/[^\d+]/g, '');
    $('#vPhone').textContent = s.phone || ''; $('#vPhone').href = $('#vCall').href = tel ? 'tel:' + tel : '#';
    const ig = (s.instagram || '').replace(/^@/, '');
    if (ig) { $('#vIg').textContent = '@' + ig; $('#vIg').href = $('#navIg').href = 'https://www.instagram.com/' + encodeURIComponent(ig) + '/'; }
    const map = /^https:\/\//.test(s.mapUrl || '') ? s.mapUrl : 'https://www.google.com/maps/dir/?api=1&destination=41.021671,29.007196';
    $('#vMap').href = map;
    const st = isOpenNow(s.open, s.close), badge = $('#status');
    if (st != null) { badge.textContent = st ? 'Şu an açık' : 'Şu an kapalı'; badge.classList.toggle('is-closed', !st); }
  }

  fetch('/api/menu').then(r => r.json()).then(d => {
    data = d; applySettings(d.settings || {}); buildGroups(); buildTabs(); render();
  }).catch(() => { menuBody.textContent = ''; menuBody.appendChild(el('p', 'menu__state', 'Menü şu an yüklenemedi. Lütfen sayfayı yenileyin.')); });
})();

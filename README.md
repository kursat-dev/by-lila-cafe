# by Lila Cafe · Üsküdar — Web Sitesi ve Yönetim Paneli

Açılış animasyonlu, mobil uyumlu tek sayfalık site + fiyat/görsel yönetim paneli.
Netlify üzerinde sunucusuz çalışır; menü ve panelden yüklenen görseller **Netlify Blobs**'ta saklanır (ayrı bir veritabanı hesabı gerekmez).

## Netlify'da yayına alma

1. [app.netlify.com](https://app.netlify.com) → **Add new project → Import an existing project → GitHub** → bu depoyu seçin.
2. Derleme ayarlarına dokunmayın (`netlify.toml` hepsini tanımlar).
3. **Environment variables** bölümüne `ADMIN_PASSWORD` ekleyin (panelin ilk parolası, en az 8 karakter).
4. **Deploy**. Site `https://<ad>.netlify.app` adresinde açılır; panel `/admin` adresindedir.
5. Kendi alan adınız için: **Domain management → Add a domain**.

`ADMIN_PASSWORD` yalnızca ilk girişte okunur; sonrasında parola panelden (**Ayarlar → Parola Değiştir**) yönetilir.

## Yerelde çalıştırma

```bash
npm install
ADMIN_PASSWORD="bir-parola" npm start     # http://localhost:3000  ·  panel: /admin
```

Yerelde veriler `./data` klasörüne yazılır (`DATA_DIR` ile değiştirilebilir). Aynı `server.mjs` kalıcı diskli bir sunucuda (VPS vb.) da kullanılabilir.

## Panelde neler yapılır

- **Ürünler:** fiyatı satır içinde değiştirme (Enter ile kaydolur), görsel yükleme/kaldırma, sitede göster/gizle, sıralama, etiket (Yeni, Favori…), ekleme/silme
- **Toplu fiyat:** tüm menüye veya tek kategoriye yüzde zam/indirim, 1/5/10 ₺'ye yuvarlama
- **Kategoriler:** ekleme, yeniden adlandırma, bölüm (Yiyecekler, Tatlılar…) atama, sıralama, silme
- **Ayarlar:** duyuru şeridi, slogan, hikâye metni, adres, saatler, telefon, Instagram, yol tarifi linki, parola

## Yapı

```
public/                    Site (index.html, css/, js/) ve panel (admin/)
public/uploads/            Başlangıç ürün görselleri
lib/api.mjs                API çekirdeği (depolamadan bağımsız)
lib/seed.mjs               Başlangıç menüsü (ilk kurulumda yüklenir)
netlify/functions/api.mjs  Netlify işlevi (/api/*, /img/*) — Netlify Blobs
server.mjs                 Yerel sunucu — dosya sistemi
netlify.toml               Netlify ayarları
```

Not: Menü ilk kez panelden değiştirildiğinde Blobs'a yazılır; o andan sonra `lib/seed.mjs` kullanılmaz. Yeni depo sürümleri panelden girilen fiyatları ve görselleri etkilemez.

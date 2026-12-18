# by Lila Cafe · Üsküdar — Web Sitesi ve Yönetim Paneli

Açılış animasyonlu, mobil uyumlu tek sayfalık site + fiyat/görsel yönetim paneli.
Vercel üzerinde sunucusuz çalışır; menü ve panelden yüklenen görseller **Vercel Blob**'da saklanır (ayrı bir veritabanı hesabı gerekmez).

## Vercel'de yayına alma

1. [vercel.com/new](https://vercel.com/new) → bu GitHub deposunu **Import** edin. Framework Preset: **Other**; derleme ayarlarına dokunmayın (`vercel.json` hepsini tanımlar).
2. **Environment Variables** bölümüne `ADMIN_PASSWORD` ekleyin (panelin ilk parolası, en az 8 karakter) ve **Deploy**'a basın.
3. Proje sayfasında **Storage → Create Database → Blob** ile bir depo oluşturun. Erişim türü olarak **Private** seçin ve depoyu bu projeye bağlayın (Vercel `BLOB_READ_WRITE_TOKEN` değişkenini kendisi ekler).
4. **Deployments → Redeploy** ile yeniden yayınlayın ki işlev yeni değişkeni görsün.
5. Site `https://<ad>.vercel.app` adresinde açılır; panel `/admin` adresindedir. Kendi alan adınız için: **Settings → Domains**.

`ADMIN_PASSWORD` yalnızca ilk girişte okunur; sonrasında parola panelden (**Ayarlar → Parola Değiştir**) yönetilir.
Blob deposu bağlanmadan menü sitede görünür, ancak panel girişi ve kayıtlar çalışmaz.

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
api/index.js               Vercel işlevi (/api/*, /img/*)
lib/store-vercel.mjs       Vercel Blob depolama katmanı
server.mjs                 Yerel sunucu — dosya sistemi
vercel.json                Vercel ayarları ve yönlendirmeler
test/                      İşlev testleri (npm test)
```

Not: Menü ilk kez panelden değiştirildiğinde Blob'a yazılır; o andan sonra `lib/seed.mjs` kullanılmaz. Yeni depo sürümleri panelden girilen fiyatları ve görselleri etkilemez.

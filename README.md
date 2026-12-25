# Ludora — Pi Network sosyal klasik oyun salonu

Pişti, Tavla, Okey, Çanak Okey ve 101 Okey; botlara karşı pratik ve gerçek oyuncularla çevrimiçi.
Bilardo ikinci aşamada (motoru `src/games/bilardo` içinde hazır, ekranı yok).

> **Bu belge kod bilmeyen proje sahibi için yazıldı.** Her adımı sırayla yapın; takılırsanız destek isteyin.

---

## 1. Kısaca nasıl çalışır?

| Parça | Ne işe yarar | Nerede |
|---|---|---|
| Ön yüz (React + Vite + TypeScript) | Oyuncunun gördüğü uygulama | `src/` → Vercel'de yayında |
| Supabase veritabanı | Oyuncular, masalar, çip/elmas, sohbet, şikâyet… | `supabase/migrations/*.sql` |
| `game` sunucu fonksiyonu (Supabase Edge Function) | Tüm kurallar, hamleler, ödemeler, yönetici işlemleri sunucuda | `supabase/functions/game/` |
| Oyun kuralları | Hem tarayıcıda (pratik) hem sunucuda (çevrimiçi) aynı kod | `src/games/`, `src/server/` |

**Neden Supabase (Firebase değil)?** Ücretsiz planda gerçek bir SQL veritabanı, satır düzeyinde güvenlik (RLS), gerçek zamanlı bildirim ve sunucu fonksiyonları birlikte geliyor. Kartlar/taşlar sunucuda karıştırılıyor; rakibin eli hiçbir zaman başka oyuncunun telefonuna gönderilmiyor. PDF'deki “Firebase güvenlik kuralları” karşılığı, `supabase/migrations` içindeki RLS kurallarıdır (oyuncu hiçbir tabloya doğrudan yazamaz; bakiyeyi sadece sunucu değiştirir).

## 2. Bilgisayarda çalıştırma

1. [Node.js](https://nodejs.org) 20 veya üzerini kurun.
2. Proje klasöründe bir terminal açın: `npm install`
3. `.env.example` dosyasını kopyalayıp adını `.env` yapın ve değerleri doldurun (aşağıdaki tablo).
4. `npm run dev` → tarayıcıda gösterilen adresi açın.
5. Testler: `npm test` (oyun kuralları, ekonomi, sohbet filtresi, salonlar…).

## 3. Ortam değişkenleri

**Tarayıcı tarafı (`.env` ve Vercel → Settings → Environment Variables):**

| Değişken | Açıklama |
|---|---|
| `VITE_SUPABASE_URL` | Supabase proje adresi |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Supabase “publishable” anahtarı (gizli değildir) |
| `VITE_ONLINE_ENABLED` | `0` yaparsanız çevrimiçi mod kapanır |
| `VITE_PI_SANDBOX` | Pi sandbox (test) ağında denemek için `1` |

**Sunucu sırları (Supabase → Project Settings → Edge Functions → Secrets).** Bunları **asla** koda veya `.env`'ye yazıp GitHub'a göndermeyin:

| Sır | Açıklama |
|---|---|
| `PI_API_KEY` | Pi Developer Portal'daki “Server API Key” (ödeme ve reklam doğrulaması) |
| `ADMIN_PI_USERNAMES` | Yönetici panelini açabilecek Pi kullanıcı adı(ları), virgülle |
| `ANTHROPIC_API_KEY` | Yapay zekâ asistanı, duyuru ve sohbet çevirisi için (isteğe bağlı) |
| `AI_MODEL` | İsteğe bağlı. Varsayılan `claude-opus-5-5` |
| `AI_TRANSLATE_MODEL` | İsteğe bağlı; sohbet çevirisi için ayrı model |
| `ALLOWED_ORIGINS` | İsteğe bağlı; uygulama adresleri (virgülle) |

**Yerel betikler için (`.env`, GitHub'a gitmez):** `SUPABASE_ACCESS_TOKEN` (Supabase hesap anahtarı, 30 günlük), isteğe bağlı `ANTHROPIC_API_KEY` (çeviri betiği).

## 4. Supabase kurulumu (bir kez)

1. supabase.com → New project. Bölge olarak **Frankfurt (eu-central-1)** önerilir (Türkiye ve Avrupa'ya yakın).
2. `.env` içine `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_ACCESS_TOKEN` yazın.
3. Terminalde: `node scripts/deploy-supabase.mjs` → tüm tabloları, güvenlik kurallarını ve sunucu fonksiyonunu yükler, misafir girişini açar.
   - Tek bir göçü uygulamak için: `node scripts/apply-migration.mjs supabase/migrations/0009_room_secrets.sql`
4. Kendinizi test için yönetici yapmak: önce uygulamada bir takma ad seçin, sonra `node scripts/make-admin.mjs <takma-ad>`.

**Gerçek sunucu testleri** (hepsi “TUMU GECTI” demeli):
`node scripts/e2e-online.mjs`, `e2e-bots.mjs`, `e2e-profile.mjs`, `e2e-social.mjs`, `e2e-community.mjs`, `e2e-salon.mjs` (uzun sürer).

## 5. Vercel (yayına alma)

GitHub'a her gönderimde Vercel otomatik yayına alır. Vercel → Project → Settings → Environment Variables bölümüne 3. maddedeki tarayıcı değişkenlerini girin.

## 6. Pi Developer Portal'a kayıt (adım adım)

1. Pi Browser'ı açın → adres çubuğuna `develop.pi` yazın → **Developer Portal**.
2. **Register an App** → Uygulama adı: **Ludora**. Ağ: önce **Pi Testnet** (sandbox), sonra Mainnet.
3. **App URL**: Vercel adresiniz (ör. `https://ludora-rust.vercel.app`). **Development URL**: `http://localhost:5173` (sandbox için).
4. **Yasal bağlantılar** (herkese açık sayfalar):
   - Gizlilik Politikası: `https://<adresiniz>/#/legal/privacy`
   - Kullanım Şartları: `https://<adresiniz>/#/legal/terms`
   - (Ayrıca: `#/legal/kvkk`, `#/legal/community`, `#/legal/deletion`)
5. **API Key** bölümünden “Server API Key”i kopyalayın → Supabase Secrets'e `PI_API_KEY` olarak ekleyin.
6. Supabase Secrets'e `ADMIN_PI_USERNAMES=<sizin Pi kullanıcı adınız>` ekleyin.
7. Sunucu fonksiyonunu yeniden yükleyin: `node scripts/deploy-supabase.mjs`.
8. Uygulamada **Yönetici paneli → Ayarlar → Özellik anahtarları**: `piLogin: true`, `piPayments: true` yapın. (Reklam ağına kabul edilince `ads: true`.)
9. Pi Browser'da uygulamayı açın, **Pi ile giriş yap** → küçük bir elmas paketi ile test ödemesi yapın (sandbox'ta test Pi'si kullanılır).
10. Her şey yolundaysa Portal'da **Mainnet**'e geçiş için başvurun.

**Yaş doğrulaması hakkında:** Pi SDK ve Pi API, kullanıcının yaşı veya KYC durumu hakkında bilgi **vermiyor** (resmi belgelerde yalnızca `uid`, `username` ve izin bilgileri var). Bu yüzden uydurma bir yaş kontrolü yazılmadı; giriş yalnızca Pi hesabıyla yapılır, doğum tarihi sorulmaz. 18 yaş altı şikâyetleri delile dayalı olarak yönetici panelinden incelenir; delillenirse hesap kapatılır ve kullanıcıya “18 yaşından küçük olduğunuz için…” mesajı gösterilir.

## 7. Yönetici paneli

Ana sayfada **Yönetim** düğmesi (yalnızca yönetici hesapta görünür):
- **Özet**: günlük/haftalık/aylık aktif oyuncu, Pi geliri, reklamlar, çip ekonomisi, kalma oranı…
- **Şikâyetler**: acil olanlar en üstte; delil mesajları; sustur / askıya al / yaş nedeniyle kapat / Pi'ye ilet; delil paketini indir.
- **Oyuncular**, **Destek** (cevap oyuncunun mesaj kutusuna gider), **Geçmiş**.
- **Ayarlar**: elmas paketi fiyatları, VIP, hediye/kozmetik fiyatları, reklam ödülü, kasa payı, salon sınırları, ödül miktarları, para modeli (a/b/c — varsayılan b), özellik anahtarları. Her değişiklik geçmişe yazılır ve **Geri al** ile geri alınabilir.
- **Duyuru**: metni Türkçe yazın → yapay zekâ oyuncuların dillerine çevirir → önizleme → **Tüm kullanıcılara gönder** onayı.
- **Yapay zekâ**: Türkçe soru sorun (“Bu hafta kaç kişi elmas aldı?”), günlük rapor alın. Fiyat önerileri **Onayla / Reddet / Düzenle** ile gelir; asistan hiçbir şeyi kendi başına değiştirmez. Asistana yalnızca anonim, toplu sayılar gönderilir.
- **Etkinlik** (yılbaşı, Pi Day vb. masa teması) ve **sponsorlu masa** (işletme adı/logosu).

**Yapay zekâ maliyeti:** Claude API kullanılır (sadece sunucuda). Varsayılan model `claude-opus-5-5` (1 milyon giriş belirteci 4 $, çıkış 20 $). Günlük rapor + birkaç soru için tahmini maliyet ayda **2–6 $** civarıdır; sohbet çevirisi kullanıldıkça artar (her çeviri çok kısa). Maliyeti düşürmek isterseniz Supabase Secrets'te `AI_MODEL` / `AI_TRANSLATE_MODEL` değerini daha ucuz bir modele (ör. `claude-haiku-5-5`) çevirebilirsiniz. Anahtar eklenmezse yapay zekâ özellikleri kapalı kalır, oyun etkilenmez.

## 8. Diller

26 dil desteklenir; dil dosyaları `src/locales/<kod>.json`. Yeni dil eklemek: dosyayı ekleyin ve `src/i18n.ts` içindeki `LANGS` listesine yazın.
Türkçe ve İngilizce tam; diğer 24 dilde menüler, ana ekran, ayarlar, yaş mesajı ve temel düğmeler elle çevrildi, eksik metinler İngilizce görünür. Hepsini tamamlamak için `.env`'ye `ANTHROPIC_API_KEY` ekleyip şunu çalıştırın:
`node scripts/translate-locales.mjs` (yalnızca eksik metinleri çevirir, elle yazılanlara dokunmaz). Arapça, Farsça ve Urduca'da arayüz sağdan sola döner.

## 9. Yasal metinler

`src/legal/content.ts` — Gizlilik Politikası, Kullanım Şartları, KVKK Aydınlatma Metni, Topluluk Kuralları, Hesap ve Veri Silme. Türkçe ve İngilizce.

> ⚠️ **Yayına almadan önce bu metinleri bir hukukçuya kontrol ettirin.** Köşeli parantezli alanları (`[Proje sahibinin adı/unvanı]`, `[adres]`, `[e-posta adresi]`, `[bölge]`) doldurun.

**Yasal bildirim yükümlülüğü:** Reşit olmayanların istismarı şüphesi gibi ağır durumlarda, ilgili ülkenin mevzuatına göre yetkili makamlara bildirim yükümlülüğü doğabilir (Türkiye'de Cumhuriyet Başsavcılığı / ihbar hattı; AB'de ulusal mevzuat). Yönetici panelindeki **Delil paketini indir** düğmesi tarih, saat, kullanıcı kimlikleri ve mesajları içeren dosyayı verir. Paylaşım KVKK/GDPR'a uygun yapılmalıdır.

## 10. Yedekleme ve geri yükleme

- **Otomatik:** Özel `ludora-yedek` deposu her gün (Türkiye saatiyle 04:23 civarı) veritabanını yedekler, boş bir veritabanına yükleyerek dener, şifreler ve 30 gün saklar. Kurulum, indirme ve geri yükleme adımları o deponun README dosyasındadır. Profil fotoğraflarının dosyaları bu yedeğe girmez.
- Elle yedek almak isterseniz:
- **Yedek alma:** Supabase → Project Settings → Database → **Connection string (URI)** kopyalayın, sonra bilgisayarda:
  `npx supabase@latest db dump --db-url "<bağlantı adresi>" -f yedek-$(date +%F).sql`
  ve veriler için: `npx supabase@latest db dump --db-url "<bağlantı adresi>" --data-only -f veri-$(date +%F).sql`
- **Geri yükleme:** Yeni/boş bir Supabase projesinde SQL Editor'e önce `yedek-*.sql`, sonra `veri-*.sql` içeriğini yapıştırıp çalıştırın; ardından `node scripts/deploy-supabase.mjs` ile sunucu fonksiyonunu yükleyin.
- Yedek dosyalarını GitHub'a koymayın (kişisel veri içerir); şifreli bir bulut klasöründe saklayın.

## 11. Kumar riskine karşı esnek model

Yönetici paneli → Ayarlar → Ekonomi → `model`:
- **b (varsayılan, yayına çıkacak model):** iki ayrı para birimi. Elmas yalnızca Pi ile alınır, sadece kozmetik/hediye/VIP/turnuva girişinde kullanılır. Masalarda yalnızca satın alınamayan çip döner.
- **c:** masa girişleri kapanır, galibiyete sabit çip ödülü verilir (Pi incelemesi çip girişlerini sorun ederse).
- **a:** eski tek model seçeneği (b ile aynı çalışır; çip yine satılmaz).

## 12. Elle test listeleri (iki telefonla)

Hazırlık: Telefon A ve Telefon B'de uygulamayı açın, iki farklı takma ad seçin, A'dan B'yi arkadaş ekleyin.

**Pişti:** A: Pişti → Çevrimiçi → Acemi → Masa aç (2 kişi, 101). B: aynı salonda masaya katıl. Kontrol: iki tarafta da 4'er kart, ortada açık kart; sıra sende yazısı ve geri sayım; aynı kartla alma, Vale ile alma, pişti puanı; el sonu puan tablosu; oyun bitince “Kazandın +180 çip”. B oyundan çıkarsa yerine bot geçmeli.
**Tavla:** A masa açar (3 sayı), B katılır. Zar at, parlayan haneler, kırma (pul bara gider), bardan giriş, toplama, mars (2 sayı). Hamlesi olmayan oyuncunun sırası otomatik geçmeli.
**Okey:** A klasik masa açar; B katılır; 30 sn sonra 2 bot oturur. Taş çekme/atma, soldan alma, gösterge, seri/çift dizme düğmeleri, bitiş. Çanak modunda çanak miktarı ortada görünmeli.
**101 Okey:** 4 kişi (2 bot). 101 ile açma, 5 çift ile açma, işleme, yandan alınan taşı kullanma zorunluluğu, el sonu ceza tablosu.
**Sosyal:** Masada oyuncuya dokun → kart; arkadaş ekle/kabul; özel mesaj (okundu ✓✓); engelle → mesaj ve aynı masaya oturma engellenmeli; şikâyet gönder → yönetici panelinde görünmeli.
**Ödül ve ilerleme:** Ödül takvimi (günde bir kez), günlük görevler, sıralama, profilde unvan ilerleme çubuğu, rozet vitrini.
**Mağaza (Pi aktifken):** küçük paket satın al → elmas ancak ödeme tamamlanınca eklenmeli; VIP al → günlük ödül 3.000 olmalı; kozmetik al ve kullan (masa rengi değişmeli).
**İzleyici:** A oynarken B “Ustaları izle”den masayı izler; B oyun sohbetine yazamaz, izleyici sohbetine yazabilir.

## 13. Klasörler

- `src/games/` — oyun motorları ve tahtalar (pratik modu)
- `src/server/` — sunucu ve istemcinin paylaştığı kurallar (ekonomi, salonlar, unvanlar, katalog, sosyal kurallar)
- `supabase/functions/game/` — sunucu: `index.ts` (masalar), `social.ts`, `progress.ts`, `shop.ts` (Pi, hediye, VIP, reklam), `community.ts` (kulüp, turnuva), `extras.ts` (günlük çip desteği, arkadaş masaları), `push.ts` (telefona bildirim; anahtarını ilk kullanımda kendisi üretir), `admin.ts`, `ai.ts`
- `src/screens/`, `src/social/`, `src/shop/`, `src/progress/`, `src/online/`, `src/shell/` — ekranlar
- `scripts/` — kurulum, göç, test ve çeviri betikleri
- `brand/` — marka rehberi

// Yasal metinler - TASLAK. Yayina almadan once bir hukukcuya kontrol ettirin (README'ye bakin).
// Koseli parantezli alanlar ([...]) proje sahibi tarafindan doldurulmalidir.
// Turkce ve Ingilizce tam metin; diger dillerde Ingilizce metin gosterilir (cevirisi eklenebilir: LEGAL[lang]).

import { LEGAL_TITLES, type LegalPage } from './titles';

export type { LegalPage };
export interface LegalDoc {
  title: string;
  updated: string;
  sections: { h: string; p: string[] }[];
}

const UPDATED = '2026-12-02';

const tr: Record<LegalPage, LegalDoc> = {
  privacy: {
    title: LEGAL_TITLES.tr.privacy,
    updated: UPDATED,
    sections: [
      { h: 'Kapsam', p: ['Bu politika Ludora oyun salonunu (Pi Browser ve web) kullanırken hangi verilerin toplandığını, neden toplandığını, nerede ve ne kadar süre saklandığını ve haklarınızı açıklar. Ludora yalnızca 18 yaş ve üzeri kullanıcılar içindir.'] },
      {
        h: 'Topladığımız veriler',
        p: [
          'Pi Network kimliği: Pi kullanıcı adınız ve Pi kullanıcı kimliğiniz (uid). Pi, uygulamaya profil fotoğrafı, cinsiyet, doğum tarihi veya yaş bilgisi vermez.',
          'Profil bilgileri: görünen ad, takma ad, isteğe bağlı ad-soyad, seçtiğiniz avatar veya yüklediğiniz profil fotoğrafı, ülke (sizin onayladığınız), isteğe bağlı doğum günü (yalnızca gün ve ay).',
          'Cihaz bilgileri: dil ayarı ve saat dilimi (günlük ödüllerin yerel gününüze göre verilmesi için). IP adresiniz veya GPS konumunuz ülke tespiti için kullanılmaz.',
          'Telefon bildirimleri (isteğe bağlı): bildirimi açarsanız tarayıcınızın verdiği bildirim adresi saklanır ve yalnızca oyun bildirimi göndermek için kullanılır. Ayarlar’dan kapatınca silinir.',
          'Oyun verileri: oynanan oyunlar, sonuçlar, seviye, unvanlar, rozetler, çip ve elmas hareketleri, fair play puanı.',
          'İletişim: masa, lobi ve kulüp sohbeti mesajları, arkadaşlar arası özel mesajlar, şikâyetler ve destek talepleri.',
          'Satın alma kayıtları: Pi ödeme kimliği, paket, tutar ve işlem kimliği (txid). Pi cüzdan anahtarlarınıza veya parolanıza hiçbir zaman erişmeyiz.',
          'Reklam kayıtları: izlediğiniz ödüllü reklam sayısı (günlük sınır için).',
        ],
      },
      {
        h: 'Kullanım amaçları',
        p: ['Hesabınızı oluşturmak ve oyunları oynatmak; hile önleme ve oyun kurallarının sunucuda uygulanması; ödül, sıralama ve unvanların hesaplanması; sohbet güvenliği (küfür filtresi, şikâyet ve engelleme); ödemelerin doğrulanması; destek taleplerinin yanıtlanması; anonim ve toplu istatistiklerle oyunun geliştirilmesi.'],
      },
      {
        h: 'Yapay zekâ',
        p: ['Yönetici panelindeki analiz asistanına yalnızca anonim, toplu sayılar gönderilir; ad-soyad, fotoğraf ve sohbet içerikleri gönderilmez. Sohbette “Çevir” düğmesine bastığınızda yalnızca o mesajın metni (yazanın kimliği olmadan) çeviri için işlenir.'],
      },
      { h: 'Saklama yeri ve süresi', p: ['Veriler Supabase altyapısında (AB, Frankfurt - Almanya) şifreli bağlantıyla saklanır. Günlük yedekler şifrelenmiş olarak GitHub altyapısında (yurt dışında bulunabilir) en fazla 30 gün tutulur. Masa sohbetleri 2 gün, biten çevrimiçi maçların hamle kayıtları (maç tekrarı) 7 gün, olay kayıtları en fazla 400 gün saklanır. Şikâyet delilleri ve satın alma kayıtları yasal yükümlülükler gereği daha uzun (en fazla 10 yıl) saklanabilir. Hesabınızı silmeniz hâlinde Hesap ve Veri Silme metnindeki süreler uygulanır.'] },
      { h: 'Paylaşım', p: ['Verileriniz satılmaz. Yalnızca hizmeti sunmak için gerekli altyapı sağlayıcılarıyla (barındırma, veritabanı, Pi Network ödeme ve reklam API’si, yapay zekâ sağlayıcısı - yalnızca yukarıda belirtilen sınırlı veri) paylaşılır.'] },
      { h: 'Yetkili makamlarla paylaşım', p: ['Cinsel istismar, reşit olmayanlara yönelik suç, tehdit, şantaj gibi ciddi suç şüphesinde; ilgili deliller (tarih, saat, kullanıcı kimlikleri, mesajlar) ilgili ülkenin yasalarına (Türkiye için KVKK, AB için GDPR) uygun olarak yetkili makamlarla paylaşılabilir.'] },
      { h: 'Haklarınız', p: ['Verilerinize erişme, düzeltme, silme, işlemeye itiraz ve taşınabilirlik haklarına sahipsiniz. Talepler için uygulama içindeki Yardım > Destek Talebi formunu veya seyirevihasan@gmail.com adresini kullanabilirsiniz. Türkiye’deki kullanıcılar için KVKK Aydınlatma Metni ayrıca geçerlidir.'] },
      { h: 'İletişim', p: ['Veri sorumlusu: H&A Sanal Ofis, Aktarhüssam Mah. 1. Ilgarlar Sok. No: 10/A Osmangazi / Bursa, seyirevihasan@gmail.com.'] },
    ],
  },
  terms: {
    title: LEGAL_TITLES.tr.terms,
    updated: UPDATED,
    sections: [
      { h: 'Kabul ve yaş sınırı', p: ['Ludora’yı kullanarak bu şartları kabul edersiniz. Uygulama yalnızca 18 yaş ve üzeri kullanıcılar içindir. Giriş Pi Network hesabı ile yapılır; yaş doğrulaması Pi Network’ün kendi süreçlerine bağlıdır. 18 yaşından küçük olduğu somut delille anlaşılan hesaplar kapatılır.'] },
      { h: 'Kumar yoktur', p: ['Ludora bir eğlence platformudur. Hiçbir oyunda gerçek para, Pi veya kripto para kazanılmaz veya kaybedilmez.'] },
      {
        h: 'Çip ve elmas',
        p: [
          'Çip: yalnızca oyun içi eğlence birimidir. Satın alınamaz; giriş ödülü, günlük ödül, ödüllü reklam, unvan ve sezon ödülleriyle kazanılır. Çip Pi’ye, başka bir kripto paraya veya gerçek paraya çevrilemez ve oyuncular arasında transfer edilemez.',
          'Elmas: yalnızca Pi ile satın alınır; hediye, tepki, kozmetik ürün, VIP üyelik ve turnuva girişinde kullanılır. Masalarda giriş veya bahis olarak kullanılamaz, kazanılamaz, kaybedilemez. Elmas çipe, Pi’ye veya paraya çevrilemez, transfer edilemez. Gönderilen hediyelerde alıcıya elmas veya çip geçmez.',
          'Çip ve elmasın gerçek bir parasal değeri yoktur. Hesap kapatıldığında iade edilmez.',
        ],
      },
      { h: 'Satın alma ve iade', p: ['Elmas paketleri Pi Network ödeme altyapısıyla alınır; elmas ancak ödeme Pi ağında tamamlandıktan sonra hesabınıza eklenir. Teknik bir hata nedeniyle tamamlanmış bir ödemenin elması hesabınıza geçmediyse destek talebiyle bildirin; doğrulanan durumlarda elmas eklenir. Harcanmış elmas iade edilmez. Yasal tüketici haklarınız saklıdır.'] },
      { h: 'Sezon Kartı ve turnuvalar', p: ['Sezon Kartı aylık bir ilerleme sistemidir. Ücretsiz yol herkese açıktır; Altın yol elmasla açılır ve yalnızca o sezon için geçerlidir. Sezon Kartı ve turnuva ödülleri yalnızca oyun içi çip, elmas ve kozmetik eşyalardan oluşur; gerçek para, Pi veya kripto para olarak ödenmez, bunlara çevrilemez ve başka hesaba devredilemez.', 'Turnuvalara katılım ücretsizdir ya da yalnızca oyun içi çip ile yapılır; Pi ile katılım ücreti alınmaz ve Pi ödülü verilmez. Sezon sonunda alınmamış ödüller düşer; harcanan elmas iade edilmez. Hile veya kural ihlaliyle kazanılan ödüller geri alınabilir.'] },
      { h: 'Oyun kuralları ve adil oyun', p: ['Oyun kuralları her oyunun “Nasıl oynanır?” sayfasında yazılıdır ve sunucuda uygulanır. Bot oyuncular her zaman “Bot” etiketiyle gösterilir. Oyundan kaçmak fair play puanınızı düşürür.'] },
      { h: 'Yasak davranışlar', p: ['Hile, hata istismarı, otomasyon/bot yazılımı, birden çok hesapla avantaj sağlama, galibiyet şişirme (kasıtlı kaybettirme), taciz, nefret söylemi, dolandırıcılık ve Topluluk Kuralları’na aykırı her davranış yasaktır.'] },
      { h: 'Yaptırımlar ve hesap askıya alma', p: ['İhlal durumunda uyarı, sohbet susturma, geçici askıya alma veya hesabın kalıcı kapatılması uygulanabilir; hileyle kazanılan çip, unvan ve sıralama geri alınabilir. Tek bir şikâyet otomatik işlem başlatmaz; kararlar somut delille verilir. Hesabı kapatılan kullanıcı destek formundan itiraz edebilir.'] },
      { h: 'Değişiklikler', p: ['Bu şartlar güncellenebilir; önemli değişiklikler uygulama içi resmi duyuruyla bildirilir.'] },
    ],
  },
  kvkk: {
    title: LEGAL_TITLES.tr.kvkk,
    updated: UPDATED,
    sections: [
      { h: 'Veri sorumlusu', p: ['6698 sayılı Kişisel Verilerin Korunması Kanunu (KVKK) uyarınca veri sorumlusu: H&A Sanal Ofis, Aktarhüssam Mah. 1. Ilgarlar Sok. No: 10/A Osmangazi / Bursa, seyirevihasan@gmail.com.'] },
      { h: 'İşlenen kişisel veriler', p: ['Kimlik (Pi kullanıcı adı, Pi kimliği, görünen ad, isteğe bağlı ad-soyad), görsel (profil fotoğrafı), iletişim (sohbet ve özel mesajlar, destek talepleri), işlem güvenliği (oturum kayıtları), müşteri işlem (oyun, çip/elmas hareketleri, satın alma kayıtları), ülke, dil, saat dilimi, isteğe bağlı doğum günü (gün/ay).'] },
      { h: 'İşleme amaçları', p: ['Üyelik ve oyun hizmetinin sunulması, sözleşmenin ifası, ödeme işlemlerinin doğrulanması, bilgi güvenliği ve hile önleme, şikâyet ve destek süreçlerinin yürütülmesi, yasal yükümlülüklerin yerine getirilmesi, anonim istatistiklerle hizmetin geliştirilmesi.'] },
      { h: 'Hukuki sebepler', p: ['KVKK m.5/2-c (sözleşmenin kurulması ve ifası), m.5/2-ç (hukuki yükümlülük), m.5/2-f (meşru menfaat: güvenlik ve hile önleme), m.5/2-e (hakkın tesisi ve korunması); isteğe bağlı veriler (ad-soyad, fotoğraf, doğum günü) için açık rıza.'] },
      { h: 'Aktarım', p: ['Veriler; barındırma ve veritabanı hizmet sağlayıcılarına (yurt dışında bulunabilir), Pi Network ödeme/reklam altyapısına ve sınırlı olarak yapay zekâ sağlayıcısına, KVKK m.8-9 ve yürürlükteki düzenlemelere uygun şekilde aktarılabilir. Ciddi suç şüphesinde yetkili makamlarla paylaşılabilir.'] },
      { h: 'KVKK m.11 kapsamındaki haklarınız', p: ['Kişisel verilerinizin işlenip işlenmediğini öğrenme, işlenmişse bilgi talep etme, işleme amacını ve amacına uygun kullanılıp kullanılmadığını öğrenme, aktarıldığı üçüncü kişileri bilme, eksik/yanlış işlenmişse düzeltilmesini, KVKK m.7 şartlarıyla silinmesini/yok edilmesini isteme, bu işlemlerin aktarılan üçüncü kişilere bildirilmesini isteme, otomatik sistemlerle analiz sonucu aleyhinize bir sonuca itiraz etme ve kanuna aykırı işleme nedeniyle zararın giderilmesini talep etme.'] },
      { h: 'Başvuru yolu', p: ['Başvurularınızı uygulama içi Destek Talebi formu veya seyirevihasan@gmail.com üzerinden iletebilirsiniz; en geç 30 gün içinde yanıtlanır. AB’deki kullanıcılar GDPR kapsamındaki erişim, düzeltme, silme, kısıtlama, taşınabilirlik ve itiraz haklarına ve yerel denetim makamına şikâyet hakkına sahiptir.'] },
    ],
  },
  community: {
    title: LEGAL_TITLES.tr.community,
    updated: UPDATED,
    sections: [
      { h: 'Temel ilke', p: ['Ludora dünyanın her yerinden yetişkin Pi kullanıcılarının birlikte oynadığı saygılı bir salondur. Yalnızca 18 yaş ve üzeri kullanıcılar katılabilir.'] },
      { h: 'Sohbet ve mesajlar', p: ['Küfür, hakaret, aşağılama, nefret söylemi, cinsel içerik, tehdit, şantaj, dolandırıcılık, spam ve kişisel bilgi (telefon, adres) paylaşımı yasaktır. Küfür filtresi otomatik çalışır. Özel mesaj yalnızca arkadaşlar arasında mümkündür.'] },
      { h: 'Profil fotoğrafı ve adlar', p: ['Uygunsuz, cinsel, şiddet içeren, başkasına ait veya yanıltıcı fotoğraf ve adlar yasaktır. Bu tür fotoğraflar şikâyetle kaldırılır.'] },
      { h: 'Oyun davranışı', p: ['Hile, ortaklık (aynı masada anlaşmalı oynama), galibiyet şişirme ve kasıtlı oyundan kaçma yasaktır.'] },
      { h: 'Şikâyet ve yaptırım süreci', p: ['Her mesajda, profilde ve masada “Şikâyet et” düğmesi vardır. Şikâyetler gizli tutulur; karşı tarafa kimin şikâyet ettiği söylenmez. İlgili mesajlar otomatik olarak delil olarak eklenir ve değiştirilemez. Ciddi şikâyetler öncelikle incelenir. Yaptırımlar: uyarı, susturma, geçici askıya alma, kalıcı kapatma. Tek bir şikâyet otomatik işlem başlatmaz; hesap şikâyet sayısına göre otomatik kapatılmaz. Delilsiz ve tekrar tekrar şikâyet eden kullanıcının şikâyet hakkı geçici olarak kısıtlanır.'] },
      { h: 'Yaş şikâyetleri', p: ['“Bu kullanıcı 18 yaşından küçük görünüyor” şikâyetleri öncelikli incelenir. Karar yalnızca somut delille verilir (örneğin kullanıcının kendi mesajında yaşını belirtmesi). Kesin doğrulama yapılamazsa durum Pi Network’ün resmi kanalına iletilir.'] },
      { h: 'Acil durum', p: ['Kendinizi ciddi bir tehlike altında hissediyorsanız lütfen hemen bulunduğunuz ülkenin acil yardım numarasını arayın (Türkiye: 112).'] },
    ],
  },
  deletion: {
    title: LEGAL_TITLES.tr.deletion,
    updated: UPDATED,
    sections: [
      { h: 'Nasıl silinir?', p: ['Ayarlar > Hesap > “Hesabımı sil” ile silme talebi oluşturabilirsiniz. Talep 30 gün içinde işleme alınır; bu süre içinde vazgeçebilirsiniz.'] },
      { h: 'Silinen veriler', p: ['Profiliniz, görünen ad ve ad-soyad, profil fotoğrafınız, arkadaş listeniz, özel mesajlarınız, mesaj kutunuz, envanteriniz, çip ve elmas bakiyeniz, istatistik ve rozetleriniz silinir veya geri döndürülemez şekilde anonimleştirilir.'] },
      { h: 'Yasal olarak saklanması gerekenler', p: ['Satın alma ve ödeme kayıtları (vergi ve tüketici mevzuatı gereği) ile hakkınızda açılmış şikâyet delilleri, yasal süreler boyunca (en fazla 10 yıl) erişimi kısıtlı olarak saklanır ve sonra silinir.'] },
      { h: 'Süre', p: ['Silme işlemi talepten itibaren en geç 30 gün içinde tamamlanır. Yedeklerden silinme en fazla 30 gün daha sürebilir.'] },
    ],
  },
};

const en: Record<LegalPage, LegalDoc> = {
  privacy: {
    title: LEGAL_TITLES.en.privacy,
    updated: UPDATED,
    sections: [
      { h: 'Scope', p: ['This policy explains what data the Ludora game hall (Pi Browser and web) collects, why, where and for how long it is stored, and your rights. Ludora is for users aged 18 and over only.'] },
      {
        h: 'Data we collect',
        p: [
          'Pi Network identity: your Pi username and Pi user ID (uid). Pi does not give apps your photo, gender, date of birth or age.',
          'Profile: display name, nickname, optional full name, chosen avatar or uploaded profile photo, country (confirmed by you), optional birthday (day and month only).',
          'Device: language setting and time zone (so daily rewards follow your local day). Your IP address or GPS location is never used to detect your country.',
          'Phone notifications (optional): if you turn them on, the notification address issued by your browser is stored and used only to send game notifications. It is deleted when you turn them off in Settings.',
          'Game data: games played, results, level, titles, badges, chip and gem transactions, fair-play score.',
          'Communication: table, lobby and club chat messages, private messages between friends, reports and support tickets.',
          'Purchases: Pi payment ID, pack, amount and transaction ID (txid). We never access your Pi wallet keys or passphrase.',
          'Ads: number of rewarded ads you watched (for the daily limit).',
        ],
      },
      { h: 'Purposes', p: ['Creating your account and running the games; cheat prevention and server-side rule enforcement; rewards, rankings and titles; chat safety (profanity filter, reports, blocking); payment verification; support; improving the game with anonymous aggregate statistics.'] },
      { h: 'AI', p: ['The analytics assistant in the admin panel only receives anonymous aggregate numbers; names, photos and chat contents are never sent. When you tap “Translate” in chat, only that message text (without the author’s identity) is processed for translation.'] },
      { h: 'Storage and retention', p: ['Data is stored on Supabase infrastructure (EU, Frankfurt - Germany) over encrypted connections. Daily backups are encrypted and kept on GitHub infrastructure (possibly abroad) for up to 30 days. Table chat is kept for 2 days, move records of finished online matches (match replays) for 7 days and event logs for up to 400 days. Report evidence and purchase records may be kept longer (up to 10 years) for legal obligations. If you delete your account, the periods in the Account and Data Deletion page apply.'] },
      { h: 'Sharing', p: ['We never sell your data. It is shared only with providers needed to run the service (hosting, database, Pi Network payment and ad API, AI provider - limited data as described above).'] },
      { h: 'Sharing with authorities', p: ['In case of suspected serious crimes such as sexual abuse, crimes against minors, threats or blackmail, relevant evidence (date, time, user IDs, messages) may be shared with competent authorities in accordance with applicable law (e.g. KVKK in Türkiye, GDPR in the EU).'] },
      { h: 'Your rights', p: ['You have the right to access, rectify, delete, object to processing and data portability. Use Help > Support ticket in the app or seyirevihasan@gmail.com. EU users may also complain to their local supervisory authority.'] },
      { h: 'Contact', p: ['Data controller: H&A Sanal Ofis, Aktarhüssam Mah. 1. Ilgarlar Sok. No: 10/A Osmangazi / Bursa, Türkiye, seyirevihasan@gmail.com.'] },
    ],
  },
  terms: {
    title: LEGAL_TITLES.en.terms,
    updated: UPDATED,
    sections: [
      { h: 'Acceptance and age limit', p: ['By using Ludora you accept these terms. The app is for users aged 18 and over only. Sign-in is with a Pi Network account; age verification relies on Pi Network’s own processes. Accounts shown by concrete evidence to belong to minors are closed.'] },
      { h: 'No gambling', p: ['Ludora is an entertainment platform. No game can win or lose real money, Pi or any cryptocurrency.'] },
      {
        h: 'Chips and gems',
        p: [
          'Chips are an in-game entertainment unit only. They cannot be bought; they are earned via the welcome bonus, daily rewards, rewarded ads, titles and season rewards. Chips cannot be converted to Pi, any cryptocurrency or real money, and cannot be transferred between players.',
          'Gems can only be bought with Pi and are used for gifts, reactions, cosmetics, VIP membership and tournament entry. They can never be used as a table entry or stake, and cannot be won or lost. Gems cannot be converted to chips, Pi or money, or transferred. Gifts never transfer gems or chips to the recipient.',
          'Chips and gems have no real monetary value and are not refunded when an account is closed.',
        ],
      },
      { h: 'Purchases and refunds', p: ['Gem packs are bought through Pi Network payments; gems are added only after the payment is completed on the Pi network. If a completed payment’s gems did not arrive due to a technical error, contact support; verified cases are credited. Spent gems are not refunded. Your statutory consumer rights are not affected.'] },
      { h: 'Season Pass and tournaments', p: ['The Season Pass is a monthly progression system. The Free track is open to everyone; the Gold track is unlocked with gems and is valid only for that season. Season Pass and tournament rewards consist only of in-game chips, gems and cosmetic items; they are never paid out as real money, Pi or crypto, cannot be converted into them and cannot be transferred to another account.', 'Tournament entry is free or uses in-game chips only; no Pi entry fee is charged and no Pi prize is awarded. Unclaimed rewards expire at season end; spent gems are not refunded. Rewards gained through cheating or rule violations may be revoked.'] },
      { h: 'Game rules and fair play', p: ['Rules are described on each game’s “How to play” page and enforced on the server. Bots are always labelled “Bot”. Leaving games lowers your fair-play score.'] },
      { h: 'Prohibited behaviour', p: ['Cheating, exploiting bugs, automation/bot software, multi-accounting, win trading, harassment, hate speech, fraud and anything against the Community Guidelines.'] },
      { h: 'Sanctions and suspension', p: ['Violations may lead to warnings, chat mutes, temporary suspension or permanent closure; chips, titles and rankings gained by cheating may be removed. A single report never triggers automatic action; decisions require concrete evidence. Closed accounts can appeal via the support form.'] },
      { h: 'Changes', p: ['These terms may be updated; important changes are announced via official in-app announcements.'] },
    ],
  },
  kvkk: {
    title: LEGAL_TITLES.en.kvkk,
    updated: UPDATED,
    sections: [
      { h: 'Data controller', p: ['Under Turkish Law No. 6698 on the Protection of Personal Data (KVKK), the data controller is: H&A Sanal Ofis, Aktarhüssam Mah. 1. Ilgarlar Sok. No: 10/A Osmangazi / Bursa, Türkiye, seyirevihasan@gmail.com.'] },
      { h: 'Personal data processed', p: ['Identity (Pi username, Pi ID, display name, optional full name), visual (profile photo), communication (chat and private messages, support tickets), transaction security (session logs), customer transactions (games, chip/gem movements, purchases), country, language, time zone, optional birthday (day/month).'] },
      { h: 'Purposes', p: ['Providing membership and game services, performing the contract, verifying payments, information security and cheat prevention, handling reports and support, legal obligations, improving the service with anonymous statistics.'] },
      { h: 'Legal grounds', p: ['KVKK art. 5/2-c (contract), 5/2-ç (legal obligation), 5/2-f (legitimate interest: security and cheat prevention), 5/2-e (establishment and protection of rights); explicit consent for optional data (full name, photo, birthday).'] },
      { h: 'Transfers', p: ['Data may be transferred to hosting and database providers (possibly abroad), Pi Network payment/ad infrastructure and, in limited form, the AI provider, in line with KVKK art. 8-9. It may be shared with authorities in case of suspected serious crimes.'] },
      { h: 'Your rights under KVKK art. 11', p: ['To learn whether your data is processed and request information; learn the purpose and whether it is used accordingly; know third parties it is transferred to; request correction, deletion or destruction; request notification of these to third parties; object to adverse results of automated analysis; and claim compensation for unlawful processing.'] },
      { h: 'How to apply', p: ['Use the in-app support form or seyirevihasan@gmail.com; requests are answered within 30 days. EU users have GDPR rights of access, rectification, erasure, restriction, portability and objection, and may complain to their supervisory authority.'] },
    ],
  },
  community: {
    title: LEGAL_TITLES.en.community,
    updated: UPDATED,
    sections: [
      { h: 'Core principle', p: ['Ludora is a respectful hall where adult Pi users from all over the world play together. Only users aged 18+ may join.'] },
      { h: 'Chat and messages', p: ['No swearing, insults, hate speech, sexual content, threats, blackmail, fraud, spam or sharing personal information (phone, address). The profanity filter runs automatically. Private messages are only possible between friends.'] },
      { h: 'Profile photos and names', p: ['Inappropriate, sexual, violent, impersonating or misleading photos and names are not allowed and are removed after reports.'] },
      { h: 'Game behaviour', p: ['Cheating, collusion, win trading and deliberately abandoning games are prohibited.'] },
      { h: 'Reports and sanctions', p: ['There is a “Report” button on every message, profile and table. Reports are confidential; the other party is never told who reported them. Related messages are attached automatically as tamper-proof evidence. Serious reports are reviewed first. Sanctions: warning, mute, temporary suspension, permanent closure. A single report never triggers automatic action and accounts are never closed automatically based on report counts. Users who repeatedly report without evidence may have reporting temporarily restricted.'] },
      { h: 'Age reports', p: ['“This user seems to be under 18” reports are reviewed with priority. Decisions require concrete evidence (e.g. the user stating their age in their own messages). If it cannot be verified, the case is forwarded to Pi Network’s official channel.'] },
      { h: 'Emergencies', p: ['If you feel in serious danger, please call your local emergency number immediately.'] },
    ],
  },
  deletion: {
    title: LEGAL_TITLES.en.deletion,
    updated: UPDATED,
    sections: [
      { h: 'How to delete', p: ['Go to Settings > Account > “Delete my account” to submit a request. It is processed within 30 days and you can cancel it during that time.'] },
      { h: 'What is deleted', p: ['Your profile, display and full name, profile photo, friends list, private messages, inbox, inventory, chip and gem balances, statistics and badges are deleted or irreversibly anonymised.'] },
      { h: 'What must be kept by law', p: ['Purchase and payment records (tax and consumer law) and report evidence concerning you are retained with restricted access for the legal period (up to 10 years) and then deleted.'] },
      { h: 'Timeline', p: ['Deletion completes within 30 days of the request; removal from backups may take up to 30 more days.'] },
    ],
  },
};

export const LEGAL: Record<string, Record<LegalPage, LegalDoc>> = { tr, en };
export const legalFor = (lang: string) => LEGAL[lang] ?? LEGAL[lang.slice(0, 2)] ?? LEGAL.en;

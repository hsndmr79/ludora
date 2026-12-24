-- Gizlilik: son gorulme zamani ve dogum gunu artik baska oyunculara dogrudan okunamaz.
-- Oyun bu bilgileri sunucu islemleriyle verir (birthdaysToday, friendsList) ve gizlilik ayarina uyar.
-- Once sunucu fonksiyonu ve site yayinlanmali. Tekrar calistirilabilir.
revoke select (last_seen, birthday) on public.profiles from authenticated, anon;

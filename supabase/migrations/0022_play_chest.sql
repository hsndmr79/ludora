-- Masa sandiklari (10/15/20/30 dk oynayinca az miktarda cip): oyuncunun gunluk sandik durumu
alter table public.profiles add column if not exists play_chest jsonb;

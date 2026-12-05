-- Oyun botu: oyuncu oyunu istediginde bota devreder (koltuk onda kalir), istediginde geri alir.
alter table public.room_seats add column if not exists auto boolean not null default false;

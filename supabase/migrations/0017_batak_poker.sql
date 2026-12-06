-- Yeni oyunlar: Batak (4 kisi) ve Poker (Texas Hold'em, 6 kisiye kadar).
-- Oyun listesi ve koltuk sinirlari genisletilir. Tekrar calistirilabilir (idempotent).
alter table public.rooms drop constraint if exists rooms_game_check;
alter table public.rooms add constraint rooms_game_check check (game in ('pisti', 'tavla', 'okey', 'okey101', 'batak', 'poker'));
alter table public.rooms drop constraint if exists rooms_seats_check;
alter table public.rooms add constraint rooms_seats_check check (seats between 2 and 6);
alter table public.room_seats drop constraint if exists room_seats_seat_check;
alter table public.room_seats add constraint room_seats_seat_check check (seat between 0 and 5);
alter table public.tournaments drop constraint if exists tournaments_game_check;
alter table public.tournaments add constraint tournaments_game_check check (game in ('pisti', 'tavla', 'okey', 'okey101', 'batak', 'poker'));

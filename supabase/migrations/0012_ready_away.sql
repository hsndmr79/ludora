-- Masa dolunca "Baslat" onayi ve baglantisi kopan oyuncunun yerine bot (sonuc oyuncuya yazilir).
alter table public.rooms add column if not exists ready_at timestamptz;
alter table public.rooms add column if not exists ready_seats int[] not null default '{}';
alter table public.room_seats add column if not exists away_user uuid;
alter table public.room_seats add column if not exists away_name text;
create index if not exists room_seats_away_user on public.room_seats (away_user) where away_user is not null;

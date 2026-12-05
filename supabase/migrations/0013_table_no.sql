-- Her masanin salonda gorunen bir numarasi olur (oyun basina en kucuk bos numara verilir).
alter table public.rooms add column if not exists table_no int;
create index if not exists rooms_game_table_no on public.rooms (game, table_no) where status in ('waiting', 'playing');

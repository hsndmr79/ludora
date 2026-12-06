-- Ayni masada devam: oyun bitince "Devam Et" diyenler ayni masa numarasiyla yeni oyuna gecer.
-- next_room: bitmis masanin devam masasi; pass_room: sifreli masanin sifresi hangi masa kimligiyle ozetlendi;
-- declines: masa sahibine gosterilen "daveti reddetti" kayitlari. Tekrar calistirilabilir (idempotent).
alter table public.rooms add column if not exists next_room uuid;
alter table public.rooms add column if not exists pass_room uuid;
alter table public.rooms add column if not exists declines jsonb not null default '[]'::jsonb;

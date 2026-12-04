-- Test donemi: hata bildirimleri ve masa hamle gecmisi (hatayi birebir tekrar oynatmak icin).
-- Ikisi de sadece sunucu (service_role) tarafindan okunur/yazilir; oyuncular dogrudan erisemez.

create table if not exists public.bug_reports (
  id bigserial primary key,
  user_id uuid,
  kind text not null default 'manual',          -- manual (🐞 dugmesi) | auto (istemci hatasi) | server (sunucu hatasi)
  category text,                                  -- dondu | kural | goruntu | baglanti | diger
  note text,
  screen text,
  game text,
  room_id uuid,
  context jsonb not null default '{}'::jsonb,     -- oyunun o anki durumu
  breadcrumbs jsonb not null default '[]'::jsonb, -- son islemler
  errors jsonb not null default '[]'::jsonb,
  device jsonb not null default '{}'::jsonb,
  app_version text,
  fingerprint text,                               -- ayni hatayi gruplamak icin
  status text not null default 'new',             -- new | fixing | fixed | needs_decision | duplicate | wontfix
  resolution text,                                -- test edene gosterilecek kisa aciklama
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists bug_reports_status_idx on public.bug_reports (status, created_at);
create index if not exists bug_reports_user_idx on public.bug_reports (user_id, created_at);
create index if not exists bug_reports_fp_idx on public.bug_reports (fingerprint, created_at);

create table if not exists public.room_moves (
  id bigserial primary key,
  room_id uuid not null,
  version int not null,
  seat int,
  by text not null,          -- start | user | bot | timeout | auto
  action jsonb,
  created_at timestamptz not null default now()
);
create index if not exists room_moves_room_idx on public.room_moves (room_id, version);

alter table public.bug_reports enable row level security;
alter table public.room_moves enable row level security;
revoke all on public.bug_reports, public.room_moves from authenticated, anon;
grant select, insert, update, delete on public.bug_reports, public.room_moves to service_role;
grant usage, select on all sequences in schema public to service_role;

-- Test modu: 🐞 dugmesi herkese gorunur (yayina cikinca yonetici panelinden testMode=false yapilir).
-- Sadece ilk kez acilir; yonetici kapattiysa tekrar kurulumda geri acilmaz.
insert into public.app_config (key, value) values ('flags', '{"testMode": true}'::jsonb)
on conflict (key) do update
  set value = case when public.app_config.value ? 'testMode' then public.app_config.value
                   else public.app_config.value || '{"testMode": true}'::jsonb end;

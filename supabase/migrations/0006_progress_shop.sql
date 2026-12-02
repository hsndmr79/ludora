-- Ilerleme (unvan, sezon, gorev, basarim), siralama, hediyeler, magaza, Pi odemeleri, reklam, duyuru seridi.

alter table public.profiles
  add column if not exists tasks jsonb not null default '{}'::jsonb,
  add column if not exists equipped jsonb not null default '{}'::jsonb,
  add column if not exists crown_until timestamptz,
  add column if not exists crown_kind text,
  add column if not exists invite_rewarded boolean not null default false,
  add column if not exists ads jsonb not null default '{}'::jsonb;

grant select (equipped, crown_until, crown_kind) on public.profiles to authenticated;

alter table public.rooms
  add column if not exists tally jsonb not null default '{}'::jsonb,
  add column if not exists spectators boolean not null default true,
  add column if not exists sponsor jsonb,
  add column if not exists tournament_id uuid,
  add column if not exists club_id uuid;

-- Siralama: period = 'all' | 'm:2026-12' | 'w:2026-W49'
create table if not exists public.scores (
  user_id uuid not null references auth.users (id) on delete cascade,
  game text not null,
  period text not null,
  points int not null default 0,
  wins int not null default 0,
  updated_at timestamptz not null default now(),
  primary key (user_id, game, period)
);
create index if not exists scores_board_idx on public.scores (game, period, points desc);

create or replace function public.add_score(p_user uuid, p_game text, p_period text, p_points int, p_wins int)
returns void language sql security definer set search_path = public as $$
  insert into public.scores (user_id, game, period, points, wins) values (p_user, p_game, p_period, p_points, p_wins)
  on conflict (user_id, game, period) do update set points = scores.points + excluded.points, wins = scores.wins + excluded.wins, updated_at = now();
$$;
revoke all on function public.add_score(uuid, text, text, int, int) from public, anon, authenticated;
grant execute on function public.add_score(uuid, text, text, int, int) to service_role;

create table if not exists public.season_awards (
  month text not null,
  game text not null,
  done_at timestamptz not null default now(),
  primary key (month, game)
);

create table if not exists public.gift_log (
  id bigserial primary key,
  from_id uuid references auth.users (id) on delete set null,
  to_id uuid references auth.users (id) on delete cascade,
  gift text not null,
  gems int not null,
  room_id uuid,
  note text,
  created_at timestamptz not null default now()
);
create index if not exists gift_log_to_idx on public.gift_log (to_id, created_at desc);
create index if not exists gift_log_from_idx on public.gift_log (from_id, to_id, created_at desc);

-- Global duyuru seridi (dogum gunu onurlandirma, buyuk hediyeler)
create table if not exists public.banners (
  id bigserial primary key,
  kind text not null,
  data jsonb not null,
  created_at timestamptz not null default now()
);

-- Pi odemeleri (elmas paketleri). Elmas sadece 'completed' olunca verilir.
create table if not exists public.purchases (
  id bigserial primary key,
  user_id uuid references auth.users (id) on delete set null,
  pi_payment_id text not null unique,
  pack text not null,
  pi_amount numeric not null,
  gems int not null,
  status text not null default 'created' check (status in ('created', 'approved', 'completed', 'cancelled', 'failed')),
  txid text,
  created_at timestamptz not null default now(),
  completed_at timestamptz
);

create table if not exists public.ad_views (
  id bigserial primary key,
  user_id uuid references auth.users (id) on delete cascade,
  day text not null,
  purpose text not null default 'chips',
  reward int not null default 0,
  ad_id text,
  created_at timestamptz not null default now()
);
create index if not exists ad_views_user_day_idx on public.ad_views (user_id, day);

alter table public.scores enable row level security;
alter table public.season_awards enable row level security;
alter table public.gift_log enable row level security;
alter table public.banners enable row level security;
alter table public.purchases enable row level security;
alter table public.ad_views enable row level security;

drop policy if exists "scores readable" on public.scores;
create policy "scores readable" on public.scores for select to authenticated using (true);
drop policy if exists "banners readable" on public.banners;
create policy "banners readable" on public.banners for select to authenticated using (true);
drop policy if exists "own purchases" on public.purchases;
create policy "own purchases" on public.purchases for select to authenticated using (user_id = auth.uid());
drop policy if exists "gifts visible" on public.gift_log;
create policy "gifts visible" on public.gift_log for select to authenticated using (auth.uid() in (from_id, to_id) or room_id is not null);

grant select, insert, update, delete on public.scores, public.season_awards, public.gift_log, public.banners, public.purchases, public.ad_views to service_role;
grant usage, select on all sequences in schema public to service_role;
grant select on public.scores, public.banners, public.purchases, public.gift_log to authenticated;
revoke insert, update, delete on public.scores, public.season_awards, public.gift_log, public.banners, public.purchases, public.ad_views from authenticated, anon;

do $$ begin
  begin alter publication supabase_realtime add table public.banners; exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.gift_log; exception when duplicate_object then null; end;
end $$;

create unique index if not exists ad_views_ad_uq on public.ad_views (ad_id) where ad_id is not null;

-- Izleyiciler. hand_of: izin veren arkadasin eli izleniyorsa o oyuncu.
create table if not exists public.room_watchers (
  room_id uuid not null references public.rooms (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  hand_of uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (room_id, user_id)
);
alter table public.room_watchers enable row level security;
drop policy if exists "watchers readable" on public.room_watchers;
create policy "watchers readable" on public.room_watchers for select to authenticated using (true);
grant select, insert, update, delete on public.room_watchers to service_role;
grant select on public.room_watchers to authenticated;
revoke insert, update, delete on public.room_watchers from authenticated, anon;

-- El izleme: izleyiciye izin veren oyuncunun eli (sunucu yazar; izleyici sadece kendi satirini okur)
create table if not exists public.watch_hands (
  room_id uuid not null references public.rooms (id) on delete cascade,
  watcher uuid not null references auth.users (id) on delete cascade,
  version int not null default 0,
  hand jsonb,
  primary key (room_id, watcher)
);
alter table public.watch_hands enable row level security;
drop policy if exists "own watch hand" on public.watch_hands;
create policy "own watch hand" on public.watch_hands for select to authenticated using (watcher = auth.uid());
grant select, insert, update, delete on public.watch_hands to service_role;
grant select on public.watch_hands to authenticated;
revoke insert, update, delete on public.watch_hands from authenticated, anon;
do $$ begin
  begin alter publication supabase_realtime add table public.watch_hands; exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.room_watchers; exception when duplicate_object then null; end;
end $$;

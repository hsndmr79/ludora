-- Profil fotograflari (herkese acik okunur; sadece sunucu yazar), kulupler, turnuvalar, etkinlikler.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 160000, array['image/webp', 'image/jpeg', 'image/png'])
on conflict (id) do nothing;

create table if not exists public.clubs (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 3 and 24),
  emblem text not null default 'star',
  description text not null default '',
  owner uuid references auth.users (id) on delete set null,
  open boolean not null default true,
  created_at timestamptz not null default now()
);
create unique index if not exists clubs_name_uq on public.clubs (lower(name));

create table if not exists public.club_members (
  club_id uuid not null references public.clubs (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null default 'member' check (role in ('owner', 'admin', 'member')),
  joined_at timestamptz not null default now(),
  primary key (club_id, user_id)
);
create unique index if not exists club_members_one_club on public.club_members (user_id);

create table if not exists public.club_requests (
  club_id uuid not null references public.clubs (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (club_id, user_id)
);

create table if not exists public.club_scores (
  club_id uuid not null references public.clubs (id) on delete cascade,
  week text not null,
  points int not null default 0,
  primary key (club_id, week)
);
create or replace function public.add_club_score(p_club uuid, p_week text, p_points int)
returns void language sql security definer set search_path = public as $$
  insert into public.club_scores (club_id, week, points) values (p_club, p_week, p_points)
  on conflict (club_id, week) do update set points = club_scores.points + excluded.points;
$$;
revoke all on function public.add_club_score(uuid, text, int) from public, anon, authenticated;
grant execute on function public.add_club_score(uuid, text, int) to service_role;

create table if not exists public.club_week_awards (
  week text primary key,
  done_at timestamptz not null default now()
);

create table if not exists public.tournaments (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  game text not null check (game in ('pisti', 'tavla', 'okey', 'okey101')),
  size int not null check (size in (4, 8, 16)),
  entry_gems int not null default 0 check (entry_gems >= 0),
  created_by uuid references auth.users (id) on delete set null,
  club_id uuid references public.clubs (id) on delete cascade,
  clubs uuid[],
  sponsor jsonb,
  community text,
  event_id bigint,
  status text not null default 'open' check (status in ('open', 'running', 'done', 'cancelled')),
  bracket jsonb not null default '[]'::jsonb,
  winner uuid,
  starts_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists tournaments_status_idx on public.tournaments (status, created_at desc);

create table if not exists public.tournament_players (
  tournament_id uuid not null references public.tournaments (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null,
  joined_at timestamptz not null default now(),
  primary key (tournament_id, user_id)
);

-- Ozel gun etkinlikleri (yonetici planlar)
create table if not exists public.app_events (
  id bigserial primary key,
  name jsonb not null,
  theme text not null default 'default',
  region text[],
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  created_at timestamptz not null default now()
);

alter table public.clubs enable row level security;
alter table public.club_members enable row level security;
alter table public.club_requests enable row level security;
alter table public.club_scores enable row level security;
alter table public.club_week_awards enable row level security;
alter table public.tournaments enable row level security;
alter table public.tournament_players enable row level security;
alter table public.app_events enable row level security;

drop policy if exists "clubs readable" on public.clubs;
create policy "clubs readable" on public.clubs for select to authenticated using (true);
drop policy if exists "club members readable" on public.club_members;
create policy "club members readable" on public.club_members for select to authenticated using (true);
drop policy if exists "club requests own" on public.club_requests;
create policy "club requests own" on public.club_requests for select to authenticated using (
  user_id = auth.uid() or exists (select 1 from public.club_members m where m.club_id = club_requests.club_id and m.user_id = auth.uid() and m.role in ('owner', 'admin')));
drop policy if exists "club scores readable" on public.club_scores;
create policy "club scores readable" on public.club_scores for select to authenticated using (true);
drop policy if exists "tournaments readable" on public.tournaments;
create policy "tournaments readable" on public.tournaments for select to authenticated using (true);
drop policy if exists "tplayers readable" on public.tournament_players;
create policy "tplayers readable" on public.tournament_players for select to authenticated using (true);
drop policy if exists "events readable" on public.app_events;
create policy "events readable" on public.app_events for select to authenticated, anon using (true);

-- Kulup sohbeti sadece uyelere
drop policy if exists "chat readable" on public.chat_messages;
create policy "chat readable" on public.chat_messages for select to authenticated using (
  channel not like 'club:%' or exists (select 1 from public.club_members m where m.user_id = auth.uid() and channel = 'club:' || m.club_id::text));

grant select, insert, update, delete on public.clubs, public.club_members, public.club_requests, public.club_scores, public.club_week_awards, public.tournaments, public.tournament_players, public.app_events to service_role;
grant usage, select on all sequences in schema public to service_role;
grant select on public.clubs, public.club_members, public.club_requests, public.club_scores, public.tournaments, public.tournament_players to authenticated;
grant select on public.app_events to authenticated, anon;
revoke insert, update, delete on public.clubs, public.club_members, public.club_requests, public.club_scores, public.club_week_awards, public.tournaments, public.tournament_players, public.app_events from authenticated, anon;

do $$ begin
  begin alter publication supabase_realtime add table public.tournaments; exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.club_members; exception when duplicate_object then null; end;
end $$;

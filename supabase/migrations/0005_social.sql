-- Sosyal sistem: sohbet, arkadaslar, engelleme, ozel mesaj, sikayet, mesaj kutusu, destek, ayarlar.
-- Ilke: istemci bu tablolara YAZAMAZ; yazma islemleri "game" fonksiyonundan (kufur filtresi, hiz siniri, engel kontrolu) gecer.

alter table public.profiles
  add column if not exists real_name text,
  add column if not exists privacy jsonb not null default '{}'::jsonb,
  add column if not exists settings jsonb not null default '{}'::jsonb,
  add column if not exists current_room uuid,
  add column if not exists current_game text,
  add column if not exists fair_play int not null default 100 check (fair_play between 0 and 100),
  add column if not exists role text not null default 'user' check (role in ('user', 'admin')),
  add column if not exists suspended_until timestamptz,
  add column if not exists suspend_reason text,
  add column if not exists muted_until timestamptz,
  add column if not exists age_blocked boolean not null default false,
  add column if not exists report_limited_until timestamptz,
  add column if not exists pi_uid text,
  add column if not exists pi_username text,
  add column if not exists verified boolean not null default false,
  add column if not exists birthday text check (birthday is null or birthday ~ '^(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$'),
  add column if not exists invite_code text,
  add column if not exists invited_by uuid,
  add column if not exists country_set_at timestamptz,
  add column if not exists photo_url text,
  add column if not exists photo_ok boolean not null default true,
  add column if not exists lang text,
  add column if not exists tz int,
  add column if not exists terms_at timestamptz,
  add column if not exists delete_requested_at timestamptz;

create unique index if not exists profiles_pi_uid_uq on public.profiles (pi_uid) where pi_uid is not null;
create unique index if not exists profiles_invite_uq on public.profiles (invite_code) where invite_code is not null;
create index if not exists profiles_last_seen_idx on public.profiles (last_seen desc);

-- Profillerin gizli alanlari istemciye acilmasin: herkese acik gorunum
revoke select on public.profiles from authenticated;
grant select (id, name, nickname, avatar, country, show_flag, xp, vip_until, badges, stats, last_seen, current_game, fair_play, verified, birthday, photo_url, photo_ok, created_at, role) on public.profiles to authenticated;

create table if not exists public.friend_requests (
  from_id uuid not null references auth.users (id) on delete cascade,
  to_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (from_id, to_id),
  check (from_id <> to_id)
);
create index if not exists friend_requests_to_idx on public.friend_requests (to_id);

create table if not exists public.friends (
  user_id uuid not null references auth.users (id) on delete cascade,
  friend_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, friend_id),
  check (user_id <> friend_id)
);

create table if not exists public.blocks (
  blocker uuid not null references auth.users (id) on delete cascade,
  blocked uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker, blocked)
);

-- Masa / lobi / salon / kulup / izleyici sohbeti
create table if not exists public.chat_messages (
  id bigserial primary key,
  channel text not null,
  user_id uuid references auth.users (id) on delete set null,
  name text not null,
  body text not null,
  lang text,
  created_at timestamptz not null default now()
);
create index if not exists chat_channel_idx on public.chat_messages (channel, created_at desc);
create index if not exists chat_user_idx on public.chat_messages (user_id, created_at desc);

-- Arkadaslar arasi ozel mesaj
create table if not exists public.dm_messages (
  id bigserial primary key,
  from_id uuid not null references auth.users (id) on delete cascade,
  to_id uuid not null references auth.users (id) on delete cascade,
  body text not null,
  created_at timestamptz not null default now(),
  read_at timestamptz
);
create index if not exists dm_pair_idx on public.dm_messages (from_id, to_id, created_at desc);
create index if not exists dm_to_idx on public.dm_messages (to_id, read_at);

-- Sikayetler (delil degistirilemez: sadece sunucu yazar; istemci hic goremez)
create table if not exists public.reports (
  id bigserial primary key,
  reporter uuid references auth.users (id) on delete set null,
  target uuid references auth.users (id) on delete set null,
  category text not null,
  note text,
  context text,
  evidence jsonb not null default '[]'::jsonb,
  priority text not null default 'normal' check (priority in ('urgent', 'high', 'normal')),
  status text not null default 'open' check (status in ('open', 'closed', 'actioned', 'forwarded')),
  resolution text,
  resolved_by uuid,
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);
create index if not exists reports_open_idx on public.reports (status, priority, created_at);
create index if not exists reports_target_idx on public.reports (target);

-- Mesaj kutusu: resmi duyurular, destek cevaplari, sistem bildirimleri
create table if not exists public.inbox (
  id bigserial primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('announcement', 'support', 'system', 'gift', 'birthday', 'invite')),
  title text not null,
  body text not null,
  data jsonb,
  created_at timestamptz not null default now(),
  read_at timestamptz
);
create index if not exists inbox_user_idx on public.inbox (user_id, created_at desc);

create table if not exists public.announcements (
  id bigserial primary key,
  title jsonb not null,
  body jsonb not null,
  target jsonb,
  sent_by uuid,
  recipients int not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.support_tickets (
  id bigserial primary key,
  user_id uuid references auth.users (id) on delete set null,
  topic text not null check (topic in ('payment', 'bug', 'account', 'birthday', 'appeal', 'other')),
  body text not null,
  screenshot text,
  status text not null default 'open' check (status in ('open', 'answered', 'closed')),
  reply text,
  created_at timestamptz not null default now(),
  replied_at timestamptz
);

-- Anonim olay kaydi (rapor ve yapay zeka analizi icin; kisisel icerik yok)
create table if not exists public.events (
  id bigserial primary key,
  user_id uuid,
  kind text not null,
  game text,
  data jsonb,
  country text,
  lang text,
  created_at timestamptz not null default now()
);
create index if not exists events_kind_idx on public.events (kind, created_at desc);
create index if not exists events_time_idx on public.events (created_at desc);

-- Koda dokunmadan degistirilebilen ayarlar (fiyatlar, oranlar, limitler)
create table if not exists public.app_config (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now(),
  updated_by uuid
);
create table if not exists public.config_history (
  id bigserial primary key,
  key text not null,
  old_value jsonb,
  new_value jsonb,
  note text,
  changed_by uuid,
  created_at timestamptz not null default now()
);

-- RLS
alter table public.friend_requests enable row level security;
alter table public.friends enable row level security;
alter table public.blocks enable row level security;
alter table public.chat_messages enable row level security;
alter table public.dm_messages enable row level security;
alter table public.reports enable row level security;
alter table public.inbox enable row level security;
alter table public.announcements enable row level security;
alter table public.support_tickets enable row level security;
alter table public.events enable row level security;
alter table public.app_config enable row level security;
alter table public.config_history enable row level security;

drop policy if exists "own requests" on public.friend_requests;
create policy "own requests" on public.friend_requests for select to authenticated using (auth.uid() in (from_id, to_id));
drop policy if exists "own friends" on public.friends;
create policy "own friends" on public.friends for select to authenticated using (user_id = auth.uid());
drop policy if exists "own blocks" on public.blocks;
create policy "own blocks" on public.blocks for select to authenticated using (blocker = auth.uid());
drop policy if exists "chat readable" on public.chat_messages;
create policy "chat readable" on public.chat_messages for select to authenticated using (channel not like 'club:%');
drop policy if exists "own dms" on public.dm_messages;
create policy "own dms" on public.dm_messages for select to authenticated using (auth.uid() in (from_id, to_id));
drop policy if exists "own inbox" on public.inbox;
create policy "own inbox" on public.inbox for select to authenticated using (user_id = auth.uid());
drop policy if exists "own tickets" on public.support_tickets;
create policy "own tickets" on public.support_tickets for select to authenticated using (user_id = auth.uid());
drop policy if exists "config readable" on public.app_config;
create policy "config readable" on public.app_config for select to authenticated, anon using (true);

grant select, insert, update, delete on public.friend_requests, public.friends, public.blocks, public.chat_messages, public.dm_messages,
  public.reports, public.inbox, public.announcements, public.support_tickets, public.events, public.app_config, public.config_history to service_role;
grant usage, select on all sequences in schema public to service_role;
grant select on public.friend_requests, public.friends, public.blocks, public.chat_messages, public.dm_messages, public.inbox, public.support_tickets to authenticated;
grant select on public.app_config to authenticated, anon;
revoke insert, update, delete on public.friend_requests, public.friends, public.blocks, public.chat_messages, public.dm_messages,
  public.reports, public.inbox, public.announcements, public.support_tickets, public.events, public.app_config, public.config_history from authenticated, anon;

do $$ begin
  begin alter publication supabase_realtime add table public.chat_messages; exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.dm_messages; exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.inbox; exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.friend_requests; exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.friends; exception when duplicate_object then null; end;
end $$;

-- Eski sohbet mesajlarini temizle (masa sohbeti 2 gun; sikayet delilleri reports.evidence icinde kopya durur)
create or replace function public.cleanup_social() returns void
language sql security definer set search_path = public as $$
  delete from public.chat_messages where created_at < now() - interval '2 days';
  delete from public.events where created_at < now() - interval '400 days';
$$;
revoke all on function public.cleanup_social() from public, anon, authenticated;

-- Ludora: cok oyunculu masalar
-- Guvenlik ilkesi: istemci hicbir oyun tablosuna YAZAMAZ. Tum degisiklikler sunucu fonksiyonu
-- ("game" Edge Function, service role) uzerinden yapilir. Gizli bilgi (deste sirasi, rakip eli)
-- room_private tablosunda durur ve istemciye hic acilmaz.

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 2 and 20),
  created_at timestamptz not null default now()
);

create table if not exists public.rooms (
  id uuid primary key default gen_random_uuid(),
  game text not null check (game in ('pisti', 'tavla', 'okey', 'okey101')),
  config jsonb not null,
  seats int not null check (seats between 2 and 4),
  status text not null default 'waiting' check (status in ('waiting', 'playing', 'finished')),
  host uuid not null references auth.users (id) on delete cascade,
  is_private boolean not null default false,
  bots_at timestamptz not null default (now() + interval '30 seconds'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists rooms_status_game_idx on public.rooms (status, game, created_at desc);

create table if not exists public.room_seats (
  room_id uuid not null references public.rooms (id) on delete cascade,
  seat int not null check (seat between 0 and 3),
  user_id uuid references auth.users (id) on delete set null,
  name text,
  is_bot boolean not null default false,
  last_seen timestamptz not null default now(),
  primary key (room_id, seat)
);
create unique index if not exists room_seats_user_idx on public.room_seats (room_id, user_id) where user_id is not null;

-- Herkese acik masa durumu (ortadaki kartlar, puanlar, sira, el sayilari)
create table if not exists public.room_state (
  room_id uuid primary key references public.rooms (id) on delete cascade,
  version int not null default 0,
  public jsonb not null default '{}'::jsonb,
  turn_deadline timestamptz,
  updated_at timestamptz not null default now()
);

-- Her oyuncunun kendi eli: sadece sahibi okuyabilir
create table if not exists public.room_hands (
  room_id uuid not null references public.rooms (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  version int not null default 0,
  hand jsonb not null default '[]'::jsonb,
  primary key (room_id, user_id)
);

-- Tam oyun durumu (deste sirasi, butun eller): SADECE sunucu
create table if not exists public.room_private (
  room_id uuid primary key references public.rooms (id) on delete cascade,
  version int not null default 0,
  state jsonb not null
);

-- ---------- Satir duzeyi guvenlik (RLS) ----------
alter table public.profiles enable row level security;
alter table public.rooms enable row level security;
alter table public.room_seats enable row level security;
alter table public.room_state enable row level security;
alter table public.room_hands enable row level security;
alter table public.room_private enable row level security;

drop policy if exists "profiles readable" on public.profiles;
create policy "profiles readable" on public.profiles for select to authenticated using (true);

drop policy if exists "rooms readable" on public.rooms;
create policy "rooms readable" on public.rooms for select to authenticated using (true);

drop policy if exists "seats readable" on public.room_seats;
create policy "seats readable" on public.room_seats for select to authenticated using (true);

drop policy if exists "state readable" on public.room_state;
create policy "state readable" on public.room_state for select to authenticated using (true);

drop policy if exists "own hand only" on public.room_hands;
create policy "own hand only" on public.room_hands for select to authenticated using (user_id = auth.uid());

-- room_private: hic politika yok -> istemci okuyamaz/yazamaz (sadece service role).
-- Hicbir tabloda insert/update/delete politikasi yok -> istemci yazamaz.

-- ---------- Canli guncellemeler ----------
do $$
begin
  begin
    alter publication supabase_realtime add table public.rooms;
  exception when duplicate_object then null;
  end;
  begin
    alter publication supabase_realtime add table public.room_seats;
  exception when duplicate_object then null;
  end;
  begin
    alter publication supabase_realtime add table public.room_state;
  exception when duplicate_object then null;
  end;
  begin
    alter publication supabase_realtime add table public.room_hands;
  exception when duplicate_object then null;
  end;
end $$;

-- Eski bitmis/terk edilmis masalari temizlemek icin yardimci
create or replace function public.cleanup_rooms() returns void
language sql security definer set search_path = public as $$
  delete from public.rooms
  where (status = 'finished' and updated_at < now() - interval '1 hour')
     or (status = 'waiting' and created_at < now() - interval '2 hours')
     or (status = 'playing' and updated_at < now() - interval '6 hours');
$$;
revoke all on function public.cleanup_rooms() from public, anon, authenticated;

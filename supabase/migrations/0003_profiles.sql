-- Profil, cuzdan ve gunluk odul. Bakiyeler SADECE sunucu tarafinda degisir.
alter table public.profiles
  add column if not exists nickname text,
  add column if not exists avatar text not null default 'm1',
  add column if not exists country text,
  add column if not exists show_flag boolean not null default true,
  add column if not exists chips bigint not null default 5000 check (chips >= 0),
  add column if not exists gems int not null default 0 check (gems >= 0),
  add column if not exists xp int not null default 0,
  add column if not exists vip_until timestamptz,
  add column if not exists daily jsonb not null default '{}'::jsonb,
  add column if not exists inventory jsonb not null default '[]'::jsonb,
  add column if not exists badges jsonb not null default '[]'::jsonb,
  add column if not exists stats jsonb not null default '{}'::jsonb,
  add column if not exists last_seen timestamptz not null default now();

create unique index if not exists profiles_nickname_uq on public.profiles (lower(nickname)) where nickname is not null;

-- Cip/elmas hareketleri defteri (denetim, rapor, hile tespiti)
create table if not exists public.wallet_ledger (
  id bigserial primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  chips bigint not null default 0,
  gems int not null default 0,
  reason text not null,
  ref text,
  created_at timestamptz not null default now()
);
create index if not exists wallet_ledger_user_idx on public.wallet_ledger (user_id, created_at desc);

alter table public.wallet_ledger enable row level security;
drop policy if exists "own ledger" on public.wallet_ledger;
create policy "own ledger" on public.wallet_ledger for select to authenticated using (user_id = auth.uid());

grant select, insert, update, delete on public.wallet_ledger to service_role;
grant usage, select on sequence public.wallet_ledger_id_seq to service_role;
grant select on public.wallet_ledger to authenticated;
revoke insert, update, delete on public.wallet_ledger from authenticated, anon;

-- Bakiye degisikligi tek islemde ve eksiye dusmeden (sunucu cagirir)
create or replace function public.wallet_apply(p_user uuid, p_chips bigint, p_gems int, p_reason text, p_ref text default null)
returns table (chips bigint, gems int)
language plpgsql security definer set search_path = public as $$
begin
  update public.profiles
     set chips = profiles.chips + p_chips,
         gems = profiles.gems + p_gems
   where id = p_user
     and profiles.chips + p_chips >= 0
     and profiles.gems + p_gems >= 0;
  if not found then
    raise exception 'insufficient balance' using errcode = 'P0001';
  end if;
  insert into public.wallet_ledger (user_id, chips, gems, reason, ref) values (p_user, p_chips, p_gems, p_reason, p_ref);
  return query select profiles.chips, profiles.gems from public.profiles where id = p_user;
end $$;
revoke all on function public.wallet_apply(uuid, bigint, int, text, text) from public, anon, authenticated;
grant execute on function public.wallet_apply(uuid, bigint, int, text, text) to service_role;

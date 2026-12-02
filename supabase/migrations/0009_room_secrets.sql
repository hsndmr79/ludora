-- Sifreli masa: sifrenin ozeti istemciye hic acilmayan ayri tabloda durur.
create table if not exists public.room_secrets (
  room_id uuid primary key references public.rooms (id) on delete cascade,
  pass_hash text not null
);
alter table public.room_secrets enable row level security;
grant select, insert, update, delete on public.room_secrets to service_role;
revoke all on public.room_secrets from authenticated, anon;

-- Salonlar ve masa giris cipi.
-- Giris cipi oyun basladiginda sunucuda dusulur; oyun bitince pot (eksi %10 kasa payi) kazananlara odenir.
alter table public.rooms
  add column if not exists salon text not null default 'acemi',
  add column if not exists stake int not null default 0 check (stake >= 0),
  add column if not exists settled boolean not null default false,
  add column if not exists result jsonb;

create index if not exists rooms_salon_idx on public.rooms (game, salon, status);

-- Oyun sonucu: XP ve istatistik (oyun basina oynanan / kazanilan)
create or replace function public.record_result(p_user uuid, p_game text, p_win boolean, p_xp int)
returns void
language plpgsql security definer set search_path = public as $$
begin
  update public.profiles
     set xp = xp + greatest(p_xp, 0),
         stats = jsonb_set(
                   jsonb_set(coalesce(stats, '{}'::jsonb), array[p_game],
                             coalesce(stats -> p_game, '{"played":0,"won":0}'::jsonb), true),
                   array[p_game],
                   jsonb_build_object(
                     'played', coalesce((stats -> p_game ->> 'played')::int, 0) + 1,
                     'won', coalesce((stats -> p_game ->> 'won')::int, 0) + (case when p_win then 1 else 0 end)
                   ), true)
   where id = p_user;
end $$;
revoke all on function public.record_result(uuid, text, boolean, int) from public, anon, authenticated;
grant execute on function public.record_result(uuid, text, boolean, int) to service_role;

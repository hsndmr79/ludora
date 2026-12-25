-- Mac tekrari, iki kisilik seri ve haftalik ozet. Tekrar calistirilabilir (idempotent).

-- ---------- Iki kisilik seri ----------
-- { of, players, score, played, over, winner }; seri olmayan masada bos
alter table public.rooms add column if not exists series jsonb;

-- ---------- Mac tekrari ----------
-- Suren oyunun hamle kayitlari (gizli eller icerir): oyun bitince tek kayitta toplanir, masa silinince gider
create table if not exists public.replay_frames (
  room_id uuid not null references public.rooms (id) on delete cascade,
  version int not null,
  frame jsonb not null,
  primary key (room_id, version)
);
-- Biten maclar: 7 gun saklanir. Oyuncu kaydi sunucudan alir; sunucu rakibin elini gondermez
create table if not exists public.replays (
  room_id uuid primary key,
  game text not null,
  config jsonb not null,
  seats jsonb not null,
  players uuid[] not null,
  result jsonb,
  moves int not null,
  frames jsonb not null,
  created_at timestamptz not null default now()
);
create index if not exists replays_players_idx on public.replays using gin (players);
create index if not exists replays_time_idx on public.replays (created_at);

alter table public.replay_frames enable row level security;
alter table public.replays enable row level security;
revoke all on public.replay_frames, public.replays from authenticated, anon;
grant select, insert, update, delete on public.replay_frames, public.replays to service_role;

-- Hamle kayitlarini tek kayitta toplar. Arada eksik hamle varsa tekrar kaydedilmez (yanlis mac gosterilmesin).
create or replace function public.finish_replay(p_room uuid, p_game text, p_config jsonb, p_seats jsonb, p_players uuid[], p_result jsonb)
returns boolean language plpgsql security definer set search_path = public as $$
declare
  n int;
  last_v int;
  first_v int;
  fr jsonb;
begin
  select count(*), max(version), min(version), jsonb_agg(frame order by version) into n, last_v, first_v, fr
    from replay_frames where room_id = p_room;
  delete from replay_frames where room_id = p_room;
  if n < 2 or first_v <> 1 or last_v <> n or coalesce(array_length(p_players, 1), 0) = 0 then
    return false;
  end if;
  insert into replays (room_id, game, config, seats, players, result, moves, frames)
    values (p_room, p_game, p_config, p_seats, p_players, p_result, n, fr)
    on conflict (room_id) do nothing;
  return true;
end $$;
revoke all on function public.finish_replay(uuid, text, jsonb, jsonb, uuid[], jsonb) from public, anon, authenticated;
grant execute on function public.finish_replay(uuid, text, jsonb, jsonb, uuid[], jsonb) to service_role;

create or replace function public.cleanup_replays() returns void
language sql security definer set search_path = public as $$
  delete from public.replays where created_at < now() - interval '7 days';
$$;
revoke all on function public.cleanup_replays() from public, anon, authenticated;
grant execute on function public.cleanup_replays() to service_role;

-- ---------- Haftalik ozet ----------
create table if not exists public.weekly_runs (
  week text primary key,
  done_at timestamptz not null default now()
);
alter table public.weekly_runs enable row level security;
revoke all on public.weekly_runs from authenticated, anon;
grant select, insert, delete on public.weekly_runs to service_role;

-- Biten haftada oynayan herkese mesaj kutusu ozeti yazar; hafta basina bir kez calisir.
-- Siralama: butun oyunlardaki toplam galibiyet; hafta sonundaki sira ile hafta basindaki sira karsilastirilir.
create or replace function public.weekly_summary(p_week text, p_current text, p_from timestamptz, p_to timestamptz)
returns table (user_id uuid, best text) language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
begin
  insert into weekly_runs (week) values (p_week) on conflict do nothing;
  if not found then
    return;
  end if;
  return query
  with g as (
    select e.user_id, e.game, count(*)::int as played, count(*) filter (where e.data ->> 'win' = 'true')::int as won
      from events e join profiles p on p.id = e.user_id
     where e.kind = 'game_end' and e.game is not null and e.created_at >= p_from and e.created_at < p_to
     group by e.user_id, e.game
  ), tot as (
    select user_id, sum(played)::int as played, sum(won)::int as won from g group by user_id
  ), top as (
    select distinct on (user_id) user_id, game, played, won from g order by user_id, won desc, won::numeric / played desc, played desc, game
  ), w as (
    select s.user_id,
           sum(case when s.period = 'all' then s.wins when s.period = p_current then -s.wins else 0 end) as after_wins,
           sum(case when s.period = 'all' then s.wins when s.period in (p_current, p_week) then -s.wins else 0 end) as before_wins
      from scores s where s.period in ('all', p_current, p_week) group by s.user_id
  ), ra as (
    select user_id, rank() over (order by after_wins desc)::int as r from w where after_wins > 0
  ), rb as (
    select user_id, rank() over (order by before_wins desc)::int as r from w where before_wins > 0
  ), ins as (
    insert into inbox (user_id, kind, title, body, data)
    select tot.user_id, 'system', 'weekly', p_week,
           jsonb_build_object('type', 'weekly', 'week', p_week, 'played', tot.played, 'won', tot.won,
                              'best', top.game, 'bestPlayed', top.played, 'bestWon', top.won, 'rank', ra.r, 'prevRank', rb.r)
      from tot join top using (user_id) left join ra using (user_id) left join rb using (user_id)
    returning inbox.user_id, inbox.data ->> 'best' as best
  )
  select ins.user_id, ins.best from ins;
end $$;
revoke all on function public.weekly_summary(text, text, timestamptz, timestamptz) from public, anon, authenticated;
grant execute on function public.weekly_summary(text, text, timestamptz, timestamptz) to service_role;

-- Zamanlanmis isler (pg_cron varsa); yoksa sunucu her gunun ilk isteginde eski kayitlari siler
do $$ begin
  begin
    perform cron.schedule('ludora-cleanup-replays', '37 3 * * *', 'select public.cleanup_replays()');
  exception when others then raise notice 'pg_cron kullanilamadi: %', sqlerrm;
  end;
end $$;

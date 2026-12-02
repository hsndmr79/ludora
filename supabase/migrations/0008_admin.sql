-- Yonetici paneli: toplu istatistik (anonim), yapay zeka raporlari, zamanlanmis temizlik.

create table if not exists public.ai_reports (
  id bigserial primary key,
  day text not null unique,
  title text not null,
  markdown text not null,
  alerts jsonb not null default '[]'::jsonb,
  proposals jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);
create table if not exists public.ai_chats (
  id bigserial primary key,
  admin_id uuid,
  question text not null,
  answer text not null,
  proposals jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);
create table if not exists public.admin_actions (
  id bigserial primary key,
  admin_id uuid,
  action text not null,
  target uuid,
  data jsonb,
  created_at timestamptz not null default now()
);
alter table public.ai_reports enable row level security;
alter table public.ai_chats enable row level security;
alter table public.admin_actions enable row level security;
grant select, insert, update, delete on public.ai_reports, public.ai_chats, public.admin_actions to service_role;
grant usage, select on all sequences in schema public to service_role;
revoke all on public.ai_reports, public.ai_chats, public.admin_actions from authenticated, anon;

-- Toplu istatistik: kisisel icerik YOK, sadece sayilar.
create or replace function public.admin_stats(p_days int default 7)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  since timestamptz := now() - make_interval(days => greatest(1, least(p_days, 90)));
  r jsonb;
begin
  select jsonb_build_object(
    'periodDays', p_days,
    'players', jsonb_build_object(
      'total', (select count(*) from profiles),
      'dau', (select count(*) from profiles where last_seen > now() - interval '1 day'),
      'wau', (select count(*) from profiles where last_seen > now() - interval '7 days'),
      'mau', (select count(*) from profiles where last_seen > now() - interval '30 days'),
      'newToday', (select count(*) from profiles where created_at > now() - interval '1 day'),
      'newPeriod', (select count(*) from profiles where created_at > since),
      'piLinked', (select count(*) from profiles where pi_uid is not null),
      'vipActive', (select count(*) from profiles where vip_until > now()),
      'inactive3to7', (select count(*) from profiles where last_seen between now() - interval '7 days' and now() - interval '3 days'),
      'inactive7to30', (select count(*) from profiles where last_seen between now() - interval '30 days' and now() - interval '7 days'),
      'inactive30plus', (select count(*) from profiles where last_seen < now() - interval '30 days'),
      'inactiveByLevelBucket', (select coalesce(jsonb_object_agg(b, n), '{}') from (select case when xp < 500 then '1-4' when xp < 3000 then '5-14' else '15+' end b, count(*) n from profiles where last_seen < now() - interval '7 days' group by 1) x),
      'inactiveChipsMedian', (select percentile_cont(0.5) within group (order by chips) from profiles where last_seen < now() - interval '7 days'),
      'byCountry', (select coalesce(jsonb_object_agg(c, n), '{}') from (select coalesce(country, '??') c, count(*) n from profiles where last_seen > since group by 1 order by 2 desc limit 30) x),
      'byLang', (select coalesce(jsonb_object_agg(l, n), '{}') from (select coalesce(lang, '??') l, count(*) n from profiles where last_seen > since group by 1 order by 2 desc limit 30) x),
      'dailyCalendarDay', (select coalesce(jsonb_object_agg(d, n), '{}') from (select (daily->>'progress') d, count(*) n from profiles where daily->>'month' = to_char(now(), 'YYYY-MM') group by 1) x)
    ),
    'games', (select coalesce(jsonb_object_agg(game, jsonb_build_object('played', n, 'abandoned', ab)), '{}') from (
      select e.game, count(*) filter (where e.kind = 'game_end') n, count(*) filter (where e.kind = 'abandon') ab
      from events e where e.created_at > since and e.game is not null group by e.game) x),
    'salons', (select coalesce(jsonb_object_agg(s, n), '{}') from (select data->>'salon' s, count(*) n from events where kind = 'game_end' and created_at > since group by 1) x),
    'busyHoursUtc', (select coalesce(jsonb_object_agg(h, n), '{}') from (select extract(hour from created_at)::int h, count(*) n from events where kind = 'game_end' and created_at > since group by 1) x),
    'economy', jsonb_build_object(
      'chipsIn', (select coalesce(jsonb_object_agg(reason, s), '{}') from (select reason, sum(chips) s from wallet_ledger where created_at > since and chips > 0 group by reason) x),
      'chipsOut', (select coalesce(jsonb_object_agg(reason, s), '{}') from (select reason, sum(chips) s from wallet_ledger where created_at > since and chips < 0 group by reason) x),
      'rakeBurned', (select coalesce(sum((data->>'amount')::bigint), 0) from events where kind = 'rake' and created_at > since),
      'totalChips', (select coalesce(sum(chips), 0) from profiles),
      'totalGems', (select coalesce(sum(gems), 0) from profiles),
      'chipsP90', (select percentile_cont(0.9) within group (order by chips) from profiles),
      'gemsSpent', (select coalesce(jsonb_object_agg(reason, -s), '{}') from (select reason, sum(gems) s from wallet_ledger where created_at > since and gems < 0 group by reason) x)
    ),
    'purchases', jsonb_build_object(
      'count', (select count(*) from purchases where status = 'completed' and completed_at > since),
      'buyers', (select count(distinct user_id) from purchases where status = 'completed' and completed_at > since),
      'pi', (select coalesce(sum(pi_amount), 0) from purchases where status = 'completed' and completed_at > since),
      'byPack', (select coalesce(jsonb_object_agg(pack, n), '{}') from (select pack, count(*) n from purchases where status = 'completed' and completed_at > since group by pack) x)
    ),
    'ads', jsonb_build_object(
      'views', (select count(*) from ad_views where created_at > since),
      'viewers', (select count(distinct user_id) from ad_views where created_at > since),
      'hitDailyLimit', (select count(*) from (select user_id, day from ad_views where created_at > since group by 1, 2 having count(*) >= 20) x),
      'distribution', (select coalesce(jsonb_object_agg(b, n), '{}') from (select case when c between 1 and 3 then '1-3' when c between 4 and 6 then '4-6' else '7+' end b, count(*) n from (select user_id, day, count(*) c from ad_views where created_at > since group by 1, 2) y group by 1) x)
    ),
    'gifts', (select coalesce(jsonb_object_agg(gift, n), '{}') from (select gift, count(*) n from gift_log where created_at > since group by gift order by 2 desc limit 30) x),
    'safety', jsonb_build_object(
      'reportsOpen', (select count(*) from reports where status = 'open'),
      'reportsUrgentOpen', (select count(*) from reports where status = 'open' and priority = 'urgent'),
      'reportsPeriod', (select coalesce(jsonb_object_agg(category, n), '{}') from (select category, count(*) n from reports where created_at > since group by 1) x),
      'blocksPeriod', (select count(*) from blocks where created_at > since),
      'suspended', (select count(*) from profiles where suspended_until > now())
    ),
    'social', jsonb_build_object(
      'announcements', (select count(*) from announcements where created_at > since),
      'announcementReadRate', (select case when count(*) = 0 then null else round(100.0 * count(*) filter (where read_at is not null) / count(*), 1) end from inbox where kind = 'announcement' and created_at > since),
      'invitesCompleted', (select count(*) from events where kind = 'invite_complete' and created_at > since),
      'clubs', (select count(*) from clubs),
      'tournamentsPeriod', (select count(*) from tournaments where created_at > since),
      'dailyRewardChips', (select coalesce(sum(chips), 0) from wallet_ledger where reason = 'daily' and created_at > since)
    ),
    'retention', jsonb_build_object(
      'd1', (select case when count(*) = 0 then null else round(100.0 * count(*) filter (where last_seen > created_at + interval '1 day') / count(*), 1) end from profiles where created_at between now() - interval '30 days' and now() - interval '1 day'),
      'd7', (select case when count(*) = 0 then null else round(100.0 * count(*) filter (where last_seen > created_at + interval '7 days') / count(*), 1) end from profiles where created_at between now() - interval '60 days' and now() - interval '7 days'),
      'invitedStay7', (select case when count(*) = 0 then null else round(100.0 * count(*) filter (where last_seen > created_at + interval '7 days') / count(*), 1) end from profiles where invited_by is not null and created_at < now() - interval '7 days')
    )
  ) into r;
  return r;
end $$;
revoke all on function public.admin_stats(int) from public, anon, authenticated;
grant execute on function public.admin_stats(int) to service_role;

-- Zamanlanmis temizlik (pg_cron varsa). Yoksa sunucu bu islemleri firsat buldukca calistirir.
do $$ begin
  begin
    create extension if not exists pg_cron;
    perform cron.schedule('ludora-cleanup-rooms', '*/15 * * * *', 'select public.cleanup_rooms()');
    perform cron.schedule('ludora-cleanup-social', '17 3 * * *', 'select public.cleanup_social()');
  exception when others then raise notice 'pg_cron kullanilamadi: %', sqlerrm;
  end;
end $$;

-- Beceri puani (ELO): her oyuncunun her oyunda ayri puani. Hizli oyunda esit seviyedeki rakipler eslesir.
create table if not exists public.ratings (
  user_id uuid not null references public.profiles(id) on delete cascade,
  game text not null,
  rating int not null default 1200,
  games int not null default 0,
  updated_at timestamptz not null default now(),
  primary key (user_id, game)
);
create index if not exists ratings_game_rating on public.ratings (game, rating desc);
alter table public.ratings enable row level security;
drop policy if exists ratings_read on public.ratings;
create policy ratings_read on public.ratings for select using (true);

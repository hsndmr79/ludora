-- Gelisim paketi: cipi bitene gunluk destek, telefona bildirim, oyun sonu ozeti.
-- Tekrar calistirilabilir (idempotent).

-- Gunluk destek: son alinma ani
alter table public.profiles add column if not exists relief_at timestamptz;

-- Oyun sonu ozeti: koltuk basina en iyi hamle ve oyun puani (gizli bilgi icermez)
alter table public.rooms add column if not exists highlights jsonb;

-- Telefona bildirim abonelikleri (cihaz basina bir satir). Sadece sunucu okur/yazar.
create table if not exists public.push_subscriptions (
  endpoint text primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  p256dh text not null,
  auth text not null,
  -- Bildirim yazilari oyuncunun dilinde (istemci gonderir)
  texts jsonb not null default '{}'::jsonb,
  -- Uygulama su an ekranda mi: ekrandaysa bildirim gonderilmez
  visible boolean not null default true,
  last_turn_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists push_subscriptions_user_idx on public.push_subscriptions (user_id);

-- Bildirim imza anahtari: ilk kullanimda sunucu uretir (elle gizli anahtar girmek gerekmez)
create table if not exists public.push_keys (
  id int primary key default 1 check (id = 1),
  public_key text not null,
  private_jwk jsonb not null,
  created_at timestamptz not null default now()
);

alter table public.push_subscriptions enable row level security;
alter table public.push_keys enable row level security;
revoke all on public.push_subscriptions, public.push_keys from authenticated, anon;
grant select, insert, update, delete on public.push_subscriptions, public.push_keys to service_role;

-- Sohbet hiz siniri ayni anda gelen isteklerde de calissin: ayni kisinin mesajlari sirayla kaydedilir,
-- bir oncekinden cok kisa sure sonra gelen mesaj veritabaninda reddedilir ('chat:slow').
-- (Test robotu yakaladi: ayni anda gonderilen 3 mesajin ucu de geciyordu.)

create or replace function public.chat_rate_guard() returns trigger
language plpgsql as $$
declare
  uid uuid;
  gap interval;
begin
  if tg_table_name = 'chat_messages' then
    uid := new.user_id; gap := interval '1200 milliseconds';
  else
    uid := new.from_id; gap := interval '800 milliseconds';
  end if;
  if uid is null then return new; end if;
  perform pg_advisory_xact_lock(hashtext(tg_table_name || ':' || uid::text));
  if tg_table_name = 'chat_messages' then
    if exists (select 1 from public.chat_messages where user_id = uid and created_at > clock_timestamp() - gap) then
      raise exception 'chat:slow' using errcode = 'P0001';
    end if;
  else
    if exists (select 1 from public.dm_messages where from_id = uid and created_at > clock_timestamp() - gap) then
      raise exception 'chat:slow' using errcode = 'P0001';
    end if;
  end if;
  new.created_at := clock_timestamp();
  return new;
end $$;

drop trigger if exists chat_rate_guard on public.chat_messages;
create trigger chat_rate_guard before insert on public.chat_messages for each row execute function public.chat_rate_guard();
drop trigger if exists dm_rate_guard on public.dm_messages;
create trigger dm_rate_guard before insert on public.dm_messages for each row execute function public.chat_rate_guard();

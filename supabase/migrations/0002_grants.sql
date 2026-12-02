-- Tablo erisim izinleri (yeni Supabase projelerinde otomatik verilmiyor).
-- Sunucu (service_role) her seyi yapabilir; oyuncular (authenticated) SADECE okuyabilir.
-- Hangi satiri okuyabilecekleri yine 0001'deki RLS politikalariyla sinirlidir.
grant usage on schema public to anon, authenticated, service_role;

grant select, insert, update, delete on public.profiles, public.rooms, public.room_seats, public.room_state, public.room_hands, public.room_private to service_role;

grant select on public.profiles, public.rooms, public.room_seats, public.room_state, public.room_hands to authenticated;
revoke insert, update, delete on public.profiles, public.rooms, public.room_seats, public.room_state, public.room_hands, public.room_private from authenticated, anon;
revoke all on public.room_private from authenticated, anon;

grant execute on function public.cleanup_rooms() to service_role;

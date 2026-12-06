-- Sezon Karti: oyuncunun bu sezonki karti (altin yol acik mi, alinan oduller).
alter table public.profiles add column if not exists pass jsonb;

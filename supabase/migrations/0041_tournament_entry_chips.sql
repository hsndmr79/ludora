-- Turnuva girisi artik cipledir. Tekrar calistirilabilir (idempotent).
-- entry_gems kalir: eskiden elmasla acilmis turnuvada ayrilan oyuncuya elmasi geri odenir. Yeni turnuvada hep 0'dir.
alter table public.tournaments add column if not exists entry_chips bigint not null default 0 check (entry_chips >= 0);

-- Guvenlik: ayni Pi odemesi icin elmas yalnizca bir kez verilebilir.
-- (wallet_apply bu kosulu ihlal ederse tum islem geri alinir.)
-- Once varsa mukerrer satin alma kayitlarini raporlamak icin:
--   select ref, count(*) from public.wallet_ledger where reason = 'purchase' group by ref having count(*) > 1;
create unique index if not exists wallet_ledger_purchase_once
  on public.wallet_ledger (ref)
  where reason = 'purchase' and ref is not null;

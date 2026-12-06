import { useEffect, useRef } from 'react';
import { isJoker, type OkeyValue, type Tile } from './tiles';

/** Eldeki okey sayisi artinca (dagitimda ya da cekince) bir kez haber verir. */
export function useOkeyArrival(hand: Tile[], okey: OkeyValue, handNo: number, onArrive: (n: number) => void) {
  const prev = useRef<{ handNo: number; n: number }>({ handNo: -1, n: 0 });
  useEffect(() => {
    const n = hand.filter((t) => isJoker(t, okey)).length;
    const p = prev.current;
    const fresh = p.handNo !== handNo;
    if ((fresh && n > 0) || (!fresh && n > p.n)) onArrive(n);
    prev.current = { handNo, n };
  }, [hand, okey, handNo]); // eslint-disable-line react-hooks/exhaustive-deps
}

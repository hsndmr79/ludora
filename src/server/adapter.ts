// Sunucu tarafi oyun adaptoru: her oyun bu arayuzu uygular.
// Bu dosya ve oyun motorlari hem tarayicida (testler) hem Supabase Edge Function'da (Deno) calisir.
import type { Rng } from '../games/cards';

export type GameId = 'pisti' | 'tavla' | 'okey' | 'okey101' | 'batak' | 'poker' | 'bilardo' | 'satranc' | 'rulet';

export class GameRuleError extends Error {}

export interface GameAdapter<S = unknown, A = unknown, C = unknown> {
  id: GameId;
  /** Istemciden gelen ayarlari dogrular ve guvenli hale getirir. */
  normalizeConfig(raw: unknown): C;
  seatsFor(config: C): number;
  init(config: C, rng: Rng): S;
  /** Kurallara uygun degilse GameRuleError firlatir. */
  act(state: S, seat: number, action: A, rng: Rng): S;
  /** Herkesin gorebilecegi durum (gizli bilgi yok). prev: animasyon icin onceki durum. */
  publicView(state: S, prev: S | null): unknown;
  /** Sadece o koltugun gorebilecegi bilgi (eli). */
  privateView(state: S, seat: number): unknown;
  /** Su an kimden hamle bekleniyor (yoksa null). */
  turnOf(state: S): number | null;
  /** Bot ya da sure dolunca otomatik hamle. */
  /** level: salona gore bot gucu (Acemi salonunda daha kolay). */
  botAction(state: S, seat: number, rng: Rng, level?: 'easy' | 'normal'): A;
  /** El arasi gibi bekleme durumunda sunucunun kendiliginden ilerletmesi (yoksa null). */
  autoAdvance(state: S, rng: Rng): S | null;
  isOver(state: S): boolean;
  /** Oyun bittiginde kazanan koltuklar (takimda iki koltuk; berabere/yoksa bos). */
  winners(state: S): number[];
  /** Oyun berabere bitti mi (beraberligi olan oyunlar): giris cipleri geri verilir. */
  isDraw?(state: S): boolean;
  /** Hamleyle olusan ozel anlar (pisti, okey ile bitis, mars): gorev/basarim sayaclari icin. */
  tally?(prev: S | null, next: S): { seat: number; key: 'pisti' | 'okeyFinish' | 'mars' }[];
}

// Yapay zeka ayri is parcaciginda dusunur: ekran (animasyon, surukleme) donmaz.
import { bestMove, type Level } from './ai';

self.onmessage = (e: MessageEvent<{ id: number; fen: string; level: Level }>) => {
  const { id, fen, level } = e.data;
  const r = bestMove(fen, level);
  (self as unknown as Worker).postMessage({ id, uci: r?.uci ?? null });
};

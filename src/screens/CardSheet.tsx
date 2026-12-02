import { createDeck } from '../games/cards';
import { PlayingCard } from '../ui/cards/PlayingCard';

/** Tasarim onizlemesi: adresin sonuna #kartlar yazinca tum kartlari gosterir. */
export function CardSheet() {
  const deck = createDeck();
  return (
    <main className="cardsheet">
      <div className="cardsheet__grid">
        {deck.map((c) => (
          <PlayingCard key={c.id} card={c} />
        ))}
        <PlayingCard faceDown />
      </div>
    </main>
  );
}

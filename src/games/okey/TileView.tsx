import { memo } from 'react';
import { isJoker, type Color, type OkeyValue, type Tile } from './tiles';

/** Renk korleri icin her renkte farkli kucuk sekil. */
export function ColorMark({ color }: { color: Color }) {
  const fill = `var(--oc${color})`;
  return (
    <svg className="otile__mark" viewBox="0 0 10 10" aria-hidden="true">
      {color === 0 && <circle cx="5" cy="5" r="4" fill={fill} />}
      {color === 1 && <rect x="1.2" y="1.2" width="7.6" height="7.6" rx="1" fill={fill} />}
      {color === 2 && <path d="M5 0.8 L9.4 9 L0.6 9 Z" fill={fill} />}
      {color === 3 && <path d="M5 0.6 L9.4 5 L5 9.4 L0.6 5 Z" fill={fill} />}
    </svg>
  );
}

interface Props {
  tile?: Tile | null;
  okey: OkeyValue;
  faceDown?: boolean;
  className?: string;
}

export const TileView = memo(function TileView({ tile, okey, faceDown, className }: Props) {
  if (faceDown || !tile) {
    return (
      <span className={`otile otile--back ${className ?? ''}`} aria-hidden="true">
        <i className="otile__backmark">L</i>
      </span>
    );
  }
  if (tile.fake) {
    return (
      <span className={`otile otile--fake ${className ?? ''}`} aria-label="sahte okey">
        <svg viewBox="0 0 20 20" className="otile__fakeicon" aria-hidden="true">
          <g fill="#2f8c6e">
            <circle cx="10" cy="5.2" r="4" />
            <circle cx="10" cy="14.8" r="4" />
            <circle cx="5.2" cy="10" r="4" />
            <circle cx="14.8" cy="10" r="4" />
          </g>
          <circle cx="10" cy="10" r="2.4" fill="#d9ae4f" />
        </svg>
      </span>
    );
  }
  const joker = isJoker(tile, okey);
  // Okey: on yuz yerine kapali, altin "OKEY" tasi - oyuncu eline okey geldigini hemen fark etsin
  if (joker) {
    return (
      <span className={`otile otile--okeyface ${className ?? ''}`} aria-label="okey">
        <i className="otile__okeystar">★</i>
        <b className="otile__okeytxt">OKEY</b>
      </span>
    );
  }
  return (
    <span className={`otile c${tile.color} ${joker ? 'otile--okey' : ''} ${className ?? ''}`} aria-label={`${tile.num}`}>
      <b className="otile__num">{tile.num}</b>
      <ColorMark color={tile.color} />
      {joker && <i className="otile__star">★</i>}
    </span>
  );
});

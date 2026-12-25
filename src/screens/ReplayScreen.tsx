// Mac tekrari: biten maci hamle hamle yeniden oynatir. Masa, izleyici gibi yalnizca bakilan canli masadir;
// durum sunucu yerine kayittan gelir. Oyuncu yalnizca kendi elini gorur.
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { callGame } from '../net/supabase';
import type { RoomLive } from '../net/rooms';
import { OnlineBoard, type BoardGame } from '../online/OnlineBoard';
import { SpectatingContext } from '../online/spectating';
import { buildSteps, hasSpeed, stepDelay, type ReplayFrame } from '../server/replay';
import { GameOrientation } from '../ui/GameOrientation';

interface ReplayData {
  id: string;
  game: BoardGame;
  config: any;
  seats: { seat: number; name: string | null; bot: boolean; user: string | null }[];
  seat: number;
  result: any;
  at: string;
  frames: ReplayFrame[];
}

const SPEEDS = [1, 2, 4];
/** Kayit, oyun bittikten hemen sonra yaziliyor: ilk istekte yoksa biraz sonra yeniden sorulur. */
const RETRIES = 3;

export default function ReplayScreen({ id, onExit }: { id: string; onExit: () => void }) {
  const { t } = useTranslation();
  const [data, setData] = useState<ReplayData | null>(null);
  const [failed, setFailed] = useState<'gone' | 'net' | null>(null);

  useEffect(() => {
    let live = true;
    let timer = 0;
    const load = (left: number) =>
      callGame<ReplayData>('replay', { roomId: id })
        .then((r) => live && setData(r))
        .catch((e: any) => {
          if (!live) return;
          if (left > 0) timer = window.setTimeout(() => load(left - 1), 1200);
          else setFailed(e?.status === 404 ? 'gone' : 'net');
        });
    load(RETRIES);
    return () => {
      live = false;
      window.clearTimeout(timer);
    };
  }, [id]);

  if (data) return <Player data={data} onExit={onExit} />;
  return (
    <>
      <GameOrientation active />
      <main className="home">
        <p className={failed ? 'home__note' : 'field__hint'}>{failed ? t(failed === 'gone' ? 'replay.gone' : 'online.failed') : t('online.loading')}</p>
        <button className="btn btn--ghost" onClick={onExit}>
          {t('common.back')}
        </button>
      </main>
    </>
  );
}

function Player({ data, onExit }: { data: ReplayData; onExit: () => void }) {
  const { t } = useTranslation();
  const steps = useMemo(() => buildSteps(data.frames), [data]);
  const last = steps.length - 1;
  const [at, setAt] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [speed, setSpeed] = useState(1);
  /** Sicrama: masa bastan kurulur, aradaki hamleler canlandirilmaz. */
  const [jump, setJump] = useState(0);
  const atRef = useRef(at);
  atRef.current = at;

  const go = useCallback(
    (to: number) => {
      const n = Math.max(0, Math.min(last, to));
      if (n !== atRef.current + 1) setJump((j) => j + 1);
      setAt(n);
    },
    [last],
  );

  useEffect(() => {
    if (!playing) return;
    if (at >= last) {
      setPlaying(false);
      return;
    }
    const wait = stepDelay(data.game, steps[at], steps[at - 1] ?? null) / (hasSpeed(data.game) ? speed : 1);
    const timer = window.setTimeout(() => setAt(at + 1), wait);
    return () => window.clearTimeout(timer);
  }, [playing, at, last, speed, steps, data.game]);

  // Hamle dugmeleri gizlenir, masa kumanda seridine yer birakir
  useEffect(() => {
    const el = document.documentElement;
    el.dataset.watching = '1';
    el.dataset.replay = '1';
    return () => {
      delete el.dataset.watching;
      delete el.dataset.replay;
    };
  }, []);

  const live = useMemo<RoomLive>(() => {
    const done = at === last;
    return {
      room: { id: data.id, game: data.game, config: data.config, seats: data.seats.length, status: 'finished', host: '', is_private: false, bots_at: data.at, created_at: data.at, result: done ? data.result : null },
      seats: data.seats.map((s) => ({ room_id: data.id, seat: s.seat, user_id: s.user, name: s.name, is_bot: s.bot })),
      pub: steps[at].pub,
      version: at,
      deadline: null,
      hand: steps[at].hand,
      mySeat: data.seat,
      userId: null,
      gone: false,
    };
  }, [data, steps, at, last]);

  // Masa tam ekran icin cizilir; kumanda seridi eli ortmesin diye bir miktar kucultulur
  const stage = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState({ w: 0, k: 1 });
  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    const measure = () => {
      const full = el.parentElement!.clientHeight;
      if (full) setFit({ w: el.clientWidth, k: el.clientHeight / full });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const fitStyle = fit.w ? ({ width: fit.w / fit.k, transform: `scale(${fit.k})`, '--gw': `${fit.w / fit.k}px` } as React.CSSProperties) : undefined;

  // Masanin kendi geri dugmesi "oyundan cikilsin mi?" sormadan tekrari kapatir
  const back = t('common.back');
  const onBoardClick = (e: React.MouseEvent) => {
    const btn = (e.target as HTMLElement).closest('button');
    if (btn?.getAttribute('aria-label') !== back) return;
    e.stopPropagation();
    onExit();
  };

  const toggle = () => {
    if (!playing && at >= last) go(0);
    setPlaying(!playing);
  };
  const step = (d: number) => {
    setPlaying(false);
    go(at + d);
  };

  return (
    <SpectatingContext.Provider value>
      <GameOrientation active />
      <div className="replayframe">
        <div className="replaystage" ref={stage} onClickCapture={onBoardClick}>
          <div className="replaystage__in" style={fitStyle}>
            <Suspense fallback={null}>
              <OnlineBoard key={jump} game={data.game} live={live} roomId={data.id} onExit={onExit} />
            </Suspense>
          </div>
        </div>
      </div>
      <div className="replaybar" role="group" aria-label={t('replay.title')} dir="ltr">
        <button className="replaybar__btn" onClick={() => step(-1)} disabled={at === 0} aria-label={t('replay.prev')}>
          <Icon d="M7 5v14M19 5l-9 7 9 7z" />
        </button>
        <button className="replaybar__btn is-main" onClick={toggle} aria-label={t(playing ? 'replay.pause' : 'replay.play')}>
          <Icon d={playing ? 'M8 5v14M16 5v14' : 'M8 5l11 7-11 7z'} />
        </button>
        <button className="replaybar__btn" onClick={() => step(1)} disabled={at === last} aria-label={t('replay.next')}>
          <Icon d="M17 5v14M5 5l9 7-9 7z" />
        </button>
        <input
          type="range"
          min={0}
          max={last}
          value={at}
          onChange={(e) => {
            setPlaying(false);
            go(Number(e.target.value));
          }}
          aria-label={t('replay.step', { n: at + 1, of: steps.length })}
        />
        <span className="replaybar__at">
          {at + 1}/{steps.length}
        </span>
        {hasSpeed(data.game) && (
          <button className="replaybar__speed" onClick={() => setSpeed(SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length])} aria-label={t('replay.speed')}>
            {speed}×
          </button>
        )}
        <button className="replaybar__btn" onClick={onExit} aria-label={t('common.close')}>
          <Icon d="M6 6l12 12M18 6L6 18" />
        </button>
      </div>
    </SpectatingContext.Provider>
  );
}

function Icon({ d }: { d: string }) {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
      <path d={d} fill={d.includes('z') ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

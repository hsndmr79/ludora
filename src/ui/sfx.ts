// Oyun sesleri: kayitlar (Kenney CC0 + Ludora ses kutuphanesi) /sfx klasorunden, WebAudio ile calinir.
// Dosyalar ilk sesten once arka planda yuklenir; yuklenmemisse eski yapay ses calar.
import { isSoundOn } from '../net/settings';

let ctx: AudioContext | null = null;
const ac = () => {
  if (!ctx) {
    const C = (window.AudioContext || (window as any).webkitAudioContext) as typeof AudioContext | undefined;
    if (!C) return null;
    ctx = new C();
  }
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  return ctx;
};

function noise(dur: number, freq: number, gain: number, type: BiquadFilterType = 'bandpass') {
  const a = ac();
  if (!a) return;
  const len = Math.floor(a.sampleRate * dur);
  const buf = a.createBuffer(1, len, a.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 2;
  const src = a.createBufferSource();
  src.buffer = buf;
  const f = a.createBiquadFilter();
  f.type = type;
  f.frequency.value = freq;
  const g = a.createGain();
  g.gain.value = gain;
  src.connect(f).connect(g).connect(a.destination);
  src.start();
}

function tone(freq: number, dur: number, gain = 0.08, type: OscillatorType = 'sine', at = 0) {
  const a = ac();
  if (!a) return;
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = type;
  o.frequency.value = freq;
  const t0 = a.currentTime + at;
  g.gain.setValueAtTime(0, t0);
  g.gain.linearRampToValueAtTime(gain, t0 + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g).connect(a.destination);
  o.start(t0);
  o.stop(t0 + dur + 0.02);
}

export type Sfx =
  | 'card' // kart masaya atildi
  | 'cardDraw' // kart cekildi / dagitildi
  | 'cardTake' // yerdeki kartlar toplandi
  | 'shuffle' // deste karildi
  | 'tile' // tas masaya atildi
  | 'tileDraw' // tas cekildi
  | 'tileLay' // per acildi / isleme
  | 'tileShuffle' // taslar karildi
  | 'dice'
  | 'checker'
  | 'chip'
  | 'turn' // sira sende
  | 'win' // oyunu / eli kazandin
  | 'lose' // oyunu / eli kaybettin
  | 'handEnd' // el bitti (kazanan yok ya da belli degil), berabere
  | 'pisti'
  | 'notify'
  | 'gift'
  | 'cue' // bilardo istakasi
  | 'thunder'; // rulet simsegi

// Her ses icin birkac kayit: ayni ses ust uste tekdüze duyulmasin diye rastgele secilir.
// fixed: melodili sesler hep ayni perdede calar.
const FILES: Partial<Record<Sfx, { files: string[]; gain: number; fixed?: boolean }>> = {
  card: { files: ['card-place-1', 'card-place-2', 'card-place-3'], gain: 0.8 },
  cardDraw: { files: ['card-slide-1', 'card-slide-2', 'card-slide-3'], gain: 0.7 },
  cardTake: { files: ['card-shove-1', 'card-shove-2'], gain: 0.8 },
  shuffle: { files: ['card-shuffle'], gain: 0.7 },
  tile: { files: ['tile-place-1', 'tile-place-2', 'tile-place-3'], gain: 0.8 },
  tileDraw: { files: ['tile-draw-1', 'tile-draw-2'], gain: 0.6 },
  tileLay: { files: ['tile-lay-1', 'tile-lay-2'], gain: 0.75 },
  tileShuffle: { files: ['tile-shuffle'], gain: 0.6 },
  dice: { files: ['dice-throw-1', 'dice-throw-2', 'dice-throw-3'], gain: 0.85 },
  checker: { files: ['checker-1', 'checker-2', 'checker-3'], gain: 0.85 },
  chip: { files: ['chip-1', 'chip-2'], gain: 0.7 },
  win: { files: ['win'], gain: 0.4, fixed: true },
  lose: { files: ['lose'], gain: 0.3, fixed: true },
  handEnd: { files: ['hand-end'], gain: 0.3, fixed: true },
  gift: { files: ['gift'], gain: 0.3, fixed: true },
  notify: { files: ['notify'], gain: 0.25, fixed: true },
  cue: { files: ['cue-1', 'cue-2'], gain: 0.9 },
  thunder: { files: ['thunder-1', 'thunder-2', 'thunder-3'], gain: 0.5 },
};

const buffers = new Map<string, AudioBuffer>();
let loading: Promise<void> | null = null;

/** Ses dosyalarini arka planda yukler (ilk dokunusta cagrilir). */
export function preloadSfx() {
  if (loading) return loading;
  const a = ac();
  if (!a) return Promise.resolve();
  const names = new Set(Object.values(FILES).flatMap((v) => v!.files));
  loading = Promise.all(
    [...names].map(async (n) => {
      try {
        const res = await fetch(`/sfx/${n}.mp3`);
        if (!res.ok) return;
        const buf = await a.decodeAudioData(await res.arrayBuffer());
        buffers.set(n, buf);
      } catch {
        /* dosya yoksa yapay ses kullanilir */
      }
    }),
  ).then(() => {});
  return loading;
}

function playFile(s: Sfx, k = 1): boolean {
  const spec = FILES[s];
  const a = ac();
  if (!spec || !a) return false;
  const ready = spec.files.filter((f) => buffers.has(f));
  if (!ready.length) return false;
  const src = a.createBufferSource();
  src.buffer = buffers.get(ready[Math.floor(Math.random() * ready.length)])!;
  if (!spec.fixed) src.playbackRate.value = 0.96 + Math.random() * 0.08; // hafif dogal farklilik
  const g = a.createGain();
  g.gain.value = spec.gain * k;
  src.connect(g).connect(a.destination);
  src.start();
  return true;
}

function synth(s: Sfx) {
  switch (s) {
    case 'card':
    case 'cardDraw':
    case 'cardTake':
    case 'shuffle':
      noise(0.08, 2400, 0.25);
      break;
    case 'tile':
    case 'tileDraw':
    case 'tileLay':
    case 'tileShuffle':
      noise(0.05, 1500, 0.35, 'lowpass');
      tone(900, 0.05, 0.03, 'triangle');
      break;
    case 'checker':
      noise(0.06, 700, 0.4, 'lowpass');
      break;
    case 'dice':
      for (let i = 0; i < 4; i++) setTimeout(() => noise(0.04, 1200 + i * 200, 0.3), i * 70);
      break;
    case 'chip':
      tone(1800, 0.07, 0.05, 'triangle');
      tone(2400, 0.06, 0.04, 'triangle', 0.05);
      break;
    case 'turn':
      // Kisa uyari zili: iki vurus "ding-ding" (zil tinisi icin uyumsuz ust tonlar)
      for (const at of [0, 0.28]) {
        tone(1318, 0.9, 0.11, 'sine', at);
        tone(1318 * 2.76, 0.45, 0.035, 'sine', at);
        tone(1318 * 5.4, 0.2, 0.015, 'sine', at);
      }
      break;
    case 'pisti':
      [660, 880, 1100].forEach((f, i) => tone(f, 0.12, 0.06, 'triangle', i * 0.07));
      break;
    case 'win':
      [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.22, 0.07, 'triangle', i * 0.11));
      break;
    case 'lose':
      [415, 294, 208].forEach((f, i) => tone(f, 0.24, 0.06, 'triangle', i * 0.12));
      break;
    case 'handEnd':
      [659, 880].forEach((f, i) => tone(f, 0.18, 0.05, 'triangle', i * 0.1));
      break;
    case 'cue':
      noise(0.03, 1400, 0.35);
      tone(520, 0.05, 0.05, 'triangle');
      break;
    case 'thunder':
      noise(1.1, 140, 0.7, 'lowpass');
      tone(55, 0.9, 0.12, 'sine');
      break;
    case 'gift':
      [988, 1319].forEach((f, i) => tone(f, 0.15, 0.05, 'sine', i * 0.08));
      break;
    case 'notify':
      tone(880, 0.1, 0.05);
      tone(1320, 0.12, 0.04, 'sine', 0.09);
      break;
  }
}

export function play(s: Sfx) {
  if (!isSoundOn()) return;
  try {
    void preloadSfx();
    if (s === 'pisti') playFile('cardTake');
    if (s === 'turn' || !playFile(s)) synth(s);
  } catch {
    /* ses calinamazsa oyun etkilenmez */
  }
}

/** Bilardo sesleri: istaka vurusu dosyadan; top-top tik, bant ve cebe dusme yapay. k = siddet 0..1 */
export function playPool(kind: 'ball' | 'rail' | 'cue' | 'pocket', k = 0.5) {
  if (!isSoundOn()) return;
  try {
    const v = Math.max(0.05, Math.min(1, k));
    if (kind === 'ball') {
      // sert, parlak "tik": kisa yuksek ton + cok kisa gurultu
      tone(2600 + Math.random() * 500, 0.045, 0.06 * v, 'sine');
      tone(4100, 0.03, 0.025 * v, 'triangle');
      noise(0.02, 3200, 0.25 * v);
    } else if (kind === 'rail') noise(0.06, 260, 0.35 * v, 'lowpass');
    else if (kind === 'cue') {
      void preloadSfx();
      if (!playFile('cue', v)) {
        noise(0.03, 1400, 0.35 * v);
        tone(520, 0.05, 0.05 * v, 'triangle');
      }
    } else {
      // cep: bos tok ses + hafif tıngırtı
      tone(140, 0.18, 0.12, 'sine');
      noise(0.12, 500, 0.3, 'lowpass');
      tone(900, 0.06, 0.03, 'triangle', 0.12);
    }
  } catch {
    /* ses calinamazsa oyun etkilenmez */
  }
}

// Tarayici sesi ancak bir dokunustan sonra acar: ilk dokunusta dosyalari yukle.
if (typeof window !== 'undefined') {
  const first = () => {
    if (isSoundOn()) void preloadSfx();
    window.removeEventListener('pointerdown', first);
  };
  window.addEventListener('pointerdown', first);
}

/** Rulet sesleri: simsek gurlemesi dosyadan; top tikirtisi ve cebe dusus yapay. */
export function playRulet(kind: 'tick' | 'drop' | 'thunder', k = 0.5) {
  if (!isSoundOn()) return;
  try {
    const v = Math.max(0.05, Math.min(1, k));
    if (kind === 'tick') {
      tone(2200 + Math.random() * 400, 0.03, 0.035 * v, 'triangle');
      noise(0.015, 3000, 0.12 * v);
    } else if (kind === 'drop') {
      tone(1800, 0.06, 0.06, 'sine');
      noise(0.05, 2400, 0.25);
      tone(900, 0.08, 0.04, 'triangle');
    } else {
      noise(0.08, 3500, 0.5, 'highpass');
      play('thunder');
    }
  } catch {
    /* ses calinamazsa oyun etkilenmez */
  }
}

/** Satranc sesleri: tas (gercek ahsap kayit), alma, sah, rok. */
export function playChess(kind: 'move' | 'capture' | 'check' | 'castle') {
  if (!isSoundOn()) return;
  try {
    if (kind === 'move') play('checker');
    else if (kind === 'castle') {
      play('checker');
      window.setTimeout(() => play('checker'), 110);
    } else if (kind === 'capture') {
      play('checker');
      noise(0.08, 900, 0.35, 'lowpass');
      tone(180, 0.09, 0.08, 'triangle');
    } else {
      play('checker');
      tone(880, 0.12, 0.06, 'sine');
      tone(1320, 0.16, 0.05, 'sine', 0.08);
    }
  } catch {
    /* ses calinamazsa oyun etkilenmez */
  }
}

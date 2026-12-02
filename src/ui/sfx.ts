// Hafif ses efektleri: dosya indirmeden WebAudio ile uretilir (kart, zar, pul, tas, cip, kutlama).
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

export type Sfx = 'card' | 'dice' | 'checker' | 'tile' | 'chip' | 'win' | 'pisti' | 'notify' | 'gift';

export function play(s: Sfx) {
  if (!isSoundOn()) return;
  try {
    switch (s) {
      case 'card':
        noise(0.08, 2400, 0.25);
        break;
      case 'tile':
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
      case 'pisti':
        [660, 880, 1100].forEach((f, i) => tone(f, 0.12, 0.06, 'triangle', i * 0.07));
        break;
      case 'win':
        [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.22, 0.07, 'triangle', i * 0.11));
        break;
      case 'gift':
        [988, 1319].forEach((f, i) => tone(f, 0.15, 0.05, 'sine', i * 0.08));
        break;
      case 'notify':
        tone(880, 0.1, 0.05);
        tone(1320, 0.12, 0.04, 'sine', 0.09);
        break;
    }
  } catch {
    /* ses calinamazsa oyun etkilenmez */
  }
}

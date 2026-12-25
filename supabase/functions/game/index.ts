// Ludora "game" Edge Function (Deno).
// Tum masa ve hamle islemleri buradan gecer; kurallar sunucuda uygulanir (istemciye guvenilmez).
// Islemler: create, join, leave, act, tick
// @ts-nocheck  (Deno ortami; tarayici TypeScript ayarlari burada gecerli degil)
import { admin, cors, json, HttpError, getOrCreateProfile, isVip, profileOut, requireUser, dailyOf, gate, privacyOf, track, getConfig, freeTableNo } from './lib.ts';
import { SOCIAL_OPS } from './social.ts';
import { PROGRESS_OPS, settlePlayer, closeSeasonIfNeeded } from './progress.ts';
import { SHOP_OPS, birthdayCheck, vipCheck } from './shop.ts';
import { purgeDeletedAccounts } from './account.ts';
import { ADMIN_OPS, translateOp } from './admin.ts';
import { EXTRA_OPS, reliefOf } from './extras.ts';
import { notify, PUSH_OPS } from './push.ts';
import { BUG_OPS, recordServerError, logMove } from './bugs.ts';
import { cleanupReplays, finishReplay, recordFrame, REPLAY_OPS } from './replay.ts';
import { sendWeeklyIfNeeded } from './weekly.ts';
import { communityOps, advanceTournament, addClubPoint, closeClubWeekIfNeeded } from './community.ts';
import {
  ADAPTERS,
  ELO_START,
  eloDeltas,
  BETWEEN_HANDS_SECONDS,
  BOT_DELAY_MS,
  canEnterSalon,
  clampStake,
  payouts,
  salonOf,
  XP_PLAY,
  XP_WIN,
  checkDaily,
  claimDaily,
  clampTz,
  chestFor,
  openChest,
  chestView,
  cleanName,
  cryptoRng,
  emptyDaily,
  GameRuleError,
  isAvatar,
  levelOf,
  localDate,
  START_CHIPS,
  TURN_SECONDS,
  validateNickname,
  welcomeBack,
  displayName,
  weekKey,
  mergeHighlights,
  newSeries,
  recordMatch,
  seriesLength,
} from '../_shared/games.js';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const BOT_NAMES = ['Mira', 'Kaan', 'Leo', 'Ada', 'Deniz', 'Ece'];
let seasonChecked = '';
async function sha256(text: string) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
let clubWeekChecked = '';
let purgeChecked = '';
let weeklyChecked = '';
/** Bu kadar sure "buradayim" demeyen oyuncunun yerine hemen bot gecer (sonuc yine o oyuncuya yazilir). */
/** Bu kadar sure sinyal gelmeyen oyuncunun yerine bot gecer (telefonda kisa kopmalar olagan: hemen degil). */
const DISCONNECT_MS = 45_000;
/** Masa dolunca 10 sn geri sayim; sayim bitince oyun kendiliginden baslar (biri kalkarsa sayim durur). */
const READY_MS = 10_000;
/** Oyun bittikten sonra "Devam Et" icin taninan sure (istemci 15 sn gosterir; ag gecikmesi payi). */
const CONTINUE_MS = 45_000;

/** Baglantisi kopan oyuncunun yerine bot oturtur; oyuncu "away" olarak koltukta kayitli kalir (geri donebilir). */
async function makeAway(roomId: string, seat: any, game: string) {
  const { data: upd } = await admin
    .from('room_seats')
    .update({ is_bot: true, name: `${seat.name ?? BOT_NAMES[seat.seat % BOT_NAMES.length]} (Bot)`, user_id: null, away_user: seat.user_id, away_name: seat.name })
    .eq('room_id', roomId)
    .eq('seat', seat.seat)
    .eq('user_id', seat.user_id)
    .select('seat');
  if (!upd?.length) return;
  await admin.from('room_hands').delete().eq('room_id', roomId).eq('user_id', seat.user_id);
  await penalizeFairPlay(seat.user_id, 1);
  await track(seat.user_id, 'abandon', { reason: 'disconnect' }, game);
}

/** Masa doldu: tek gercek oyuncu varsa hemen baslar, yoksa 10 sn geri sayim baslar. */
async function beginReady(room: any, seats: any[]) {
  const humans = seats.filter((s) => s.user_id && !s.is_bot);
  if (humans.length <= 1 || room.tournament_id) return startGame(room, seats);
  await admin
    .from('rooms')
    .update({ ready_at: new Date(Date.now() + READY_MS).toISOString(), ready_seats: [], updated_at: new Date().toISOString() })
    .eq('id', room.id)
    .eq('status', 'waiting')
    .is('ready_at', null);
}

/** Oyun ortasinda masadan cikan oyuncu hukmen kaybeder; iki kisilik masada oyun hemen biter. */
async function forfeitDuel(room: any, leaver: any) {
  const priv = await loadPrivate(room.id);
  const { data: claimed } = await admin.from('rooms').update({ status: 'finished', updated_at: new Date().toISOString() }).eq('id', room.id).eq('status', 'playing').select('id');
  if (!claimed?.length) return;
  await settle(room.id, priv?.state ?? null, { winners: [1 - leaver.seat], forfeit: leaver.seat, leaver });
}

async function penalizeFairPlay(userId: string, n: number) {
  const { data: p } = await admin.from('profiles').select('fair_play').eq('id', userId).single();
  if (p) await admin.from('profiles').update({ fair_play: Math.max(0, (p.fair_play ?? 100) - n) }).eq('id', userId);
}

async function loadRoom(roomId: string) {
  const { data: room } = await admin.from('rooms').select('*').eq('id', roomId).single();
  if (!room) throw new HttpError(404, 'room not found');
  const { data: seats } = await admin.from('room_seats').select('*').eq('room_id', roomId).order('seat');
  return { room, seats: seats ?? [] };
}

async function loadPrivate(roomId: string) {
  const { data } = await admin.from('room_private').select('*').eq('room_id', roomId).single();
  return data as { room_id: string; version: number; state: any } | null;
}

/** Yeni durumu yazar (iyimser surum kontrolu). Basarisizsa false. */
async function saveState(room: any, seats: any[], prevVersion: number, state: any, prevState: any, move?: { seat: number | null; by: string; action: unknown }) {
  const adapter = ADAPTERS[room.game];
  const version = prevVersion + 1;
  const { data: upd } = await admin
    .from('room_private')
    .update({ version, state })
    .eq('room_id', room.id)
    .eq('version', prevVersion)
    .select('room_id');
  if (!upd || upd.length === 0) return false;
  await Promise.all([move ? logMove(room.id, version, move.seat, move.by, move.action) : null, recordFrame(room, seats, version, prevState, state)]);
  const marks = adapter.tally ? adapter.tally(prevState, state) : [];
  if (marks.length) {
    const { data: r } = await admin.from('rooms').select('tally').eq('id', room.id).single();
    const tally = { ...(r?.tally ?? {}) };
    for (const m of marks) {
      const k = String(m.seat);
      tally[k] = { ...(tally[k] ?? {}), [m.key]: ((tally[k] ?? {})[m.key] ?? 0) + 1 };
    }
    await admin.from('rooms').update({ tally }).eq('id', room.id);
  }
  // Oyun sonu ozeti: koltuk basina en iyi hamle (sadece degisince yazilir)
  const over = adapter.isOver(state);
  const hl = mergeHighlights(room.highlights, room.game, prevState, state, over);
  if (hl) await admin.from('rooms').update({ highlights: hl }).eq('id', room.id);
  const turn = adapter.turnOf(state);
  const turnSeat = seats.find((s) => s.seat === turn);
  let deadline: string | null = null;
  if (turn !== null && turnSeat && turnSeat.auto && !turnSeat.is_bot) {
    // Oyunu bota devreden oyuncu: kisa bir sure sonra istemcinin durtmesiyle bot onun yerine oynar
    deadline = new Date(Date.now() + 1200).toISOString();
  } else if (turn !== null && turnSeat && !turnSeat.is_bot) {
    // Hamle suresi (40 sn) butun hamle icindir: ayni oyuncu devam ediyorsa (tas cekti, simdi atacak;
    // zar atti, simdi oynayacak) sure bastan baslamaz.
    if (prevState && adapter.turnOf(prevState) === turn) {
      const { data: old } = await admin.from('room_state').select('turn_deadline').eq('room_id', room.id).maybeSingle();
      if (old?.turn_deadline) deadline = old.turn_deadline;
    }
    if (!deadline) deadline = new Date(Date.now() + TURN_SECONDS * 1000).toISOString();
  }
  else if (turn === null && !adapter.isOver(state)) deadline = new Date(Date.now() + BETWEEN_HANDS_SECONDS * 1000).toISOString();
  const pub = adapter.publicView(state, prevState);
  await admin.from('room_state').upsert({ room_id: room.id, version, public: pub, turn_deadline: deadline, updated_at: new Date().toISOString() });
  const hands = seats.filter((s) => s.user_id && !s.is_bot).map((s) => ({ room_id: room.id, user_id: s.user_id, version, hand: adapter.privateView(state, s.seat) }));
  if (hands.length) await admin.from('room_hands').upsert(hands);
  // El izleyen izleyiciler (izin veren oyuncunun eli; turnuvada kapali)
  const { data: watchers } = await admin.from('room_watchers').select('user_id,hand_of').eq('room_id', room.id).not('hand_of', 'is', null);
  if (watchers?.length && !room.tournament_id) {
    const rows = [];
    for (const w of watchers) {
      const seat = seats.find((s) => s.user_id === w.hand_of && !s.is_bot);
      if (seat) rows.push({ room_id: room.id, watcher: w.user_id, version, hand: adapter.privateView(state, seat.seat) });
    }
    if (rows.length) await admin.from('watch_hands').upsert(rows);
  }
  // Sira baska bir gercek oyuncuya gecti: uygulama ekraninda degilse telefonuna haber gider
  if (turnSeat?.user_id && !turnSeat.is_bot && !turnSeat.auto && (!prevState || adapter.turnOf(prevState) !== turn)) notify(turnSeat.user_id, 'turn', { game: room.game, mode: room.config?.mode }, { roomId: room.id });
  if (over) {
    await admin.from('rooms').update({ status: 'finished', updated_at: new Date().toISOString() }).eq('id', room.id);
    await settle(room.id, state);
  }
  else await admin.from('rooms').update({ updated_at: new Date().toISOString() }).eq('id', room.id);
  // Hamleyi yapan istemci yeni durumu hemen gostersin (canli bildirim + yeniden okuma beklemesin)
  return { version, pub, deadline };
}

async function startGame(room: any, seats: any[]) {
  const adapter = ADAPTERS[room.game];
  // Sadece bir istek baslatabilir (ayni anda iki katilim olursa ikincisi bir sey yapmaz)
  const { data: claimed } = await admin
    .from('rooms')
    .update({ status: 'playing', ready_at: null, updated_at: new Date().toISOString() })
    .eq('id', room.id)
    .eq('status', 'waiting')
    .select('id');
  if (!claimed || claimed.length === 0) return;
  seats = await chargeStakes(room, seats);
  if (!seats.some((s) => s.user_id)) {
    await admin.from('rooms').update({ status: 'finished', settled: true, updated_at: new Date().toISOString() }).eq('id', room.id);
    return;
  }
  const state = adapter.init(room.config, cryptoRng);
  await admin.from('room_private').upsert({ room_id: room.id, version: 0, state });
  await saveState({ ...room, status: 'playing' }, seats, 0, state, null, { seat: null, by: 'start', action: { config: room.config, initial: state } });
  await runBots(room.id);
}

/** Oyun basinda her gercek oyuncudan giris cipi alinir. Bakiyesi yetmeyenin yerine bot oturur. */
async function chargeStakes(room: any, seats: any[]) {
  if (!room.stake) return seats;
  const out = [];
  for (const s of seats) {
    if (!s.user_id || s.is_bot) {
      out.push(s);
      continue;
    }
    const { error } = await admin.rpc('wallet_apply', { p_user: s.user_id, p_chips: -room.stake, p_gems: 0, p_reason: 'stake', p_ref: room.id });
    if (!error) {
      out.push(s);
      continue;
    }
    const bot = { ...s, user_id: null, is_bot: true, name: BOT_NAMES[s.seat % BOT_NAMES.length] };
    await admin.from('room_seats').update({ user_id: null, is_bot: true, name: bot.name }).eq('room_id', room.id).eq('seat', s.seat);
    out.push(bot);
  }
  return out;
}

/** Oyun bitince bir kez: pot (eksi kasa payi) kazananlara, XP ve istatistik herkese. */
async function settle(roomId: string, state: any, override?: { winners: number[]; forfeit?: number; leaver?: any }) {
  const { data: rows } = await admin.from('rooms').update({ settled: true }).eq('id', roomId).eq('settled', false).select('*');
  const room = rows?.[0];
  if (!room) return;
  const cfg = await getConfig();
  const adapter = ADAPTERS[room.game];
  const { data: seats } = await admin.from('room_seats').select('*').eq('room_id', roomId).order('seat');
  const winners: number[] = override?.winners ?? adapter.winners(state);
  const draw = !override && !!adapter.isDraw?.(state);
  // Baglantisi kopup yerine bot oynayan oyuncu da sonucu alir (bot kazanirsa odul, kaybederse kayip)
  const humans = (seats ?? []).filter((s) => (s.user_id && !s.is_bot) || s.away_user).map((s) => (s.user_id && !s.is_bot ? s : { ...s, user_id: s.away_user }));
  // Oyunu birakan oyuncunun koltugu bosaldi ama kaybi ve rakibinin galibiyeti gercek oyuncuya karsi sayilir
  if (override?.leaver) humans.push(override.leaver);
  // Model c: masa girisi yok, galibiyete sabit odul. Model a/b: pot (eksi kasa payi) kazananlara.
  // Berabere: kasa payi alinmaz, herkes kendi girisini geri alir.
  const pay = draw ? { pot: 0, rake: 0, prize: 0 } : cfg.economy.model === 'c' ? { pot: 0, rake: 0, prize: cfg.economy.fixedWinPrize } : payouts(room.stake, room.seats, winners, cfg.economy.rake);
  for (const s of humans) {
    const win = winners.includes(s.seat);
    if (win && pay.prize > 0) await admin.rpc('wallet_apply', { p_user: s.user_id, p_chips: pay.prize, p_gems: 0, p_reason: 'win', p_ref: roomId });
    if (draw && cfg.economy.model !== 'c' && room.stake > 0) await admin.rpc('wallet_apply', { p_user: s.user_id, p_chips: room.stake, p_gems: 0, p_reason: 'draw_refund', p_ref: roomId });
    try {
      await settlePlayer({
        userId: s.user_id,
        game: room.game,
        salon: room.salon,
        win,
        humans: humans.length,
        opponents: humans.filter((h) => h.user_id !== s.user_id).map((h) => h.user_id),
        tally: room.tally?.[String(s.seat)] ?? {},
        roomId,
        stake: room.stake,
        left: s.seat === override?.forfeit,
      });
    } catch (e) {
      console.error('settlePlayer', e);
    }
  }
  if (room.tournament_id) await advanceTournament(room, winners, seats ?? [], { startGame }).catch((e) => console.error('tournament', e));
  if (humans.length >= 2) for (const s of humans) if (winners.includes(s.seat)) await addClubPoint(s.user_id).catch(() => {});
  // Beceri puani: en az iki gercek oyuncu varsa (botlar sayilmaz). Turnuva disi masalarda.
  let elo: Record<string, { r: number; d: number }> | null = null;
  if (humans.length >= 2 && !room.tournament_id) elo = await rateGame(room, humans, winners, draw).catch((e) => (console.error('elo', e), null));
  if (pay.rake) await track(null, 'rake', { amount: pay.rake, salon: room.salon }, room.game);
  const result = { winners, stake: room.stake, ...pay, ...(draw ? { draw: true } : {}), model: cfg.economy.model, forfeit: override?.forfeit ?? null, elo };
  // Seri masasi: toplam skor sonucla ayni anda yazilir
  const series = room.series ? recordMatch(room.series, humans.map((h) => h.user_id), humans.find((h) => winners.includes(h.seat))?.user_id ?? null, override?.leaver?.user_id ?? null) : null;
  await admin.from('rooms').update({ result, ...(series ? { series } : {}) }).eq('id', roomId);
  await finishReplay(room, seats ?? [], result, override?.leaver);
}

/** ELO guncellemesi; koltuk -> { yeni puan, degisim } dondurur. onlySeat: sadece o koltugun puani yazilir (oyunu birakan). */
async function rateGame(room: any, humans: any[], winners: number[], draw = false, onlySeat: number | null = null) {
  const ids = humans.map((h) => h.user_id);
  const { data } = await admin.from('ratings').select('user_id,rating,games').eq('game', room.game).in('user_id', ids);
  const cur = new Map((data ?? []).map((r) => [r.user_id, r]));
  const teams = !!room.config?.teams;
  const players = humans.map((h) => ({
    rating: cur.get(h.user_id)?.rating ?? ELO_START,
    games: cur.get(h.user_id)?.games ?? 0,
    win: winners.includes(h.seat),
    draw,
    team: teams ? h.seat % 2 : undefined,
  }));
  const deltas = eloDeltas(players);
  const out: Record<string, { r: number; d: number }> = {};
  const now = new Date().toISOString();
  await admin.from('ratings').upsert(
    humans.flatMap((h, i) => {
      if (onlySeat !== null && h.seat !== onlySeat) return [];
      const r = Math.max(100, players[i].rating + deltas[i]);
      out[String(h.seat)] = { r, d: r - players[i].rating };
      return [{ user_id: h.user_id, game: room.game, rating: r, games: players[i].games + 1, updated_at: now }];
    }),
  );
  return out;
}

/** Beceri puanim (her oyun icin). */
async function myRatings(user: any) {
  const { data } = await admin.from('ratings').select('game,rating,games').eq('user_id', user.id);
  return { ratings: data ?? [] };
}

/** Sira bottaysa (ya da sure dolduysa) otomatik hamleleri yapar. */
async function runBots(roomId: string, maxMoves = 12) {
  for (let i = 0; i < maxMoves; i++) {
    const { room, seats } = await loadRoom(roomId);
    if (room.status !== 'playing') return;
    const priv = await loadPrivate(roomId);
    if (!priv) return;
    const adapter = ADAPTERS[room.game];
    const st = priv.state;
    const turn = adapter.turnOf(st);
    const { data: pub } = await admin.from('room_state').select('turn_deadline').eq('room_id', roomId).single();
    const expired = pub?.turn_deadline && new Date(pub.turn_deadline).getTime() <= Date.now();
    let next = null;
    let move = null;
    if (turn === null) {
      if (!expired) return;
      next = adapter.autoAdvance(st, cryptoRng);
      move = { seat: null, by: 'auto', action: null };
    } else {
      const seat = seats.find((s) => s.seat === turn);
      if (!seat) return;
      if (!seat.is_bot && !seat.auto && !expired) return;
      // Bilardo: onceki atisin canlandirmasi ekranda bitsin, sonra bot vursun
      if (seat.is_bot || seat.auto) await sleep(room.game === 'bilardo' ? Math.min(9000, (st.shot?.ms ?? 0) + 1800) : BOT_DELAY_MS);
      // Baglantisi kopan oyuncu: yerine hemen bot oynar; sonuc (kazanc/kayip) yine o oyuncuya yazilir
      if (!seat.is_bot && seat.user_id && Date.now() - new Date(seat.last_seen).getTime() > DISCONNECT_MS) {
        await makeAway(roomId, seat, room.game);
        seat.is_bot = true;
      }
      // Rulet: suresi dolan (bot olmayan) oyuncu o tur bahis koymamis sayilir
      const botMove = room.game === 'rulet' && !seat.is_bot && !seat.auto ? { type: 'bet', bets: {} } : adapter.botAction(st, turn, cryptoRng, seat.is_bot && room.salon === 'acemi' ? 'easy' : 'normal');
      next = adapter.act(st, turn, botMove, cryptoRng);
      move = { seat: turn, by: seat.is_bot ? 'bot' : seat.auto ? 'autopilot' : 'timeout', action: botMove };
    }
    if (!next) return;
    const ok = await saveState(room, seats, priv.version, next, st, move);
    if (!ok) return;
  }
}

// ---------------- Hizli oyun, izleyici, foto ----------------

const DEFAULT_CONFIGS = { pisti: { players: 2, target: 101, hands: 5 }, tavla: { matchLength: 3 }, okey: { mode: 'classic', hands: 5 }, okey101: { hands: 5, teams: false, assist: true }, batak: { hands: 5 }, poker: { players: 6 }, bilardo: {}, satranc: {}, rulet: { players: 4, rounds: 10 } };

async function areFriends(a: string, b: string) {
  const { data } = await admin.from('friends').select('user_id').eq('user_id', a).eq('friend_id', b).limit(1);
  return !!data?.length;
}

/** Hizli oyun: uygun bekleyen masayi bulur; yoksa istemci varsayilan ayarlarla yeni masa acar. */
async function quickMatch(user: any, prof: any, body: any) {
  const cfg = await getConfig();
  const game = ADAPTERS[body.game] ? body.game : 'pisti';
  const salon = salonOf(body.salon, cfg.economy.salons);
  checkSalon(salon, prof, salon.min);
  const okeyMode = body.mode === 'canak' ? 'canak' : 'classic';
  let q = admin
    .from('rooms')
    .select('*, room_seats(*)')
    .eq('game', game)
    .eq('salon', salon.id)
    .eq('status', 'waiting')
    .eq('is_private', false)
    .is('tournament_id', null)
    .lte('stake', Number(prof.chips));
  // Okey ve Canak Okey ayni oyun: sadece istenen turdeki masalar
  if (game === 'okey') q = q.eq('config->>mode', okeyMode);
  const { data: rooms } = await q.order('created_at').limit(20);
  const { data: bl } = await admin.from('blocks').select('blocker,blocked').or(`blocker.eq.${user.id},blocked.eq.${user.id}`);
  const hidden = new Set((bl ?? []).map((b) => (b.blocker === user.id ? b.blocked : b.blocker)));
  // Beceri eslestirme: bekleyen masalar, oturanlarin ortalama puani bana en yakin olandan baslayarak denenir.
  const seated = [...new Set((rooms ?? []).flatMap((r) => (r.room_seats ?? []).filter((s) => s.user_id && !s.is_bot).map((s) => s.user_id)))];
  const { data: rts } = seated.length ? await admin.from('ratings').select('user_id,rating').eq('game', game).in('user_id', [...seated, user.id]) : { data: [] };
  const rmap = new Map((rts ?? []).map((x) => [x.user_id, x.rating]));
  const mine = rmap.get(user.id) ?? ELO_START;
  const gap = (r: any) => {
    const rs = (r.room_seats ?? []).filter((s) => s.user_id && !s.is_bot).map((s) => rmap.get(s.user_id) ?? ELO_START);
    return rs.length ? Math.abs(rs.reduce((a, b) => a + b, 0) / rs.length - mine) : 0;
  };
  const ordered = [...(rooms ?? [])].sort((a, b) => Math.floor(gap(a) / 150) - Math.floor(gap(b) / 150));
  for (const r of ordered) {
    const seats = r.room_seats ?? [];
    if (seats.some((s) => s.user_id === user.id)) return { roomId: r.id };
    if (!seats.some((s) => !s.user_id && !s.is_bot)) continue;
    if (seats.some((s) => s.user_id && hidden.has(s.user_id))) continue;
    return { join: r.id };
  }
  return { create: { game, salon: salon.id, stake: salon.min, config: game === 'okey' ? { mode: okeyMode } : DEFAULT_CONFIGS[game] } };
}

/** Izleyici olarak masaya bak. handOf: eli izlenecek oyuncu (arkadas + izin ya da "elimi izle" daveti). */
async function spectate(user: any, _prof: any, body: any) {
  const { room, seats } = await loadRoom(body.roomId);
  if (!room.spectators) throw new HttpError(403, 'spec:closed');
  if (seats.some((s) => s.user_id === user.id)) throw new HttpError(409, 'spec:seated');
  let handOf = null;
  if (body.handOf) {
    if (room.tournament_id) throw new HttpError(403, 'spec:tournament');
    const target = seats.find((s) => s.user_id === body.handOf && !s.is_bot);
    if (!target) throw new HttpError(404, 'spec:notseated');
    const { data: tp } = await admin.from('profiles').select('privacy').eq('id', body.handOf).single();
    const friend = await areFriends(user.id, body.handOf);
    const since = new Date(Date.now() - 6 * 3600_000).toISOString();
    const { data: inv } = await admin.from('inbox').select('id').eq('user_id', user.id).eq('kind', 'invite').contains('data', { watch: true, from: body.handOf, roomId: room.id }).gte('created_at', since).limit(1);
    if (!(friend && tp?.privacy?.handWatch) && !inv?.length) throw new HttpError(403, 'spec:noperm');
    // Hile onlemi: izleyici masadaki baska bir oyuncuyla da arkadassa el izleme kapanir
    for (const s of seats) {
      if (s.user_id && s.user_id !== body.handOf && !s.is_bot && (await areFriends(user.id, s.user_id))) throw new HttpError(403, 'spec:conflict');
    }
    handOf = body.handOf;
  }
  await admin.from('room_watchers').upsert({ room_id: room.id, user_id: user.id, hand_of: handOf });
  if (handOf) {
    const priv = await loadPrivate(room.id);
    const seat = seats.find((s) => s.user_id === handOf);
    if (priv && seat) await admin.from('watch_hands').upsert({ room_id: room.id, watcher: user.id, version: priv.version, hand: ADAPTERS[room.game].privateView(priv.state, seat.seat) });
  }
  await track(user.id, 'spectate', { hand: !!handOf }, room.game);
  return { ok: true, handOf };
}

/** "Ustalari izle": yuksek unvanli oyuncularin masalari; arkadaslarin masalari en ustte. */
async function liveTables(user: any, _p: any, body: any) {
  const { data: rooms } = await admin
    .from('rooms')
    .select('id,game,salon,stake,seats,spectators,is_private,tournament_id,sponsor, room_seats(user_id,name,is_bot,seat)')
    .eq('status', 'playing')
    .eq('spectators', true)
    .order('updated_at', { ascending: false })
    .limit(60);
  const ids = [...new Set((rooms ?? []).flatMap((r) => r.room_seats.map((s) => s.user_id)).filter(Boolean))];
  const { data: profs } = ids.length ? await admin.from('profiles').select('id,stats,xp').in('id', ids) : { data: [] };
  const { data: fr } = await admin.from('friends').select('friend_id').eq('user_id', user.id);
  const friends = new Set((fr ?? []).map((f) => f.friend_id));
  const by = new Map((profs ?? []).map((p) => [p.id, p]));
  const list = (rooms ?? [])
    .filter((r) => !body.game || r.game === body.game)
    // Sifreli masa yabancilara listelenmez (turnuva masalari haric); masadakinin arkadasi gorur
    .filter((r) => !r.is_private || r.tournament_id || r.room_seats.some((s) => friends.has(s.user_id)))
    .map((r) => {
      const best = Math.max(0, ...r.room_seats.map((s) => by.get(s.user_id)?.stats?.[r.game]?.tw ?? 0));
      return {
        id: r.id,
        game: r.game,
        salon: r.salon,
        stake: r.stake,
        players: r.room_seats.map((s) => ({ id: s.user_id, name: s.name, bot: s.is_bot, friend: friends.has(s.user_id) })),
        bestWins: best,
        friend: r.room_seats.some((s) => friends.has(s.user_id)),
        sponsor: r.sponsor,
        tournament: !!r.tournament_id,
      };
    })
    .sort((a, b) => Number(b.friend) - Number(a.friend) || b.bestWins - a.bestWins);
  return { list };
}

/** Profil fotografi: istemci 256x256 WebP'ye kucultup gonderir; sunucu depoya yazar. */
async function setPhoto(user: any, _p: any, body: any) {
  if (body.remove) {
    await admin.from('profiles').update({ photo_url: null }).eq('id', user.id);
    return { ok: true };
  }
  const m = /^data:image\/(webp|jpeg|png);base64,([A-Za-z0-9+/=]+)$/.exec(String(body.dataUrl ?? ''));
  if (!m) throw new HttpError(422, 'photo:format');
  const bytes = Uint8Array.from(atob(m[2]), (c) => c.charCodeAt(0));
  if (bytes.length > 150_000) throw new HttpError(413, 'photo:size');
  const path = `${user.id}/${Date.now()}.${m[1] === 'jpeg' ? 'jpg' : m[1]}`;
  const { error } = await admin.storage.from('avatars').upload(path, bytes, { contentType: `image/${m[1]}`, upsert: true });
  if (error) throw new HttpError(500, 'photo:upload');
  const url = admin.storage.from('avatars').getPublicUrl(path).data.publicUrl;
  await admin.from('profiles').update({ photo_url: url, photo_ok: true }).eq('id', user.id);
  return { ok: true, url };
}

/** Masa acildiktan sonra oyuncu bekleme suresi; dolmazsa bos sandalyelere bot oturur. */
const TABLE_WAIT_MS = 15_000;
/** Seri masasina bot oturmaz: arkadas bu sure icinde gelmezse masa kapanir. */
const SERIES_WAIT_MS = 10 * 60_000;
/** Serinin sonraki macinda rakibin beklenecegi sure. */
const SERIES_NEXT_MS = 60_000;
const waitUntil = (series: unknown, ms = SERIES_WAIT_MS) => new Date(Date.now() + (series ? ms : TABLE_WAIT_MS)).toISOString();

/** Bos sandalyelere bot oturtur; masa dolarsa geri sayim baslar. */
async function fillBots(room: any) {
  // Seri iki arkadas arasinda oynanir: gelen olmadiysa masa kapanir
  if (room.series) {
    await admin.from('rooms').delete().eq('id', room.id).eq('status', 'waiting').is('ready_at', null);
    return;
  }
  const { seats } = await loadRoom(room.id);
  for (const s of seats.filter((x) => !x.user_id && !x.is_bot)) {
    await admin
      .from('room_seats')
      .update({ is_bot: true, name: `${BOT_NAMES[s.seat % BOT_NAMES.length]}` })
      .eq('room_id', room.id)
      .eq('seat', s.seat)
      .is('user_id', null);
  }
  const after = (await loadRoom(room.id)).seats;
  const { data: fresh } = await admin.from('rooms').select('status').eq('id', room.id).single();
  if (fresh?.status === 'waiting' && after.every((s) => s.user_id || s.is_bot)) await beginReady(room, after);
}

const ROOM_OPS = {
  /** Masa sahibi: beklemeden bos sandalyelere bot oturtup oyunu baslatir. */
  async fillBots(user, _p, body) {
    const { room } = await loadRoom(body.roomId);
    if (room.host !== user.id) throw new HttpError(403, 'notHost');
    if (room.status !== 'waiting' || room.ready_at) return { ok: true };
    if (room.series) throw new HttpError(409, 'series:noBots');
    await fillBots(room);
    return { ok: true };
  },

  /** Oyun bitti, "Devam Et": ayni masa numarasi ve ayarlarla yeni oyun; oyuncu ayni koltuga oturur.
   *  Ilk devam eden yeni masayi acar, digerleri ona katilir. Bos kalan koltuklar davet / lobi / bot ile dolar. */
  async continue(user, prof, body) {
    const { room, seats } = await loadRoom(body.roomId);
    if (room.status !== 'finished' || room.tournament_id) throw new HttpError(409, 'continue:closed');
    if (Date.now() - new Date(room.updated_at).getTime() > CONTINUE_MS) throw new HttpError(409, 'continue:late');
    const mine = seats.find((s) => s.user_id === user.id || s.away_user === user.id);
    if (!mine) throw new HttpError(403, 'not seated');
    const cfg = await getConfig();
    checkSalon(salonOf(room.salon, cfg.economy.salons), prof, room.stake);
    let nextId: string | null = room.next_room;
    if (!nextId) {
      const passRoom = room.pass_room ?? null;
      const { data: secret } = await admin.from('room_secrets').select('pass_hash').eq('room_id', room.id).maybeSingle();
      const { data: nr, error } = await admin
        .from('rooms')
        .insert({
          game: room.game,
          table_no: await freeTableNo(room.game, room.table_no),
          config: room.config,
          seats: room.seats,
          host: user.id,
          is_private: room.is_private,
          salon: room.salon,
          stake: room.stake,
          spectators: room.spectators !== false,
          bots_at: waitUntil(room.series, SERIES_NEXT_MS),
          // Seri surer; bittiyse ayni uzunlukta yeni seri baslar
          ...(room.series ? { series: room.series.over ? newSeries(room.series.of) : room.series } : {}),
          pass_room: secret ? (passRoom ?? room.id) : null,
        })
        .select()
        .single();
      if (error) throw new HttpError(500, error.message);
      await admin.from('room_seats').insert(Array.from({ length: room.seats }, (_, i) => ({ room_id: nr.id, seat: i, user_id: null, name: null })));
      if (secret) await admin.from('room_secrets').insert({ room_id: nr.id, pass_hash: secret.pass_hash });
      const { data: claimed } = await admin.from('rooms').update({ next_room: nr.id }).eq('id', room.id).is('next_room', null).select('id');
      if (claimed?.length) nextId = nr.id;
      else {
        // Ayni anda baska biri de acti: onunkini kullan
        await admin.from('rooms').delete().eq('id', nr.id);
        const { data: again } = await admin.from('rooms').select('next_room').eq('id', room.id).single();
        nextId = again?.next_room ?? null;
      }
    }
    if (!nextId) throw new HttpError(409, 'continue:closed');
    const next = await loadRoom(nextId);
    if (next.room.status !== 'waiting') throw new HttpError(409, 'continue:started');
    const already = next.seats.find((s) => s.user_id === user.id);
    if (already) return { roomId: nextId, seat: already.seat };
    const free = next.seats.find((s) => s.seat === mine.seat && !s.user_id && !s.is_bot) ?? next.seats.find((s) => !s.user_id && !s.is_bot);
    if (!free) throw new HttpError(409, 'continue:full');
    const name = displayName({ ...prof, privacy: privacyOf(prof) });
    const { data: taken } = await admin.from('room_seats').update({ user_id: user.id, name, last_seen: new Date().toISOString() }).eq('room_id', nextId).eq('seat', free.seat).is('user_id', null).select();
    if (!taken?.length) throw new HttpError(409, 'seat taken, try again');
    // Masa sahibi: eski masanin sahibi devam ettiyse o; yoksa ilk devam eden
    const seatedIds = new Set(next.seats.filter((s) => s.user_id).map((s) => s.user_id));
    if (user.id === room.host || !seatedIds.has(next.room.host)) await admin.from('rooms').update({ host: user.id }).eq('id', nextId);
    const after = (await loadRoom(nextId)).seats;
    if (after.every((s) => s.user_id || s.is_bot)) await beginReady(next.room, after);
    return { roomId: nextId, seat: free.seat };
  },

  /** Oyun botu: oyuncu oyunu bota devreder (on) ya da geri alir (off). Sadece o oyun icin. */
  async autopilot(user, _p, body) {
    const { room, seats } = await loadRoom(body.roomId);
    if (room.status !== 'playing') throw new HttpError(409, 'room not playing');
    const mine = seats.find((s) => s.user_id === user.id && !s.is_bot);
    if (!mine) throw new HttpError(403, 'not seated');
    const on = !!body.on;
    await admin.from('room_seats').update({ auto: on, last_seen: new Date().toISOString() }).eq('room_id', room.id).eq('seat', mine.seat);
    const priv = await loadPrivate(room.id);
    const myTurn = priv && ADAPTERS[room.game].turnOf(priv.state) === mine.seat;
    if (myTurn) {
      // Sira oyuncudaysa: devret -> bot hemen oynar; devral -> oyuncuya yeni tam hamle suresi
      const deadline = new Date(Date.now() + (on ? 0 : TURN_SECONDS * 1000)).toISOString();
      await admin.from('room_state').update({ turn_deadline: deadline }).eq('room_id', room.id);
      if (on) await runBots(room.id);
    }
    return { ok: true, on };
  },

  /** Masa sahibi masayi disaridan izlemeye acar / kapatir. */
  async setSpectators(user, _p, body) {
    const { data: room } = await admin.from('rooms').select('id,host,status,tournament_id').eq('id', body.roomId).maybeSingle();
    if (!room) throw new HttpError(404, 'room not found');
    if (room.host !== user.id) throw new HttpError(403, 'spec:notHost');
    if (room.tournament_id) throw new HttpError(403, 'spec:tournament');
    const on = !!body.on;
    await admin.from('rooms').update({ spectators: on }).eq('id', room.id);
    if (!on) {
      await admin.from('room_watchers').delete().eq('room_id', room.id);
      await admin.from('watch_hands').delete().eq('room_id', room.id);
    }
    return { ok: true, spectators: on };
  },
  quickMatch,
  myRatings,
  spectate,
  liveTables,
  setPhoto,
  async unwatch(user, _p, body) {
    await admin.from('room_watchers').delete().eq('room_id', body.roomId).eq('user_id', user.id);
    await admin.from('watch_hands').delete().eq('room_id', body.roomId).eq('watcher', user.id);
    return { ok: true };
  },
};

function checkSalon(salon: any, p: any, stake: number) {
  const denied = canEnterSalon(salon, { chips: Number(p.chips), xp: p.xp, vip: isVip(p) }, stake);
  if (denied) throw new HttpError(403, `salon:${denied}`);
}

/** Masadan kalkma: beklerken koltuk bosalir; oyun surerken oyunu kaybetmis sayilir. */
async function leaveRoom(userId: string, roomId: string) {
  const { room, seats } = await loadRoom(roomId);
  // Baglantisi kopmus (yerine bot oynayan) oyuncu da koltugunu birakabilir
  const seat = seats.find((s) => s.user_id === userId || s.away_user === userId);
  if (!seat) return;
  const mine = { ...seat, user_id: userId, is_bot: false, away_user: null };
  if (room.status === 'waiting') {
    const humans = seats.filter((s) => s.user_id);
    if (humans.length <= 1) await admin.from('rooms').delete().eq('id', room.id);
    else {
      await admin.from('room_seats').update({ user_id: null, name: null }).eq('room_id', room.id).eq('seat', mine.seat);
      // Masa sahibi kalktiysa sahiplik masada kalan siradaki oyuncuya gecer
      if (room.host === userId) {
        const heir = humans.find((s) => s.user_id !== userId && !s.is_bot);
        if (heir) await admin.from('rooms').update({ host: heir.user_id }).eq('id', room.id);
      }
      // Baslat onayi sirasinda biri kalktiysa onay iptal; masa tekrar oyuncu bekler
      if (room.ready_at) await admin.from('rooms').update({ ready_at: null, ready_seats: [], bots_at: waitUntil(room.series) }).eq('id', room.id);
    }
  } else if (room.status === 'playing') {
    // Oyundan cikan oyuncunun yerine bot gecer
    await admin
      .from('room_seats')
      .update({ is_bot: true, name: `${BOT_NAMES[mine.seat % BOT_NAMES.length]} (Bot)`, user_id: null, away_user: null, away_name: null })
      .eq('room_id', room.id)
      .eq('seat', mine.seat);
    await admin.from('room_hands').delete().eq('room_id', room.id).eq('user_id', userId);
    await penalizeFairPlay(userId, 3);
    await track(userId, 'abandon', { reason: 'leave' }, room.game);
    // Masadan kendi istegiyle cikan oyunu kaybetmis sayilir; iki kisilik masada rakip hemen kazanir
    if (room.seats === 2) {
      await forfeitDuel(room, mine);
      return;
    }
    // Cok kisilik masa: birakanin kaybi hemen yazilir, oyun botla surer
    await recordLeaver(room, seats, mine);
    const stay = seats.some((s) => s.seat !== mine.seat && ((s.user_id && !s.is_bot) || s.away_user));
    // Gercek oyuncu kalmadiysa masa kapanir (botlar kendi kendine oynamasin)
    if (!stay) await admin.from('rooms').update({ status: 'finished', settled: true, updated_at: new Date().toISOString() }).eq('id', room.id).eq('status', 'playing');
    else await runBots(room.id);
  }
}

/** Oyuncunun oturdugu baska acik masa (10 dakikadir hareketsiz oyunlar terk edilmis sayilir). */
async function otherTable(userId: string, exceptRoom?: string) {
  const { data } = await admin.from('room_seats').select('room_id, rooms!inner(id,status,updated_at)').or(`user_id.eq.${userId},away_user.eq.${userId}`).in('rooms.status', ['waiting', 'playing']).limit(20);
  const live = (data ?? []).map((x) => x.rooms).filter((r) => r.id !== exceptRoom);
  return {
    playing: live.find((r) => r.status === 'playing' && Date.now() - new Date(r.updated_at).getTime() < 10 * 60_000) ?? null,
    waiting: live.filter((r) => r.status === 'waiting'),
  };
}

/** Bir oyuncu ayni anda tek masada oturur: suren oyunu varsa once onu bitirir; bekledigi masadan kalkar. */
async function onlyOneTable(userId: string, exceptRoom?: string) {
  const { playing, waiting } = await otherTable(userId, exceptRoom);
  if (playing) throw new HttpError(409, 'table:playing');
  for (const r of waiting) await leaveRoom(userId, r.id);
}

/** Cok kisilik oyunu birakan: istatistige kayip, beceri puanina dusus (digerlerinin puani oyun bitince islenir). */
async function recordLeaver(room: any, seats: any[], mine: any) {
  const humans = [...seats.filter((s) => s.seat !== mine.seat && s.user_id && !s.is_bot), mine];
  try {
    await settlePlayer({ userId: mine.user_id, game: room.game, salon: room.salon, win: false, left: true, humans: humans.length, opponents: [], tally: {}, roomId: room.id, stake: room.stake });
    if (humans.length >= 2 && !room.tournament_id) await rateGame(room, humans, humans.filter((h) => h.seat !== mine.seat).map((h) => h.seat), false, mine.seat);
  } catch (e) {
    console.error('leaver', e);
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors(req) });
  let errUser: string | null = null;
  let errOp = '';
  let errBody: any = null;
  try {
    const user = await requireUser(req);
    const body = await req.json();
    const op = body?.op;
    errUser = user.id;
    errOp = String(op ?? '');
    errBody = body;

    // Test donemi hata bildirimleri (hesap durumu ne olursa olsun gonderilebilir)
    if (BUG_OPS[op]) return json(req, await BUG_OPS[op](user, body));

    if (op === 'me') {
      let p = await getOrCreateProfile(user);
      const mk = new Date().toISOString().slice(0, 7);
      if (seasonChecked !== mk) {
        seasonChecked = mk;
        closeSeasonIfNeeded().catch((e) => console.error('season', e));
      }
      const wk = weekKey(Date.now());
      if (clubWeekChecked !== wk) {
        clubWeekChecked = wk;
        closeClubWeekIfNeeded().catch((e) => console.error('clubweek', e));
      }
      const today = new Date().toISOString().slice(0, 10);
      if (purgeChecked !== today) {
        purgeChecked = today;
        purgeDeletedAccounts().catch((e) => console.error('purge', e));
        cleanupReplays().catch((e) => console.error('replays', e));
      }
      if (weeklyChecked !== wk) {
        weeklyChecked = wk;
        sendWeeklyIfNeeded().catch((e) => console.error('weekly', e));
      }
      if (await vipCheck(p).catch((e) => (console.error('vip', e), false))) p = await getOrCreateProfile(user);
      const tz = clampTz(body.tz);
      const check = checkDaily(dailyOf(p), Date.now(), tz);
      await admin.from('profiles').update({ last_seen: new Date().toISOString(), tz }).eq('id', user.id);
      const bday = await birthdayCheck({ ...p, tz }).catch(() => null);
      const { count: unreadInbox } = await admin.from('inbox').select('*', { count: 'exact', head: true }).eq('user_id', user.id).is('read_at', null);
      const { count: unreadDm } = await admin.from('dm_messages').select('*', { count: 'exact', head: true }).eq('to_id', user.id).is('read_at', null);
      const { count: requests } = await admin.from('friend_requests').select('*', { count: 'exact', head: true }).eq('to_id', user.id);
      return json(req, {
        profile: profileOut(p),
        daily: { canClaim: check.canClaim, day: check.day, progress: check.daily.progress, month: check.daily.month },
        counts: { inbox: unreadInbox ?? 0, dm: unreadDm ?? 0, requests: requests ?? 0 },
        birthday: bday,
        relief: await reliefOf(p),
        // Istemci bu alan yoksa seri ve mac tekrari dugmelerini gostermez (eski sunucu)
        matchExtras: true,
        flags: (await getConfig()).flags,
        blocked: p.age_blocked ? 'age' : p.suspended_until && new Date(p.suspended_until).getTime() > Date.now() ? 'suspended' : null,
      });
    }

    if (ADMIN_OPS[op] || op === 'translate') {
      const p = await getOrCreateProfile(user);
      gate(p);
      return json(req, op === 'translate' ? await translateOp(user, p, body) : await ADMIN_OPS[op](user, p, body));
    }

    const COMMUNITY_OPS = communityOps({ startGame });
    if (COMMUNITY_OPS[op]) {
      const p = await getOrCreateProfile(user);
      gate(p);
      return json(req, await COMMUNITY_OPS[op](user, p, body));
    }

    if (ROOM_OPS[op]) {
      const p = await getOrCreateProfile(user);
      gate(p);
      return json(req, await ROOM_OPS[op](user, p, body));
    }

    if (EXTRA_OPS[op] || PUSH_OPS[op] || REPLAY_OPS[op]) {
      const p = await getOrCreateProfile(user);
      gate(p);
      return json(req, await (EXTRA_OPS[op] ?? PUSH_OPS[op] ?? REPLAY_OPS[op])(user, p, body));
    }

    if (SHOP_OPS[op]) {
      const p = await getOrCreateProfile(user);
      if (op !== 'piLogin') gate(p);
      return json(req, await SHOP_OPS[op](user, p, body));
    }

    if (PROGRESS_OPS[op]) {
      const p = await getOrCreateProfile(user);
      gate(p);
      return json(req, await PROGRESS_OPS[op](user, p, body));
    }

    if (SOCIAL_OPS[op]) {
      const p = await getOrCreateProfile(user);
      // Kapatilan hesap itiraz formunu yine de gonderebilir
      if (!(op === 'support' && body.topic === 'appeal')) gate(p);
      return json(req, await SOCIAL_OPS[op](user, p, body));
    }

    // Masa sandiklari: 10/15/20/30 dk oynayinca az miktarda cip (satin alinamaz)
    if (op === 'chestStatus' || op === 'chestOpen') {
      const p = await getOrCreateProfile(user);
      gate(p);
      const now = Date.now();
      const day = localDate(now, clampTz(body.tz));
      const cur = chestFor(p.play_chest, day, now);
      if (op === 'chestStatus') {
        if (!p.play_chest || p.play_chest.day !== day) await admin.from('profiles').update({ play_chest: cur }).eq('id', user.id);
        return json(req, chestView(cur, now));
      }
      const res = openChest(cur, now);
      if (!res) throw new HttpError(409, 'chest:notReady');
      // Ayni anda iki istek gelirse sadece biri gecer
      const { data: ok } = await admin
        .from('profiles')
        .update({ play_chest: res.state })
        .eq('id', user.id)
        .eq('play_chest->>day', cur.day)
        .eq('play_chest->>idx', String(cur.idx))
        .select('id');
      if (!ok?.length) throw new HttpError(409, 'chest:notReady');
      await admin.rpc('wallet_apply', { p_user: user.id, p_chips: res.chips, p_gems: 0, p_reason: 'chest', p_ref: `${cur.day}:${cur.idx}` });
      return json(req, { chips: res.chips, ...chestView(res.state, now) });
    }

    if (op === 'claimDaily') {
      const p = await getOrCreateProfile(user);
      const tz = clampTz(body.tz);
      const now = Date.now();
      const before = dailyOf(p);
      const res = claimDaily(before, now, tz, isVip(p));
      if (!res) throw new HttpError(409, 'already claimed');
      const today = localDate(now, tz);
      // Ayni anda iki istek gelirse sadece biri gecer
      const { data: claimed } = await admin
        .from('profiles')
        .update({ daily: res.daily, last_seen: new Date().toISOString() })
        .eq('id', user.id)
        .or(`daily->>lastDate.is.null,daily->>lastDate.neq.${today}`)
        .select('id');
      if (!claimed || claimed.length === 0) throw new HttpError(409, 'already claimed');
      const bonus = welcomeBack(before.lastAt, now, isVip(p));
      await admin.rpc('wallet_apply', { p_user: user.id, p_chips: res.reward.chips + bonus, p_gems: res.reward.gems ?? 0, p_reason: 'daily', p_ref: `${res.daily.month}:${res.day}` });
      if (res.reward.items?.length || res.reward.badge) {
        const inventory = [...(p.inventory ?? []), ...(res.reward.items ?? []).map((id: string) => ({ id, at: now }))];
        const badges = res.reward.badge ? [...(p.badges ?? []), { id: res.reward.badge, at: now }] : p.badges;
        await admin.from('profiles').update({ inventory, badges }).eq('id', user.id);
      }
      const { data: fresh } = await admin.from('profiles').select('*').eq('id', user.id).single();
      return json(req, { reward: res.reward, bonus, day: res.day, profile: profileOut(fresh) });
    }

    if (op === 'setProfile') {
      const p = await getOrCreateProfile(user);
      const upd: Record<string, unknown> = {};
      if (body.nickname !== undefined) {
        const v = validateNickname(body.nickname);
        if (!v.ok) throw new HttpError(422, `nickname:${v.error}`);
        const { data: taken } = await admin.from('profiles').select('id').ilike('nickname', v.value).neq('id', user.id).limit(1);
        if (taken && taken.length) throw new HttpError(409, 'nickname:taken');
        upd.nickname = v.value;
        upd.name = v.value;
      }
      if (body.avatar !== undefined) {
        if (!isAvatar(body.avatar)) throw new HttpError(422, 'avatar');
        upd.avatar = body.avatar;
      }
      if (body.showFlag !== undefined) upd.show_flag = !!body.showFlag;
      if (body.country !== undefined) {
        const c = String(body.country ?? '').toUpperCase();
        if (c && !/^[A-Z]{2}$/.test(c)) throw new HttpError(422, 'country');
        if (c !== (p.country ?? '') ) {
          if (p.country && p.country_set_at && Date.now() - new Date(p.country_set_at).getTime() < 30 * 86400_000) throw new HttpError(429, 'country:wait');
          upd.country = c || null;
          upd.country_set_at = new Date().toISOString();
        }
      }
      if (Object.keys(upd).length) {
        const { error } = await admin.from('profiles').update(upd).eq('id', user.id);
        if (error) throw new HttpError(error.code === '23505' ? 409 : 500, error.code === '23505' ? 'nickname:taken' : error.message);
      }
      const { data: fresh } = await admin.from('profiles').select('*').eq('id', user.id).single();
      return json(req, { profile: profileOut(fresh ?? p) });
    }

    if (op === 'create') {
      const adapter = ADAPTERS[body.game];
      if (!adapter) throw new HttpError(400, 'unknown game');
      const config = adapter.normalizeConfig(body.config);
      const seatsN = adapter.seatsFor(config);
      const prof = await getOrCreateProfile(user);
      gate(prof);
      const cfg = await getConfig();
      // Yonetim panelinden kapatilan oyun icin yeni masa acilmaz
      if ((body.game === 'poker' && cfg.flags.gamePoker === false) || (body.game === 'rulet' && cfg.flags.gameRulet === false)) throw new HttpError(403, 'game:disabled');
      // Seri: sadece iki kisilik masada; davet edilen ya da sifreyi bilen oturur
      const seriesOf = seatsN === 2 ? seriesLength(body.series) : null;
      const series = seriesOf ? newSeries(seriesOf) : null;
      const salon = salonOf(body.salon, cfg.economy.salons);
      const stake = cfg.economy.model === 'c' ? 0 : clampStake(salon, body.stake ?? salon.min);
      checkSalon(salon, prof, stake);
      await onlyOneTable(user.id);
      const name = prof.nickname || prof.pi_username ? displayName({ ...prof, privacy: privacyOf(prof) }) : cleanName(body.name);
      if (!prof.nickname) await admin.from('profiles').update({ name }).eq('id', user.id);
      // Masa numarasi: bu oyunda acik/oynanan masalarin kullanmadigi en kucuk numara
      const tableNo = await freeTableNo(body.game);
      const { data: room, error } = await admin
        .from('rooms')
        .insert({ game: body.game, table_no: tableNo, config, seats: seatsN, host: user.id, is_private: !!series || !!body.isPrivate, salon: salon.id, stake, spectators: body.spectators !== false, bots_at: waitUntil(series), ...(series ? { series } : {}) })
        .select()
        .single();
      if (error) throw new HttpError(500, error.message);
      // Sifresiz seri masasina rastgele sifre konur: yalnizca davetle girilir
      const password = body.isPrivate && body.password ? body.password : series ? crypto.randomUUID() : null;
      if (password) await admin.from('room_secrets').insert({ room_id: room.id, pass_hash: await sha256(`${room.id}:${String(password).slice(0, 16)}`) });
      const rows = Array.from({ length: seatsN }, (_, i) => ({ room_id: room.id, seat: i, user_id: i === 0 ? user.id : null, name: i === 0 ? name : null }));
      await admin.from('room_seats').insert(rows);
      if (seatsN === 1) await startGame(room, rows);
      return json(req, { roomId: room.id, seat: 0 });
    }

    if (op === 'join') {
      const { room, seats } = await loadRoom(body.roomId);
      const mine = seats.find((s) => s.user_id === user.id);
      if (mine) return json(req, { roomId: room.id, seat: mine.seat });
      if (room.status !== 'waiting') throw new HttpError(409, 'room not open');
      // Suren serinin sonraki macina baskasi oturamaz
      if (room.series?.players.length && !room.series.players.includes(user.id)) throw new HttpError(409, 'room full');
      if (room.game === 'poker' || room.game === 'rulet') {
        const f = (await getConfig()).flags;
        if ((room.game === 'poker' && f.gamePoker === false) || (room.game === 'rulet' && f.gameRulet === false)) throw new HttpError(403, 'game:disabled');
      }
      const { data: secret } = await admin.from('room_secrets').select('pass_hash').eq('room_id', room.id).maybeSingle();
      if (secret && secret.pass_hash !== (await sha256(`${room.pass_room ?? room.id}:${String(body.password ?? '').slice(0, 16)}`))) {
        // Masa sahibinin davet ettigi oyuncu sifre sormadan oturur (son 30 dk icindeki davet)
        const since = new Date(Date.now() - 30 * 60_000).toISOString();
        const { data: inv } = await admin.from('inbox').select('id').eq('user_id', user.id).eq('kind', 'invite').contains('data', { roomId: room.id }).gte('created_at', since).limit(1);
        if (!inv?.length) throw new HttpError(403, 'room:password');
      }
      // Oyuncu salonda dokundugu bos sandalyeye oturur; o arada dolduysa baska bos sandalyeye
      const want = Number.isInteger(body.seat) ? seats.find((s) => s.seat === body.seat && !s.user_id && !s.is_bot) : null;
      const free = want ?? seats.find((s) => !s.user_id && !s.is_bot);
      if (!free) throw new HttpError(409, 'room full');
      const prof = await getOrCreateProfile(user);
      gate(prof);
      checkSalon(salonOf(room.salon, (await getConfig()).economy.salons), prof, room.stake);
      const others = seats.filter((s) => s.user_id).map((s) => s.user_id);
      if (others.length) {
        const { data: bl } = await admin
          .from('blocks')
          .select('blocker')
          .or(`and(blocker.eq.${user.id},blocked.in.(${others.join(',')})),and(blocked.eq.${user.id},blocker.in.(${others.join(',')}))`)
          .limit(1);
        if (bl?.length) throw new HttpError(403, 'room:blocked');
      }
      await onlyOneTable(user.id, room.id);
      const name = prof.nickname || prof.pi_username ? displayName({ ...prof, privacy: privacyOf(prof) }) : cleanName(body.name);
      if (!prof.nickname) await admin.from('profiles').update({ name }).eq('id', user.id);
      const { data: taken } = await admin
        .from('room_seats')
        .update({ user_id: user.id, name, last_seen: new Date().toISOString() })
        .eq('room_id', room.id)
        .eq('seat', free.seat)
        .is('user_id', null)
        .select();
      if (!taken || !taken.length) throw new HttpError(409, 'seat taken, try again');
      const after = (await loadRoom(room.id)).seats;
      if (after.every((s) => s.user_id || s.is_bot)) await beginReady(room, after);
      return json(req, { roomId: room.id, seat: free.seat });
    }

    if (op === 'leave') {
      await leaveRoom(user.id, body.roomId);
      return json(req, { ok: true });
    }

    if (op === 'act') {
      const { room, seats } = await loadRoom(body.roomId);
      if (room.status !== 'playing') throw new HttpError(409, 'not playing');
      const mine = seats.find((s) => s.user_id === user.id);
      if (!mine) throw new HttpError(403, 'not seated');
      const priv = await loadPrivate(room.id);
      const adapter = ADAPTERS[room.game];
      const next = adapter.act(priv.state, mine.seat, body.action, cryptoRng);
      const ok = await saveState(room, seats, priv.version, next, priv.state, { seat: mine.seat, by: 'user', action: body.action });
      if (!ok) throw new HttpError(409, 'state changed, retry');
      const fresh = { version: ok.version, pub: ok.pub, deadline: ok.deadline, hand: adapter.privateView(next, mine.seat), over: adapter.isOver(next) };
      await admin.from('room_seats').update({ last_seen: new Date().toISOString() }).eq('room_id', room.id).eq('seat', mine.seat);
      // Yanit hemen donsun; botlar arka planda oynasin
      // @ts-ignore EdgeRuntime Supabase'de tanimli
      if (typeof EdgeRuntime !== 'undefined') EdgeRuntime.waitUntil(runBots(room.id));
      else await runBots(room.id);
      return json(req, { ok: true, room: body.roomId, ...fresh });
    }

    if (op === 'ready') {
      const { room, seats } = await loadRoom(body.roomId);
      const mine = seats.find((s) => s.user_id === user.id);
      if (!mine) throw new HttpError(403, 'not seated');
      if (room.status !== 'waiting' || !room.ready_at) return json(req, { ok: true });
      const rs: number[] = Array.from(new Set([...(room.ready_seats ?? []), mine.seat]));
      await admin.from('rooms').update({ ready_seats: rs }).eq('id', room.id);
      // Ayni anda gelen iki onayda biri kaybolmasin: yeniden oku, eksikse tekrar ekle
      const { data: again } = await admin.from('rooms').select('ready_seats,status').eq('id', room.id).single();
      let now: number[] = again?.ready_seats ?? rs;
      if (!now.includes(mine.seat)) {
        now = [...now, mine.seat];
        await admin.from('rooms').update({ ready_seats: now }).eq('id', room.id);
      }
      const humans = seats.filter((s) => s.user_id && !s.is_bot).map((s) => s.seat);
      if (again?.status === 'waiting' && humans.every((x) => now.includes(x)) && seats.every((s) => s.user_id || s.is_bot)) await startGame(room, seats);
      return json(req, { ok: true });
    }

    if (op === 'tick') {
      const { room, seats } = await loadRoom(body.roomId);
      const mine = seats.find((s) => s.user_id === user.id);
      if (mine) await admin.from('room_seats').update({ last_seen: new Date().toISOString() }).eq('room_id', room.id).eq('seat', mine.seat);
      // Baglantisi kopup geri donen oyuncu koltuguna yeniden oturur
      const back = room.status === 'playing' ? seats.find((s) => s.away_user === user.id) : null;
      if (back) {
        const { data: upd } = await admin
          .from('room_seats')
          .update({ user_id: user.id, is_bot: false, name: back.away_name, away_user: null, away_name: null, last_seen: new Date().toISOString() })
          .eq('room_id', room.id)
          .eq('seat', back.seat)
          .eq('away_user', user.id)
          .select('seat');
        const priv = upd?.length ? await loadPrivate(room.id) : null;
        if (priv) await admin.from('room_hands').upsert({ room_id: room.id, user_id: user.id, version: priv.version, hand: ADAPTERS[room.game].privateView(priv.state, back.seat) });
      }
      if (room.status === 'waiting' && room.ready_at) {
        // Baslat onayi: sure doldu, masa hala doluysa oyun baslar
        if (new Date(room.ready_at).getTime() <= Date.now()) {
          if (seats.every((s) => s.user_id || s.is_bot)) await startGame(room, seats);
          else await admin.from('rooms').update({ ready_at: null, ready_seats: [] }).eq('id', room.id);
        }
      } else if (room.status === 'waiting' && new Date(room.bots_at).getTime() <= Date.now()) {
        await fillBots(room);
      } else if (room.status === 'playing') {
        // Sessiz kalan (baglantisi kopan) oyuncularin yerine hemen bot gecer
        for (const s of seats) if (s.user_id && !s.is_bot && s.user_id !== user.id && Date.now() - new Date(s.last_seen).getTime() > DISCONNECT_MS) await makeAway(room.id, s, room.game);
        await runBots(room.id, 4);
      }
      return json(req, { ok: true });
    }

    throw new HttpError(400, 'unknown op');
  } catch (e) {
    if (e instanceof HttpError) return json(req, { error: e.message }, e.status);
    if (e instanceof GameRuleError) return json(req, { error: e.message, rule: true }, 422);
    console.error(e);
    await recordServerError(errUser, errOp, e, errBody);
    return json(req, { error: 'server error' }, 500);
  }
});

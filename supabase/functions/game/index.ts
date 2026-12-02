// Ludora "game" Edge Function (Deno).
// Tum masa ve hamle islemleri buradan gecer; kurallar sunucuda uygulanir (istemciye guvenilmez).
// Islemler: create, join, leave, act, tick
// @ts-nocheck  (Deno ortami; tarayici TypeScript ayarlari burada gecerli degil)
import { createClient } from 'npm:@supabase/supabase-js@2';
import {
  ADAPTERS,
  BETWEEN_HANDS_SECONDS,
  BOT_DELAY_MS,
  checkDaily,
  claimDaily,
  clampTz,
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
} from '../_shared/games.js';

const URL = Deno.env.get('SUPABASE_URL')!;
const SERVICE = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const ALLOWED = (Deno.env.get('ALLOWED_ORIGINS') ?? 'https://ludora-rust.vercel.app,http://localhost:5173,http://localhost:4173,http://localhost:5391').split(',');

const admin = createClient(URL, SERVICE, { auth: { persistSession: false } });

function cors(req: Request) {
  const origin = req.headers.get('origin') ?? '';
  return {
    'Access-Control-Allow-Origin': ALLOWED.includes(origin) ? origin : ALLOWED[0],
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    Vary: 'Origin',
  };
}

const json = (req: Request, body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors(req), 'Content-Type': 'application/json' } });

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const BOT_NAMES = ['Mira', 'Kaan', 'Leo', 'Ada'];

class HttpError extends Error {
  constructor(public status: number, msg: string) {
    super(msg);
  }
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
async function saveState(room: any, seats: any[], prevVersion: number, state: any, prevState: any) {
  const adapter = ADAPTERS[room.game];
  const version = prevVersion + 1;
  const { data: upd } = await admin
    .from('room_private')
    .update({ version, state })
    .eq('room_id', room.id)
    .eq('version', prevVersion)
    .select('room_id');
  if (!upd || upd.length === 0) return false;
  const turn = adapter.turnOf(state);
  const turnSeat = seats.find((s) => s.seat === turn);
  let deadline: string | null = null;
  if (turn !== null && turnSeat && !turnSeat.is_bot) deadline = new Date(Date.now() + TURN_SECONDS * 1000).toISOString();
  else if (turn === null && !adapter.isOver(state)) deadline = new Date(Date.now() + BETWEEN_HANDS_SECONDS * 1000).toISOString();
  await admin.from('room_state').upsert({ room_id: room.id, version, public: adapter.publicView(state, prevState), turn_deadline: deadline, updated_at: new Date().toISOString() });
  const hands = seats.filter((s) => s.user_id && !s.is_bot).map((s) => ({ room_id: room.id, user_id: s.user_id, version, hand: adapter.privateView(state, s.seat) }));
  if (hands.length) await admin.from('room_hands').upsert(hands);
  if (adapter.isOver(state)) await admin.from('rooms').update({ status: 'finished', updated_at: new Date().toISOString() }).eq('id', room.id);
  else await admin.from('rooms').update({ updated_at: new Date().toISOString() }).eq('id', room.id);
  return true;
}

async function startGame(room: any, seats: any[]) {
  const adapter = ADAPTERS[room.game];
  // Sadece bir istek baslatabilir (ayni anda iki katilim olursa ikincisi bir sey yapmaz)
  const { data: claimed } = await admin
    .from('rooms')
    .update({ status: 'playing', updated_at: new Date().toISOString() })
    .eq('id', room.id)
    .eq('status', 'waiting')
    .select('id');
  if (!claimed || claimed.length === 0) return;
  const state = adapter.init(room.config, cryptoRng);
  await admin.from('room_private').upsert({ room_id: room.id, version: 0, state });
  await saveState({ ...room, status: 'playing' }, seats, 0, state, null);
  await runBots(room.id);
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
    if (turn === null) {
      if (!expired) return;
      next = adapter.autoAdvance(st, cryptoRng);
    } else {
      const seat = seats.find((s) => s.seat === turn);
      if (!seat) return;
      if (!seat.is_bot && !expired) return;
      if (seat.is_bot) await sleep(BOT_DELAY_MS);
      next = adapter.act(st, turn, adapter.botAction(st, turn, cryptoRng), cryptoRng);
    }
    if (!next) return;
    const ok = await saveState(room, seats, priv.version, next, st);
    if (!ok) return;
  }
}

// ---------------- Profil ve cuzdan ----------------

async function getOrCreateProfile(user: any) {
  const { data: p } = await admin.from('profiles').select('*').eq('id', user.id).maybeSingle();
  if (p) return p;
  await admin.from('profiles').insert({ id: user.id, name: 'Oyuncu', chips: 0 });
  await admin.rpc('wallet_apply', { p_user: user.id, p_chips: START_CHIPS, p_gems: 0, p_reason: 'welcome' });
  const { data: created } = await admin.from('profiles').select('*').eq('id', user.id).single();
  return created;
}

const isVip = (p: any) => !!p.vip_until && new Date(p.vip_until).getTime() > Date.now();

function profileOut(p: any) {
  return {
    id: p.id,
    nickname: p.nickname,
    name: p.nickname ?? p.name,
    avatar: p.avatar,
    country: p.country,
    showFlag: p.show_flag,
    chips: Number(p.chips),
    gems: p.gems,
    xp: p.xp,
    level: levelOf(p.xp),
    vip: isVip(p),
    vipUntil: p.vip_until,
    inventory: p.inventory,
    badges: p.badges,
    stats: p.stats,
  };
}

const dailyOf = (p: any) => (p.daily && typeof p.daily.month === 'string' ? p.daily : emptyDaily());

async function requireUser(req: Request) {
  const token = (req.headers.get('Authorization') ?? '').replace('Bearer ', '');
  const { data, error } = await admin.auth.getUser(token);
  if (error || !data.user) throw new HttpError(401, 'unauthorized');
  return data.user;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors(req) });
  try {
    const user = await requireUser(req);
    const body = await req.json();
    const op = body?.op;

    if (op === 'me') {
      const p = await getOrCreateProfile(user);
      const tz = clampTz(body.tz);
      const check = checkDaily(dailyOf(p), Date.now(), tz);
      await admin.from('profiles').update({ last_seen: new Date().toISOString() }).eq('id', user.id);
      return json(req, { profile: profileOut(p), daily: { canClaim: check.canClaim, day: check.day, progress: check.daily.progress, month: check.daily.month } });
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
        upd.country = c || null;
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
      const name = prof.nickname ?? cleanName(body.name);
      if (!prof.nickname) await admin.from('profiles').update({ name }).eq('id', user.id);
      const { data: room, error } = await admin
        .from('rooms')
        .insert({ game: body.game, config, seats: seatsN, host: user.id, is_private: !!body.isPrivate })
        .select()
        .single();
      if (error) throw new HttpError(500, error.message);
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
      const free = seats.find((s) => !s.user_id && !s.is_bot);
      if (!free) throw new HttpError(409, 'room full');
      const prof = await getOrCreateProfile(user);
      const name = prof.nickname ?? cleanName(body.name);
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
      if (after.every((s) => s.user_id || s.is_bot)) await startGame(room, after);
      return json(req, { roomId: room.id, seat: free.seat });
    }

    if (op === 'leave') {
      const { room, seats } = await loadRoom(body.roomId);
      const mine = seats.find((s) => s.user_id === user.id);
      if (!mine) return json(req, { ok: true });
      if (room.status === 'waiting') {
        const humans = seats.filter((s) => s.user_id);
        if (humans.length <= 1) await admin.from('rooms').delete().eq('id', room.id);
        else await admin.from('room_seats').update({ user_id: null, name: null }).eq('room_id', room.id).eq('seat', mine.seat);
      } else if (room.status === 'playing') {
        // Oyundan cikan oyuncunun yerine bot gecer
        await admin
          .from('room_seats')
          .update({ is_bot: true, name: `${BOT_NAMES[mine.seat % BOT_NAMES.length]} (Bot)`, user_id: null })
          .eq('room_id', room.id)
          .eq('seat', mine.seat);
        await admin.from('room_hands').delete().eq('room_id', room.id).eq('user_id', user.id);
        await runBots(room.id);
      }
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
      const ok = await saveState(room, seats, priv.version, next, priv.state);
      if (!ok) throw new HttpError(409, 'state changed, retry');
      await admin.from('room_seats').update({ last_seen: new Date().toISOString() }).eq('room_id', room.id).eq('seat', mine.seat);
      // Yanit hemen donsun; botlar arka planda oynasin
      // @ts-ignore EdgeRuntime Supabase'de tanimli
      if (typeof EdgeRuntime !== 'undefined') EdgeRuntime.waitUntil(runBots(room.id));
      else await runBots(room.id);
      return json(req, { ok: true });
    }

    if (op === 'tick') {
      const { room, seats } = await loadRoom(body.roomId);
      const mine = seats.find((s) => s.user_id === user.id);
      if (mine) await admin.from('room_seats').update({ last_seen: new Date().toISOString() }).eq('room_id', room.id).eq('seat', mine.seat);
      if (room.status === 'waiting' && new Date(room.bots_at).getTime() <= Date.now()) {
        const empties = seats.filter((s) => !s.user_id && !s.is_bot);
        for (const s of empties) {
          await admin
            .from('room_seats')
            .update({ is_bot: true, name: `${BOT_NAMES[s.seat % BOT_NAMES.length]}` })
            .eq('room_id', room.id)
            .eq('seat', s.seat)
            .is('user_id', null);
        }
        const after = (await loadRoom(room.id)).seats;
        const { data: fresh } = await admin.from('rooms').select('status').eq('id', room.id).single();
        if (fresh?.status === 'waiting' && after.every((s) => s.user_id || s.is_bot)) await startGame(room, after);
      } else if (room.status === 'playing') {
        await runBots(room.id, 4);
      }
      return json(req, { ok: true });
    }

    throw new HttpError(400, 'unknown op');
  } catch (e) {
    if (e instanceof HttpError) return json(req, { error: e.message }, e.status);
    if (e instanceof GameRuleError) return json(req, { error: e.message, rule: true }, 422);
    console.error(e);
    return json(req, { error: 'server error' }, 500);
  }
});

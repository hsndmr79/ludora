// Mac tekrari: hamle kaydi, oyun bitince toplama, oyuncunun son maclari ve izleme.
// @ts-nocheck
import { ADAPTERS, framesFor, makeFrame } from '../_shared/games.js';
import { admin, HttpError } from './lib.ts';

const KEEP_DAYS = 7;
const LIST_MAX = 20;

/** Koltugun gercek sahibi (baglantisi kopup yerine bot gecmis olsa da). */
const ownerOf = (s: any): string | null => (s.user_id && !s.is_bot ? s.user_id : (s.away_user ?? null));

/** Hamleyi kaydeder. Hata oyunu bozmaz: eksik kalan macin tekrari sunulmaz. */
export async function recordFrame(room: any, seats: any[], version: number, prev: unknown, state: unknown) {
  try {
    const frame = makeFrame(ADAPTERS[room.game], prev, state, seats.filter(ownerOf).map((s) => s.seat));
    const { error } = await admin.from('replay_frames').insert({ room_id: room.id, version, frame });
    if (error) console.error('replay', error.message);
  } catch (e) {
    console.error('replay', e);
  }
}

/** Oyun bitti: kayitlari toplar. leaver: iki kisilik masadan kalkan oyuncu (onun da eli son hamleye kadar kayitli). */
export async function finishReplay(room: any, seats: any[], result: unknown, leaver?: any) {
  const list = seats.map((s) => {
    const mine = leaver?.seat === s.seat ? leaver : s;
    const user = ownerOf(mine);
    return { seat: s.seat, name: user ? (mine.away_name ?? mine.name) : s.name, bot: !user, user };
  });
  const { error } = await admin.rpc('finish_replay', { p_room: room.id, p_game: room.game, p_config: room.config, p_seats: list, p_players: list.map((s) => s.user).filter(Boolean), p_result: result });
  if (error) console.error('replay', error.message);
}

export async function cleanupReplays() {
  await admin.rpc('cleanup_replays');
}

const since = () => new Date(Date.now() - KEEP_DAYS * 86400_000).toISOString();

export const REPLAY_OPS = {
  /** Son 7 gunde bitirdigim maclar. */
  async replays(user) {
    const { data } = await admin
      .from('replays')
      .select('room_id,game,config,seats,result,moves,created_at')
      .contains('players', [user.id])
      .gte('created_at', since())
      .order('created_at', { ascending: false })
      .limit(LIST_MAX);
    return { list: (data ?? []).map((r) => ({ id: r.room_id, game: r.game, config: r.config, seats: r.seats, seat: r.seats.find((s) => s.user === user.id)?.seat ?? 0, result: r.result, moves: r.moves, at: r.created_at })) };
  },

  /** Bir macin tekrari: acik masa ve sadece istegi yapanin eli. */
  async replay(user, _p, body) {
    if (!/^[0-9a-f-]{36}$/i.test(String(body.roomId))) throw new HttpError(404, 'replay:gone');
    const { data: r } = await admin.from('replays').select('*').eq('room_id', body.roomId).contains('players', [user.id]).gte('created_at', since()).maybeSingle();
    const seat = r?.seats.find((s) => s.user === user.id)?.seat;
    if (seat === undefined) throw new HttpError(404, 'replay:gone');
    return { id: r.room_id, game: r.game, config: r.config, seats: r.seats, seat, result: r.result, at: r.created_at, frames: framesFor(r.frames, seat) };
  },
};

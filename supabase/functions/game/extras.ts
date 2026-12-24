// Cipi bitene gunluk destek ve "arkadaslarin masalari".
// @ts-nocheck
import { canEnterSalon, reliefStatus, salonOf } from '../_shared/games.js';
import { admin, getConfig, HttpError, isVip, privacyOf, profileOut, track } from './lib.ts';

const minStakeOf = (cfg: any) => (cfg.economy.model === 'c' ? 0 : Math.min(...cfg.economy.salons.map((s) => s.min)));

/** Oyuncuya gosterilecek destek durumu (kapaliysa ya da ihtiyac yoksa null). */
export async function reliefOf(p: any) {
  const cfg = await getConfig();
  if (!(cfg.economy.reliefChips > 0)) return null;
  const s = reliefStatus({ chips: Number(p.chips), reliefAt: p.relief_at ? new Date(p.relief_at).getTime() : null }, minStakeOf(cfg), Date.now());
  return s.needed ? { chips: cfg.economy.reliefChips, canClaim: s.canClaim, readyAt: s.readyAt } : null;
}

export const EXTRA_OPS = {
  async claimRelief(user, p) {
    const r = await reliefOf(p);
    if (!r) throw new HttpError(409, 'relief:notNeeded');
    if (!r.canClaim) throw new HttpError(409, 'relief:wait');
    // Oyunda bekleyen giris cipi varken destek verilmez (kazaninca cip zaten geri gelebilir)
    const { data: live } = await admin
      .from('room_seats')
      .select('room_id, rooms!inner(status,stake,updated_at)')
      .or(`user_id.eq.${user.id},away_user.eq.${user.id}`)
      .eq('rooms.status', 'playing')
      .gt('rooms.stake', 0)
      .gte('rooms.updated_at', new Date(Date.now() - 10 * 60_000).toISOString())
      .limit(1);
    if (live?.length) throw new HttpError(409, 'relief:playing');
    // Ayni anda iki istek gelirse sadece biri gecer
    let q = admin.from('profiles').update({ relief_at: new Date().toISOString() }).eq('id', user.id);
    q = p.relief_at ? q.eq('relief_at', p.relief_at) : q.is('relief_at', null);
    const { data: ok } = await q.select('id');
    if (!ok?.length) throw new HttpError(409, 'relief:wait');
    await admin.rpc('wallet_apply', { p_user: user.id, p_chips: r.chips, p_gems: 0, p_reason: 'relief' });
    await track(user.id, 'relief', { chips: r.chips });
    const { data: fresh } = await admin.from('profiles').select('*').eq('id', user.id).single();
    return { chips: r.chips, profile: profileOut(fresh), relief: await reliefOf(fresh) };
  },

  /** Arkadaslarin su an oturdugu masalar: bos yer varsa katil, oyun surduyse izle. Sifreli masalar gosterilmez. */
  async friendTables(user, p) {
    const { data: fr } = await admin.from('friends').select('friend_id').eq('user_id', user.id);
    const ids = (fr ?? []).map((f) => f.friend_id);
    if (!ids.length) return { list: [] };
    const { data: profs } = await admin.from('profiles').select('id,avatar,photo_url,photo_ok,privacy').in('id', ids);
    // "Cevrimici durumumu gizle" diyen arkadasin masasi da gosterilmez
    const by = new Map((profs ?? []).filter((x) => !privacyOf(x).hideOnline).map((x) => [x.id, x]));
    if (!by.size) return { list: [] };
    const { data: mine } = await admin.from('room_seats').select('room_id, rooms!inner(status)').in('user_id', [...by.keys()]).in('rooms.status', ['waiting', 'playing']);
    const roomIds = [...new Set((mine ?? []).map((s) => s.room_id))].slice(0, 60);
    if (!roomIds.length) return { list: [] };
    const { data: rooms } = await admin.from('rooms').select('id,game,config,salon,stake,seats,status,ready_at,table_no,is_private,spectators,tournament_id,updated_at,room_seats(seat,user_id,name,is_bot)').in('id', roomIds);
    const { data: bl } = await admin.from('blocks').select('blocker,blocked').or(`blocker.eq.${user.id},blocked.eq.${user.id}`);
    const hidden = new Set((bl ?? []).map((b) => (b.blocker === user.id ? b.blocked : b.blocker)));
    const cfg = await getConfig();
    const off = (g: string) => (g === 'poker' && cfg.flags.gamePoker === false) || (g === 'rulet' && cfg.flags.gameRulet === false);
    const list = (rooms ?? [])
      .filter((r) => !r.is_private && !off(r.game) && Date.now() - new Date(r.updated_at).getTime() < 10 * 60_000)
      .filter((r) => !r.room_seats.some((s) => s.user_id === user.id || hidden.has(s.user_id)))
      .map((r) => {
        const free = r.room_seats.filter((s) => !s.user_id && !s.is_bot).length;
        const denied = canEnterSalon(salonOf(r.salon, cfg.economy.salons), { chips: Number(p.chips), xp: p.xp, vip: isVip(p) }, r.stake);
        return {
          id: r.id,
          game: r.game === 'okey' && r.config?.mode === 'canak' ? 'canak' : r.game,
          salon: r.salon,
          stake: r.stake,
          no: r.table_no,
          status: r.status,
          free,
          seats: r.seats,
          join: r.status === 'waiting' && !r.tournament_id && free > 0,
          denied,
          watch: r.status === 'playing' && r.spectators !== false,
          friends: r.room_seats
            .filter((s) => by.has(s.user_id) && !s.is_bot)
            .map((s) => ({ id: s.user_id, name: s.name, avatar: by.get(s.user_id).avatar, photoUrl: by.get(s.user_id).photo_ok ? by.get(s.user_id).photo_url : null })),
        };
      })
      .filter((r) => r.friends.length && (r.join || r.watch))
      .sort((a, b) => Number(b.join && !b.denied) - Number(a.join && !a.denied))
      .slice(0, 12);
    return { list };
  },
};

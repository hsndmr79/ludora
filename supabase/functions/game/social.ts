// Sosyal islemler: sohbet, arkadaslik, engelleme, ozel mesaj, sikayet, mesaj kutusu, destek, ayarlar, oyuncu karti.
// @ts-nocheck
import {
  CHAT_COOLDOWN_MS,
  cleanChat,
  cleanPrivacy,
  localDate,
  DM_MAX,
  isReportCategory,
  levelOf,
  mentionsMinorAge,
  reportPriority,
  validateRealName,
  displayName,
} from '../_shared/games.js';
import { admin, HttpError, isVip, privacyOf, profileOut, track } from './lib.ts';
import { notify } from './push.ts';
import { bumpProgress } from './progress.ts';

const ONLINE_MS = 2 * 60_000;
const SUPPORT_TOPICS = ['payment', 'bug', 'account', 'birthday', 'appeal', 'other'];

async function isBlockedEither(a: string, b: string) {
  const { data } = await admin.from('blocks').select('blocker').or(`and(blocker.eq.${a},blocked.eq.${b}),and(blocker.eq.${b},blocked.eq.${a})`).limit(1);
  return !!data?.length;
}
async function areFriends(a: string, b: string) {
  const { data } = await admin.from('friends').select('user_id').eq('user_id', a).eq('friend_id', b).limit(1);
  return !!data?.length;
}
async function mustProfile(id: string) {
  if (typeof id !== 'string' || !/^[0-9a-f-]{36}$/.test(id)) throw new HttpError(400, 'bad user');
  const { data } = await admin.from('profiles').select('*').eq('id', id).maybeSingle();
  if (!data) throw new HttpError(404, 'user not found');
  return data;
}
const isMuted = (p: any) => p.muted_until && new Date(p.muted_until).getTime() > Date.now();
const online = (p: any) => !privacyOf(p).hideOnline && Date.now() - new Date(p.last_seen).getTime() < ONLINE_MS;

const bdayToday = (p: any) => !!p.birthday && privacyOf(p).birthdayBanner !== false && localDate(Date.now(), p.tz ?? 0).slice(5) === p.birthday;

/** Baskasinin gorebilecegi profil ozeti. */
export function publicCard(p: any) {
  const pr = privacyOf(p);
  return {
    id: p.id,
    name: displayName({ ...p, privacy: pr }),
    avatar: p.avatar,
    photoUrl: p.photo_ok ? p.photo_url : null,
    country: p.show_flag ? p.country : null,
    level: levelOf(p.xp).level,
    vip: isVip(p),
    verified: p.verified,
    fairPlay: p.fair_play,
    badges: p.badges ?? [],
    stats: p.stats ?? {},
    chips: pr.hideChips ? null : Number(p.chips),
    online: online(p),
    where: online(p) ? p.current_game : null,
    // Dogum gunu yalnizca o gun gorunur (pasta simgesi); tarih baskasina hic gonderilmez
    birthday: bdayToday(p) ? p.birthday : null,
  };
}

/** Kanal yazma yetkisi: lobi herkese, masa sohbeti sadece oturanlara, izleyici sohbeti izleyicilere. */
async function canWrite(userId: string, channel: string) {
  if (channel === 'lobby' || /^lobby:(pisti|tavla|okey|canak|okey101|batak|poker|bilardo|satranc|rulet):(acemi|orta|usta|vip)$/.test(channel)) return true;
  const m = /^(room|spec):([0-9a-f-]{36})$/.exec(channel);
  if (m) {
    const { data: seat } = await admin.from('room_seats').select('seat').eq('room_id', m[2]).eq('user_id', userId).limit(1);
    if (m[1] === 'room') return !!seat?.length;
    return !seat?.length; // masada oturan izleyici sohbetine yazamaz
  }
  const c = /^club:([0-9a-f-]{36})$/.exec(channel);
  if (c) {
    const { data } = await admin.from('club_members').select('user_id').eq('club_id', c[1]).eq('user_id', userId).limit(1);
    return !!data?.length;
  }
  return false;
}

/** Davet gonderilebilecek masa: bekliyor ve istek sahibi masa sahibi. */
async function inviteRoom(user: any, roomId: string) {
  const { data: room } = await admin.from('rooms').select('*').eq('id', roomId).maybeSingle();
  if (!room || room.status !== 'waiting') throw new HttpError(409, 'room not open');
  if (room.host !== user.id) throw new HttpError(403, 'invite:notHost');
  return room;
}

/** Davet gonderilemiyorsa nedeni: engel, davet tercihi, ayni masaya dakikada bir, kisiye dakikada 3. */
async function inviteDenied(user: any, targetId: string, same: Record<string, unknown>): Promise<'already' | 'off' | 'friendsOnly' | 'blocked' | 'slow' | null> {
  const t = await mustProfile(targetId);
  if (await isBlockedEither(user.id, t.id)) return 'blocked';
  const pol = privacyOf(t).invites ?? 'all';
  if (pol === 'none') return 'off';
  if (pol === 'friends' && !(await areFriends(t.id, user.id))) return 'friendsOnly';
  const minute = new Date(Date.now() - 60_000).toISOString();
  const { data: dup } = await admin.from('inbox').select('id').eq('user_id', t.id).eq('kind', 'invite').contains('data', same).gte('created_at', minute).limit(1);
  if (dup?.length) return 'already';
  const { count } = await admin.from('inbox').select('*', { count: 'exact', head: true }).eq('user_id', t.id).eq('kind', 'invite').gte('created_at', minute);
  return (count ?? 0) >= 3 ? 'slow' : null;
}

/** Tek davet: engel, davet tercihi (herkes / arkadaslar / kapali), ayni masaya dakikada bir, kisiye dakikada 3. */
async function sendInvite(user: any, p: any, room: any, targetId: string): Promise<'sent' | 'already' | 'off' | 'friendsOnly' | 'blocked' | 'slow'> {
  const no = await inviteDenied(user, targetId, { roomId: room.id });
  if (no) return no;
  const t = { id: targetId };
  const name = displayName({ ...p, privacy: privacyOf(p) });
  await admin.from('inbox').insert({ user_id: t.id, kind: 'invite', title: 'invite', body: name, data: { roomId: room.id, game: room.game, mode: room.config?.mode ?? null, from: user.id, name, salon: room.salon ?? 'acemi', stake: room.stake ?? 0, ...(room.series ? { series: room.series.of } : {}) } });
  notify(t.id, 'invite', { name, game: room.game, mode: room.config?.mode }, { roomId: room.id });
  return 'sent';
}

export const SOCIAL_OPS: Record<string, (user: any, p: any, body: any) => Promise<unknown>> = {
  async presence(user, _p, body) {
    const where = typeof body.where === 'string' ? body.where.slice(0, 60) : null;
    await admin.from('profiles').update({ last_seen: new Date().toISOString(), current_game: where }).eq('id', user.id);
    return { ok: true };
  },

  async chatSend(user, p, body) {
    if (isMuted(p)) throw new HttpError(403, 'chat:muted');
    const channel = String(body.channel ?? '');
    if (!(await canWrite(user.id, channel))) throw new HttpError(403, 'chat:channel');
    const c = cleanChat(body.text);
    if (!c.ok) throw new HttpError(422, `chat:${c.error}`);
    const { data: last } = await admin.from('chat_messages').select('created_at').eq('user_id', user.id).order('created_at', { ascending: false }).limit(1);
    if (last?.length && Date.now() - new Date(last[0].created_at).getTime() < CHAT_COOLDOWN_MS) throw new HttpError(429, 'chat:slow');
    const name = displayName({ ...p, privacy: privacyOf(p) });
    const { data, error } = await admin.from('chat_messages').insert({ channel, user_id: user.id, name, body: c.text, lang: body.lang ?? p.lang ?? null }).select('id').single();
    if (error) throw error.message?.includes('chat:slow') ? new HttpError(429, 'chat:slow') : new HttpError(500, error.message);
    return { id: data.id, masked: c.masked };
  },

  async friendRequest(user, p, body) {
    const t = await mustProfile(body.userId);
    if (t.id === user.id) throw new HttpError(400, 'self');
    if (await isBlockedEither(user.id, t.id)) throw new HttpError(403, 'friend:blocked');
    if (await areFriends(user.id, t.id)) return { status: 'friends' };
    // Karsi taraf zaten istek gonderdiyse dogrudan arkadas olunur
    const { data: rev } = await admin.from('friend_requests').select('from_id').eq('from_id', t.id).eq('to_id', user.id).limit(1);
    if (rev?.length) return SOCIAL_OPS.friendRespond(user, p, { userId: t.id, accept: true });
    const pol = privacyOf(t).friendReq;
    if (pol === 'none') throw new HttpError(403, 'friend:closed');
    if (pol === 'fof') {
      const { data: mine } = await admin.from('friends').select('friend_id').eq('user_id', user.id);
      const ids = (mine ?? []).map((r) => r.friend_id);
      const { data: common } = ids.length ? await admin.from('friends').select('user_id').eq('friend_id', t.id).in('user_id', ids).limit(1) : { data: [] };
      if (!common?.length) throw new HttpError(403, 'friend:fof');
    }
    const { count } = await admin.from('friend_requests').select('*', { count: 'exact', head: true }).eq('from_id', user.id);
    if ((count ?? 0) >= 100) throw new HttpError(429, 'friend:toomany');
    await admin.from('friend_requests').upsert({ from_id: user.id, to_id: t.id });
    await track(user.id, 'friend_request');
    return { status: 'sent' };
  },

  async friendRespond(user, _p, body) {
    const { data: req } = await admin.from('friend_requests').delete().eq('from_id', body.userId).eq('to_id', user.id).select('from_id');
    if (!req?.length) throw new HttpError(404, 'friend:norequest');
    if (body.accept) {
      if (await isBlockedEither(user.id, body.userId)) throw new HttpError(403, 'friend:blocked');
      await admin.from('friends').upsert([
        { user_id: user.id, friend_id: body.userId },
        { user_id: body.userId, friend_id: user.id },
      ]);
      await admin.from('friend_requests').delete().eq('from_id', user.id).eq('to_id', body.userId);
      await track(user.id, 'friend_accept');
      // "Yeni arkadas edin" gorevi iki taraf icin de ilerler
      for (const id of [user.id, body.userId]) await bumpProgress(id, [{ on: 'friend' }]).catch((e) => console.error('friend task', e));
      return { status: 'friends' };
    }
    return { status: 'declined' };
  },

  async friendCancel(user, _p, body) {
    await admin.from('friend_requests').delete().eq('from_id', user.id).eq('to_id', body.userId);
    return { status: 'none' };
  },

  async friendRemove(user, _p, body) {
    await admin.from('friends').delete().or(`and(user_id.eq.${user.id},friend_id.eq.${body.userId}),and(user_id.eq.${body.userId},friend_id.eq.${user.id})`);
    return { status: 'none' };
  },

  async block(user, _p, body) {
    const t = await mustProfile(body.userId);
    if (t.id === user.id) throw new HttpError(400, 'self');
    await admin.from('blocks').upsert({ blocker: user.id, blocked: t.id });
    await SOCIAL_OPS.friendRemove(user, _p, { userId: t.id });
    await admin.from('friend_requests').delete().or(`and(from_id.eq.${user.id},to_id.eq.${t.id}),and(from_id.eq.${t.id},to_id.eq.${user.id})`);
    await track(user.id, 'block');
    return { status: 'blocked' };
  },

  async unblock(user, _p, body) {
    await admin.from('blocks').delete().eq('blocker', user.id).eq('blocked', body.userId);
    return { status: 'none' };
  },

  async dmSend(user, p, body) {
    if (isMuted(p)) throw new HttpError(403, 'chat:muted');
    const t = await mustProfile(body.userId);
    if (!(await areFriends(user.id, t.id))) throw new HttpError(403, 'dm:notfriends');
    if (await isBlockedEither(user.id, t.id)) throw new HttpError(403, 'dm:blocked');
    const c = cleanChat(body.text, DM_MAX);
    if (!c.ok) throw new HttpError(422, `chat:${c.error}`);
    const { data: last } = await admin.from('dm_messages').select('created_at').eq('from_id', user.id).order('created_at', { ascending: false }).limit(1);
    if (last?.length && Date.now() - new Date(last[0].created_at).getTime() < 800) throw new HttpError(429, 'chat:slow');
    const { data, error } = await admin.from('dm_messages').insert({ from_id: user.id, to_id: t.id, body: c.text }).select('id,created_at').single();
    if (error) throw error.message?.includes('chat:slow') ? new HttpError(429, 'chat:slow') : new HttpError(500, error.message);
    return { id: data.id, createdAt: data.created_at, masked: c.masked };
  },

  async dmRead(user, _p, body) {
    await admin.from('dm_messages').update({ read_at: new Date().toISOString() }).eq('to_id', user.id).eq('from_id', body.userId).is('read_at', null);
    return { ok: true };
  },

  async report(user, p, body) {
    if (p.report_limited_until && new Date(p.report_limited_until).getTime() > Date.now()) throw new HttpError(429, 'report:limited');
    if (!isReportCategory(body.category)) throw new HttpError(422, 'report:category');
    const t = await mustProfile(body.userId);
    if (t.id === user.id) throw new HttpError(400, 'self');
    const since = new Date(Date.now() - 24 * 3600_000).toISOString();
    const { data: dup } = await admin.from('reports').select('id').eq('reporter', user.id).eq('target', t.id).eq('category', body.category).gte('created_at', since).limit(1);
    if (dup?.length) return { ok: true, duplicate: true };
    // Delil: hedefin son mesajlari (sohbet + bana ozel mesajlar); sunucuda kopyalanir, sonradan degistirilemez
    const { data: chats } = await admin.from('chat_messages').select('id,channel,body,created_at').eq('user_id', t.id).order('created_at', { ascending: false }).limit(40);
    const { data: dms } = await admin.from('dm_messages').select('id,body,created_at').eq('from_id', t.id).eq('to_id', user.id).order('created_at', { ascending: false }).limit(40);
    const evidence = [
      ...(chats ?? []).map((m) => ({ type: 'chat', ...m, ageFlag: mentionsMinorAge(m.body) })),
      ...(dms ?? []).map((m) => ({ type: 'dm', ...m, ageFlag: mentionsMinorAge(m.body) })),
    ];
    const note = typeof body.note === 'string' ? body.note.slice(0, 500) : null;
    const context = typeof body.context === 'string' ? body.context.slice(0, 80) : null;
    await admin.from('reports').insert({ reporter: user.id, target: t.id, category: body.category, note, context, evidence, priority: reportPriority(body.category) });
    // Delilsiz tekrar tekrar ayni kisiyi sikayet eden: 7 gunde ayni kisiye 5+ kapatilmis sikayet -> 3 gun kisitlama
    const weekAgo = new Date(Date.now() - 7 * 86400_000).toISOString();
    const { count } = await admin.from('reports').select('*', { count: 'exact', head: true }).eq('reporter', user.id).eq('target', t.id).eq('status', 'closed').gte('created_at', weekAgo);
    if ((count ?? 0) >= 5) {
      await admin.from('profiles').update({ report_limited_until: new Date(Date.now() + 3 * 86400_000).toISOString(), fair_play: Math.max(0, (p.fair_play ?? 100) - 5) }).eq('id', user.id);
    }
    await track(user.id, 'report', { category: body.category });
    return { ok: true };
  },

  async profileCard(user, _p, body) {
    const t = await mustProfile(body.userId);
    const blockedMe = (await admin.from('blocks').select('blocker').eq('blocker', t.id).eq('blocked', user.id).limit(1)).data?.length;
    const iBlocked = (await admin.from('blocks').select('blocker').eq('blocker', user.id).eq('blocked', t.id).limit(1)).data?.length;
    const friends = await areFriends(user.id, t.id);
    const { data: sent } = await admin.from('friend_requests').select('from_id').eq('from_id', user.id).eq('to_id', t.id).limit(1);
    const { data: got } = await admin.from('friend_requests').select('from_id').eq('from_id', t.id).eq('to_id', user.id).limit(1);
    const relation = iBlocked ? 'blocked' : friends ? 'friends' : sent?.length ? 'sent' : got?.length ? 'received' : 'none';
    const card = publicCard(t);
    if (blockedMe) return { card: { id: card.id, name: card.name, avatar: card.avatar, level: card.level, limited: true }, relation };
    const { data: gifts } = await admin.from('gift_log').select('gift').eq('to_id', t.id).limit(500).then((r) => r, () => ({ data: [] }));
    const counts: Record<string, number> = {};
    for (const g of gifts ?? []) counts[g.gift] = (counts[g.gift] ?? 0) + 1;
    const topGifts = Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 6);
    return { card: { ...card, topGifts }, relation };
  },

  async searchPlayers(user, _p, body) {
    const q = String(body.q ?? '').trim().replace(/[%_,()]/g, '');
    if (q.length < 2) return { players: [] };
    const { data } = await admin.from('profiles').select('*').or(`nickname.ilike.%${q}%,pi_username.ilike.%${q}%,name.ilike.%${q}%`).neq('id', user.id).limit(20);
    const { data: bl } = await admin.from('blocks').select('blocker,blocked').or(`blocker.eq.${user.id},blocked.eq.${user.id}`);
    const hidden = new Set((bl ?? []).map((b) => (b.blocker === user.id ? b.blocked : b.blocker)));
    return { players: (data ?? []).filter((x) => !hidden.has(x.id) && !x.age_blocked).map(publicCard) };
  },

  /** Arkadas listesi, gelen/giden istekler ve engellenenler. */
  async friendsList(user) {
    const { data: fr } = await admin.from('friends').select('friend_id').eq('user_id', user.id);
    const { data: inc } = await admin.from('friend_requests').select('from_id,created_at').eq('to_id', user.id);
    const { data: out } = await admin.from('friend_requests').select('to_id,created_at').eq('from_id', user.id);
    const { data: bl } = await admin.from('blocks').select('blocked').eq('blocker', user.id);
    const ids = [...new Set([...(fr ?? []).map((r) => r.friend_id), ...(inc ?? []).map((r) => r.from_id), ...(out ?? []).map((r) => r.to_id), ...(bl ?? []).map((r) => r.blocked)])];
    const { data: profs } = ids.length ? await admin.from('profiles').select('*').in('id', ids) : { data: [] };
    const by = new Map((profs ?? []).map((x) => [x.id, publicCard(x)]));
    const { data: unread } = await admin.from('dm_messages').select('from_id').eq('to_id', user.id).is('read_at', null);
    const unreadBy: Record<string, number> = {};
    for (const u of unread ?? []) unreadBy[u.from_id] = (unreadBy[u.from_id] ?? 0) + 1;
    // Cevrimici arkadas bir masadaysa: masa numarasi, salon ve masanin durumu
    const roomIds = [...new Set((fr ?? []).map((r) => /^room:([0-9a-f-]{36}):/.exec(by.get(r.friend_id)?.where ?? '')?.[1]).filter(Boolean))] as string[];
    const { data: rms } = roomIds.length ? await admin.from('rooms').select('id,game,salon,status,table_no').in('id', roomIds) : { data: [] };
    const roomBy = new Map((rms ?? []).map((r: any) => [r.id, { no: r.table_no, salon: r.salon, status: r.status, game: r.game }]));
    const seenBy = new Map((profs ?? []).map((x: any) => [x.id, privacyOf(x).hideOnline ? null : x.last_seen]));
    return {
      friends: (fr ?? [])
        .map((r) => {
          const c: any = by.get(r.friend_id);
          const rid = /^room:([0-9a-f-]{36}):/.exec(c?.where ?? '')?.[1];
          return { ...c, unread: unreadBy[r.friend_id] ?? 0, room: rid ? (roomBy.get(rid) ?? null) : null, lastSeen: c?.online ? null : (seenBy.get(r.friend_id) ?? null) };
        })
        .filter((x) => x.id),
      incoming: (inc ?? []).map((r) => by.get(r.from_id)).filter(Boolean),
      outgoing: (out ?? []).map((r) => by.get(r.to_id)).filter(Boolean),
      blocked: (bl ?? []).map((r) => by.get(r.blocked)).filter(Boolean),
    };
  },

  // Ana ekran: her oyunda (salon + masalar) kac kisi cevrimici
  async onlineCounts() {
    const since = new Date(Date.now() - ONLINE_MS).toISOString();
    const { data } = await admin.from('profiles').select('current_game').gte('last_seen', since).not('current_game', 'is', null).limit(5000);
    const counts: Record<string, number> = {};
    for (const r of data ?? []) {
      const w = String(r.current_game ?? '').split(':');
      const game = w[0] === 'lobby' ? w[1] : w[0] === 'room' ? w[2] : null;
      if (game) counts[game] = (counts[game] ?? 0) + 1;
    }
    const { count } = await admin.from('profiles').select('id', { count: 'exact', head: true }).gte('last_seen', since);
    return { counts, total: count ?? 0 };
  },

  /** Salondaki/lobideki cevrimici oyuncular (gizleyenler ve engelliler haric; arkadaslar ustte). */
  async lobbyPlayers(user, _p, body) {
    const where = String(body.where ?? '').slice(0, 60);
    const since = new Date(Date.now() - ONLINE_MS).toISOString();
    let q = admin.from('profiles').select('*').gte('last_seen', since).neq('id', user.id).order('xp', { ascending: false }).limit(60);
    if (where) q = q.like('current_game', `${where}%`);
    const { data } = await q;
    const { data: bl } = await admin.from('blocks').select('blocker,blocked').or(`blocker.eq.${user.id},blocked.eq.${user.id}`);
    const hidden = new Set((bl ?? []).map((b) => (b.blocker === user.id ? b.blocked : b.blocker)));
    const { data: fr } = await admin.from('friends').select('friend_id').eq('user_id', user.id);
    const friends = new Set((fr ?? []).map((f) => f.friend_id));
    const list = (data ?? [])
      .filter((x) => !hidden.has(x.id) && !privacyOf(x).hideOnline && !x.age_blocked)
      .map((x) => {
        const pol = privacyOf(x).invites ?? 'all';
        // Davet edilebilir mi (davetleri kapali / sadece arkadaslarindan)
        const inviteOk = pol === 'all' || (pol === 'friends' && friends.has(x.id));
        return { ...publicCard(x), friend: friends.has(x.id), inviteOk };
      });
    list.sort((a, b) => Number(b.friend) - Number(a.friend));
    return { players: list };
  },

  async inviteToRoom(user, p, body) {
    const room = await inviteRoom(user, body.roomId);
    const r = await sendInvite(user, p, room, String(body.userId));
    if (r === 'off' || r === 'friendsOnly') throw new HttpError(403, `invite:${r}`);
    if (r === 'blocked') throw new HttpError(403, 'blocked');
    if (r === 'slow') throw new HttpError(429, 'invite:slow');
    return { ok: true, already: r === 'already' };
  },

  /** "Elimi izle" daveti: masadaki oyuncu bir ARKADASINI elini izlemeye cagirir. */
  async inviteWatch(user, p, body) {
    const { data: seat } = await admin.from('room_seats').select('seat').eq('room_id', body.roomId).eq('user_id', user.id).limit(1);
    if (!seat?.length) throw new HttpError(403, 'not seated');
    const id = String(body.userId);
    const no = await inviteDenied(user, id, { roomId: body.roomId, watch: true });
    if (no === 'already') return { ok: true, already: true };
    if (no === 'slow') throw new HttpError(429, 'invite:slow');
    if (no === 'blocked') throw new HttpError(403, 'blocked');
    if (no) throw new HttpError(403, `invite:${no}`);
    if (!(await areFriends(user.id, id))) throw new HttpError(403, 'invite:friendsOnly');
    await admin.from('inbox').insert({ user_id: id, kind: 'invite', title: 'watch', body: displayName({ ...p, privacy: privacyOf(p) }), data: { watch: true, from: user.id, roomId: body.roomId } });
    return { ok: true };
  },

  /** Bugun dogum gunu olanlar (gizleyenler haric). ids verilirse sadece onlarin arasindan. */
  async birthdaysToday(user, p, body) {
    const ids = Array.isArray(body.ids) ? body.ids.filter((x) => /^[0-9a-f-]{36}$/.test(String(x))).slice(0, 20) : null;
    let q = admin.from('profiles').select('*').eq('birthday', localDate(Date.now(), p.tz ?? 0).slice(5)).neq('id', user.id).order('last_seen', { ascending: false }).limit(60);
    if (ids) q = q.in('id', ids);
    const { data } = await q;
    return { players: (data ?? []).filter((x) => privacyOf(x).birthdayBanner !== false && !x.age_blocked).slice(0, 30).map((x) => ({ id: x.id, name: displayName({ ...x, privacy: privacyOf(x) }), avatar: x.avatar })) };
  },

  /** Masa sahibi: secilen (ya da listedeki tum) oyunculari tek seferde davet eder (en fazla 20). */
  async inviteMany(user, p, body) {
    const room = await inviteRoom(user, body.roomId);
    const ids = (Array.isArray(body.userIds) ? body.userIds : []).map(String).filter((x: string) => x && x !== user.id);
    const uniq = [...new Set(ids)].slice(0, 20) as string[];
    let sent = 0;
    let skipped = 0;
    for (const id of uniq) {
      const r = await sendInvite(user, p, room, id).catch(() => 'err');
      if (r === 'sent') sent++;
      else skipped++;
    }
    return { sent, skipped };
  },

  /** Davet edilen oyuncu daveti reddeder: masa sahibi "X reddetti" gorur. */
  async inviteReply(user, p, body) {
    const id = Number(body.id);
    const { data: it } = await admin.from('inbox').select('id,data').eq('id', id).eq('user_id', user.id).eq('kind', 'invite').maybeSingle();
    if (!it) return { ok: true };
    await admin.from('inbox').update({ read_at: new Date().toISOString() }).eq('id', id);
    if (body.accept || !it.data?.roomId || it.data?.tournament || it.data?.watch) return { ok: true };
    const { data: room } = await admin.from('rooms').select('id,status,declines').eq('id', it.data.roomId).maybeSingle();
    if (room?.status === 'waiting') {
      const name = displayName({ ...p, privacy: privacyOf(p) });
      const declines = [...(room.declines ?? []), { name, at: Date.now() }].slice(-20);
      await admin.from('rooms').update({ declines }).eq('id', room.id);
    }
    return { ok: true };
  },

  async inboxRead(user, _p, body) {
    let q = admin.from('inbox').update({ read_at: new Date().toISOString() }).eq('user_id', user.id).is('read_at', null);
    if (!body.all) q = q.eq('id', body.id);
    await q;
    return { ok: true };
  },

  async inboxDelete(user, _p, body) {
    const ids = (Array.isArray(body.ids) ? body.ids : [body.id]).filter((x) => Number.isInteger(x)).slice(0, 200);
    // Okunmamis mesaj silinemez
    await admin.from('inbox').delete().eq('user_id', user.id).in('id', ids).not('read_at', 'is', null);
    return { ok: true };
  },

  async support(user, _p, body) {
    if (!SUPPORT_TOPICS.includes(body.topic)) throw new HttpError(422, 'support:topic');
    const text = String(body.text ?? '').trim().slice(0, 2000);
    if (text.length < 5) throw new HttpError(422, 'support:short');
    const since = new Date(Date.now() - 3600_000).toISOString();
    const { count } = await admin.from('support_tickets').select('*', { count: 'exact', head: true }).eq('user_id', user.id).gte('created_at', since);
    if ((count ?? 0) >= 5) throw new HttpError(429, 'support:slow');
    const shot = typeof body.screenshot === 'string' && body.screenshot.startsWith('data:image/') && body.screenshot.length < 400_000 ? body.screenshot : null;
    const { data } = await admin.from('support_tickets').insert({ user_id: user.id, topic: body.topic, body: text, screenshot: shot }).select('id').single();
    return { id: data.id };
  },

  /** Gizlilik, uygulama ayarlari, ad-soyad, dogum gunu, dil. */
  async setSettings(user, p, body) {
    const upd: Record<string, unknown> = {};
    if (body.privacy) upd.privacy = cleanPrivacy(body.privacy, privacyOf(p));
    if (body.settings && typeof body.settings === 'object') {
      const s = { ...(p.settings ?? {}) };
      for (const k of ['sound', 'reduceMotion', 'tips', 'globalBanners', 'pranks', 'lightTheme', 'easyColors']) if (k in body.settings) s[k] = !!body.settings[k];
      upd.settings = s;
    }
    if (body.realName !== undefined) {
      const v = validateRealName(body.realName);
      if (v === null) throw new HttpError(422, 'realName');
      upd.real_name = v || null;
    }
    if (body.birthday !== undefined) {
      if (p.birthday) throw new HttpError(409, 'birthday:locked');
      if (!/^(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$/.test(String(body.birthday))) throw new HttpError(422, 'birthday');
      upd.birthday = body.birthday;
    }
    if (body.lang !== undefined && /^[a-z]{2,3}(-[A-Za-z]{2,4})?$/.test(String(body.lang))) upd.lang = body.lang;
    if (body.acceptTerms) upd.terms_at = new Date().toISOString();
    if (body.deleteAccount === true) upd.delete_requested_at = new Date().toISOString();
    if (body.deleteAccount === false) upd.delete_requested_at = null;
    if (Object.keys(upd).length) await admin.from('profiles').update(upd).eq('id', user.id);
    const { data: fresh } = await admin.from('profiles').select('*').eq('id', user.id).single();
    return { profile: profileOut(fresh) };
  },
};

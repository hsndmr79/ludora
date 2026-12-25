// Topluluk: kulupler (30 kisi), haftalik kulup siralamasi, turnuvalar (eleme tablosu; odul sadece kupa/rozet/unvan).
// @ts-nocheck
import { ADAPTERS, CLUB_COST_GEMS, CLUB_MAX_MEMBERS, cleanChat, DAILY_PRIZE, displayName, maskProfanity, TOURNAMENT_ENTRY_CHIPS, weekKey } from '../_shared/games.js';
import { admin, HttpError, privacyOf, track } from './lib.ts';
import { notify } from './push.ts';

const EMBLEMS = ['star', 'crown', 'diamond', 'shield', 'flame', 'leaf', 'wave', 'bolt', 'moon', 'sun', 'heart', 'anchor'];
const TWO_PLAYER = { pisti: true, tavla: true, okey: false, okey101: false, batak: false, satranc: true, bilardo: true };
/** Turnuva acilabilen oyunlar (Gunun Turnuvasi da bu sirayla listelenir). */
const T_GAMES = ['okey', 'tavla', 'okey101', 'pisti', 'batak', 'satranc', 'bilardo'];
/** Berabere biten eslesme en cok bu kadar kez yeniden oynanir; yine bozulmazsa kura cekilir. */
const MAX_REPLAYS = 2;
/** Gunun turnuvasi: her oyunda her zaman acik, ucretsiz bir turnuva (dolunca baslar, kazanana cip). */
const DAILY_TAG = 'daily';
const DAILY_SIZE = { pisti: 4, tavla: 8, okey: 4, okey101: 4, batak: 4, satranc: 4, bilardo: 4 };
const T_CONFIG = { pisti: { players: 2, target: 101 }, tavla: { matchLength: 3 }, okey: { mode: 'classic' }, okey101: { hands: 5, teams: false }, batak: { hands: 5 }, satranc: {}, bilardo: {} };

async function myClub(userId: string) {
  const { data } = await admin.from('club_members').select('club_id,role').eq('user_id', userId).maybeSingle();
  return data;
}

/** Kulupten ayrilma; baskan ayrilirsa kulup siradaki uyeye gecer, kimse kalmazsa kapanir. */
export async function leaveClub(userId: string) {
  const mine = await myClub(userId);
  if (!mine) return;
  await admin.from('club_members').delete().eq('club_id', mine.club_id).eq('user_id', userId);
  if (mine.role !== 'owner') return;
  const { data: next } = await admin.from('club_members').select('user_id,role').eq('club_id', mine.club_id).order('role').order('joined_at').limit(1);
  if (next?.length) {
    await admin.from('club_members').update({ role: 'owner' }).eq('club_id', mine.club_id).eq('user_id', next[0].user_id);
    await admin.from('clubs').update({ owner: next[0].user_id }).eq('id', mine.club_id);
  } else await admin.from('clubs').delete().eq('id', mine.club_id);
}

function cleanText(raw: unknown, min: number, max: number) {
  const c = cleanChat(raw, max);
  if (!c.ok || c.text.length < min || c.masked) return null;
  return c.text;
}

// ---------------- Turnuva motoru ----------------

function shuffle<T>(a: T[]) {
  const b = a.slice();
  for (let i = b.length - 1; i > 0; i--) {
    const j = crypto.getRandomValues(new Uint32Array(1))[0] % (i + 1);
    [b[i], b[j]] = [b[j], b[i]];
  }
  return b;
}

/** Oyunculari masalara boler: 2 kisilik oyunlarda ikiserli, 4 kisilik oyunlarda dorderli. */
function groupsOf(players: string[], game: string) {
  const per = TWO_PLAYER[game] ? 2 : 4;
  const out = [];
  for (let i = 0; i < players.length; i += per) out.push(players.slice(i, i + per));
  return out;
}

/**
 * Eslesme tablosunu kilitli gunceller: ayni anda biten iki mac birbirinin sonucunu silmez.
 * change tabloyu yerinde degistirir; false donerse yazilmaz, nesne donerse o alanlar da yazilir.
 */
export async function patchBracket(id: string, change: (bracket: any[], t: any) => Record<string, unknown> | void | false) {
  for (let i = 0; i < 12; i++) {
    const { data: t } = await admin.from('tournaments').select('*').eq('id', id).single();
    if (!t || t.status !== 'running' || !t.bracket?.length) return null;
    const bracket = structuredClone(t.bracket);
    const extra = change(bracket, t);
    if (extra === false) return null;
    const rev = t.bracket[0].rev;
    bracket[0].rev = (rev ?? 0) + 1;
    let q = admin.from('tournaments').update({ bracket, ...(extra ?? {}) }).eq('id', id).eq('status', 'running');
    q = rev == null ? q.is('bracket->0->rev', null) : q.eq('bracket->0->>rev', String(rev));
    const { data: ok } = await q.select('*');
    if (ok?.length) return ok[0];
    await new Promise((r) => setTimeout(r, 30 + Math.random() * 120));
  }
  throw new Error(`bracket busy ${id}`);
}

/** Turdaki bir eslesmenin masasini acar ve masa kimligini tabloya yazar. */
function openMatch(t: any, roundNo: number, i: number, ctx: any) {
  const at = (b: any[]) => b.find((r) => r.round === roundNo).matches[i];
  return startMatch(t, at(t.bracket), ctx, (roomId) =>
    patchBracket(t.id, (b) => {
      at(b).roomId = roomId;
    }),
  );
}

/** Bir turun butun masalarini acar. */
async function startRound(t: any, roundNo: number, ctx: any) {
  const round = t.bracket.find((r) => r.round === roundNo);
  for (let i = 0; i < round.matches.length; i++) await openMatch(t, roundNo, i, ctx);
}

async function startMatch(t: any, match: any, ctx: any, onRoom: (roomId: string) => Promise<unknown>) {
  const names = new Map((await admin.from('tournament_players').select('user_id,name').eq('tournament_id', t.id)).data?.map((r) => [r.user_id, r.name]) ?? []);
  const config = ADAPTERS[t.game].normalizeConfig(T_CONFIG[t.game]);
  const seatsN = match.players.length;
  const { data: room } = await admin
    .from('rooms')
    .insert({ game: t.game, config, seats: seatsN, host: match.players[0], is_private: true, salon: 'acemi', stake: 0, tournament_id: t.id, spectators: true, sponsor: t.sponsor ?? null, bots_at: new Date(Date.now() + 60_000).toISOString() })
    .select()
    .single();
  const rows = match.players.map((uid, i) => ({ room_id: room.id, seat: i, user_id: uid, name: names.get(uid) ?? 'Oyuncu' }));
  await admin.from('room_seats').insert(rows);
  await admin.from('inbox').insert(match.players.map((uid) => ({ user_id: uid, kind: 'invite', title: 'tournament', body: t.name, data: { tournament: t.id, roomId: room.id, game: t.game } })));
  for (const uid of match.players) notify(uid, 'match', { name: t.name, game: t.game }, { roomId: room.id });
  // Masa kimligi oyun baslamadan yazilir: hemen biten mac da tabloda bulunur
  await onRoom(room.id);
  await ctx.startGame(room, rows);
  return room.id;
}

async function beginTournament(t: any, ctx: any) {
  const { data: ps } = await admin.from('tournament_players').select('user_id').eq('tournament_id', t.id);
  const players = shuffle((ps ?? []).map((p) => p.user_id));
  const matches = groupsOf(players, t.game).map((g) => ({ players: g, roomId: null, winner: null }));
  const bracket = [{ round: 1, matches }];
  const { data: ok } = await admin.from('tournaments').update({ status: 'running', bracket, starts_at: new Date().toISOString() }).eq('id', t.id).eq('status', 'open').select('*');
  if (!ok?.length) return;
  await startRound(ok[0], 1, ctx);
  await track(null, 'tournament_start', { size: t.size }, t.game);
}

/** Turnuva masasi bitince cagrilir: kazanan bir sonraki tura gecer; tur bitince yeni masalar acilir. */
export async function advanceTournament(room: any, winners: number[], seats: any[], ctx: any) {
  let step: 'wait' | 'again' | 'next' | 'done' = 'wait';
  let at = 0;
  const t = await patchBracket(room.tournament_id, (bracket, cur) => {
    step = 'wait';
    const round = bracket[bracket.length - 1];
    const match = round.matches.find((m) => m.roomId === room.id);
    if (!match || match.winner) return false;
    const stay = seats.filter((s) => s.user_id && !s.is_bot);
    // Berabere (satranc): iki oyuncu da masadaysa mac yeniden oynanir, hak bitince kura cekilir
    if (!winners.length && stay.length > 1) {
      if ((match.replays ?? 0) < MAX_REPLAYS) {
        match.replays = (match.replays ?? 0) + 1;
        match.roomId = null;
        at = round.matches.indexOf(match);
        step = 'again';
        return;
      }
      winners = [shuffle(stay)[0].seat];
    }
    // Kazanan koltuk bot olduysa (oyuncu cikti) masadaki ilk gercek oyuncu gecer; hic yoksa bos
    const wSeat = seats.find((s) => winners.includes(s.seat) && s.user_id && !s.is_bot);
    match.winner = wSeat?.user_id ?? stay[0]?.user_id ?? match.players[0];
    if (!round.matches.every((m) => m.winner)) return;
    const next = round.matches.map((m) => m.winner);
    if (next.length === 1) {
      step = 'done';
      return { status: 'done', winner: next[0] };
    }
    step = 'next';
    // 4 kisilik oyunlarda 2 kazanan kaldiysa final 2 kisilik olamaz: kalanlar tek masada (botlarla) oynar
    bracket.push({ round: round.round + 1, matches: groupsOf(next, cur.game).map((g) => ({ players: g, roomId: null, winner: null })) });
  });
  if (!t) return;
  if (step === 'again') return openMatch(t, t.bracket[t.bracket.length - 1].round, at, ctx);
  if (step === 'next') return startRound(t, t.bracket[t.bracket.length - 1].round, ctx);
  if (step !== 'done') return;
  const champ = t.winner;
  const { data: wp } = await admin.from('profiles').select('badges,stats').eq('id', champ).single();
  const stats = { ...(wp?.stats ?? {}) };
  stats.trophies = [...(stats.trophies ?? []), { id: t.id, name: t.name, game: t.game, at: Date.now() }];
  await admin.from('profiles').update({ badges: [...(wp?.badges ?? []), { id: `trophy:${t.game}`, at: Date.now(), name: t.name }], stats }).eq('id', champ);
  // Gunun turnuvasi: kazanana cip odulu
  if (t.community === DAILY_TAG) await admin.rpc('wallet_apply', { p_user: champ, p_chips: DAILY_PRIZE, p_gems: 0, p_reason: 'tournament_daily', p_ref: t.id });
  await admin.from('inbox').insert({ user_id: champ, kind: 'system', title: 'tournamentWon', body: t.name, data: { type: 'tournamentWon', tournament: t.id } });
  await track(champ, 'tournament_won', {}, t.game);
}

/** Kulup puani (uye galibiyeti) ve haftalik kulup odulu. */
export async function addClubPoint(userId: string) {
  const c = await myClub(userId);
  if (c) await admin.rpc('add_club_score', { p_club: c.club_id, p_week: weekKey(Date.now()), p_points: 1 });
}

export async function closeClubWeekIfNeeded() {
  const prev = weekKey(Date.now() - 7 * 86400_000);
  const { error } = await admin.from('club_week_awards').insert({ week: prev });
  if (error) return;
  const { data: top } = await admin.from('club_scores').select('club_id,points').eq('week', prev).order('points', { ascending: false }).limit(3);
  const prizes = [5000, 3000, 2000];
  let rank = 0;
  for (const c of top ?? []) {
    const chips = prizes[rank++];
    const { data: members } = await admin.from('club_members').select('user_id').eq('club_id', c.club_id);
    for (const m of members ?? []) {
      await admin.rpc('wallet_apply', { p_user: m.user_id, p_chips: chips, p_gems: 0, p_reason: 'clubweek', p_ref: `${prev}:${rank}` });
      const { data: p } = await admin.from('profiles').select('badges').eq('id', m.user_id).single();
      await admin.from('profiles').update({ badges: [...(p?.badges ?? []), { id: `club:${prev}:${rank}`, at: Date.now() }] }).eq('id', m.user_id);
      await admin.from('inbox').insert({ user_id: m.user_id, kind: 'system', title: 'clubWeek', body: '', data: { type: 'clubWeek', rank, chips } });
    }
  }
}

export function communityOps(ctx: { startGame: (room: any, seats: any[]) => Promise<void> }) {
  return {
    async clubCreate(user, p, body) {
      if (await myClub(user.id)) throw new HttpError(409, 'club:already');
      const name = cleanText(body.name, 3, 24);
      if (!name) throw new HttpError(422, 'club:name');
      const desc = body.description ? cleanChat(body.description, 200) : null;
      const emblem = EMBLEMS.includes(body.emblem) ? body.emblem : 'star';
      const { error: payErr } = await admin.rpc('wallet_apply', { p_user: user.id, p_chips: 0, p_gems: -CLUB_COST_GEMS, p_reason: 'club', p_ref: name });
      if (payErr) throw new HttpError(402, 'gems');
      const { data: club, error } = await admin.from('clubs').insert({ name, emblem, description: desc?.ok ? desc.text : '', owner: user.id, open: body.open !== false }).select().single();
      if (error) {
        await admin.rpc('wallet_apply', { p_user: user.id, p_chips: 0, p_gems: CLUB_COST_GEMS, p_reason: 'club_refund', p_ref: name });
        throw new HttpError(409, 'club:taken');
      }
      await admin.from('club_members').insert({ club_id: club.id, user_id: user.id, role: 'owner' });
      await track(user.id, 'club_create');
      return { club };
    },

    async clubJoin(user, _p, body) {
      if (await myClub(user.id)) throw new HttpError(409, 'club:already');
      const { data: club } = await admin.from('clubs').select('*').eq('id', body.clubId).single();
      if (!club) throw new HttpError(404, 'club');
      const { count } = await admin.from('club_members').select('*', { count: 'exact', head: true }).eq('club_id', club.id);
      if ((count ?? 0) >= CLUB_MAX_MEMBERS) throw new HttpError(409, 'club:full');
      if (!club.open) {
        await admin.from('club_requests').upsert({ club_id: club.id, user_id: user.id });
        return { status: 'requested' };
      }
      await admin.from('club_members').insert({ club_id: club.id, user_id: user.id });
      return { status: 'joined' };
    },

    async clubRespond(user, _p, body) {
      const mine = await myClub(user.id);
      if (!mine || mine.club_id !== body.clubId || mine.role === 'member') throw new HttpError(403, 'club:role');
      await admin.from('club_requests').delete().eq('club_id', body.clubId).eq('user_id', body.userId);
      if (body.accept) {
        if (await myClub(body.userId)) return { status: 'other' };
        const { count } = await admin.from('club_members').select('*', { count: 'exact', head: true }).eq('club_id', body.clubId);
        if ((count ?? 0) >= CLUB_MAX_MEMBERS) throw new HttpError(409, 'club:full');
        await admin.from('club_members').insert({ club_id: body.clubId, user_id: body.userId });
      }
      return { ok: true };
    },

    async clubLeave(user) {
      await leaveClub(user.id);
      return { ok: true };
    },

    /** Baskan: uye cikarma, yardimci atama, ayar degistirme. */
    async clubManage(user, _p, body) {
      const mine = await myClub(user.id);
      if (!mine || mine.role === 'member') throw new HttpError(403, 'club:role');
      if (body.kick) {
        const { data: t } = await admin.from('club_members').select('role').eq('club_id', mine.club_id).eq('user_id', body.kick).single();
        if (!t || t.role === 'owner' || (t.role === 'admin' && mine.role !== 'owner')) throw new HttpError(403, 'club:role');
        await admin.from('club_members').delete().eq('club_id', mine.club_id).eq('user_id', body.kick);
      }
      if (body.promote && mine.role === 'owner') await admin.from('club_members').update({ role: body.demote ? 'member' : 'admin' }).eq('club_id', mine.club_id).eq('user_id', body.promote);
      if (mine.role === 'owner' && (body.description !== undefined || body.open !== undefined || body.emblem)) {
        const upd: any = {};
        if (body.description !== undefined) {
          const d = cleanChat(body.description || ' ', 200);
          upd.description = d.ok ? d.text : '';
        }
        if (body.open !== undefined) upd.open = !!body.open;
        if (EMBLEMS.includes(body.emblem)) upd.emblem = body.emblem;
        await admin.from('clubs').update(upd).eq('id', mine.club_id);
      }
      return { ok: true };
    },

    async clubInfo(user, _p, body) {
      const id = body.clubId ?? (await myClub(user.id))?.club_id;
      if (!id) return { club: null };
      const { data: club } = await admin.from('clubs').select('*').eq('id', id).single();
      const { data: members } = await admin.from('club_members').select('user_id,role,joined_at').eq('club_id', id);
      const ids = (members ?? []).map((m) => m.user_id);
      const { data: profs } = ids.length ? await admin.from('profiles').select('*').in('id', ids) : { data: [] };
      const by = new Map((profs ?? []).map((x) => [x.id, x]));
      const week = weekKey(Date.now());
      const { data: score } = await admin.from('club_scores').select('points').eq('club_id', id).eq('week', week).maybeSingle();
      const { count: better } = await admin.from('club_scores').select('*', { count: 'exact', head: true }).eq('week', week).gt('points', score?.points ?? 0);
      const { data: reqs } = await admin.from('club_requests').select('user_id').eq('club_id', id);
      const reqProfs = reqs?.length ? (await admin.from('profiles').select('*').in('id', reqs.map((r) => r.user_id))).data : [];
      const card = (x) => ({ id: x.id, name: displayName({ ...x, privacy: privacyOf(x) }), avatar: x.avatar, country: x.show_flag ? x.country : null, online: Date.now() - new Date(x.last_seen).getTime() < 120_000 });
      return {
        club,
        members: (members ?? []).map((m) => ({ ...card(by.get(m.user_id) ?? { id: m.user_id }), role: m.role })),
        week: { points: score?.points ?? 0, rank: (better ?? 0) + 1 },
        requests: (reqProfs ?? []).map(card),
        mine: ids.includes(user.id),
        myRole: (members ?? []).find((m) => m.user_id === user.id)?.role ?? null,
      };
    },

    async clubList(_user, _p, body) {
      const week = weekKey(Date.now());
      const q = String(body.q ?? '').replace(/[%_,()]/g, '').trim();
      let clubs;
      if (q) clubs = (await admin.from('clubs').select('*').ilike('name', `%${q}%`).limit(30)).data ?? [];
      else {
        const { data: top } = await admin.from('club_scores').select('club_id,points').eq('week', week).order('points', { ascending: false }).limit(30);
        const ids = (top ?? []).map((t) => t.club_id);
        const { data: rest } = await admin.from('clubs').select('*').order('created_at', { ascending: false }).limit(30);
        const byId = new Map((rest ?? []).map((c) => [c.id, c]));
        if (ids.length) for (const c of (await admin.from('clubs').select('*').in('id', ids)).data ?? []) byId.set(c.id, c);
        const pts = new Map((top ?? []).map((t) => [t.club_id, t.points]));
        clubs = [...byId.values()].sort((a, b) => (pts.get(b.id) ?? 0) - (pts.get(a.id) ?? 0)).map((c) => ({ ...c, points: pts.get(c.id) ?? 0 }));
      }
      const { data: counts } = await admin.from('club_members').select('club_id');
      const n = new Map();
      for (const c of counts ?? []) n.set(c.club_id, (n.get(c.club_id) ?? 0) + 1);
      return { clubs: clubs.map((c) => ({ ...c, members: n.get(c.id) ?? 0 })) };
    },

    /** Ana ekran: her oyunun "Gunun turnuvasi" (yoksa acilir) ve kac kisi kayitli. */
    async dailyTournaments(user) {
      const out = [];
      for (const game of T_GAMES) {
        let { data: t } = await admin.from('tournaments').select('*').eq('community', DAILY_TAG).eq('game', game).eq('status', 'open').order('created_at').limit(1).maybeSingle();
        if (!t) {
          const ins = await admin.from('tournaments').insert({ name: '★ Günün Turnuvası', game, size: DAILY_SIZE[game], created_by: null, community: DAILY_TAG }).select().single();
          t = ins.data;
        }
        if (!t) continue;
        const { data: ps } = await admin.from('tournament_players').select('user_id').eq('tournament_id', t.id);
        out.push({ id: t.id, game, size: t.size, count: ps?.length ?? 0, joined: !!ps?.some((x) => x.user_id === user.id), prize: DAILY_PRIZE });
      }
      return { list: out };
    },

    async tournamentCreate(user, p, body) {
      const game = T_GAMES.includes(body.game) ? body.game : null;
      if (!game) throw new HttpError(422, 't:game');
      const size = Number(body.size);
      const allowed = TWO_PLAYER[game] ? [4, 8, 16] : [4, 16];
      if (!allowed.includes(size)) throw new HttpError(422, 't:size');
      const name = cleanText(body.name, 3, 40);
      if (!name) throw new HttpError(422, 't:name');
      // Giris yalnizca ciple: eski surumdeki ekran elmas gonderirse turnuva acilmaz
      const entry = Number(body.entryChips ?? 0);
      if (Number(body.entryGems) > 0 || !TOURNAMENT_ENTRY_CHIPS.includes(entry)) throw new HttpError(422, 't:entry');
      let clubId = null;
      let clubs = null;
      if (body.clubOnly) {
        const mine = await myClub(user.id);
        if (!mine || mine.role === 'member') throw new HttpError(403, 'club:role');
        clubId = mine.club_id;
      }
      if (body.versusClub) {
        const mine = await myClub(user.id);
        if (!mine || mine.role === 'member') throw new HttpError(403, 'club:role');
        clubs = [mine.club_id, body.versusClub];
      }
      // Sponsorlu turnuva sadece yonetici acar (isletme adi/logosu)
      const sponsor = p.role === 'admin' && body.sponsor?.name ? { name: String(body.sponsor.name).slice(0, 40), logo: String(body.sponsor.logo ?? '').slice(0, 300) } : null;
      const community = body.community ? cleanText(body.community, 2, 40) : null;
      const { data: t } = await admin.from('tournaments').insert({ name, game, size, entry_chips: entry, created_by: user.id, club_id: clubId, clubs, sponsor, community }).select().single();
      await track(user.id, 'tournament_create', { size }, game);
      return { tournament: t };
    },

    async tournamentJoin(user, p, body) {
      const { data: t } = await admin.from('tournaments').select('*').eq('id', body.tournamentId).single();
      if (!t || t.status !== 'open') throw new HttpError(409, 't:closed');
      if (t.club_id || t.clubs) {
        const mine = await myClub(user.id);
        if (t.club_id && mine?.club_id !== t.club_id) throw new HttpError(403, 't:club');
        if (t.clubs && !t.clubs.includes(mine?.club_id)) throw new HttpError(403, 't:club');
      }
      // Eskiden elmasla acilmis turnuva: yeni kayit alinmaz, kayitli oyuncu ayrilip elmasini geri alabilir
      if (t.entry_gems) throw new HttpError(409, 't:closed');
      const { count } = await admin.from('tournament_players').select('*', { count: 'exact', head: true }).eq('tournament_id', t.id);
      if ((count ?? 0) >= t.size) throw new HttpError(409, 't:full');
      if (t.entry_chips) {
        const { error } = await admin.rpc('wallet_apply', { p_user: user.id, p_chips: -t.entry_chips, p_gems: 0, p_reason: 'tournament', p_ref: t.id });
        if (error) throw new HttpError(402, 'chips');
      }
      const { error } = await admin.from('tournament_players').insert({ tournament_id: t.id, user_id: user.id, name: displayName({ ...p, privacy: privacyOf(p) }) });
      if (error) {
        if (t.entry_chips) await admin.rpc('wallet_apply', { p_user: user.id, p_chips: t.entry_chips, p_gems: 0, p_reason: 'tournament_refund', p_ref: t.id });
        throw new HttpError(409, 't:joined');
      }
      if ((count ?? 0) + 1 >= t.size) await beginTournament(t, ctx);
      return { ok: true };
    },

    async tournamentLeave(user, _p, body) {
      const { data: t } = await admin.from('tournaments').select('*').eq('id', body.tournamentId).single();
      if (!t || t.status !== 'open') throw new HttpError(409, 't:closed');
      const { data: del } = await admin.from('tournament_players').delete().eq('tournament_id', t.id).eq('user_id', user.id).select('user_id');
      if (del?.length && (t.entry_chips || t.entry_gems)) await admin.rpc('wallet_apply', { p_user: user.id, p_chips: t.entry_chips ?? 0, p_gems: t.entry_gems, p_reason: 'tournament_refund', p_ref: t.id });
      return { ok: true };
    },
  };
}

// Oyun sonu ilerleme: XP, istatistik, unvan, sezon/siralama puani, gunluk gorev, basarim, davet odulu.
// Ayrica gorev odulu alma, siralama tablosu ve sezon kapanisi islemleri.
// @ts-nocheck
import {
  achievementsUnlocked,
  advanceTasks,
  localDate,
  MAX_WINS_SAME_OPP_DAY,
  monthKey,
  seasonEndsIn,
  seasonPrize,
  TASK_POOL,
  TASKS_ALL_BONUS_GEMS,
  tasksFor,
  titleFor,
  titlesGained,
  weekKey,
  displayName,
  levelOf,
  leagueFor,
} from '../_shared/games.js';
import { admin, getConfig, HttpError, isVip, privacyOf, profileOut, track } from './lib.ts';

const GAMES = ['pisti', 'tavla', 'okey', 'okey101', 'batak', 'poker', 'bilardo', 'satranc', 'rulet'];

async function inbox(userId: string, kind: string, title: string, body: string, data: any = null) {
  await admin.from('inbox').insert({ user_id: userId, kind, title, body, data });
}

function addItems(p: any, items: string[], days?: number) {
  const now = Date.now();
  const inv = [...(p.inventory ?? [])];
  for (const id of items) inv.push(days ? { id, at: now, until: now + days * 86400_000 } : { id, at: now });
  return inv;
}

/** Gunluk gorevleri (oyuncunun yerel gunune gore) getirir; gun degistiyse yenisini olusturur.
 *  Elmas satisi kapaliyken elmas isteyen "hediye gonder" gorevi verilmez. */
export function currentTasks(p: any, cfg: any) {
  const today = localDate(Date.now(), p.tz ?? 0);
  const t = p.tasks;
  if (t && t.date === today && Array.isArray(t.ids)) return t;
  return tasksFor(today, p.id, isVip(p), cfg.flags.piPayments ? [] : ['gift1']);
}

/**
 * Gorevleri kilitli kaydeder: okudugum gorevler bu arada degistiyse (odul alindi, baska oyun bitti)
 * yeniden okuyup tekrar dener. change null donerse yazilmaz. Kaydedilen gorevleri dondurur.
 */
async function saveTasks(userId: string, change: (t: any) => any | null) {
  const cfg = await getConfig();
  for (let i = 0; i < 8; i++) {
    const { data: p } = await admin.from('profiles').select('id,tz,tasks,vip_until').eq('id', userId).single();
    if (!p) return null;
    const next = change(currentTasks(p, cfg));
    if (!next) return null;
    let q = admin.from('profiles').update({ tasks: next }).eq('id', userId);
    q = p.tasks ? q.eq('tasks', JSON.stringify(p.tasks)) : q.is('tasks', null);
    const { data: ok } = await q.select('id');
    if (ok?.length) return next;
  }
  throw new HttpError(409, 'retry');
}

/** Oyuncunun bir olayla ilerlemesi (gorev + basarim sayaci). Profil satirini gunceller. */
export async function bumpProgress(userId: string, events: { on: string; game?: string; n?: number }[], achDelta: Record<string, number> = {}) {
  const { data: p } = await admin.from('profiles').select('*').eq('id', userId).single();
  if (!p) return;
  await saveTasks(userId, (t) => events.reduce((a, ev) => advanceTasks(a, ev), t));
  const stats = { ...(p.stats ?? {}) };
  const before = { ...(stats.ach ?? {}) };
  const ach = { ...before };
  for (const [k, v] of Object.entries(achDelta)) ach[k] = (ach[k] ?? 0) + (v as number);
  stats.ach = ach;
  await admin.from('profiles').update({ stats }).eq('id', userId);
  await grantAchievements(userId, before, ach, p);
}

async function grantAchievements(userId: string, before: any, after: any, p: any) {
  const have = (p.badges ?? []).map((b) => b.id);
  const got = achievementsUnlocked(before, after, have);
  if (!got.length) return;
  const badges = [...(p.badges ?? []), ...got.map((a) => ({ id: `ach:${a.id}`, at: Date.now() }))];
  await admin.from('profiles').update({ badges }).eq('id', userId);
  for (const a of got) {
    if (a.chips) await admin.rpc('wallet_apply', { p_user: userId, p_chips: a.chips, p_gems: 0, p_reason: 'achievement', p_ref: a.id });
    await inbox(userId, 'system', 'achievement', a.id, { type: 'achievement', id: a.id, chips: a.chips });
  }
}

/**
 * Bir oyuncunun oyun sonucu. humans: masadaki gercek oyuncu sayisi.
 * Bot masalarinda galibiyet unvan ve sezon puanina SAYILMAZ (istatistikte ayri tutulur).
 */
export async function settlePlayer(o: { userId: string; game: string; salon: string; win: boolean; humans: number; opponents: string[]; tally: Record<string, number>; roomId: string; stake: number; left?: boolean }) {
  const cfg = await getConfig();
  const { data: p } = await admin.from('profiles').select('*').eq('id', o.userId).single();
  if (!p) return;
  const stats = structuredClone(p.stats ?? {});
  const g = { played: 0, won: 0, tw: 0, bw: 0, ...(stats[o.game] ?? {}) };
  g.played++;
  if (o.left) {
    // Oyunu birakan: kayip yazilir ama XP, gorev, basarim ve davet ilerlemesi verilmez
    await admin.from('profiles').update({ stats: { ...stats, [o.game]: g } }).eq('id', o.userId);
    await track(o.userId, 'game_end', { win: false, left: true, salon: o.salon, humans: o.humans, stake: o.stake }, o.game);
    return;
  }
  let counts = false;
  if (o.win) {
    g.won++;
    if (o.humans >= 2) {
      // Galibiyet sisirme kontrolu: ayni rakiplere karsi 24 saatte cok fazla galibiyet sayilmaz
      const since = new Date(Date.now() - 86400_000).toISOString();
      const { data: recent } = await admin.from('events').select('data').eq('user_id', o.userId).eq('kind', 'win').gte('created_at', since).limit(300);
      const same = (recent ?? []).filter((e) => (e.data?.opp ?? []).some((x) => o.opponents.includes(x))).length;
      counts = same < MAX_WINS_SAME_OPP_DAY;
    }
    if (counts) g.tw++;
    else if (o.humans < 2) g.bw++;
  }
  const beforeTw = (stats[o.game]?.tw ?? 0) as number;
  stats[o.game] = g;
  // Basarim sayaclari
  const achBefore = { ...(stats.ach ?? {}) };
  const ach = { ...achBefore };
  ach.played = (ach.played ?? 0) + 1;
  if (o.win) ach.wins = (ach.wins ?? 0) + 1;
  for (const [k, v] of Object.entries(o.tally)) ach[k] = (ach[k] ?? 0) + v;
  const tried = new Set(stats.gamesTried ?? []);
  tried.add(o.game);
  stats.gamesTried = [...tried];
  ach.gamesTried = tried.size;
  if (o.opponents.length) {
    const { data: opp } = await admin.from('profiles').select('country').in('id', o.opponents);
    const cs = new Set(stats.countries ?? []);
    for (const x of opp ?? []) if (x.country) cs.add(x.country);
    stats.countries = [...cs].slice(0, 300);
    ach.countries = cs.size;
  }
  stats.ach = ach;
  // Gunluk gorevler
  await saveTasks(o.userId, (t) => {
    let n = advanceTasks(t, { on: 'play', game: o.game });
    if (o.win) n = advanceTasks(n, { on: 'win', game: o.game });
    for (const [k, v] of Object.entries(o.tally)) n = advanceTasks(n, { on: k, game: o.game, n: v });
    return n;
  }).catch((e) => console.error('tasks', e));

  const xp = (p.xp ?? 0) + cfg.economy.xpPlay + (o.win ? cfg.economy.xpWin : 0);
  const lvBefore = levelOf(p.xp ?? 0).level;
  await admin.from('profiles').update({ stats, xp, fair_play: Math.min(100, (p.fair_play ?? 100) + 1) }).eq('id', o.userId);

  if (o.win) await track(o.userId, 'win', { opp: o.opponents, room: o.roomId, counts }, o.game);
  await track(o.userId, 'game_end', { win: o.win, salon: o.salon, humans: o.humans, stake: o.stake }, o.game);

  // Seviye atlayinca kucuk cip odulu
  const lvAfter = levelOf(xp).level;
  if (lvAfter > lvBefore) {
    const reward = 500 * lvAfter;
    await admin.rpc('wallet_apply', { p_user: o.userId, p_chips: reward, p_gems: 0, p_reason: 'levelup', p_ref: String(lvAfter) });
    await inbox(o.userId, 'system', 'levelup', String(lvAfter), { type: 'levelup', level: lvAfter, chips: reward });
  }

  // Unvan
  if (counts) {
    const gained = titlesGained(beforeTw, g.tw, cfg.titles);
    if (gained.length) {
      let inv = p.inventory ?? [];
      for (const t of gained) {
        if (t.chips) await admin.rpc('wallet_apply', { p_user: o.userId, p_chips: t.chips, p_gems: 0, p_reason: 'title', p_ref: `${o.game}:${t.id}` });
        inv = addItems({ inventory: inv }, t.items);
        await inbox(o.userId, 'system', 'title', t.id, { type: 'title', game: o.game, title: t.id, chips: t.chips, items: t.items });
        // Masadakilere duyuru
        await admin.from('chat_messages').insert({ channel: `room:${o.roomId}`, user_id: null, name: 'Ludora', body: JSON.stringify({ sys: 'title', name: displayName({ ...p, privacy: privacyOf(p) }), game: o.game, title: t.id }) });
      }
      await admin.from('profiles').update({ inventory: inv }).eq('id', o.userId);
    }
    // Sezon ve siralama
    const w = cfg.season.weights[o.salon] ?? 1;
    const now = Date.now();
    for (const period of ['all', `m:${monthKey(now)}`, `w:${weekKey(now)}`]) {
      await admin.rpc('add_score', { p_user: o.userId, p_game: o.game, p_period: period, p_points: period.startsWith('m:') ? w : 1, p_wins: 1 });
    }
  }
  await grantAchievements(o.userId, achBefore, ach, { ...p, badges: p.badges });
  await maybeInviteReward(o.userId, ach.played ?? 0, p, cfg);
}

async function maybeInviteReward(userId: string, played: number, p: any, cfg: any) {
  if (!p.invited_by || p.invite_rewarded || played < cfg.invite.gamesNeeded) return;
  const { data: claimed } = await admin.from('profiles').update({ invite_rewarded: true }).eq('id', userId).eq('invite_rewarded', false).select('id');
  if (!claimed?.length) return;
  await admin.rpc('wallet_apply', { p_user: userId, p_chips: cfg.invite.inviteeChips, p_gems: 0, p_reason: 'invitee', p_ref: p.invited_by });
  const monthStart = new Date(new Date().toISOString().slice(0, 7) + '-01T00:00:00Z').toISOString();
  const { count } = await admin.from('wallet_ledger').select('*', { count: 'exact', head: true }).eq('user_id', p.invited_by).eq('reason', 'inviter').gte('created_at', monthStart);
  if ((count ?? 0) < cfg.invite.monthlyCap) {
    await admin.rpc('wallet_apply', { p_user: p.invited_by, p_chips: cfg.invite.inviterChips, p_gems: cfg.invite.inviterGems, p_reason: 'inviter', p_ref: userId });
    await inbox(p.invited_by, 'system', 'invite', '', { type: 'inviteReward', chips: cfg.invite.inviterChips, gems: cfg.invite.inviterGems });
    // 5 / 10 / 25 basarili davet rozeti
    const { count: total } = await admin.from('wallet_ledger').select('*', { count: 'exact', head: true }).eq('user_id', p.invited_by).eq('reason', 'inviter');
    const { data: inviter } = await admin.from('profiles').select('badges').eq('id', p.invited_by).single();
    const have = new Set((inviter?.badges ?? []).map((b) => b.id));
    const add = [5, 10, 25].filter((n) => (total ?? 0) >= n && !have.has(`invite:${n}`)).map((n) => ({ id: `invite:${n}`, at: Date.now() }));
    if (add.length) await admin.from('profiles').update({ badges: [...(inviter?.badges ?? []), ...add] }).eq('id', p.invited_by);
  }
  await track(userId, 'invite_complete');
}

/** Sezon kapanisi: gecen ayin ilk 100'une rozet + cip (bir kez). Herhangi bir istekte tetiklenebilir. */
export async function closeSeasonIfNeeded() {
  const now = new Date();
  const prev = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1)).toISOString().slice(0, 7);
  const cfg = await getConfig();
  for (const game of GAMES) {
    const { error } = await admin.from('season_awards').insert({ month: prev, game });
    if (error) continue; // zaten yapildi
    const { data: top } = await admin.from('scores').select('user_id,points').eq('game', game).eq('period', `m:${prev}`).order('points', { ascending: false }).limit(100);
    let rank = 0;
    for (const r of top ?? []) {
      rank++;
      const prize = (cfg.season.prizes ?? []).find((x) => rank >= x.from && rank <= x.to) ?? seasonPrize(rank);
      if (!prize) continue;
      await admin.rpc('wallet_apply', { p_user: r.user_id, p_chips: prize.chips, p_gems: 0, p_reason: 'season', p_ref: `${prev}:${game}:${rank}` });
      const { data: prof } = await admin.from('profiles').select('badges').eq('id', r.user_id).single();
      const badges = [...(prof?.badges ?? []), { id: `season:${prev}:${game}:${prize.badge}`, at: Date.now(), rank }];
      await admin.from('profiles').update({ badges }).eq('id', r.user_id);
      await inbox(r.user_id, 'system', 'season', '', { type: 'season', month: prev, game, rank, chips: prize.chips });
    }
  }
}

export const PROGRESS_OPS: Record<string, (user: any, p: any, body: any) => Promise<unknown>> = {
  async tasks(user, p) {
    let t = currentTasks(p, await getConfig());
    if (!p.tasks || p.tasks.date !== t.date) t = (await saveTasks(user.id, (x) => x)) ?? t;
    return { tasks: t, defs: t.ids.map((id) => TASK_POOL.find((d) => d.id === id)), bonusGems: TASKS_ALL_BONUS_GEMS };
  },

  async claimTask(user, _p, body) {
    const i = Number(body.index);
    let def = null;
    let bonus = 0;
    // Kilitli kayit: ayni odul ayni anda kac kez istenirse istensin bir kez verilir
    const next = await saveTasks(user.id, (t) => {
      def = TASK_POOL.find((d) => d.id === t.ids[i]);
      if (!def) throw new HttpError(400, 'task');
      if (t.claimed[i]) throw new HttpError(409, 'task:claimed');
      if (t.progress[i] < def.goal) throw new HttpError(409, 'task:notdone');
      const claimed = t.claimed.map((c, j) => c || j === i);
      const all = claimed.every(Boolean) && !t.bonus;
      bonus = all ? TASKS_ALL_BONUS_GEMS : 0;
      return { ...t, claimed, bonus: t.bonus || all };
    });
    await admin.rpc('wallet_apply', { p_user: user.id, p_chips: def.chips, p_gems: bonus, p_reason: 'task', p_ref: `${next.date}:${def.id}` });
    const { data: fresh } = await admin.from('profiles').select('*').eq('id', user.id).single();
    return { tasks: next, chips: def.chips, gems: bonus, profile: profileOut(fresh) };
  },

  /** Oyuncunun bu ayki ligi: tum oyunlardaki sezon puani toplami. */
  async myLeague(user) {
    const now = Date.now();
    const { data } = await admin.from('scores').select('points,wins').eq('user_id', user.id).eq('period', `m:${monthKey(now)}`);
    const points = (data ?? []).reduce((a, r) => a + (r.points ?? 0), 0);
    const wins = (data ?? []).reduce((a, r) => a + (r.wins ?? 0), 0);
    return { points, wins, league: leagueFor(points), endsIn: seasonEndsIn(now) };
  },

  /** Siralama: kind = 'week' | 'all' | 'season'. Oyuncunun kendi sirasi da doner. */
  async leaderboard(user, _p, body) {
    const game = GAMES.includes(body.game) ? body.game : 'pisti';
    const now = Date.now();
    const period = body.kind === 'week' ? `w:${weekKey(now)}` : body.kind === 'season' ? `m:${monthKey(now)}` : 'all';
    const order = period.startsWith('m:') ? 'points' : 'wins';
    const { data: rows } = await admin.from('scores').select('user_id,points,wins').eq('game', game).eq('period', period).order(order, { ascending: false }).limit(100);
    const ids = (rows ?? []).map((r) => r.user_id);
    const { data: profs } = ids.length ? await admin.from('profiles').select('*').in('id', ids) : { data: [] };
    const by = new Map((profs ?? []).map((x) => [x.id, x]));
    const list = (rows ?? []).map((r, i) => {
      const x = by.get(r.user_id) ?? {};
      return { rank: i + 1, id: r.user_id, name: displayName({ ...x, privacy: privacyOf(x) }), avatar: x.avatar, country: x.show_flag ? x.country : null, points: r.points, wins: r.wins, title: titleFor(x.stats?.[game]?.tw ?? 0).id };
    });
    const { data: mine } = await admin.from('scores').select('points,wins').eq('user_id', user.id).eq('game', game).eq('period', period).maybeSingle();
    let myRank = null;
    if (mine) {
      const { count } = await admin.from('scores').select('*', { count: 'exact', head: true }).eq('game', game).eq('period', period).gt(order, mine[order]);
      myRank = (count ?? 0) + 1;
    }
    return { list, me: mine ? { ...mine, rank: myRank } : null, endsIn: period.startsWith('m:') ? seasonEndsIn(now) : null };
  },
};

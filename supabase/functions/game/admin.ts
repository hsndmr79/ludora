// Yonetici paneli islemleri (sadece role = 'admin'). Fiyat/oran degisiklikleri gecmise yazilir ve geri alinabilir.
// Yapay zeka asla kendi basina ayar degistirmez: oneriler panelde Onayla/Reddet ile uygulanir.
// @ts-nocheck
import { ADAPTERS, displayName, mergeConfig, DEFAULT_CONFIG } from '../_shared/games.js';
import { admin, freeTableNo, getConfig, HttpError, privacyOf } from './lib.ts';
import { aiAsk, aiEnabled, aiReport, aiTranslate, aiTranslateMany } from './ai.ts';

const LANGS = ['tr', 'en', 'ar', 'fa', 'ur', 'hi', 'bn', 'id', 'ms', 'vi', 'th', 'fil', 'zh', 'ko', 'ja', 'ru', 'uk', 'de', 'fr', 'es', 'pt', 'it', 'az', 'sw', 'ha', 'yo'];
const EDITABLE_ROOTS = ['economy', 'shop', 'titles', 'season', 'invite', 'birthday', 'flags'];

function requireAdmin(p: any) {
  if (p.role !== 'admin') throw new HttpError(403, 'admin only');
}

async function log(adminId: string, action: string, target: string | null, data: any = null) {
  await admin.from('admin_actions').insert({ admin_id: adminId, action, target, data });
}

async function setConfigKey(adminId: string, key: string, value: unknown, note: string) {
  if (!EDITABLE_ROOTS.includes(key)) throw new HttpError(422, 'config:key');
  const { data: old } = await admin.from('app_config').select('value').eq('key', key).maybeSingle();
  await admin.from('app_config').upsert({ key, value, updated_at: new Date().toISOString(), updated_by: adminId });
  await admin.from('config_history').insert({ key, old_value: old?.value ?? null, new_value: value, note, changed_by: adminId });
  await getConfig(true);
}

/** "shop.gemPacks.small.pi" gibi bir yolu gunceller (dizilerde id ile eslestirir). */
function setPath(cfg: any, path: string, to: number) {
  const parts = path.split('.');
  const root = parts[0];
  const obj = structuredClone(cfg[root]);
  let cur = obj;
  for (let i = 1; i < parts.length - 1; i++) {
    const k = parts[i];
    if (Array.isArray(cur)) {
      cur = cur.find((x) => x.id === k);
      if (!cur) throw new HttpError(422, 'config:path');
    } else {
      if (cur[k] === undefined) cur[k] = {};
      cur = cur[k];
    }
  }
  const last = parts[parts.length - 1];
  if (typeof to !== 'number' || !Number.isFinite(to) || to < 0) throw new HttpError(422, 'config:value');
  if (path === 'economy.rake' && to > 0.3) throw new HttpError(422, 'config:rake');
  cur[last] = to;
  return { root, value: obj };
}

async function stats(days = 7) {
  const { data, error } = await admin.rpc('admin_stats', { p_days: days });
  if (error) throw new HttpError(500, error.message);
  return data;
}

async function nameMap(ids: string[]) {
  const uniq = [...new Set(ids.filter(Boolean))];
  if (!uniq.length) return new Map();
  const { data } = await admin.from('profiles').select('*').in('id', uniq);
  return new Map((data ?? []).map((x) => [x.id, { id: x.id, name: displayName({ ...x, privacy: { nickOnly: false } }), pi: x.pi_username, country: x.country, suspended: x.suspended_until, muted: x.muted_until, ageBlocked: x.age_blocked, fairPlay: x.fair_play, photo: x.photo_url }]));
}

export const ADMIN_OPS: Record<string, (user: any, p: any, body: any) => Promise<unknown>> = {
  async adminStats(_u, p, body) {
    requireAdmin(p);
    return { stats: await stats(Number(body.days) || 7), ai: aiEnabled() };
  },

  async adminConfig(_u, p) {
    requireAdmin(p);
    const { data: hist } = await admin.from('config_history').select('*').order('created_at', { ascending: false }).limit(50);
    return { config: await getConfig(true), defaults: DEFAULT_CONFIG, history: hist ?? [] };
  },

  async adminConfigSet(user, p, body) {
    requireAdmin(p);
    // Tam bolum yazilir (or. economy); bilinmeyen alanlari birlestirmeyle varsayilana gore temizle
    const merged = mergeConfig([{ key: body.key, value: body.value }]);
    await setConfigKey(user.id, body.key, merged[body.key], String(body.note ?? '').slice(0, 200));
    return { config: await getConfig(true) };
  },

  async adminApplyProposal(user, p, body) {
    requireAdmin(p);
    const cfg = await getConfig(true);
    const { root, value } = setPath(cfg, String(body.path ?? ''), Number(body.to));
    await setConfigKey(user.id, root, value, `AI onerisi: ${String(body.reason ?? '').slice(0, 180)}`);
    return { config: await getConfig(true) };
  },

  async adminConfigRevert(user, p, body) {
    requireAdmin(p);
    const { data: h } = await admin.from('config_history').select('*').eq('id', body.id).single();
    if (!h) throw new HttpError(404, 'history');
    if (h.old_value === null) await admin.from('app_config').delete().eq('key', h.key);
    else await admin.from('app_config').upsert({ key: h.key, value: h.old_value, updated_at: new Date().toISOString(), updated_by: user.id });
    await admin.from('config_history').insert({ key: h.key, old_value: h.new_value, new_value: h.old_value, note: `Geri alindi (#${h.id})`, changed_by: user.id });
    return { config: await getConfig(true) };
  },

  async adminReports(_u, p, body) {
    requireAdmin(p);
    const status = ['open', 'closed', 'actioned', 'forwarded'].includes(body.status) ? body.status : 'open';
    const { data } = await admin.from('reports').select('*').eq('status', status).order('created_at', { ascending: status !== 'open' ? false : true }).limit(100);
    const list = data ?? [];
    const order = { urgent: 0, high: 1, normal: 2 };
    if (status === 'open') list.sort((a, b) => order[a.priority] - order[b.priority] || +new Date(a.created_at) - +new Date(b.created_at));
    const names = await nameMap(list.flatMap((r) => [r.reporter, r.target]));
    const { data: counts } = await admin.from('reports').select('target').in('target', [...new Set(list.map((r) => r.target))]);
    const per = new Map();
    for (const c of counts ?? []) per.set(c.target, (per.get(c.target) ?? 0) + 1);
    return { list: list.map((r) => ({ ...r, reporterInfo: names.get(r.reporter), targetInfo: names.get(r.target), targetReports: per.get(r.target) ?? 0, ageEvidence: (r.evidence ?? []).filter((e) => e.ageFlag) })) };
  },

  /**
   * Sikayet sonucu. Tek sikayet otomatik islem baslatmaz; karar yonetici + somut delil ile verilir.
   * action: close | mute | suspend | ageBlock | forward | photoReject
   */
  async adminReportResolve(user, p, body) {
    requireAdmin(p);
    const { data: r } = await admin.from('reports').select('*').eq('id', body.id).single();
    if (!r) throw new HttpError(404, 'report');
    const days = Math.max(1, Math.min(365, Number(body.days) || 3));
    const until = new Date(Date.now() + days * 86400_000).toISOString();
    let status = 'actioned';
    if (body.action === 'close') status = 'closed';
    else if (body.action === 'forward') status = 'forwarded';
    else if (body.action === 'mute') await admin.from('profiles').update({ muted_until: until }).eq('id', r.target);
    else if (body.action === 'suspend') await admin.from('profiles').update({ suspended_until: until, suspend_reason: r.category }).eq('id', r.target);
    else if (body.action === 'ageBlock') {
      if (!(r.evidence ?? []).some((e) => e.ageFlag) && !body.evidenceConfirmed) throw new HttpError(409, 'age:noEvidence');
      await admin.from('profiles').update({ age_blocked: true }).eq('id', r.target);
    } else if (body.action === 'photoReject') await admin.from('profiles').update({ photo_ok: false }).eq('id', r.target);
    else throw new HttpError(422, 'action');
    if (status === 'actioned') {
      const { data: t } = await admin.from('profiles').select('fair_play').eq('id', r.target).single();
      await admin.from('profiles').update({ fair_play: Math.max(0, (t?.fair_play ?? 100) - 10) }).eq('id', r.target);
    }
    await admin.from('reports').update({ status, resolution: String(body.note ?? body.action).slice(0, 500), resolved_by: user.id, resolved_at: new Date().toISOString() }).eq('id', r.id);
    await log(user.id, `report:${body.action}`, r.target, { report: r.id, days });
    return { ok: true };
  },

  /** Kolluk kuvvetleriyle yasal paylasim icin delil paketi (tarih, saat, kimlikler, mesajlar). */
  async adminReportExport(user, p, body) {
    requireAdmin(p);
    const { data: r } = await admin.from('reports').select('*').eq('id', body.id).single();
    if (!r) throw new HttpError(404, 'report');
    const names = await nameMap([r.reporter, r.target]);
    await log(user.id, 'report:export', r.target, { report: r.id });
    return { package: { exportedAt: new Date().toISOString(), report: r, reporter: names.get(r.reporter), target: names.get(r.target), note: 'Bu paket ilgili ulkenin yasalarina (KVKK/GDPR) uygun olarak yalnizca yetkili makamlarla paylasilmalidir.' } };
  },

  async adminUser(_u, p, body) {
    requireAdmin(p);
    let q = admin.from('profiles').select('*').limit(20);
    const s = String(body.q ?? '').trim().replace(/[%_,()]/g, '');
    if (/^[0-9a-f-]{36}$/.test(s)) q = q.eq('id', s);
    else if (s) q = q.or(`nickname.ilike.%${s}%,pi_username.ilike.%${s}%,name.ilike.%${s}%`);
    const { data } = await q;
    return { list: (data ?? []).map((x) => ({ id: x.id, name: displayName({ ...x, privacy: { nickOnly: false } }), nickname: x.nickname, pi: x.pi_username, chips: x.chips, gems: x.gems, xp: x.xp, country: x.country, created: x.created_at, lastSeen: x.last_seen, muted: x.muted_until, suspended: x.suspended_until, ageBlocked: x.age_blocked, fairPlay: x.fair_play, role: x.role, deleteRequested: x.delete_requested_at, photo: x.photo_url })) };
  },

  async adminUserAction(user, p, body) {
    requireAdmin(p);
    const days = Math.max(1, Math.min(365, Number(body.days) || 3));
    const until = new Date(Date.now() + days * 86400_000).toISOString();
    const map = {
      mute: { muted_until: until },
      unmute: { muted_until: null },
      suspend: { suspended_until: until, suspend_reason: String(body.reason ?? 'admin').slice(0, 100) },
      unsuspend: { suspended_until: null },
      ageBlock: { age_blocked: true },
      ageUnblock: { age_blocked: false },
      photoReject: { photo_ok: false },
      photoAllow: { photo_ok: true },
    };
    const upd = map[body.action];
    if (!upd) throw new HttpError(422, 'action');
    await admin.from('profiles').update(upd).eq('id', body.userId);
    await log(user.id, `user:${body.action}`, body.userId, { days });
    return { ok: true };
  },

  async adminTickets(_u, p, body) {
    requireAdmin(p);
    const status = ['open', 'answered', 'closed'].includes(body.status) ? body.status : 'open';
    const { data } = await admin.from('support_tickets').select('*').eq('status', status).order('created_at').limit(100);
    const names = await nameMap((data ?? []).map((t) => t.user_id));
    return { list: (data ?? []).map((t) => ({ ...t, user: names.get(t.user_id) })) };
  },

  async adminTicketReply(user, p, body) {
    requireAdmin(p);
    const reply = String(body.reply ?? '').trim().slice(0, 2000);
    const { data: t } = await admin.from('support_tickets').update({ reply, status: body.close ? 'closed' : 'answered', replied_at: new Date().toISOString() }).eq('id', body.id).select('*').single();
    if (!t) throw new HttpError(404, 'ticket');
    if (reply && t.user_id) await admin.from('inbox').insert({ user_id: t.user_id, kind: 'support', title: t.topic, body: reply, data: { ticket: t.id } });
    // Dogum gunu duzeltme talebi: yonetici dogum gununu sifirlayabilir
    if (body.resetBirthday && t.user_id) await admin.from('profiles').update({ birthday: null }).eq('id', t.user_id);
    await log(user.id, 'ticket:reply', t.user_id, { ticket: t.id });
    return { ok: true };
  },

  /** Duyuru: once onizleme (ceviriler), sonra "Tum kullanicilara gonder" onayi. Onaysiz gonderim yok. */
  async adminAnnounce(user, p, body) {
    requireAdmin(p);
    const title = String(body.title ?? '').trim().slice(0, 120);
    const text = String(body.body ?? '').trim().slice(0, 3000);
    if (!title || !text) throw new HttpError(422, 'announce:empty');
    const langs: string[] = (Array.isArray(body.langs) && body.langs.length ? body.langs : LANGS).filter((l) => LANGS.includes(l));
    if (!body.confirm) {
      const translations = aiEnabled() ? await aiTranslateMany(title, text, langs.filter((l) => l !== 'tr')) : {};
      translations.tr = { title, body: text };
      return { preview: translations, langs };
    }
    const translations = body.translations ?? { tr: { title, body: text } };
    let q = admin.from('profiles').select('id,lang,country').limit(100000);
    if (Array.isArray(body.countries) && body.countries.length) q = q.in('country', body.countries);
    const { data: users } = await q;
    const rows = (users ?? [])
      .filter((u) => !body.onlyLangs || langs.includes((u.lang ?? 'en').slice(0, 2)))
      .map((u) => {
        const l = (u.lang ?? 'en').toLowerCase();
        const tr = translations[l] ?? translations[l.slice(0, 2)] ?? translations.en ?? translations.tr;
        return { user_id: u.id, kind: 'announcement', title: tr.title, body: tr.body, data: { official: true } };
      });
    for (let i = 0; i < rows.length; i += 500) await admin.from('inbox').insert(rows.slice(i, i + 500));
    const { data: ann } = await admin.from('announcements').insert({ title: Object.fromEntries(Object.entries(translations).map(([k, v]) => [k, v.title])), body: Object.fromEntries(Object.entries(translations).map(([k, v]) => [k, v.body])), target: { countries: body.countries ?? null, langs }, sent_by: user.id, recipients: rows.length }).select('id').single();
    await log(user.id, 'announce', null, { id: ann?.id, recipients: rows.length });
    return { sent: rows.length };
  },

  async adminAsk(user, p, body) {
    requireAdmin(p);
    const q = String(body.question ?? '').trim().slice(0, 1000);
    if (!q) throw new HttpError(422, 'ask:empty');
    const { data: hist } = await admin.from('ai_chats').select('question,answer').eq('admin_id', user.id).order('created_at', { ascending: false }).limit(6);
    const s = await stats(Number(body.days) || 30);
    const out = await aiAsk(q, s, await getConfig(true), (hist ?? []).reverse().map((h) => ({ q: h.question, a: h.answer })));
    await admin.from('ai_chats').insert({ admin_id: user.id, question: q, answer: out.answer, proposals: out.proposals });
    return out;
  },

  async adminAiHistory(user, p) {
    requireAdmin(p);
    const { data } = await admin.from('ai_chats').select('*').eq('admin_id', user.id).order('created_at', { ascending: false }).limit(30);
    return { list: data ?? [] };
  },

  /** Gunluk rapor: bugun yoksa olusturur (ya da force ile yeniler). */
  async adminDailyReport(_u, p, body) {
    requireAdmin(p);
    const day = new Date().toISOString().slice(0, 10);
    if (!body.force) {
      const { data } = await admin.from('ai_reports').select('*').eq('day', day).maybeSingle();
      if (data) return { report: data };
    }
    const s = { day: await stats(1), week: await stats(7), month: await stats(30) };
    const out = await aiReport(s, await getConfig(true));
    const { data } = await admin.from('ai_reports').upsert({ day, ...out }, { onConflict: 'day' }).select('*').single();
    return { report: data };
  },

  async adminReportsHistory(_u, p) {
    requireAdmin(p);
    const { data } = await admin.from('ai_reports').select('day,title,alerts').order('day', { ascending: false }).limit(60);
    return { list: data ?? [] };
  },

  async adminEvent(user, p, body) {
    requireAdmin(p);
    if (body.delete) {
      await admin.from('app_events').delete().eq('id', body.delete);
      return { ok: true };
    }
    const name = typeof body.name === 'object' ? body.name : { tr: String(body.name ?? ''), en: String(body.nameEn ?? body.name ?? '') };
    const { data } = await admin.from('app_events').insert({ name, theme: String(body.theme ?? 'default').slice(0, 30), region: Array.isArray(body.region) && body.region.length ? body.region : null, starts_at: body.startsAt, ends_at: body.endsAt }).select('*').single();
    await log(user.id, 'event:create', null, { id: data?.id });
    return { event: data };
  },

  /** Isletme sponsorlugu: markali sanal masa (masada isletmenin adi ve logosu gorunur). */
  async adminSponsorTable(user, p, body) {
    requireAdmin(p);
    const game = ['pisti', 'tavla', 'okey', 'okey101', 'batak', 'poker', 'bilardo', 'satranc', 'rulet'].includes(body.game) ? body.game : 'okey';
    const configs = { pisti: { players: 2, target: 101, hands: 5 }, tavla: { matchLength: 3 }, okey: { mode: 'classic', hands: 5 }, okey101: { hands: 5, teams: false, assist: true }, batak: { hands: 5 }, poker: { players: 6 }, bilardo: {}, satranc: {}, rulet: { players: 4, rounds: 10 } };
    const config = ADAPTERS[game].normalizeConfig(configs[game]);
    const seats = ADAPTERS[game].seatsFor(config);
    const sponsor = { name: String(body.name ?? '').slice(0, 40), logo: String(body.logo ?? '').slice(0, 300), url: String(body.url ?? '').slice(0, 200) };
    if (!sponsor.name) throw new HttpError(422, 'sponsor:name');
    const { data: room } = await admin.from('rooms').insert({ game, table_no: await freeTableNo(game), config, seats, host: user.id, salon: 'acemi', stake: Math.max(0, Number(body.stake) || 100), sponsor, bots_at: new Date(Date.now() + 15 * 60_000).toISOString() }).select().single();
    await admin.from('room_seats').insert(Array.from({ length: seats }, (_, i) => ({ room_id: room.id, seat: i })));
    await log(user.id, 'sponsor:table', null, { room: room.id, sponsor });
    return { roomId: room.id };
  },

  async adminLog(_u, p) {
    requireAdmin(p);
    const { data } = await admin.from('admin_actions').select('*').order('created_at', { ascending: false }).limit(100);
    return { list: data ?? [] };
  },
};

/** Oyuncu: sohbette "Cevir" (saatte 60 ile sinirli). */
export async function translateOp(user: any, p: any, body: any) {
  const cfg = await getConfig();
  if (!cfg.flags.translate || !aiEnabled()) throw new HttpError(503, 'translate:disabled');
  const text = String(body.text ?? '').slice(0, 300);
  const lang = /^[a-z]{2,3}(-[A-Za-z]{2,4})?$/.test(String(body.lang)) ? body.lang : 'en';
  const since = new Date(Date.now() - 3600_000).toISOString();
  const { count } = await admin.from('events').select('*', { count: 'exact', head: true }).eq('user_id', user.id).eq('kind', 'translate').gte('created_at', since);
  if ((count ?? 0) >= 60) throw new HttpError(429, 'translate:limit');
  await admin.from('events').insert({ user_id: user.id, kind: 'translate', data: { lang } });
  return { text: await aiTranslate(text, lang) };
}

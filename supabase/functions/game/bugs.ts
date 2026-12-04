// Test donemi hata bildirimleri: 🐞 dugmesi, istemci hatalari ve sunucu hatalari buraya duser.
// Gelistirici (Claude) bunlari okuyup duzeltir; durum ve kisa aciklama test edene geri gosterilir.
// @ts-nocheck
import { admin, getConfig, HttpError } from './lib.ts';

const CATEGORIES = ['dondu', 'kural', 'goruntu', 'baglanti', 'diger'];
const MAX_JSON = 60_000; // bir alan icin ust sinir (karakter)

const clip = (v: unknown, max = MAX_JSON) => {
  try {
    const s = JSON.stringify(v ?? null);
    return s.length > max ? { truncated: true, head: s.slice(0, max) } : v;
  } catch {
    return null;
  }
};
const str = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : null);
const isUuid = (v: unknown) => typeof v === 'string' && /^[0-9a-f-]{36}$/i.test(v);

async function testModeOn() {
  const cfg = await getConfig();
  return !!cfg.flags?.testMode;
}

export const BUG_OPS = {
  /** Bildirim kaydet. kind: manual | auto */
  async bugReport(user, body) {
    if (!(await testModeOn())) throw new HttpError(403, 'test mode off');
    const kind = body.kind === 'auto' ? 'auto' : 'manual';
    // Kotuye kullanim siniri: kisi basi saatte 40 bildirim
    const since = new Date(Date.now() - 3600_000).toISOString();
    const { count } = await admin.from('bug_reports').select('*', { count: 'exact', head: true }).eq('user_id', user.id).gte('created_at', since);
    if ((count ?? 0) >= 40) throw new HttpError(429, 'too many reports');
    const fingerprint = str(body.fingerprint, 200);
    // Ayni kisiden 10 dk icinde ayni otomatik hata tekrar gelirse yeni kayit acma
    if (kind === 'auto' && fingerprint) {
      const recent = new Date(Date.now() - 600_000).toISOString();
      const { data: dup } = await admin.from('bug_reports').select('id').eq('user_id', user.id).eq('fingerprint', fingerprint).gte('created_at', recent).limit(1);
      if (dup?.length) return { ok: true, id: dup[0].id, dup: true };
    }
    const row = {
      user_id: user.id,
      kind,
      category: CATEGORIES.includes(body.category) ? body.category : kind === 'auto' ? null : 'diger',
      note: str(body.note, 1000),
      screen: str(body.screen, 80),
      game: str(body.game, 20),
      room_id: isUuid(body.roomId) ? body.roomId : null,
      context: clip(body.context) ?? {},
      breadcrumbs: clip(body.breadcrumbs, 30_000) ?? [],
      errors: clip(body.errors, 20_000) ?? [],
      device: clip(body.device, 4_000) ?? {},
      app_version: str(body.appVersion, 40),
      fingerprint,
    };
    const { data, error } = await admin.from('bug_reports').insert(row).select('id').single();
    if (error) throw new HttpError(500, 'save failed');
    return { ok: true, id: data.id };
  },

  /** Test edenin kendi bildirimleri ve durumlari (duzeltildi mi?). */
  async myReports(user) {
    const { data } = await admin
      .from('bug_reports')
      .select('id,kind,category,note,status,resolution,created_at,updated_at')
      .eq('user_id', user.id)
      .neq('kind', 'server')
      .order('created_at', { ascending: false })
      .limit(20);
    return { reports: data ?? [] };
  },
};

/** Sunucuda beklenmeyen hata (500) olunca kaydeder; test modu kapaliysa bir sey yapmaz. */
export async function recordServerError(userId: string | null, op: string, e: unknown, body: any) {
  try {
    if (!(await testModeOn())) return;
    const msg = e instanceof Error ? e.message : String(e);
    const stack = e instanceof Error ? (e.stack ?? '').split('\n').slice(0, 8).join('\n') : '';
    const safeBody = { ...(body ?? {}) };
    delete safeBody.paymentId;
    delete safeBody.txid;
    await admin.from('bug_reports').insert({
      user_id: userId,
      kind: 'server',
      screen: `op:${op}`,
      game: typeof body?.game === 'string' ? body.game : null,
      room_id: isUuid(body?.roomId) ? body.roomId : null,
      context: clip({ op, body: safeBody }, 10_000),
      errors: [{ message: msg.slice(0, 500), stack }],
      fingerprint: `server:${op}:${msg.slice(0, 120)}`,
    });
  } catch {
    /* yok say */
  }
}

/** Masa hamle gecmisi (hatayi tekrar oynatmak icin). Hata olursa oyunu bozmaz. */
export async function logMove(roomId: string, version: number, seat: number | null, by: string, action: unknown) {
  try {
    await admin.from('room_moves').insert({ room_id: roomId, version, seat, by, action: clip(action, 200_000) });
  } catch {
    /* yok say */
  }
}

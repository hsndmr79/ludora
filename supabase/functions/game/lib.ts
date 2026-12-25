// Ortak sunucu yardimcilari: yonetici istemcisi, CORS, hata tipi, profil.
// @ts-nocheck
import { createClient } from 'npm:@supabase/supabase-js@2';
import { emptyDaily, levelOf, DEFAULT_PRIVACY, displayName, makeInviteCode, mergeConfig } from '../_shared/games.js';

const URL = Deno.env.get('SUPABASE_URL')!;
const SERVICE = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const ALLOWED = (Deno.env.get('ALLOWED_ORIGINS') ?? 'https://ludora-rust.vercel.app,http://localhost:5173,http://localhost:4173,http://localhost:5391').split(',');

export const admin = createClient(URL, SERVICE, { auth: { persistSession: false } });

export function cors(req: Request) {
  const origin = req.headers.get('origin') ?? '';
  return {
    'Access-Control-Allow-Origin': ALLOWED.includes(origin) ? origin : ALLOWED[0],
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-region',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    Vary: 'Origin',
  };
}

export const json = (req: Request, body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors(req), 'Content-Type': 'application/json' } });

export class HttpError extends Error {
  constructor(public status: number, msg: string) {
    super(msg);
  }
}

let cfgCache: { at: number; value: any } | null = null;
/** Yonetici ayarlari (60 sn onbellek). */
export async function getConfig(fresh = false) {
  if (!fresh && cfgCache && Date.now() - cfgCache.at < 60_000) return cfgCache.value;
  const { data } = await admin.from('app_config').select('key,value');
  const value = mergeConfig(data ?? []);
  cfgCache = { at: Date.now(), value };
  return value;
}

/** Askiya alinmis veya yas nedeniyle engellenmis hesap islem yapamaz. */
export function gate(p: any) {
  if (p.age_blocked) throw new HttpError(403, 'account:age');
  if (p.suspended_until && new Date(p.suspended_until).getTime() > Date.now()) throw new HttpError(403, 'account:suspended');
}

/** Basit olay kaydi (rapor icin; hata olursa oyunu bozmaz). */
export async function track(userId: string | null, kind: string, data: Record<string, unknown> = {}, game?: string) {
  try {
    await admin.from('events').insert({ user_id: userId, kind, game: game ?? null, data });
  } catch {
    /* yok say */
  }
}

// ---------------- Profil ve cuzdan ----------------

export async function getOrCreateProfile(user: any) {
  const { data: p } = await admin.from('profiles').select('*').eq('id', user.id).maybeSingle();
  if (p) {
    if (!p.invite_code) {
      const code = makeInviteCode();
      await admin.from('profiles').update({ invite_code: code }).eq('id', user.id).is('invite_code', null);
      p.invite_code = code;
    }
    return p;
  }
  const cfg = await getConfig();
  const { error } = await admin.from('profiles').insert({ id: user.id, name: 'Oyuncu', chips: 0, invite_code: makeInviteCode() });
  if (!error) await admin.rpc('wallet_apply', { p_user: user.id, p_chips: cfg.economy.startChips, p_gems: 0, p_reason: 'welcome' });
  await track(user.id, 'signup');
  const { data: created } = await admin.from('profiles').select('*').eq('id', user.id).single();
  return created;
}

export const isVip = (p: any) => !!p.vip_until && new Date(p.vip_until).getTime() > Date.now();
export const privacyOf = (p: any) => ({ ...DEFAULT_PRIVACY, ...(p.privacy ?? {}) });

/** Oyuncunun kendisine giden tam profil (gizli alanlar dahil). */
export function profileOut(p: any) {
  return {
    id: p.id,
    nickname: p.nickname,
    realName: p.real_name,
    name: displayName({ ...p, privacy: privacyOf(p) }),
    avatar: p.avatar,
    photoUrl: p.photo_ok ? p.photo_url : null,
    country: p.country,
    countrySetAt: p.country_set_at,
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
    privacy: privacyOf(p),
    settings: p.settings ?? {},
    fairPlay: p.fair_play,
    verified: p.verified,
    piUsername: p.pi_username,
    birthday: p.birthday,
    inviteCode: p.invite_code,
    invitedBy: p.invited_by,
    lang: p.lang,
    role: p.role,
    termsAt: p.terms_at,
    mutedUntil: p.muted_until,
    deleteRequestedAt: p.delete_requested_at,
  };
}

/** Bu oyunda acik/oynanan masalarin kullanmadigi en kucuk masa numarasi (tercih edilen numara bossa o). */
export async function freeTableNo(game: string, prefer?: number | null) {
  const { data: used } = await admin.from('rooms').select('table_no').eq('game', game).in('status', ['waiting', 'playing']).not('table_no', 'is', null);
  const taken = new Set((used ?? []).map((r: any) => r.table_no));
  if (prefer && !taken.has(prefer)) return prefer;
  let n = 1;
  while (taken.has(n)) n++;
  return n;
}

/**
 * Envantere esya ekler; ayni anda baska bir istek envanteri degistirdiyse false doner (hicbir sey yazilmaz).
 * Envanter sadece uzar: okudugum uzunluktaki yer hala bossa araya kimse girmemistir.
 */
export async function appendInventory(p: any, item: { id: string; at: number; until?: number; vip?: string }) {
  const inv = p.inventory ?? [];
  const { data } = await admin.from('profiles').update({ inventory: [...inv, item] }).eq('id', p.id).is(`inventory->${inv.length}`, null).select('id');
  return !!data?.length;
}

export const dailyOf = (p: any) => (p.daily && typeof p.daily.month === 'string' ? p.daily : emptyDaily());

export async function requireUser(req: Request) {
  const token = (req.headers.get('Authorization') ?? '').replace('Bearer ', '');
  const { data, error } = await admin.auth.getUser(token);
  if (error || !data.user) throw new HttpError(401, 'unauthorized');
  return data.user;
}


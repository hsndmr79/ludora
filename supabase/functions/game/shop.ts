// Magaza ve Pi: hediye/tepki, VIP, kozmetik, ozellestirme, odullu reklam, Pi ile giris ve elmas satin alma,
// dogum gunu hediyesi, davet kodu. Elmas sadece Pi odemesi TAMAMLANINCA verilir. Cip satilmaz.
// Pi API: https://api.minepi.com/v2 (resmi dokuman: github.com/pi-apps/pi-platform-docs)
// @ts-nocheck
import { cosmeticOf, COSMETICS, giftOf, GIFT_COOLDOWN_MS, GLOBAL_ANY_MIN, GLOBAL_BDAY_MIN, cleanChat, localDate, displayName, dailyReward, PAID_CHIPS, daysInMonth, monthKey, seasonEndsIn, PASS_TIERS, PASS_PRICE_GEMS, passFor, canClaim, vipItemFor } from '../_shared/games.js';
import { admin, appendInventory, getConfig, HttpError, isVip, privacyOf, profileOut, track } from './lib.ts';
import { bumpProgress } from './progress.ts';

const PI_API = 'https://api.minepi.com/v2';
const PI_KEY = Deno.env.get('PI_API_KEY') ?? '';
/** Yonetici paneline sadece proje sahibinin Pi hesabi girer (Supabase secret: ADMIN_PI_USERNAMES=kullaniciadi). */
const ADMIN_PI = (Deno.env.get('ADMIN_PI_USERNAMES') ?? '').split(',').map((x) => x.trim().toLowerCase()).filter(Boolean);

async function piFetch(path: string, init: RequestInit = {}) {
  if (!PI_KEY) throw new HttpError(503, 'pi:disabled');
  const r = await fetch(`${PI_API}${path}`, { ...init, headers: { Authorization: `Key ${PI_KEY}`, 'Content-Type': 'application/json', ...(init.headers ?? {}) } });
  if (!r.ok) throw new HttpError(502, `pi:${r.status}`);
  return r.json();
}

async function fresh(userId: string) {
  const { data } = await admin.from('profiles').select('*').eq('id', userId).single();
  return profileOut(data);
}

async function spendGems(userId: string, gems: number, reason: string, ref: string) {
  const { error } = await admin.rpc('wallet_apply', { p_user: userId, p_chips: 0, p_gems: -gems, p_reason: reason, p_ref: ref });
  if (error) throw new HttpError(402, 'gems');
}

const todayMMDD = (tz: number) => localDate(Date.now(), tz ?? 0).slice(5);

/** Dogum gunu sabahi sistem hediyesi (yilda bir) + arkadaslara hatirlatma. 'me' isleminden cagrilir. */
export async function birthdayCheck(p: any) {
  if (!p.birthday) return null;
  const today = localDate(Date.now(), p.tz ?? 0);
  if (today.slice(5) !== p.birthday) return null;
  const year = today.slice(0, 4);
  const stats = p.stats ?? {};
  if (stats.bday === year) return null;
  const { data: ok } = await admin.from('profiles').update({ stats: { ...stats, bday: year } }).eq('id', p.id).or(`stats->>bday.is.null,stats->>bday.neq.${year}`).select('id');
  if (!ok?.length) return null;
  const cfg = await getConfig();
  const vip = isVip(p);
  const chips = vip && PAID_CHIPS ? cfg.birthday.vipChips : cfg.birthday.chips;
  const gems = vip ? cfg.birthday.vipGems : cfg.birthday.gems;
  await admin.rpc('wallet_apply', { p_user: p.id, p_chips: chips, p_gems: gems, p_reason: 'birthday', p_ref: year });
  const until = Date.now() + 86400_000;
  const inventory = [...(p.inventory ?? []), { id: 'frame:birthday', at: Date.now(), until }, { id: 'hat:party', at: Date.now(), until }];
  await admin.from('profiles').update({ inventory, equipped: { ...(p.equipped ?? {}), frame: 'frame:birthday' } }).eq('id', p.id);
  await admin.from('inbox').insert({ user_id: p.id, kind: 'birthday', title: 'birthday', body: '', data: { type: 'birthday', chips, gems } });
  const { data: fr } = await admin.from('friends').select('friend_id').eq('user_id', p.id);
  const name = displayName({ ...p, privacy: privacyOf(p) });
  if (fr?.length) await admin.from('inbox').insert(fr.map((f) => ({ user_id: f.friend_id, kind: 'birthday', title: 'friendBirthday', body: name, data: { type: 'friendBirthday', userId: p.id, name } })));
  await track(p.id, 'birthday');
  return { chips, gems };
}

/** VIP: her ay bir kozmetik (31 gun) ve uyelik bitmeden 3 gun once hatirlatma. 'me' isleminden cagrilir. */
export async function vipCheck(p: any) {
  if (!isVip(p)) return false;
  const now = Date.now();
  const month = monthKey(now);
  let changed = false;
  const inv = p.inventory ?? [];
  if (!inv.some((i) => i.vip === month)) {
    const id = vipItemFor(month, inv.filter((i) => !i.until || i.until > now).map((i) => i.id));
    if (id && (await appendInventory(p, { id, at: now, until: now + 31 * 86400_000, vip: month }))) {
      await admin.from('inbox').insert({ user_id: p.id, kind: 'system', title: 'vipItem', body: '', data: { type: 'vipItem', item: id } });
      changed = true;
    }
  }
  const left = new Date(p.vip_until).getTime() - now;
  if (left < 3 * 86400_000) {
    // Her uyelik donemi icin bir kez
    const key = String(new Date(p.vip_until).getTime());
    const { data: first } = await admin.from('profiles').update({ stats: { ...(p.stats ?? {}), vipWarn: key } }).eq('id', p.id).or(`stats->>vipWarn.is.null,stats->>vipWarn.neq.${key}`).select('id');
    if (first?.length) await admin.from('inbox').insert({ user_id: p.id, kind: 'system', title: 'vipEnding', body: '', data: { type: 'vipEnding', days: Math.max(1, Math.ceil(left / 86400_000)) } });
  }
  return changed;
}

/** Bu sezonun puani (tum oyunlar): Sezon Karti kademeleri bununla acilir. */
async function seasonPoints(userId: string) {
  const { data } = await admin.from('scores').select('points').eq('user_id', userId).eq('period', `m:${monthKey(Date.now())}`);
  return (data ?? []).reduce((a, r) => a + (r.points ?? 0), 0);
}

/** Karti iyimser kilitle kaydeder (ayni anda iki odul alma onlemi). */
async function savePass(userId: string, raw: any, next: any) {
  let q = admin.from('profiles').update({ pass: { ...next, rev: (next.rev ?? 0) + 1 } }).eq('id', userId);
  q = raw ? q.eq('pass->>rev', String(raw.rev ?? 0)).eq('pass->>season', raw.season) : q.is('pass', null);
  const { data } = await q.select('id');
  if (!data?.length) {
    // eski sezondan kalan kart: sezon degistiyse kilitsiz uzerine yaz
    if (raw && raw.season !== next.season) {
      await admin.from('profiles').update({ pass: { ...next, rev: 1 } }).eq('id', userId).eq('pass->>season', raw.season);
      return;
    }
    throw new HttpError(409, 'retry');
  }
}

export const SHOP_OPS: Record<string, (user: any, p: any, body: any) => Promise<unknown>> = {
  /** Sezon Karti durumu */
  async pass(user, p) {
    const season = monthKey(Date.now());
    return { pass: passFor(p.pass, season), points: await seasonPoints(user.id), tiers: PASS_TIERS, price: PASS_PRICE_GEMS, endsIn: seasonEndsIn(Date.now()) };
  },

  /** Altin yolu elmasla ac (sezon basina bir kez) */
  async buyPass(user, p) {
    const season = monthKey(Date.now());
    const cur = passFor(p.pass, season);
    if (cur.gold) throw new HttpError(409, 'owned');
    await savePass(user.id, p.pass, { ...cur, gold: true });
    try {
      await spendGems(user.id, PASS_PRICE_GEMS, 'pass', season);
    } catch (e) {
      await admin.from('profiles').update({ pass: { ...cur, gold: false, rev: (cur.rev ?? 0) + 2 } }).eq('id', user.id);
      throw e;
    }
    await track(user.id, 'pass', { season, gems: PASS_PRICE_GEMS });
    return { profile: await fresh(user.id) };
  },

  /** Kademe odulunu al: tier (0..9), track 'free' | 'gold' */
  async claimPass(user, p, body) {
    const season = monthKey(Date.now());
    const cur = passFor(p.pass, season);
    const tier = Number(body.tier);
    const trackId = body.track === 'gold' ? 'gold' : 'free';
    const points = await seasonPoints(user.id);
    const err = canClaim(cur, points, tier, trackId);
    if (err) throw new HttpError(409, `pass:${err}`);
    const next = trackId === 'free' ? { ...cur, free: [...cur.free, tier] } : { ...cur, goldClaimed: [...cur.goldClaimed, tier] };
    await savePass(user.id, p.pass, next);
    const r = PASS_TIERS[tier][trackId];
    if (r.chips || r.gems) await admin.rpc('wallet_apply', { p_user: user.id, p_chips: r.chips ?? 0, p_gems: r.gems ?? 0, p_reason: 'pass', p_ref: `${season}:${trackId}:${tier}` });
    if (r.item) {
      const { data: pr } = await admin.from('profiles').select('inventory').eq('id', user.id).single();
      const inv = pr?.inventory ?? [];
      if (!inv.some((i) => i.id === r.item)) await admin.from('profiles').update({ inventory: [...inv, { id: r.item, at: Date.now() }] }).eq('id', user.id);
    }
    return { reward: r, profile: await fresh(user.id) };
  },

  async sendGift(user, p, body) {
    const cfg = await getConfig();
    const g = giftOf(body.gift);
    if (!g) throw new HttpError(422, 'gift');
    const price = cfg.shop.giftPrices?.[g.id] ?? g.gems;
    const { data: to } = await admin.from('profiles').select('*').eq('id', body.to).maybeSingle();
    if (!to || to.id === user.id) throw new HttpError(400, 'gift:to');
    const { data: bl } = await admin.from('blocks').select('blocker').or(`and(blocker.eq.${user.id},blocked.eq.${to.id}),and(blocker.eq.${to.id},blocked.eq.${user.id})`).limit(1);
    if (bl?.length) throw new HttpError(403, 'gift:blocked');
    if (g.kind === 'prank' && to.settings?.pranks === false) throw new HttpError(403, 'gift:pranks');
    const since = new Date(Date.now() - GIFT_COOLDOWN_MS).toISOString();
    const { data: recent } = await admin.from('gift_log').select('id').eq('from_id', user.id).eq('to_id', to.id).gte('created_at', since).limit(1);
    if (recent?.length) throw new HttpError(429, 'gift:slow');
    let roomId = null;
    if (typeof body.roomId === 'string' && /^[0-9a-f-]{36}$/.test(body.roomId)) {
      roomId = body.roomId;
      // El izleyen izleyici sadece el bittiginde/eller arasinda hediye gonderebilir (gizli isaret onlemi)
      const { data: w } = await admin.from('room_watchers').select('hand_of').eq('room_id', roomId).eq('user_id', user.id).maybeSingle().then((r) => r, () => ({ data: null }));
      if (w?.hand_of) {
        const { data: st } = await admin.from('room_state').select('turn_deadline,public').eq('room_id', roomId).single();
        const ph = st?.public?.phase;
        if (ph && !['handOver', 'gameOver', 'matchOver'].includes(ph)) throw new HttpError(409, 'gift:between');
      }
    }
    let note = null;
    if (g.kind === 'birthday' && body.note) {
      const c = cleanChat(body.note, 80);
      if (c.ok) note = c.text;
    }
    await spendGems(user.id, price, 'gift', g.id);
    const fromName = displayName({ ...p, privacy: privacyOf(p) });
    const toName = displayName({ ...to, privacy: privacyOf(to) });
    await admin.from('gift_log').insert({ from_id: user.id, to_id: to.id, gift: g.id, gems: price, room_id: roomId, note });
    const reach = g.reach ?? ['table'];
    if (reach.includes('inbox') || !roomId) await admin.from('inbox').insert({ user_id: to.id, kind: 'gift', title: g.id, body: fromName, data: { type: 'gift', gift: g.id, from: user.id, fromName, note } });
    if (reach.includes('avatar24')) await admin.from('profiles').update({ crown_until: new Date(Date.now() + 86400_000).toISOString(), crown_kind: g.id }).eq('id', to.id);
    const bdayToday = to.birthday && todayMMDD(to.tz) === to.birthday;
    const showName = privacyOf(to).birthdayBanner !== false;
    if (showName && ((reach.includes('global') && ((bdayToday && price >= GLOBAL_BDAY_MIN) || price >= GLOBAL_ANY_MIN)) || reach.includes('allSalons'))) {
      await admin.from('banners').insert({ kind: reach.includes('allSalons') ? 'show' : 'gift', data: { gift: g.id, to: to.id, toName, fromName, birthday: !!bdayToday } });
    }
    if (reach.includes('salon')) await admin.from('chat_messages').insert({ channel: `fx:salon:${to.current_game ?? ''}`.slice(0, 80), user_id: null, name: 'Ludora', body: JSON.stringify({ sys: 'gift', gift: g.id, toName, fromName }) });
    // "Dogum Gunu Yildizi": dogum gununde 5+ hediye
    if (bdayToday) {
      const dayStart = new Date(Date.now() - 86400_000).toISOString();
      const { count } = await admin.from('gift_log').select('*', { count: 'exact', head: true }).eq('to_id', to.id).gte('created_at', dayStart);
      const tag = `bdaystar:${new Date().getUTCFullYear()}`;
      if ((count ?? 0) >= 5 && !(to.badges ?? []).some((b) => b.id === tag)) await admin.from('profiles').update({ badges: [...(to.badges ?? []), { id: tag, at: Date.now() }] }).eq('id', to.id);
    }
    await bumpProgress(user.id, [{ on: 'gift' }], { giftsSent: 1 });
    await track(user.id, 'gift', { gift: g.id, gems: price, kind: g.kind });
    return { ok: true, profile: await fresh(user.id) };
  },

  async buyVip(user, p, body) {
    const cfg = await getConfig();
    const plan = cfg.shop.vipPlans.find((x) => x.id === body.plan);
    if (!plan) throw new HttpError(422, 'vip:plan');
    await spendGems(user.id, plan.gems, 'vip', plan.id);
    const base = Math.max(Date.now(), p.vip_until ? new Date(p.vip_until).getTime() : 0);
    await admin.from('profiles').update({ vip_until: new Date(base + plan.days * 86400_000).toISOString() }).eq('id', user.id);
    await track(user.id, 'vip', { plan: plan.id, gems: plan.gems });
    return { profile: await fresh(user.id) };
  },

  async buyCosmetic(user, p, body) {
    const cfg = await getConfig();
    const c = cosmeticOf(body.id);
    if (!c || c.earnOnly) throw new HttpError(422, 'cosmetic');
    if (c.vipOnly && !isVip(p)) throw new HttpError(403, 'vip');
    if ((p.inventory ?? []).some((i) => i.id === c.id && (!i.until || i.until > Date.now()))) throw new HttpError(409, 'owned');
    const price = cfg.shop.cosmeticPrices?.[c.id] ?? c.gems;
    // Once urun ayrilir, sonra ucret alinir: ayni anda gelen ikinci istek burada durur ve elmas kesilmez
    const at = Date.now();
    if (!(await appendInventory(p, { id: c.id, at }))) throw new HttpError(409, 'retry');
    try {
      await spendGems(user.id, price, 'cosmetic', c.id);
    } catch (e) {
      const { data: now } = await admin.from('profiles').select('inventory').eq('id', user.id).single();
      await admin.from('profiles').update({ inventory: (now?.inventory ?? []).filter((i) => !(i.id === c.id && i.at === at)) }).eq('id', user.id);
      throw e;
    }
    await track(user.id, 'cosmetic', { id: c.id, gems: price });
    return { profile: await fresh(user.id) };
  },

  async equip(user, p, body) {
    const slot = String(body.slot ?? '');
    if (!['frame', 'back', 'tile', 'table', 'emoji'].includes(slot)) throw new HttpError(422, 'slot');
    const id = body.id ?? null;
    if (id) {
      const owned = (p.inventory ?? []).some((i) => i.id === id && (!i.until || i.until > Date.now()));
      const c = cosmeticOf(id);
      if (!owned || (c && c.slot !== slot)) throw new HttpError(403, 'notOwned');
    }
    await admin.from('profiles').update({ equipped: { ...(p.equipped ?? {}), [slot]: id } }).eq('id', user.id);
    return { profile: await fresh(user.id) };
  },

  /** Odullu reklam: sadece Pi SDK basarili sonuc verdikten ve sunucu Pi API ile dogruladiktan sonra odul. */
  async adReward(user, p, body) {
    const cfg = await getConfig();
    if (!cfg.flags.ads) throw new HttpError(503, 'ads:disabled');
    const adId = String(body.adId ?? '');
    if (!/^[\w-]{6,100}$/.test(adId)) throw new HttpError(422, 'ads:id');
    const day = localDate(Date.now(), p.tz ?? 0);
    const { count } = await admin.from('ad_views').select('*', { count: 'exact', head: true }).eq('user_id', user.id).eq('day', day);
    if ((count ?? 0) >= cfg.economy.adDailyLimit) throw new HttpError(429, 'ads:limit');
    const { data: dup } = await admin.from('ad_views').select('id').eq('ad_id', adId).limit(1);
    if (dup?.length) throw new HttpError(409, 'ads:used');
    const st = await piFetch(`/ads_network/status/${encodeURIComponent(adId)}`);
    if (st?.mediator_ack_status !== 'granted') throw new HttpError(402, 'ads:notGranted');
    if (body.purpose === 'makeup') {
      // Kacirilan gunu telafi: ayda en fazla N kez, takvimde bir gun ilerletir ve o gunun odulunu verir
      const month = day.slice(0, 7);
      const d = p.daily ?? {};
      const used = d.makeupMonth === month ? d.makeupUsed ?? 0 : 0;
      if (used >= cfg.economy.adMakeupPerMonth) throw new HttpError(429, 'ads:makeupLimit');
      const dayOfMonth = Number(day.slice(8));
      const progress = d.month === month ? d.progress ?? 0 : 0;
      const claimedToday = d.lastDate === day;
      if (progress >= dayOfMonth - (claimedToday ? 0 : 1) || progress >= daysInMonth(month)) throw new HttpError(409, 'ads:nothingMissed');
      const reward = dailyReward(progress + 1, isVip(p));
      await admin.from('ad_views').insert({ user_id: user.id, day, purpose: 'makeup', reward: reward.chips, ad_id: adId });
      await admin.from('profiles').update({ daily: { ...d, month, progress: progress + 1, makeupMonth: month, makeupUsed: used + 1 } }).eq('id', user.id);
      await admin.rpc('wallet_apply', { p_user: user.id, p_chips: reward.chips, p_gems: reward.gems ?? 0, p_reason: 'makeup', p_ref: `${month}:${progress + 1}` });
    } else {
      await admin.from('ad_views').insert({ user_id: user.id, day, purpose: 'chips', reward: cfg.economy.adReward, ad_id: adId });
      await admin.rpc('wallet_apply', { p_user: user.id, p_chips: cfg.economy.adReward, p_gems: 0, p_reason: 'ad', p_ref: adId });
    }
    await track(user.id, 'ad', { purpose: body.purpose ?? 'chips' });
    return { profile: await fresh(user.id), left: cfg.economy.adDailyLimit - (count ?? 0) - 1 };
  },

  async adStatus(user, p) {
    const cfg = await getConfig();
    const day = localDate(Date.now(), p.tz ?? 0);
    const { count } = await admin.from('ad_views').select('*', { count: 'exact', head: true }).eq('user_id', user.id).eq('day', day);
    const month = day.slice(0, 7);
    const used = p.daily?.makeupMonth === month ? p.daily?.makeupUsed ?? 0 : 0;
    return { enabled: !!cfg.flags.ads, reward: cfg.economy.adReward, limit: cfg.economy.adDailyLimit, left: Math.max(0, cfg.economy.adDailyLimit - (count ?? 0)), makeupLeft: Math.max(0, cfg.economy.adMakeupPerMonth - used) };
  },

  /** Pi ile giris: istemcinin accessToken'i Pi API /me ile dogrulanir. Misafir hesabi Pi hesabina baglanir ya da var olan Pi hesabina gecilir. */
  async piLogin(user, p, body) {
    const token = String(body.accessToken ?? '');
    if (!token) throw new HttpError(422, 'pi:token');
    const r = await fetch(`${PI_API}/me`, { headers: { Authorization: `Bearer ${token}` } });
    if (!r.ok) throw new HttpError(401, 'pi:invalid');
    const me = await r.json();
    if (!me?.uid) throw new HttpError(401, 'pi:invalid');
    const email = `pi_${String(me.uid).replace(/[^\w-]/g, '')}@users.ludora.app`;
    const { data: existing } = await admin.from('profiles').select('id').eq('pi_uid', me.uid).maybeSingle();
    if (existing && existing.id !== user.id) {
      // Var olan Pi hesabina gecis: tek kullanimlik giris anahtari
      const { data: link, error } = await admin.auth.admin.generateLink({ type: 'magiclink', email });
      if (error) throw new HttpError(500, 'pi:link');
      return { switch: true, tokenHash: link.properties.hashed_token, email };
    }
    if (!existing) {
      if (p.pi_uid && p.pi_uid !== me.uid) throw new HttpError(409, 'pi:other');
      await admin.auth.admin.updateUserById(user.id, { email, email_confirm: true });
      await admin.from('profiles').update({ pi_uid: me.uid, pi_username: me.username ?? null, verified: true }).eq('id', user.id);
      await track(user.id, 'pi_link');
    } else if (me.username && me.username !== p.pi_username) {
      await admin.from('profiles').update({ pi_username: me.username }).eq('id', user.id);
    }
    if (me.username && ADMIN_PI.includes(String(me.username).toLowerCase())) await admin.from('profiles').update({ role: 'admin' }).eq('id', user.id);
    return { switch: false, profile: await fresh(user.id) };
  },

  /** Elmas paketi odemesi - sunucu onayi (onReadyForServerApproval). */
  async piApprove(user, p, body) {
    const cfg = await getConfig();
    if (!cfg.flags.piPayments) throw new HttpError(503, 'pi:disabled');
    // Odeme yalnizca Pi hesabina bagli oyuncu tarafindan ve kendi odemesi icin onaylanabilir
    if (!p.pi_uid) throw new HttpError(403, 'pi:notLinked');
    const id = String(body.paymentId ?? '');
    if (!id) throw new HttpError(422, 'pi:id');
    const pay = await piFetch(`/payments/${encodeURIComponent(id)}`);
    if (!pay || pay.user_uid !== p.pi_uid) throw new HttpError(403, 'pi:user');
    const pack = cfg.shop.gemPacks.find((x) => x.id === pay?.metadata?.pack);
    if (!pack || Number(pay.amount) !== pack.pi) throw new HttpError(422, 'pi:pack');
    // Daha once kaydedilmis odeme tekrar "onaylandi"ya cekilemez (tamamlanmis odemeyi yeniden
    // tamamlayip ikinci kez elmas almayi engeller). Kayit yoksa olusturulur, varsa dokunulmaz.
    const { data: existing } = await admin.from('purchases').select('user_id,status').eq('pi_payment_id', id).maybeSingle();
    if (existing) {
      if (existing.user_id !== user.id) throw new HttpError(403, 'pi:user');
      if (existing.status !== 'created' && existing.status !== 'approved') throw new HttpError(409, 'pi:done');
    } else {
      const { error } = await admin.from('purchases').insert({ user_id: user.id, pi_payment_id: id, pack: pack.id, pi_amount: pack.pi, gems: pack.gems, status: 'approved' });
      if (error) throw new HttpError(409, 'pi:done');
    }
    if (!pay.status?.developer_approved) await piFetch(`/payments/${encodeURIComponent(id)}/approve`, { method: 'POST' });
    return { ok: true };
  },

  /** Odeme tamamlama (onReadyForServerCompletion) ve yarim kalan odemeler (onIncompletePaymentFound). Elmas sadece burada verilir. */
  async piComplete(user, p, body) {
    if (!p.pi_uid) throw new HttpError(403, 'pi:notLinked');
    const id = String(body.paymentId ?? '');
    const txid = String(body.txid ?? '');
    const pay = await piFetch(`/payments/${encodeURIComponent(id)}`);
    if (!pay || pay.user_uid !== p.pi_uid) throw new HttpError(403, 'pi:user');
    if (pay.status?.cancelled || pay.status?.user_cancelled) {
      await admin.from('purchases').update({ status: 'cancelled' }).eq('pi_payment_id', id).neq('status', 'completed');
      return { ok: false, cancelled: true };
    }
    const { data: row } = await admin.from('purchases').select('*').eq('pi_payment_id', id).maybeSingle();
    if (!row) throw new HttpError(404, 'pi:unknown');
    if (row.user_id !== user.id) throw new HttpError(403, 'pi:user');
    if (row.status === 'completed') return { ok: true, already: true, profile: await fresh(user.id) };
    if (Number(pay.amount) !== Number(row.pi_amount)) throw new HttpError(422, 'pi:amount');
    const tx = txid || pay.transaction?.txid;
    if (!tx) throw new HttpError(409, 'pi:notx');
    if (!pay.status?.developer_completed) await piFetch(`/payments/${encodeURIComponent(id)}/complete`, { method: 'POST', body: JSON.stringify({ txid: tx }) });
    const { data: claimed } = await admin.from('purchases').update({ status: 'completed', txid: tx, completed_at: new Date().toISOString() }).eq('pi_payment_id', id).in('status', ['created', 'approved']).select('id');
    if (claimed?.length) {
      await admin.rpc('wallet_apply', { p_user: row.user_id, p_chips: 0, p_gems: row.gems, p_reason: 'purchase', p_ref: id });
      await track(row.user_id, 'purchase', { pack: row.pack, pi: row.pi_amount, gems: row.gems });
    }
    return { ok: true, profile: await fresh(user.id) };
  },

  async piCancel(user, _p, body) {
    await admin.from('purchases').update({ status: 'cancelled' }).eq('pi_payment_id', String(body.paymentId ?? '')).eq('user_id', user.id).neq('status', 'completed');
    return { ok: true };
  },

  /** Davet kodu: yeni oyuncu ilk gunlerinde bir kez girer; odul 5 oyun tamamlaninca verilir. */
  async redeemInvite(user, p, body) {
    if (p.invited_by) throw new HttpError(409, 'invite:done');
    if (Date.now() - new Date(p.created_at).getTime() > 7 * 86400_000) throw new HttpError(409, 'invite:late');
    const code = String(body.code ?? '').trim().toUpperCase();
    const { data: owner } = await admin.from('profiles').select('id,pi_uid').eq('invite_code', code).maybeSingle();
    if (!owner || owner.id === user.id) throw new HttpError(404, 'invite:code');
    if (owner.pi_uid && owner.pi_uid === p.pi_uid) throw new HttpError(403, 'invite:self');
    await admin.from('profiles').update({ invited_by: owner.id }).eq('id', user.id).is('invited_by', null);
    await track(user.id, 'invite_redeem');
    return { ok: true };
  },

  async invitedList(user) {
    const { data } = await admin.from('profiles').select('*').eq('invited_by', user.id).limit(100);
    return { list: (data ?? []).map((x) => ({ id: x.id, name: displayName({ ...x, privacy: privacyOf(x) }), avatar: x.avatar, played: x.stats?.ach?.played ?? 0, rewarded: x.invite_rewarded })) };
  },

  /** Satin alma gecmisi (cuzdan ekrani). */
  async purchases(user) {
    const { data } = await admin.from('purchases').select('pack,pi_amount,gems,status,created_at').eq('user_id', user.id).order('created_at', { ascending: false }).limit(50);
    return { list: data ?? [] };
  },
};

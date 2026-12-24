// Profil sekmesi: gorunen ad (takma ad / ad-soyad), avatar veya fotograf, ulke bayragi, dogum gunu, seviye,
// oyun bazinda unvan ve istatistik, rozet vitrini, sezon basarilari, turnuva kupalari, fair play, cuzdan, dogum gunu anilari.
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Avatar } from '../ui/Avatar';
import { ScreenHeader } from '../ui/ScreenHeader';
import { UserAvatar } from '../ui/UserAvatar';
import { formatNumber } from '../ui/format';
import { AVATARS } from '../server/economy';
import { nextTitle, titleFor, TITLES } from '../server/progress';
import { useProfile } from '../net/profile';
import { callGame, supabase } from '../net/supabase';
import { DailyModal } from './DailyModal';
import { Flag, COUNTRY_CODES, countryName, suggestCountry } from '../ui/Flag';
import { MyMatches } from '../progress/MyMatches';
import { TitleIcon } from '../progress/TitleBadge';
import { compressImage } from '../ui/image';
import { Framed } from '../shop/cosmetics';
import { Modal } from '../ui/Modal';
import type { Nav } from '../App';
import { ELO_START, skillTier } from '../server/elo';
import { GIcon } from '../ui/GIcon';
import { GiftIcon } from '../ui/GiftIcon';

import { Emo } from '../ui/Emoji';
const GAMES = ['pisti', 'tavla', 'okey', 'okey101', 'batak', 'poker', 'bilardo', 'satranc', 'rulet'] as const;

/** Sayfa uzamasin diye bolumler sekmelerde. */
const TABS = ['profile', 'matches', 'titles', 'badges', 'account', 'avatar'] as const;

export function ProfileScreen({ onExit, nav }: { onExit: () => void; nav: Nav }) {
  const { t, i18n } = useTranslation();
  const ctx = useProfile();
  const profile = ctx?.profile;
  const [nick, setNick] = useState(profile?.nickname ?? '');
  const [real, setReal] = useState(profile?.realName ?? '');
  const [group, setGroup] = useState<'m' | 'f'>((profile?.avatar ?? 'm1').startsWith('f') ? 'f' : 'm');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [showDaily, setShowDaily] = useState(false);
  const [countryOpen, setCountryOpen] = useState(false);
  const [bday, setBday] = useState({ m: '', d: '' });
  const [badge, setBadge] = useState<{ title: string; text: string } | null>(null);
  const [photoOk, setPhotoOk] = useState(() => localStorage.getItem('ludora.photoRules') === '1');
  const [tab, setTab] = useState<(typeof TABS)[number]>('profile');
  const [memories, setMemories] = useState<any[]>([]);

  useEffect(() => {
    if (profile?.nickname) setNick(profile.nickname);
    if (profile?.realName) setReal(profile.realName);
  }, [profile?.nickname, profile?.realName]);

  useEffect(() => {
    if (!supabase || !profile) return;
    const since = new Date(Date.now() - 365 * 86400_000).toISOString();
    supabase
      .from('gift_log')
      .select('gift,created_at,note')
      .eq('to_id', profile.id)
      .like('gift', 'bday%')
      .gte('created_at', since)
      .order('created_at', { ascending: false })
      .limit(30)
      .then(({ data }) => setMemories(data ?? []));
  }, [profile?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!ctx) return null;
  if (!profile) {
    return (
      <main className="home">
        <p className="field__hint">{ctx.loading ? t('online.loading') : t('online.authFailed')}</p>
        <button className="btn" onClick={onExit}>
          {t('common.backToMenu')}
        </button>
      </main>
    );
  }

  const err = (e: string) => {
    const key = e.includes('taken')
      ? 'taken'
      : e.includes('profanity')
        ? 'profanity'
        : e.includes('chars')
          ? 'chars'
          : e.includes('length')
            ? 'length'
            : e.includes('country:wait')
              ? 'countryWait'
              : e.includes('realName')
                ? 'realName'
                : 'failed';
    setMsg({ ok: false, text: t(`profile.err.${key}`) });
  };
  const saveNick = async () => {
    setBusy(true);
    const e = await ctx.save({ nickname: nick });
    setBusy(false);
    if (!e) return setMsg({ ok: true, text: t('profile.saved') });
    err(e);
  };
  const settings = async (body: any) => {
    try {
      const r = await callGame<{ profile: any }>('setSettings', body);
      ctx.setProfile(r.profile);
      setMsg({ ok: true, text: t('profile.saved') });
    } catch (e: any) {
      err(String(e?.message ?? ''));
    }
  };
  const acceptPhotoRules = (on: boolean) => {
    setPhotoOk(on);
    localStorage.setItem('ludora.photoRules', on ? '1' : '0');
  };
  const uploadPhoto = async (file: File) => {
    if (!file.type.startsWith('image/')) {
      setMsg({ ok: false, text: t('profile.photoNotImage') });
      return;
    }
    setBusy(true);
    try {
      let dataUrl: string;
      try {
        dataUrl = await compressImage(file, 256, 0.82, true);
      } catch {
        setMsg({ ok: false, text: t('profile.photoUnreadable') });
        return;
      }
      await callGame('setPhoto', { dataUrl });
      await ctx.refresh();
      setMsg({ ok: true, text: t('profile.photoSaved') });
    } catch {
      setMsg({ ok: false, text: t('profile.photoFailed') });
    } finally {
      setBusy(false);
    }
  };

  const lv = profile.level;
  const stats = profile.stats ?? {};
  const totalTw = GAMES.reduce((s, g) => s + (stats[g]?.tw ?? 0), 0);
  const general = titleFor(totalTw);
  const vipDays = profile.vipUntil ? Math.ceil((new Date(profile.vipUntil).getTime() - Date.now()) / 86400_000) : 0;
  const suggested = suggestCountry();
  const badgesOther = profile.badges.filter((b) => !b.id.startsWith('chest:'));

  return (
    <main className="home home--tabs profile">
      <ScreenHeader
        title={t('profile.title')}
        sub={profile.verified ? `✓ ${t('card.verified')}` : t('profile.guest')}
        right={
          <button className="iconbtn" onClick={() => nav({ name: 'settings' })} aria-label={t('settings.title')}>
            <GIcon name="gear" className="gicon--lg" />
          </button>
        }
      />
      <div className="seg seg--scroll seg--fill">
        {TABS.filter((k) => k !== 'matches' || ctx?.matchExtras).map((k) => (
          <button key={k} className={tab === k ? 'is-on' : ''} onClick={() => (setTab(k), setMsg(null))}>
            {t(k === 'account' ? 'settings.account' : k === 'matches' ? 'replay.matches' : `profile.${k === 'profile' ? 'title' : k}`)}
          </button>
        ))}
      </div>
      {msg && <p className={msg.ok ? 'okmsg' : 'net-error-inline'}>{msg.text}</p>}

      {tab === 'profile' && (
        <div className="twocol">
          <div>
            <section className="pcardx">
              <Framed frame={profile.equipped?.frame}>
                <UserAvatar avatar={profile.avatar} photoUrl={profile.photoUrl} size={84} />
              </Framed>
              <div className="pcardx__meta">
                <strong className="pcardx__name">
                  {profile.name}
                  {profile.vip && <em className="vipbadge">VIP</em>}
                  {profile.showFlag ? <Flag code={profile.country} size={18} /> : <Flag code={null} size={18} />}
                </strong>
                <span className="pcardx__lvl">
                  <TitleIcon title={general.id} game="all" size={20} /> {t(`title.${general.id}`)} · {t('profile.level', { n: lv.level })} · {t('card.fairPlay', { n: profile.fairPlay })}
                </span>
                <div className="lvlbar" aria-label={`${lv.into}/${lv.need}`}>
                  <i style={{ width: `${Math.round((lv.into / lv.need) * 100)}%` }} />
                </div>
              </div>
            </section>

            {profile.vip && vipDays <= 3 && (
              <button className="pilogin" onClick={() => nav({ name: 'shop', tab: 'vip' })}>
                <strong>{t('shop.vipEnding', { n: vipDays })}</strong>
                <span>{t('shop.vipRenew')}</span>
              </button>
            )}

            <section className="wallet">
              <div className="wallet__item">
                <span className="chipicon" aria-hidden="true" />
                <strong>{formatNumber(profile.chips, i18n.language)}</strong>
                <span>{t('profile.chips')}</span>
              </div>
              <button className="wallet__item" onClick={() => nav({ name: 'shop' })}>
                <GIcon name="gem" />
                <strong>{formatNumber(profile.gems, i18n.language)}</strong>
                <span>{t('profile.gems')}</span>
              </button>
              <button className="btn btn--gold wallet__daily" onClick={() => setShowDaily(true)}>
                {ctx.daily?.canClaim ? t('profile.claimDaily') : t('profile.calendar')}
              </button>
            </section>
            <p className="field__hint">{t('profile.chipsNote')}</p>
          </div>
          <SkillCard userId={profile.id} />
        </div>
      )}

      {tab === 'matches' && <MyMatches nav={nav} />}

      {tab === 'titles' && (
        <section className="lobby__card">
          <ul className="titlelist">
            {GAMES.map((g) => {
              const tw = stats[g]?.tw ?? 0;
              const cur = titleFor(tw);
              const nx = nextTitle(tw);
              const prevW = cur.wins;
              const pct = nx ? Math.round(((tw - prevW) / (nx.wins - prevW)) * 100) : 100;
              const s = stats[g] ?? { played: 0, won: 0 };
              return (
                <li key={g} className="titlerow">
                  <TitleIcon title={cur.id} game={g} size={44} />
                  <div>
                    <strong>
                      {t(`games.${g}.name`)} · {t(`title.${cur.id}`)}
                    </strong>
                    <div className="lvlbar">
                      <i style={{ width: `${pct}%` }} />
                    </div>
                    <small>
                      {nx ? t('profile.toNext', { n: nx.wins - tw, title: t(`title.${nx.id}`) }) : t('profile.maxTitle')} · {t('profile.record', { w: s.won, l: s.played - s.won, p: s.played ? Math.round((s.won / s.played) * 100) : 0 })}
                    </small>
                  </div>
                </li>
              );
            })}
          </ul>
          <small className="field__hint">{t('profile.titleNote')}</small>
        </section>
      )}

      {tab === 'badges' && (
        <section className="lobby__card">
          <div className="vitrine">
            {TITLES.slice(1).map((ti) => {
              const best = Math.max(...GAMES.map((g) => stats[g]?.tw ?? 0));
              const got = best >= ti.wins;
              return (
                <button key={ti.id} className={`vitrine__item ${got ? '' : 'is-locked'}`} onClick={() => setBadge({ title: t(`title.${ti.id}`), text: got ? t('badges.earned') : t('badges.left', { n: ti.wins - best }) })}>
                  <TitleIcon title={ti.id} game="all" size={46} locked={!got} />
                  <small>{got ? t(`title.${ti.id}`) : t('badges.left', { n: ti.wins - best })}</small>
                </button>
              );
            })}
            {badgesOther.map((b, i) => (
              <button key={i} className="vitrine__item" onClick={() => setBadge({ title: badgeName(b.id, t), text: new Date(b.at).toLocaleDateString(i18n.language) })}>
                <span className="vitrine__emoji">
                  <Emo e={badgeEmoji(b.id)} />
                </span>
                <small>{badgeName(b.id, t)}</small>
              </button>
            ))}
          </div>
          {(stats.trophies ?? []).length > 0 && (
            <>
              <span className="field__label">{t('profile.trophies')}</span>
              <ul className="linklist">
                {stats.trophies.map((tr: any) => (
                  <li key={tr.id}>
                    <GIcon name="trophy" /> {tr.name} · {t(`games.${tr.game}.name`)}
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>
      )}

      {tab === 'badges' && memories.length > 0 && (
        <section className="lobby__card">
          <span className="field__label">
            <GIcon name="cake" /> {t('profile.bdayMemories')}
          </span>
          <div className="memories">
            {memories.map((m, i) => (
              <span key={i} className="pill">
                <GiftIcon id={m.gift} /> {t(`gift.${m.gift}`)}
                {m.note ? ` “${m.note}”` : ''}
              </span>
            ))}
          </div>
        </section>
      )}

      {tab === 'account' && (
        <div className="twocol">
          <section className="lobby__card">
            <label className="field">
              <span className="field__label">{t('profile.nickname')}</span>
              <div className="nickrow">
                <input className="textin" value={nick} maxLength={20} onChange={(e) => setNick(e.target.value)} placeholder={t('profile.nickPh')} />
                <button className="btn" disabled={busy || nick.trim().length < 3 || nick.trim() === profile.nickname} onClick={saveNick}>
                  {t('profile.save')}
                </button>
              </div>
            </label>
            <p className="field__hint">{t('profile.nickRules')}</p>
            <label className="field">
              <span className="field__label">{t('profile.realName')}</span>
              <div className="nickrow">
                <input className="textin" value={real} maxLength={40} onChange={(e) => setReal(e.target.value)} placeholder={t('profile.realNamePh')} />
                <button className="btn" disabled={busy || real === (profile.realName ?? '')} onClick={() => settings({ realName: real })}>
                  {t('profile.save')}
                </button>
              </div>
            </label>
            <label className="switchrow">
              <span>
                <strong>{t('privacy.nickOnly')}</strong>
                <small>{t('privacy.nickOnlyHint')}</small>
              </span>
              <input type="checkbox" role="switch" checked={profile.privacy.nickOnly} onChange={(e) => settings({ privacy: { nickOnly: e.target.checked } })} />
            </label>
            <div className="field">
              <span className="field__label">{t('privacy.invites')}</span>
              <div className="seg">
                {(['all', 'friends', 'none'] as const).map((v) => (
                  <button key={v} className={(profile.privacy.invites ?? 'all') === v ? 'is-on' : ''} onClick={() => settings({ privacy: { invites: v } })}>
                    {t(`privacy.inv_${v}`)}
                  </button>
                ))}
              </div>
              <span className="field__hint">{t('privacy.invitesHint')}</span>
            </div>
          </section>

          <div>
            <section className="lobby__card">
              <span className="field__label">{t('profile.country')}</span>
              <button className="langbtn" onClick={() => setCountryOpen(true)}>
                <Flag code={profile.country} size={22} /> <strong>{profile.country ? countryName(profile.country, i18n.language) : t('profile.chooseCountry')}</strong> <span>›</span>
              </button>
              {!profile.country && suggested && (
                <button className="btn btn--sm" onClick={() => ctx.save({ country: suggested }).then((e) => (e ? err(e) : setMsg({ ok: true, text: t('profile.saved') })))}>
                  {t('profile.suggestCountry', { name: countryName(suggested, i18n.language) })}
                </button>
              )}
              <label className="switchrow">
                <span>
                  <strong>{t('profile.showFlag')}</strong>
                  <small>{t('profile.showFlagHint')}</small>
                </span>
                <input type="checkbox" role="switch" checked={profile.showFlag} onChange={(e) => ctx.save({ showFlag: e.target.checked })} />
              </label>
              <p className="field__hint">{t('profile.countryNote')}</p>
            </section>

            <section className="lobby__card">
              <span className="field__label">{t('profile.birthday')}</span>
              {profile.birthday ? (
                <p>
                  <GIcon name="cake" /> {new Date(2000, Number(profile.birthday.slice(0, 2)) - 1, Number(profile.birthday.slice(3))).toLocaleDateString(i18n.language, { day: 'numeric', month: 'long' })}{' '}
                  <button className="linkbtn" onClick={() => nav({ name: 'help', section: 'support' })}>
                    {t('profile.bdayChange')}
                  </button>
                </p>
              ) : (
                <>
                  <div className="nickrow">
                    <select className="textin" value={bday.d} onChange={(e) => setBday({ ...bday, d: e.target.value })} aria-label={t('profile.day')}>
                      <option value="">{t('profile.day')}</option>
                      {Array.from({ length: 31 }, (_, i) => String(i + 1).padStart(2, '0')).map((d) => (
                        <option key={d}>{d}</option>
                      ))}
                    </select>
                    <select className="textin" value={bday.m} onChange={(e) => setBday({ ...bday, m: e.target.value })} aria-label={t('profile.month')}>
                      <option value="">{t('profile.month')}</option>
                      {Array.from({ length: 12 }, (_, i) => (
                        <option key={i} value={String(i + 1).padStart(2, '0')}>
                          {new Date(2000, i, 1).toLocaleDateString(i18n.language, { month: 'long' })}
                        </option>
                      ))}
                    </select>
                    <button className="btn" disabled={!bday.m || !bday.d} onClick={() => settings({ birthday: `${bday.m}-${bday.d}` })}>
                      {t('profile.save')}
                    </button>
                  </div>
                  <p className="field__hint">{t('profile.bdayNote')}</p>
                </>
              )}
            </section>
          </div>
        </div>
      )}

      {tab === 'avatar' && (
        <section className="lobby__card twocol">
          <div>
            <div className="nickrow">
              <label className={'btn btn--ghost' + (photoOk && !busy ? '' : ' is-disabled')} aria-disabled={!photoOk || busy}>
                <GIcon name="frame" /> {t('profile.pickGallery')}
                <input
                  type="file"
                  accept="image/*"
                  hidden
                  disabled={!photoOk || busy}
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    e.target.value = '';
                    if (f) uploadPhoto(f);
                  }}
                />
              </label>
              <label className={'btn btn--ghost' + (photoOk && !busy ? '' : ' is-disabled')} aria-disabled={!photoOk || busy}>
                <GIcon name="camera" /> {t('profile.takePhoto')}
                <input
                  type="file"
                  accept="image/*"
                  capture="user"
                  hidden
                  disabled={!photoOk || busy}
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    e.target.value = '';
                    if (f) uploadPhoto(f);
                  }}
                />
              </label>
              {profile.photoUrl && (
                <button className="btn btn--ghost" onClick={() => callGame('setPhoto', { remove: true }).then(() => ctx.refresh())}>
                  {t('profile.removePhoto')}
                </button>
              )}
            </div>
            <label className="photorules">
              <input type="checkbox" checked={photoOk} onChange={(e) => acceptPhotoRules(e.target.checked)} />
              <span>{t('profile.photoRules')}</span>
            </label>
            <p className="field__hint">{t('profile.photoNote')}</p>
          </div>
          <div>
            <div className="seg" style={{ marginBottom: 12 }}>
              <button className={group === 'm' ? 'is-on' : ''} onClick={() => setGroup('m')}>
                {t('profile.male')}
              </button>
              <button className={group === 'f' ? 'is-on' : ''} onClick={() => setGroup('f')}>
                {t('profile.female')}
              </button>
            </div>
            <div className="avatargrid">
              {AVATARS.filter((a) => a.startsWith(group)).map((a) => (
                <button
                  key={a}
                  className={`avatarpick ${profile.avatar === a && !profile.photoUrl ? 'is-on' : ''}`}
                  onClick={async () => {
                    await ctx.save({ avatar: a });
                    if (profile.photoUrl) await callGame('setPhoto', { remove: true }).then(() => ctx.refresh());
                  }}
                  aria-pressed={profile.avatar === a}
                >
                  <Avatar id={a} size={64} />
                </button>
              ))}
            </div>
          </div>
        </section>
      )}

      {showDaily && <DailyModal onClose={() => setShowDaily(false)} />}
      {badge && (
        <Modal title={badge.title} onClose={() => setBadge(null)}>
          <p>{badge.text}</p>
        </Modal>
      )}
      {countryOpen && (
        <Modal title={t('profile.country')} onClose={() => setCountryOpen(false)} wide>
          <ul className="langlist">
            {[...COUNTRY_CODES]
              .sort((a, b) => countryName(a, i18n.language).localeCompare(countryName(b, i18n.language), i18n.language))
              .map((c) => (
                <li key={c}>
                  <button
                    className={profile.country === c ? 'is-on' : ''}
                    onClick={async () => {
                      setCountryOpen(false);
                      const e = await ctx.save({ country: c });
                      if (e) err(e);
                      else setMsg({ ok: true, text: t('profile.saved') });
                    }}
                  >
                    <Flag code={c} size={22} /> <span>{countryName(c, i18n.language)}</span>
                  </button>
                </li>
              ))}
          </ul>
        </Modal>
      )}
    </main>
  );
}

function badgeEmoji(id: string) {
  if (id.startsWith('ach:')) return '🏅';
  if (id.startsWith('season:')) return id.includes('top1') ? '🥇' : id.includes('top3') ? '🥈' : id.includes('top10') ? '🥉' : '🎖️';
  if (id.startsWith('trophy:')) return '🏆';
  if (id.startsWith('invite:')) return '🤝';
  if (id.startsWith('club:')) return '🛡️';
  if (id.startsWith('loyal')) return '💖';
  if (id.startsWith('bdaystar')) return '🌟';
  if (id.startsWith('badge:')) return '🎖️';
  return '⭐';
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function badgeName(id: string, t: any): string {
  const [kind, a, b, c] = id.split(':');
  if (kind === 'ach') return t(`ach.${a}.name`);
  if (kind === 'season') return t('badges.season', { month: a, game: t(`games.${b}.name`), rank: t(`badges.${c}`) });
  if (kind === 'trophy') return t('badges.trophy', { game: t(`games.${a}.name`) });
  if (kind === 'invite') return t('badges.invite', { n: a });
  if (kind === 'club') return t('badges.club', { rank: b });
  if (kind === 'loyal' || kind === 'loyal-vip') return t('badges.loyal', { month: a });
  if (kind === 'bdaystar') return t('badges.bdaystar');
  if (kind === 'vip') return t('badges.vipMonthly');
  return t(`badges.${a ?? kind}`, { defaultValue: id });
}

/** Beceri puani (ELO): her oyunda ayri. Hizli oyunda esit seviyedeki rakiplerle eslestirir. */
function SkillCard({ userId }: { userId: string }) {
  const { t } = useTranslation();
  const [rows, setRows] = useState<{ game: string; rating: number; games: number }[] | null>(null);
  useEffect(() => {
    supabase
      ?.from('ratings')
      .select('game,rating,games')
      .eq('user_id', userId)
      .then(({ data }) => setRows(data ?? []));
  }, [userId]);
  if (!rows) return null;
  return (
    <section className="lobby__card skillcard">
      <span className="field__label">
        <Emo e="🎯" /> {t('skill.title')}
      </span>
      <ul>
        {GAMES.map((g) => {
          const r = rows.find((x) => x.game === g);
          const rating = r?.rating ?? ELO_START;
          return (
            <li key={g} className={r ? '' : 'is-new'}>
              <span>{t(`games.${g}.name`)}</span>
              <em className={`skilltier skilltier--${skillTier(rating)}`}>{t(`skill.${skillTier(rating)}`)}</em>
              <b>{r ? rating : '–'}</b>
              <small>{r ? t('skill.games', { n: r.games }) : ''}</small>
            </li>
          );
        })}
      </ul>
      <p className="field__hint">{rows.length ? t('skill.hint') : t('skill.none')}</p>
    </section>
  );
}

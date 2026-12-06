// Ana sayfa ek bolumleri: gunluk gorevler, hizli erisim, sezon geri sayimi, bugun dogum gunu olanlar, ustalari izle.
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { callGame, onlineAvailable, supabase } from '../net/supabase';
import { useProfile } from '../net/profile';
import { useSocial } from '../net/social';
import { Modal } from '../ui/Modal';
import { UserAvatar } from '../ui/UserAvatar';
import { formatNumber } from '../ui/format';
import { ACHIEVEMENTS, seasonEndsIn, type LeagueId, type TaskDef } from '../server/progress';
import { currentEvent } from '../shop/cosmetics';
import { play } from '../ui/sfx';
import type { Nav } from '../App';
import { CoffeeFortune } from './Fortune';
import { SeasonPassCard } from './SeasonPass';
import { GIcon } from '../ui/GIcon';

import { Emo } from '../ui/Emoji';
interface TasksResp {
  tasks: { date: string; ids: string[]; progress: number[]; claimed: boolean[]; bonus: boolean };
  defs: TaskDef[];
  bonusGems: number;
}

export function HomeExtras({ nav }: { nav: Nav }) {
  const { t, i18n } = useTranslation();
  const prof = useProfile();
  const social = useSocial();
  const [tasks, setTasks] = useState<TasksResp | null>(null);
  const [openTasks, setOpenTasks] = useState(false);
  const [live, setLive] = useState<any[] | null>(null);
  const [bdays, setBdays] = useState<any[]>([]);
  const days = Math.ceil(seasonEndsIn(Date.now()) / 86400_000);
  const ev = currentEvent();

  useEffect(() => {
    if (!onlineAvailable || !prof?.profile) return;
    // Davet baglantisiyla gelen yeni oyuncu: kod otomatik kaydedilir (bir kez)
    try {
      const code = new URLSearchParams(location.search).get('invite') ?? localStorage.getItem('ludora.invite');
      if (code && !prof.profile.invitedBy) {
        localStorage.setItem('ludora.invite', code);
        callGame('redeemInvite', { code })
          .then(() => localStorage.removeItem('ludora.invite'))
          .catch((e) => String(e?.message ?? '').match(/done|late|self|code/) && localStorage.removeItem('ludora.invite'));
      }
    } catch {
      /* yok say */
    }
    callGame<TasksResp>('tasks', {}).then(setTasks).catch(() => {});
    const d = new Date();
    const mmdd = `${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    supabase
      ?.from('profiles')
      .select('id,name,nickname,avatar,photo_url,photo_ok')
      .eq('birthday', mmdd)
      .order('last_seen', { ascending: false })
      .limit(12)
      .then(({ data }) => setBdays(data ?? []));
  }, [prof?.profile?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!onlineAvailable) return null;
  const done = tasks ? tasks.tasks.ids.filter((_, i) => tasks.tasks.progress[i] >= (tasks.defs[i]?.goal ?? 1)).length : 0;

  return (
    <>
      {ev && (
        <div className={`eventbar eventbar--${ev.theme}`}>
          <Emo e="🎉" /> {ev.name[i18n.language] ?? ev.name.en ?? ev.name.tr}
        </div>
      )}

      {tasks && <TasksCard data={tasks} onChange={setTasks} onMore={() => setOpenTasks(true)} />}
      {prof?.flags?.league && <LeagueCard onOpen={() => nav({ name: 'leaderboard' })} />}
      {prof?.flags?.seasonPass && <SeasonPassCard />}
      {prof?.flags?.dailyCup && <DailyCup onOpen={() => nav({ name: 'tournaments' })} />}
      {prof?.flags?.fortune && <CoffeeFortune nav={nav} />}

      <div className="quick">
        <button className="quick__btn" onClick={() => setOpenTasks(true)}>
          <span className="quick__icon"><GIcon name="tasks" className="gicon--lg" /></span>
          <span>{t('tasks.title')}</span>
          {tasks && <em>{done}/{tasks.tasks.ids.length}</em>}
        </button>
        <button className="quick__btn" onClick={() => nav({ name: 'leaderboard' })}>
          <span className="quick__icon"><GIcon name="podium" className="gicon--lg" /></span>
          <span>{t('lb.title')}</span>
          <em>{t('lb.daysLeft', { n: days })}</em>
        </button>
        <button className="quick__btn" onClick={() => nav({ name: 'tournaments' })}>
          <span className="quick__icon"><GIcon name="trophy" className="gicon--lg" /></span>
          <span>{t('tour.title')}</span>
        </button>
        <button className="quick__btn" onClick={() => nav({ name: 'clubs' })}>
          <span className="quick__icon"><GIcon name="club" className="gicon--lg" /></span>
          <span>{t('club.title')}</span>
        </button>
        <button className="quick__btn" onClick={() => callGame<{ list: any[] }>('liveTables', {}).then((r) => setLive(r.list)).catch(() => setLive([]))}>
          <span className="quick__icon"><GIcon name="binoculars" className="gicon--lg" /></span>
          <span>{t('spec.masters')}</span>
        </button>
        <button className="quick__btn" onClick={() => nav({ name: 'help' })}>
          <span className="quick__icon"><GIcon name="help" className="gicon--lg" /></span>
          <span>{t('help.title')}</span>
        </button>
        {prof?.profile?.role === 'admin' && (
          <button className="quick__btn quick__btn--admin" onClick={() => nav({ name: 'admin' })}>
            <span className="quick__icon"><GIcon name="tools" className="gicon--lg" /></span>
            <span>{t('admin.title')}</span>
          </button>
        )}
      </div>

      {bdays.length > 0 && (
        <section className="bdays">
          <h2 className="home__title"><GIcon name="cake" /> {t('bday.todayList')}</h2>
          <div className="bdays__row">
            {bdays.map((b) => (
              <button key={b.id} className="bdays__item" onClick={() => social?.openCard(b.id)}>
                <UserAvatar avatar={b.avatar} photoUrl={b.photo_ok ? b.photo_url : null} size={48} />
                <span>{b.nickname ?? b.name}</span>
              </button>
            ))}
          </div>
        </section>
      )}

      {openTasks && tasks && <TasksModal data={tasks} onClose={() => setOpenTasks(false)} onChange={setTasks} />}

      {live && (
        <Modal title={t('spec.masters')} onClose={() => setLive(null)}>
          {live.length === 0 && <p className="lobby__empty">{t('spec.none')}</p>}
          <ul className="roomlist">
            {live.slice(0, 20).map((r) => (
              <li key={r.id} className="roomlist__item">
                <div>
                  <strong>
                    {t(`games.${r.game}.name`)} · {t(`salon.${r.salon}`)}
                    {r.friend && <> · <Emo e="🤝" /></>}
                    {r.tournament && <> · <GIcon name="trophy" /></>}
                  </strong>
                  <span>{r.players.map((p: any) => (p.bot ? `${p.name} (${t('common.bot')})` : p.name)).join(', ')}</span>
                  {r.sponsor?.name && <span className="sponsor">★ {r.sponsor.name}</span>}
                </div>
                <span className="roomlist__seats">
                  <i className="chipicon" /> {formatNumber(r.stake, i18n.language)}
                </span>
                <button className="btn btn--sm" onClick={() => (setLive(null), nav({ name: 'online', game: r.game, spectate: { roomId: r.id } }))}>
                  {t('spec.watch')}
                </button>
              </li>
            ))}
          </ul>
        </Modal>
      )}
    </>
  );
}

function TasksModal({ data, onClose, onChange }: { data: TasksResp; onClose: () => void; onChange: (d: TasksResp) => void }) {
  const { t, i18n } = useTranslation();
  const prof = useProfile();
  const [tab, setTab] = useState<'tasks' | 'ach'>('tasks');
  const [busy, setBusy] = useState(false);
  const ach = prof?.profile?.stats?.ach ?? {};
  const have = new Set((prof?.profile?.badges ?? []).map((b) => b.id));

  const claim = async (i: number) => {
    setBusy(true);
    try {
      const r = await callGame<{ tasks: TasksResp['tasks']; profile: any }>('claimTask', { index: i });
      onChange({ ...data, tasks: r.tasks });
      prof?.setProfile(r.profile);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title={t('tasks.title')} onClose={onClose}>
      <div className="seg">
        <button className={tab === 'tasks' ? 'is-on' : ''} onClick={() => setTab('tasks')}>
          {t('tasks.daily')}
        </button>
        <button className={tab === 'ach' ? 'is-on' : ''} onClick={() => setTab('ach')}>
          {t('ach.title')}
        </button>
      </div>
      {tab === 'tasks' ? (
        <>
          <ul className="tasklist">
            {data.tasks.ids.map((id, i) => {
              const d = data.defs[i];
              if (!d) return null;
              const p = data.tasks.progress[i];
              const doneT = p >= d.goal;
              return (
                <li key={id} className={`task ${doneT ? 'is-done' : ''}`}>
                  <div className="task__text">
                    <strong>{t(`task.${d.on}`, { n: d.goal, game: d.game ? t(`games.${d.game}.name`) : t('tasks.anyGame') })}</strong>
                    <div className="lvlbar">
                      <i style={{ width: `${Math.round((p / d.goal) * 100)}%` }} />
                    </div>
                    <small>
                      {p}/{d.goal} · <i className="chipicon" /> {formatNumber(d.chips, i18n.language)}
                    </small>
                  </div>
                  {data.tasks.claimed[i] ? (
                    <span className="pill">✓</span>
                  ) : (
                    <button className="btn btn--sm btn--gold" disabled={!doneT || busy} onClick={() => claim(i)}>
                      {t('tasks.claim')}
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
          <p className="field__hint">{t('tasks.bonus', { n: data.bonusGems })}</p>
          {!prof?.profile?.vip && <p className="field__hint">{t('tasks.vipExtra')}</p>}
        </>
      ) : (
        <ul className="achlist">
          {ACHIEVEMENTS.map((a) => {
            const got = have.has(`ach:${a.id}`);
            const cur = Math.min(a.goal, ach[a.counter] ?? 0);
            return (
              <li key={a.id} className={`ach ${got ? 'is-got' : ''}`}>
                <span className="ach__icon">{got ? <Emo e="🏅" /> : <GIcon name="lock" />}</span>
                <div>
                  <strong>{t(`ach.${a.id}.name`)}</strong>
                  <small>{t(`ach.${a.id}.desc`)}</small>
                  {!got && (
                    <div className="lvlbar">
                      <i style={{ width: `${Math.round((cur / a.goal) * 100)}%` }} />
                    </div>
                  )}
                </div>
                <small>
                  <i className="chipicon" /> {formatNumber(a.chips, i18n.language)}
                </small>
              </li>
            );
          })}
        </ul>
      )}
    </Modal>
  );
}

/** Ana ekranda gunluk gorevler: ilerleme cubuklari, tek dokunusla odul alma, yenilenmeye kalan sure. */
function TasksCard({ data, onChange, onMore }: { data: TasksResp; onChange: (d: TasksResp) => void; onMore: () => void }) {
  const { t, i18n } = useTranslation();
  const prof = useProfile();
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(id);
  }, []);
  const mid = new Date(now);
  mid.setHours(24, 0, 0, 0);
  const left = Math.max(0, mid.getTime() - now);
  const hh = Math.floor(left / 3600_000);
  const mm = Math.floor((left % 3600_000) / 60_000);
  const allDone = data.tasks.claimed.every(Boolean);

  const claim = async (i: number) => {
    setBusy(true);
    try {
      const r = await callGame<{ tasks: TasksResp['tasks']; profile: any }>('claimTask', { index: i });
      onChange({ ...data, tasks: r.tasks });
      prof?.setProfile(r.profile);
      play('chip');
    } catch {
      /* tekrar denenebilir */
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="taskcard">
      <header>
        <strong><GIcon name="tasks" /> {t('tasks.daily')}</strong>
        <small><GIcon name="hourglass" /> {t('tasks.resetIn', { h: hh, m: mm })}</small>
      </header>
      <ul>
        {data.tasks.ids.map((id, i) => {
          const d = data.defs[i];
          if (!d) return null;
          const p = data.tasks.progress[i];
          const done = p >= d.goal;
          const claimed = data.tasks.claimed[i];
          return (
            <li key={id} className={`taskrow ${done ? 'is-done' : ''} ${claimed ? 'is-claimed' : ''}`}>
              <div className="taskrow__text">
                <span>{t(`task.${d.on}`, { n: d.goal, game: d.game ? t(`games.${d.game}.name`) : t('tasks.anyGame') })}</span>
                <div className="lvlbar">
                  <i style={{ width: `${Math.round((p / d.goal) * 100)}%` }} />
                </div>
              </div>
              {claimed ? (
                <span className="taskrow__ok">✓</span>
              ) : done ? (
                <button className="btn btn--sm btn--gold" disabled={busy} onClick={() => claim(i)}>
                  +{formatNumber(d.chips, i18n.language)}
                </button>
              ) : (
                <small className="taskrow__n">
                  {p}/{d.goal}
                </small>
              )}
            </li>
          );
        })}
      </ul>
      <footer>
        <small>{allDone ? <><Emo e="🎉" /> {t('tasks.allDone')}</> : <><GIcon name="gem" /> {t('tasks.bonus', { n: data.bonusGems })}</>}</small>
        <button className="linkbtn" onClick={onMore}>
          <Emo e="🏅" /> {t('ach.title')}
        </button>
      </footer>
    </section>
  );
}

/** Aylik lig karti: Bronz > Gumus > Altin > Elmas > Usta. Dokununca siralama. */
function LeagueCard({ onOpen }: { onOpen: () => void }) {
  const { t } = useTranslation();
  const prof = useProfile();
  const [lg, setLg] = useState<{ points: number; wins: number; league: { id: LeagueId; min: number; next: { id: LeagueId; min: number } | null }; endsIn: number } | null>(null);
  useEffect(() => {
    if (!prof?.profile) return;
    callGame('myLeague', {}).then(setLg).catch(() => {});
  }, [prof?.profile?.id, prof?.profile?.xp]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!lg) return null;
  const { league, points } = lg;
  const next = league.next;
  const pct = next ? Math.min(100, Math.round(((points - league.min) / (next.min - league.min)) * 100)) : 100;
  const days = Math.ceil(lg.endsIn / 86400_000);
  return (
    <button className={`leaguecard leaguecard--${league.id}`} onClick={onOpen}>
      <span className="leaguecard__icon" aria-hidden="true">
        <GIcon name={`league-${league.id}`} className="gicon--lg" />
      </span>
      <span className="leaguecard__body">
        <strong>{t(`league.${league.id}`)}</strong>
        <span className="lvlbar">
          <i style={{ width: `${pct}%` }} />
        </span>
        <small>{next ? t('league.toNext', { n: next.min - points, name: t(`league.${next.id}`) }) : t('league.top')}</small>
      </span>
      <span className="leaguecard__side">
        <b>{points}</b>
        <small>{t('league.points')}</small>
        <small><GIcon name="hourglass" /> {t('lb.daysLeft', { n: days })}</small>
      </span>
    </button>
  );
}

/** Gunun turnuvasi: her oyunda ucretsiz, dolunca baslar; kazanana cip. Tek dokunusla katil. */
function DailyCup({ onOpen }: { onOpen: () => void }) {
  const { t, i18n } = useTranslation();
  const prof = useProfile();
  const [list, setList] = useState<{ id: string; game: string; size: number; count: number; joined: boolean; prize: number }[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const load = () => callGame<{ list: any[] }>('dailyTournaments', {}).then((r) => setList(r.list)).catch(() => {});
  useEffect(() => {
    if (prof?.profile) load();
  }, [prof?.profile?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!list?.length) return null;
  const join = async (id: string, joined: boolean) => {
    setBusy(id);
    await callGame(joined ? 'tournamentLeave' : 'tournamentJoin', { tournamentId: id }).catch(() => {});
    await load();
    setBusy(null);
  };
  return (
    <section className="dailycup">
      <header>
        <strong><GIcon name="trophy" /> {t('tour.daily')}</strong>
        <button className="linkbtn" onClick={onOpen}>
          {t('tour.all')}
        </button>
      </header>
      <small className="dailycup__hint">{t('tour.dailyHint', { n: formatNumber(list[0].prize, i18n.language) })}</small>
      <ul>
        {list.map((x) => (
          <li key={x.id}>
            <span className="dailycup__game">{t(`games.${x.game}.name`)}</span>
            <span className="dailycup__bar">
              <i style={{ width: `${Math.round((x.count / x.size) * 100)}%` }} />
              <b>
                {x.count}/{x.size}
              </b>
            </span>
            <button className={`btn btn--sm ${x.joined ? 'btn--ghost' : 'btn--gold'}`} disabled={busy === x.id} onClick={() => join(x.id, x.joined)}>
              {x.joined ? `✓ ${t('tour.joined')}` : t('tour.join')}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

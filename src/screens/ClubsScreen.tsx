// Kulupler: liste/arama, kurma (elmasla), katilma/istek, uye listesi, kulup sohbeti, haftalik siralama, yonetim.
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { callGame, onlineAvailable } from '../net/supabase';
import { useProfile } from '../net/profile';
import { useSocial } from '../net/social';
import { ScreenHeader } from '../ui/ScreenHeader';
import { Modal } from '../ui/Modal';
import { UserAvatar } from '../ui/UserAvatar';
import { Flag } from '../ui/Flag';
import { ChatPanel } from '../social/ChatPanel';
import { CLUB_COST_GEMS, CLUB_MAX_MEMBERS } from '../server/catalog';
import type { Nav } from '../App';
import { GIcon } from '../ui/GIcon';

import { EmojiText } from '../ui/Emoji';
const EMBLEMS: Record<string, string> = { star: '⭐', crown: '👑', diamond: '💎', shield: '🛡️', flame: '🔥', leaf: '🍀', wave: '🌊', bolt: '⚡', moon: '🌙', sun: '☀️', heart: '❤️', anchor: '⚓' };
/** Gemini ile cizilmis kulup amblemi (bilinmeyen kimlikte emojiye duser). */
function Emblem({ id }: { id: string }) {
  if (!(id in EMBLEMS)) return <>{id}</>;
  return <img className="clubemblem" src={`/emblems/${id}.webp`} alt="" draggable={false} />;
}

export default function ClubsScreen({ onExit, id, nav }: { onExit: () => void; id?: string; nav: Nav }) {
  const { t } = useTranslation();
  const [view, setView] = useState<string | null>(id ?? null);
  const [mine, setMine] = useState<any | null | undefined>(undefined);

  useEffect(() => {
    if (!onlineAvailable) return;
    callGame<any>('clubInfo', {})
      .then((r) => setMine(r.club ? r : null))
      .catch(() => setMine(null));
  }, [view]);

  if (!onlineAvailable)
    return (
      <main className="home">
        <p className="home__note">{t('online.unavailable')}</p>
      </main>
    );
  if (view) return <ClubView id={view} onBack={() => setView(null)} nav={nav} />;
  return (
    <main className="home">
      <ScreenHeader title={t('club.title')} onBack={onExit} />
      {mine && (
        <button className="clubcard clubcard--mine" onClick={() => setView(mine.club.id)}>
          <span className="clubcard__emblem">
            <Emblem id={mine.club.emblem} />
          </span>
          <span>
            <strong>{mine.club.name}</strong>
            <small>{t('club.myClub', { rank: mine.week.rank, pts: mine.week.points })}</small>
          </span>
        </button>
      )}
      <ClubList onOpen={setView} canCreate={mine === null} />
    </main>
  );
}

function ClubList({ onOpen, canCreate }: { onOpen: (id: string) => void; canCreate: boolean }) {
  const { t } = useTranslation();
  const prof = useProfile();
  const [q, setQ] = useState('');
  const [clubs, setClubs] = useState<any[] | null>(null);
  const [create, setCreate] = useState(false);
  const load = (query = '') =>
    callGame<{ clubs: any[] }>('clubList', { q: query })
      .then((r) => setClubs(r.clubs))
      .catch(() => setClubs([]));
  useEffect(() => {
    load();
  }, []);
  return (
    <>
      <div className="nickrow clubsearch">
        <input className="textin" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('club.search')} />
        <button className="btn" onClick={() => load(q)}>
          {t('friends.search')}
        </button>
        {canCreate && (
          <button className="btn btn--gold" onClick={() => setCreate(true)}>
            <EmojiText text={t('club.create', { n: CLUB_COST_GEMS })} />
          </button>
        )}
      </div>
      <h2 className="home__title">{t('club.weekly')}</h2>
      {!clubs ? (
        <p className="field__hint">{t('online.loading')}</p>
      ) : (
        <ol className="lb__list">
          {clubs.map((c, i) => (
            <li key={c.id} className="lb__row">
              <span className="lb__rank">{i + 1}</span>
              <button className="frow__who" onClick={() => onOpen(c.id)}>
                <span className="clubcard__emblem">
                  <Emblem id={c.emblem} />
                </span>
                <span className="frow__meta">
                  <strong>{c.name}</strong>
                  <small>
                    {t('club.members', { n: c.members, max: CLUB_MAX_MEMBERS })} · {c.open ? t('club.open') : t('club.closed')}
                  </small>
                </span>
              </button>
              <strong className="lb__pts">{c.points ?? 0}</strong>
            </li>
          ))}
        </ol>
      )}
      <p className="field__hint">{t('club.how')}</p>
      {create && <CreateClub onClose={() => setCreate(false)} onDone={(id) => (setCreate(false), prof?.refresh(), onOpen(id))} />}
    </>
  );
}

function CreateClub({ onClose, onDone }: { onClose: () => void; onDone: (id: string) => void }) {
  const { t } = useTranslation();
  const [name, setName] = useState('');
  const [desc, setDesc] = useState('');
  const [emblem, setEmblem] = useState('star');
  const [open, setOpen] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const submit = async () => {
    try {
      const r = await callGame<{ club: any }>('clubCreate', { name, description: desc, emblem, open });
      onDone(r.club.id);
    } catch (e: any) {
      const k = String(e?.message ?? '');
      setErr(k.includes('gems') ? t('shop.noGems') : k.includes('taken') ? t('club.taken') : k.includes('name') ? t('club.badName') : t('online.failed'));
    }
  };
  return (
    <Modal title={t('club.createTitle')} onClose={onClose} wide>
      <div className="twocol">
        <div>
          <label className="field">
            <span className="field__label">{t('club.name')}</span>
            <input className="textin" maxLength={24} value={name} onChange={(e) => setName(e.target.value)} />
          </label>
          <span className="field__label">{t('club.emblem')}</span>
          <div className="emblems">
            {Object.keys(EMBLEMS).map((k) => (
              <button key={k} className={emblem === k ? 'is-on' : ''} onClick={() => setEmblem(k)} aria-label={k}>
                <Emblem id={k} />
              </button>
            ))}
          </div>
        </div>
        <div>
          <label className="field">
            <span className="field__label">{t('club.desc')}</span>
            <textarea className="textin textin--area" maxLength={200} rows={2} value={desc} onChange={(e) => setDesc(e.target.value)} />
          </label>
          <label className="switchrow">
            <span>
              <strong>{t('club.openJoin')}</strong>
            </span>
            <input type="checkbox" role="switch" checked={open} onChange={(e) => setOpen(e.target.checked)} />
          </label>
        </div>
      </div>
      {err && <p className="net-error-inline">{err}</p>}
      <div className="modal__actions">
        <button className="btn btn--ghost" onClick={onClose}>
          {t('common.cancel')}
        </button>
        <button className="btn btn--gold" disabled={name.trim().length < 3} onClick={submit}>
          <GIcon name="gem" /> {CLUB_COST_GEMS}
        </button>
      </div>
    </Modal>
  );
}

function ClubView({ id, onBack, nav }: { id: string; onBack: () => void; nav: Nav }) {
  const { t } = useTranslation();
  const social = useSocial();
  const [info, setInfo] = useState<any | null>(null);
  const [tab, setTab] = useState<'members' | 'chat'>('members');
  const [msg, setMsg] = useState<string | null>(null);
  const load = () =>
    callGame<any>('clubInfo', { clubId: id })
      .then(setInfo)
      .catch(() => setInfo({ club: null }));
  useEffect(() => {
    load();
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!info)
    return (
      <main className="home">
        <p className="field__hint">{t('online.loading')}</p>
      </main>
    );
  if (!info.club)
    return (
      <main className="home">
        <ScreenHeader title={t('club.title')} onBack={onBack} />
        <p className="lobby__empty">{t('club.gone')}</p>
      </main>
    );
  const admin = info.myRole === 'owner' || info.myRole === 'admin';
  const act = async (op: string, body: any, ok?: string) => {
    try {
      const r = await callGame<any>(op, body);
      if (r?.status === 'requested') setMsg(t('club.requested'));
      else if (ok) setMsg(ok);
      load();
    } catch (e: any) {
      const k = String(e?.message ?? '');
      setMsg(k.includes('already') ? t('club.already') : k.includes('full') ? t('club.full') : t('online.failed'));
    }
  };
  return (
    <main className="home">
      <ScreenHeader
        icon={
          <span className="clubcard__emblem">
            <Emblem id={info.club.emblem} />
          </span>
        }
        title={info.club.name}
        sub={t('club.weekRank', { rank: info.week.rank, pts: info.week.points })}
        onBack={onBack}
      />
      {info.club.description && <p className="field__hint">{info.club.description}</p>}
      {msg && <p className="okmsg">{msg}</p>}
      {!info.mine ? (
        <button className="btn btn--gold" onClick={() => act('clubJoin', { clubId: id }, t('club.joined'))}>
          {info.club.open ? t('club.join') : t('club.request')}
        </button>
      ) : (
        <>
          <div className="seg">
            <button className={tab === 'members' ? 'is-on' : ''} onClick={() => setTab('members')}>
              {t('club.membersTab')}
            </button>
            <button className={tab === 'chat' ? 'is-on' : ''} onClick={() => setTab('chat')}>
              {t('club.chat')}
            </button>
          </div>
          {admin && (
            <button className="btn btn--ghost" onClick={() => nav({ name: 'tournaments' })}>
              <GIcon name="trophy" /> {t('club.tournament')}
            </button>
          )}
        </>
      )}
      {tab === 'chat' && info.mine ? (
        <ChatPanel channel={`club:${id}`} inline title={t('club.chat')} />
      ) : (
        <>
          {admin && info.requests?.length > 0 && (
            <>
              <h2 className="home__title">{t('club.requests')}</h2>
              <ul className="flist">
                {info.requests.map((r: any) => (
                  <li key={r.id} className="frow">
                    <span className="frow__who">
                      <UserAvatar avatar={r.avatar} size={36} /> <strong>{r.name}</strong>
                    </span>
                    <div className="frow__actions">
                      <button className="btn btn--sm" onClick={() => act('clubRespond', { clubId: id, userId: r.id, accept: true })}>
                        {t('card.accept')}
                      </button>
                      <button className="btn btn--sm btn--ghost" onClick={() => act('clubRespond', { clubId: id, userId: r.id, accept: false })}>
                        {t('friends.decline')}
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            </>
          )}
          <ul className="flist">
            {info.members.map((m: any) => (
              <li key={m.id} className="frow">
                <button className="frow__who" onClick={() => social?.openCard(m.id)}>
                  <UserAvatar avatar={m.avatar} size={40} />
                  <span className="frow__meta">
                    <strong>
                      {m.name} <Flag code={m.country} size={14} />
                    </strong>
                    <small>
                      <i className={`dot ${m.online ? 'dot--on' : ''}`} /> {t(`club.role.${m.role}`)}
                    </small>
                  </span>
                </button>
                {info.myRole === 'owner' && m.role !== 'owner' && (
                  <div className="frow__actions">
                    <button className="btn btn--sm btn--ghost" onClick={() => act('clubManage', { promote: m.id, demote: m.role === 'admin' })}>
                      {m.role === 'admin' ? t('club.demote') : t('club.promote')}
                    </button>
                    <button className="btn btn--sm btn--ghost" onClick={() => act('clubManage', { kick: m.id })}>
                      {t('club.kick')}
                    </button>
                  </div>
                )}
              </li>
            ))}
          </ul>
          {info.mine && (
            <button className="linkbtn linkbtn--danger" onClick={() => act('clubLeave', {}).then(onBack)}>
              {t('club.leave')}
            </button>
          )}
        </>
      )}
    </main>
  );
}

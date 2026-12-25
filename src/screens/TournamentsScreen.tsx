// Turnuvalar: acik/devam eden/biten, katil/ayril, acma (oyuncu, topluluk, kulup, kulupler arasi), eleme tablosu.
// Oduller sadece kupa, rozet ve unvandir; para veya Pi odulu yoktur.
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { callGame, onlineAvailable, supabase } from '../net/supabase';
import { useProfile } from '../net/profile';
import { useSocial } from '../net/social';
import { ScreenHeader } from '../ui/ScreenHeader';
import { Modal } from '../ui/Modal';
import type { Nav } from '../App';
import { GIcon } from '../ui/GIcon';
import { formatNumber } from '../ui/format';
import { DAILY_PRIZE, TOURNAMENT_ENTRY_CHIPS } from '../server/economy';

const GAMES = ['okey', 'tavla', 'okey101', 'pisti', 'batak', 'satranc', 'bilardo'] as const;
const SIZES: Record<string, number[]> = { pisti: [4, 8, 16], tavla: [4, 8, 16], okey: [4, 16], okey101: [4, 16], batak: [4, 16], satranc: [4, 8, 16], bilardo: [4, 8, 16] };

export default function TournamentsScreen({ onExit, id, nav }: { onExit: () => void; id?: string; nav: Nav }) {
  const { t, i18n } = useTranslation();
  const social = useSocial();
  const [list, setList] = useState<any[] | null>(null);
  const [players, setPlayers] = useState<Record<string, { user_id: string; name: string }[]>>({});
  const [open, setOpen] = useState<string | null>(id ?? null);
  const [create, setCreate] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const load = async () => {
    if (!supabase) return;
    const { data } = await supabase.from('tournaments').select('*').in('status', ['open', 'running', 'done']).order('created_at', { ascending: false }).limit(50);
    setList(data ?? []);
    const ids = (data ?? []).map((x) => x.id);
    if (ids.length) {
      const { data: ps } = await supabase.from('tournament_players').select('tournament_id,user_id,name').in('tournament_id', ids);
      const m: Record<string, any[]> = {};
      for (const p of ps ?? []) (m[p.tournament_id] ??= []).push(p);
      setPlayers(m);
    }
  };
  useEffect(() => {
    load();
    if (!supabase) return;
    const ch = supabase
      .channel('tournaments')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'tournaments' }, () => load())
      .subscribe();
    return () => {
      supabase?.removeChannel(ch);
    };
  }, []);

  if (!onlineAvailable)
    return (
      <main className="home">
        <p className="home__note">{t('online.unavailable')}</p>
      </main>
    );

  const act = async (op: string, tid: string) => {
    setMsg(null);
    try {
      await callGame(op, { tournamentId: tid });
      load();
    } catch (e: any) {
      const k = String(e?.message ?? '');
      setMsg(k.includes('chips') ? t('tour.noChips') : k.includes('club') ? t('tour.clubOnly') : k.includes('full') ? t('tour.full') : t('online.failed'));
    }
  };
  const tour = list?.find((x) => x.id === open);
  const me = social?.userId;

  return (
    <main className="home">
      <ScreenHeader
        title={t('tour.title')}
        onBack={onExit}
        right={
          <button className="btn btn--sm btn--gold" onClick={() => setCreate(true)}>
            {t('tour.create')}
          </button>
        }
      />
      {/* Gunun turnuvasi cip verir: o listedeyken "odul sadece kupa" notu yaniltir */}
      {!list?.some((x) => x.community === 'daily') && <p className="field__hint">{t('tour.prizes')}</p>}
      {msg && <p className="net-error-inline">{msg}</p>}
      {!list ? (
        <p className="field__hint">{t('online.loading')}</p>
      ) : list.length === 0 ? (
        <p className="lobby__empty">{t('tour.none')}</p>
      ) : (
        <ul className="roomlist">
          {list.map((x) => {
            const ps = players[x.id] ?? [];
            const joined = ps.some((p) => p.user_id === me);
            return (
              <li key={x.id} className="roomlist__item">
                <button className="frow__who" onClick={() => setOpen(x.id)}>
                  <span className="frow__meta">
                    <strong>
                      <GIcon name="trophy" /> {x.community === 'daily' ? t('tour.daily') : x.name}
                      {x.sponsor?.name && <span className="sponsor"> ★ {x.sponsor.name}</span>}
                    </strong>
                    <small>
                      {t(`games.${x.game}.name`)} · {ps.length}/{x.size} · {t(`tour.status.${x.status}`)}
                      {x.entry_gems || x.entry_chips ? (
                        <>
                          {' '}
                          · <GIcon name={x.entry_gems ? 'gem' : 'chip'} />
                          {formatNumber(x.entry_gems || x.entry_chips, i18n.language)}
                        </>
                      ) : (
                        ''
                      )}
                      {x.club_id ? ` · ${t('tour.clubTag')}` : ''}
                      {x.community && x.community !== 'daily' ? ` · ${x.community}` : ''}
                    </small>
                    {x.community === 'daily' && <small>{t('tour.dailyHint', { n: formatNumber(DAILY_PRIZE, i18n.language) })}</small>}
                  </span>
                </button>
                {x.status === 'open' &&
                  (joined ? (
                    <button className="btn btn--sm btn--ghost" onClick={() => act('tournamentLeave', x.id)}>
                      {t('tour.leave')}
                    </button>
                  ) : (
                    // Eskiden elmasla acilmis turnuvaya yeni kayit yok
                    !x.entry_gems && (
                      <button className="btn btn--sm" onClick={() => act('tournamentJoin', x.id)}>
                        {t('tour.join')}
                      </button>
                    )
                  ))}
              </li>
            );
          })}
        </ul>
      )}

      {tour && (
        <Modal title={tour.name} onClose={() => setOpen(null)}>
          <p className="field__hint">
            {t(`games.${tour.game}.name`)} · {t(`tour.status.${tour.status}`)}
          </p>
          {tour.bracket?.length ? (
            <div className="bracket">
              {tour.bracket.map((r: any) => (
                <div key={r.round} className="bracket__round">
                  <strong>{t('tour.round', { n: r.round })}</strong>
                  {r.matches.map((m: any, i: number) => (
                    <div key={i} className="bracket__match">
                      {m.players.map((u: string) => {
                        const nm = (players[tour.id] ?? []).find((p) => p.user_id === u)?.name ?? '?';
                        return (
                          <span key={u} className={m.winner === u ? 'is-win' : m.winner ? 'is-out' : ''}>
                            {m.winner === u ? (
                              <>
                                <GIcon name="trophy" />{' '}
                              </>
                            ) : (
                              ''
                            )}
                            {nm}
                          </span>
                        );
                      })}
                      {m.roomId &&
                        !m.winner &&
                        (m.players.includes(me) ? (
                          <button className="btn btn--sm" onClick={() => nav({ name: 'online', game: tour.game, roomId: m.roomId })}>
                            {t('tour.goMatch')}
                          </button>
                        ) : (
                          <button className="btn btn--sm btn--ghost" onClick={() => nav({ name: 'online', game: tour.game, spectate: { roomId: m.roomId } })}>
                            {t('spec.watch')}
                          </button>
                        ))}
                    </div>
                  ))}
                </div>
              ))}
            </div>
          ) : (
            <ul className="linklist">
              {(players[tour.id] ?? []).map((p) => (
                <li key={p.user_id}>{p.name}</li>
              ))}
            </ul>
          )}
        </Modal>
      )}
      {create && <CreateTournament onClose={() => setCreate(false)} onDone={() => (setCreate(false), load())} />}
    </main>
  );
}

function CreateTournament({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const { t, i18n } = useTranslation();
  const prof = useProfile();
  const [name, setName] = useState('');
  const [game, setGame] = useState<(typeof GAMES)[number]>('okey');
  const [size, setSize] = useState(4);
  const [entry, setEntry] = useState(0);
  const [community, setCommunity] = useState('');
  const [clubOnly, setClubOnly] = useState(false);
  const [sponsor, setSponsor] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const isAdmin = prof?.profile?.role === 'admin';
  const submit = async () => {
    try {
      await callGame('tournamentCreate', { name, game, size, entryChips: entry, community: community || undefined, clubOnly, sponsor: isAdmin && sponsor ? { name: sponsor } : undefined });
      onDone();
    } catch (e: any) {
      setErr(String(e?.message ?? '').includes('club') ? t('tour.clubAdminOnly') : t('online.failed'));
    }
  };
  return (
    <Modal title={t('tour.create')} onClose={onClose} wide>
      <div className="twocol">
        <div>
          <label className="field">
            <span className="field__label">{t('tour.name')}</span>
            <input className="textin" maxLength={40} value={name} onChange={(e) => setName(e.target.value)} />
          </label>
          <div className="seg tourgames">
            {GAMES.map((g) => (
              <button key={g} className={game === g ? 'is-on' : ''} onClick={() => (setGame(g), setSize(4))}>
                {t(`games.${g}.name`)}
              </button>
            ))}
          </div>
          <div className="seg">
            {SIZES[game].map((n) => (
              <button key={n} className={size === n ? 'is-on' : ''} onClick={() => setSize(n)}>
                {t('tour.players', { n })}
              </button>
            ))}
          </div>
        </div>
        <div>
          <label className="field">
            <span className="field__label">{t('tour.entry')}</span>
            <div className="seg">
              {TOURNAMENT_ENTRY_CHIPS.map((n) => (
                <button key={n} className={entry === n ? 'is-on' : ''} onClick={() => setEntry(n)}>
                  {n ? (
                    <>
                      <GIcon name="chip" />
                      {formatNumber(n, i18n.language)}
                    </>
                  ) : (
                    t('tour.free')
                  )}
                </button>
              ))}
            </div>
          </label>
          <label className="field">
            <span className="field__label">{t('tour.community')}</span>
            <input className="textin" maxLength={40} value={community} onChange={(e) => setCommunity(e.target.value)} placeholder={t('tour.communityPh')} />
          </label>
          <label className="switchrow">
            <span>
              <strong>{t('tour.clubOnlyOpt')}</strong>
            </span>
            <input type="checkbox" role="switch" checked={clubOnly} onChange={(e) => setClubOnly(e.target.checked)} />
          </label>
          {isAdmin && (
            <label className="field">
              <span className="field__label">{t('tour.sponsor')}</span>
              <input className="textin" maxLength={40} value={sponsor} onChange={(e) => setSponsor(e.target.value)} />
            </label>
          )}
        </div>
      </div>
      <p className="field__hint">{t('tour.prizes')}</p>
      {err && <p className="net-error-inline">{err}</p>}
      <div className="modal__actions">
        <button className="btn btn--ghost" onClick={onClose}>
          {t('common.cancel')}
        </button>
        <button className="btn btn--gold" disabled={name.trim().length < 3} onClick={submit}>
          {t('tour.createBtn')}
        </button>
      </div>
    </Modal>
  );
}

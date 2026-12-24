// Yardim merkezi: her oyun icin resimli kural sayfasi ve puan tablosu, SSS (arama kutulu), destek talebi formu,
// ogretici ve ipucu ayarlari.
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { callGame, onlineAvailable } from '../net/supabase';
import { GIcon } from '../ui/GIcon';
import { ScreenHeader } from '../ui/ScreenHeader';
import { PlayingCard } from '../ui/cards/PlayingCard';
import { resetTutorials } from '../progress/tutorial';
import { compressImage } from '../ui/image';

const GAMES = ['pisti', 'tavla', 'okey', 'canak', 'okey101', 'batak', 'poker', 'bilardo', 'satranc', 'rulet'] as const;
const FAQ_KEYS = ['chips', 'gems', 'noBuyChips', 'vip', 'calendar', 'titles', 'friends', 'report', 'block', 'delete', 'bots', 'disconnect', 'age', 'pi', 'ads', 'season', 'clubs', 'tournaments', 'spectate', 'birthday', 'invite'];

export default function HelpScreen({ onExit, game, section }: { onExit: () => void; game?: string; section?: string }) {
  const { t } = useTranslation();
  const [tab, setTab] = useState<'rules' | 'faq' | 'support'>(section === 'support' ? 'support' : section === 'faq' ? 'faq' : 'rules');
  const [tipsReset, setTipsReset] = useState(false);
  const [g, setG] = useState<string>(game ?? 'pisti');
  return (
    <main className="home help">
      <ScreenHeader title={t('help.title')} onBack={onExit} />
      <div className="seg">
        {(['rules', 'faq', 'support'] as const).map((k) => (
          <button key={k} className={tab === k ? 'is-on' : ''} onClick={() => setTab(k)}>
            {t(`help.tab.${k}`)}
          </button>
        ))}
      </div>
      {tab === 'rules' && (
        <>
          <div className="seg seg--scroll">
            {GAMES.map((x) => (
              <button key={x} className={g === x ? 'is-on' : ''} onClick={() => setG(x)}>
                {x === 'canak' ? t('okey.modeCanak') : t(`games.${x}.name`)}
              </button>
            ))}
          </div>
          <Rules game={g} />
          <button
            className="linkbtn"
            onClick={() => {
              resetTutorials();
              setTipsReset(true);
            }}
          >
            {t('help.replayTutorial')}
          </button>
          {tipsReset && (
            <p className="okmsg" role="status">
              {t('help.tutorialReset')}
            </p>
          )}
        </>
      )}
      {tab === 'faq' && <Faq />}
      {tab === 'support' && <Support />}
    </main>
  );
}

function Rules({ game }: { game: string }) {
  const { t } = useTranslation();
  const steps = t(`rules.${game}.steps`, { returnObjects: true }) as string[];
  const scoring = t(`rules.${game}.scoring`, { returnObjects: true, defaultValue: [] }) as [string, string][];
  return (
    <article className="rules">
      <p className="rules__intro">{t(`rules.${game}.intro`)}</p>
      <RuleArt game={game} />
      <ol className="rules__steps">{Array.isArray(steps) && steps.map((s, i) => <li key={i}>{s}</li>)}</ol>
      {Array.isArray(scoring) && scoring.length > 0 && (
        <>
          <h3>{t('help.scoring')}</h3>
          <table className="rules__table">
            <tbody>
              {scoring.map(([a, b], i) => (
                <tr key={i}>
                  <td>{a}</td>
                  <td>{b}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </article>
  );
}

/** Kural sayfasindaki ornek gorseller (gercek oyun cizimleriyle ayni stil). */
function RuleArt({ game }: { game: string }) {
  if (game === 'pisti')
    return (
      <div className="ruleart">
        <PlayingCard card={{ id: '7H', suit: 'H', rank: '7' }} className="ruleart__card" />
        <span className="ruleart__arrow">+</span>
        <PlayingCard card={{ id: '7D', suit: 'D', rank: '7' }} className="ruleart__card" />
        <span className="ruleart__arrow">=</span>
        <strong className="ruleart__label">Pişti · 10</strong>
      </div>
    );
  if (game === 'tavla')
    return (
      <svg className="ruleart" viewBox="0 0 220 70" width="220" height="70" aria-hidden="true">
        <rect x="2" y="2" width="216" height="66" rx="8" fill="#6b4226" />
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <path key={i} d={`M${14 + i * 18} 8 l8 34 l8 -34z`} fill={i % 2 ? '#e9d8b4' : '#7a2e2e'} />
        ))}
        <circle cx="22" cy="16" r="7" fill="#f6ebd9" />
        <circle cx="40" cy="16" r="7" fill="#3a2418" />
        <rect x="140" y="18" width="30" height="30" rx="6" fill="#fff" />
        <circle cx="149" cy="27" r="3" fill="#222" />
        <circle cx="161" cy="39" r="3" fill="#222" />
        <rect x="176" y="18" width="30" height="30" rx="6" fill="#fff" />
        <circle cx="191" cy="33" r="3" fill="#222" />
      </svg>
    );
  return (
    <svg className="ruleart" viewBox="0 0 230 60" width="230" height="60" aria-hidden="true">
      {[
        ['5', '#c83a3a'],
        ['6', '#c83a3a'],
        ['7', '#c83a3a'],
        ['9', '#2b66c4'],
        ['9', '#1c1c1c'],
        ['9', '#d48a1c'],
      ].map(([n, c], i) => (
        <g key={i} transform={`translate(${6 + i * 36 + (i > 2 ? 10 : 0)} 4)`}>
          <rect width="30" height="44" rx="5" fill="#f7efdc" stroke="#c8b998" />
          <text x="15" y="28" textAnchor="middle" fontSize="18" fontWeight="800" fill={c} fontFamily="system-ui">
            {n}
          </text>
        </g>
      ))}
    </svg>
  );
}

function Faq() {
  const { t } = useTranslation();
  const [q, setQ] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const items = useMemo(() => FAQ_KEYS.map((k) => ({ k, q: t(`faq.${k}.q`), a: t(`faq.${k}.a`) })).filter((x) => !q || (x.q + x.a).toLocaleLowerCase().includes(q.toLocaleLowerCase())), [q, t]);
  return (
    <>
      <input className="textin" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('help.searchFaq')} aria-label={t('help.searchFaq')} />
      <ul className="faq">
        {items.map((x) => (
          <li key={x.k}>
            <button className="faq__q" onClick={() => setOpen(open === x.k ? null : x.k)} aria-expanded={open === x.k}>
              {x.q}
            </button>
            {open === x.k && <p className="faq__a">{x.a}</p>}
          </li>
        ))}
        {items.length === 0 && <p className="field__hint">{t('help.noResults')}</p>}
      </ul>
    </>
  );
}

function Support() {
  const { t } = useTranslation();
  const [topic, setTopic] = useState('bug');
  const [text, setText] = useState('');
  const [shot, setShot] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  if (!onlineAvailable) return <p className="home__note">{t('online.unavailable')}</p>;
  if (done) return <p className="okmsg">{t('support.sent')}</p>;
  return (
    <section className="lobby__card">
      <span className="field__label">{t('support.topic.label')}</span>
      <div className="seg seg--scroll">
        {['payment', 'bug', 'account', 'birthday', 'appeal', 'other'].map((k) => (
          <button key={k} className={topic === k ? 'is-on' : ''} onClick={() => setTopic(k)}>
            {t(`support.topic.${k}`)}
          </button>
        ))}
      </div>
      <textarea className="textin textin--area" rows={5} maxLength={2000} value={text} onChange={(e) => setText(e.target.value)} placeholder={t('support.placeholder')} />
      <span className="field__label">{t('support.screenshot')}</span>
      <div className="support__row">
        <label className="btn btn--ghost">
          <GIcon name="frame" /> {t('profile.pickGallery')}
          <input
            type="file"
            accept="image/*"
            hidden
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (f) setShot(await compressImage(f, 900, 0.6));
            }}
          />
        </label>
        <button
          className="btn"
          disabled={text.trim().length < 5}
          onClick={async () => {
            try {
              await callGame('support', { topic, text, screenshot: shot ?? undefined });
              setDone(true);
            } catch (e: any) {
              setErr(String(e?.message ?? '').includes('slow') ? t('support.slow') : t('online.failed'));
            }
          }}
        >
          {t('support.send')}
        </button>
      </div>
      {shot && <img src={shot} alt="" className="support__shot" />}
      {err && <p className="net-error-inline">{err}</p>}
      <p className="field__hint">{t('support.replyNote')}</p>
    </section>
  );
}

// Ayarlar: dil (bayrak + kendi adi), ses, animasyon, tema, ipuclari, global duyurular, saka tepkileri,
// gizlilik, hesap (Pi ile giris, hesap silme), yasal sayfalar, yardim.
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { LANGS, setLanguage } from '../i18n';
import { useSettings, type Settings } from '../net/settings';
import { useProfile } from '../net/profile';
import { callGame, onlineAvailable } from '../net/supabase';
import { piSignIn } from '../net/pi';
import { PushToggle } from '../ui/PushToggle';
import { ScreenHeader } from '../ui/ScreenHeader';
import { Flag } from '../ui/Flag';
import { Modal } from '../ui/Modal';
import { LEGAL_PAGES } from './LegalScreen';
import { legalFor } from '../legal/content';
import type { Nav } from '../App';

export default function SettingsScreen({ onExit, nav }: { onExit: () => void; nav: Nav }) {
  const { t, i18n } = useTranslation();
  const { settings, set } = useSettings();
  const prof = useProfile();
  const p = prof?.profile;
  const [tab, setTab] = useState<'app' | 'privacy' | 'account' | 'legal'>('app');
  const [langOpen, setLangOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const cur = LANGS.find((l) => l.code === i18n.language) ?? LANGS[1];

  const toggle = (k: keyof Settings) => (
    <label className="switchrow" key={k}>
      <span>
        <strong>{t(`settings.${k}`)}</strong>
        <small>{t(`settings.${k}Hint`)}</small>
      </span>
      <input type="checkbox" role="switch" checked={settings[k]} onChange={(e) => set({ [k]: e.target.checked })} />
    </label>
  );
  const privacy = (k: 'hideOnline' | 'hideChips' | 'handWatch' | 'nickOnly' | 'birthdayBanner') => (
    <label className="switchrow" key={k}>
      <span>
        <strong>{t(`privacy.${k}`)}</strong>
        <small>{t(`privacy.${k}Hint`)}</small>
      </span>
      <input type="checkbox" role="switch" checked={!!p?.privacy?.[k]} onChange={(e) => callGame<{ profile: any }>('setSettings', { privacy: { [k]: e.target.checked } }).then((r) => prof?.setProfile(r.profile))} />
    </label>
  );

  return (
    <main className="home settings">
      <ScreenHeader title={t('settings.title')} onBack={onExit} />
      <div className="seg">
        {(['app', ...(onlineAvailable && p ? (['privacy', 'account'] as const) : []), 'legal'] as const).map((k) => (
          <button key={k} className={tab === k ? 'is-on' : ''} onClick={() => setTab(k)}>
            {t({ app: 'settings.app', privacy: 'privacy.title', account: 'settings.account', legal: 'legal.menu' }[k])}
          </button>
        ))}
      </div>

      {tab === 'app' && (
        <section className="lobby__card">
          <span className="field__label">{t('settings.language')}</span>
          <button className="langbtn" onClick={() => setLangOpen(true)}>
            <Flag code={cur.flag} size={22} /> <strong>{cur.native}</strong> <span>›</span>
          </button>
          <div className="switchgrid">{(['sound', 'reduceMotion', 'easyColors', 'lightTheme', 'tips', 'globalBanners', 'pranks'] as (keyof Settings)[]).map(toggle)}<PushToggle /></div>
        </section>
      )}

      {tab === 'privacy' && onlineAvailable && p && (
        <section className="lobby__card">
          <div className="twocol">
            <label className="field">
              <span>{t('privacy.friendReq')}</span>
              <div className="seg">
                {(['all', 'fof', 'none'] as const).map((v) => (
                  <button key={v} className={p.privacy.friendReq === v ? 'is-on' : ''} onClick={() => callGame<{ profile: any }>('setSettings', { privacy: { friendReq: v } }).then((r) => prof?.setProfile(r.profile))}>
                    {t(`privacy.req_${v}`)}
                  </button>
                ))}
              </div>
            </label>
            <label className="field">
              <span>{t('privacy.invites')}</span>
              <div className="seg">
                {(['all', 'friends', 'none'] as const).map((v) => (
                  <button key={v} className={(p.privacy.invites ?? 'all') === v ? 'is-on' : ''} onClick={() => callGame<{ profile: any }>('setSettings', { privacy: { invites: v } }).then((r) => prof?.setProfile(r.profile))}>
                    {t(`privacy.inv_${v}`)}
                  </button>
                ))}
              </div>
            </label>
          </div>
          <div className="switchgrid">{(['hideOnline', 'hideChips', 'handWatch', 'nickOnly', 'birthdayBanner'] as const).map(privacy)}</div>
        </section>
      )}

      {tab === 'account' && onlineAvailable && p && (
        <section className="lobby__card">
          {p.verified ? (
            <p className="okmsg">✓ {t('settings.piLinked', { name: p.piUsername ?? '' })}</p>
          ) : prof?.flags?.piLogin ? (
            <button
              className="btn"
              onClick={() =>
                piSignIn()
                  .then(() => prof.refresh())
                  .catch(() => alert(t('pi.loginFailed')))
              }
            >
              {t('pi.login')}
            </button>
          ) : (
            <p className="field__hint">{t('settings.guestNote')}</p>
          )}
          {p.deleteRequestedAt ? (
            <>
              <p className="net-error-inline">{t('settings.deletePending')}</p>
              <button className="btn btn--ghost" onClick={() => callGame<{ profile: any }>('setSettings', { deleteAccount: false }).then((r) => prof?.setProfile(r.profile))}>
                {t('settings.deleteCancel')}
              </button>
            </>
          ) : (
            <button className="linkbtn linkbtn--danger" onClick={() => setConfirmDelete(true)}>
              {t('settings.delete')}
            </button>
          )}
        </section>
      )}

      {tab === 'legal' && (
        <section className="lobby__card">
          <ul className="linklist">
            {LEGAL_PAGES.map((pg) => (
              <li key={pg}>
                <button className="linkbtn" onClick={() => nav({ name: 'legal', page: pg })}>
                  {legalFor(i18n.language)[pg].title}
                </button>
              </li>
            ))}
            <li>
              <button className="linkbtn" onClick={() => nav({ name: 'help' })}>
                {t('help.title')}
              </button>
            </li>
            {p?.role === 'admin' && (
              <li>
                <button className="linkbtn" onClick={() => nav({ name: 'admin' })}>
                  {t('admin.title')}
                </button>
              </li>
            )}
          </ul>
          <p className="field__hint">
            {t('settings.publicLinks')} {location.origin}/#/legal/privacy
          </p>
          <p className="field__hint">© Copyright 2026 H&amp;A Sanal Ofis {t('home.rights')}</p>
          {/* Klasik deste lisansi (LGPL-3.0) bu bildirimin uygulamada kalmasini ister */}
          <p className="field__hint">
            {t('home.credits')}{' '}
            <a className="linkbtn" href="/licenses/classic-cards-LGPL-3.0.txt" target="_blank" rel="noreferrer">
              LGPL-3.0
            </a>
          </p>
        </section>
      )}

      {langOpen && (
        <Modal title={t('settings.language')} onClose={() => setLangOpen(false)} wide>
          <ul className="langlist">
            {LANGS.map((l) => (
              <li key={l.code}>
                <button
                  className={l.code === i18n.language ? 'is-on' : ''}
                  onClick={() => {
                    setLanguage(l.code);
                    if (onlineAvailable && p) callGame('setSettings', { lang: l.code }).catch(() => {});
                    setLangOpen(false);
                  }}
                >
                  <Flag code={l.flag} size={22} /> <span>{l.native}</span>
                </button>
              </li>
            ))}
          </ul>
        </Modal>
      )}

      {confirmDelete && (
        <Modal title={t('settings.delete')} onClose={() => setConfirmDelete(false)}>
          <p>{t('settings.deleteWarn')}</p>
          <div className="modal__actions">
            <button className="btn btn--ghost" onClick={() => setConfirmDelete(false)}>
              {t('common.cancel')}
            </button>
            <button
              className="btn btn--danger"
              onClick={() =>
                callGame<{ profile: any }>('setSettings', { deleteAccount: true }).then((r) => {
                  prof?.setProfile(r.profile);
                  setConfirmDelete(false);
                })
              }
            >
              {t('settings.deleteConfirm')}
            </button>
          </div>
        </Modal>
      )}
    </main>
  );
}

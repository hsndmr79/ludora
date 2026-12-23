// Ustalari izle: suren masalar (once arkadaslar, sonra en cok kazananlar); izleyici olarak girilir. Siralama sayfasinda durur.
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { callGame } from '../net/supabase';
import { Modal } from '../ui/Modal';
import { formatNumber } from '../ui/format';
import { GIcon } from '../ui/GIcon';
import { Emo } from '../ui/Emoji';
import type { Nav } from '../App';

export function WatchMasters({ nav }: { nav: Nav }) {
  const { t, i18n } = useTranslation();
  const [live, setLive] = useState<any[] | null>(null);
  return (
    <>
      <button className="btn btn--sm btn--ghost" onClick={() => callGame<{ list: any[] }>('liveTables', {}).then((r) => setLive(r.list)).catch(() => setLive([]))}>
        <GIcon name="binoculars" /> {t('spec.masters')}
      </button>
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

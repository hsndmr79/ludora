// Hediye / tepki menusu (oyuncu kartindan). Elmas harcanir, aliciya elmas veya cip gecmez.
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Modal } from '../ui/Modal';
import { callGame } from '../net/supabase';
import { useProfile } from '../net/profile';
import { GIFTS, type GiftKind } from '../server/catalog';
import { GIcon } from '../ui/GIcon';
import { GiftIcon } from '../ui/GiftIcon';

const TABS: GiftKind[] = ['treat', 'love', 'show', 'prank', 'birthday'];

export function GiftMenu({ to, roomId, onClose, initialTab }: { to: { id: string; name: string }; roomId?: string; onClose: () => void; initialTab?: GiftKind }) {
  const { t } = useTranslation();
  const prof = useProfile();
  const gems = prof?.profile?.gems ?? 0;
  const [tab, setTab] = useState<GiftKind>(initialTab ?? 'treat');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [note, setNote] = useState('');
  const list = useMemo(() => GIFTS.filter((g) => g.kind === tab), [tab]);

  const send = async (giftId: string) => {
    setBusy(true);
    setMsg(null);
    try {
      await callGame('sendGift', { to: to.id, gift: giftId, roomId, note: note.trim() || undefined });
      setMsg({ ok: true, text: t('gift.sent', { name: to.name }) });
      prof?.refresh();
    } catch (e: any) {
      const k = String(e?.message ?? '');
      const key = k.includes('gems') ? 'noGems' : k.includes('slow') ? 'slow' : k.includes('pranks') ? 'noPranks' : k.includes('blocked') ? 'blocked' : k.includes('between') ? 'between' : 'failed';
      setMsg({ ok: false, text: t(`gift.err.${key}`) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title={t('gift.title', { name: to.name })} onClose={onClose}>
      <p className="field__hint">
        <GIcon name="gem" /> {gems} · {t('gift.note')}
      </p>
      <div className="seg seg--scroll">
        {TABS.map((k) => (
          <button key={k} className={tab === k ? 'is-on' : ''} onClick={() => setTab(k)}>
            {t(`gift.tab.${k}`)}
          </button>
        ))}
      </div>
      {tab === 'birthday' && (
        <label className="field">
          <span className="field__label">{t('gift.cardNote')}</span>
          <input className="textin" maxLength={80} value={note} onChange={(e) => setNote(e.target.value)} />
        </label>
      )}
      <div className="giftgrid">
        {list.map((g) => (
          <button key={g.id} className="giftbtn" disabled={busy || gems < g.gems} onClick={() => send(g.id)}>
            <span className="giftbtn__emoji" aria-hidden="true">
              <GiftIcon id={g.id} />
            </span>
            <span className="giftbtn__name">{t(`gift.${g.id}`)}</span>
            <span className="giftbtn__price"><GIcon name="gem" /> {g.gems}</span>
          </button>
        ))}
      </div>
      {msg && <p className={msg.ok ? 'okmsg' : 'net-error-inline'}>{msg.text}</p>}
      <div className="modal__actions">
        <button className="btn btn--ghost" onClick={onClose}>
          {t('common.close')}
        </button>
      </div>
    </Modal>
  );
}

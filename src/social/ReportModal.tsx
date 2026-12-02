// Sikayet penceresi: kategori, kisa aciklama, guvenlik bilgisi. Ilgili mesajlar sunucuda otomatik delil olarak eklenir.
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Modal } from '../ui/Modal';
import { callGame } from '../net/supabase';
import { REPORT_CATEGORIES, type ReportCategory } from '../server/social';

export function ReportModal({ userId, name, context, onClose }: { userId: string; name: string; context?: string; onClose: () => void }) {
  const { t } = useTranslation();
  const [cat, setCat] = useState<ReportCategory | null>(null);
  const [note, setNote] = useState('');
  const [done, setDone] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const send = async () => {
    if (!cat) return;
    setBusy(true);
    try {
      await callGame('report', { userId, category: cat, note, context });
      setDone(true);
    } catch (e: any) {
      setErr(String(e?.message ?? '').includes('limited') ? t('report.limited') : t('online.failed'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title={t('report.title', { name })} onClose={onClose}>
      {done ? (
        <>
          <p className="okmsg">{t('report.thanks')}</p>
          <p className="field__hint">{t('report.safety')}</p>
          <div className="modal__actions">
            <button className="btn" onClick={onClose}>
              {t('common.close')}
            </button>
          </div>
        </>
      ) : (
        <>
          <div className="reportcats" role="radiogroup">
            {REPORT_CATEGORIES.map((c) => (
              <button key={c} role="radio" aria-checked={cat === c} className={`reportcat ${cat === c ? 'is-on' : ''}`} onClick={() => setCat(c)}>
                {t(`report.cat.${c}`)}
              </button>
            ))}
          </div>
          <label className="field">
            <span className="field__label">{t('report.note')}</span>
            <textarea className="textin textin--area" maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} rows={3} />
          </label>
          <p className="field__hint">{t('report.private')}</p>
          <p className="field__hint">{t('report.safety')}</p>
          {err && <p className="net-error-inline">{err}</p>}
          <div className="modal__actions">
            <button className="btn btn--ghost" onClick={onClose}>
              {t('common.cancel')}
            </button>
            <button className="btn btn--danger" disabled={!cat || busy} onClick={send}>
              {t('report.send')}
            </button>
          </div>
        </>
      )}
    </Modal>
  );
}

// 🐞 Test donemi hata bildirme dugmesi ve "duzeltildi" bildirimi.
// Sadece sunucuda testMode acikken gorunur.
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { capturePacket, myReports, sendBugReport, setBugReporting, type MyReport } from './bugs';
import './bug.css';
import { GIcon } from '../ui/GIcon';

const CATS = ['dondu', 'kural', 'goruntu', 'baglanti', 'diger'] as const;
const ICON: Record<string, string> = { dondu: '🧊', kural: '📏', goruntu: '🖼️', baglanti: '📶', diger: '💬' };
const STATUS_ICON: Record<string, string> = { new: '🕐', fixing: '🔧', fixed: '✅', needs_decision: '❓', duplicate: '🔁', wontfix: '➖' };
const SEEN_KEY = 'ludora.bugs.seenFixed';

function loadSeen(): number[] {
  try {
    return JSON.parse(localStorage.getItem(SEEN_KEY) ?? '[]');
  } catch {
    return [];
  }
}
function saveSeen(ids: number[]) {
  try {
    localStorage.setItem(SEEN_KEY, JSON.stringify(ids.slice(-100)));
  } catch {
    /* yok say */
  }
}

export function BugButton({ testMode }: { testMode: boolean }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [cat, setCat] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<number | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [mine, setMine] = useState<MyReport[]>([]);
  const [fixed, setFixed] = useState<MyReport | null>(null);
  const pkt = useRef<Record<string, unknown> | null>(null);

  useEffect(() => setBugReporting(testMode), [testMode]);

  // Duzeltilen bildirimleri 2 dakikada bir kontrol et
  useEffect(() => {
    if (!testMode) return;
    let stop = false;
    const check = async () => {
      try {
        const r = await myReports();
        if (stop) return;
        setMine(r.reports);
        const seen = loadSeen();
        const nf = r.reports.find((x) => x.status === 'fixed' && x.kind === 'manual' && !seen.includes(x.id));
        if (nf) setFixed(nf);
      } catch {
        /* yok say */
      }
    };
    void check();
    const id = window.setInterval(check, 120_000);
    return () => {
      stop = true;
      window.clearInterval(id);
    };
  }, [testMode]);

  if (!testMode) return null;

  const start = () => {
    pkt.current = capturePacket(); // basildigi anki durum
    setCat(null);
    setNote('');
    setDone(null);
    setErr(null);
    setOpen(true);
  };
  const send = async () => {
    if (!pkt.current) return;
    setBusy(true);
    setErr(null);
    try {
      const r = await sendBugReport(pkt.current, cat ?? 'diger', note);
      setDone(r.id);
      myReports().then((x) => setMine(x.reports)).catch(() => {});
      window.setTimeout(() => setOpen(false), 2200);
    } catch {
      setErr(t('bug.sendFail'));
    } finally {
      setBusy(false);
    }
  };
  const ackFixed = () => {
    if (fixed) saveSeen([...loadSeen(), fixed.id]);
    setFixed(null);
  };

  return (
    <>
      <button type="button" className="bugfab" onClick={start} aria-label={t('bug.button')}>
        <GIcon name="bug" className="gicon--lg" />
      </button>

      {fixed && (
        <div className="toast bugfixed" role="status">
          <span>
            ✅ <b>{t('bug.fixedTitle', { id: fixed.id })}</b>
            {fixed.resolution && <small>{fixed.resolution}</small>}
          </span>
          <button
            type="button"
            className="btn"
            onClick={() => {
              ackFixed();
              location.reload();
            }}
          >
            {t('bug.reload')}
          </button>
          <button type="button" className="btn btn--ghost" onClick={ackFixed} aria-label={t('bug.close')}>
            ✕
          </button>
        </div>
      )}

      {open && (
        <div className="bugsheet" role="dialog" aria-modal="true" onClick={() => !busy && setOpen(false)}>
          <div className="bugsheet__panel" onClick={(e) => e.stopPropagation()}>
            {done ? (
              <p className="bugsheet__done">
                ✅ {t('bug.thanks', { id: done })}
              </p>
            ) : (
              <>
                <h2>🐞 {t('bug.title')}</h2>
                <p className="bugsheet__hint">{t('bug.captured')}</p>
                <div className="bugsheet__cats">
                  {CATS.map((c) => (
                    <button key={c} type="button" className={cat === c ? 'is-on' : ''} onClick={() => setCat(c)}>
                      <span>{ICON[c]}</span>
                      {t(`bug.cat.${c}`)}
                    </button>
                  ))}
                </div>
                <textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={1000} rows={2} placeholder={t('bug.notePh')} />
                {err && <p className="bugsheet__err">{err}</p>}
                <div className="bugsheet__actions">
                  <button type="button" className="btn btn--ghost" onClick={() => setOpen(false)} disabled={busy}>
                    {t('bug.cancel')}
                  </button>
                  <button type="button" className="btn" onClick={send} disabled={busy}>
                    {busy ? '…' : t('bug.send')}
                  </button>
                </div>
                {mine.length > 0 && (
                  <details className="bugsheet__mine">
                    <summary>{t('bug.mine', { n: mine.length })}</summary>
                    <ul>
                      {mine.slice(0, 8).map((r) => (
                        <li key={r.id}>
                          {STATUS_ICON[r.status] ?? '•'} #{r.id} {r.category ? t(`bug.cat.${r.category}`) : t('bug.auto')} · {t(`bug.status.${r.status}`)}
                          {r.resolution && <small>{r.resolution}</small>}
                        </li>
                      ))}
                    </ul>
                  </details>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
}

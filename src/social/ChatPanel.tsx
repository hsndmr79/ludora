// Acilir sohbet paneli (masa, lobi, salon, izleyici, kulup). Oyunu kapatmayan kucuk bir dugmeyle acilir.
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useChat, useSocial } from '../net/social';
import { onlineAvailable } from '../net/supabase';
import { translateText } from './translate';

interface Props {
  channel: string;
  title?: string;
  /** Sadece okuma (or. izleyici oyun sohbetini gorur ama yazamaz). */
  readOnly?: boolean;
  /** Dugme yerine dogrudan gomulu liste (lobi sayfasi gibi). */
  inline?: boolean;
  className?: string;
}

export function ChatPanel({ channel, title, readOnly, inline, className }: Props) {
  const { t, i18n } = useTranslation();
  const social = useSocial();
  const { msgs, send } = useChat(onlineAvailable ? channel : null);
  const [open, setOpen] = useState(!!inline);
  const [text, setText] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [seen, setSeen] = useState(0);
  const [tr, setTr] = useState<Record<number, string>>({});
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open) setSeen(msgs.length);
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [msgs.length, open]);

  if (!onlineAvailable) return null;
  const unread = Math.max(0, msgs.length - seen);

  const submit = async () => {
    const v = text.trim();
    if (!v) return;
    setText('');
    const e = await send(v);
    if (e) {
      const k = e.replace('chat:', '');
      setErr(t(`chat.err.${['muted', 'slow', 'length', 'channel'].includes(k) ? k : 'failed'}`));
      window.setTimeout(() => setErr(null), 3000);
    }
  };

  const doTranslate = async (id: number, body: string) => {
    const out = await translateText(body, i18n.language);
    setTr((m) => ({ ...m, [id]: out ?? t('chat.noTranslate') }));
  };

  const body = (
    <div className={`chat ${inline ? 'chat--inline' : 'chat--panel'} ${className ?? ''}`} role="log" aria-label={title ?? t('chat.title')}>
      {!inline && (
        <div className="chat__head">
          <strong>{title ?? t('chat.title')}</strong>
          <button className="iconbtn iconbtn--sm" onClick={() => setOpen(false)} aria-label={t('common.close')}>
            ✕
          </button>
        </div>
      )}
      <div className="chat__list" ref={listRef}>
        {msgs.length === 0 && <p className="chat__empty">{t('chat.empty')}</p>}
        {msgs.map((m) => (
          <div key={m.id} className={`chat__msg ${m.user_id === social?.userId ? 'is-me' : ''}`}>
            <button className="chat__name" onClick={() => m.user_id && m.user_id !== social?.userId && social?.openCard(m.user_id, { context: channel })}>
              {m.name}
            </button>
            <span className="chat__body">{tr[m.id] ?? m.body}</span>
            {m.user_id !== social?.userId && !tr[m.id] && m.lang && !i18n.language.startsWith(m.lang.slice(0, 2)) && (
              <button className="chat__tr" onClick={() => doTranslate(m.id, m.body)}>
                {t('chat.translate')}
              </button>
            )}
          </div>
        ))}
      </div>
      {err && <p className="chat__err">{err}</p>}
      {readOnly ? (
        <p className="chat__ro">{t('chat.readOnly')}</p>
      ) : (
        <form
          className="chat__form"
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          <input className="textin" value={text} maxLength={200} onChange={(e) => setText(e.target.value)} placeholder={t('chat.placeholder')} aria-label={t('chat.placeholder')} />
          <button className="btn btn--sm" type="submit" disabled={!text.trim()}>
            {t('chat.send')}
          </button>
        </form>
      )}
    </div>
  );

  if (inline) return body;
  return (
    <>
      {!open && (
        <button className="chatfab" onClick={() => setOpen(true)} aria-label={t('chat.open')}>
          <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
            <path d="M4 5h16v11H9l-5 4z" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
          </svg>
          {unread > 0 && <span className="chatfab__dot">{unread > 9 ? '9+' : unread}</span>}
        </button>
      )}
      {open && body}
    </>
  );
}

// Acilir sohbet paneli (masa, lobi, salon, izleyici, kulup). Oyunu kapatmayan kucuk bir dugmeyle acilir.
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useChat, useSocial } from '../net/social';
import { onlineAvailable } from '../net/supabase';
import { translateText } from './translate';
import { GiftMenu } from '../shop/GiftMenu';

import { Emo, EmojiText } from '../ui/Emoji';
// Sohbette hizli emoji secici (en sik kullanilanlar)
// Isimden sabit renk (her oyuncu sohbette hep ayni renkte)
const HUES = [12, 38, 145, 175, 200, 265, 310, 340];
const hueOf = (s: string) => HUES[[...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7) % HUES.length];
const EMOJIS = ['😀', '😂', '🤣', '😊', '😍', '😎', '🤔', '😅', '😢', '😡', '😱', '🥳', '👍', '👎', '👏', '🙏', '💪', '🤝', '👋', '✌️', '❤️', '🔥', '⭐', '🎉', '🍀', '🎲', '🃏', '🏆', '💯', '☕', '🌹', '😴'];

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
  const [emo, setEmo] = useState(false);
  const [giftTo, setGiftTo] = useState<{ id: string; name: string } | null>(null);
  const roomId = channel.startsWith('room:') ? channel.split(':')[1] : undefined;
  const inputRef = useRef<HTMLInputElement>(null);
  const [err, setErr] = useState<string | null>(null);
  const [seen, setSeen] = useState(0);
  const [tr, setTr] = useState<Record<number, string>>({});
  const listRef = useRef<HTMLDivElement>(null);

  // Panel acikken disariya dokununca, Esc'ye ya da telefonun geri tusuna basinca kapanir
  const panelRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (inline || !open) return;
    const onDown = (e: PointerEvent) => {
      const el = panelRef.current;
      const tgt = e.target as Node | null;
      if (!el || !tgt || el.contains(tgt)) return;
      // Hediye menusu ya da baska bir pencere aciksa ona dokunmak paneli kapatmasin
      if ((tgt as Element).closest?.('.modal, .giftmenu, .chatfab')) return;
      setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    // Acilan dokunusun kendisi paneli hemen kapatmasin
    const id = window.setTimeout(() => document.addEventListener('pointerdown', onDown, true), 0);
    document.addEventListener('keydown', onKey);
    return () => {
      window.clearTimeout(id);
      document.removeEventListener('pointerdown', onDown, true);
      document.removeEventListener('keydown', onKey);
    };
  }, [open, inline]);

  useEffect(() => {
    if (open) setSeen(msgs.length);
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [msgs.length, open]);

  if (!onlineAvailable) return null;
  const unread = Math.max(0, msgs.length - seen);

  const submit = async (direct?: string) => {
    const v = (direct ?? text).trim();
    if (!v) return;
    if (!direct) setText('');
    const e = await send(v);
    if (e) {
      const k = e.replace('chat:', '');
      setErr(t(`chat.err.${['muted', 'slow', 'length', 'channel'].includes(k) ? k : 'failed'}`));
      window.setTimeout(() => setErr(null), 3000);
    }
  };

  // Emojiyi imlecin oldugu yere ekler
  const addEmoji = (e: string) => {
    const el = inputRef.current;
    const at = el?.selectionStart ?? text.length;
    const end = el?.selectionEnd ?? at;
    const next = (text.slice(0, at) + e + text.slice(end)).slice(0, 200);
    setText(next);
    requestAnimationFrame(() => {
      el?.focus();
      const pos = Math.min(at + e.length, next.length);
      el?.setSelectionRange(pos, pos);
    });
  };

  const doTranslate = async (id: number, body: string) => {
    const out = await translateText(body, i18n.language);
    setTr((m) => ({ ...m, [id]: out ?? t('chat.noTranslate') }));
  };

  const body = (
    <div ref={panelRef} className={`chat ${inline ? 'chat--inline' : 'chat--panel'} ${className ?? ''}`} role="log" aria-label={title ?? t('chat.title')}>
      {!inline && (
        <div className="chat__head">
          <strong><Emo e="💬" /> {title ?? t('chat.title')}</strong>
          <button type="button" className="iconbtn chat__close" onClick={() => setOpen(false)} aria-label={t('common.close')}>
            ✕
          </button>
        </div>
      )}
      <div className="chat__list" ref={listRef}>
        {msgs.length === 0 && <p className="chat__empty">{t('chat.empty')}</p>}
        {msgs.map((m) => {
          const me = m.user_id === social?.userId;
          const other = !!m.user_id && !me;
          return (
            <div key={m.id} className={`chat__msg ${me ? 'is-me' : ''}`} style={{ ['--h' as string]: hueOf(m.name ?? '?') }}>
              {!me && (
                <button className="chat__av" disabled={!other} onClick={() => other && social?.openCard(m.user_id!, { context: channel })} aria-label={m.name ?? ''}>
                  {(m.name ?? '?').slice(0, 1).toLocaleUpperCase()}
                </button>
              )}
              <div className="chat__bubble">
                {!me && (
                  <button className={`chat__name ${other ? 'is-link' : ''}`} onClick={() => other && social?.openCard(m.user_id!, { context: channel })}>
                    {m.name}
                  </button>
                )}
                <span className="chat__body"><EmojiText text={tr[m.id] ?? m.body} /></span>
                <span className="chat__tools">
                  {other && !tr[m.id] && m.lang && !i18n.language.startsWith(m.lang.slice(0, 2)) && (
                    <button className="chat__tool" onClick={() => doTranslate(m.id, m.body)} title={t('chat.translate')} aria-label={t('chat.translate')}>
                      <Emo e="🌐" />
                    </button>
                  )}
                  {other && (
                    <>
                      <button className="chat__tool" onClick={() => setGiftTo({ id: m.user_id!, name: m.name ?? '?' })} title={t('chat.sendGift')} aria-label={t('chat.sendGift')}>
                        <Emo e="🎁" />
                      </button>
                      <button className="chat__tool" onClick={() => social?.openCard(m.user_id!, { context: channel })} title={t('chat.profile')} aria-label={t('chat.profile')}>
                        <Emo e="👤" />
                      </button>
                    </>
                  )}
                </span>
              </div>
            </div>
          );
        })}
      </div>
      {err && <p className="chat__err">{err}</p>}
      {!readOnly && emo && (
        <div className="chat__emogrid" role="listbox" aria-label={t('chat.emoji')}>
          {EMOJIS.map((e) => (
            <button key={e} type="button" onClick={() => addEmoji(e)} aria-label={e}>
              <Emo e={e} />
            </button>
          ))}
        </div>
      )}
      {readOnly ? (
        <p className="chat__ro">{t('chat.readOnly')}</p>
      ) : (
        <form
          className="chat__form"
          onSubmit={(e) => {
            e.preventDefault();
            setEmo(false);
            submit();
          }}
        >
          <button type="button" className={`chat__emo ${emo ? 'is-on' : ''}`} onClick={() => setEmo((v) => !v)} aria-label={t('chat.emoji')} aria-expanded={emo}>
            <Emo e="😊" />
          </button>
          <input ref={inputRef} className="textin" value={text} maxLength={200} onChange={(e) => setText(e.target.value)} placeholder={t('chat.placeholder')} aria-label={t('chat.placeholder')} />
          <button className="chat__send" type="submit" disabled={!text.trim()} aria-label={t('chat.send')}>
            <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
              <path d="M3 11.5 20 4l-6.5 17-2.6-7.1L3 11.5z" fill="currentColor" />
            </svg>
          </button>
        </form>
      )}
    </div>
  );

  const gift = giftTo && <GiftMenu to={giftTo} roomId={roomId} onClose={() => setGiftTo(null)} />;
  if (inline)
    return (
      <>
        {body}
        {gift}
      </>
    );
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
      {gift}
    </>
  );
}

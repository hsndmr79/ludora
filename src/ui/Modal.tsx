import { useEffect, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

interface Props {
  title: ReactNode;
  children: ReactNode;
  /** Verilirse carpi dugmesi, arka plana dokunma veya Esc ile kapanir. */
  onClose?: () => void;
  /** Yatay ekranda genis pencere (iki sutunlu icerik icin). */
  wide?: boolean;
  /** onClose'un "kapat" anlamina gelmedigi pencerelerde (or. mac sonu: yeni mac) carpi gosterilmez. */
  hideX?: boolean;
}

export function Modal({ title, children, onClose, wide, hideX }: Props) {
  const { t } = useTranslation();
  useEffect(() => {
    if (!onClose) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="modal" role="dialog" aria-modal="true" aria-label={typeof title === 'string' ? title : undefined} onClick={onClose}>
      <div className={`modal__box ${wide ? 'modal__box--wide' : ''}`} onClick={(e) => e.stopPropagation()}>
        {title && (
          <header className="modal__head">
            <h2 className="modal__title">{title}</h2>
            {onClose && !hideX && (
              <button type="button" className="iconbtn modal__x" onClick={onClose} aria-label={t('common.close')}>
                <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
                  <path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
                </svg>
              </button>
            )}
          </header>
        )}
        {children}
      </div>
    </div>
  );
}

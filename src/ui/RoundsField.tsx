import { useTranslation } from 'react-i18next';
import { ROUND_OPTIONS, type RoundCount } from '../games/rounds';

/** Masa kurarken "oyun sayisi" secimi: 1 - 3 - 5 - 9 - 13 (tum oyunlarda ayni sira). */
export function RoundsField({ value, onChange, unit = 'hands' }: { value: number; onChange: (n: RoundCount) => void; unit?: 'hands' | 'points' }) {
  const { t } = useTranslation();
  return (
    <div className="field">
      <span className="field__label">{t(unit === 'points' ? 'home.matchLength' : 'home.gameCount')}</span>
      <div className="seg">
        {ROUND_OPTIONS.map((n) => (
          <button key={n} type="button" className={value === n ? 'is-on' : ''} onClick={() => onChange(n)}>
            {unit === 'points' ? t('home.points', { n }) : t('home.handsN', { n })}
          </button>
        ))}
      </div>
    </div>
  );
}

/** 101: yardimli / yardimsiz masa. */
export function AssistField({ value, onChange }: { value: boolean; onChange: (v: boolean) => void }) {
  const { t } = useTranslation();
  return (
    <div className="field">
      <span className="field__label">{t('home.assist')}</span>
      <div className="seg">
        <button type="button" className={value ? 'is-on' : ''} onClick={() => onChange(true)}>
          {t('home.assistOn')}
        </button>
        <button type="button" className={!value ? 'is-on' : ''} onClick={() => onChange(false)}>
          {t('home.assistOff')}
        </button>
      </div>
      <span className="field__hint">{t(value ? 'home.assistOnHint' : 'home.assistOffHint')}</span>
    </div>
  );
}

// Gemini ile cizilmis arayuz simgeleri (emoji yerine). Yazi boyutuyla olceklenir.
export type GIconName = 'gem' | 'trophy' | 'gift' | 'chip' | 'coffee' | 'cake' | 'club' | 'ticket' | 'bug' | 'bulb' | 'hourglass' | 'league-bronze' | 'league-silver' | 'league-gold' | 'league-diamond' | 'league-master';

export function GIcon({ name, className = '' }: { name: GIconName; className?: string }) {
  return <img className={`gicon ${className}`} src={`/icons/${name}.webp`} alt="" aria-hidden="true" draggable={false} />;
}

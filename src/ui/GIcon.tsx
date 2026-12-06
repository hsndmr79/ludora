// Gemini ile cizilmis arayuz simgeleri (emoji yerine). Yazi boyutuyla olceklenir.
export type GIconName = string;

export function GIcon({ name, className = '' }: { name: GIconName; className?: string }) {
  return <img className={`gicon ${className}`} src={`/icons/${name}.webp`} alt="" aria-hidden="true" draggable={false} />;
}

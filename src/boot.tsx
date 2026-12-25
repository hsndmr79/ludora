import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles.css';
import './platform.css';
import './games/table-theme.css';
import App from './App';
import { installBugCapture } from './debug/bugs';
import { installRobot } from './debug/robot';

// Test donemi: hatalari ve son islemleri yakala (sadece sunucuda testMode aciksa gonderilir)
installBugCapture();
// Otomatik test robotu (?robot=1): oyuncunun yerine bot oynar, beklemeler hizlanir
installRobot();

export function start() {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}

// Ana ekrana eklenebilir uygulama (PWA): Pi Browser disindaki tarayicilarda servis calisanini kaydet.
if ('serviceWorker' in navigator && !/PiBrowser/i.test(navigator.userAgent) && window.isSecureContext) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  });
}

// Telefonda uygulama gibi: herhangi bir dokunusta tam ekran (adres cubugu ve telefonun alt tuslari gizlenir).
// Ana ekrana eklenmis uygulamada zaten tam ekran oldugu icin bir sey yapmaz.
if (typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches) {
  const installed = window.matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches;
  const goFull = () => {
    if (installed || document.fullscreenElement || !document.fullscreenEnabled) return;
    document.documentElement.requestFullscreen?.({ navigationUI: 'hide' }).catch(() => {});
  };
  window.addEventListener('pointerup', goFull, { capture: true, passive: true });
}

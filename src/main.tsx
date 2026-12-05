import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './i18n';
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

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

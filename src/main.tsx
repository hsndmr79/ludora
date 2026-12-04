import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './i18n';
import './styles.css';
import './platform.css';
import App from './App';
import { installBugCapture } from './debug/bugs';

// Test donemi: hatalari ve son islemleri yakala (sadece sunucuda testMode aciksa gonderilir)
installBugCapture();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

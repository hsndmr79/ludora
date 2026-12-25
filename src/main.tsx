// Giris: dil dosyasi ve uygulama ayni anda indirilir, ikisi de gelince ekran cizilir.
import { i18nReady } from './i18n';

const app = import('./boot');
i18nReady.then(() => app).then((m) => m.start());

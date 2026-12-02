// Pi Network SDK (resmi dokuman: github.com/pi-apps/pi-platform-docs).
// Giris: Pi.authenticate -> accessToken sunucuda /v2/me ile dogrulanir.
// Odeme: Pi.createPayment -> onReadyForServerApproval / onReadyForServerCompletion sunucuda.
// Reklam: Pi.Ads (sadece odullu reklam; oyuncu kendi ister). Ozellik anahtarlari yonetici ayarlarindan gelir.
import { callGame, supabase } from './supabase';

declare global {
  interface Window {
    Pi?: any;
  }
}

const SDK_URL = 'https://sdk.minepi.com/pi-sdk.js';
const SANDBOX = import.meta.env.VITE_PI_SANDBOX === '1';
let loading: Promise<any> | null = null;
let inited = false;

/** Pi Browser icinde miyiz? (Kullanici ajani "PiBrowser" icerir.) */
export const inPiBrowser = () => typeof navigator !== 'undefined' && /PiBrowser/i.test(navigator.userAgent);

export function loadPi(): Promise<any> {
  if (window.Pi) return Promise.resolve(window.Pi);
  if (!loading)
    loading = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = SDK_URL;
      s.async = true;
      s.onload = () => (window.Pi ? resolve(window.Pi) : reject(new Error('pi sdk')));
      s.onerror = () => reject(new Error('pi sdk'));
      document.head.appendChild(s);
    });
  return loading.then((Pi) => {
    if (!inited) {
      Pi.init({ version: '2.0', sandbox: SANDBOX });
      inited = true;
    }
    return Pi;
  });
}

/** Yarim kalmis odeme bulunursa sunucuda tamamlanir (elmas ancak o zaman verilir). */
async function onIncompletePaymentFound(payment: any) {
  try {
    await callGame('piComplete', { paymentId: payment.identifier, txid: payment.transaction?.txid ?? '' });
  } catch {
    /* sonraki giriste tekrar denenir */
  }
}

/** Pi ile giris. Var olan Pi hesabina gecis gerekiyorsa oturum degistirilir. */
export async function piSignIn(): Promise<{ ok: boolean; switched: boolean }> {
  const Pi = await loadPi();
  const auth = await Pi.authenticate(['username', 'payments'], onIncompletePaymentFound);
  const r = await callGame<{ switch: boolean; tokenHash?: string }>('piLogin', { accessToken: auth.accessToken });
  if (r.switch && r.tokenHash && supabase) {
    const { error } = await supabase.auth.verifyOtp({ token_hash: r.tokenHash, type: 'magiclink' });
    if (error) throw error;
    return { ok: true, switched: true };
  }
  return { ok: true, switched: false };
}

/** Elmas paketi satin alma. Elmas, odeme tamamlaninca sunucuda verilir. */
export function buyGemPack(pack: { id: string; pi: number; gems: number }, memo: string): Promise<'completed' | 'cancelled'> {
  return loadPi().then(
    (Pi) =>
      new Promise((resolve, reject) => {
        Pi.createPayment(
          { amount: pack.pi, memo, metadata: { pack: pack.id } },
          {
            onReadyForServerApproval: (paymentId: string) => {
              callGame('piApprove', { paymentId }).catch(reject);
            },
            onReadyForServerCompletion: (paymentId: string, txid: string) => {
              callGame('piComplete', { paymentId, txid })
                .then(() => resolve('completed'))
                .catch(reject);
            },
            onCancel: (paymentId: string) => {
              callGame('piCancel', { paymentId }).catch(() => {});
              resolve('cancelled');
            },
            onError: (error: Error) => reject(error),
          },
        );
      }),
  );
}

export type AdOutcome = 'rewarded' | 'closed' | 'unavailable' | 'unsupported' | 'error';

/** Odullu reklam: Pi SDK basarili sonuc + sunucu dogrulamasi olmadan odul yok. */
export async function showRewardedAd(purpose: 'chips' | 'makeup'): Promise<{ outcome: AdOutcome; profile?: any; left?: number }> {
  const Pi = await loadPi();
  const features: string[] = (await Pi.nativeFeaturesList?.()) ?? [];
  if (!features.includes('ad_network')) return { outcome: 'unsupported' };
  const ready = await Pi.Ads.isAdReady('rewarded');
  if (!ready?.ready) {
    const req = await Pi.Ads.requestAd('rewarded');
    if (req?.result !== 'AD_LOADED') return { outcome: 'unavailable' };
  }
  const res = await Pi.Ads.showAd('rewarded');
  if (res?.result === 'AD_REWARDED' && res.adId) {
    const r = await callGame<{ profile: any; left: number }>('adReward', { adId: res.adId, purpose });
    return { outcome: 'rewarded', ...r };
  }
  if (res?.result === 'AD_CLOSED') return { outcome: 'closed' };
  if (res?.result === 'ADS_NOT_SUPPORTED') return { outcome: 'unsupported' };
  if (res?.result === 'AD_NOT_AVAILABLE') return { outcome: 'unavailable' };
  return { outcome: 'error' };
}

/** Paylasim: Pi Browser'da Pi paylasim penceresi, digerlerinde Web Share / panoya kopyalama. */
export async function shareText(title: string, message: string): Promise<'shared' | 'copied' | 'failed'> {
  try {
    if (inPiBrowser()) {
      const Pi = await loadPi();
      Pi.openShareDialog(title, message);
      return 'shared';
    }
    if (navigator.share) {
      await navigator.share({ title, text: message });
      return 'shared';
    }
    await navigator.clipboard.writeText(message);
    return 'copied';
  } catch {
    return 'failed';
  }
}

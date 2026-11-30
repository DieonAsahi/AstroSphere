// Utilitas Google Identity Services (GIS) untuk AstroSphere:
// Menggunakan signInWithIdToken agar layar pemilihan akun menampilkan AstroSphere secara langsung.
import { getSupabaseClient } from './supabaseClient.js';
import { syncGooglePlayerSession } from './playerCloudSync.js';
import {
  isBrowserOffline,
  isOfflineOrNetworkError,
  OFFLINE_ACTION_NOTICE,
  GENERIC_PUBLIC_ERROR,
} from './networkError.js';

let gsiScriptPromise = null;

/**
 * Mengambil Google Client ID dari konfigurasi runtime Nuxt atau environment variables.
 * @returns {string}
 */
export function getGoogleClientId() {
  let clientId = '';
  try {
    const config = useRuntimeConfig();
    clientId = config.public?.googleClientId || '';
  } catch {}

  if (!clientId && typeof import.meta !== 'undefined' && import.meta.env) {
    clientId =
      import.meta.env.VITE_GOOGLE_CLIENT_ID ||
      import.meta.env.NUXT_PUBLIC_GOOGLE_CLIENT_ID ||
      '';
  }

  if (!clientId && typeof process !== 'undefined' && process.env) {
    clientId =
      process.env.NUXT_PUBLIC_GOOGLE_CLIENT_ID ||
      process.env.GOOGLE_CLIENT_ID ||
      process.env.VITE_GOOGLE_CLIENT_ID ||
      '';
  }

  return String(clientId || '').trim();
}

/**
 * Memeriksa apakah Google Identity Services didukung dan telah dikonfigurasi.
 * @returns {boolean}
 */
export function isGoogleGsiConfigured() {
  return Boolean(getGoogleClientId());
}

/**
 * Memuat skrip Google Identity Services sekali saja (lazy singleton).
 * @returns {Promise<boolean>}
 */
export function loadGoogleGsiScript() {
  if (typeof window === 'undefined') return Promise.resolve(false);
  if (window.google?.accounts?.id) return Promise.resolve(true);
  if (gsiScriptPromise) return gsiScriptPromise;

  gsiScriptPromise = new Promise((resolve) => {
    const existing = document.querySelector('script[src="https://accounts.google.com/gsi/client"]');
    if (existing) {
      if (window.google?.accounts?.id) {
        resolve(true);
        return;
      }
      existing.addEventListener('load', () => resolve(true), { once: true });
      existing.addEventListener('error', () => resolve(false), { once: true });
      return;
    }

    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.onload = () => resolve(true);
    script.onerror = () => {
      console.warn('[AstroSphere GSI] Gagal memuat script Google Identity Services.');
      resolve(false);
    };
    document.head.appendChild(script);
  });

  return gsiScriptPromise;
}

/**
 * Menghasilkan pasangan rawNonce dan hashedNonce (SHA-256 hex).
 * Google menyematkan nonce ke dalam ID token, dan Supabase memvalidasinya dengan meng-hash rawNonce.
 * @returns {Promise<{ rawNonce: string, hashedNonce: string }>}
 */
export async function generateNoncePair() {
  if (typeof window === 'undefined' || !window.crypto?.getRandomValues || !window.crypto.subtle?.digest) {
    throw new Error('Login Google memerlukan dukungan kriptografi aman di browser ini.');
  }

  const array = new Uint8Array(32);
  window.crypto.getRandomValues(array);
  const rawNonce = Array.from(array, (b) => b.toString(16).padStart(2, '0')).join('');

  const encoder = new TextEncoder();
  const encodedNonce = encoder.encode(rawNonce);
  const hashBuffer = await window.crypto.subtle.digest('SHA-256', encodedNonce);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  const hashedNonce = hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');

  return { rawNonce, hashedNonce };
}

/**
 * Masuk akun menggunakan ID token Google melalui Supabase signInWithIdToken.
 * @param {string} idToken
 * @param {string} rawNonce
 * @param {Object} localStoreData
 * @returns {Promise<Object>}
 */
export async function signInWithGoogleIdToken(idToken, rawNonce, localStoreData) {
  const client = getSupabaseClient();
  if (!client) {
    return { ok: false, offline: true, noClient: true, err: 'Layanan akun belum siap saat ini.' };
  }
  if (isBrowserOffline()) {
    return { ok: false, offline: true, err: OFFLINE_ACTION_NOTICE };
  }

  try {
    const { data: authData, error: authErr } = await client.auth.signInWithIdToken({
      provider: 'google',
      token: idToken,
      nonce: rawNonce,
    });

    if (authErr) {
      console.error('[AstroSphere GSI] signInWithIdToken gagal:', authErr);
      if (isOfflineOrNetworkError(authErr)) {
        return { ok: false, offline: true, err: OFFLINE_ACTION_NOTICE };
      }
      return { ok: false, err: authErr.message || 'Gagal memverifikasi akun Google.' };
    }

    if (!authData?.user) {
      return { ok: false, err: 'Tidak dapat memperoleh data pengguna Google.' };
    }

    // Sinkronkan data pemain dan periksa status aktif (is_active / banned)
    const syncRes = await syncGooglePlayerSession(authData.user, localStoreData);
    return syncRes;
  } catch (err) {
    console.error('[AstroSphere GSI] Kesalahan saat memproses login Google:', err);
    if (isOfflineOrNetworkError(err)) {
      return { ok: false, offline: true, err: OFFLINE_ACTION_NOTICE };
    }
    return { ok: false, err: GENERIC_PUBLIC_ERROR };
  }
}

/**
 * Menginisialisasi dan merender tombol Google Identity Services pada elemen DOM target.
 * @param {HTMLElement} containerEl
 * @param {Object} options
 * @param {Function} options.onCredential Callback saat credential ID token diterima: (credential, rawNonce)
 * @param {Function} [options.onError] Callback saat terjadi galat
 * @param {number} [options.width] Lebar tombol spesifik (default: otomatis menyesuaikan container)
 * @returns {Promise<{ supported: boolean, refreshNonce?: Function }>}
 */
export async function renderGoogleGsiButton(containerEl, { onCredential, onError, width = null } = {}) {
  const clientId = getGoogleClientId();
  if (!clientId || !containerEl || typeof window === 'undefined') {
    return { supported: false };
  }

  const loaded = await loadGoogleGsiScript();
  if (!loaded || !window.google?.accounts?.id) {
    return { supported: false };
  }

  let currentRawNonce = '';

  const initAndRender = async () => {
    try {
      const { rawNonce, hashedNonce } = await generateNoncePair();
      currentRawNonce = rawNonce;

      window.google.accounts.id.initialize({
        client_id: clientId,
        nonce: hashedNonce,
        callback: async (response) => {
          if (!response || !response.credential) {
            onError?.('Tidak ada kredensial Google yang diterima.');
            return;
          }
          await onCredential?.(response.credential, currentRawNonce);
          // Segarkan nonce untuk percobaan berikutnya
          await initAndRender();
        },
        error_callback: (err) => {
          console.warn('[AstroSphere GSI] Error callback:', err);
          onError?.(err?.message || 'Gagal menghubungkan Google Identity Services.');
        },
      });

      const containerWidth = width || Math.max(200, Math.min(400, containerEl.clientWidth || 320));
      containerEl.innerHTML = '';
      window.google.accounts.id.renderButton(containerEl, {
        type: 'standard',
        theme: 'outline',
        size: 'large',
        text: 'continue_with',
        shape: 'rectangular',
        logo_alignment: 'left',
        width: containerWidth,
      });

      return true;
    } catch (err) {
      console.warn('[AstroSphere GSI] Render tombol gagal:', err);
      onError?.(err?.message || 'Gagal menghubungkan Google Identity Services.');
      return false;
    }
  };

  const ok = await initAndRender();
  return { supported: ok, refreshNonce: initAndRender };
}

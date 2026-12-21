import {
  GoogleAuthProvider,
  User,
  getRedirectResult,
  signInWithCredential,
  signInWithPopup,
  signInWithRedirect,
} from 'firebase/auth';
import { auth, googleProvider } from '../firebase';

const AUTH_STATE_KEY = 'endoffice_auth_state_v1';
const HANDOFF_STATE_KEY = 'endoffice_handoff_state_v1';

export const LIVE_WEB_URL = 'https://endofficetr.web.app';
export const APK_DOWNLOAD_URL =
  'https://github.com/numan067/Endoffice/releases/latest/download/ENDoffice.apk';

interface EndofficeNativeBridge {
  openExternalUrl?: (url: string) => void;
  consumePendingAuthCallback?: () => string;
  consumePendingIncomingFile?: () => string;
  readIncomingFileChunk?: (id: string, offset: number, length: number) => string;
  clearIncomingFile?: (id: string) => void;
  setSystemBarsColor?: (hex: string, lightIcons: boolean) => void;
  beginWriteUri?: (uriString: string) => string;
  appendWriteUriChunk?: (token: string, base64Chunk: string) => boolean;
  commitWriteUri?: (token: string) => boolean;
  cancelWriteUri?: (token: string) => void;
  beginTempSaveFile?: () => string;
  appendTempSaveChunk?: (tempId: string, base64Chunk: string) => boolean;
  launchCreateDocument?: (fileName: string, mimeType: string, tempId: string) => boolean;
  getNativeAppVersion?: () => string;
  canInstallUnknownPackages?: () => boolean;
  openInstallPermissionSettings?: () => void;
  hasDownloadedUpdate?: () => boolean;
  clearDownloadedUpdate?: () => void;
  cancelInAppUpdate?: () => void;
  startInAppUpdate?: (url: string) => boolean;
  installDownloadedUpdate?: () => boolean;
}

export interface NativeUpdateProgressPayload {
  state:
    | 'downloading'
    | 'verifying'
    | 'ready'
    | 'permission_required'
    | 'installing'
    | 'cancelled'
    | 'error';
  percent: number;
  downloadedBytes: number;
  totalBytes: number;
  needsPermission?: boolean;
  message?: string;
}

declare global {
  interface Window {
    EndofficeNative?: EndofficeNativeBridge;
    Capacitor?: {
      isNativePlatform?: () => boolean;
      getPlatform?: () => string;
    };
    __onEndofficeAuthCallback?: (rawUrl: string) => void;
    __onEndofficeIncomingFile?: () => void;
    __onEndofficeBackPressed?: () => boolean;
    __onEndofficeUpdateProgress?: (payload: NativeUpdateProgressPayload) => void;
  }
}

export function isNativeAndroidApp(): boolean {
  if (typeof window === 'undefined') return false;
  if (window.EndofficeNative) return true;
  if (window.Capacitor?.isNativePlatform?.()) return true;
  const ua = navigator.userAgent || '';
  return /Android/i.test(ua) && /; wv\)/i.test(ua);
}

export function syncNativeSystemBars(theme: 'light' | 'dark'): void {
  const color = theme === 'dark' ? '#141518' : '#f8fafc';
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', color);
  try {
    window.EndofficeNative?.setSystemBarsColor?.(color, theme === 'light');
  } catch {
    // Ignore when not running inside Android wrapper
  }
}

function createAuthNonce(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export function openExternalLink(url: string): void {
  if (window.EndofficeNative?.openExternalUrl) {
    window.EndofficeNative.openExternalUrl(url);
    return;
  }
  window.open(url, '_blank', 'noopener,noreferrer');
}

let lastConsumedAuthState = '';

export function getAuthErrorMessage(err: unknown): string {
  const code =
    err && typeof err === 'object' && 'code' in err
      ? String((err as { code?: unknown }).code ?? '')
      : '';
  const host = typeof window !== 'undefined' && window.location.hostname
    ? window.location.hostname
    : 'numan067.github.io';
  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
    return 'Google giriş penceresi kapatıldı. Tekrar dokunabilirsiniz.';
  }
  if (code === 'auth/popup-blocked') {
    return 'Açılır pencere engellendi. Yönlendirme ile devam ediliyor...';
  }
  if (code === 'auth/network-request-failed') {
    return 'İnternet bağlantısı yok. Bağlantınızı kontrol edin.';
  }
  if (code === 'auth/unauthorized-domain') {
    return `Firebase endofficetr → Authentication → Settings → Authorized domains listesine ${host} ekleyin (ücretsiz).`;
  }
  if (code === 'auth/configuration-not-found') {
    return 'Firebase endofficetr projesinde Authentication → Sign-in method → Google henüz açılmamış.';
  }
  if (code === 'auth/operation-not-supported-in-this-environment' || code === 'auth/web-storage-unsupported') {
    return 'Bu tarayıcı ayarı giriş penceresini engelliyor. Lütfen Chrome/Brave ile tekrar deneyin.';
  }
  if (code === 'auth/invalid-credential' || code === 'auth/missing-or-invalid-nonce') {
    return 'Google oturum anahtarı doğrulanamadı. Lütfen tekrar giriş yapın.';
  }
  if (code === 'auth/account-exists-with-different-credential') {
    return 'Bu e-posta adresi farklı bir giriş yöntemiyle kayıtlı.';
  }
  return err instanceof Error && err.message
    ? err.message
    : 'Google girişi tamamlanamadı. Lütfen tekrar deneyin.';
}

/**
 * Initiates Google sign-in properly for BOTH browsers/PWAs AND Capacitor Android APK.
 */
export async function startGoogleSignIn(): Promise<{
  user: User | null;
  handedOffToBrowser: boolean;
}> {
  if (isNativeAndroidApp()) {
    const state = createAuthNonce();
    lastConsumedAuthState = '';
    try {
      localStorage.setItem(AUTH_STATE_KEY, state);
    } catch {
      // Ignore storage failures
    }
    const handoffUrl = `${LIVE_WEB_URL}/?app_login=1&state=${encodeURIComponent(state)}`;
    openExternalLink(handoffUrl);
    return { user: null, handedOffToBrowser: true };
  }

  try {
    const cred = await signInWithPopup(auth, googleProvider);
    return { user: cred.user, handedOffToBrowser: false };
  } catch (err) {
    const code =
      err && typeof err === 'object' && 'code' in err
        ? String((err as { code?: unknown }).code ?? '')
        : '';
    if (
      code === 'auth/popup-blocked' ||
      code === 'auth/operation-not-supported-in-this-environment'
    ) {
      await signInWithRedirect(auth, googleProvider);
      return { user: null, handedOffToBrowser: true };
    }
    throw err;
  }
}

export async function consumeWebRedirectSignIn(): Promise<User | null> {
  try {
    const result = await getRedirectResult(auth);
    return result?.user ?? null;
  } catch {
    return null;
  }
}

/**
 * Consumes a deep-link auth callback (`endoffice://auth?state=...#id_token=...&access_token=...`)
 * inside the Android APK, validates the CSRF state nonce, and completes Firebase Auth.
 */
export async function handleNativeAuthCallback(rawUrl: string): Promise<User | null> {
  if (!rawUrl || !rawUrl.startsWith('endoffice://auth')) return null;

  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return null;
  }

  const incomingState = parsed.searchParams.get('state') || '';
  if (incomingState && incomingState === lastConsumedAuthState) {
    return auth.currentUser;
  }

  let expectedState = '';
  try {
    expectedState = localStorage.getItem(AUTH_STATE_KEY) || '';
  } catch {
    // Ignore storage issues
  }

  if (!expectedState || incomingState !== expectedState) {
    if (auth.currentUser) return auth.currentUser;
    throw new Error('Oturum doğrulama kodu eşleşmedi. Lütfen tekrar giriş yapın.');
  }

  try {
    localStorage.removeItem(AUTH_STATE_KEY);
  } catch {
    // Ignore storage issues
  }
  lastConsumedAuthState = incomingState;

  const hashParams = new URLSearchParams(parsed.hash.replace(/^#/, ''));
  const idToken = hashParams.get('id_token') || parsed.searchParams.get('id_token') || '';
  const accessToken =
    hashParams.get('access_token') || parsed.searchParams.get('access_token') || '';

  if (!idToken && !accessToken) {
    throw new Error('Google oturum bilgisi alınamadı.');
  }

  const credential = GoogleAuthProvider.credential(
    idToken || undefined,
    accessToken || undefined,
  );
  const result = await signInWithCredential(auth, credential);
  return result.user;
}

/**
 * Checks whether the current browser page was opened as an Android APK Google Sign-In handoff.
 * Also preserves `state` in sessionStorage so `signInWithRedirect` works seamlessly on Brave/Chrome.
 */
export function getWebHandoffState(): string | null {
  if (typeof window === 'undefined') return null;
  if (isNativeAndroidApp()) return null;
  const params = new URLSearchParams(window.location.search);
  const isLogin = params.get('app_login') === '1';
  const urlState = params.get('state') || '';
  if (isLogin && /^[a-f0-9]{16,64}$/i.test(urlState)) {
    try {
      sessionStorage.setItem(HANDOFF_STATE_KEY, urlState);
    } catch {
      // Ignore storage failures
    }
    return urlState;
  }
  try {
    const saved = sessionStorage.getItem(HANDOFF_STATE_KEY) || '';
    if (/^[a-f0-9]{16,64}$/i.test(saved)) return saved;
  } catch {
    // Ignore storage failures
  }
  return null;
}

export function clearWebHandoffState(): void {
  try {
    sessionStorage.removeItem(HANDOFF_STATE_KEY);
  } catch {
    // Ignore storage failures
  }
}

export function buildDeepLinkFromTokens(
  state: string,
  idToken?: string | null,
  accessToken?: string | null,
): string {
  const hash = new URLSearchParams();
  if (idToken) hash.set('id_token', idToken);
  if (accessToken) hash.set('access_token', accessToken);
  return `endoffice://auth?state=${encodeURIComponent(state)}#${hash.toString()}`;
}

export async function runWebHandoffSignIn(state: string): Promise<string | null> {
  try {
    const result = await signInWithPopup(auth, googleProvider);
    const oauthCred = GoogleAuthProvider.credentialFromResult(result);
    const idToken = oauthCred?.idToken || '';
    const accessToken = oauthCred?.accessToken || '';
    if (!idToken && !accessToken) {
      throw new Error('Google belirteci alınamadı. Lütfen tekrar deneyin.');
    }
    clearWebHandoffState();
    return buildDeepLinkFromTokens(state, idToken, accessToken);
  } catch (err) {
    const code =
      err && typeof err === 'object' && 'code' in err
        ? String((err as { code?: unknown }).code ?? '')
        : '';
    if (
      code === 'auth/popup-blocked' ||
      code === 'auth/operation-not-supported-in-this-environment'
    ) {
      try {
        sessionStorage.setItem(HANDOFF_STATE_KEY, state);
      } catch {
        // Ignore storage failures
      }
      await signInWithRedirect(auth, googleProvider);
      return null;
    }
    throw err;
  }
}

export async function completeWebHandoffRedirect(state: string): Promise<string | null> {
  const result = await getRedirectResult(auth);
  if (!result) return null;
  const oauthCred = GoogleAuthProvider.credentialFromResult(result);
  const idToken = oauthCred?.idToken || '';
  const accessToken = oauthCred?.accessToken || '';
  if (!idToken && !accessToken) return null;
  clearWebHandoffState();
  return buildDeepLinkFromTokens(state, idToken, accessToken);
}

interface IncomingNativeFileMeta {
  id: string;
  name: string;
  mime: string;
  size: number;
  sourceUri?: string;
  canWrite?: boolean;
}

export interface IncomingNativeFileResult {
  file: File;
  sourceUri?: string;
  canWriteOriginal: boolean;
}

/**
 * Reads a file passed via Android "Şununla aç" (ACTION_VIEW) or "Paylaş" (ACTION_SEND)
 * in safe 256 KB Base64 chunks so large PDFs/Presentations never crash the WebView.
 */
export async function consumePendingNativeFile(): Promise<IncomingNativeFileResult | null> {
  const bridge = window.EndofficeNative;
  if (!bridge?.consumePendingIncomingFile || !bridge.readIncomingFileChunk) {
    return null;
  }

  let raw = '';
  try {
    raw = bridge.consumePendingIncomingFile() || '';
  } catch {
    return null;
  }
  if (!raw) return null;

  let meta: IncomingNativeFileMeta;
  try {
    meta = JSON.parse(raw) as IncomingNativeFileMeta;
  } catch {
    return null;
  }

  if (!meta?.id || !Number.isFinite(meta.size) || meta.size <= 0) {
    bridge.clearIncomingFile?.(meta?.id || '');
    return null;
  }

  const chunkSize = 256 * 1024;
  const parts: BlobPart[] = [];

  try {
    for (let offset = 0; offset < meta.size; offset += chunkSize) {
      const length = Math.min(chunkSize, meta.size - offset);
      const b64 = bridge.readIncomingFileChunk(meta.id, offset, length);
      if (!b64) break;
      const bin = atob(b64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i += 1) {
        bytes[i] = bin.charCodeAt(i);
      }
      parts.push(bytes);
    }
  } finally {
    try {
      bridge.clearIncomingFile?.(meta.id);
    } catch {
      // Ignore cleanup failures
    }
  }

  if (parts.length === 0) return null;
  const safeName = meta.name?.trim() || 'Acilan_Dosya';
  return {
    file: new File(parts, safeName, { type: meta.mime || 'application/octet-stream' }),
    sourceUri: meta.sourceUri && meta.sourceUri.trim() ? meta.sourceUri.trim() : undefined,
    canWriteOriginal: Boolean(meta.canWrite),
  };
}

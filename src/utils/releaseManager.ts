import { doc, onSnapshot, serverTimestamp, setDoc } from 'firebase/firestore';
import { OperationType, db, handleFirestoreError, isFirestoreOfflineError } from '../firebase';

export const ADMIN_EMAIL = 'numan067@gmail.com';
export const GITHUB_VERSION_URL = 'https://numan067.github.io/Endoffice/version.json';
export const DEFAULT_APK_URL =
  'https://github.com/numan067/Endoffice/releases/latest/download/ENDoffice.apk';

export const BUILT_IN_VERSION = (import.meta.env.VITE_APP_VERSION || '1.0.0').trim();
export const BUILT_IN_BUILD_NUMBER = Number(import.meta.env.VITE_APP_BUILD_NUMBER || '0') || 0;

const VERSION_STORAGE_KEY = 'endoffice_installed_version_v1';
const RELEASE_DOC_PATH = 'app_config/release';

export interface AppReleaseInfo {
  version: string;
  buildNumber?: number;
  releaseNotes: string;
  forceUpdate: boolean;
  apkUrl?: string;
  publishedAtIso?: string;
  source?: 'github' | 'firebase';
}

interface NativeVersionInfo {
  versionName?: string;
  versionCode?: number;
  packageName?: string;
}

function readNativeVersionInfo(): NativeVersionInfo | null {
  if (typeof window === 'undefined') return null;
  const raw = window.EndofficeNative?.getNativeAppVersion?.();
  if (!raw) return null;
  try {
    return JSON.parse(raw) as NativeVersionInfo;
  } catch {
    return null;
  }
}

export function hasNativeInAppUpdater(): boolean {
  if (typeof window === 'undefined') return false;
  const bridge = window.EndofficeNative;
  return Boolean(bridge?.startInAppUpdate && bridge?.installDownloadedUpdate);
}

export function getInstalledBuildNumber(): number {
  const nativeInfo = readNativeVersionInfo();
  if (nativeInfo && typeof nativeInfo.versionCode === 'number' && nativeInfo.versionCode > 0) {
    return nativeInfo.versionCode;
  }
  return BUILT_IN_BUILD_NUMBER;
}

export function getInstalledVersion(): string {
  const nativeInfo = readNativeVersionInfo();
  if (nativeInfo?.versionName && /^\d+\.\d+\.\d+$/.test(nativeInfo.versionName)) {
    return nativeInfo.versionName;
  }
  try {
    const saved = localStorage.getItem(VERSION_STORAGE_KEY);
    if (saved && /^\d+\.\d+\.\d+$/.test(saved)) {
      return compareSemver(BUILT_IN_VERSION, saved) >= 0 ? BUILT_IN_VERSION : saved;
    }
  } catch {
    // Ignore storage errors
  }
  return BUILT_IN_VERSION;
}

export function setInstalledVersion(version: string): void {
  try {
    if (/^\d+\.\d+\.\d+$/.test(version)) {
      localStorage.setItem(VERSION_STORAGE_KEY, version);
    }
  } catch {
    // Ignore storage errors
  }
}

export function compareSemver(a: string, b: string): number {
  const pa = a.split('.').map((n) => parseInt(n, 10) || 0);
  const pb = b.split('.').map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < 3; i += 1) {
    const diff = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (diff !== 0) return diff > 0 ? 1 : -1;
  }
  return 0;
}

export function suggestNextPatchVersion(current: string): string {
  const parts = current.split('.').map((n) => parseInt(n, 10) || 0);
  return `${parts[0] ?? 1}.${parts[1] ?? 0}.${(parts[2] ?? 0) + 1}`;
}

export function isReleaseNewer(
  remote: AppReleaseInfo | null,
  installedVersion = getInstalledVersion(),
  installedBuild = getInstalledBuildNumber(),
): boolean {
  if (!remote) return false;
  if (
    installedBuild > 0 &&
    typeof remote.buildNumber === 'number' &&
    remote.buildNumber > 0
  ) {
    return remote.buildNumber > installedBuild;
  }
  return compareSemver(remote.version, installedVersion) > 0;
}

/**
 * Checks free GitHub Pages `version.json` for a newer ENDoffice release/APK.
 * Zero Google Cloud billing, zero API rate limits, zero login required.
 */
export async function checkGitHubRelease(): Promise<AppReleaseInfo | null> {
  try {
    const res = await fetch(`${GITHUB_VERSION_URL}?t=${Date.now()}`, {
      cache: 'no-store',
    });
    if (!res.ok) return null;
    const data = (await res.json()) as Partial<{
      version: string;
      buildNumber: number;
      versionCode: number;
      releaseNotes: string;
      forceUpdate: boolean;
      apkUrl: string;
      publishedAt: string;
    }>;
    if (typeof data.version !== 'string' || !/^\d+\.\d+\.\d+$/.test(data.version)) {
      return null;
    }
    const buildNumber =
      typeof data.buildNumber === 'number'
        ? data.buildNumber
        : typeof data.versionCode === 'number'
          ? data.versionCode
          : undefined;
    return {
      version: data.version,
      buildNumber,
      releaseNotes:
        typeof data.releaseNotes === 'string' && data.releaseNotes.trim()
          ? data.releaseNotes.trim()
          : 'Yeni ENDoffice güncellemesi hazır. Eski uygulamayı silmeden doğrudan üzerine güncelleyebilirsiniz.',
      forceUpdate: Boolean(data.forceUpdate),
      apkUrl:
        typeof data.apkUrl === 'string' && data.apkUrl.startsWith('https://')
          ? data.apkUrl
          : DEFAULT_APK_URL,
      publishedAtIso: typeof data.publishedAt === 'string' ? data.publishedAt : undefined,
      source: 'github',
    };
  } catch {
    return null;
  }
}

export function subscribeToRelease(
  onRelease: (release: AppReleaseInfo | null) => void,
): () => void {
  const ref = doc(db, 'app_config', 'release');
  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) {
        onRelease(null);
        return;
      }
      const data = snap.data();
      if (typeof data.version !== 'string') {
        onRelease(null);
        return;
      }
      const ts = data.publishedAt as { toDate?: () => Date } | undefined;
      onRelease({
        version: data.version,
        releaseNotes: typeof data.releaseNotes === 'string' ? data.releaseNotes : '',
        forceUpdate: Boolean(data.forceUpdate),
        apkUrl:
          typeof data.apkUrl === 'string' && data.apkUrl.trim()
            ? data.apkUrl.trim()
            : DEFAULT_APK_URL,
        publishedAtIso: ts?.toDate ? ts.toDate().toISOString() : undefined,
        source: 'firebase',
      });
    },
    (error) => {
      if (isFirestoreOfflineError(error)) return;
      handleFirestoreError(error, OperationType.GET, RELEASE_DOC_PATH);
    },
  );
}

export async function publishRelease(input: {
  version: string;
  releaseNotes: string;
  forceUpdate: boolean;
  apkUrl?: string;
}): Promise<void> {
  const version = input.version.trim();
  if (!/^\d+\.\d+\.\d+$/.test(version)) {
    throw new Error('Sürüm biçimi 1.0.1 gibi olmalıdır.');
  }
  const releaseNotes = input.releaseNotes.trim().slice(0, 1000);
  const apkUrl = (input.apkUrl ?? '').trim().slice(0, 500);
  if (apkUrl && !apkUrl.startsWith('https://')) {
    throw new Error('APK indirme bağlantısı https:// ile başlamalıdır.');
  }

  const ref = doc(db, 'app_config', 'release');
  const payload: Record<string, unknown> = {
    version,
    releaseNotes,
    forceUpdate: Boolean(input.forceUpdate),
    publishedAt: serverTimestamp(),
    apkUrl: apkUrl || '',
  };

  try {
    await setDoc(ref, payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, RELEASE_DOC_PATH);
  }
}

export async function applyInAppUpdate(
  targetVersion: string | null,
  updateServiceWorker?: (reloadPage?: boolean) => Promise<void>,
): Promise<void> {
  if (targetVersion) {
    setInstalledVersion(targetVersion);
  }

  if (typeof caches !== 'undefined') {
    try {
      const keys = await caches.keys();
      await Promise.all(keys.map((k) => caches.delete(k)));
    } catch {
      // Ignore cache API failures
    }
  }

  if (updateServiceWorker) {
    try {
      await updateServiceWorker(true);
      return;
    } catch {
      // Fall through to hard reload
    }
  }

  window.location.reload();
}

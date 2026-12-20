import { doc, onSnapshot, serverTimestamp, setDoc } from 'firebase/firestore';
import { OperationType, db, handleFirestoreError } from '../firebase';

export const ADMIN_EMAIL = 'numan067@gmail.com';
export const DEFAULT_APP_VERSION = '1.0.0';
const VERSION_STORAGE_KEY = 'endoffice_installed_version_v1';
const RELEASE_DOC_PATH = 'app_config/release';

export interface AppReleaseInfo {
  version: string;
  releaseNotes: string;
  forceUpdate: boolean;
  apkUrl?: string;
  publishedAtIso?: string;
}

export function getInstalledVersion(): string {
  try {
    const saved = localStorage.getItem(VERSION_STORAGE_KEY);
    if (saved && /^\d+\.\d+\.\d+$/.test(saved)) return saved;
  } catch {
    // Ignore storage errors
  }
  return DEFAULT_APP_VERSION;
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
        apkUrl: typeof data.apkUrl === 'string' && data.apkUrl.trim() ? data.apkUrl.trim() : undefined,
        publishedAtIso: ts?.toDate ? ts.toDate().toISOString() : undefined,
      });
    },
    (error) => {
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
  };
  if (apkUrl) {
    payload.apkUrl = apkUrl;
  } else {
    payload.apkUrl = '';
  }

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

  // Clear cached app shell/assets safely without touching localStorage or IndexedDB user files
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

import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import {
  AppReleaseInfo,
  DEFAULT_APK_URL,
  hasNativeInAppUpdater,
} from '../utils/releaseManager';
import {
  NativeUpdateProgressPayload,
  isNativeAndroidApp,
  openExternalLink,
} from '../utils/nativeAuth';
import { formatBytes } from '../utils/officeFormats';

interface UpdateBannerProps {
  release: AppReleaseInfo | null;
  swUpdateAvailable: boolean;
  onUpdateNow: () => Promise<void>;
  onDismiss: () => void;
}

type UpdatePhase =
  | 'idle'
  | 'downloading'
  | 'verifying'
  | 'ready'
  | 'permission_required'
  | 'installing'
  | 'error';

export const UpdateBanner: React.FC<UpdateBannerProps> = ({
  release,
  swUpdateAvailable,
  onUpdateNow,
  onDismiss,
}) => {
  const isAndroidApk = isNativeAndroidApp();
  const canUseNativeUpdater = isAndroidApk && hasNativeInAppUpdater();
  const downloadUrl = release?.apkUrl || DEFAULT_APK_URL;

  const [phase, setPhase] = useState<UpdatePhase>('idle');
  const [percent, setPercent] = useState(0);
  const [downloadedBytes, setDownloadedBytes] = useState(0);
  const [totalBytes, setTotalBytes] = useState(-1);
  const [statusMessage, setStatusMessage] = useState('');
  const [needsPermission, setNeedsPermission] = useState(false);
  const webTimerRef = useRef<number | null>(null);
  const webCancelledRef = useRef(false);

  useEffect(() => {
    if (!canUseNativeUpdater) return;

    if (window.EndofficeNative?.hasDownloadedUpdate?.()) {
      const needsPerm = !(window.EndofficeNative.canInstallUnknownPackages?.() ?? true);
      setNeedsPermission(needsPerm);
      setPercent(100);
      setPhase(needsPerm ? 'permission_required' : 'ready');
      setStatusMessage(
        needsPerm
          ? 'Güncelleme indirildi. Kurulum için bir kez izin verip güncelleyebilirsiniz.'
          : 'Güncelleme indirildi ve doğrulandı. Kuruluma hazır.',
      );
    }

    const handleProgress = (payload: NativeUpdateProgressPayload) => {
      if (!payload) return;
      if (typeof payload.percent === 'number' && Number.isFinite(payload.percent)) {
        setPercent(Math.max(0, Math.min(100, Math.round(payload.percent))));
      }
      if (typeof payload.downloadedBytes === 'number') {
        setDownloadedBytes(Math.max(0, payload.downloadedBytes));
      }
      if (typeof payload.totalBytes === 'number') {
        setTotalBytes(payload.totalBytes);
      }
      if (typeof payload.needsPermission === 'boolean') {
        setNeedsPermission(payload.needsPermission);
      }
      if (payload.message) {
        setStatusMessage(payload.message);
      }

      switch (payload.state) {
        case 'downloading':
          setPhase('downloading');
          break;
        case 'verifying':
          setPhase('verifying');
          break;
        case 'ready':
          setPhase(payload.needsPermission ? 'permission_required' : 'ready');
          break;
        case 'permission_required':
          setNeedsPermission(true);
          setPhase('permission_required');
          break;
        case 'installing':
          setPhase('installing');
          break;
        case 'cancelled':
          setPhase('idle');
          setPercent(0);
          setDownloadedBytes(0);
          setTotalBytes(-1);
          break;
        case 'error':
          setPhase('error');
          break;
      }
    };

    window.__onEndofficeUpdateProgress = handleProgress;
    return () => {
      delete window.__onEndofficeUpdateProgress;
    };
  }, [canUseNativeUpdater]);

  useEffect(() => {
    return () => {
      if (webTimerRef.current) {
        window.clearInterval(webTimerRef.current);
        webTimerRef.current = null;
      }
    };
  }, []);

  const isForced = Boolean(release?.forceUpdate);
  const title = release
    ? `Yeni güncelleme geldi: v${release.version}`
    : 'Yeni uygulama sürümü hazır';
  const notes =
    release?.releaseNotes ||
    'Performans iyileştirmeleri ve yeni özellikler için şimdi güncelleyin. Eski uygulamayı silmeden doğrudan üzerine kurulur, dosyalarınız korunur.';

  const startWebInAppDownload = async () => {
    webCancelledRef.current = false;
    setPhase('downloading');
    setPercent(5);
    setDownloadedBytes(0);
    setTotalBytes(-1);
    setStatusMessage('Güncelleme paketi hazırlanıyor...');

    let currentPct = 5;
    if (webTimerRef.current) window.clearInterval(webTimerRef.current);
    webTimerRef.current = window.setInterval(() => {
      currentPct = Math.min(90, currentPct + 7);
      setPercent(currentPct);
    }, 140);

    try {
      const targetUrl = `${window.location.pathname || './'}?v=${encodeURIComponent(release?.version || String(Date.now()))}`;
      const res = await fetch(targetUrl, { cache: 'no-store' });
      if (res.ok && res.body) {
        const reader = res.body.getReader();
        let received = 0;
        const total = Number(res.headers.get('content-length') || '0') || -1;
        if (total > 0) setTotalBytes(total);
        while (true) {
          if (webCancelledRef.current) {
            await reader.cancel();
            return;
          }
          const { done, value } = await reader.read();
          if (done) break;
          if (value) {
            received += value.byteLength;
            setDownloadedBytes(received);
          }
        }
      }
      if (typeof caches !== 'undefined') {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k)));
      }
    } catch {
      // Offline/SW update may still proceed via reload
    } finally {
      if (webTimerRef.current) {
        window.clearInterval(webTimerRef.current);
        webTimerRef.current = null;
      }
    }

    if (webCancelledRef.current) return;
    setPercent(100);
    setPhase('ready');
    setStatusMessage('Güncelleme indirildi. Uygulamayı yenilemek için Güncelle’ye dokunun.');
  };

  const handleStartDownload = async () => {
    if (canUseNativeUpdater) {
      setPhase('downloading');
      setPercent(0);
      setDownloadedBytes(0);
      setTotalBytes(-1);
      setStatusMessage('Uygulama içinde indiriliyor...');
      const started = window.EndofficeNative?.startInAppUpdate?.(downloadUrl);
      if (!started) {
        setPhase('error');
        setStatusMessage('İndirme başlatılamadı. Lütfen tekrar deneyin.');
      }
      return;
    }

    if (isAndroidApk) {
      // Legacy pre-Build-7 APK fallback: one-time upgrade unlocks native in-app updates forever
      openExternalLink(downloadUrl);
      return;
    }

    await startWebInAppDownload();
  };

  const handleInstallReady = async () => {
    if (canUseNativeUpdater) {
      if (needsPermission || !(window.EndofficeNative?.canInstallUnknownPackages?.() ?? true)) {
        window.EndofficeNative?.openInstallPermissionSettings?.();
        return;
      }
      window.EndofficeNative?.installDownloadedUpdate?.();
      return;
    }

    setPhase('installing');
    setStatusMessage('Yeni sürüm kuruluyor...');
    await onUpdateNow();
  };

  const handleCancelDownload = () => {
    if (canUseNativeUpdater) {
      window.EndofficeNative?.cancelInAppUpdate?.();
    } else {
      webCancelledRef.current = true;
      if (webTimerRef.current) {
        window.clearInterval(webTimerRef.current);
        webTimerRef.current = null;
      }
    }
    setPhase('idle');
    setPercent(0);
    setDownloadedBytes(0);
    setTotalBytes(-1);
    setStatusMessage('');
  };

  const isBusy = phase === 'downloading' || phase === 'verifying' || phase === 'installing';
  const showProgressBar =
    phase === 'downloading' ||
    phase === 'verifying' ||
    phase === 'ready' ||
    phase === 'permission_required' ||
    phase === 'installing';

  const subtitle =
    phase === 'downloading'
      ? 'Uygulama içinden indiriliyor...'
      : phase === 'verifying'
        ? 'Paket doğrulanıyor...'
        : phase === 'ready' || phase === 'permission_required'
          ? 'Kuruluma hazır'
          : phase === 'installing'
            ? 'Güncelleme uygulanıyor...'
            : isAndroidApk && !canUseNativeUpdater
              ? 'Son tek seferlik kurulum'
              : swUpdateAvailable
                ? 'Uygulama içi güncelleme'
                : 'Uygulama içi doğrudan güncelleme';

  const progressText =
    totalBytes > 0
      ? `${formatBytes(downloadedBytes)} / ${formatBytes(totalBytes)}`
      : downloadedBytes > 0
        ? formatBytes(downloadedBytes)
        : '';

  return (
    <div
      role="alertdialog"
      aria-modal={isForced ? 'true' : 'false'}
      aria-label="Uygulama güncellemesi"
      className={
        isForced
          ? 'no-print fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-xs'
          : 'no-print fixed bottom-safe-offset md:bottom-5 left-4 right-4 sm:left-auto sm:right-5 sm:w-[400px] z-50'
      }
    >
      <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#1e2024] p-5 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src="./pwa-192x192.png"
              alt="ENDoffice"
              className="h-10 w-10 rounded-lg border border-slate-200 dark:border-white/10 bg-white p-0.5 shrink-0"
            />
            <div className="min-w-0">
              <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white truncate">
                {title}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                {subtitle}
              </p>
            </div>
          </div>

          {!isForced && !isBusy && (
            <button
              type="button"
              onClick={onDismiss}
              aria-label="Daha sonra"
              className="rounded-md p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer shrink-0"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        <p className="mt-3 whitespace-pre-line text-xs leading-relaxed text-slate-700 dark:text-slate-300">
          {phase === 'idle' && isAndroidApk && !canUseNativeUpdater
            ? 'Bu sürüm uygulama içi indirici öncesi kurulumdur. Bu güncellemeyi bir kez kurduğunuzda sonraki tüm güncellemeler doğrudan uygulama içinde yüzde göstergesiyle indirilir ve kurulur.'
            : notes}
        </p>

        {/* Live in-app download progress */}
        {showProgressBar && (
          <div className="mt-4 rounded-xl bg-slate-100 dark:bg-[#141518] p-3.5 border border-slate-200/70 dark:border-white/[0.06]">
            <div className="flex items-center justify-between gap-2 mb-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 truncate">
                {phase === 'ready' ? (
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
                ) : phase === 'permission_required' ? (
                  <ShieldCheck className="h-3.5 w-3.5 text-amber-500 shrink-0" />
                ) : (
                  <RefreshCw className="h-3.5 w-3.5 text-[#2563eb] animate-spin shrink-0" />
                )}
                <span className="truncate">
                  {statusMessage || 'İndiriliyor...'}
                </span>
              </span>
              <span className="font-mono text-sm font-bold tabular-nums text-slate-900 dark:text-white shrink-0">
                %{percent}
              </span>
            </div>

            <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-white/10">
              <div
                className={`h-full rounded-full transition-all duration-150 ${
                  phase === 'ready' || phase === 'installing'
                    ? 'bg-emerald-500'
                    : phase === 'permission_required'
                      ? 'bg-amber-500'
                      : 'bg-[#2563eb]'
                }`}
                style={{ width: `${Math.max(4, percent)}%` }}
              />
            </div>

            {progressText && (
              <p className="mt-1.5 font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400 text-right">
                {progressText}
              </p>
            )}
          </div>
        )}

        {phase === 'error' && (
          <div className="mt-3 flex items-start gap-2 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 px-3 py-2.5 text-xs text-red-700 dark:text-red-300">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{statusMessage || 'Güncelleme indirilemedi. Tekrar deneyin.'}</span>
          </div>
        )}

        <div className="mt-4 flex flex-wrap items-center gap-2">
          {phase === 'downloading' || phase === 'verifying' ? (
            <button
              type="button"
              onClick={handleCancelDownload}
              disabled={phase === 'verifying'}
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-full border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-white/5 px-4 py-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200 disabled:opacity-50 cursor-pointer"
            >
              {phase === 'verifying' ? 'Doğrulanıyor...' : 'İndirmeyi İptal Et'}
            </button>
          ) : phase === 'ready' ? (
            <button
              type="button"
              onClick={() => void handleInstallReady()}
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-full bg-emerald-600 hover:bg-emerald-700 px-4 py-2.5 text-xs font-semibold text-white whitespace-nowrap cursor-pointer"
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              Güncelle ve Kur
            </button>
          ) : phase === 'permission_required' ? (
            <button
              type="button"
              onClick={() => void handleInstallReady()}
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-full bg-amber-600 hover:bg-amber-700 px-4 py-2.5 text-xs font-semibold text-white whitespace-nowrap cursor-pointer"
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              Kurulum İznini Ver
            </button>
          ) : phase === 'installing' ? (
            <button
              type="button"
              disabled
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-full bg-emerald-600/80 px-4 py-2.5 text-xs font-semibold text-white whitespace-nowrap"
            >
              <RefreshCw className="h-3.5 w-3.5 animate-spin" />
              Güncelleniyor...
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void handleStartDownload()}
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-full bg-[#2563eb] hover:bg-[#1d4ed8] px-4 py-2.5 text-xs font-semibold text-white whitespace-nowrap cursor-pointer"
            >
              {phase === 'error' ? (
                <RefreshCw className="h-3.5 w-3.5" />
              ) : isAndroidApk ? (
                <Download className="h-3.5 w-3.5" />
              ) : (
                <Sparkles className="h-3.5 w-3.5" />
              )}
              {phase === 'error'
                ? 'Tekrar Dene'
                : isAndroidApk && !canUseNativeUpdater
                  ? 'Son Sürümü Kur'
                  : 'Güncelle'}
            </button>
          )}

          {!isForced && !isBusy && (
            <button
              type="button"
              onClick={onDismiss}
              className="rounded-full px-3 py-2 text-xs font-medium text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white cursor-pointer"
            >
              Sonra
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

import React, { useState } from 'react';
import { Download, RefreshCw, Sparkles, X } from 'lucide-react';
import { AppReleaseInfo } from '../utils/releaseManager';

interface UpdateBannerProps {
  release: AppReleaseInfo | null;
  swUpdateAvailable: boolean;
  onUpdateNow: () => Promise<void>;
  onDismiss: () => void;
}

export const UpdateBanner: React.FC<UpdateBannerProps> = ({
  release,
  swUpdateAvailable,
  onUpdateNow,
  onDismiss,
}) => {
  const [updating, setUpdating] = useState(false);

  const isForced = Boolean(release?.forceUpdate);
  const title = release
    ? `Yeni güncelleme geldi: v${release.version}`
    : 'Yeni uygulama sürümü hazır';
  const notes =
    release?.releaseNotes ||
    'Performans iyileştirmeleri ve yeni özellikler için şimdi güncelleyin. Kayıtlı dosyalarınız silinmez.';

  const handleConfirm = async () => {
    setUpdating(true);
    await onUpdateNow();
  };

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
          <div className="flex items-center gap-3">
            <img
              src="/pwa-192x192.png"
              alt="ENDoffice"
              className="h-10 w-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white p-0.5 shrink-0"
            />
            <div>
              <h2 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                {title}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {swUpdateAvailable ? 'Yeni paket indirildi, yenilemeye hazır' : 'Uygulama içi güncelleme'}
              </p>
            </div>
          </div>

          {!isForced && (
            <button
              type="button"
              onClick={onDismiss}
              aria-label="Daha sonra"
              className="rounded-md p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        <p className="mt-3 whitespace-pre-line text-xs leading-relaxed text-slate-700 dark:text-slate-300">
          {notes}
        </p>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={updating}
            onClick={() => void handleConfirm()}
            className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-blue-600 to-violet-600 px-4 py-2 text-xs font-semibold text-white hover:opacity-95 disabled:opacity-60 whitespace-nowrap cursor-pointer"
          >
            {updating ? (
              <RefreshCw className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Sparkles className="h-3.5 w-3.5" />
            )}
            {updating ? 'Güncelleniyor...' : 'Şimdi Güncelle'}
          </button>

          {release?.apkUrl && (
            <a
              href={release.apkUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" />
              APK İndir
            </a>
          )}

          {!isForced && (
            <button
              type="button"
              onClick={onDismiss}
              className="rounded-lg px-3 py-2 text-xs font-medium text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-100 cursor-pointer"
            >
              Sonra
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

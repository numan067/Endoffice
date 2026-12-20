import React, { useRef } from 'react';
import { User } from 'firebase/auth';
import {
  Archive,
  ArchiveRestore,
  ChevronRight,
  Cloud,
  CloudUpload,
  Download,
  Layers,
  LogOut,
  Moon,
  RefreshCw,
  Send,
  Sun,
  User as UserIcon,
} from 'lucide-react';
import { formatBytes } from '../utils/officeFormats';
import { ADMIN_EMAIL, getInstalledVersion } from '../utils/releaseManager';
import { APK_DOWNLOAD_URL, isNativeAndroidApp, openExternalLink } from '../utils/nativeAuth';

interface ProfileViewProps {
  user: User | null;
  authReady: boolean;
  syncing: boolean;
  signingIn: boolean;
  theme: 'light' | 'dark';
  fileCount: number;
  cloudStats: { originalBytes: number; compressedBytes: number } | null;
  hasUpdate: boolean;
  latestVersion: string | null;
  onSignIn: () => void;
  onSignOut: () => void;
  onSyncNow: () => void;
  onUploadLocalAll: () => void;
  onToggleTheme: () => void;
  onExportBackup: () => void;
  onImportBackup: (file: File) => void;
  onOpenFormats: () => void;
  onCheckUpdate: () => void;
  onOpenAdminRelease: () => void;
}

export const ProfileView: React.FC<ProfileViewProps> = ({
  user,
  authReady,
  syncing,
  signingIn,
  theme,
  fileCount,
  cloudStats,
  hasUpdate,
  latestVersion,
  onSignIn,
  onSignOut,
  onSyncNow,
  onUploadLocalAll,
  onToggleTheme,
  onExportBackup,
  onImportBackup,
  onOpenFormats,
  onCheckUpdate,
  onOpenAdminRelease,
}) => {
  const backupInputRef = useRef<HTMLInputElement>(null);
  const installedVersion = getInstalledVersion();
  const savedPercent =
    cloudStats && cloudStats.originalBytes > 0
      ? Math.max(
          0,
          Math.round(
            ((cloudStats.originalBytes - cloudStats.compressedBytes) /
              cloudStats.originalBytes) *
              100,
          ),
        )
      : 0;

  return (
    <div className="mx-auto max-w-2xl px-4 pt-5 pb-28 md:pb-12">
      <input
        ref={backupInputRef}
        type="file"
        accept=".endz"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onImportBackup(f);
          e.target.value = '';
        }}
      />

      {/* Profile Header Card */}
      <div className="rounded-2xl bg-white dark:bg-[#1e2024] p-5 border border-slate-200/80 dark:border-white/[0.06]">
        <div className="flex items-center gap-4">
          {user?.photoURL ? (
            <img
              src={user.photoURL}
              alt={user.displayName ?? 'Profil'}
              referrerPolicy="no-referrer"
              className="h-14 w-14 rounded-full object-cover shrink-0"
            />
          ) : (
            <span className="inline-flex h-14 w-14 items-center justify-center rounded-full bg-slate-200 dark:bg-[#2c2f36] text-slate-600 dark:text-slate-300 shrink-0">
              <UserIcon className="h-7 w-7" />
            </span>
          )}

          <div className="min-w-0 flex-1">
            <h1 className="font-display text-lg font-semibold truncate text-slate-900 dark:text-white">
              {user ? user.displayName || 'ENDoffice Kullanıcısı' : 'Oturum açılmadı'}
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
              {user
                ? user.email
                : `${fileCount} yerel dosya · Bulut eşitlemesi için giriş yapın`}
            </p>
          </div>
        </div>

        {!user && (
          <button
            type="button"
            disabled={!authReady || signingIn}
            onClick={onSignIn}
            className="mt-4 flex min-h-[46px] w-full items-center justify-center gap-2.5 rounded-full bg-[#2563eb] px-5 text-sm font-semibold text-white hover:bg-[#1d4ed8] active:scale-[0.99] disabled:opacity-60 transition cursor-pointer"
          >
            <svg className="h-4 w-4 shrink-0 rounded-full bg-white p-0.5" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#4285F4"
                d="M23.49 12.27c0-.85-.08-1.68-.22-2.48H12v4.69h6.44a5.5 5.5 0 0 1-2.39 3.61v3h3.87c2.26-2.08 3.57-5.15 3.57-8.82z"
              />
              <path
                fill="#34A853"
                d="M12 24c3.24 0 5.95-1.07 7.93-2.91l-3.87-3c-1.07.72-2.45 1.15-4.06 1.15-3.13 0-5.78-2.11-6.73-4.96H1.28v3.11A12 12 0 0 0 12 24z"
              />
              <path
                fill="#FBBC05"
                d="M5.27 14.28A7.2 7.2 0 0 1 4.89 12c0-.79.14-1.56.38-2.28V6.61H1.28A12 12 0 0 0 0 12c0 1.94.46 3.77 1.28 5.39l3.99-3.11z"
              />
              <path
                fill="#EA4335"
                d="M12 4.75c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.28 6.61l3.99 3.11c.95-2.85 3.6-4.97 6.73-4.97z"
              />
            </svg>
            {signingIn ? 'Giriş başlatılıyor...' : 'Google ile Oturum Aç'}
          </button>
        )}
      </div>

      {/* ENDoffice Cloud Card */}
      {user && (
        <div className="mt-4 rounded-2xl bg-gradient-to-r from-[#233044] to-[#1e2636] p-5 text-white">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-sky-500/20 text-sky-400 shrink-0">
                <Cloud className="h-5 w-5" />
              </span>
              <div className="min-w-0">
                <p className="font-display text-sm font-semibold truncate">ENDoffice Cloud</p>
                <p className="font-mono text-xs tabular-nums text-slate-300 truncate">
                  {cloudStats && cloudStats.originalBytes > 0
                    ? `${formatBytes(cloudStats.originalBytes)} → ${formatBytes(cloudStats.compressedBytes)} (%${savedPercent} tasarruf)`
                    : 'Sıkıştırılmış bulut senkronizasyonu aktif'}
                </p>
              </div>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-2.5">
            <button
              type="button"
              disabled={syncing}
              onClick={onSyncNow}
              className="flex min-h-[42px] items-center justify-center gap-2 rounded-full bg-[#2563eb] px-3 text-xs font-semibold text-white hover:bg-[#1d4ed8] disabled:opacity-60 cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} />
              Buluttan Yenile
            </button>
            <button
              type="button"
              disabled={syncing}
              onClick={onUploadLocalAll}
              className="flex min-h-[42px] items-center justify-center gap-2 rounded-full bg-white/10 px-3 text-xs font-semibold text-white hover:bg-white/15 disabled:opacity-60 cursor-pointer"
            >
              <CloudUpload className="h-3.5 w-3.5" />
              Tümünü Yükle
            </button>
          </div>
        </div>
      )}

      {/* Actions & Settings List */}
      <div className="mt-5">
        <p className="px-1 mb-2 text-xs font-medium text-slate-500 dark:text-slate-400">
          Görünüm ve Araçlar
        </p>
        <div className="rounded-2xl bg-white dark:bg-[#1e2024] border border-slate-200/80 dark:border-white/[0.06] divide-y divide-slate-200/70 dark:divide-white/[0.06] overflow-hidden">
          <button
            type="button"
            onClick={onToggleTheme}
            className="flex min-h-[56px] w-full items-center gap-3.5 px-4 text-left active:bg-slate-100 dark:active:bg-white/[0.04] cursor-pointer"
          >
            {theme === 'dark' ? (
              <Moon className="h-5 w-5 text-indigo-400 shrink-0" />
            ) : (
              <Sun className="h-5 w-5 text-amber-500 shrink-0" />
            )}
            <span className="flex-1 text-sm font-medium text-slate-900 dark:text-slate-100">
              Uygulama Teması
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {theme === 'dark' ? 'Koyu' : 'Açık'}
            </span>
            <ChevronRight className="h-4 w-4 text-slate-400" />
          </button>

          <button
            type="button"
            onClick={onExportBackup}
            className="flex min-h-[56px] w-full items-center gap-3.5 px-4 text-left active:bg-slate-100 dark:active:bg-white/[0.04] cursor-pointer"
          >
            <Archive className="h-5 w-5 text-sky-500 shrink-0" />
            <span className="flex-1 text-sm font-medium text-slate-900 dark:text-slate-100">
              Sıkıştırılmış Yedek İndir (.endz)
            </span>
            <ChevronRight className="h-4 w-4 text-slate-400" />
          </button>

          <button
            type="button"
            onClick={() => backupInputRef.current?.click()}
            className="flex min-h-[56px] w-full items-center gap-3.5 px-4 text-left active:bg-slate-100 dark:active:bg-white/[0.04] cursor-pointer"
          >
            <ArchiveRestore className="h-5 w-5 text-emerald-500 shrink-0" />
            <span className="flex-1 text-sm font-medium text-slate-900 dark:text-slate-100">
              Yedekten Geri Yükle (.endz)
            </span>
            <ChevronRight className="h-4 w-4 text-slate-400" />
          </button>

          <button
            type="button"
            onClick={onOpenFormats}
            className="flex min-h-[56px] w-full items-center gap-3.5 px-4 text-left active:bg-slate-100 dark:active:bg-white/[0.04] cursor-pointer"
          >
            <Layers className="h-5 w-5 text-teal-500 shrink-0" />
            <span className="flex-1 text-sm font-medium text-slate-900 dark:text-slate-100">
              Desteklenen Office Formatları
            </span>
            <ChevronRight className="h-4 w-4 text-slate-400" />
          </button>
        </div>
      </div>

      {/* App & Updates */}
      <div className="mt-5">
        <p className="px-1 mb-2 text-xs font-medium text-slate-500 dark:text-slate-400">
          Uygulama ve Güncellemeler
        </p>
        <div className="rounded-2xl bg-white dark:bg-[#1e2024] border border-slate-200/80 dark:border-white/[0.06] divide-y divide-slate-200/70 dark:divide-white/[0.06] overflow-hidden">
          <button
            type="button"
            onClick={onCheckUpdate}
            className="flex min-h-[56px] w-full items-center gap-3.5 px-4 text-left active:bg-slate-100 dark:active:bg-white/[0.04] cursor-pointer"
          >
            <RefreshCw className="h-5 w-5 text-[#f25c43] shrink-0" />
            <span className="flex-1 text-sm font-medium text-slate-900 dark:text-slate-100">
              Güncellemeleri Kontrol Et
            </span>
            <span className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
              {hasUpdate && latestVersion ? `v${latestVersion} hazır` : `v${installedVersion}`}
            </span>
            <ChevronRight className="h-4 w-4 text-slate-400" />
          </button>

          {!isNativeAndroidApp() && (
            <button
              type="button"
              onClick={() => openExternalLink(APK_DOWNLOAD_URL)}
              className="flex min-h-[56px] w-full items-center gap-3.5 px-4 text-left active:bg-slate-100 dark:active:bg-white/[0.04] cursor-pointer"
            >
              <Download className="h-5 w-5 text-blue-500 shrink-0" />
              <span className="flex-1 text-sm font-medium text-slate-900 dark:text-slate-100">
                Android APK İndir
              </span>
              <ChevronRight className="h-4 w-4 text-slate-400" />
            </button>
          )}

          {user?.email === ADMIN_EMAIL && user.emailVerified && (
            <button
              type="button"
              onClick={onOpenAdminRelease}
              className="flex min-h-[56px] w-full items-center gap-3.5 px-4 text-left active:bg-slate-100 dark:active:bg-white/[0.04] cursor-pointer"
            >
              <Send className="h-5 w-5 text-violet-400 shrink-0" />
              <span className="flex-1 text-sm font-medium text-slate-900 dark:text-slate-100">
                Güncelleme Yayınla & APK
              </span>
              <ChevronRight className="h-4 w-4 text-slate-400" />
            </button>
          )}
        </div>
      </div>

      {user && (
        <button
          type="button"
          onClick={onSignOut}
          className="mt-5 flex min-h-[50px] w-full items-center justify-center gap-2 rounded-2xl bg-white dark:bg-[#1e2024] border border-slate-200/80 dark:border-white/[0.06] text-sm font-medium text-red-600 dark:text-red-400 active:bg-red-50 dark:active:bg-red-950/30 cursor-pointer"
        >
          <LogOut className="h-4 w-4" />
          Çıkış Yap
        </button>
      )}
    </div>
  );
};

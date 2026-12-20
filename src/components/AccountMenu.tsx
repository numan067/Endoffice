import React, { useEffect, useRef, useState } from 'react';
import { User } from 'firebase/auth';
import { Cloud, CloudUpload, LogOut, RefreshCw, Send } from 'lucide-react';
import { formatBytes } from '../utils/officeFormats';
import { ADMIN_EMAIL } from '../utils/releaseManager';

interface AccountMenuProps {
  user: User | null;
  authReady: boolean;
  syncing: boolean;
  cloudStats: { originalBytes: number; compressedBytes: number } | null;
  onSignIn: () => void;
  onSignOut: () => void;
  onSyncNow: () => void;
  onUploadLocalAll: () => void;
  onOpenAdminRelease: () => void;
}

export const AccountMenu: React.FC<AccountMenuProps> = ({
  user,
  authReady,
  syncing,
  cloudStats,
  onSignIn,
  onSignOut,
  onSyncNow,
  onUploadLocalAll,
  onOpenAdminRelease,
}) => {
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [open]);

  if (!authReady) {
    return (
      <div className="h-9 w-9 rounded-lg bg-slate-100 dark:bg-slate-800 animate-pulse shrink-0" />
    );
  }

  if (!user) {
    return (
      <button
        type="button"
        onClick={onSignIn}
        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 sm:px-3 py-2 text-xs font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
      >
        <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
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
        <span className="hidden sm:inline">Google ile Giriş</span>
        <span className="sm:hidden">Giriş</span>
      </button>
    );
  }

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
    <div ref={menuRef} className="relative shrink-0">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label="Hesap ve bulut menüsü"
        className="inline-flex h-9 items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 pl-1 pr-2.5 text-xs font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
      >
        {user.photoURL ? (
          <img
            src={user.photoURL}
            alt={user.displayName ?? 'Hesap'}
            referrerPolicy="no-referrer"
            className="h-7 w-7 rounded-md object-cover"
          />
        ) : (
          <span className="inline-flex h-7 w-7 items-center justify-center rounded-md bg-blue-600 text-[11px] font-bold text-white">
            {(user.displayName || user.email || 'U')[0].toUpperCase()}
          </span>
        )}
        <span className="hidden lg:inline max-w-[110px] truncate">
          {user.displayName || user.email}
        </span>
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-72 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 shadow-lg z-50">
          <div className="border-b border-slate-100 dark:border-slate-800 pb-3">
            <p className="truncate font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
              {user.displayName || 'ENDoffice Hesabı'}
            </p>
            <p className="truncate text-xs text-slate-500 dark:text-slate-400">
              {user.email}
            </p>
          </div>

          <div className="py-3 border-b border-slate-100 dark:border-slate-800 text-xs">
            <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300 font-medium">
              <Cloud className="h-4 w-4 text-blue-600 dark:text-blue-400" />
              <span>{syncing ? 'Bulut eşitleniyor...' : 'Sıkıştırılmış Bulut Aktif'}</span>
            </div>
            {cloudStats && cloudStats.originalBytes > 0 && (
              <p className="mt-1.5 font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                {formatBytes(cloudStats.originalBytes)} → {formatBytes(cloudStats.compressedBytes)} (%{savedPercent} tasarruf)
              </p>
            )}
          </div>

          <div className="mt-2 space-y-1">
            <button
              type="button"
              disabled={syncing}
              onClick={() => {
                onSyncNow();
                setOpen(false);
              }}
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} />
              Buluttan Yenile
            </button>
            <button
              type="button"
              disabled={syncing}
              onClick={() => {
                onUploadLocalAll();
                setOpen(false);
              }}
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
            >
              <CloudUpload className="h-3.5 w-3.5" />
              Tüm Yerel Dosyaları Buluta Yükle
            </button>
            {user.email === ADMIN_EMAIL && user.emailVerified && (
              <button
                type="button"
                onClick={() => {
                  onOpenAdminRelease();
                  setOpen(false);
                }}
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-blue-700 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/60 cursor-pointer"
              >
                <Send className="h-3.5 w-3.5" />
                Güncelleme Yayınla & APK
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                onSignOut();
                setOpen(false);
              }}
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50 cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" />
              Çıkış Yap
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

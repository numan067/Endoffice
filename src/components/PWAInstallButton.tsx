import React, { useState } from 'react';
import { Download, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, isAndroid, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-blue-600 to-violet-600 px-3 py-2 text-xs font-medium text-white hover:opacity-95 transition-opacity whitespace-nowrap shrink-0 cursor-pointer"
      >
        <Download className="h-3.5 w-3.5" />
        <span className="hidden sm:inline">Uygulamayı Yükle</span>
        <span className="sm:hidden">Yükle</span>
      </button>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setShowGuide(true)}
        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 sm:px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        title="Android / Mobil Uygulama Olarak Yükle"
      >
        <Smartphone className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
        <span className="hidden sm:inline">Uygulamayı Yükle</span>
      </button>

      {showGuide && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-sm rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-lg">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <img
                  src="./pwa-192x192.png"
                  alt="ENDoffice uygulama simgesi"
                  className="h-12 w-12 rounded-xl border border-slate-200 dark:border-slate-700 bg-white p-1"
                />
                <div>
                  <h3 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                    ENDoffice Yükle
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Android, iOS ve masaüstü
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Kapat"
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {isIOS ? (
              <ol className="mt-4 space-y-2 text-sm text-slate-700 dark:text-slate-300 list-decimal pl-5">
                <li>Safari alt çubuğundaki <strong>Paylaş</strong> simgesine dokunun.</li>
                <li>Menüden <strong>Ana Ekrana Ekle</strong> seçeneğini seçin.</li>
                <li>Sağ üstten <strong>Ekle</strong> diyerek ENDoffice’i uygulama olarak kurun.</li>
              </ol>
            ) : isAndroid ? (
              <ol className="mt-4 space-y-2 text-sm text-slate-700 dark:text-slate-300 list-decimal pl-5">
                <li>Chrome sağ üstteki <strong>üç nokta (⋮)</strong> menüsüne dokunun.</li>
                <li><strong>Uygulamayı yükle</strong> veya <strong>Ana ekrana ekle</strong> seçeneğini seçin.</li>
                <li>ENDoffice logosuyla Android uygulama çekmecesine eklenir ve çevrimdışı çalışır.</li>
              </ol>
            ) : (
              <ol className="mt-4 space-y-2 text-sm text-slate-700 dark:text-slate-300 list-decimal pl-5">
                <li>Android Chrome’da bu sayfayı açıp menüden <strong>Uygulamayı yükle</strong> deyin.</li>
                <li>Masaüstü Chrome/Edge’de adres çubuğundaki <strong>Yükle</strong> simgesine tıklayın.</li>
                <li>Çevrimdışı önbellek ve ENDoffice simge paketi otomatik kurulur.</li>
              </ol>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="mt-5 w-full rounded-lg bg-slate-900 dark:bg-slate-100 py-2.5 text-sm font-medium text-white dark:text-slate-900 hover:bg-slate-800 dark:hover:bg-slate-200 transition-colors cursor-pointer"
            >
              Tamam
            </button>
          </div>
        </div>
      )}
    </>
  );
};

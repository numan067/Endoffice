import React, { useEffect, useState } from 'react';
import { Check, Copy, Send, Smartphone, X } from 'lucide-react';
import {
  AppReleaseInfo,
  getInstalledVersion,
  publishRelease,
  suggestNextPatchVersion,
} from '../utils/releaseManager';

interface AdminReleaseModalProps {
  open: boolean;
  currentRelease: AppReleaseInfo | null;
  onClose: () => void;
  onPublished: (version: string) => void;
}

const LIVE_URL = 'https://ais-pre-bi5jx7kmxtwonhumetbw4h-765772929105.europe-west1.run.app';

export const AdminReleaseModal: React.FC<AdminReleaseModalProps> = ({
  open,
  currentRelease,
  onClose,
  onPublished,
}) => {
  const [tab, setTab] = useState<'release' | 'apk'>('release');
  const [version, setVersion] = useState('1.0.1');
  const [releaseNotes, setReleaseNotes] = useState('');
  const [apkUrl, setApkUrl] = useState('');
  const [forceUpdate, setForceUpdate] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open) return;
    const base = currentRelease?.version ?? getInstalledVersion();
    setVersion(suggestNextPatchVersion(base));
    setApkUrl(
      currentRelease?.apkUrl ||
        'https://github.com/numan067/Endoffice/releases/latest/download/ENDoffice.apk',
    );
    setReleaseNotes('');
    setForceUpdate(false);
    setError(null);
  }, [open, currentRelease?.version, currentRelease?.apkUrl]);

  if (!open) return null;

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await publishRelease({
        version,
        releaseNotes:
          releaseNotes.trim() || 'Performans iyileştirmeleri ve hata düzeltmeleri yayınlandı.',
        forceUpdate,
        apkUrl,
      });
      onPublished(version.trim());
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Güncelleme yayınlanamadı.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(LIVE_URL);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard failure
    }
  };

  return (
    <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs">
      <div className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-xl max-h-[90vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
              Yönetim ve APK Merkezi
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Aktif yayın: v{currentRelease?.version ?? getInstalledVersion()}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Kapat"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Tabs */}
        <div className="mt-4 flex items-center gap-1 rounded-lg bg-slate-100 dark:bg-slate-800 p-1">
          <button
            type="button"
            onClick={() => setTab('release')}
            className={`flex-1 inline-flex items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
              tab === 'release'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            <Send className="h-3.5 w-3.5" />
            Güncelleme Yayınla
          </button>
          <button
            type="button"
            onClick={() => setTab('apk')}
            className={`flex-1 inline-flex items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
              tab === 'apk'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            <Smartphone className="h-3.5 w-3.5" />
            Android APK Oluştur
          </button>
        </div>

        {tab === 'release' ? (
          <form onSubmit={(e) => void handlePublish(e)} className="mt-5 space-y-4">
            <div>
              <label
                htmlFor="release-version"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Yeni Sürüm Numarası
              </label>
              <input
                id="release-version"
                type="text"
                required
                pattern="\d+\.\d+\.\d+"
                value={version}
                onChange={(e) => setVersion(e.target.value)}
                placeholder="1.0.1"
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-mono text-sm text-slate-900 dark:text-slate-100 focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="release-notes"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Güncelleme Notları (kullanıcılara gösterilir)
              </label>
              <textarea
                id="release-notes"
                rows={4}
                maxLength={1000}
                value={releaseNotes}
                onChange={(e) => setReleaseNotes(e.target.value)}
                placeholder="Örn: Excel formül hızı artırıldı, yeni slayt temaları eklendi."
                className="w-full resize-none rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="release-apk"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Yeni APK İndirme Bağlantısı (isteğe bağlı, https://)
              </label>
              <input
                id="release-apk"
                type="url"
                value={apkUrl}
                onChange={(e) => setApkUrl(e.target.value)}
                placeholder="https://.../ENDoffice.apk"
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-mono text-xs text-slate-900 dark:text-slate-100 focus:border-blue-600 focus:outline-none"
              />
            </div>

            <label className="flex items-center gap-2.5 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={forceUpdate}
                onChange={(e) => setForceUpdate(e.target.checked)}
                className="h-4 w-4 rounded accent-blue-600 cursor-pointer"
              />
              Zorunlu güncelleme (kullanıcılar kapatamasın)
            </label>

            {error && (
              <p className="rounded-lg bg-red-50 dark:bg-red-950/60 px-3 py-2 text-xs text-red-700 dark:text-red-300">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-blue-600 to-violet-600 px-4 py-2.5 text-sm font-semibold text-white hover:opacity-95 disabled:opacity-60 cursor-pointer"
            >
              <Send className="h-4 w-4" />
              {submitting ? 'Yayınlanıyor...' : 'Güncelleme Yayınla'}
            </button>
          </form>
        ) : (
          <div className="mt-5 space-y-4 text-sm text-slate-700 dark:text-slate-300">
            <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
              Bu ortam web uygulamasını derler; imzalı <strong>.apk</strong> dosyasını 2 dakikada üretmek için <strong>PWABuilder</strong> veya projeye eklenen <code className="font-mono">capacitor.config.json</code> ayarlarını kullanabilirsiniz. Her iki yöntemde de bundan sonra <strong>Güncelleme Yayınla</strong> dediğinizde tüm Android kullanıcıları APK’yı silmeden uygulama içinden güncellenir.
            </p>

            <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3">
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1.5">
                Canlı Uygulama URL’si
              </p>
              <div className="flex items-center gap-2">
                <code className="flex-1 truncate font-mono text-xs text-slate-900 dark:text-slate-100">
                  {LIVE_URL}
                </code>
                <button
                  type="button"
                  onClick={() => void handleCopyUrl()}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
                >
                  {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                  {copied ? 'Kopyalandı' : 'Kopyala'}
                </button>
              </div>
            </div>

            <ol className="list-decimal space-y-2 pl-5 text-xs leading-relaxed">
              <li>
                Önce AI Studio’nun sağ üstündeki <strong>Publish</strong> menüsünden güncel sürümü yayınlayın.
              </li>
              <li>
                <strong>PWABuilder</strong> (<code>pwabuilder.com</code>) sitesine yukarıdaki URL’yi yapıştırın; <strong>END OFFICE</strong> logosu ve simge paketi otomatik algılanır.
              </li>
              <li>
                <strong>Package for stores → Android</strong> seçip imzalı <strong>.apk</strong> dosyasını indirin (isterseniz Google Play için <code>.aab</code>).
              </li>
              <li>
                Sonraki tüm güncellemelerde burada yeni değişiklikleri yayınladıktan sonra <strong>Güncelleme Yayınla</strong> düğmesine basmanız yeterli; uygulamayı kullanan herkese anında güncelleme bildirimi gider.
              </li>
            </ol>
          </div>
        )}
      </div>
    </div>
  );
};

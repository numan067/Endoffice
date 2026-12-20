import React, { useEffect, useState } from 'react';
import { ArrowLeft, CheckCircle2, Copy, ExternalLink, RefreshCw } from 'lucide-react';
import {
  clearWebHandoffState,
  completeWebHandoffRedirect,
  getAuthErrorMessage,
  runWebHandoffSignIn,
} from '../utils/nativeAuth';

const FIREBASE_AUTH_SETTINGS_URL =
  'https://console.firebase.google.com/u/1/project/gen-lang-client-0743859745/authentication/settings';

interface WebAuthHandoffProps {
  state: string;
}

export const WebAuthHandoff: React.FC<WebAuthHandoffProps> = ({ state }) => {
  const [loading, setLoading] = useState(false);
  const [deepLink, setDeepLink] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copiedDomain, setCopiedDomain] = useState(false);

  const currentHost = typeof window !== 'undefined' ? window.location.hostname : 'numan067.github.io';
  const isUnauthorizedDomain = Boolean(
    error &&
      (error.includes('Authorized domains') ||
        error.includes('unauthorized-domain') ||
        error.includes(currentHost)),
  );

  useEffect(() => {
    let active = true;
    void completeWebHandoffRedirect(state)
      .then((target) => {
        if (!active || !target) return;
        setDeepLink(target);
        window.location.href = target;
      })
      .catch((err) => {
        if (!active) return;
        setError(getAuthErrorMessage(err));
      });
    return () => {
      active = false;
    };
  }, [state]);

  const handleContinue = async () => {
    setError(null);
    setLoading(true);
    try {
      const target = await runWebHandoffSignIn(state);
      if (target) {
        setDeepLink(target);
        window.location.href = target;
      }
    } catch (err) {
      setError(getAuthErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const handleCopyDomain = async () => {
    try {
      await navigator.clipboard.writeText(currentHost);
      setCopiedDomain(true);
      window.setTimeout(() => setCopiedDomain(false), 2200);
    } catch {
      setCopiedDomain(false);
    }
  };

  return (
    <div className="flex min-h-[100dvh] items-center justify-center bg-[#141518] px-5 text-[#f2f3f5]">
      <div className="w-full max-w-sm rounded-3xl bg-[#1e2024] border border-white/[0.08] p-7 text-center shadow-2xl">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-white p-2">
          <img src="./pwa-192x192.png" alt="ENDoffice" className="h-full w-full object-contain" />
        </div>

        <h1 className="mt-5 font-display text-xl font-bold text-white">
          ENDoffice Android Girişi
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-slate-400">
          Google hesabınızla güvenli oturum açıp doğrudan Android uygulamasına dönebilirsiniz.
        </p>

        {deepLink ? (
          <div className="mt-6 space-y-3">
            <div className="flex items-center justify-center gap-2 text-sm font-medium text-emerald-400">
              <CheckCircle2 className="h-5 w-5" />
              Giriş onaylandı
            </div>
            <a
              href={deepLink}
              className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full bg-[#2563eb] px-5 text-sm font-semibold text-white hover:bg-[#1d4ed8]"
            >
              <ArrowLeft className="h-4 w-4" />
              ENDoffice Uygulamasına Dön
            </a>
          </div>
        ) : (
          <button
            type="button"
            disabled={loading}
            onClick={() => void handleContinue()}
            className="mt-6 flex min-h-[48px] w-full items-center justify-center gap-2.5 rounded-full bg-[#2563eb] px-5 text-sm font-semibold text-white hover:bg-[#1d4ed8] disabled:opacity-60 cursor-pointer"
          >
            {loading ? (
              <RefreshCw className="h-4 w-4 animate-spin" />
            ) : (
              <svg className="h-4 w-4 rounded-full bg-white p-0.5" viewBox="0 0 24 24" aria-hidden="true">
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
            )}
            {loading ? 'Google açılıyor...' : 'Google ile Giriş Yap'}
          </button>
        )}

        <button
          type="button"
          onClick={() => {
            clearWebHandoffState();
            window.location.replace(window.location.pathname || './');
          }}
          className="mt-4 text-xs text-slate-500 hover:text-slate-300 cursor-pointer"
        >
          Web sürümüne geç
        </button>

        {error && (
          <div className="mt-4 rounded-2xl border border-red-900/60 bg-red-950/50 p-3.5 text-left">
            <p className="text-xs leading-relaxed text-red-200">{error}</p>
            {isUnauthorizedDomain && (
              <div className="mt-3 space-y-2">
                <p className="text-[11px] leading-relaxed text-slate-300">
                  Bu tek seferlik ücretsiz ayar Firebase hesabınızdaki{' '}
                  <strong className="text-white">gen-lang-client-0743859745</strong> projesinde
                  yapılmalıdır (kart gerekmez):
                </p>
                <div className="flex items-center gap-2">
                  <code className="flex-1 truncate rounded-lg bg-black/40 px-2.5 py-2 font-mono text-[11px] text-white">
                    {currentHost}
                  </code>
                  <button
                    type="button"
                    onClick={() => void handleCopyDomain()}
                    className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg bg-white/10 px-2.5 text-[11px] font-medium text-white hover:bg-white/20 cursor-pointer"
                  >
                    <Copy className="h-3.5 w-3.5" />
                    {copiedDomain ? 'Kopyalandı' : 'Kopyala'}
                  </button>
                </div>
                <a
                  href={FIREBASE_AUTH_SETTINGS_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-xl bg-white/10 px-3 text-xs font-semibold text-white hover:bg-white/20"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  Firebase Ayarlarını Aç (Ücretsiz)
                </a>
                <p className="text-[11px] text-slate-400">
                  Açılan sayfada: Authorized domains → Add domain → <strong>{currentHost}</strong> → Add
                </p>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

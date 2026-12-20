import React, { useState } from 'react';
import {
  Calendar,
  ChevronLeft,
  Download,
  FileArchive,
  FileCode2,
  Mail,
  Phone,
  User,
} from 'lucide-react';
import { OfficeFile } from '../types';
import { downloadArrayBuffer, loadBlob } from '../utils/blobStore';
import { CATEGORY_META, formatBytes } from '../utils/officeFormats';

interface UniversalInspectorProps {
  file: OfficeFile;
  onBack: () => void;
  onNotify: (text: string, tone?: 'neutral' | 'success' | 'error') => void;
}

type InspectorTab = 'preview' | 'archive' | 'hex';

export const UniversalInspector: React.FC<UniversalInspectorProps> = ({
  file,
  onBack,
  onNotify,
}) => {
  const data = file.office;
  const [tab, setTab] = useState<InspectorTab>('preview');

  if (!data) return null;
  const catMeta = CATEGORY_META[data.category];

  const handleDownloadOriginal = async () => {
    if (!data.blobKey) {
      onNotify('Orijinal dosya bu cihazda bulunamadı.', 'error');
      return;
    }
    const buf = await loadBlob(data.blobKey);
    if (!buf) {
      onNotify('Orijinal dosya verisi yerel depolamada bulunamadı.', 'error');
      return;
    }
    downloadArrayBuffer(data.originalName, buf);
    onNotify('Orijinal dosya indirildi.', 'success');
  };

  return (
    <div className="flex min-h-[calc(100vh-57px)] flex-col bg-slate-50 dark:bg-slate-950 pb-20 md:pb-8">
      {/* Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-2.5">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1 rounded-md px-2 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ChevronLeft className="h-4 w-4" />
            <span className="hidden sm:inline">Ana Sayfa</span>
          </button>
          <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">/</span>
          <span className="truncate font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
            {data.originalName}
          </span>
        </div>

        <button
          type="button"
          onClick={handleDownloadOriginal}
          className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 dark:bg-slate-100 px-3.5 py-1.5 text-xs font-medium text-white dark:text-slate-900 hover:bg-slate-800 dark:hover:bg-slate-200 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Download className="h-3.5 w-3.5" />
          Orijinali İndir
        </button>
      </div>

      <div className="mx-auto w-full max-w-5xl px-4 sm:px-6 py-8">
        {/* File Summary */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between border-b border-slate-200 dark:border-slate-800 pb-6">
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {catMeta.label} · .{data.ext.toUpperCase()}
            </p>
            <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100 break-all">
              {data.originalName}
            </h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              {data.formatLabel}
            </p>
          </div>
          <dl className="grid grid-cols-2 gap-x-8 gap-y-2 text-xs shrink-0">
            <div>
              <dt className="text-slate-500 dark:text-slate-400">Boyut</dt>
              <dd className="font-mono font-medium tabular-nums text-slate-900 dark:text-slate-100">
                {formatBytes(data.sizeBytes)}
              </dd>
            </div>
            <div>
              <dt className="text-slate-500 dark:text-slate-400">Biçim İmzası</dt>
              <dd className="font-medium text-slate-900 dark:text-slate-100">{data.signature}</dd>
            </div>
            <div className="col-span-2">
              <dt className="text-slate-500 dark:text-slate-400">SHA-256 Özeti (ilk 32 karakter)</dt>
              <dd className="font-mono text-[11px] text-slate-700 dark:text-slate-300 break-all">
                {data.sha256}
              </dd>
            </div>
          </dl>
        </div>

        {/* Metadata Table if available */}
        {data.metadata && Object.keys(data.metadata).length > 0 && (
          <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {Object.entries(data.metadata).map(([k, v]) => (
              <div
                key={k}
                className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5"
              >
                <p className="text-xs text-slate-500 dark:text-slate-400">{k}</p>
                <p className="mt-0.5 text-sm font-medium text-slate-900 dark:text-slate-100 break-words">
                  {v}
                </p>
              </div>
            ))}
          </div>
        )}

        {/* Tabs */}
        <div className="mt-6 flex items-center gap-1 rounded-lg bg-slate-200/70 dark:bg-slate-900 p-1 w-fit overflow-x-auto">
          <button
            type="button"
            onClick={() => setTab('preview')}
            className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap cursor-pointer transition-colors ${
              tab === 'preview'
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
            }`}
          >
            İçerik ve Önizleme
          </button>
          {data.archiveEntries && data.archiveEntries.length > 0 && (
            <button
              type="button"
              onClick={() => setTab('archive')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap cursor-pointer transition-colors ${
                tab === 'archive'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              <FileArchive className="h-3.5 w-3.5" />
              Paket İçeriği ({data.archiveEntries.length})
            </button>
          )}
          <button
            type="button"
            onClick={() => setTab('hex')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap cursor-pointer transition-colors ${
              tab === 'hex'
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
            }`}
          >
            <FileCode2 className="h-3.5 w-3.5" />
            Üst Bilgi (Hex)
          </button>
        </div>

        {/* Tab Body */}
        <div className="mt-5">
          {tab === 'preview' && (
            <div className="space-y-4">
              {data.events && data.events.length > 0 && (
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  {data.events.map((ev, i) => (
                    <div
                      key={i}
                      className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5"
                    >
                      <div className="flex items-start gap-3">
                        <Calendar className="h-5 w-5 text-sky-600 dark:text-sky-400 shrink-0 mt-0.5" />
                        <div className="min-w-0">
                          <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                            {ev.summary}
                          </h3>
                          {(ev.start || ev.end) && (
                            <p className="mt-1 font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                              {ev.start}
                              {ev.end ? ` — ${ev.end}` : ''}
                            </p>
                          )}
                          {ev.location && (
                            <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                              Konum: {ev.location}
                            </p>
                          )}
                          {ev.description && (
                            <p className="mt-2 whitespace-pre-wrap text-sm text-slate-700 dark:text-slate-300">
                              {ev.description}
                            </p>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {data.contacts && data.contacts.length > 0 && (
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  {data.contacts.map((c, i) => (
                    <div
                      key={i}
                      className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5"
                    >
                      <div className="flex items-start gap-3">
                        <span className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 shrink-0">
                          <User className="h-5 w-5" />
                        </span>
                        <div className="min-w-0">
                          <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                            {c.fullName}
                          </h3>
                          {(c.title || c.org) && (
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                              {[c.title, c.org].filter(Boolean).join(' · ')}
                            </p>
                          )}
                          <div className="mt-3 space-y-1">
                            {c.emails.map((em, j) => (
                              <p key={j} className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
                                <Mail className="h-3.5 w-3.5 text-slate-400" />
                                {em}
                              </p>
                            ))}
                            {c.phones.map((ph, j) => (
                              <p key={j} className="flex items-center gap-2 font-mono text-xs tabular-nums text-slate-700 dark:text-slate-300">
                                <Phone className="h-3.5 w-3.5 text-slate-400" />
                                {ph}
                              </p>
                            ))}
                          </div>
                          {c.note && (
                            <p className="mt-2 text-xs text-slate-600 dark:text-slate-400">{c.note}</p>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-3">
                  Çıkarılan Metin ve İçerik Özeti
                </p>
                {data.extractedText ? (
                  <pre className="max-h-[480px] overflow-auto whitespace-pre-wrap break-words font-mono text-xs leading-relaxed text-slate-800 dark:text-slate-200">
                    {data.extractedText}
                  </pre>
                ) : (
                  <p className="text-sm text-slate-500 dark:text-slate-400">
                    Bu kapalı/ikili format doğrudan tarayıcıda düzenlenemiyor, ancak dosya imzası doğrulandı ve orijinal dosya yerel depolamaya kaydedildi. İstediğiniz zaman yukarıdan orijinali indirebilirsiniz.
                  </p>
                )}
              </div>
            </div>
          )}

          {tab === 'archive' && data.archiveEntries && (
            <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                    <th className="py-2.5 px-4 font-medium">Dosya Yolu</th>
                    <th className="py-2.5 px-4 font-medium text-right w-28">Boyut</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {data.archiveEntries.map((entry) => (
                    <tr key={entry.name}>
                      <td className="py-2 px-4 font-mono text-xs text-slate-800 dark:text-slate-200 break-all">
                        {entry.name}
                      </td>
                      <td className="py-2 px-4 font-mono text-xs tabular-nums text-right text-slate-500 dark:text-slate-400">
                        {entry.dir ? 'Klasör' : formatBytes(entry.size)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {tab === 'hex' && (
            <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-900 p-5">
              <pre className="font-mono text-xs leading-relaxed text-slate-200">
                {data.hexPreview}
              </pre>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

import React, { useEffect, useImperativeHandle, useRef, useState } from 'react';
import {
  Calendar,
  ChevronLeft,
  Download,
  Edit3,
  FileArchive,
  FileCode2,
  Mail,
  Phone,
  Save,
  User,
} from 'lucide-react';
import { OfficeFile } from '../types';
import { downloadArrayBuffer, loadBlob } from '../utils/blobStore';
import { CATEGORY_META, formatBytes } from '../utils/officeFormats';
import { saveFileOverOriginal } from '../utils/saveOverOriginal';
import { useTouchGestures } from '../hooks/useTouchGestures';
import { EditorImperativeHandle } from './PdfViewer';

interface UniversalInspectorProps {
  file: OfficeFile;
  onChange: (updated: OfficeFile) => void;
  onBack: () => void;
  onNotify: (text: string, tone?: 'neutral' | 'success' | 'error') => void;
  onDirtyChange?: (dirty: boolean) => void;
  editorRef?: React.Ref<EditorImperativeHandle>;
}

type InspectorTab = 'preview' | 'edit' | 'archive' | 'hex';

const TEXT_EDITABLE_EXTS = new Set([
  'txt',
  'md',
  'csv',
  'xml',
  'json',
  'ics',
  'vcf',
  'vdx',
  'xsf',
  'mpx',
  'html',
  'htm',
]);

export const UniversalInspector: React.FC<UniversalInspectorProps> = ({
  file,
  onChange,
  onBack,
  onNotify,
  onDirtyChange,
  editorRef,
}) => {
  const data = file.office;
  const isTextEditable = Boolean(data && TEXT_EDITABLE_EXTS.has(data.ext.toLowerCase()));
  const [tab, setTab] = useState<InspectorTab>('preview');
  const [editedText, setEditedText] = useState(data?.extractedText ?? '');
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [zoomScale, setZoomScale] = useState(1.0);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setEditedText(data?.extractedText ?? '');
    setDirty(false);
    setTab('preview');
    setZoomScale(1.0);
  }, [file.id]);

  useEffect(() => {
    onDirtyChange?.(dirty);
  }, [dirty, onDirtyChange]);

  const { gestureHandlers, bindElement } = useTouchGestures({
    scale: zoomScale,
    minScale: 0.7,
    maxScale: 2.5,
    disableSwipe: true,
    scrollContainerRef: scrollRef,
    onScaleChange: (next) => setZoomScale(next),
  });

  const handleSave = async (): Promise<boolean> => {
    if (!data) return false;
    setSaving(true);
    try {
      const updatedFile: OfficeFile = {
        ...file,
        updatedAt: new Date().toISOString(),
        office: {
          ...data,
          extractedText: editedText,
          sizeBytes: new TextEncoder().encode(editedText).byteLength,
        },
      };
      onChange(updatedFile);
      const res = await saveFileOverOriginal(updatedFile);
      setDirty(false);
      onNotify(res.message, 'success');
      return true;
    } catch {
      onNotify('Dosya kaydedilirken hata oluştu.', 'error');
      return false;
    } finally {
      setSaving(false);
    }
  };

  const handleDiscard = () => {
    setEditedText(data?.extractedText ?? '');
    setDirty(false);
  };

  useImperativeHandle(editorRef, () => ({
    save: handleSave,
    discard: handleDiscard,
    isDirty: () => dirty,
  }));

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
    <div className="flex h-[100dvh] flex-col bg-slate-50 dark:bg-[#141518] pt-safe pb-safe">
      {/* Header Bar */}
      <div className="flex items-center justify-between gap-2 border-b border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#1a1c20] px-3 sm:px-4 py-2">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex h-9 w-9 sm:w-auto items-center justify-center gap-1 rounded-full sm:rounded-lg sm:px-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10 whitespace-nowrap shrink-0 cursor-pointer"
            aria-label="Geri"
          >
            <ChevronLeft className="h-5 w-5 sm:h-4 sm:w-4" />
            <span className="hidden sm:inline">Geri</span>
          </button>
          <div className="min-w-0 flex-1">
            <span className="block truncate font-display text-sm font-semibold text-slate-900 dark:text-white">
              {data.originalName}
            </span>
            {dirty && (
              <span className="block text-[10px] font-medium text-amber-600 dark:text-amber-400">
                Kaydedilmemiş değişiklik
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {isTextEditable && (
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSave()}
              className={`inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold text-white whitespace-nowrap cursor-pointer disabled:opacity-50 ${
                dirty ? 'bg-[#2563eb] hover:bg-[#1d4ed8]' : 'bg-emerald-600 hover:bg-emerald-700'
              }`}
            >
              <Save className="h-3.5 w-3.5" />
              <span>{saving ? 'Kaydediliyor' : 'Kaydet'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => void handleDownloadOriginal()}
            className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
            aria-label="Orijinali İndir"
            title="Orijinali İndir"
          >
            <Download className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div
        ref={(node) => {
          scrollRef.current = node;
          bindElement.current = node;
        }}
        {...gestureHandlers}
        className="flex-1 overflow-auto"
      >
        <div
          style={{ fontSize: `${Math.round(zoomScale * 100)}%` }}
          className="mx-auto w-full max-w-5xl px-4 sm:px-6 py-6"
        >
          {/* File Summary */}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between border-b border-slate-200 dark:border-white/[0.08] pb-5">
            <div>
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {catMeta.label} · .{data.ext.toUpperCase()}
              </p>
              <h1 className="mt-1 font-display text-xl font-bold tracking-tight text-slate-900 dark:text-white break-all">
                {data.originalName}
              </h1>
              <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                {data.formatLabel} · {formatBytes(data.sizeBytes)}
              </p>
            </div>
          </div>

          {/* Tabs */}
          <div className="mt-5 flex items-center gap-1 rounded-xl bg-slate-200/70 dark:bg-[#1e2024] p-1 w-fit overflow-x-auto">
            <button
              type="button"
              onClick={() => setTab('preview')}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium whitespace-nowrap cursor-pointer transition-colors ${
                tab === 'preview'
                  ? 'bg-white dark:bg-[#2a2d34] text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Önizleme
            </button>
            {isTextEditable && (
              <button
                type="button"
                onClick={() => setTab('edit')}
                className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-medium whitespace-nowrap cursor-pointer transition-colors ${
                  tab === 'edit'
                    ? 'bg-white dark:bg-[#2a2d34] text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                <Edit3 className="h-3.5 w-3.5" />
                Düzenle
              </button>
            )}
            {data.archiveEntries && data.archiveEntries.length > 0 && (
              <button
                type="button"
                onClick={() => setTab('archive')}
                className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-medium whitespace-nowrap cursor-pointer transition-colors ${
                  tab === 'archive'
                    ? 'bg-white dark:bg-[#2a2d34] text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                <FileArchive className="h-3.5 w-3.5" />
                Paket ({data.archiveEntries.length})
              </button>
            )}
            <button
              type="button"
              onClick={() => setTab('hex')}
              className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-medium whitespace-nowrap cursor-pointer transition-colors ${
                tab === 'hex'
                  ? 'bg-white dark:bg-[#2a2d34] text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <FileCode2 className="h-3.5 w-3.5" />
              Hex
            </button>
          </div>

          {/* Tab Body */}
          <div className="mt-5">
            {tab === 'edit' && isTextEditable && (
              <textarea
                value={editedText}
                onChange={(e) => {
                  setEditedText(e.target.value);
                  setDirty(true);
                }}
                rows={18}
                className="w-full rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#1e2024] p-4 font-mono text-xs leading-relaxed text-slate-900 dark:text-white focus:border-blue-500 focus:outline-none"
              />
            )}

            {tab === 'preview' && (
              <div className="space-y-4">
                {data.events && data.events.length > 0 && (
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    {data.events.map((ev, i) => (
                      <div
                        key={i}
                        className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#1e2024] p-5"
                      >
                        <div className="flex items-start gap-3">
                          <Calendar className="h-5 w-5 text-sky-500 shrink-0 mt-0.5" />
                          <div className="min-w-0">
                            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                              {ev.summary}
                            </h3>
                            {(ev.start || ev.end) && (
                              <p className="mt-1 font-mono text-xs tabular-nums text-slate-500">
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
                        className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#1e2024] p-5"
                      >
                        <div className="flex items-start gap-3">
                          <span className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-slate-100 dark:bg-white/10 text-slate-600 dark:text-slate-300 shrink-0">
                            <User className="h-5 w-5" />
                          </span>
                          <div className="min-w-0">
                            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                              {c.fullName}
                            </h3>
                            {(c.title || c.org) && (
                              <p className="text-xs text-slate-500">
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
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#1e2024] p-5">
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-3">
                    İçerik Özeti
                  </p>
                  {editedText ? (
                    <pre className="whitespace-pre-wrap break-words font-mono text-[1em] leading-relaxed text-slate-800 dark:text-slate-200">
                      {editedText}
                    </pre>
                  ) : (
                    <p className="text-sm text-slate-500 dark:text-slate-400">
                      Bu kapalı/ikili format doğrudan tarayıcıda düzenlenemiyor, ancak orijinal dosya yerel depolamaya kaydedildi.
                    </p>
                  )}
                </div>
              </div>
            )}

            {tab === 'archive' && data.archiveEntries && (
              <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#1e2024]">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-white/10 text-xs text-slate-500">
                      <th className="py-2.5 px-4 font-medium">Dosya Yolu</th>
                      <th className="py-2.5 px-4 font-medium text-right w-28">Boyut</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-white/[0.06]">
                    {data.archiveEntries.map((entry) => (
                      <tr key={entry.name}>
                        <td className="py-2 px-4 font-mono text-xs text-slate-800 dark:text-slate-200 break-all">
                          {entry.name}
                        </td>
                        <td className="py-2 px-4 font-mono text-xs tabular-nums text-right text-slate-500">
                          {entry.dir ? 'Klasör' : formatBytes(entry.size)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {tab === 'hex' && (
              <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-white/10 bg-slate-900 p-5">
                <pre className="font-mono text-xs leading-relaxed text-slate-200">
                  {data.hexPreview}
                </pre>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

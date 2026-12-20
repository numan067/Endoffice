import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Archive,
  CheckSquare,
  Copy,
  FileArchive,
  FileSpreadsheet,
  FileText,
  Layers,
  Pencil,
  Plus,
  Presentation,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import { FileType, OfficeFile } from '../types';
import { CATEGORY_META, OFFICE_FORMATS, formatBytes, getAcceptString } from '../utils/officeFormats';
import { CompressionStats, measureWorkspaceCompression } from '../utils/compression';
import { formatRelativeDate } from '../utils/storage';

interface WorkspaceHomeProps {
  files: OfficeFile[];
  onOpenFile: (id: string) => void;
  onCreateFile: (type: 'doc' | 'sheet' | 'slide' | 'note') => void;
  onRenameFile: (id: string, title: string) => void;
  onDuplicateFile: (id: string) => void;
  onDeleteFile: (id: string) => void;
  onImportFile: (file: File) => void;
  onOpenFormats: () => void;
  onExportBackup: () => void;
}

const QUICK_CREATE_TYPES: Array<{
  type: 'doc' | 'sheet' | 'slide' | 'note';
  label: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
  iconClass: string;
}> = [
  {
    type: 'doc',
    label: 'Yeni Belge',
    description: 'Word (.docx, .rtf, .txt), PDF yazdırma',
    icon: FileText,
    iconClass: 'text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/60',
  },
  {
    type: 'sheet',
    label: 'Yeni Tablo',
    description: 'Excel (.xlsx, .xls, .csv) ve formüller',
    icon: FileSpreadsheet,
    iconClass: 'text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/60',
  },
  {
    type: 'slide',
    label: 'Yeni Sunum',
    description: 'PowerPoint (.pptx) ve tam ekran sunum',
    icon: Presentation,
    iconClass: 'text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/60',
  },
  {
    type: 'note',
    label: 'Yeni Not',
    description: 'Hızlı notlar ve kontrol listeleri',
    icon: CheckSquare,
    iconClass: 'text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800',
  },
];

function getFileDisplayMeta(file: OfficeFile): {
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  iconClass: string;
} {
  if (file.type === 'doc') {
    return {
      label: file.ext ? `Belge (.${file.ext})` : 'Belge',
      icon: FileText,
      iconClass: 'text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/60',
    };
  }
  if (file.type === 'sheet') {
    return {
      label: file.ext ? `Tablo (.${file.ext})` : 'Tablo',
      icon: FileSpreadsheet,
      iconClass: 'text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/60',
    };
  }
  if (file.type === 'slide') {
    return {
      label: file.ext ? `Sunum (.${file.ext})` : 'Sunum',
      icon: Presentation,
      iconClass: 'text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/60',
    };
  }
  if (file.type === 'pdf') {
    return {
      label: 'PDF',
      icon: FileText,
      iconClass: 'text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/60',
    };
  }
  if (file.type === 'office') {
    const cat = file.office?.category ?? file.category ?? 'other';
    return {
      label: file.ext ? `.${file.ext.toUpperCase()}` : CATEGORY_META[cat].label,
      icon: FileArchive,
      iconClass: CATEGORY_META[cat].colorClass,
    };
  }
  return {
    label: 'Not',
    icon: CheckSquare,
    iconClass: 'text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800',
  };
}

export const WorkspaceHome: React.FC<WorkspaceHomeProps> = ({
  files,
  onOpenFile,
  onCreateFile,
  onRenameFile,
  onDuplicateFile,
  onDeleteFile,
  onImportFile,
  onOpenFormats,
  onExportBackup,
}) => {
  const [filter, setFilter] = useState<'all' | FileType>('all');
  const [query, setQuery] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [compressionStats, setCompressionStats] = useState<CompressionStats | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let active = true;
    void measureWorkspaceCompression(files).then((stats) => {
      if (active) setCompressionStats(stats);
    });
    return () => {
      active = false;
    };
  }, [files]);

  const filteredFiles = useMemo(() => {
    const q = query.trim().toLocaleLowerCase('tr-TR');
    return [...files]
      .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
      .filter((f) => {
        if (filter !== 'all' && f.type !== filter) return false;
        if (
          q &&
          !f.title.toLocaleLowerCase('tr-TR').includes(q) &&
          !(f.ext ?? '').toLowerCase().includes(q)
        ) {
          return false;
        }
        return true;
      });
  }, [files, filter, query]);

  const counts = useMemo(() => {
    return {
      all: files.length,
      doc: files.filter((f) => f.type === 'doc').length,
      sheet: files.filter((f) => f.type === 'sheet').length,
      slide: files.filter((f) => f.type === 'slide').length,
      pdf: files.filter((f) => f.type === 'pdf').length,
      office: files.filter((f) => f.type === 'office').length,
      note: files.filter((f) => f.type === 'note').length,
    };
  }, [files]);

  const commitRename = () => {
    if (editingId && editingTitle.trim()) {
      onRenameFile(editingId, editingTitle.trim());
    }
    setEditingId(null);
    setEditingTitle('');
  };

  return (
    <div
      className="mx-auto max-w-6xl px-4 sm:px-6 py-8 sm:py-10 pb-24 md:pb-12"
      onDragOver={(e) => {
        e.preventDefault();
        if (!isDragging) setIsDragging(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setIsDragging(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setIsDragging(false);
        const dropped = e.dataTransfer.files?.[0];
        if (dropped) onImportFile(dropped);
      }}
    >
      <div className="flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
        <div className="max-w-xl">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100 text-balance">
            Tüm office programları tek çalışma alanında
          </h1>
          <p className="mt-2 text-[15px] leading-relaxed text-slate-600 dark:text-slate-400">
            PDF, Word, Excel, PowerPoint, Outlook, Access, Visio, Project ve diğer {OFFICE_FORMATS.length} formatı bilgisayar ve mobilde açın.
          </p>
          {compressionStats && files.length > 0 && (
            <p className="mt-1.5 font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
              Sıkıştırma tahmini: {formatBytes(compressionStats.originalBytes)} → {formatBytes(compressionStats.compressedBytes)} (%{compressionStats.savedPercent} yer tasarrufu)
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <input
            ref={fileInputRef}
            type="file"
            accept={`${getAcceptString()},.endz`}
            className="hidden"
            onChange={(e) => {
              const selected = e.target.files?.[0];
              if (selected) onImportFile(selected);
              e.target.value = '';
            }}
          />
          <button
            type="button"
            onClick={onExportBackup}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2.5 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            title="Tüm dosyaları maksimum sıkıştırmayla (.endz) indir"
          >
            <Archive className="h-4 w-4" />
            <span className="hidden sm:inline">Sıkıştır (.endz)</span>
          </button>
          <button
            type="button"
            onClick={onOpenFormats}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2.5 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Layers className="h-4 w-4" />
            Formatlar
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-2 rounded-lg bg-gradient-to-r from-blue-600 to-violet-600 px-4 py-2.5 text-sm font-medium text-white hover:opacity-95 transition-opacity whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Upload className="h-4 w-4" />
            Dosya Aç
          </button>
        </div>
      </div>

      {/* Drop Zone Banner when dragging */}
      {isDragging && (
        <div className="mt-6 rounded-xl border-2 border-dashed border-blue-600 bg-blue-50/70 dark:bg-blue-950/40 p-8 text-center">
          <p className="font-display text-base font-semibold text-blue-800 dark:text-blue-200">
            Dosyayı buraya bırakın — otomatik tanınır ve açılır
          </p>
        </div>
      )}

      {/* Quick Create Suite Grid */}
      <section className="mt-8 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4" aria-label="Yeni dosya oluştur">
        {QUICK_CREATE_TYPES.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.type}
              type="button"
              onClick={() => onCreateFile(item.type)}
              className="group flex flex-col items-start rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 text-left hover:border-slate-300 dark:hover:border-slate-700 hover:bg-slate-50/70 dark:hover:bg-slate-800/50 transition-colors cursor-pointer"
            >
              <div className="flex w-full items-center justify-between">
                <span className={`inline-flex h-10 w-10 items-center justify-center rounded-lg ${item.iconClass}`}>
                  <Icon className="h-5 w-5" />
                </span>
                <Plus className="h-4 w-4 text-slate-400 group-hover:text-slate-700 dark:group-hover:text-slate-200 transition-colors" />
              </div>
              <span className="mt-3.5 font-display text-sm sm:text-base font-semibold text-slate-900 dark:text-slate-100">
                {item.label}
              </span>
              <span className="mt-1 hidden sm:block text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                {item.description}
              </span>
            </button>
          );
        })}
      </section>

      {/* Recent Files Section */}
      <section className="mt-10" aria-label="Son dosyalar">
        <div className="flex flex-col gap-3 border-b border-slate-200 dark:border-slate-800 pb-4 md:flex-row md:items-center md:justify-between">
          <div className="flex items-center gap-1 overflow-x-auto rounded-lg bg-slate-100 dark:bg-slate-900 p-1">
            {(
              [
                ['all', 'Tümü'],
                ['doc', 'Belgeler'],
                ['sheet', 'Tablolar'],
                ['slide', 'Sunumlar'],
                ['pdf', 'PDF'],
                ['office', 'Diğer Office'],
                ['note', 'Notlar'],
              ] as const
            ).map(([key, label]) => {
              const active = filter === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setFilter(key)}
                  className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  <span>{label}</span>
                  <span className="font-mono text-[11px] tabular-nums text-slate-400 dark:text-slate-500">
                    {counts[key]}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="relative w-full md:w-72">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Dosya veya uzantı ara..."
              className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 py-2 pl-9 pr-3 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
            />
          </div>
        </div>

        {filteredFiles.length === 0 ? (
          <div className="mt-8 flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 dark:border-slate-700 py-14 px-6 text-center">
            <p className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              {query.trim() ? 'Aramayla eşleşen dosya bulunamadı' : 'Bu kategoride henüz dosya yok'}
            </p>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              {query.trim()
                ? 'Farklı bir anahtar kelime deneyin veya filtreyi temizleyin.'
                : 'Yukarıdan yeni bir dosya oluşturun veya cihazınızdan bir Office / PDF dosyası açın.'}
            </p>
            <button
              type="button"
              onClick={() => {
                if (query.trim()) {
                  setQuery('');
                  setFilter('all');
                } else {
                  fileInputRef.current?.click();
                }
              }}
              className="mt-5 rounded-lg bg-slate-900 dark:bg-slate-100 px-4 py-2 text-sm font-medium text-white dark:text-slate-900 hover:bg-slate-800 dark:hover:bg-slate-200 transition-colors cursor-pointer"
            >
              {query.trim() ? 'Filtreleri Temizle' : 'Dosya Seç ve Aç'}
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead className="hidden sm:table-header-group">
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400">
                  <th className="py-3 pr-4 font-medium">Dosya Adı</th>
                  <th className="py-3 px-4 font-medium w-36">Tür</th>
                  <th className="py-3 px-4 font-medium w-36">Son Güncelleme</th>
                  <th className="py-3 pl-4 font-medium text-right w-40">İşlemler</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {filteredFiles.map((file) => {
                  const meta = getFileDisplayMeta(file);
                  const Icon = meta.icon;
                  const isEditing = editingId === file.id;
                  const isConfirmingDelete = confirmDeleteId === file.id;

                  return (
                    <tr
                      key={file.id}
                      className="group hover:bg-slate-100/70 dark:hover:bg-slate-900/70 transition-colors"
                    >
                      <td className="py-3 pr-2 sm:pr-4">
                        {isEditing ? (
                          <form
                            onSubmit={(e) => {
                              e.preventDefault();
                              commitRename();
                            }}
                          >
                            <input
                              type="text"
                              autoFocus
                              value={editingTitle}
                              onChange={(e) => setEditingTitle(e.target.value)}
                              onBlur={commitRename}
                              onKeyDown={(e) => {
                                if (e.key === 'Escape') {
                                  setEditingId(null);
                                  setEditingTitle('');
                                }
                              }}
                              className="w-full max-w-sm rounded-md border border-blue-600 bg-white dark:bg-slate-950 px-2.5 py-1 text-sm text-slate-900 dark:text-slate-100 focus:outline-none"
                            />
                          </form>
                        ) : (
                          <button
                            type="button"
                            onClick={() => onOpenFile(file.id)}
                            className="flex items-center gap-3 text-left w-full cursor-pointer min-h-[40px]"
                          >
                            <span className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md ${meta.iconClass}`}>
                              <Icon className="h-4 w-4" />
                            </span>
                            <div className="min-w-0 flex-1">
                              <span className="block truncate text-sm font-medium text-slate-900 dark:text-slate-100 group-hover:text-blue-700 dark:group-hover:text-blue-400 transition-colors">
                                {file.title}
                              </span>
                              <span className="sm:hidden block text-xs text-slate-500 dark:text-slate-400">
                                {meta.label} · {formatRelativeDate(file.updatedAt)}
                              </span>
                            </div>
                          </button>
                        )}
                      </td>
                      <td className="hidden sm:table-cell py-3 px-4 text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                        {meta.label}
                      </td>
                      <td className="hidden sm:table-cell py-3 px-4 font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap">
                        {formatRelativeDate(file.updatedAt)}
                      </td>
                      <td className="py-3 pl-2 sm:pl-4 text-right whitespace-nowrap">
                        {isConfirmingDelete ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                onDeleteFile(file.id);
                                setConfirmDeleteId(null);
                              }}
                              className="rounded-md bg-red-600 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-red-700 transition-colors cursor-pointer"
                            >
                              Sil
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="rounded-md px-2 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                            >
                              Vazgeç
                            </button>
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-0.5 sm:gap-1">
                            <button
                              type="button"
                              title="Yeniden adlandır"
                              onClick={() => {
                                setEditingId(file.id);
                                setEditingTitle(file.title);
                              }}
                              className="rounded-md p-2 text-slate-500 hover:bg-slate-200/80 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-100 transition-colors cursor-pointer"
                            >
                              <Pencil className="h-4 w-4" />
                            </button>
                            {file.type !== 'pdf' && file.type !== 'office' && (
                              <button
                                type="button"
                                title="Çoğalt"
                                onClick={() => onDuplicateFile(file.id)}
                                className="hidden sm:inline-flex rounded-md p-2 text-slate-500 hover:bg-slate-200/80 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-100 transition-colors cursor-pointer"
                              >
                                <Copy className="h-4 w-4" />
                              </button>
                            )}
                            <button
                              type="button"
                              title="Sil"
                              onClick={() => setConfirmDeleteId(file.id)}
                              className="rounded-md p-2 text-slate-500 hover:bg-red-50 dark:hover:bg-red-950/60 hover:text-red-600 dark:hover:text-red-400 transition-colors cursor-pointer"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};

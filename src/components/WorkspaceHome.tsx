import React, { useEffect, useMemo, useRef, useState } from 'react';
import { User } from 'firebase/auth';
import {
  Archive,
  ArchiveRestore,
  ChevronRight,
  Cloud,
  CloudUpload,
  Copy,
  Layers,
  MoreVertical,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import { FileType, OfficeFile } from '../types';
import { OFFICE_FORMATS, formatBytes, getAcceptString } from '../utils/officeFormats';
import { CompressionStats, measureWorkspaceCompression } from '../utils/compression';
import { formatRelativeDate } from '../utils/storage';
import { getInstalledVersion } from '../utils/releaseManager';
import {
  DocTileIcon,
  FileTypeTile,
  FolderAllTileIcon,
  ImportTileIcon,
  MyDocsTileIcon,
  NoteTileIcon,
  PdfTileIcon,
  SheetTileIcon,
  SlideTileIcon,
} from './AppIcons';

interface WorkspaceHomeProps {
  mode: 'home' | 'files';
  files: OfficeFile[];
  user: User | null;
  syncing: boolean;
  signingIn: boolean;
  cloudStats: { originalBytes: number; compressedBytes: number } | null;
  hasUpdate: boolean;
  latestVersion: string | null;
  externalQuery?: string;
  onExternalQueryChange?: (q: string) => void;
  initialFilter?: 'all' | FileType;
  onOpenFile: (id: string) => void;
  onCreateFile: (type: 'doc' | 'sheet' | 'slide' | 'note') => void;
  onRenameFile: (id: string, title: string) => void;
  onDuplicateFile: (id: string) => void;
  onDeleteFile: (id: string) => void;
  onImportFile: (file: File) => void;
  onOpenFormats: () => void;
  onOpenFilesTab: (filter?: 'all' | FileType) => void;
  onExportBackup: () => void;
  onSignIn: () => void;
  onSyncNow: () => void;
  onUploadLocalAll: () => void;
  onCheckUpdate: () => void;
}

function getFileTypeLabel(file: OfficeFile): string {
  if (file.type === 'doc') return file.ext ? `Belge (.${file.ext})` : 'Belge';
  if (file.type === 'sheet') return file.ext ? `E-Tablo (.${file.ext})` : 'E-Tablo';
  if (file.type === 'slide') return file.ext ? `Sunum (.${file.ext})` : 'Sunum';
  if (file.type === 'pdf') return 'PDF';
  if (file.type === 'office') return file.ext ? `.${file.ext.toUpperCase()}` : 'Office';
  return 'Not';
}

export const WorkspaceHome: React.FC<WorkspaceHomeProps> = ({
  mode,
  files,
  user,
  syncing,
  signingIn,
  cloudStats,
  hasUpdate,
  latestVersion,
  externalQuery = '',
  onExternalQueryChange,
  initialFilter = 'all',
  onOpenFile,
  onCreateFile,
  onRenameFile,
  onDuplicateFile,
  onDeleteFile,
  onImportFile,
  onOpenFormats,
  onOpenFilesTab,
  onExportBackup,
  onSignIn,
  onSyncNow,
  onUploadLocalAll,
  onCheckUpdate,
}) => {
  const [filter, setFilter] = useState<'all' | FileType>(initialFilter);
  const [localQuery, setLocalQuery] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [compressionStats, setCompressionStats] = useState<CompressionStats | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const pdfInputRef = useRef<HTMLInputElement>(null);
  const backupInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setFilter(initialFilter);
  }, [initialFilter]);

  useEffect(() => {
    let active = true;
    void measureWorkspaceCompression(files).then((stats) => {
      if (active) setCompressionStats(stats);
    });
    return () => {
      active = false;
    };
  }, [files]);

  useEffect(() => {
    if (!openMenuId) return;
    const close = () => setOpenMenuId(null);
    window.addEventListener('click', close);
    return () => window.removeEventListener('click', close);
  }, [openMenuId]);

  const query = onExternalQueryChange ? externalQuery : localQuery;
  const setQuery = (val: string) => {
    if (onExternalQueryChange) onExternalQueryChange(val);
    else setLocalQuery(val);
  };

  const sortedFiles = useMemo(
    () =>
      [...files].sort(
        (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
      ),
    [files],
  );

  const filteredFiles = useMemo(() => {
    const q = query.trim().toLocaleLowerCase('tr-TR');
    return sortedFiles.filter((f) => {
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
  }, [sortedFiles, filter, query]);

  const counts = useMemo(
    () => ({
      all: files.length,
      doc: files.filter((f) => f.type === 'doc').length,
      sheet: files.filter((f) => f.type === 'sheet').length,
      slide: files.filter((f) => f.type === 'slide').length,
      pdf: files.filter((f) => f.type === 'pdf').length,
      office: files.filter((f) => f.type === 'office').length,
      note: files.filter((f) => f.type === 'note').length,
    }),
    [files],
  );

  const cloudSavedPercent =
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

  const commitRename = () => {
    if (editingId && editingTitle.trim()) {
      onRenameFile(editingId, editingTitle.trim());
    }
    setEditingId(null);
    setEditingTitle('');
  };

  const handleOpenPdfAction = () => {
    const existingPdf = sortedFiles.find((f) => f.type === 'pdf');
    if (existingPdf) {
      onOpenFilesTab('pdf');
    } else {
      pdfInputRef.current?.click();
    }
  };

  const renderFileRow = (file: OfficeFile) => {
    const isEditing = editingId === file.id;
    const isConfirmingDelete = confirmDeleteId === file.id;
    const menuOpen = openMenuId === file.id;

    return (
      <div
        key={file.id}
        className="group relative flex min-h-[64px] items-center gap-3 px-3 sm:px-4 py-2.5 hover:bg-slate-100/80 dark:hover:bg-white/[0.03] transition-colors"
      >
        {isEditing ? (
          <form
            className="flex flex-1 items-center gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              commitRename();
            }}
          >
            <FileTypeTile type={file.type} size="sm" />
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
              className="flex-1 rounded-lg border border-[#2563eb] bg-white dark:bg-[#141518] px-3 py-1.5 text-sm text-slate-900 dark:text-white focus:outline-none"
            />
          </form>
        ) : (
          <button
            type="button"
            onClick={() => onOpenFile(file.id)}
            className="flex min-w-0 flex-1 items-center gap-3.5 text-left cursor-pointer"
          >
            <FileTypeTile type={file.type} size="sm" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-[14px] font-medium text-slate-900 dark:text-[#f2f3f5] group-hover:text-[#f25c43] transition-colors">
                {file.title}
              </p>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-[#8f949e] tabular-nums">
                {getFileTypeLabel(file)} · {formatRelativeDate(file.updatedAt)}
              </p>
            </div>
          </button>
        )}

        {isConfirmingDelete ? (
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                onDeleteFile(file.id);
                setConfirmDeleteId(null);
              }}
              className="rounded-lg bg-red-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-red-700 cursor-pointer"
            >
              Sil
            </button>
            <button
              type="button"
              onClick={() => setConfirmDeleteId(null)}
              className="rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-white/10 cursor-pointer"
            >
              İptal
            </button>
          </div>
        ) : (
          <>
            {/* Desktop inline actions */}
            <div className="hidden sm:flex items-center gap-1 shrink-0">
              <button
                type="button"
                title="Yeniden adlandır"
                onClick={() => {
                  setEditingId(file.id);
                  setEditingTitle(file.title);
                }}
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-200/80 dark:hover:bg-white/10 hover:text-slate-900 dark:hover:text-white cursor-pointer"
              >
                <Pencil className="h-4 w-4" />
              </button>
              {file.type !== 'pdf' && file.type !== 'office' && (
                <button
                  type="button"
                  title="Çoğalt"
                  onClick={() => onDuplicateFile(file.id)}
                  className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-200/80 dark:hover:bg-white/10 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                >
                  <Copy className="h-4 w-4" />
                </button>
              )}
              <button
                type="button"
                title="Sil"
                onClick={() => setConfirmDeleteId(file.id)}
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 hover:bg-red-500/15 hover:text-red-500 cursor-pointer"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>

            {/* Mobile overflow menu */}
            <div className="relative sm:hidden shrink-0">
              <button
                type="button"
                aria-label="Dosya işlemleri"
                onClick={(e) => {
                  e.stopPropagation();
                  setOpenMenuId(menuOpen ? null : file.id);
                }}
                className="inline-flex h-10 w-10 items-center justify-center rounded-full text-slate-400 active:bg-slate-200/70 dark:active:bg-white/10 cursor-pointer"
              >
                <MoreVertical className="h-4 w-4" />
              </button>
              {menuOpen && (
                <div
                  className="absolute right-0 top-10 z-30 w-44 rounded-xl bg-white dark:bg-[#262930] border border-slate-200 dark:border-white/10 p-1.5 shadow-xl"
                  onClick={(e) => e.stopPropagation()}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setEditingId(file.id);
                      setEditingTitle(file.title);
                      setOpenMenuId(null);
                    }}
                    className="flex min-h-[40px] w-full items-center gap-2.5 rounded-lg px-3 text-xs font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    Yeniden adlandır
                  </button>
                  {file.type !== 'pdf' && file.type !== 'office' && (
                    <button
                      type="button"
                      onClick={() => {
                        onDuplicateFile(file.id);
                        setOpenMenuId(null);
                      }}
                      className="flex min-h-[40px] w-full items-center gap-2.5 rounded-lg px-3 text-xs font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
                    >
                      <Copy className="h-3.5 w-3.5" />
                      Çoğalt
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmDeleteId(file.id);
                      setOpenMenuId(null);
                    }}
                    className="flex min-h-[40px] w-full items-center gap-2.5 rounded-lg px-3 text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-500/10 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Sil
                  </button>
                </div>
              )}
            </div>
          </>
        )}
      </div>
    );
  };

  return (
    <div
      className="mx-auto max-w-6xl px-4 sm:px-6 pt-3 sm:pt-7 pb-28 md:pb-12"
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
      {/* Hidden File Pickers */}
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
      <input
        ref={pdfInputRef}
        type="file"
        accept=".pdf,application/pdf"
        className="hidden"
        onChange={(e) => {
          const selected = e.target.files?.[0];
          if (selected) onImportFile(selected);
          e.target.value = '';
        }}
      />
      <input
        ref={backupInputRef}
        type="file"
        accept=".endz"
        className="hidden"
        onChange={(e) => {
          const selected = e.target.files?.[0];
          if (selected) onImportFile(selected);
          e.target.value = '';
        }}
      />

      {isDragging && (
        <div className="mb-5 rounded-2xl border-2 border-dashed border-[#f25c43] bg-[#f25c43]/10 p-8 text-center">
          <p className="font-display text-base font-semibold text-[#f25c43]">
            Dosyayı buraya bırakın — otomatik tanınır ve açılır
          </p>
        </div>
      )}

      {mode === 'home' ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left / Main Column */}
          <div className="lg:col-span-7 space-y-6">
            {/* WPS-style 2x4 Quick Action Tile Card */}
            <section
              aria-label="Hızlı erişim"
              className="rounded-2xl bg-white dark:bg-[#1e2024] border border-slate-200/80 dark:border-white/[0.05] px-2 py-5 sm:p-6"
            >
              <div className="grid grid-cols-4 gap-y-5 gap-x-1 sm:gap-x-4">
                <button
                  type="button"
                  onClick={() => onCreateFile('doc')}
                  className="flex flex-col items-center gap-2 py-1 active:scale-95 transition-transform cursor-pointer"
                >
                  <DocTileIcon size="md" />
                  <span className="text-[12px] sm:text-[13px] font-medium text-slate-800 dark:text-[#e4e6ea]">
                    Belgeler
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => onCreateFile('slide')}
                  className="flex flex-col items-center gap-2 py-1 active:scale-95 transition-transform cursor-pointer"
                >
                  <SlideTileIcon size="md" />
                  <span className="text-[12px] sm:text-[13px] font-medium text-slate-800 dark:text-[#e4e6ea]">
                    Sunular
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => onCreateFile('sheet')}
                  className="flex flex-col items-center gap-2 py-1 active:scale-95 transition-transform cursor-pointer"
                >
                  <SheetTileIcon size="md" />
                  <span className="text-[12px] sm:text-[13px] font-medium text-slate-800 dark:text-[#e4e6ea]">
                    E-Tablo
                  </span>
                </button>
                <button
                  type="button"
                  onClick={handleOpenPdfAction}
                  className="flex flex-col items-center gap-2 py-1 active:scale-95 transition-transform cursor-pointer"
                >
                  <PdfTileIcon size="md" />
                  <span className="text-[12px] sm:text-[13px] font-medium text-slate-800 dark:text-[#e4e6ea]">
                    PDF
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => onCreateFile('note')}
                  className="flex flex-col items-center gap-2 py-1 active:scale-95 transition-transform cursor-pointer"
                >
                  <NoteTileIcon size="md" />
                  <span className="text-[12px] sm:text-[13px] font-medium text-slate-800 dark:text-[#e4e6ea]">
                    Notlar
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => onOpenFilesTab('all')}
                  className="flex flex-col items-center gap-2 py-1 active:scale-95 transition-transform cursor-pointer"
                >
                  <FolderAllTileIcon size="md" />
                  <span className="text-[12px] sm:text-[13px] font-medium text-slate-800 dark:text-[#e4e6ea]">
                    Dosyalarım
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => onOpenFilesTab('doc')}
                  className="flex flex-col items-center gap-2 py-1 active:scale-95 transition-transform cursor-pointer"
                >
                  <MyDocsTileIcon size="md" />
                  <span className="text-[12px] sm:text-[13px] font-medium text-slate-800 dark:text-[#e4e6ea]">
                    Belgelerim
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="flex flex-col items-center gap-2 py-1 active:scale-95 transition-transform cursor-pointer"
                >
                  <ImportTileIcon size="md" />
                  <span className="text-[12px] sm:text-[13px] font-medium text-slate-800 dark:text-[#e4e6ea]">
                    Dosya Aç
                  </span>
                </button>
              </div>
            </section>

            {/* Cloud Storage Section (Matches WPS Screenshot Rhythm) */}
            <section aria-label="Bulut depolama">
              <h2 className="px-1 mb-3 text-[13px] font-medium text-slate-500 dark:text-[#9ea3ae]">
                Bulut depolama
              </h2>

              <div className="rounded-2xl bg-gradient-to-r from-[#23324a] to-[#1d2738] p-4 sm:p-5 text-white shadow-sm">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3.5 min-w-0">
                    <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-sky-500/20 text-sky-400">
                      <Cloud className="h-6 w-6" />
                    </span>
                    <div className="min-w-0">
                      <p className="font-display text-[15px] font-semibold truncate">
                        ENDoffice Cloud
                      </p>
                      <p className="mt-0.5 text-xs text-slate-300 truncate tabular-nums">
                        {user
                          ? cloudStats && cloudStats.originalBytes > 0
                            ? `${formatBytes(cloudStats.originalBytes)} → ${formatBytes(cloudStats.compressedBytes)} (%${cloudSavedPercent} tasarruf)`
                            : 'Tüm dosyalarınız sıkıştırılıp eşitleniyor'
                          : 'Dosyalarınıza her cihazdan sıkıştırılmış erişin'}
                      </p>
                    </div>
                  </div>

                  {user ? (
                    <button
                      type="button"
                      disabled={syncing}
                      onClick={onSyncNow}
                      className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-full bg-[#2563eb] px-4 text-xs sm:text-sm font-semibold text-white hover:bg-[#1d4ed8] disabled:opacity-60 whitespace-nowrap cursor-pointer"
                    >
                      <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} />
                      Eşitle
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={signingIn}
                      onClick={onSignIn}
                      className="min-h-[40px] shrink-0 rounded-full bg-[#2563eb] px-5 text-xs sm:text-sm font-semibold text-white hover:bg-[#1d4ed8] disabled:opacity-60 whitespace-nowrap cursor-pointer"
                    >
                      {signingIn ? 'Açılıyor...' : 'Oturum aç'}
                    </button>
                  )}
                </div>
              </div>

              {/* Functional Cloud & Workspace Action Rows */}
              <div className="mt-3 divide-y divide-slate-200/70 dark:divide-white/[0.06]">
                <button
                  type="button"
                  onClick={() => (user ? onUploadLocalAll() : onSignIn())}
                  className="flex min-h-[58px] w-full items-center gap-4 px-1.5 text-left active:bg-slate-200/50 dark:active:bg-white/[0.04] rounded-xl transition-colors cursor-pointer"
                >
                  <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sky-500/15 text-sky-400">
                    <CloudUpload className="h-5 w-5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[14px] font-medium text-slate-900 dark:text-[#f2f3f5]">
                      Yerel Dosyaları Buluta Yükle
                    </p>
                    <p className="text-xs text-slate-500 dark:text-[#8f949e]">
                      Gzip / Deflate-9 maksimum sıkıştırma ile
                    </p>
                  </div>
                  <Plus className="h-5 w-5 text-slate-400 shrink-0" />
                </button>

                <button
                  type="button"
                  onClick={onExportBackup}
                  className="flex min-h-[58px] w-full items-center gap-4 px-1.5 text-left active:bg-slate-200/50 dark:active:bg-white/[0.04] rounded-xl transition-colors cursor-pointer"
                >
                  <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-500/15 text-indigo-400">
                    <Archive className="h-5 w-5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[14px] font-medium text-slate-900 dark:text-[#f2f3f5]">
                      Sıkıştırılmış Yedek (.endz)
                    </p>
                    {compressionStats && files.length > 0 && (
                      <p className="font-mono text-[11px] tabular-nums text-slate-500 dark:text-[#8f949e]">
                        {formatBytes(compressionStats.originalBytes)} →{' '}
                        {formatBytes(compressionStats.compressedBytes)} (%{compressionStats.savedPercent} tasarruf)
                      </p>
                    )}
                  </div>
                  <ChevronRight className="h-5 w-5 text-slate-400 shrink-0" />
                </button>

                <button
                  type="button"
                  onClick={() => backupInputRef.current?.click()}
                  className="flex min-h-[58px] w-full items-center gap-4 px-1.5 text-left active:bg-slate-200/50 dark:active:bg-white/[0.04] rounded-xl transition-colors cursor-pointer"
                >
                  <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400">
                    <ArchiveRestore className="h-5 w-5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[14px] font-medium text-slate-900 dark:text-[#f2f3f5]">
                      Yedekten Geri Yükle (.endz)
                    </p>
                  </div>
                  <Plus className="h-5 w-5 text-slate-400 shrink-0" />
                </button>

                <button
                  type="button"
                  onClick={onOpenFormats}
                  className="flex min-h-[58px] w-full items-center gap-4 px-1.5 text-left active:bg-slate-200/50 dark:active:bg-white/[0.04] rounded-xl transition-colors cursor-pointer"
                >
                  <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-teal-500/15 text-teal-400">
                    <Layers className="h-5 w-5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[14px] font-medium text-slate-900 dark:text-[#f2f3f5]">
                      Desteklenen Office Formatları
                    </p>
                    <p className="text-xs text-slate-500 dark:text-[#8f949e]">
                      {OFFICE_FORMATS.length} uzantı · Word, Excel, PowerPoint, PDF, Access, Outlook
                    </p>
                  </div>
                  <ChevronRight className="h-5 w-5 text-slate-400 shrink-0" />
                </button>

                <button
                  type="button"
                  onClick={onCheckUpdate}
                  className="flex min-h-[58px] w-full items-center gap-4 px-1.5 text-left active:bg-slate-200/50 dark:active:bg-white/[0.04] rounded-xl transition-colors cursor-pointer"
                >
                  <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#f25c43]/15 text-[#f25c43]">
                    <RefreshCw className="h-5 w-5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[14px] font-medium text-slate-900 dark:text-[#f2f3f5]">
                      Uygulama Güncellemesi
                    </p>
                    <p className="font-mono text-[11px] tabular-nums text-slate-500 dark:text-[#8f949e]">
                      {hasUpdate && latestVersion
                        ? `Yeni sürüm hazır: v${latestVersion}`
                        : `Kurulu sürüm: v${getInstalledVersion()}`}
                    </p>
                  </div>
                  <ChevronRight className="h-5 w-5 text-slate-400 shrink-0" />
                </button>
              </div>
            </section>
          </div>

          {/* Right / Recent Files Column */}
          <section className="lg:col-span-5" aria-label="Son dosyalar">
            <div className="flex items-center justify-between px-1 mb-3">
              <h2 className="text-[13px] font-medium text-slate-500 dark:text-[#9ea3ae]">
                Son dosyalar
              </h2>
              <button
                type="button"
                onClick={() => onOpenFilesTab('all')}
                className="text-xs font-medium text-[#f25c43] hover:opacity-80 cursor-pointer"
              >
                Tümünü gör ({files.length})
              </button>
            </div>

            <div className="rounded-2xl bg-white dark:bg-[#1e2024] border border-slate-200/80 dark:border-white/[0.05] divide-y divide-slate-200/70 dark:divide-white/[0.06] overflow-hidden">
              {sortedFiles.slice(0, 6).length > 0 ? (
                sortedFiles.slice(0, 6).map(renderFileRow)
              ) : (
                <div className="py-12 px-6 text-center">
                  <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                    Henüz dosya yok
                  </p>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    Yukarıdan yeni bir dosya oluşturun veya cihazınızdan açın.
                  </p>
                </div>
              )}
            </div>
          </section>
        </div>
      ) : (
        /* Dosyalar (Full Files Library) Mode */
        <div>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between mb-5">
            <div>
              <h1 className="font-display text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
                Dosyalarım
              </h1>
              {compressionStats && files.length > 0 && (
                <p className="mt-1 font-mono text-xs tabular-nums text-slate-500 dark:text-[#8f949e]">
                  {files.length} dosya · Sıkıştırılmış: {formatBytes(compressionStats.compressedBytes)}{' '}
                  (%{compressionStats.savedPercent} tasarruf)
                </p>
              )}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={onExportBackup}
                className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-white dark:bg-[#1e2024] border border-slate-200 dark:border-white/[0.08] px-3.5 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                <Archive className="h-4 w-4" />
                <span>.endz Yedek</span>
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[#f25c43] px-4 text-xs font-semibold text-white hover:bg-[#e04c33] cursor-pointer"
              >
                <Upload className="h-4 w-4" />
                <span>Dosya Aç</span>
              </button>
            </div>
          </div>

          <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between mb-4">
            <div className="flex items-center gap-1 overflow-x-auto no-scrollbar rounded-xl bg-slate-200/70 dark:bg-[#1e2024] p-1">
              {(
                [
                  ['all', 'Tümü'],
                  ['doc', 'Belgeler'],
                  ['sheet', 'E-Tablo'],
                  ['slide', 'Sunular'],
                  ['pdf', 'PDF'],
                  ['office', 'Office'],
                  ['note', 'Notlar'],
                ] as const
              ).map(([key, label]) => {
                const active = filter === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setFilter(key)}
                    className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-3 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      active
                        ? 'bg-white dark:bg-[#2c3038] text-slate-900 dark:text-white shadow-xs'
                        : 'text-slate-600 dark:text-[#9ea3ae] hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <span>{label}</span>
                    <span className="font-mono text-[11px] tabular-nums opacity-60">
                      {counts[key]}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="hidden md:block relative w-72 shrink-0">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Dosya veya uzantı ara..."
                className="w-full rounded-xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#1e2024] py-2 pl-9 pr-3 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:border-[#f25c43] focus:outline-none"
              />
            </div>
          </div>

          {filteredFiles.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 dark:border-white/15 py-16 px-6 text-center">
              <p className="font-display text-base font-semibold text-slate-900 dark:text-white">
                {query.trim() ? 'Aramayla eşleşen dosya bulunamadı' : 'Bu kategoride dosya yok'}
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-[#8f949e]">
                {query.trim()
                  ? 'Farklı bir kelime deneyin veya filtreyi temizleyin.'
                  : 'Cihazınızdan bir dosya seçebilir veya yeni belge oluşturabilirsiniz.'}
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
                className="mt-5 rounded-full bg-[#2563eb] px-5 py-2.5 text-xs font-semibold text-white cursor-pointer"
              >
                {query.trim() ? 'Filtreyi Temizle' : 'Dosya Seç ve Aç'}
              </button>
            </div>
          ) : (
            <div className="rounded-2xl bg-white dark:bg-[#1e2024] border border-slate-200/80 dark:border-white/[0.05] divide-y divide-slate-200/70 dark:divide-white/[0.06] overflow-hidden">
              {filteredFiles.map(renderFileRow)}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

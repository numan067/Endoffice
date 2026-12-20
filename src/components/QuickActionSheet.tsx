import React, { useRef } from 'react';
import { ArchiveRestore, Camera, ChevronRight, FolderUp, X } from 'lucide-react';
import { getAcceptString } from '../utils/officeFormats';
import { DocTileIcon, NoteTileIcon, SheetTileIcon, SlideTileIcon } from './AppIcons';

interface QuickActionSheetProps {
  open: boolean;
  onClose: () => void;
  onCreateFile: (type: 'doc' | 'sheet' | 'slide' | 'note') => void;
  onImportFile: (file: File) => void;
  onScanImage: (file: File) => void;
}

export const QuickActionSheet: React.FC<QuickActionSheetProps> = ({
  open,
  onClose,
  onCreateFile,
  onImportFile,
  onScanImage,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const backupInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);

  if (!open) return null;

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-[2px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Hızlı oluştur veya içe aktar"
    >
      <div
        className="w-full max-w-lg rounded-t-3xl bg-white dark:bg-[#1c1e22] px-5 pt-3 pb-safe text-slate-900 dark:text-[#f2f3f5] shadow-2xl border-t border-slate-200 dark:border-white/[0.08]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-slate-300 dark:bg-white/20" />

        <div className="flex items-center justify-between pb-3">
          <h2 className="font-display text-base font-semibold">Oluştur veya İçe Aktar</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Kapat"
            className="inline-flex h-9 w-9 items-center justify-center rounded-full text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-white/10 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept={`${getAcceptString()},.endz`}
          className="hidden"
          onChange={(e) => {
            const selected = e.target.files?.[0];
            if (selected) {
              onImportFile(selected);
              onClose();
            }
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
            if (selected) {
              onImportFile(selected);
              onClose();
            }
            e.target.value = '';
          }}
        />
        <input
          ref={cameraInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          onChange={(e) => {
            const selected = e.target.files?.[0];
            if (selected) {
              onScanImage(selected);
              onClose();
            }
            e.target.value = '';
          }}
        />

        <div className="grid grid-cols-4 gap-3 rounded-2xl bg-slate-100 dark:bg-[#25282e] p-4">
          <button
            type="button"
            onClick={() => {
              onCreateFile('doc');
              onClose();
            }}
            className="flex flex-col items-center gap-2 py-1 active:scale-95 transition-transform cursor-pointer"
          >
            <DocTileIcon size="md" />
            <span className="text-xs font-medium">Belge</span>
          </button>
          <button
            type="button"
            onClick={() => {
              onCreateFile('slide');
              onClose();
            }}
            className="flex flex-col items-center gap-2 py-1 active:scale-95 transition-transform cursor-pointer"
          >
            <SlideTileIcon size="md" />
            <span className="text-xs font-medium">Sunum</span>
          </button>
          <button
            type="button"
            onClick={() => {
              onCreateFile('sheet');
              onClose();
            }}
            className="flex flex-col items-center gap-2 py-1 active:scale-95 transition-transform cursor-pointer"
          >
            <SheetTileIcon size="md" />
            <span className="text-xs font-medium">E-Tablo</span>
          </button>
          <button
            type="button"
            onClick={() => {
              onCreateFile('note');
              onClose();
            }}
            className="flex flex-col items-center gap-2 py-1 active:scale-95 transition-transform cursor-pointer"
          >
            <NoteTileIcon size="md" />
            <span className="text-xs font-medium">Not</span>
          </button>
        </div>

        <div className="mt-4 divide-y divide-slate-200 dark:divide-white/[0.06] pb-5">
          <button
            type="button"
            onClick={() => cameraInputRef.current?.click()}
            className="flex min-h-[56px] w-full items-center gap-3.5 text-left active:bg-slate-100 dark:active:bg-white/[0.04] rounded-xl px-2 transition-colors cursor-pointer"
          >
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[#f25c43]/15 text-[#f25c43]">
              <Camera className="h-5 w-5" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium">Belge Tara / Fotoğraf Ekle</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Kamera veya galeriden görsel belge oluştur
              </p>
            </div>
            <ChevronRight className="h-4 w-4 text-slate-400" />
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="flex min-h-[56px] w-full items-center gap-3.5 text-left active:bg-slate-100 dark:active:bg-white/[0.04] rounded-xl px-2 transition-colors cursor-pointer"
          >
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-blue-500/15 text-blue-500">
              <FolderUp className="h-5 w-5" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium">Cihazdan Dosya Aç</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Word, Excel, PowerPoint, PDF ve 80+ format
              </p>
            </div>
            <ChevronRight className="h-4 w-4 text-slate-400" />
          </button>

          <button
            type="button"
            onClick={() => backupInputRef.current?.click()}
            className="flex min-h-[56px] w-full items-center gap-3.5 text-left active:bg-slate-100 dark:active:bg-white/[0.04] rounded-xl px-2 transition-colors cursor-pointer"
          >
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-500/15 text-indigo-400">
              <ArchiveRestore className="h-5 w-5" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium">Sıkıştırılmış Yedek Yükle (.endz)</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Kayıtlı çalışma alanı arşivini geri getir
              </p>
            </div>
            <ChevronRight className="h-4 w-4 text-slate-400" />
          </button>
        </div>
      </div>
    </div>
  );
};

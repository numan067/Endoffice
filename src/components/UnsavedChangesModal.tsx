import React from 'react';
import { AlertCircle, Save, Trash2 } from 'lucide-react';

interface UnsavedChangesModalProps {
  open: boolean;
  fileName: string;
  saving?: boolean;
  onSaveAndExit: () => void;
  onDiscardAndExit: () => void;
  onCancel: () => void;
}

export const UnsavedChangesModal: React.FC<UnsavedChangesModalProps> = ({
  open,
  fileName,
  saving = false,
  onSaveAndExit,
  onDiscardAndExit,
  onCancel,
}) => {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 px-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="unsaved-modal-title"
    >
      <div className="w-full max-w-sm rounded-3xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#1e2024] p-6 shadow-2xl">
        <div className="flex items-start gap-3">
          <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-amber-500/15 text-amber-600 dark:text-amber-400">
            <AlertCircle className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <h2
              id="unsaved-modal-title"
              className="font-display text-base font-bold text-slate-900 dark:text-white"
            >
              Değişiklikler kaydedilsin mi?
            </h2>
            <p className="mt-1 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
              <span className="font-medium text-slate-900 dark:text-slate-200 break-words">
                {fileName}
              </span>{' '}
              dosyasında kaydedilmemiş değişiklikler var. Çıkmadan önce üzerine kaydetmek ister
              misiniz?
            </p>
          </div>
        </div>

        <div className="mt-6 flex flex-col gap-2">
          <button
            type="button"
            disabled={saving}
            onClick={onSaveAndExit}
            className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-full bg-[#2563eb] px-4 text-sm font-semibold text-white hover:bg-[#1d4ed8] disabled:opacity-60 cursor-pointer"
          >
            <Save className="h-4 w-4" />
            {saving ? 'Kaydediliyor...' : 'Kaydet ve Çık'}
          </button>

          <button
            type="button"
            disabled={saving}
            onClick={onDiscardAndExit}
            className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full bg-red-500/10 px-4 text-sm font-semibold text-red-600 dark:text-red-400 hover:bg-red-500/20 disabled:opacity-60 cursor-pointer"
          >
            <Trash2 className="h-4 w-4" />
            Kaydetmeden Çık
          </button>

          <button
            type="button"
            disabled={saving}
            onClick={onCancel}
            className="flex min-h-[42px] w-full items-center justify-center rounded-full text-sm font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5 cursor-pointer"
          >
            Düzenlemeye Dön
          </button>
        </div>
      </div>
    </div>
  );
};

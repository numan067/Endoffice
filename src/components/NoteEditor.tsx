import React, { useEffect, useImperativeHandle, useState } from 'react';
import { ChevronLeft, Pin, Plus, Save, Trash2 } from 'lucide-react';
import { ChecklistItem, NoteData, OfficeFile } from '../types';
import { createId } from '../utils/storage';
import { saveFileOverOriginal } from '../utils/saveOverOriginal';
import { EditorImperativeHandle } from './PdfViewer';

interface NoteEditorProps {
  file: OfficeFile;
  onChange: (updated: OfficeFile) => void;
  onBack: () => void;
  onNotify: (text: string, tone?: 'neutral' | 'success' | 'error') => void;
  onDirtyChange?: (dirty: boolean) => void;
  editorRef?: React.Ref<EditorImperativeHandle>;
}

export const NoteEditor: React.FC<NoteEditorProps> = ({
  file,
  onChange,
  onBack,
  onNotify,
  onDirtyChange,
  editorRef,
}) => {
  const [title, setTitle] = useState(file.title);
  const [note, setNote] = useState<NoteData>(
    file.note ?? { pinned: false, tag: 'Genel', body: '', checklist: [] },
  );
  const [newItemText, setNewItemText] = useState('');
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setTitle(file.title);
    setNote(file.note ?? { pinned: false, tag: 'Genel', body: '', checklist: [] });
    setNewItemText('');
    setDirty(false);
  }, [file.id]);

  useEffect(() => {
    onDirtyChange?.(dirty);
  }, [dirty, onDirtyChange]);

  const updateDraft = (nextNote: NoteData, nextTitle = title) => {
    setNote(nextNote);
    setTitle(nextTitle);
    setDirty(true);
  };

  const handleSave = async (): Promise<boolean> => {
    setSaving(true);
    try {
      const updatedFile: OfficeFile = {
        ...file,
        title: title.trim() || 'Adsız Not',
        updatedAt: new Date().toISOString(),
        note,
      };
      onChange(updatedFile);
      const res = await saveFileOverOriginal(updatedFile);
      setDirty(false);
      onNotify(res.message, 'success');
      return true;
    } catch {
      onNotify('Not kaydedilirken hata oluştu.', 'error');
      return false;
    } finally {
      setSaving(false);
    }
  };

  const handleDiscard = () => {
    setTitle(file.title);
    setNote(file.note ?? { pinned: false, tag: 'Genel', body: '', checklist: [] });
    setNewItemText('');
    setDirty(false);
  };

  useImperativeHandle(editorRef, () => ({
    save: handleSave,
    discard: handleDiscard,
    isDirty: () => dirty,
  }));

  const addChecklistItem = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newItemText.trim();
    if (!trimmed) return;
    const item: ChecklistItem = { id: createId('chk'), text: trimmed, done: false };
    updateDraft({ ...note, checklist: [...note.checklist, item] });
    setNewItemText('');
  };

  const toggleItem = (id: string) => {
    updateDraft({
      ...note,
      checklist: note.checklist.map((item) =>
        item.id === id ? { ...item, done: !item.done } : item,
      ),
    });
  };

  const removeItem = (id: string) => {
    updateDraft({
      ...note,
      checklist: note.checklist.filter((item) => item.id !== id),
    });
  };

  const completedCount = note.checklist.filter((i) => i.done).length;

  return (
    <div className="flex h-[100dvh] flex-col bg-slate-50 dark:bg-[#141518] pt-safe pb-safe">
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
              {title || 'Notlar'}
            </span>
            {dirty && (
              <span className="block text-[10px] font-medium text-amber-600 dark:text-amber-400">
                Kaydedilmemiş değişiklik
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => updateDraft({ ...note, pinned: !note.pinned })}
            className={`inline-flex h-9 items-center gap-1 rounded-full border px-2.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
              note.pinned
                ? 'border-amber-500 bg-amber-500/15 text-amber-600 dark:text-amber-400'
                : 'border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10'
            }`}
            aria-label={note.pinned ? 'Sabitlemeyi kaldır' : 'Sabitle'}
          >
            <Pin className="h-3.5 w-3.5" />
          </button>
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
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-6 sm:py-10">
        <div className="mx-auto max-w-2xl rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#1e2024] p-6 sm:p-10">
          <div className="mb-3 flex items-center justify-end">
            <input
              type="text"
              value={note.tag}
              onChange={(e) => updateDraft({ ...note, tag: e.target.value })}
              aria-label="Etiket"
              placeholder="Etiket"
              className="w-28 rounded-full border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#141518] px-3 py-1 text-xs text-slate-700 dark:text-slate-200 focus:border-blue-600 focus:outline-none"
            />
          </div>
          <input
            type="text"
            value={title}
            onChange={(e) => updateDraft(note, e.target.value)}
            placeholder="Not başlığı"
            className="w-full bg-transparent font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none"
          />

          <textarea
            value={note.body}
            onChange={(e) => updateDraft({ ...note, body: e.target.value })}
            rows={8}
            placeholder="Düşüncelerinizi, toplantı özetinizi veya hızlı notunuzu yazın..."
            className="mt-5 w-full resize-y bg-transparent text-[15px] leading-relaxed text-slate-700 dark:text-slate-200 placeholder:text-slate-400 focus:outline-none"
          />

          <div className="mt-8 border-t border-slate-200 dark:border-white/10 pt-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                Kontrol Listesi
              </h2>
              {note.checklist.length > 0 && (
                <span className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                  {completedCount} / {note.checklist.length} tamamlandı
                </span>
              )}
            </div>

            <div className="space-y-2">
              {note.checklist.map((item) => (
                <div
                  key={item.id}
                  className="group flex items-center gap-3 rounded-lg px-2 py-1.5 hover:bg-slate-50 dark:hover:bg-white/5 transition-colors"
                >
                  <input
                    type="checkbox"
                    checked={item.done}
                    onChange={() => toggleItem(item.id)}
                    className="h-4 w-4 rounded border-slate-300 dark:border-slate-600 accent-blue-600 cursor-pointer"
                  />
                  <span
                    className={`flex-1 text-sm ${
                      item.done
                        ? 'line-through text-slate-400 dark:text-slate-500'
                        : 'text-slate-800 dark:text-slate-200'
                    }`}
                  >
                    {item.text}
                  </span>
                  <button
                    type="button"
                    onClick={() => removeItem(item.id)}
                    aria-label="Maddeyi sil"
                    className="rounded p-1 text-slate-400 hover:text-red-500 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>

            <form onSubmit={addChecklistItem} className="mt-4 flex items-center gap-2">
              <input
                type="text"
                value={newItemText}
                onChange={(e) => setNewItemText(e.target.value)}
                placeholder="Yeni görev maddesi ekle..."
                className="flex-1 rounded-full border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#141518] px-4 py-2 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-full bg-slate-900 dark:bg-white px-4 py-2 text-xs font-semibold text-white dark:text-slate-900 whitespace-nowrap cursor-pointer"
              >
                <Plus className="h-4 w-4" />
                Ekle
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
};

import React, { useEffect, useState } from 'react';
import { ChevronLeft, Pin, Plus, Trash2 } from 'lucide-react';
import { ChecklistItem, NoteData, OfficeFile } from '../types';
import { createId } from '../utils/storage';

interface NoteEditorProps {
  file: OfficeFile;
  onChange: (updated: OfficeFile) => void;
  onBack: () => void;
}

export const NoteEditor: React.FC<NoteEditorProps> = ({ file, onChange, onBack }) => {
  const [title, setTitle] = useState(file.title);
  const [note, setNote] = useState<NoteData>(
    file.note ?? { pinned: false, tag: 'Genel', body: '', checklist: [] },
  );
  const [newItemText, setNewItemText] = useState('');

  useEffect(() => {
    setTitle(file.title);
    setNote(file.note ?? { pinned: false, tag: 'Genel', body: '', checklist: [] });
    setNewItemText('');
  }, [file.id]);

  const persist = (nextNote: NoteData, nextTitle = title) => {
    setNote(nextNote);
    onChange({
      ...file,
      title: nextTitle,
      updatedAt: new Date().toISOString(),
      note: nextNote,
    });
  };

  const addChecklistItem = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newItemText.trim();
    if (!trimmed) return;
    const item: ChecklistItem = { id: createId('chk'), text: trimmed, done: false };
    persist({ ...note, checklist: [...note.checklist, item] });
    setNewItemText('');
  };

  const toggleItem = (id: string) => {
    persist({
      ...note,
      checklist: note.checklist.map((item) =>
        item.id === id ? { ...item, done: !item.done } : item,
      ),
    });
  };

  const removeItem = (id: string) => {
    persist({
      ...note,
      checklist: note.checklist.filter((item) => item.id !== id),
    });
  };

  const completedCount = note.checklist.filter((i) => i.done).length;

  return (
    <div className="flex h-[calc(100vh-57px)] flex-col bg-slate-50 dark:bg-slate-950 pb-16 md:pb-0">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-2.5">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1 rounded-md px-2 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ChevronLeft className="h-4 w-4" />
            Ana Sayfa
          </button>
          <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
            /
          </span>
          <span className="text-xs text-slate-500 dark:text-slate-400">Notlar</span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <input
            type="text"
            value={note.tag}
            onChange={(e) => persist({ ...note, tag: e.target.value })}
            aria-label="Etiket"
            placeholder="Etiket"
            className="w-28 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs text-slate-700 dark:text-slate-200 focus:border-blue-600 focus:outline-none"
          />
          <button
            type="button"
            onClick={() => persist({ ...note, pinned: !note.pinned })}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
              note.pinned
                ? 'border-slate-900 dark:border-slate-100 bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900'
                : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <Pin className="h-3.5 w-3.5" />
            {note.pinned ? 'Sabitlendi' : 'Sabitle'}
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-10">
        <div className="mx-auto max-w-2xl rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 sm:p-10">
          <input
            type="text"
            value={title}
            onChange={(e) => {
              setTitle(e.target.value);
              persist(note, e.target.value);
            }}
            placeholder="Not başlığı"
            className="w-full bg-transparent font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none"
          />

          <textarea
            value={note.body}
            onChange={(e) => persist({ ...note, body: e.target.value })}
            rows={6}
            placeholder="Düşüncelerinizi, toplantı özetinizi veya hızlı notunuzu yazın..."
            className="mt-5 w-full resize-y bg-transparent text-[15px] leading-relaxed text-slate-700 dark:text-slate-200 placeholder:text-slate-400 focus:outline-none"
          />

          <div className="mt-8 border-t border-slate-200 dark:border-slate-800 pt-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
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
                  className="group flex items-center gap-3 rounded-lg px-2 py-1.5 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors"
                >
                  <input
                    type="checkbox"
                    checked={item.done}
                    onChange={() => toggleItem(item.id)}
                    className="h-4 w-4 rounded border-slate-300 dark:border-slate-600 accent-slate-900 dark:accent-slate-100 cursor-pointer"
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
                    className="rounded p-1 text-slate-400 opacity-0 group-hover:opacity-100 hover:text-red-600 transition-opacity cursor-pointer"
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
                className="flex-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 dark:bg-slate-100 px-3.5 py-2 text-xs font-medium text-white dark:text-slate-900 hover:bg-slate-800 dark:hover:bg-slate-200 transition-colors whitespace-nowrap cursor-pointer"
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

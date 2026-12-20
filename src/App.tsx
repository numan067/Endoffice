import React, { useEffect, useState } from 'react';
import { Moon, Sun } from 'lucide-react';
import { AppModule, FileType, OfficeFile, ToastMessage } from './types';
import {
  createId,
  createNewFile,
  loadFiles,
  loadTheme,
  nowIso,
  saveFiles,
  saveTheme,
} from './utils/storage';
import { csvToSheet } from './utils/formula';
import { plainTextToHtml, sanitizeHtml } from './utils/fileIo';
import { WorkspaceHome } from './components/WorkspaceHome';
import { DocEditor } from './components/DocEditor';
import { SheetEditor } from './components/SheetEditor';
import { SlideEditor } from './components/SlideEditor';
import { NoteEditor } from './components/NoteEditor';

const NAV_ITEMS: Array<{ id: AppModule; label: string }> = [
  { id: 'home', label: 'Ana Sayfa' },
  { id: 'docs', label: 'Belgeler' },
  { id: 'sheets', label: 'Tablolar' },
  { id: 'slides', label: 'Sunumlar' },
  { id: 'notes', label: 'Notlar' },
];

const MODULE_TO_TYPE: Record<Exclude<AppModule, 'home'>, FileType> = {
  docs: 'doc',
  sheets: 'sheet',
  slides: 'slide',
  notes: 'note',
};

const TYPE_TO_MODULE: Record<FileType, AppModule> = {
  doc: 'docs',
  sheet: 'sheets',
  slide: 'slides',
  note: 'notes',
};

export const App: React.FC = () => {
  const [files, setFiles] = useState<OfficeFile[]>(() => loadFiles());
  const [activeModule, setActiveModule] = useState<AppModule>('home');
  const [activeFileId, setActiveFileId] = useState<string | null>(null);
  const [theme, setTheme] = useState<'light' | 'dark'>(() => loadTheme());
  const [toast, setToast] = useState<ToastMessage | null>(null);

  useEffect(() => {
    saveFiles(files);
  }, [files]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    saveTheme(theme);
  }, [theme]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 2800);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const notify = (text: string, tone: ToastMessage['tone'] = 'neutral') => {
    setToast({ id: createId('t'), text, tone });
  };

  const activeFile = files.find((f) => f.id === activeFileId) ?? null;

  const openFile = (id: string) => {
    const target = files.find((f) => f.id === id);
    if (!target) return;
    setActiveFileId(id);
    setActiveModule(TYPE_TO_MODULE[target.type]);
  };

  const handleCreateFile = (type: FileType) => {
    const created = createNewFile(type);
    setFiles((prev) => [created, ...prev]);
    setActiveFileId(created.id);
    setActiveModule(TYPE_TO_MODULE[type]);
  };

  const handleNavClick = (mod: AppModule) => {
    if (mod === 'home') {
      setActiveModule('home');
      setActiveFileId(null);
      return;
    }
    const type = MODULE_TO_TYPE[mod];
    const existing = [...files]
      .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
      .find((f) => f.type === type);
    if (existing) {
      setActiveFileId(existing.id);
      setActiveModule(mod);
    } else {
      handleCreateFile(type);
    }
  };

  const handleUpdateFile = (updated: OfficeFile) => {
    setFiles((prev) => prev.map((f) => (f.id === updated.id ? updated : f)));
  };

  const handleRenameFile = (id: string, title: string) => {
    setFiles((prev) =>
      prev.map((f) =>
        f.id === id ? { ...f, title, updatedAt: nowIso() } : f,
      ),
    );
    notify('Dosya adı güncellendi.', 'success');
  };

  const handleDuplicateFile = (id: string) => {
    const source = files.find((f) => f.id === id);
    if (!source) return;
    const copy: OfficeFile = {
      ...JSON.parse(JSON.stringify(source)),
      id: createId(source.type),
      title: `${source.title} (Kopya)`,
      updatedAt: nowIso(),
    };
    setFiles((prev) => [copy, ...prev]);
    notify('Dosya çoğaltıldı.', 'success');
  };

  const handleDeleteFile = (id: string) => {
    setFiles((prev) => prev.filter((f) => f.id !== id));
    if (activeFileId === id) {
      setActiveFileId(null);
      setActiveModule('home');
    }
    notify('Dosya silindi.');
  };

  const handleImportFile = (rawFile: File) => {
    const ext = rawFile.name.split('.').pop()?.toLowerCase() ?? '';
    const baseTitle = rawFile.name.replace(/\.[^.]+$/, '') || 'İçe Aktarılan Dosya';
    const reader = new FileReader();
    reader.onload = () => {
      const content = String(reader.result ?? '');
      if (ext === 'csv') {
        const importedSheet: OfficeFile = {
          id: createId('sheet'),
          title: baseTitle,
          type: 'sheet',
          updatedAt: nowIso(),
          sheet: csvToSheet(content),
        };
        setFiles((prev) => [importedSheet, ...prev]);
        setActiveFileId(importedSheet.id);
        setActiveModule('sheets');
        notify('CSV tablosu içe aktarıldı.', 'success');
        return;
      }

      const html =
        ext === 'html' || ext === 'htm'
          ? sanitizeHtml(content)
          : plainTextToHtml(content);

      const importedDoc: OfficeFile = {
        id: createId('doc'),
        title: baseTitle,
        type: 'doc',
        updatedAt: nowIso(),
        doc: { html },
      };
      setFiles((prev) => [importedDoc, ...prev]);
      setActiveFileId(importedDoc.id);
      setActiveModule('docs');
      notify('Belge içe aktarıldı.', 'success');
    };
    reader.onerror = () => {
      notify('Dosya okunamadı.', 'error');
    };
    reader.readAsText(rawFile, 'utf-8');
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      {/* Three-Zone Top Navigation Bar */}
      <header className="no-print sticky top-0 z-30 flex h-[57px] items-center justify-between gap-8 border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 px-6 backdrop-blur-xs">
        <button
          type="button"
          onClick={() => handleNavClick('home')}
          className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap shrink-0 cursor-pointer"
        >
          ENDoffice
        </button>

        <nav className="hidden md:flex items-center gap-6" aria-label="Uygulama modülleri">
          {NAV_ITEMS.map((item) => {
            const active = activeModule === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavClick(item.id)}
                className={`text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer pb-0.5 ${
                  active
                    ? 'text-blue-700 dark:text-blue-400 border-b-2 border-blue-700 dark:border-blue-400'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setTheme((prev) => (prev === 'light' ? 'dark' : 'light'))}
            aria-label={theme === 'light' ? 'Koyu temaya geç' : 'Açık temaya geç'}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            {theme === 'light' ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
          </button>
        </div>
      </header>

      {/* Main Content Area */}
      <main>
        {activeModule === 'home' || !activeFile ? (
          <WorkspaceHome
            files={files}
            onOpenFile={openFile}
            onCreateFile={handleCreateFile}
            onRenameFile={handleRenameFile}
            onDuplicateFile={handleDuplicateFile}
            onDeleteFile={handleDeleteFile}
            onImportFile={handleImportFile}
          />
        ) : activeFile.type === 'doc' ? (
          <DocEditor
            file={activeFile}
            onChange={handleUpdateFile}
            onBack={() => handleNavClick('home')}
            onNotify={notify}
          />
        ) : activeFile.type === 'sheet' ? (
          <SheetEditor
            file={activeFile}
            onChange={handleUpdateFile}
            onBack={() => handleNavClick('home')}
            onNotify={notify}
          />
        ) : activeFile.type === 'slide' ? (
          <SlideEditor
            file={activeFile}
            onChange={handleUpdateFile}
            onBack={() => handleNavClick('home')}
          />
        ) : (
          <NoteEditor
            file={activeFile}
            onChange={handleUpdateFile}
            onBack={() => handleNavClick('home')}
          />
        )}
      </main>

      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          className={`no-print fixed bottom-5 right-5 z-50 rounded-lg border px-4 py-2.5 text-sm font-medium shadow-sm ${
            toast.tone === 'error'
              ? 'border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950 text-red-800 dark:text-red-200'
              : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100'
          }`}
        >
          {toast.text}
        </div>
      )}
    </div>
  );
};

export default App;

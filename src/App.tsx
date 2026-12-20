import React, { useEffect, useRef, useState } from 'react';
import { User, onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import {
  CheckSquare,
  FileSpreadsheet,
  FileText,
  Home,
  Layers,
  Moon,
  Presentation,
  Sun,
} from 'lucide-react';
import { AppModule, FileType, OfficeFile, ToastMessage } from './types';
import { auth, googleProvider } from './firebase';
import {
  deleteCloudFile,
  ensureCloudBlobCached,
  ensureUserProfile,
  loadCloudFiles,
  saveCloudFile,
} from './utils/cloudSync';
import {
  createId,
  createNewFile,
  loadFiles,
  loadTheme,
  nowIso,
  saveFiles,
  saveTheme,
} from './utils/storage';
import { deleteBlob } from './utils/blobStore';
import { importAnyOfficeFile } from './utils/officeParsers';
import { exportCompressedBackup, importCompressedBackup } from './utils/compression';
import { formatBytes } from './utils/officeFormats';
import { WorkspaceHome } from './components/WorkspaceHome';
import { DocEditor } from './components/DocEditor';
import { SheetEditor } from './components/SheetEditor';
import { SlideEditor } from './components/SlideEditor';
import { NoteEditor } from './components/NoteEditor';
import { PdfViewer } from './components/PdfViewer';
import { UniversalInspector } from './components/UniversalInspector';
import { FormatsDirectory } from './components/FormatsDirectory';
import { PWAInstallButton } from './components/PWAInstallButton';
import { OfflineIndicator } from './components/OfflineIndicator';
import { AccountMenu } from './components/AccountMenu';
import { UpdateBanner } from './components/UpdateBanner';
import { AdminReleaseModal } from './components/AdminReleaseModal';
import { useRegisterSW } from 'virtual:pwa-register/react';
import {
  AppReleaseInfo,
  applyInAppUpdate,
  compareSemver,
  getInstalledVersion,
  subscribeToRelease,
} from './utils/releaseManager';

const NAV_ITEMS: Array<{
  id: AppModule;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'home', label: 'Ana Sayfa', icon: Home },
  { id: 'docs', label: 'Belgeler', icon: FileText },
  { id: 'sheets', label: 'Tablolar', icon: FileSpreadsheet },
  { id: 'slides', label: 'Sunumlar', icon: Presentation },
  { id: 'notes', label: 'Notlar', icon: CheckSquare },
  { id: 'formats', label: 'Formatlar', icon: Layers },
];

const MODULE_TO_TYPE: Record<'docs' | 'sheets' | 'slides' | 'notes', 'doc' | 'sheet' | 'slide' | 'note'> = {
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
  pdf: 'pdf',
  office: 'viewer',
};

export const App: React.FC = () => {
  const [files, setFiles] = useState<OfficeFile[]>(() => loadFiles());
  const [activeModule, setActiveModule] = useState<AppModule>('home');
  const [activeFileId, setActiveFileId] = useState<string | null>(null);
  const [theme, setTheme] = useState<'light' | 'dark'>(() => loadTheme());
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [importing, setImporting] = useState(false);

  // Firebase Auth & Compressed Cloud Sync State
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [cloudStats, setCloudStats] = useState<{
    originalBytes: number;
    compressedBytes: number;
  } | null>(null);

  // Real-Time In-App Update & Admin Release State
  const [latestRelease, setLatestRelease] = useState<AppReleaseInfo | null>(null);
  const [dismissedVersion, setDismissedVersion] = useState<string | null>(null);
  const [adminModalOpen, setAdminModalOpen] = useState(false);

  const {
    needRefresh: [swNeedRefresh, setSwNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW();

  const syncTimersRef = useRef<Map<string, number>>(new Map());

  useEffect(() => {
    saveFiles(files);
  }, [files]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    saveTheme(theme);
  }, [theme]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 3400);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const notify = (text: string, tone: ToastMessage['tone'] = 'neutral') => {
    setToast({ id: createId('t'), text, tone });
  };

  const pullCloudFiles = async (uid: string, showToast = false) => {
    setSyncing(true);
    try {
      const summary = await loadCloudFiles(uid);
      setCloudStats({
        originalBytes: summary.totalOriginalBytes,
        compressedBytes: summary.totalCompressedBytes,
      });

      if (summary.files.length > 0) {
        setFiles((prev) => {
          const map = new Map<string, OfficeFile>();
          for (const f of prev) map.set(f.id, f);
          for (const cf of summary.files) {
            const existing = map.get(cf.id);
            if (
              !existing ||
              new Date(cf.updatedAt).getTime() >= new Date(existing.updatedAt).getTime()
            ) {
              map.set(cf.id, cf);
            }
          }
          return Array.from(map.values());
        });
      }

      if (showToast) {
        notify(`${summary.files.length} dosya buluttan eşitlendi.`, 'success');
      }
    } catch {
      if (showToast) {
        notify('Bulut dosyaları alınamadı.', 'error');
      }
    } finally {
      setSyncing(false);
    }
  };

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      setUser(currentUser);
      setAuthReady(true);
      if (currentUser) {
        try {
          await ensureUserProfile(currentUser);
          await pullCloudFiles(currentUser.uid, false);
        } catch {
          // Handled inside cloudSync / ErrorBoundary
        }
      } else {
        setCloudStats(null);
      }
    });
    return () => {
      unsubscribe();
      for (const timer of syncTimersRef.current.values()) {
        window.clearTimeout(timer);
      }
    };
  }, []);

  useEffect(() => {
    const unsubscribe = subscribeToRelease((release) => {
      setLatestRelease(release);
    });
    return () => unsubscribe();
  }, []);

  const installedVersion = getInstalledVersion();
  const hasNewRemoteRelease = Boolean(
    latestRelease && compareSemver(latestRelease.version, installedVersion) > 0,
  );
  const showUpdateBanner =
    (hasNewRemoteRelease &&
      (latestRelease?.forceUpdate || dismissedVersion !== latestRelease?.version)) ||
    (swNeedRefresh && dismissedVersion !== 'sw');

  const handleApplyUpdate = async () => {
    await applyInAppUpdate(
      hasNewRemoteRelease ? latestRelease?.version ?? null : null,
      swNeedRefresh ? updateServiceWorker : undefined,
    );
  };

  const scheduleCloudSave = (file: OfficeFile, includeBinaryChunks = false) => {
    const uid = auth.currentUser?.uid;
    if (!uid) return;
    const prevTimer = syncTimersRef.current.get(file.id);
    if (prevTimer) window.clearTimeout(prevTimer);

    const timer = window.setTimeout(async () => {
      syncTimersRef.current.delete(file.id);
      try {
        const res = await saveCloudFile(uid, file, includeBinaryChunks);
        setCloudStats((prev) => ({
          originalBytes: (prev?.originalBytes ?? 0) + res.originalBytes,
          compressedBytes: (prev?.compressedBytes ?? 0) + res.compressedBytes,
        }));
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Bulut kaydı başarısız.';
        notify(msg, 'error');
      }
    }, includeBinaryChunks ? 200 : 1500);

    syncTimersRef.current.set(file.id, timer);
  };

  const handleSignIn = async () => {
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      notify(`Hoş geldiniz, ${cred.user.displayName || cred.user.email}.`, 'success');
    } catch {
      notify('Google girişi iptal edildi veya tamamlanamadı.', 'error');
    }
  };

  const handleSignOut = async () => {
    try {
      await signOut(auth);
      notify('Hesaptan çıkış yapıldı.');
    } catch {
      notify('Çıkış yapılırken hata oluştu.', 'error');
    }
  };

  const handleUploadLocalAll = async () => {
    if (!user) return;
    setSyncing(true);
    let totalOrig = 0;
    let totalComp = 0;
    let uploaded = 0;
    try {
      for (const file of files) {
        const hasBlob = Boolean(file.pdf?.blobKey || file.office?.blobKey);
        const res = await saveCloudFile(user.uid, file, hasBlob);
        totalOrig += res.originalBytes;
        totalComp += res.compressedBytes;
        uploaded += 1;
      }
      setCloudStats({ originalBytes: totalOrig, compressedBytes: totalComp });
      const saved =
        totalOrig === 0
          ? 0
          : Math.max(0, Math.round(((totalOrig - totalComp) / totalOrig) * 100));
      notify(
        `${uploaded} dosya sıkıştırılıp yüklendi: ${formatBytes(totalOrig)} → ${formatBytes(totalComp)} (%${saved} tasarruf)`,
        'success',
      );
    } catch {
      notify('Bazı dosyalar buluta yüklenemedi.', 'error');
    } finally {
      setSyncing(false);
    }
  };

  const activeFile = files.find((f) => f.id === activeFileId) ?? null;

  const openFile = async (id: string) => {
    const target = files.find((f) => f.id === id);
    if (!target) return;

    if (user && (target.pdf?.blobKey || target.office?.blobKey)) {
      setImporting(true);
      try {
        await ensureCloudBlobCached(user.uid, target);
      } catch {
        // Proceed with local cache fallback message in viewer
      } finally {
        setImporting(false);
      }
    }

    setActiveFileId(id);
    setActiveModule(TYPE_TO_MODULE[target.type]);
  };

  const handleCreateFile = (type: 'doc' | 'sheet' | 'slide' | 'note') => {
    const created = createNewFile(type);
    setFiles((prev) => [created, ...prev]);
    setActiveFileId(created.id);
    setActiveModule(TYPE_TO_MODULE[type]);
    scheduleCloudSave(created, false);
  };

  const handleNavClick = (mod: AppModule) => {
    if (mod === 'home') {
      setActiveModule('home');
      setActiveFileId(null);
      return;
    }
    if (mod === 'formats') {
      setActiveModule('formats');
      setActiveFileId(null);
      return;
    }
    if (mod === 'pdf' || mod === 'viewer') return;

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
    scheduleCloudSave(updated, false);
  };

  const handleRenameFile = (id: string, title: string) => {
    let renamed: OfficeFile | null = null;
    setFiles((prev) =>
      prev.map((f) => {
        if (f.id === id) {
          renamed = { ...f, title, updatedAt: nowIso() };
          return renamed;
        }
        return f;
      }),
    );
    if (renamed) scheduleCloudSave(renamed, false);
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
    scheduleCloudSave(copy, false);
    notify('Dosya çoğaltıldı.', 'success');
  };

  const handleDeleteFile = (id: string) => {
    const target = files.find((f) => f.id === id);
    if (target?.pdf?.blobKey) {
      void deleteBlob(target.pdf.blobKey);
    }
    if (target?.office?.blobKey) {
      void deleteBlob(target.office.blobKey);
    }
    setFiles((prev) => prev.filter((f) => f.id !== id));
    if (activeFileId === id) {
      setActiveFileId(null);
      setActiveModule('home');
    }
    if (user) {
      void deleteCloudFile(user.uid, id).catch(() => {
        notify('Bulut dosyası silinirken hata oluştu.', 'error');
      });
    }
    notify('Dosya silindi.');
  };

  const handleImportFile = async (rawFile: File) => {
    setImporting(true);
    try {
      if (rawFile.name.toLowerCase().endsWith('.endz')) {
        const restored = await importCompressedBackup(rawFile);
        setFiles((prev) => {
          const existingIds = new Set(prev.map((p) => p.id));
          return [...restored.filter((r) => !existingIds.has(r.id)), ...prev];
        });
        notify(`${restored.length} dosya sıkıştırılmış yedekten yüklendi.`, 'success');
        return;
      }
      const parsed = await importAnyOfficeFile(rawFile);
      setFiles((prev) => [parsed, ...prev]);
      setActiveFileId(parsed.id);
      setActiveModule(TYPE_TO_MODULE[parsed.type]);
      if (user) {
        scheduleCloudSave(parsed, Boolean(parsed.pdf?.blobKey || parsed.office?.blobKey));
      }
      notify(`${rawFile.name} açıldı.`, 'success');
    } catch {
      notify('Dosya açılırken bir hata oluştu.', 'error');
    } finally {
      setImporting(false);
    }
  };

  const handleExportBackup = async () => {
    try {
      const { blob, filename, stats } = await exportCompressedBackup(files);
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      notify(
        `Sıkıştırıldı: ${formatBytes(stats.originalBytes)} → ${formatBytes(stats.compressedBytes)} (%${stats.savedPercent} tasarruf)`,
        'success',
      );
    } catch {
      notify('Sıkıştırılmış yedek oluşturulamadı.', 'error');
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      {/* Three-Zone Top Navigation Bar */}
      <header className="no-print sticky top-0 z-30 flex h-[57px] items-center justify-between gap-3 sm:gap-6 border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 px-3 sm:px-6 backdrop-blur-xs">
        <button
          type="button"
          onClick={() => handleNavClick('home')}
          aria-label="ENDoffice Ana Sayfa"
          className="inline-flex items-center rounded-md bg-white px-1.5 py-0.5 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <img
            src="/endoffice-logo.png"
            alt="ENDoffice"
            className="h-8 w-auto object-contain"
          />
        </button>

        <nav className="hidden md:flex items-center gap-5 lg:gap-6" aria-label="Uygulama modülleri">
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

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <PWAInstallButton />
          <AccountMenu
            user={user}
            authReady={authReady}
            syncing={syncing}
            cloudStats={cloudStats}
            onSignIn={() => void handleSignIn()}
            onSignOut={() => void handleSignOut()}
            onSyncNow={() => user && void pullCloudFiles(user.uid, true)}
            onUploadLocalAll={() => void handleUploadLocalAll()}
            onOpenAdminRelease={() => setAdminModalOpen(true)}
          />
          <button
            type="button"
            onClick={() => setTheme((prev) => (prev === 'light' ? 'dark' : 'light'))}
            aria-label={theme === 'light' ? 'Koyu temaya geç' : 'Açık temaya geç'}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
          >
            {theme === 'light' ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
          </button>
        </div>
      </header>

      {/* Main Content Area */}
      <main>
        {activeModule === 'formats' ? (
          <FormatsDirectory
            onBack={() => handleNavClick('home')}
            onImportFile={handleImportFile}
          />
        ) : activeModule === 'home' || !activeFile ? (
          <WorkspaceHome
            files={files}
            onOpenFile={(id) => void openFile(id)}
            onCreateFile={handleCreateFile}
            onRenameFile={handleRenameFile}
            onDuplicateFile={handleDuplicateFile}
            onDeleteFile={handleDeleteFile}
            onImportFile={handleImportFile}
            onOpenFormats={() => handleNavClick('formats')}
            onExportBackup={() => void handleExportBackup()}
          />
        ) : activeFile.type === 'pdf' ? (
          <PdfViewer
            file={activeFile}
            onChange={handleUpdateFile}
            onBack={() => handleNavClick('home')}
            onNotify={notify}
          />
        ) : activeFile.type === 'office' ? (
          <UniversalInspector
            file={activeFile}
            onBack={() => handleNavClick('home')}
            onNotify={notify}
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

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Mobil navigasyon"
        className="no-print fixed bottom-0 left-0 right-0 z-30 flex md:hidden items-center justify-around border-t border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 px-1 py-1 backdrop-blur-xs"
      >
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeModule === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNavClick(item.id)}
              className={`flex min-h-[44px] flex-1 flex-col items-center justify-center gap-0.5 rounded-lg px-1 text-[10px] font-medium transition-colors cursor-pointer ${
                active
                  ? 'text-blue-700 dark:text-blue-400'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <Icon className="h-4 w-4" />
              <span className="truncate">{item.label === 'Ana Sayfa' ? 'Ev' : item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Import Loading Toast */}
      {importing && (
        <div
          role="status"
          className="no-print fixed bottom-20 md:bottom-5 left-1/2 -translate-x-1/2 z-50 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 py-2.5 text-sm font-medium text-slate-900 dark:text-slate-100 shadow-sm"
        >
          Dosya hazırlanıyor...
        </div>
      )}

      <OfflineIndicator />

      {showUpdateBanner && (
        <UpdateBanner
          release={hasNewRemoteRelease ? latestRelease : null}
          swUpdateAvailable={swNeedRefresh}
          onUpdateNow={handleApplyUpdate}
          onDismiss={() => {
            if (hasNewRemoteRelease && latestRelease) {
              setDismissedVersion(latestRelease.version);
            } else {
              setDismissedVersion('sw');
              setSwNeedRefresh(false);
            }
          }}
        />
      )}

      <AdminReleaseModal
        open={adminModalOpen}
        currentRelease={latestRelease}
        onClose={() => setAdminModalOpen(false)}
        onPublished={(ver) => notify(`v${ver} güncellemesi tüm kullanıcılara gönderildi.`, 'success')}
      />

      {/* Toast Notification */}
      {toast && !importing && (
        <div
          role="status"
          className={`no-print fixed bottom-20 md:bottom-5 right-4 sm:right-5 z-50 rounded-lg border px-4 py-2.5 text-sm font-medium shadow-sm ${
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

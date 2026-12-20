import React, { useEffect, useRef, useState } from 'react';
import { User, onAuthStateChanged, signOut } from 'firebase/auth';
import {
  Bell,
  Folder,
  Home,
  LayoutGrid,
  Moon,
  PlusSquare,
  ScanLine,
  Search,
  Sun,
  User as UserIcon,
} from 'lucide-react';
import { AppModule, FileType, OfficeFile, ToastMessage } from './types';
import { auth } from './firebase';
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
import { deleteFileHandle } from './utils/fileHandleStore';
import { importAnyOfficeFile } from './utils/officeParsers';
import { exportCompressedBackup, importCompressedBackup } from './utils/compression';
import { formatBytes } from './utils/officeFormats';
import { escapeHtml } from './utils/fileIo';
import {
  consumePendingNativeFile,
  consumeWebRedirectSignIn,
  getAuthErrorMessage,
  getWebHandoffState,
  handleNativeAuthCallback,
  startGoogleSignIn,
  syncNativeSystemBars,
} from './utils/nativeAuth';
import { WorkspaceHome } from './components/WorkspaceHome';
import { DocEditor } from './components/DocEditor';
import { SheetEditor } from './components/SheetEditor';
import { SlideEditor } from './components/SlideEditor';
import { NoteEditor } from './components/NoteEditor';
import { EditorImperativeHandle, PdfViewer } from './components/PdfViewer';
import { UniversalInspector } from './components/UniversalInspector';
import { FormatsDirectory } from './components/FormatsDirectory';
import { ProfileView } from './components/ProfileView';
import { QuickActionSheet } from './components/QuickActionSheet';
import { WebAuthHandoff } from './components/WebAuthHandoff';
import { PWAInstallButton } from './components/PWAInstallButton';
import { OfflineIndicator } from './components/OfflineIndicator';
import { AccountMenu } from './components/AccountMenu';
import { UpdateBanner } from './components/UpdateBanner';
import { AdminReleaseModal } from './components/AdminReleaseModal';
import { UnsavedChangesModal } from './components/UnsavedChangesModal';
import { useRegisterSW } from 'virtual:pwa-register/react';
import {
  AppReleaseInfo,
  applyInAppUpdate,
  checkGitHubRelease,
  getInstalledVersion,
  isReleaseNewer,
  subscribeToRelease,
} from './utils/releaseManager';

const DESKTOP_NAV: Array<{ id: AppModule; label: string }> = [
  { id: 'home', label: 'Giriş' },
  { id: 'files', label: 'Dosyalar' },
  { id: 'docs', label: 'Belgeler' },
  { id: 'sheets', label: 'Tablolar' },
  { id: 'slides', label: 'Sunular' },
  { id: 'notes', label: 'Notlar' },
  { id: 'formats', label: 'Keşfet' },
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

async function compressImageToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Görsel okunamadı.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Görsel işlenemedi.'));
      img.onload = () => {
        const maxSide = 1400;
        let { width, height } = img;
        if (width > maxSide || height > maxSide) {
          const ratio = Math.min(maxSide / width, maxSide / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', 0.78));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export const App: React.FC = () => {
  const handoffState = getWebHandoffState();
  const [files, setFiles] = useState<OfficeFile[]>(() => loadFiles());
  const [activeModule, setActiveModule] = useState<AppModule>('home');
  const [filesFilter, setFilesFilter] = useState<'all' | FileType>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeFileId, setActiveFileId] = useState<string | null>(null);
  const [theme, setTheme] = useState<'light' | 'dark'>(() => loadTheme());
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [importing, setImporting] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);

  // Firebase Auth & Compressed Cloud Sync State
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [cloudStats, setCloudStats] = useState<{
    originalBytes: number;
    compressedBytes: number;
  } | null>(null);

  // Real-Time In-App Update & Admin Release State (GitHub free + Firestore)
  const [githubRelease, setGithubRelease] = useState<AppReleaseInfo | null>(null);
  const [firebaseRelease, setFirebaseRelease] = useState<AppReleaseInfo | null>(null);
  const [dismissedVersion, setDismissedVersion] = useState<string | null>(null);
  const [adminModalOpen, setAdminModalOpen] = useState(false);

  // Unsaved changes guard state
  const [editorDirty, setEditorDirty] = useState(false);
  const [unsavedModalOpen, setUnsavedModalOpen] = useState(false);
  const [modalSaving, setModalSaving] = useState(false);
  const editorRef = useRef<EditorImperativeHandle | null>(null);
  const pendingExitActionRef = useRef<(() => void) | null>(null);
  const editorDirtyRef = useRef(false);
  const activeFileIdRef = useRef<string | null>(null);
  const activeModuleRef = useRef<AppModule>('home');
  const filesRef = useRef<OfficeFile[]>(files);

  editorDirtyRef.current = editorDirty;
  activeFileIdRef.current = activeFileId;
  activeModuleRef.current = activeModule;
  filesRef.current = files;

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
    syncNativeSystemBars(theme);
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

  // Auth listener + web redirect completion + Android deep-link auth callback
  useEffect(() => {
    if (handoffState) return;

    void consumeWebRedirectSignIn().then((redirectUser) => {
      if (redirectUser) {
        notify(`Hoş geldiniz, ${redirectUser.displayName || redirectUser.email}.`, 'success');
      }
    });

    const processNativeCallback = async (rawUrl: string) => {
      if (!rawUrl) return;
      try {
        const signedInUser = await handleNativeAuthCallback(rawUrl);
        if (signedInUser) {
          notify(`Hoş geldiniz, ${signedInUser.displayName || signedInUser.email}.`, 'success');
        }
      } catch (err) {
        notify(getAuthErrorMessage(err), 'error');
      }
    };

    window.__onEndofficeAuthCallback = (rawUrl: string) => {
      void processNativeCallback(rawUrl);
    };

    const pending = window.EndofficeNative?.consumePendingAuthCallback?.() ?? '';
    if (pending) {
      void processNativeCallback(pending);
    }

    const processIncomingFile = async () => {
      try {
        const incoming = await consumePendingNativeFile();
        if (incoming) {
          await handleImportFile(incoming.file, {
            sourceUri: incoming.sourceUri,
            canWriteOriginal: incoming.canWriteOriginal,
          });
        }
      } catch {
        notify('Dışarıdan gelen dosya açılamadı.', 'error');
      }
    };

    window.__onEndofficeIncomingFile = () => {
      void processIncomingFile();
    };
    void processIncomingFile();

    // Android hardware/gesture Back button bridge
    window.__onEndofficeBackPressed = () => {
      if (sheetOpen) {
        setSheetOpen(false);
        return true;
      }
      if (unsavedModalOpen) {
        setUnsavedModalOpen(false);
        pendingExitActionRef.current = null;
        return true;
      }
      if (activeFileIdRef.current) {
        const isDirtyNow = editorDirtyRef.current || Boolean(editorRef.current?.isDirty());
        if (isDirtyNow) {
          pendingExitActionRef.current = () => {
            setEditorDirty(false);
            setActiveFileId(null);
            setActiveModule('home');
          };
          setUnsavedModalOpen(true);
          return true;
        }
        setActiveFileId(null);
        setActiveModule('home');
        return true;
      }
      if (activeModuleRef.current !== 'home') {
        setActiveModule('home');
        return true;
      }
      return false;
    };

    // Browser beforeunload warning when there are unsaved changes
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (editorDirtyRef.current || editorRef.current?.isDirty()) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);

    // Browser popstate back button guard while editing
    const handlePopState = () => {
      if (activeFileIdRef.current && (editorDirtyRef.current || editorRef.current?.isDirty())) {
        window.history.pushState({ endofficeEditor: true }, '');
        pendingExitActionRef.current = () => {
          setEditorDirty(false);
          setActiveFileId(null);
          setActiveModule('home');
        };
        setUnsavedModalOpen(true);
      }
    };
    window.addEventListener('popstate', handlePopState);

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
      window.removeEventListener('beforeunload', handleBeforeUnload);
      window.removeEventListener('popstate', handlePopState);
      delete window.__onEndofficeAuthCallback;
      delete window.__onEndofficeIncomingFile;
      delete window.__onEndofficeBackPressed;
      for (const timer of syncTimersRef.current.values()) {
        window.clearTimeout(timer);
      }
    };
  }, [handoffState, sheetOpen, unsavedModalOpen]);

  useEffect(() => {
    if (handoffState) return;
    let active = true;
    void checkGitHubRelease().then((rel) => {
      if (active && rel) setGithubRelease(rel);
    });
    const unsubscribe = subscribeToRelease((release) => {
      setFirebaseRelease(release);
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, [handoffState]);

  // Dedicated Chrome Google Sign-In handoff screen when launched from Android APK
  if (handoffState) {
    return <WebAuthHandoff state={handoffState} />;
  }

  const installedVersion = getInstalledVersion();
  const latestRelease =
    githubRelease && isReleaseNewer(githubRelease, installedVersion)
      ? githubRelease
      : firebaseRelease && isReleaseNewer(firebaseRelease, installedVersion)
        ? firebaseRelease
        : githubRelease ?? firebaseRelease;
  const hasNewRemoteRelease = isReleaseNewer(latestRelease, installedVersion);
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

  const handleCheckUpdate = () => {
    notify('GitHub üzerinden güncellemeler kontrol ediliyor...');
    void checkGitHubRelease().then((rel) => {
      if (rel) setGithubRelease(rel);
      const best = rel && isReleaseNewer(rel, installedVersion) ? rel : latestRelease;
      if (isReleaseNewer(best, installedVersion) || swNeedRefresh) {
        setDismissedVersion(null);
        notify(`Yeni güncelleme bulundu: v${best?.version ?? 'yeni'}.`, 'success');
      } else {
        notify(`Uygulamanız güncel (v${installedVersion}).`, 'success');
      }
    });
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
    setSigningIn(true);
    try {
      const res = await startGoogleSignIn();
      if (res.user) {
        notify(`Hoş geldiniz, ${res.user.displayName || res.user.email}.`, 'success');
      } else if (res.handedOffToBrowser) {
        notify('Google girişi için tarayıcı açılıyor...', 'neutral');
      }
    } catch (err) {
      notify(getAuthErrorMessage(err), 'error');
    } finally {
      setSigningIn(false);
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
        `${uploaded} dosya yüklendi: ${formatBytes(totalOrig)} → ${formatBytes(totalComp)} (%${saved} tasarruf)`,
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
        // Proceed with local cache fallback in viewer
      } finally {
        setImporting(false);
      }
    }

    setActiveFileId(id);
    setEditorDirty(false);
    setActiveModule(TYPE_TO_MODULE[target.type]);
    window.history.pushState({ endofficeEditor: true }, '');
  };

  const requestExitEditor = (afterExit: () => void) => {
    const isDirtyNow = editorDirtyRef.current || Boolean(editorRef.current?.isDirty());
    if (isDirtyNow) {
      pendingExitActionRef.current = () => {
        setEditorDirty(false);
        afterExit();
      };
      setUnsavedModalOpen(true);
      return;
    }
    setEditorDirty(false);
    afterExit();
  };

  const handleModalSaveAndExit = async () => {
    setModalSaving(true);
    try {
      const ok = editorRef.current ? await editorRef.current.save() : true;
      if (ok) {
        setUnsavedModalOpen(false);
        setEditorDirty(false);
        const fn = pendingExitActionRef.current;
        pendingExitActionRef.current = null;
        fn?.();
      }
    } finally {
      setModalSaving(false);
    }
  };

  const handleModalDiscardAndExit = () => {
    editorRef.current?.discard();
    setUnsavedModalOpen(false);
    setEditorDirty(false);
    const fn = pendingExitActionRef.current;
    pendingExitActionRef.current = null;
    fn?.();
  };

  const handleCreateFile = (type: 'doc' | 'sheet' | 'slide' | 'note') => {
    const created = createNewFile(type);
    setFiles((prev) => [created, ...prev]);
    setActiveFileId(created.id);
    setActiveModule(TYPE_TO_MODULE[type]);
    scheduleCloudSave(created, false);
  };

  const handleScanImage = async (rawImage: File) => {
    setImporting(true);
    try {
      const dataUrl = await compressImageToDataUrl(rawImage);
      const titleBase = rawImage.name.replace(/\.[^.]+$/, '') || 'Taranan Belge';
      const created: OfficeFile = {
        id: createId('doc'),
        title: titleBase,
        type: 'doc',
        updatedAt: nowIso(),
        doc: {
          html: `<h1>${escapeHtml(titleBase)}</h1><p><img src="${dataUrl}" alt="${escapeHtml(titleBase)}" style="max-width:100%;height:auto;border-radius:8px;" /></p><p></p>`,
        },
      };
      setFiles((prev) => [created, ...prev]);
      setActiveFileId(created.id);
      setActiveModule('docs');
      scheduleCloudSave(created, false);
      notify('Görsel belge olarak eklendi.', 'success');
    } catch {
      notify('Görsel eklenirken hata oluştu.', 'error');
    } finally {
      setImporting(false);
    }
  };

  const handleNavClick = (mod: AppModule, nextFilter: 'all' | FileType = 'all') => {
    const performNav = () => {
      if (mod === 'home' || mod === 'files' || mod === 'formats' || mod === 'profile') {
        setActiveModule(mod);
        setActiveFileId(null);
        if (mod === 'files') setFilesFilter(nextFilter);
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

    if (activeFileId && mod !== activeModule) {
      requestExitEditor(performNav);
      return;
    }
    performNav();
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
    if (target?.pdf?.blobKey) void deleteBlob(target.pdf.blobKey);
    if (target?.office?.blobKey) void deleteBlob(target.office.blobKey);
    void deleteFileHandle(id);
    setFiles((prev) => prev.filter((f) => f.id !== id));
    if (activeFileId === id) {
      setActiveFileId(null);
      setActiveModule('files');
    }
    if (user) {
      void deleteCloudFile(user.uid, id).catch(() => {
        notify('Bulut dosyası silinirken hata oluştu.', 'error');
      });
    }
    notify('Dosya silindi.');
  };

  const handleImportFile = async (
    rawFile: File,
    nativeMeta?: { sourceUri?: string; canWriteOriginal?: boolean },
  ) => {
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
      const existingByUri = nativeMeta?.sourceUri
        ? filesRef.current.find((f) => f.sourceUri === nativeMeta.sourceUri)
        : undefined;

      const finalFile: OfficeFile = {
        ...parsed,
        id: existingByUri ? existingByUri.id : parsed.id,
        originalName: rawFile.name,
        sourceUri: nativeMeta?.sourceUri ?? existingByUri?.sourceUri,
        canWriteOriginal: nativeMeta?.canWriteOriginal ?? existingByUri?.canWriteOriginal,
      };

      setFiles((prev) => {
        if (existingByUri) {
          return [finalFile, ...prev.filter((p) => p.id !== existingByUri.id)];
        }
        return [finalFile, ...prev];
      });
      setActiveFileId(finalFile.id);
      setEditorDirty(false);
      setActiveModule(TYPE_TO_MODULE[finalFile.type]);
      window.history.pushState({ endofficeEditor: true }, '');
      if (user) {
        scheduleCloudSave(finalFile, Boolean(finalFile.pdf?.blobKey || finalFile.office?.blobKey));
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

  const isInEditor =
    activeFile &&
    (activeModule === 'docs' ||
      activeModule === 'sheets' ||
      activeModule === 'slides' ||
      activeModule === 'notes' ||
      activeModule === 'pdf' ||
      activeModule === 'viewer');

  return (
    <div className="min-h-[100dvh] bg-slate-50 text-slate-900 dark:bg-[#141518] dark:text-[#f2f3f5]">
      {/* Native Mobile Top Bar (Matches WPS Office Screenshot) */}
      {!isInEditor && (
        <header className="no-print sticky top-0 z-30 md:hidden pt-safe bg-slate-50/95 dark:bg-[#141518]/95 backdrop-blur-md">
          <div className="flex h-[56px] items-center gap-2.5 px-3.5">
            {/* Avatar / Account button */}
            <button
              type="button"
              onClick={() => handleNavClick('profile')}
              aria-label="Hesap ve ayarlar"
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full bg-slate-200 dark:bg-[#2a2d34] text-slate-600 dark:text-slate-300 active:scale-95 transition-transform cursor-pointer"
            >
              {user?.photoURL ? (
                <img
                  src={user.photoURL}
                  alt={user.displayName ?? 'Hesap'}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              ) : (
                <UserIcon className="h-5 w-5" />
              )}
            </button>

            {/* Pill Search Bar */}
            <div className="relative flex flex-1 items-center rounded-full bg-slate-200/75 dark:bg-[#222429] px-3 h-9 min-w-0">
              <Search className="h-4 w-4 text-slate-500 dark:text-[#7e8490] shrink-0" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => {
                  const val = e.target.value;
                  setSearchQuery(val);
                  if (val.trim() && activeModule !== 'files') {
                    setActiveModule('files');
                  }
                }}
                placeholder="Dosya veya uzantı ara..."
                className="flex-1 min-w-0 bg-transparent px-2 text-[13px] text-slate-900 dark:text-white placeholder:text-slate-500 dark:placeholder:text-[#7e8490] focus:outline-none"
              />
              <button
                type="button"
                aria-label="Tara veya içe aktar"
                onClick={() => setSheetOpen(true)}
                className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-slate-500 dark:text-[#9ea3ae] active:bg-black/10 dark:active:bg-white/10 cursor-pointer"
              >
                <ScanLine className="h-4 w-4" />
              </button>
            </div>

            {/* Notification / Update Bell */}
            <button
              type="button"
              onClick={handleCheckUpdate}
              aria-label="Bildirimler ve güncellemeler"
              className="relative inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-slate-700 dark:text-[#e4e6ea] active:bg-black/5 dark:active:bg-white/10 cursor-pointer"
            >
              <Bell className="h-5 w-5" />
              {(hasNewRemoteRelease || swNeedRefresh) && (
                <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-[#f25c43]" />
              )}
            </button>

            {/* Compact Brand Logo Tile */}
            <button
              type="button"
              onClick={() => handleNavClick('formats')}
              aria-label="ENDoffice Formatlar"
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-white p-0.5 shadow-xs cursor-pointer"
            >
              <img
                src="./pwa-192x192.png"
                alt="ENDoffice"
                className="h-full w-full object-contain"
              />
            </button>
          </div>
        </header>
      )}

      {/* Desktop Top Navigation Bar */}
      <header className="no-print sticky top-0 z-30 hidden md:flex h-[58px] items-center justify-between gap-6 border-b border-slate-200 dark:border-white/[0.06] bg-white/95 dark:bg-[#141518]/95 px-6 backdrop-blur-md">
        <button
          type="button"
          onClick={() => handleNavClick('home')}
          aria-label="ENDoffice Ana Sayfa"
          className="inline-flex items-center rounded-lg bg-white px-2 py-0.5 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <img
            src="./endoffice-logo.png"
            alt="ENDoffice"
            className="h-8 w-auto object-contain"
          />
        </button>

        <nav className="flex items-center gap-6" aria-label="Uygulama modülleri">
          {DESKTOP_NAV.map((item) => {
            const active = activeModule === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavClick(item.id)}
                className={`text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer pb-0.5 ${
                  active
                    ? 'text-[#f25c43] border-b-2 border-[#f25c43]'
                    : 'text-slate-600 dark:text-[#9ea3ae] hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="flex items-center gap-2 shrink-0">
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
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10 transition-colors cursor-pointer shrink-0"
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
        ) : activeModule === 'profile' ? (
          <ProfileView
            user={user}
            authReady={authReady}
            syncing={syncing}
            signingIn={signingIn}
            theme={theme}
            fileCount={files.length}
            cloudStats={cloudStats}
            hasUpdate={hasNewRemoteRelease || swNeedRefresh}
            latestVersion={hasNewRemoteRelease ? latestRelease?.version ?? null : null}
            onSignIn={() => void handleSignIn()}
            onSignOut={() => void handleSignOut()}
            onSyncNow={() => user && void pullCloudFiles(user.uid, true)}
            onUploadLocalAll={() => void handleUploadLocalAll()}
            onToggleTheme={() => setTheme((prev) => (prev === 'light' ? 'dark' : 'light'))}
            onExportBackup={() => void handleExportBackup()}
            onImportBackup={(f) => void handleImportFile(f)}
            onOpenFormats={() => handleNavClick('formats')}
            onCheckUpdate={handleCheckUpdate}
            onOpenAdminRelease={() => setAdminModalOpen(true)}
          />
        ) : activeModule === 'home' || activeModule === 'files' || !activeFile ? (
          <WorkspaceHome
            mode={activeModule === 'files' ? 'files' : 'home'}
            files={files}
            user={user}
            syncing={syncing}
            signingIn={signingIn}
            cloudStats={cloudStats}
            hasUpdate={hasNewRemoteRelease || swNeedRefresh}
            latestVersion={hasNewRemoteRelease ? latestRelease?.version ?? null : null}
            externalQuery={searchQuery}
            onExternalQueryChange={setSearchQuery}
            initialFilter={filesFilter}
            onOpenFile={(id) => void openFile(id)}
            onCreateFile={handleCreateFile}
            onRenameFile={handleRenameFile}
            onDuplicateFile={handleDuplicateFile}
            onDeleteFile={handleDeleteFile}
            onImportFile={(f) => void handleImportFile(f)}
            onOpenFormats={() => handleNavClick('formats')}
            onOpenFilesTab={(f) => handleNavClick('files', f ?? 'all')}
            onExportBackup={() => void handleExportBackup()}
            onSignIn={() => void handleSignIn()}
            onSyncNow={() => user && void pullCloudFiles(user.uid, true)}
            onUploadLocalAll={() => void handleUploadLocalAll()}
            onCheckUpdate={handleCheckUpdate}
          />
        ) : activeFile.type === 'pdf' ? (
          <PdfViewer
            file={activeFile}
            onChange={handleUpdateFile}
            onBack={() => handleNavClick('home')}
            onNotify={notify}
            onDirtyChange={setEditorDirty}
            editorRef={editorRef}
          />
        ) : activeFile.type === 'office' ? (
          <UniversalInspector
            file={activeFile}
            onChange={handleUpdateFile}
            onBack={() => handleNavClick('home')}
            onNotify={notify}
            onDirtyChange={setEditorDirty}
            editorRef={editorRef}
          />
        ) : activeFile.type === 'doc' ? (
          <DocEditor
            file={activeFile}
            onChange={handleUpdateFile}
            onBack={() => handleNavClick('home')}
            onNotify={notify}
            onDirtyChange={setEditorDirty}
            editorRef={editorRef}
          />
        ) : activeFile.type === 'sheet' ? (
          <SheetEditor
            file={activeFile}
            onChange={handleUpdateFile}
            onBack={() => handleNavClick('home')}
            onNotify={notify}
            onDirtyChange={setEditorDirty}
            editorRef={editorRef}
          />
        ) : activeFile.type === 'slide' ? (
          <SlideEditor
            file={activeFile}
            onChange={handleUpdateFile}
            onBack={() => handleNavClick('home')}
            onNotify={notify}
            onDirtyChange={setEditorDirty}
            editorRef={editorRef}
          />
        ) : (
          <NoteEditor
            file={activeFile}
            onChange={handleUpdateFile}
            onBack={() => handleNavClick('home')}
            onNotify={notify}
            onDirtyChange={setEditorDirty}
            editorRef={editorRef}
          />
        )}
      </main>

      {/* Native 5-Tab Mobile Bottom Navigation Bar (Matches WPS Screenshot) */}
      {!isInEditor && (
        <nav
          aria-label="Mobil navigasyon"
          className="no-print fixed bottom-0 left-0 right-0 z-40 md:hidden pb-safe border-t border-slate-200/80 dark:border-white/[0.06] bg-white/95 dark:bg-[#1a1c20]/95 backdrop-blur-md"
        >
          <div className="grid grid-cols-5 h-[58px] items-center">
            <button
              type="button"
              onClick={() => handleNavClick('home')}
              className={`flex h-full flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition-colors cursor-pointer ${
                activeModule === 'home'
                  ? 'text-[#f25c43]'
                  : 'text-slate-500 dark:text-[#9ea3ae]'
              }`}
            >
              <Home className="h-5 w-5" />
              <span>Giriş</span>
            </button>

            <button
              type="button"
              onClick={() => handleNavClick('files', 'all')}
              className={`flex h-full flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition-colors cursor-pointer ${
                activeModule === 'files'
                  ? 'text-[#f25c43]'
                  : 'text-slate-500 dark:text-[#9ea3ae]'
              }`}
            >
              <Folder className="h-5 w-5" />
              <span>Dosyalar</span>
            </button>

            <button
              type="button"
              onClick={() => setSheetOpen(true)}
              className="flex h-full flex-col items-center justify-center gap-0.5 text-[10px] font-medium text-slate-600 dark:text-[#e4e6ea] active:scale-95 transition-transform cursor-pointer"
            >
              <PlusSquare className="h-5 w-5" />
              <span>Tara</span>
            </button>

            <button
              type="button"
              onClick={() => handleNavClick('formats')}
              className={`flex h-full flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition-colors cursor-pointer ${
                activeModule === 'formats'
                  ? 'text-[#f25c43]'
                  : 'text-slate-500 dark:text-[#9ea3ae]'
              }`}
            >
              <LayoutGrid className="h-5 w-5" />
              <span>Keşfet</span>
            </button>

            <button
              type="button"
              onClick={() => handleNavClick('profile')}
              className={`flex h-full flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition-colors cursor-pointer ${
                activeModule === 'profile'
                  ? 'text-[#f25c43]'
                  : 'text-slate-500 dark:text-[#9ea3ae]'
              }`}
            >
              <UserIcon className="h-5 w-5" />
              <span>Ben</span>
            </button>
          </div>
        </nav>
      )}

      <QuickActionSheet
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
        onCreateFile={handleCreateFile}
        onImportFile={(f) => void handleImportFile(f)}
        onScanImage={(f) => void handleScanImage(f)}
      />

      {/* Import Loading Toast */}
      {importing && (
        <div
          role="status"
          className="no-print fixed bottom-safe-offset md:bottom-5 left-1/2 -translate-x-1/2 z-50 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#1e2024] px-4 py-2.5 text-sm font-medium text-slate-900 dark:text-white shadow-xl"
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

      <UnsavedChangesModal
        open={unsavedModalOpen}
        fileName={activeFile?.originalName || activeFile?.title || 'Dosya'}
        saving={modalSaving}
        onSaveAndExit={() => void handleModalSaveAndExit()}
        onDiscardAndExit={handleModalDiscardAndExit}
        onCancel={() => {
          setUnsavedModalOpen(false);
          pendingExitActionRef.current = null;
        }}
      />

      {/* Toast Notification */}
      {toast && !importing && (
        <div
          role="status"
          className={`no-print fixed bottom-safe-offset md:bottom-5 left-4 right-4 sm:left-auto sm:right-5 sm:max-w-sm z-50 rounded-xl border px-4 py-2.5 text-sm font-medium shadow-xl ${
            toast.tone === 'error'
              ? 'border-red-300 dark:border-red-900 bg-red-50 dark:bg-red-950 text-red-800 dark:text-red-200'
              : 'border-slate-200 dark:border-white/10 bg-white dark:bg-[#1e2024] text-slate-900 dark:text-white'
          }`}
        >
          {toast.text}
        </div>
      )}
    </div>
  );
};

export default App;

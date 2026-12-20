import React, { useEffect, useImperativeHandle, useRef, useState } from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Bold,
  ChevronLeft,
  Download,
  Heading1,
  Heading2,
  Italic,
  List,
  ListOrdered,
  Minus,
  Printer,
  Quote,
  Redo2,
  RemoveFormatting,
  Save,
  Strikethrough,
  Underline,
  Undo2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { OfficeFile } from '../types';
import { escapeHtml, sanitizeHtml } from '../utils/fileIo';
import { saveFileOverOriginal } from '../utils/saveOverOriginal';
import { useTouchGestures } from '../hooks/useTouchGestures';
import { EditorImperativeHandle } from './PdfViewer';

interface DocEditorProps {
  file: OfficeFile;
  onChange: (updated: OfficeFile) => void;
  onBack: () => void;
  onNotify: (text: string, tone?: 'neutral' | 'success' | 'error') => void;
  onDirtyChange?: (dirty: boolean) => void;
  editorRef?: React.Ref<EditorImperativeHandle>;
}

export const DocEditor: React.FC<DocEditorProps> = ({
  file,
  onChange,
  onBack,
  onNotify,
  onDirtyChange,
  editorRef,
}) => {
  const contentRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const [title, setTitle] = useState(file.title);
  const [html, setHtml] = useState(file.doc?.html ?? '<p></p>');
  const [zoomScale, setZoomScale] = useState(1.0);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setTitle(file.title);
    const nextHtml = sanitizeHtml(file.doc?.html ?? '<p></p>');
    setHtml(nextHtml);
    setDirty(false);
    setZoomScale(1.0);
    if (contentRef.current && contentRef.current.innerHTML !== nextHtml) {
      contentRef.current.innerHTML = nextHtml;
    }
  }, [file.id]);

  useEffect(() => {
    onDirtyChange?.(dirty);
  }, [dirty, onDirtyChange]);

  const { gestureHandlers, gestureState, bindElement } = useTouchGestures({
    scale: zoomScale,
    minScale: 0.7,
    maxScale: 2.5,
    disableSwipe: true,
    scrollContainerRef: scrollRef,
    onScaleChange: (next) => setZoomScale(next),
  });

  const handleHtmlEdit = (nextRaw: string) => {
    setHtml(nextRaw);
    setDirty(true);
  };

  const handleTitleEdit = (nextTitle: string) => {
    setTitle(nextTitle);
    setDirty(true);
  };

  const handleSave = async (forceExportDownload = false): Promise<boolean> => {
    setSaving(true);
    try {
      const clean = sanitizeHtml(contentRef.current?.innerHTML ?? html);
      const updatedFile: OfficeFile = {
        ...file,
        title: title.trim() || 'Adsız Belge',
        updatedAt: new Date().toISOString(),
        doc: { html: clean },
      };
      onChange(updatedFile);
      const result = await saveFileOverOriginal(updatedFile, { forceExportDownload });
      setHtml(clean);
      setDirty(false);
      onNotify(result.message, 'success');
      return true;
    } catch {
      onNotify('Belge kaydedilirken hata oluştu.', 'error');
      return false;
    } finally {
      setSaving(false);
    }
  };

  const handleDiscard = () => {
    const clean = sanitizeHtml(file.doc?.html ?? '<p></p>');
    setTitle(file.title);
    setHtml(clean);
    if (contentRef.current) {
      contentRef.current.innerHTML = clean;
    }
    setDirty(false);
  };

  useImperativeHandle(editorRef, () => ({
    save: () => handleSave(false),
    discard: handleDiscard,
    isDirty: () => dirty,
  }));

  const exec = (command: string, value?: string) => {
    if (!contentRef.current) return;
    contentRef.current.focus();
    document.execCommand(command, false, value);
    handleHtmlEdit(contentRef.current.innerHTML);
  };

  const handlePrint = () => {
    const safeTitle = escapeHtml(title.trim() || 'Adsız Belge');
    document.title = safeTitle;
    window.print();
  };

  const toolbarBtnClass =
    'inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-700 dark:text-slate-200 hover:bg-slate-200/80 dark:hover:bg-white/10 transition-colors cursor-pointer shrink-0';

  return (
    <div className="flex h-[100dvh] flex-col bg-slate-100/80 dark:bg-[#141518] pt-safe pb-safe">
      {/* Document Header Bar */}
      <div className="no-print flex items-center justify-between gap-2 border-b border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#1a1c20] px-3 sm:px-4 py-2">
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
            <input
              type="text"
              value={title}
              onChange={(e) => handleTitleEdit(e.target.value)}
              aria-label="Belge başlığı"
              className="w-full rounded-md px-1.5 py-0.5 font-display text-sm font-semibold text-slate-900 dark:text-white bg-transparent hover:bg-slate-100 dark:hover:bg-white/5 focus:bg-slate-100 dark:focus:bg-white/10 focus:outline-none truncate"
            />
            {dirty && (
              <p className="px-1.5 text-[10px] font-medium text-amber-600 dark:text-amber-400">
                Kaydedilmemiş değişiklik
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSave(false)}
            className={`inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold text-white transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50 ${
              dirty ? 'bg-[#2563eb] hover:bg-[#1d4ed8]' : 'bg-emerald-600 hover:bg-emerald-700'
            }`}
          >
            <Save className="h-3.5 w-3.5" />
            <span>{saving ? 'Kaydediliyor' : 'Kaydet'}</span>
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSave(true)}
            className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
            aria-label="Farklı kaydet / indir"
            title="Dışa aktar"
          >
            <Download className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={handlePrint}
            className="hidden sm:inline-flex h-9 w-9 items-center justify-center rounded-full border border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
            aria-label="Yazdır / PDF"
            title="Yazdır / PDF"
          >
            <Printer className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Formatting & Zoom Toolbar */}
      <div className="no-print flex items-center justify-between gap-2 overflow-x-auto border-b border-slate-200 dark:border-white/[0.06] bg-slate-50 dark:bg-[#16181c] px-3 py-1.5">
        <div className="flex items-center gap-0.5 shrink-0">
          <button type="button" title="Geri al" onClick={() => exec('undo')} className={toolbarBtnClass}>
            <Undo2 className="h-4 w-4" />
          </button>
          <button type="button" title="İleri al" onClick={() => exec('redo')} className={toolbarBtnClass}>
            <Redo2 className="h-4 w-4" />
          </button>
          <div className="mx-1 h-5 w-px bg-slate-200 dark:bg-white/10" />
          <button type="button" title="Başlık 1" onClick={() => exec('formatBlock', '<h1>')} className={toolbarBtnClass}>
            <Heading1 className="h-4 w-4" />
          </button>
          <button type="button" title="Başlık 2" onClick={() => exec('formatBlock', '<h2>')} className={toolbarBtnClass}>
            <Heading2 className="h-4 w-4" />
          </button>
          <div className="mx-1 h-5 w-px bg-slate-200 dark:bg-white/10" />
          <button type="button" title="Kalın" onClick={() => exec('bold')} className={toolbarBtnClass}>
            <Bold className="h-4 w-4" />
          </button>
          <button type="button" title="İtalik" onClick={() => exec('italic')} className={toolbarBtnClass}>
            <Italic className="h-4 w-4" />
          </button>
          <button type="button" title="Altı çizili" onClick={() => exec('underline')} className={toolbarBtnClass}>
            <Underline className="h-4 w-4" />
          </button>
          <button type="button" title="Üstü çizili" onClick={() => exec('strikeThrough')} className={toolbarBtnClass}>
            <Strikethrough className="h-4 w-4" />
          </button>
          <div className="mx-1 h-5 w-px bg-slate-200 dark:bg-white/10" />
          <button type="button" title="Sola" onClick={() => exec('justifyLeft')} className={toolbarBtnClass}>
            <AlignLeft className="h-4 w-4" />
          </button>
          <button type="button" title="Ortala" onClick={() => exec('justifyCenter')} className={toolbarBtnClass}>
            <AlignCenter className="h-4 w-4" />
          </button>
          <button type="button" title="Sağa" onClick={() => exec('justifyRight')} className={toolbarBtnClass}>
            <AlignRight className="h-4 w-4" />
          </button>
          <div className="mx-1 h-5 w-px bg-slate-200 dark:bg-white/10" />
          <button type="button" title="Liste" onClick={() => exec('insertUnorderedList')} className={toolbarBtnClass}>
            <List className="h-4 w-4" />
          </button>
          <button type="button" title="Numaralı liste" onClick={() => exec('insertOrderedList')} className={toolbarBtnClass}>
            <ListOrdered className="h-4 w-4" />
          </button>
          <button type="button" title="Alıntı" onClick={() => exec('formatBlock', '<blockquote>')} className={toolbarBtnClass}>
            <Quote className="h-4 w-4" />
          </button>
          <button type="button" title="Çizgi" onClick={() => exec('insertHorizontalRule')} className={toolbarBtnClass}>
            <Minus className="h-4 w-4" />
          </button>
          <button type="button" title="Temizle" onClick={() => exec('removeFormat')} className={toolbarBtnClass}>
            <RemoveFormatting className="h-4 w-4" />
          </button>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setZoomScale((s) => Math.max(0.7, Number((s - 0.15).toFixed(2))))}
            className="inline-flex h-7 w-7 items-center justify-center rounded-full text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-white/10 cursor-pointer"
            aria-label="Küçült"
          >
            <ZoomOut className="h-3.5 w-3.5" />
          </button>
          <span className="font-mono text-[11px] tabular-nums text-slate-600 dark:text-slate-300 w-10 text-center">
            %{Math.round(zoomScale * 100)}
          </span>
          <button
            type="button"
            onClick={() => setZoomScale((s) => Math.min(2.5, Number((s + 0.15).toFixed(2))))}
            className="inline-flex h-7 w-7 items-center justify-center rounded-full text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-white/10 cursor-pointer"
            aria-label="Büyüt"
          >
            <ZoomIn className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Pinch-Zoomable Document Page Canvas */}
      <div
        ref={(node) => {
          scrollRef.current = node;
          bindElement.current = node;
        }}
        {...gestureHandlers}
        className="flex-1 overflow-auto px-3 py-5 sm:px-8 sm:py-8"
      >
        <div
          className="print-surface mx-auto min-h-[840px] max-w-[820px] rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#1e2024] px-5 py-8 sm:px-14 sm:py-14 shadow-xs origin-top"
          style={{
            fontSize: `${Math.round(zoomScale * 100)}%`,
            transform: gestureState.isPinching
              ? `scale(${gestureState.livePinchMultiplier})`
              : undefined,
          }}
        >
          <div
            ref={contentRef}
            contentEditable
            suppressContentEditableWarning
            onInput={(e) => handleHtmlEdit((e.target as HTMLDivElement).innerHTML)}
            className="doc-editor min-h-[760px] text-[15px] leading-relaxed text-slate-900 dark:text-slate-100"
          />
        </div>
      </div>
    </div>
  );
};

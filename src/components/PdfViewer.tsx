import React, { useEffect, useImperativeHandle, useRef, useState } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  FileText,
  Highlighter,
  MousePointer2,
  PenTool,
  Printer,
  Save,
  Type,
  Undo2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { OfficeFile } from '../types';
import { downloadArrayBuffer, loadBlob } from '../utils/blobStore';
import { formatBytes } from '../utils/officeFormats';
import { applyPdfAnnotations, PdfAnnotationItem } from '../utils/officeExporters';
import { saveFileOverOriginal } from '../utils/saveOverOriginal';
import { useTouchGestures } from '../hooks/useTouchGestures';
import { createId } from '../utils/storage';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export interface EditorImperativeHandle {
  save: () => Promise<boolean>;
  discard: () => void;
  isDirty: () => boolean;
}

interface PdfViewerProps {
  file: OfficeFile;
  onChange: (updated: OfficeFile) => void;
  onBack: () => void;
  onNotify: (text: string, tone?: 'neutral' | 'success' | 'error') => void;
  onDirtyChange?: (dirty: boolean) => void;
  editorRef?: React.Ref<EditorImperativeHandle>;
}

type PdfTool = 'view' | 'text' | 'highlight' | 'draw';

export const PdfViewer: React.FC<PdfViewerProps> = ({
  file,
  onChange,
  onBack,
  onNotify,
  onDirtyChange,
  editorRef,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  const [pdfDoc, setPdfDoc] = useState<pdfjsLib.PDFDocumentProxy | null>(null);
  const [rawBuffer, setRawBuffer] = useState<ArrayBuffer | null>(null);
  const [pageNum, setPageNum] = useState(1);
  const [numPages, setNumPages] = useState(file.pdf?.pageCount ?? 0);
  const [scale, setScale] = useState(1.0);
  const [baseFitWidth, setBaseFitWidth] = useState<number>(800);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showText, setShowText] = useState(false);
  const [pageText, setPageText] = useState('');

  // PDF editing / annotation state
  const [tool, setTool] = useState<PdfTool>('view');
  const [annotations, setAnnotations] = useState<PdfAnnotationItem[]>([]);
  const [activeStroke, setActiveStroke] = useState<Array<{ x: number; y: number }> | null>(null);
  const [highlightStart, setHighlightStart] = useState<{ x: number; y: number } | null>(null);
  const [highlightDraft, setHighlightDraft] = useState<{
    x: number;
    y: number;
    w: number;
    h: number;
  } | null>(null);
  const [pendingTextPos, setPendingTextPos] = useState<{ x: number; y: number } | null>(null);
  const [pendingTextVal, setPendingTextVal] = useState('');
  const [saving, setSaving] = useState(false);
  const [canvasDims, setCanvasDims] = useState<{ w: number; h: number }>({ w: 0, h: 0 });
  const [pageBadgeVisible, setPageBadgeVisible] = useState(false);
  const badgeTimerRef = useRef<number | null>(null);

  const isDirty = annotations.length > 0;

  useEffect(() => {
    onDirtyChange?.(isDirty);
  }, [isDirty, onDirtyChange]);

  const flashPageBadge = () => {
    setPageBadgeVisible(true);
    if (badgeTimerRef.current) window.clearTimeout(badgeTimerRef.current);
    badgeTimerRef.current = window.setTimeout(() => setPageBadgeVisible(false), 1400);
  };

  useEffect(() => {
    const updateWidth = () => {
      if (scrollRef.current) {
        const w = Math.max(260, scrollRef.current.clientWidth - 24);
        setBaseFitWidth(w);
      }
    };
    updateWidth();
    window.addEventListener('resize', updateWidth);
    return () => {
      window.removeEventListener('resize', updateWidth);
      if (badgeTimerRef.current) window.clearTimeout(badgeTimerRef.current);
    };
  }, []);

  const loadPdfFromBuffer = async (buf: ArrayBuffer) => {
    const loadingTask = pdfjsLib.getDocument({ data: buf.slice(0) });
    const doc = await loadingTask.promise;
    return doc;
  };

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    setPdfDoc(null);
    setPageNum(1);
    setAnnotations([]);
    setTool('view');
    setScale(1.0);

    const load = async () => {
      try {
        const blobKey = file.pdf?.blobKey;
        if (!blobKey) {
          setError('PDF verisi bulunamadı. Dosyayı yeniden yükleyin.');
          setLoading(false);
          return;
        }
        const buf = await loadBlob(blobKey);
        if (!buf) {
          setError('Bu PDF dosyası bu cihazda yerel olarak saklanmamış. Yeniden yükleyin.');
          setLoading(false);
          return;
        }
        if (cancelled) return;
        setRawBuffer(buf);

        const doc = await loadPdfFromBuffer(buf);
        if (cancelled) return;
        setPdfDoc(doc);
        setNumPages(doc.numPages);
        if (file.pdf && file.pdf.pageCount !== doc.numPages) {
          onChange({
            ...file,
            pdf: { ...file.pdf, pageCount: doc.numPages },
          });
        }
        setLoading(false);
      } catch {
        if (!cancelled) {
          setError('PDF dosyası açılamadı. Dosya şifreli veya bozuk olabilir.');
          setLoading(false);
        }
      }
    };

    void load();
    return () => {
      cancelled = true;
    };
  }, [file.id]);

  // Render crisp PDF page scaled to fit container width * zoom * DPR
  useEffect(() => {
    if (!pdfDoc || !canvasRef.current) return;
    let cancelled = false;
    let renderTask: pdfjsLib.RenderTask | null = null;

    const renderPage = async () => {
      const page = await pdfDoc.getPage(pageNum);
      if (cancelled) return;

      const naturalVp = page.getViewport({ scale: 1 });
      const fitScale = Math.min(2.2, Math.max(0.45, baseFitWidth / naturalVp.width));
      const cssScale = fitScale * scale;
      const dpr = Math.min(2, window.devicePixelRatio || 1);

      const cssVp = page.getViewport({ scale: cssScale });
      const renderVp = page.getViewport({ scale: cssScale * dpr });

      const canvas = canvasRef.current!;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      canvas.width = Math.round(renderVp.width);
      canvas.height = Math.round(renderVp.height);
      canvas.style.width = `${Math.round(cssVp.width)}px`;
      canvas.style.height = `${Math.round(cssVp.height)}px`;
      setCanvasDims({ w: Math.round(cssVp.width), h: Math.round(cssVp.height) });

      renderTask = page.render({ canvas, canvasContext: ctx, viewport: renderVp });
      try {
        await renderTask.promise;
      } catch {
        // Render cancelled when changing page/zoom rapidly
      }

      if (!cancelled) {
        const textContent = await page.getTextContent();
        const combined = textContent.items
          .map((item) => ('str' in item ? item.str : ''))
          .join(' ')
          .replace(/\s+/g, ' ')
          .trim();
        setPageText(combined);
      }
    };

    void renderPage();
    return () => {
      cancelled = true;
      renderTask?.cancel();
    };
  }, [pdfDoc, pageNum, scale, baseFitWidth, showText]);

  const goToPage = (target: number) => {
    if (numPages <= 0) return;
    const clamped = Math.max(1, Math.min(numPages, target));
    if (clamped !== pageNum) {
      setPageNum(clamped);
      flashPageBadge();
      if (scrollRef.current) {
        scrollRef.current.scrollTop = 0;
        scrollRef.current.scrollLeft = 0;
      }
    }
  };

  const { gestureHandlers, gestureState, bindElement } = useTouchGestures({
    scale,
    minScale: 0.6,
    maxScale: 3.5,
    disableSwipe: tool !== 'view' || Boolean(pendingTextPos),
    disableZoom: tool === 'draw' || tool === 'highlight',
    scrollContainerRef: scrollRef,
    onSwipeLeft: () => goToPage(pageNum + 1),
    onSwipeRight: () => goToPage(pageNum - 1),
    onScaleChange: (next) => setScale(next),
  });

  const getNormalizedCoords = (clientX: number, clientY: number) => {
    const el = overlayRef.current;
    if (!el) return { x: 0, y: 0 };
    const rect = el.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width))),
      y: Math.max(0, Math.min(1, (clientY - rect.top) / Math.max(1, rect.height))),
    };
  };

  const handleOverlayPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (tool === 'view' || showText) return;
    e.stopPropagation();
    const pos = getNormalizedCoords(e.clientX, e.clientY);

    if (tool === 'text') {
      setPendingTextPos(pos);
      setPendingTextVal('');
      return;
    }

    if (tool === 'highlight') {
      e.currentTarget.setPointerCapture(e.pointerId);
      setHighlightStart(pos);
      setHighlightDraft({ x: pos.x, y: pos.y, w: 0, h: 0 });
      return;
    }

    if (tool === 'draw') {
      e.currentTarget.setPointerCapture(e.pointerId);
      setActiveStroke([pos]);
    }
  };

  const handleOverlayPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (tool === 'highlight' && highlightStart) {
      const pos = getNormalizedCoords(e.clientX, e.clientY);
      setHighlightDraft({
        x: Math.min(highlightStart.x, pos.x),
        y: Math.min(highlightStart.y, pos.y),
        w: Math.abs(pos.x - highlightStart.x),
        h: Math.abs(pos.y - highlightStart.y),
      });
    } else if (tool === 'draw' && activeStroke) {
      const pos = getNormalizedCoords(e.clientX, e.clientY);
      setActiveStroke((prev) => (prev ? [...prev, pos] : [pos]));
    }
  };

  const handleOverlayPointerUp = () => {
    if (tool === 'highlight' && highlightDraft) {
      if (highlightDraft.w > 0.015 && highlightDraft.h > 0.01) {
        setAnnotations((prev) => [
          ...prev,
          {
            id: createId('ann'),
            page: pageNum,
            type: 'highlight',
            x: highlightDraft.x,
            y: highlightDraft.y,
            width: highlightDraft.w,
            height: highlightDraft.h,
            color: '#facc15',
          },
        ]);
      }
      setHighlightStart(null);
      setHighlightDraft(null);
    } else if (tool === 'draw' && activeStroke) {
      if (activeStroke.length >= 2) {
        setAnnotations((prev) => [
          ...prev,
          {
            id: createId('ann'),
            page: pageNum,
            type: 'draw',
            x: activeStroke[0].x,
            y: activeStroke[0].y,
            color: '#ef4444',
            points: activeStroke,
          },
        ]);
      }
      setActiveStroke(null);
    }
  };

  const commitPendingText = () => {
    if (pendingTextPos && pendingTextVal.trim()) {
      setAnnotations((prev) => [
        ...prev,
        {
          id: createId('ann'),
          page: pageNum,
          type: 'text',
          x: pendingTextPos.x,
          y: pendingTextPos.y,
          text: pendingTextVal.trim(),
          color: '#dc2626',
          fontSize: 14,
        },
      ]);
    }
    setPendingTextPos(null);
    setPendingTextVal('');
  };

  const handleSave = async (): Promise<boolean> => {
    if (!rawBuffer) return false;
    setSaving(true);
    try {
      const mergedBytes = await applyPdfAnnotations(rawBuffer, annotations);
      const result = await saveFileOverOriginal(file, { pdfBytesOverride: mergedBytes });
      const newBuf = mergedBytes.buffer.slice(
        mergedBytes.byteOffset,
        mergedBytes.byteOffset + mergedBytes.byteLength,
      ) as ArrayBuffer;
      setRawBuffer(newBuf);
      setAnnotations([]);
      setTool('view');
      const updatedDoc = await loadPdfFromBuffer(newBuf);
      setPdfDoc(updatedDoc);
      onChange({
        ...file,
        updatedAt: new Date().toISOString(),
        pdf: file.pdf ? { ...file.pdf, sizeBytes: mergedBytes.byteLength } : undefined,
      });
      onNotify(result.message, 'success');
      return true;
    } catch {
      onNotify('PDF kaydedilirken hata oluştu.', 'error');
      return false;
    } finally {
      setSaving(false);
    }
  };

  const handleDiscard = () => {
    setAnnotations([]);
    setPendingTextPos(null);
    setPendingTextVal('');
    setTool('view');
  };

  useImperativeHandle(editorRef, () => ({
    save: handleSave,
    discard: handleDiscard,
    isDirty: () => annotations.length > 0,
  }));

  const handleDownload = async () => {
    if (!rawBuffer) return;
    const mergedBytes =
      annotations.length > 0 ? await applyPdfAnnotations(rawBuffer, annotations) : null;
    if (mergedBytes) {
      const copy = mergedBytes.buffer.slice(
        mergedBytes.byteOffset,
        mergedBytes.byteOffset + mergedBytes.byteLength,
      ) as ArrayBuffer;
      downloadArrayBuffer(file.originalName || file.pdf?.originalName || `${file.title}.pdf`, copy);
    } else {
      downloadArrayBuffer(file.originalName || file.pdf?.originalName || `${file.title}.pdf`, rawBuffer);
    }
    onNotify('PDF dosyası indirildi.', 'success');
  };

  const pageAnnotations = annotations.filter((a) => a.page === pageNum);

  const transformStyle: React.CSSProperties = {
    transform: `translate3d(${gestureState.dragOffsetX}px, 0, 0) scale(${gestureState.livePinchMultiplier})`,
    transformOrigin: 'center top',
    transition:
      gestureState.isPinching || gestureState.dragOffsetX !== 0
        ? 'none'
        : 'transform 180ms ease-out',
  };

  return (
    <div className="flex h-[100dvh] flex-col bg-slate-100 dark:bg-[#141518] pt-safe pb-safe">
      {/* Top Toolbar */}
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
            <p className="truncate font-display text-sm font-semibold text-slate-900 dark:text-white">
              {file.title}
            </p>
            {isDirty ? (
              <p className="text-[10px] font-medium text-amber-600 dark:text-amber-400">
                Kaydedilmemiş {annotations.length} düzenleme
              </p>
            ) : (
              file.pdf && (
                <p className="hidden sm:block font-mono text-[10px] tabular-nums text-slate-400">
                  {formatBytes(file.pdf.sizeBytes)} · Kaydırarak sayfa değiştirin
                </p>
              )
            )}
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            disabled={!rawBuffer || saving}
            onClick={() => void handleSave()}
            className={`inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold text-white transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50 ${
              isDirty ? 'bg-[#2563eb] hover:bg-[#1d4ed8]' : 'bg-emerald-600 hover:bg-emerald-700'
            }`}
          >
            <Save className="h-3.5 w-3.5" />
            <span>{saving ? 'Kaydediliyor' : 'Kaydet'}</span>
          </button>
          <button
            type="button"
            onClick={() => void handleDownload()}
            disabled={!rawBuffer}
            className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
            aria-label="Kopyayı indir"
            title="İndir"
          >
            <Download className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="hidden sm:inline-flex h-9 w-9 items-center justify-center rounded-full border border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
            aria-label="Yazdır"
            title="Yazdır"
          >
            <Printer className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Edit & Zoom Controls */}
      {numPages > 0 && !error && (
        <div className="no-print flex items-center justify-between gap-2 overflow-x-auto border-b border-slate-200 dark:border-white/[0.06] bg-slate-50 dark:bg-[#16181c] px-3 py-1.5">
          <div className="flex items-center gap-1 shrink-0">
            {(
              [
                ['view', MousePointer2, 'Kaydır'],
                ['text', Type, 'Metin'],
                ['highlight', Highlighter, 'Vurgu'],
                ['draw', PenTool, 'Kalem'],
              ] as const
            ).map(([tId, Icon, label]) => (
              <button
                key={tId}
                type="button"
                onClick={() => {
                  setTool(tId);
                  setShowText(false);
                }}
                className={`inline-flex h-8 items-center gap-1 rounded-full px-2.5 text-xs font-medium whitespace-nowrap cursor-pointer transition-colors ${
                  tool === tId && !showText
                    ? 'bg-[#2563eb] text-white'
                    : 'text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-white/10'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{label}</span>
              </button>
            ))}
            <button
              type="button"
              onClick={() => setShowText((v) => !v)}
              className={`inline-flex h-8 items-center gap-1 rounded-full px-2.5 text-xs font-medium whitespace-nowrap cursor-pointer transition-colors ${
                showText
                  ? 'bg-rose-600 text-white'
                  : 'text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-white/10'
              }`}
            >
              <FileText className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Metin Oku</span>
            </button>
            {annotations.length > 0 && (
              <button
                type="button"
                onClick={() => setAnnotations((prev) => prev.slice(0, -1))}
                className="inline-flex h-8 w-8 items-center justify-center rounded-full text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-white/10 cursor-pointer"
                aria-label="Son düzenlemeyi geri al"
                title="Geri al"
              >
                <Undo2 className="h-4 w-4" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => setScale((s) => Math.max(0.6, Number((s - 0.25).toFixed(2))))}
              className="inline-flex h-7 w-7 items-center justify-center rounded-full text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-white/10 cursor-pointer"
              aria-label="Uzaklaştır"
            >
              <ZoomOut className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setScale(1.0)}
              className="font-mono text-[11px] tabular-nums text-slate-700 dark:text-slate-200 px-1 cursor-pointer"
              title="Ekrana sığdır"
            >
              %{Math.round(scale * 100)}
            </button>
            <button
              type="button"
              onClick={() => setScale((s) => Math.min(3.5, Number((s + 0.25).toFixed(2))))}
              className="inline-flex h-7 w-7 items-center justify-center rounded-full text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-white/10 cursor-pointer"
              aria-label="Yakınlaştır"
            >
              <ZoomIn className="h-3.5 w-3.5" />
            </button>
            <div className="hidden md:flex items-center gap-0.5 ml-2 pl-2 border-l border-slate-300 dark:border-white/10">
              <button
                type="button"
                disabled={pageNum <= 1}
                onClick={() => goToPage(pageNum - 1)}
                className="inline-flex h-7 w-7 items-center justify-center rounded-full text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-white/10 disabled:opacity-30 cursor-pointer"
                aria-label="Önceki sayfa"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <span className="font-mono text-[11px] tabular-nums text-slate-600 dark:text-slate-300 px-1">
                {pageNum}/{numPages}
              </span>
              <button
                type="button"
                disabled={pageNum >= numPages}
                onClick={() => goToPage(pageNum + 1)}
                className="inline-flex h-7 w-7 items-center justify-center rounded-full text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-white/10 disabled:opacity-30 cursor-pointer"
                aria-label="Sonraki sayfa"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Touch-Gesture Viewport */}
      <div
        ref={(node) => {
          scrollRef.current = node;
          bindElement.current = node;
        }}
        {...gestureHandlers}
        className="relative flex-1 overflow-auto p-3 sm:p-6 select-none"
      >
        {loading ? (
          <div className="mx-auto max-w-xl py-20 text-center text-sm text-slate-500 dark:text-slate-400">
            PDF yükleniyor...
          </div>
        ) : error ? (
          <div className="mx-auto max-w-md rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#1e2024] p-8 text-center">
            <p className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Görüntüleme Hatası
            </p>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">{error}</p>
          </div>
        ) : showText ? (
          <div
            style={{ fontSize: `${Math.round(scale * 100)}%` }}
            className="mx-auto max-w-3xl rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#1e2024] p-5 sm:p-8 select-text"
          >
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-3">
              Sayfa {pageNum} / {numPages} — Çıkarılan Metin
            </p>
            <p className="whitespace-pre-wrap text-[1em] leading-relaxed text-slate-800 dark:text-slate-200">
              {pageText || 'Bu sayfada seçilebilir metin bulunamadı (taranmış görsel olabilir).'}
            </p>
          </div>
        ) : (
          <div className="flex justify-center min-w-fit">
            <div className="relative" style={transformStyle}>
              <canvas
                ref={canvasRef}
                className="print-surface block rounded-md border border-slate-200 dark:border-white/10 bg-white shadow-md"
              />
              {/* Interactive Annotation Overlay */}
              <div
                ref={overlayRef}
                onPointerDown={handleOverlayPointerDown}
                onPointerMove={handleOverlayPointerMove}
                onPointerUp={handleOverlayPointerUp}
                style={{
                  width: canvasDims.w || '100%',
                  height: canvasDims.h || '100%',
                  touchAction: tool === 'draw' || tool === 'highlight' ? 'none' : 'auto',
                }}
                className={`absolute inset-0 ${
                  tool === 'view' ? 'pointer-events-none' : 'cursor-crosshair'
                }`}
              >
                {/* Rendered highlights & text annotations */}
                {pageAnnotations.map((ann) => {
                  if (ann.type === 'highlight' && ann.width && ann.height) {
                    return (
                      <div
                        key={ann.id}
                        style={{
                          left: `${ann.x * 100}%`,
                          top: `${ann.y * 100}%`,
                          width: `${ann.width * 100}%`,
                          height: `${ann.height * 100}%`,
                        }}
                        className="absolute bg-yellow-300/40 pointer-events-none"
                      />
                    );
                  }
                  if (ann.type === 'text' && ann.text) {
                    return (
                      <span
                        key={ann.id}
                        style={{
                          left: `${ann.x * 100}%`,
                          top: `${ann.y * 100}%`,
                          color: ann.color,
                        }}
                        className="absolute font-semibold text-sm leading-tight whitespace-nowrap drop-shadow-xs pointer-events-none"
                      >
                        {ann.text}
                      </span>
                    );
                  }
                  return null;
                })}

                {/* Highlight live drag */}
                {highlightDraft && (
                  <div
                    style={{
                      left: `${highlightDraft.x * 100}%`,
                      top: `${highlightDraft.y * 100}%`,
                      width: `${highlightDraft.w * 100}%`,
                      height: `${highlightDraft.h * 100}%`,
                    }}
                    className="absolute bg-yellow-300/45 border border-yellow-500 pointer-events-none"
                  />
                )}

                {/* Freehand SVG strokes */}
                <svg
                  className="absolute inset-0 h-full w-full pointer-events-none"
                  viewBox="0 0 100 100"
                  preserveAspectRatio="none"
                >
                  {pageAnnotations
                    .filter((a) => a.type === 'draw' && a.points && a.points.length >= 2)
                    .map((a) => (
                      <polyline
                        key={a.id}
                        fill="none"
                        stroke={a.color}
                        strokeWidth={0.55}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        points={a.points!.map((p) => `${p.x * 100},${p.y * 100}`).join(' ')}
                      />
                    ))}
                  {activeStroke && activeStroke.length >= 2 && (
                    <polyline
                      fill="none"
                      stroke="#ef4444"
                      strokeWidth={0.55}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      points={activeStroke.map((p) => `${p.x * 100},${p.y * 100}`).join(' ')}
                    />
                  )}
                </svg>

                {/* Pending inline text box */}
                {pendingTextPos && (
                  <div
                    style={{
                      left: `${Math.min(72, pendingTextPos.x * 100)}%`,
                      top: `${Math.min(86, pendingTextPos.y * 100)}%`,
                    }}
                    className="absolute z-20 flex items-center gap-1 rounded-lg bg-white p-1 shadow-xl border border-blue-500 pointer-events-auto"
                    onPointerDown={(e) => e.stopPropagation()}
                  >
                    <input
                      type="text"
                      autoFocus
                      value={pendingTextVal}
                      onChange={(e) => setPendingTextVal(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') commitPendingText();
                        if (e.key === 'Escape') setPendingTextPos(null);
                      }}
                      placeholder="Not yaz..."
                      className="w-36 rounded px-1.5 py-1 text-xs text-slate-900 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={commitPendingText}
                      className="rounded bg-[#2563eb] px-2 py-1 text-[11px] font-semibold text-white cursor-pointer"
                    >
                      Ekle
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Floating minimal page indicator while swiping */}
        {numPages > 0 && !error && (
          <div
            className={`no-print pointer-events-none fixed bottom-safe-offset left-1/2 -translate-x-1/2 rounded-full bg-black/70 px-3.5 py-1.5 font-mono text-xs font-medium text-white backdrop-blur-sm transition-opacity duration-300 ${
              pageBadgeVisible || gestureState.dragOffsetX !== 0 || gestureState.isPinching
                ? 'opacity-100'
                : 'opacity-45'
            }`}
          >
            {pageNum} / {numPages}
            {scale !== 1 ? ` · %${Math.round(scale * 100)}` : ''}
          </div>
        )}
      </div>
    </div>
  );
};

import React, { useEffect, useRef, useState } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  FileText,
  Printer,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { OfficeFile } from '../types';
import { downloadArrayBuffer, loadBlob } from '../utils/blobStore';
import { formatBytes } from '../utils/officeFormats';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

interface PdfViewerProps {
  file: OfficeFile;
  onChange: (updated: OfficeFile) => void;
  onBack: () => void;
  onNotify: (text: string, tone?: 'neutral' | 'success' | 'error') => void;
}

export const PdfViewer: React.FC<PdfViewerProps> = ({ file, onChange, onBack, onNotify }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [pdfDoc, setPdfDoc] = useState<pdfjsLib.PDFDocumentProxy | null>(null);
  const [rawBuffer, setRawBuffer] = useState<ArrayBuffer | null>(null);
  const [pageNum, setPageNum] = useState(1);
  const [numPages, setNumPages] = useState(file.pdf?.pageCount ?? 0);
  const [scale, setScale] = useState(1.25);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showText, setShowText] = useState(false);
  const [pageText, setPageText] = useState('');

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    setPdfDoc(null);
    setPageNum(1);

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

        const loadingTask = pdfjsLib.getDocument({ data: buf.slice(0) });
        const doc = await loadingTask.promise;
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

    load();
    return () => {
      cancelled = true;
    };
  }, [file.id]);

  useEffect(() => {
    if (!pdfDoc || !canvasRef.current) return;
    let cancelled = false;
    let renderTask: pdfjsLib.RenderTask | null = null;

    const renderPage = async () => {
      const page = await pdfDoc.getPage(pageNum);
      if (cancelled) return;

      const viewport = page.getViewport({ scale });
      const canvas = canvasRef.current!;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      canvas.height = viewport.height;
      canvas.width = viewport.width;

      renderTask = page.render({ canvas, canvasContext: ctx, viewport });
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

    renderPage();
    return () => {
      cancelled = true;
      renderTask?.cancel();
    };
  }, [pdfDoc, pageNum, scale, showText]);

  const handleDownload = () => {
    if (!rawBuffer) return;
    downloadArrayBuffer(file.pdf?.originalName ?? `${file.title}.pdf`, rawBuffer);
    onNotify('PDF dosyası indirildi.', 'success');
  };

  return (
    <div className="flex h-[calc(100vh-57px)] flex-col bg-slate-100 dark:bg-slate-950 pb-16 md:pb-0">
      {/* Top Toolbar */}
      <div className="no-print flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 sm:px-4 py-2.5">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1 rounded-md px-2 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ChevronLeft className="h-4 w-4" />
            <span className="hidden sm:inline">Ana Sayfa</span>
          </button>
          <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">/</span>
          <span className="truncate font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
            {file.title}
          </span>
          {file.pdf && (
            <span className="hidden lg:inline font-mono text-xs tabular-nums text-slate-400 whitespace-nowrap">
              {formatBytes(file.pdf.sizeBytes)}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setShowText((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
              showText
                ? 'border-rose-600 bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300'
                : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <FileText className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Metin</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap cursor-pointer"
          >
            <Printer className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Yazdır</span>
          </button>
          <button
            type="button"
            disabled={!rawBuffer}
            onClick={handleDownload}
            className="inline-flex items-center gap-1.5 rounded-lg bg-rose-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-rose-800 disabled:opacity-50 whitespace-nowrap cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            İndir
          </button>
        </div>
      </div>

      {/* Pagination & Zoom Bar */}
      {numPages > 0 && !error && (
        <div className="no-print flex items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/70 px-4 py-1.5">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={pageNum <= 1}
              onClick={() => setPageNum((p) => Math.max(1, p - 1))}
              className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
              aria-label="Önceki sayfa"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="font-mono text-xs tabular-nums text-slate-700 dark:text-slate-300 px-1">
              Sayfa {pageNum} / {numPages}
            </span>
            <button
              type="button"
              disabled={pageNum >= numPages}
              onClick={() => setPageNum((p) => Math.min(numPages, p + 1))}
              className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
              aria-label="Sonraki sayfa"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setScale((s) => Math.max(0.5, Number((s - 0.2).toFixed(2))))}
              className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-800 cursor-pointer"
              aria-label="Uzaklaştır"
            >
              <ZoomOut className="h-4 w-4" />
            </button>
            <span className="font-mono text-xs tabular-nums text-slate-600 dark:text-slate-300 w-12 text-center">
              %{Math.round(scale * 100)}
            </span>
            <button
              type="button"
              onClick={() => setScale((s) => Math.min(3, Number((s + 0.2).toFixed(2))))}
              className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-800 cursor-pointer"
              aria-label="Yakınlaştır"
            >
              <ZoomIn className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* Viewport */}
      <div className="flex-1 overflow-auto p-4 sm:p-8">
        {loading ? (
          <div className="mx-auto max-w-xl py-20 text-center text-sm text-slate-500 dark:text-slate-400">
            PDF yükleniyor...
          </div>
        ) : error ? (
          <div className="mx-auto max-w-md rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center">
            <p className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              Görüntüleme Hatası
            </p>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">{error}</p>
          </div>
        ) : showText ? (
          <div className="mx-auto max-w-3xl rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-10">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-3">
              Sayfa {pageNum} — Çıkarılan Metin
            </p>
            <p className="whitespace-pre-wrap text-[15px] leading-relaxed text-slate-800 dark:text-slate-200">
              {pageText || 'Bu sayfada seçilebilir metin bulunamadı (taranmış görsel olabilir).'}
            </p>
          </div>
        ) : (
          <div className="flex justify-center">
            <canvas
              ref={canvasRef}
              className="print-surface max-w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-white shadow-sm"
            />
          </div>
        )}
      </div>
    </div>
  );
};

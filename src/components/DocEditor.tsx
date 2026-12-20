import React, { useEffect, useMemo, useRef, useState } from 'react';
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
  Strikethrough,
  Underline,
  Undo2,
} from 'lucide-react';
import { OfficeFile } from '../types';
import { downloadTextFile, escapeHtml, sanitizeFileName, sanitizeHtml } from '../utils/fileIo';

interface DocEditorProps {
  file: OfficeFile;
  onChange: (updated: OfficeFile) => void;
  onBack: () => void;
  onNotify: (text: string, tone?: 'neutral' | 'success' | 'error') => void;
}

function countStats(html: string): { words: number; chars: number } {
  const parser = new DOMParser();
  const doc = parser.parseFromString(html, 'text/html');
  const text = (doc.body.textContent ?? '').replace(/\s+/g, ' ').trim();
  if (!text) return { words: 0, chars: 0 };
  return {
    words: text.split(' ').length,
    chars: text.length,
  };
}

export const DocEditor: React.FC<DocEditorProps> = ({ file, onChange, onBack, onNotify }) => {
  const editorRef = useRef<HTMLDivElement>(null);
  const [title, setTitle] = useState(file.title);
  const [html, setHtml] = useState(file.doc?.html ?? '<p></p>');
  const [zoom, setZoom] = useState(100);

  useEffect(() => {
    setTitle(file.title);
    const nextHtml = sanitizeHtml(file.doc?.html ?? '<p></p>');
    setHtml(nextHtml);
    if (editorRef.current && editorRef.current.innerHTML !== nextHtml) {
      editorRef.current.innerHTML = nextHtml;
    }
  }, [file.id]);

  const stats = useMemo(() => countStats(html), [html]);

  const commitHtml = (nextRaw: string) => {
    const clean = sanitizeHtml(nextRaw);
    setHtml(clean);
    onChange({
      ...file,
      title: title.trim() || 'Adsız Belge',
      updatedAt: new Date().toISOString(),
      doc: { html: clean },
    });
  };

  const commitTitle = (nextTitle: string) => {
    setTitle(nextTitle);
    onChange({
      ...file,
      title: nextTitle,
      updatedAt: new Date().toISOString(),
      doc: { html },
    });
  };

  const exec = (command: string, value?: string) => {
    if (!editorRef.current) return;
    editorRef.current.focus();
    document.execCommand(command, false, value);
    commitHtml(editorRef.current.innerHTML);
  };

  const handleExportHtml = () => {
    const safeTitle = escapeHtml(title.trim() || 'Adsız Belge');
    const cleanBody = sanitizeHtml(html);
    const documentHtml = `<!doctype html>
<html lang="tr">
<head>
<meta charset="UTF-8" />
<title>${safeTitle}</title>
<style>
  body { font-family: system-ui, -apple-system, sans-serif; max-width: 760px; margin: 48px auto; padding: 0 24px; line-height: 1.7; color: #0f172a; }
  h1 { font-size: 2rem; margin-bottom: 0.75rem; }
  h2 { font-size: 1.4rem; margin-top: 1.5rem; }
  blockquote { background: #f1f5f9; padding: 12px 16px; border-radius: 8px; margin: 16px 0; font-style: italic; }
</style>
</head>
<body>${cleanBody}</body>
</html>`;
    downloadTextFile(`${sanitizeFileName(title)}.html`, documentHtml, 'text/html');
    onNotify('Belge HTML olarak indirildi.', 'success');
  };

  const handleExportTxt = () => {
    const parser = new DOMParser();
    const doc = parser.parseFromString(html, 'text/html');
    const text = (doc.body.innerText || doc.body.textContent || '').trim();
    downloadTextFile(`${sanitizeFileName(title)}.txt`, text, 'text/plain');
    onNotify('Belge TXT olarak indirildi.', 'success');
  };

  const toolbarBtnClass =
    'inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-700 dark:text-slate-200 hover:bg-slate-200/80 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0';

  return (
    <div className="flex h-[calc(100vh-57px)] flex-col bg-slate-100/80 dark:bg-slate-950 pb-16 md:pb-0">
      {/* Document Header Bar */}
      <div className="no-print flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-2.5">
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
          <input
            type="text"
            value={title}
            onChange={(e) => commitTitle(e.target.value)}
            aria-label="Belge başlığı"
            className="min-w-0 flex-1 max-w-md rounded-md px-2 py-1 font-display text-sm font-semibold text-slate-900 dark:text-slate-100 bg-transparent hover:bg-slate-100 dark:hover:bg-slate-800 focus:bg-slate-100 dark:focus:bg-slate-800 focus:outline-none truncate"
          />
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span className="hidden sm:inline font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400 mr-2">
            {stats.words} kelime · {stats.chars} karakter
          </span>
          <button
            type="button"
            onClick={handleExportTxt}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            TXT
          </button>
          <button
            type="button"
            onClick={handleExportHtml}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            HTML
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-800 transition-colors whitespace-nowrap cursor-pointer"
          >
            <Printer className="h-3.5 w-3.5" />
            Yazdır / PDF
          </button>
        </div>
      </div>

      {/* Formatting Toolbar */}
      <div className="no-print flex items-center justify-between gap-4 overflow-x-auto border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/70 px-4 py-1.5">
        <div className="flex items-center gap-0.5 shrink-0">
          <button type="button" title="Geri al" onClick={() => exec('undo')} className={toolbarBtnClass}>
            <Undo2 className="h-4 w-4" />
          </button>
          <button type="button" title="İleri al" onClick={() => exec('redo')} className={toolbarBtnClass}>
            <Redo2 className="h-4 w-4" />
          </button>
          <div className="mx-1.5 h-5 w-px bg-slate-200 dark:bg-slate-700" />
          <button type="button" title="Başlık 1" onClick={() => exec('formatBlock', '<h1>')} className={toolbarBtnClass}>
            <Heading1 className="h-4 w-4" />
          </button>
          <button type="button" title="Başlık 2" onClick={() => exec('formatBlock', '<h2>')} className={toolbarBtnClass}>
            <Heading2 className="h-4 w-4" />
          </button>
          <button
            type="button"
            title="Normal metin"
            onClick={() => exec('formatBlock', '<p>')}
            className="inline-flex h-8 items-center rounded-md px-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-200/80 dark:hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap"
          >
            Paragraf
          </button>
          <div className="mx-1.5 h-5 w-px bg-slate-200 dark:bg-slate-700" />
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
          <div className="mx-1.5 h-5 w-px bg-slate-200 dark:bg-slate-700" />
          <button type="button" title="Sola hizala" onClick={() => exec('justifyLeft')} className={toolbarBtnClass}>
            <AlignLeft className="h-4 w-4" />
          </button>
          <button type="button" title="Ortala" onClick={() => exec('justifyCenter')} className={toolbarBtnClass}>
            <AlignCenter className="h-4 w-4" />
          </button>
          <button type="button" title="Sağa hizala" onClick={() => exec('justifyRight')} className={toolbarBtnClass}>
            <AlignRight className="h-4 w-4" />
          </button>
          <div className="mx-1.5 h-5 w-px bg-slate-200 dark:bg-slate-700" />
          <button type="button" title="Madde işaretli liste" onClick={() => exec('insertUnorderedList')} className={toolbarBtnClass}>
            <List className="h-4 w-4" />
          </button>
          <button type="button" title="Numaralı liste" onClick={() => exec('insertOrderedList')} className={toolbarBtnClass}>
            <ListOrdered className="h-4 w-4" />
          </button>
          <button type="button" title="Alıntı" onClick={() => exec('formatBlock', '<blockquote>')} className={toolbarBtnClass}>
            <Quote className="h-4 w-4" />
          </button>
          <button type="button" title="Ayraç çizgisi" onClick={() => exec('insertHorizontalRule')} className={toolbarBtnClass}>
            <Minus className="h-4 w-4" />
          </button>
          <button type="button" title="Biçimlendirmeyi temizle" onClick={() => exec('removeFormat')} className={toolbarBtnClass}>
            <RemoveFormatting className="h-4 w-4" />
          </button>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <select
            aria-label="Yakınlaştırma"
            value={zoom}
            onChange={(e) => setZoom(Number(e.target.value))}
            className="rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 font-mono text-xs tabular-nums text-slate-700 dark:text-slate-200 focus:outline-none cursor-pointer"
          >
            <option value={85}>%85</option>
            <option value={100}>%100</option>
            <option value={115}>%115</option>
            <option value={130}>%130</option>
          </select>
        </div>
      </div>

      {/* Document Page Canvas */}
      <div className="flex-1 overflow-y-auto px-4 py-8 sm:px-8">
        <div
          className="print-surface mx-auto min-h-[960px] max-w-[820px] rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-8 py-12 sm:px-14 sm:py-16 shadow-xs transition-transform origin-top"
          style={{ fontSize: `${zoom}%` }}
        >
          <div
            ref={editorRef}
            contentEditable
            suppressContentEditableWarning
            onInput={(e) => commitHtml((e.target as HTMLDivElement).innerHTML)}
            className="doc-editor min-h-[820px] text-[15px] leading-relaxed text-slate-900 dark:text-slate-100"
          />
        </div>
      </div>
    </div>
  );
};

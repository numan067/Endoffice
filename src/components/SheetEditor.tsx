import React, { useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Bold,
  ChevronLeft,
  Download,
  Plus,
  Save,
  Upload,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { CellAlign, CellFormat, OfficeFile, SheetCell, SheetData } from '../types';
import {
  cellId,
  colIndexToLetter,
  csvToSheet,
  evaluateCellValue,
  formatCellValue,
} from '../utils/formula';
import { importAnyOfficeFile } from '../utils/officeParsers';
import { saveFileOverOriginal } from '../utils/saveOverOriginal';
import { useTouchGestures } from '../hooks/useTouchGestures';
import { EditorImperativeHandle } from './PdfViewer';

interface SheetEditorProps {
  file: OfficeFile;
  onChange: (updated: OfficeFile) => void;
  onBack: () => void;
  onNotify: (text: string, tone?: 'neutral' | 'success' | 'error') => void;
  onDirtyChange?: (dirty: boolean) => void;
  editorRef?: React.Ref<EditorImperativeHandle>;
}

export const SheetEditor: React.FC<SheetEditorProps> = ({
  file,
  onChange,
  onBack,
  onNotify,
  onDirtyChange,
  editorRef,
}) => {
  const [title, setTitle] = useState(file.title);
  const [sheet, setSheet] = useState<SheetData>(
    file.sheet ?? { rows: 30, cols: 12, cells: {} },
  );
  const [selected, setSelected] = useState<{ row: number; col: number }>({ row: 0, col: 0 });
  const [editing, setEditing] = useState(false);
  const [draftValue, setDraftValue] = useState('');
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [zoomScale, setZoomScale] = useState(1.0);
  const csvInputRef = useRef<HTMLInputElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setTitle(file.title);
    setSheet(file.sheet ?? { rows: 30, cols: 12, cells: {} });
    setSelected({ row: 0, col: 0 });
    setEditing(false);
    setDirty(false);
    setZoomScale(1.0);
  }, [file.id]);

  useEffect(() => {
    onDirtyChange?.(dirty);
  }, [dirty, onDirtyChange]);

  const { gestureHandlers, gestureState, bindElement } = useTouchGestures({
    scale: zoomScale,
    minScale: 0.65,
    maxScale: 2.2,
    disableSwipe: true,
    scrollContainerRef: scrollRef,
    onScaleChange: (next) => setZoomScale(next),
  });

  const activeId = cellId(selected.row, selected.col);
  const activeCell: SheetCell = sheet.cells[activeId] ?? { raw: '' };

  useEffect(() => {
    if (!editing) {
      setDraftValue(activeCell.raw);
    }
  }, [activeId, activeCell.raw, editing]);

  const buildSyncedSheet = (nextSheet: SheetData): SheetData => {
    const names =
      nextSheet.sheetNames && nextSheet.sheetNames.length > 0
        ? nextSheet.sheetNames
        : ['Sayfa1'];
    const activeIdx = nextSheet.activeSheetIndex ?? 0;
    const activeName = names[activeIdx] ?? names[0];
    return {
      ...nextSheet,
      sheetNames: names,
      activeSheetIndex: activeIdx,
      allSheets: {
        ...(nextSheet.allSheets ?? {}),
        [activeName]: nextSheet.cells,
      },
    };
  };

  const updateSheetDraft = (nextSheet: SheetData, nextTitle = title) => {
    setSheet(buildSyncedSheet(nextSheet));
    setTitle(nextTitle);
    setDirty(true);
  };

  const handleSave = async (forceExportDownload = false): Promise<boolean> => {
    setSaving(true);
    try {
      // Commit any currently focused cell draft before serializing
      let finalSheet = buildSyncedSheet(sheet);
      if (editing && draftValue !== (finalSheet.cells[activeId]?.raw ?? '')) {
        const nextCells = { ...finalSheet.cells };
        if (draftValue === '') {
          delete nextCells[activeId];
        } else {
          nextCells[activeId] = { ...(nextCells[activeId] ?? { raw: '' }), raw: draftValue };
        }
        finalSheet = buildSyncedSheet({ ...finalSheet, cells: nextCells });
        setSheet(finalSheet);
        setEditing(false);
      }

      const updatedFile: OfficeFile = {
        ...file,
        title: title.trim() || 'Adsız Tablo',
        updatedAt: new Date().toISOString(),
        sheet: finalSheet,
      };
      onChange(updatedFile);
      const res = await saveFileOverOriginal(updatedFile, { forceExportDownload });
      setDirty(false);
      onNotify(res.message, 'success');
      return true;
    } catch {
      onNotify('Tablo kaydedilirken hata oluştu.', 'error');
      return false;
    } finally {
      setSaving(false);
    }
  };

  const handleDiscard = () => {
    setTitle(file.title);
    setSheet(file.sheet ?? { rows: 30, cols: 12, cells: {} });
    setEditing(false);
    setDirty(false);
  };

  useImperativeHandle(editorRef, () => ({
    save: () => handleSave(false),
    discard: handleDiscard,
    isDirty: () => dirty || (editing && draftValue !== activeCell.raw),
  }));

  const switchSheet = (index: number) => {
    const names = sheet.sheetNames && sheet.sheetNames.length > 0 ? sheet.sheetNames : ['Sayfa1'];
    const currIdx = sheet.activeSheetIndex ?? 0;
    if (index === currIdx || index < 0 || index >= names.length) return;
    const currName = names[currIdx] ?? names[0];
    const updatedAll = {
      ...(sheet.allSheets ?? {}),
      [currName]: sheet.cells,
    };
    const nextName = names[index];
    const nextCells = updatedAll[nextName] ?? {};
    setSelected({ row: 0, col: 0 });
    setEditing(false);
    setSheet({
      ...sheet,
      sheetNames: names,
      activeSheetIndex: index,
      allSheets: updatedAll,
      cells: nextCells,
    });
  };

  const addNewSheetTab = () => {
    const names = sheet.sheetNames && sheet.sheetNames.length > 0 ? sheet.sheetNames : ['Sayfa1'];
    const currIdx = sheet.activeSheetIndex ?? 0;
    const currName = names[currIdx] ?? names[0];
    let n = names.length + 1;
    let newName = `Sayfa${n}`;
    while (names.includes(newName)) {
      n += 1;
      newName = `Sayfa${n}`;
    }
    const nextNames = [...names, newName];
    const nextAll = {
      ...(sheet.allSheets ?? {}),
      [currName]: sheet.cells,
      [newName]: {},
    };
    setSelected({ row: 0, col: 0 });
    setEditing(false);
    updateSheetDraft({
      ...sheet,
      sheetNames: nextNames,
      activeSheetIndex: nextNames.length - 1,
      allSheets: nextAll,
      cells: {},
    });
  };

  const updateCell = (id: string, patch: Partial<SheetCell>) => {
    const prev = sheet.cells[id] ?? { raw: '' };
    const nextCell: SheetCell = { ...prev, ...patch };
    const nextCells = { ...sheet.cells };
    if (
      nextCell.raw === '' &&
      !nextCell.bold &&
      !nextCell.align &&
      (!nextCell.format || nextCell.format === 'general')
    ) {
      delete nextCells[id];
    } else {
      nextCells[id] = nextCell;
    }
    updateSheetDraft({ ...sheet, cells: nextCells });
  };

  const commitDraft = (val: string) => {
    if (val !== activeCell.raw) {
      updateCell(activeId, { raw: val });
    }
    setEditing(false);
  };

  const moveSelection = (dRow: number, dCol: number) => {
    const nextRow = Math.max(0, Math.min(sheet.rows - 1, selected.row + dRow));
    const nextCol = Math.max(0, Math.min(sheet.cols - 1, selected.col + dCol));
    setSelected({ row: nextRow, col: nextCol });
    setEditing(false);
  };

  const handleImportCsv = async (selectedFile: File) => {
    const ext = selectedFile.name.split('.').pop()?.toLowerCase() ?? '';
    if (ext === 'xlsx' || ext === 'xls' || ext === 'xlsm' || ext === 'xlsb') {
      try {
        const parsed = await importAnyOfficeFile(selectedFile);
        if (parsed.sheet) {
          updateSheetDraft(parsed.sheet);
          onNotify('Excel çalışma kitabı tabloya aktarıldı.', 'success');
          return;
        }
      } catch {
        onNotify('Excel dosyası okunamadı.', 'error');
        return;
      }
    }
    const reader = new FileReader();
    reader.onload = () => {
      const content = String(reader.result ?? '');
      const imported = csvToSheet(content);
      updateSheetDraft(imported);
      onNotify('CSV verileri tabloya aktarıldı.', 'success');
    };
    reader.readAsText(selectedFile, 'utf-8');
  };

  const activeEvaluated = useMemo(
    () => evaluateCellValue(activeId, sheet.cells),
    [activeId, sheet.cells],
  );

  const rowNumbers = useMemo(
    () => Array.from({ length: sheet.rows }, (_, i) => i),
    [sheet.rows],
  );
  const colNumbers = useMemo(
    () => Array.from({ length: sheet.cols }, (_, i) => i),
    [sheet.cols],
  );

  const toolBtn = (active?: boolean) =>
    `inline-flex h-8 items-center justify-center rounded-md px-2 text-xs font-medium transition-colors cursor-pointer shrink-0 ${
      active
        ? 'bg-emerald-100 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300'
        : 'text-slate-700 dark:text-slate-200 hover:bg-slate-200/80 dark:hover:bg-white/10'
    }`;

  return (
    <div className="flex h-[100dvh] flex-col bg-slate-50 dark:bg-[#141518] pt-safe pb-safe">
      {/* Header Bar */}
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
            <input
              type="text"
              value={title}
              onChange={(e) => updateSheetDraft(sheet, e.target.value)}
              aria-label="Tablo başlığı"
              className="w-full rounded-md px-1.5 py-0.5 font-display text-sm font-semibold text-slate-900 dark:text-white bg-transparent hover:bg-slate-100 dark:hover:bg-white/5 focus:outline-none truncate"
            />
            {dirty && (
              <p className="px-1.5 text-[10px] font-medium text-amber-600 dark:text-amber-400">
                Kaydedilmemiş değişiklik
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <input
            ref={csvInputRef}
            type="file"
            accept=".xlsx,.xls,.xlsm,.xlsb,.xltx,.xlt,.csv,.txt"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void handleImportCsv(f);
              e.target.value = '';
            }}
          />
          <button
            type="button"
            onClick={() => csvInputRef.current?.click()}
            className="hidden sm:inline-flex h-9 w-9 items-center justify-center rounded-full border border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
            title="Veri aktar"
          >
            <Upload className="h-4 w-4" />
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSave(false)}
            className={`inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold text-white whitespace-nowrap cursor-pointer disabled:opacity-50 ${
              dirty ? 'bg-[#2563eb] hover:bg-[#1d4ed8]' : 'bg-emerald-600 hover:bg-emerald-700'
            }`}
          >
            <Save className="h-3.5 w-3.5" />
            <span>{saving ? 'Kaydediliyor' : 'Kaydet'}</span>
          </button>
          <button
            type="button"
            onClick={() => void handleSave(true)}
            className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
            aria-label="Farklı kaydet / indir"
            title="Dışa aktar"
          >
            <Download className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Formatting & Zoom Toolbar */}
      <div className="flex items-center justify-between gap-2 overflow-x-auto border-b border-slate-200 dark:border-white/[0.06] bg-slate-50 dark:bg-[#16181c] px-3 py-1.5">
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            title="Kalın"
            onClick={() => updateCell(activeId, { bold: !activeCell.bold })}
            className={toolBtn(activeCell.bold)}
          >
            <Bold className="h-4 w-4" />
          </button>
          <div className="mx-1 h-5 w-px bg-slate-200 dark:bg-white/10" />
          {(
            [
              ['left', AlignLeft, 'Sola hizala'],
              ['center', AlignCenter, 'Ortala'],
              ['right', AlignRight, 'Sağa hizala'],
            ] as const
          ).map(([alignKey, Icon, label]) => (
            <button
              key={alignKey}
              type="button"
              title={label}
              onClick={() => updateCell(activeId, { align: alignKey as CellAlign })}
              className={toolBtn(activeCell.align === alignKey)}
            >
              <Icon className="h-4 w-4" />
            </button>
          ))}
          <select
            aria-label="Hücre biçimi"
            value={activeCell.format ?? 'general'}
            onChange={(e) => updateCell(activeId, { format: e.target.value as CellFormat })}
            className="h-8 rounded-md border border-slate-200 dark:border-white/10 bg-white dark:bg-[#1e2024] px-2 text-xs text-slate-700 dark:text-slate-200 focus:outline-none cursor-pointer"
          >
            <option value="general">Genel</option>
            <option value="number">Sayı</option>
            <option value="currency">Para (₺)</option>
            <option value="percent">Yüzde (%)</option>
          </select>
          <button
            type="button"
            onClick={() => updateSheetDraft({ ...sheet, rows: sheet.rows + 10 })}
            className="inline-flex h-8 items-center gap-1 rounded-md px-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-200/80 dark:hover:bg-white/10 whitespace-nowrap cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            Satır
          </button>
          <button
            type="button"
            onClick={() => updateSheetDraft({ ...sheet, cols: sheet.cols + 2 })}
            className="inline-flex h-8 items-center gap-1 rounded-md px-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-200/80 dark:hover:bg-white/10 whitespace-nowrap cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            Sütun
          </button>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setZoomScale((s) => Math.max(0.65, Number((s - 0.15).toFixed(2))))}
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
            onClick={() => setZoomScale((s) => Math.min(2.2, Number((s + 0.15).toFixed(2))))}
            className="inline-flex h-7 w-7 items-center justify-center rounded-full text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-white/10 cursor-pointer"
            aria-label="Büyüt"
          >
            <ZoomIn className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Formula Bar */}
      <div className="flex items-center gap-2 border-b border-slate-200 dark:border-white/[0.06] bg-white dark:bg-[#1a1c20] px-3 py-1.5">
        <span className="inline-flex h-7 w-12 items-center justify-center rounded border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#141518] font-mono text-xs font-semibold tabular-nums text-slate-700 dark:text-slate-200 shrink-0">
          {activeId}
        </span>
        <span className="font-mono text-xs italic text-slate-400 select-none">fx</span>
        <input
          type="text"
          value={draftValue}
          onFocus={() => setEditing(true)}
          onChange={(e) => {
            setDraftValue(e.target.value);
            if (!dirty) setDirty(true);
          }}
          onBlur={() => {
            if (editing) commitDraft(draftValue);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              commitDraft(draftValue);
              moveSelection(1, 0);
            } else if (e.key === 'Escape') {
              setDraftValue(activeCell.raw);
              setEditing(false);
            }
          }}
          placeholder="Değer veya formül girin (ör. =TOPLA(B2:B6))"
          className="h-7 flex-1 rounded border border-transparent bg-transparent px-2 font-mono text-xs text-slate-900 dark:text-white focus:border-emerald-600 focus:bg-slate-50 dark:focus:bg-[#141518] focus:outline-none"
        />
        {activeCell.raw.startsWith('=') && (
          <span className="hidden sm:inline font-mono text-xs tabular-nums text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
            = {formatCellValue(activeEvaluated, activeCell.format)}
          </span>
        )}
      </div>

      {/* Pinch-Zoomable Spreadsheet Grid */}
      <div
        ref={(node) => {
          scrollRef.current = node;
          bindElement.current = node;
        }}
        {...gestureHandlers}
        className="flex-1 overflow-auto bg-white dark:bg-[#141518]"
      >
        <div
          style={{
            transform: `scale(${zoomScale * gestureState.livePinchMultiplier})`,
            transformOrigin: '0 0',
            width: 'max-content',
          }}
        >
          <table className="border-collapse table-fixed">
            <thead>
              <tr>
                <th className="sticky top-0 left-0 z-20 h-8 w-11 border-b border-r border-slate-200 dark:border-white/10 bg-slate-100 dark:bg-[#1e2024]" />
                {colNumbers.map((c) => (
                  <th
                    key={c}
                    className={`sticky top-0 z-10 h-8 w-28 border-b border-r border-slate-200 dark:border-white/10 font-mono text-[11px] font-medium select-none ${
                      selected.col === c
                        ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300'
                        : 'bg-slate-100 dark:bg-[#1e2024] text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {colIndexToLetter(c)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rowNumbers.map((r) => (
                <tr key={r}>
                  <th
                    className={`sticky left-0 z-10 h-9 w-11 border-b border-r border-slate-200 dark:border-white/10 font-mono text-[11px] font-medium tabular-nums select-none ${
                      selected.row === r
                        ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300'
                        : 'bg-slate-100 dark:bg-[#1e2024] text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {r + 1}
                  </th>
                  {colNumbers.map((c) => {
                    const id = cellId(r, c);
                    const cell = sheet.cells[id];
                    const isSelected = selected.row === r && selected.col === c;
                    const evaluated = evaluateCellValue(id, sheet.cells);
                    const display = cell?.raw ? formatCellValue(evaluated, cell.format) : '';
                    const alignClass =
                      cell?.align === 'right'
                        ? 'text-right'
                        : cell?.align === 'center'
                          ? 'text-center'
                          : typeof evaluated === 'number'
                            ? 'text-right'
                            : 'text-left';

                    return (
                      <td
                        key={id}
                        onClick={() => {
                          if (editing && activeId !== id) {
                            commitDraft(draftValue);
                          }
                          setSelected({ row: r, col: c });
                        }}
                        onDoubleClick={() => {
                          setSelected({ row: r, col: c });
                          setDraftValue(cell?.raw ?? '');
                          setEditing(true);
                        }}
                        tabIndex={isSelected ? 0 : -1}
                        onKeyDown={(e) => {
                          if (editing) return;
                          if (e.key === 'ArrowDown') {
                            e.preventDefault();
                            moveSelection(1, 0);
                          } else if (e.key === 'ArrowUp') {
                            e.preventDefault();
                            moveSelection(-1, 0);
                          } else if (e.key === 'ArrowRight' || e.key === 'Tab') {
                            e.preventDefault();
                            moveSelection(0, 1);
                          } else if (e.key === 'ArrowLeft') {
                            e.preventDefault();
                            moveSelection(0, -1);
                          } else if (e.key === 'Enter' || e.key === 'F2') {
                            e.preventDefault();
                            setDraftValue(cell?.raw ?? '');
                            setEditing(true);
                          } else if (e.key === 'Backspace' || e.key === 'Delete') {
                            e.preventDefault();
                            updateCell(id, { raw: '' });
                          } else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
                            e.preventDefault();
                            setDraftValue(e.key);
                            setEditing(true);
                          }
                        }}
                        className={`h-9 w-28 border-b border-r border-slate-200 dark:border-white/10 px-2 text-xs tabular-nums outline-none cursor-cell ${alignClass} ${
                          isSelected
                            ? 'ring-2 ring-inset ring-emerald-500 bg-emerald-50/30 dark:bg-emerald-950/25'
                            : 'bg-white dark:bg-[#141518] hover:bg-slate-50 dark:hover:bg-white/[0.03]'
                        } ${cell?.bold ? 'font-semibold text-slate-900 dark:text-white' : 'text-slate-800 dark:text-slate-200'}`}
                      >
                        {isSelected && editing ? (
                          <input
                            type="text"
                            autoFocus
                            value={draftValue}
                            onChange={(e) => {
                              setDraftValue(e.target.value);
                              if (!dirty) setDirty(true);
                            }}
                            onBlur={() => commitDraft(draftValue)}
                            onKeyDown={(e) => {
                              e.stopPropagation();
                              if (e.key === 'Enter') {
                                commitDraft(draftValue);
                                moveSelection(1, 0);
                              } else if (e.key === 'Tab') {
                                e.preventDefault();
                                commitDraft(draftValue);
                                moveSelection(0, 1);
                              } else if (e.key === 'Escape') {
                                setDraftValue(cell?.raw ?? '');
                                setEditing(false);
                              }
                            }}
                            className="h-full w-full bg-transparent font-mono text-xs text-slate-900 dark:text-white focus:outline-none"
                          />
                        ) : (
                          <span className="block truncate font-mono text-[12px]">{display}</span>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Multi-Sheet Bottom Bar */}
      <div className="flex items-center gap-1 overflow-x-auto border-t border-slate-200 dark:border-white/[0.08] bg-slate-100 dark:bg-[#1a1c20] px-3 py-1.5 shrink-0">
        {(sheet.sheetNames && sheet.sheetNames.length > 0 ? sheet.sheetNames : ['Sayfa1']).map(
          (name, idx) => {
            const active = (sheet.activeSheetIndex ?? 0) === idx;
            return (
              <button
                key={`${name}_${idx}`}
                type="button"
                onClick={() => switchSheet(idx)}
                className={`rounded-md px-3 py-1 text-xs font-medium whitespace-nowrap cursor-pointer transition-colors ${
                  active
                    ? 'bg-white dark:bg-[#2a2d34] text-emerald-700 dark:text-emerald-400 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-200/70 dark:hover:bg-white/5'
                }`}
              >
                {name}
              </button>
            );
          },
        )}
        <button
          type="button"
          onClick={addNewSheetTab}
          title="Yeni sayfa ekle"
          className="ml-1 inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-white/10 cursor-pointer shrink-0"
        >
          <Plus className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
};

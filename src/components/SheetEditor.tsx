import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Bold,
  ChevronLeft,
  Download,
  Plus,
  Upload,
} from 'lucide-react';
import { CellAlign, CellFormat, OfficeFile, SheetCell, SheetData } from '../types';
import { downloadTextFile, sanitizeFileName } from '../utils/fileIo';
import {
  cellId,
  colIndexToLetter,
  csvToSheet,
  evaluateCellValue,
  formatCellValue,
  sheetToCsv,
} from '../utils/formula';
import { exportSheetToXlsx, importAnyOfficeFile } from '../utils/officeParsers';

interface SheetEditorProps {
  file: OfficeFile;
  onChange: (updated: OfficeFile) => void;
  onBack: () => void;
  onNotify: (text: string, tone?: 'neutral' | 'success' | 'error') => void;
}

export const SheetEditor: React.FC<SheetEditorProps> = ({
  file,
  onChange,
  onBack,
  onNotify,
}) => {
  const [title, setTitle] = useState(file.title);
  const [sheet, setSheet] = useState<SheetData>(
    file.sheet ?? { rows: 30, cols: 12, cells: {} },
  );
  const [selected, setSelected] = useState<{ row: number; col: number }>({ row: 0, col: 0 });
  const [editing, setEditing] = useState(false);
  const [draftValue, setDraftValue] = useState('');
  const csvInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setTitle(file.title);
    setSheet(file.sheet ?? { rows: 30, cols: 12, cells: {} });
    setSelected({ row: 0, col: 0 });
    setEditing(false);
  }, [file.id]);

  const activeId = cellId(selected.row, selected.col);
  const activeCell: SheetCell = sheet.cells[activeId] ?? { raw: '' };

  useEffect(() => {
    if (!editing) {
      setDraftValue(activeCell.raw);
    }
  }, [activeId, activeCell.raw, editing]);

  const persistSheet = (nextSheet: SheetData, nextTitle = title) => {
    const names =
      nextSheet.sheetNames && nextSheet.sheetNames.length > 0
        ? nextSheet.sheetNames
        : ['Sayfa1'];
    const activeIdx = nextSheet.activeSheetIndex ?? 0;
    const activeName = names[activeIdx] ?? names[0];
    const synced: SheetData = {
      ...nextSheet,
      sheetNames: names,
      activeSheetIndex: activeIdx,
      allSheets: {
        ...(nextSheet.allSheets ?? {}),
        [activeName]: nextSheet.cells,
      },
    };
    setSheet(synced);
    onChange({
      ...file,
      title: nextTitle,
      updatedAt: new Date().toISOString(),
      sheet: synced,
    });
  };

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
    const nextSheet: SheetData = {
      ...sheet,
      sheetNames: names,
      activeSheetIndex: index,
      allSheets: updatedAll,
      cells: nextCells,
    };
    setSelected({ row: 0, col: 0 });
    setEditing(false);
    setSheet(nextSheet);
    onChange({
      ...file,
      title,
      updatedAt: new Date().toISOString(),
      sheet: nextSheet,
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
    const nextSheet: SheetData = {
      ...sheet,
      sheetNames: nextNames,
      activeSheetIndex: nextNames.length - 1,
      allSheets: nextAll,
      cells: {},
    };
    setSelected({ row: 0, col: 0 });
    setEditing(false);
    setSheet(nextSheet);
    onChange({
      ...file,
      title,
      updatedAt: new Date().toISOString(),
      sheet: nextSheet,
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
    persistSheet({ ...sheet, cells: nextCells });
  };

  const commitDraft = (val: string) => {
    updateCell(activeId, { raw: val });
    setEditing(false);
  };

  const moveSelection = (dRow: number, dCol: number) => {
    const nextRow = Math.max(0, Math.min(sheet.rows - 1, selected.row + dRow));
    const nextCol = Math.max(0, Math.min(sheet.cols - 1, selected.col + dCol));
    setSelected({ row: nextRow, col: nextCol });
    setEditing(false);
  };

  const handleExportCsv = () => {
    const csv = sheetToCsv(sheet);
    downloadTextFile(`${sanitizeFileName(title)}.csv`, csv, 'text/csv');
    onNotify('Tablo CSV olarak indirildi.', 'success');
  };

  const handleImportCsv = async (selectedFile: File) => {
    const ext = selectedFile.name.split('.').pop()?.toLowerCase() ?? '';
    if (ext === 'xlsx' || ext === 'xls' || ext === 'xlsm' || ext === 'xlsb') {
      try {
        const parsed = await importAnyOfficeFile(selectedFile);
        if (parsed.sheet) {
          persistSheet(parsed.sheet);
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
      persistSheet(imported);
      onNotify('CSV verileri tabloya aktarıldı.', 'success');
    };
    reader.readAsText(selectedFile, 'utf-8');
  };

  const handleExportXlsx = () => {
    exportSheetToXlsx(title, sheet);
    onNotify('Tablo Excel (.xlsx) olarak indirildi.', 'success');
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
        : 'text-slate-700 dark:text-slate-200 hover:bg-slate-200/80 dark:hover:bg-slate-800'
    }`;

  return (
    <div className="flex h-[calc(100vh-57px)] flex-col bg-slate-50 dark:bg-slate-950 pb-14 md:pb-0">
      {/* Header Bar */}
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
          <input
            type="text"
            value={title}
            onChange={(e) => {
              setTitle(e.target.value);
              persistSheet(sheet, e.target.value);
            }}
            aria-label="Tablo başlığı"
            className="min-w-0 flex-1 max-w-md rounded-md px-2 py-1 font-display text-sm font-semibold text-slate-900 dark:text-slate-100 bg-transparent hover:bg-slate-100 dark:hover:bg-slate-800 focus:bg-slate-100 dark:focus:bg-slate-800 focus:outline-none truncate"
          />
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
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap cursor-pointer"
          >
            <Upload className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Yükle</span>
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            CSV
          </button>
          <button
            type="button"
            onClick={handleExportXlsx}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-800 transition-colors whitespace-nowrap cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            XLSX
          </button>
        </div>
      </div>

      {/* Formatting Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/70 px-4 py-1.5">
        <div className="flex items-center gap-1 overflow-x-auto">
          <button
            type="button"
            title="Kalın"
            onClick={() => updateCell(activeId, { bold: !activeCell.bold })}
            className={toolBtn(activeCell.bold)}
          >
            <Bold className="h-4 w-4" />
          </button>
          <div className="mx-1 h-5 w-px bg-slate-200 dark:bg-slate-700" />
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
          <div className="mx-1 h-5 w-px bg-slate-200 dark:bg-slate-700" />
          <select
            aria-label="Hücre biçimi"
            value={activeCell.format ?? 'general'}
            onChange={(e) => updateCell(activeId, { format: e.target.value as CellFormat })}
            className="h-8 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 text-xs text-slate-700 dark:text-slate-200 focus:outline-none cursor-pointer"
          >
            <option value="general">Genel</option>
            <option value="number">Sayı</option>
            <option value="currency">Para Birimi (₺)</option>
            <option value="percent">Yüzde (%)</option>
          </select>
          <div className="mx-1 h-5 w-px bg-slate-200 dark:bg-slate-700" />
          <button
            type="button"
            onClick={() => persistSheet({ ...sheet, rows: sheet.rows + 10 })}
            className="inline-flex h-8 items-center gap-1 rounded-md px-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-200/80 dark:hover:bg-slate-800 transition-colors whitespace-nowrap cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            10 Satır
          </button>
          <button
            type="button"
            onClick={() => persistSheet({ ...sheet, cols: sheet.cols + 2 })}
            className="inline-flex h-8 items-center gap-1 rounded-md px-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-200/80 dark:hover:bg-slate-800 transition-colors whitespace-nowrap cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            2 Sütun
          </button>
        </div>

        <p className="hidden lg:block font-mono text-[11px] text-slate-500 dark:text-slate-400">
          Formüller: =TOPLA(A1:A5) · =ORT(B1:B5) · =MIN(...) · =MAX(...) · =SAY(...)
        </p>
      </div>

      {/* Formula Bar */}
      <div className="flex items-center gap-2 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-1.5">
        <span className="inline-flex h-7 w-14 items-center justify-center rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono text-xs font-semibold tabular-nums text-slate-700 dark:text-slate-200 shrink-0">
          {activeId}
        </span>
        <span className="font-mono text-xs italic text-slate-400 px-1 select-none">fx</span>
        <input
          type="text"
          value={draftValue}
          onFocus={() => setEditing(true)}
          onChange={(e) => setDraftValue(e.target.value)}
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
          className="h-7 flex-1 rounded border border-transparent bg-transparent px-2 font-mono text-xs text-slate-900 dark:text-slate-100 focus:border-emerald-600 focus:bg-slate-50 dark:focus:bg-slate-950 focus:outline-none"
        />
        {activeCell.raw.startsWith('=') && (
          <span className="hidden sm:inline font-mono text-xs tabular-nums text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
            = {formatCellValue(activeEvaluated, activeCell.format)}
          </span>
        )}
      </div>

      {/* Spreadsheet Grid */}
      <div className="flex-1 overflow-auto bg-white dark:bg-slate-950">
        <table className="border-collapse table-fixed">
          <thead>
            <tr>
              <th className="sticky top-0 left-0 z-20 h-8 w-12 border-b border-r border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900" />
              {colNumbers.map((c) => (
                <th
                  key={c}
                  className={`sticky top-0 z-10 h-8 w-32 border-b border-r border-slate-200 dark:border-slate-800 font-mono text-[11px] font-medium select-none ${
                    selected.col === c
                      ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300'
                      : 'bg-slate-100 dark:bg-slate-900 text-slate-500 dark:text-slate-400'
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
                  className={`sticky left-0 z-10 h-9 w-12 border-b border-r border-slate-200 dark:border-slate-800 font-mono text-[11px] font-medium tabular-nums select-none ${
                    selected.row === r
                      ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300'
                      : 'bg-slate-100 dark:bg-slate-900 text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {r + 1}
                </th>
                {colNumbers.map((c) => {
                  const id = cellId(r, c);
                  const cell = sheet.cells[id];
                  const isSelected = selected.row === r && selected.col === c;
                  const evaluated = evaluateCellValue(id, sheet.cells);
                  const display = cell?.raw
                    ? formatCellValue(evaluated, cell.format)
                    : '';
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
                      className={`h-9 w-32 border-b border-r border-slate-200 dark:border-slate-800 px-2 text-xs tabular-nums outline-none cursor-cell ${alignClass} ${
                        isSelected
                          ? 'ring-2 ring-inset ring-emerald-600 bg-emerald-50/30 dark:bg-emerald-950/20'
                          : 'bg-white dark:bg-slate-950 hover:bg-slate-50 dark:hover:bg-slate-900/50'
                      } ${cell?.bold ? 'font-semibold text-slate-900 dark:text-slate-100' : 'text-slate-800 dark:text-slate-200'}`}
                    >
                      {isSelected && editing ? (
                        <input
                          type="text"
                          autoFocus
                          value={draftValue}
                          onChange={(e) => setDraftValue(e.target.value)}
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
                          className="h-full w-full bg-transparent font-mono text-xs text-slate-900 dark:text-slate-100 focus:outline-none"
                        />
                      ) : (
                        <span className="block truncate font-mono text-[12px]">
                          {display}
                        </span>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Multi-Sheet Bottom Bar */}
      <div className="flex items-center gap-1 overflow-x-auto border-t border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900 px-3 py-1.5 shrink-0">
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
                    ? 'bg-white dark:bg-slate-800 text-emerald-700 dark:text-emerald-400 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-200/70 dark:hover:bg-slate-800/70'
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
          className="ml-1 inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800 cursor-pointer shrink-0"
        >
          <Plus className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
};

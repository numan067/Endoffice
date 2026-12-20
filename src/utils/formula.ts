import { CellFormat, SheetCell, SheetData } from '../types';

export function colIndexToLetter(index: number): string {
  let result = '';
  let n = index;
  while (n >= 0) {
    result = String.fromCharCode((n % 26) + 65) + result;
    n = Math.floor(n / 26) - 1;
  }
  return result;
}

export function letterToColIndex(letters: string): number {
  let index = 0;
  for (let i = 0; i < letters.length; i += 1) {
    index = index * 26 + (letters.toUpperCase().charCodeAt(i) - 64);
  }
  return index - 1;
}

export function cellId(row: number, col: number): string {
  return `${colIndexToLetter(col)}${row + 1}`;
}

export function parseCellRef(ref: string): { row: number; col: number } | null {
  const match = /^([A-Za-z]+)(\d+)$/.exec(ref.trim());
  if (!match) return null;
  const col = letterToColIndex(match[1]);
  const row = parseInt(match[2], 10) - 1;
  if (row < 0 || col < 0) return null;
  return { row, col };
}

function expandRange(rangeStr: string): string[] {
  const parts = rangeStr.split(':');
  if (parts.length !== 2) return [rangeStr.trim().toUpperCase()];
  const start = parseCellRef(parts[0]);
  const end = parseCellRef(parts[1]);
  if (!start || !end) return [];
  const rMin = Math.min(start.row, end.row);
  const rMax = Math.max(start.row, end.row);
  const cMin = Math.min(start.col, end.col);
  const cMax = Math.max(start.col, end.col);
  const refs: string[] = [];
  for (let r = rMin; r <= rMax; r += 1) {
    for (let c = cMin; c <= cMax; c += 1) {
      refs.push(cellId(r, c));
    }
  }
  return refs;
}

function tokenizeArithmetic(expr: string): string[] {
  const tokens: string[] = [];
  let i = 0;
  while (i < expr.length) {
    const ch = expr[i];
    if (ch === ' ' || ch === '\t') {
      i += 1;
      continue;
    }
    if ('+-*/()'.includes(ch)) {
      tokens.push(ch);
      i += 1;
      continue;
    }
    let num = '';
    while (i < expr.length && /[\d.]/.test(expr[i])) {
      num += expr[i];
      i += 1;
    }
    if (num.length > 0) {
      tokens.push(num);
      continue;
    }
    throw new Error('INVALID');
  }
  return tokens;
}

function evalArithmetic(expr: string): number {
  const tokens = tokenizeArithmetic(expr);
  let pos = 0;

  function parseExpression(): number {
    let left = parseTerm();
    while (pos < tokens.length && (tokens[pos] === '+' || tokens[pos] === '-')) {
      const op = tokens[pos];
      pos += 1;
      const right = parseTerm();
      left = op === '+' ? left + right : left - right;
    }
    return left;
  }

  function parseTerm(): number {
    let left = parseFactor();
    while (pos < tokens.length && (tokens[pos] === '*' || tokens[pos] === '/')) {
      const op = tokens[pos];
      pos += 1;
      const right = parseFactor();
      if (op === '/' && right === 0) {
        throw new Error('DIV0');
      }
      left = op === '*' ? left * right : left / right;
    }
    return left;
  }

  function parseFactor(): number {
    if (pos >= tokens.length) throw new Error('SYNTAX');
    const tok = tokens[pos];
    if (tok === '+' || tok === '-') {
      pos += 1;
      const val = parseFactor();
      return tok === '-' ? -val : val;
    }
    if (tok === '(') {
      pos += 1;
      const val = parseExpression();
      if (tokens[pos] !== ')') throw new Error('SYNTAX');
      pos += 1;
      return val;
    }
    const n = Number(tok);
    if (!Number.isFinite(n)) throw new Error('SYNTAX');
    pos += 1;
    return n;
  }

  const result = parseExpression();
  if (pos !== tokens.length) throw new Error('SYNTAX');
  return result;
}

export function evaluateCellValue(
  id: string,
  cells: Record<string, SheetCell>,
  visited: Set<string> = new Set(),
): string | number {
  const key = id.toUpperCase();
  const cell = cells[key];
  if (!cell || cell.raw === '') return '';
  const raw = cell.raw.trim();
  if (!raw.startsWith('=')) {
    const asNum = Number(raw.replace(',', '.'));
    if (raw !== '' && !Number.isNaN(asNum) && /^-?\d+([.,]\d+)?$/.test(raw)) {
      return asNum;
    }
    return raw;
  }

  if (visited.has(key)) return '#DÖNGÜ!';
  const nextVisited = new Set(visited);
  nextVisited.add(key);

  const formula = raw.slice(1).trim();

  const resolveArgNumbers = (argsStr: string): number[] => {
    const values: number[] = [];
    const parts = argsStr.split(/[;,]/);
    for (const part of parts) {
      const trimmed = part.trim();
      if (!trimmed) continue;
      if (trimmed.includes(':')) {
        for (const ref of expandRange(trimmed)) {
          const val = evaluateCellValue(ref, cells, nextVisited);
          if (typeof val === 'number' && Number.isFinite(val)) {
            values.push(val);
          }
        }
      } else if (/^[A-Za-z]+\d+$/.test(trimmed)) {
        const val = evaluateCellValue(trimmed, cells, nextVisited);
        if (typeof val === 'number' && Number.isFinite(val)) {
          values.push(val);
        }
      } else {
        const n = Number(trimmed.replace(',', '.'));
        if (!Number.isNaN(n)) values.push(n);
      }
    }
    return values;
  };

  try {
    // Support Turkish and English spreadsheet function names
    const replacedFunctions = formula.replace(
      /\b(SUM|TOPLA|AVG|AVERAGE|ORT|ORTALAMA|MIN|MAX|MAK|COUNT|SAY)\s*\(([^()]*)\)/gi,
      (_match, fn: string, args: string) => {
        const nums = resolveArgNumbers(args);
        const name = fn.toUpperCase();
        if (name === 'SUM' || name === 'TOPLA') {
          return String(nums.reduce((acc, v) => acc + v, 0));
        }
        if (name === 'AVG' || name === 'AVERAGE' || name === 'ORT' || name === 'ORTALAMA') {
          return nums.length === 0 ? '0' : String(nums.reduce((acc, v) => acc + v, 0) / nums.length);
        }
        if (name === 'MIN') {
          return nums.length === 0 ? '0' : String(Math.min(...nums));
        }
        if (name === 'MAX' || name === 'MAK') {
          return nums.length === 0 ? '0' : String(Math.max(...nums));
        }
        if (name === 'COUNT' || name === 'SAY') {
          return String(nums.length);
        }
        return '0';
      },
    );

    const replacedRefs = replacedFunctions.replace(/\b([A-Za-z]+\d+)\b/g, (ref: string) => {
      const val = evaluateCellValue(ref, cells, nextVisited);
      if (typeof val === 'string' && val.startsWith('#')) {
        throw new Error(val);
      }
      if (val === '') return '0';
      if (typeof val === 'number') return String(val);
      throw new Error('VALUE');
    });

    return evalArithmetic(replacedRefs);
  } catch (err) {
    if (err instanceof Error && err.message === 'DIV0') return '#SAYI/0!';
    if (err instanceof Error && err.message.startsWith('#')) return err.message;
    return '#HATA!';
  }
}

export function formatCellValue(value: string | number, format: CellFormat = 'general'): string {
  if (typeof value === 'string') return value;
  if (!Number.isFinite(value)) return '#HATA!';
  if (format === 'currency') {
    return new Intl.NumberFormat('tr-TR', {
      style: 'currency',
      currency: 'TRY',
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(value);
  }
  if (format === 'percent') {
    return new Intl.NumberFormat('tr-TR', {
      style: 'percent',
      minimumFractionDigits: 0,
      maximumFractionDigits: 1,
    }).format(value);
  }
  if (format === 'number') {
    return new Intl.NumberFormat('tr-TR', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(value);
  }
  return Number.isInteger(value)
    ? String(value)
    : value.toLocaleString('tr-TR', { maximumFractionDigits: 4 });
}

export function sheetToCsv(sheet: SheetData): string {
  const lines: string[] = [];
  let maxRow = 0;
  let maxCol = 0;
  for (const key of Object.keys(sheet.cells)) {
    const raw = sheet.cells[key]?.raw ?? '';
    if (raw === '') continue;
    const parsed = parseCellRef(key);
    if (!parsed) continue;
    maxRow = Math.max(maxRow, parsed.row);
    maxCol = Math.max(maxCol, parsed.col);
  }

  for (let r = 0; r <= maxRow; r += 1) {
    const rowValues: string[] = [];
    for (let c = 0; c <= maxCol; c += 1) {
      const id = cellId(r, c);
      const val = evaluateCellValue(id, sheet.cells);
      const str = String(val);
      const escaped = /[",\n]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
      rowValues.push(escaped);
    }
    lines.push(rowValues.join(','));
  }
  return lines.join('\n');
}

export function csvToSheet(csv: string): SheetData {
  const rows = csv.split(/\r?\n/);
  const cells: Record<string, SheetCell> = {};
  let maxCols = 10;

  rows.forEach((line, rIdx) => {
    if (line.trim() === '' && rIdx === rows.length - 1) return;
    const values: string[] = [];
    let current = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i += 1) {
      const ch = line[i];
      if (ch === '"' && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = !inQuotes;
      } else if ((ch === ',' || ch === ';') && !inQuotes) {
        values.push(current);
        current = '';
      } else {
        current += ch;
      }
    }
    values.push(current);
    maxCols = Math.max(maxCols, values.length);
    values.forEach((val, cIdx) => {
      if (val !== '') {
        cells[cellId(rIdx, cIdx)] = { raw: val };
      }
    });
  });

  return {
    rows: Math.max(30, rows.length + 5),
    cols: Math.max(12, maxCols + 2),
    cells,
  };
}

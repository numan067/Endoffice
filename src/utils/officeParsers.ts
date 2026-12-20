import JSZip from 'jszip';
import mammoth from 'mammoth';
import * as XLSX from 'xlsx';
import {
  ArchiveEntryInfo,
  CalendarEventItem,
  ContactCardItem,
  OfficeFile,
  SheetCell,
  SheetData,
  SlideItem,
} from '../types';
import { saveBlob } from './blobStore';
import { escapeHtml, plainTextToHtml, sanitizeHtml } from './fileIo';
import { cellId } from './formula';
import { getFormatSpec } from './officeFormats';
import { createId, nowIso } from './storage';

const EXCEL_EDIT_EXTS = new Set([
  'xlsx',
  'xls',
  'xlsm',
  'xlsb',
  'xltx',
  'xlt',
  'xltm',
  'csv',
]);

const WORD_OOXML_EXTS = new Set(['docx', 'docm', 'dotx', 'dotm']);
const PPT_OOXML_EXTS = new Set([
  'pptx',
  'pptm',
  'ppsx',
  'ppsm',
  'potx',
  'potm',
  'sldx',
  'sldm',
]);

const TEXT_XML_EXTS = new Set(['vdx', 'xsf', 'mpx', 'laccdb', 'ldb', 'xml', 'json']);

function detectSignature(bytes: Uint8Array): string {
  if (bytes.length < 4) return 'Kısa / Bilinmeyen Dosya';
  const hex = Array.from(bytes.slice(0, 16))
    .map((b) => b.toString(16).padStart(2, '0').toUpperCase())
    .join(' ');
  if (hex.startsWith('25 50 44 46')) return 'PDF Belgesi (%PDF)';
  if (hex.startsWith('50 4B 03 04') || hex.startsWith('50 4B 05 06')) {
    return 'OOXML / ZIP Paketi (PK)';
  }
  if (hex.startsWith('D0 CF 11 E0 A1 B1 1A E1')) {
    return 'Microsoft Bileşik Belge (OLE2)';
  }
  if (hex.startsWith('7B 5C 72 74 66')) return 'Zengin Metin (RTF)';
  if (hex.startsWith('21 42 44 4E')) return 'Outlook Veri Dosyası (PST/OST)';
  const asciiHeader = new TextDecoder('ascii', { fatal: false }).decode(bytes.slice(0, 24));
  if (asciiHeader.includes('Standard ACE DB')) return 'Microsoft Access ACE Veritabanı';
  if (asciiHeader.includes('Standard Jet DB')) return 'Microsoft Access Jet Veritabanı';
  if (hex.startsWith('49 49 2A 00') || hex.startsWith('4D 4D 00 2A') || hex.startsWith('45 50')) {
    return 'Görüntü / MDI Tarama Belgesi';
  }
  if (asciiHeader.startsWith('BEGIN:VCALENDAR')) return 'iCalendar Takvim (ICS)';
  if (asciiHeader.startsWith('BEGIN:VCARD')) return 'Elektronik Kartvizit (vCard)';
  return 'İkili / Özel Format';
}

function buildHexPreview(bytes: Uint8Array, maxBytes = 192): string {
  const slice = bytes.slice(0, maxBytes);
  const lines: string[] = [];
  for (let i = 0; i < slice.length; i += 16) {
    const chunk = slice.slice(i, i + 16);
    const offset = i.toString(16).padStart(4, '0').toUpperCase();
    const hex = Array.from(chunk)
      .map((b) => b.toString(16).padStart(2, '0').toUpperCase())
      .join(' ')
      .padEnd(16 * 3 - 1, ' ');
    const ascii = Array.from(chunk)
      .map((b) => (b >= 32 && b <= 126 ? String.fromCharCode(b) : '.'))
      .join('');
    lines.push(`${offset}  ${hex}  |${ascii}|`);
  }
  return lines.join('\n');
}

async function sha256Hex(buffer: ArrayBuffer): Promise<string> {
  try {
    const hash = await crypto.subtle.digest('SHA-256', buffer);
    return Array.from(new Uint8Array(hash))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('')
      .slice(0, 32);
  } catch {
    return 'hesaplanamadı';
  }
}

function extractReadableStrings(bytes: Uint8Array, maxChars = 6000): string {
  const sample = bytes.slice(0, Math.min(bytes.length, 400_000));
  const collected: string[] = [];

  // Extract ASCII readable runs
  let asciiRun = '';
  for (let i = 0; i < sample.length; i += 1) {
    const b = sample[i];
    if ((b >= 32 && b <= 126) || b === 10 || b === 13 || b === 9) {
      asciiRun += String.fromCharCode(b);
    } else {
      if (asciiRun.trim().length >= 8) {
        collected.push(asciiRun.trim());
      }
      asciiRun = '';
    }
  }
  if (asciiRun.trim().length >= 8) collected.push(asciiRun.trim());

  // Extract UTF-16LE readable runs (common in OLE2, MSG, DOC, ONE, MPP)
  let u16Run = '';
  for (let i = 0; i + 1 < sample.length; i += 2) {
    const code = sample[i] | (sample[i + 1] << 8);
    if (
      (code >= 32 && code <= 126) ||
      (code >= 0x00c0 && code <= 0x017f) // Turkish/Latin-Extended
    ) {
      u16Run += String.fromCharCode(code);
    } else {
      if (u16Run.trim().length >= 8) {
        collected.push(u16Run.trim());
      }
      u16Run = '';
    }
  }
  if (u16Run.trim().length >= 8) collected.push(u16Run.trim());

  const unique = Array.from(new Set(collected)).filter((s) => !/^[\s._-]+$/.test(s));
  return unique.join('\n').slice(0, maxChars);
}

function parseRtfToHtml(rtf: string): string {
  // Decode basic RTF control words and Turkish Windows-1254 hex escapes
  let out = rtf
    .replace(/\\{\s*\\(?:fonttbl|colortbl|stylesheet|info|pict|header|footer|object)[^{}]*(?:\{[^{}]*\}[^{}]*)*\}/g, '')
    .replace(/\\par[d]?\b\s?/g, '\n')
    .replace(/\\line\b\s?/g, '\n')
    .replace(/\\tab\b\s?/g, '\t')
    .replace(/\\u(-?\d+)\??/g, (_m, code: string) => {
      let n = parseInt(code, 10);
      if (n < 0) n += 65536;
      return String.fromCharCode(n);
    })
    .replace(/\\'([0-9a-fA-F]{2})/g, (_m, hex: string) => {
      const byte = parseInt(hex, 16);
      try {
        return new TextDecoder('windows-1254').decode(new Uint8Array([byte]));
      } catch {
        return String.fromCharCode(byte);
      }
    })
    .replace(/\\([\\{}])/g, '$1')
    .replace(/\\[a-zA-Z]+-?\d*\s?/g, '')
    .replace(/[{}]/g, '');

  return plainTextToHtml(out);
}

function parseIcsEvents(text: string): CalendarEventItem[] {
  const unfolded = text.replace(/\r?\n[ \t]/g, '');
  const blocks = unfolded.split(/BEGIN:VEVENT/i).slice(1);
  return blocks.map((block) => {
    const endIdx = block.search(/END:VEVENT/i);
    const body = endIdx >= 0 ? block.slice(0, endIdx) : block;
    const getField = (key: string): string | undefined => {
      const regex = new RegExp(`^${key}(?:;[^:]*)?:(.*)$`, 'im');
      const m = regex.exec(body);
      return m ? m[1].replace(/\\n/g, '\n').replace(/\\,/g, ',').trim() : undefined;
    };
    const formatIcsDate = (raw?: string): string | undefined => {
      if (!raw) return undefined;
      const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2}))?/.exec(raw);
      if (!m) return raw;
      return m[4] ? `${m[3]}.${m[2]}.${m[1]} ${m[4]}:${m[5]}` : `${m[3]}.${m[2]}.${m[1]}`;
    };
    return {
      summary: getField('SUMMARY') ?? 'Adsız Etkinlik',
      start: formatIcsDate(getField('DTSTART')),
      end: formatIcsDate(getField('DTEND')),
      location: getField('LOCATION'),
      description: getField('DESCRIPTION'),
    };
  });
}

function parseVcfContacts(text: string): ContactCardItem[] {
  const unfolded = text.replace(/\r?\n[ \t]/g, '');
  const blocks = unfolded.split(/BEGIN:VCARD/i).slice(1);
  return blocks.map((block) => {
    const endIdx = block.search(/END:VCARD/i);
    const body = endIdx >= 0 ? block.slice(0, endIdx) : block;
    const lines = body.split(/\r?\n/);
    let fullName = '';
    let org = '';
    let title = '';
    let note = '';
    const emails: string[] = [];
    const phones: string[] = [];

    for (const line of lines) {
      const colon = line.indexOf(':');
      if (colon < 0) continue;
      const key = line.slice(0, colon).toUpperCase().split(';')[0];
      const val = line.slice(colon + 1).trim();
      if (!val) continue;
      if (key === 'FN') fullName = val;
      else if (key === 'N' && !fullName) fullName = val.split(';').filter(Boolean).reverse().join(' ');
      else if (key === 'ORG') org = val.replace(/;/g, ' ');
      else if (key === 'TITLE') title = val;
      else if (key === 'NOTE') note = val.replace(/\\n/g, '\n');
      else if (key === 'EMAIL') emails.push(val);
      else if (key === 'TEL') phones.push(val);
    }

    return {
      fullName: fullName || 'İsimsiz Kişi',
      org: org || undefined,
      title: title || undefined,
      emails,
      phones,
      note: note || undefined,
    };
  });
}

function parseXmlTextContent(xmlString: string): string {
  try {
    const parser = new DOMParser();
    const doc = parser.parseFromString(xmlString, 'text/xml');
    const raw = doc.documentElement?.textContent ?? '';
    return raw.replace(/\s+/g, ' ').trim();
  } catch {
    return '';
  }
}

async function parseZipPackage(buffer: ArrayBuffer): Promise<{
  entries: ArchiveEntryInfo[];
  metadata: Record<string, string>;
  extractedText: string;
} | null> {
  try {
    const zip = await JSZip.loadAsync(buffer);
    const entries: ArchiveEntryInfo[] = [];
    const metadata: Record<string, string> = {};
    const textParts: string[] = [];

    const allFiles = Object.values(zip.files).sort((a, b) => a.name.localeCompare(b.name));
    for (const entry of allFiles) {
      const internalSize =
        (entry as unknown as { _data?: { uncompressedSize?: number } })._data?.uncompressedSize ?? 0;
      entries.push({
        name: entry.name,
        size: internalSize,
        dir: entry.dir,
      });
    }

    // Core OOXML metadata
    const coreFile = zip.file('docProps/core.xml');
    if (coreFile) {
      const xml = await coreFile.async('string');
      const doc = new DOMParser().parseFromString(xml, 'text/xml');
      const grab = (tag: string, label: string) => {
        const el = doc.getElementsByTagName(tag)[0];
        if (el?.textContent?.trim()) {
          metadata[label] = el.textContent.trim();
        }
      };
      grab('dc:title', 'Başlık');
      grab('dc:creator', 'Yazar');
      grab('cp:lastModifiedBy', 'Son Düzenleyen');
      grab('dcterms:created', 'Oluşturulma');
      grab('dcterms:modified', 'Değiştirilme');
      grab('dc:description', 'Açıklama');
    }

    // Extract text from XML content files (XPS pages, Visio pages, InfoPath, etc.)
    const readableXmls = allFiles
      .filter(
        (e) =>
          !e.dir &&
          /\.(xml|fpage|txt|xsf)$/i.test(e.name) &&
          !/\[Content_Types\]|\.rels$/i.test(e.name),
      )
      .slice(0, 12);

    for (const f of readableXmls) {
      try {
        const content = await f.async('string');
        if (f.name.endsWith('.fpage')) {
          const doc = new DOMParser().parseFromString(content, 'text/xml');
          const glyphs = Array.from(doc.getElementsByTagName('Glyphs'))
            .map((g) => g.getAttribute('UnicodeString') ?? '')
            .filter(Boolean)
            .join(' ');
          if (glyphs.trim()) textParts.push(glyphs.trim());
        } else {
          const txt = parseXmlTextContent(content);
          if (txt.length >= 12) textParts.push(`[${f.name}]\n${txt.slice(0, 1200)}`);
        }
      } catch {
        // Ignore single entry errors
      }
    }

    return {
      entries,
      metadata,
      extractedText: textParts.join('\n\n').slice(0, 8000),
    };
  } catch {
    return null;
  }
}

function worksheetToCells(ws: XLSX.WorkSheet): {
  cells: Record<string, SheetCell>;
  rows: number;
  cols: number;
} {
  const cells: Record<string, SheetCell> = {};
  const range = ws['!ref'] ? XLSX.utils.decode_range(ws['!ref']) : { s: { r: 0, c: 0 }, e: { r: 20, c: 8 } };
  const maxR = Math.min(range.e.r, 150);
  const maxC = Math.min(range.e.c, 40);

  for (let r = range.s.r; r <= maxR; r += 1) {
    for (let c = range.s.c; c <= maxC; c += 1) {
      const addr = XLSX.utils.encode_cell({ r, c });
      const cellObj = ws[addr] as XLSX.CellObject | undefined;
      if (!cellObj) continue;
      let raw = '';
      if (cellObj.f) {
        raw = `=${cellObj.f}`;
      } else if (cellObj.v !== undefined && cellObj.v !== null) {
        raw = String(cellObj.v);
      }
      if (raw !== '') {
        cells[cellId(r, c)] = {
          raw,
          align: cellObj.t === 'n' ? 'right' : 'left',
          bold: r === 0 && cellObj.t === 's',
        };
      }
    }
  }

  return {
    cells,
    rows: Math.max(30, maxR + 6),
    cols: Math.max(12, maxC + 3),
  };
}

function parseExcelWorkbook(buffer: ArrayBuffer): SheetData {
  const wb = XLSX.read(buffer, { type: 'array', cellFormula: true });
  const sheetNames = wb.SheetNames.length > 0 ? wb.SheetNames : ['Sayfa1'];
  const allSheets: Record<string, Record<string, SheetCell>> = {};
  let firstRows = 30;
  let firstCols = 12;

  sheetNames.forEach((name, idx) => {
    const ws = wb.Sheets[name];
    if (!ws) {
      allSheets[name] = {};
      return;
    }
    const parsed = worksheetToCells(ws);
    allSheets[name] = parsed.cells;
    if (idx === 0) {
      firstRows = parsed.rows;
      firstCols = parsed.cols;
    }
  });

  const activeName = sheetNames[0];
  return {
    rows: firstRows,
    cols: firstCols,
    cells: allSheets[activeName] ?? {},
    sheetNames,
    activeSheetIndex: 0,
    allSheets,
  };
}

async function parsePptxSlides(buffer: ArrayBuffer): Promise<SlideItem[]> {
  const zip = await JSZip.loadAsync(buffer);
  const slidePaths = Object.keys(zip.files)
    .filter((name) => /^ppt\/slides\/slide\d+\.xml$/i.test(name))
    .sort((a, b) => {
      const na = parseInt(a.replace(/\D+/g, ''), 10) || 0;
      const nb = parseInt(b.replace(/\D+/g, ''), 10) || 0;
      return na - nb;
    });

  if (slidePaths.length === 0) {
    throw new Error('NO_SLIDES');
  }

  const slides: SlideItem[] = [];
  for (let i = 0; i < slidePaths.length; i += 1) {
    const xml = await zip.file(slidePaths[i])!.async('string');
    const doc = new DOMParser().parseFromString(xml, 'text/xml');
    const paragraphs: string[] = [];
    const pNodes = Array.from(doc.getElementsByTagName('a:p'));
    for (const p of pNodes) {
      const tNodes = Array.from(p.getElementsByTagName('a:t'));
      const text = tNodes.map((t) => t.textContent ?? '').join('').trim();
      if (text) paragraphs.push(text);
    }

    let notes = '';
    const slideNum = slidePaths[i].match(/slide(\d+)\.xml/i)?.[1];
    if (slideNum) {
      const notesFile = zip.file(`ppt/notesSlides/notesSlide${slideNum}.xml`);
      if (notesFile) {
        const nXml = await notesFile.async('string');
        const nDoc = new DOMParser().parseFromString(nXml, 'text/xml');
        notes = Array.from(nDoc.getElementsByTagName('a:t'))
          .map((t) => t.textContent ?? '')
          .join(' ')
          .trim();
      }
    }

    const title = paragraphs[0] ?? `Slayt ${i + 1}`;
    const rest = paragraphs.slice(1).join('\n');
    slides.push({
      id: createId('s'),
      layout: i === 0 ? 'title' : 'content',
      title,
      subtitle: i === 0 ? rest : '',
      body: i === 0 ? '' : rest,
      secondaryBody: '',
      notes,
    });
  }

  return slides;
}

export async function importAnyOfficeFile(rawFile: File): Promise<OfficeFile> {
  const spec = getFormatSpec(rawFile.name);
  const ext = spec.ext;
  const baseTitle = rawFile.name.replace(/\.[^.]+$/, '') || rawFile.name;
  const buffer = await rawFile.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  const updatedAt = nowIso();

  // 1. PDF -> Real pdf.js canvas viewer backed by IndexedDB
  if (ext === 'pdf') {
    const blobKey = createId('blob');
    await saveBlob(blobKey, buffer);
    return {
      id: createId('pdf'),
      title: baseTitle,
      type: 'pdf',
      ext: 'pdf',
      category: 'pdf',
      updatedAt,
      pdf: {
        originalName: rawFile.name,
        sizeBytes: rawFile.size,
        pageCount: 0,
        blobKey,
      },
    };
  }

  // 2. Word OOXML (.docx, .docm, .dotx, .dotm) -> mammoth rich HTML editor
  if (WORD_OOXML_EXTS.has(ext)) {
    try {
      const result = await mammoth.convertToHtml({ arrayBuffer: buffer });
      const html = sanitizeHtml(result.value || '<p></p>');
      return {
        id: createId('doc'),
        title: baseTitle,
        type: 'doc',
        ext,
        category: 'word',
        updatedAt,
        doc: { html },
      };
    } catch {
      const pkg = await parseZipPackage(buffer);
      if (pkg) {
        return {
          id: createId('doc'),
          title: baseTitle,
          type: 'doc',
          ext,
          category: 'word',
          updatedAt,
          doc: { html: plainTextToHtml(pkg.extractedText || 'Belge içeriği okunamadı.') },
        };
      }
    }
  }

  // 3. Excel (.xlsx, .xls, .xlsm, .xlsb, .xltx, .xlt, .xltm, .csv) -> SheetJS multi-sheet editor
  if (EXCEL_EDIT_EXTS.has(ext)) {
    try {
      const sheet = parseExcelWorkbook(buffer);
      return {
        id: createId('sheet'),
        title: baseTitle,
        type: 'sheet',
        ext,
        category: 'excel',
        updatedAt,
        sheet,
      };
    } catch {
      // Fall through to universal inspector if corrupted or unsupported binary variant
    }
  }

  // 4. PowerPoint OOXML (.pptx, .pptm, .ppsx, .ppsm, .potx, .potm, .sldx, .sldm) -> SlideEditor
  if (PPT_OOXML_EXTS.has(ext)) {
    try {
      const slides = await parsePptxSlides(buffer);
      return {
        id: createId('slide'),
        title: baseTitle,
        type: 'slide',
        ext,
        category: 'powerpoint',
        updatedAt,
        slide: {
          theme: 'slate',
          slides,
        },
      };
    } catch {
      // Fall through to universal inspector
    }
  }

  // 5. RTF -> DocEditor
  if (ext === 'rtf') {
    const rawText = new TextDecoder('latin1').decode(bytes);
    return {
      id: createId('doc'),
      title: baseTitle,
      type: 'doc',
      ext: 'rtf',
      category: 'other',
      updatedAt,
      doc: { html: sanitizeHtml(parseRtfToHtml(rawText)) },
    };
  }

  // 6. Plain Text / Markdown / HTML -> DocEditor
  if (ext === 'txt' || ext === 'md' || ext === 'html' || ext === 'htm') {
    const text = new TextDecoder('utf-8').decode(bytes);
    const html =
      ext === 'html' || ext === 'htm'
        ? sanitizeHtml(text)
        : plainTextToHtml(text);
    return {
      id: createId('doc'),
      title: baseTitle,
      type: 'doc',
      ext,
      category: 'other',
      updatedAt,
      doc: { html },
    };
  }

  // 7. Universal Office Inspector (Outlook ICS/VCF/MSG/PST/OST, Access, Visio, Project, OneNote, Publisher, InfoPath, XPS/OXPS, Legacy Word/Excel/PPT, etc.)
  const blobKey = createId('blob');
  await saveBlob(blobKey, buffer);
  const signature = detectSignature(bytes);
  const sha256 = await sha256Hex(buffer);
  const hexPreview = buildHexPreview(bytes);

  let extractedText = '';
  let metadata: Record<string, string> | undefined;
  let archiveEntries: ArchiveEntryInfo[] | undefined;
  let events: CalendarEventItem[] | undefined;
  let contacts: ContactCardItem[] | undefined;

  if (ext === 'ics') {
    const txt = new TextDecoder('utf-8').decode(bytes);
    events = parseIcsEvents(txt);
    extractedText = txt.slice(0, 6000);
  } else if (ext === 'vcf') {
    const txt = new TextDecoder('utf-8').decode(bytes);
    contacts = parseVcfContacts(txt);
    extractedText = txt.slice(0, 6000);
  } else if (TEXT_XML_EXTS.has(ext)) {
    const txt = new TextDecoder('utf-8', { fatal: false }).decode(bytes);
    extractedText = (ext === 'vdx' || ext === 'xsf' || ext === 'xml'
      ? parseXmlTextContent(txt) || txt
      : txt
    ).slice(0, 8000);
  } else if (signature.startsWith('OOXML')) {
    const pkg = await parseZipPackage(buffer);
    if (pkg) {
      archiveEntries = pkg.entries;
      metadata = Object.keys(pkg.metadata).length > 0 ? pkg.metadata : undefined;
      extractedText = pkg.extractedText || 'Bu paket dosyasının içeriği aşağıda listelenmiştir.';
    }
  } else {
    extractedText = extractReadableStrings(bytes);
  }

  return {
    id: createId('office'),
    title: baseTitle,
    type: 'office',
    ext,
    category: spec.category,
    updatedAt,
    office: {
      originalName: rawFile.name,
      ext,
      category: spec.category,
      formatLabel: spec.label,
      sizeBytes: rawFile.size,
      signature,
      sha256,
      hexPreview,
      extractedText,
      metadata,
      archiveEntries,
      events,
      contacts,
      blobKey,
    },
  };
}

export function exportSheetToXlsx(title: string, sheet: SheetData): void {
  const wb = XLSX.utils.book_new();
  const names = sheet.sheetNames && sheet.sheetNames.length > 0 ? sheet.sheetNames : ['Sayfa1'];
  const activeIdx = sheet.activeSheetIndex ?? 0;
  const activeName = names[activeIdx] ?? names[0];

  names.forEach((name) => {
    const cellMap =
      name === activeName
        ? sheet.cells
        : sheet.allSheets?.[name] ?? {};
    const aoa: (string | number)[][] = [];
    for (const [id, cell] of Object.entries(cellMap)) {
      if (!cell.raw) continue;
      const decoded = XLSX.utils.decode_cell(id);
      if (!aoa[decoded.r]) aoa[decoded.r] = [];
      const asNum = Number(cell.raw.replace(',', '.'));
      if (!cell.raw.startsWith('=') && /^-?\d+([.,]\d+)?$/.test(cell.raw) && Number.isFinite(asNum)) {
        aoa[decoded.r][decoded.c] = asNum;
      } else {
        aoa[decoded.r][decoded.c] = cell.raw;
      }
    }
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    // Convert leading '=' strings to live Excel formulas
    for (const [id, cell] of Object.entries(cellMap)) {
      if (cell.raw.startsWith('=') && ws[id]) {
        ws[id].f = cell.raw.slice(1);
      }
    }
    XLSX.utils.book_append_sheet(wb, ws, name.slice(0, 31));
  });

  const safeName = (title.trim().replace(/[\\/:*?"<>|]+/g, '-') || 'endoffice-tablo') + '.xlsx';
  XLSX.writeFile(wb, safeName);
}

export function exportDocToTextSnippet(html: string): string {
  return escapeHtml(html);
}

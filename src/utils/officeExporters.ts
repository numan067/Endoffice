import JSZip from 'jszip';
import * as XLSX from 'xlsx';
import { PDFDocument, rgb, StandardFonts } from 'pdf-lib';
import { OfficeFile, SheetData, SlideDeckData } from '../types';
import { escapeHtml, sanitizeFileName, sanitizeHtml } from './fileIo';
import { sheetToCsv } from './formula';

export interface SerializedFileResult {
  bytes: Uint8Array;
  fileName: string;
  mimeType: string;
}

export interface PdfAnnotationItem {
  id: string;
  page: number; // 1-indexed
  type: 'text' | 'highlight' | 'draw';
  /** Normalized 0..1 coordinates relative to PDF page width/height */
  x: number;
  y: number;
  width?: number;
  height?: number;
  text?: string;
  color: string;
  fontSize?: number;
  /** Normalized 0..1 stroke points for freehand drawing */
  points?: Array<{ x: number; y: number }>;
}

function xmlEscape(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function utf8Bytes(str: string): Uint8Array {
  return new TextEncoder().encode(str);
}

function htmlToPlainText(html: string): string {
  const parser = new DOMParser();
  const doc = parser.parseFromString(sanitizeHtml(html), 'text/html');
  return (doc.body.innerText || doc.body.textContent || '').trim();
}

function hexToRgb01(hex: string): { r: number; g: number; b: number } {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return { r: 0.9, g: 0.1, b: 0.1 };
  return {
    r: parseInt(clean.slice(0, 2), 16) / 255,
    g: parseInt(clean.slice(2, 4), 16) / 255,
    b: parseInt(clean.slice(4, 6), 16) / 255,
  };
}

/**
 * Generates a valid OOXML (.docx) ZIP package from editor HTML.
 */
export async function exportDocHtmlToDocxBytes(title: string, html: string): Promise<Uint8Array> {
  const zip = new JSZip();
  const parser = new DOMParser();
  const doc = parser.parseFromString(sanitizeHtml(html), 'text/html');

  const paragraphsXml: string[] = [];

  const pushRunsFromNode = (node: Node, fmt: { b?: boolean; i?: boolean; u?: boolean }): string => {
    if (node.nodeType === Node.TEXT_NODE) {
      const txt = node.textContent ?? '';
      if (!txt) return '';
      const rPr: string[] = [];
      if (fmt.b) rPr.push('<w:b/>');
      if (fmt.i) rPr.push('<w:i/>');
      if (fmt.u) rPr.push('<w:u w:val="single"/>');
      const rPrXml = rPr.length ? `<w:rPr>${rPr.join('')}</w:rPr>` : '';
      return `<w:r>${rPrXml}<w:t xml:space="preserve">${xmlEscape(txt)}</w:t></w:r>`;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return '';
    const el = node as HTMLElement;
    const tag = el.tagName.toLowerCase();
    if (tag === 'br') return '<w:r><w:br/></w:r>';
    const nextFmt = {
      b: fmt.b || tag === 'b' || tag === 'strong',
      i: fmt.i || tag === 'i' || tag === 'em',
      u: fmt.u || tag === 'u',
    };
    return Array.from(el.childNodes)
      .map((child) => pushRunsFromNode(child, nextFmt))
      .join('');
  };

  const addBlock = (el: HTMLElement, style?: string, bulletPrefix?: string) => {
    const align = el.style.textAlign;
    const pPrParts: string[] = [];
    if (style) pPrParts.push(`<w:pStyle w:val="${style}"/>`);
    if (align === 'center' || align === 'right' || align === 'both') {
      pPrParts.push(`<w:jc w:val="${align}"/>`);
    }
    const pPr = pPrParts.length ? `<w:pPr>${pPrParts.join('')}</w:pPr>` : '';
    const prefixRun = bulletPrefix
      ? `<w:r><w:t xml:space="preserve">${xmlEscape(bulletPrefix)}</w:t></w:r>`
      : '';
    const runs = pushRunsFromNode(el, {});
    paragraphsXml.push(`<w:p>${pPr}${prefixRun}${runs}</w:p>`);
  };

  const bodyChildren = Array.from(doc.body.childNodes);
  if (bodyChildren.length === 0) {
    paragraphsXml.push('<w:p><w:r><w:t></w:t></w:r></w:p>');
  } else {
    for (const child of bodyChildren) {
      if (child.nodeType === Node.TEXT_NODE) {
        const txt = (child.textContent ?? '').trim();
        if (txt) {
          paragraphsXml.push(`<w:p><w:r><w:t xml:space="preserve">${xmlEscape(txt)}</w:t></w:r></w:p>`);
        }
        continue;
      }
      if (child.nodeType !== Node.ELEMENT_NODE) continue;
      const el = child as HTMLElement;
      const tag = el.tagName.toLowerCase();
      if (tag === 'h1') addBlock(el, 'Heading1');
      else if (tag === 'h2') addBlock(el, 'Heading2');
      else if (tag === 'h3') addBlock(el, 'Heading3');
      else if (tag === 'blockquote') addBlock(el, 'Quote');
      else if (tag === 'ul') {
        Array.from(el.querySelectorAll(':scope > li')).forEach((li) =>
          addBlock(li as HTMLElement, undefined, '• '),
        );
      } else if (tag === 'ol') {
        Array.from(el.querySelectorAll(':scope > li')).forEach((li, idx) =>
          addBlock(li as HTMLElement, undefined, `${idx + 1}. `),
        );
      } else if (tag === 'hr') {
        paragraphsXml.push('<w:p><w:r><w:t>────────────────────</w:t></w:r></w:p>');
      } else {
        addBlock(el);
      }
    }
  }

  zip.file(
    '[Content_Types].xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
  <Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>
  <Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>
</Types>`,
  );

  zip.file(
    '_rels/.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>
</Relationships>`,
  );

  zip.file(
    'word/_rels/document.xml.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`,
  );

  zip.file(
    'word/styles.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style>
  <w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:rPr><w:b/><w:sz w:val="36"/></w:rPr></w:style>
  <w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/><w:rPr><w:b/><w:sz w:val="28"/></w:rPr></w:style>
  <w:style w:type="paragraph" w:styleId="Heading3"><w:name w:val="heading 3"/><w:rPr><w:b/><w:sz w:val="24"/></w:rPr></w:style>
  <w:style w:type="paragraph" w:styleId="Quote"><w:name w:val="Quote"/><w:rPr><w:i/></w:rPr></w:style>
</w:styles>`,
  );

  zip.file(
    'docProps/core.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/">
  <dc:title>${xmlEscape(title || 'ENDoffice Belgesi')}</dc:title>
  <dc:creator>ENDoffice</dc:creator>
</cp:coreProperties>`,
  );

  zip.file(
    'word/document.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    ${paragraphsXml.join('\n    ')}
    <w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440"/></w:sectPr>
  </w:body>
</w:document>`,
  );

  return zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
}

/**
 * Generates a valid OOXML (.pptx) presentation ZIP package from SlideDeckData.
 */
export async function exportDeckToPptxBytes(title: string, deck: SlideDeckData): Promise<Uint8Array> {
  const zip = new JSZip();
  const slides = deck.slides.length > 0 ? deck.slides : [];

  const slideOverrides = slides
    .map(
      (_, i) =>
        `  <Override PartName="/ppt/slides/slide${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>`,
    )
    .join('\n');

  const noteOverrides = slides
    .map(
      (_, i) =>
        `  <Override PartName="/ppt/notesSlides/notesSlide${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.notesSlide+xml"/>`,
    )
    .join('\n');

  zip.file(
    '[Content_Types].xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/>
  <Override PartName="/ppt/slideMasters/slideMaster1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideMaster+xml"/>
  <Override PartName="/ppt/slideLayouts/slideLayout1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideLayout+xml"/>
  <Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>
${slideOverrides}
${noteOverrides}
</Types>`,
  );

  zip.file(
    '_rels/.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="ppt/presentation.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>
</Relationships>`,
  );

  zip.file(
    'docProps/core.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/">
  <dc:title>${xmlEscape(title || 'ENDoffice Sunum')}</dc:title>
  <dc:creator>ENDoffice</dc:creator>
</cp:coreProperties>`,
  );

  const presRels = slides
    .map(
      (_, i) =>
        `  <Relationship Id="rId${i + 2}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide${i + 1}.xml"/>`,
    )
    .join('\n');

  zip.file(
    'ppt/_rels/presentation.xml.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster" Target="slideMasters/slideMaster1.xml"/>
${presRels}
</Relationships>`,
  );

  const sldIds = slides
    .map((_, i) => `    <p:sldId id="${256 + i}" r:id="rId${i + 2}"/>`)
    .join('\n');

  zip.file(
    'ppt/presentation.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:presentation xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
  <p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst>
  <p:sldIdLst>
${sldIds}
  </p:sldIdLst>
  <p:sldSz cx="12192000" cy="6858000"/>
  <p:notesSz cx="6858000" cy="9144000"/>
</p:presentation>`,
  );

  zip.file(
    'ppt/slideMasters/slideMaster1.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:sldMaster xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
  <p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/></p:spTree></p:cSld>
  <p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/>
  <p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst>
</p:sldMaster>`,
  );

  zip.file(
    'ppt/slideMasters/_rels/slideMaster1.xml.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/>
</Relationships>`,
  );

  zip.file(
    'ppt/slideLayouts/slideLayout1.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:sldLayout xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" type="blank">
  <p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/></p:spTree></p:cSld>
</p:sldLayout>`,
  );

  zip.file(
    'ppt/slideLayouts/_rels/slideLayout1.xml.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster" Target="../slideMasters/slideMaster1.xml"/>
</Relationships>`,
  );

  const makeParagraphs = (text: string, fontSize: number, bold = false) =>
    text
      .split(/\r?\n/)
      .map(
        (line) =>
          `<a:p><a:r><a:rPr lang="tr-TR" sz="${fontSize}" b="${bold ? 1 : 0}"/><a:t>${xmlEscape(line)}</a:t></a:r></a:p>`,
      )
      .join('');

  slides.forEach((slide, i) => {
    const idx = i + 1;
    const bodyText = [slide.subtitle, slide.body, slide.secondaryBody].filter(Boolean).join('\n\n');
    zip.file(
      `ppt/slides/slide${idx}.xml`,
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
  <p:cSld>
    <p:spTree>
      <p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>
      <p:grpSpPr/>
      <p:sp>
        <p:nvSpPr><p:cNvPr id="2" name="Title"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr>
        <p:spPr><a:xfrm><a:off x="609600" y="548640"/><a:ext cx="10972800" cy="1280160"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr>
        <p:txBody><a:bodyPr/><a:lstStyle/>${makeParagraphs(slide.title || '', 3600, true)}</p:txBody>
      </p:sp>
      <p:sp>
        <p:nvSpPr><p:cNvPr id="3" name="Content"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr>
        <p:spPr><a:xfrm><a:off x="609600" y="2011680"/><a:ext cx="10972800" cy="4206240"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr>
        <p:txBody><a:bodyPr/><a:lstStyle/>${makeParagraphs(bodyText, 2000, false)}</p:txBody>
      </p:sp>
    </p:spTree>
  </p:cSld>
</p:sld>`,
    );

    zip.file(
      `ppt/slides/_rels/slide${idx}.xml.rels`,
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/notesSlide" Target="../notesSlides/notesSlide${idx}.xml"/>
</Relationships>`,
    );

    zip.file(
      `ppt/notesSlides/notesSlide${idx}.xml`,
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:notes xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
  <p:cSld><p:spTree>
    <p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>
    <p:grpSpPr/>
    <p:sp>
      <p:nvSpPr><p:cNvPr id="2" name="Notes"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr>
      <p:spPr/>
      <p:txBody><a:bodyPr/><a:lstStyle/>${makeParagraphs(slide.notes || '', 1200, false)}</p:txBody>
    </p:sp>
  </p:spTree></p:cSld>
</p:notes>`,
    );
  });

  return zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
}

/**
 * Generates Excel (.xlsx / .xls) workbook bytes preserving multi-sheet & formulas.
 */
export function exportSheetToWorkbookBytes(sheet: SheetData, bookType: 'xlsx' | 'xls' = 'xlsx'): Uint8Array {
  const wb = XLSX.utils.book_new();
  const names = sheet.sheetNames && sheet.sheetNames.length > 0 ? sheet.sheetNames : ['Sayfa1'];
  const activeIdx = sheet.activeSheetIndex ?? 0;
  const activeName = names[activeIdx] ?? names[0];

  names.forEach((name) => {
    const cellMap = name === activeName ? sheet.cells : sheet.allSheets?.[name] ?? {};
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
    for (const [id, cell] of Object.entries(cellMap)) {
      if (cell.raw.startsWith('=') && ws[id]) {
        ws[id].f = cell.raw.slice(1);
      }
    }
    XLSX.utils.book_append_sheet(wb, ws, name.slice(0, 31));
  });

  const out = XLSX.write(wb, { type: 'array', bookType }) as ArrayBuffer;
  return new Uint8Array(out);
}

/**
 * Applies text notes, highlights, and freehand pen strokes directly onto real PDF bytes using pdf-lib.
 */
export async function applyPdfAnnotations(
  originalBuffer: ArrayBuffer,
  annotations: PdfAnnotationItem[],
): Promise<Uint8Array> {
  if (annotations.length === 0) return new Uint8Array(originalBuffer.slice(0));
  const pdfDoc = await PDFDocument.load(originalBuffer.slice(0), { ignoreEncryption: true });
  const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const pages = pdfDoc.getPages();

  // Map Turkish characters gracefully for StandardFonts.Helvetica (WinAnsi fallback)
  const safePdfText = (input: string) =>
    input
      .replace(/ğ/g, 'g')
      .replace(/Ğ/g, 'G')
      .replace(/ş/g, 's')
      .replace(/Ş/g, 'S')
      .replace(/ı/g, 'i')
      .replace(/İ/g, 'I')
      .replace(/[^\x20-\x7E\xA0-\xFF\n]/g, '?');

  for (const ann of annotations) {
    const page = pages[ann.page - 1];
    if (!page) continue;
    const { width, height } = page.getSize();
    const c = hexToRgb01(ann.color);
    const color = rgb(c.r, c.g, c.b);

    if (ann.type === 'text' && ann.text) {
      const fontSize = ann.fontSize ?? 14;
      const px = ann.x * width;
      const py = height - ann.y * height - fontSize;
      page.drawText(safePdfText(ann.text), {
        x: Math.max(8, Math.min(width - 20, px)),
        y: Math.max(8, Math.min(height - 16, py)),
        size: fontSize,
        font,
        color,
      });
    } else if (ann.type === 'highlight' && ann.width && ann.height) {
      const px = ann.x * width;
      const ph = ann.height * height;
      const py = height - ann.y * height - ph;
      page.drawRectangle({
        x: px,
        y: py,
        width: ann.width * width,
        height: ph,
        color,
        opacity: 0.28,
      });
    } else if (ann.type === 'draw' && ann.points && ann.points.length >= 2) {
      for (let i = 1; i < ann.points.length; i += 1) {
        const a = ann.points[i - 1];
        const b = ann.points[i];
        page.drawLine({
          start: { x: a.x * width, y: height - a.y * height },
          end: { x: b.x * width, y: height - b.y * height },
          thickness: 2.2,
          color,
          opacity: 0.92,
        });
      }
    }
  }

  return pdfDoc.save();
}

export async function serializeOfficeFile(
  file: OfficeFile,
  options?: { pdfBytesOverride?: Uint8Array },
): Promise<SerializedFileResult> {
  const baseName = sanitizeFileName(file.title || 'endoffice-dosya');
  const ext = (file.ext || '').toLowerCase();

  if (file.type === 'pdf') {
    const fileName = file.originalName || file.pdf?.originalName || `${baseName}.pdf`;
    return {
      bytes: options?.pdfBytesOverride ?? new Uint8Array(),
      fileName,
      mimeType: 'application/pdf',
    };
  }

  if (file.type === 'doc') {
    const html = file.doc?.html ?? '<p></p>';
    if (ext === 'txt' || ext === 'md') {
      return {
        bytes: utf8Bytes(htmlToPlainText(html)),
        fileName: file.originalName || `${baseName}.${ext}`,
        mimeType: ext === 'md' ? 'text/markdown' : 'text/plain',
      };
    }
    if (ext === 'html' || ext === 'htm') {
      const fullHtml = `<!doctype html><html lang="tr"><head><meta charset="UTF-8" /><title>${escapeHtml(file.title)}</title></head><body>${sanitizeHtml(html)}</body></html>`;
      return {
        bytes: utf8Bytes(fullHtml),
        fileName: file.originalName || `${baseName}.${ext}`,
        mimeType: 'text/html',
      };
    }
    if (ext === 'rtf') {
      const plain = htmlToPlainText(html).replace(/\\/g, '\\\\').replace(/\n/g, '\\par\n');
      return {
        bytes: utf8Bytes(`{\\rtf1\\ansi\\deff0 ${plain}}`),
        fileName: file.originalName || `${baseName}.rtf`,
        mimeType: 'application/rtf',
      };
    }
    // Default / .docx / .docm / .dotx -> real OOXML DOCX
    const bytes = await exportDocHtmlToDocxBytes(file.title, html);
    return {
      bytes,
      fileName: file.originalName || `${baseName}.docx`,
      mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    };
  }

  if (file.type === 'sheet' && file.sheet) {
    if (ext === 'csv') {
      return {
        bytes: utf8Bytes(sheetToCsv(file.sheet)),
        fileName: file.originalName || `${baseName}.csv`,
        mimeType: 'text/csv',
      };
    }
    const isXls = ext === 'xls';
    const bytes = exportSheetToWorkbookBytes(file.sheet, isXls ? 'xls' : 'xlsx');
    return {
      bytes,
      fileName: file.originalName || `${baseName}.${isXls ? 'xls' : 'xlsx'}`,
      mimeType: isXls
        ? 'application/vnd.ms-excel'
        : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    };
  }

  if (file.type === 'slide' && file.slide) {
    const bytes = await exportDeckToPptxBytes(file.title, file.slide);
    return {
      bytes,
      fileName: file.originalName || `${baseName}.pptx`,
      mimeType: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    };
  }

  if (file.type === 'note' && file.note) {
    const checklistLines = file.note.checklist.map(
      (item) => `${item.done ? '[x]' : '[ ]'} ${item.text}`,
    );
    const fullText = [file.title, '', file.note.body, '', ...checklistLines]
      .join('\n')
      .trim();
    return {
      bytes: utf8Bytes(fullText),
      fileName: file.originalName || `${baseName}.txt`,
      mimeType: 'text/plain',
    };
  }

  // Editable text-based UniversalInspector file
  const txt = file.office?.extractedText ?? '';
  return {
    bytes: utf8Bytes(txt),
    fileName: file.originalName || file.office?.originalName || `${baseName}.${ext || 'txt'}`,
    mimeType: 'text/plain',
  };
}

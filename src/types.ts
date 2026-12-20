export type AppModule =
  | 'home'
  | 'files'
  | 'docs'
  | 'sheets'
  | 'slides'
  | 'notes'
  | 'pdf'
  | 'viewer'
  | 'formats'
  | 'profile';
export type FileType = 'doc' | 'sheet' | 'slide' | 'note' | 'pdf' | 'office';

export type OfficeCategory =
  | 'pdf'
  | 'word'
  | 'excel'
  | 'powerpoint'
  | 'access'
  | 'outlook'
  | 'onenote'
  | 'publisher'
  | 'visio'
  | 'project'
  | 'infopath'
  | 'other';

export type CellFormat = 'general' | 'number' | 'currency' | 'percent';
export type CellAlign = 'left' | 'center' | 'right';

export interface SheetCell {
  raw: string;
  bold?: boolean;
  align?: CellAlign;
  format?: CellFormat;
}

export interface SheetData {
  rows: number;
  cols: number;
  cells: Record<string, SheetCell>;
  sheetNames?: string[];
  activeSheetIndex?: number;
  allSheets?: Record<string, Record<string, SheetCell>>;
}

export type SlideLayout = 'title' | 'content' | 'two-column' | 'quote';
export type SlideTheme = 'slate' | 'cobalt' | 'emerald' | 'amber' | 'obsidian';

export interface SlideItem {
  id: string;
  layout: SlideLayout;
  title: string;
  subtitle: string;
  body: string;
  secondaryBody: string;
  notes: string;
}

export interface SlideDeckData {
  theme: SlideTheme;
  slides: SlideItem[];
}

export interface ChecklistItem {
  id: string;
  text: string;
  done: boolean;
}

export interface NoteData {
  body: string;
  checklist: ChecklistItem[];
  pinned: boolean;
  tag: string;
}

export interface DocData {
  html: string;
}

export interface CalendarEventItem {
  summary: string;
  start?: string;
  end?: string;
  location?: string;
  description?: string;
}

export interface ContactCardItem {
  fullName: string;
  org?: string;
  title?: string;
  emails: string[];
  phones: string[];
  note?: string;
}

export interface ArchiveEntryInfo {
  name: string;
  size: number;
  dir: boolean;
}

export interface OfficeInspectData {
  originalName: string;
  ext: string;
  category: OfficeCategory;
  formatLabel: string;
  sizeBytes: number;
  signature: string;
  sha256: string;
  hexPreview: string;
  extractedText: string;
  metadata?: Record<string, string>;
  archiveEntries?: ArchiveEntryInfo[];
  events?: CalendarEventItem[];
  contacts?: ContactCardItem[];
  blobKey?: string;
}

export interface PdfData {
  originalName: string;
  sizeBytes: number;
  pageCount: number;
  blobKey: string;
}

export interface OfficeFile {
  id: string;
  title: string;
  type: FileType;
  ext?: string;
  originalName?: string;
  sourceUri?: string;
  canWriteOriginal?: boolean;
  category?: OfficeCategory;
  updatedAt: string;
  doc?: DocData;
  sheet?: SheetData;
  slide?: SlideDeckData;
  note?: NoteData;
  pdf?: PdfData;
  office?: OfficeInspectData;
}

export interface ToastMessage {
  id: string;
  text: string;
  tone?: 'neutral' | 'success' | 'error';
}

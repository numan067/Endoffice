export type AppModule = 'home' | 'docs' | 'sheets' | 'slides' | 'notes';
export type FileType = 'doc' | 'sheet' | 'slide' | 'note';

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

export interface OfficeFile {
  id: string;
  title: string;
  type: FileType;
  updatedAt: string;
  doc?: DocData;
  sheet?: SheetData;
  slide?: SlideDeckData;
  note?: NoteData;
}

export interface ToastMessage {
  id: string;
  text: string;
  tone?: 'neutral' | 'success' | 'error';
}

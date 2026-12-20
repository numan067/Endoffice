import { OfficeCategory } from '../types';

export type SupportMode = 'edit' | 'view' | 'inspect';

export interface OfficeFormatSpec {
  ext: string;
  category: OfficeCategory;
  label: string;
  mode: SupportMode;
  note?: string;
}

export const CATEGORY_META: Record<
  OfficeCategory,
  { label: string; colorClass: string; badgeClass: string }
> = {
  pdf: {
    label: 'PDF Belgeleri',
    colorClass: 'text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/60',
    badgeClass: 'text-rose-700 dark:text-rose-300',
  },
  word: {
    label: 'Microsoft Word',
    colorClass: 'text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/60',
    badgeClass: 'text-blue-700 dark:text-blue-300',
  },
  excel: {
    label: 'Microsoft Excel',
    colorClass: 'text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/60',
    badgeClass: 'text-emerald-700 dark:text-emerald-300',
  },
  powerpoint: {
    label: 'Microsoft PowerPoint',
    colorClass: 'text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/60',
    badgeClass: 'text-amber-700 dark:text-amber-300',
  },
  access: {
    label: 'Microsoft Access',
    colorClass: 'text-red-700 dark:text-red-400 bg-red-50 dark:bg-red-950/60',
    badgeClass: 'text-red-700 dark:text-red-300',
  },
  outlook: {
    label: 'Microsoft Outlook',
    colorClass: 'text-sky-600 dark:text-sky-400 bg-sky-50 dark:bg-sky-950/60',
    badgeClass: 'text-sky-700 dark:text-sky-300',
  },
  onenote: {
    label: 'Microsoft OneNote',
    colorClass: 'text-violet-600 dark:text-violet-400 bg-violet-50 dark:bg-violet-950/60',
    badgeClass: 'text-violet-700 dark:text-violet-300',
  },
  publisher: {
    label: 'Microsoft Publisher',
    colorClass: 'text-teal-600 dark:text-teal-400 bg-teal-50 dark:bg-teal-950/60',
    badgeClass: 'text-teal-700 dark:text-teal-300',
  },
  visio: {
    label: 'Microsoft Visio',
    colorClass: 'text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/60',
    badgeClass: 'text-indigo-700 dark:text-indigo-300',
  },
  project: {
    label: 'Microsoft Project',
    colorClass: 'text-lime-700 dark:text-lime-400 bg-lime-50 dark:bg-lime-950/60',
    badgeClass: 'text-lime-700 dark:text-lime-300',
  },
  infopath: {
    label: 'Microsoft InfoPath',
    colorClass: 'text-orange-600 dark:text-orange-400 bg-orange-50 dark:bg-orange-950/60',
    badgeClass: 'text-orange-700 dark:text-orange-300',
  },
  other: {
    label: 'Ortak / Diğer Office',
    colorClass: 'text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800',
    badgeClass: 'text-slate-600 dark:text-slate-300',
  },
};

export const OFFICE_FORMATS: OfficeFormatSpec[] = [
  // PDF
  { ext: 'pdf', category: 'pdf', label: 'Taşınabilir Belge Formatı (PDF)', mode: 'view', note: 'Sayfa sayfa görüntüleme, yakınlaştırma ve yazdırma' },

  // Microsoft Word
  { ext: 'docx', category: 'word', label: 'Standart Belge (Güncel)', mode: 'edit' },
  { ext: 'doc', category: 'word', label: 'Standart Belge (2007 Öncesi Eski)', mode: 'inspect', note: 'Metin çıkarma ve dosya analizi' },
  { ext: 'docm', category: 'word', label: 'Makro Etkin Belge', mode: 'edit' },
  { ext: 'dotx', category: 'word', label: 'Belge Şablonu (Güncel)', mode: 'edit' },
  { ext: 'dot', category: 'word', label: 'Belge Şablonu (Eski)', mode: 'inspect' },
  { ext: 'dotm', category: 'word', label: 'Makro Etkin Belge Şablonu', mode: 'edit' },
  { ext: 'wbk', category: 'word', label: 'Word Yedekleme Dosyası', mode: 'inspect' },
  { ext: 'wiz', category: 'word', label: 'Word Sihirbazı', mode: 'inspect' },

  // Microsoft Excel
  { ext: 'xlsx', category: 'excel', label: 'Standart Çalışma Kitabı (Güncel)', mode: 'edit' },
  { ext: 'xls', category: 'excel', label: 'Standart Çalışma Kitabı (2007 Öncesi Eski)', mode: 'edit' },
  { ext: 'xlsm', category: 'excel', label: 'Makro Etkin Çalışma Kitabı', mode: 'edit' },
  { ext: 'xlsb', category: 'excel', label: 'İkili (Binary) Çalışma Kitabı', mode: 'edit' },
  { ext: 'xltx', category: 'excel', label: 'Çalışma Kitabı Şablonu (Güncel)', mode: 'edit' },
  { ext: 'xlt', category: 'excel', label: 'Çalışma Kitabı Şablonu (Eski)', mode: 'edit' },
  { ext: 'xltm', category: 'excel', label: 'Makro Etkin Çalışma Kitabı Şablonu', mode: 'edit' },
  { ext: 'xlam', category: 'excel', label: 'Makro Etkin Eklenti (Güncel)', mode: 'inspect' },
  { ext: 'xla', category: 'excel', label: 'Eklenti (Eski)', mode: 'inspect' },
  { ext: 'xll', category: 'excel', label: 'XLL Kod Eklentisi', mode: 'inspect' },
  { ext: 'xlw', category: 'excel', label: 'Excel Çalışma Alanı', mode: 'inspect' },
  { ext: 'xlk', category: 'excel', label: 'Excel Yedekleme Dosyası', mode: 'inspect' },
  { ext: 'csv', category: 'excel', label: 'Virgülle Ayrılmış Değerler (CSV)', mode: 'edit' },

  // Microsoft PowerPoint
  { ext: 'pptx', category: 'powerpoint', label: 'Standart Sunum (Güncel)', mode: 'edit' },
  { ext: 'ppt', category: 'powerpoint', label: 'Standart Sunum (2007 Öncesi Eski)', mode: 'inspect' },
  { ext: 'pptm', category: 'powerpoint', label: 'Makro Etkin Sunum', mode: 'edit' },
  { ext: 'ppsx', category: 'powerpoint', label: 'Doğrudan Slayt Gösterisi (Güncel)', mode: 'edit' },
  { ext: 'pps', category: 'powerpoint', label: 'Doğrudan Slayt Gösterisi (Eski)', mode: 'inspect' },
  { ext: 'ppsm', category: 'powerpoint', label: 'Makro Etkin Slayt Gösterisi', mode: 'edit' },
  { ext: 'potx', category: 'powerpoint', label: 'Sunum Şablonu (Güncel)', mode: 'edit' },
  { ext: 'pot', category: 'powerpoint', label: 'Sunum Şablonu (Eski)', mode: 'inspect' },
  { ext: 'potm', category: 'powerpoint', label: 'Makro Etkin Sunum Şablonu', mode: 'edit' },
  { ext: 'sldx', category: 'powerpoint', label: 'Tekil Slayt (Güncel)', mode: 'edit' },
  { ext: 'sldm', category: 'powerpoint', label: 'Makro Etkin Tekil Slayt', mode: 'edit' },
  { ext: 'ppam', category: 'powerpoint', label: 'Makro Etkin Eklenti (Güncel)', mode: 'inspect' },
  { ext: 'ppa', category: 'powerpoint', label: 'Eklenti (Eski)', mode: 'inspect' },
  { ext: 'thmx', category: 'powerpoint', label: 'Ortak Office Teması', mode: 'view' },

  // Microsoft Access
  { ext: 'accdb', category: 'access', label: 'Standart Veritabanı (Güncel)', mode: 'inspect' },
  { ext: 'mdb', category: 'access', label: 'Standart Veritabanı (2007 Öncesi Eski)', mode: 'inspect' },
  { ext: 'accde', category: 'access', label: 'Yalnızca Yürütme/Kilitli Veritabanı (Güncel)', mode: 'inspect' },
  { ext: 'mde', category: 'access', label: 'Yalnızca Yürütme/Kilitli Veritabanı (Eski)', mode: 'inspect' },
  { ext: 'accdr', category: 'access', label: 'Çalışma Zamanı (Runtime) Veritabanı', mode: 'inspect' },
  { ext: 'accdt', category: 'access', label: 'Veritabanı Şablonu', mode: 'view' },
  { ext: 'accda', category: 'access', label: 'Veritabanı Eklentisi', mode: 'inspect' },
  { ext: 'accdu', category: 'access', label: 'Veritabanı Yardımcı Programı', mode: 'inspect' },
  { ext: 'accdc', category: 'access', label: 'İmzalı Access Dağıtım Paketi', mode: 'view' },
  { ext: 'accdw', category: 'access', label: 'Web Veritabanı', mode: 'inspect' },
  { ext: 'laccdb', category: 'access', label: 'Access Kilit Dosyası (Güncel)', mode: 'view' },
  { ext: 'ldb', category: 'access', label: 'Access Kilit Dosyası (Eski)', mode: 'view' },
  { ext: 'mdw', category: 'access', label: 'Access Çalışma Grubu Bilgi Dosyası', mode: 'inspect' },

  // Microsoft Outlook
  { ext: 'pst', category: 'outlook', label: 'Kişisel Depolama / Arşiv Veri Dosyası', mode: 'inspect' },
  { ext: 'ost', category: 'outlook', label: 'Çevrimdışı Depolama Veri Dosyası', mode: 'inspect' },
  { ext: 'msg', category: 'outlook', label: 'Tekil E-posta İletisi', mode: 'view' },
  { ext: 'oft', category: 'outlook', label: 'Outlook Öğe/E-posta Şablonu', mode: 'inspect' },
  { ext: 'oab', category: 'outlook', label: 'Çevrimdışı Adres Defteri', mode: 'inspect' },
  { ext: 'obi', category: 'outlook', label: 'Outlook Abonelik Dosyası', mode: 'inspect' },
  { ext: 'nk2', category: 'outlook', label: 'Otomatik Tamamlama Önbellek Dosyası', mode: 'inspect' },
  { ext: 'ics', category: 'outlook', label: 'Takvim Etkinliği Dosyası', mode: 'view' },
  { ext: 'vcf', category: 'outlook', label: 'Elektronik Kartvizit (vCard)', mode: 'view' },

  // Microsoft OneNote
  { ext: 'one', category: 'onenote', label: 'OneNote Bölüm Dosyası', mode: 'inspect' },
  { ext: 'onetoc2', category: 'onenote', label: 'OneNote İçindekiler Tablosu', mode: 'inspect' },
  { ext: 'onepkg', category: 'onenote', label: 'OneNote Tek Dosya Paketi (Yedek/Arşiv)', mode: 'view' },

  // Microsoft Publisher
  { ext: 'pub', category: 'publisher', label: 'Standart Yayın Dosyası', mode: 'inspect' },

  // Microsoft Visio
  { ext: 'vsdx', category: 'visio', label: 'Standart Çizim (Güncel)', mode: 'view' },
  { ext: 'vsd', category: 'visio', label: 'Standart Çizim (Eski)', mode: 'inspect' },
  { ext: 'vsdm', category: 'visio', label: 'Makro Etkin Çizim', mode: 'view' },
  { ext: 'vssx', category: 'visio', label: 'Kalıp / Stencil (Güncel)', mode: 'view' },
  { ext: 'vss', category: 'visio', label: 'Kalıp / Stencil (Eski)', mode: 'inspect' },
  { ext: 'vssm', category: 'visio', label: 'Makro Etkin Kalıp', mode: 'view' },
  { ext: 'vstx', category: 'visio', label: 'Çizim Şablonu (Güncel)', mode: 'view' },
  { ext: 'vst', category: 'visio', label: 'Çizim Şablonu (Eski)', mode: 'inspect' },
  { ext: 'vstm', category: 'visio', label: 'Makro Etkin Çizim Şablonu', mode: 'view' },
  { ext: 'vdx', category: 'visio', label: 'Visio XML Çizimi (Eski)', mode: 'view' },

  // Microsoft Project
  { ext: 'mpp', category: 'project', label: 'Standart Proje Dosyası', mode: 'inspect' },
  { ext: 'mpt', category: 'project', label: 'Proje Şablonu', mode: 'inspect' },
  { ext: 'mpd', category: 'project', label: 'Proje Veritabanı Dosyası', mode: 'inspect' },
  { ext: 'mpx', category: 'project', label: 'Proje Veri Değişim Dosyası', mode: 'view' },

  // Microsoft InfoPath
  { ext: 'xsn', category: 'infopath', label: 'InfoPath Form Şablonu', mode: 'view' },
  { ext: 'xsf', category: 'infopath', label: 'InfoPath Form Tanım Dosyası', mode: 'view' },

  // Other / Common Office Files
  { ext: 'xps', category: 'other', label: 'XML Kağıt Belirtimi (XPS)', mode: 'view' },
  { ext: 'oxps', category: 'other', label: 'Açık XML Kağıt Belirtimi (OXPS)', mode: 'view' },
  { ext: 'mdi', category: 'other', label: 'Microsoft Document Imaging (Eski Tarama)', mode: 'inspect' },
  { ext: 'mix', category: 'other', label: 'Microsoft Picture It! / PhotoDraw Dosyası', mode: 'inspect' },
  { ext: 'rtf', category: 'other', label: 'Zengin Metin Biçimi (RTF)', mode: 'edit' },
  { ext: 'txt', category: 'other', label: 'Düz Metin Dosyası (TXT)', mode: 'edit' },
  { ext: 'md', category: 'other', label: 'Markdown Belgesi (MD)', mode: 'edit' },
  { ext: 'html', category: 'other', label: 'Web Belgesi (HTML)', mode: 'edit' },
  { ext: 'htm', category: 'other', label: 'Web Belgesi (HTM)', mode: 'edit' },
];

const FORMAT_MAP = new Map<string, OfficeFormatSpec>(
  OFFICE_FORMATS.map((f) => [f.ext.toLowerCase(), f]),
);

export function getFormatSpec(extOrFilename: string): OfficeFormatSpec {
  const clean = extOrFilename.includes('.')
    ? extOrFilename.split('.').pop()?.toLowerCase() ?? ''
    : extOrFilename.replace(/^\./, '').toLowerCase();
  return (
    FORMAT_MAP.get(clean) ?? {
      ext: clean || 'dosya',
      category: 'other',
      label: 'Office / Genel Dosya',
      mode: 'inspect',
    }
  );
}

export function getAcceptString(): string {
  return OFFICE_FORMATS.map((f) => `.${f.ext}`).join(',');
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

import { FileType, OfficeFile } from '../types';

const STORAGE_KEY = 'endoffice_files_v1';
const THEME_KEY = 'endoffice_theme_v1';

export function createId(prefix = 'f'): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function nowIso(): string {
  return new Date().toISOString();
}

export function formatRelativeDate(iso: string): string {
  const date = new Date(iso);
  const diffMs = Date.now() - date.getTime();
  const diffMin = Math.floor(diffMs / 60000);
  if (diffMin < 1) return 'Az önce';
  if (diffMin < 60) return `${diffMin} dk önce`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr} sa önce`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return `${diffDay} gün önce`;
  return date.toLocaleDateString('tr-TR', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function getSeedFiles(): OfficeFile[] {
  const base = Date.now();
  return [
    {
      id: 'seed_doc_1',
      title: '2026 Yılı Ürün Yol Haritası',
      type: 'doc',
      updatedAt: new Date(base - 1000 * 60 * 18).toISOString(),
      doc: {
        html: `<h1>2026 Yılı Ürün Yol Haritası</h1>
<p>ENDoffice, tüm ofis araçlarını tek bir sade ve hızlı çalışma alanında bir araya getirmek için tasarlandı. Belgeler, tablolar, sunumlar ve günlük notlar arasında geçiş yapmadan çalışabilirsiniz.</p>
<h2>Temel Hedefler</h2>
<ul>
  <li>Belgeleri tek tıkla biçimlendirme, yazdırma ve PDF olarak kaydetme.</li>
  <li>Tablo modülünde <strong>TOPLA</strong>, <strong>ORTALAMA</strong>, <strong>MIN</strong> ve <strong>MAX</strong> formülleriyle anlık hesaplama.</li>
  <li>Sunumları doğrudan tarayıcı içinde hazırlayıp tam ekran sunabilme.</li>
  <li>Not ve kontrol listeleriyle ekip içi öncelikleri takip etme.</li>
</ul>
<h2>Öncelikli Aşamalar</h2>
<p>İlk çeyrekte temel belge ve tablo motoru kararlı hale getirildi. İkinci çeyrekte şablon galerisi, CSV içe/dışa aktarma ve klavye kısayolları eklenecektir.</p>
<blockquote>İyi bir ofis aracı dikkatinizi dağıtmaz; fikrinizden çıktıya en kısa yolu sunar.</blockquote>`,
      },
    },
    {
      id: 'seed_sheet_1',
      title: 'Aylık Bütçe Planı',
      type: 'sheet',
      updatedAt: new Date(base - 1000 * 60 * 95).toISOString(),
      sheet: {
        rows: 30,
        cols: 12,
        cells: {
          A1: { raw: 'Kalem', bold: true },
          B1: { raw: 'Planlanan', bold: true, align: 'right' },
          C1: { raw: 'Gerçekleşen', bold: true, align: 'right' },
          D1: { raw: 'Fark', bold: true, align: 'right' },
          A2: { raw: 'Ofis ve Çalışma Alanı' },
          B2: { raw: '18500', format: 'currency', align: 'right' },
          C2: { raw: '18500', format: 'currency', align: 'right' },
          D2: { raw: '=B2-C2', format: 'currency', align: 'right' },
          A3: { raw: 'Yazılım Abonelikleri' },
          B3: { raw: '4200', format: 'currency', align: 'right' },
          C3: { raw: '3950', format: 'currency', align: 'right' },
          D3: { raw: '=B3-C3', format: 'currency', align: 'right' },
          A4: { raw: 'Donanım ve Ekipman' },
          B4: { raw: '12000', format: 'currency', align: 'right' },
          C4: { raw: '13400', format: 'currency', align: 'right' },
          D4: { raw: '=B4-C4', format: 'currency', align: 'right' },
          A5: { raw: 'Ulaşım ve Lojistik' },
          B5: { raw: '3600', format: 'currency', align: 'right' },
          C5: { raw: '2980', format: 'currency', align: 'right' },
          D5: { raw: '=B5-C5', format: 'currency', align: 'right' },
          A6: { raw: 'Pazarlama ve İletişim' },
          B6: { raw: '8500', format: 'currency', align: 'right' },
          C6: { raw: '7600', format: 'currency', align: 'right' },
          D6: { raw: '=B6-C6', format: 'currency', align: 'right' },
          A7: { raw: 'Toplam', bold: true },
          B7: { raw: '=TOPLA(B2:B6)', bold: true, format: 'currency', align: 'right' },
          C7: { raw: '=TOPLA(C2:C6)', bold: true, format: 'currency', align: 'right' },
          D7: { raw: '=TOPLA(D2:D6)', bold: true, format: 'currency', align: 'right' },
          A9: { raw: 'Ortalama Kalem', bold: true },
          B9: { raw: '=ORT(B2:B6)', format: 'currency', align: 'right' },
          C9: { raw: '=ORT(C2:C6)', format: 'currency', align: 'right' },
        },
      },
    },
    {
      id: 'seed_slide_1',
      title: 'ENDoffice Tanıtım Sunumu',
      type: 'slide',
      updatedAt: new Date(base - 1000 * 60 * 60 * 5).toISOString(),
      slide: {
        theme: 'cobalt',
        slides: [
          {
            id: 's1',
            layout: 'title',
            title: 'ENDoffice',
            subtitle: 'Tüm office programları tek çalışma alanında.',
            body: '',
            secondaryBody: '',
            notes: 'Açılış slaytı: ENDoffice vizyonunu kısaca özetle.',
          },
          {
            id: 's2',
            layout: 'two-column',
            title: 'Tek Platform, Dört Güçlü Araç',
            subtitle: 'Kurulum gerektirmeden tarayıcıdan çalışır.',
            body: 'Belgeler\nZengin metin düzenleme, başlık stilleri, listeler ve PDF yazdırma desteği.\n\nTablolar\nTürkçe ve İngilizce formüllerle hızlı veri analizi ve CSV aktarımı.',
            secondaryBody: 'Sunumlar\nFarklı slayt düzenleri, tema renkleri ve tam ekran sunum modu.\n\nNotlar\nHızlı fikir yakalama, etiketleme ve etkileşimli kontrol listeleri.',
            notes: 'Her aracın günlük iş akışındaki rolüne değin.',
          },
          {
            id: 's3',
            layout: 'quote',
            title: 'Sade arayüz, kesintisiz odak.',
            subtitle: 'ENDoffice Tasarım İlkesi',
            body: 'Tüm belgeleriniz tarayıcınızda güvenle saklanır ve istediğiniz an dışa aktarılabilir.',
            secondaryBody: '',
            notes: 'Kapanış ve soru-cevap bölümü.',
          },
        ],
      },
    },
    {
      id: 'seed_note_1',
      title: 'Haftalık Çalışma Listesi',
      type: 'note',
      updatedAt: new Date(base - 1000 * 60 * 60 * 24).toISOString(),
      note: {
        pinned: true,
        tag: 'Planlama',
        body: 'Bu hafta tamamlanacak öncelikli doküman ve bütçe kontrolleri.',
        checklist: [
          { id: 'c1', text: 'Aylık bütçe tablosundaki fark sütununu gözden geçir', done: true },
          { id: 'c2', text: 'Ürün yol haritası belgesini PDF olarak indir', done: false },
          { id: 'c3', text: 'Tanıtım sunumuna yeni müşteri slaytı ekle', done: false },
          { id: 'c4', text: 'Toplantı özetini ekip ile paylaş', done: false },
        ],
      },
    },
  ];
}

export function loadFiles(): OfficeFile[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return getSeedFiles();
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return getSeedFiles();
    return parsed as OfficeFile[];
  } catch {
    return getSeedFiles();
  }
}

export function saveFiles(files: OfficeFile[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(files));
  } catch {
    // Storage quota exceeded or unavailable
  }
}

export function loadTheme(): 'light' | 'dark' {
  try {
    const val = localStorage.getItem(THEME_KEY);
    if (val === 'dark' || val === 'light') return val;
  } catch {
    // Ignore storage errors
  }
  return 'light';
}

export function saveTheme(theme: 'light' | 'dark'): void {
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    // Ignore storage errors
  }
}

export function createNewFile(type: FileType): OfficeFile {
  const id = createId(type);
  const updatedAt = nowIso();

  if (type === 'doc') {
    return {
      id,
      title: 'Adsız Belge',
      type: 'doc',
      updatedAt,
      doc: {
        html: '<h1>Başlık</h1><p>Belgenizi buraya yazmaya başlayabilirsiniz...</p>',
      },
    };
  }

  if (type === 'sheet') {
    return {
      id,
      title: 'Adsız Tablo',
      type: 'sheet',
      updatedAt,
      sheet: {
        rows: 30,
        cols: 12,
        cells: {},
      },
    };
  }

  if (type === 'slide') {
    return {
      id,
      title: 'Adsız Sunum',
      type: 'slide',
      updatedAt,
      slide: {
        theme: 'slate',
        slides: [
          {
            id: createId('s'),
            layout: 'title',
            title: 'Sunum Başlığı',
            subtitle: 'Alt başlık veya konuşmacı bilgisi',
            body: '',
            secondaryBody: '',
            notes: '',
          },
        ],
      },
    };
  }

  return {
    id,
    title: 'Yeni Not',
    type: 'note',
    updatedAt,
    note: {
      pinned: false,
      tag: 'Genel',
      body: '',
      checklist: [],
    },
  };
}

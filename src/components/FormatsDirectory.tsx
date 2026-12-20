import React, { useMemo, useRef, useState } from 'react';
import { ChevronLeft, Search, Upload } from 'lucide-react';
import { OfficeCategory } from '../types';
import {
  CATEGORY_META,
  OFFICE_FORMATS,
  SupportMode,
  getAcceptString,
} from '../utils/officeFormats';

interface FormatsDirectoryProps {
  onBack: () => void;
  onImportFile: (file: File) => void;
}

const MODE_LABELS: Record<SupportMode, string> = {
  edit: 'Tam Düzenle',
  view: 'Görüntüle / Ayrıştır',
  inspect: 'Analiz & Metin Çıkar',
};

export const FormatsDirectory: React.FC<FormatsDirectoryProps> = ({
  onBack,
  onImportFile,
}) => {
  const [query, setQuery] = useState('');
  const [selectedCat, setSelectedCat] = useState<'all' | OfficeCategory>('all');
  const inputRef = useRef<HTMLInputElement>(null);

  const grouped = useMemo(() => {
    const q = query.trim().toLocaleLowerCase('tr-TR');
    const filtered = OFFICE_FORMATS.filter((f) => {
      if (selectedCat !== 'all' && f.category !== selectedCat) return false;
      if (
        q &&
        !f.ext.toLowerCase().includes(q) &&
        !f.label.toLocaleLowerCase('tr-TR').includes(q) &&
        !CATEGORY_META[f.category].label.toLocaleLowerCase('tr-TR').includes(q)
      ) {
        return false;
      }
      return true;
    });

    const map = new Map<OfficeCategory, typeof OFFICE_FORMATS>();
    for (const item of filtered) {
      const list = map.get(item.category) ?? [];
      list.push(item);
      map.set(item.category, list);
    }
    return Array.from(map.entries());
  }, [query, selectedCat]);

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 py-8 pb-24 md:pb-12">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 mb-3 cursor-pointer"
          >
            <ChevronLeft className="h-4 w-4" />
            Ana Sayfa
          </button>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Desteklenen Office Formatları
          </h1>
          <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400 max-w-2xl">
            Toplam {OFFICE_FORMATS.length} dosya uzantısı tanınır: güncel OOXML ve PDF belgeleri doğrudan açılır ve düzenlenir; eski ikili/veritabanı formatları imza, metin ve içerik analiziyle incelenir ve orijinal olarak indirilebilir.
          </p>
        </div>

        <div className="shrink-0">
          <input
            ref={inputRef}
            type="file"
            accept={getAcceptString()}
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) onImportFile(f);
              e.target.value = '';
            }}
          />
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-medium text-white hover:bg-blue-800 whitespace-nowrap cursor-pointer"
          >
            <Upload className="h-4 w-4" />
            Dosya Seç ve Aç
          </button>
        </div>
      </div>

      {/* Search & Category Filter */}
      <div className="mt-6 flex flex-col gap-3 md:flex-row md:items-center md:justify-between border-b border-slate-200 dark:border-slate-800 pb-4">
        <div className="flex items-center gap-1 overflow-x-auto pb-1 md:pb-0">
          <button
            type="button"
            onClick={() => setSelectedCat('all')}
            className={`rounded-md px-2.5 py-1.5 text-xs font-medium whitespace-nowrap cursor-pointer transition-colors ${
              selectedCat === 'all'
                ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900'
                : 'text-slate-600 dark:text-slate-400 hover:bg-slate-200/70 dark:hover:bg-slate-800'
            }`}
          >
            Tümü
          </button>
          {(Object.keys(CATEGORY_META) as OfficeCategory[]).map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCat(cat)}
              className={`rounded-md px-2.5 py-1.5 text-xs font-medium whitespace-nowrap cursor-pointer transition-colors ${
                selectedCat === cat
                  ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-200/70 dark:hover:bg-slate-800'
              }`}
            >
              {CATEGORY_META[cat].label.replace('Microsoft ', '')}
            </button>
          ))}
        </div>

        <div className="relative w-full md:w-64 shrink-0">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Uzantı ara (.docx, .pst...)"
            className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 py-2 pl-9 pr-3 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
          />
        </div>
      </div>

      {/* Grouped Lists */}
      <div className="mt-8 space-y-8">
        {grouped.map(([cat, items]) => (
          <section key={cat}>
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100 mb-3">
              {CATEGORY_META[cat].label}
              <span className="ml-2 font-mono text-xs font-normal tabular-nums text-slate-400">
                {items.length} format
              </span>
            </h2>
            <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
              <table className="w-full text-left border-collapse">
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {items.map((item) => (
                    <tr key={item.ext} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="py-2.5 px-4 font-mono text-xs font-semibold text-slate-900 dark:text-slate-100 w-28 whitespace-nowrap">
                        .{item.ext}
                      </td>
                      <td className="py-2.5 px-4 text-sm text-slate-700 dark:text-slate-300">
                        {item.label}
                      </td>
                      <td className="py-2.5 px-4 text-xs text-slate-500 dark:text-slate-400 text-right whitespace-nowrap w-40">
                        {MODE_LABELS[item.mode]}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        ))}

        {grouped.length === 0 && (
          <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 py-12 text-center text-sm text-slate-500 dark:text-slate-400">
            Aramayla eşleşen dosya formatı bulunamadı.
          </div>
        )}
      </div>
    </div>
  );
};

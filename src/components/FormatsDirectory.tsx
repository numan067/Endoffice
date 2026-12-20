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
    <div className="mx-auto max-w-6xl px-4 sm:px-6 pt-4 sm:pt-7 pb-28 md:pb-12">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 dark:text-[#9ea3ae] hover:text-slate-900 dark:hover:text-white mb-2 cursor-pointer"
          >
            <ChevronLeft className="h-4 w-4" />
            Giriş
          </button>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
            Keşfet · Desteklenen Formatlar
          </h1>
          <p className="mt-1.5 text-sm text-slate-600 dark:text-[#9ea3ae] max-w-2xl">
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
            className="inline-flex min-h-[42px] items-center gap-2 rounded-full bg-[#f25c43] px-5 text-sm font-semibold text-white hover:bg-[#e04c33] whitespace-nowrap cursor-pointer"
          >
            <Upload className="h-4 w-4" />
            Dosya Seç ve Aç
          </button>
        </div>
      </div>

      {/* Search & Category Filter */}
      <div className="mt-6 flex flex-col gap-3 md:flex-row md:items-center md:justify-between border-b border-slate-200 dark:border-white/[0.06] pb-4">
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1 md:pb-0">
          <button
            type="button"
            onClick={() => setSelectedCat('all')}
            className={`min-h-[34px] rounded-full px-3 text-xs font-medium whitespace-nowrap cursor-pointer transition-colors ${
              selectedCat === 'all'
                ? 'bg-[#f25c43] text-white'
                : 'bg-slate-200/70 dark:bg-[#1e2024] text-slate-700 dark:text-[#9ea3ae] hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            Tümü
          </button>
          {(Object.keys(CATEGORY_META) as OfficeCategory[]).map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCat(cat)}
              className={`min-h-[34px] rounded-full px-3 text-xs font-medium whitespace-nowrap cursor-pointer transition-colors ${
                selectedCat === cat
                  ? 'bg-[#f25c43] text-white'
                  : 'bg-slate-200/70 dark:bg-[#1e2024] text-slate-700 dark:text-[#9ea3ae] hover:text-slate-900 dark:hover:text-white'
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
            className="w-full rounded-full border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#1e2024] py-2 pl-9 pr-3 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:border-[#f25c43] focus:outline-none"
          />
        </div>
      </div>

      {/* Grouped Lists */}
      <div className="mt-6 space-y-6">
        {grouped.map(([cat, items]) => (
          <section key={cat}>
            <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white mb-2.5 px-1">
              {CATEGORY_META[cat].label}
              <span className="ml-2 font-mono text-xs font-normal tabular-nums text-slate-400">
                {items.length} format
              </span>
            </h2>
            <div className="overflow-x-auto rounded-2xl border border-slate-200/80 dark:border-white/[0.06] bg-white dark:bg-[#1e2024]">
              <table className="w-full text-left border-collapse">
                <tbody className="divide-y divide-slate-200/70 dark:divide-white/[0.06]">
                  {items.map((item) => (
                    <tr key={item.ext} className="hover:bg-slate-50 dark:hover:bg-white/[0.03]">
                      <td className="py-3 px-4 font-mono text-xs font-semibold text-slate-900 dark:text-white w-24 whitespace-nowrap">
                        .{item.ext}
                      </td>
                      <td className="py-3 px-3 text-sm text-slate-700 dark:text-[#d5d8de]">
                        {item.label}
                      </td>
                      <td className="hidden sm:table-cell py-3 px-4 text-xs text-slate-500 dark:text-[#8f949e] text-right whitespace-nowrap w-40">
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
          <div className="rounded-2xl border border-dashed border-slate-300 dark:border-white/15 py-12 text-center text-sm text-slate-500 dark:text-[#8f949e]">
            Aramayla eşleşen dosya formatı bulunamadı.
          </div>
        )}
      </div>
    </div>
  );
};

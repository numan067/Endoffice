import React, { useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ChevronLeft,
  Copy,
  Play,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { OfficeFile, SlideDeckData, SlideItem, SlideLayout, SlideTheme } from '../types';
import { createId } from '../utils/storage';

interface SlideEditorProps {
  file: OfficeFile;
  onChange: (updated: OfficeFile) => void;
  onBack: () => void;
}

const THEME_STYLES: Record<
  SlideTheme,
  { label: string; bg: string; title: string; body: string; accent: string; swatch: string }
> = {
  slate: {
    label: 'Arduvaz',
    bg: 'bg-white',
    title: 'text-slate-900',
    body: 'text-slate-600',
    accent: 'text-slate-500',
    swatch: 'bg-slate-700',
  },
  cobalt: {
    label: 'Kobalt',
    bg: 'bg-blue-950',
    title: 'text-white',
    body: 'text-blue-100/90',
    accent: 'text-blue-300',
    swatch: 'bg-blue-700',
  },
  emerald: {
    label: 'Zümrüt',
    bg: 'bg-emerald-950',
    title: 'text-white',
    body: 'text-emerald-100/90',
    accent: 'text-emerald-300',
    swatch: 'bg-emerald-700',
  },
  amber: {
    label: 'Kehribar',
    bg: 'bg-stone-50',
    title: 'text-stone-900',
    body: 'text-stone-600',
    accent: 'text-amber-700',
    swatch: 'bg-amber-600',
  },
  obsidian: {
    label: 'Gece',
    bg: 'bg-neutral-950',
    title: 'text-white',
    body: 'text-neutral-300',
    accent: 'text-neutral-400',
    swatch: 'bg-neutral-900',
  },
};

const LAYOUT_OPTIONS: Array<{ value: SlideLayout; label: string }> = [
  { value: 'title', label: 'Başlık Slaytı' },
  { value: 'content', label: 'Başlık + Metin' },
  { value: 'two-column', label: 'İki Sütun' },
  { value: 'quote', label: 'Alıntı / Vurgu' },
];

export const SlideEditor: React.FC<SlideEditorProps> = ({ file, onChange, onBack }) => {
  const [title, setTitle] = useState(file.title);
  const [deck, setDeck] = useState<SlideDeckData>(
    file.slide ?? {
      theme: 'slate',
      slides: [
        {
          id: createId('s'),
          layout: 'title',
          title: 'Yeni Sunum',
          subtitle: 'Alt başlık',
          body: '',
          secondaryBody: '',
          notes: '',
        },
      ],
    },
  );
  const [activeIndex, setActiveIndex] = useState(0);
  const [presenting, setPresenting] = useState(false);

  useEffect(() => {
    setTitle(file.title);
    if (file.slide) {
      setDeck(file.slide);
      setActiveIndex(0);
    }
    setPresenting(false);
  }, [file.id]);

  useEffect(() => {
    if (!presenting) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setPresenting(false);
      } else if (e.key === 'ArrowRight' || e.key === ' ') {
        e.preventDefault();
        setActiveIndex((idx) => Math.min(deck.slides.length - 1, idx + 1));
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setActiveIndex((idx) => Math.max(0, idx - 1));
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [presenting, deck.slides.length]);

  const activeSlide = deck.slides[activeIndex] ?? deck.slides[0];
  const themeStyle = THEME_STYLES[deck.theme];

  const persistDeck = (nextDeck: SlideDeckData, nextTitle = title) => {
    setDeck(nextDeck);
    onChange({
      ...file,
      title: nextTitle,
      updatedAt: new Date().toISOString(),
      slide: nextDeck,
    });
  };

  const updateActiveSlide = (patch: Partial<SlideItem>) => {
    const nextSlides = deck.slides.map((s, idx) =>
      idx === activeIndex ? { ...s, ...patch } : s,
    );
    persistDeck({ ...deck, slides: nextSlides });
  };

  const addSlide = () => {
    const newSlide: SlideItem = {
      id: createId('s'),
      layout: 'content',
      title: 'Slayt Başlığı',
      subtitle: '',
      body: 'Buraya ana maddelerinizi veya açıklamanızı ekleyin.',
      secondaryBody: '',
      notes: '',
    };
    const nextSlides = [
      ...deck.slides.slice(0, activeIndex + 1),
      newSlide,
      ...deck.slides.slice(activeIndex + 1),
    ];
    persistDeck({ ...deck, slides: nextSlides });
    setActiveIndex(activeIndex + 1);
  };

  const duplicateSlide = () => {
    const copy: SlideItem = { ...activeSlide, id: createId('s') };
    const nextSlides = [
      ...deck.slides.slice(0, activeIndex + 1),
      copy,
      ...deck.slides.slice(activeIndex + 1),
    ];
    persistDeck({ ...deck, slides: nextSlides });
    setActiveIndex(activeIndex + 1);
  };

  const deleteSlide = () => {
    if (deck.slides.length <= 1) return;
    const nextSlides = deck.slides.filter((_, idx) => idx !== activeIndex);
    persistDeck({ ...deck, slides: nextSlides });
    setActiveIndex(Math.max(0, activeIndex - 1));
  };

  const moveSlide = (dir: -1 | 1) => {
    const target = activeIndex + dir;
    if (target < 0 || target >= deck.slides.length) return;
    const nextSlides = [...deck.slides];
    const [moved] = nextSlides.splice(activeIndex, 1);
    nextSlides.splice(target, 0, moved);
    persistDeck({ ...deck, slides: nextSlides });
    setActiveIndex(target);
  };

  const renderSlidePreview = (slide: SlideItem, interactive: boolean) => {
    if (slide.layout === 'title') {
      return (
        <div className="flex h-full flex-col items-center justify-center p-10 text-center">
          {interactive ? (
            <>
              <input
                type="text"
                value={slide.title}
                onChange={(e) => updateActiveSlide({ title: e.target.value })}
                className={`w-full bg-transparent text-center font-display text-4xl sm:text-5xl font-bold tracking-tight focus:outline-none ${themeStyle.title}`}
                placeholder="Sunum Başlığı"
              />
              <input
                type="text"
                value={slide.subtitle}
                onChange={(e) => updateActiveSlide({ subtitle: e.target.value })}
                className={`mt-4 w-full max-w-2xl bg-transparent text-center text-lg sm:text-xl focus:outline-none ${themeStyle.body}`}
                placeholder="Alt başlık ekleyin"
              />
            </>
          ) : (
            <>
              <h2 className={`font-display text-4xl sm:text-6xl font-bold tracking-tight text-balance ${themeStyle.title}`}>
                {slide.title}
              </h2>
              {slide.subtitle && (
                <p className={`mt-5 max-w-2xl text-xl sm:text-2xl ${themeStyle.body}`}>
                  {slide.subtitle}
                </p>
              )}
            </>
          )}
        </div>
      );
    }

    if (slide.layout === 'quote') {
      return (
        <div className="flex h-full flex-col items-center justify-center px-12 py-10 text-center">
          {interactive ? (
            <>
              <textarea
                value={slide.title}
                onChange={(e) => updateActiveSlide({ title: e.target.value })}
                rows={2}
                className={`w-full max-w-3xl resize-none bg-transparent text-center font-display text-3xl sm:text-4xl font-semibold leading-snug focus:outline-none ${themeStyle.title}`}
                placeholder="Vurgulanacak cümle"
              />
              <input
                type="text"
                value={slide.subtitle}
                onChange={(e) => updateActiveSlide({ subtitle: e.target.value })}
                className={`mt-4 w-full max-w-xl bg-transparent text-center text-sm font-medium focus:outline-none ${themeStyle.accent}`}
                placeholder="Kaynak veya bölüm adı"
              />
              <textarea
                value={slide.body}
                onChange={(e) => updateActiveSlide({ body: e.target.value })}
                rows={2}
                className={`mt-6 w-full max-w-2xl resize-none bg-transparent text-center text-base leading-relaxed focus:outline-none ${themeStyle.body}`}
                placeholder="Kısa açıklama"
              />
            </>
          ) : (
            <>
              <blockquote className={`max-w-3xl font-display text-4xl sm:text-5xl font-semibold leading-snug text-balance ${themeStyle.title}`}>
                “{slide.title}”
              </blockquote>
              {slide.subtitle && (
                <p className={`mt-5 text-base font-medium ${themeStyle.accent}`}>{slide.subtitle}</p>
              )}
              {slide.body && (
                <p className={`mt-6 max-w-2xl text-lg leading-relaxed ${themeStyle.body}`}>{slide.body}</p>
              )}
            </>
          )}
        </div>
      );
    }

    if (slide.layout === 'two-column') {
      return (
        <div className="flex h-full flex-col p-8 sm:p-12">
          {interactive ? (
            <>
              <input
                type="text"
                value={slide.title}
                onChange={(e) => updateActiveSlide({ title: e.target.value })}
                className={`w-full bg-transparent font-display text-2xl sm:text-3xl font-bold tracking-tight focus:outline-none ${themeStyle.title}`}
                placeholder="Slayt Başlığı"
              />
              <input
                type="text"
                value={slide.subtitle}
                onChange={(e) => updateActiveSlide({ subtitle: e.target.value })}
                className={`mt-1 w-full bg-transparent text-sm sm:text-base focus:outline-none ${themeStyle.accent}`}
                placeholder="Alt başlık"
              />
              <div className="mt-6 grid flex-1 grid-cols-1 gap-6 sm:grid-cols-2">
                <textarea
                  value={slide.body}
                  onChange={(e) => updateActiveSlide({ body: e.target.value })}
                  className={`h-full w-full resize-none bg-transparent text-sm sm:text-base leading-relaxed focus:outline-none ${themeStyle.body}`}
                  placeholder="Sol sütun metni..."
                />
                <textarea
                  value={slide.secondaryBody}
                  onChange={(e) => updateActiveSlide({ secondaryBody: e.target.value })}
                  className={`h-full w-full resize-none bg-transparent text-sm sm:text-base leading-relaxed focus:outline-none ${themeStyle.body}`}
                  placeholder="Sağ sütun metni..."
                />
              </div>
            </>
          ) : (
            <>
              <h2 className={`font-display text-3xl sm:text-4xl font-bold tracking-tight ${themeStyle.title}`}>
                {slide.title}
              </h2>
              {slide.subtitle && (
                <p className={`mt-2 text-lg ${themeStyle.accent}`}>{slide.subtitle}</p>
              )}
              <div className="mt-10 grid flex-1 grid-cols-2 gap-10">
                <p className={`whitespace-pre-line text-lg sm:text-xl leading-relaxed ${themeStyle.body}`}>
                  {slide.body}
                </p>
                <p className={`whitespace-pre-line text-lg sm:text-xl leading-relaxed ${themeStyle.body}`}>
                  {slide.secondaryBody}
                </p>
              </div>
            </>
          )}
        </div>
      );
    }

    return (
      <div className="flex h-full flex-col p-8 sm:p-12">
        {interactive ? (
          <>
            <input
              type="text"
              value={slide.title}
              onChange={(e) => updateActiveSlide({ title: e.target.value })}
              className={`w-full bg-transparent font-display text-2xl sm:text-3xl font-bold tracking-tight focus:outline-none ${themeStyle.title}`}
              placeholder="Slayt Başlığı"
            />
            <input
              type="text"
              value={slide.subtitle}
              onChange={(e) => updateActiveSlide({ subtitle: e.target.value })}
              className={`mt-1 w-full bg-transparent text-sm sm:text-base focus:outline-none ${themeStyle.accent}`}
              placeholder="Alt başlık"
            />
            <textarea
              value={slide.body}
              onChange={(e) => updateActiveSlide({ body: e.target.value })}
              className={`mt-6 flex-1 w-full resize-none bg-transparent text-base sm:text-lg leading-relaxed focus:outline-none ${themeStyle.body}`}
              placeholder="Slayt içeriğini buraya yazın..."
            />
          </>
        ) : (
          <>
            <h2 className={`font-display text-3xl sm:text-5xl font-bold tracking-tight ${themeStyle.title}`}>
              {slide.title}
            </h2>
            {slide.subtitle && (
              <p className={`mt-2 text-lg sm:text-xl ${themeStyle.accent}`}>{slide.subtitle}</p>
            )}
            <p className={`mt-8 whitespace-pre-line text-xl sm:text-2xl leading-relaxed ${themeStyle.body}`}>
              {slide.body}
            </p>
          </>
        )}
      </div>
    );
  };

  if (presenting) {
    return (
      <div className={`fixed inset-0 z-50 flex flex-col ${themeStyle.bg}`}>
        <div className="flex-1 overflow-hidden">{renderSlidePreview(activeSlide, false)}</div>
        <div className="flex items-center justify-between px-6 py-4 bg-black/20 backdrop-blur-xs text-white">
          <span className="font-mono text-xs tabular-nums">
            {activeIndex + 1} / {deck.slides.length}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={activeIndex === 0}
              onClick={() => setActiveIndex((i) => Math.max(0, i - 1))}
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-white/10 hover:bg-white/20 disabled:opacity-40 cursor-pointer"
              aria-label="Önceki slayt"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              disabled={activeIndex === deck.slides.length - 1}
              onClick={() => setActiveIndex((i) => Math.min(deck.slides.length - 1, i + 1))}
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-white/10 hover:bg-white/20 disabled:opacity-40 cursor-pointer"
              aria-label="Sonraki slayt"
            >
              <ArrowRight className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setPresenting(false)}
              className="ml-2 inline-flex items-center gap-1.5 rounded-lg bg-white/15 px-3 py-2 text-xs font-medium hover:bg-white/25 cursor-pointer"
            >
              <X className="h-4 w-4" />
              Çıkış
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-[calc(100vh-57px)] flex-col bg-slate-100/80 dark:bg-slate-950 pb-16 md:pb-0">
      {/* Top Bar */}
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
              persistDeck(deck, e.target.value);
            }}
            aria-label="Sunum başlığı"
            className="min-w-0 flex-1 max-w-md rounded-md px-2 py-1 font-display text-sm font-semibold text-slate-900 dark:text-slate-100 bg-transparent hover:bg-slate-100 dark:hover:bg-slate-800 focus:bg-slate-100 dark:focus:bg-slate-800 focus:outline-none truncate"
          />
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={addSlide}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            Yeni Slayt
          </button>
          <button
            type="button"
            onClick={() => setPresenting(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-amber-700 transition-colors whitespace-nowrap cursor-pointer"
          >
            <Play className="h-3.5 w-3.5" />
            Sunumu Başlat
          </button>
        </div>
      </div>

      {/* Editor Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/70 px-4 py-1.5">
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Slayt düzeni"
            value={activeSlide.layout}
            onChange={(e) => updateActiveSlide({ layout: e.target.value as SlideLayout })}
            className="h-8 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-xs text-slate-700 dark:text-slate-200 focus:outline-none cursor-pointer"
          >
            {LAYOUT_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>

          <div className="flex items-center gap-1.5 pl-1">
            {(Object.keys(THEME_STYLES) as SlideTheme[]).map((themeKey) => {
              const t = THEME_STYLES[themeKey];
              const active = deck.theme === themeKey;
              return (
                <button
                  key={themeKey}
                  type="button"
                  title={t.label}
                  onClick={() => persistDeck({ ...deck, theme: themeKey })}
                  className={`h-6 w-6 rounded-full border transition-transform cursor-pointer ${t.swatch} ${
                    active
                      ? 'ring-2 ring-amber-500 ring-offset-2 dark:ring-offset-slate-900 scale-105 border-white'
                      : 'border-slate-300 dark:border-slate-600'
                  }`}
                  aria-label={`Tema: ${t.label}`}
                />
              );
            })}
          </div>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            title="Yukarı taşı"
            disabled={activeIndex === 0}
            onClick={() => moveSlide(-1)}
            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-600 dark:text-slate-300 hover:bg-slate-200/80 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
          >
            <ArrowUp className="h-4 w-4" />
          </button>
          <button
            type="button"
            title="Aşağı taşı"
            disabled={activeIndex === deck.slides.length - 1}
            onClick={() => moveSlide(1)}
            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-600 dark:text-slate-300 hover:bg-slate-200/80 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
          >
            <ArrowDown className="h-4 w-4" />
          </button>
          <button
            type="button"
            title="Slaytı çoğalt"
            onClick={duplicateSlide}
            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-600 dark:text-slate-300 hover:bg-slate-200/80 dark:hover:bg-slate-800 cursor-pointer"
          >
            <Copy className="h-4 w-4" />
          </button>
          <button
            type="button"
            title="Slaytı sil"
            disabled={deck.slides.length <= 1}
            onClick={deleteSlide}
            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-600 dark:text-slate-300 hover:bg-red-50 dark:hover:bg-red-950/60 hover:text-red-600 disabled:opacity-40 cursor-pointer"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Main Split Workspace */}
      <div className="flex flex-1 overflow-hidden">
        {/* Left Thumbnail Rail */}
        <aside className="hidden md:flex w-60 shrink-0 flex-col gap-3 overflow-y-auto border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          {deck.slides.map((s, idx) => {
            const active = idx === activeIndex;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => setActiveIndex(idx)}
                className={`flex items-start gap-2 rounded-lg p-1.5 text-left transition-colors cursor-pointer ${
                  active ? 'bg-amber-50 dark:bg-amber-950/30' : 'hover:bg-slate-100 dark:hover:bg-slate-800/60'
                }`}
              >
                <span className="w-5 shrink-0 font-mono text-[11px] tabular-nums text-slate-400 pt-1">
                  {idx + 1}
                </span>
                <div
                  className={`aspect-video flex-1 overflow-hidden rounded-md border p-2.5 ${themeStyle.bg} ${
                    active ? 'border-amber-500 ring-1 ring-amber-500' : 'border-slate-200 dark:border-slate-700'
                  }`}
                >
                  <p className={`truncate font-display text-[10px] font-semibold ${themeStyle.title}`}>
                    {s.title || 'Başlıksız'}
                  </p>
                  <p className={`mt-1 line-clamp-2 text-[8px] leading-tight ${themeStyle.body}`}>
                    {s.subtitle || s.body}
                  </p>
                </div>
              </button>
            );
          })}
        </aside>

        {/* Stage + Notes */}
        <div className="flex flex-1 flex-col overflow-y-auto p-6 sm:p-10">
          <div className="mx-auto w-full max-w-4xl">
            <div
              className={`aspect-video w-full overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm ${themeStyle.bg}`}
            >
              {renderSlidePreview(activeSlide, true)}
            </div>

            <div className="mt-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
              <label
                htmlFor="speaker-notes"
                className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-2"
              >
                Konuşmacı Notları
              </label>
              <textarea
                id="speaker-notes"
                rows={3}
                value={activeSlide.notes}
                onChange={(e) => updateActiveSlide({ notes: e.target.value })}
                placeholder="Bu slayt için hatırlatmalarınızı veya sunum notlarınızı yazın..."
                className="w-full resize-none bg-transparent text-sm text-slate-800 dark:text-slate-200 placeholder:text-slate-400 focus:outline-none"
              />
            </div>

            {/* Mobile slide navigation */}
            <div className="mt-4 flex items-center justify-between md:hidden">
              <button
                type="button"
                disabled={activeIndex === 0}
                onClick={() => setActiveIndex((i) => Math.max(0, i - 1))}
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-medium disabled:opacity-40"
              >
                Önceki
              </button>
              <span className="font-mono text-xs tabular-nums text-slate-500">
                {activeIndex + 1} / {deck.slides.length}
              </span>
              <button
                type="button"
                disabled={activeIndex === deck.slides.length - 1}
                onClick={() => setActiveIndex((i) => Math.min(deck.slides.length - 1, i + 1))}
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-medium disabled:opacity-40"
              >
                Sonraki
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

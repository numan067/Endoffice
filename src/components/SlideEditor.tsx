import React, { useEffect, useImperativeHandle, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ChevronLeft,
  Copy,
  Download,
  Play,
  Plus,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import { OfficeFile, SlideDeckData, SlideItem, SlideLayout, SlideTheme } from '../types';
import { createId } from '../utils/storage';
import { saveFileOverOriginal } from '../utils/saveOverOriginal';
import { useTouchGestures } from '../hooks/useTouchGestures';
import { EditorImperativeHandle } from './PdfViewer';

interface SlideEditorProps {
  file: OfficeFile;
  onChange: (updated: OfficeFile) => void;
  onBack: () => void;
  onNotify: (text: string, tone?: 'neutral' | 'success' | 'error') => void;
  onDirtyChange?: (dirty: boolean) => void;
  editorRef?: React.Ref<EditorImperativeHandle>;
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

export const SlideEditor: React.FC<SlideEditorProps> = ({
  file,
  onChange,
  onBack,
  onNotify,
  onDirtyChange,
  editorRef,
}) => {
  const defaultDeck: SlideDeckData = file.slide ?? {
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
  };

  const [title, setTitle] = useState(file.title);
  const [deck, setDeck] = useState<SlideDeckData>(defaultDeck);
  const [activeIndex, setActiveIndex] = useState(0);
  const [presenting, setPresenting] = useState(false);
  const [presentZoom, setPresentZoom] = useState(1.0);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const stageScrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setTitle(file.title);
    if (file.slide) {
      setDeck(file.slide);
      setActiveIndex(0);
    }
    setPresenting(false);
    setPresentZoom(1.0);
    setDirty(false);
  }, [file.id]);

  useEffect(() => {
    onDirtyChange?.(dirty);
  }, [dirty, onDirtyChange]);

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

  const { gestureHandlers: editSwipeHandlers, gestureState: editGesture, bindElement: editBind } =
    useTouchGestures({
      scale: 1,
      disableZoom: true,
      onSwipeLeft: () => setActiveIndex((i) => Math.min(deck.slides.length - 1, i + 1)),
      onSwipeRight: () => setActiveIndex((i) => Math.max(0, i - 1)),
    });

  const {
    gestureHandlers: presentGestures,
    gestureState: presentState,
    bindElement: presentBind,
  } = useTouchGestures({
    scale: presentZoom,
    minScale: 0.8,
    maxScale: 3.0,
    scrollContainerRef: stageScrollRef,
    onSwipeLeft: () => setActiveIndex((i) => Math.min(deck.slides.length - 1, i + 1)),
    onSwipeRight: () => setActiveIndex((i) => Math.max(0, i - 1)),
    onScaleChange: (next) => setPresentZoom(next),
  });

  const updateDeckDraft = (nextDeck: SlideDeckData, nextTitle = title) => {
    setDeck(nextDeck);
    setTitle(nextTitle);
    setDirty(true);
  };

  const handleSave = async (forceExportDownload = false): Promise<boolean> => {
    setSaving(true);
    try {
      const updatedFile: OfficeFile = {
        ...file,
        title: title.trim() || 'Adsız Sunum',
        updatedAt: new Date().toISOString(),
        slide: deck,
      };
      onChange(updatedFile);
      const res = await saveFileOverOriginal(updatedFile, { forceExportDownload });
      setDirty(false);
      onNotify(res.message, 'success');
      return true;
    } catch {
      onNotify('Sunum kaydedilirken hata oluştu.', 'error');
      return false;
    } finally {
      setSaving(false);
    }
  };

  const handleDiscard = () => {
    setTitle(file.title);
    if (file.slide) setDeck(file.slide);
    setDirty(false);
  };

  useImperativeHandle(editorRef, () => ({
    save: () => handleSave(false),
    discard: handleDiscard,
    isDirty: () => dirty,
  }));

  const updateActiveSlide = (patch: Partial<SlideItem>) => {
    const nextSlides = deck.slides.map((s, idx) =>
      idx === activeIndex ? { ...s, ...patch } : s,
    );
    updateDeckDraft({ ...deck, slides: nextSlides });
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
    updateDeckDraft({ ...deck, slides: nextSlides });
    setActiveIndex(activeIndex + 1);
  };

  const duplicateSlide = () => {
    const copy: SlideItem = { ...activeSlide, id: createId('s') };
    const nextSlides = [
      ...deck.slides.slice(0, activeIndex + 1),
      copy,
      ...deck.slides.slice(activeIndex + 1),
    ];
    updateDeckDraft({ ...deck, slides: nextSlides });
    setActiveIndex(activeIndex + 1);
  };

  const deleteSlide = () => {
    if (deck.slides.length <= 1) return;
    const nextSlides = deck.slides.filter((_, idx) => idx !== activeIndex);
    updateDeckDraft({ ...deck, slides: nextSlides });
    setActiveIndex(Math.max(0, activeIndex - 1));
  };

  const moveSlide = (dir: -1 | 1) => {
    const target = activeIndex + dir;
    if (target < 0 || target >= deck.slides.length) return;
    const nextSlides = [...deck.slides];
    const [moved] = nextSlides.splice(activeIndex, 1);
    nextSlides.splice(target, 0, moved);
    updateDeckDraft({ ...deck, slides: nextSlides });
    setActiveIndex(target);
  };

  const renderSlidePreview = (slide: SlideItem, interactive: boolean) => {
    if (slide.layout === 'title') {
      return (
        <div className="flex h-full flex-col items-center justify-center p-6 sm:p-10 text-center">
          {interactive ? (
            <>
              <input
                type="text"
                value={slide.title}
                onChange={(e) => updateActiveSlide({ title: e.target.value })}
                className={`w-full bg-transparent text-center font-display text-2xl sm:text-5xl font-bold tracking-tight focus:outline-none ${themeStyle.title}`}
                placeholder="Sunum Başlığı"
              />
              <input
                type="text"
                value={slide.subtitle}
                onChange={(e) => updateActiveSlide({ subtitle: e.target.value })}
                className={`mt-3 w-full max-w-2xl bg-transparent text-center text-base sm:text-xl focus:outline-none ${themeStyle.body}`}
                placeholder="Alt başlık ekleyin"
              />
            </>
          ) : (
            <>
              <h2 className={`font-display text-3xl sm:text-6xl font-bold tracking-tight text-balance ${themeStyle.title}`}>
                {slide.title}
              </h2>
              {slide.subtitle && (
                <p className={`mt-4 max-w-2xl text-lg sm:text-2xl ${themeStyle.body}`}>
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
        <div className="flex h-full flex-col items-center justify-center px-6 sm:px-12 py-6 sm:py-10 text-center">
          {interactive ? (
            <>
              <textarea
                value={slide.title}
                onChange={(e) => updateActiveSlide({ title: e.target.value })}
                rows={2}
                className={`w-full max-w-3xl resize-none bg-transparent text-center font-display text-xl sm:text-4xl font-semibold leading-snug focus:outline-none ${themeStyle.title}`}
                placeholder="Vurgulanacak cümle"
              />
              <input
                type="text"
                value={slide.subtitle}
                onChange={(e) => updateActiveSlide({ subtitle: e.target.value })}
                className={`mt-3 w-full max-w-xl bg-transparent text-center text-xs sm:text-sm font-medium focus:outline-none ${themeStyle.accent}`}
                placeholder="Kaynak veya bölüm adı"
              />
              <textarea
                value={slide.body}
                onChange={(e) => updateActiveSlide({ body: e.target.value })}
                rows={2}
                className={`mt-3 w-full max-w-2xl resize-none bg-transparent text-center text-sm sm:text-base leading-relaxed focus:outline-none ${themeStyle.body}`}
                placeholder="Kısa açıklama"
              />
            </>
          ) : (
            <>
              <blockquote className={`max-w-3xl font-display text-2xl sm:text-5xl font-semibold leading-snug text-balance ${themeStyle.title}`}>
                “{slide.title}”
              </blockquote>
              {slide.subtitle && (
                <p className={`mt-4 text-sm sm:text-base font-medium ${themeStyle.accent}`}>
                  {slide.subtitle}
                </p>
              )}
              {slide.body && (
                <p className={`mt-4 max-w-2xl text-base sm:text-lg leading-relaxed ${themeStyle.body}`}>
                  {slide.body}
                </p>
              )}
            </>
          )}
        </div>
      );
    }

    if (slide.layout === 'two-column') {
      return (
        <div className="flex h-full flex-col p-5 sm:p-12">
          {interactive ? (
            <>
              <input
                type="text"
                value={slide.title}
                onChange={(e) => updateActiveSlide({ title: e.target.value })}
                className={`w-full bg-transparent font-display text-xl sm:text-3xl font-bold tracking-tight focus:outline-none ${themeStyle.title}`}
                placeholder="Slayt Başlığı"
              />
              <input
                type="text"
                value={slide.subtitle}
                onChange={(e) => updateActiveSlide({ subtitle: e.target.value })}
                className={`mt-1 w-full bg-transparent text-xs sm:text-base focus:outline-none ${themeStyle.accent}`}
                placeholder="Alt başlık"
              />
              <div className="mt-4 grid flex-1 grid-cols-1 gap-4 sm:grid-cols-2">
                <textarea
                  value={slide.body}
                  onChange={(e) => updateActiveSlide({ body: e.target.value })}
                  className={`h-full w-full resize-none bg-transparent text-xs sm:text-base leading-relaxed focus:outline-none ${themeStyle.body}`}
                  placeholder="Sol sütun metni..."
                />
                <textarea
                  value={slide.secondaryBody}
                  onChange={(e) => updateActiveSlide({ secondaryBody: e.target.value })}
                  className={`h-full w-full resize-none bg-transparent text-xs sm:text-base leading-relaxed focus:outline-none ${themeStyle.body}`}
                  placeholder="Sağ sütun metni..."
                />
              </div>
            </>
          ) : (
            <>
              <h2 className={`font-display text-2xl sm:text-4xl font-bold tracking-tight ${themeStyle.title}`}>
                {slide.title}
              </h2>
              {slide.subtitle && (
                <p className={`mt-1 text-base sm:text-lg ${themeStyle.accent}`}>{slide.subtitle}</p>
              )}
              <div className="mt-6 grid flex-1 grid-cols-2 gap-6 sm:gap-10">
                <p className={`whitespace-pre-line text-sm sm:text-xl leading-relaxed ${themeStyle.body}`}>
                  {slide.body}
                </p>
                <p className={`whitespace-pre-line text-sm sm:text-xl leading-relaxed ${themeStyle.body}`}>
                  {slide.secondaryBody}
                </p>
              </div>
            </>
          )}
        </div>
      );
    }

    return (
      <div className="flex h-full flex-col p-5 sm:p-12">
        {interactive ? (
          <>
            <input
              type="text"
              value={slide.title}
              onChange={(e) => updateActiveSlide({ title: e.target.value })}
              className={`w-full bg-transparent font-display text-xl sm:text-3xl font-bold tracking-tight focus:outline-none ${themeStyle.title}`}
              placeholder="Slayt Başlığı"
            />
            <input
              type="text"
              value={slide.subtitle}
              onChange={(e) => updateActiveSlide({ subtitle: e.target.value })}
              className={`mt-1 w-full bg-transparent text-xs sm:text-base focus:outline-none ${themeStyle.accent}`}
              placeholder="Alt başlık"
            />
            <textarea
              value={slide.body}
              onChange={(e) => updateActiveSlide({ body: e.target.value })}
              className={`mt-3 flex-1 w-full resize-none bg-transparent text-sm sm:text-lg leading-relaxed focus:outline-none ${themeStyle.body}`}
              placeholder="Slayt içeriğini buraya yazın..."
            />
          </>
        ) : (
          <>
            <h2 className={`font-display text-2xl sm:text-5xl font-bold tracking-tight ${themeStyle.title}`}>
              {slide.title}
            </h2>
            {slide.subtitle && (
              <p className={`mt-2 text-base sm:text-xl ${themeStyle.accent}`}>{slide.subtitle}</p>
            )}
            <p className={`mt-5 whitespace-pre-line text-base sm:text-2xl leading-relaxed ${themeStyle.body}`}>
              {slide.body}
            </p>
          </>
        )}
      </div>
    );
  };

  if (presenting) {
    return (
      <div className={`fixed inset-0 z-50 flex flex-col pt-safe pb-safe ${themeStyle.bg}`}>
        <div
          ref={(node) => {
            stageScrollRef.current = node;
            presentBind.current = node;
          }}
          {...presentGestures}
          className="flex-1 overflow-auto flex items-center justify-center p-2"
        >
          <div
            style={{
              transform: `translate3d(${presentState.dragOffsetX}px, 0, 0) scale(${
                presentZoom * presentState.livePinchMultiplier
              })`,
              transition:
                presentState.isPinching || presentState.dragOffsetX !== 0
                  ? 'none'
                  : 'transform 180ms ease-out',
            }}
            className="w-full h-full flex items-center justify-center"
          >
            {renderSlidePreview(activeSlide, false)}
          </div>
        </div>
        <div className="flex items-center justify-between px-5 py-3 bg-black/35 backdrop-blur-xs text-white">
          <span className="font-mono text-xs tabular-nums">
            {activeIndex + 1} / {deck.slides.length}
            {presentZoom > 1.05 ? ` · %${Math.round(presentZoom * 100)}` : ''}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={activeIndex === 0}
              onClick={() => setActiveIndex((i) => Math.max(0, i - 1))}
              className="hidden sm:inline-flex h-9 w-9 items-center justify-center rounded-lg bg-white/10 hover:bg-white/20 disabled:opacity-40 cursor-pointer"
              aria-label="Önceki slayt"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              disabled={activeIndex === deck.slides.length - 1}
              onClick={() => setActiveIndex((i) => Math.min(deck.slides.length - 1, i + 1))}
              className="hidden sm:inline-flex h-9 w-9 items-center justify-center rounded-lg bg-white/10 hover:bg-white/20 disabled:opacity-40 cursor-pointer"
              aria-label="Sonraki slayt"
            >
              <ArrowRight className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                setPresentZoom(1.0);
                setPresenting(false);
              }}
              className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3.5 py-2 text-xs font-medium hover:bg-white/25 cursor-pointer"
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
    <div className="flex h-[100dvh] flex-col bg-slate-100/80 dark:bg-[#141518] pt-safe pb-safe">
      {/* Top Bar */}
      <div className="flex items-center justify-between gap-2 border-b border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#1a1c20] px-3 sm:px-4 py-2">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex h-9 w-9 sm:w-auto items-center justify-center gap-1 rounded-full sm:rounded-lg sm:px-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10 whitespace-nowrap shrink-0 cursor-pointer"
            aria-label="Geri"
          >
            <ChevronLeft className="h-5 w-5 sm:h-4 sm:w-4" />
            <span className="hidden sm:inline">Geri</span>
          </button>
          <div className="min-w-0 flex-1">
            <input
              type="text"
              value={title}
              onChange={(e) => updateDeckDraft(deck, e.target.value)}
              aria-label="Sunum başlığı"
              className="w-full rounded-md px-1.5 py-0.5 font-display text-sm font-semibold text-slate-900 dark:text-white bg-transparent hover:bg-slate-100 dark:hover:bg-white/5 focus:outline-none truncate"
            />
            {dirty && (
              <p className="px-1.5 text-[10px] font-medium text-amber-600 dark:text-amber-400">
                Kaydedilmemiş değişiklik
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSave(false)}
            className={`inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold text-white whitespace-nowrap cursor-pointer disabled:opacity-50 ${
              dirty ? 'bg-[#2563eb] hover:bg-[#1d4ed8]' : 'bg-emerald-600 hover:bg-emerald-700'
            }`}
          >
            <Save className="h-3.5 w-3.5" />
            <span>{saving ? 'Kaydediliyor' : 'Kaydet'}</span>
          </button>
          <button
            type="button"
            onClick={() => void handleSave(true)}
            className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
            aria-label="PPTX İndir"
            title="PPTX Dışa Aktar"
          >
            <Download className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setPresenting(true)}
            className="inline-flex h-9 items-center gap-1 rounded-full bg-amber-600 px-3 text-xs font-semibold text-white hover:bg-amber-700 whitespace-nowrap cursor-pointer"
          >
            <Play className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Sun</span>
          </button>
        </div>
      </div>

      {/* Editor Toolbar */}
      <div className="flex items-center justify-between gap-2 overflow-x-auto border-b border-slate-200 dark:border-white/[0.06] bg-slate-50 dark:bg-[#16181c] px-3 py-1.5">
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={addSlide}
            className="inline-flex h-8 items-center gap-1 rounded-full border border-slate-200 dark:border-white/10 bg-white dark:bg-[#1e2024] px-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Slayt</span>
          </button>
          <select
            aria-label="Slayt düzeni"
            value={activeSlide.layout}
            onChange={(e) => updateActiveSlide({ layout: e.target.value as SlideLayout })}
            className="h-8 rounded-full border border-slate-200 dark:border-white/10 bg-white dark:bg-[#1e2024] px-2.5 text-xs text-slate-700 dark:text-slate-200 focus:outline-none cursor-pointer"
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
                  onClick={() => updateDeckDraft({ ...deck, theme: themeKey })}
                  className={`h-5 w-5 rounded-full border transition-transform cursor-pointer ${t.swatch} ${
                    active
                      ? 'ring-2 ring-amber-500 ring-offset-1 dark:ring-offset-[#16181c] scale-105 border-white'
                      : 'border-slate-300 dark:border-slate-600'
                  }`}
                  aria-label={`Tema: ${t.label}`}
                />
              );
            })}
          </div>
        </div>

        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            title="Yukarı taşı"
            disabled={activeIndex === 0}
            onClick={() => moveSlide(-1)}
            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-600 dark:text-slate-300 hover:bg-slate-200/80 dark:hover:bg-white/10 disabled:opacity-40 cursor-pointer"
          >
            <ArrowUp className="h-4 w-4" />
          </button>
          <button
            type="button"
            title="Aşağı taşı"
            disabled={activeIndex === deck.slides.length - 1}
            onClick={() => moveSlide(1)}
            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-600 dark:text-slate-300 hover:bg-slate-200/80 dark:hover:bg-white/10 disabled:opacity-40 cursor-pointer"
          >
            <ArrowDown className="h-4 w-4" />
          </button>
          <button
            type="button"
            title="Slaytı çoğalt"
            onClick={duplicateSlide}
            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-600 dark:text-slate-300 hover:bg-slate-200/80 dark:hover:bg-white/10 cursor-pointer"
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
        <aside className="hidden md:flex w-60 shrink-0 flex-col gap-3 overflow-y-auto border-r border-slate-200 dark:border-white/[0.06] bg-white dark:bg-[#1a1c20] p-4">
          {deck.slides.map((s, idx) => {
            const active = idx === activeIndex;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => setActiveIndex(idx)}
                className={`flex items-start gap-2 rounded-lg p-1.5 text-left transition-colors cursor-pointer ${
                  active ? 'bg-amber-50 dark:bg-amber-950/30' : 'hover:bg-slate-100 dark:hover:bg-white/5'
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

        {/* Swipeable Stage + Notes */}
        <div
          ref={editBind}
          {...editSwipeHandlers}
          className="flex flex-1 flex-col overflow-y-auto p-4 sm:p-10"
        >
          <div className="mx-auto w-full max-w-4xl">
            <div
              style={{
                transform: `translate3d(${editGesture.dragOffsetX}px, 0, 0)`,
                transition: editGesture.dragOffsetX !== 0 ? 'none' : 'transform 180ms ease-out',
              }}
              className={`aspect-video w-full overflow-hidden rounded-xl border border-slate-200 dark:border-white/10 shadow-sm ${themeStyle.bg}`}
            >
              {renderSlidePreview(activeSlide, true)}
            </div>

            <p className="mt-2 text-center font-mono text-[11px] text-slate-500 dark:text-slate-400 md:hidden">
              Slayt {activeIndex + 1} / {deck.slides.length} · Sağa/sola kaydırın
            </p>

            <div className="mt-4 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#1e2024] p-4">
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
          </div>
        </div>
      </div>
    </div>
  );
};

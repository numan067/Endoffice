import { useEffect, useRef, useState } from 'react';

interface TouchGesturesOptions {
  /** Current zoom scale (1 = fit width / default) */
  scale: number;
  /** Minimum allowed zoom scale */
  minScale?: number;
  /** Maximum allowed zoom scale */
  maxScale?: number;
  /** Disable swipe navigation (e.g. while typing inside an input or drawing) */
  disableSwipe?: boolean;
  /** Disable pinch zoom */
  disableZoom?: boolean;
  /** Called on swipe left (typically next page / next slide) */
  onSwipeLeft?: () => void;
  /** Called on swipe right (typically previous page / previous slide) */
  onSwipeRight?: () => void;
  /** Called when zoom is committed after pinch ends or double-tap */
  onScaleChange?: (nextScale: number) => void;
  /** Optional scroll container ref used to avoid flipping pages while panning a zoomed view */
  scrollContainerRef?: React.RefObject<HTMLElement | null>;
}

interface GestureVisualState {
  /** Live CSS horizontal drag offset in px during 1-finger swipe */
  dragOffsetX: number;
  /** Live CSS scale multiplier during active 2-finger pinch (1 when idle) */
  livePinchMultiplier: number;
  /** True while user is actively pinching */
  isPinching: boolean;
}

function getTouchDistance(a: React.Touch, b: React.Touch): number {
  return Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
}

/**
 * Provides WPS-style touch gestures:
 * - 1-finger horizontal swipe to flip pages/slides (with live drag feedback)
 * - 2-finger pinch-to-zoom (60fps CSS transform preview, crisp commit on release)
 * - Double-tap zoom toggle (1x <-> 2x)
 */
export function useTouchGestures({
  scale,
  minScale = 0.5,
  maxScale = 3.5,
  disableSwipe = false,
  disableZoom = false,
  onSwipeLeft,
  onSwipeRight,
  onScaleChange,
  scrollContainerRef,
}: TouchGesturesOptions): {
  gestureHandlers: {
    onTouchStart: (e: React.TouchEvent) => void;
    onTouchMove: (e: React.TouchEvent) => void;
    onTouchEnd: (e: React.TouchEvent) => void;
    onTouchCancel: () => void;
  };
  gestureState: GestureVisualState;
  bindElement: React.RefObject<HTMLDivElement | null>;
} {
  const bindElement = useRef<HTMLDivElement | null>(null);
  const [gestureState, setGestureState] = useState<GestureVisualState>({
    dragOffsetX: 0,
    livePinchMultiplier: 1,
    isPinching: false,
  });

  const startXRef = useRef(0);
  const startYRef = useRef(0);
  const startTimeRef = useRef(0);
  const pinchStartDistRef = useRef(0);
  const pinchStartScaleRef = useRef(scale);
  const activeModeRef = useRef<'none' | 'swipe' | 'pinch'>('none');
  const lastTapTimeRef = useRef(0);
  const dragXRef = useRef(0);
  const livePinchRef = useRef(1);
  const latestScaleRef = useRef(scale);
  const disableZoomRef = useRef(disableZoom);
  const minScaleRef = useRef(minScale);
  const maxScaleRef = useRef(maxScale);

  latestScaleRef.current = scale;
  disableZoomRef.current = disableZoom;
  minScaleRef.current = minScale;
  maxScaleRef.current = maxScale;

  // Non-passive listener so 2-finger pinch never triggers browser/WebView conflict zoom
  useEffect(() => {
    const el = bindElement.current;
    if (!el) return;
    const handleTouchMoveNative = (e: TouchEvent) => {
      if (!disableZoomRef.current && e.touches.length === 2) {
        e.preventDefault();
      }
    };
    el.addEventListener('touchmove', handleTouchMoveNative, { passive: false });
    return () => {
      el.removeEventListener('touchmove', handleTouchMoveNative);
    };
  }, []);

  const canSwipeHorizontally = (dx: number): boolean => {
    if (disableSwipe) return false;
    const container = scrollContainerRef?.current;
    if (!container) return true;
    const maxScrollLeft = container.scrollWidth - container.clientWidth;
    if (maxScrollLeft <= 8) return true;
    // If zoomed and horizontally scrollable, only flip page when already at that edge
    if (dx < 0) {
      return container.scrollLeft >= maxScrollLeft - 4;
    }
    return container.scrollLeft <= 4;
  };

  const isInteractiveTarget = (target: EventTarget | null): boolean => {
    if (!(target instanceof HTMLElement)) return false;
    const tag = target.tagName.toLowerCase();
    return (
      tag === 'input' ||
      tag === 'textarea' ||
      tag === 'select' ||
      tag === 'button' ||
      target.isContentEditable ||
      Boolean(target.closest('button, input, textarea, select, [contenteditable="true"]'))
    );
  };

  const onTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length === 2 && !disableZoom) {
      activeModeRef.current = 'pinch';
      pinchStartDistRef.current = getTouchDistance(e.touches[0], e.touches[1]);
      pinchStartScaleRef.current = latestScaleRef.current;
      dragXRef.current = 0;
      setGestureState({ dragOffsetX: 0, livePinchMultiplier: 1, isPinching: true });
      return;
    }

    if (e.touches.length === 1) {
      if (isInteractiveTarget(e.target)) {
        activeModeRef.current = 'none';
        return;
      }
      startXRef.current = e.touches[0].clientX;
      startYRef.current = e.touches[0].clientY;
      startTimeRef.current = Date.now();
      dragXRef.current = 0;
      activeModeRef.current = 'none';
    }
  };

  const onTouchMove = (e: React.TouchEvent) => {
    if (activeModeRef.current === 'pinch' && e.touches.length === 2 && !disableZoom) {
      const dist = getTouchDistance(e.touches[0], e.touches[1]);
      if (pinchStartDistRef.current > 0) {
        const rawMultiplier = dist / pinchStartDistRef.current;
        const clampedTarget = Math.max(
          minScaleRef.current,
          Math.min(maxScaleRef.current, pinchStartScaleRef.current * rawMultiplier),
        );
        const visualMultiplier = clampedTarget / Math.max(0.1, pinchStartScaleRef.current);
        livePinchRef.current = visualMultiplier;
        setGestureState({
          dragOffsetX: 0,
          livePinchMultiplier: visualMultiplier,
          isPinching: true,
        });
      }
      return;
    }

    if (e.touches.length === 1 && !disableSwipe) {
      const dx = e.touches[0].clientX - startXRef.current;
      const dy = e.touches[0].clientY - startYRef.current;
      if (activeModeRef.current === 'none') {
        if (Math.abs(dx) > 14 && Math.abs(dx) > Math.abs(dy) * 1.25 && canSwipeHorizontally(dx)) {
          activeModeRef.current = 'swipe';
        }
      }
      if (activeModeRef.current === 'swipe') {
        dragXRef.current = Math.max(-140, Math.min(140, dx * 0.55));
        setGestureState({
          dragOffsetX: dragXRef.current,
          livePinchMultiplier: 1,
          isPinching: false,
        });
      }
    }
  };

  const onTouchEnd = (e: React.TouchEvent) => {
    if (activeModeRef.current === 'pinch') {
      const committed = Number(
        Math.max(
          minScaleRef.current,
          Math.min(maxScaleRef.current, pinchStartScaleRef.current * livePinchRef.current),
        ).toFixed(2),
      );
      activeModeRef.current = 'none';
      pinchStartDistRef.current = 0;
      livePinchRef.current = 1;
      setGestureState({ dragOffsetX: 0, livePinchMultiplier: 1, isPinching: false });
      if (onScaleChange && Math.abs(committed - latestScaleRef.current) >= 0.03) {
        onScaleChange(committed);
      }
      return;
    }

    if (activeModeRef.current === 'swipe') {
      const finalDx = (e.changedTouches[0]?.clientX ?? startXRef.current) - startXRef.current;
      const elapsed = Date.now() - startTimeRef.current;
      const isFastFlick = Math.abs(finalDx) > 38 && elapsed < 260;
      const isFullDrag = Math.abs(finalDx) > 65;

      activeModeRef.current = 'none';
      dragXRef.current = 0;
      setGestureState({ dragOffsetX: 0, livePinchMultiplier: 1, isPinching: false });

      if (isFastFlick || isFullDrag) {
        if (finalDx < 0) onSwipeLeft?.();
        else onSwipeRight?.();
      }
      return;
    }

    // Double-tap to zoom toggle (when not interacting with inputs/buttons)
    if (!disableZoom && onScaleChange && e.changedTouches.length === 1 && !isInteractiveTarget(e.target)) {
      const moved = Math.hypot(
        e.changedTouches[0].clientX - startXRef.current,
        e.changedTouches[0].clientY - startYRef.current,
      );
      if (moved < 14) {
        const now = Date.now();
        if (now - lastTapTimeRef.current < 280) {
          lastTapTimeRef.current = 0;
          const next = latestScaleRef.current > 1.35 ? 1.0 : Math.min(maxScaleRef.current, 2.0);
          onScaleChange(next);
        } else {
          lastTapTimeRef.current = now;
        }
      }
    }
  };

  const onTouchCancel = () => {
    activeModeRef.current = 'none';
    dragXRef.current = 0;
    livePinchRef.current = 1;
    pinchStartDistRef.current = 0;
    setGestureState({ dragOffsetX: 0, livePinchMultiplier: 1, isPinching: false });
  };

  return {
    gestureHandlers: { onTouchStart, onTouchMove, onTouchEnd, onTouchCancel },
    gestureState,
    bindElement,
  };
}

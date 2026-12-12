"use client";

import { useCallback, useEffect, useRef, useState } from "react";

// Thin custom scrollbar for any scrollable element.
// Browsers draw native scrollbars their own way (overlay bars widen and show
// arrows on press), so the element hides its native bar with `scrollbar-none`
// and we draw a thumb next to it instead.
//
// Usage:
//   const [attachScrollbar, scrollbar] = useScrollbar<HTMLDivElement>()
//   <div ref={attachScrollbar} className="overflow-y-auto scrollbar-none">…</div>
//   {scrollbar}
//
// The thumb is a sibling of the element, so the element's parent must be
// positioned (e.g. `relative`).

type Thumb = { top: number; left: number; width: number; height: number };

type Metrics = { vertical: Thumb | null; horizontal: Thumb | null };

const SIZE = 4; // thumb thickness in px
const GAP = 2; // space between the thumb and the element's edge
const MIN_LENGTH = 24;

function measure(el: HTMLElement): Metrics {
  const top = el.offsetTop + el.clientTop;
  const left = el.offsetLeft + el.clientLeft;
  let vertical: Thumb | null = null;
  let horizontal: Thumb | null = null;

  if (el.scrollHeight > el.clientHeight + 1) {
    const track = el.clientHeight - GAP * 2;
    const length = Math.max(
      MIN_LENGTH,
      (track * el.clientHeight) / el.scrollHeight,
    );
    const progress = el.scrollTop / (el.scrollHeight - el.clientHeight);
    vertical = {
      top: top + GAP + progress * (track - length),
      left: left + el.clientWidth - SIZE - GAP,
      width: SIZE,
      height: length,
    };
  }

  if (el.scrollWidth > el.clientWidth + 1) {
    const track = el.clientWidth - GAP * 2;
    const length = Math.max(
      MIN_LENGTH,
      (track * el.clientWidth) / el.scrollWidth,
    );
    const progress = el.scrollLeft / (el.scrollWidth - el.clientWidth);
    horizontal = {
      top: top + el.clientHeight - SIZE - GAP,
      left: left + GAP + progress * (track - length),
      width: length,
      height: SIZE,
    };
  }

  return { vertical, horizontal };
}

const EMPTY_METRICS: Metrics = { vertical: null, horizontal: null };

function sameThumb(a: Thumb | null, b: Thumb | null) {
  if (a === b) return true;
  if (!a || !b) return false;
  return (
    a.top === b.top &&
    a.left === b.left &&
    a.width === b.width &&
    a.height === b.height
  );
}

function sameMetrics(a: Metrics, b: Metrics) {
  return (
    sameThumb(a.vertical, b.vertical) && sameThumb(a.horizontal, b.horizontal)
  );
}

export function useScrollbar<T extends HTMLElement>() {
  const [el, setEl] = useState<T | null>(null);
  // Same element; handlers scroll it through the ref
  const elementRef = useRef<T | null>(null);
  const [metrics, setMetrics] = useState<Metrics>(EMPTY_METRICS);
  const drag = useRef<{
    axis: "x" | "y";
    start: number;
    scroll: number;
  } | null>(null);

  useEffect(() => {
    if (!el) return;
    let rafId: number | null = null;

    // Defer to rAF so native input listeners never trigger a sync React re-render
    // before React's delegated onChange updates controlled input state
    const scheduleUpdate = () => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = null;
        const next = measure(el);
        setMetrics((prev) => (sameMetrics(prev, next) ? prev : next));
      });
    };

    // Size changes of the element or its content (fires once on start too)
    const resize = new ResizeObserver(scheduleUpdate);
    const observeChildren = () => {
      resize.disconnect();
      resize.observe(el);
      for (const child of el.children) resize.observe(child);
    };
    observeChildren();

    // Content added or removed
    const mutation = new MutationObserver(() => {
      observeChildren();
      scheduleUpdate();
    });
    mutation.observe(el, {
      childList: true,
      subtree: true,
      characterData: true,
    });

    el.addEventListener("scroll", scheduleUpdate, { passive: true });
    el.addEventListener("input", scheduleUpdate, { passive: true });
    window.addEventListener("resize", scheduleUpdate);
    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      resize.disconnect();
      mutation.disconnect();
      el.removeEventListener("scroll", scheduleUpdate);
      el.removeEventListener("input", scheduleUpdate);
      window.removeEventListener("resize", scheduleUpdate);
    };
  }, [el]);

  // Dragging a thumb scrolls the element by the matching amount
  const onPointerDown =
    (axis: "x" | "y") => (event: React.PointerEvent<HTMLSpanElement>) => {
      const el = elementRef.current;
      if (!el) return;
      event.preventDefault();
      event.currentTarget.setPointerCapture(event.pointerId);
      drag.current = {
        axis,
        start: axis === "y" ? event.clientY : event.clientX,
        scroll: axis === "y" ? el.scrollTop : el.scrollLeft,
      };
    };

  const onPointerMove = (event: React.PointerEvent<HTMLSpanElement>) => {
    const el = elementRef.current;
    const current = drag.current;
    if (!el || !current) return;
    if (current.axis === "y" && metrics.vertical) {
      const track = el.clientHeight - GAP * 2 - metrics.vertical.height;
      const ratio = (el.scrollHeight - el.clientHeight) / Math.max(track, 1);
      el.scrollTop = current.scroll + (event.clientY - current.start) * ratio;
    }
    if (current.axis === "x" && metrics.horizontal) {
      const track = el.clientWidth - GAP * 2 - metrics.horizontal.width;
      const ratio = (el.scrollWidth - el.clientWidth) / Math.max(track, 1);
      el.scrollLeft = current.scroll + (event.clientX - current.start) * ratio;
    }
  };

  const onPointerUp = () => {
    drag.current = null;
  };

  const thumb = (axis: "x" | "y", position: Thumb) => (
    <span
      key={axis}
      aria-hidden
      onPointerDown={onPointerDown(axis)}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      className="absolute z-20 touch-none rounded-full bg-ring/60 transition-colors hover:bg-ring"
      style={position}
    />
  );

  const scrollbar = (
    <>
      {metrics.vertical && thumb("y", metrics.vertical)}
      {metrics.horizontal && thumb("x", metrics.horizontal)}
    </>
  );

  const attach = useCallback((node: T | null) => {
    elementRef.current = node;
    setEl(node);
    if (!node) setMetrics(EMPTY_METRICS);
  }, []);

  return [attach, scrollbar] as const;
}

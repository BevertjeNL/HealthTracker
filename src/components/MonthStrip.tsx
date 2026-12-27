"use client";

import { useEffect, useRef, type PointerEvent, type ReactNode } from "react";

/**
 * Months side by side in one horizontal scroller: two fingers on a trackpad or a swipe on touch scroll on
 * continuously, a mouse can drag, the arrows and arrow keys step through.
 */
export function MonthStrip({ start, current, legend, children }: { start: string; current: string; legend: ReactNode; children: ReactNode }) {
  const strip = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; left: number; moved: boolean } | null>(null);
  const initial = useRef(start);
  const heading = useRef({ left: 0, at: 0 });

  const monthLeft = (month: string) => strip.current?.querySelector<HTMLElement>(`[data-month="${month}"]`)?.offsetLeft ?? 0;
  const smooth = (): ScrollBehavior => (window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth");
  const step = (direction: 1 | -1) => {
    const el = strip.current;
    const month = el?.firstElementChild as HTMLElement | null;
    if (!el || !month) return;
    // A second press while still gliding counts from where the first one was heading.
    const from = Date.now() - heading.current.at < 800 ? heading.current.left : el.scrollLeft;
    const left = Math.max(0, Math.min(el.scrollWidth - el.clientWidth, from + direction * (month.offsetWidth + parseFloat(getComputedStyle(el).columnGap || "0"))));
    heading.current = { left, at: Date.now() };
    el.scrollTo({ left, behavior: smooth() });
  };

  // Only on arrival: picking a day later must not move the calendar under your fingers.
  useEffect(() => {
    if (strip.current) strip.current.scrollLeft = monthLeft(initial.current);
    strip.current?.classList.add("is-ready");
  }, []);

  function onPointerDown(event: PointerEvent<HTMLDivElement>) {
    if (event.pointerType !== "mouse" || event.button !== 0 || !strip.current) return;
    drag.current = { x: event.clientX, left: strip.current.scrollLeft, moved: false };
  }
  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    const state = drag.current;
    if (!state || !strip.current) return;
    const dx = event.clientX - state.x;
    if (!state.moved && Math.abs(dx) < 6) return;
    if (!state.moved) {
      state.moved = true;
      strip.current.setPointerCapture(event.pointerId);
      strip.current.classList.add("is-dragging");
    }
    strip.current.scrollLeft = state.left - dx;
  }
  function onPointerEnd() {
    strip.current?.classList.remove("is-dragging");
    // The click that ends a drag must not open a day; it fires before this timeout.
    window.setTimeout(() => { drag.current = null; }, 0);
  }

  return <>
    <div className="k-cal-head">
      {legend}
      <div className="k-cal-actions">
        <button type="button" onClick={() => step(-1)} aria-label="Een maand terug" className="k-nav">‹</button>
        <button type="button" onClick={() => strip.current?.scrollTo({ left: monthLeft(current), behavior: smooth() })} className="k-today">Vandaag</button>
        <button type="button" onClick={() => step(1)} aria-label="Een maand vooruit" className="k-nav">›</button>
      </div>
    </div>
    <div ref={strip} className="k-months" tabIndex={0} role="group" aria-label="Maanden, scroll opzij"
      onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerEnd} onPointerCancel={onPointerEnd} onPointerLeave={onPointerEnd}
      onDragStart={(event) => event.preventDefault()}
      onClickCapture={(event) => { if (drag.current?.moved) { event.preventDefault(); event.stopPropagation(); } }}>
      {children}
    </div>
  </>;
}

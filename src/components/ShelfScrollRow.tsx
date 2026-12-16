import React, { useRef, useState, useEffect, useCallback } from "react";

interface ShelfScrollRowProps {
  children: React.ReactNode;
  className?: string;
  scrollStep?: number;
}

export const ShelfScrollRow: React.FC<ShelfScrollRowProps> = ({
  children,
  className = "",
  scrollStep = 460
}) => {
  const rowRef = useRef<HTMLDivElement>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);
  const [touchOnly, setTouchOnly] = useState(() => matchMedia("(hover: none) and (pointer: coarse)").matches);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    const pointer = matchMedia("(hover: none) and (pointer: coarse)");
    const update = () => setTouchOnly(pointer.matches);
    pointer.addEventListener("change", update);
    return () => pointer.removeEventListener("change", update);
  }, []);

  const updateScrollState = useCallback(() => {
    const el = rowRef.current;
    if (!el || touchOnly) return;
    const left = el.scrollLeft > 10;
    const right = el.scrollLeft < el.scrollWidth - el.clientWidth - 10;
    setCanScrollLeft((prev) => (prev !== left ? left : prev));
    setCanScrollRight((prev) => (prev !== right ? right : prev));
  }, [touchOnly]);

  const throttledUpdate = useCallback(() => {
    if (rafRef.current !== null) return;
    rafRef.current = requestAnimationFrame(() => {
      rafRef.current = null;
      updateScrollState();
    });
  }, [updateScrollState]);

  useEffect(() => {
    const el = rowRef.current;
    if (!el || touchOnly) return;

    updateScrollState();
    const onScroll = () => throttledUpdate();
    el.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);

    const ro = new ResizeObserver(() => throttledUpdate());
    ro.observe(el);

    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      el.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      ro.disconnect();
    };
  }, [throttledUpdate, updateScrollState, touchOnly]);

  useEffect(() => {
    if (!touchOnly) throttledUpdate();
  }, [children, throttledUpdate, touchOnly]);

  const handleScrollLeft = () => {
    rowRef.current?.scrollBy({ left: -scrollStep, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
  };

  const handleScrollRight = () => {
    rowRef.current?.scrollBy({ left: scrollStep, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
  };

  return (
    <div className="shelf-scroll-wrapper">
      {!touchOnly && canScrollLeft && (
        <button
          className="shelf-nav-arrow shelf-nav-left animate-pop-in"
          onClick={handleScrollLeft}
          aria-label="Листать назад"
          title="Назад"
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
            <polyline points="15 18 9 12 15 6" />
          </svg>
        </button>
      )}

      <div className={`shelf-scroll-row ${className}`} ref={rowRef}>
        {children}
      </div>

      {!touchOnly && canScrollRight && (
        <button
          className="shelf-nav-arrow shelf-nav-right animate-pop-in"
          onClick={handleScrollRight}
          aria-label="Листать вперед"
          title="Вперед"
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
            <polyline points="9 18 15 12 9 6" />
          </svg>
        </button>
      )}
    </div>
  );
};

export default ShelfScrollRow;

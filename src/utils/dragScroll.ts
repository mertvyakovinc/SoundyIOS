// Universal smooth LMB drag-to-scroll utility for Soundy
// Enables dragging with left mouse button across all scrollable containers, menus, and views

export function initGlobalDragToScroll(): () => void {
  let isDown = false;
  let activeEl: HTMLElement | null = null;
  let startX = 0;
  let startY = 0;
  let startScrollLeft = 0;
  let startScrollTop = 0;
  let hasDragged = false;
  let lastX = 0;
  let lastY = 0;
  let lastTime = 0;
  let velX = 0;
  let velY = 0;
  let canX = false;
  let canY = false;
  let dragFrame = 0;
  let rafId: number | null = null;

  const findScrollable = (target: HTMLElement | null) => {
    let cur = target;
    while (cur && cur !== document.body && cur !== document.documentElement) {
      if (cur.classList.contains("shelf-scroll-row")) {
        return cur.scrollWidth > cur.clientWidth ? { element: cur, x: true, y: false } : null;
      }
      const canOverflowY = cur.scrollHeight > cur.clientHeight + 4;
      const canOverflowX = cur.scrollWidth > cur.clientWidth + 4;
      if (canOverflowY || canOverflowX) {
        const style = window.getComputedStyle(cur);
        const overflowY = style.overflowY;
        const overflowX = style.overflowX;
        const canScrollY = (overflowY === "auto" || overflowY === "scroll") && canOverflowY;
        const canScrollX = (overflowX === "auto" || overflowX === "scroll") && canOverflowX;
        if (canScrollY || canScrollX) {
          return { element: cur, x: canScrollX, y: canScrollY };
        }
      }
      cur = cur.parentElement;
    }
    return null;
  };

  const onMouseDown = (e: MouseEvent) => {
    // Only primary left mouse button
    if (e.button !== 0) return;
    const target = e.target as HTMLElement;

    // Do not interfere with text inputs, search bar, sliders, or window caption buttons
    if (target.closest("input, textarea, select, .top-caption-btn, .progress-bar-hitbox, .volume-slider-hitbox, .shelf-nav-arrow, a[href]")) {
      return;
    }

    const scrollable = findScrollable(target);
    if (!scrollable) return;

    activeEl = scrollable.element;
    canX = scrollable.x;
    canY = scrollable.y;
    isDown = true;
    hasDragged = false;
    startX = e.clientX;
    startY = e.clientY;
    startScrollLeft = activeEl.scrollLeft;
    startScrollTop = activeEl.scrollTop;
    lastX = e.clientX;
    lastY = e.clientY;
    lastTime = performance.now();
    velX = 0;
    velY = 0;
    if (rafId) cancelAnimationFrame(rafId);
    window.addEventListener("mousemove", onMouseMove, { capture: true, passive: false });
    window.addEventListener("mouseup", onMouseUp, { capture: true });
  };

  const scrollToPointer = () => {
    dragFrame = 0;
    activeEl?.scrollTo({
      left: canX ? startScrollLeft + startX - lastX : startScrollLeft,
      top: canY ? startScrollTop + startY - lastY : startScrollTop,
      behavior: "instant",
    });
  };

  const onMouseMove = (e: MouseEvent) => {
    if (!isDown || !activeEl) return;
    const dx = e.clientX - startX;
    const dy = e.clientY - startY;

    if (!hasDragged && Math.hypot(canX ? dx : 0, canY ? dy : 0) > 6) {
      hasDragged = true;
      document.body.style.userSelect = "none";
      activeEl.style.cursor = "grabbing";
    }

    if (hasDragged) {
      e.preventDefault();
      const now = performance.now();
      const dt = now - lastTime;
      if (dt > 0) {
        velX = (e.clientX - lastX) / dt;
        velY = (e.clientY - lastY) / dt;
      }
      lastX = e.clientX;
      lastY = e.clientY;
      lastTime = now;

      if (!dragFrame) dragFrame = requestAnimationFrame(scrollToPointer);
    }
  };

  const onMouseUp = () => {
    window.removeEventListener("mousemove", onMouseMove, { capture: true });
    window.removeEventListener("mouseup", onMouseUp, { capture: true });
    if (!isDown || !activeEl) return;
    if (dragFrame) {
      cancelAnimationFrame(dragFrame);
      scrollToPointer();
    }
    const el = activeEl;
    isDown = false;
    activeEl = null;
    document.body.style.userSelect = "";
    el.style.cursor = "";

    if (hasDragged) {
      // Block accidental click on child items after dragging
      const captureClick = (e: MouseEvent) => {
        e.stopPropagation();
        e.preventDefault();
        window.removeEventListener("click", captureClick, true);
      };
      window.addEventListener("click", captureClick, true);
      setTimeout(() => {
        window.removeEventListener("click", captureClick, true);
      }, 50);

      // Fluid inertia glide
      let curVx = canX && performance.now() - lastTime < 80 ? Math.max(-3, Math.min(3, velX)) : 0;
      let curVy = canY && performance.now() - lastTime < 80 ? Math.max(-3, Math.min(3, velY)) : 0;
      if (Math.abs(curVx) > 0.1 || Math.abs(curVy) > 0.1) {
        const step = () => {
          curVx *= 0.88;
          curVy *= 0.88;
          el.scrollBy({ left: -curVx * 14, top: -curVy * 14, behavior: "instant" });
          if (Math.abs(curVx) > 0.05 || Math.abs(curVy) > 0.05) {
            rafId = requestAnimationFrame(step);
          }
        };
        rafId = requestAnimationFrame(step);
      }
    }
  };

  const onDragStart = (event: DragEvent) => {
    if (isDown) event.preventDefault();
  };
  window.addEventListener("dragstart", onDragStart, true);
  window.addEventListener("blur", onMouseUp);
  window.addEventListener("mousedown", onMouseDown, { capture: true });

  return () => {
    onMouseUp();
    window.removeEventListener("dragstart", onDragStart, true);
    window.removeEventListener("blur", onMouseUp);
    window.removeEventListener("mousedown", onMouseDown, { capture: true });
    window.removeEventListener("mousemove", onMouseMove, { capture: true });
    window.removeEventListener("mouseup", onMouseUp, { capture: true });
    if (rafId) cancelAnimationFrame(rafId);
  };
}

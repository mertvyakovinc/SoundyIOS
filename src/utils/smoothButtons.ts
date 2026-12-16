const lastWidths = new WeakMap<HTMLButtonElement, number>();
const cleanupTimers = new WeakMap<HTMLButtonElement, number>();

function isMotionDisabled(): boolean {
  if (typeof window === "undefined") return true;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return true;
  return Boolean(document.querySelector(".soundy-window[data-no-motion]"));
}

function shouldSkipButton(btn: HTMLButtonElement): boolean {
  if (!btn.isConnected) return true;
  if (btn.hasAttribute("data-no-width-anim")) return true;
  if (btn.closest(".titlebar, .player-progress-bar, .soundy-progress")) return true;
  const style = getComputedStyle(btn);
  if (style.display === "none" || style.visibility === "hidden") return true;
  return false;
}

function recordButtonWidth(target: EventTarget | null) {
  const btn = target instanceof Element ? target.closest("button") : null;
  if (!btn || shouldSkipButton(btn)) return;
  if (cleanupTimers.has(btn)) return;
  const width = btn.getBoundingClientRect().width;
  if (width > 0) lastWidths.set(btn, width);
}

function animateButtonWidth(btn: HTMLButtonElement) {
  if (isMotionDisabled() || shouldSkipButton(btn)) return;

  const isAnimating = cleanupTimers.has(btn);
  const currentVisualWidth = btn.getBoundingClientRect().width;
  const prevWidth = isAnimating ? currentVisualWidth : lastWidths.get(btn);
  if (!prevWidth || prevWidth <= 0) {
    if (currentVisualWidth > 0) lastWidths.set(btn, currentVisualWidth);
    return;
  }

  // Cancel any in-flight animation cleanly before measuring natural target width
  const existingTimer = cleanupTimers.get(btn);
  if (existingTimer !== undefined) {
    window.clearTimeout(existingTimer);
    cleanupTimers.delete(btn);
  }

  const prevInlineWidth = btn.style.width;
  const prevInlineTransition = btn.style.transition;
  const prevInlineOverflow = btn.style.overflow;
  const prevInlineWhiteSpace = btn.style.whiteSpace;

  btn.style.transition = "none";
  btn.style.width = "";
  const nextWidth = btn.getBoundingClientRect().width;

  if (Math.abs(nextWidth - prevWidth) < 2) {
    btn.style.width = prevInlineWidth;
    btn.style.transition = prevInlineTransition;
    lastWidths.set(btn, nextWidth);
    return;
  }

  btn.style.width = `${prevWidth}px`;
  btn.style.overflow = "hidden";
  btn.style.whiteSpace = "nowrap";
  void btn.offsetWidth;

  const baseTransition = prevInlineTransition && prevInlineTransition !== "none" ? `${prevInlineTransition}, ` : "";
  btn.style.transition = `${baseTransition}width 280ms cubic-bezier(0.22, 1, 0.36, 1)`;
  btn.style.width = `${nextWidth}px`;

  const timer = window.setTimeout(() => {
    cleanupTimers.delete(btn);
    btn.style.width = "";
    btn.style.transition = prevInlineTransition;
    btn.style.overflow = prevInlineOverflow;
    btn.style.whiteSpace = prevInlineWhiteSpace;
    const settled = btn.getBoundingClientRect().width;
    if (settled > 0) lastWidths.set(btn, settled);
  }, 295);

  cleanupTimers.set(btn, timer);
}

export function initSmoothButtonWidths() {
  if (typeof document === "undefined") return;

  window.addEventListener("pointerover", (e) => recordButtonWidth(e.target), { capture: true, passive: true });
  window.addEventListener("pointerdown", (e) => recordButtonWidth(e.target), { capture: true, passive: true });
  window.addEventListener("focusin", (e) => recordButtonWidth(e.target), { capture: true, passive: true });

  const pending = new Set<HTMLButtonElement>();
  let scheduled = false;

  const flush = () => {
    scheduled = false;
    const batch = [...pending];
    pending.clear();
    for (const btn of batch) animateButtonWidth(btn);
  };

  const observer = new MutationObserver((mutations) => {
    for (const mutation of mutations) {
      const targetEl = mutation.target instanceof Element ? mutation.target : mutation.target.parentElement;
      const btn = targetEl?.closest("button");
      if (btn) pending.add(btn);
    }
    if (pending.size > 0 && !scheduled) {
      scheduled = true;
      queueMicrotask(flush);
    }
  });

  const startObserving = () => {
    if (!document.body) return;
    observer.observe(document.body, {
      childList: true,
      characterData: true,
      subtree: true,
    });
  };

  if (document.body) startObserving();
  else window.addEventListener("DOMContentLoaded", startObserving, { once: true });
}

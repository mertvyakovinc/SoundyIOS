interface ActiveMarquee {
  el: HTMLElement;
  clone: HTMLSpanElement | null;
  loopDistance: number;
  rafId: number;
  leaving: boolean;
  startTime: number;
  startScroll: number;
}

const HOVER_GROUP_SELECTOR = [
  ".recent-row",
  ".track-row",
  ".top-player-meta",
  ".mini-player-info",
  ".fs-track-meta",
  ".wave-wheel-now-info",
  ".soundy-search-row",
  ".artist-track-row",
  ".world-chart-row",
  ".playlist-card",
  ".shelf-card",
  ".spotlight-item",
  ".item-card",
  ".soundy-chat-room",
  ".soundy-profile-playlist",
  ".upcoming-item",
  "[data-overflow-fade]",
].join(",");

const CANDIDATE_SELECTOR = "div, span, strong, small, p, a, button, h1, h2, h3, h4";
const CLONE_GAP_PX = 36;
const SCROLL_SPEED_PX_PER_SEC = 34;

const activeMarquees = new Map<HTMLElement, ActiveMarquee>();
let currentHoverGroup: Element | null = null;
let scanTimer: ReturnType<typeof setTimeout> | null = null;
let initialized = false;

function easeOutQuad(t: number): number {
  return 1 - (1 - t) * (1 - t);
}

function updateFadeState(el: HTMLElement) {
  const next = el.scrollLeft <= 1 ? "end" : "both";
  if (el.dataset.overflowFade !== next) {
    el.dataset.overflowFade = next;
  }
}

function removeClone(state: ActiveMarquee) {
  if (state.clone && state.clone.parentNode === state.el) {
    state.clone.remove();
  }
  state.clone = null;
}

function attachClone(el: HTMLElement): { clone: HTMLSpanElement; loopDistance: number } | null {
  const originalWidth = el.scrollWidth;
  if (originalWidth <= el.clientWidth + 2) return null;

  const clone = document.createElement("span");
  clone.setAttribute("data-marquee-clone", "1");
  clone.setAttribute("aria-hidden", "true");
  const isFlex = getComputedStyle(el).display.includes("flex");
  clone.style.cssText = isFlex
    ? `display:inline-flex;align-items:center;flex-shrink:0;padding-left:${CLONE_GAP_PX}px;pointer-events:none;user-select:none;`
    : `display:inline;padding-left:${CLONE_GAP_PX}px;pointer-events:none;user-select:none;`;

  const children = Array.from(el.childNodes);
  for (let i = 0; i < children.length; i++) {
    const node = children[i];
    if (node instanceof Element && node.hasAttribute("data-marquee-clone")) continue;
    clone.appendChild(node.cloneNode(true));
  }
  el.appendChild(clone);

  // Measure actual offset between original start and clone start when possible
  const loopDistance = Math.max(originalWidth + CLONE_GAP_PX, clone.offsetLeft || originalWidth + CLONE_GAP_PX);
  return { clone, loopDistance };
}

function startMarquee(el: HTMLElement) {
  const existing = activeMarquees.get(el);
  if (existing && !existing.leaving) return;
  if (existing) {
    cancelAnimationFrame(existing.rafId);
    removeClone(existing);
    activeMarquees.delete(el);
  }

  if (el.scrollWidth - el.clientWidth <= 2) return;

  const attached = attachClone(el);
  if (!attached) return;

  const state: ActiveMarquee = {
    el,
    clone: attached.clone,
    loopDistance: attached.loopDistance,
    rafId: 0,
    leaving: false,
    startTime: performance.now(),
    startScroll: el.scrollLeft,
  };
  activeMarquees.set(el, state);

  const tick = (now: number) => {
    if (!el.isConnected || state.leaving) return;

    const elapsedSec = (now - state.startTime) / 1000;
    const pos = (state.startScroll + elapsedSec * SCROLL_SPEED_PX_PER_SEC) % state.loopDistance;
    el.scrollLeft = pos;
    updateFadeState(el);
    state.rafId = requestAnimationFrame(tick);
  };

  state.rafId = requestAnimationFrame(tick);
}

function stopMarquee(el: HTMLElement, immediate = false) {
  const state = activeMarquees.get(el);
  if (!state) return;
  cancelAnimationFrame(state.rafId);

  if (immediate || el.scrollLeft <= 1 || !el.isConnected) {
    el.scrollLeft = 0;
    removeClone(state);
    if (el.dataset.overflowFade) el.dataset.overflowFade = "end";
    activeMarquees.delete(el);
    return;
  }

  state.leaving = true;
  state.startTime = performance.now();
  state.startScroll = el.scrollLeft;

  // If already past halfway through the loop, finish gliding forward to loopDistance (which looks like 0)
  const finishForward = state.clone !== null && state.startScroll > state.loopDistance * 0.5;
  const targetScroll = finishForward ? state.loopDistance : 0;
  const RETURN_MS = 260;

  const tickBack = (now: number) => {
    if (!el.isConnected || !state.leaving) return;
    const p = Math.min(1, (now - state.startTime) / RETURN_MS);
    el.scrollLeft = state.startScroll + (targetScroll - state.startScroll) * easeOutQuad(p);
    updateFadeState(el);
    if (p < 1) {
      state.rafId = requestAnimationFrame(tickBack);
    } else {
      el.scrollLeft = 0;
      removeClone(state);
      if (el.dataset.overflowFade) el.dataset.overflowFade = "end";
      activeMarquees.delete(el);
    }
  };

  state.rafId = requestAnimationFrame(tickBack);
}

function scanOverflowElements() {
  const root = document.getElementById("root");
  if (!root) return;

  const candidates = root.querySelectorAll<HTMLElement>(CANDIDATE_SELECTOR);
  for (let i = 0; i < candidates.length; i++) {
    const el = candidates[i];
    if (el.hasAttribute("data-marquee-clone") || activeMarquees.has(el)) continue;

    const cw = el.clientWidth;
    const ch = el.clientHeight;
    if (cw < 24 || ch <= 0 || ch > 62) continue;

    const sw = el.scrollWidth;
    if (sw <= cw + 2) {
      if (el.hasAttribute("data-overflow-fade")) {
        el.removeAttribute("data-overflow-fade");
        if (el.scrollLeft !== 0) el.scrollLeft = 0;
      }
      continue;
    }

    const style = getComputedStyle(el);
    if (
      style.whiteSpace === "nowrap" &&
      (style.overflowX === "hidden" || style.overflowX === "clip")
    ) {
      if (el.dataset.overflowFade !== "end") {
        el.dataset.overflowFade = "end";
      }
    } else if (el.hasAttribute("data-overflow-fade")) {
      el.removeAttribute("data-overflow-fade");
    }
  }
}

function scheduleScan() {
  if (scanTimer) clearTimeout(scanTimer);
  scanTimer = setTimeout(() => {
    scanTimer = null;
    requestAnimationFrame(scanOverflowElements);
  }, 120);
}

function clearHoverGroup() {
  if (!currentHoverGroup) return;
  for (const [el] of activeMarquees) {
    if (currentHoverGroup.contains(el)) {
      stopMarquee(el);
    }
  }
  currentHoverGroup = null;
}

export function initOverflowMarquee() {
  if (initialized || typeof window === "undefined") return;
  initialized = true;

  const observer = new MutationObserver((mutations) => {
    for (const m of mutations) {
      if (m.type === "attributes" && m.attributeName === "data-overflow-fade") continue;
      if (m.target instanceof Element && m.target.hasAttribute("data-marquee-clone")) continue;
      const added = Array.from(m.addedNodes);
      const removed = Array.from(m.removedNodes);
      if (
        added.every((n) => n instanceof Element && n.hasAttribute("data-marquee-clone")) &&
        removed.every((n) => n instanceof Element && n.hasAttribute("data-marquee-clone"))
      ) {
        continue;
      }
      scheduleScan();
      return;
    }
  });

  const startObserving = () => {
    const root = document.getElementById("root");
    if (!root) {
      requestAnimationFrame(startObserving);
      return;
    }
    observer.observe(root, { childList: true, subtree: true, characterData: true });
    scheduleScan();
  };
  startObserving();

  window.addEventListener("resize", scheduleScan, { passive: true });

  window.addEventListener(
    "pointerover",
    (e) => {
      const target = e.target instanceof Element ? e.target : null;
      const group = target?.closest(HOVER_GROUP_SELECTOR) || null;
      if (group === currentHoverGroup) return;

      clearHoverGroup();
      currentHoverGroup = group;
      if (!group) return;

      if (group instanceof HTMLElement && group.hasAttribute("data-overflow-fade")) {
        startMarquee(group);
      }
      const nested = group.querySelectorAll<HTMLElement>("[data-overflow-fade]");
      for (let i = 0; i < nested.length; i++) {
        startMarquee(nested[i]);
      }
    },
    { capture: true, passive: true }
  );

  window.addEventListener(
    "pointerout",
    (e) => {
      if (!currentHoverGroup) return;
      const related = e.relatedTarget instanceof Node ? e.relatedTarget : null;
      if (!related || !currentHoverGroup.contains(related)) {
        clearHoverGroup();
      }
    },
    { capture: true, passive: true }
  );
}

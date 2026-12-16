import { useLayoutEffect, type RefObject } from "react";
import { layoutItems, type ControlLayout } from "./playerPreferences";

const selectors = {
  transport: ".top-dock-zone-center-modern",
  navigation: ".dock-center-zone",
  mini: ".mobile-floating-mini-player",
};

export function useControlLayout(rootRef: RefObject<HTMLDivElement | null>, layout: ControlLayout, zoom: number) {
  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root || !layoutItems.some(item => layout[item])) return;
    let raf = 0;
    const changed = new Set<HTMLElement>();
    const observer = new ResizeObserver(schedule);
    observer.observe(root);

    function align() {
      const frame = root!.getBoundingClientRect();
      for (const item of layoutItems) {
        const point = layout[item];
        const element = root!.querySelector<HTMLElement>(selectors[item]);
        if (!point || !element) continue;
        if (!changed.has(element)) {
          changed.add(element);
          observer.observe(element);
        }
        element.style.translate = "";
        const rect = element.getBoundingClientRect();
        if (!rect.width || !rect.height) continue;
        const pad = 8;
        const x = frame.left + pad + Math.max(0, frame.width - rect.width - pad * 2) * point.x / 12;
        const y = frame.top + pad + Math.max(0, frame.height - rect.height - pad * 2) * point.y / 8;
        element.style.translate = `${(x - rect.left) / zoom}px ${(y - rect.top) / zoom}px`;
        element.dataset.layoutMoved = "true";
      }
    }
    function schedule() {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(align);
    }
    const header = root.querySelector(".top-player-dock");
    const changes = new MutationObserver(schedule);
    if (header && layout.transport) changes.observe(header, { childList: true, subtree: true });
    root.addEventListener("animationend", schedule);
    window.addEventListener("resize", schedule);
    align();
    return () => {
      observer.disconnect();
      changes.disconnect();
      root.removeEventListener("animationend", schedule);
      window.removeEventListener("resize", schedule);
      cancelAnimationFrame(raf);
      for (const element of changed) {
        element.style.translate = "";
        delete element.dataset.layoutMoved;
      }
    };
  }, [rootRef, layout, zoom]);
}

const currentPress = new WeakMap<HTMLElement, { animation: Animation; cleanup: () => void }>();

type Corner = { x: number; y: number };

function buttonCorners(button: HTMLElement): Corner[] | null {
  const { offsetWidth: width, offsetHeight: height } = button;
  if (!width || !height) return null;

  const style = getComputedStyle(button);
  const corners = [
    style.borderTopLeftRadius, style.borderTopRightRadius,
    style.borderBottomRightRadius, style.borderBottomLeftRadius,
  ].map(radius => {
    const [horizontal, vertical = horizontal] = radius.split(/\s+/);
    const pixels = (value: string, size: number) =>
      parseFloat(value) * (value.endsWith("%") ? size / 100 : 1);
    return { x: pixels(horizontal, width), y: pixels(vertical, height) };
  });
  if (corners.some(({ x, y }) => !Number.isFinite(x) || !Number.isFinite(y))) return null;

  // Match the browser's proportional reduction when adjacent corner radii overlap.
  const [topLeft, topRight, bottomRight, bottomLeft] = corners;
  const scale = Math.min(1,
    width / (topLeft.x + topRight.x),
    width / (bottomLeft.x + bottomRight.x),
    height / (topLeft.y + bottomLeft.y),
    height / (topRight.y + bottomRight.y),
  );
  return corners.map(({ x, y }) => ({ x: x * scale, y: y * scale }));
}

function cssRadius(corners: Corner[]): string {
  return `${corners.map(({ x }) => `${x}px`).join(" ")} / ${corners.map(({ y }) => `${y}px`).join(" ")}`;
}

export function animateMaterialPress(root: HTMLElement, event: MouseEvent | PointerEvent | KeyboardEvent) {
  if (root.dataset.elementStyle !== "material" || root.hasAttribute("data-no-motion") ||
      matchMedia("(prefers-reduced-motion: reduce)").matches || !(event.target instanceof Element)) return;

  const button = event.target.closest<HTMLElement>("button, .soundy-pref-file");
  if (!button || !root.contains(button) || button.matches(":disabled, [aria-disabled='true'], :has(input:disabled)")) return;

  const previous = currentPress.get(button);
  if (event.type === "click" && previous) return;
  const interrupted = previous ? buttonCorners(button) : null;
  previous?.cleanup();
  previous?.animation.cancel();
  currentPress.delete(button);

  const resting = buttonCorners(button);
  if (!resting || resting.every(({ x, y }) => x === 0 && y === 0)) return;

  const style = getComputedStyle(button);
  const motion = Number(style.getPropertyValue("--soundy-motion")) || 1;
  const easing = style.getPropertyValue("--soundy-shape-ease").trim() || "cubic-bezier(.2, .75, .25, 1)";
  const pressed = cssRadius(resting.map(({ x, y }) => ({ x: Math.min(8, x * .55), y: Math.min(8, y * .55) })));
  const animation = button.animate([
    { borderRadius: cssRadius(interrupted ?? resting) }, { borderRadius: pressed },
  ], { duration: 180 * motion, easing, fill: "forwards" });

  const listeners = new AbortController();
  const cleanup = () => listeners.abort();
  const press = { animation, cleanup };
  currentPress.set(button, press);

  function release() {
    if (listeners.signal.aborted) return;
    cleanup();
    void animation.finished.then(() => {
      if (currentPress.get(button) !== press) return;
      animation.cancel();
      const destination = button.isConnected && buttonCorners(button);
      if (!destination) {
        currentPress.delete(button);
        return;
      }
      const settle = button.animate([{ borderRadius: pressed }, { borderRadius: cssRadius(destination) }],
        { duration: 280 * motion, easing });
      press.animation = settle;
      void settle.finished.then(() => {
        if (currentPress.get(button) === press) currentPress.delete(button);
      }, () => {});
    }, () => {});
  }

  const listenerOptions = { capture: true, signal: listeners.signal };
  // A control losing focus must not release a pointer still held in this window.
  window.addEventListener("blur", release, { signal: listeners.signal });
  if (event.type === "pointerdown" && "pointerId" in event) {
    const endPointer = (end: PointerEvent) => { if (end.pointerId === event.pointerId) release(); };
    window.addEventListener("pointerup", endPointer, listenerOptions);
    window.addEventListener("pointercancel", endPointer, listenerOptions);
  } else if (event.type === "keydown" && "code" in event) {
    window.addEventListener("keyup", end => { if (end.code === event.code) release(); }, listenerOptions);
  } else {
    release();
  }
}


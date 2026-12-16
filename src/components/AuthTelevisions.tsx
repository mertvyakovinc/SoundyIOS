import { useEffect, useRef } from "react";

// Inside edges of the curved glass, in the coordinates of the artwork.
const screens = [
  "M550 228 C604 192 760 156 849 157 Q870 156 872 178 C877 225 878 361 872 401 Q869 414 853 418 C779 435 622 451 549 452 Q535 452 531 435 C524 398 527 306 535 255 Q538 237 550 228 Z",
  "M668 541 C737 516 920 499 1031 503 Q1047 504 1049 522 C1054 590 1055 776 1049 850 Q1047 867 1032 868 C924 873 765 858 670 832 C651 827 642 815 642 796 C638 742 644 611 651 569 Q654 549 668 541 Z",
  "M341 424 Q370 416 456 415 Q468 415 470 426 L472 523 Q472 535 459 536 L346 536 Q335 535 333 524 Q327 488 332 439 Q333 429 341 424 Z",
  "M179 620 Q271 616 359 621 Q372 622 373 637 C377 676 374 739 371 777 Q370 788 358 789 Q269 794 178 788 Q166 787 164 774 C160 744 162 666 167 635 Q169 624 179 620 Z",
  "M462 737 Q500 730 535 733 Q546 734 547 746 C550 777 548 840 544 859 Q542 868 533 868 L452 856 Q441 855 440 843 Q437 799 447 752 Q450 741 462 737 Z",
];


const bounds = { x: 150, y: 145, width: 915, height: 735 };
const pitch = 5;
const columns = 31;
const rows = 27;
const noiseFrameMs = 32;
const noiseFrames = 8;
const refreshMs = 1000 / 60;

function createNoisePattern(context: CanvasRenderingContext2D, frame: number) {
  const tile = document.createElement("canvas");
  tile.width = columns * pitch;
  tile.height = rows * pitch;
  const brush = tile.getContext("2d");
  if (!brush) return null;

  brush.fillStyle = "#fff";
  for (let index = 0; index < columns * rows; index++) {
    const hash = Math.imul(index + 1 + frame * columns * rows, 0x9e3779b1);
    const mixed = Math.imul(hash ^ (hash >>> 16), 0x85ebca6b);
    const brightness = (mixed >>> 24) / 255;
    const x = (index % columns + .5) * pitch;
    const y = (Math.floor(index / columns) + .5) * pitch;
    brush.globalAlpha = .06 + brightness ** 2 * .88;
    brush.beginPath();
    brush.arc(x, y, .55 + brightness * 1.25, 0, Math.PI * 2);
    brush.fill();
  }
  return context.createPattern(tile, "repeat");
}

export function AuthTelevisions() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context) return;

    const glass = new Path2D();
    for (const screen of screens) glass.addPath(new Path2D(screen));
    const patterns = Array.from({ length: noiseFrames }, (_, frame) => createNoisePattern(context, frame));
    const band = context.createLinearGradient(0, 0, 0, 60);
    band.addColorStop(0, "transparent");
    band.addColorStop(.65, "rgba(255,255,255,.09)");
    band.addColorStop(1, "transparent");
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let frameId = 0;
    let nextPaint = 0;

    function render(now: number) {
      frameId = requestAnimationFrame(render);
      if (now + .5 < nextPaint) return;
      if (now - nextPaint > refreshMs) nextPaint = now;
      nextPaint += refreshMs;

      const phase = now / noiseFrameMs;
      const frame = Math.floor(phase);
      const blend = phase - frame;

      context.clearRect(bounds.x, bounds.y, bounds.width, bounds.height);
      context.fillStyle = "rgba(0,0,0,.49)";
      context.fillRect(bounds.x, bounds.y, bounds.width, bounds.height);

      for (let layer = 0; layer < 2; layer++) {
        const pattern = patterns[(frame + layer) % noiseFrames];
        if (!pattern) continue;
        context.globalAlpha = .83 * (layer === 0 ? 1 - blend : blend);
        context.fillStyle = pattern;
        context.fillRect(bounds.x, bounds.y, bounds.width, bounds.height);
      }

      context.globalAlpha = 1;
      context.save();
      context.translate(0, 65 + (now % 6000) / 6000 * 890);
      context.fillStyle = band;
      context.fillRect(bounds.x, 0, bounds.width, 60);
      context.restore();
    }

    function syncAnimation() {
      cancelAnimationFrame(frameId);
      if (document.hidden || reducedMotion.matches || canvas.getBoundingClientRect().width === 0) return;

      // Cap the backing surface so a large or high-DPI window does not multiply the work per frame.
      const scale = Math.min(1, 780 / bounds.width);
      canvas.width = Math.ceil(bounds.width * scale);
      canvas.height = Math.ceil(bounds.height * scale);
      context.setTransform(scale, 0, 0, scale, -bounds.x * scale, -bounds.y * scale);
      context.clip(glass);
      nextPaint = 0;
      frameId = requestAnimationFrame(render);
    }

    const observer = new ResizeObserver(syncAnimation);
    observer.observe(canvas);
    document.addEventListener("visibilitychange", syncAnimation);
    reducedMotion.addEventListener("change", syncAnimation);
    syncAnimation();

    return () => {
      cancelAnimationFrame(frameId);
      observer.disconnect();
      document.removeEventListener("visibilitychange", syncAnimation);
      reducedMotion.removeEventListener("change", syncAnimation);
    };
  }, []);

  return (
    <svg className="auth-tv-art" viewBox="0 0 1254 1254" preserveAspectRatio="xMidYMax meet" aria-hidden="true">
      <image className="auth-tv-background" href="/assets/Auth/crt-halftone.png" width="1254" height="1254" />
      <foreignObject className="auth-tv-effects" x={bounds.x} y={bounds.y} width={bounds.width} height={bounds.height}>
        <canvas ref={canvasRef} className="auth-tv-canvas" />
      </foreignObject>
    </svg>
  );
}


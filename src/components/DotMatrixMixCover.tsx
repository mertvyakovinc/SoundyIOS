import { useEffect, useRef, useState } from "react";

const COLS = 48;
const ROWS = 22;
const CELL = 12;

function safeCanvasSrc(src: string): string {
  if (!src || src.startsWith("data:") || src.startsWith("blob:") || src.startsWith("/")) {
    return src;
  }
  try {
    const url = new URL(src, window.location.origin);
    if (url.origin === window.location.origin) return src;
    if (/^https?:$/.test(url.protocol)) {
      return `https://soundy.space/api/img?url=${encodeURIComponent(src)}`;
    }
  } catch {
    return src;
  }
  return src;
}

function loadSingle(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.decoding = "async";
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

async function loadImage(src: string): Promise<HTMLImageElement | null> {
  if (!src) return null;
  const direct = await loadSingle(src);
  if (direct) return direct;
  const proxied = safeCanvasSrc(src);
  if (proxied && proxied !== src) {
    return loadSingle(proxied);
  }
  return null;
}

function drawCoverFit(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  dx: number,
  dy: number,
  dw: number,
  dh: number,
) {
  const iw = img.naturalWidth || img.width || 1;
  const ih = img.naturalHeight || img.height || 1;
  const scale = Math.max(dw / iw, dh / ih);
  const sw = dw / scale;
  const sh = dh / scale;
  const sx = (iw - sw) / 2;
  const sy = (ih - sh) / 2;
  ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);
}

export function DotMatrixMixCover({ covers }: { covers: string[] }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [ready, setReady] = useState(false);
  const key = covers.join("|");

  useEffect(() => {
    let cancelled = false;
    setReady(false);
    const list = covers.slice(0, 4).filter(Boolean);
    if (!list.length) return;

    void (async () => {
      const loaded = (await Promise.all(list.map(loadImage))).filter(
        (img): img is HTMLImageElement => Boolean(img),
      );
      if (cancelled || !loaded.length) return;

      const sampleCanvas = document.createElement("canvas");
      sampleCanvas.width = COLS;
      sampleCanvas.height = ROWS;
      const sctx = sampleCanvas.getContext("2d", { willReadFrequently: true });
      if (!sctx) return;

      sctx.imageSmoothingEnabled = true;
      sctx.imageSmoothingQuality = "high";
      sctx.fillStyle = "#09090b";
      sctx.fillRect(0, 0, COLS, ROWS);

      const n = loaded.length;
      if (n === 1) {
        drawCoverFit(sctx, loaded[0], 0, 0, COLS, ROWS);
      } else if (n === 2) {
        const half = Math.floor(COLS / 2);
        drawCoverFit(sctx, loaded[0], 0, 0, half, ROWS);
        drawCoverFit(sctx, loaded[1], half, 0, COLS - half, ROWS);
      } else if (n === 3) {
        const left = Math.round(COLS * 0.56);
        const halfH = Math.floor(ROWS / 2);
        drawCoverFit(sctx, loaded[0], 0, 0, left, ROWS);
        drawCoverFit(sctx, loaded[1], left, 0, COLS - left, halfH);
        drawCoverFit(sctx, loaded[2], left, halfH, COLS - left, ROWS - halfH);
      } else {
        // Matches Soundy's 4-cover editorial mix layout (wide left, tall mid, 2 stacked right)
        const w1 = Math.round(COLS * 0.42);
        const w2 = Math.round(COLS * 0.30);
        const w3 = COLS - w1 - w2;
        const halfH = Math.floor(ROWS / 2);
        drawCoverFit(sctx, loaded[0], 0, 0, w1, ROWS);
        drawCoverFit(sctx, loaded[1], w1, 0, w2, ROWS);
        drawCoverFit(sctx, loaded[2], w1 + w2, 0, w3, halfH);
        drawCoverFit(sctx, loaded[3], w1 + w2, halfH, w3, ROWS - halfH);
      }

      let pixels: Uint8ClampedArray;
      try {
        pixels = sctx.getImageData(0, 0, COLS, ROWS).data;
      } catch {
        return;
      }

      const canvas = canvasRef.current;
      if (!canvas || cancelled) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = COLS * CELL * dpr;
      canvas.height = ROWS * CELL * dpr;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = "#09090b";
      ctx.fillRect(0, 0, COLS * CELL, ROWS * CELL);

      const radius = CELL * 0.39;
      for (let y = 0; y < ROWS; y++) {
        for (let x = 0; x < COLS; x++) {
          const i = (y * COLS + x) * 4;
          const r = pixels[i];
          const g = pixels[i + 1];
          const b = pixels[i + 2];
          // Skip near-black pixels or keep very faint dot so dark areas preserve matrix rhythm
          ctx.fillStyle = `rgb(${r}, ${g}, ${b})`;
          ctx.beginPath();
          ctx.arc(x * CELL + CELL / 2, y * CELL + CELL / 2, radius, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      if (!cancelled) setReady(true);
    })();

    return () => {
      cancelled = true;
    };
  }, [key]);

  return (
    <canvas
      ref={canvasRef}
      className={`vibe-card-dot-canvas${ready ? " is-ready" : ""}`}
      aria-hidden="true"
    />
  );
}

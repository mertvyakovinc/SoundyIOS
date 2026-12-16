import { memo, useEffect, useRef, useState } from "react";
import { normalizeCoverUrl } from "./CoverImage";

const textureSize = 128;
const sampleSize = 4;
const frameWidth = 48;
const frameHeight = 30;
const transitionMs = 720;
const frameIntervalMs = 1000 / 24;

// Packed 32-bit background color in little-endian (ABGR): #090b0d -> alpha 0xff, blue 0x0d, green 0x0b, red 0x09
const bgPixel = 0xff0d0b09;

interface TextureData {
  pixels: Uint32Array;
}

function softenArtwork(image: HTMLImageElement): TextureData | null {
  const texture = document.createElement("canvas");
  texture.width = texture.height = textureSize;
  const context = texture.getContext("2d", { alpha: false, willReadFrequently: true });
  if (!context) return null;

  const scale = 1.24 * Math.max(textureSize / image.naturalWidth, textureSize / image.naturalHeight);
  const width = image.naturalWidth * scale;
  const height = image.naturalHeight * scale;
  context.fillStyle = "#090b0d";
  context.fillRect(0, 0, textureSize, textureSize);
  context.filter = "blur(7px) saturate(1.35) brightness(0.49)";
  context.drawImage(image, (textureSize - width) / 2, (textureSize - height) / 2, width, height);

  const imgData = context.getImageData(0, 0, textureSize, textureSize);
  const pixels = new Uint32Array(imgData.data.buffer);
  return { pixels };
}

function sampleCoordinate(position: number) {
  const centered = position * 2 - 1;
  const bounded = 0.5 + centered / (2 * Math.sqrt(1 + centered * centered));
  return bounded * (textureSize - sampleSize);
}

function paintFlow(
  outputPixels: Uint32Array,
  current: TextureData | null,
  previous: TextureData | null,
  time: number,
  blend: number,
) {
  const angle = 0.35 + time * 0.12;
  const sine = Math.sin(angle);
  const cosine = Math.cos(angle);

  const currPixels = current?.pixels;
  const prevPixels = previous?.pixels;
  const doBlend = prevPixels && blend < 1;
  const invBlend = 1 - blend;

  for (let row = 0; row < frameHeight; row++) {
    const y = (row + 0.5) / frameHeight - 0.5;
    const rowOffset = row * frameWidth;
    for (let col = 0; col < frameWidth; col++) {
      const x = (col + 0.5) / frameWidth - 0.5;
      const arc = 0.13 * Math.sin(x * 2.2 + y * 3.5 - time * 0.46);
      const curl = 0.08 * Math.sin(x * 6.2 - y * 2.4 - time * 1.55);
      const u = x + 0.30 * Math.sin(y * 5.8 + x * 2.4 - time * 1.24)
        + 0.14 * Math.cos(x * 4.2 - y * 3.8 - time * 0.91) + arc;
      const v = y + 0.26 * Math.cos(x * 5.6 - y * 2.7 - time * 1.13)
        + 0.16 * Math.sin(x * 3.6 + y * 4.1 - time * 0.78) - arc * 0.6 + curl;

      const sourceX = Math.floor(sampleCoordinate(0.52 + u * cosine - v * sine));
      const sourceY = Math.floor(sampleCoordinate(0.50 + u * sine + v * cosine));
      const clampedX = sourceX < 0 ? 0 : (sourceX >= textureSize ? textureSize - 1 : sourceX);
      const clampedY = sourceY < 0 ? 0 : (sourceY >= textureSize ? textureSize - 1 : sourceY);
      const texIndex = clampedY * textureSize + clampedX;

      const pCurr = currPixels ? currPixels[texIndex] : bgPixel;

      if (!doBlend) {
        outputPixels[rowOffset + col] = pCurr;
      } else {
        const pPrev = prevPixels ? prevPixels[texIndex] : bgPixel;
        const r = (((pPrev & 0xff) * invBlend + (pCurr & 0xff) * blend) | 0) & 0xff;
        const g = ((((pPrev >> 8) & 0xff) * invBlend + ((pCurr >> 8) & 0xff) * blend) | 0) & 0xff;
        const b = ((((pPrev >> 16) & 0xff) * invBlend + ((pCurr >> 16) & 0xff) * blend) | 0) & 0xff;
        outputPixels[rowOffset + col] = 0xff000000 | (b << 16) | (g << 8) | r;
      }
    }
  }
}

export const LiquidBackground = memo(function LiquidBackground({ coverUrl, animated = true, speed = 1 }: { coverUrl?: string; animated?: boolean; speed?: number }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const textureRef = useRef<TextureData | null>(null);
  const [fallbackUrl, setFallbackUrl] = useState("");
  const [inViewport, setInViewport] = useState(true);
  const url = normalizeCoverUrl(coverUrl);

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d", { alpha: false });
    if (!context) {
      setFallbackUrl(url);
      return;
    }

    const outputImgData = context.createImageData(frameWidth, frameHeight);
    const outputPixels = new Uint32Array(outputImgData.data.buffer);

    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let texture = textureRef.current;
    let previous: TextureData | null = null;
    let changedAt = performance.now() - transitionMs;
    let nextPaintAt = 0;
    let frame = 0;
    let visible = true;

    const render = (now: number) => {
      if (document.hidden || !visible) return;
      if (now + 1 >= nextPaintAt) {
        nextPaintAt = now - nextPaintAt > frameIntervalMs
          ? now + frameIntervalMs
          : nextPaintAt + frameIntervalMs;
        const blend = !animated || motion.matches ? 1 : Math.max(0, Math.min(1, (now - changedAt) * speed / transitionMs));
        const time = !animated || motion.matches ? 0 : now * speed / 1000;
        if (blend === 1) previous = null;

        paintFlow(outputPixels, texture, previous, time, blend);
        context.putImageData(outputImgData, 0, 0);
      }

      frame = animated && !motion.matches && (texture || previous) ? requestAnimationFrame(render) : 0;
    };

    function refresh() {
      cancelAnimationFrame(frame);
      nextPaintAt = 0;
      render(performance.now());
    }

    function setTexture(next: TextureData | null) {
      previous = texture;
      texture = textureRef.current = next;
      changedAt = performance.now();
      refresh();
    }

    function useArtworkFallback(fallbackSrc = url) {
      textureRef.current = texture = previous = null;
      refresh();
      setFallbackUrl(fallbackSrc);
    }

    let image: HTMLImageElement | undefined;
    if (url) {
      let retriedViaProxy = false;
      const loadArtwork = (srcUrl: string) => {
        const artwork = new Image();
        image = artwork;
        if (/^https?:\/\//i.test(srcUrl)) artwork.crossOrigin = "anonymous";
        artwork.onload = () => {
          let next: TextureData | null;
          try {
            next = softenArtwork(artwork);
          } catch {
            if (!retriedViaProxy && /^https?:\/\//i.test(url) && !url.includes("soundy.space/api/img")) {
              retriedViaProxy = true;
              loadArtwork("https://soundy.space/api/img?" + new URLSearchParams({ url }));
              return;
            }
            useArtworkFallback(srcUrl);
            return;
          }
          if (next) {
            setTexture(next);
            setFallbackUrl("");
          } else {
            useArtworkFallback(srcUrl);
          }
        };
        artwork.onerror = () => {
          if (!retriedViaProxy && /^https?:\/\//i.test(url) && !url.includes("soundy.space/api/img")) {
            retriedViaProxy = true;
            loadArtwork("https://soundy.space/api/img?" + new URLSearchParams({ url }));
            return;
          }
          useArtworkFallback(srcUrl);
        };
        artwork.src = srcUrl;
      };
      loadArtwork(url);
    } else {
      setTexture(null);
    }

    const observer = new IntersectionObserver(([entry]) => {
      if (visible === entry.isIntersecting) return;
      visible = entry.isIntersecting;
      setInViewport(visible);
      refresh();
    });
    if (canvas?.parentElement) observer.observe(canvas.parentElement);
    motion.addEventListener("change", refresh);
    document.addEventListener("visibilitychange", refresh);
    refresh();
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      motion.removeEventListener("change", refresh);
      document.removeEventListener("visibilitychange", refresh);
      if (image) {
        image.onload = null;
        image.onerror = null;
      }
    };
  }, [url, animated, speed]);

  const showFallback = Boolean(url && fallbackUrl);

  return (
    <div className="liquid-bg-container" data-flow-offscreen={!inViewport || undefined} aria-hidden="true">
      <canvas ref={canvasRef} className="liquid-bg-artwork" width={frameWidth} height={frameHeight} hidden={showFallback} />
      {showFallback && <img className="liquid-bg-fallback-artwork" src={fallbackUrl} alt="" decoding="async" />}
    </div>
  );
});

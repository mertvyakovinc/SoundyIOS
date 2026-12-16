import { useEffect, useState } from "react";
import { normalizeCoverUrl } from "../components/CoverImage";

const coverAccents = new Map<string, string>();

function sampleAccent(image: HTMLImageElement): string {
  const size = 24;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) return "";
  context.drawImage(image, 0, 0, size, size);
  const pixels = context.getImageData(0, 0, size, size).data;
  const bins = Array.from({ length: 12 }, () => ({ weight: 0, red: 0, green: 0, blue: 0 }));
  for (let i = 0; i < pixels.length; i += 4) {
    const [red, green, blue] = [pixels[i], pixels[i + 1], pixels[i + 2]];
    const max = Math.max(red, green, blue);
    const spread = max - Math.min(red, green, blue);
    if (pixels[i + 3] < 128 || spread < 22 || max < 48) continue;
    const hue = max === red ? (green - blue) / spread : max === green ? 2 + (blue - red) / spread : 4 + (red - green) / spread;
    const bin = bins[Math.round(hue * 2 + 12) % 12];
    const weight = spread / 255;
    bin.weight += weight;
    bin.red += red * weight;
    bin.green += green * weight;
    bin.blue += blue * weight;
  }
  const main = bins.reduce((best, bin) => bin.weight > best.weight ? bin : best);
  if (main.weight < 3) return "#e8e8e8";
  const rgb = [main.red, main.green, main.blue].map(channel => Math.round(channel / main.weight));
  return "color-mix(in oklch, rgb(" + rgb.join(" ") + ") 49%, #fff)";
}

export function useCoverAccent(cover?: string) {
  const url = normalizeCoverUrl(cover);
  const [sample, setSample] = useState({ url: "", accent: "" });
  useEffect(() => {
    if (!url || coverAccents.has(url)) return;
    const artwork = new Image();
    const remote = /^https?:\/\//i.test(url);
    const fallback = remote ? "https://soundy.space/api/img?" + new URLSearchParams({ url }) : "";
    const tryFallback = () => {
      if (fallback && artwork.src !== fallback) artwork.src = fallback;
    };
    if (remote) artwork.crossOrigin = "anonymous";
    artwork.onload = () => {
      let accent = "";
      try {
        accent = sampleAccent(artwork);
      } catch {
        tryFallback();
        return;
      }
      if (!accent) return;
      if (coverAccents.size >= 48) coverAccents.delete(coverAccents.keys().next().value);
      coverAccents.set(url, accent);
      setSample({ url, accent });
    };
    artwork.onerror = tryFallback;
    artwork.src = url;
    return () => {
      artwork.onload = null;
      artwork.onerror = null;
    };
  }, [url]);
  return sample.url === url ? sample.accent : coverAccents.get(url) || undefined;
}

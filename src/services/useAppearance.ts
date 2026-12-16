import { useEffect, useState } from "react";
import { artworkRequest, normalizeCoverUrl } from "../components/CoverImage";
import { useAppearanceAsset } from "./appearanceAssets";
import { colorThemes, fontCatalog, type Preferences } from "./playerPreferences";

function themeAtTime(prefs: Preferences, now = new Date()) {
  if (!prefs.scheduled || prefs.lightStart === prefs.darkStart) return prefs.theme;
  const [hours, minutes] = [now.getHours(), now.getMinutes()];
  const time = `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
  const { lightStart: start, darkStart: end } = prefs;
  const isDay = start < end ? time >= start && time < end : time >= start || time < end;
  if (isDay) return "light";
  return colorThemes.some(([id]) => id === prefs.theme) ? prefs.theme : "dark";
}

export function useAppearance(prefs: Preferences) {
  const { scheduled, lightStart, darkStart, font } = prefs;
  const [time, setTime] = useState(() => new Date());
  const fontFile = useAppearanceAsset("font", font === "custom");
  const selectedFont = fontCatalog.find(item => item.id === font);

  useEffect(() => {
    if (!scheduled) return;
    const update = () => setTime(new Date());
    update();
    const interval = window.setInterval(update, 10_000);
    window.addEventListener("focus", update);
    return () => {
      clearInterval(interval);
      window.removeEventListener("focus", update);
    };
  }, [scheduled, lightStart, darkStart]);

  useEffect(() => {
    if (!selectedFont?.google || typeof document === "undefined") return;
    const linkId = `soundy-gfont-${selectedFont.id}`;
    if (document.getElementById(linkId)) return;
    const link = document.createElement("link");
    link.id = linkId;
    link.rel = "stylesheet";
    link.href = `https://fonts.googleapis.com/css2?family=${selectedFont.google}&subset=cyrillic,latin&display=swap`;
    document.head.appendChild(link);
  }, [selectedFont?.id, selectedFont?.google]);

  useEffect(() => {
    if (!fontFile) return;
    let active = true;
    let face: FontFace | undefined;
    void fontFile.arrayBuffer().then(buffer => new FontFace("Soundy Custom", buffer).load()).then(loaded => {
      if (active) document.fonts.add(face = loaded);
    }).catch(() => {});
    return () => {
      active = false;
      if (face) document.fonts.delete(face);
    };
  }, [fontFile]);

  return { theme: themeAtTime(prefs, time), fontFamily: selectedFont?.family };
}

export function useArtworkBackground(cover: string | undefined, useSoundyProxy: boolean) {
  const url = normalizeCoverUrl(cover);
  const proxied = artworkRequest(url, true);
  const primary = useSoundyProxy ? proxied : url;
  const alternate = useSoundyProxy ? url : proxied;
  const [sample, setSample] = useState<{ primary: string; loaded: string }>();

  useEffect(() => {
    if (!primary || primary === alternate) return;
    const artwork = new Image();
    artwork.onload = () => setSample({ primary, loaded: artwork.src });
    artwork.onerror = () => {
      artwork.onerror = null;
      artwork.src = alternate;
    };
    artwork.src = primary;
    return () => { artwork.onload = artwork.onerror = null; };
  }, [primary, alternate]);

  const value = primary !== alternate ? (sample?.primary === primary ? sample.loaded : undefined) : primary;
  try {
    const url = new URL(value || "", window.location.href);
    if (value && (/^(https?:|asset:|blob:)$/.test(url.protocol) || /^data:image\/(?:jpeg|png|webp|gif|avif);base64,/i.test(value))) {
      return `url(${JSON.stringify(url.href)})`;
    }
  } catch { /* A missing or invalid cover uses the base surface. */ }
  return undefined;
}

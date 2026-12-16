import { useEffect, useState } from "react";
import { useAppearanceAsset } from "../services/appearanceAssets";
import type { Preferences } from "../services/playerPreferences";

export function AppWallpaper({ preferences, suspended = false }: { preferences: Preferences; suspended?: boolean }) {
  const file = useAppearanceAsset("wallpaper", preferences.wallpaperEnabled);
  const [mediaUrl, setMediaUrl] = useState("");
  const [reducedMotion, setReducedMotion] = useState(() =>
    typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );

  useEffect(() => {
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReducedMotion(motion.matches);
    motion.addEventListener("change", update);
    return () => motion.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    if (!file) {
      setMediaUrl("");
      return;
    }
    const url = URL.createObjectURL(file);
    setMediaUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  if (!preferences.wallpaperEnabled || !file || !mediaUrl) return null;

  const isVideo = /\.(mp4|webm|mov)$/i.test(file.name) || file.type.startsWith("video/");
  const isAnimated = isVideo || /\.gif$/i.test(file.name);
  if (suspended && isAnimated) return null;
  const shouldPlay = !isAnimated || (preferences.animations && !reducedMotion);

  return (
    <div
      className="soundy-app-wallpaper"
      style={{
        opacity: Math.max(0.1, Math.min(1, preferences.wallpaperOpacity / 100)),
        filter: preferences.wallpaperBlur > 0 ? `blur(${preferences.wallpaperBlur}px)` : undefined,
        transform: preferences.wallpaperBlur > 0 ? "scale(1.06)" : undefined,
      }}
      aria-hidden="true"
    >
      {isVideo ? (
        <video src={mediaUrl} muted loop autoPlay={shouldPlay} playsInline />
      ) : (
        <img src={mediaUrl} alt="" />
      )}
    </div>
  );
}

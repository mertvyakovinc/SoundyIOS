import { useEffect, useState } from "react";
import { useAppearanceAsset } from "../services/appearanceAssets";
import type { Preferences } from "../services/playerPreferences";

export function FullscreenEffects({ preferences }: { preferences: Preferences }) {
  const file = useAppearanceAsset("overlay", preferences.showCustomOverlay);
  const [mediaUrl, setMediaUrl] = useState("");
  const [reducedMotion, setReducedMotion] = useState(() => window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  useEffect(() => {
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReducedMotion(motion.matches);
    motion.addEventListener("change", update);
    return () => motion.removeEventListener("change", update);
  }, []);
  useEffect(() => {
    if (!file) { setMediaUrl(""); return; }
    const url = URL.createObjectURL(file);
    setMediaUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);
  if (preferences.particles === "none" && !file) return null;
  const video = file && /\.(mp4|webm)$/i.test(file.name);
  const animatedMedia = video || (file && /\.gif$/i.test(file.name));
  const showMedia = file && mediaUrl && (!animatedMedia || (preferences.animations && !reducedMotion));
  return <div className="soundy-custom-effects" data-particles={preferences.particles}
    style={{ opacity: preferences.effectOpacity / 100 }} aria-hidden="true">
    {showMedia && (video
      ? <video src={mediaUrl} muted loop autoPlay playsInline />
      : <img src={mediaUrl} alt="" />)}
  </div>;
}

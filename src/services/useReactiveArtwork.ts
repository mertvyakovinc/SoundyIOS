import { useEffect, useRef } from "react";
import { audioPlayer } from "./audioPlayer";

export function useReactiveArtwork(beatPulse: boolean, timbreLighting: boolean, animations: boolean, isPlaying: boolean) {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const element = root.current;
    if (!element || !isPlaying || (!beatPulse && !timbreLighting)) return;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    let baseline = .1;
    let previousPulse = 0;
    const timer = setInterval(() => {
      if (document.hidden) return;
      const levels = audioPlayer.readAudioLevels();
      if (!levels) {
        element.style.removeProperty("--soundy-beat-scale");
        element.style.removeProperty("--soundy-timbre-hue");
        element.style.removeProperty("--soundy-timbre-brightness");
        return;
      }
      if (beatPulse && animations && !reduced.matches) {
        baseline += (levels.bass - baseline) * .09;
        const onset = Math.max(0, levels.bass - baseline - .04);
        previousPulse = Math.max(previousPulse * .66, onset);
        element.style.setProperty("--soundy-beat-scale", String(1 + previousPulse * .075));
      } else element.style.removeProperty("--soundy-beat-scale");
      if (timbreLighting) {
        const loudness = (levels.bass + levels.mids + levels.treble) / 3;
        element.style.setProperty("--soundy-timbre-hue", `${(levels.treble - levels.bass) * 100}deg`);
        element.style.setProperty("--soundy-timbre-brightness", String(.88 + loudness * .5));
      }
    }, 50);
    return () => {
      clearInterval(timer);
      element.style.removeProperty("--soundy-beat-scale");
      element.style.removeProperty("--soundy-timbre-hue");
      element.style.removeProperty("--soundy-timbre-brightness");
    };
  }, [beatPulse, timbreLighting, animations, isPlaying]);
  return root;
}

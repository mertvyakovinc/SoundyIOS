import { useMemo } from "react";
import { parseLrc } from "./FullscreenPlayer";
import { usePlaybackTime } from "../services/usePlaybackTime";

export function KaraokeOverlay({ syncedLyrics, offset }: { syncedLyrics: string; offset: number }) {
  const lines = useMemo(() => parseLrc(syncedLyrics), [syncedLyrics]);
  const time = usePlaybackTime() + offset;
  let low = 0;
  let high = lines.length;
  while (low < high) {
    const mid = (low + high) >>> 1;
    if (lines[mid].timeSec <= time) low = mid + 1;
    else high = mid;
  }
  const text = lines[low - 1]?.text;
  return text ? <p className="soundy-karaoke-overlay">{text}</p> : null;
}

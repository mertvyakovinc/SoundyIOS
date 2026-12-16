import { useEffect, useState, useSyncExternalStore } from "react";
import { audioPlayer } from "./audioPlayer";

export function usePlaybackTime(enabled = true) {
  const [currentTime, setCurrentTime] = useState(() => audioPlayer.getCurrentTime());

  useEffect(() => {
    if (enabled) return audioPlayer.subscribeTime(setCurrentTime);
  }, [enabled]);

  return currentTime;
}

export function usePlaybackVolume() {
  return useSyncExternalStore(audioPlayer.subscribeVolume, audioPlayer.getVolume, audioPlayer.getVolume);
}

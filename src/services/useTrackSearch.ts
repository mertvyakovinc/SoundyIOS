import { startTransition, useEffect, useState } from "react";
import { musicApi } from "./musicApi";
import { usePlayerPreferences } from "./playerPreferences";
import type { TrackItem } from "./audioPlayer";

function toSearchTrack(track: TrackItem, index: number) {
  return {
    id: track.id || `track_${index}`,
    num: index + 1,
    title: track.title,
    artist: track.artist,
    artists: track.artists,
    album: track.album,
    duration: typeof track.duration === "string" ? track.duration : "2:30",
    durationSec: track.durationSec,
    cover: track.cover || track.coverUrl || "/assets/placeholder.png",
    source: track.source || "sc",
    catalogUrl: track.catalogUrl,
    audioUrl: track.audioUrl || track.url,
    liked: false,
  };
}

const emptyResults: ReturnType<typeof toSearchTrack>[] = [];

export function useTrackSearch(query: string, enabled = true, mode: "catalog" | "lyrics" = "catalog") {
  const { preferredTrackServices } = usePlayerPreferences();
  const source = mode === "lyrics" ? "lyrics" : preferredTrackServices.join(",") || "all";
  const trimmed = enabled ? query.trim() : "";
  const [result, setResult] = useState({ query: "", source, tracks: emptyResults, pending: false, failed: false });

  useEffect(() => {
    if (!trimmed) return;
    const controller = new AbortController();
    const { signal } = controller;
    let lastTracks: TrackItem[] | undefined;
    let mapped = emptyResults;

    const publish = (tracks: TrackItem[], pending: boolean, failed = false) => {
      if (signal.aborted) return;
      if (tracks !== lastTracks) {
        mapped = tracks.map(toSearchTrack);
        lastTracks = tracks;
      }
      const next = { query: trimmed, source, tracks: mapped, pending, failed };
      startTransition(() => setResult(next));
    };

    const timer = window.setTimeout(() => {
      const request = mode === "lyrics" ? musicApi.searchByLyrics(trimmed, signal) : musicApi.search(trimmed, source, {
        signal,
        onPartial: tracks => publish(tracks, true),
      });
      void request.then(tracks => publish(tracks, false)).catch(() => publish([], false, true));
    }, 250);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [trimmed, source, mode]);

  const matches = trimmed === result.query && source === result.source;
  return {
    results: matches && trimmed ? result.tracks : emptyResults,
    isLoading: Boolean(trimmed) && (!matches || result.pending),
    hasError: matches && result.failed,
  };
}

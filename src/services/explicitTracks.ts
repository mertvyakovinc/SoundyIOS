import { useSyncExternalStore } from "react";
import type { TrackItem } from "./audioPlayer";
import { safeFetch } from "./musicApi";

const CACHE_KEY = "soundy_explicit_cache_v1";
const listeners = new Set<() => void>();
const attempted = new Set<string>();
const pendingYmIds = new Map<string, string[]>(); // ymId -> keys[]
const pendingTextTracks = new Map<string, { artist: string; title: string }>();

let flushTimer: ReturnType<typeof setTimeout> | null = null;
let flushing = false;

function loadCache(): Record<string, boolean> {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed;
    }
  } catch {}
  return {};
}

let cacheSnapshot: Record<string, boolean> = loadCache();

function saveCache(next: Record<string, boolean>) {
  // Cap localStorage size at ~1500 entries
  const keys = Object.keys(next);
  const trimmed = keys.length > 1500
    ? Object.fromEntries(keys.slice(-1200).map((k) => [k, next[k]]))
    : next;
  cacheSnapshot = trimmed;
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(trimmed));
  } catch {}
  listeners.forEach((fn) => fn());
}

export function extractYmTrackId(track?: Partial<TrackItem> | null): string | null {
  if (!track) return null;
  if (typeof track.id === "string") {
    const m = /^ym:(\d+)$/.exec(track.id.trim());
    if (m) return m[1];
  }
  const urls = [track.audioUrl, track.catalogUrl, track.url];
  for (const u of urls) {
    if (typeof u === "string") {
      const m = /music\.yandex\.[a-z.]+\/album\/\d+\/track\/(\d+)/i.exec(u);
      if (m) return m[1];
    }
  }
  return null;
}

export function explicitTrackKey(track: Partial<TrackItem> & Pick<TrackItem, "artist">): string {
  const ymId = extractYmTrackId(track);
  if (ymId) return `ym:${ymId}`;
  const artist = (track.artist || "").split(",")[0].trim().toLowerCase();
  const title = (track.title || "").trim().toLowerCase();
  return `${artist}|${title}`;
}

export function isExplicitPayload(raw: any): boolean {
  if (!raw) return false;
  if (raw.explicit === true || raw.isExplicit === true) return true;
  if (raw.contentWarning === "explicit" || raw.albums?.[0]?.contentWarning === "explicit") return true;
  const disclaimers = raw.disclaimers || raw.albums?.[0]?.disclaimers;
  if (Array.isArray(disclaimers)) {
    return disclaimers.some((d: unknown) => typeof d === "string" && d.toLowerCase().includes("explicit"));
  }
  return false;
}

export function useExplicitTrackCache(): Record<string, boolean> {
  return useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    () => cacheSnapshot
  );
}

export function isTrackExplicit(
  track?: (Partial<TrackItem> & Pick<TrackItem, "artist">) | null,
  cache: Record<string, boolean> = cacheSnapshot
): boolean {
  if (!track) return false;
  if (typeof track.explicit === "boolean") return track.explicit;
  if (!track.title) return false;
  const key = explicitTrackKey(track);
  if (key in cache) return Boolean(cache[key]);
  const fallbackKey = `${(track.artist || "").split(",")[0].trim().toLowerCase()}|${track.title.trim().toLowerCase()}`;
  if (fallbackKey in cache) return Boolean(cache[fallbackKey]);
  return false;
}

async function flushExplicitQueue() {
  if (flushing) return;
  flushing = true;
  try {
    const ymEntries = Array.from(pendingYmIds.entries());
    pendingYmIds.clear();
    const textEntries = Array.from(pendingTextTracks.entries()).slice(0, 6);
    for (const [k] of textEntries) pendingTextTracks.delete(k);

    const updates: Record<string, boolean> = {};
    let hasUpdates = false;

    for (let i = 0; i < ymEntries.length; i += 50) {
      const chunk = ymEntries.slice(i, i + 50);
      const ids = chunk.map(([id]) => id);
      try {
        const raw = await safeFetch(`https://api.music.yandex.net/tracks?trackIds=${ids.join(",")}`);
        const parsed = JSON.parse(raw);
        const list: any[] = Array.isArray(parsed?.result) ? parsed.result : [];
        const byId = new Map<string, boolean>();
        for (const item of list) {
          if (item?.id != null) {
            byId.set(String(item.id), isExplicitPayload(item));
          }
        }
        for (const [ymId, keys] of chunk) {
          const val = byId.get(ymId);
          if (val !== undefined) {
            for (const k of keys) {
              updates[k] = val;
              hasUpdates = true;
            }
          }
        }
      } catch {}
    }

    if (textEntries.length > 0) {
      await Promise.allSettled(
        textEntries.map(async ([key, { artist, title }]) => {
          try {
            const q = `${artist.split(",")[0].trim()} ${title}`.trim();
            if (!q) return;
            const raw = await safeFetch(
              `https://api.music.yandex.net/search?text=${encodeURIComponent(q)}&type=track&page=0`
            );
            const parsed = JSON.parse(raw);
            const results: any[] = parsed?.result?.tracks?.results || [];
            if (results.length === 0) return;
            const normTitle = title.trim().toLowerCase();
            const match =
              results.find((r) => String(r?.title || "").trim().toLowerCase() === normTitle) || results[0];
            if (match) {
              updates[key] = isExplicitPayload(match);
              hasUpdates = true;
            }
          } catch {}
        })
      );
    }

    if (hasUpdates) {
      saveCache({ ...cacheSnapshot, ...updates });
    }
  } finally {
    flushing = false;
    if (pendingYmIds.size > 0 || pendingTextTracks.size > 0) {
      flushTimer = setTimeout(() => {
        flushTimer = null;
        void flushExplicitQueue();
      }, 150);
    }
  }
}

export function queueExplicitResolve(track?: (Partial<TrackItem> & Pick<TrackItem, "artist">) | null) {
  if (!track || !track.title || typeof track.explicit === "boolean") return;
  if (track.source === "local") return;
  const key = explicitTrackKey(track);
  const textKey = `${(track.artist || "").split(",")[0].trim().toLowerCase()}|${track.title.trim().toLowerCase()}`;
  if (key in cacheSnapshot || textKey in cacheSnapshot) return;
  if (attempted.has(key)) return;
  attempted.add(key);

  const ymId = extractYmTrackId(track);
  if (ymId) {
    const existing = pendingYmIds.get(ymId) || [];
    if (!existing.includes(key)) existing.push(key);
    if (!existing.includes(textKey)) existing.push(textKey);
    pendingYmIds.set(ymId, existing);
  } else if (track.artist) {
    pendingTextTracks.set(textKey, { artist: track.artist, title: track.title });
  } else {
    return;
  }

  if (!flushTimer) {
    flushTimer = setTimeout(() => {
      flushTimer = null;
      void flushExplicitQueue();
    }, 60);
  }
}

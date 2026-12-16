import { useSyncExternalStore } from "react";
import type { TrackItem } from "./audioPlayer";
import { profileStore } from "./profileStore";

const STORAGE_KEY = "soundy_ai_track_marks_v1";
const API_URL = "https://soundy.space/api/ai-tracks";

const AI_TEXT_RE =
  /\b(?:suno|udio|ai[- ]?(?:cover|music|song|track|generated|mix|version))\b|нейросет|нейро[- ]?трек|сделано\s+(?:ии|нейросет)/i;
const AI_DISCLAIMER_RE =
  /ai[_-]?generated|artificial[_-]?intelligence|generated[_-]?by[_-]?ai|\bai\b|нейросет|искусственн|сгенерирован/i;

export function detectAiMetadata(raw: {
  title?: string;
  artist?: string;
  album?: string;
  genre?: string;
  description?: string;
  tags?: unknown;
  disclaimers?: unknown;
}): boolean {
  if (raw.disclaimers) {
    const text = Array.isArray(raw.disclaimers)
      ? raw.disclaimers.map((d) => (typeof d === "string" ? d : JSON.stringify(d))).join(" ")
      : String(raw.disclaimers);
    if (AI_DISCLAIMER_RE.test(text)) return true;
  }
  const fields = [
    raw.title,
    raw.artist,
    raw.album,
    raw.genre,
    raw.description,
    Array.isArray(raw.tags) ? raw.tags.join(" ") : raw.tags ? String(raw.tags) : "",
  ]
    .filter(Boolean)
    .join(" ");
  return AI_TEXT_RE.test(fields);
}

function trackMarkKey(track: { id?: string; source?: string; title: string; artist: string }): string {
  if (track.id) return `${track.source || ""}:${track.id}`.toLowerCase();
  return `${(track.artist || "").trim().toLowerCase()}::${(track.title || "").trim().toLowerCase()}`;
}

function loadMarks(): Record<string, boolean> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

let marksCache: Record<string, boolean> = loadMarks();
const listeners = new Set<() => void>();
let remoteLoaded = false;

function emitChange() {
  for (const fn of listeners) fn();
}

function saveMarks(next: Record<string, boolean>) {
  marksCache = next;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore quota errors
  }
  emitChange();
}

export function syncRemoteAiMarks() {
  if (remoteLoaded) return;
  remoteLoaded = true;
  void fetch(API_URL)
    .then((r) => (r.ok ? r.json() : null))
    .then((data: { keys?: string[] } | null) => {
      if (!data || !Array.isArray(data.keys)) return;
      let changed = false;
      const next = { ...marksCache };
      for (const k of data.keys) {
        if (typeof k === "string" && !(k in next)) {
          next[k] = true;
          changed = true;
        }
      }
      if (changed) saveMarks(next);
    })
    .catch(() => {});
}

export function subscribeAiMarks(listener: () => void): () => void {
  listeners.add(listener);
  syncRemoteAiMarks();
  return () => listeners.delete(listener);
}

export function getAiMarksSnapshot(): Record<string, boolean> {
  return marksCache;
}

export function useAiTrackMarks(): Record<string, boolean> {
  return useSyncExternalStore(subscribeAiMarks, getAiMarksSnapshot);
}

export function isTrackAi(
  track?: Pick<TrackItem, "id" | "source" | "title" | "artist" | "album" | "aiGenerated"> | null,
  marks: Record<string, boolean> = marksCache
): boolean {
  if (!track || !track.title) return false;
  const key = trackMarkKey(track);
  if (key in marks) return Boolean(marks[key]);
  if (track.aiGenerated) return true;
  return detectAiMetadata(track);
}

export function toggleTrackAiMark(
  track: Pick<TrackItem, "id" | "source" | "title" | "artist" | "album" | "aiGenerated">
): boolean {
  const key = trackMarkKey(track);
  const nextVal = !isTrackAi(track);
  saveMarks({ ...marksCache, [key]: nextVal });

  const token = profileStore.getToken?.();
  void fetch(API_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({ key, ai: nextVal, title: track.title, artist: track.artist }),
  }).catch(() => {});

  return nextVal;
}

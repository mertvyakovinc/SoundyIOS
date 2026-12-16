import { isTauri } from "@tauri-apps/api/core";

export interface ShareTrackPayload {
  id?: string;
  source?: string;
  title: string;
  artist: string;
  album?: string;
  cover?: string;
  duration?: string;
  by?: string;
  byAvatar?: string;
  needsResolve?: boolean;
}

function toBase64Url(input: string): string {
  const bytes = new TextEncoder().encode(input);
  let binary = "";
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(encoded: string): string {
  const padded = encoded.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((encoded.length + 3) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

function extractYandexNumericId(track: { id?: string; source?: string }): string | null {
  const raw = String(track.id || "").trim();
  const m = /^(?:ym[:_])?(\d{4,16})$/.exec(raw);
  if (!m) return null;
  if (!track.source || track.source === "ym" || track.source === "yandex") return m[1];
  return null;
}

function extractSoundCloudNumericId(track: { id?: string; source?: string }): string | null {
  const raw = String(track.id || "").trim();
  const m = /^(?:sc[:_])?(\d{4,16})$/.exec(raw);
  if (!m) return null;
  if (track.source === "sc" || raw.startsWith("sc:") || raw.startsWith("sc_")) return m[1];
  return null;
}

function shareBaseUrl(): string {
  const useLocal = !isTauri() && /^https?:$/i.test(window.location.protocol);
  return useLocal ? `${window.location.origin}${window.location.pathname}` : "https://soundy.space/desktop/";
}

export function buildShareUrl(
  track: { id?: string; source?: string; title: string; artist: string; album?: string; cover?: string; duration?: string },
  sharer?: { name?: string; avatar?: string }
): string {
  const url = new URL(shareBaseUrl());
  const by = sharer?.name && sharer.name !== "Гость" ? sharer.name : undefined;

  const ymId = extractYandexNumericId(track);
  if (ymId) {
    url.searchParams.set("t", ymId);
    if (by) url.searchParams.set("b", by);
    return url.toString();
  }

  const scId = extractSoundCloudNumericId(track);
  if (scId) {
    url.searchParams.set("sc", scId);
    if (by) url.searchParams.set("b", by);
    return url.toString();
  }

  const compact: (string | undefined)[] = [
    track.title,
    track.artist,
    track.source || "",
    track.id || "",
    by || "",
  ];
  while (compact.length > 2 && !compact[compact.length - 1]) compact.pop();
  url.searchParams.set("s", toBase64Url(JSON.stringify(compact)));
  return url.toString();
}

export function buildDeepLinkUrl(payload: ShareTrackPayload): string {
  const ymId = extractYandexNumericId(payload);
  if (ymId) {
    return `soundy://track?t=${ymId}`;
  }
  const encoded = toBase64Url(JSON.stringify([
    payload.title,
    payload.artist,
    payload.source || "",
    payload.id || "",
    payload.cover || "",
    payload.by || "",
  ]));
  return `soundy://track?s=${encoded}`;
}

export function parseShareUrl(input = window.location.search): ShareTrackPayload | null {
  try {
    let search = input;
    if (/^[a-z]+:\/\//i.test(input)) {
      const qIdx = input.indexOf("?");
      search = qIdx >= 0 ? input.slice(qIdx) : "";
    }
    const params = new URLSearchParams(search);

    const t = params.get("t");
    if (t && /^\d{4,16}$/.test(t)) {
      return {
        id: t,
        source: "ym",
        title: "Загрузка трека…",
        artist: "Soundy",
        by: params.get("b") || undefined,
        needsResolve: true,
      };
    }

    const sc = params.get("sc");
    if (sc && /^\d{4,16}$/.test(sc)) {
      return {
        id: `sc:${sc}`,
        source: "sc",
        title: "Загрузка трека…",
        artist: "Soundy",
        by: params.get("b") || undefined,
        needsResolve: true,
      };
    }

    const s = params.get("s");
    if (s) {
      const parsed = JSON.parse(fromBase64Url(s)) as Partial<ShareTrackPayload> | string[];
      if (Array.isArray(parsed) && typeof parsed[0] === "string" && parsed[0].trim()) {
        return {
          title: parsed[0],
          artist: parsed[1] || "Неизвестный артист",
          source: parsed[2] || undefined,
          id: parsed[3] || undefined,
          cover: parsed[4] || undefined,
          by: parsed[5] || undefined,
        };
      }
      if (parsed && !Array.isArray(parsed) && typeof parsed.title === "string" && parsed.title.trim()) {
        return {
          id: parsed.id,
          source: parsed.source,
          title: parsed.title,
          artist: parsed.artist || "Неизвестный артист",
          album: parsed.album,
          cover: parsed.cover,
          duration: parsed.duration,
          by: parsed.by,
          byAvatar: parsed.byAvatar,
        };
      }
    }

    const title = params.get("title") || params.get("track");
    if (title) {
      return {
        id: params.get("id") || undefined,
        source: params.get("source") || undefined,
        title,
        artist: params.get("artist") || "Неизвестный артист",
        cover: params.get("cover") || undefined,
        by: params.get("by") || undefined,
      };
    }
  } catch {
    return null;
  }
  return null;
}

export function clearShareUrlParams() {
  try {
    const url = new URL(window.location.href);
    for (const key of ["t", "sc", "b", "s", "title", "track", "artist", "cover", "id", "source", "by"]) {
      url.searchParams.delete(key);
    }
    window.history.replaceState({}, "", url.toString());
  } catch {
    // ignore
  }
}

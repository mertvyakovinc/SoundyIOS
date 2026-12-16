import type { IFormat } from "music-metadata";

const probeBytes = 1024 * 1024;

export interface TrackAudioInfo {
  format: IFormat;
  lossless?: boolean;
  bitrate?: number;
  averageBitrate?: boolean;
}

export function describeTrackAudioSource(source: string, local = false): string | undefined {
  let url: URL;
  try { url = new URL(source); } catch { return; }
  if (local && /^(?:blob:|file:|data:|asset:|tauri:)$/.test(url.protocol)) return "Локальный файл";
  if (!/^https?:$/.test(url.protocol)) return;

  const { hostname, pathname } = url;
  if (hostname === "soundy.space") {
    if (/^\/api\/soundy-relay\/yandex\/audio\/\d+$/.test(pathname)) return "Яндекс Музыка";
    if (pathname === "/api/stream/yt") return "YouTube";
    if (pathname === "/api/stream/sc") return "SoundCloud или YouTube";
    if (pathname === "/api/stream/vk") return "VK Музыка";
  }
  if (/(?:^|\.)googlevideo\.com$/.test(hostname)) return "YouTube";
  if (/(?:^|\.)sndcdn\.com$/.test(hostname)) return "SoundCloud";
  if (/(?:^|\.)vkuseraudio\.net$/.test(hostname)) return "VK Музыка";
  if ((/(?:^|\.)(?:music|storage)\.yandex\.net$/.test(hostname) && pathname.startsWith("/get-mp3/")) ||
      (/(?:^|\.)strm\.yandex\.net$/.test(hostname) && pathname.startsWith("/music-v2/"))) {
    return "Яндекс Музыка";
  }
}

const lossyCodec = /\b(opus|vorbis|aac|mp3|mpeg (?:1|2) layer [123])\b/i;

function audioInfo(format: IFormat, size?: number, playbackDuration?: number): TrackAudioInfo {
  const tracks = format.trackInfo.filter(track => track.audio && track.flagEnabled !== false);
  const audio = tracks.find(track => track.flagDefault) || tracks[0];
  const isFlacTrack = audio?.codecId === "fLaC" || audio?.codecName?.includes("fLaC");
  const effectiveFormat = isFlacTrack && !format.codec ? { ...format, codec: "FLAC" } : format;
  const lossless = isFlacTrack
    ? true
    : lossyCodec.test(effectiveFormat.codec || "") ? false : effectiveFormat.lossless ?? audio?.lossless;
  const bitrate = effectiveFormat.bitrate || audio?.bitrate;
  if (bitrate && Number.isFinite(bitrate) && bitrate > 0) return { format: effectiveFormat, lossless, bitrate };
  if (effectiveFormat.hasVideo || effectiveFormat.trackInfo.some(track => track.video) || tracks.length > 1) return { format: effectiveFormat, lossless };

  const duration = effectiveFormat.containerDuration || effectiveFormat.duration || playbackDuration;
  const average = effectiveFormat.overallBitrate || (size && duration ? size * 8 / duration : undefined);
  return average && Number.isFinite(average) && average > 0
    ? { format: effectiveFormat, lossless, bitrate: average, averageBitrate: true }
    : { format: effectiveFormat, lossless };
}

async function readFullSize(url: string, signal: AbortSignal) {
  try {
    // Content-Range can be hidden by CORS while Content-Length is readable.
    const response = await fetch(url, { signal: AbortSignal.any([signal, AbortSignal.timeout(2500)]) });
    const size = response.status === 200 ? Number(response.headers.get("content-length")) : 0;
    await response.body?.cancel();
    return size || undefined;
  } catch {
    return undefined;
  }
}

function mp4PreMdatEnd(buf: Uint8Array): number | undefined {
  if (buf.byteLength < 12) return undefined;
  const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  const isFtyp = buf[4] === 0x66 && buf[5] === 0x74 && buf[6] === 0x79 && buf[7] === 0x70;
  if (!isFtyp) return undefined;
  let offset = 0;
  let seenMoov = false;
  while (offset + 8 <= buf.byteLength) {
    let size = view.getUint32(offset, false);
    const type = String.fromCharCode(buf[offset + 4], buf[offset + 5], buf[offset + 6], buf[offset + 7]);
    if (size === 1 && offset + 16 <= buf.byteLength) {
      size = Number(view.getBigUint64(offset + 8, false));
    }
    if (type === "moov") seenMoov = true;
    if (type === "mdat" && seenMoov) return offset;
    if (!size || size < 8) break;
    offset += size;
  }
  return undefined;
}

function concatBytes(chunks: Uint8Array[], total: number): Uint8Array {
  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return out;
}

async function readProbeBuffer(body: ReadableStream<Uint8Array>, maxBytes: number): Promise<Uint8Array> {
  const reader = body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (total < maxBytes) {
      const { value, done } = await reader.read();
      if (done || !value?.byteLength) break;
      const take = value.subarray(0, maxBytes - total);
      chunks.push(take);
      total += take.byteLength;
      if (total >= 12) {
        const preview = chunks.length === 1 ? chunks[0] : concatBytes(chunks, total);
        if (mp4PreMdatEnd(preview) !== undefined) break;
      }
    }
  } finally {
    void reader.cancel().catch(() => {});
  }
  return chunks.length === 1 ? chunks[0] : concatBytes(chunks, total);
}

export async function readTrackAudioInfo(url: string, signal: AbortSignal, playbackDuration?: number): Promise<TrackAudioInfo> {
  const { parseBuffer, parseBlob } = await import("music-metadata");
  const options = { skipCovers: true, skipPostHeaders: true };
  if (/^(blob:|data:)/i.test(url)) {
    const response = await fetch(url, { signal });
    const blob = await response.blob();
    return audioInfo((await parseBlob(blob, options)).format, blob.size, playbackDuration);
  }

  // Some streams ignore Range. Limit the body independently so opening the dialog
  // cannot download the whole track or compete with playback for long.
  const response = await fetch(url, { signal, headers: { Range: `bytes=0-${probeBytes - 1}` } });
  if (!response.ok || !response.body) {
    await response.body?.cancel();
    throw new Error("Audio stream unavailable");
  }
  const rawMime = response.headers.get("content-type") || undefined;
  const mimeType = rawMime && !/^(?:application|binary)\/octet-stream\b/i.test(rawMime) ? rawMime : undefined;
  const length = response.status === 206
    ? response.headers.get("content-range")?.match(/\/(\d+)$/)?.[1]
    : response.headers.get("content-length");
  const size = Number(length) || undefined;

  let buffer = await readProbeBuffer(response.body, probeBytes);
  const preMdat = mp4PreMdatEnd(buffer);
  if (preMdat !== undefined) {
    buffer = buffer.subarray(0, preMdat);
  }
  const effectiveMime = preMdat !== undefined && !mimeType ? "audio/mp4" : mimeType;
  const { format } = await parseBuffer(buffer, { mimeType: effectiveMime, size }, options);
  const info = audioInfo(format, size, playbackDuration);
  if (info.bitrate || size || !(format.duration || format.containerDuration || playbackDuration) || !mimeType?.startsWith("audio/")) return info;
  const fullSize = await readFullSize(url, signal);
  return fullSize ? audioInfo(format, fullSize, playbackDuration) : info;
}

export interface LocalTrackMetadata {
  title: string;
  artist: string;
  album: string;
  durationSec?: number;
  cover?: string;
}

async function pictureToCompactCover(data: Uint8Array, format?: string): Promise<string | undefined> {
  const copy = new Uint8Array(data.byteLength);
  copy.set(data);
  const blob = new Blob([copy], { type: format || "image/jpeg" });
  try {
    const bitmap = await createImageBitmap(blob);
    const maxDim = 360;
    const scale = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (ctx) {
      ctx.drawImage(bitmap, 0, 0, width, height);
      bitmap.close();
      return canvas.toDataURL("image/jpeg", 0.85);
    }
    bitmap.close();
  } catch {}
  return URL.createObjectURL(blob);
}

export async function resolveTrackCoverOnline(artist: string, title: string): Promise<string | undefined> {
  const cleanArtist = artist.replace(/Неизвестный исполнитель/gi, "").split(/[,;&/|]/)[0].trim();
  const cleanTitle = title.replace(/Без названия/gi, "").replace(/[\(\[\{].*?[\)\]\}]/g, "").trim();
  const query = `${cleanArtist} ${cleanTitle}`.trim();
  if (!query || query.length < 2) return undefined;
  try {
    const { musicApi } = await import("./musicApi");
    const ymHits = await musicApi.searchYandex(query, "track").catch(() => []);
    const ymCover = ymHits.find(t => t.cover && !t.cover.includes("placeholder.png"))?.cover;
    if (ymCover) return ymCover;
    const scHits = await musicApi.search(query, "sc").catch(() => []);
    const scCover = scHits.find(t => t.cover && !t.cover.includes("placeholder.png"))?.cover;
    if (scCover) return scCover;
  } catch {}
  return undefined;
}

export async function extractLocalTrackMetadata(
  file: File,
  fallbackTitle: string,
  fallbackArtist: string,
  fallbackAlbum: string,
): Promise<LocalTrackMetadata> {
  let title = fallbackTitle;
  let artist = fallbackArtist;
  let album = fallbackAlbum;
  let durationSec: number | undefined;
  let cover: string | undefined;

  try {
    const { parseBlob, selectCover } = await import("music-metadata");
    const parsed = await parseBlob(file, { skipCovers: false });
    if (parsed.common.title?.trim()) title = parsed.common.title.trim();
    if (parsed.common.artist?.trim()) artist = parsed.common.artist.trim();
    else if (parsed.common.artists?.length) artist = parsed.common.artists.join(", ").trim();
    if (parsed.common.album?.trim()) album = parsed.common.album.trim();
    if (parsed.format.duration && Number.isFinite(parsed.format.duration)) {
      durationSec = Math.round(parsed.format.duration);
    }
    const picture = selectCover(parsed.common.picture);
    if (picture?.data?.length) {
      cover = await pictureToCompactCover(picture.data, picture.format);
    }

    const embeddedLyrics = parsed.common.lyrics;
    if (Array.isArray(embeddedLyrics) && embeddedLyrics.length > 0 && artist && title) {
      let syncedLrc = "";
      let plainText = "";
      for (const entry of embeddedLyrics) {
        if (!syncedLrc && Array.isArray(entry.syncText) && entry.syncText.length > 0) {
          syncedLrc = entry.syncText
            .filter(line => typeof line.timestamp === "number" && line.text?.trim())
            .map(line => {
              const totalSec = Math.max(0, (line.timestamp || 0) / 1000);
              const mm = String(Math.floor(totalSec / 60)).padStart(2, "0");
              const ss = (totalSec % 60).toFixed(2).padStart(5, "0");
              return `[${mm}:${ss}] ${line.text.trim()}`;
            })
            .join("\n");
        }
        if (!plainText && entry.text?.trim()) {
          plainText = entry.text.trim();
        }
      }
      if (syncedLrc || plainText) {
        try {
          const { invoke, isTauri } = await import("@tauri-apps/api/core");
          if (isTauri()) {
            void invoke("save_cached_lyrics", {
              artist,
              title,
              syncedLyrics: syncedLrc,
              plainLyrics: plainText,
              source: "embedded",
            }).catch(() => {});
          }
        } catch {}
      }
    }
  } catch {}

  if (!cover) {
    cover = await resolveTrackCoverOnline(artist, title);
  }
  return { title, artist, album, durationSec, cover };
}

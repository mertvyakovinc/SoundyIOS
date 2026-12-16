
import { catalogProvider, catalogTrackId, MUSICBRAINZ_API, resolveCatalogPlayback, trackCatalogProvider } from "./catalogPlayback";
import { detectAiMetadata } from "./aiTrackMarks";
import { getPlayerPreferences, normalizeProxyUrl, subscribePlayerPreferences, trackSearchServiceLimit } from "./playerPreferences";

function yandexVideoFile(value: unknown): string | null {
  if (typeof value !== "string") return null;
  try {
    const url = new URL(value);
    const trusted = url.hostname === "video-preview.s3.yandex.net" ||
      url.hostname === "strm.yandex.ru" || url.hostname.endsWith(".strm.yandex.ru");
    return url.protocol === "https:" && trusted && !url.username && !url.password && !url.port &&
      /\.mp4$/i.test(url.pathname) ? url.href : null;
  } catch {
    return null;
  }
}

const translationLineCache = new Map<string, string>();

async function translateViaGoogle(text: string): Promise<string | null> {
  try {
    const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=ru&dt=t&q=${encodeURIComponent(text)}`;
    const raw = await safeFetch(url);
    const data = JSON.parse(raw);
    if (!Array.isArray(data?.[0])) return null;
    const joined = data[0].map((part: any) => (typeof part?.[0] === "string" ? part[0] : "")).join("");
    return joined.trim() || null;
  } catch {
    return null;
  }
}

export async function translateLyricsBatch(lines: string[]): Promise<string[]> {
  const cleaned = lines.map(l => l.replace(/<[^>]*>/g, "").trim());
  const uniquePending: string[] = [];
  const seen = new Set<string>();

  for (const line of cleaned) {
    if (!line || seen.has(line) || translationLineCache.has(line)) continue;
    const cyrillic = (line.match(/[\u0400-\u04FF]/g) || []).length;
    if (cyrillic > line.length * 0.35) {
      translationLineCache.set(line, line);
      continue;
    }
    seen.add(line);
    uniquePending.push(line);
  }

  // Group unique lines into <= 1400-char encoded batches and translate in parallel
  const batches: string[][] = [];
  let current: string[] = [];
  let currentLen = 0;
  for (const line of uniquePending) {
    if (current.length >= 20 || (current.length > 0 && currentLen + line.length + 1 > 900)) {
      batches.push(current);
      current = [];
      currentLen = 0;
    }
    current.push(line);
    currentLen += line.length + 1;
  }
  if (current.length > 0) batches.push(current);

  await Promise.all(
    batches.map(async (batch) => {
      const joined = batch.join("\n");
      const googleResult = await translateViaGoogle(joined);
      if (googleResult) {
        const parts = googleResult.split(/\r?\n/).map(s => s.trim());
        if (parts.length === batch.length) {
          batch.forEach((src, i) => translationLineCache.set(src, parts[i] || src));
          return;
        }
      }
      // Fallback: parallel per-line Google Translate (chunks of 8)
      for (let i = 0; i < batch.length; i += 8) {
        await Promise.all(
          batch.slice(i, i + 8).map(async (src) => {
            const tr = await translateViaGoogle(src);
            translationLineCache.set(src, tr || src);
          }),
        );
      }
    }),
  );

  return cleaned.map(line => (line ? (translationLineCache.get(line) ?? line) : ""));
}

// Universal text translator for lyrics and artist biographies (Google Translate only)
export async function translateToRussian(text: string): Promise<string> {
  if (!text || !text.trim()) return "";
  const clean = text.replace(/<[^>]*>/g, "").trim();
  const cached = translationLineCache.get(clean);
  if (cached) return cached;

  // If already predominantly Cyrillic, return as is
  const cyrillic = (clean.match(/[\u0400-\u04FF]/g) || []).length;
  if (cyrillic > clean.length * 0.35) {
    return clean;
  }

  try {
    const chunks: string[] = [];
    if (clean.length > 900) {
      const sentences = clean.split(/(?<=[.?!])\s+/);
      let cur = "";
      for (const s of sentences) {
        if ((cur + " " + s).length > 900) {
          if (cur) chunks.push(cur);
          cur = s;
        } else {
          cur = cur ? `${cur} ${s}` : s;
        }
      }
      if (cur) chunks.push(cur);
    } else {
      chunks.push(clean);
    }

    const translatedParts = await Promise.all(
      chunks.map(async (chunk) => (await translateViaGoogle(chunk)) || chunk),
    );
    const result = translatedParts.join(" ").trim() || clean;
    translationLineCache.set(clean, result);
    return result;
  } catch (err) {
    console.warn("[Translate] Translation error:", err);
  }

  return clean;
}

// Soundy Universal API Client (Yandex Music, SoundCloud, YouTube, Lyrics, Local Playlists)
import { invoke, isTauri } from "@tauri-apps/api/core";
import { getTrackKey, type TrackItem } from "./audioPlayer";
import { accountStorageKey } from "./profileStore";
import { USER_CURATED_ARTISTS } from "./tasteProfile";

export type MusicApiTrack = TrackItem;

export interface YandexChartEntry {
  rank: number;
  trend: "up" | "down" | "same";
  track: TrackItem;
  artists: Array<{ id?: string; name: string; cover?: string }>;
  album?: { id?: string; title: string; artist: string; cover: string };
}

export interface YandexPlaylistPreview {
  id: string;
  title: string;
  author: string;
  cover: string;
  trackCount: number;
  uid?: string | number;
  kind?: string | number;
}

export interface UserPlaylist {
  Id: string;
  Title: string;
  Author?: string;
  Description?: string;
  CoverUrl?: string;
  Color?: string;
  Tracks: Array<{
    Id: string;
    Title: string;
    Artist: string;
    Album?: string;
    DurationStr?: string;
    CoverUrl?: string;
    AudioUrl?: string;
    Source?: string;
    IsLiked?: boolean;
  }>;
}


export interface ArtistInfo {
  id: string;
  name: string;
  img?: string;
  avatar?: string;
  subscribers?: string;
  fans?: number;
  albums?: number;
  trackCount?: number;
  tracksCount?: string;
  releasesCount?: string;
  tags?: string[];
  bio?: string;
  source?: string;
}

export interface PresaveItem {
  id: string;
  artist: string;
  artistAvatar?: string;
  title: string;
  cover: string;
  date: string;
  releaseAt?: string;
  type: string;
}

export interface ArtistRelease {
  id?: string;
  source?: string;
  title: string;
  artist?: string;
  cover?: string;
  img?: string;
  year?: string;
  date?: string;
  type: "album" | "single" | "ep";
  typeLabel: string;
  tracks?: TrackItem[];
}

export interface RelatedArtist {
  id?: string;
  name: string;
  img?: string;
  avatar?: string;
  fans?: number;
}

export interface ArtistPageData {
  catalogOnly?: boolean;
  appearances?: ArtistRelease[];
  upcoming?: PresaveItem[];
  info: ArtistInfo;
  top: TrackItem[];
  releases: ArtistRelease[];
  related: RelatedArtist[];
  tags: string[];
}

export interface LyricsData {
  plainLyrics?: string;
  syncedLyrics?: string;
  synced?: boolean;
  instrumental?: boolean;
  source?: string;
}

type LyricsTrack = Pick<TrackItem, "id" | "source" | "artist" | "title" | "durationSec">;
const lyricsCache = new Map<string, { data: LyricsData | null; expires: number }>();
const pendingLyrics = new Map<string, Promise<LyricsData | null>>();
let lyricsScope = "";
let lyricsGeneration = 0;

const fetchCache = new Map<string, { data: string; timestamp: number }>();
const pendingFetches = new Map<string, Promise<string>>();
const directStreamCache = new Map<string, { url: string | null; expires: number }>();
const pendingDirectStreams = new Map<string, Promise<string | null>>();
const losslessStreamCache = new Map<string, { url: string | null; expires: number }>();
let cacheGeneration = 0;
let nextMusicBrainzRequest = 0;
let yandexTokenRejected = false;
let lastCheckedYandexToken = "";

function trimRequestCache() {
  const limit = getPlayerPreferences().requestCacheLimit;
  while (fetchCache.size > limit) {
    const oldest = fetchCache.keys().next();
    if (oldest.done) break;
    fetchCache.delete(oldest.value);
  }
}
subscribePlayerPreferences(trimRequestCache);

function cachedText(key: string, load: () => Promise<string>): Promise<string> {
  const cached = fetchCache.get(key);
  if (cached && Date.now() - cached.timestamp < 300_000) {
    return Promise.resolve(cached.data);
  }
  const pending = pendingFetches.get(key);
  if (pending) return pending;

  const generation = cacheGeneration;
  const request = load().then((data) => {
    if (data && generation === cacheGeneration) {
      fetchCache.delete(key);
      fetchCache.set(key, { data, timestamp: Date.now() });
      trimRequestCache();
    }
    return data;
  }).finally(() => pendingFetches.delete(key));

  pendingFetches.set(key, request);
  return request;
}

function isValidYandexApiPayload(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.startsWith("<")) return false;
  try {
    const parsed = JSON.parse(trimmed);
    return Boolean(parsed && typeof parsed === "object" && "result" in parsed && !parsed.error);
  } catch {
    return false;
  }
}

const soundyRelay = "https://soundy.space/api/soundy-relay/yandex";

async function fetchYandexThroughSoundy(target: URL): Promise<string> {
  const query = new URLSearchParams({ path: target.pathname + target.search });
  const response = await fetch(soundyRelay + "?" + query, {
    credentials: "omit", redirect: "error", signal: AbortSignal.timeout(15000),
  });
  if (response.status === 451) throw new Error("Яндекс Музыка недоступна с сервера Soundy (HTTP 451).");
  if (!response.ok) throw new Error("Прокси Soundy: HTTP " + response.status);
  const data = await response.text();
  if (!isValidYandexApiPayload(data)) throw new Error("Прокси Soundy вернул неверный ответ.");
  return data;
}

export function safeFetch(url: string): Promise<string> {
  if (getPlayerPreferences().soundyProxy && /^https:\/\/api\.music\.yandex\.(net|ru)\//.test(url)) {
    const target = new URL(url);
    if (!target.pathname.endsWith("/lyrics")) {
      return cachedText("soundy-relay:" + url, () => fetchYandexThroughSoundy(target));
    }
  }
  return cachedText(url, async () => {
    const prefs = getPlayerPreferences();
    const proxyUrl = prefs.proxyUrl || null;
    const isYandexApi = url.startsWith("https://api.music.yandex.net/") || url.startsWith("https://api.music.yandex.ru/");
    const rawToken = prefs.yandexToken?.trim() || "";
    if (rawToken !== lastCheckedYandexToken) {
      lastCheckedYandexToken = rawToken;
      yandexTokenRejected = false;
    }
    const yandexToken = isYandexApi && rawToken && !yandexTokenRejected
      ? rawToken.replace(/^OAuth\s+/i, "").trim()
      : "";

    const musicBrainz = url.startsWith(MUSICBRAINZ_API);
    if (musicBrainz) {
      const now = Date.now();
      const start = Math.max(now, nextMusicBrainzRequest);
      nextMusicBrainzRequest = start + 1100;
      if (start > now) await new Promise(resolve => setTimeout(resolve, start - now));
    }

    const attemptFetch = async (targetUrl: string, token: string): Promise<string> => {
      const authHeader = isYandexApi && token ? `Authorization: OAuth ${token}` : null;
      if (isTauri()) {
        try {
          const data = await invoke<string>("proxy_fetch", { url: targetUrl, proxyUrl, authHeader });
          if (data?.trim()) {
            if (isYandexApi && !isValidYandexApiPayload(data)) {
              throw new Error("Invalid Yandex API response");
            }
            return data;
          }
        } catch (error) {
          if (proxyUrl || (musicBrainz && !String(error).includes("not available on Android"))) throw error;
          // Some platforms don't have the native proxy.
        }
      }

      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), isYandexApi ? 10000 : 8000);
      try {
        const headers: Record<string, string> = {};
        if (isYandexApi && token) {
          headers["Authorization"] = `OAuth ${token}`;
        }
        const response = await fetch(targetUrl, { signal: controller.signal, headers });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const text = await response.text();
        if (isYandexApi && !isValidYandexApiPayload(text)) {
          throw new Error("Invalid Yandex API response");
        }
        return text;
      } finally {
        clearTimeout(timeout);
      }
    };

    try {
      return await attemptFetch(url, yandexToken);
    } catch (err) {
      if (!isYandexApi) throw err;

      // If an expired/invalid OAuth token caused 401 on a public Yandex endpoint, retry without token.
      if (yandexToken) {
        try {
          const publicData = await attemptFetch(url, "");
          yandexTokenRejected = true;
          return publicData;
        } catch {}
      }

      // Mirror fallback (.net <-> .ru) after a brief backoff for transient edge/TLS drops.
      await new Promise(resolve => setTimeout(resolve, 350));
      const mirrorUrl = url.startsWith("https://api.music.yandex.net/")
        ? url.replace("https://api.music.yandex.net/", "https://api.music.yandex.ru/")
        : url.replace("https://api.music.yandex.ru/", "https://api.music.yandex.net/");
      try {
        return await attemptFetch(mirrorUrl, "");
      } catch {
        return await attemptFetch(url, "");
      }
    }
  });
}

// Decode HTML entities from VK API responses
function unescapeVkHtml(str: string): string {
  if (!str) return "";
  return str
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#039;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/&#x2F;/g, "/")
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(parseInt(code, 10)));
}

// Normalize text for exact matching
export function normalizeSearchText(text: string): string {
  return (text || "")
    .toLowerCase()
    .replace(/ё/g, "е")
    .replace(/[\(\)\[\]\{\}\-_,.:;!?'"/\\+]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function isNamedSearchArtist(name: string): boolean {
  const clean = normalizeSearchText(name);
  return Boolean(clean) && !/^(?:unknown(?: artist)?|неизвест(?:ен|на|но|ный(?: исполнитель| артист)?)|n a|various artists|разные исполнители)$/.test(clean);
}

function searchArtistKey(track: TrackItem): string {
  if (isNamedSearchArtist(track.artist)) return normalizeSearchText(track.artist);
  return (track.artists ?? []).filter(isNamedSearchArtist).map(normalizeSearchText).join(" ");
}

function deduplicateSearchTracks(tracks: TrackItem[]): TrackItem[] {
  const seen = new Set<ReturnType<typeof getTrackKey>>();
  const durations = new Map<string, number[]>();
  return tracks.filter(track => {
    const id = getTrackKey(track);
    if (seen.has(id)) return false;
    seen.add(id);

    const artist = searchArtistKey(track);
    const title = normalizeSearchText(track.title);
    const seconds = track.durationSec;
    if (!artist || !title || !seconds || seconds <= 0) return true;
    const key = JSON.stringify([artist, title, catalogProvider(track.source)]);
    const existing = durations.get(key);
    if (existing?.some(value => Math.abs(value - seconds) <= 3)) return false;
    if (existing) existing.push(seconds);
    else durations.set(key, [seconds]);
    return true;
  });
}

// Exact relevance ranking across all platforms (VK, Yandex, SoundCloud, YouTube)
export function computeSearchRelevance(track: TrackItem, query: string): number {
  const normQuery = normalizeSearchText(query);
  if (!normQuery) return 0;

  const normTitle = normalizeSearchText(track.title || "");
  const normArtist = searchArtistKey(track);
  const fullTrackText = `${normArtist} ${normTitle}`.trim();
  const reversedTrackText = `${normTitle} ${normArtist}`.trim();

  let score = normArtist ? 0 : -400;

  // 1. Exact full match: query matches "artist title", "title artist", "title", or "artist"
  if (normArtist && (fullTrackText === normQuery || reversedTrackText === normQuery)) {
    score += 1500;
  } else if (normTitle === normQuery) {
    score += 1100;
  } else if (normArtist === normQuery) {
    score += 800;
  }

  // 2. Exact match at start of title or artist
  if (normTitle.startsWith(normQuery)) {
    score += 500;
  }
  if (normArtist.startsWith(normQuery)) {
    score += 400;
  }

  // 3. Substring match
  if (normTitle.includes(normQuery)) {
    score += 350;
  }
  if (normArtist.includes(normQuery)) {
    score += 250;
  }

  // 4. Token-level matching (individual words in query)
  const queryTokens = normQuery.split(" ").filter(t => t.length > 0);
  let allTokensFound = true;
  let titleTokensFound = 0;
  let artistTokensFound = 0;

  for (const token of queryTokens) {
    const inTitle = normTitle.includes(token);
    const inArtist = normArtist.includes(token);
    if (inTitle) titleTokensFound++;
    if (inArtist) artistTokensFound++;
    if (!inTitle && !inArtist) {
      allTokensFound = false;
    }
  }

  if (allTokensFound && queryTokens.length > 1) {
    score += 600;
  }
  score += titleTokensFound * 120;
  score += artistTokensFound * 90;

  // 5. Unwanted modifier penalty (remix, slowed, sped up, bass boost, edit, cover, karaoke)
  // ONLY penalize if the user didn't explicitly search for them!
  const modifiers = [
    "remix", "ремикс", "slowed", "slow", "reverb", "sped up", "speed up",
    "speed", "bass boost", "bassboosted", "bass", "edit", "cover", "кавер",
    "instrumental", "инструментал", "karaoke", "караоке", "tribute",
    "mashup", "микс", "mix", "flip", "bootleg", "nightcore", "ringtone",
    "extended", "slow version", "orchestral", "8d", "guitar cover", "piano cover"
  ];

  for (const mod of modifiers) {
    const queryHasMod = normQuery.includes(mod);
    const trackHasMod = normTitle.includes(mod) || normArtist.includes(mod);
    if (trackHasMod) {
      if (queryHasMod) {
        score += 200; // User explicitly wanted this modifier!
      } else {
        score -= 300; // Unwanted remix/slowed/edit!
      }
    }
  }

  // 6. Title length penalty (prevents unrelated 100-character spam titles)
  const extraLength = Math.max(0, normTitle.length - normQuery.length);
  if (extraLength > 25) {
    score -= Math.min(200, Math.floor((extraLength - 25) * 3));
  }

  // 7. Source reliability bonus
  // Official services like Yandex Music, VK, Deezer have curated titles without YouTube garbage text
  if (track.source === "ym" || track.source === "vk" || track.source === "am" || track.source === "zvuk") {
    score += 80;
  }

  // 8. Presence of high-quality cover art
  if (track.cover && !track.cover.includes("placeholder")) {
    score += 20;
  }

  return score;
}

export function isValidAvatarUrl(url?: string): boolean {
  if (!url || typeof url !== "string") return false;
  const u = url.trim();
  if (!u || u === "/assets/placeholder.png" || u.includes("placeholder")) return false;
  if (u.includes("d41d8cd98f00b204e9800998ecf8427e") || u.includes("9e5c981d0c1344d8fb8f8260d88c2c06")) return false;
  return true;
}

export function waveTrackKey(artist: string, title: string) {
  const cleanTitle = title.replace(/\s*[\[(](?:feat\.?|ft\.?)\s+[^)\]]+[\])]/gi, "");
  const normalize = (value: string) => value.normalize("NFKC").toLowerCase().replace(/ё/g, "е").replace(/[^\p{L}\p{N}]+/gu, "");
  return normalize(artist.split(/,|&|\bfeat\.?\s|\bft\.?\s/i)[0]) + ":" + normalize(cleanTitle);
}

function waveArtistKey(name: string) {
  return name.normalize("NFKC").toLowerCase().replace(/\s+/g, " ").trim();
}

function waveArtistCredits(artist: string) {
  return artist.split(/,|\s+[([]?(?:feat\.?|ft\.?|featuring)\s+/i).map(name => name.trim());
}

function antiClusterShuffle(items: TrackItem[]): TrackItem[] {
  if (!items || items.length <= 1) return items || [];
  const groups: Record<string, TrackItem[]> = {};
  for (const item of items) {
    const art = (item.artist || "Unknown").split(/,|&|\bfeat\.?|\bft\.?/i)[0].trim().toLowerCase();
    if (!groups[art]) groups[art] = [];
    groups[art].push(item);
  }
  Object.values(groups).forEach(arr => arr.sort(() => 0.5 - Math.random()));
  const sortedGroups = Object.values(groups).sort((a, b) => b.length - a.length);

  const result: TrackItem[] = [];
  let lastArtist = "";
  let remaining = items.length;

  while (remaining > 0) {
    let pickedIdx = sortedGroups.findIndex(
      g => g.length > 0 && (g[0].artist || "").split(/,|&|\bfeat\.?|\bft\.?/i)[0].trim().toLowerCase() !== lastArtist
    );
    if (pickedIdx === -1) {
      pickedIdx = sortedGroups.findIndex(g => g.length > 0);
    }
    if (pickedIdx === -1) break;

    const picked = sortedGroups[pickedIdx].shift()!;
    result.push(picked);
    lastArtist = (picked.artist || "").split(/,|&|\bfeat\.?|\bft\.?/i)[0].trim().toLowerCase();
    remaining--;
    sortedGroups.sort((a, b) => b.length - a.length);
  }
  return result;
}

function yandexArtwork(uri: unknown, size = 600): string {
  if (typeof uri !== "string" || !uri.trim()) return "";
  try {
    const raw = uri.trim().replace(/%%/g, size + "x" + size);
    const url = new URL(raw.startsWith("//") ? "https:" + raw : /^https?:\/\//i.test(raw) ? raw : "https://" + raw);
    if (!/(^|\.)(yandex\.(?:net|ru)|yastatic\.net)$/.test(url.hostname)) return "";
    url.protocol = "https:";
    return url.href;
  } catch {
    return "";
  }
}

function yandexRelatedArtists(items: unknown): RelatedArtist[] {
  return (Array.isArray(items) ? items : [])
    .filter(item => /^\d{1,15}$/.test(String(item?.id)) && item.name)
    .map(item => ({ id: String(item.id), name: item.name, avatar: yandexArtwork(item.cover?.uri || item.ogImage, 400) }));
}

function yandexReleaseType(album: any): ArtistRelease["type"] {
  const type = String(album.type || album.metaType || "").toLowerCase();
  if (type === "ep") return "ep";
  if (type === "single" || Number(album.trackCount) === 1) return "single";
  return "album";
}

function yandexReleaseDate(value: unknown): string {
  if (typeof value !== "string") return "";
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const time = Date.parse(value);
  return Number.isFinite(time) ? new Date(time + 3 * 3600_000).toISOString().slice(0, 10) : "";
}

function yandexToday() {
  return new Date(Date.now() + 3 * 3600_000).toISOString().slice(0, 10);
}

function yandexIsFutureRelease(value: unknown): boolean {
  const date = yandexReleaseDate(value);
  if (!date) return false;
  if (date !== yandexToday() || value === date) return date > yandexToday();
  return typeof value === "string" && Date.parse(value) > Date.now();
}

function yandexNames(values: unknown): string[] {
  return Array.isArray(values) ? values.map(item => typeof item?.name === "string" ? item.name.trim() : "").filter(Boolean) : [];
}

function yandexRelease(album: any, artistName: string): ArtistRelease | null {
  const id = String(album?.id ?? "");
  if (!/^\d{1,15}$/.test(id) || typeof album.title !== "string" || !album.title.trim()) return null;
  const type = yandexReleaseType(album);
  const date = yandexReleaseDate(album.releaseDate);
  return {
    id: "ym:" + id, source: "ym", title: album.title,
    artist: yandexNames(album.artists).join(", ") || artistName,
    cover: yandexArtwork(album.coverUri || album.ogImage),
    date, year: date.slice(0, 4) || (album.year ? String(album.year) : undefined), type,
    typeLabel: type === "single" ? "Сингл" : type === "ep" ? "EP" : "Альбом",
  };
}

function yandexPresaves(brief: any, albums: any[] = []): PresaveItem[] {
  const artist = brief?.artist;
  if (!artist?.id || !artist.name) return [];
  const announced = brief.upcomingAlbum;
  const candidates = [announced, ...albums.filter(album => yandexIsFutureRelease(album?.releaseDate))];
  const seen = new Set<string>();
  const result: PresaveItem[] = [];
  for (const album of candidates) {
    if (typeof album?.title !== "string" || !album.title.trim()) continue;
    const date = yandexReleaseDate(album.releaseDate);
    if (date && !yandexIsFutureRelease(album.releaseDate)) continue;
    const id = "ym_presave_" + (album.id || artist.id + "_" + normalizeSearchText(album.title));
    if (seen.has(id)) continue;
    seen.add(id);
    const type = yandexReleaseType(album);
    const avatar = yandexArtwork(artist.cover?.uri || artist.ogImage, 400);
    result.push({
      id, title: album.title, date, releaseAt: date ? album.releaseDate : undefined,
      artist: yandexNames(album.artists).join(", ") || artist.name,
      artistAvatar: avatar,
      cover: yandexArtwork(album.coverUri || album.ogImage) || avatar,
      type: type === "single" ? "Сингл" : type === "ep" ? "EP" : "Альбом",
    });
  }
  return result.sort((first, second) => (first.date || "9999").localeCompare(second.date || "9999"));
}



export interface GeniusVerseSection {
  header: string;
  artist: string | null;
  lines: string[];
}

const geniusSectionsCache = new Map<string, Promise<GeniusVerseSection[]>>();

function extractGeniusSectionsFromHtml(html: string): GeniusVerseSection[] {
  if (!html || typeof DOMParser === "undefined") return [];
  const doc = new DOMParser().parseFromString(html, "text/html");
  const containers = doc.querySelectorAll('[data-lyrics-container="true"]');
  if (containers.length === 0) return [];

  const rawLines: string[] = [];
  for (const container of Array.from(containers)) {
    const clone = container.cloneNode(true) as HTMLElement;
    clone.querySelectorAll("br").forEach(br => br.replaceWith("\n"));
    const text = clone.textContent || "";
    for (const line of text.split(/\r?\n/)) {
      rawLines.push(line.trim());
    }
    rawLines.push("");
  }

  const sections: GeniusVerseSection[] = [];
  let current: GeniusVerseSection = { header: "", artist: null, lines: [] };
  const flush = () => {
    if (current.lines.length > 0 || current.header) {
      sections.push(current);
    }
  };

  for (const line of rawLines) {
    if (!line) continue;
    const headerMatch = line.match(/^\[([^\]]+)\]$/);
    if (headerMatch) {
      flush();
      const header = headerMatch[1].trim();
      const colonIdx = header.indexOf(":");
      const artist = colonIdx >= 0 ? header.slice(colonIdx + 1).trim() || null : null;
      current = { header, artist, lines: [] };
      continue;
    }
    current.lines.push(line);
  }
  flush();
  return sections.filter(s => s.lines.length > 0);
}

export const musicApi = {
  async testSoundyProxy(): Promise<void> {
    await fetchYandexThroughSoundy(new URL("https://api.music.yandex.net/search?text=Soundy&type=artist&page=0"));
  },
  async testProxy(value: string): Promise<string> {
    if (!isTauri()) throw new Error("Проверка прокси доступна в приложении Soundy для Windows.");
    const proxyUrl = normalizeProxyUrl(value);
    if (!proxyUrl) throw new Error("Сначала укажи адрес прокси.");
    const contentType = await invoke<string>("proxy_fetch", {
      url: "https://example.com/",
      head: true,
      proxyUrl,
    });
    if (!contentType?.trim()) throw new Error("Прокси не вернул ответ.");
    return contentType;
  },
  async saveNetworkProxy(value: string): Promise<void> {
    if (!isTauri()) throw new Error("Настройка прокси доступна в приложении Soundy для Windows.");
    const proxyUrl = normalizeProxyUrl(value);
    await invoke<void>("save_network_proxy", { proxyUrl: proxyUrl || null });
  },
  clearRequestCache() {
    cacheGeneration += 1;
    fetchCache.clear();
    lyricsGeneration += 1;
    lyricsCache.clear();
    pendingLyrics.clear();
  },
  // Load real user playlists from %LOCALAPPDATA%\Soundy\playlists.json via Tauri command
  async loadUserPlaylists(): Promise<UserPlaylist[]> {
    try {
      const raw = await invoke<string>("get_user_playlists");
      if (raw && raw.trim().startsWith("[")) {
        return JSON.parse(raw);
      }
    } catch (err) {
      console.warn("[Soundy API] Failed to load local playlists via Tauri invoke:", err);
    }
    return [];
  },

  // Helper to format raw Yandex Music API track into TrackItem
  formatYmTrack(t: any, index?: number): TrackItem {
    const rawCover = t.coverUri
      || t.ogImage
      || t.cover?.uri
      || t.albums?.[0]?.coverUri
      || t.albums?.[0]?.cover?.uri
      || t.album?.coverUri
      || t.album?.cover?.uri
      || t.artists?.[0]?.cover?.uri;
    const cover = rawCover
      ? (rawCover.startsWith("http") ? rawCover : `https://${rawCover}`).replace("%%", "400x400")
      : "/assets/placeholder.png";

    const artists = Array.isArray(t.artists)
      ? t.artists.map((a: any) => a.name).filter(Boolean).join(", ")
      : (typeof t.artist === "string" ? t.artist : "Неизвестный исполнитель");

    const sec = t.durationMs ? Math.round(t.durationMs / 1000) : (t.duration || 180);
    const minStr = `${Math.floor(sec / 60)}:${(sec % 60).toString().padStart(2, "0")}`;
    const trackId = String(t.id || t.realId || "").replace(/^ym:/, "");
    const albumId = t.albums?.[0]?.id;
    const page = /^\d+$/.test(trackId) && albumId
      ? `https://music.yandex.ru/album/${albumId}/track/${trackId}`
      : "";

    const albumTitle = Array.isArray(t.albums) && t.albums[0]?.title ? t.albums[0].title : (t.album || "");
    const rawDisclaimers = t.disclaimers || t.albums?.[0]?.disclaimers;
    const isExplicit = Boolean(
      t.explicit ||
      t.isExplicit ||
      t.contentWarning === "explicit" ||
      (Array.isArray(rawDisclaimers) && rawDisclaimers.some((d: unknown) => typeof d === "string" && d.toLowerCase().includes("explicit")))
    );
    const aiGenerated = detectAiMetadata({
      title: t.title,
      artist: artists,
      album: albumTitle,
      disclaimers: rawDisclaimers || t.contentWarning,
      tags: t.tags,
    }) || undefined;

    return {
      id: trackId ? `ym:${trackId}` : undefined,
      num: (index ?? 0) + 1,
      title: t.title || "Без названия",
      artist: artists || "Неизвестный исполнитель",
      artists: Array.isArray(t.artists) ? t.artists.map(a => a.name).filter(Boolean) : undefined,
      album: albumTitle,
      duration: minStr,
      durationSec: sec,
      cover,
      coverUrl: cover,
      audioUrl: t.audioUrl || t.url || page,
      aiGenerated,
      explicit: isExplicit || undefined,
      source: "ym",
      liked: false,
    };
  },

  getCachedYandexDirectStream(trackId: string): string | null {
    if (getPlayerPreferences().soundyProxy && /^\d{1,15}$/.test(trackId)) {
      return soundyRelay + "/audio/" + trackId;
    }
    const cached = directStreamCache.get(trackId);
    return cached && cached.expires > Date.now() ? cached.url : null;
  },

  invalidateYandexDirectStream(trackId: string): void {
    directStreamCache.delete(trackId);
  },

  async getYandexDirectStream(trackId: string): Promise<string | null> {
    if (!isTauri() || !/^\d+$/.test(trackId)) return null;
    if (getPlayerPreferences().soundyProxy) return this.getCachedYandexDirectStream(trackId);
    const cached = directStreamCache.get(trackId);
    if (cached && cached.expires > Date.now()) return cached.url;
    const pending = pendingDirectStreams.get(trackId);
    if (pending) return pending;
    const request = invoke<string>("resolve_yandex_stream", {
      trackId,
      proxyUrl: getPlayerPreferences().proxyUrl || null,
      yandexToken: getPlayerPreferences().yandexToken || null,
    })
      .then(url => url?.startsWith("https://") ? url : null)
      .catch(() => null)
      .then(url => {
        directStreamCache.delete(trackId);
        directStreamCache.set(trackId, { url, expires: Date.now() + (url ? 75_000 : 3_000) });
        if (directStreamCache.size > 100) directStreamCache.delete(directStreamCache.keys().next().value);
        return url;
      })
      .finally(() => pendingDirectStreams.delete(trackId));
    pendingDirectStreams.set(trackId, request);
    return request;
  },

  getCachedLosslessStream(artist: string, title: string, quality?: string): string | null {
    const key = `${artist.trim().toLowerCase()}:::${title.trim().toLowerCase()}:::${quality || "4k"}`;
    const cached = losslessStreamCache.get(key);
    return cached && cached.expires > Date.now() ? cached.url : null;
  },

  async getLosslessStream(artist: string, title: string, quality?: string): Promise<string | null> {
    if (!isTauri() || !artist || !title) return null;
    const key = `${artist.trim().toLowerCase()}:::${title.trim().toLowerCase()}:::${quality || "4k"}`;
    const cached = losslessStreamCache.get(key);
    if (cached && cached.expires > Date.now()) return cached.url;
    try {
      const url = await invoke<string>("resolve_lossless_stream", { artist, title, quality });
      if (url?.startsWith("https://")) {
        losslessStreamCache.set(key, { url, expires: Date.now() + 300_000 });
        return url;
      }
    } catch {}
    return null;
  },

  async getYandexTrack(trackId: string): Promise<TrackItem | null> {
    if (!/^\d+$/.test(trackId)) return null;
    try {
      const raw = await safeFetch(`https://api.music.yandex.net/tracks/${trackId}`);
      const track = JSON.parse(raw).result?.find((item: any) => String(item.id) === trackId);
      return track ? this.formatYmTrack(track) : null;
    } catch {
      return null;
    }
  },

  async getYandexVideoBackground(trackId: string): Promise<string | null> {
    if (!/^\d{1,15}$/.test(trackId)) return null;
    try {
      const { result } = JSON.parse(await safeFetch(`https://api.music.yandex.net/tracks/${trackId}`));
      const track = Array.isArray(result) ? result.find(item => String(item?.id) === trackId) : undefined;
      const shot = yandexVideoFile(track?.backgroundVideoUri);
      if (shot) return shot;
      const clipIds = Array.isArray(track?.clipIds)
        ? track.clipIds.map(String).filter((id: string) => /^\d{1,20}$/.test(id)).slice(0, 5) : [];
      if (!clipIds.length) return null;
      const query = new URLSearchParams({ clipIds: clipIds.join(",") });
      const clips = JSON.parse(await safeFetch(`https://api.music.yandex.net/clips?${query}`)).result;
      if (!Array.isArray(clips)) return null;
      for (const clip of clips) {
        if (!clipIds.includes(String(clip?.clipId)) || !Array.isArray(clip.trackIds) ||
            !clip.trackIds.some((id: unknown) => String(id) === trackId)) continue;
        const preview = yandexVideoFile(clip.previewUrl);
        if (preview) return preview;
      }
    } catch { /* The regular artwork remains available when the video request fails. */ }
    return null;
  },

  async getYandexChart(region: "world" | "russia" = "world"): Promise<YandexChartEntry[]> {
    try {
      const raw = await safeFetch(`https://api.music.yandex.net/landing3/chart/${region}`);
      const data = JSON.parse(raw);
      const chart = data.result?.chart || data.result || {};
      const items = chart.tracks || data.result?.tracks || [];
      if (!Array.isArray(items)) return [];

      const coverUrl = (value: any): string => {
        const uri = typeof value === "string" ? value : value?.uri || value?.coverUri || value?.prefix || "";
        if (!uri) return "";
        return (uri.startsWith("http") ? uri : `https://${uri}`).replace("%%", "400x400");
      };

      return items.map((item: any, index: number): YandexChartEntry => {
        const rawTrack = item.track || item;
        const track = this.formatYmTrack(rawTrack, index);
        const rawArtists = Array.isArray(rawTrack.artists) ? rawTrack.artists : [];
        const artists = rawArtists
          .map((artist: any) => ({
            id: artist.id ? String(artist.id) : undefined,
            name: String(artist.name || "").trim(),
            cover: coverUrl(artist.cover?.uri || artist.cover || artist.ogImage || artist.coverUri) || track.cover,
          }))
          .filter((artist: { name: string }) => artist.name);
        const rawAlbum = rawTrack.albums?.[0] || (typeof rawTrack.album === "object" ? rawTrack.album : null);
        const albumTitle = String(rawAlbum?.title || (typeof rawTrack.album === "string" ? rawTrack.album : "")).trim();
        const albumCover = coverUrl(rawAlbum?.coverUri || rawAlbum?.cover?.uri || rawAlbum?.cover || rawAlbum?.ogImage) || track.cover || "";
        const album = albumTitle
          ? {
              id: rawAlbum?.id ? String(rawAlbum.id) : undefined,
              title: albumTitle,
              artist: track.artist,
              cover: albumCover,
            }
          : undefined;
        const chartInfo = item.chart || item.chartInfo || {};
        const progress = String(chartInfo.progress || item.progress || "same").toLowerCase();

        const trend: YandexChartEntry["trend"] = progress === "down"
          ? "down"
          : progress === "up" || progress === "new"
            ? "up"
            : "same";

        return {
          rank: Number(chartInfo.position || item.position || index + 1),
          trend,
          track: { ...track, album: album?.title || track.album },
          artists: artists.length ? artists : track.artist.split(",").map((name) => ({ name: name.trim(), cover: track.cover })),
          album,
        };
      }).filter((entry: YandexChartEntry) => entry.track.title && entry.track.title !== "��� ��������");
    } catch (err) {
      console.warn("[Soundy API] getYandexChart error:", err);
      return [];
    }
  },

  async getYandexNewPlaylists(): Promise<YandexPlaylistPreview[]> {
    try {
      const raw = await safeFetch("https://api.music.yandex.net/landing3/new-playlists");
      const data = JSON.parse(raw);
      const items = data.result?.newPlaylists || data.result?.playlists || [];
      if (!Array.isArray(items)) return [];

      const coverUrl = (value: any): string => {
        const uri = typeof value === "string" ? value : value?.uri || value?.coverUri || value?.itemsUri?.[0] || "";
        if (!uri) return "";
        return (uri.startsWith("http") ? uri : `https://${uri}`).replace("%%", "400x400");
      };

      return items.map((item: any, index: number) => {
        const playlist = item.playlist || item;
        const owner = playlist.owner || item.owner || {};
        const uid = playlist.uid ?? owner.uid ?? item.uid;
        const kind = playlist.kind ?? item.kind;
        return {
          id: uid != null && kind != null ? `ym:playlist:${uid}:${kind}` : `ym:playlist:${playlist.id || index}`,
          uid,
          kind,
          title: String(playlist.title || playlist.name || "").trim(),
          author: String(owner.name || owner.login || playlist.userName || "Yandex Music").trim(),
          cover: coverUrl(playlist.cover || playlist.coverUri || playlist.ogImage),
          trackCount: Number(playlist.trackCount || playlist.tracks?.length || 0),
        };
      }).filter((playlist: YandexPlaylistPreview) => playlist.title);
    } catch (err) {
      console.warn("[Soundy API] getYandexNewPlaylists error:", err);
      return [];
    }
  },

  // Fast parsing from official Yandex Music search catalog (tracks, artists, albums, playlists)
  async searchYandex(query: string, type: "all" | "track" | "album" | "artist" | "playlist" = "all", signal?: AbortSignal): Promise<TrackItem[]> {
    if (!query.trim()) return [];
    try {
      const url = `https://api.music.yandex.net/search?text=${encodeURIComponent(query.trim())}&type=${type}&page=0`;
      const rawText = await safeFetch(url);
      if (signal?.aborted) return [];
      const data = JSON.parse(rawText);
      const res = data.result || {};
      const tracks: TrackItem[] = [];

      // 1. If best match is a track, prioritize it at the top
      if (res.best && res.best.type === "track" && res.best.result) {
        tracks.push(this.formatYmTrack(res.best.result, 0));
      }

      // 2. Parse main tracks list
      const rawTracks = res.tracks?.results || [];
      for (let i = 0; i < rawTracks.length; i++) {
        const item = this.formatYmTrack(rawTracks[i], tracks.length);
        if (!tracks.some(t => t.id === item.id)) {
          tracks.push(item);
        }
      }

      // 3. If best match is an artist, pull their popular tracks
      if (tracks.length < 5 && res.best && res.best.type === "artist" && res.best.result?.id) {
        const artistTracks = await this.getYandexArtistTracks(res.best.result.id);
        for (const at of artistTracks) {
          if (!tracks.some(t => t.id === at.id)) {
            tracks.push(at);
          }
        }
      }

      return tracks;
    } catch (err) {
      console.warn("[Soundy API] searchYandex error:", err);
      return [];
    }
  },

  async searchByLyrics(query: string, signal?: AbortSignal): Promise<TrackItem[]> {
    const text = query.trim().replace(/\s+/g, " ").slice(0, 300);
    if (!text || signal?.aborted) return [];
    const target = new URL("https://api.music.yandex.net/search");
    target.search = new URLSearchParams({ text, type: "track", page: "0" }).toString();
    const raw = await cachedText("soundy-relay:" + target.href, () => fetchYandexThroughSoundy(target));
    if (signal?.aborted) return [];
    const tracks = JSON.parse(raw)?.result?.tracks?.results;
    if (!Array.isArray(tracks)) return [];

    const seen = new Set<string>();
    const matches: TrackItem[] = [];
    for (const track of tracks) {
      if (!track?.id || !track.title || !(track.lyricsAvailable || track.lyricsInfo?.hasAvailableTextLyrics ||
          track.lyricsInfo?.hasAvailableSyncLyrics)) continue;
      const key = waveTrackKey(track.artists?.[0]?.name || "", track.title);
      if (seen.has(key)) continue;
      seen.add(key);
      matches.push(this.formatYmTrack(track, matches.length));
    }
    return matches;
  },

  // Fast parsing of artist profile and popular tracks from Yandex Music
  async getYandexArtistTracks(artistId: string | number): Promise<TrackItem[]> {
    try {
      const url = `https://api.music.yandex.net/artists/${artistId}/brief-info`;
      const raw = await safeFetch(url);
      const data = JSON.parse(raw);
      const popTracks = data.result?.popularTracks || [];
      return popTracks.map((t: any, i: number) => this.formatYmTrack(t, i));
    } catch (err) {
      console.warn("[Soundy API] getYandexArtistTracks error:", err);
      return [];
    }
  },

  _artistIdMap: new Map<string, string>(),

  async getYandexArtistBrief(name: string, knownId?: string) {
    const nameKey = normalizeSearchText(name);
    if (!nameKey) return null;
    let id = knownId && /^\d{1,15}$/.test(knownId) ? knownId : this._artistIdMap.get(nameKey);
    if (!id) {
      const params = new URLSearchParams({ text: name.trim(), type: "artist", page: "0" });
      const { result } = JSON.parse(await safeFetch("https://api.music.yandex.net/search?" + params));
      const results: any[] = Array.isArray(result?.artists?.results) ? result.artists.results : [];
      const match = results.find(item => normalizeSearchText(item.name) === nameKey ||
        (Array.isArray(item.dbAliases) && item.dbAliases.some((alias: unknown) =>
          typeof alias === "string" && normalizeSearchText(alias) === nameKey)));
      id = String(match?.id ?? "");
    }
    if (!/^\d{1,15}$/.test(id || "")) return null;
    const { result } = JSON.parse(await safeFetch("https://api.music.yandex.net/artists/" + id + "/brief-info"));
    if (!result?.artist || String(result.artist.id) !== id) return null;
    this._artistIdMap.set(nameKey, id);
    this._artistIdMap.set(normalizeSearchText(result.artist.name), id);
    return result;
  },

  async getArtistPresaves(artists: string[]): Promise<PresaveItem[]> {
    const list = [...new Map(artists.map(name => [normalizeSearchText(name), name.trim()]))
      .values()].filter(Boolean).slice(0, 8);
    if (!list.length) return [];
    const key = accountStorageKey("soundy_presave_cache_v2");
    const artistKey = list.map(normalizeSearchText).sort().join("|");
    try {
      const stored = JSON.parse(localStorage.getItem(key) || "null");
      if (stored?.artists === artistKey && Date.now() - stored.timestamp < 30 * 60_000 &&
          Array.isArray(stored.data)) {
        return stored.data.filter((item: PresaveItem) => !item.date || yandexIsFutureRelease(item.releaseAt || item.date));
      }
    } catch {}
    const results = await Promise.allSettled(list.map(async name => {
      const brief = await this.getYandexArtistBrief(name);
      return yandexPresaves(brief, Array.isArray(brief?.lastReleases) ? brief.lastReleases : []);
    }));
    const byId = new Map<string, PresaveItem>();
    for (const result of results) {
      if (result.status === "fulfilled") result.value.forEach(item => byId.set(item.id, item));
    }
    const items = [...byId.values()].sort((a, b) => (a.date || "9999").localeCompare(b.date || "9999"));
    if (results.every(result => result.status === "fulfilled")) {
      try { localStorage.setItem(key, JSON.stringify({ artists: artistKey, timestamp: Date.now(), data: items })); } catch {}
    }
    return items;
  },



  async getYandexAlbumTracks(albumId: string | number): Promise<TrackItem[]> {
    try {
      const url = `https://api.music.yandex.net/albums/${albumId}/with-tracks`;
      const raw = await safeFetch(url);
      const data = JSON.parse(raw);
      const volumes = data.result?.volumes || [];
      const flat = volumes.flat();
      return flat.map((t: any, i: number) => this.formatYmTrack(t, i));
    } catch (err) {
      console.warn("[Soundy API] getYandexAlbumTracks error:", err);
      return [];
    }
  },

  // Fast parsing of public playlists and compilations from Yandex Music
  async getYandexPlaylistTracks(uid: string | number, kind: string | number): Promise<TrackItem[]> {
    try {
      const url = `https://api.music.yandex.net/users/${uid}/playlists/${kind}`;
      const raw = await safeFetch(url);
      const data = JSON.parse(raw);
      const list = data.result?.tracks || [];
      return list.map((item: any, i: number) => {
        const t = item.track || item;
        return this.formatYmTrack(t, i);
      });
    } catch (err) {
      console.warn("[Soundy API] getYandexPlaylistTracks error:", err);
      return [];
    }
  },

  // Fast parsing from VK Music catalog via direct desktop search endpoint
  async searchVk(query: string): Promise<TrackItem[]> {
    if (!query.trim()) return [];
    try {
      if (!isTauri()) return [];
      const rawText = await cachedText(`vk-search:${query.trim()}`, () =>
        invoke<string>("search_vk_tracks", { query: query.trim() }),
      );
      if (!rawText || !rawText.trim()) return [];

      let cleaned = rawText.trim();
      if (cleaned.startsWith("<!--")) cleaned = cleaned.replace(/^<!--/, "");
      if (cleaned.endsWith("-->")) cleaned = cleaned.replace(/-->$/, "");
      cleaned = cleaned.trim();

      const data = JSON.parse(cleaned);
      const payload = data?.payload;
      if (!Array.isArray(payload) || payload.length < 2) return [];

      let rawList: any[] = [];
      const sections = payload[1];
      if (Array.isArray(sections)) {
        for (const sec of sections) {
          if (sec && Array.isArray(sec.list) && sec.list.length > 0) {
            rawList = sec.list;
            break;
          }
        }
      }

      if (!Array.isArray(rawList)) return [];

      const tracks: TrackItem[] = [];
      for (let i = 0; i < rawList.length; i++) {
        const t = rawList[i];
        if (!Array.isArray(t) || t.length < 6) continue;

        const audioId = t[0];
        const ownerId = t[1];
        const rawTitle = unescapeVkHtml(String(t[3] || "Без названия"));
        const rawArtist = unescapeVkHtml(String(t[4] || "Неизвестный исполнитель"));
        const sec = typeof t[5] === "number" ? t[5] : 180;
        const minStr = `${Math.floor(sec / 60)}:${(sec % 60).toString().padStart(2, "0")}`;

        // Cover art URLs are comma-separated at index 14
        let cover = "/assets/placeholder.png";
        if (t[14] && typeof t[14] === "string") {
          const parts = t[14].split(",").map((p: string) => p.trim()).filter(Boolean);
          if (parts.length > 0) {
            cover = parts[0];
          }
        }

        const album = t[16] ? unescapeVkHtml(String(t[16])) : "";

        tracks.push({
          id: `vk:${ownerId}_${audioId}`,
          num: tracks.length + 1,
          title: rawTitle,
          artist: rawArtist,
          album,
          duration: minStr,
          durationSec: sec,
          cover,
          coverUrl: cover,
          audioUrl: "",
          source: "vk",
          liked: false,
        });
      }

      return tracks;
    } catch (err) {
      console.warn("[Soundy API] searchVk error:", err);
      return [];
    }
  },

  async getCatalogAudio(
    _track?: TrackItem,
    _quality?: "4k" | "1411k" | "320k",
  ): Promise<{ url: string; kind: "flac" | "youtube" } | null> {
    return null;
  },

  // Helper for ISO 8601 duration (e.g. PT3M45S)
  parseIsoDuration(durationStr?: string): number {
    if (!durationStr) return 0;
    const match = /^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/i.exec(durationStr);
    if (!match) return 0;
    const hours = parseInt(match[1] || "0", 10);
    const minutes = parseInt(match[2] || "0", 10);
    const seconds = parseInt(match[3] || "0", 10);
    return hours * 3600 + minutes * 60 + seconds;
  },

  async searchAppleMusic(query: string): Promise<TrackItem[]> {
    const trimmed = query.trim();
    if (!trimmed) return [];
    try {
      const raw = await safeFetch(`https://itunes.apple.com/search?term=${encodeURIComponent(trimmed)}&entity=song&limit=30&country=ru`);
      const data = JSON.parse(raw);
      const items = Array.isArray(data?.results) ? data.results : [];
      return items
        .filter((item: any) => item?.trackId && item?.trackName)
        .map((item: any, idx: number): TrackItem => {
          const durationSec = Math.round((Number(item.trackTimeMillis) || 0) / 1000);
          const mins = Math.floor(durationSec / 60);
          const secs = durationSec % 60;
          const art = String(item.artworkUrl100 || item.artworkUrl60 || "").replace(/\/\d+x\d+bb\./, "/600x600bb.");
          return {
            id: `am:${item.trackId}`,
            catalogUrl: item.trackViewUrl || undefined,
            num: idx + 1,
            title: item.trackName || "Без названия",
            artist: item.artistName || "Неизвестный исполнитель",
            album: item.collectionName || "",
            cover: art || "/assets/placeholder.png",
            coverUrl: art || "/assets/placeholder.png",
            duration: durationSec > 0 ? `${mins}:${secs < 10 ? "0" : ""}${secs}` : "3:00",
            durationSec: durationSec || undefined,
            source: "am",
            audioUrl: undefined,
            liked: false,
          };
        });
    } catch (err) {
      console.warn("[Soundy API] searchAppleMusic error:", err);
      return [];
    }
  },

  async parseAppleMusic(input: string): Promise<TrackItem[]> {
    const trimmed = input.trim();
    const trackParam = /[?&]i=(\d+)/.exec(trimmed)?.[1];
    const idMatch = trackParam || /(?:music\.apple\.com\/[^/]+\/(?:album|song)\/[^/]+\/|^am:)(\d+)/i.exec(trimmed)?.[1];
    if (!idMatch) return [];
    try {
      const raw = await safeFetch(`https://itunes.apple.com/lookup?id=${idMatch}&entity=song&country=ru`);
      const data = JSON.parse(raw);
      const items = (Array.isArray(data?.results) ? data.results : []).filter((r: any) => r?.wrapperType === "track" && r?.trackId);
      return items.map((item: any, idx: number): TrackItem => {
        const durationSec = Math.round((Number(item.trackTimeMillis) || 0) / 1000);
        const mins = Math.floor(durationSec / 60);
        const secs = durationSec % 60;
        const art = String(item.artworkUrl100 || item.artworkUrl60 || "").replace(/\/\d+x\d+bb\./, "/600x600bb.");
        return {
          id: `am:${item.trackId}`,
          catalogUrl: item.trackViewUrl || undefined,
          num: idx + 1,
          title: item.trackName || "Без названия",
          artist: item.artistName || "Неизвестный исполнитель",
          album: item.collectionName || "",
          cover: art || "/assets/placeholder.png",
          coverUrl: art || "/assets/placeholder.png",
          duration: durationSec > 0 ? `${mins}:${secs < 10 ? "0" : ""}${secs}` : "3:00",
          durationSec: durationSec || undefined,
          source: "am",
          audioUrl: undefined,
          liked: false,
        };
      });
    } catch {
      return [];
    }
  },

  async searchZvuk(query: string): Promise<TrackItem[]> {
    const trimmed = query.trim();
    if (!trimmed) return [];

    const mapGraphqlTracks = (text: string): TrackItem[] => {
      if (!text.trim().startsWith("{")) return [];
      const items = JSON.parse(text)?.data?.search?.tracks?.items || [];
      return items.map((t: any, idx: number): TrackItem => {
        const durationSec = Number(t.duration) || 0;
        const mins = Math.floor(durationSec / 60);
        const secs = durationSec % 60;
        const rawImg = String(t.release?.image?.src || "").replace("{size}", "600x600");
        return {
          id: `zvuk:${t.id}`,
          num: idx + 1,
          title: t.title || "Без названия",
          artist: t.credits || "Неизвестный исполнитель",
          album: t.release?.title || "",
          cover: rawImg || "/assets/placeholder.png",
          coverUrl: rawImg || "/assets/placeholder.png",
          duration: durationSec > 0 ? `${mins}:${secs < 10 ? "0" : ""}${secs}` : "3:00",
          durationSec: durationSec || undefined,
          source: "zvuk",
          audioUrl: undefined,
          liked: false,
        };
      });
    };

    if (isTauri()) {
      try {
        const nativeRaw = await invoke<string>("search_zvuk_tracks", { query: trimmed });
        const tracks = mapGraphqlTracks(nativeRaw);
        if (tracks.length > 0) return tracks;
      } catch (err) {
        console.warn("[Soundy API] searchZvuk native error:", err);
      }
    }

    try {
      const raw = await safeFetch(`https://soundy.space/api/search?${new URLSearchParams({ q: trimmed, src: "zvuk" })}`);
      const list = JSON.parse(raw);
      if (Array.isArray(list) && list.length > 0) {
        return list.map((t: any, idx: number) => ({
          id: t.id || `zvuk:${idx}`,
          num: idx + 1,
          title: t.title || "Без названия",
          artist: t.artist || "Неизвестный исполнитель",
          album: t.album || "",
          duration: t.durationStr || (t.duration ? `${Math.floor(t.duration / 60)}:${String(t.duration % 60).padStart(2, "0")}` : "3:00"),
          durationSec: Number(t.duration) || undefined,
          cover: t.img || t.cover || "/assets/placeholder.png",
          coverUrl: t.img || t.cover || "/assets/placeholder.png",
          audioUrl: t.url || undefined,
          source: "zvuk",
          liked: false,
        }));
      }
    } catch {}

    return [];
  },

  async parseExternalUrl(url: string): Promise<TrackItem[]> {
    const trimmed = url.trim();
    if (/(?:music\.apple\.com|^am:)/i.test(trimmed)) {
      return this.parseAppleMusic(trimmed);
    }
    return [];
  },

  async search(
    query: string,
    sourceFilter = "all",
    options: { signal?: AbortSignal; onPartial?: (tracks: TrackItem[]) => void } = {},
  ): Promise<TrackItem[]> {
    const trimmed = query.trim();
    const requestedSource = sourceFilter.toLowerCase();
    const source = ({ apple: "am", sberzvuk: "zvuk" } as Record<string, string>)[requestedSource] || requestedSource;
    const { signal, onPartial } = options;
    if (!trimmed || signal?.aborted) return [];

    if (/^https?:\/\//i.test(trimmed) || /^am:/i.test(trimmed)) {
      try {
        const parsed = await this.parseExternalUrl(trimmed);
        if (parsed.length > 0) return parsed;
      } catch {}
    }


    const rank = (tracks: TrackItem[]) => {
      if (signal?.aborted) return [];
      const scored = tracks.map(track => ({ track, score: computeSearchRelevance(track, trimmed) }));
      scored.sort((a, b) => b.score - a.score);
      return deduplicateSearchTracks(scored.map(item => item.track))
        .map((track, index) => ({ ...track, num: index + 1 }));
    };

    if (source.includes(",")) {
      const selected = [...new Set(source.split(",").filter(Boolean))].slice(0, trackSearchServiceLimit);
      const batches: TrackItem[][] = selected.map(() => []);
      await Promise.allSettled(selected.map(async (provider, index) => {
        const tracks = await this.search(trimmed, provider, { signal });
        if (signal?.aborted || !tracks.length) return;
        batches[index] = tracks;
        onPartial?.(rank(batches.flat()));
      }));
      return rank(batches.flat());
    }

    const searchSoundy = async (): Promise<TrackItem[]> => {
      const sources = source === "all" ? "ytm,sc,sp,zvuk,vk,ym" : source;
      const data = JSON.parse(await safeFetch(`https://soundy.space/api/search?${new URLSearchParams({ q: trimmed, src: sources })}`));
      if (!Array.isArray(data) || signal?.aborted) return [];
      const list = source === "all" ? data : data.filter(t => (t.source || "").toLowerCase() === source);
      return list.map((t, index) => ({
        id: t.id || `track_${index}`,
        title: t.title || "Без названия",
        artist: t.artist || "Неизвестный исполнитель",
        artists: Array.isArray(t.artists) ? t.artists.map(a => typeof a === "string" ? a : a?.name).filter((name): name is string => typeof name === "string") : undefined,
        album: t.album || "",
        duration: t.durationStr || (t.duration ? `${Math.floor(t.duration / 60)}:${String(t.duration % 60).padStart(2, "0")}` : "3:00"),
        durationSec: Number(t.duration) || undefined,
        cover: t.img || t.cover || "/assets/placeholder.png",
        coverUrl: t.img || t.cover || "/assets/placeholder.png",
        audioUrl: t.url || undefined,
        catalogUrl: typeof t.catalogUrl === "string" ? t.catalogUrl : undefined,
        source: t.source || "sc",
        liked: false,
      }));
    };

    try {
      switch (source) {
        case "am":
          return rank(await this.searchAppleMusic(trimmed));
        case "zvuk":
          return rank(await this.searchZvuk(trimmed));
        case "td":
          return rank(await searchSoundy());
        case "vk":
          return rank(await this.searchVk(trimmed));
        case "ym":
          return rank(await this.searchYandex(trimmed, "all", signal));
        case "all": {
          const batches: TrackItem[][] = [[], [], [], [], []];
          const providers = [
            this.searchYandex(trimmed, "all", signal),
            this.searchVk(trimmed),
            this.searchAppleMusic(trimmed),
            this.search(trimmed, "td", { signal }),
            searchSoundy(),
          ];
          let partial: TrackItem[] | undefined;
          await Promise.allSettled(providers.map(async (request, index) => {
            const tracks = await request;
            if (signal?.aborted || tracks.length === 0) return;
            batches[index] = tracks;
            if (onPartial) {
              partial = rank(batches.flat());
              onPartial(partial);
            }
          }));
          return signal?.aborted ? [] : partial ?? rank(batches.flat());
        }
        default:
          return rank(await searchSoundy());
      }
    } catch (err) {
      if (!signal?.aborted) console.warn("[Soundy API] Search error:", err);
      return [];
    }
  },

  // Get artist profile, top tracks, releases and similar artists from target service (SoundCloud, VK, Yandex Music, etc.)
  // Query real artist biography and description from multiple official sources (Wikipedia, Last.fm, Yandex Music)
  async getArtistBio(artistName: string): Promise<{ bio: string; source: string } | null> {
    if (!artistName || !artistName.trim()) return null;
    const clean = artistName.split(/,|&|\bfeat\.?|\bft\.?|\s[x×]\s/i)[0].trim();

    // Source 1: Russian Wikipedia (exact name, band, or singer)
    try {
      const ruSummaryUrl = `https://ru.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(clean)}`;
      const raw = await safeFetch(ruSummaryUrl);
      const ruSummary = JSON.parse(raw);
      if (ruSummary && ruSummary.extract && !ruSummary.extract.includes("может означать:") && ruSummary.extract.length > 25) {
        if (ruSummary.description && (ruSummary.description.includes("рок") || ruSummary.description.includes("музык") || ruSummary.description.includes("певец") || ruSummary.description.includes("певица") || ruSummary.description.includes("группа") || ruSummary.description.includes("исполнитель") || ruSummary.description.includes("рэпер") || ruSummary.description.includes("композитор"))) {
          return { bio: ruSummary.extract, source: "wikipedia" };
        }
      }

      // Try with (группа)
      const ruBandUrl = `https://ru.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(clean + " (группа)")}`;
      const rawBand = await safeFetch(ruBandUrl);
      const ruBand = JSON.parse(rawBand);
      if (ruBand && ruBand.extract && ruBand.extract.length > 25) {
        return { bio: ruBand.extract, source: "wikipedia" };
      }

      // Try with (музыкант)
      const ruSingerUrl = `https://ru.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(clean + " (музыкант)")}`;
      const rawSinger = await safeFetch(ruSingerUrl);
      const ruSinger = JSON.parse(rawSinger);
      if (ruSinger && ruSinger.extract && ruSinger.extract.length > 25) {
        return { bio: ruSinger.extract, source: "wikipedia" };
      }
    } catch {}

    // Source 2: English Wikipedia
    try {
      const enSummaryUrl = `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(clean)}`;
      const rawEn = await safeFetch(enSummaryUrl);
      const enSummary = JSON.parse(rawEn);
      if (enSummary && enSummary.extract && enSummary.extract.length > 25) {
        return { bio: enSummary.extract, source: "wikipedia" };
      }
    } catch {}

    return null;
  },

  async getRelatedArtists(artistName: string, source = "ym"): Promise<RelatedArtist[]> {
    if (source !== "ym") return (await this.getArtistPage(artistName, source))?.related ?? [];
    const brief = await this.getYandexArtistBrief(artistName);
    return yandexRelatedArtists(brief?.similarArtists);
  },

  async getYandexArtistPage(artistName: string, yandexId?: string): Promise<ArtistPageData | null> {
    const brief = await this.getYandexArtistBrief(artistName, yandexId);
    if (!brief) return null;
    const artist = brief.artist;
    const id = String(artist.id);
    const name = artist.name as string;
    const base = "https://api.music.yandex.net/artists/" + id;
    const pageSize = 50;
    const readAlbums = async (page: number) => {
      const { result } = JSON.parse(await safeFetch(base + "/direct-albums?sort-by=year&page=" + page + "&page-size=" + pageSize));
      return result;
    };
    const first = await readAlbums(0).catch(() => null);
    const pages = Math.min(20, Math.ceil(Number(first?.pager?.total || artist.counts?.directAlbums || 0) / (Number(first?.pager?.perPage) || pageSize)));
    const pageResults = Array.isArray(first?.albums)
      ? await Promise.allSettled(Array.from({ length: Math.max(0, pages - 1) }, (_, index) => readAlbums(index + 1)))
      : [];
    const albums = [
      ...(Array.isArray(first?.albums) ? first.albums : []),
      ...pageResults.flatMap(page => page.status === "fulfilled" && Array.isArray(page.value?.albums) ? page.value.albums : []),
      ...(Array.isArray(brief.albums) ? brief.albums : []),
      ...(Array.isArray(brief.lastReleases) ? brief.lastReleases : []),
    ];
    const upcoming = yandexPresaves(brief, albums);
    const futureIds = new Set(upcoming.map(item => item.id.replace(/^ym_presave_/, "")));
    const collect = (items: any[]) => {
      const byId = new Map<string, ArtistRelease>();
      for (const album of items) {
        const release = yandexRelease(album, name);
        if (!release?.id || yandexIsFutureRelease(album.releaseDate) || futureIds.has(release.id.slice(3))) continue;
        if (!byId.has(release.id)) byId.set(release.id, release);
      }
      return [...byId.values()].sort((a, b) => (b.date || b.year || "").localeCompare(a.date || a.year || ""));
    };
    const releases = collect(albums);
    const ownIds = new Set(releases.map(release => release.id));
    const appearances = collect(Array.isArray(brief.alsoAlbums) ? brief.alsoAlbums : [])
      .filter(release => !ownIds.has(release.id));
    const cover = yandexArtwork(artist.cover?.uri || artist.ogImage);
    const top = (Array.isArray(brief.popularTracks) ? brief.popularTracks : [])
      .filter((track: any) => track?.id && track.title && track.available !== false)
      .map((track: any, index: number) => this.formatYmTrack(track, index));
    const related = yandexRelatedArtists(brief.similarArtists);
    const counts = artist.counts || {};
    const tags = Array.isArray(artist.genres) ? artist.genres.filter((genre: unknown): genre is string => typeof genre === "string") : [];
    return {
      info: {
        id, name, avatar: cover,
        bio: typeof artist.description?.text === "string" ? artist.description.text.trim() : undefined,
        fans: typeof artist.likesCount === "number" ? artist.likesCount : undefined,
        trackCount: typeof counts.tracks === "number" ? counts.tracks : undefined,
        albums: typeof counts.directAlbums === "number" ? counts.directAlbums : releases.length,
        source: "ym",
      },
      top, releases, appearances, related, tags, upcoming,
    };
  },

  async getSourceArtistPage(name: string, sourceHint?: string, seed?: TrackItem): Promise<ArtistPageData | null> {
    const key = normalizeSearchText(name);
    if (!key) return null;
    const normalizeSource = (value?: string) => {
      const source = value?.toLowerCase().trim() ?? "";
      return ({
        yandex: "ym", yandexmusic: "ym", soundcloud: "sc", youtube: "ytm", yt: "ytm",
        spotify: "sp", apple: "am", applemusic: "am", sberzvuk: "zvuk",
      } as Record<string, string>)[source] ?? source;
    };
    const requested = normalizeSource(sourceHint);
    const sourceFilter = requested && requested !== "ym" ? requested : "all";
    const matchesArtist = (track: TrackItem) => {
      const credits = track.artists?.length ? track.artists : track.artist.split(/,\s+|\s+(?:feat\.?|ft\.?)\s+/i);
      return normalizeSearchText(track.artist) === key || credits.some(credit => normalizeSearchText(credit) === key);
    };

    const soundCloudProfile = sourceFilter === "sc"
      ? safeFetch(`https://soundy.space/api/artist/page?${new URLSearchParams({ name, source: "sc" })}`)
          .then(raw => {
            const info = JSON.parse(raw).info;
            if (normalizeSearchText(info?.name) !== key ||
                !/^https:\/\/(?:www\.)?soundcloud\.com\//i.test(info?.profileUrl ?? "")) return null;
            return info as ArtistInfo;
          }).catch(() => null)
      : Promise.resolve(null);
    const [searchResults, providerProfile] = await Promise.all([
      sourceFilter === "local" ? [] : this.search(name, sourceFilter).catch(() => []),
      soundCloudProfile,
    ]);
    const candidates = [...(seed ? [seed] : []), ...searchResults].filter(track => track.title && matchesArtist(track));
    const source = sourceFilter === "all" ? normalizeSource(candidates.find(track => {
      const provider = normalizeSource(track.source);
      return provider && provider !== "ym";
    })?.source) : sourceFilter;
    if (!source) return null;

    const top: TrackItem[] = [];
    const seen = new Set<ReturnType<typeof getTrackKey>>();
    for (const track of candidates) {
      if (normalizeSource(track.source) !== source) continue;
      const trackKey = getTrackKey(track);
      if (seen.has(trackKey)) continue;
      seen.add(trackKey);
      top.push(track);
      if (top.length === 30) break;
    }
    if (!top.length && !providerProfile) return null;

    const albums = new Map<string, ArtistRelease>();
    for (const track of top) {
      const title = track.album?.trim();
      if (!title) continue;
      const albumKey = normalizeSearchText(title);
      const existing = albums.get(albumKey);
      if (existing?.tracks) {
        existing.tracks.push(track);
      } else {
        albums.set(albumKey, {
          id: `${source}:search:${albumKey}`, source, title, artist: name,
          cover: track.cover || track.coverUrl, type: "album", typeLabel: "Альбом", tracks: [track],
        });
      }
    }

    return {
      catalogOnly: true,
      info: {
        id: `${source}:${key}`, name, source,
        avatar: providerProfile?.avatar || providerProfile?.img,
        bio: providerProfile?.bio,
        fans: providerProfile?.fans,
      },
      top,
      releases: [...albums.values()],
      related: [],
      tags: [],
    };
  },


  async getArtistPage(artistName: string, source: string = "ym"): Promise<ArtistPageData | null> {
    if (!artistName.trim()) return null;
    const cleanSource = (source || "ym").toLowerCase().trim();
    try {
      const url = `https://soundy.space/api/artist/page?name=${encodeURIComponent(artistName.trim())}&source=${encodeURIComponent(cleanSource)}`;
      const rawText = await safeFetch(url);
      const data = JSON.parse(rawText);

      const info = data.info || {};
      let topTracks: TrackItem[] = (data.top || []).map((t: any, idx: number) => ({
        id: t.id || `artist_top_${idx}`,
        num: idx + 1,
        title: t.title || "",
        artist: t.artist || artistName,
        album: t.album || "",
        duration: t.durationStr || (t.duration ? `${Math.floor(t.duration / 60)}:${(t.duration % 60).toString().padStart(2, "0")}` : "2:00"),
        durationSec: t.duration || 120,
        cover: t.img || t.cover || info.img || info.avatar || "/assets/placeholder.png",
        coverUrl: t.img || t.cover || info.img || info.avatar || "/assets/placeholder.png",
        audioUrl: t.url || "",
        source: t.source || cleanSource,
        liked: false,
      }));

      // If soundy API returned empty top tracks, pull directly from search catalog
      if (topTracks.length === 0) {
        try {
          const searchTracks = await this.search(artistName.trim());
          if (searchTracks && searchTracks.length > 0) {
            topTracks = searchTracks.slice(0, 15);
            if (!info.img && topTracks[0]?.cover) {
              info.img = topTracks[0].cover;
            }
            if (!info.avatar && topTracks[0]?.cover) {
              info.avatar = topTracks[0].cover;
            }
          }
        } catch {}
      }

      const releases: ArtistRelease[] = (data.releases || []).map((r: any) => {
        const rawType = (r.type || "").toLowerCase();
        let normalizedType: "album" | "single" | "ep" = "album";
        if (rawType.includes("single") || rawType === "сингл") {
          normalizedType = "single";
        } else if (rawType.includes("ep")) {
          normalizedType = "ep";
        }

        const year = r.date ? r.date.split("-")[0] : (r.year || "2024");

        return {
          id: r.id == null ? undefined : String(r.id),
          source: typeof r.source === "string" ? r.source : "ym",
          title: r.title || r.name || "Релиз",
          artist: r.artist || artistName,
          cover: r.img || r.cover || info.img || "/assets/placeholder.png",
          img: r.img || r.cover || info.img || "/assets/placeholder.png",
          year,
          date: r.date || year,
          type: normalizedType,
          typeLabel: r.typeLabel || (normalizedType === "single" ? "Сингл" : (normalizedType === "ep" ? "EP" : "Альбом")),
        };
      });

      const related: RelatedArtist[] = (data.related || []).map((rel: any) => ({
        name: rel.name || "",
        img: rel.img || rel.avatar || "/assets/placeholder.png",
        avatar: rel.img || rel.avatar || "/assets/placeholder.png",
        fans: rel.fans || 0,
      }));

      const fansCount = info.fans || 0;
      const formattedSubscribers = fansCount > 1000000 
        ? `${(fansCount / 1000000).toFixed(1)}M слушателей` 
        : (fansCount > 1000 ? `${(fansCount / 1000).toFixed(1)}K слушателей` : `${fansCount} слушателей`);

      // Query official Yandex Music photo first (Screenshot 2 match)
      let resolvedAvatar = "";
      try {
        const ymPhoto = await this.getYandexArtistPhoto(artistName);
        if (ymPhoto) resolvedAvatar = ymPhoto;
      } catch {}

      if (!resolvedAvatar) {
        if (isValidAvatarUrl(info.avatar)) {
          resolvedAvatar = info.avatar;
        } else if (isValidAvatarUrl(info.img)) {
          resolvedAvatar = info.img;
        } else {
          const topCover = topTracks.find(t => isValidAvatarUrl(t.cover))?.cover;
          const relCover = releases.find(r => isValidAvatarUrl(r.cover))?.cover;
          resolvedAvatar = topCover || relCover || "";
        }
      }

      return {
        info: {
          id: info.id || "",
          name: info.name || artistName,
          img: resolvedAvatar,
          avatar: resolvedAvatar,
          subscribers: formattedSubscribers,
          fans: fansCount,
          albums: releases.filter(r => r.type === "album").length || releases.length,
          trackCount: info.trackCount || topTracks.length,
          tracksCount: `${info.trackCount || topTracks.length} треков`,
          releasesCount: `${releases.length} релизов`,
          tags: Array.isArray(data.tags) && data.tags.length > 0 ? data.tags.map((tg: string) => tg.startsWith("#") ? tg : `#${tg}`) : ["#Rap", "#Alternative", "#Rock"],
          bio: info.bio || "",
          source: cleanSource,
        },
        top: topTracks,
        releases,
        related,
        tags: Array.isArray(data.tags) ? data.tags : [],
      };
    } catch (err) {
      console.warn("[Soundy API] GetArtistPage error, attempting search catalog fallback:", err);
      try {
        const fallbackTracks = await this.search(artistName.trim());
        if (fallbackTracks && fallbackTracks.length > 0) {
          const topTracks = fallbackTracks.slice(0, 15);
          const firstCover = topTracks[0]?.cover || "/assets/placeholder.png";
          return {
            info: {
              id: `artist_${Date.now()}`,
              name: artistName,
              img: firstCover,
              avatar: firstCover,
              subscribers: `${topTracks.length * 1400} слушателей`,
              trackCount: topTracks.length,
              tracksCount: `${topTracks.length} треков`,
              releasesCount: "0 релизов",
              tags: ["#Alternative", "#Rock", "#SoundCloud"],
              source: cleanSource
            },
            top: topTracks,
            releases: [],
            related: [],
            tags: ["#Alternative", "#Rock", "#SoundCloud"]
          };
        }
      } catch {}
      return null;
    }
  },

  async getAlbumTracks(release: ArtistRelease): Promise<TrackItem[]> {
    if (release.tracks?.length) return release.tracks;
    const id = /^(?:(ym|dz):)?(\d{1,15})$/.exec(release.id ?? "");
    if (!id) return [];
    const source = id[1] || release.source;
    const albumId = id[2];
    if (source === "ym" || source === "yandex") return this.getYandexAlbumTracks(albumId);
    if (source !== "soundy") return [];
    try {
      const data = JSON.parse(await safeFetch("https://soundy.space/api/album/" + albumId));
      if (String(data.id) !== albumId || !Array.isArray(data.tracks)) return [];
      return data.tracks.flatMap((track: any) => {
        if (!track?.title || !track.artist || !track.source || !(track.id || track.url)) return [];
        const durationSec = Number(track.duration) || undefined;
        return [{
          id: track.id,
          title: track.title,
          artist: track.artist,
          artists: Array.isArray(track.artists) ? track.artists : undefined,
          album: release.title,
          cover: track.img || track.cover || release.cover,
          source: track.source,
          audioUrl: track.url,
          duration: track.durationStr,
          durationSec,
        }];
      });
    } catch {
      return [];
    }
  },
  // Clean titles from feat/prod/remaster tags for reliable lyric lookup
  cleanSongTitle(title: string): string {
    if (!title) return "";
    let t = title.replace(/\s*[\(\[][^\)\]]*(?:feat|ft|prod|remaster|official|audio|video|lyrics)[^\)\]]*[\)\]]/gi, "");
    t = t.replace(/\s*[\(\[][^\)\]]*[\)\]]/g, "");
    return t.trim() || title.trim();
  },

  // Musixmatch User Token and Settings
  _musixmatchToken: null as string | null,

  isMusixmatchEnabled(): boolean {
    try {
      return localStorage.getItem(accountStorageKey("soundy_musixmatch_enabled")) !== "false";
    } catch {
      return true;
    }
  },

  setMusixmatchEnabled(enabled: boolean): void {
    try {
      localStorage.setItem(accountStorageKey("soundy_musixmatch_enabled"), enabled ? "true" : "false");
    } catch {}
  },

  async getMusixmatchToken(): Promise<string | null> {
    if (this._musixmatchToken && this._musixmatchToken.length > 20 && !this._musixmatchToken.startsWith("000000")) {
      return this._musixmatchToken;
    }
    try {
      const saved = localStorage.getItem("soundy_musixmatch_token");
      if (saved && saved.length > 20 && !saved.startsWith("000000")) {
        this._musixmatchToken = saved;
        return saved;
      }
    } catch {}

    try {
      const url = "https://apic-desktop.musixmatch.com/ws/1.1/token.get?app_id=web-desktop-app-v1.0";
      const raw = await safeFetch(url);
      const data = JSON.parse(raw);
      const token = data?.message?.body?.user_token;
      if (token && typeof token === "string" && token.length > 20 && !token.startsWith("000000")) {
        this._musixmatchToken = token;
        try { localStorage.setItem("soundy_musixmatch_token", token); } catch {}
        return token;
      }
    } catch (e) {
      console.warn("[Musixmatch] token.get error:", e);
    }
    return null;
  },

  async getMusixmatchLyrics(artist: string, title: string): Promise<LyricsData | null> {
    if (!this.isMusixmatchEnabled()) return null;
    const cleanTitle = this.cleanSongTitle(title);
    const cleanArtist = artist.trim();
    if (!cleanTitle || !cleanArtist) return null;

    // 1. Direct Musixmatch desktop macro API
    try {
      const token = await this.getMusixmatchToken();
      if (token) {
        const macroUrl = `https://apic-desktop.musixmatch.com/ws/1.1/macro.subtitles.get?format=json&q_artist=${encodeURIComponent(cleanArtist)}&q_track=${encodeURIComponent(cleanTitle)}&namespace=lyrics_synched&subtitle_format=lrc&app_id=web-desktop-app-v1.0&usertoken=${encodeURIComponent(token)}`;
        const raw = await safeFetch(macroUrl);
        const data = JSON.parse(raw);
        const calls = data?.message?.body?.macro_calls;
        if (calls) {
          const subList = calls["track.subtitles.get"]?.message?.body?.subtitle_list;
          const synced = subList?.[0]?.subtitle?.subtitle_body?.trim() || "";
          let plain = calls["track.lyrics.get"]?.message?.body?.lyrics?.lyrics_body?.trim() || "";
          if (plain) {
            plain = plain.replace(/\*\*\*\*\*\*\*.*NOT for Commercial use.*\*\*\*\*\*\*/gi, "").trim();
          }
          if (synced || plain) {
            return {
              syncedLyrics: synced,
              plainLyrics: plain || (synced ? synced.replace(/\[\d+:\d+\.\d+\]\s*/g, "") : ""),
              source: "musixmatch",
            };
          }
        }
      }
    } catch (err) {
      console.warn("[Musixmatch] Direct macro lookup error:", err);
    }

    // 2. Direct Musixmatch track search & subtitle lookup
    try {
      const token = await this.getMusixmatchToken();
      if (token) {
        const searchUrl = `https://apic-desktop.musixmatch.com/ws/1.1/track.search?q_artist=${encodeURIComponent(cleanArtist)}&q_track=${encodeURIComponent(cleanTitle)}&page_size=3&f_has_lyrics=1&s_track_rating=desc&app_id=web-desktop-app-v1.0&usertoken=${encodeURIComponent(token)}`;
        const raw = await safeFetch(searchUrl);
        const data = JSON.parse(raw);
        const trackList = data?.message?.body?.track_list;
        const trackId = trackList?.[0]?.track?.track_id;
        if (trackId) {
          const subUrl = `https://apic-desktop.musixmatch.com/ws/1.1/track.subtitle.get?track_id=${encodeURIComponent(trackId)}&subtitle_format=lrc&app_id=web-desktop-app-v1.0&usertoken=${encodeURIComponent(token)}`;
          const subRaw = await safeFetch(subUrl);
          const subData = JSON.parse(subRaw);
          const synced = subData?.message?.body?.subtitle?.subtitle_body?.trim() || "";

          const lyrUrl = `https://apic-desktop.musixmatch.com/ws/1.1/track.lyrics.get?track_id=${encodeURIComponent(trackId)}&app_id=web-desktop-app-v1.0&usertoken=${encodeURIComponent(token)}`;
          const lyrRaw = await safeFetch(lyrUrl);
          const lyrData = JSON.parse(lyrRaw);
          let plain = lyrData?.message?.body?.lyrics?.lyrics_body?.trim() || "";
          if (plain) {
            plain = plain.replace(/\*\*\*\*\*\*\*.*NOT for Commercial use.*\*\*\*\*\*\*/gi, "").trim();
          }

          if (synced || plain) {
            return {
              syncedLyrics: synced,
              plainLyrics: plain || (synced ? synced.replace(/\[\d+:\d+\.\d+\]\s*/g, "") : ""),
              source: "musixmatch",
            };
          }
        }
      }
    } catch (err) {
      console.warn("[Musixmatch] Track search lookup error:", err);
    }

    // 3. Fallback to Soundy backend Musixmatch proxy
    try {
      const proxyUrl = `https://soundy.space/api/lyrics?source=musixmatch&artist=${encodeURIComponent(cleanArtist)}&title=${encodeURIComponent(cleanTitle)}`;
      const raw = await safeFetch(proxyUrl);
      const data = JSON.parse(raw);
      if (data && (data.syncedLyrics?.trim() || data.plainLyrics?.trim())) {
        return {
          syncedLyrics: data.syncedLyrics || "",
          plainLyrics: data.plainLyrics || "",
          source: "musixmatch",
        };
      }
    } catch (err) {
      console.warn("[Musixmatch] Backend proxy lookup error:", err);
    }

    return null;
  },

  async getZarzLyrics(artist: string, title: string, durationSec?: number): Promise<LyricsData | null> {
    const params = new URLSearchParams({
      term: `${artist} ${title}`.toLowerCase(),
      entity: "song",
      limit: "25",
      country: "us",
    });
    const data: {
      results?: { trackId: number; trackName: string; artistName: string; trackTimeMillis: number }[];
    } = JSON.parse(await safeFetch(`https://itunes.apple.com/search?${params}`));
    const artistKey = normalizeSearchText(artist.replace(/&|\b(?:feat|ft)\.?\s+/gi, " "));
    const titleKey = normalizeSearchText(title);
    const durationDifference = (ms: number) => durationSec > 0 ? Math.abs(ms / 1000 - durationSec) : 0;
    const match = (data.results ?? [])
      .filter(song => Number.isSafeInteger(song.trackId)
        && normalizeSearchText(song.trackName) === titleKey
        && normalizeSearchText((song.artistName || "").replace(/&|\b(?:feat|ft)\.?\s+/gi, " ")) === artistKey
        && durationDifference(song.trackTimeMillis) <= 5)
      .sort((a, b) => durationDifference(a.trackTimeMillis) - durationDifference(b.trackTimeMillis))[0];
    if (!match) return null;

    const lyrics: { lrc?: string; plain?: string; trackInfo?: { id?: string | number } } = JSON.parse(
      await safeFetch(`https://api.zarz.moe/apple-music/lyrics?id=${match.trackId}&v=2`),
    );
    if (lyrics.trackInfo?.id != null && String(lyrics.trackInfo.id) !== String(match.trackId)) return null;
    const syncedLyrics = typeof lyrics.lrc === "string" && /^\s*\[\d{1,3}:\d{2}(?:\.\d{1,3})?\]/m.test(lyrics.lrc)
      ? lyrics.lrc.trim()
      : "";
    const plainLyrics = typeof lyrics.plain === "string" ? lyrics.plain.trim() : "";
    return syncedLyrics || plainLyrics ? { syncedLyrics, plainLyrics, source: "zarz" } : null;
  },

  async getDirectYandexLyrics(trackId: string): Promise<LyricsData | null> {
    const cleanId = trackId;
    const token = getPlayerPreferences().yandexToken?.trim();
    if (!/^\d+$/.test(cleanId) || !token || typeof crypto === "undefined" || !crypto.subtle) {
      return null;
    }
    try {
      const ts = Math.floor(Date.now() / 1000).toString();
      const keyData = new TextEncoder().encode("p93jhgh689SBReK6ghtw62");
      const cryptoKey = await crypto.subtle.importKey(
        "raw",
        keyData,
        { name: "HMAC", hash: "SHA-256" },
        false,
        ["sign"]
      );
      const sigBuf = await crypto.subtle.sign("HMAC", cryptoKey, new TextEncoder().encode(`${cleanId}${ts}`));
      const sign = btoa(String.fromCharCode(...new Uint8Array(sigBuf)));
      const proxyUrl = getPlayerPreferences().proxyUrl || null;
      const authHeader = 'Authorization: OAuth ' + token.replace(/^OAuth\s+/i, "").trim();
      const timestamps = /\[\d+:\d+(?:[.:,]\d+)?\]/g;

      for (const format of ["LRC", "TEXT"]) {
        try {
          const query = new URLSearchParams({ format, timeStamp: ts, sign });
          const url = "https://api.music.yandex.net/tracks/" + cleanId + "/lyrics?" + query;
          const raw = isTauri()
            ? await invoke<string>("proxy_fetch", { url, proxyUrl, authHeader })
            : await safeFetch(url);
          const downloadUrl = JSON.parse(raw)?.result?.downloadUrl;
          if (typeof downloadUrl !== "string") continue;
          const file = new URL(downloadUrl);
          if (file.protocol !== "https:" || file.username || file.password ||
              !/(^|\.)(yandex\.net|yandex\.ru|yandexcloud\.net)$/.test(file.hostname)) continue;

          const lyrics = (await safeFetch(file.href)).trim();
          if (!lyrics || /^[<{]/.test(lyrics)) continue;
          const plainLyrics = lyrics
            .replace(/^\s*\[(?:ar|al|ti|au|by|re|ve|offset|length):[^\]\r\n]*\]\s*$/gim, "")
            .replace(timestamps, "").trim();
          if (plainLyrics) {
            return { plainLyrics, syncedLyrics: /\[\d+:\d+(?:[.:,]\d+)?\]/.test(lyrics) ? lyrics : "", source: "yandex" };
          }
        } catch {
          // A recording may have plain text even when timed lyrics are unavailable.
        }
      }
      return null;
    } catch (e) {
      console.warn("[Lyrics] Direct Yandex LRC error:", e);
      return null;
    }
  },

  getLyricsKey({ id, source, artist, title, durationSec }: LyricsTrack): string {
    const prefs = getPlayerPreferences();
    const scope = JSON.stringify([accountStorageKey("lyrics"), prefs.yandexToken, prefs.proxyUrl, this.isMusixmatchEnabled()]);
    if (scope !== lyricsScope) {
      lyricsScope = scope;
      lyricsGeneration += 1;
      lyricsCache.clear();
      pendingLyrics.clear();
    }
    return JSON.stringify([lyricsGeneration, source || "sc", id, artist, title, durationSec]);
  },

  getCachedLyrics(key: string): LyricsData | null | undefined {
    const cached = lyricsCache.get(key);
    if (cached && cached.expires > Date.now()) return cached.data;
    return undefined;
  },

  getLyrics(track: LyricsTrack): Promise<LyricsData | null> {
    if (!track.artist?.trim() || !track.title?.trim()) return Promise.resolve(null);
    const key = this.getLyricsKey(track);
    const cached = this.getCachedLyrics(key);
    if (cached !== undefined) return Promise.resolve(cached);
    const pending = pendingLyrics.get(key);
    if (pending) return pending;

    const request = this.fetchLyrics(track).catch(() => null).then(data => {
      if (pendingLyrics.get(key) === request) {
        pendingLyrics.delete(key);
        lyricsCache.delete(key);
        lyricsCache.set(key, { data, expires: Date.now() + (data ? 30 * 60_000 : 30_000) });
        if (lyricsCache.size > 96) lyricsCache.delete(lyricsCache.keys().next().value);
      }
      return data;
    });
    pendingLyrics.set(key, request);
    return request;
  },

  async fetchLyrics({ id, source, artist, title, durationSec }: LyricsTrack): Promise<LyricsData | null> {
    const cleanTitle = this.cleanSongTitle(title);
    const cleanArtist = artist.trim();
    const primaryArtist = cleanArtist.split(/,|&|\bfeat\.?|\bft\.?/i)[0].trim();
    const isYandexTrack = source === "ym" || String(id || "").startsWith("ym:");
    const ymTrackId = isYandexTrack ? /^(?:ym:)?(\d+)(?::\d+)?$/.exec(id || "")?.[1] : undefined;
    if (ymTrackId) {
      // Keep native lyrics tied to the recording ID (live and studio versions can share a title).
      const artist = "Yandex Music";
      const title = "ym:" + ymTrackId;
      if (isTauri()) {
        try {
          const cached = JSON.parse(await invoke<string>("get_cached_lyrics", { artist, title }));
          if (cached?.Artist === artist && cached.Title === title && cached.Source === "yandex" &&
              (cached.SyncedLyrics?.trim() || cached.PlainLyrics?.trim())) {
            return { plainLyrics: cached.PlainLyrics || "", syncedLyrics: cached.SyncedLyrics || "", source: "yandex" };
          }
        } catch {}
      }
      const native = await this.getDirectYandexLyrics(ymTrackId);
      if (native) {
        if (isTauri()) {
          void invoke("save_cached_lyrics", {
            artist, title,
            syncedLyrics: native.syncedLyrics || "",
            plainLyrics: native.plainLyrics || "",
            source: "yandex",
          }).catch(() => {});
        }
        return native;
      }
    }
    let plainFallback: LyricsData | null = null;

    // Helper to persist verified accurate synced lyrics into local AppData cache
    const cacheResult = (data: LyricsData) => {
      if (isTauri() && (data?.syncedLyrics?.trim() || data?.plainLyrics?.trim())) {
        invoke("save_cached_lyrics", {
          artist: cleanArtist,
          title: cleanTitle,
          syncedLyrics: data.syncedLyrics || "",
          plainLyrics: data.plainLyrics || "",
          source: data.source || "local_cache",
        }).catch(() => {});
      }
    };

    const isGeniusSource = (value: unknown) => typeof value === "string" && value.trim().toLowerCase() === "genius";

    // Helper to normalize and convert any raw timestamp or JSON format into standard LRC
    const normalizeLyricsPayload = (rawPayload: any, src: string): LyricsData | null => {
      if (!rawPayload || isGeniusSource(rawPayload.source ?? src)) return null;
      let synced = (rawPayload.syncedLyrics || "").trim();
      let plain = (rawPayload.plainLyrics || "").trim();

      // If backend returned JSON timed lines array inside syncedLyrics or lyrics
      if ((!synced || synced.startsWith("[{") || synced.startsWith("{\"lines\"")) && (rawPayload.lines || rawPayload.syncLyrics)) {
        const linesArr = rawPayload.lines || rawPayload.syncLyrics;
        if (Array.isArray(linesArr) && linesArr.length > 0) {
          synced = linesArr.map((item: any) => {
            const ms = item.startTimeMs !== undefined ? item.startTimeMs : Math.round((item.time || 0) * 1000);
            const m = Math.floor(ms / 60000);
            const s = Math.floor((ms % 60000) / 1000);
            const cs = Math.floor((ms % 1000) / 10);
            const tag = `[${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}.${String(cs).padStart(2, "0")}]`;
            return `${tag} ${(item.text || item.words || item.line || "").trim()}`;
          }).filter(Boolean).join("\n");
        }
      }

      if (synced) {
        return {
          syncedLyrics: synced,
          plainLyrics: plain || synced.replace(/\[\d+:\d+(?:[.:,]\d+)?\]\s*/g, "").trim(),
          source: src,
        };
      }
      return plain ? { plainLyrics: plain, source: src } : null;
    };

    if (isTauri()) {
      try {
        const readCache = async (artistName: string) => {
          const raw = await invoke<string>("get_cached_lyrics", { artist: artistName, title: cleanTitle });
          const cached = raw?.trim().startsWith("{") ? JSON.parse(raw) : null;
          return cached && !isGeniusSource(cached.Source ?? cached.source) &&
            (cached.SyncedLyrics?.trim() || cached.PlainLyrics?.trim()) ? cached : null;
        };
        let cached = await readCache(cleanArtist);
        if (!cached && primaryArtist && primaryArtist !== cleanArtist) cached = await readCache(primaryArtist);
        if (cached) {
          const data: LyricsData = {
            syncedLyrics: cached.SyncedLyrics || "",
            plainLyrics: cached.PlainLyrics || "",
            source: cached.Source || cached.source || "local_cache",
          };
          if (data.syncedLyrics?.trim()) return data;
          plainFallback = data;
        }
      } catch (e) {
        console.warn("[Lyrics] Cache lookup error:", e);
      }
    }
    const findSynced = (...providers: Promise<LyricsData | null>[]) =>
      Promise.any(providers.map(async provider => {
        const data = await provider;
        if (data?.syncedLyrics?.trim()) return data;
        if (data?.plainLyrics?.trim()) plainFallback ??= data;
        throw new Error("No timed lyrics");
      })).catch(() => null);

    const fetchSoundyLyrics = async () => {
      const fallbackUrl = `https://soundy.space/api/lyrics?artist=${encodeURIComponent(cleanArtist)}&title=${encodeURIComponent(cleanTitle)}`;
      const data = JSON.parse(await safeFetch(fallbackUrl));
      return normalizeLyricsPayload(data, data?.source || "lrclib");
    };

    const fetchLrclibLyrics = async () => {
      const lrclibUrl = `https://lrclib.net/api/get?artist_name=${encodeURIComponent(cleanArtist)}&track_name=${encodeURIComponent(cleanTitle)}`;
      const res = await fetch(lrclibUrl, { signal: AbortSignal.timeout(4500) });
      return res.ok ? normalizeLyricsPayload(await res.json(), "lrclib") : null;
    };

    const synced = await findSynced(this.getMusixmatchLyrics(cleanArtist, cleanTitle), fetchSoundyLyrics())
      ?? await findSynced(fetchLrclibLyrics(), this.getZarzLyrics(cleanArtist, title.trim(), durationSec));
    if (synced && synced.source !== "zarz") cacheResult(synced);
    return synced ?? plainFallback;
  },

  getGeniusVerseSections(artist: string, title: string): Promise<GeniusVerseSection[]> {
    const cleanArtist = artist.trim();
    const cleanTitle = this.cleanSongTitle(title);
    if (!cleanArtist || !cleanTitle || !isTauri()) return Promise.resolve([]);
    const key = `${cleanArtist.toLowerCase()}::${cleanTitle.toLowerCase()}`;
    const existing = geniusSectionsCache.get(key);
    if (existing) return existing;

    const task = (async (): Promise<GeniusVerseSection[]> => {
      try {
        const primaryArtist = cleanArtist.split(/,|&|\bfeat\.?|\bft\.?|\s[x×]\s/i)[0].trim() || cleanArtist;
        const query = `${primaryArtist} ${cleanTitle}`;
        const searchUrl = `https://genius.com/api/search/multi?per_page=5&q=${encodeURIComponent(query)}`;
        const raw = await safeFetch(searchUrl);
        const data = JSON.parse(raw);
        const sections = data?.response?.sections;
        if (!Array.isArray(sections)) return [];
        const songSection = sections.find((s: any) => s?.type === "song" && Array.isArray(s?.hits));
        const hits: any[] = songSection?.hits || [];
        const bestHit = hits.find((h: any) => {
          const t = String(h?.result?.title || "").toLowerCase();
          return t && (t.includes(cleanTitle.toLowerCase()) || cleanTitle.toLowerCase().includes(t));
        }) || hits[0];
        const pageUrl = bestHit?.result?.url;
        if (typeof pageUrl !== "string" || !pageUrl.startsWith("https://genius.com/")) return [];
        const html = await safeFetch(pageUrl);
        return extractGeniusSectionsFromHtml(html);
      } catch {
        return [];
      }
    })();

    geniusSectionsCache.set(key, task);
    return task;
  },

  // In-memory artist avatar cache
  _avatarCache: new Map<string, string>(),
  _avatarPromises: new Map<string, Promise<string | null>>(),

  // Load cached home artists from %LOCALAPPDATA%\Soundy\Cache\Home\artists.json
  async loadArtists(): Promise<ArtistInfo[]> {
    try {
      const raw = await invoke<string>("get_home_artists");
      if (raw && raw.trim().startsWith("[")) {
        const arr = JSON.parse(raw);
        return arr.map((a: any) => ({
          id: a.Id || "",
          name: a.Name || "",
          img: a.Img || a.Avatar || "",
          avatar: a.Img || a.Avatar || "",
          subscribers: a.Fans ? `${a.Fans} подписчиков` : "",
          fans: a.Fans || 0,
        }));
      }
    } catch (e) {
      console.warn("Failed to load home artists:", e);
    }
    return [];
  },

  // Query verified official artist press photo from Yandex Music
  async getYandexArtistPhoto(artistName: string): Promise<string | null> {
    try {
      const clean = artistName.split(/,|&|\bfeat\.?|\bft\.?|\s[x×]\s/i)[0].trim();
      if (!clean) return null;
      const url = `https://api.music.yandex.net/search?text=${encodeURIComponent(clean)}&type=artist&page=0`;
      const rawText = await safeFetch(url);
      const data = JSON.parse(rawText);
      const artists = data.result?.artists?.results || [];
      const exact = artists.find((a: any) => a.name.toLowerCase() === clean.toLowerCase()) || artists[0];
      if (exact) {
        const rawUri = exact.cover?.uri || exact.ogImage;
        if (rawUri && typeof rawUri === "string") {
          const photoUrl = "https://" + rawUri.replace("%%", "1000x1000");
          if (isValidAvatarUrl(photoUrl)) {
            return photoUrl;
          }
        }
      }
    } catch (e) {
      console.warn("[Soundy API] getYandexArtistPhoto error:", e);
    }
    return null;
  },

  // Get artist avatar with multi-tier cache (memory -> localStorage -> disk cache -> soundy.space API)
  async getArtistAvatar(artistName: string): Promise<string | null> {
    if (!artistName) return null;
    const clean = artistName.split(/,|&|\bfeat\.?|\bft\.?|\s[x×]\s/i)[0].trim();
    if (!clean) return null;
    const key = clean.toLowerCase();

    // 1. In-memory cache
    if (this._avatarCache.has(key)) {
      return this._avatarCache.get(key) || null;
    }

    // 2. LocalStorage cache
    try {
      const stored = localStorage.getItem(`soundy_avatar_${key}`);
      if (stored) {
        this._avatarCache.set(key, stored);
        return stored;
      }
    } catch {}

    // 3. Deduplicate active request
    if (this._avatarPromises.has(key)) {
      return this._avatarPromises.get(key)!;
    }

    const p = (async () => {
      // 4. Check official Yandex Music artist photo first (highest quality verified photo)
      try {
        const ymPhoto = await this.getYandexArtistPhoto(clean);
        if (ymPhoto) {
          this._avatarCache.set(key, ymPhoto);
          try { localStorage.setItem(`soundy_avatar_${key}`, ymPhoto); } catch {}
          return ymPhoto;
        }
      } catch {}

      // 4b. Check disk cache from artists.json
      try {
        const homeArtists = await this.loadArtists();
        for (const a of homeArtists) {
          if (a.name.toLowerCase() === key && a.avatar) {
            this._avatarCache.set(key, a.avatar);
            try { localStorage.setItem(`soundy_avatar_${key}`, a.avatar); } catch {}
            return a.avatar;
          }
        }
      } catch {}

      // 5. Fetch from Soundy artist page
      try {
        const url = `https://soundy.space/api/artist/page?name=${encodeURIComponent(clean)}`;
        const res = await fetch(url);
        if (res.ok) {
          const data = await res.json();
          const info = data.info || {};
          let avatar = (isValidAvatarUrl(info.avatar) ? info.avatar : null) || 
                       (isValidAvatarUrl(info.img) ? info.img : null) ||
                       (data.top?.find((t: any) => isValidAvatarUrl(t.img || t.cover))?.img) ||
                       (data.releases?.find((r: any) => isValidAvatarUrl(r.img || r.cover))?.img) || null;
          if (avatar && typeof avatar === "string" && isValidAvatarUrl(avatar)) {
            this._avatarCache.set(key, avatar);
            try { localStorage.setItem(`soundy_avatar_${key}`, avatar); } catch {}
            return avatar;
          }
        }
      } catch (err) {
        console.warn(`[Soundy API] Could not fetch avatar for ${clean}:`, err);
      }

      return null;
    })();

    this._avatarPromises.set(key, p);
    const res = await p;
    this._avatarPromises.delete(key);
    return res;
  },

  // Helper: check if track text contains alien / Indian / Arabic scripts when user library doesn't
  isAlienScript(text: string, allowIndic = false, allowArabic = false): boolean {
    if (!allowIndic && /[\u0900-\u0D7F]/.test(text)) return true; // Devanagari, Bengali, Gurmukhi, Gujarati, Oriya, Tamil, Telugu, Kannada, Malayalam
    if (!allowArabic && /[\u0600-\u06FF]/.test(text)) return true; // Arabic, Persian, Urdu
    return false;
  },

  // Helper: filter out bootlegs, tag spam, slowed+reverb, noname Indian/junk
  isSpamOrBootleg(title: string, artist: string): boolean {
    const lower = `${artist} - ${title}`.toLowerCase();
    const badPatterns = [
      /\b(re-?upload(?:ed|ing)?)\b/i,
      /\b(slowed\s*\+?\s*reverb)\b/i,
      /\b(bass\s*boost(?:ed)?)\b/i,
      /\b(8d\s*audio)\b/i,
      /\b(status\s*video)\b/i,
      /\b(whatsapp\s*status)\b/i,
      /\b(ringtone)\b/i,
      /\b(full\s*song)\b/i,
      /\b(lyrics?\s*video)\b/i,
      /\b(mashup)\b/i,
      /\b(sped\s*up)\b/i,
      /\b(nightcore)\b/i,
      /\b(indian\s*remix)\b/i,
      /\b(bhojpuri|punjabi|haryanvi|bollywood)\b/i,
    ];
    return badPatterns.some(p => p.test(lower));
  },

  async getYmSimilarArtists(artistId: string | number): Promise<Array<{ id: string; name: string }>> {
    try {
      const raw = await safeFetch(`https://api.music.yandex.net/artists/${artistId}/similar`);
      const data = JSON.parse(raw);
      const list = data?.result?.similarArtists;
      if (Array.isArray(list)) {
        return list.map((a: any) => ({
          id: String(a.id),
          name: String(a.name || "").trim()
        })).filter(a => a.id && a.name);
      }
    } catch {}
    return [];
  },

  async getYmArtistTopTracks(artistId: string | number, limit = 8): Promise<TrackItem[]> {
    try {
      const raw = await safeFetch(`https://api.music.yandex.net/artists/${artistId}/tracks?page=0&pageSize=${limit}`);
      const data = JSON.parse(raw);
      const list = data?.result?.tracks;
      if (Array.isArray(list)) {
        return list.map((t: any) => this.formatYmTrack(t)).filter((t: TrackItem) => Boolean(t.title && t.artist));
      }
    } catch {}
    return [];
  },

  async getYmTrackSimilar(trackId: string | number, limit = 15): Promise<TrackItem[]> {
    try {
      const cleanId = String(trackId).replace(/^ym:/, "").trim();
      if (!cleanId || !/^\d+$/.test(cleanId)) return [];
      const raw = await safeFetch(`https://api.music.yandex.net/tracks/${cleanId}/similar`);
      const data = JSON.parse(raw);
      const list = data?.result?.similarTracks;
      if (Array.isArray(list)) {
        return list.slice(0, limit).map((t: any) => this.formatYmTrack(t)).filter((t: TrackItem) => Boolean(t.title && t.artist));
      }
    } catch {}
    return [];
  },

  async getYmArtistId(artistName: string): Promise<string | null> {
    const clean = artistName.split(/,|&|\bfeat\.?|\bft\.?/i)[0].trim();
    if (!clean) return null;
    try {
      const searchUrl = `https://api.music.yandex.net/search?text=${encodeURIComponent(clean)}&type=artist&page=0`;
      const raw = await safeFetch(searchUrl);
      const data = JSON.parse(raw);
      const first = data?.result?.artists?.results?.[0];
      if (first?.id) return String(first.id);
    } catch {}
    return null;
  },

  async getYmTrackId(artist: string, title: string): Promise<string | null> {
    const cleanArt = artist.split(/,|&|\bfeat\.?|\bft\.?/i)[0].trim();
    const cleanTit = title.replace(/\(.*?\)|\[.*?\]/g, "").trim();
    if (!cleanArt || !cleanTit) return null;
    try {
      const searchUrl = `https://api.music.yandex.net/search?text=${encodeURIComponent(`${cleanArt} ${cleanTit}`)}&type=track&page=0`;
      const raw = await safeFetch(searchUrl);
      const data = JSON.parse(raw);
      const first = data?.result?.tracks?.results?.[0];
      if (first?.id) return String(first.id);
    } catch {}
    return null;
  },

  // High-Quality Clean Artist Similar Tracks (for Home shelf & Auto-Queue)
  async getArtistSimilarTracks(artistName: string, limit: number = 10): Promise<TrackItem[]> {
    const cleanArtist = artistName.split(/,|&|\bfeat\.?|\bft\.?/i)[0].trim();
    if (!cleanArtist) return [];
    try {
      // 1. Try Last.fm crowdsourced similarity graph (unrivaled accuracy)
      const lastFmSimilar = await this.getLastFmSimilarArtists(cleanArtist, 6);
      if (lastFmSimilar.length > 0) {
        const topSimilarTracks = await Promise.all(
          lastFmSimilar.slice(0, 4).map(sim => this.getLastFmTopTracks(sim, 3))
        );
        const resolved = await this.resolveTrackCandidates(topSimilarTracks.flat(), limit);
        if (resolved.length > 0) {
          return antiClusterShuffle(resolved).slice(0, limit);
        }
      }

      // 2. Fallback to clean catalog search (excluding SoundCloud bootlegs)
      const url = `https://soundy.space/api/similar?scope=wave&artist=${encodeURIComponent(cleanArtist)}`;
      const raw = await safeFetch(url);
      const data = JSON.parse(raw);
      if (Array.isArray(data?.tracks)) {
        const filtered = data.tracks
          .filter((t: any) => t.source !== "sc" && !this.isSpamOrBootleg(t.title || "", t.artist || "") && !this.isAlienScript(`${t.title} ${t.artist}`))
          .map((track: any, index: number): TrackItem => ({
            id: track.id ? String(track.id) : `similar_${cleanArtist}_${index}`,
            num: index + 1,
            title: String(track.title || track.name || "").trim(),
            artist: String(track.artist || track.artists?.map((artist: any) => artist.name).filter(Boolean).join(", ") || cleanArtist).trim(),
            album: track.album || "",
            duration: track.durationStr || (track.duration ? `${Math.floor(track.duration / 60)}:${String(track.duration % 60).padStart(2, "0")}` : "2:30"),
            durationSec: track.duration || 150,
            cover: track.img || track.cover || track.coverUrl || "/assets/placeholder.png",
            coverUrl: track.img || track.cover || track.coverUrl || "/assets/placeholder.png",
            audioUrl: track.url || track.audioUrl || "",
            source: track.source || "ytm",
            liked: false,
          }));
        if (filtered.length > 0) {
          return filtered.slice(0, limit);
        }
      }
    } catch (err) {
      console.warn("[Soundy API] getArtistSimilarTracks error:", err);
    }
    return [];
  },

  // Last.fm Recommendation Engine with automatic Deezer / Yandex / SoundCloud fallbacks
  async getLastFmSimilarArtists(artist: string, limit = 6): Promise<string[]> {
    const clean = artist.split(/,|&|\bfeat\.?|\bft\.?/i)[0].trim();
    if (!clean) return [];

    // 1. Try Last.fm
    try {
      const apiKey = "b25b959554ed76058ac220b7b2e0a026";
      const url = `https://ws.audioscrobbler.com/2.0/?method=artist.getsimilar&artist=${encodeURIComponent(clean)}&api_key=${apiKey}&format=json&limit=${limit}`;
      const raw = await safeFetch(url);
      if (raw && raw.trim().startsWith("{")) {
        const data = JSON.parse(raw);
        if (!data?.error && Array.isArray(data?.similarartists?.artist)) {
          const items = data.similarartists.artist
            .map((a: any) => String(a?.name || "").trim())
            .filter((name: string) => Boolean(name && !this.isAlienScript(name) && !this.isSpamOrBootleg(name, "")));
          if (items.length > 0) return items;
        }
      }
    } catch {}

    // 2. Fallback: Deezer related artists + Yandex Music similar artists
    const results: string[] = [];
    const seen = new Set<string>([clean.toLowerCase()]);
    const pushName = (name: string) => {
      const trimmed = (name || "").trim();
      if (!trimmed || seen.has(trimmed.toLowerCase())) return;
      if (this.isAlienScript(trimmed) || this.isSpamOrBootleg(trimmed, "")) return;
      seen.add(trimmed.toLowerCase());
      results.push(trimmed);
    };

    if (results.length < limit) {
      try {
        const ymSearchRaw = await safeFetch(`https://api.music.yandex.net/search?text=${encodeURIComponent(clean)}&type=artist&page=0`);
        if (ymSearchRaw && ymSearchRaw.trim().startsWith("{")) {
          const ymArtId = JSON.parse(ymSearchRaw)?.result?.artists?.results?.[0]?.id;
          if (ymArtId) {
            const ymSimRaw = await safeFetch(`https://api.music.yandex.net/artists/${ymArtId}/similar`);
            if (ymSimRaw && ymSimRaw.trim().startsWith("{")) {
              const simList = JSON.parse(ymSimRaw)?.result?.similarArtists;
              if (Array.isArray(simList)) {
                simList.forEach((a: any) => pushName(String(a?.name || "")));
              }
            }
          }
        }
      } catch {}
    }

    return results.slice(0, limit);
  },

  async getLastFmTopTracks(artist: string, limit = 3, exactArtist = false): Promise<Array<{ artist: string; title: string; cover?: string; duration?: number }>> {
    const clean = (exactArtist ? artist : artist.split(/,|&|\bfeat\.?|\bft\.?/i)[0]).trim();
    if (!clean) return [];
    const matchesArtist = (name: string) => !exactArtist || waveArtistKey(name) === waveArtistKey(clean);

    // 1. Try Last.fm
    try {
      const apiKey = "b25b959554ed76058ac220b7b2e0a026";
      const url = `https://ws.audioscrobbler.com/2.0/?method=artist.gettoptracks&artist=${encodeURIComponent(clean)}&api_key=${apiKey}&format=json&limit=${limit}`;
      const raw = await safeFetch(url);
      if (raw && raw.trim().startsWith("{")) {
        const data = JSON.parse(raw);
        const list = !data?.error ? data?.toptracks?.track : null;
        if (Array.isArray(list)) {
          const items = list.map((t: any) => {
            const cover = t.image?.find((img: any) => img.size === "extralarge" || img.size === "large")?.["#text"] || "";
            const duration = parseInt(t.duration, 10) || 0;
            return {
              artist: (t?.artist?.name || (exactArtist ? "" : clean)).trim(),
              title: (t?.name || "").trim(),
              cover: cover && !cover.includes("2a96cbd8b46e442fc41c2b86b821562f") ? cover : undefined,
              duration: duration > 0 ? duration : undefined,
            };
          }).filter(t => t.title && matchesArtist(t.artist) && !this.isAlienScript(`${t.artist} ${t.title}`) && !this.isSpamOrBootleg(t.title, t.artist));
          if (items.length > 0) return items;
        }
      }
    } catch {}

    // 2. Fallback: Deezer artist top tracks -> Yandex artist tracks -> SoundCloud search
    const out: Array<{ artist: string; title: string; cover?: string; duration?: number }> = [];
    const seen = new Set<string>();
    const pushTrack = (art: string, tit: string, cover?: string, duration?: number) => {
      const a = (art || clean).trim();
      const t = (tit || "").trim();
      if (!t || (exactArtist && !art) || this.isAlienScript(`${a} ${t}`) || this.isSpamOrBootleg(t, a)) return;
      const key = `${a.toLowerCase()}::${t.toLowerCase()}`;
      if (seen.has(key)) return;
      seen.add(key);
      out.push({ artist: a, title: t, cover, duration });
    };

    if (out.length < limit) {
      try {
        const ymSearchRaw = await safeFetch(`https://api.music.yandex.net/search?text=${encodeURIComponent(clean)}&type=artist&page=0`);
        if (ymSearchRaw && ymSearchRaw.trim().startsWith("{")) {
          const artists = JSON.parse(ymSearchRaw)?.result?.artists?.results;
          const ymArtId = Array.isArray(artists) ? artists.find(a => matchesArtist(a?.name || ""))?.id : undefined;
          if (ymArtId) {
            const ymTracksRaw = await safeFetch(`https://api.music.yandex.net/artists/${ymArtId}/tracks?page=0&pageSize=${limit}`);
            if (ymTracksRaw && ymTracksRaw.trim().startsWith("{")) {
              const tracks = JSON.parse(ymTracksRaw)?.result?.tracks;
              if (Array.isArray(tracks)) {
                tracks.forEach((t: any) => {
                  const formatted = this.formatYmTrack(t);
                  pushTrack(formatted.artist, formatted.title, formatted.cover, formatted.durationSec);
                });
              }
            }
          }
        }
      } catch {}
    }

    if (out.length === 0) {
      try {
        const scRaw = await safeFetch(`https://soundy.space/api/search?q=${encodeURIComponent(clean)}&src=sc`);
        if (scRaw && scRaw.trim().startsWith("[")) {
          const list = JSON.parse(scRaw);
          if (Array.isArray(list)) {
            list.slice(0, limit).forEach((t: any) => pushTrack(
              t?.artist || (exactArtist ? "" : clean),
              t?.title || "",
              t?.img || t?.cover,
              Number(t?.duration) || undefined
            ));
          }
        }
      } catch {}
    }

    return out.slice(0, limit);
  },

  async getLastFmSimilarTracks(artist: string, title: string, limit = 5): Promise<Array<{ artist: string; title: string; cover?: string; duration?: number }>> {
    const cleanArt = artist.split(/,|&|\bfeat\.?|\bft\.?/i)[0].trim();
    const cleanTit = title.replace(/\(.*?\)|\[.*?\]/g, "").trim();
    if (!cleanArt || !cleanTit) return [];

    // 1. Try Last.fm
    try {
      const apiKey = "b25b959554ed76058ac220b7b2e0a026";
      const url = `https://ws.audioscrobbler.com/2.0/?method=track.getsimilar&artist=${encodeURIComponent(cleanArt)}&track=${encodeURIComponent(cleanTit)}&api_key=${apiKey}&format=json&limit=${limit}`;
      const raw = await safeFetch(url);
      if (raw && raw.trim().startsWith("{")) {
        const data = JSON.parse(raw);
        const list = !data?.error ? data?.similartracks?.track : null;
        if (Array.isArray(list)) {
          const items = list.map((t: any) => {
            const cover = t.image?.find((img: any) => img.size === "extralarge" || img.size === "large")?.["#text"] || "";
            const duration = parseInt(t.duration, 10) || 0;
            return {
              artist: (t?.artist?.name || cleanArt).trim(),
              title: (t?.name || "").trim(),
              cover: cover && !cover.includes("2a96cbd8b46e442fc41c2b86b821562f") ? cover : undefined,
              duration: duration > 0 ? duration : undefined,
            };
          }).filter(t => t.artist && t.title && !this.isAlienScript(`${t.artist} ${t.title}`) && !this.isSpamOrBootleg(t.title, t.artist));
          if (items.length > 0) return items;
        }
      }
    } catch {}

    // 2. Fallback: Yandex similar tracks -> soundy.space/api/similar
    const out: Array<{ artist: string; title: string; cover?: string; duration?: number }> = [];
    const seen = new Set<string>();
    const pushTrack = (art: string, tit: string, cover?: string, duration?: number) => {
      const a = (art || cleanArt).trim();
      const t = (tit || "").trim();
      if (!t || this.isAlienScript(`${a} ${t}`) || this.isSpamOrBootleg(t, a)) return;
      const key = `${a.toLowerCase()}::${t.toLowerCase()}`;
      if (seen.has(key)) return;
      seen.add(key);
      out.push({ artist: a, title: t, cover, duration });
    };

    try {
      const ymSearchRaw = await safeFetch(`https://api.music.yandex.net/search?text=${encodeURIComponent(`${cleanArt} ${cleanTit}`)}&type=track&page=0`);
      if (ymSearchRaw && ymSearchRaw.trim().startsWith("{")) {
        const ymTrackId = JSON.parse(ymSearchRaw)?.result?.tracks?.results?.[0]?.id;
        if (ymTrackId) {
          const ymSimRaw = await safeFetch(`https://api.music.yandex.net/tracks/${String(ymTrackId).replace(/^ym:/, "")}/similar`);
          if (ymSimRaw && ymSimRaw.trim().startsWith("{")) {
            const simTracks = JSON.parse(ymSimRaw)?.result?.similarTracks;
            if (Array.isArray(simTracks)) {
              simTracks.slice(0, limit).forEach((t: any) => {
                const formatted = this.formatYmTrack(t);
                pushTrack(formatted.artist, formatted.title, formatted.cover, formatted.durationSec);
              });
            }
          }
        }
      }
    } catch {}

    if (out.length < limit) {
      try {
        const simRaw = await safeFetch(`https://soundy.space/api/similar?scope=wave&artist=${encodeURIComponent(cleanArt)}`);
        if (simRaw && simRaw.trim().startsWith("{")) {
          const tracks = JSON.parse(simRaw)?.tracks;
          if (Array.isArray(tracks)) {
            tracks.slice(0, limit).forEach((t: any) => {
              const art = String(t?.artist || t?.artists?.map((x: any) => x?.name).filter(Boolean).join(", ") || cleanArt);
              pushTrack(art, String(t?.title || t?.name || ""), t?.img || t?.cover || t?.coverUrl, Number(t?.duration) || undefined);
            });
          }
        }
      } catch {}
    }

    return out.slice(0, limit);
  },

  // Fast Parallel Catalog Resolver: transforms Last.fm candidate tracks into official playable tracks
  async resolveTrackCandidates(
    candidates: Array<{ artist: string; title: string; cover?: string; duration?: number }>,
    limit = 35,
    acceptTrack?: (track: TrackItem) => boolean,
  ): Promise<TrackItem[]> {
    if (candidates.length === 0) return [];

    const seen = new Set<string>();
    const uniqueCandidates: Array<{ artist: string; title: string; cover?: string; duration?: number }> = [];
    for (const c of candidates) {
      if (!c.artist || !c.title) continue;
      const key = `${c.artist.toLowerCase()} - ${c.title.toLowerCase()}`.replace(/[\s\-_.,/\\()\[\]]/g, "");
      if (seen.has(key)) continue;
      seen.add(key);
      uniqueCandidates.push(c);
    }

    const toResolve = uniqueCandidates.slice(0, limit + 8);
    const resolveCandidate = async (c: (typeof toResolve)[number]): Promise<TrackItem | null> => {
      const artist = acceptTrack ? c.artist : c.artist.split(/,|&|\bfeat\.?|\bft\.?/i)[0];
      const cleanTitle = c.title.replace(/\(.*?\)|\[.*?\]/g, "").trim();
      const query = encodeURIComponent(`${artist.trim()} ${cleanTitle}`);
      const matches = (track: TrackItem) => !acceptTrack || (
        acceptTrack(track) && waveTrackKey("", track.title) === waveTrackKey("", c.title)
      );
      try {
        const raw = await safeFetch(`https://api.music.yandex.net/search?text=${query}&type=track&page=0`);
        if (raw && raw.trim().startsWith("{")) {
          const data = JSON.parse(raw);
          const results = data?.result?.tracks?.results;
          for (const t of Array.isArray(results) ? (acceptTrack ? results : results.slice(0, 1)) : []) {
            if (!t?.id) continue;
            const formatted = this.formatYmTrack(t);
            if (!matches(formatted)) continue;
            const trackId = String(t.id).replace(/^ym:/, "");
            const albumId = t.albums?.[0]?.id;
            const page = albumId
              ? `https://music.yandex.ru/album/${albumId}/track/${trackId}`
              : `https://music.yandex.ru/track/${trackId}`;
            formatted.url = page;
            formatted.audioUrl = page;
            return formatted;
          }
        }
      } catch {}

      // Try SoundCloud search for underground/SC-only tracks before falling back to YouTube
      try {
        const scRaw = await safeFetch(`https://soundy.space/api/search?q=${query}&src=sc`);
        if (scRaw && scRaw.trim().startsWith("[")) {
          const scList = JSON.parse(scRaw);
          for (const scHit of Array.isArray(scList) ? (acceptTrack ? scList : scList.slice(0, 1)) : []) {
            if (!scHit || !(scHit.url || scHit.id)) continue;
            const track: TrackItem = {
              id: String(scHit.id || `sc_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`),
              title: String(scHit.title || (acceptTrack ? "" : c.title)).trim(),
              artist: String(scHit.artist || (acceptTrack ? "" : c.artist)).trim(),
              album: scHit.album || "",
              duration: scHit.durationStr || "2:30",
              durationSec: Number(scHit.duration) || c.duration || 150,
              cover: scHit.img || scHit.cover || c.cover || "/assets/placeholder.png",
              coverUrl: scHit.img || scHit.cover || c.cover || "/assets/placeholder.png",
              audioUrl: scHit.url || "",
              source: "sc",
            };
            if (matches(track)) return track;
          }
        }
      } catch {}

      if (acceptTrack) return null;

      // High-quality universal YouTube stream fallback for underground / SoundCloud / indie tracks
      const fallbackQuery = `${c.artist} ${c.title}`.trim();
      const cover = c.cover || "/assets/placeholder.png";
      const durationSec = c.duration || 160;
      const min = Math.floor(durationSec / 60);
      const sec = durationSec % 60;
      const fallbackItem: TrackItem = {
        id: `ytm_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        title: c.title,
        artist: c.artist,
        album: "",
        duration: `${min}:${sec < 10 ? "0" : ""}${sec}`,
        durationSec,
        cover,
        coverUrl: cover,
        audioUrl: `https://soundy.space/api/stream/yt?q=${encodeURIComponent(fallbackQuery)}&quality=high`,
        source: "ytm",
      };
      return fallbackItem;
    };

    let nextIndex = 0;
    let found = 0;
    const resolved: Array<TrackItem | undefined> = [];
    const worker = async () => {
      while (nextIndex < toResolve.length && found < limit) {
        const index = nextIndex++;
        const track = await resolveCandidate(toResolve[index]);
        if (!track) continue;
        resolved[index] = track;
        found++;
      }
    };
    await Promise.all(Array.from({ length: Math.min(6, toResolve.length) }, worker));
    return resolved.filter((track): track is TrackItem => Boolean(track)).slice(0, limit);
  },

  // =========================================================================
  // Pure Taste-Driven Smart My Wave ("Моя волна") Recommendation Engine
  // Deeply personalized to user taste, liked tracks, playlists and history.
  // Strictly filtered from bootlegs, tag spam, and alien scripts (no noname/Indian junk).
  // =========================================================================
  async getWaveTracks(options?: string | {
    mood?: string;
    currentTrack?: TrackItem | null;
    seedArtist?: string;
    seedTitle?: string;
    selectedArtists?: string[];
    queuedTracks?: readonly TrackItem[];
    userPlaylists?: any[];
    recentTracks?: any[];
    savedArtists?: any[];
  }): Promise<TrackItem[]> {
    let mood = "любое";
    let currentTrack: TrackItem | null = null;
    let seedArtist = "";
    let seedTitle = "";
    let selectedArtistsOpt: string[] | undefined;
    let queuedTracks: readonly TrackItem[] = [];
    let userPlaylists: any[] = [];
    let recentTracks: any[] = [];
    let savedArtists: any[] = [];

    if (typeof options === "string") {
      mood = options;
    } else if (options) {
      mood = options.mood || "любое";
      currentTrack = options.currentTrack || null;
      seedArtist = options.seedArtist || "";
      seedTitle = options.seedTitle || "";
      selectedArtistsOpt = options.selectedArtists;
      queuedTracks = options.queuedTracks || [];
      userPlaylists = options.userPlaylists || [];
      recentTracks = options.recentTracks || [];
      savedArtists = options.savedArtists || [];
    }

    const { waveExploration, waveLanguage, wavePureSound, waveTasteOverrides, selectedTasteArtists } = getPlayerPreferences();

    const getTrackTitle = (t: any) => String(t?.title || t?.Title || "").trim();
    const getTrackArtist = (t: any) => String(t?.artist || t?.Artist || "").trim();
    const isTrackLiked = (t: any) => Boolean(t?.liked || t?.Liked || t?.isLiked || t?.IsLiked);

    // Extract all tracks from all playlists (supporting both lowercase and uppercase properties)
    const allPlaylistTracks: any[] = [];
    const likedTracks: any[] = [];

    userPlaylists.forEach(p => {
      const pTitle = String(p?.title || p?.Title || "");
      const isLikedPl = pTitle === "❤️" || /любим/i.test(pTitle) || /favorites/i.test(pTitle);
      const pTracks = Array.isArray(p?.tracks) ? p.tracks : (Array.isArray(p?.Tracks) ? p.Tracks : []);
      pTracks.forEach((t: any) => {
        allPlaylistTracks.push(t);
        if (isLikedPl || isTrackLiked(t)) {
          likedTracks.push(t);
        }
      });
    });

    recentTracks.forEach((t: any) => {
      if (isTrackLiked(t)) {
        likedTracks.push(t);
      }
    });

    // Detect user alphabet / script profile (strictly ban alien scripts like Indic/Arabic if user has none)
    const allUserTexts = [
      ...recentTracks.map(t => `${getTrackArtist(t)} ${getTrackTitle(t)}`),
      ...likedTracks.map(t => `${getTrackArtist(t)} ${getTrackTitle(t)}`),
      ...allPlaylistTracks.map(t => `${getTrackArtist(t)} ${getTrackTitle(t)}`),
      ...savedArtists.map((a: any) => String(a?.name || a?.Name || "")),
    ];
    const userHasIndic = allUserTexts.some(txt => /[\u0900-\u0D7F]/.test(txt));
    const userHasArabic = allUserTexts.some(txt => /[\u0600-\u06FF]/.test(txt));

    // Build User Taste Profile with Artist Affinity Scoring
    const artistScores: Record<string, number> = {};
    const artistOriginalNames: Record<string, string> = {};
    const trackSeedPool: Array<{ artist: string; title: string; ymId?: string }> = [];

    const addScore = (rawArt: string, pts: number) => {
      const art = rawArt.split(/,|&|\bfeat\.?|\bft\.?/i)[0].trim();
      if (!art) return;
      const key = art.toLowerCase();
      const override = waveTasteOverrides[key];
      if (override === "never") return; // Completely blacklisted artist
      const multiplier = override === "more" ? 2.5 : (override === "less" ? 0.3 : 1.0);
      artistScores[key] = (artistScores[key] || 0) + (pts * multiplier);
      if (!artistOriginalNames[key]) artistOriginalNames[key] = art;
    };

    // 0. User's explicitly selected 5 Taste Artists (highest priority anchor)
    const activeSelectedArtists = (
      selectedArtistsOpt ?? (selectedTasteArtists || []).map(a => a?.name)
    ).map(a => String(a || "").trim()).filter(Boolean).slice(0, 5);
    activeSelectedArtists.forEach((name, i) => {
      addScore(name, 140 - i * 8);
    });

    // 1. Saved artists (+30 each)
    savedArtists.forEach((a: any) => {
      const name = String(a?.name || a?.Name || "").trim();
      if (name) addScore(name, 30);
    });

    // 2. Liked tracks (+20 each)
    likedTracks.forEach((t: any) => {
      const art = getTrackArtist(t);
      const tit = getTrackTitle(t);
      if (art) {
        addScore(art, 20);
        if (tit && trackSeedPool.length < 15) {
          const ymId = String(t?.id || t?.Id || "").startsWith("ym:") ? String(t.id || t.Id).replace(/^ym:/, "") : undefined;
          trackSeedPool.push({ artist: art, title: tit, ymId });
        }
      }
    });

    // 3. Recently played (16 down to 2)
    recentTracks.forEach((t: any, idx: number) => {
      const art = getTrackArtist(t);
      const tit = getTrackTitle(t);
      if (art) {
        const weight = Math.max(3, 16 - idx);
        addScore(art, weight);
        if (tit && trackSeedPool.length < 20) {
          const ymId = String(t?.id || t?.Id || "").startsWith("ym:") ? String(t.id || t.Id).replace(/^ym:/, "") : undefined;
          trackSeedPool.push({ artist: art, title: tit, ymId });
        }
      }
    });

    // 4. Current track / Context seed
    if (currentTrack) {
      const art = getTrackArtist(currentTrack);
      const tit = getTrackTitle(currentTrack);
      if (art) {
        addScore(art, 50);
        if (tit) {
          const ymId = String(currentTrack.id || "").startsWith("ym:") ? String(currentTrack.id).replace(/^ym:/, "") : undefined;
          trackSeedPool.unshift({ artist: art, title: tit, ymId });
        }
      }
    }

    if (seedArtist) {
      addScore(seedArtist, 120);
      if (seedTitle) {
        trackSeedPool.unshift({ artist: seedArtist, title: seedTitle });
      }
    }

    // 5. Seed user's curated artists with active base affinity
    if (!Object.keys(artistScores).length) USER_CURATED_ARTISTS.forEach((art, i) => {
      addScore(art, Math.max(12, 35 - Math.floor(i / 2)));
    });

    // Top artists sorted by user affinity
    let topSeedArtists = Object.entries(artistScores)
      .sort((a, b) => b[1] - a[1])
      .map(([key]) => artistOriginalNames[key])
      .filter(Boolean);

    // High quality default if user has zero history
    if (topSeedArtists.length === 0) {
      topSeedArtists = ["dead larry", "dekma", "симочка", "BUSHIDO ZHO", "Платина", "shadowraze"];
    }

    // =========================================================================
    // LAST.FM CROWDSOURCED RECOMMENDATION ENGINE
    // Completely driven by real listening correlation graphs from millions of users
    // =========================================================================
    const candidatePool: Array<{ artist: string; title: string }> = [];
    const isFocusedSeed = Boolean(seedArtist && (!selectedArtistsOpt?.length || seedTitle));
    const isRefill = queuedTracks.length > 0;
    const selectedArtistKeys = new Set(activeSelectedArtists.map(waveArtistKey));
    const restrictToSelectedArtists = !isFocusedSeed && selectedArtistKeys.size > 0;
    const hasSelectedArtist = ({ artist, artists }: Pick<TrackItem, "artist" | "artists">) => {
      if (artists?.length) return artists.some(name => selectedArtistKeys.has(waveArtistKey(name)));
      return selectedArtistKeys.has(waveArtistKey(artist)) ||
        waveArtistCredits(artist).some(name => selectedArtistKeys.has(waveArtistKey(name)));
    };

    if (isFocusedSeed && seedArtist) {
      // Focused Artist / Track Wave (e.g., started from ArtistView or "Вкус по треку")
      const [simTracks, simArtists, selfTop] = await Promise.all([
        seedTitle ? this.getLastFmSimilarTracks(seedArtist, seedTitle, isRefill ? 35 : 15) : Promise.resolve([]),
        this.getLastFmSimilarArtists(seedArtist, isRefill ? 16 : 10),
        this.getLastFmTopTracks(seedArtist, isRefill ? 16 : 6),
      ]);

      const simArtistsTracks = await Promise.all(
        simArtists.slice(0, isRefill ? 10 : 6).map(simArt => this.getLastFmTopTracks(simArt, isRefill ? 10 : 4))
      );

      candidatePool.push(...simTracks, ...selfTop, ...simArtistsTracks.flat());
    } else if (restrictToSelectedArtists) {
      const tracksPerArtist = isRefill ? 50 : 20;
      const artistTracks = await Promise.all(activeSelectedArtists.map(artist =>
        this.getLastFmTopTracks(artist, tracksPerArtist, true)
      ));
      for (let index = 0; index < tracksPerArtist; index++) {
        for (const tracks of artistTracks) {
          if (tracks[index]) candidatePool.push(tracks[index]);
        }
      }
    } else {
      const seedArtistsForWave = topSeedArtists.slice(0, isRefill ? 7 : 5);
      const trackSeedJobs = trackSeedPool.slice(0, 3).map(seed =>
          this.getLastFmSimilarTracks(seed.artist, seed.title, isRefill ? 24 : 12)
      );

      // 2. Artist Similarity & Top Tracks (for user's selected/top 5 artists)
      const artistSimilarJobs = seedArtistsForWave.map(async (art) => {
        const selfTopPromise = this.getLastFmTopTracks(art, isRefill ? 12 : 5);
        const similar = await this.getLastFmSimilarArtists(art, 8);
        const topTracksPromises = similar.slice(0, 4).map(simArt =>
          this.getLastFmTopTracks(simArt, isRefill ? 8 : 3)
        );
        const [selfTracks, ...simLists] = await Promise.all([selfTopPromise, ...topTracksPromises]);
        return [...selfTracks, ...simLists.flat()];
      });

      const [trackSeedsResult, artistSeedsResult] = await Promise.all([
        Promise.all(trackSeedJobs),
        Promise.all(artistSimilarJobs),
      ]);

      candidatePool.push(...trackSeedsResult.flat(), ...artistSeedsResult.flat());
    }

    // 3. Golden Interleaving of user's own library tracks (skip when user explicitly chose 5 artists or focused wave)
    const keyOf = (track: { artist: string; title: string }) => waveTrackKey(getTrackArtist(track), getTrackTitle(track));
    const knownTitles = new Set([...allPlaylistTracks, ...recentTracks].map(keyOf));
    const recentlyHeard = new Set([...recentTracks.slice(0, 15), ...queuedTracks].map(keyOf));
    if (currentTrack) recentlyHeard.add(keyOf(currentTrack));
    const discovery = mood === "незнакомое" || mood === "открытия";

    const resolvedFamiliar: TrackItem[] = [];
    if (!isFocusedSeed && activeSelectedArtists.length === 0 && mood !== "незнакомое" && mood !== "открытия") {
      const favoritesPool = likedTracks.filter(t => !recentlyHeard.has(keyOf(t)));
      if (favoritesPool.length > 0) {
        const favLimit = waveExploration === "familiar" ? 14 : (waveExploration === "discover" ? 2 : 7);
        const pickedFavs = [...favoritesPool].sort(() => 0.5 - Math.random()).slice(0, favLimit);
        pickedFavs.forEach((t: any, i: number) => {
          const art = getTrackArtist(t);
          const tit = getTrackTitle(t);
          if (art && tit) {
            resolvedFamiliar.push({
              id: String(t.id || t.Id || `fav_${i}_${Date.now()}`),
              num: i + 1,
              title: tit,
              artist: art,
              album: t.album || t.Album || "",
              duration: t.duration || t.DurationStr || "2:30",
              durationSec: t.durationSec || 150,
              cover: t.cover || t.CoverUrl || "/assets/placeholder.png",
              coverUrl: t.cover || t.CoverUrl || "/assets/placeholder.png",
              audioUrl: t.audioUrl || t.AudioUrl || "",
              source: t.source || t.Source || "ym",
              liked: true,
            });
          }
        });
      }
    }

    // 4. Quality Gate & Deduplication on Candidate Pool
    const cleanCandidates: Array<{ artist: string; title: string }> = [];
    const seenCandidates = new Set<string>();

    for (const c of candidatePool) {
      if (!c.artist || !c.title) continue;
      if (restrictToSelectedArtists && !hasSelectedArtist(c)) continue;
      const artKey = c.artist.toLowerCase().trim();
      if (waveTasteOverrides[artKey] === "never") continue;
      if (this.isAlienScript(`${c.title} ${c.artist}`, userHasIndic, userHasArabic)) continue;
      if (this.isSpamOrBootleg(c.title, c.artist)) continue;
      if (wavePureSound && /\b(slowed|reverb|bass\s*boosted|re-upload|speed\s*up)\b/i.test(`${c.title} ${c.artist}`)) continue;
      if (waveLanguage === "ru" && (!/[а-яё]/i.test(c.title) && !/[а-яё]/i.test(c.artist))) continue;
      if (waveLanguage === "non-ru" && (/[а-яё]/i.test(c.title) || /[а-яё]/i.test(c.artist))) continue;

      const norm = keyOf(c);
      if (seenCandidates.has(norm) || recentlyHeard.has(norm) || (discovery && knownTitles.has(norm))) continue;
      seenCandidates.add(norm);

      cleanCandidates.push(c);
    }

    // 5. Parallel resolution of Last.fm candidate tracks into official playable tracks
    const trackLimit = isRefill ? 24 : 10;
    const resolvedDiscovered = await this.resolveTrackCandidates(
      cleanCandidates, trackLimit, restrictToSelectedArtists ? hasSelectedArtist : undefined,
    );

    const seenTracks = new Set(recentlyHeard);
    const allowed = (track: TrackItem) => {
      const key = keyOf(track);
      const primary = track.artist.split(/,|&|\bfeat\.?|\bft\.?/i)[0].trim().toLowerCase();
      const cyrillic = /[а-яё]/i.test(track.artist + " " + track.title);
      return Boolean(track.artist && track.title) &&
        (!restrictToSelectedArtists || hasSelectedArtist(track)) &&
        waveTasteOverrides[primary] !== "never" &&
        !(discovery && knownTitles.has(key)) &&
        !this.isSpamOrBootleg(track.title, track.artist) &&
        !(wavePureSound && /\b(slowed|reverb|bass\s*boosted|re-upload|speed\s*up)\b/i.test(track.title + " " + track.artist)) &&
        !((waveLanguage === "ru" || mood === "язык: только ru") && !cyrillic) &&
        !((waveLanguage === "non-ru" || mood === "язык: не ru") && cyrillic);
    };
    const uniqueAllowed = (track: TrackItem) => {
      const key = keyOf(track);
      if (seenTracks.has(key) || !allowed(track)) return false;
      seenTracks.add(key);
      return true;
    };
    const cleanList = [...resolvedFamiliar, ...resolvedDiscovered].filter(uniqueAllowed);

    // =========================================================================
    // MOOD CONDITIONING
    // =========================================================================
    const normalizedMood = mood.toLowerCase().trim();
    if (normalizedMood === "для вас" || normalizedMood === "любимое") {
      // For You: prioritize user's favorite artists & recent familiar vibes
      cleanList.sort((a, b) => {
        const aScore = (artistScores[a.artist.toLowerCase()] || 0) + (knownTitles.has(keyOf(a)) ? 30 : 0);
        const bScore = (artistScores[b.artist.toLowerCase()] || 0) + (knownTitles.has(keyOf(b)) ? 30 : 0);
        return bScore - aScore;
      });
    } else if (normalizedMood === "новые имена") {
      // New Names: prioritize emerging artists with lower user familiarity
      cleanList.sort((a, b) => (artistScores[a.artist.toLowerCase()] || 0) - (artistScores[b.artist.toLowerCase()] || 0));
    } else if (normalizedMood === "вкус по треку" || normalizedMood === "вкус_по_треку") {
      // Taste by Track: prioritize tracks closely related to the seed artist
      if (seedArtist) {
        cleanList.sort((a, b) => {
          const aMatch = a.artist.toLowerCase().includes(seedArtist.toLowerCase()) ? 20 : 0;
          const bMatch = b.artist.toLowerCase().includes(seedArtist.toLowerCase()) ? 20 : 0;
          return bMatch - aMatch;
        });
      }
    }

    // Smooth Anti-Clustering Shuffle (distributes artists evenly across the queue)
    const shuffledList = antiClusterShuffle(cleanList);

    // Fallback if needed: use user's own library tracks instead of generic foreign pop
    if (shuffledList.length < 5 && !isFocusedSeed && !discovery && allPlaylistTracks.length > 0) {
      const additions = allPlaylistTracks.map((t, idx) => ({
        id: String(t.id || t.Id || `pl_fallback_${idx}`),
        num: idx + 1,
        title: getTrackTitle(t) || "Без названия",
        artist: getTrackArtist(t) || "Исполнитель",
        artists: [t.artists, t.Artists].find(Array.isArray)?.filter((name: unknown) => typeof name === "string"),
        album: t.album || t.Album || "",
        duration: t.duration || t.DurationStr || "2:30",
        cover: t.cover || t.CoverUrl || "/assets/placeholder.png",
        coverUrl: t.cover || t.CoverUrl || "/assets/placeholder.png",
        audioUrl: t.audioUrl || t.AudioUrl || "",
        url: t.url || t.Url || "",
        source: t.source || t.Source || "ytm",
        liked: isTrackLiked(t),
      })).filter(uniqueAllowed);
      return antiClusterShuffle([...shuffledList, ...additions.slice(0, trackLimit)]).slice(0, trackLimit).map((t, idx) => ({ ...t, num: idx + 1 }));
    }

    return shuffledList.slice(0, trackLimit).map((t, idx) => ({ ...t, num: idx + 1 }));
  },

  async searchArtistsForPicker(query: string, limit = 12): Promise<Array<{ name: string; avatar: string; genre?: string }>> {
    const clean = query.trim();
    if (!clean) return [];
    const results: Array<{ name: string; avatar: string; genre?: string }> = [];
    const seen = new Map<string, (typeof results)[number]>();
    const pushArtist = (name: string, avatar?: string, genre?: string) => {
      const trimmed = (name || "").trim();
      if (!trimmed) return;
      const key = trimmed.toLowerCase();
      const existing = seen.get(key);
      if (existing) {
        if (!existing.avatar && avatar) existing.avatar = avatar;
        return;
      }
      const artist = { name: trimmed, avatar: avatar || "", genre };
      seen.set(key, artist);
      results.push(artist);
    };

    const [ymRes] = await Promise.allSettled([
      safeFetch(`https://api.music.yandex.net/search?text=${encodeURIComponent(clean)}&type=artist&page=0`),
    ]);

    if (ymRes.status === "fulfilled" && ymRes.value?.trim().startsWith("{")) {
      try {
        const list = JSON.parse(ymRes.value)?.result?.artists?.results || [];
        list.slice(0, limit).forEach((a: any) => {
          const avatar = yandexArtwork(a?.cover?.uri || a?.ogImage, 400);
          const genre = Array.isArray(a?.genres) && a.genres.length > 0 ? String(a.genres[0]) : undefined;
          pushArtist(a?.name || "", avatar, genre);
        });
      } catch {}
    }

    return results.slice(0, limit);
  },

  async getPersonalizedReleases(artists: string[], limit = 16): Promise<TrackItem[]> {
    const cleanArtists = artists.map(a => a.trim()).filter(Boolean).slice(0, 5);
    if (cleanArtists.length === 0) return [];

    const candidatePool: Array<{ artist: string; title: string; cover?: string; duration?: number }> = [];
    await Promise.all(
      cleanArtists.map(async (art) => {
        const [ownTracks, similarNames] = await Promise.all([
          this.getLastFmTopTracks(art, 3),
          this.getLastFmSimilarArtists(art, 2),
        ]);
        candidatePool.push(...ownTracks);
        const simTracks = await Promise.all(
          similarNames.slice(0, 2).map(sim => this.getLastFmTopTracks(sim, 2))
        );
        candidatePool.push(...simTracks.flat());
      })
    );

    const resolved = await this.resolveTrackCandidates(candidatePool, limit);
    return antiClusterShuffle(resolved).slice(0, limit);
  },

  // Load "Современное" from Cache/Home/modern.json
  async loadModernTracks(): Promise<TrackItem[]> {
    try {
      const raw = await invoke<string>("get_home_modern");
      if (raw && raw.trim().startsWith("[")) {
        const arr = JSON.parse(raw);
        return arr.map((t: any, i: number) => ({
          id: t.Id || `modern_${i}`,
          num: i + 1,
          title: t.Title || "Без названия",
          artist: t.Artist || "Неизвестный исполнитель",
          album: t.Album || "",
          duration: t.DurationStr || "2:30",
          cover: t.CoverUrl || "/assets/placeholder.png",
          coverUrl: t.CoverUrl || "/assets/placeholder.png",
          audioUrl: t.AudioUrl || "",
          source: t.Source || "ym",
          liked: t.IsLiked || false,
        }));
      }
    } catch (e) {
      console.warn("Failed to load modern tracks:", e);
    }
    return [];
  },

  // Load "Актуальные релизы" from Cache/Home/releases.json
  async loadReleasesTracks(): Promise<TrackItem[]> {
    try {
      const raw = await invoke<string>("get_home_releases");
      if (raw && raw.trim().startsWith("[")) {
        const arr = JSON.parse(raw);
        return arr.map((t: any, i: number) => ({
          id: t.Id || `rel_${i}`,
          num: i + 1,
          title: t.Title || "Без названия",
          artist: t.Artist || "Неизвестный исполнитель",
          album: t.Album || "",
          duration: t.DurationStr || "2:30",
          cover: t.CoverUrl || "/assets/placeholder.png",
          coverUrl: t.CoverUrl || "/assets/placeholder.png",
          audioUrl: t.AudioUrl || "",
          source: t.Source || "ytm",
          liked: t.IsLiked || false,
        }));
      }
    } catch (e) {
      console.warn("Failed to load releases tracks:", e);
    }
    return [];
  },
};

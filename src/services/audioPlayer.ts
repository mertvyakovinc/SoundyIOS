import { accountStorageKey } from "./profileStore";
// Soundy Real Audio Engine (HTML5 Web Audio / MediaStream with Instant Preload Buffer)

import { invoke, isTauri } from "@tauri-apps/api/core";
import { preloadCovers } from "../components/CoverImage";
import { catalogProviderNames, trackCatalogProvider, type CatalogPlayback } from "./catalogPlayback";
import { playbackUrl, relayOriginal, setPlaybackSource } from "./audioRelay";
import { musicApi, safeFetch } from "./musicApi";
import { getLocalAudioUrl } from "./localAudioStore";
import { AudioEffects } from "./audioEffects";
import { getPlayerPreferences, setPlayerPreference, subscribePlayerPreferences } from "./playerPreferences";

type AudioOutputElement = HTMLAudioElement & { setSinkId?: (id: string) => Promise<void> };

export interface TrackItem {
  id?: string;
  num?: number;
  title: string;
  artist: string;
  artists?: string[];
  album?: string;
  duration?: string | number;
  durationSec?: number;
  cover?: string;
  coverUrl?: string;
  audioUrl?: string;
  catalogUrl?: string;
  url?: string;
  source?: string;
  liked?: boolean;
  isFlac?: boolean;
  aiGenerated?: boolean;
  explicit?: boolean;
}

export type WaveQueueLoader = (queue: readonly TrackItem[]) => Promise<TrackItem[]>;

const STREAM_BASE = "https://soundy.space/api/stream/";

export function getTrackKey(track: TrackItem) {
  const url = track.audioUrl || track.url;
  if (track.id) return `${track.source ?? ""}:${track.id}`;
  return url || track;
}

function httpUrl(value?: string) {
  if (!value || !/^https?:\/\//i.test(value)) return null;
  try {
    return new URL(value);
  } catch {
    return null;
  }
}

function isCatalogTrack(track: TrackItem): boolean {
  return Boolean(trackCatalogProvider(track));
}

function isYandexMusicPage(url: URL) {
  return /^music\.yandex\.(ru|com|by|kz|uz|com\.tr)$/i.test(url.hostname);
}

export function getYandexTrackId(track: Pick<TrackItem, "source" | "id">) {
  if (track.source !== "ym" && !track.id?.startsWith("ym:")) return;
  return /^(?:ym:)?(\d+)(?::\d+)?$/.exec(track.id || "")?.[1];
}

export function getYandexTrackLink(track: TrackItem): string | undefined {
  if (track.source !== "ym" && !track.id?.startsWith("ym:")) return;
  const id = getYandexTrackId(track);
  for (const value of [track.audioUrl, track.url]) {
    const url = httpUrl(value);
    if (!url || !isYandexMusicPage(url)) continue;
    const match = /^(\/album\/\d+)?\/track\/(\d+)\/?$/.exec(url.pathname);
    if (match && (!id || id === match[2])) return `https://music.yandex.ru${url.pathname}`;
  }
  if (id) return `https://music.yandex.ru/track/${id}`;
}

type PlaybackListener = (state: {
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  isMuted: boolean;
  currentTrack: TrackItem | null;
  queue: TrackItem[];
  currentIndex: number;
  history: TrackItem[];
  isLoading: boolean;
  catalogStream: CatalogPlayback["kind"] | null;
  error: { message: string } | null;
}) => void;

class AudioPlayerService {
  private effects = new AudioEffects();
  private visualizers = 0;
  private audio: HTMLAudioElement | null = null;
  private preloadedAudio: HTMLAudioElement | null = null;
  private preloadedCatalogKind: CatalogPlayback["kind"] | null = null;
  private preloadedTrackKey: ReturnType<typeof getTrackKey> | null = null;
  private fadePending: HTMLAudioElement | null = null;
  private fadeFrom: HTMLAudioElement | null = null;
  private fadeTimer: ReturnType<typeof setInterval> | undefined;
  private fadeProgress = 1;
  private extensionInFlight: string | null = null;
  private extensionGeneration = 0;
  private knownOutputs = new Set<string>();
  private outputApplied = "";
  private preloadTimer: ReturnType<typeof setTimeout> | undefined;
  private playbackRequest = 0;
  private userVolume: number = 0.75;
  private volumeSaveTimer: ReturnType<typeof setTimeout> | undefined;
  private pendingVolumeSave: { key: string; value: string } | undefined;
  private isMuted: boolean = false;
  private audioQuality: "4k" | "1411k" | "320k" = "4k";

  private queue: TrackItem[] = [];
  private waveQueue: {
    load: WaveQueueLoader;
    pending?: Promise<void>;
    prefetchedAt?: TrackItem;
  } | null = null;
  private currentIndex: number = -1;
  private history: TrackItem[] = [];
  private listeners: Set<PlaybackListener> = new Set();
  private timeListeners = new Set<(time: number) => void>();
  private volumeListeners = new Set<() => void>();
  private isLoading: boolean = false;
  private catalogStream: CatalogPlayback["kind"] | null = null;
  private error: { message: string } | null = null;
  private stallWatchdogTimer: any = null;
  private exactStreamCache = new Map<string, { url: string; expires: number }>();
  private failedStreamUrls = new Set<string>();
  private isRecoveringPlayback = false;
  private scClientIdCache: { id: string; expires: number } | null = null;
  private scClientIdPromise: Promise<string | null> | null = null;
  private directScStreamCache = new Map<string, { url: string; expires: number }>();
  private ytStreamUnhealthyUntil = 0;

  private markStreamFailed(url: string) {
    if (!url) return;
    this.failedStreamUrls.add(url);
    if (url.includes("/api/stream/yt")) {
      this.ytStreamUnhealthyUntil = Date.now() + 180_000;
      for (const [k, v] of this.exactStreamCache.entries()) {
        if (v.url.includes("/api/stream/yt")) this.exactStreamCache.delete(k);
      }
    }
  }

  constructor() {
    this.loadSavedVolume();
    if (typeof window !== "undefined") window.addEventListener("pagehide", this.saveVolume);
    this.initAudio();
    this.outputApplied = getPlayerPreferences().outputDevice;
    let { mediaKeys, crossfade: previousCrossfade } = getPlayerPreferences();
    subscribePlayerPreferences(() => {
      const { playbackRate, pitchWithSpeed, preloadNext, crossfade, mediaKeys: nextMediaKeys, outputDevice } = getPlayerPreferences();
      if (outputDevice !== this.outputApplied && this.audio) {
        this.outputApplied = outputDevice;
        void this.routeAudio(this.audio, outputDevice).catch(() => {});
        if (this.preloadedAudio) void this.routeAudio(this.preloadedAudio, outputDevice).catch(() => this.clearPreloadedAudio());
      }
      if (this.audio) {
        if (this.audio.playbackRate !== playbackRate) this.audio.playbackRate = playbackRate;
        this.applyPreservePitch(this.audio, !pitchWithSpeed);
        void this.prepareEffects(this.audio);
      }
      if (mediaKeys !== nextMediaKeys) {
        mediaKeys = nextMediaKeys;
        this.setMediaHandlers();
      }
      if (!preloadNext && !crossfade) {
        clearTimeout(this.preloadTimer);
        this.clearPreloadedAudio();
      }
      if (crossfade !== previousCrossfade) {
        if (!crossfade) this.stopFade();
        else if (this.audio && !this.audio.paused) {
          if (this.preloadedAudio) this.preloadedAudio.preload = "auto";
          else this.startPreloadTimer(this.audio);
        }
        previousCrossfade = crossfade;
      }
    });
    if (typeof navigator !== "undefined" && navigator.mediaDevices) {
      const refresh = () => void this.refreshOutputs();
      navigator.mediaDevices.addEventListener("devicechange", refresh);
      refresh();
    }
    if (typeof window !== "undefined") {
      setTimeout(() => void this.getSoundCloudClientId(), 1200);
    }
  }

  private loadSavedVolume() {
    if (typeof window === "undefined") return;
    try {
      const saved = localStorage.getItem(accountStorageKey("soundy_volume"));
      if (saved !== null) {
        const val = parseFloat(saved);
        if (!isNaN(val) && val >= 0 && val <= 1) {
          this.userVolume = val;
        }
      }
      const savedMute = localStorage.getItem(accountStorageKey("soundy_muted"));
      if (savedMute === "true") {
        this.isMuted = true;
      }
      const savedQuality = localStorage.getItem(accountStorageKey("soundy_audio_quality"));
      if (savedQuality === "4k" || savedQuality === "1411k" || savedQuality === "320k") {
        this.audioQuality = savedQuality;
      }
    } catch {}
  }

  private startStallWatchdog() {
    this.clearStallWatchdog();
    const request = this.playbackRequest;
    this.stallWatchdogTimer = setTimeout(() => {
      if (request !== this.playbackRequest || !this.isLoading) return;
      const track = this.getCurrentTrack();
      if (track && this.audio && !this.isRecoveringPlayback) {
        void this.recoverPlayback(this.audio, track, request).then(recovered => {
          if (!recovered && request === this.playbackRequest && this.isLoading) {
            this.failPlayback("Трек не успел загрузиться");
          }
        });
      } else {
        this.failPlayback("Трек не успел загрузиться");
      }
    }, 10000);
  }

  private clearStallWatchdog() {
    if (this.stallWatchdogTimer) {
      clearTimeout(this.stallWatchdogTimer);
      this.stallWatchdogTimer = null;
    }
  }

  private startPreloadTimer(audio: HTMLAudioElement) {
    clearTimeout(this.preloadTimer);
    this.preloadTimer = setTimeout(() => {
      if (!audio.paused && this.audio === audio && !this.isLoading) void this.preloadNextTrack();
    }, 0);
  }

  private applyPreservePitch(audio: HTMLAudioElement, preserve: boolean) {
    audio.preservesPitch = preserve;
    (audio as any).mozPreservesPitch = preserve;
    (audio as any).webkitPreservesPitch = preserve;
  }

  private bindAudioEvents(audio: HTMLAudioElement) {
    const prefs = getPlayerPreferences();
    audio.preload = "auto";
    audio.playbackRate = prefs.playbackRate;
    this.applyPreservePitch(audio, !prefs.pitchWithSpeed);

    const on = (event: string, handler: (event: Event) => void) => {
      audio.addEventListener(event, (e) => {
        if (audio === this.audio) handler(e);
      });
    };

    on("timeupdate", () => {
      this.notifyTime();
      this.maybeCrossfade(audio);
    });
    on("seeked", () => this.notifyTime());
    on("durationchange", () => this.notify());
    on("play", () => this.notify());
    on("pause", () => {
      if (!audio.paused) return;
      this.clearStallWatchdog();
      this.notify();
    });
    on("waiting", () => {
      if (!audio.getAttribute("src")) return;
      this.isLoading = true;
      this.startStallWatchdog();
      this.notify();
    });
    on("playing", () => {
      this.isLoading = false;
      this.clearStallWatchdog();
      this.startPreloadTimer(audio);
      void this.prepareEffects(audio);
      this.notify();
    });
    on("canplay", () => {
      this.isLoading = false;
      this.clearStallWatchdog();
      if (!audio.paused) this.startPreloadTimer(audio);
      this.notify();
    });
    on("ended", () => {
      this.clearStallWatchdog();
      void this.advanceAfterEnd();
    });
    on("error", () => {
      if (!audio.getAttribute("src")) return;
      console.warn("[Soundy Audio] Audio error event fired, code:", audio.error?.code);
      const currentTrack = this.getCurrentTrack();
      const request = this.playbackRequest;
      if (currentTrack && !this.isRecoveringPlayback) {
        void this.recoverPlayback(audio, currentTrack, request).then(recovered => {
          if (!recovered && request === this.playbackRequest && audio === this.audio) {
            this.failPlayback();
          }
        });
        return;
      }
      if (!this.isRecoveringPlayback) {
        this.failPlayback();
      }
    });
  }

  private initAudio() {
    if (typeof window === "undefined") return;
    try {
      this.audio = new Audio();
      this.audio.volume = this.userVolume;
      this.audio.muted = this.isMuted;
      this.bindAudioEvents(this.audio);
      void this.routeAudio(this.audio).catch(() => {});
    } catch (e) {
      console.warn("[Soundy Audio] Audio initialization warning:", e);
    }

    this.setMediaHandlers();
  }

  private setMediaHandlers() {
    try {
      if ("mediaSession" in navigator) {
        const enabled = getPlayerPreferences().mediaKeys;
        try { navigator.mediaSession.setActionHandler("play", enabled ? () => this.play() : null); } catch {}
        try { navigator.mediaSession.setActionHandler("pause", enabled ? () => this.pause() : null); } catch {}
        try { navigator.mediaSession.setActionHandler("previoustrack", enabled ? () => this.prev() : null); } catch {}
        try { navigator.mediaSession.setActionHandler("nexttrack", enabled ? () => this.next() : null); } catch {}
        try {
          navigator.mediaSession.setActionHandler("seekto", enabled ? (details: any) => {
            if (details && details.seekTime !== undefined) {
              this.seek(details.seekTime);
            }
          } : null);
        } catch {}
      }
    } catch {}
  }

  public subscribe(listener: PlaybackListener): () => void {
    this.listeners.add(listener);
    try {
      listener(this.getState());
    } catch (err) {
      console.warn("[Soundy Audio] Listener error during subscribe:", err);
    }
    return () => {
      this.listeners.delete(listener);
    };
  }

  public getCurrentTime() {
    return this.audio?.currentTime || 0;
  }

  public getCurrentStreamUrl(): string {
    const src = this.audio?.src || "";
    return /^https:\/\//i.test(src) ? src : "";
  }

  public getCurrentAudioSrc(): string {
    return this.audio?.src || "";
  }

  public subscribeTime(listener: (time: number) => void) {
    this.timeListeners.add(listener);
    listener(this.getCurrentTime());
    return () => { this.timeListeners.delete(listener); };
  }

  public getVolume = () => Math.round(this.userVolume * 100);

  public subscribeVolume = (listener: () => void) => {
    this.volumeListeners.add(listener);
    return () => { this.volumeListeners.delete(listener); };
  };

  private notifyVolume() {
    for (const listener of this.volumeListeners) listener();
  }

  private notifyTime() {
    const time = this.getCurrentTime();
    for (const listener of this.timeListeners) listener(time);
  }

  private notify() {
    const state = this.getState();
    const wave = this.waveQueue;
    if (wave && state.isPlaying && state.currentTrack && !this.audio?.loop &&
        state.queue.length - state.currentIndex <= 4 && wave.prefetchedAt !== state.currentTrack) {
      wave.prefetchedAt = state.currentTrack;
      void this.refillWaveQueue(wave);
    }
    this.listeners.forEach((l) => {
      try {
        l(state);
      } catch (err) {
        console.warn("[Soundy Audio] Listener notification error:", err);
      }
    });
    this.notifyTime();
  }

  public getState() {
    const isPlaying = !!(this.audio && !this.audio.paused && !this.audio.ended && this.audio.readyState > 2);
    const currentTime = this.getCurrentTime();
    const duration = this.audio && isFinite(this.audio.duration) && this.audio.duration > 0 ? this.audio.duration : 0;
    const volume = this.getVolume();
    const isMuted = this.isMuted;

    return {
      isPlaying,
      currentTime,
      duration,
      volume,
      isMuted,
      currentTrack: this.currentIndex >= 0 && this.currentIndex < this.queue.length ? this.queue[this.currentIndex] : null,
      queue: this.queue,
      currentIndex: this.currentIndex,
      history: this.history,
      isLoading: this.isLoading,
      catalogStream: this.catalogStream,
      error: this.error,
    };
  }

  public getAudioQuality(): "4k" | "1411k" | "320k" {
    return this.audioQuality;
  }

  public setAudioQuality(q: "4k" | "1411k" | "320k") {
    if (this.audioQuality === q) return;
    this.audioQuality = q;
    this.clearPreloadedAudio();
    if (this.audio && !this.audio.paused) this.startPreloadTimer(this.audio);
    try {
      localStorage.setItem(accountStorageKey("soundy_audio_quality"), q);
    } catch {}
  }

  public resolveStreamUrl(track: TrackItem): string {
    if (isCatalogTrack(track)) return "";
    const [, prefix, id] = /^(?:(sc|ytm?|ym):)?([\w-]+)$/.exec(track.id || "") || [];
    const source = prefix || track.source;
    const qualityParam = this.audioQuality === "320k" ? "high" : "lossless";

    const scStream = (key: string) => `${STREAM_BASE}sc?${key}&quality=${qualityParam}`;
    const ytStream = (videoId?: string | null) => /^[\w-]{11}$/.test(videoId || "")
      ? `${STREAM_BASE}yt?id=${videoId}&quality=${qualityParam}` : "";
    const scId = (value?: string | null) => /^\d+$/.test(value || "") ? scStream(`id=${value}`) : "";
    const scLink = (value?: string | null) => {
      const url = httpUrl(value || undefined);
      if (!url || !/^(www\.)?soundcloud\.com$/i.test(url.hostname) || !/^\/[^/]+\/[^/]+\/?$/.test(url.pathname)) return "";
      return scStream(`url=${encodeURIComponent(url.origin + url.pathname)}`);
    };
    const storedUrls = [track.audioUrl, track.url];
    for (const value of storedUrls) {
      if (value && /^(blob:|data:|asset:|tauri:)/i.test(value)) return value;
      const url = httpUrl(value);
      if (!url || isYandexMusicPage(url)) continue;
      if (/(^|[.-])preview[.-]/i.test(url.hostname) || /\/preview\/|\/preview-/i.test(url.pathname)) continue;

      if (url.hostname === "soundy.space") {
        if (track.id?.startsWith("imported_")) continue;
        if (url.pathname === "/api/stream/sc" && source === "sc") {
          const paramId = /^\d+$/.test(id || "") ? id : (url.searchParams.get("id") || "");
          const paramUrl = url.searchParams.get("url") || "";
          if (paramUrl && paramId) {
            return `${STREAM_BASE}sc?url=${encodeURIComponent(paramUrl)}&id=${encodeURIComponent(paramId)}&quality=${qualityParam}`;
          }
          const exact = scId(id) || scId(url.searchParams.get("id")) || scLink(url.searchParams.get("url"));
          if (exact) return exact;
        } else if (url.pathname === "/api/stream/yt") {
          if (url.searchParams.has("q")) {
            return url.href;
          }
          const exact = (source === "yt" || source === "ytm") ? (ytStream(id) || ytStream(url.searchParams.get("id"))) : "";
          if (exact) return exact;
        } else if (/^\/api\/rooms\/[A-Za-z0-9]+\/audio$/i.test(url.pathname)) {
          return url.href;
        }
        // Skip any non-supported or malformed stream endpoints on soundy.space
        continue;
      }
      if (/^(www\.)?soundcloud\.com$/i.test(url.hostname)) {
        const exact = source === "sc" ? scId(id) || scLink(value) : "";
        if (exact) return exact;
        continue;
      }
      if (/(^|\.)youtube\.com$|^youtu\.be$/i.test(url.hostname)) {
        const linkId = url.hostname === "youtu.be" ? url.pathname.slice(1) :
          url.searchParams.get("v") || /^\/(?:shorts|embed)\/([^/]+)$/.exec(url.pathname)?.[1];
        const exact = source === "yt" || source === "ytm" ? ytStream(id) || ytStream(linkId) : "";
        if (exact) return exact;
        continue;
      }
      if (/(^|\.)(vk\.com|vk\.ru|spotify\.com)$/i.test(url.hostname)) continue;
      return url.href;
    }

    if (source === "sc") {
      const exact = scId(id);
      if (exact) return exact;
    }
    if (source === "yt" || source === "ytm") {
      const exact = ytStream(id);
      if (exact) return exact;
    }
    const yandexId = getYandexTrackId(track);
    if (yandexId) {
      const cached = musicApi.getCachedYandexDirectStream(yandexId);
      if (cached) return cached;
    }

    // Universal query fallback for any track with title and artist
    const primaryArtist = (track.artist || "")
      .split(/[,&/|]/)[0]
      .replace(/Неизвестный исполнитель/gi, "")
      .trim();
    const cleanTit = (track.title || "")
      .replace(/Без названия/gi, "")
      .replace(/[\(\[\{].*?[\)\]\}]/g, "")
      .trim();
    const query = `${primaryArtist} ${cleanTit}`.trim() || `${track.artist} ${track.title}`.trim();
    if (query) {
      return `${STREAM_BASE}yt?q=${encodeURIComponent(query)}&quality=${qualityParam}`;
    }
    return "";
  }

  public async resolvePlayableStream(track: TrackItem): Promise<string> {
    if (isCatalogTrack(track)) {
      return (await musicApi.getCatalogAudio(track, this.audioQuality))?.url ?? "";
    }
    return this.resolveFallbackStream(track);
  }

  private immediateStream(track: TrackItem): string {
    if (isCatalogTrack(track)) return "";
    const yandexId = getYandexTrackId(track);

    // Prefer already resolved streams before making another network request.
    if (yandexId) {
      const cachedYm = musicApi.getCachedYandexDirectStream(yandexId);
      if (cachedYm) return cachedYm;
    }

    // 2. If lossless stream is cached, return immediately (0ms)
    if (track.artist && track.title) {
      const cachedLossless = musicApi.getCachedLosslessStream(track.artist, track.title, this.audioQuality);
      if (cachedLossless) return cachedLossless;
    }

    // 3. If direct SoundCloud CDN stream is cached, return immediately (0ms)
    const cachedSc = this.getCachedDirectSoundCloudStream(track);
    if (cachedSc) return cachedSc;

    const url = this.resolveStreamUrl(track);
    // Defer /api/stream/sc until resolveFallbackStream tries direct SoundCloud CDN first
    if (url && !url.includes("/api/stream/yt?q=") && !url.includes("/api/stream/sc")) return url;

    return "";
  }

  private getCachedDirectSoundCloudStream(track: TrackItem): string {
    const [, prefix, rawId] = /^(?:(sc):)?(\d+)$/.exec(track.id || "") || [];
    const scNumericId = (prefix === "sc" || track.source === "sc") && rawId ? rawId : "";
    const cacheKey = scNumericId || track.audioUrl || track.url || track.catalogUrl || "";
    if (!cacheKey) return "";
    const cached = this.directScStreamCache.get(cacheKey);
    return cached && cached.expires > Date.now() && !this.failedStreamUrls.has(cached.url) ? cached.url : "";
  }

  private async resolveFallbackStream(track: TrackItem): Promise<string> {
    if (isCatalogTrack(track)) return "";
    if (track.source === "local" || /^(?:local|folder)_/.test(String(track.id || ""))) {
      const persistedUrl = await getLocalAudioUrl(String(track.id || ""));
      if (persistedUrl) {
        track.audioUrl = persistedUrl;
        return persistedUrl;
      }
    }
    const immediate = this.immediateStream(track);
    if (immediate) return immediate;

    if (track.source === "sc" || String(track.id || "").startsWith("sc:")) {
      const directSc = await Promise.race([
        this.resolveDirectSoundCloudStream(track),
        new Promise<null>(resolve => setTimeout(() => resolve(null), 3500)),
      ]);
      if (directSc && !this.failedStreamUrls.has(directSc)) return directSc;
      const scRelay = this.resolveStreamUrl(track);
      if (scRelay && !this.failedStreamUrls.has(scRelay)) return scRelay;
    }

    const yandexId = getYandexTrackId(track);
    if (yandexId) {
      const ymDirect = await musicApi.getYandexDirectStream(yandexId);
      if (ymDirect) return ymDirect;
    }
    if (track.artist && track.title) {
      const preferSc = track.source === "sc" || String(track.id || "").startsWith("sc:") || this.ytStreamUnhealthyUntil > Date.now();
      const exactPromise = this.resolveExactStream(track, preferSc ? ["sc", "ytm"] : ["ytm", "sc"]);
      const ymPromise = !yandexId ? this.resolveYandexExactStream(track) : Promise.resolve(null);

      if (this.audioQuality !== "320k") {
        const [lossless, exact, ymFallback] = await Promise.all([
          musicApi.getLosslessStream(track.artist, track.title, this.audioQuality),
          exactPromise,
          ymPromise,
        ]);
        if (lossless) return lossless;
        if (exact) return exact;
        if (ymFallback) return ymFallback;
      } else {
        const fast = await Promise.any([
          exactPromise.then(u => u || Promise.reject()),
          ymPromise.then(u => u || Promise.reject()),
        ]).catch(() => "");
        if (fast) return fast;
        const lossless = await musicApi.getLosslessStream(track.artist, track.title, this.audioQuality);
        if (lossless) return lossless;
      }
    }

    if ((track as any).allowQueryFallback) {
      const qUrl = this.resolveStreamUrl(track);
      if (qUrl) return qUrl;
    }

    // 6. Never fall back to blind query search (/api/stream/yt?q=) because it plays wrong songs by the same artist
    return "";
  }

  private async resolveYandexExactStream(track: TrackItem): Promise<string | null> {
    if (!isTauri() || !track.artist || !track.title) return null;
    try {
      const primaryArtist = track.artist.split(/[,;&/|]/)[0].trim();
      const cleanTitle = track.title.replace(/[\(\[\{].*?[\)\]\}]/g, "").trim() || track.title;
      const results = await musicApi.searchYandex(`${primaryArtist} ${cleanTitle}`, "track");
      if (!results.length) return null;
      const norm = (v: string) => v.normalize("NFKD").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
      const expectedTitle = norm(cleanTitle);
      const expectedArtist = norm(primaryArtist);
      const expectedDuration = track.durationSec || 0;
      const match = results.find(cand => {
        const cTitle = norm(cand.title || "");
        const cArtist = norm(cand.artist || "");
        const titleOk = cTitle === expectedTitle || cTitle.includes(expectedTitle) || expectedTitle.includes(cTitle);
        const artistOk = !expectedArtist || cArtist.includes(expectedArtist) || expectedArtist.includes(cArtist);
        const durOk = !expectedDuration || !cand.durationSec || Math.abs(cand.durationSec - expectedDuration) <= 20;
        return titleOk && artistOk && durOk;
      });
      const ymId = match ? getYandexTrackId(match) : undefined;
      if (!ymId) return null;
      const stream = await musicApi.getYandexDirectStream(ymId);
      return stream && !this.failedStreamUrls.has(stream) ? stream : null;
    } catch {
      return null;
    }
  }

  private async getSoundCloudClientId(): Promise<string | null> {
    if (this.scClientIdCache && this.scClientIdCache.expires > Date.now()) {
      return this.scClientIdCache.id;
    }
    if (this.scClientIdPromise) return this.scClientIdPromise;

    this.scClientIdPromise = (async () => {
      try {
        const html = await safeFetch("https://soundcloud.com/discover");
        const scripts = [...html.matchAll(/src="(https:\/\/a-v2\.sndcdn\.com\/assets\/[^"]+\.js)"/g)].map(m => m[1]);
        const candidates = scripts.slice(-5).reverse();
        const found = await Promise.any(candidates.map(async (scriptUrl) => {
          const js = await safeFetch(scriptUrl);
          const match = /client_id:"([a-zA-Z0-9]{32})"/.exec(js);
          if (!match?.[1]) throw new Error("no client_id");
          return match[1];
        })).catch(() => null);
        if (found) {
          this.scClientIdCache = { id: found, expires: Date.now() + 6 * 3600_000 };
          return found;
        }
      } catch {}
      return null;
    })().finally(() => {
      this.scClientIdPromise = null;
    });

    return this.scClientIdPromise;
  }

  public async resolveDirectSoundCloudStream(track: TrackItem): Promise<string | null> {
    const [, prefix, rawId] = /^(?:(sc):)?(\d+)$/.exec(track.id || "") || [];
    const scNumericId = (prefix === "sc" || track.source === "sc") && rawId ? rawId : "";
    let scPermalink = "";
    for (const val of [track.audioUrl, track.url, track.catalogUrl]) {
      if (!val) continue;
      if (/soundcloud\.com\/[^/]+\/[^/]+/i.test(val)) {
        const parsed = httpUrl(val);
        if (parsed?.hostname === "soundy.space" && parsed.searchParams.get("url")) {
          scPermalink = parsed.searchParams.get("url") || "";
        } else if (parsed && /^(www\.)?soundcloud\.com$/i.test(parsed.hostname)) {
          scPermalink = parsed.origin + parsed.pathname;
        }
        if (scPermalink) break;
      }
    }
    if (!scNumericId && !scPermalink) return null;

    const cacheKey = scNumericId || scPermalink;
    const cached = this.directScStreamCache.get(cacheKey);
    if (cached && cached.expires > Date.now()) return cached.url;

    try {
      const cid = await this.getSoundCloudClientId();
      if (!cid) return null;
      const infoUrl = scNumericId
        ? `https://api-v2.soundcloud.com/tracks/${scNumericId}?client_id=${cid}`
        : `https://api-v2.soundcloud.com/resolve?url=${encodeURIComponent(scPermalink)}&client_id=${cid}`;
      const raw = await safeFetch(infoUrl);
      if (!raw || !raw.trim().startsWith("{")) return null;
      const data = JSON.parse(raw);
      const transcodings: any[] = data?.media?.transcodings || [];
      const progressive = transcodings.find(
        (t: any) => t?.format?.protocol === "progressive" && !t?.snipped && t?.url
      );
      if (!progressive?.url) return null;

      const streamMetaRaw = await safeFetch(`${progressive.url}?client_id=${cid}`);
      if (!streamMetaRaw || !streamMetaRaw.trim().startsWith("{")) return null;
      const streamUrl = JSON.parse(streamMetaRaw)?.url;
      if (typeof streamUrl === "string" && streamUrl.startsWith("https://")) {
        this.directScStreamCache.set(cacheKey, { url: streamUrl, expires: Date.now() + 300_000 });
        return streamUrl;
      }
    } catch {}
    return null;
  }

  public async resolveExactStream(track: TrackItem, sources: Array<"ytm" | "sc"> = ["ytm", "sc"]): Promise<string | null> {
    if (!track.artist || !track.title) return null;
    const orderedSources: Array<"ytm" | "sc"> =
      this.ytStreamUnhealthyUntil > Date.now() && sources.includes("sc") && sources[0] !== "sc"
        ? ["sc", ...sources.filter(s => s !== "sc")]
        : sources;
    const cacheKey = `${orderedSources.join(",")}:::${track.artist.toLowerCase()}:::${track.title.toLowerCase()}`;
    const cached = this.exactStreamCache.get(cacheKey);
    if (cached && cached.expires > Date.now() && !this.failedStreamUrls.has(cached.url)) {
      return cached.url;
    }

    const primaryArtist = (track.artist || "")
      .split(/[,;&/|]/)[0]
      .replace(/Неизвестный исполнитель/gi, "")
      .trim();
    const cleanTitle = (track.title || "")
      .replace(/Без названия/gi, "")
      .replace(/[\(\[\{].*?[\)\]\}]/g, "")
      .trim();
    const query = `${primaryArtist} ${cleanTitle}`.trim() || `${track.artist} ${track.title}`.trim();
    if (!query) return null;

    const norm = (v: string) => (v || "")
      .normalize("NFKD")
      .toLowerCase()
      .replace(/\([^)]*(?:official|audio|video|lyrics?|visuali[sz]er|prod\.?[^)]*)[^)]*\)/gi, " ")
      .replace(/\[[^\]]*(?:official|audio|video|lyrics?|visuali[sz]er|prod\.?[^\]]*)[^\]]*\]/gi, " ")
      .replace(/\s*[([]?\s*(?:feat\.?|ft\.?|featuring)\s+[^)\]]*[)\]]?/gi, " ")
      .replace(/\s+-\s+topic\s*$/gi, " ")
      .replace(/[^\p{L}\p{N}]+/gu, " ")
      .trim();

    const expectedTitle = norm(track.title);
    const expectedArtist = norm(primaryArtist);
    const expectedDuration = track.durationSec || 0;
    const qualityParam = this.audioQuality === "320k" ? "high" : "lossless";

    for (const src of orderedSources) {
      try {
        const searchUrl = `https://soundy.space/api/search?q=${encodeURIComponent(query)}&src=${src}`;
        const rawText = await safeFetch(searchUrl);
        if (!rawText || (!rawText.trim().startsWith("[") && !rawText.trim().startsWith("{"))) continue;
        const parsed = JSON.parse(rawText);
        const candidates: any[] = Array.isArray(parsed) ? parsed : (Array.isArray(parsed?.value) ? parsed.value : []);
        if (candidates.length === 0) continue;

        const pickUrl = (c: any): string | null => {
          if (src === "ytm") {
            const videoId = String(c.id || "").replace(/^ytm?:/, "");
            if (videoId && /^[\w-]{11}$/.test(videoId)) {
              return `${STREAM_BASE}yt?id=${videoId}&quality=${qualityParam}`;
            }
          } else if (src === "sc") {
            if (typeof c.url === "string" && c.url.includes("/api/stream/sc")) {
              return c.url.includes("quality=") ? c.url : `${c.url}&quality=${qualityParam}`;
            }
            const scId = String(c.id || "").replace(/^sc:/, "");
            if (/^\d+$/.test(scId)) {
              return `${STREAM_BASE}sc?id=${scId}&quality=${qualityParam}`;
            }
          }
          return null;
        };

        // 1. Strict match: title, artist, and duration (within 15s)
        for (const c of candidates) {
          const cTitle = norm(c.title);
          const cArtist = norm(c.artist);
          const cDuration = Number(c.duration) || 0;
          if (!cTitle || !expectedTitle) continue;
          const titleMatches = cTitle === expectedTitle || cTitle.includes(expectedTitle) || expectedTitle.includes(cTitle);
          const artistMatches = !expectedArtist || (cArtist && (cArtist.includes(expectedArtist) || expectedArtist.includes(cArtist)));
          if (titleMatches && artistMatches) {
            if (expectedDuration > 0 && cDuration > 0 && Math.abs(cDuration - expectedDuration) > 15) continue;
            const streamUrl = pickUrl(c);
            if (streamUrl && !this.failedStreamUrls.has(streamUrl)) {
              this.exactStreamCache.set(cacheKey, { url: streamUrl, expires: Date.now() + 300_000 });
              return streamUrl;
            }
          }
        }

        // 2. Exact title + exact duration match on SoundCloud reuploads (within 10s)
        if (src === "sc" && expectedDuration > 0) {
          for (const c of candidates) {
            const cTitle = norm(c.title);
            const cDuration = Number(c.duration) || 0;
            if (!cTitle || !expectedTitle) continue;
            if (cTitle === expectedTitle && cDuration > 0 && Math.abs(cDuration - expectedDuration) <= 10) {
              const streamUrl = pickUrl(c);
              if (streamUrl && !this.failedStreamUrls.has(streamUrl)) {
                this.exactStreamCache.set(cacheKey, { url: streamUrl, expires: Date.now() + 300_000 });
                return streamUrl;
              }
            }
          }
        }

        // 3. Secondary match: title + artist (within 30s or unknown duration)
        for (const c of candidates) {
          const cTitle = norm(c.title);
          const cArtist = norm(c.artist);
          const cDuration = Number(c.duration) || 0;
          if (!cTitle || !expectedTitle) continue;
          const titleMatches = cTitle === expectedTitle || cTitle.includes(expectedTitle) || expectedTitle.includes(cTitle);
          const artistMatches = !expectedArtist || (cArtist && (cArtist.includes(expectedArtist) || expectedArtist.includes(cArtist)));
          if (titleMatches && artistMatches) {
            if (expectedDuration > 0 && cDuration > 0 && Math.abs(cDuration - expectedDuration) > 30) continue;
            const streamUrl = pickUrl(c);
            if (streamUrl && !this.failedStreamUrls.has(streamUrl)) {
              this.exactStreamCache.set(cacheKey, { url: streamUrl, expires: Date.now() + 300_000 });
              return streamUrl;
            }
          }
        }

        // 4. Relaxed artist-in-title match for SoundCloud (e.g. "Artist - Title" in title field)
        if (src === "sc") {
          for (const c of candidates.slice(0, 4)) {
            const combined = norm(`${c.artist || ""} ${c.title || ""}`);
            const cDuration = Number(c.duration) || 0;
            if (expectedTitle && expectedArtist && combined.includes(expectedTitle) && combined.includes(expectedArtist)) {
              if (expectedDuration > 0 && cDuration > 0 && Math.abs(cDuration - expectedDuration) > 35) continue;
              const streamUrl = pickUrl(c);
              if (streamUrl && !this.failedStreamUrls.has(streamUrl)) {
                this.exactStreamCache.set(cacheKey, { url: streamUrl, expires: Date.now() + 300_000 });
                return streamUrl;
              }
            }
          }
        }
      } catch {}
    }

    return null;
  }

  private async recoverPlayback(audio: HTMLAudioElement, track: TrackItem, request: number): Promise<boolean> {
    if (isCatalogTrack(track) || this.isRecoveringPlayback || request !== this.playbackRequest) return false;
    this.isRecoveringPlayback = true;
    try {
      if (audio.src) this.markStreamFailed(audio.src);
      const direct = relayOriginal(audio.src);

      const tryPlayUrl = async (nextUrl: string | null | undefined, cors = false): Promise<boolean> => {
        if (!nextUrl || request !== this.playbackRequest || audio !== this.audio) return false;
        const attemptKey = cors ? "cors:" + nextUrl : nextUrl;
        if (this.failedStreamUrls.has(attemptKey)) return false;
        this.failedStreamUrls.add(attemptKey);
        try {
          if (this.effects.hasGraph(audio)) {
            const previous = audio;
            audio = this.replaceAudio(previous);
            this.effects.dispose(previous);
            this.releaseAudioSource(previous);
            const output = getPlayerPreferences().outputDevice;
            if (output) await this.routeAudio(audio, output).catch(() => {});
            if (request !== this.playbackRequest || audio !== this.audio) return false;
          }
          this.isLoading = true;
          this.notify();
          setPlaybackSource(audio, nextUrl, cors);
          void this.prepareEffects(audio);
          await audio.play();
          if (request === this.playbackRequest && audio === this.audio) {
            this.updateMediaSession(track);
            return true;
          }
        } catch (err) {
          if (!cors) this.markStreamFailed(nextUrl);
          console.warn("[Soundy Audio] Fallback candidate failed:", err);
        }
        return false;
      };

      const tryDirect = async (url: string | null) => {
        if (!url) return false;
        // A provider with CORS can still use the effects when its relay request fails.
        if (url.startsWith("https:") && await tryPlayUrl(url, true)) return true;
        return tryPlayUrl(url);
      };
      const tryCandidate = async (url: string | null | undefined) => {
        if (!url || request !== this.playbackRequest) return false;
        const mediated = await playbackUrl(url);
        if (mediated !== url && await tryPlayUrl(mediated)) return true;
        return tryDirect(url);
      };
      if (await tryDirect(direct)) return true;

      // Stage 0: Refresh expired Yandex direct stream URL if this track has a Yandex ID
      const yandexId = getYandexTrackId(track);
      if (yandexId && (direct?.includes("/get-mp3/") || audio.src.includes("/get-mp3/") || direct?.includes("/music-v2/") || audio.src.includes("/music-v2/"))) {
        musicApi.invalidateYandexDirectStream(yandexId);
        if (await tryCandidate(await musicApi.getYandexDirectStream(yandexId))) return true;
      }

      // Stage 1: Direct SoundCloud progressive MP3 (bypasses soundy.space/api/stream/sc if down/502)
      if (track.source === "sc" || String(track.id || "").startsWith("sc:")) {
        if (await tryCandidate(await this.resolveDirectSoundCloudStream(track))) return true;
      }

      // Stage 2: Exact match from SoundCloud / YouTube Music search
      if (await tryCandidate(await this.resolveExactStream(track, track.source === "sc" ? ["sc", "ytm"] : ["ytm", "sc"]))) {
        return true;
      }

      // Stage 3: Yandex Plus 320kbps exact fallback
      if (!yandexId && track.artist && track.title) {
        if (await tryCandidate(await this.resolveYandexExactStream(track))) {
          return true;
        }
      }

      // Stage 4: Lossless stream fallback
      if (track.artist && track.title) {
        if (await tryCandidate(await musicApi.getLosslessStream(track.artist, track.title, this.audioQuality))) {
          return true;
        }
      }

      return false;
    } finally {
      this.isRecoveringPlayback = false;
    }
  }

  private async checkSoundCloudStream(url: string) {
    try {
      // The SoundCloud relay returns an unrelated YouTube WebM when resolution fails.
      const type = isTauri()
        ? await invoke<string>("proxy_fetch", { url, head: true })
        : await fetch(url, { method: "HEAD", signal: AbortSignal.timeout(6000) }).then(
            response => response.ok ? response.headers.get("content-type") : null,
          );
      return /^audio\/(mpeg|mp3|aac|ogg|flac|wav|mp4)(?:\s*;|$)/i.test(type?.trim() || "");
    } catch {
      return false;
    }
  }

  private releaseAudioSource(audio: HTMLAudioElement) {
    audio.removeAttribute("src");
    audio.load();
  }

  private clearPreloadedAudio() {
    if (!this.preloadedAudio) return;
    this.releaseAudioSource(this.preloadedAudio);
    this.preloadedAudio = null;
    this.preloadedTrackKey = null;
    this.preloadedCatalogKind = null;
  }

  private async preloadNextTrack() {
    if (!getPlayerPreferences().preloadNext && !getPlayerPreferences().crossfade) return;
    const nextIndex = this.currentIndex + 1 < this.queue.length
      ? this.currentIndex + 1
      : !this.waveQueue && getPlayerPreferences().repeatQueue && this.queue.length > 1 ? 0 : -1;
    const next = nextIndex >= 0 ? this.queue[nextIndex] : undefined;
    if (!next || !this.audio || this.audio.paused || this.audio.loop || this.isLoading) return;
    const key = getTrackKey(next);
    if (this.preloadedTrackKey === key && this.preloadedAudio && !this.preloadedAudio.error) return;
    const request = this.playbackRequest;
    preloadCovers([next.cover || next.coverUrl]);
    const quality = this.audioQuality;
    const catalogTrack = isCatalogTrack(next);
    const catalog = catalogTrack ? await musicApi.getCatalogAudio(next, quality) : null;
    const url = await playbackUrl(catalogTrack ? catalog?.url || "" :
      this.immediateStream(next) || await this.resolveFallbackStream(next));
    const currentNextIndex = this.currentIndex + 1 < this.queue.length
      ? this.currentIndex + 1
      : !this.waveQueue && getPlayerPreferences().repeatQueue && this.queue.length > 1 ? 0 : -1;
    if ((!getPlayerPreferences().preloadNext && !getPlayerPreferences().crossfade) ||
        request !== this.playbackRequest || quality !== this.audioQuality ||
        this.queue[currentNextIndex] !== next || this.audio.paused ||
        (url && (this.audio.src === url || this.preloadedAudio?.src === url))) {
      return;
    }
    this.clearPreloadedAudio();
    if (!url) return;
    const audio = new Audio();
    audio.preload = "auto";
    setPlaybackSource(audio, url);
    this.preloadedAudio = audio;
    this.preloadedTrackKey = key;
    this.preloadedCatalogKind = catalog?.kind ?? null;
    const output = getPlayerPreferences().outputDevice;
    if (output) void this.routeAudio(audio, output).catch(() => {
      if (this.preloadedAudio === audio) this.clearPreloadedAudio();
    });
  }

  public canSelectOutput() {
    return typeof (this.audio as AudioOutputElement | null)?.setSinkId === "function" && !!navigator.mediaDevices?.enumerateDevices;
  }

  public requestVisualization() {
    this.visualizers += 1;
    if (this.audio && !this.audio.paused) void this.prepareEffects(this.audio);
    return () => { this.visualizers -= 1; };
  }

  public readAudioLevels() {
    return this.audio && this.effects.levels(this.audio);
  }

  public effectStatus(): "idle" | "active" | "unsupported" | "ready" {
    if (!this.audio?.getAttribute("src")) return "idle";
    if (this.effects.hasGraph(this.audio)) return "active";
    return this.effects.canProcess(this.audio) ? "ready" : "unsupported";
  }

  private async prepareEffects(audio: HTMLAudioElement) {
    const wasActive = this.effects.hasGraph(audio);
    await this.effects.prepare(audio, getPlayerPreferences(), () => this.audio, this.visualizers > 0);
    if (audio !== this.audio) return;
    this.effects.update(audio, getPlayerPreferences());
    if (!wasActive && this.effects.hasGraph(audio)) this.notify();
  }

  private replaceAudio(previous: HTMLAudioElement) {
    previous.pause();
    const audio = new Audio();
    audio.loop = previous.loop;
    audio.volume = this.userVolume;
    audio.muted = this.isMuted;
    this.audio = audio;
    this.bindAudioEvents(audio);
    return audio;
  }

  public async listOutputs() {
    if (!navigator.mediaDevices?.enumerateDevices) return [];
    return (await navigator.mediaDevices.enumerateDevices()).filter(item =>
      item.kind === "audiooutput" && item.deviceId && item.deviceId !== "default" && item.deviceId !== "communications");
  }

  private async routeAudio(audio: HTMLAudioElement, id = getPlayerPreferences().outputDevice) {
    if (this.effects.hasGraph(audio)) { await this.effects.route(id); return; }
    const element = audio as AudioOutputElement;
    if (element.setSinkId) await element.setSinkId(id);
    else if (id) throw new Error("Выбор устройства недоступен.");
  }

  public async setOutput(id: string) {
    if (!this.audio) throw new Error("Звуковой движок недоступен.");
    const audio = this.audio;
    await this.routeAudio(audio, id);
    if (this.audio && this.audio !== audio) await this.routeAudio(this.audio, id);
    this.stopFade();
    this.outputApplied = id;
    setPlayerPreference("outputDevice", id);
    if (this.preloadedAudio) await this.routeAudio(this.preloadedAudio, id).catch(() => this.clearPreloadedAudio());
  }

  private async refreshOutputs() {
    try {
      const next = new Set((await this.listOutputs()).map(device => device.deviceId));
      const { outputDevice, pauseOnDisconnect } = getPlayerPreferences();
      if (outputDevice && this.knownOutputs.has(outputDevice) && !next.has(outputDevice)) {
        if (pauseOnDisconnect) this.pause();
        await this.setOutput("");
      }
      this.knownOutputs = next;
    } catch { /* Device enumeration can be blocked by the host. */ }
  }

  private async advanceAfterEnd() {
    if (this.currentIndex + 1 < this.queue.length) { this.next(); return; }
    if (this.waveQueue) {
      this.notify();
      await this.advanceWave(this.waveQueue);
      return;
    }
    const track = this.getCurrentTrack();
    const request = this.playbackRequest;
    const extension = this.extensionGeneration;
    const extensionKey = `${request}:${extension}`;
    if (this.extensionInFlight === extensionKey) return;
    this.notify();
    if (track && getPlayerPreferences().continueSimilar) {
      this.extensionInFlight = extensionKey;
      const similar = await musicApi.getArtistSimilarTracks(track.artist, 12).catch(() => []);
      if (this.extensionInFlight === extensionKey) this.extensionInFlight = null;
      if (request !== this.playbackRequest || extension !== this.extensionGeneration || this.getCurrentTrack() !== track) return;
      if (getPlayerPreferences().continueSimilar) this.appendQueue(similar);
      if (this.currentIndex + 1 < this.queue.length) { this.next(); return; }
    }
    if (getPlayerPreferences().repeatQueue) this.next();
  }

  private refillWaveQueue(wave: NonNullable<AudioPlayerService["waveQueue"]>) {
    if (!wave.pending) {
      const queue = this.queue;
      wave.pending = Promise.resolve().then(() => wave.load(queue)).then(tracks => {
        if (this.waveQueue === wave) this.appendQueue(tracks);
      }).catch(() => {}).finally(() => { wave.pending = undefined; });
    }
    return wave.pending;
  }

  private async advanceWave(wave: NonNullable<AudioPlayerService["waveQueue"]>) {
    const request = this.playbackRequest;
    const extension = this.extensionGeneration;
    await this.refillWaveQueue(wave);
    if (this.waveQueue === wave && request === this.playbackRequest && extension === this.extensionGeneration &&
        this.currentIndex + 1 < this.queue.length) {
      this.next();
    }
  }

  private stopFade() {
    clearInterval(this.fadeTimer);
    this.fadePending?.pause();
    this.fadePending = null;
    if (this.fadeFrom) {
      this.fadeFrom.pause();
      this.effects.dispose(this.fadeFrom);
    }
    this.fadeFrom = null;
    this.fadeProgress = 1;
    if (this.audio) this.audio.volume = this.userVolume;
  }

  private maybeCrossfade(from: HTMLAudioElement) {
    const { crossfade, skipFadeInAlbum } = getPlayerPreferences();
    const to = this.preloadedAudio;
    const index = this.currentIndex + 1 < this.queue.length
      ? this.currentIndex + 1
      : !this.waveQueue && getPlayerPreferences().repeatQueue && this.queue.length > 1 ? 0 : -1;
    const next = index >= 0 ? this.queue[index] : undefined;
    const current = this.getCurrentTrack();
    if (!crossfade || !to || !next || !current || this.fadePending || this.fadeFrom ||
        from.paused || from.loop || this.isLoading || to.readyState < 3 || this.preloadedTrackKey !== getTrackKey(next) ||
        !Number.isFinite(from.duration) || !Number.isFinite(to.duration) || from.currentTime < .5) return;
    if (skipFadeInAlbum && current.album?.trim() && current.album.trim().toLowerCase() === next.album?.trim().toLowerCase() &&
        current.artist.trim().toLowerCase() === next.artist.trim().toLowerCase()) return;
    const duration = Math.min(crossfade, from.duration / 2, to.duration / 2);
    if ((from.duration - from.currentTime) / from.playbackRate > duration) return;
    const request = this.playbackRequest;
    this.fadePending = to;
    to.volume = 0;
    to.muted = this.isMuted;
    const prefs = getPlayerPreferences();
    to.playbackRate = prefs.playbackRate;
    this.applyPreservePitch(to, !prefs.pitchWithSpeed);
    void to.play().then(() => {
      if (this.fadePending !== to || this.audio !== from || request !== this.playbackRequest || this.queue[index] !== next) {
        if (this.audio !== to) to.pause();
        return;
      }
      this.fadePending = null;
      this.preloadedAudio = null;
      this.preloadedTrackKey = null;
      this.fadeFrom = from;
      this.fadeProgress = 0;
      this.audio = to;
      this.currentIndex = index;
      this.history = [...this.history.slice(-49), current];
      this.catalogStream = this.preloadedCatalogKind;
      this.preloadedCatalogKind = null;
      this.bindAudioEvents(to);
      void this.prepareEffects(to);
      this.startPreloadTimer(to);
      this.updateMediaSession(next);
      this.notify();
      this.notifyTime();
      const started = performance.now();
      const finish = Math.max(.05, Math.min(duration, (from.duration - from.currentTime) / from.playbackRate)) * 1000;
      this.fadeTimer = setInterval(() => {
        if (this.fadeFrom !== from || this.audio !== to) return;
        this.fadeProgress = Math.min(1, (performance.now() - started) / finish);
        to.volume = this.userVolume * this.fadeProgress;
        from.volume = this.userVolume * (1 - this.fadeProgress);
        if (this.fadeProgress === 1) this.stopFade();
      }, 25);
    }).catch(() => { if (this.fadePending === to) this.fadePending = null; });
  }

  private failPlayback(message?: string) {
    this.stopFade();
    ++this.playbackRequest;
    this.clearStallWatchdog();
    clearTimeout(this.preloadTimer);
    if (this.audio) {
      this.audio.pause();
      const track = this.getCurrentTrack();
      if (track && isCatalogTrack(track)) this.releaseAudioSource(this.audio);
    }
    this.error = { message: message || "Аудио для этого трека недоступно" };
    this.isLoading = false;
    this.notify();
  }

  public async playTrack(track: TrackItem, queueContext?: TrackItem[], specificIndex?: number, recordHistory = true, loadWave?: WaveQueueLoader) {
    if (!this.audio) this.initAudio();
    if (!this.audio) return;

    this.stopFade();
    const request = ++this.playbackRequest;
    this.failedStreamUrls.clear();
    this.isRecoveringPlayback = false;
    const provider = trackCatalogProvider(track);
    clearTimeout(this.preloadTimer);
    this.clearStallWatchdog();
    this.error = null;

    const prevTrack = this.getCurrentTrack();
    if (recordHistory && prevTrack && getTrackKey(prevTrack) !== getTrackKey(track)) {
      const lastHist = this.history[this.history.length - 1];
      if (!lastHist || getTrackKey(lastHist) !== getTrackKey(prevTrack)) {
        this.history = [...this.history.slice(-49), prevTrack];
      }
    }

    if (loadWave) this.waveQueue = { load: loadWave };
    else if (queueContext?.length && queueContext !== this.queue) this.waveQueue = null;

    if (queueContext?.length) this.queue = queueContext;
    if (specificIndex !== undefined && specificIndex >= 0 && specificIndex < this.queue.length) {
      this.currentIndex = specificIndex;
    } else {
      const key = getTrackKey(track);
      const index = this.queue.findIndex(t => getTrackKey(t) === key);
      if (index === -1) {
        if (!loadWave) this.waveQueue = null;
        this.queue = [track, ...this.queue];
      }
      else if (this.queue[index] !== track) this.queue = this.queue.map((item, i) => i === index ? track : item);
      this.currentIndex = Math.max(0, index);
    }

    const preloadedAudio = this.preloadedAudio?.src &&
      this.preloadedTrackKey === getTrackKey(track) && !this.preloadedAudio.error
      ? this.preloadedAudio : null;
    this.audio.pause();
    this.isLoading = true;
    this.catalogStream = null;
    this.notify();

    const catalog = provider && !preloadedAudio ? await musicApi.getCatalogAudio(track, this.audioQuality) : null;
    if (request !== this.playbackRequest) return;
    this.catalogStream = preloadedAudio ? this.preloadedCatalogKind : catalog?.kind ?? null;

    const streamUrl = await playbackUrl(preloadedAudio?.src || (provider
      ? catalog?.url || ""
      : this.immediateStream(track) || await this.resolveFallbackStream(track)));
    if (request !== this.playbackRequest) return;

    if (!streamUrl) {
      this.clearPreloadedAudio();
      this.failPlayback(provider ? `Полная запись этого трека недоступна в ${catalogProviderNames[provider]}` : undefined);
      return;
    }

    const readyAudio = this.preloadedAudio?.src === streamUrl && !this.preloadedAudio.error ? this.preloadedAudio : null;
    const output = getPlayerPreferences().outputDevice;
    if (readyAudio) {
      const previous = this.audio;
      this.audio = readyAudio;
      if (readyAudio === this.preloadedAudio) {
        this.preloadedAudio = null;
        this.preloadedTrackKey = null;
        this.preloadedCatalogKind = null;
      } else this.clearPreloadedAudio();
      this.audio.volume = this.userVolume;
      this.audio.muted = this.isMuted;
      this.audio.loop = previous.loop;
      this.bindAudioEvents(this.audio);
      this.effects.dispose(previous);
      this.releaseAudioSource(previous);
      if (output) await this.routeAudio(readyAudio, output).catch(() => {});
      if (request !== this.playbackRequest) return;
    } else {
      this.clearPreloadedAudio();
      if (this.audio.src !== streamUrl) {
        if (this.effects.hasGraph(this.audio)) {
          const previous = this.audio;
          const replacement = this.replaceAudio(previous);
          this.effects.dispose(previous);
          this.releaseAudioSource(previous);
          setPlaybackSource(replacement, streamUrl);
          if (output) await this.routeAudio(replacement, output).catch(() => {});
          if (request !== this.playbackRequest) return;
        } else {
          setPlaybackSource(this.audio, streamUrl);
        }
      }
    }

    void this.prepareEffects(this.audio);
    this.isLoading = this.audio.readyState < 3;
    this.clearStallWatchdog();
    if (this.isLoading) this.startStallWatchdog();

    this.notify();

    try {
      await this.audio.play();
      if (request === this.playbackRequest) {
        this.updateMediaSession(track);
        this.startPreloadTimer(this.audio);
      }
    } catch (err) {
      if (request !== this.playbackRequest || this.isRecoveringPlayback || (err instanceof Error && err.name === "AbortError")) return;
      console.warn("[Soundy Audio] Primary stream play failed, trying recovery chain:", err);
      const recovered = await this.recoverPlayback(this.audio, track, request);
      if (recovered || request !== this.playbackRequest) return;
      this.failPlayback();
    }
  }

  public play() {
    if (!this.audio) this.initAudio();
    if (this.isLoading) return;
    if (this.audio?.getAttribute("src")) {
      void this.prepareEffects(this.audio);
      this.audio.play().catch(() => {});
    } else if (this.queue.length > 0) {
      const index = Math.max(0, this.currentIndex);
      this.playTrack(this.queue[index], undefined, index);
    }
  }

  public pause() {
    this.extensionGeneration++;
    this.stopFade();
    if (this.audio) {
      this.audio.pause();
    }
  }

  public togglePlay() {
    if (!this.audio) {
      this.play();
      return;
    }
    if (this.audio.paused) {
      this.play();
    } else {
      this.pause();
    }
  }

  public seek(seconds: number) {
    this.stopFade();
    if (this.audio && isFinite(seconds)) {
      this.audio.currentTime = Math.max(0, Math.min(seconds, this.audio.duration || 0));
      this.notify();
    }
  }

  private saveVolume = () => {
    clearTimeout(this.volumeSaveTimer);
    const pending = this.pendingVolumeSave;
    this.pendingVolumeSave = undefined;
    if (pending) {
      try { localStorage.setItem(pending.key, pending.value); } catch {}
    }
  };

  public setVolume(percent: number) {
    const clamped = Math.max(0, Math.min(100, percent));
    this.userVolume = clamped / 100;

    this.pendingVolumeSave = { key: accountStorageKey("soundy_volume"), value: this.userVolume.toString() };
    clearTimeout(this.volumeSaveTimer);
    this.volumeSaveTimer = setTimeout(this.saveVolume, 160);

    if (!this.audio) this.initAudio();

    if (this.audio) {
      this.audio.volume = this.userVolume * this.fadeProgress;
      if (this.fadeFrom) this.fadeFrom.volume = this.userVolume * (1 - this.fadeProgress);
      if (this.userVolume > 0 && this.isMuted) {
        this.isMuted = false;
        this.audio.muted = false;
        if (this.fadeFrom) this.fadeFrom.muted = false;
        try { localStorage.setItem(accountStorageKey("soundy_muted"), "false"); } catch {}
      }
    }

    this.notifyVolume();
  }

  public toggleMute() {
    this.isMuted = !this.isMuted;
    try {
      localStorage.setItem(accountStorageKey("soundy_muted"), this.isMuted ? "true" : "false");
    } catch {}

    if (this.audio) {
      this.audio.muted = this.isMuted;
    }
    if (this.fadeFrom) this.fadeFrom.muted = this.isMuted;
    this.notify();
  }

  public next() {
    if (this.queue.length === 0) return;
    let nextIdx = this.currentIndex + 1;
    if (nextIdx >= this.queue.length) {
      if (this.waveQueue) {
        void this.advanceWave(this.waveQueue);
        return;
      }
      nextIdx = 0;
    }
    this.playTrack(this.queue[nextIdx], undefined, nextIdx);
  }

  public prev(forceSkip = false) {
    if (!forceSkip && !getPlayerPreferences().previousImmediately && this.audio && this.audio.currentTime > 3) {
      this.audio.currentTime = 0;
      return;
    }
    if (this.queue.length === 0 && this.history.length === 0) return;

    if (this.currentIndex > 0) {
      const prevIdx = this.currentIndex - 1;
      this.playTrack(this.queue[prevIdx], undefined, prevIdx);
      return;
    }

    if (this.history.length > 0) {
      const lastHistoryTrack = this.history[this.history.length - 1];
      this.history = this.history.slice(0, -1);
      const key = getTrackKey(lastHistoryTrack);
      const existingIdx = this.queue.findIndex(t => getTrackKey(t) === key);
      if (existingIdx !== -1) {
        this.playTrack(this.queue[existingIdx], undefined, existingIdx, false);
      } else {
        this.playTrack(lastHistoryTrack, [lastHistoryTrack, ...this.queue], 0, false);
      }
      return;
    }

    if (this.queue.length > 0) {
      const prevIdx = this.queue.length - 1;
      this.playTrack(this.queue[prevIdx], undefined, prevIdx);
    }
  }

  public getHistory(): TrackItem[] {
    return [...this.history];
  }

  public setRepeat(repeat: boolean) {
    if (this.audio) {
      this.audio.loop = repeat;
    }
  }

  public shuffleQueue() {
    if (this.queue.length <= 1) return;
    const current = this.queue[this.currentIndex];
    const rest = this.queue.filter((_, i) => i !== this.currentIndex);
    for (let i = rest.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [rest[i], rest[j]] = [rest[j], rest[i]];
    }
    this.queue = [current, ...rest];
    this.currentIndex = 0;
    this.notify();
    this.preloadNextTrack();
  }

  public appendQueue(tracks: TrackItem[]) {
    if (!tracks || tracks.length === 0) return;
    const existing = new Set(this.queue.map(getTrackKey));
    const newItems = tracks.filter(track => {
      const key = getTrackKey(track);
      if (existing.has(key)) return false;
      existing.add(key);
      return true;
    });
    if (newItems.length > 0) {
      this.queue = [...this.queue, ...newItems];
      this.notify();
      preloadCovers(newItems.slice(0, 3).map(t => t.cover || t.coverUrl));
      this.preloadNextTrack();
    }
  }

  public switchAccount() {
    this.saveVolume();
    ++this.playbackRequest;
    ++this.extensionGeneration;
    this.stopFade();
    this.clearStallWatchdog();
    clearTimeout(this.preloadTimer);
    this.clearPreloadedAudio();
    if (this.audio) {
      this.audio.pause();
      this.effects.dispose(this.audio);
      this.audio.removeAttribute("src");
      this.audio.load();
      this.audio = null;
    }
    this.waveQueue = null;
    this.queue = [];
    this.currentIndex = -1;
    this.history = [];
    this.error = null;
    this.isLoading = false;
    this.catalogStream = null;
    this.userVolume = .75;
    this.isMuted = false;
    this.audioQuality = "4k";
    this.loadSavedVolume();
    this.initAudio();
    if ("mediaSession" in navigator) navigator.mediaSession.metadata = null;
    this.notifyVolume();
    this.notify();
  }

  public clearQueue() {
    this.clearPreloadedAudio();
    this.waveQueue = null;
    this.queue = [];
    this.currentIndex = -1;
    this.notify();
  }

  public getQueue(): TrackItem[] {
    return this.queue;
  }

  public getCurrentTrack(): TrackItem | null {
    if (this.currentIndex >= 0 && this.currentIndex < this.queue.length) {
      return this.queue[this.currentIndex];
    }
    return null;
  }

  public getLoadedStream(track: TrackItem): { url: string; duration: number } | null {
    const current = this.getCurrentTrack();
    const audio = this.audio;
    return audio && current && getTrackKey(current) === getTrackKey(track) && !this.isLoading &&
      audio.readyState >= 1 && !audio.error && audio.currentSrc
      ? { url: audio.currentSrc, duration: audio.duration } : null;
  }

  private updateMediaSession(track: TrackItem) {
    try {
      if ("mediaSession" in navigator && typeof MediaMetadata !== "undefined") {
        const cover = track.cover || track.coverUrl || "";
        navigator.mediaSession.metadata = new MediaMetadata({
          title: track.title,
          artist: track.artist,
          album: track.album || "Soundy",
          artwork: cover
            ? [
                { src: cover, sizes: "512x512", type: "image/jpeg" },
                { src: cover, sizes: "256x256", type: "image/jpeg" },
              ]
            : [],
        });
      }
    } catch {}
  }
}

export const audioPlayer = new AudioPlayerService();

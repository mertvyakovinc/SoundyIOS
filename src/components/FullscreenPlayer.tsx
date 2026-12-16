import { accountStorageKey } from "../services/profileStore";
import { TrackArtistLinks } from "./TrackArtistLinks";
import React, { useState, useEffect, useLayoutEffect, useRef, useMemo, useId } from "react";
import { invoke } from "@tauri-apps/api/core";
import { musicApi, translateLyricsBatch, type GeniusVerseSection } from "../services/musicApi";
import { CoverImage } from "./CoverImage";
import { Dropdown, type DropdownOption } from "./Dropdown";
import { PlaylistMenu } from "./PlaylistMenu";
import { useCoverAccent } from "../services/useCoverAccent";
import { usePlaybackTime, usePlaybackVolume } from "../services/usePlaybackTime";
import { audioPlayer, getYandexTrackId } from "../services/audioPlayer";
import { isTrackAi, useAiTrackMarks } from "../services/aiTrackMarks";
import { useReactiveArtwork } from "../services/useReactiveArtwork";
import { setPlayerPreference, usePlayerPreferences } from "../services/playerPreferences";
import { FullscreenEffects } from "./FullscreenEffects";
import { LiquidBackground } from "./LiquidBackground";
import { TimelineWave } from "./TimelineWave";
import { RollingTimelineTime } from "./RollingTimelineTime";
import { MobilePlayerArtwork } from "./MobilePlayerArtwork";
import { LoadingIndicator } from "./LoadingIndicator";
import { 
  AnimatedPlayPause,
  AppleHeartIcon,
  AppleLyricsIcon,
  AppleQueueIcon,
  AppleVolumeIcon,
  ModernPrevIcon,
  ModernNextIcon,
  ModernShuffleIcon,
  ModernRepeatIcon,
} from "./AppleMusicIcons";

export interface LyricLine {
  timeSec: number;
  text: string;
  translation?: string;
}

function normalizeVerseMatch(text: string): string {
  return text.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, "").replace(/\s+/g, " ").trim();
}

function isCollabArtist(artist: string): boolean {
  return /,|&|\bfeat\.?|\bft\.?|\s[x×]\s/i.test(artist);
}

function matchGeniusSectionsToLines(
  lines: string[],
  sections: GeniusVerseSection[],
  trackArtist: string,
): Record<number, string> {
  const result: Record<number, string> = {};
  if (sections.length === 0 || lines.length === 0) return result;

  const distinctArtists = new Set(
    sections.map(s => s.artist?.trim().toLowerCase()).filter((a): a is string => Boolean(a)),
  );
  if (distinctArtists.size < 2 && !(isCollabArtist(trackArtist) && distinctArtists.size >= 1)) {
    return result;
  }

  const normalizedLines = lines.map(normalizeVerseMatch);
  let cursor = 0;

  for (const section of sections) {
    const candidates = section.lines.slice(0, 3).map(normalizeVerseMatch).filter(Boolean);
    if (candidates.length === 0) continue;

    let matchIdx = -1;
    for (let i = cursor; i < normalizedLines.length; i++) {
      const target = normalizedLines[i];
      if (!target) continue;
      if (candidates.some(c => target === c || (c.length >= 10 && (target.includes(c) || c.includes(target))))) {
        matchIdx = i;
        break;
      }
    }

    if (matchIdx >= 0) {
      if (section.artist) result[matchIdx] = section.artist;
      cursor = matchIdx + 1;
    }
  }
  return result;
}

export function renderRevealedLyric(
  text: string,
  reveal: "letters" | "words" | "typewriter",
): React.ReactNode {
  if (reveal === "words") {
    const tokens = text.split(/(\s+)/);
    const wordIndices: number[] = [];
    let wordCount = 0;
    for (const token of tokens) {
      if (/^\s+$/.test(token) || token === "") {
        wordIndices.push(-1);
      } else {
        wordIndices.push(wordCount++);
      }
    }
    const total = Math.max(1, wordCount);
    return tokens.map((token, i) => {
      const wIdx = wordIndices[i];
      if (wIdx < 0) return token;
      return (
        <span
          key={i}
          className="fs-lyric-unit"
          style={{ "--char-i": wIdx, "--char-n": total } as React.CSSProperties}
        >
          {token}
        </span>
      );
    });
  }

  const tokens = text.split(/(\s+)/);
  let totalChars = 0;
  for (const token of tokens) {
    if (!/^\s+$/.test(token)) totalChars += Array.from(token).length;
  }
  const total = Math.max(1, totalChars);
  let cursor = 0;

  return tokens.map((token, wordIdx) => {
    if (/^\s+$/.test(token) || token === "") return token;
    const chars = Array.from(token);
    return (
      <span key={wordIdx} className="fs-lyric-word">
        {chars.map((ch, charIdx) => {
          const idx = cursor++;
          return (
            <span
              key={charIdx}
              className="fs-lyric-unit"
              style={{ "--char-i": idx, "--char-n": total } as React.CSSProperties}
            >
              {ch}
            </span>
          );
        })}
      </span>
    );
  });
}

const enhancedLrcTimestamp = /<(\d{1,3}):(\d{2})(?:[.:,](\d{1,3}))?>/g;

function stripEnhancedLrc(text: string): string {
  return text.replace(/^\s*[vV]\d+:\s*(?=<\d{1,3}:\d{2}[.>,:])/, "")
    .replace(enhancedLrcTimestamp, "")
    .trim();
}

export function parseLrc(lrcText: string): LyricLine[] {
  if (!lrcText || !lrcText.trim()) return [];
  const text = lrcText.trim();

  // 1. JSON check: support Yandex Music or timed JSON line formats
  if (text.startsWith("[") && text.endsWith("]") && text.includes("{")) {
    try {
      const arr = JSON.parse(text);
      if (Array.isArray(arr) && arr.length > 0 && (arr[0].startTimeMs !== undefined || arr[0].time !== undefined)) {
        return arr.map(item => ({
          timeSec: (item.startTimeMs !== undefined ? item.startTimeMs / 1000 : (item.time || 0)),
          text: stripEnhancedLrc(item.text || item.words || item.line || "")
        })).filter(l => Number.isFinite(l.timeSec));
      }
    } catch {}
  }
  if (text.startsWith("{") && text.endsWith("}")) {
    try {
      const obj = JSON.parse(text);
      const lines = obj.lines || obj.syncLyrics || obj.lyrics;
      if (Array.isArray(lines)) {
        return lines.map(item => ({
          timeSec: (item.startTimeMs !== undefined ? item.startTimeMs / 1000 : (item.time || 0)),
          text: stripEnhancedLrc(item.text || item.words || item.line || "")
        })).filter(l => Number.isFinite(l.timeSec));
      }
    } catch {}
  }

  // 2. Parse standard LRC global offset in milliseconds e.g. [offset: +500]
  const offsetMatch = text.match(/\[offset:\s*([+-]?\d+)\]/i);
  const globalOffsetSec = offsetMatch ? parseInt(offsetMatch[1], 10) / 1000 : 0;

  const lines = text.split(/\r?\n/);
  const result: LyricLine[] = [];
  // Supports [mm:ss.xx], [m:ss.xx], [mm:ss:xx], [mm:ss.xxx], [mm:ss]
  const regex = /\[(\d{1,3}):(\d{2})(?:[.:,](\d{1,3}))?\]/g;

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || /^\[(ti|ar|al|by|offset|length|re|ve):/i.test(trimmed)) continue;

    const timestamps: number[] = [];
    const lineTimestamps = [...trimmed.matchAll(regex)];
    const firstWordTimestamp = lineTimestamps.length ? null : trimmed.matchAll(enhancedLrcTimestamp).next().value;
    if (firstWordTimestamp) lineTimestamps.push(firstWordTimestamp);
    for (const match of lineTimestamps) {
      const min = parseInt(match[1], 10);
      const sec = parseInt(match[2], 10);
      const frac = match[3] || "0";
      // Standard LRC fraction: 2 digits = hundredths of a second (* 10ms); 3 digits = milliseconds
      let ms = 0;
      if (frac.length === 2) {
        ms = parseInt(frac, 10) * 10;
      } else if (frac.length === 1) {
        ms = parseInt(frac, 10) * 100;
      } else {
        ms = parseInt(frac.slice(0, 3).padEnd(3, "0"), 10);
      }
      const rawSec = min * 60 + sec + ms / 1000;
      timestamps.push(Math.max(0, rawSec + globalOffsetSec));
    }

    const cleanText = stripEnhancedLrc(trimmed.replace(regex, ""));
    if (timestamps.length > 0) {
      for (const timeSec of timestamps) {
        result.push({ timeSec, text: cleanText });
      }
    }
  }

  return result.sort((a, b) => a.timeSec - b.timeSec);
}

export function addVocalBreaks(lines: LyricLine[]): LyricLine[] {
  const sorted = lines.filter(line => line.timeSec >= 0).sort((a, b) => a.timeSec - b.timeSec);
  const isBreak = (text: string) => !text || /^[♪♫♬\s]+$/.test(text) || /^\[?(instrumental|инструментал)\]?$/i.test(text);
  if (!sorted.some(line => !isBreak(line.text))) return [];

  const timeline: LyricLine[] = [];
  for (const line of sorted) {
    const previous = timeline.at(-1);
    const text = isBreak(line.text) ? "" : line.text;
    if (!previous && line.timeSec > 1 && text) {
      timeline.push({ timeSec: 0, text: "" });
    } else if (previous?.text && text && line.timeSec - previous.timeSec >= 8) {
      timeline.push({ timeSec: previous.timeSec + 4, text: "" });
    }
    if (text || previous?.text !== "") timeline.push({ ...line, text });
  }
  return timeline;
}

interface FullscreenPlayerProps {
  handheld?: boolean;
  effectsSuspended?: boolean;
  isOpen: boolean;
  isClosing: boolean;
  isMaximized?: boolean;
  onRequestClose: () => void;
  onClose: () => void;
  onToggleMaximize?: () => void;
  onOpenQueue: () => void;
  currentTrack: {
    id?: string;
    title: string;
    artist: string;
    artists?: string[];
    album?: string;
    cover: string;
    source: string;
    duration: string;
    audioUrl?: string;
  };
  isPlaying: boolean;
  isRepeat: boolean;
  isShuffle: boolean;
  duration: number;
  isLiked: boolean;
  contextName?: string;
  syncedLyrics?: string;
  plainLyrics?: string;
  lyricsLoading?: boolean;
  artistAvatar?: string;
  onTogglePlay: () => void;
  onToggleRepeat: () => void;
  onToggleShuffle: () => void;
  onPrev: () => void;
  onNext: () => void;
  onSeek: (seconds: number) => void;
  onToggleLike: () => void;
  playlistOptions: DropdownOption[];
  onAddToPlaylist: (value: string) => void;
  onVolumeChange: (vol: number) => void;
  onOpenArtist?: (artist: string, source?: string) => void;
  onTrackContextMenu?: (e: React.MouseEvent, track: any) => void;
}

function CoverVolume({ accent, onChange }: { accent?: string; onChange: (volume: number) => void }) {
  const volume = usePlaybackVolume();
  return <div className="fs-cover-volume" onContextMenu={event => event.stopPropagation()}
    style={{ "--fs-volume-level": `${volume}%`, "--fs-volume-accent": accent } as React.CSSProperties}>
    <input type="range" min={0} max={100} value={volume} aria-label="Громкость плеера"
      aria-orientation="vertical" aria-valuetext={`${volume}%`} title={`Громкость: ${volume}%`}
      onChange={event => onChange(Number(event.currentTarget.value))} />
  </div>;
}

function MobileVolume({ onChange }: { onChange: (volume: number) => void }) {
  const volume = usePlaybackVolume();
  const id = useId();
  const [visible, setVisible] = useState(false);
  return <>
    <button type="button" aria-label="Громкость" aria-expanded={visible}
      aria-controls={id} onClick={() => setVisible(open => !open)}>
      <AppleVolumeIcon size={19} volume={volume} />
    </button>
    {visible && <div id={id} className="mobile-player-volume-control">
      <input type="range" min={0} max={100} value={volume} aria-label="Громкость плеера"
        onChange={event => onChange(Number(event.currentTarget.value))} />
      <output>{volume}%</output>
    </div>}
  </>;
}

export function FullscreenPlayer({
  handheld,
  effectsSuspended,
  isOpen,
  isClosing,
  onRequestClose,
  onClose,
  onOpenQueue,
  currentTrack,
  isPlaying,
  isRepeat,
  isShuffle,
  duration,
  isLiked,
  contextName = "Из моей музыки",
  syncedLyrics = "",
  plainLyrics: rawPlainLyrics = "",
  lyricsLoading = false,
  artistAvatar,
  onTogglePlay,
  onToggleRepeat,
  onToggleShuffle,
  onPrev,
  onNext,
  onSeek,
  onToggleLike,
  playlistOptions = [],
  onAddToPlaylist,
  onVolumeChange,
  onOpenArtist,
  onTrackContextMenu,
  isMaximized = false,
  onToggleMaximize,
}: FullscreenPlayerProps) {
  const currentTime = usePlaybackTime(isOpen);
  const [seekPreview, setSeekPreview] = useState<number | null>(null);
  const seekDrag = useRef<{ pointerId: number; startX: number; startTime: number; moved: boolean } | null>(null);
  const dismissSwipe = useRef<{ pointerId: number; x: number; y: number; time: number; dragging: boolean } | null>(null);
  const suppressSwipeClick = useRef(false);
  const coverflowWheelRef = useRef(0);
  const coverflowDragRef = useRef<{ pointerId: number; startX: number; moved: boolean } | null>(null);
  const skipDirRef = useRef<"next" | "prev">("next");
  const prefs = usePlayerPreferences();
  const aiMarks = useAiTrackMarks();
  const isAiTrack = isTrackAi(currentTrack, aiMarks);
  const yandexTrackId = getYandexTrackId(currentTrack);
  const videoRef = useRef<HTMLVideoElement>(null);
  const [video, setVideo] = useState<{ trackId: string; url: string | null }>();
  const [videoReady, setVideoReady] = useState(false);
  const [videoFailed, setVideoFailed] = useState(false);
  const matchedVideo = video?.trackId === yandexTrackId ? video?.url : null;
  const videoSource = prefs.fullscreenVideoBackground && matchedVideo && !videoFailed ? matchedVideo : null;
  const showVideo = Boolean(videoSource && videoReady);

  useEffect(() => {
    if (!isOpen || !yandexTrackId) return;
    let active = true;
    void musicApi.getYandexVideoBackground(yandexTrackId).then(url => {
      if (active) setVideo({ trackId: yandexTrackId, url });
    });
    return () => { active = false; };
  }, [isOpen, yandexTrackId, prefs.yandexToken, prefs.proxyUrl, prefs.soundyProxy]);

  useLayoutEffect(() => {
    setVideoReady(false);
    setVideoFailed(false);
  }, [matchedVideo, prefs.fullscreenVideoBackground]);

  useEffect(() => {
    const element = videoRef.current;
    if (!element || !videoSource) return;
    const sync = () => {
      if (!isPlaying || isClosing || effectsSuspended || document.hidden) element.pause();
      else void element.play().catch(() => { /* Keep the artwork if playback is blocked. */ });
    };
    sync();
    document.addEventListener("visibilitychange", sync);
    return () => document.removeEventListener("visibilitychange", sync);
  }, [videoSource, effectsSuspended, isPlaying, isClosing]);
  const [mobileLyricsVisible, setMobileLyricsVisible] = useState(false);
  const lyricsVisible = handheld ? mobileLyricsVisible : prefs.fullscreenLyrics;
  const speedOptions = useMemo(() => [...new Set([0.75, 0.9, 1, 1.1, 1.25, 1.5, prefs.playbackRate])]
    .sort((a, b) => a - b)
    .map(rate => ({ value: String(rate), label: rate.toLocaleString("ru", { maximumFractionDigits: 2 }) + "×" })),
    [prefs.playbackRate]);
  const materialPlayer = prefs.elementStyle === "material" && prefs.md3Player;
  const useMaterialCoverAccent = materialPlayer && prefs.md3PlayerCoverColors;
  const artworkAccent = useCoverAccent(!handheld || useMaterialCoverAccent ? currentTrack.cover : undefined);
  const coverAccent = useMaterialCoverAccent ? artworkAccent : undefined;
  const PrevIcon = ModernPrevIcon;
  const NextIcon = ModernNextIcon;
  const RepeatIcon = ModernRepeatIcon;
  const ShuffleIcon = ModernShuffleIcon;
  const { lyricSize, lyricOffset, wholeCover, coverStyle, animationSpeed } = prefs;
  const animations = prefs.animations && !effectsSuspended;
  const artworkRef = useReactiveArtwork(prefs.beatPulse, prefs.timbreLighting, animations, isPlaying);
  const plainLyrics = useMemo(() => rawPlainLyrics.split(/\r?\n/).map(stripEnhancedLrc).join("\n"), [rawPlainLyrics]);
  const parsedLines = useMemo(() => {
    const lines = parseLrc(syncedLyrics);
    return addVocalBreaks(lines.length ? lines : parseLrc(rawPlainLyrics));
  }, [syncedLyrics, rawPlainLyrics]);
  const [showLyricsTranslation, setShowLyricsTranslation] = useState(false);
  const [isLyricsTranslating, setIsLyricsTranslating] = useState(false);
  const [translatedLinesMap, setTranslatedLinesMap] = useState<Record<number, string>>({});
  const translationRequest = useRef<AbortController | null>(null);
  const [resolvedAvatar, setResolvedAvatar] = useState<string | null>(artistAvatar || null);
  const prevTrackSnapRef = useRef<{ key: string; track: any; avatar: string | null }>({
    key: `${currentTrack.artist}_${currentTrack.title}`.toLowerCase(),
    track: currentTrack,
    avatar: artistAvatar || null,
  });
  const [trackTransition, setTrackTransition] = useState<{
    id: number;
    dir: "next" | "prev";
    outgoing: { track: any; avatar: string | null };
  } | null>(null);
  const transitionIdRef = useRef(0);

  const triggerPrev = () => {
    skipDirRef.current = "prev";
    onPrev();
  };
  const triggerNext = () => {
    skipDirRef.current = "next";
    onNext();
  };

  useEffect(() => {
    let active = true;
    if (artistAvatar) {
      setResolvedAvatar(artistAvatar);
      return;
    }
    if (!currentTrack.artist) {
      setResolvedAvatar(null);
      return;
    }
    musicApi.getArtistAvatar(currentTrack.artist).then((url) => {
      if (active && url) {
        setResolvedAvatar(url);
      }
    }).catch(() => {});
    return () => {
      active = false;
    };
  }, [currentTrack.artist, artistAvatar]);

  // User manual sync offset (persisted per track)
  const trackKey = `${currentTrack.artist}_${currentTrack.title}`.toLowerCase();
  const [userOffset, setUserOffset] = useState<number>(() => {
    try {
      const saved = localStorage.getItem(accountStorageKey("soundy_offset_" + trackKey));
      return saved ? parseFloat(saved) : 0;
    } catch { return 0; }
  });

  useEffect(() => {
    try {
      const saved = localStorage.getItem(accountStorageKey("soundy_offset_" + trackKey));
      setUserOffset(saved ? parseFloat(saved) : 0);
    } catch {
      setUserOffset(0);
    }
  }, [trackKey]);

  const adjustSyncOffset = (delta: number) => {
    setUserOffset((prev) => {
      const next = Math.round((prev + delta) * 10) / 10;
      try {
        localStorage.setItem(accountStorageKey("soundy_offset_" + trackKey), next.toString());
      } catch {}
      return next;
    });
  };

  const [geniusSections, setGeniusSections] = useState<GeniusVerseSection[]>([]);

  useEffect(() => {
    setShowLyricsTranslation(false);
    setIsLyricsTranslating(false);
    setTranslatedLinesMap({});
    setGeniusSections([]);
    return () => translationRequest.current?.abort();
  }, [currentTrack.id, currentTrack.source, trackKey, syncedLyrics, plainLyrics]);

  useEffect(() => {
    if (!isOpen || isClosing || !lyricsVisible || (!syncedLyrics && !plainLyrics)) return;
    let cancelled = false;
    musicApi.getGeniusVerseSections(currentTrack.artist, currentTrack.title).then(sections => {
      if (!cancelled) setGeniusSections(sections);
    });
    return () => { cancelled = true; };
  }, [isOpen, isClosing, lyricsVisible, currentTrack.artist, currentTrack.title, syncedLyrics, plainLyrics]);

  // Check if lyrics contain English text
  const hasEnglishLyrics = useMemo(() => {
    let sample = "";
    if (parsedLines.length > 0) {
      sample = parsedLines.map(l => l.text).join(" ").slice(0, 300);
    } else if (plainLyrics) {
      sample = plainLyrics.slice(0, 300);
    }
    if (!sample) return false;
    const cyrillic = (sample.match(/[\u0400-\u04FF]/g) || []).length;
    return /[a-zA-Z]{4,}/.test(sample) && cyrillic < sample.length * 0.3;
  }, [parsedLines, plainLyrics]);

  // Clean lines and stanza grouping for plain lyrics fallback
  const plainLines = useMemo(() => {
    if (!plainLyrics) return [];
    return plainLyrics.split(/\r?\n/).map(l => l.trim()).filter(l => Boolean(l) && !/^\[[^\]]+\]$/.test(l));
  }, [plainLyrics]);

  const syncedVerseArtists = useMemo(() => {
    if (parsedLines.length === 0 || geniusSections.length === 0) return {};
    return matchGeniusSectionsToLines(
      parsedLines.map(l => l.text),
      geniusSections,
      currentTrack.artist,
    );
  }, [parsedLines, geniusSections, currentTrack.artist]);

  const plainStanzas = useMemo(() => {
    if (!plainLyrics) return [];
    const blocks = plainLyrics.split(/\r?\n\s*\r?\n/);
    const stanzas: { artist: string | null; lines: { text: string; flatIdx: number }[] }[] = [];
    let flatIdx = 0;

    for (const block of blocks) {
      let inlineArtist: string | null = null;
      const lines: { text: string; flatIdx: number }[] = [];
      for (const rawLine of block.split(/\r?\n/)) {
        const line = rawLine.trim();
        if (!line) continue;
        const headerMatch = line.match(/^\[([^\]]+)\]$/);
        if (headerMatch) {
          const header = headerMatch[1].trim();
          const colonIdx = header.indexOf(":");
          if (colonIdx >= 0) inlineArtist = header.slice(colonIdx + 1).trim() || inlineArtist;
          continue;
        }
        lines.push({ text: line, flatIdx: flatIdx++ });
      }
      if (lines.length > 0) stanzas.push({ artist: inlineArtist, lines });
    }

    if (stanzas.length > 0 && geniusSections.length > 0) {
      const flatTexts = stanzas.flatMap(s => s.lines.map(l => l.text));
      const matched = matchGeniusSectionsToLines(flatTexts, geniusSections, currentTrack.artist);
      const splitStanzas: { artist: string | null; lines: { text: string; flatIdx: number }[] }[] = [];
      for (const stanza of stanzas) {
        let currentBucket: { artist: string | null; lines: { text: string; flatIdx: number }[] } | null = null;
        for (const line of stanza.lines) {
          const matchedArtist = matched[line.flatIdx];
          if (matchedArtist && currentBucket && currentBucket.lines.length > 0) {
            splitStanzas.push(currentBucket);
            currentBucket = { artist: matchedArtist, lines: [line] };
          } else {
            if (!currentBucket) {
              currentBucket = { artist: stanza.artist || matchedArtist || null, lines: [line] };
            } else {
              if (!currentBucket.artist && matchedArtist) currentBucket.artist = matchedArtist;
              currentBucket.lines.push(line);
            }
          }
        }
        if (currentBucket && currentBucket.lines.length > 0) {
          splitStanzas.push(currentBucket);
        }
      }
      return splitStanzas;
    }
    return stanzas;
  }, [plainLyrics, geniusSections, currentTrack.artist]);

  // Vocal timing estimation for plain lyrics (accounting for intro and outro + offset)
  const activePlainIdx = useMemo(() => {
    if (plainLines.length === 0 || duration <= 0) return 0;

    const effTime = Math.max(0, currentTime + userOffset + lyricOffset + 0.4);
    const vocalStart = Math.min(3, duration * 0.03);
    const vocalEnd = duration * 0.83;

    if (effTime < vocalStart) return -1;
    if (effTime >= vocalEnd) return plainLines.length - 1;

    const progress = (effTime - vocalStart) / (vocalEnd - vocalStart);
    return Math.min(plainLines.length - 1, Math.max(0, Math.floor(progress * plainLines.length)));
  }, [currentTime, duration, plainLines.length, userOffset, lyricOffset]);

  const handleToggleTranslation = async () => {
    if (showLyricsTranslation) {
      setShowLyricsTranslation(false);
      return;
    }
    if (Object.keys(translatedLinesMap).length > 0) {
      setShowLyricsTranslation(true);
      return;
    }
    const request = new AbortController();
    translationRequest.current?.abort();
    translationRequest.current = request;
    setIsLyricsTranslating(true);
    try {
      const lines = parsedLines.length > 0 ? parsedLines : plainLines.map(text => ({ text, translation: undefined }));
      const needTranslateIndices: number[] = [];
      const needTranslateTexts: string[] = [];
      const lineMap: Record<number, string> = {};

      for (const [index, line] of lines.entries()) {
        const text = line.text.trim();
        if (!text) continue;
        if (line.translation && line.translation !== text) {
          lineMap[index] = line.translation;
        } else {
          needTranslateIndices.push(index);
          needTranslateTexts.push(text);
        }
      }

      if (needTranslateTexts.length > 0) {
        const translatedList = await translateLyricsBatch(needTranslateTexts);
        if (request.signal.aborted) return;
        needTranslateIndices.forEach((idx, i) => {
          const translated = translatedList[i];
          if (translated && translated !== needTranslateTexts[i]) {
            lineMap[idx] = translated;
          }
        });
      }

      setTranslatedLinesMap(lineMap);
      setShowLyricsTranslation(Object.keys(lineMap).length > 0);
    } catch (err) {
      console.warn("Lyrics translation error:", err);
    } finally {
      if (!request.signal.aborted) setIsLyricsTranslating(false);
    }
  };
  const lyricsContainerRef = useRef<HTMLDivElement>(null);
  const activeLineRef = useRef<HTMLDivElement>(null);
  const lyricMotions = useRef(new Map<HTMLElement, Animation>());
  const previousLyric = useRef<{ lines: typeof parsedLines | typeof plainLines; index: number } | null>(null);
  const manualScrollUntilRef = useRef(0);
  const activeLineIdx = useMemo(() => {
    const effectiveTime = currentTime + userOffset + lyricOffset + 0.20;
    let index = -1;
    while (parsedLines[index + 1]?.timeSec <= effectiveTime) index++;
    return index;
  }, [currentTime, parsedLines, userOffset, lyricOffset]);
  const displayedLineIdx = parsedLines.length > 0 ? activeLineIdx : activePlainIdx;

  useEffect(() => {
    const el = activeLineRef.current;
    if (!el || prefs.lyricReveal === "none" || parsedLines.length === 0 || !isOpen || isClosing || !lyricsVisible) return;

    const computeProgress = (t: number): number => {
      const line = parsedLines[activeLineIdx];
      if (!line || !line.text) return 1;
      const nextTime = parsedLines[activeLineIdx + 1]?.timeSec;
      const rawDur = nextTime && nextTime > line.timeSec ? nextTime - line.timeSec : Math.max(2.6, duration - line.timeSec);
      const singDur = Math.max(0.75, Math.min(rawDur, Math.max(2.4, line.text.length * 0.13)));
      const eff = t + userOffset + lyricOffset + 0.20;
      return Math.max(0, Math.min(1, (eff - line.timeSec) / singDur));
    };

    const update = () => {
      el.style.setProperty("--lyric-p", computeProgress(audioPlayer.getCurrentTime()).toFixed(4));
    };

    update();
    if (!isPlaying) return;

    let rafId = 0;
    const tick = () => {
      update();
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isOpen, isClosing, isPlaying, lyricsVisible, prefs.lyricReveal, parsedLines, plainLines.length, activeLineIdx, activePlainIdx, duration, userOffset, lyricOffset, currentTime]);

  // Window caption handlers
  const minimizeWin = () => invoke("win_minimize").catch(() => {});
  const toggleMaximize = () => {
    if (onToggleMaximize) onToggleMaximize();
    else invoke("win_toggle_maximize").catch(() => {});
  };
  const closeWin = () => invoke("win_close").catch(() => {});

  useEffect(() => {
    if (parsedLines.length === 0 && lyricsContainerRef.current) {
      lyricsContainerRef.current.scrollTop = 0;
    }
  }, [trackKey, parsedLines.length]);

  useLayoutEffect(() => {
    const container = lyricsContainerRef.current;
    const line = activeLineRef.current;
    const motions = lyricMotions.current;
    const cancelMotions = () => {
      for (const motion of motions.values()) motion.cancel();
      motions.clear();
    };
    if (!isOpen || isClosing || !lyricsVisible || !container || !prefs.lyricAutoScroll || parsedLines.length === 0) {
      previousLyric.current = null;
      cancelMotions();
      return;
    }
    if (Date.now() < manualScrollUntilRef.current) {
      cancelMotions();
      return;
    }

    const lines = parsedLines.length ? parsedLines : plainLines;
    const previous = previousLyric.current;
    previousLyric.current = { lines, index: displayedLineIdx };
    const focus = Number(getComputedStyle(container).getPropertyValue("--fs-lyrics-focus")) || 0.38;
    const viewportHeight = container.clientHeight;
    const start = container.scrollTop;
    const center = line ? line.offsetTop + line.offsetHeight / 2 - viewportHeight * focus : 0;
    const top = Math.max(0, Math.min(center, container.scrollHeight - viewportHeight));
    const motionEnabled = animations && !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const adjacent = previous?.lines === lines && previous.index !== displayedLineIdx &&
      Math.abs(previous.index - displayedLineIdx) <= 2 && Math.abs(top - start) < viewportHeight;
    if (!motionEnabled || !adjacent || !line) {
      cancelMotions();
      container.scrollTo({ top, behavior: motionEnabled && previous?.lines === lines ? "smooth" : "instant" });
      return;
    }

    // Keep each visible line in its old visual position after moving the scroll container.
    const visibleStart = Math.min(start, top) - 48;
    const visibleEnd = Math.max(start, top) + viewportHeight + 48;
    const visibleLines = Array.from(container.querySelectorAll<HTMLElement>(".fs-lyric-line")).flatMap((element, index) => {
      if (element.offsetTop > visibleEnd || element.offsetTop + element.offsetHeight < visibleStart) return [];
      const currentOffset = motions.has(element) ? parseFloat(getComputedStyle(element).translate.split(" ")[1]) || 0 : 0;
      return [{ element, distance: Math.abs(index - displayedLineIdx), currentOffset }];
    });
    cancelMotions();
    container.scrollTo({ top, behavior: "instant" });
    const delta = container.scrollTop - start;
    for (const { element, distance, currentOffset } of visibleLines) {
      const from = delta + currentOffset;
      if (Math.abs(from) < 1) continue;
      const delaySteps = Math.min(distance, 5);
      const overshoot = -Math.sign(from) * Math.min(5, 2 + delaySteps, Math.abs(from) * .04);
      const motion = element.animate([
        { translate: `0 ${from}px`, easing: "cubic-bezier(.3, .15, .3, 1)" },
        { translate: `0 ${overshoot}px`, offset: .82, easing: "cubic-bezier(.25, .6, .35, 1)" },
        { translate: "0 0" },
      ], {
        delay: delaySteps * 46 / animationSpeed,
        duration: (800 + delaySteps * 18) / animationSpeed,
        fill: "backwards",
      });
      motions.set(element, motion);
      motion.addEventListener("finish", () => {
        if (motions.get(element) === motion) motions.delete(element);
      }, { once: true });
    }
  }, [isOpen, isClosing, displayedLineIdx, lyricsVisible, prefs.lyricAutoScroll, prefs.lyricAlign,
    lyricSize, showLyricsTranslation, parsedLines, plainLines, animations, animationSpeed]);

  useEffect(() => {
    const motions = lyricMotions.current;
    return () => {
      for (const motion of motions.values()) motion.cancel();
      motions.clear();
    };
  }, []);

  const exitDuration = animations && !window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 320 / animationSpeed : 0;

  useEffect(() => {
    if (!isClosing) return;
    const timer = setTimeout(() => {
      onClose();
    }, exitDuration ? exitDuration + 50 : 0);
    return () => clearTimeout(timer);
  }, [isClosing, onClose, exitDuration]);

  // Handle keyboard shortcuts (Escape to close with animation)
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.repeat ||
          (e.target instanceof Element && e.target.closest("dialog[open]"))) return;
      const control = e.target instanceof Element && e.target.closest("input, textarea, select, button, [contenteditable]");
      if (e.key === "Escape") {
        onRequestClose();
      } else if (e.code === "Space" && !control) {
        e.preventDefault();
        onTogglePlay();
      } else if (!control && !e.ctrlKey && !e.altKey && !e.metaKey && (e.key === "ArrowLeft" || e.key === "ArrowRight")) {
        e.preventDefault();
        onSeek(Math.max(0, audioPlayer.getCurrentTime() + prefs.seekStep * (e.key === "ArrowLeft" ? -1 : 1)));
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isOpen, onRequestClose, onTogglePlay, onSeek, prefs.seekStep]);

  useEffect(() => {
    seekDrag.current = null;
    setSeekPreview(null);
  }, [isOpen, isClosing, currentTrack.id, currentTrack.source]);

  useEffect(() => {
    const prev = prevTrackSnapRef.current;
    if (prev.key !== trackKey) {
      if (isOpen && animations) {
        const id = ++transitionIdRef.current;
        setTrackTransition({ id, dir: skipDirRef.current, outgoing: { track: prev.track, avatar: prev.avatar } });
        prevTrackSnapRef.current = { key: trackKey, track: currentTrack, avatar: resolvedAvatar };
        const timer = window.setTimeout(() => {
          setTrackTransition(cur => (cur?.id === id ? null : cur));
        }, 400);
        return () => window.clearTimeout(timer);
      }
      prevTrackSnapRef.current = { key: trackKey, track: currentTrack, avatar: resolvedAvatar };
    }
  }, [trackKey, isOpen, animations, currentTrack, resolvedAvatar]);

  if (!isOpen) return null;

  const timelineTime = seekPreview ?? currentTime;
  const progressPercent = duration > 0 ? Math.min(100, Math.max(0, timelineTime / duration * 100)) : 0;
  const showTimelineWave = prefs.elementStyle === "material" && prefs.md3Slider;

  function startSeekDrag(event: React.PointerEvent<HTMLDivElement>) {
    if (!event.isPrimary || event.button !== 0 || seekDrag.current || duration <= 0 || isClosing) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    seekDrag.current = { pointerId: event.pointerId, startX: event.clientX, startTime: currentTime, moved: false };
  }

  function getDragTime(event: React.PointerEvent<HTMLDivElement>) {
    const drag = seekDrag.current;
    if (!drag || drag.pointerId !== event.pointerId) return null;
    const offset = event.clientX - drag.startX;
    if (!drag.moved && Math.abs(offset) < 4) return null;
    const width = event.currentTarget.getBoundingClientRect().width;
    if (width <= 0 || duration <= 0) return null;
    drag.moved = true;
    return Math.max(0, Math.min(duration, drag.startTime + offset / width * duration));
  }

  function cancelSeekDrag(event: React.PointerEvent<HTMLDivElement>) {
    if (seekDrag.current?.pointerId !== event.pointerId) return;
    seekDrag.current = null;
    setSeekPreview(null);
  }

  function startDismissSwipe(event: React.PointerEvent<HTMLDivElement>) {
    if (!handheld || isClosing || !event.isPrimary) return;
    suppressSwipeClick.current = false;
    if (event.pointerType !== "touch" || !(event.target instanceof Element) ||
      !event.target.closest(".fs-top-bar, .fs-left-pane") ||
      event.target.closest("button:not(.fs-btn-collapse), a, input, [role='button'], .fs-timeline-rail")) return;
    dismissSwipe.current = {
      pointerId: event.pointerId, x: event.clientX, y: event.clientY, time: event.timeStamp, dragging: false,
    };
  }

  function moveDismissSwipe(event: React.PointerEvent<HTMLDivElement>) {
    const swipe = dismissSwipe.current;
    if (!swipe || swipe.pointerId !== event.pointerId) return;
    const x = Math.abs(event.clientX - swipe.x);
    const y = event.clientY - swipe.y;
    if (!swipe.dragging) {
      if (Math.max(x, Math.abs(y)) < 12) return;
      if (y < x * 1.25) {
        dismissSwipe.current = null;
        return;
      }
      swipe.dragging = true;
      suppressSwipeClick.current = true;
      event.currentTarget.setPointerCapture(event.pointerId);
    }
    event.currentTarget.dataset.swiping = "";
    event.currentTarget.style.setProperty("--fs-swipe-offset", `${Math.max(0, y)}px`);
  }

  function finishDismissSwipe(event: React.PointerEvent<HTMLDivElement>) {
    const swipe = dismissSwipe.current;
    if (!swipe || swipe.pointerId !== event.pointerId) return;
    dismissSwipe.current = null;
    if (!swipe.dragging) return;
    const distance = event.clientY - swipe.y;
    const duration = Math.max(1, event.timeStamp - swipe.time);
    const threshold = Math.min(120, event.currentTarget.clientHeight * 0.18);
    if (event.type === "pointerup" && (distance >= threshold || (distance >= 48 && distance / duration > 0.6))) {
      onRequestClose();
      return;
    }
    delete event.currentTarget.dataset.swiping;
    event.currentTarget.style.removeProperty("--fs-swipe-offset");
  }

  const repeatControl = (
    <button key="repeat" type="button" className="fs-btn-ctrl fs-btn-mode" onClick={onToggleRepeat}
      aria-label="Повтор" aria-pressed={isRepeat}>
      <RepeatIcon size={20} active={isRepeat} />
    </button>
  );
  const shuffleControl = (
    <button key="shuffle" type="button" className="fs-btn-ctrl fs-btn-mode" onClick={onToggleShuffle}
      aria-label="Перемешать" aria-pressed={isShuffle}>
      <ShuffleIcon size={20} active={isShuffle} />
    </button>
  );
  const clipControl = matchedVideo && <button type="button" className={handheld ? undefined : "fs-video-toggle"}
    aria-pressed={Boolean(videoSource)} aria-label="Клип"
    title={videoFailed ? "Клип не загрузился. Нажми, чтобы повторить" : "Клип"}
    onClick={() => {
      if (videoFailed) { setVideoFailed(false); setVideoReady(false); }
      else setPlayerPreference("fullscreenVideoBackground", !prefs.fullscreenVideoBackground);
    }}>
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" aria-hidden="true">
      <rect x="3" y="5" width="18" height="14" rx="3" />
      <path d="M10 9l5 3-5 3z" />
    </svg>
    {!handheld && <span>Клип</span>}
  </button>;

  return (
    <div
      ref={artworkRef}
      className={`fullscreen-player-overlay${isClosing ? " fs-slide-down" : ""}`}
      data-cover-accent={coverAccent ? true : undefined}
      data-whole-cover={wholeCover || undefined}
      data-cover-style={coverStyle}
      data-lyric-align={prefs.lyricAlign}
      data-lyric-effect={prefs.lyricEffect}
      data-lyric-reveal={prefs.lyricReveal}
      data-mobile-motion={handheld && animations || undefined}
      style={{
        "--soundy-lyric-scale": lyricSize / 100,
        "--fs-exit-duration": `${exitDuration}ms`,
        "--fs-cover-accent": coverAccent,
      } as React.CSSProperties}
      onPointerDown={handheld ? startDismissSwipe : undefined}
      onPointerMove={handheld ? moveDismissSwipe : undefined}
      onPointerUp={handheld ? finishDismissSwipe : undefined}
      onPointerCancel={handheld ? finishDismissSwipe : undefined}
      onLostPointerCapture={handheld ? event => {
        if (event.target === event.currentTarget) finishDismissSwipe(event);
      } : undefined}
      onClickCapture={event => {
        if (!suppressSwipeClick.current || event.detail === 0) return;
        suppressSwipeClick.current = false;
        event.stopPropagation();
      }}
      onTransitionEnd={event => {
        if (isClosing && event.target === event.currentTarget && event.propertyName === "transform") onClose();
      }}
      onClick={(e) => {
        const target = e.target as HTMLElement;
        if (
          e.target === e.currentTarget || 
          target.classList.contains("fs-blurred-backdrop-container") || 
          target.classList.contains("liquid-bg-container")
        ) {
          onRequestClose();
        }
      }}
    >
      {coverStyle === "full"
        ? <div className="soundy-full-cover-backdrop" aria-hidden="true"><CoverImage src={currentTrack.cover} alt="" /></div>
        : <LiquidBackground coverUrl={currentTrack.cover} animated={animations && !showVideo} speed={animationSpeed} />}
      {videoSource && <div className="fs-video-backdrop" data-ready={showVideo || undefined} aria-hidden="true">
        <video ref={videoRef} key={videoSource} src={videoSource} muted loop playsInline preload="auto" disablePictureInPicture
          onLoadedData={() => setVideoReady(true)} onError={() => setVideoFailed(true)} />
      </div>}
      {!effectsSuspended && <FullscreenEffects preferences={prefs} />}

      {/* Top Header Bar - Minimalist matching reference */}
      <header className="fs-top-bar" data-tauri-drag-region onClick={(e) => e.stopPropagation()}>
        {!handheld && <div className="fs-top-spacer">{clipControl}</div>}

        {/* Center: Subtle Down Chevron */}
        <div className="fs-top-center">
          <button className="fs-btn-collapse" onClick={onRequestClose} aria-label="Свернуть" title="Свернуть">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="6 9 12 15 18 9"/>
            </svg>
          </button>
        </div>

        {/* Right: Window Controls */}
        {!handheld && <div className="fs-top-right">
          <div className="fs-caption-buttons">
            <button className="caption-btn minimize" onClick={minimizeWin} aria-label="Свернуть">
              <svg width="10" height="2" viewBox="0 0 10 2">
                <rect width="10" height="1.5" rx="0.75" fill="currentColor" />
              </svg>
            </button>
            <button className="caption-btn maximize" onClick={toggleMaximize} aria-label={isMaximized ? "Восстановить" : "Развернуть"}>
              {isMaximized ? (
                <svg width="10" height="10" viewBox="0 0 10 10" fill="none" stroke="currentColor" strokeWidth="1.2">
                  <rect x="2.5" y="0.5" width="7" height="7" rx="1.5" />
                  <path d="M0.5 2.5V8.5C0.5 9.05 0.95 9.5 1.5 9.5H7.5" />
                </svg>
              ) : (
                <svg width="10" height="10" viewBox="0 0 10 10" fill="none" stroke="currentColor" strokeWidth="1.2">
                  <rect x="0.5" y="0.5" width="9" height="9" rx="1.5" />
                </svg>
              )}
            </button>
            <button className="caption-btn close" onClick={closeWin} aria-label="Закрыть">
              <svg width="10" height="10" viewBox="0 0 10 10" stroke="currentColor" strokeWidth="1.3">
                <line x1="1" y1="1" x2="9" y2="9" />
                <line x1="9" y1="1" x2="1" y2="9" />
              </svg>
            </button>
          </div>
        </div>}
      </header>

      {/* Main Split Body: Left Cover & Player + Right Synchronized Lyrics */}
      <div className="fs-main-body" data-lyrics-split={!handheld || undefined} data-lyrics-open={lyricsVisible || undefined}>
        
        {/* Left Column: Artwork + Meta + Transport */}
        <div className="fs-left-pane" onClick={(e) => e.stopPropagation()}>
          {/* Artwork and quick actions */}
          <div 
            className="fs-artwork-container"
            onContextMenu={(e) => onTrackContextMenu?.(e, currentTrack)}
            onPointerDown={(e) => {
              if (handheld || e.button !== 0) return;
              if ((e.target as HTMLElement)?.closest(".fs-cover-volume, .fs-art-overlay-btn")) return;
              coverflowDragRef.current = { pointerId: e.pointerId, startX: e.clientX, moved: false };
            }}
            onPointerMove={(e) => {
              const drag = coverflowDragRef.current;
              if (!drag || drag.pointerId !== e.pointerId) return;
              const dx = e.clientX - drag.startX;
              if (!drag.moved && Math.abs(dx) > 40) {
                drag.moved = true;
                coverflowDragRef.current = null;
                if (dx < 0) triggerNext();
                else triggerPrev();
              }
            }}
            onPointerUp={(e) => {
              if (coverflowDragRef.current?.pointerId === e.pointerId) coverflowDragRef.current = null;
            }}
            onPointerCancel={() => { coverflowDragRef.current = null; }}
            onWheel={(e) => {
              if (handheld) return;
              if ((e.target as HTMLElement)?.closest(".fs-cover-volume")) return;
              const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
              if (Math.abs(delta) < 12) return;
              e.preventDefault();
              const now = Date.now();
              if (now - coverflowWheelRef.current < 240) return;
              coverflowWheelRef.current = now;
              if (delta > 0) triggerNext();
              else triggerPrev();
            }}
          >
            {!handheld && <CoverVolume accent={artworkAccent} onChange={onVolumeChange} />}
            <div className="fs-coverflow-stage">
              {trackTransition && (
                <div
                  key={`out-${trackTransition.id}`}
                  className={`fs-artwork-box fs-cf-slide-out dir-${trackTransition.dir}`}
                  aria-hidden="true"
                >
                  <CoverImage
                    src={trackTransition.outgoing.track.cover}
                    alt=""
                    className="fs-artwork-img"
                    spinnerSize="lg"
                  />
                </div>
              )}
              <div
                key={trackTransition ? `in-${trackTransition.id}` : "steady"}
                className={`fs-artwork-box ${isPlaying ? "playing" : "paused"}${trackTransition ? ` fs-cf-slide-in dir-${trackTransition.dir}` : ""}`}
              >
                {handheld && animations ? <MobilePlayerArtwork cover={currentTrack.cover} title={currentTrack.title} /> : <CoverImage
                  src={currentTrack.cover} 
                  alt={currentTrack.title} 
                  className="fs-artwork-img" 
                  spinnerSize="lg"
                />}

                {/* Bottom-left: Add to playlist button */}
                <PlaylistMenu track={currentTrack} options={playlistOptions} onSelect={onAddToPlaylist}
                  buttonClassName="fs-art-overlay-btn fs-art-btn-plus" iconSize={18} />

                {/* Bottom-right: Like heart button */}
                <button 
                  className={`fs-art-overlay-btn fs-art-btn-heart ${isLiked ? "liked" : ""}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleLike();
                  }}
                  aria-label={isLiked ? "В любимых" : "Нравится"}
                  title={isLiked ? "В любимых" : "Нравится"}
                >
                  <AppleHeartIcon size={20} liked={isLiked} />
                </button>
              </div>
            </div>
          </div>

          {/* Track Metadata (Centered) */}
          <div 
            className="fs-meta-block"
            onContextMenu={(e) => onTrackContextMenu?.(e, currentTrack)}
          >
            {trackTransition && (
              <div
                key={`meta-out-${trackTransition.id}`}
                className={`fs-track-identity fs-cf-meta-out dir-${trackTransition.dir}`}
                aria-hidden="true"
              >
                <h1 className="fs-track-title">{trackTransition.outgoing.track.title}</h1>
                <div className="fs-artist-row">
                  <div className="fs-artist-btn">
                    {trackTransition.outgoing.avatar ? (
                      <img src={trackTransition.outgoing.avatar} alt="" className="fs-artist-avatar" />
                    ) : null}
                    <span className="fs-artist-name">{trackTransition.outgoing.track.artist}</span>
                  </div>
                </div>
              </div>
            )}
            <div
              className={`fs-track-identity${trackTransition ? ` fs-cf-meta-in dir-${trackTransition.dir}` : ""}`}
              key={trackTransition ? `meta-in-${trackTransition.id}` : (handheld ? trackKey : "steady")}
            >
              <h1 className="fs-track-title" title={currentTrack.title}>
                {currentTrack.title}
              </h1>

              <div className="fs-artist-row">
                <div className="fs-artist-btn">
                  {resolvedAvatar ? (
                    <img
                      src={resolvedAvatar}
                      alt={currentTrack.artist}
                      className="fs-artist-avatar"
                      onError={() => setResolvedAvatar(null)}
                    />
                  ) : null}
                  <span className="fs-artist-name"><TrackArtistLinks track={currentTrack} onOpenArtist={onOpenArtist} /></span>
                </div>
              </div>
              {isAiTrack && <span className="soundy-ai-caption">Сделано нейросетью</span>}
            </div>
          </div>

          {/* Timeline Scrubber */}
          <div className="fs-timeline-container">
            <RollingTimelineTime className="fs-timeline-label" seconds={timelineTime} duration={duration} animated={animations} />
            <div 
              className="fs-timeline-rail"
              data-seeking={seekPreview !== null || undefined}
              style={{ "--fs-progress": `${progressPercent}%` } as React.CSSProperties}
              onPointerDown={startSeekDrag}
              onPointerMove={(event) => {
                const time = getDragTime(event);
                if (time !== null) setSeekPreview(time);
              }}
              onPointerUp={(event) => {
                const time = getDragTime(event);
                cancelSeekDrag(event);
                if (time !== null) onSeek(time);
              }}
              onPointerCancel={cancelSeekDrag}
              onLostPointerCapture={cancelSeekDrag}
            >
              {showTimelineWave ? (
                <TimelineWave
                  moving={isPlaying && animations && !isClosing && progressPercent > 0}
                  height={prefs.waveHeight}
                  period={prefs.waveSpeed / animationSpeed}
                />
              ) : (
                <>
                  <div className="fs-timeline-fill" aria-hidden="true" />
                  <div className="fs-timeline-thumb" aria-hidden="true" />
                </>
              )}
            </div>
            <RollingTimelineTime className="fs-timeline-label" seconds={duration - timelineTime} duration={duration} animated={animations} />
          </div>

          <div className="fs-transport-controls" role="group" aria-label="Управление воспроизведением">
            {materialPlayer ? shuffleControl : repeatControl}

            <button type="button" className="fs-btn-ctrl prev" onClick={triggerPrev} aria-label="Предыдущий">
              <PrevIcon size={22} />
            </button>
            <button type="button" className="fs-btn-play-hero" onClick={onTogglePlay}
              aria-label={isPlaying ? "Пауза" : "Воспроизведение"}>
              <AnimatedPlayPause isPlaying={isPlaying} size={24} />
            </button>
            <button type="button" className="fs-btn-ctrl next" onClick={triggerNext} aria-label="Следующий">
              <NextIcon size={22} />
            </button>

            {materialPlayer ? repeatControl : shuffleControl}
          </div>
        </div>

        {(!handheld || lyricsVisible) && <div className="fs-lyrics-slot" inert={!lyricsVisible}>
          <div className="fs-right-pane" id="fullscreen-lyrics" onClick={event => event.stopPropagation()}>
            <div className="fs-lyrics-header-row">
              {hasEnglishLyrics && (
                <button 
                  className={`fs-lyrics-translate-mini-btn ${showLyricsTranslation ? "active" : ""}${isLyricsTranslating ? " is-loading" : ""}`}
                  onClick={handleToggleTranslation}
                  disabled={isLyricsTranslating}
                  title={isLyricsTranslating ? "Переводим…" : showLyricsTranslation ? "Показать оригинал" : "Перевести на русский"}
                >
                  {isLyricsTranslating ? (
                    <LoadingIndicator className="mini-spinner" size={15} />
                  ) : (
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M5 8l6 6" />
                      <path d="M4 14l6-6 2-3" />
                      <path d="M2 5h12" />
                      <path d="M7 2h1" />
                      <path d="M22 22l-5-10-5 10" />
                      <path d="M14 18h6" />
                    </svg>
                  )}
                </button>
              )}
            </div>

            <div
              className="fs-lyrics-wrapper"
              ref={lyricsContainerRef}
              onWheel={() => { manualScrollUntilRef.current = Date.now() + 4000; }}
              onTouchMove={() => { manualScrollUntilRef.current = Date.now() + 4000; }}
            >
              {parsedLines.length > 0 ? (
                <div className="fs-lyrics-stream">
                  {parsedLines.map((line, idx) => {
                    const isActive = idx === activeLineIdx;
                    const distance = activeLineIdx === -1 ? undefined : Math.min(3, Math.abs(idx - activeLineIdx));
                    const subText = showLyricsTranslation ? translatedLinesMap[idx] : undefined;
                    const verseArtist = syncedVerseArtists[idx];

                    return (
                      <div
                        key={idx}
                        ref={isActive ? activeLineRef : null}
                        className={`${isActive ? "fs-lyric-line active" : "fs-lyric-line"}${verseArtist ? " has-verse-tag" : ""}`}
                        data-distance={distance}
                        aria-current={isActive ? "true" : undefined}
                        onClick={() => {
                          manualScrollUntilRef.current = 0;
                          onSeek(Math.max(0, line.timeSec - userOffset - lyricOffset));
                        }}
                      >
                        {verseArtist && (
                          <div className="fs-lyric-verse-tag">({verseArtist})</div>
                        )}
                        {line.text ? (
                          <p className="fs-lyric-text">
                            {isActive && prefs.lyricReveal !== "none"
                              ? renderRevealedLyric(line.text, prefs.lyricReveal)
                              : line.text}
                          </p>
                        ) : (
                          <span className={`fs-vocal-dots${isActive && isPlaying ? " is-running" : ""}`} aria-label="Инструментальная пауза">
                            <span /><span /><span />
                          </span>
                        )}
                        {line.text && subText && (
                          <p className="fs-lyric-sub">{subText}</p>
                        )}
                      </div>
                    );
                  })}
                </div>
              ) : plainStanzas.length > 0 ? (
                <div className="fs-lyrics-stream fs-lyrics-plain-stream">
                  {plainStanzas.map((stanza, sIdx) => (
                    <div key={sIdx} className="fs-lyric-stanza">
                      {stanza.artist && (
                        <div className="fs-lyric-verse-tag">({stanza.artist})</div>
                      )}
                      {stanza.lines.map((item) => {
                        const subText = showLyricsTranslation ? translatedLinesMap[item.flatIdx] : undefined;
                        return (
                          <div
                            key={item.flatIdx}
                            className="fs-lyric-line fs-lyric-line-plain"
                          >
                            <p className="fs-lyric-text">{item.text}</p>
                            {subText && (
                              <p className="fs-lyric-sub">{subText}</p>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  ))}
                </div>
              ) : (
                <div className="fs-lyrics-empty">
                  <p className="fs-empty-title" role="status">{lyricsLoading ? "Загружаем текст…" : "Текст не найден"}</p>
                </div>
              )}
            </div>
          </div>
        </div>}
      </div>

      <div className="fs-utility-bar" role="group" aria-label="Быстрые настройки плеера">
        {handheld && <MobileVolume onChange={onVolumeChange} />}
        {handheld && clipControl}
        <button type="button" aria-label="Текст песни" aria-pressed={lyricsVisible}
          aria-controls={lyricsVisible ? "fullscreen-lyrics" : undefined}
          title={lyricsVisible ? "Скрыть текст" : "Показать текст"}
          onClick={() => handheld ? setMobileLyricsVisible(visible => !visible) : setPlayerPreference("fullscreenLyrics", !lyricsVisible)}>
          <AppleLyricsIcon size={18} />
        </button>
        <Dropdown label="Скорость воспроизведения" value={String(prefs.playbackRate)}
          placement="above" options={speedOptions} onChange={value => setPlayerPreference("playbackRate", Number(value))} />
        <button type="button" aria-label="Очередь" title="Следующие треки" onClick={onOpenQueue}>
          <AppleQueueIcon size={18} />
        </button>
        <button type="button" aria-label="Опции трека" title="Опции трека"
          onClick={event => onTrackContextMenu?.(event, currentTrack)}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <circle cx="5" cy="12" r="1.7" />
            <circle cx="12" cy="12" r="1.7" />
            <circle cx="19" cy="12" r="1.7" />
          </svg>
        </button>
      </div>
    </div>
  );
}

export default FullscreenPlayer;

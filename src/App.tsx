import { TrackArtistLinks } from "./components/TrackArtistLinks";
import { TrackRowDetails } from "./components/TrackRowDetails";
import React, { lazy, startTransition, Suspense, useState, useEffect, useLayoutEffect, useRef, useMemo, useCallback, useSyncExternalStore } from "react";
import { invoke, isTauri } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { openUrl } from "@tauri-apps/plugin-opener";
import "./App.css";
import "./search_page.css";
import "./mobile.css";
import "./light-theme.css";
import "./components/SideSettingsPanel.css";
import "./nothing-theme.css";
import { HomeAudioVisualizer } from "./components/HomeAudioVisualizer";
import { CoverBeatVisualizer } from "./components/CoverBeatVisualizer";
import { LiquidBackground } from "./components/LiquidBackground";
import { audioPlayer, getTrackKey, getYandexTrackLink, type TrackItem, type WaveQueueLoader } from "./services/audioPlayer";
import { catalogProviderNames, catalogTrackLink, trackCatalogProvider } from "./services/catalogPlayback";
import { buildShareUrl, parseShareUrl } from "./services/shareLink";
import { musicApi, waveTrackKey, UserPlaylist, ArtistPageData, ArtistRelease, RelatedArtist, PresaveItem } from "./services/musicApi";
import { SourceBadge, getServiceMeta, CardServiceFooter, handleCoverError } from "./components/SourceBadge";
import { TopPlayerDock } from "./components/TopPlayerDock";
import { animateMaterialPress } from "./utils/materialPress";
import { MusicDialog } from "./components/MusicDialog";
import { SoundyToast } from "./components/SoundyToast";
import { NotificationsView, type NotificationEntry } from "./components/NotificationsView";
import { Dropdown } from "./components/Dropdown";
import { getAppIconSrc, syncWindowTaskbarIcon, trackActivation, usePlayerPreferences } from "./services/playerPreferences";
import { useArtworkBackground, useAppearance } from "./services/useAppearance";
import { useControlLayout } from "./services/useControlLayout";
import type { ArtistProfile } from "./components/ArtistView";
import { ContextMenu, ContextMenuTrack } from "./components/ContextMenu";
import type { SelectedTasteArtist } from "./services/playerPreferences";
import { AppWallpaper } from "./components/AppWallpaper";
import { getCustomTrackCover, initCustomCovers, saveTrackCover, useCustomCoverVersion } from "./services/appearanceAssets";
import { saveLocalAudioBlob } from "./services/localAudioStore";
import { roomService } from "./services/roomService";
import { ShelfScrollRow } from "./components/ShelfScrollRow";
import { CoverImage, normalizeCoverUrl, preloadCovers } from "./components/CoverImage";
import { LoadingIndicator } from "./components/LoadingIndicator";
import { extractLocalTrackMetadata, resolveTrackCoverOnline } from "./services/trackAudioInfo";
import { 
  HOME_RELEASES, 
  HOME_CURATED_PLAYLISTS, 
  HOME_NICHE_TRACKS 
} from "./services/homeFeedData";
import type { HomeSimilarItem } from "./services/homeFeedData";
import { initGlobalDragToScroll } from "./utils/dragScroll";
import { accountStorageKey, profileStore } from "./services/profileStore";
import { discordRpc } from "./services/discordRpc";
import { usePlaybackTime } from "./services/usePlaybackTime";
import { useResourceSaving } from "./services/useResourceSaving";
import { 
  ApplePlayIcon, 
  ApplePauseIcon, 
  ApplePrevIcon, 
  AppleNextIcon, 
  AppleShuffleIcon, 
  AppleRepeatIcon, 
  AppleHeartIcon, 
  SearchFilterPlaylistsIcon,
  AppleLyricsIcon, 
  AppleVolumeIcon, 
  AppleDockHome, 
  AppleDockBrowse, 
  AppleDockLibrary, 
  AppleDockSearch, 
  AppleDockChat, 
  AppleDockBell, 
  AppleDockGear,
  AppleQueueIcon,
  ContextMenuQueueIcon,
  AnimatedPlayPause,
  ModernNextIcon
} from "./components/AppleMusicIcons";


const WHITEK3D_SIMILAR: RelatedArtist[] = [
  { name: "Locked23", img: "https://i1.sndcdn.com/artworks-mbJXvPRf6jpdWHLR-9fiXaA-t500x500.jpg" },
  { name: "kurokov", img: "https://i1.sndcdn.com/avatars-19Q1yTbQsLFcnIul-brdnqw-t500x500.jpg" },
  { name: "KRISTIEE", img: "https://cdn-images.dzcdn.net/images/artist/60039156471b4e18c62e074d24c1c232/1000x1000-000000-80-0-0.jpg" },
  { name: "maptOv", img: "https://i1.sndcdn.com/artworks-Rns6XVyccCyz357G-bRz3FA-t500x500.jpg" },
  { name: "паранойя", img: "https://cdn-images.dzcdn.net/images/cover/36c3a6843a171c4c66c85c752e330f74/1000x1000-000000-80-0-0.jpg" },
  { name: "BLAZER 993", img: "https://cdn-images.dzcdn.net/images/cover/0bf3e70b254c7c06c1b1aabd003a1a10/1000x1000-000000-80-0-0.jpg" },
  { name: "greyrock", img: "https://cdn-images.dzcdn.net/images/cover/f84aadf196e4480d7137ff220b7f642e/1000x1000-000000-80-0-0.jpg" },
];

const similarHomeMemoryCache = new Map<string, HomeSimilarItem[]>();

const INITIAL_SIMILAR_ITEMS: HomeSimilarItem[] = [
  {
    type: "artist",
    id: "similar-artist-deadlarry",
    title: "Dead Larry",
    followers: "24,1 тыс. подписчиков",
    cover: "https://cdn-images.dzcdn.net/images/artist/9e5c981d0c1344d8fb8f8260d88c2c06/1000x1000-000000-80-0-0.jpg",
  },
  {
    type: "artist",
    id: "similar-artist-lazzy2wice",
    title: "LAZZY2WICE",
    followers: "18,4 тыс. подписчиков",
    cover: "https://cdn-images.dzcdn.net/images/artist/a91003b927a21694383c9bfd45203e1f/1000x1000-000000-80-0-0.jpg",
  },
  {
    type: "artist",
    id: "similar-artist-dekma",
    title: "dekma",
    followers: "56,9 тыс. подписчиков",
    cover: "https://cdn-images.dzcdn.net/images/artist/8a16400586b29f8d05b66607dc5b223e/1000x1000-000000-80-0-0.jpg",
  },
  {
    type: "artist",
    id: "similar-artist-kurokov",
    title: "kurokov",
    followers: "12,6 тыс. подписчиков",
    cover: "https://cdn-images.dzcdn.net/images/artist/cd5d046fed6eb0a761ff1f4d5cf13068/1000x1000-000000-80-0-0.jpg",
  },
  {
    type: "artist",
    id: "similar-artist-mapt0v",
    title: "mapt0v",
    followers: "31,2 тыс. подписчиков",
    cover: "https://cdn-images.dzcdn.net/images/artist/b7273ae2b27b179300399b1112885506/1000x1000-000000-80-0-0.jpg",
  },
  {
    type: "track",
    id: "similar-track-stiralka",
    title: "стиралка",
    artist: "dead larry, I HATE MUSIC",
    cover: "https://cdn-images.dzcdn.net/images/cover/ebd98ef7a74dcb83320f2f49e895c629/1000x1000-000000-80-0-0.jpg",
    duration: "2:04",
    source: "sc",
  },
  {
    type: "track",
    id: "similar-track-bloodhound",
    title: "BLOODHOUND",
    artist: "SHTRIHCOD, dekma",
    cover: "https://cdn-images.dzcdn.net/images/cover/8691c1a71ebb381df88f5795437ad97f/500x500-000000-80-0-0.jpg",
    duration: "1:48",
    source: "ym",
  },
  {
    type: "track",
    id: "similar-track-voices",
    title: "Voices",
    artist: "LAZZY2WICE",
    cover: "https://cdn-images.dzcdn.net/images/cover/fee6b96633ee27a0b30b898591be45cf/500x500-000000-80-0-0.jpg",
    duration: "2:15",
    source: "ym",
  },
  {
    type: "track",
    id: "similar-track-sohigh",
    title: "so high",
    artist: "kurokov",
    cover: "https://cdn-images.dzcdn.net/images/cover/f84aadf196e4480d7137ff220b7f642e/500x500-000000-80-0-0.jpg",
    duration: "1:55",
    source: "ym",
  },
];

interface Track {
  id?: string;
  num?: number;
  title: string;
  artist: string;
  artists?: string[];
  album?: string;
  duration: string;
  durationSec?: number;
  cover: string;
  source: string;
  audioUrl?: string;
  catalogUrl?: string;
  liked?: boolean;
  isFlac?: boolean;
}

export interface SavedArtist {
  id?: string;
  name: string;
  avatar: string;
  subscribers?: string;
  releasesCount?: string;
  source?: string;
}

interface Playlist {
  id: string;
  title: string;
  author: string;
  trackCount: number;
  duration: string;
  description: string;
  cover: string;
  tracks?: Track[];
}

const homeMixes = [
  ["для вас", "Для вас"],
  ["открытия", "Открытия"],
  ["новые имена", "Новые имена"],
  ["вкус по треку", "Вкус по треку"],
] as const;
type HomeMixMood = typeof homeMixes[number][0];
type HomeMixPreview = { covers: string[]; subtitle: string };
type HomeMixPreviews = Partial<Record<HomeMixMood, HomeMixPreview>>;

function toHomeMixPreview(tracks: ReadonlyArray<{ cover?: string; coverUrl?: string; artist?: string }>): HomeMixPreview {
  const covers = [...new Set(tracks.map(track => track.cover || track.coverUrl)
    .filter((cover): cover is string => Boolean(cover) && cover !== "/assets/placeholder.png"))].slice(0, 4);
  const artists = [...new Set(tracks.map(track => track.artist?.trim()).filter(Boolean))].slice(0, 3);
  return { covers, subtitle: artists.join(", ") };
}

function readHomeMixPreviews(profileId: string): HomeMixPreviews {
  try {
    const saved = JSON.parse(localStorage.getItem(`soundy_home_mix_previews:${profileId}`) ?? "{}");
    return Object.fromEntries(homeMixes.flatMap(([mood]) => {
      const preview = saved?.[mood];
      return Array.isArray(preview?.covers) && typeof preview.subtitle === "string"
        ? [[mood, { covers: preview.covers.filter((cover: unknown) => typeof cover === "string").slice(0, 4), subtitle: preview.subtitle }]]
        : [];
    }));
  } catch {
    return {};
  }
}

const INITIAL_REAL_TRACKS: Track[] = [
  {
    num: 1,
    id: "sc:hospital",
    title: "Hospital - Glamorous (Hospitalsimp)",
    artist: "fengurumi",
    duration: "2:08",
    durationSec: 128,
    cover: "https://i1.sndcdn.com/artworks-mbJXvPRf6jpdWHLR-9fiXaA-t500x500.jpg",
    source: "sc",
    liked: false
  },
  {
    num: 2,
    id: "sc:1528407163",
    title: "STUPID GIRL - Boy Fantasy ( Slighty?? Slowed)",
    artist: "uwu ♪",
    duration: "1:53",
    durationSec: 113,
    cover: "https://i1.sndcdn.com/artworks-WORJvd14IdnuNPqh-W8QPsw-t500x500.jpg",
    source: "sc",
    liked: false
  },
  {
    num: 3,
    id: "sc:boy_fantasy",
    title: "B0Y F4NT4SY T4P3",
    artist: "Evil Andromeda",
    duration: "21:50",
    durationSec: 1310,
    cover: "https://i1.sndcdn.com/artworks-5kxF60ILHHCa1SRD-2Ox1Vw-t500x500.jpg",
    source: "sc",
    liked: false
  },
  {
    num: 4,
    id: "sc:face",
    title: "FACE",
    artist: "Miguel Angeles",
    duration: "1:49",
    durationSec: 109,
    cover: "https://i1.sndcdn.com/artworks-DopVckii9zY06V3g-DYk1Ow-t500x500.jpg",
    source: "sc",
    liked: true
  },
  {
    num: 5,
    id: "sc:1539039631",
    title: "Sink Saiko - The End Of The World",
    artist: "volosinka",
    duration: "2:34",
    durationSec: 154,
    cover: "https://i1.sndcdn.com/artworks-GsYjzmDKsLu5ld2x-qSjorg-t500x500.jpg",
    source: "sc",
    liked: false
  },
  {
    num: 6,
    id: "sc:5star",
    title: "5$TAR$YNDICATE ($mokey $tallone, 5STARGiO...)",
    artist: "5$TAR$TALLONE",
    duration: "2:10",
    durationSec: 130,
    cover: "https://i1.sndcdn.com/artworks-0NJV0nfHDmv6WhzO-H2T1ww-t500x500.jpg",
    source: "sc",
    liked: false
  },
  {
    num: 7,
    id: "sc:mbv",
    title: "mbv - when you sleep ( slowed )",
    artist: "⠀⠀⠀⠀ ⠀⠀⠀av",
    duration: "2:45",
    durationSec: 165,
    cover: "https://i1.sndcdn.com/artworks-A0sHnssGHV3iOH9b-IMuk6Q-t500x500.jpg",
    source: "sc",
    liked: false
  },
  {
    num: 8,
    id: "sc:if_looks",
    title: "if looks could kill by destroyopium",
    artist: "BITCHFROMREHAB",
    duration: "2:20",
    durationSec: 140,
    cover: "https://i1.sndcdn.com/artworks-6GPXbrUIKh1bBDF4-hkBr7w-t500x500.jpg",
    source: "sc",
    liked: false
  },
  {
    num: 9,
    id: "sc:geek_time",
    title: "GEEK TIME",
    artist: "Temu Yeat (yeet)",
    duration: "2:15",
    durationSec: 135,
    cover: "https://i1.sndcdn.com/artworks-X0v7tD24G0G7-0-t500x500.jpg",
    source: "sc",
    liked: false
  },
  {
    num: 10,
    id: "sc:balkans",
    title: "Balkans",
    artist: "Kets4eki",
    duration: "1:42",
    durationSec: 102,
    cover: "https://i1.sndcdn.com/artworks-qV6Uf43V5kKx-0-t500x500.jpg",
    source: "sc",
    liked: false
  }
];

const FullscreenPlayer = lazy(() => import("./components/FullscreenPlayer").then(module => ({ default: module.FullscreenPlayer })));
const AfkOverlay = lazy(() => import("./components/AfkOverlay").then(module => ({ default: module.AfkOverlay })));
const KaraokeOverlay = lazy(() => import("./components/KaraokeOverlay").then(module => ({ default: module.KaraokeOverlay })));
const SpotlightSearch = lazy(() => import("./components/SpotlightSearch").then(module => ({ default: module.SpotlightSearch })));
const SearchView = lazy(() => import("./components/SearchView").then(module => ({ default: module.SearchView })));
const ProfileView = lazy(() => import("./components/ProfileView").then(module => ({ default: module.ProfileView })));
const AuthView = lazy(() => import("./components/AuthView").then(module => ({ default: module.AuthView })));
const ArtistView = lazy(() => import("./components/ArtistView").then(module => ({ default: module.ArtistView })));
const WorldChartsSection = lazy(() => import("./components/WorldChartsSection").then(module => ({ default: module.WorldChartsSection })));
const SideSettingsPanel = lazy(() => import("./components/SideSettingsPanel").then(module => ({ default: module.SideSettingsPanel })));
const FiveArtistPickerModal = lazy(() => import("./components/FiveArtistPickerModal").then(module => ({ default: module.FiveArtistPickerModal })));
const TrackProperties = lazy(() => import("./components/TrackProperties").then(module => ({ default: module.TrackProperties })));
const ChatView = lazy(() => import("./components/ChatView").then(module => ({ default: module.ChatView })));
const UserProfileView = lazy(() => import("./components/UserProfileView").then(module => ({ default: module.UserProfileView })));

const TV_REMOTE_VIEWPORT = "(min-width: 1000px) and (hover: none)";

function enableTvRemoteNavigation() {
  const media = window.matchMedia(TV_REMOTE_VIEWPORT);
  const focusableSelector = [
    "button:not(:disabled)", "a[href]", "input:not(:disabled)", "select:not(:disabled)", "textarea:not(:disabled)",
    "[tabindex]:not([tabindex='-1'])", "[data-tv-focusable]",
  ].join(",");
  const clickableCards = [
    ".carousel-card", ".shelf-item-card", ".home-vibe-card", ".home-recent-row", ".home-chart-row",
    ".track-row", ".playlist-track-row", ".discography-row", ".artist-track-row", ".artist-disco-card",
    ".artist-popular-grid-card", ".similar-artist-card", ".mood-chip", ".lib-tab", ".disco-tab-btn",
  ].join(",");

  const prepareElement = (element: HTMLElement) => {
    if (!media.matches || element.hasAttribute("data-tv-focusable") || element.matches("button, a[href], input, select, textarea")) return;
    element.tabIndex = 0;
    element.dataset.tvFocusable = "true";
    element.dataset.tvActivate = "true";
    if (!element.hasAttribute("role") && !element.querySelector("button, a[href], input, select, textarea")) {
      element.setAttribute("role", "button");
    }
  };

  const prepare = (scope: ParentNode) => {
    if (media.matches) scope.querySelectorAll<HTMLElement>(clickableCards).forEach(prepareElement);
  };

  const visible = (element: HTMLElement) => {
    const rect = element.getBoundingClientRect();
    const style = getComputedStyle(element);
    return rect.width > 0 && rect.height > 0 && style.visibility !== "hidden" && style.display !== "none" &&
      !element.closest("[hidden], [aria-hidden='true']");
  };

  const focusables = () => Array.from(document.querySelectorAll<HTMLElement>(focusableSelector)).filter(visible);
  const onKeyDown = (event: KeyboardEvent) => {
    if (!media.matches) return;
    const target = event.target as HTMLElement | null;
    if (target?.closest("input, textarea, select, [contenteditable='true']")) return;

    if ((event.key === "Enter" || event.key === " ") && target?.matches("[data-tv-activate='true']")) {
      event.preventDefault();
      target.click();
      return;
    }

    const direction = {
      ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1],
    }[event.key] as [number, number] | undefined;
    if (!direction) return;

    const items = focusables();
    if (!items.length) return;
    event.preventDefault();
    const current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    if (!current || !items.includes(current)) {
      const first = items.find(item => {
        const rect = item.getBoundingClientRect();
        return rect.right > 0 && rect.bottom > 0 && rect.left < innerWidth && rect.top < innerHeight;
      });
      first?.focus({ preventScroll: true });
      first?.scrollIntoView({ block: "nearest", inline: "nearest" });
      return;
    }

    const currentRect = current.getBoundingClientRect();
    const currentX = currentRect.left + currentRect.width / 2;
    const currentY = currentRect.top + currentRect.height / 2;
    const [dx, dy] = direction;
    let next: HTMLElement | undefined;
    let bestScore = Number.POSITIVE_INFINITY;
    for (const item of items) {
      if (item === current) continue;
      const rect = item.getBoundingClientRect();
      const deltaX = rect.left + rect.width / 2 - currentX;
      const deltaY = rect.top + rect.height / 2 - currentY;
      const forward = deltaX * dx + deltaY * dy;
      if (forward <= 2) continue;
      const side = Math.abs(deltaX * dy - deltaY * dx);
      const score = forward + side * 1.7;
      if (score < bestScore) {
        bestScore = score;
        next = item;
      }
    }
    next?.focus({ preventScroll: true });
    next?.scrollIntoView({ block: "nearest", inline: "nearest" });
  };

  const syncMode = () => {
    document.documentElement.dataset.tvRemote = media.matches ? "true" : "false";
    prepare(document);
  };
  const observer = new MutationObserver(records => {
    if (!media.matches) return;
    for (const record of records) {
      record.addedNodes.forEach(node => {
        if (!(node instanceof HTMLElement)) return;
        if (node.matches(clickableCards)) prepareElement(node);
        prepare(node);
      });
    }
  });

  syncMode();
  media.addEventListener("change", syncMode);
  window.addEventListener("keydown", onKeyDown, true);
  observer.observe(document.body, { childList: true, subtree: true });
  return () => {
    media.removeEventListener("change", syncMode);
    window.removeEventListener("keydown", onKeyDown, true);
    observer.disconnect();
    delete document.documentElement.dataset.tvRemote;
  };
}

const handheldViewport = "(max-width: 768px), (max-height: 520px) and (hover: none) and (pointer: coarse)";
const nativeAndroid = isTauri() && /Android/i.test(navigator.userAgent);

function useHandheldLayout() {
  const [handheld, setHandheld] = useState(() => nativeAndroid || window.matchMedia(handheldViewport).matches);
  useEffect(() => {
    const viewport = window.matchMedia(handheldViewport);
    const update = () => setHandheld(nativeAndroid || viewport.matches);
    viewport.addEventListener("change", update);
    return () => viewport.removeEventListener("change", update);
  }, []);
  return handheld;
}

function useNearHomeSection(active: boolean) {
  const ref = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const section = ref.current;
    if (!active || ready || !section) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        observer.disconnect();
        setReady(true);
      }
    }, { root: section.closest(".surface-scroll-area"), rootMargin: "280px 0px" });
    observer.observe(section);
    return () => observer.disconnect();
  }, [active, ready]);
  return { ref, ready };
}

const MiniPlayerProgress: React.FC<{ duration: number; enabled: boolean }> = React.memo(({ duration, enabled }) => {
  const currentTime = usePlaybackTime(enabled);
  const progress = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  return (
    <div className="mini-player-progress-track">
      <div className="mini-player-progress-fill" style={{ width: `${progress}%` }} />
    </div>
  );
});

export default function App() {
  const prefs = usePlayerPreferences();
  const effectsSuspended = useResourceSaving(prefs.resourceSaving);
  const animationsEnabled = prefs.animations && !effectsSuspended;
  const { interfaceScale } = prefs;
  useEffect(() => {
    void syncWindowTaskbarIcon(prefs.appIcon);
  }, [prefs.appIcon]);
  const handheld = useHandheldLayout();
  const { theme, fontFamily } = useAppearance(prefs);
  const customCoverVer = useCustomCoverVersion();
  useEffect(() => {
    void initCustomCovers();
  }, []);
  const trackCoverFileInputRef = useRef<HTMLInputElement>(null);
  const trackCoverTargetRef = useRef<ContextMenuTrack | null>(null);
  const [propertiesTrack, setPropertiesTrack] = useState<ContextMenuTrack | null>(null);
  type ViewType = "home" | "browse" | "playlist" | "artist" | "album" | "library" | "search" | "profile" | "wave" | "chat" | "userProfile";
  const [currentView, setCurrentView] = useState<ViewType>("home");
  const [profileInitialTab, setProfileInitialTab] = useState<"overview" | "history">("overview");
  const [previousView, setPreviousView] = useState<ViewType>("home");
  const [viewedUser, setViewedUser] = useState<{
    identifier: string;
    seed?: { id: string; name: string; username?: string; avatar?: string; presence?: string };
  } | null>(null);
  const [chatInitialPeer, setChatInitialPeer] = useState<{
    id: string; name: string; username?: string; avatar?: string; presence: "online" | "idle" | "dnd" | "offline";
  } | null>(null);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [dockHubOpen, setDockHubOpen] = useState(false);
  const dockHubRef = useRef<HTMLDivElement>(null);
  const notificationsTriggerRef = useRef<HTMLButtonElement>(null);
  const mobileMoreTriggerRef = useRef<HTMLButtonElement>(null);
  const closeNotifications = useCallback(() => setNotificationsOpen(false), []);
  const [slideDirection, setSlideDirection] = useState<"right" | "left">("right");
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [hasOpenedSettings, setHasOpenedSettings] = useState(false);
  const [sideSettingsSection, setSideSettingsSection] = useState<"general" | "taste" | "appearance" | "playback" | "audio" | "lyrics" | "effects" | "navigation" | "presets">("general");
  const settingsTriggerRef = useRef<HTMLButtonElement | null>(null);
  const soundyWindowRef = useRef<HTMLDivElement>(null);
  useControlLayout(soundyWindowRef, prefs.layout, interfaceScale / 100);

  const resetWindowScroll = useCallback(() => {
    if (soundyWindowRef.current) {
      soundyWindowRef.current.scrollTop = 0;
      soundyWindowRef.current.scrollLeft = 0;
    }
    if (typeof window !== "undefined") {
      window.scrollTo(0, 0);
    }
  }, []);

  useEffect(() => {
    resetWindowScroll();
  }, [isSettingsOpen, resetWindowScroll]);

  useEffect(() => enableTvRemoteNavigation(), []);

  const VIEW_INDEX_MAP: Record<string, number> = {
    home: 0,
    browse: 1,
    wave: 1.5,
    search: 2,
    library: 3,
    artist: 3.5,
    playlist: 3.5,
    album: 4,
    profile: 5,
    chat: 6,
  };

  const openSettings = () => {
    resetWindowScroll();
    setNotificationsOpen(false);
    setHasOpenedSettings(true);
    setIsSettingsOpen(true);
  };

  const closeSettings = () => {
    setIsSettingsOpen(false);
    (handheld ? mobileMoreTriggerRef : settingsTriggerRef).current?.focus({ preventScroll: true });
  };

  const toggleSettings = () => isSettingsOpen ? closeSettings() : openSettings();

  // Context Menu State
  const [contextMenu, setContextMenu] = useState<{
    isOpen: boolean;
    x: number;
    y: number;
    artistAvatar?: string;
    playlistId?: string;
    track: ContextMenuTrack | null;
  }>({ isOpen: false, x: 0, y: 0, track: null });

  // Active Profile Avatar & Auth State
  const profileVersion = useSyncExternalStore(profileStore.subscribe, profileStore.getVersion);
  const activeProfileAvatar = useMemo(() => profileStore.getActiveProfile().avatar, [profileVersion]);
  const [isAuthOpen, setIsAuthOpen] = useState(() => !import.meta.env.DEV && !profileStore.isAuthenticated());
  const showProfilePicker = () => setIsAuthOpen(true);
  const [startupReady, setStartupReady] = useState(false);
  const homeActive = currentView === "home" && !isAuthOpen;
  const profileId = profileStore.getAccountId();
  useEffect(() => {
    if (!profileStore.isAuthenticated()) return;
    let active = true;
    let pending = false;
    const heartbeat = async () => {
      if (!active || pending || document.hidden || profileStore.getAccountId() !== profileId) return;
      pending = true;
      try { await profileStore.chatRequest("/api/chat/presence", {}); }
      catch { /* The next heartbeat will retry. */ }
      finally { pending = false; }
    };
    void heartbeat();
    const timer = window.setInterval(heartbeat, 25000);
    document.addEventListener("visibilitychange", heartbeat);
    return () => {
      active = false;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", heartbeat);
    };
  }, [profileId]);

  const currentViewRef = useRef(currentView);
  currentViewRef.current = currentView;

  useEffect(() => {
    if (!profileStore.isAuthenticated()) return;
    let active = true;
    let pending = false;
    let dmInitialized = false;
    let globalInitialized = false;
    let lastGlobalMsgId = "";
    let lastRoomKey = "";
    let lastRoomMsgId = "";
    const seen = new Map<string, { unread: number; sig: string }>();

    const notifyDesktop = (title: string, body: string) => {
      invoke("send_windows_notification", { title, body }).catch(() => {
        if (typeof Notification !== "undefined" && Notification.permission === "granted") {
          try { new Notification(title, { body }); } catch {}
        }
      });
    };

    const shouldNotify = () =>
      document.hidden || !document.hasFocus() || currentViewRef.current !== "chat";

    const formatPreview = (msg?: { text?: string; imageUrl?: string | null; track?: { title?: string; artist?: string } | null }) => {
      if (!msg) return "Новое сообщение";
      const text = msg.text?.trim();
      if (text) return text;
      if (msg.imageUrl) return "📷 Фото";
      if (msg.track?.title) return `🎵 ${msg.track.artist ? msg.track.artist + " — " : ""}${msg.track.title}`;
      return "Новое сообщение";
    };

    const unsubscribeRoom = roomService.subscribe(() => {
      if (!active) return;
      const room = roomService.getSnapshot().room;
      if (!room) {
        lastRoomKey = "";
        lastRoomMsgId = "";
        return;
      }
      const msgs = room.messages ?? [];
      const latest = msgs[msgs.length - 1];
      if (lastRoomKey !== room.id) {
        lastRoomKey = room.id;
        lastRoomMsgId = latest?.id ?? "";
        return;
      }
      if (!latest || latest.id === lastRoomMsgId) return;
      lastRoomMsgId = latest.id;
      if (latest.user?.id && latest.user.id !== profileId && shouldNotify()) {
        notifyDesktop(`Soundy · ${latest.user.name || "Комната"}`, formatPreview(latest));
      }
    });

    const pollMessages = async () => {
      if (!active || pending || profileStore.getAccountId() !== profileId) return;
      pending = true;
      try {
        const [dmRes, globalRes] = await Promise.all([
          profileStore.chatRequest<{
            conversations: Array<{
              peer: { id: string; name: string };
              unreadCount: number;
              lastMessage: { text?: string; imageUrl?: string | null; track?: { title?: string; artist?: string } | null };
            }>;
          }>("/api/chat/conversations").catch(() => null),
          profileStore.chatRequest<{
            messages: Array<{
              id: string;
              text?: string;
              imageUrl?: string | null;
              track?: { title?: string; artist?: string } | null;
              user?: { id?: string; name?: string };
              senderId?: string;
            }>;
          }>("/api/chat/global").catch(() => null),
        ]);

        if (!active) return;

        if (Array.isArray(dmRes?.conversations)) {
          for (const conv of dmRes.conversations) {
            const peerId = conv?.peer?.id;
            if (!peerId) continue;
            const preview = formatPreview(conv.lastMessage);
            const sig = `${conv.unreadCount}:${preview}`;
            const prev = seen.get(peerId);
            seen.set(peerId, { unread: conv.unreadCount, sig });

            if (!dmInitialized) continue;
            const isNewIncoming = prev
              ? (conv.unreadCount > prev.unread || (conv.unreadCount > 0 && sig !== prev.sig))
              : conv.unreadCount > 0;
            if (isNewIncoming && shouldNotify()) {
              notifyDesktop(`Soundy · ${conv.peer.name}`, preview);
            }
          }
          dmInitialized = true;
        }

        if (Array.isArray(globalRes?.messages)) {
          const latestGlobal = globalRes.messages[globalRes.messages.length - 1];
          if (!globalInitialized) {
            lastGlobalMsgId = latestGlobal?.id ?? "";
            globalInitialized = true;
          } else if (latestGlobal?.id && latestGlobal.id !== lastGlobalMsgId) {
            lastGlobalMsgId = latestGlobal.id;
            const senderId = latestGlobal.user?.id ?? latestGlobal.senderId;
            if (senderId && senderId !== profileId && shouldNotify()) {
              notifyDesktop(`Soundy · ${latestGlobal.user?.name || "Общий чат"}`, formatPreview(latestGlobal));
            }
          }
        }
      } catch { /* retry next tick */ }
      finally { pending = false; }
    };

    void pollMessages();
    const timer = window.setInterval(pollMessages, 8000);
    return () => {
      active = false;
      unsubscribeRoom();
      window.clearInterval(timer);
    };
  }, [profileId, isAuthOpen]);
  const homeMixPreviews = useMemo(() => readHomeMixPreviews(profileId), [profileId]);
  const [updatedMixPreviews, setUpdatedMixPreviews] = useState<{ profileId: string; previews: HomeMixPreviews }>();
  const similarSection = useNearHomeSection(homeActive);
  const chartsSection = useNearHomeSection(homeActive);

  useEffect(() => {
    if (isAuthOpen || startupReady) return;
    const start = () => startTransition(() => setStartupReady(true));
    if (typeof window.requestIdleCallback === "function") {
      const id = window.requestIdleCallback(start, { timeout: 1000 });
      return () => window.cancelIdleCallback(id);
    }
    const id = window.setTimeout(start, 150);
    return () => window.clearTimeout(id);
  }, [isAuthOpen, startupReady]);

  useEffect(() => {
    if (!isTauri()) return;
    const handleDeepUrl = async (rawUrl?: string | null) => {
      if (!rawUrl) return;
      const payload = parseShareUrl(rawUrl);
      if (!payload) return;
      if (payload.needsResolve && payload.id) {
        const resolved = await musicApi.getYandexTrack(payload.id).catch(() => null);
        if (resolved) {
          void audioPlayer.playTrack(resolved, [resolved], 0);
          return;
        }
      }
      const track: Track = {
        id: payload.id || `share_${payload.artist}_${payload.title}`,
        title: payload.title,
        artist: payload.artist,
        album: payload.album,
        cover: payload.cover || "/assets/placeholder.png",
        duration: payload.duration || "0:00",
        source: payload.source || "ym",
      };
      void audioPlayer.playTrack(track, [track], 0);
    };
    void invoke<string | null>("take_pending_deep_link").then((u) => void handleDeepUrl(u)).catch(() => {});
    const unlistenPromise = listen<string>("soundy-deep-link", (event) => void handleDeepUrl(event.payload));
    return () => {
      void unlistenPromise.then((fn) => fn()).catch(() => {});
    };
  }, []);

  const handleChangeTrackCover = (track: ContextMenuTrack) => {
    trackCoverTargetRef.current = track;
    trackCoverFileInputRef.current?.click();
  };

  const handleResetTrackCover = async (track: ContextMenuTrack) => {
    await saveTrackCover(track, null);
    showToast("Обложка трека сброшена");
  };

  const handleTrackCoverFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    const target = trackCoverTargetRef.current;
    if (!file || !target) return;
    await saveTrackCover(target, file);
    showToast("Обложка трека заменена!");
  };

  const handleTrackContextMenu = (e: React.MouseEvent, track: any) => {
    e.preventDefault();
    e.stopPropagation();
    const cleanArt = String(track.artist || "").trim().toLowerCase();
    const avatar = artistAvatars[cleanArt] || artistAvatars[track.artist] || "";
    const keyboardAnchor = e.type === "click" && e.detail === 0 ? e.currentTarget.getBoundingClientRect() : null;
    setContextMenu({
      isOpen: true,
      x: keyboardAnchor ? keyboardAnchor.left : e.clientX,
      y: keyboardAnchor ? keyboardAnchor.bottom : e.clientY,
      artistAvatar: avatar,
      track: {
        id: track.id,
        num: track.num,
        title: track.title,
        artist: track.artist,
        album: track.album,
        duration: track.duration,
        durationSec: track.durationSec,
        cover: track.cover || track.coverUrl || track.img || "",
        source: track.source,
        audioUrl: track.audioUrl || track.url,
        catalogUrl: track.catalogUrl,
        liked: profileStore.isLiked(track)
      }
    });
  };

  const handlePlayNext = (track: ContextMenuTrack) => {
    setPlaylistTracks(prev => {
      const idx = prev.findIndex(t => t.id === currentTrack.id);
      if (idx !== -1) {
        const copy = [...prev];
        copy.splice(idx + 1, 0, track as any);
        return copy;
      }
      return [track as any, ...prev];
    });
  };

  const handleAddToQueue = (track: ContextMenuTrack) => {
    setPlaylistTracks(prev => [...prev, track as any]);
  };

  const handlePinToProfile = (track: ContextMenuTrack) => {
    if (profileStore.getAccountId() !== profileId) return;
    profileStore.setPinnedTrack({
      id: track.id,
      title: track.title,
      artist: track.artist,
      album: track.album,
      duration: track.duration,
      cover: track.cover,
      source: track.source,
      audioUrl: track.audioUrl
    });
  };

  const handleShareTrack = (track: ContextMenuTrack) => {
    const profile = profileStore.getActiveProfile();
    const url = buildShareUrl(track, { name: profile.name, avatar: profile.avatar });
    if (navigator.clipboard) {
      void navigator.clipboard.writeText(url);
    }
  };

  const handleDownloadTrack = async (track: ContextMenuTrack) => {
    const url = trackCatalogProvider(track) ? "" : await audioPlayer.resolvePlayableStream(track);
    if (!url) {
      showToast("Аудио для скачивания недоступно", { error: true });
      return;
    }
    const downloadUrl = url.startsWith("https://soundy.space/api/stream/") ? `${url}&download=1` : url;
    if (isTauri() && /^https?:\/\//.test(downloadUrl)) {
      void openUrl(downloadUrl).catch(() => showToast("Не удалось открыть ссылку", { error: true }));
    } else {
      window.open(downloadUrl, "_blank", "noopener");
    }
  };

  // Window state
  const [isMaximized, setIsMaximized] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Dynamic Island States
  const [isDotAnimating, setIsDotAnimating] = useState(false);

  const triggerDotAnimation = () => {
    setIsDotAnimating(true);
    setTimeout(() => {
      setIsDotAnimating(false);
    }, 130);
  };

  // Playback state (synced with HTML5 Audio engine)
  const [isPlaying, setIsPlaying] = useState(false);
  const [duration, setDuration] = useState(127);
  const [isLyricsOpen, setIsLyricsOpen] = useState(false);

  // Subpage states
  const [activeMood, setActiveMood] = useState("нишевое");
  const [libraryTab, setLibraryTab] = useState<"all" | "playlists" | "favorites" | "downloaded" | "artists">("all");
  const [libraryFilter, setLibraryFilter] = useState("");
  const [librarySearchOpen, setLibrarySearchOpen] = useState(false);
  const [sortLibrary, setSortLibrary] = useState(false);

  // Search & Spotlight
  const [searchQuery, setSearchQuery] = useState("");
  const [initialSearchQuery, setInitialSearchQuery] = useState("");
  const [isSpotlightOpen, setIsSpotlightOpen] = useState(false);

  // Home releases & modern
  const [modernTracks, setModernTracks] = useState<Track[]>([]);
  const [releasesTracks, setReleasesTracks] = useState<Track[]>([]);
  const [similarHomeItems, setSimilarHomeItems] = useState<HomeSimilarItem[]>(INITIAL_SIMILAR_ITEMS);

  // Fullscreen player & synced lyrics
  const [isFullscreenPlayerOpen, setIsFullscreenPlayerOpen] = useState(false);
  const [isFullscreenPlayerClosing, setIsFullscreenPlayerClosing] = useState(false);
  const [isAfkOpen, setIsAfkOpen] = useState(false);
  const [isFiveArtistPickerOpen, setIsFiveArtistPickerOpen] = useState(false);
  const mobilePlayerOpen = handheld && isFullscreenPlayerOpen;
  const requestFullscreenClose = useCallback(() => setIsFullscreenPlayerClosing(true), []);
  const closeFullscreenPlayer = useCallback(() => {
    setIsFullscreenPlayerOpen(false);
    setIsFullscreenPlayerClosing(false);
  }, []);
  const [lyrics, setLyrics] = useState<{ key: string; synced: string; plain: string } | null>(null);

  // Playback modes
  const [isRepeat, setIsRepeat] = useState(false);
  const [isShuffle, setIsShuffle] = useState(false);

  // Current Playing Track (Starts with real first track from user library)
  const [currentTrack, setCurrentTrack] = useState<Track>({
    title: "", artist: "", cover: "", source: "", duration: "0:00",
  });
  const isLiked = profileStore.isLiked(currentTrack);
  const toggleLike = (track: TrackItem = currentTrack) => {
    if (track.title && profileStore.getAccountId() === profileId) profileStore.toggleLike(track);
  };
  const similarSeedArtist = useMemo(
    () => (currentTrack.artist || "").split(/,|&|\bfeat\.?|\bft\.?/i)[0].trim() || prefs.selectedTasteArtists?.[0]?.name || "",
    [currentTrack.artist, prefs.selectedTasteArtists]
  );

  useEffect(() => {
    const openHandler = () => setIsFiveArtistPickerOpen(true);
    window.addEventListener("soundy-open-five-artist-picker", openHandler);
    return () => window.removeEventListener("soundy-open-five-artist-picker", openHandler);
  }, []);

  useEffect(() => {
    const chosen = prefs.selectedTasteArtists || [];
    if (chosen.length === 0) return;
    let cancelled = false;
    void musicApi.getPersonalizedReleases(chosen.map(a => a.name), 16).then(tracks => {
      if (cancelled || !tracks.length) return;
      startTransition(() => setReleasesTracks(tracks.map((t, idx) => ({
        id: t.id,
        num: idx + 1,
        title: t.title,
        artist: t.artist,
        artists: t.artists,
        album: t.album || "",
        duration: typeof t.duration === "string" ? t.duration : "2:30",
        cover: t.cover || t.coverUrl || "/assets/placeholder.png",
        source: t.source || "ym",
        audioUrl: t.audioUrl || t.url || "",
      }))));
    }).catch(() => {});
    return () => { cancelled = true; };
  }, [prefs.selectedTasteArtists]);

  const savedArtists = profileStore.getSetting<SavedArtist[]>("saved-artists", []);
  const setSavedArtists = (update: (items: SavedArtist[]) => SavedArtist[]) => {
    if (profileStore.getAccountId() === profileId) {
      profileStore.setSetting("saved-artists", update(profileStore.getSetting<SavedArtist[]>("saved-artists", [])));
    }
  };

  const [isArtistLoading, setIsArtistLoading] = useState(false);
  const [artistUnavailable, setArtistUnavailable] = useState(false);
  const artistRequest = useRef(0);
  const artistOrigin = useRef<{ name: string; source?: string; context?: string | TrackItem } | null>(null);
  const [selectedArtist, setSelectedArtist] = useState<ArtistProfile>({
    name: "", tags: [], avatar: "", isFavorite: false, source: "ym",
  });
  const [artistPage, setArtistPage] = useState<ArtistPageData | null>(null);

  const [selectedAlbum, setSelectedAlbum] = useState<{
    release: ArtistRelease;
    tracks: Track[];
    loading: boolean;
  } | null>(null);
  const albumRequest = useRef(0);
  const albumBackScroll = useRef(0);
  const restoreArtistScroll = useRef(false);
  useLayoutEffect(() => {
    setCurrentView(view => view === "album" ? "artist" : view);
    ++albumRequest.current;
    setSelectedAlbum(null);
  }, [profileId]);


  const [selectedPlaylist, setSelectedPlaylist] = useState<Playlist>({
    id: "", title: "", author: "", trackCount: 0, duration: "", description: "", cover: "",
  });
  const playlists = useMemo(() => profileStore.getPlaylists(), [profileVersion]);
  const setPlaylists = (update: (items: Playlist[]) => Playlist[]) => {
    if (profileStore.getAccountId() === profileId) profileStore.updatePlaylists(update);
  };
  const [playlistTracks, setPlaylistTracks] = useState<Track[]>([]);
  const [carouselCovers, setCarouselCovers] = useState<Track[]>(INITIAL_REAL_TRACKS.slice(0, 10));
  const [activeCoverIndex, setActiveCoverIndex] = useState(0);

  // Real-time playback queue and history for dynamic 3D CoverFlow
  const [playerQueue, setPlayerQueue] = useState<TrackItem[]>([]);
  const [playerIndex, setPlayerIndex] = useState(-1);
  const queueDialog = useRef<HTMLDialogElement>(null);
  const [queueOpen, setQueueOpen] = useState(false);
  const openQueue = () => {
    queueDialog.current?.showModal();
    setQueueOpen(true);
  };
  const upcoming = useMemo(() => playerQueue.slice(playerIndex + 1), [playerQueue, playerIndex]);
  const [playbackHistory, setPlaybackHistory] = useState<Track[]>([]);

  const recentlyPlayed = useMemo(() => profileStore.getHistory(), [profileVersion]);
  const likedTracks = useMemo(() => profileStore.getLikes(), [profileVersion]);

  // Unique recently played tracks (strictly deduplicated by title)
  const uniqueRecentlyPlayed = useMemo(() => {
    const cleanKey = (str: string) => (str || "").toLowerCase().replace(/[\s\-_.,/\\()\[\]><]/g, "").trim();
    const result: Track[] = [];
    const seen = new Set<string>();
    for (const t of recentlyPlayed) {
      if (!t || !t.title) continue;
      const key = cleanKey(t.title);
      if (key && !seen.has(key)) {
        seen.add(key);
        result.push(t);
      }
    }
    return result;
  }, [recentlyPlayed]);

  const homeRecent20 = useMemo(() => uniqueRecentlyPlayed.slice(0, 20), [uniqueRecentlyPlayed]);
  const recentGridRef = useRef<HTMLDivElement>(null);
  const recentRowRectsRef = useRef<Map<string, DOMRect>>(new Map());

  useLayoutEffect(() => {
    const grid = recentGridRef.current;
    if (!homeActive || !animationsEnabled || !grid) {
      recentRowRectsRef.current.clear();
      return;
    }
    const prevRects = recentRowRectsRef.current;
    const rows = Array.from(grid.querySelectorAll<HTMLElement>(".home-recent-row[data-recent-key]"));
    const nextRects = new Map<string, DOMRect>();
    const toAnimate: Array<{ el: HTMLElement; dx: number; dy: number; isNew: boolean }> = [];

    for (const el of rows) {
      const key = el.dataset.recentKey;
      if (!key) continue;
      const rect = el.getBoundingClientRect();
      nextRects.set(key, rect);
      if (prevRects.size > 0) {
        const prev = prevRects.get(key);
        if (prev) {
          const dx = prev.left - rect.left;
          const dy = prev.top - rect.top;
          if (Math.abs(dx) > 0.5 || Math.abs(dy) > 0.5) {
            toAnimate.push({ el, dx, dy, isNew: false });
          }
        } else {
          toAnimate.push({ el, dx: 0, dy: -14, isNew: true });
        }
      }
    }
    recentRowRectsRef.current = nextRects;
    if (toAnimate.length === 0) return;

    for (const { el, dx, dy, isNew } of toAnimate) {
      el.style.transition = "none";
      el.style.transform = `translate3d(${dx}px, ${dy}px, 0)${isNew ? " scale(0.96)" : ""}`;
      if (isNew) el.style.opacity = "0";
    }

    const rafId = window.requestAnimationFrame(() => {
      for (const { el, isNew } of toAnimate) {
        el.style.transition = isNew
          ? "transform 0.42s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.32s ease, background 0.15s ease"
          : "transform 0.42s cubic-bezier(0.22, 1, 0.36, 1), background 0.15s ease";
        el.style.transform = "";
        if (isNew) el.style.opacity = "";
      }
    });

    const timer = window.setTimeout(() => {
      for (const { el } of toAnimate) {
        el.style.transition = "";
        el.style.transform = "";
        el.style.opacity = "";
      }
    }, 450);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(timer);
    };
  }, [homeRecent20, homeActive, animationsEnabled]);

  // Artist Avatar Cache (artist name -> verified official Yandex Music photo)
  const [artistAvatars, setArtistAvatars] = useState<Record<string, string>>({
    "whitek3d": "https://avatars.yandex.net/get-music-content/18132539/4e32d5c9.p.23016932/1000x1000",
    "fengurumi": "https://avatars.yandex.net/get-music-content/5966316/f8f179ef.a.23364746-1/1000x1000",
    "LAZZY2WICE": "https://avatars.yandex.net/get-music-content/14350511/93daec96.p.7127562/1000x1000",
    "lazzy2wice": "https://avatars.yandex.net/get-music-content/14350511/93daec96.p.7127562/1000x1000",
    "СИМОЧКА": "https://avatars.yandex.net/get-music-content/20855185/f1ce0a67.p.12266975/1000x1000",
    "симочка": "https://avatars.yandex.net/get-music-content/20855185/f1ce0a67.p.12266975/1000x1000",
    "dead larry": "https://avatars.yandex.net/get-music-content/19035207/dad9fcdc.p.22837899/1000x1000",
    "Dead Larry": "https://avatars.yandex.net/get-music-content/19035207/dad9fcdc.p.22837899/1000x1000",
    "Пикник": "https://avatars.yandex.net/get-music-content/10960834/df3bde47.p.218073/1000x1000",
    "пикник": "https://avatars.yandex.net/get-music-content/10960834/df3bde47.p.218073/1000x1000",
    "ati_hell": "https://avatars.yandex.net/get-music-content/16406615/ba211d14.a.221239-5/200x200",
    "семьсот семь": "https://avatars.yandex.net/get-music-content/17722696/e6d7f04e.p.7693858/200x200",
    "Автостопом по фазе сна": "https://avatars.yandex.net/get-music-content/10641165/03f822b0.p.7585353/200x200",
    "XtRemE": "https://avatars.yandex.net/get-music-content/176019/50515177.a.6646039-1/200x200",
    "NEKOCIDE *": "https://avatars.yandex.net/get-music-content/20031403/15c4be41.p.6755804/200x200",
    "NEKOCIDE": "https://avatars.yandex.net/get-music-content/20031403/15c4be41.p.6755804/200x200",
  });


  // Featured Artists for Soundy Home
  const soundyFeaturedArtists = useMemo(() => [
    { name: "СИМОЧКА", avatar: "https://cdn-images.dzcdn.net/images/artist/805f13619fb4c47268779d830ddd4408/1000x1000-000000-80-0-0.jpg", subscribers: "42,8 тыс. подписчиков" },
    { name: "LAZZY2WICE", avatar: "https://cdn-images.dzcdn.net/images/artist/a91003b927a21694383c9bfd45203e1f/1000x1000-000000-80-0-0.jpg", subscribers: "18,4 тыс. подписчиков" },
    { name: "Dead Larry", avatar: "https://cdn-images.dzcdn.net/images/artist/9e5c981d0c1344d8fb8f8260d88c2c06/1000x1000-000000-80-0-0.jpg", subscribers: "24,1 тыс. подписчиков" },
    { name: "dekma", avatar: "https://cdn-images.dzcdn.net/images/artist/8a16400586b29f8d05b66607dc5b223e/1000x1000-000000-80-0-0.jpg", subscribers: "56,9 тыс. подписчиков" },
    { name: "kurokov", avatar: "https://cdn-images.dzcdn.net/images/artist/cd5d046fed6eb0a761ff1f4d5cf13068/1000x1000-000000-80-0-0.jpg", subscribers: "12,6 тыс. подписчиков" },
    { name: "mapt0v", avatar: "https://cdn-images.dzcdn.net/images/artist/b7273ae2b27b179300399b1112885506/1000x1000-000000-80-0-0.jpg", subscribers: "31,2 тыс. подписчиков" },
    { name: "Big Baby Tape", avatar: "https://cdn-images.dzcdn.net/images/artist/4d6e77d48beb90bbbfdd46e1a5f52199/1000x1000-000000-80-0-0.jpg", subscribers: "119,6 тыс. подписчиков" },
    { name: "CUPSIZE", avatar: "https://cdn-images.dzcdn.net/images/artist/26e65a61eae4f63639e58ea3f25ea082/1000x1000-000000-80-0-0.jpg", subscribers: "44,1 тыс. подписчиков" },
    { name: "АДЛИН", avatar: "https://cdn-images.dzcdn.net/images/artist/783e7518710e6647209c73540400d4f9/1000x1000-000000-80-0-0.jpg", subscribers: "84,0 тыс. подписчиков" }
  ], []);

  // Spotlight featured release / track
  const spotlightItem = useMemo(() => {
    if (releasesTracks && releasesTracks.length > 0) return releasesTracks[0];
    return {
      id: "dz:stiralka",
      title: "стиралка",
      artist: "dead larry, I HATE MUSIC",
      cover: "https://cdn-images.dzcdn.net/images/cover/ebd98ef7a74dcb83320f2f49e895c629/1000x1000-000000-80-0-0.jpg",
      source: "sc",
      duration: "2:04"
    };
  }, [releasesTracks]);

  // Presaves state & logic
  const presavedIds = profileStore.getSetting<string[]>("presaved-releases", []);
  const [presaveReleases, setPresaveReleases] = useState<PresaveItem[]>([]);

  const togglePresave = (id: string, e?: React.MouseEvent) => {
    e?.stopPropagation();
    profileStore.setSetting("presaved-releases", presavedIds.includes(id)
      ? presavedIds.filter(item => item !== id) : [...presavedIds, id]);
  };

  const formatPresaveDate = (dateStr?: string): string => {
    if (!dateStr) return "Скоро";
    try {
      const parts = dateStr.split("-");
      if (parts.length >= 3) {
        const monthsRu = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"];
        const day = parseInt(parts[2], 10);
        const month = parseInt(parts[1], 10) - 1;
        return `${day} ${monthsRu[month] || ""}`;
      }
    } catch {}
    return "Скоро";
  };

  // Extract top artists the user frequently listens to
  const topFrequentArtists = useMemo(() => {
    const counts = new Map<string, { name: string; weight: number }>();
    const count = (value: string, weight: number) => {
      const name = value.trim();
      if (!name) return;
      const key = name.toLocaleLowerCase();
      counts.set(key, { name, weight: (counts.get(key)?.weight ?? 0) + weight });
    };
    for (const track of recentlyPlayed) {
      const names = track.artists?.length ? track.artists : track.artist.split(/,\s+/);
      for (const name of names) count(name, 1);
    }
    for (const artist of savedArtists) count(artist.name, 3);
    for (const artist of prefs.selectedTasteArtists) count(artist.name, 2);
    return [...counts.values()].sort((a, b) => b.weight - a.weight).slice(0, 5).map(artist => artist.name);
  }, [recentlyPlayed, savedArtists, prefs.selectedTasteArtists]);

  const presaveArtistKey = topFrequentArtists.join("\u001f");
  useEffect(() => {
    if (!startupReady || isAuthOpen || currentView !== "browse") return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const items = await musicApi.getArtistPresaves(presaveArtistKey.split("\u001f"));
        if (!cancelled) startTransition(() => setPresaveReleases(items));
      } catch {
        if (!cancelled) setPresaveReleases([]);
      }
    }, 350);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [startupReady, isAuthOpen, currentView, profileId, presaveArtistKey]);



  
  // Local & Downloaded Audio Tracks
  const [localTracks, setLocalTracks] = useState<Track[]>(() => {
    try {
      const saved = localStorage.getItem(accountStorageKey("soundy_local_tracks", profileId));
      if (saved) return JSON.parse(saved);
    } catch {}
    return [];
  });

  useEffect(() => {
    const missing = localTracks.filter(t => (!t.cover || t.cover.includes("placeholder.png")) && t.title && t.artist).slice(0, 12);
    if (missing.length === 0) return;
    let cancelled = false;
    void (async () => {
      const resolved = new Map<string, string>();
      for (const track of missing) {
        if (cancelled) return;
        const cover = await resolveTrackCoverOnline(track.artist, track.title);
        if (cover) resolved.set(track.id, cover);
      }
      if (cancelled || resolved.size === 0) return;
      setLocalTracks(prev => {
        const next = prev.map(t => resolved.has(t.id) ? { ...t, cover: resolved.get(t.id)! } : t);
        try {
          localStorage.setItem(accountStorageKey("soundy_local_tracks", profileId), JSON.stringify(next.map(t => ({ ...t, audioUrl: "" }))));
        } catch {}
        return next;
      });
    })();
    return () => { cancelled = true; };
  }, [localTracks.length, profileId]);

  // Library Action Refs & Modals
  const trackFileInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);
  const coverFileInputRef = useRef<HTMLInputElement>(null);

  const [isCreatePlaylistOpen, setIsCreatePlaylistOpen] = useState(false);
  const [playlistEdit, setPlaylistEdit] = useState<{ id: string; profileId: string; action: "rename" | "delete"; title: string } | null>(null);
  const [playlistAddition, setPlaylistAddition] = useState<{ track: Track; profileId: string } | null>(null);
  const [newPlTitle, setNewPlTitle] = useState("");
  const [newPlDesc, setNewPlDesc] = useState("");
  const [newPlCover, setNewPlCover] = useState("https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=600&q=80");

  const [isImportLinkOpen, setIsImportLinkOpen] = useState(false);
  const [importUrl, setImportUrl] = useState("");
  const [importTargetPlaylistId, setImportTargetPlaylistId] = useState("new");
  const [isImporting, setIsImporting] = useState(false);

  const [toast, setToast] = useState<{ message: string; error?: boolean; yandexLink?: string } | null>(null);
  const toastTimerRef = useRef<any>(null);
  const [notificationHistory, setNotificationHistory] = useState<(NotificationEntry & { profileId: string })[]>([]);
  const [lastReadNotification, setLastReadNotification] = useState<Record<string, number>>({});
  const notificationId = useRef(0);
  const notificationEntries = notificationHistory.filter(entry => entry.profileId === profileId);
  const latestNotificationId = notificationEntries[0]?.id ?? 0;
  const hasUnreadNotifications = !notificationsOpen && latestNotificationId > (lastReadNotification[profileId] ?? 0);

  useEffect(() => {
    if (!notificationsOpen || !latestNotificationId) return;
    setLastReadNotification(previous => ({ ...previous, [profileId]: latestNotificationId }));
  }, [notificationsOpen, profileId, latestNotificationId]);

  const showToast = (message: string, options?: { error?: boolean; yandexLink?: string }) => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToast({ message, ...options });
    const entry = {
      id: ++notificationId.current,
      profileId,
      message,
      error: options?.error,
      createdAt: Date.now(),
    };
    setNotificationHistory(previous => [entry, ...previous].slice(0, 50));
    toastTimerRef.current = setTimeout(() => setToast(null), options?.yandexLink ? 8000 : 3200);
  };

  const [isWaveLoading, setIsWaveLoading] = useState(false);
  const waveReserve = useRef<{ key: string; expires: number; pending: Promise<TrackItem[]> } | null>(null);
  const coverflowStageRef = useRef<HTMLDivElement>(null);
  const [coverflowEntered, setCoverflowEntered] = useState(false);

  // Non-passive wheel and touch listener: one deliberate track change per scroll gesture
  useEffect(() => {
    const el = coverflowStageRef.current;
    if (!el || handheld) return;

    let wheelDelta = 0;
    let lastWheelEvent = -Infinity;
    let wheelHandled = false;

    const step = (direction: 1 | -1) => {
      if (direction === 1) {
        audioPlayer.next();
      } else {
        audioPlayer.prev(true);
      }
    };

    const onCoverFlowWheel = (e: WheelEvent) => {
      if (e.ctrlKey) return;
      e.preventDefault();
      e.stopPropagation();

      const now = performance.now();
      if (wheelHandled && now - lastWheelEvent < 180) {
        lastWheelEvent = now;
        return;
      }
      if (now - lastWheelEvent >= 120) {
        wheelDelta = 0;
        wheelHandled = false;
      }
      lastWheelEvent = now;
      if (wheelHandled) return;

      // Accumulate small trackpad deltas, then switch as soon as the gesture is clear.
      const rawDelta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
      const multiplier = e.deltaMode === WheelEvent.DOM_DELTA_LINE
        ? 16
        : e.deltaMode === WheelEvent.DOM_DELTA_PAGE
          ? el.clientHeight
          : 1;
      wheelDelta += rawDelta * multiplier;

      if (Math.abs(wheelDelta) < 24) return;
      wheelHandled = true;
      step(wheelDelta > 0 ? 1 : -1);
    };

    let start: Touch | undefined;
    const onTouchStart = (event: TouchEvent) => {
      start = event.touches.length === 1 ? event.touches[0] : undefined;
    };
    const onTouchEnd = (event: TouchEvent) => {
      const touch = event.changedTouches[0];
      if (!start || !touch || touch.identifier !== start.identifier) return;
      const dx = touch.clientX - start.clientX;
      const dy = touch.clientY - start.clientY;
      start = undefined;
      if (Math.abs(dx) > 36 && Math.abs(dx) > Math.abs(dy) * 1.2) step(dx < 0 ? 1 : -1);
    };

    el.addEventListener("wheel", onCoverFlowWheel, { passive: false });
    el.addEventListener("touchstart", onTouchStart, { passive: true });
    el.addEventListener("touchend", onTouchEnd, { passive: true });
    return () => {
      el.removeEventListener("wheel", onCoverFlowWheel);
      el.removeEventListener("touchstart", onTouchStart);
      el.removeEventListener("touchend", onTouchEnd);
    };
  }, [homeActive, handheld]);

  // Main scroll container ref for liquid vertical scrolling
  const mainScrollRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (currentView === "album") {
      mainScrollRef.current?.scrollTo({ top: 0, behavior: "instant" });
    } else if (currentView === "artist" && restoreArtistScroll.current) {
      restoreArtistScroll.current = false;
      mainScrollRef.current?.scrollTo({ top: albumBackScroll.current, behavior: "instant" });
    }
  }, [currentView]);

  useEffect(() => {
    if (!homeActive || !similarSection.ready || isFullscreenPlayerOpen) return;
    if (!similarSeedArtist) return;

    let cancelled = false;
    const seedKey = similarSeedArtist.toLowerCase();
    const seedTitle = currentTrack.title || "";
    const cacheKey = JSON.stringify([seedKey, seedTitle, currentTrack.source]);

    const cached = similarHomeMemoryCache.get(cacheKey);
    if (cached) {
      startTransition(() => setSimilarHomeItems(cached));
      return;
    }

    let lastFmArtists: string[] = [];
    let lastFmTracks: Awaited<ReturnType<typeof musicApi.getLastFmSimilarTracks>> = [];
    let relatedArtists: RelatedArtist[] = [];
    let ymSimilarTracks: TrackItem[] = [];
    const artistAvatars = new Map<string, string>();
    let combined: HomeSimilarItem[] = [];

    function collectItems() {
      const artistNameSet = new Set<string>();
      const artists: HomeSimilarItem[] = [];

      relatedArtists.forEach(rel => {
        if (rel.name && rel.name.toLowerCase() !== seedKey && !artistNameSet.has(rel.name.toLowerCase())) {
          artistNameSet.add(rel.name.toLowerCase());
          artists.push({
            type: "artist",
            id: `similar-artist-${rel.name.toLowerCase()}`,
            title: rel.name,
            followers: rel.fans ? `${rel.fans.toLocaleString("ru-RU")} подписчиков` : "Похожий артист",
            cover: normalizeCoverUrl(rel.avatar) || normalizeCoverUrl(rel.img) || "",
          });
        }
      });

      lastFmArtists.forEach(name => {
        if (name && name.toLowerCase() !== seedKey && !artistNameSet.has(name.toLowerCase()) && artists.length < 8) {
          artistNameSet.add(name.toLowerCase());
          const known = soundyFeaturedArtists.find(a => a.name.toLowerCase() === name.toLowerCase())
            || WHITEK3D_SIMILAR.find(a => a.name.toLowerCase() === name.toLowerCase());
          artists.push({
            type: "artist",
            id: `similar-artist-${name.toLowerCase()}`,
            title: name,
            followers: known && "subscribers" in known ? known.subscribers : "Похожий артист",
            cover: known?.avatar || (known && "img" in known ? known.img : undefined) || "/assets/placeholder.png",
          });
        }
      });

      const trackNameSet = new Set<string>();
      const tracks: HomeSimilarItem[] = [];

      (ymSimilarTracks || []).forEach((tr, i) => {
        const key = `${tr.artist} - ${tr.title}`.toLowerCase();
        if (tr.title && key !== `${currentTrack.artist} - ${currentTrack.title}`.toLowerCase() && !trackNameSet.has(key)) {
          trackNameSet.add(key);
          tracks.push({
            type: "track",
            id: tr.id || `ym-sim-${i}`,
            title: tr.title,
            artist: tr.artist,
            cover: tr.cover || tr.coverUrl || "/assets/placeholder.png",
            source: tr.source || currentTrack.source || "ym",
            duration: typeof tr.duration === "string" ? tr.duration : undefined,
            audioUrl: tr.audioUrl || tr.url,
          });
        }
      });

      (lastFmTracks || []).forEach((tr, i) => {
        const key = `${tr.artist} - ${tr.title}`.toLowerCase();
        if (tr.title && !trackNameSet.has(key) && tracks.length < 12) {
          trackNameSet.add(key);
          tracks.push({
            type: "track",
            id: `lfm-sim-${i}`,
            title: tr.title,
            artist: tr.artist,
            cover: tr.cover || "/assets/placeholder.png",
            source: "ym",
            duration: "2:30",
          });
        }
      });

      return [...artists.map(item => ({
        ...item,
        cover: normalizeCoverUrl(item.cover) || artistAvatars.get(item.id) || "",
      })), ...tracks];
    }

    function publish() {
      if (cancelled) return;
      combined = collectItems();
      if (!combined.length) return;
      preloadCovers(combined.slice(0, 6).map(item => item.cover));
      const items = combined;
      startTransition(() => setSimilarHomeItems(items));
    }

    const artistRequests = Promise.allSettled([
      musicApi.getRelatedArtists(similarSeedArtist, currentTrack.source || "ym").then(items => {
        relatedArtists = items;
        publish();
      }),
      musicApi.getLastFmSimilarArtists(similarSeedArtist, 8).then(items => {
        lastFmArtists = items;
        publish();
      }),
    ]).then(async () => {
      if (cancelled) return;
      const missing = combined.filter(item => item.type === "artist" && !item.cover).slice(0, 6);
      for (let index = 0; index < missing.length && !cancelled; index += 2) {
        await Promise.allSettled(missing.slice(index, index + 2).map(async item => {
          const matches = await musicApi.searchArtistsForPicker(item.title, 8);
          if (cancelled) return;
          const match = matches.find(candidate =>
            candidate.name.toLowerCase() === item.title.toLowerCase() && normalizeCoverUrl(candidate.avatar)
          );
          if (match) {
            artistAvatars.set(item.id, match.avatar);
            publish();
          }
        }));
      }
    });

    void Promise.allSettled([
      artistRequests,
      musicApi.getLastFmSimilarTracks(similarSeedArtist, seedTitle, 8).then(items => {
        lastFmTracks = items;
        publish();
      }),
      musicApi.getArtistSimilarTracks(similarSeedArtist, 12).then(items => {
        ymSimilarTracks = items;
        publish();
      }),
    ]).then(() => {
      if (!cancelled && combined.length) {
        similarHomeMemoryCache.set(cacheKey, combined);
        if (similarHomeMemoryCache.size > 24) {
          similarHomeMemoryCache.delete(similarHomeMemoryCache.keys().next().value);
        }
      }
    });

    return () => {
      cancelled = true;
    };
  }, [homeActive, similarSection.ready, isFullscreenPlayerOpen, similarSeedArtist, currentTrack.title, currentTrack.source]);

  const visibleSimilarItems = useMemo(() => similarHomeItems.filter(item =>
    item.type === "artist" || item.title.toLowerCase() !== currentTrack.title.toLowerCase()
  ), [similarHomeItems, currentTrack.title]);
  const similarHomeTrackQueue = useMemo<Track[]>(() => visibleSimilarItems
    .filter((item) => item.type === "track")
    .map((item) => ({
      id: item.id,
      title: item.title,
      artist: item.artist || "",
      duration: item.duration || "2:30",
      cover: item.cover,
      source: item.source || currentTrack.source || "ym",
      audioUrl: item.audioUrl,
    })), [visibleSimilarItems, currentTrack.source]);

  // Connect to Real Audio Engine & Discord Rich Presence
  useEffect(() => {
    let lastTrackKey = "";
    let lastRecordedTrack = "";
    let listenedSeconds = 0;
    let lastPosition = 0;
    let positionTrack: TrackItem | null = null;
    let lastPlayingState: boolean | null = null;
    let lastQueueRef: any = null;
    let lastHistory: TrackItem[] | undefined;
    let lastError: ReturnType<typeof audioPlayer.getState>["error"] = null;

    const unsubscribe = audioPlayer.subscribe((state) => {
      if (profileStore.getAccountId() !== profileId) return;
      const t = state.currentTrack;
      if (state.error && state.error !== lastError) {
        showToast(state.error.message, { error: true, yandexLink: t ? getYandexTrackLink(t) : undefined });
      }
      lastError = state.error;
      setIsPlaying(state.isPlaying);
      if (state.duration > 0) {
        setDuration(state.duration);
      }

      // Only update queue & index if reference changed or index shifted
      if (state.queue) {
        if (state.queue !== lastQueueRef) {
          lastQueueRef = state.queue;
          setPlayerQueue(state.queue);
        }
        setPlayerIndex((prevIdx) => (prevIdx !== state.currentIndex ? state.currentIndex : prevIdx));
      }

      if (state.history !== lastHistory) {
        lastHistory = state.history;
        setPlaybackHistory(state.history.map((t, idx) => ({
          id: t.id || `hist-${idx}`,
          num: t.num || idx + 1,
          title: t.title,
          artist: t.artist,
          artists: t.artists,
          album: t.album,
          duration: typeof t.duration === "string" ? t.duration : formatTime(t.durationSec || 0),
          durationSec: t.durationSec,
          cover: t.cover || t.coverUrl || "/assets/placeholder.png",
          source: t.source || "sc",
          audioUrl: t.audioUrl || t.url,
          liked: t.liked || false,
        })));
      }

      // Track updates, recentlyPlayed, and disk persistence ONLY on track change
      if (t) {
        const trackKey = JSON.stringify([t.source, t.id, t.title, t.artist]);
        const trackChanged = trackKey !== lastTrackKey;
        const recordPlayback = state.isPlaying && trackKey !== lastRecordedTrack;
        if (trackChanged || recordPlayback) {
          const mappedTrack: Track = {
            id: t.id,
            title: t.title,
            artist: t.artist,
            artists: t.artists,
            album: t.album,
            duration: typeof t.duration === "string" ? t.duration : formatTime(t.durationSec || 0),
            durationSec: t.durationSec,
            cover: t.cover || t.coverUrl || "/assets/placeholder.png",
            source: t.source || "sc",
            audioUrl: t.audioUrl || t.url,
            liked: t.liked || false,
          };
          if (trackChanged) {
            lastTrackKey = trackKey;
            setCurrentTrack(mappedTrack);
          }
          if (recordPlayback) {
            lastRecordedTrack = trackKey;
            profileStore.recordPlay(mappedTrack);
          }
        }

        // Update Discord RPC if track changed or play/pause state toggled
        if (trackChanged || state.isPlaying !== lastPlayingState) {
          lastPlayingState = state.isPlaying;

          const dur = state.duration > 0
            ? Math.round(state.duration)
            : (typeof t.durationSec === "number" ? t.durationSec : undefined);

          discordRpc.updateActivity({
            title: t.title,
            artist: t.artist,
            album: t.album,
            cover_url: t.cover || t.coverUrl,
            duration_sec: dur,
            current_time_sec: Math.round(state.currentTime || 0),
            is_playing: state.isPlaying,
          });
        }
      }
    });

    const unsubscribeTime = audioPlayer.subscribeTime(time => {
      if (profileStore.getAccountId() !== profileId) return;
      const track = audioPlayer.getCurrentTrack();
      const elapsed = time - lastPosition;
      if (track && track === positionTrack && lastPlayingState && elapsed > 0 && elapsed < 2) {
        listenedSeconds += elapsed;
        if (listenedSeconds >= 15) {
          profileStore.recordListening(listenedSeconds);
          listenedSeconds %= 1;
        }
      }
      positionTrack = track;
      lastPosition = time;
    });
    return () => {
      unsubscribe();
      unsubscribeTime();
      if (profileStore.getAccountId() === profileId) profileStore.recordListening(listenedSeconds);
      discordRpc.clearActivity();
    };
  }, []);

  const { id: lyricsId, source: lyricsSource, artist: lyricsArtist, title: lyricsTitle, durationSec: lyricsDuration } = currentTrack;
  const lyricsTrack = useMemo(() => ({
    id: lyricsId, source: lyricsSource, artist: lyricsArtist, title: lyricsTitle, durationSec: lyricsDuration,
  }), [lyricsId, lyricsSource, lyricsArtist, lyricsTitle, lyricsDuration]);
  const lyricsKey = musicApi.getLyricsKey(lyricsTrack);
  const cachedLyrics = musicApi.getCachedLyrics(lyricsKey);
  const currentLyrics = lyrics?.key === lyricsKey ? lyrics : null;
  const syncedLyrics = currentLyrics?.synced ?? cachedLyrics?.syncedLyrics ?? "";
  const plainLyrics = currentLyrics?.plain ?? cachedLyrics?.plainLyrics ?? "";
  const lyricsLoading = !currentLyrics && cachedLyrics === undefined && Boolean(lyricsArtist && lyricsTitle);

  useEffect(() => {
    if (!lyricsTrack.artist || !lyricsTrack.title || musicApi.getCachedLyrics(lyricsKey) !== undefined) return;
    let ignore = false;
    void musicApi.getLyrics(lyricsTrack).then(data => {
      if (!ignore) setLyrics({ key: lyricsKey, synced: data?.syncedLyrics ?? "", plain: data?.plainLyrics ?? "" });
    });
    return () => { ignore = true; };
  }, [lyricsKey, lyricsTrack]);

  useEffect(() => {
    if (!prefs.preloadNext || playerIndex < 0 || playerQueue.length < 2) return;
    const nextTracks = upcoming.length ? upcoming.slice(0, 2) : prefs.repeatQueue ? playerQueue.slice(0, 2) : [];
    if (!nextTracks.length) return;

    let active = true;
    const preload = async () => {
      for (const track of nextTracks) {
        if (!active) break;
        await musicApi.getLyrics(track);
      }
    };
    const timer = window.setTimeout(() => void preload(), 350);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [lyricsKey, upcoming, playerIndex, playerQueue, prefs.preloadNext, prefs.repeatQueue]);

  // Dynamic Real-Time 3D CoverFlow (Previous tracks on left, Current track in center, Next tracks on right)
  const coverFlowItems = useMemo(() => {
    const center = currentTrack;
    if (handheld || !center.title) return { items: [], centerIndex: 0 };

    const makeKey = (t: { title: string; artist: string }) =>
      `${(t.artist || "").trim().toLowerCase()} - ${(t.title || "").trim().toLowerCase()}`;

    const usedKeys = new Set<string>();
    usedKeys.add(makeKey(center));

    // 1. Gather PAST tracks (up to 4 tracks on the left)
    const past: Track[] = [];

    // A. From active playerQueue before playerIndex
    if (playerQueue.length > 0 && playerIndex > 0) {
      const qPast = playerQueue.slice(Math.max(0, playerIndex - 4), playerIndex);
      for (const item of qPast) {
        const key = makeKey(item);
        if (!usedKeys.has(key)) {
          usedKeys.add(key);
          past.push({
            id: item.id || `track_${(item.artist || '').trim()}_${(item.title || '').trim()}`,
            num: item.num,
            title: item.title,
            artist: item.artist,
            album: item.album,
            duration: typeof item.duration === "string" ? item.duration : "2:30",
            cover: item.cover || item.coverUrl || "/assets/placeholder.png",
            source: item.source || "sc",
            audioUrl: item.audioUrl || item.url,
            liked: item.liked || false,
          });
        }
      }
    }

    // B. From playbackHistory (session history: newest last, so reverse)
    if (past.length < 4 && playbackHistory.length > 0) {
      const revHist = [...playbackHistory].reverse();
      for (const item of revHist) {
        if (past.length >= 4) break;
        const key = makeKey(item);
        if (!usedKeys.has(key)) {
          usedKeys.add(key);
          past.unshift(item);
        }
      }
    }

    // C. From recentlyPlayed (saved history)
    if (past.length < 4 && recentlyPlayed.length > 0) {
      for (const item of recentlyPlayed) {
        if (past.length >= 4) break;
        const key = makeKey(item);
        if (!usedKeys.has(key)) {
          usedKeys.add(key);
          past.unshift(item);
        }
      }
    }

    // D. If still fewer than 4, take from tail of playlistTracks (wrap-around)
    if (past.length < 4 && playlistTracks.length > 0) {
      const tail = playlistTracks.slice(-8);
      for (const item of tail) {
        if (past.length >= 4) break;
        const key = makeKey(item);
        if (!usedKeys.has(key)) {
          usedKeys.add(key);
          past.unshift(item);
        }
      }
    }

    // 2. Gather NEXT tracks (up to 4 tracks on the right)
    const next: Track[] = [];

    // A. From active playerQueue after playerIndex
    if (playerQueue.length > 0 && playerIndex >= 0 && playerIndex < playerQueue.length - 1) {
      const qNext = playerQueue.slice(playerIndex + 1, playerIndex + 5);
      for (const item of qNext) {
        const key = makeKey(item);
        if (!usedKeys.has(key)) {
          usedKeys.add(key);
          next.push({
            id: item.id || `track_${(item.artist || '').trim()}_${(item.title || '').trim()}`,
            num: item.num,
            title: item.title,
            artist: item.artist,
            album: item.album,
            duration: typeof item.duration === "string" ? item.duration : "2:30",
            cover: item.cover || item.coverUrl || "/assets/placeholder.png",
            source: item.source || "sc",
            audioUrl: item.audioUrl || item.url,
            liked: item.liked || false,
          });
        }
      }
    }

    // B. From playlistTracks after center track or from start
    if (next.length < 4 && playlistTracks.length > 0) {
      const cIdx = playlistTracks.findIndex((t) => makeKey(t) === makeKey(center));
      const pNext = cIdx !== -1 ? playlistTracks.slice(cIdx + 1, cIdx + 5) : [];
      for (const item of pNext) {
        if (next.length >= 4) break;
        const key = makeKey(item);
        if (!usedKeys.has(key)) {
          usedKeys.add(key);
          next.push(item);
        }
      }

      // If still fewer than 4, fill from playlistTracks beginning
      if (next.length < 4) {
        for (const item of playlistTracks) {
          if (next.length >= 4) break;
          const key = makeKey(item);
          if (!usedKeys.has(key)) {
            usedKeys.add(key);
            next.push(item);
          }
        }
      }
    }

    const finalPast = past.slice(-4);
    const finalNext = next.slice(0, 4);

    return {
      items: [...finalPast, center, ...finalNext],
      centerIndex: finalPast.length,
    };
  }, [currentTrack, playerQueue, playerIndex, playbackHistory, recentlyPlayed, playlistTracks, handheld]);

  const hasCoverflowTracks = coverFlowItems.items.length > 0;
  const wheelActiveTrack = coverFlowItems.items[coverFlowItems.centerIndex] || currentTrack;
  const wheelActiveKey = wheelActiveTrack
    ? `${(wheelActiveTrack.artist || "").trim().toLowerCase()}::${(wheelActiveTrack.title || "").trim().toLowerCase()}`
    : "";
  const [wheelInfoTrack, setWheelInfoTrack] = useState(wheelActiveTrack);
  const [wheelInfoPhase, setWheelInfoPhase] = useState<"idle" | "exit" | "enter">("idle");
  const wheelInfoKeyRef = useRef(wheelActiveKey);

  useEffect(() => {
    if (!wheelActiveKey) return;
    if (!wheelInfoKeyRef.current) {
      wheelInfoKeyRef.current = wheelActiveKey;
      setWheelInfoTrack(wheelActiveTrack);
      setWheelInfoPhase("idle");
      return;
    }
    if (wheelInfoKeyRef.current === wheelActiveKey) {
      setWheelInfoTrack(wheelActiveTrack);
      return;
    }
    wheelInfoKeyRef.current = wheelActiveKey;
    setWheelInfoPhase("exit");
    const exitTimer = window.setTimeout(() => {
      setWheelInfoTrack(wheelActiveTrack);
      setWheelInfoPhase("enter");
    }, 165);
    const settleTimer = window.setTimeout(() => {
      setWheelInfoPhase("idle");
    }, 430);
    return () => {
      window.clearTimeout(exitTimer);
      window.clearTimeout(settleTimer);
    };
  }, [wheelActiveKey]);

  useLayoutEffect(() => {
    if (!homeActive || !hasCoverflowTracks || !animationsEnabled) {
      setCoverflowEntered(false);
      return;
    }
    const fallbackTimer = window.setTimeout(() => setCoverflowEntered(true), 700);
    return () => window.clearTimeout(fallbackTimer);
  }, [homeActive, hasCoverflowTracks, animationsEnabled]);

  // Load home artists on startup into avatar cache
  useEffect(() => {
    if (!startupReady) return;
    musicApi.loadArtists().then((artists) => {
      if (artists.length > 0) {
        startTransition(() => setArtistAvatars((prev) => {
          const next = { ...prev };
          artists.forEach((a) => {
            if (a.name && a.avatar) {
              next[a.name] = a.avatar;
            }
          });
          return next;
        }));
      }
    });
  }, [startupReady]);

  // Global Keyboard Shortcuts (Space: Play/Pause, ArrowLeft/Right: Prev/Next, Esc: Close modals, Ctrl+K: Spotlight)
  useEffect(() => {
    if (isAuthOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      const activeEl = document.activeElement;
      if (e.defaultPrevented || e.repeat) return;
      const isInput = !!activeEl?.closest("input, textarea, select, [contenteditable], button");

      // Space to toggle playback
      if (e.code === "Space" && !isInput && !isFullscreenPlayerOpen) {
        e.preventDefault();
        togglePlay();
        return;
      }

      // Ctrl+K or Cmd+K to toggle Search Island
      if (e.key === "k" && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        setIsSpotlightOpen(prev => !prev);
        return;
      }

      // Q to toggle Queue drawer
      if (e.code === "KeyQ" && !isInput && !e.ctrlKey && !e.metaKey && !e.altKey && !isFullscreenPlayerOpen) {
        e.preventDefault();
        if (queueOpen) queueDialog.current?.close();
        else openQueue();
        return;
      }

      // Alt+ArrowLeft to go back
      if (e.altKey && e.key === "ArrowLeft" && !isInput) {
        if (currentView !== "home") {
          e.preventDefault();
          if (currentView === "album") setCurrentView("artist");
          else if (currentView === "userProfile") setCurrentView(previousView === "userProfile" ? "chat" : previousView);
          else setCurrentView(previousView && previousView !== currentView ? previousView : "home");
          return;
        }
      }

      // Escape to close Fullscreen Player, Search Island or modals
      if (e.key === "Escape") {
        if (dockHubOpen) {
          setDockHubOpen(false);
          return;
        }
        if (isSpotlightOpen) {
          setIsSpotlightOpen(false);
          return;
        }
        if (isFullscreenPlayerOpen) {
          // FullscreenPlayer handles its own animated slide-down exit on Escape
          return;
        }
        if (isLyricsOpen) {
          setIsLyricsOpen(false);
          return;
        }
      }

      // Media keys or Alt+Arrows / Ctrl+Arrows for track skipping
      if (!isInput) {
        if (prefs.mediaKeys && e.key === "MediaPlayPause") {
          e.preventDefault();
          togglePlay();
        } else if ((prefs.mediaKeys && e.key === "MediaTrackNext") || (e.ctrlKey && e.key === "ArrowRight")) {
          e.preventDefault();
          handleNext();
        } else if ((prefs.mediaKeys && e.key === "MediaTrackPrevious") || (e.ctrlKey && e.key === "ArrowLeft")) {
          e.preventDefault();
          handlePrev();
        }
      }
    };

    const onMouseBack = (e: MouseEvent) => {
      if (e.button === 3 && !isAuthOpen && !isFullscreenPlayerOpen && currentView !== "home") {
        e.preventDefault();
        if (currentView === "album") setCurrentView("artist");
        else if (currentView === "userProfile") setCurrentView(previousView === "userProfile" ? "chat" : previousView);
        else setCurrentView(previousView && previousView !== currentView ? previousView : "home");
      }
    };

    const onPointerDownOutside = (e: PointerEvent) => {
      if (dockHubOpen && dockHubRef.current && !dockHubRef.current.contains(e.target as Node)) {
        setDockHubOpen(false);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("mouseup", onMouseBack);
    window.addEventListener("pointerdown", onPointerDownOutside);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("mouseup", onMouseBack);
      window.removeEventListener("pointerdown", onPointerDownOutside);
    };
  }, [isAuthOpen, isFullscreenPlayerOpen, isLyricsOpen, isPlaying, isSpotlightOpen, prefs.mediaKeys, queueOpen, currentView, previousView, dockHubOpen]);

  // Shared home shelves are independent of the private account library.
  useEffect(() => {
    if (!startupReady) return;
    // Load Modern & Releases for Home shelves in background without eager preloading
    musicApi.loadModernTracks().then(tracks => {
      if (tracks && tracks.length > 0) {
        startTransition(() => setModernTracks(tracks.map((t, idx) => ({
          id: t.id,
          num: idx + 1,
          title: t.title,
          artist: t.artist,
          artists: t.artists,
          album: t.album,
          duration: typeof t.duration === "string" ? t.duration : "2:30",
          cover: t.cover || t.coverUrl || "/assets/placeholder.png",
          source: t.source || "ym",
          audioUrl: t.audioUrl || t.url,
          liked: t.liked || false,
        }))));
      }
    });

    musicApi.loadReleasesTracks().then(tracks => {
      if (tracks && tracks.length > 0) {
        startTransition(() => setReleasesTracks(tracks.map((t, idx) => ({
          id: t.id,
          num: idx + 1,
          title: t.title,
          artist: t.artist,
          artists: t.artists,
          album: t.album,
          duration: typeof t.duration === "string" ? t.duration : "2:30",
          cover: t.cover || t.coverUrl || "/assets/placeholder.png",
          source: t.source || "ytm",
          audioUrl: t.audioUrl || t.url,
          liked: t.liked || false,
        }))));
      }
    });
  }, [startupReady]);

// Carousel covers managed by state and synchronized with currentTrack

  const moods = ["любое", "бодрое", "спокойное", "в дорогу", "любимое", "незнакомое", "нишевое", "Язык: не RU"];

  // Navigation handlers with direction-aware sliding animation
  const navigateTo = (view: ViewType) => {
    if (handheld && isSettingsOpen) setIsSettingsOpen(false);
    if (view === currentView) return;
    startTransition(() => {
      const oldIdx = VIEW_INDEX_MAP[currentView] ?? 0;
      const newIdx = VIEW_INDEX_MAP[view] ?? 0;
      setSlideDirection(newIdx >= oldIdx ? "right" : "left");
      if (currentView !== "album") setPreviousView(currentView);
      else {
        ++albumRequest.current;
        setSelectedAlbum(null);
      }
      setCurrentView(view);
    });
  };

  const goBack = () => {
    setSlideDirection("left");
    setCurrentView(previousView);
  };

  const openArtist = async (artistName: string, source?: string, context?: string | TrackItem) => {
    const name = artistName.trim();
    if (!name) return;
    if (isFullscreenPlayerOpen) requestFullscreenClose();
    const request = ++artistRequest.current;
    artistOrigin.current = { name, source, context };
    mainScrollRef.current?.scrollTo({ top: 0, behavior: "instant" });
    navigateTo("artist");
    const followed = savedArtists.some(artist => artist.name.toLocaleLowerCase() === name.toLocaleLowerCase());
    setSelectedArtist({ name, avatar: "", tags: [], isFavorite: followed, source: source || "ym" });
    setArtistPage(null);
    setArtistUnavailable(false);
    setSelectedAlbum(null);
    setIsArtistLoading(true);

    try {
      const yandexPage = await musicApi.getYandexArtistPage(name, typeof context === "string" ? context : undefined)
        .catch(() => null);
      if (request !== artistRequest.current || profileStore.getAccountId() !== profileId) return;
      const data = yandexPage ?? await musicApi.getSourceArtistPage(name, source, typeof context === "object" ? context : undefined);
      if (request !== artistRequest.current || profileStore.getAccountId() !== profileId) return;
      if (!data) {
        setArtistUnavailable(true);
        return;
      }
      const avatar = data.info.avatar || "";
      const listeners = data.info.fans;
      const subscribers = listeners && listeners > 0
        ? new Intl.NumberFormat("ru").format(listeners) + (data.info.source === "sc" ? " подписчиков" : " отметок «Нравится»")
        : undefined;
      const releasesCount = data.info.albums ? new Intl.NumberFormat("ru").format(data.info.albums) + " в дискографии" : undefined;
      setArtistPage(data);
      setSelectedArtist(current => ({
        name: data.info.name,
        avatar, source: data.info.source,
        bio: data.info.bio, tags: data.tags,
        subscribers, releasesCount,
        isFavorite: current.isFavorite || savedArtists.some(artist => artist.name.toLocaleLowerCase() === data.info.name.toLocaleLowerCase()),
      }));

      if (!data.info.bio?.trim()) {
        const applyBio = (text: string) => {
          const cleaned = text.trim();
          if (!cleaned) return;
          if (request !== artistRequest.current || profileStore.getAccountId() !== profileId) return;
          setSelectedArtist(current => (
            current.name === data.info.name ? { ...current, bio: cleaned } : current
          ));
        };
        const wikiPromise = musicApi.getArtistBio(data.info.name).then(res => res?.bio?.trim() || "").catch(() => "");
        const scPromise = data.info.source !== "sc"
          ? musicApi.getArtistPage(data.info.name, "sc").then(res => res?.info?.bio?.trim() || "").catch(() => "")
          : Promise.resolve("");

        void scPromise.then(scBio => {
          if (scBio) applyBio(scBio);
        });
        void wikiPromise.then(wikiBio => {
          if (wikiBio) applyBio(wikiBio);
        });
      }

      if (avatar) setArtistAvatars(previous => ({
        ...previous, [name]: avatar, [name.toLowerCase()]: avatar, [data.info.name.toLowerCase()]: avatar,
      }));
    } catch (error) {
      if (request === artistRequest.current && profileStore.getAccountId() === profileId) {
        setArtistUnavailable(true);
        console.warn("Could not load artist profile:", error);
      }
    } finally {
      if (request === artistRequest.current) setIsArtistLoading(false);
    }
  };


  // Toggle follow/subscribe to artist
  const toggleFollowArtist = () => {
    const isNowFavorite = !selectedArtist.isFavorite;
    setSelectedArtist(prev => ({ ...prev, isFavorite: isNowFavorite }));

    setSavedArtists(prev => {
      const exists = prev.some(a => a.name.toLowerCase() === selectedArtist.name.toLowerCase());
      if (isNowFavorite && !exists) {
        showToast(`Вы подписались на «${selectedArtist.name}»`);
        return [{
          name: selectedArtist.name,
          avatar: selectedArtist.avatar,
          subscribers: selectedArtist.subscribers,
          releasesCount: selectedArtist.releasesCount,
          source: selectedArtist.source
        }, ...prev];
      } else if (!isNowFavorite && exists) {
        showToast(`Исполнитель «${selectedArtist.name}» удалён из медиатеки`);
        return prev.filter(a => a.name.toLowerCase() !== selectedArtist.name.toLowerCase());
      }
      return prev;
    });
  };

  const closeAlbum = () => {
    ++albumRequest.current;
    restoreArtistScroll.current = true;
    setSlideDirection("left");
    setCurrentView("artist");
    setSelectedAlbum(null);
  };

  const handleOpenRelease = async (release: ArtistRelease) => {
    if (currentView !== "album") {
      albumBackScroll.current = mainScrollRef.current?.scrollTop ?? 0;
      setSlideDirection("right");
      setCurrentView("album");
    }
    const request = ++albumRequest.current;
    setSelectedAlbum({ release, tracks: [], loading: true });
    const tracks = await musicApi.getAlbumTracks(release).catch(() => []);
    if (request !== albumRequest.current || profileStore.getAccountId() !== profileId) return;
    const converted: Track[] = tracks.map((t, idx) => ({
      id: t.id,
      num: idx + 1,
      title: t.title,
      artist: t.artist,
      artists: t.artists,
      album: t.album || release.title,
      duration: typeof t.duration === "string" ? t.duration : t.durationSec ? formatTime(t.durationSec) : "—",
      durationSec: t.durationSec,
      cover: t.cover || t.coverUrl || release.img || release.cover || "/assets/placeholder.png",
      source: t.source || release.source || "ym",
      audioUrl: t.audioUrl || t.url,
      liked: profileStore.isLiked(t),
    }));
    setSelectedAlbum({ release, tracks: converted, loading: false });
  };

    
  // Duration & Filename Helper Utilities
  const getAudioDuration = (blobUrl: string): Promise<number> => {
    return new Promise((resolve) => {
      const a = new Audio();
      a.preload = "metadata";
      const onLoaded = () => {
        cleanup();
        resolve(isFinite(a.duration) && a.duration > 0 ? a.duration : 180);
      };
      const onError = () => {
        cleanup();
        resolve(180);
      };
      const timer = setTimeout(() => {
        cleanup();
        resolve(180);
      }, 2500);
      const cleanup = () => {
        clearTimeout(timer);
        a.removeEventListener("loadedmetadata", onLoaded);
        a.removeEventListener("error", onError);
      };
      a.addEventListener("loadedmetadata", onLoaded);
      a.addEventListener("error", onError);
      a.src = blobUrl;
    });
  };

  const formatSeconds = (sec: number): string => {
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${m}:${s < 10 ? "0" : ""}${s}`;
  };

  const formatTotalDuration = (sec: number): string => {
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    if (h > 0) return `${h} ч ${m} мин`;
    return `${Math.max(1, m)} мин`;
  };

  const parseAudioFileName = (fileName: string): { artist: string; title: string } => {
    const cleanName = fileName.replace(/\.[^/.]+$/, "");
    const dashMatch = cleanName.match(/^(.*?)\s*[-—–]\s*(.*)$/);
    if (dashMatch) {
      return {
        artist: dashMatch[1].trim() || "Неизвестный исполнитель",
        title: dashMatch[2].trim() || cleanName
      };
    }
    return {
      artist: "Локальный файл",
      title: cleanName.trim()
    };
  };

  // 1. Upload Local Audio Track(s)
  const handleTrackFilesUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    const fileList = Array.from(files);
    const newTracks: Track[] = [];

    for (let i = 0; i < fileList.length; i++) {
      const file = fileList[i];
      const blobUrl = URL.createObjectURL(file);
      const parsed = parseAudioFileName(file.name);
      const meta = await extractLocalTrackMetadata(file, parsed.title, parsed.artist, "Локальные файлы");
      let durationSec = meta.durationSec || 180;
      if (!meta.durationSec) {
        try {
          durationSec = await getAudioDuration(blobUrl);
        } catch {}
      }

      const trackId = `local_${Date.now()}_${i}_${Math.random().toString(36).substring(2, 6)}`;
      void saveLocalAudioBlob(trackId, file);
      newTracks.push({
        id: trackId,
        num: (localTracks.length + i + 1),
        title: meta.title,
        artist: meta.artist,
        album: meta.album,
        duration: formatSeconds(durationSec),
        durationSec: Math.round(durationSec),
        cover: meta.cover || "/assets/placeholder.png",
        source: "local",
        audioUrl: blobUrl,
        liked: false
      });
    }

    if (profileStore.getAccountId() !== profileId) return;
    setLocalTracks(prev => {
      const next = [...newTracks, ...prev];
      try {
        localStorage.setItem(accountStorageKey("soundy_local_tracks", profileId), JSON.stringify(next.map(t => ({ ...t, audioUrl: "" }))));
      } catch {}
      return next;
    });

    const firstResolvedCover = newTracks.find(t => t.cover && !t.cover.includes("placeholder.png"))?.cover;

    setPlaylists(prev => {
      const existingIdx = prev.findIndex(p => p.id === "pl_uploaded" || p.title === "Загруженные треки");
      if (existingIdx !== -1) {
        const p = prev[existingIdx];
        const combined = [...newTracks, ...(p.tracks || [])];
        const updated = {
          ...p,
          cover: (!p.cover || p.cover.includes("placeholder.png")) && firstResolvedCover ? firstResolvedCover : p.cover,
          trackCount: combined.length,
          tracks: combined
        };
        const next = [...prev];
        next[existingIdx] = updated;
        return next;
      } else {
        const newPl: Playlist = {
          id: "pl_uploaded",
          title: "Загруженные треки",
          author: profileStore.getActiveProfile().name || "Пользователь",
          trackCount: newTracks.length,
          duration: formatTotalDuration(newTracks.reduce((acc, t) => acc + (t.durationSec || 180), 0)),
          description: "Аудиофайлы с вашего устройства",
          cover: firstResolvedCover || "/assets/placeholder.png",
          tracks: newTracks
        };
        return [newPl, ...prev];
      }
    });

    e.target.value = "";
    showToast(newTracks.length === 1 ? `Трек «${newTracks[0].title}» загружен` : `Загружено треков: ${newTracks.length}`);
  };

  // 2. Add Folder & Scan Audio
  const handleFolderUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    const fileList = Array.from(files).filter(f => /\.(mp3|flac|wav|ogg|m4a|aac)$/i.test(f.name));
    if (fileList.length === 0) {
      showToast("В выбранной папке не найдено аудиофайлов");
      e.target.value = "";
      return;
    }

    const firstPath = (fileList[0] as any).webkitRelativePath || "";
    const folderName = firstPath ? firstPath.split("/")[0] : "Папка с музыкой";
    const folderTracks: Track[] = [];
    let totalSec = 0;

    for (let i = 0; i < fileList.length; i++) {
      const file = fileList[i];
      const blobUrl = URL.createObjectURL(file);
      const parsed = parseAudioFileName(file.name);
      const meta = await extractLocalTrackMetadata(file, parsed.title, parsed.artist, folderName);
      let durationSec = meta.durationSec || 180;
      if (!meta.durationSec) {
        try {
          durationSec = await getAudioDuration(blobUrl);
        } catch {}
      }
      totalSec += durationSec;

      const folderTrackId = `folder_${Date.now()}_${i}`;
      void saveLocalAudioBlob(folderTrackId, file);
      folderTracks.push({
        id: folderTrackId,
        num: i + 1,
        title: meta.title,
        artist: meta.artist,
        album: meta.album,
        duration: formatSeconds(durationSec),
        durationSec: Math.round(durationSec),
        cover: meta.cover || "/assets/placeholder.png",
        source: "local",
        audioUrl: blobUrl,
        liked: false
      });
    }

    const folderCover = folderTracks.find(t => t.cover && !t.cover.includes("placeholder.png"))?.cover || "/assets/placeholder.png";
    const folderPlaylist: Playlist = {
      id: `pl_folder_${Date.now()}`,
      title: folderName,
      author: "Локальная папка",
      trackCount: folderTracks.length,
      duration: formatTotalDuration(totalSec),
      description: `Импортировано из папки «${folderName}» • ${folderTracks.length} треков`,
      cover: folderCover,
      tracks: folderTracks
    };

    setPlaylists(prev => [folderPlaylist, ...prev]);
    setLocalTracks(prev => [...folderTracks, ...prev]);
    openPlaylist(folderPlaylist);
    e.target.value = "";
    showToast(`Папка «${folderName}» добавлена (${folderTracks.length} треков)`);
  };

  // 3. Create Custom Playlist
  const closeCreatePlaylist = () => {
    setIsCreatePlaylistOpen(false);
    setPlaylistAddition(null);
  };

  const handleCreatePlaylist = () => {
    if (profileStore.getAccountId() !== profileId || (playlistAddition && playlistAddition.profileId !== profileId)) {
      closeCreatePlaylist();
      return;
    }
    const track = playlistAddition?.track;
    const title = newPlTitle.trim() || `Плейлист ${playlists.length + 1}`;
    const newPlaylist: Playlist = {
      id: `pl_user_${Date.now()}`,
      title,
      author: profileStore.getActiveProfile().name || "Пользователь",
      trackCount: track ? 1 : 0,
      duration: track?.duration ?? "0 мин",
      description: newPlDesc.trim() || "Пользовательский плейлист",
      cover: newPlCover,
      tracks: track ? [{ ...track, num: 1 }] : []
    };

    setPlaylists(prev => [newPlaylist, ...prev]);
    closeCreatePlaylist();
    setNewPlTitle("");
    setNewPlDesc("");
    if (!track) openPlaylist(newPlaylist);
    showToast(track ? `Добавлено в «${title}»` : `Плейлист «${title}» создан`);
  };

  // Custom cover upload
  const handleCoverUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const url = URL.createObjectURL(file);
      setNewPlCover(url);
    }
  };

  // 4. Import Track by Link
  const handleImportUrl = async () => {
    const url = importUrl.trim();
    if (!url) return;

    setIsImporting(true);
    try {
      let title = "Импортированный трек";
      let artist = "Импорт";
      let cover = "/assets/placeholder.png";
      let id = `imported_${Date.now()}`;
      let audioUrl = url;
      let source = "url";
      let duration = "3:30";
      let catalogTrack: TrackItem | undefined;

      const isDirectAudio = /\.(mp3|flac|wav|ogg|m4a|aac)(\?.*)?$/i.test(url);
      const catalog = catalogTrackLink(url);
      if (catalog) {
        const key = `${catalog.provider}:${catalog.id}`;
        catalogTrack = (await musicApi.parseExternalUrl(key)).find(track => track.id === key);
        if (!catalogTrack) throw new Error(`${catalogProviderNames[catalog.provider]} не вернул данные трека`);
        id = key;
        source = catalog.provider;
        title = catalogTrack.title;
        artist = catalogTrack.artist;
        cover = catalogTrack.cover || catalogTrack.coverUrl || cover;
        duration = typeof catalogTrack.duration === "string" ? catalogTrack.duration : formatSeconds(catalogTrack.durationSec || 0);
        audioUrl = "";
      } else if (isDirectAudio) {
        const cleanPath = url.split("?")[0].split("#")[0];
        const filename = decodeURIComponent(cleanPath.split("/").pop() || "Audio");
        const parsed = parseAudioFileName(filename);
        title = parsed.title;
        artist = parsed.artist;
        source = "url";
        try {
          const sec = await getAudioDuration(url);
          duration = formatSeconds(sec);
        } catch {}
      } else if (url.includes("soundcloud.com")) {
        source = "sc";
        const parts = url.replace(/https?:\/\/(www\.)?soundcloud\.com\//, "").split("/");
        if (parts.length >= 2) {
          artist = decodeURIComponent(parts[0]).replace(/[-_]/g, " ");
          title = decodeURIComponent(parts[1].split("?")[0]).replace(/[-_]/g, " ");
        } else if (parts.length === 1) {
          title = decodeURIComponent(parts[0].split("?")[0]).replace(/[-_]/g, " ");
        }
      } else if (url.includes("youtube.com") || url.includes("youtu.be")) {
        source = "yt";
        let videoId = "";
        if (url.includes("youtu.be/")) {
          videoId = url.split("youtu.be/")[1]?.split("?")[0] || "";
        } else {
          const match = url.match(/[?&]v=([^&]+)/);
          videoId = match?.[1] || url.match(/\/(?:shorts|embed)\/([\w-]{11})(?:[/?#]|$)/)?.[1] || "";
        }
        if (/^[\w-]{11}$/.test(videoId)) id = `yt:${videoId}`;
        title = `YouTube Трек`;
        artist = "YouTube";
        cover = videoId ? `https://img.youtube.com/vi/${videoId}/hqdefault.jpg` : "/assets/placeholder.png";
        try {
          const results = await musicApi.search(videoId || url);
          const matched = videoId ? results.find(r => r.id === `yt:${videoId}` || r.id === `ytm:${videoId}`) : undefined;
          if (matched) {
            title = matched.title || title;
            artist = matched.artist || artist;
            cover = matched.cover || cover;
            if (matched.duration) {
              duration = typeof matched.duration === "string" ? matched.duration : formatSeconds(Number(matched.duration));
            }
            if (matched.audioUrl) audioUrl = matched.audioUrl;
          }
        } catch {}
      } else if (url.includes("vk.com")) {
        source = "vk";
        artist = "VK Музыка";
        title = "Аудиозапись VK";
      } else if (url.includes("music.yandex")) {
        source = "ym";
        artist = "Яндекс Музыка";
        title = "Трек";
        const trackId = getYandexTrackLink({ source, title, artist, url })?.match(/\/track\/(\d+)/)?.[1];
        if (trackId) {
          id = `ym:${trackId}`;
          const track = await musicApi.getYandexTrack(trackId);
          if (track) {
            title = track.title;
            artist = track.artist;
            cover = track.cover || cover;
            if (typeof track.duration === "string") duration = track.duration;
          }
        }
      }

      const importedTrack: Track = {
        id,
        num: 1,
        title,
        artist,
        album: catalogTrack?.album || "Импортировано",
        duration,
        durationSec: catalogTrack?.durationSec,
        cover,
        source,
        audioUrl,
        catalogUrl: catalogTrack?.catalogUrl,
        liked: false
      };

      if (importTargetPlaylistId === "new") {
        const impPlaylist: Playlist = {
          id: `pl_imported_${Date.now()}`,
          title: "Импортированные треки",
          author: "Soundy Import",
          trackCount: 1,
          duration,
          description: `Импортировано по ссылке: ${url}`,
          cover,
          tracks: [importedTrack]
        };
        setPlaylists(prev => [impPlaylist, ...prev]);
        openPlaylist(impPlaylist);
      } else {
        setPlaylists(prev => prev.map(pl => {
          if (pl.id === importTargetPlaylistId) {
            const updatedTracks = [...(pl.tracks || []), { ...importedTrack, num: (pl.tracks?.length || 0) + 1 }];
            return {
              ...pl,
              trackCount: updatedTracks.length,
              tracks: updatedTracks
            };
          }
          return pl;
        }));
        if (selectedPlaylist && selectedPlaylist.id === importTargetPlaylistId) {
          setPlaylistTracks(prev => [...prev, { ...importedTrack, num: prev.length + 1 }]);
        }
      }

      setImportUrl("");
      setIsImportLinkOpen(false);
      showToast(`Трек «${title}» успешно импортирован!`);
    } catch (err: any) {
      showToast(`Ошибка: ${err?.message || "Не удалось импортировать"}`);
    } finally {
      setIsImporting(false);
    }
  };

  const quickPlaylist = playlists.find(list => list.id === prefs.quickPlaylist);
  const playlistMenuOptions = currentTrack.title ? [
    { value: "favorites", label: "Любимые", icon: <AppleHeartIcon size={15} liked={isLiked} />, detail: isLiked ? "Трек уже добавлен" : undefined },
    ...playlists.map(playlist => {
      const count = playlist.tracks?.length ?? playlist.trackCount;
      const unit = count % 100 >= 11 && count % 100 <= 14 ? "треков"
        : count % 10 === 1 ? "трек" : count % 10 >= 2 && count % 10 <= 4 ? "трека" : "треков";
      return {
        value: `playlist:${playlist.id}`,
        label: playlist.title,
        detail: `${count} ${unit}`,
        icon: <SearchFilterPlaylistsIcon size={15} />,
      };
    }),
    {
      value: "create", label: "Создать плейлист",
      icon: <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
        <path d="M12 5v14M5 12h14" />
      </svg>,
    },
  ] : [];
  const pinnedPlaylists = prefs.pinnedPlaylists.flatMap(id => {
    const list = playlists.find(item => item.id === id);
    return list ? [list] : [];
  });

  const canSavePlaylistTrack = (track: Track) => {
    if (!track.title || profileStore.getAccountId() !== profileId) return false;
    if (track.source !== "local" && !track.audioUrl?.startsWith("blob:")) return true;
    showToast("Выбери трек, доступный после перезапуска", { error: true });
    return false;
  };

  const saveTrackToPlaylist = (track: Track, playlistId: string) => {
    if (!canSavePlaylistTrack(track)) return;
    const playlist = profileStore.getPlaylists().find(list => list.id === playlistId);
    if (!playlist) {
      showToast("Плейлист недоступен", { error: true });
      return;
    }
    const savedTracks = playlist.tracks ?? [];
    const key = getTrackKey(track);
    if (savedTracks.some(saved => getTrackKey(saved) === key)) {
      showToast("Трек уже есть в плейлисте");
      return;
    }
    if (savedTracks.length >= 2000) {
      showToast("В плейлисте уже 2000 треков", { error: true });
      return;
    }
    try {
      const tracks = [...savedTracks, { ...track, num: savedTracks.length + 1 }];
      setPlaylists(items => items.map(list => list.id === playlistId ? { ...list, tracks, trackCount: tracks.length } : list));
      if (selectedPlaylist.id === playlistId && currentView === "playlist") {
        setSelectedPlaylist(previous => ({ ...previous, tracks, trackCount: tracks.length }));
        setPlaylistTracks(tracks);
      }
      showToast(`Добавлено в «${playlist.title}»`);
    } catch {
      showToast("Не удалось сохранить трек", { error: true });
    }
  };

  const quickSaveTrack = () => {
    if (quickPlaylist) saveTrackToPlaylist(currentTrack, quickPlaylist.id);
  };

  const handlePlaylistMenuSelect = (value: string) => {
    if (value === "favorites") {
      if (!profileStore.isLiked(currentTrack)) toggleLike();
      else showToast("Трек уже в любимых");
    } else if (value === "create" && canSavePlaylistTrack(currentTrack)) {
      setPlaylistAddition({ track: currentTrack, profileId });
      setIsCreatePlaylistOpen(true);
    } else if (value.startsWith("playlist:")) {
      saveTrackToPlaylist(currentTrack, value.slice("playlist:".length));
    }
  };

  const openPlaylist = (pl: Playlist) => {
    const tracks = [...(pl.tracks ?? [])];
    setSearchQuery("");
    setSelectedPlaylist(tracks.length ? { ...pl, tracks, trackCount: tracks.length } : pl);
    setPlaylistTracks(tracks);
    setCarouselCovers(tracks.slice(0, 30));
    setActiveCoverIndex(0);
    navigateTo("playlist");
  };

  const applyPlaylistEdit = () => {
    if (!playlistEdit) return;
    const { id, action, title } = playlistEdit;
    if (profileStore.getAccountId() !== playlistEdit.profileId) {
      setPlaylistEdit(null);
      return;
    }
    const list = profileStore.getPlaylists().find(item => item.id === id);
    if (!list) {
      setPlaylistEdit(null);
      return;
    }
    if (action === "rename") {
      const name = title.trim();
      if (!name) return;
      setPlaylists(items => items.map(item => item.id === id ? { ...item, title: name } : item));
      setSelectedPlaylist(item => item.id === id ? { ...item, title: name } : item);
      showToast("Плейлист переименован");
    } else {
      setPlaylists(items => items.filter(item => item.id !== id));
      showToast(`Плейлист «${list.title}» удалён`);
    }
    setPlaylistEdit(null);
  };

  const playlistInMenu = contextMenu.playlistId
    ? playlists.find(list => list.id === contextMenu.playlistId) : undefined;
  const playlistContext = playlistInMenu && {
    title: playlistInMenu.title,
    cover: playlistInMenu.cover,
    trackCount: playlistInMenu.trackCount,
    actions: [
      { id: "open", label: "Открыть", icon: <SearchFilterPlaylistsIcon size={17} /> },
      ...(playlistInMenu.tracks?.length ? [
        { id: "play", label: "Слушать", icon: <ApplePlayIcon size={17} /> },
        { id: "queue", label: "В очередь", icon: <ContextMenuQueueIcon size={17} /> },
      ] : []),
      { id: "rename", label: "Переименовать", icon: <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="m15 6 3 3M5 19l4-1 10-10a2.1 2.1 0 0 0-3-3L6 15Z" />
      </svg> },
      { id: "delete", label: "Удалить", className: "danger", icon: <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M4 7h16M9 7V4h6v3m3 0-1 13H7L6 7m4 4v5m4-5v5" />
      </svg> },
    ].map(({ id: action, ...item }) => ({
      ...item, id: action, run: () => {
        if (profileStore.getAccountId() !== profileId) return;
        const list = profileStore.getPlaylists().find(item => item.id === playlistInMenu.id);
        if (!list) return;
        const tracks = list.tracks ?? [];
        if (action === "open") openPlaylist(list);
        if (action === "play" && tracks.length) playTrack(tracks[0], tracks);
        if (action === "queue" && tracks.length) {
          audioPlayer.appendQueue(tracks);
          showToast("Плейлист добавлен в очередь");
        }
        if (action === "rename" || action === "delete") setPlaylistEdit({ id: list.id, profileId, action, title: list.title });
      },
    })),
  };

  const renderPlaylistCard = (pl: Playlist) => {
    const showMenu = (x: number, y: number) => setContextMenu({ isOpen: true, x, y, playlistId: pl.id, track: null });
    const showAtButton = (button: HTMLElement) => {
      const rect = button.getBoundingClientRect();
      showMenu(rect.left, rect.bottom + 5);
    };
    return <div key={pl.id} className="shelf-item-card library-playlist-card" onContextMenu={event => {
      event.preventDefault();
      event.stopPropagation();
      if (event.clientX || event.clientY) showMenu(event.clientX, event.clientY);
      else showAtButton(event.currentTarget);
    }} onKeyDown={event => {
      if (event.key !== "ContextMenu" && !(event.shiftKey && event.key === "F10")) return;
      event.preventDefault();
      showAtButton(event.currentTarget);
    }}>
      <button type="button" className="library-playlist-open" onClick={() => openPlaylist(pl)}>
        <span className="item-artwork-box">
          <CoverImage src={pl.cover || "/assets/placeholder.png"} alt="" className="artwork-img" spinnerSize="sm" />
        </span>
        <span className="item-info">
          <span className="item-title">{pl.title}</span>
          <span className="item-subtitle">{pl.trackCount} треков</span>
        </span>
      </button>
      <button type="button" className="library-playlist-menu-trigger" aria-label={`Действия с плейлистом «${pl.title}»`}
        onPointerDown={event => event.stopPropagation()}
        aria-expanded={contextMenu.isOpen && playlistInMenu?.id === pl.id} onClick={event => {
          if (contextMenu.isOpen && playlistInMenu?.id === pl.id) setContextMenu(previous => ({ ...previous, isOpen: false }));
          else showAtButton(event.currentTarget);
        }}>⋯</button>
    </div>;
  };

  // REAL PLAYBACK TRIGGER
  const playTrack = (track: Track, queueContext?: TrackItem[], loadWave?: WaveQueueLoader) => {
    if (profileStore.getAccountId() !== profileId || !profileStore.isAuthenticated()) return;
    triggerDotAnimation();
    setIsSpotlightOpen(false);
    void audioPlayer.playTrack(track, queueContext || playlistTracks, undefined, true, loadWave);
    const key = getTrackKey(track);
    const idx = carouselCovers.findIndex(c => getTrackKey(c) === key);
    if (idx !== -1) {
      setActiveCoverIndex(idx);
    }
  };

  const togglePlay = () => {
    audioPlayer.togglePlay();
  };

  const handleNext = () => {
    audioPlayer.next();
  };

  const handlePrev = () => {
    audioPlayer.prev();
  };

  const handleSeek = (seconds: number) => {
    audioPlayer.seek(seconds);
    setTimeout(() => void roomService.pushHostState(true), 60);
    if (currentTrack && currentTrack.title) {
      discordRpc.updateActivity({
        title: currentTrack.title,
        artist: currentTrack.artist,
        album: currentTrack.album,
        cover_url: currentTrack.cover,
        duration_sec: duration > 0 ? Math.round(duration) : undefined,
        current_time_sec: Math.round(seconds),
        is_playing: isPlaying,
      });
    }
  };

  useEffect(() => {
    roomService.attachCallbacks({
      playTrack: (track) => playTrack(track as Track),
      getCurrentTrack: () => currentTrack,
      getIsPlaying: () => isPlaying,
    });
  });

  useEffect(() => {
    if (roomService.isHost()) {
      void roomService.pushHostState(true);
    }
  }, [currentTrack?.id, currentTrack?.title, currentTrack?.artist, isPlaying]);

  const handleVolumeChange = (percent: number) => {
    audioPlayer.setVolume(percent);
  };

  const handleToggleMute = () => {
    audioPlayer.toggleMute();
  };

  const handleToggleRepeat = () => {
    const next = !isRepeat;
    setIsRepeat(next);
    audioPlayer.setRepeat(next);
  };

  const handleToggleShuffle = () => {
    const next = !isShuffle;
    setIsShuffle(next);
    if (next) {
      audioPlayer.shuffleQueue();
    }
  };

  const requestWave = useCallback((mood: string, seedArtist?: string, seedTitle?: string, selectedArtists?: string[], queuedTracks?: readonly TrackItem[]) =>
    musicApi.getWaveTracks({
      mood, seedArtist, seedTitle, selectedArtists, queuedTracks,
      currentTrack: audioPlayer.getCurrentTrack() || recentlyPlayed[0],
      userPlaylists: [...playlists, { title: "Любимое", tracks: likedTracks }],
      recentTracks: queuedTracks ? profileStore.getHistory() : recentlyPlayed,
      savedArtists,
    }), [playlists, likedTracks, recentlyPlayed, savedArtists]);

  const waveSettingsKey = JSON.stringify([
    profileId, prefs.waveExploration, prefs.waveLanguage, prefs.wavePureSound,
    prefs.selectedTasteArtists, prefs.waveTasteOverrides,
  ]);
  const prepareWave = useCallback((mood: string) => {
    const key = JSON.stringify([waveSettingsKey, mood]);
    const existing = waveReserve.current;
    if (existing?.key === key && existing.expires > Date.now()) return existing;
    const reserve = {
      key,
      expires: Date.now() + 180_000,
      pending: requestWave(mood).catch(() => []),
    };
    waveReserve.current = reserve;
    void reserve.pending.then(tracks => {
      if (!tracks.length && waveReserve.current === reserve) waveReserve.current = null;
    });
    return reserve;
  }, [waveSettingsKey, requestWave]);

  useEffect(() => {
    if (!homeActive || isWaveLoading || !profileStore.isAuthenticated()) return;
    const timer = setTimeout(() => {
      if (profileStore.getAccountId() === profileId) prepareWave(activeMood);
    }, 400);
    return () => clearTimeout(timer);
  }, [homeActive, isWaveLoading, prepareWave, profileId, activeMood]);

  const handleStartWave = async (moodParam?: string, seedArtistParam?: string, seedTitleParam?: string, homeMix?: HomeMixMood, selectedArtistsParam?: string[]) => {
    if (isWaveLoading || profileStore.getAccountId() !== profileId || !profileStore.isAuthenticated()) return;
    const selectedMood = moodParam || activeMood;
    const waveArtists = selectedArtistsParam ?? (seedArtistParam
      ? undefined
      : prefs.selectedTasteArtists.map(artist => artist.name));
    setIsWaveLoading(true);

    try {
      const reserve = !seedArtistParam && !seedTitleParam && !homeMix && !selectedArtistsParam
        ? prepareWave(selectedMood) : null;
      let waveTracks = reserve
        ? await reserve.pending
        : await requestWave(selectedMood, seedArtistParam, seedTitleParam, waveArtists);
      if (waveReserve.current === reserve) waveReserve.current = null;
      if (profileStore.getAccountId() !== profileId) return;

      if (reserve) {
        const heard = new Set(profileStore.getHistory().slice(0, 15).map(t => waveTrackKey(t.artist, t.title)));
        const playing = audioPlayer.getCurrentTrack();
        if (playing) heard.add(waveTrackKey(playing.artist, playing.title));
        const fresh = waveTracks.filter(t => !heard.has(waveTrackKey(t.artist, t.title)));
        waveTracks = waveTracks.length && !fresh.length ? await requestWave(selectedMood) : fresh;
      }
      if (profileStore.getAccountId() !== profileId) return;
      if (waveTracks.length > 0) {
        const converted: Track[] = waveTracks.map((t, idx) => ({
          id: t.id,
          num: idx + 1,
          title: t.title,
          artist: t.artist,
          artists: t.artists,
          album: t.album,
          duration: typeof t.duration === "string" ? t.duration : "2:30",
          durationSec: t.durationSec,
          cover: t.cover || t.coverUrl || "/assets/placeholder.png",
          source: t.source || "ym",
          audioUrl: t.audioUrl || t.url,
          liked: t.liked || false,
        }));
        if (homeMix && profileStore.getActiveProfile().id === profileId) {
          const previews = { ...recentMixPreviews, [homeMix]: toHomeMixPreview(converted) };
          try { localStorage.setItem(`soundy_home_mix_previews:${profileId}`, JSON.stringify(previews)); } catch {}
          setUpdatedMixPreviews({ profileId, previews });
        }
        setPlaylistTracks(converted);
        setCarouselCovers(converted.slice(0, 20));
        setActiveCoverIndex(0);
        const loadWave: WaveQueueLoader = queue => {
          if (profileStore.getAccountId() !== profileId || !profileStore.isAuthenticated()) return Promise.resolve([]);
          return requestWave(selectedMood, seedArtistParam, seedTitleParam, waveArtists, queue);
        };
        playTrack(converted[0], converted, loadWave);
      } else {
        showToast("Не получилось подобрать треки для волны", { error: true });
      }
    } catch (err) {
      console.warn("[Soundy] Error starting wave:", err);
      if (profileStore.getAccountId() === profileId) showToast("Не удалось запустить волну", { error: true });
    } finally {
      setIsWaveLoading(false);
    }
  };

  const playlistFilter = searchQuery.trim().toLocaleLowerCase();
  const visiblePlaylistTracks = useMemo(() => playlistFilter
    ? playlistTracks.filter(track => `${track.title} ${track.artist}`.toLocaleLowerCase().includes(playlistFilter))
    : playlistTracks, [playlistFilter, playlistTracks]);

  const formatTime = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = Math.floor(secs % 60);
    return `${m}:${s < 10 ? "0" : ""}${s}`;
  };

  // Window control commands
  const minimizeWin = () => {
    invoke("win_minimize").catch(() => {});
  };

  const toggleMaximizeWin = async () => {
    try {
      const isMax = await invoke<boolean>("win_toggle_maximize");
      setIsMaximized(isMax);
    } catch {
      setIsMaximized(prev => !prev);
    }
  };

  const toggleFullscreen = async () => {
    try {
      const isFs = await invoke<boolean>("win_toggle_fullscreen");
      setIsFullscreen(isFs);
    } catch {
      setIsFullscreen(prev => !prev);
    }
  };

  const closeWin = () => {
    invoke("win_close").catch(() => {});
  };

  // Keyboard shortcut F11 for fullscreen & initial maximize check
  useEffect(() => {
    invoke<boolean>("win_is_maximized")
      .then(isMax => setIsMaximized(isMax))
      .catch(() => {});

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F11") {
        e.preventDefault();
        toggleFullscreen();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  useEffect(() => {
    if (!handheld) return initGlobalDragToScroll();
  }, [handheld]);

  const activeCover = currentTrack || coverFlowItems.items[coverFlowItems.centerIndex] || INITIAL_REAL_TRACKS[0];
  const effectiveCurrentTrack = useMemo(() => {
    const custom = getCustomTrackCover(currentTrack);
    return custom ? { ...currentTrack, cover: custom } : currentTrack;
  }, [currentTrack, customCoverVer]);
  const themeCover = useArtworkBackground(
    theme === "dynamic" && !prefs.amoled ? effectiveCurrentTrack.cover : undefined,
    prefs.soundyProxy,
  );
  const recentMixPreviews = updatedMixPreviews?.profileId === profileId ? updatedMixPreviews.previews : homeMixPreviews;
  const visibleLibraryPlaylists = useMemo(() => {
    if (!handheld || currentView !== "library") return playlists;
    const filter = libraryFilter.trim().toLocaleLowerCase();
    const lists = playlists.filter(playlist => playlist.title.toLocaleLowerCase().includes(filter));
    return sortLibrary ? lists.sort((a, b) => a.title.localeCompare(b.title, "ru")) : lists;
  }, [handheld, currentView, libraryFilter, playlists, sortLibrary]);
  const localMixTracks = {
    "для вас": uniqueRecentlyPlayed,
    "открытия": modernTracks,
    "новые имена": releasesTracks,
    "вкус по треку": [currentTrack, ...(similarHomeItems === INITIAL_SIMILAR_ITEMS ? [] : similarHomeItems.filter(item => item.type === "track"))],
  };

  useEffect(() => {
    const handleBack = (event: Event) => {
      const popover = document.querySelector<HTMLElement>(":popover-open");
      const dialog = document.querySelector<HTMLDialogElement>("dialog:modal");
      if (popover) popover.hidePopover();
      else if (dialog) {
        if (dialog.dispatchEvent(new Event("cancel", { cancelable: true }))) dialog.close();
      } else if (contextMenu.isOpen) setContextMenu(previous => ({ ...previous, isOpen: false }));
      else if (isFullscreenPlayerOpen) requestFullscreenClose();
      else if (notificationsOpen) closeNotifications();
      else if (isSettingsOpen) closeSettings();
      else if (isSpotlightOpen) setIsSpotlightOpen(false);
      else if (isAuthOpen && profileStore.isAuthenticated()) setIsAuthOpen(false);
      else if (currentView === "album") closeAlbum();
      else if (currentView === "artist" || currentView === "playlist" || currentView === "chat") goBack();
      else if (currentView !== "home") navigateTo("home");
      else return;
      event.preventDefault();
    };
    window.addEventListener("soundy:back", handleBack);
    return () => window.removeEventListener("soundy:back", handleBack);
  }, [contextMenu.isOpen, isFullscreenPlayerOpen, notificationsOpen, closeNotifications, isSettingsOpen, isSpotlightOpen, isAuthOpen, currentView, previousView]);

  return (
    <div
      ref={soundyWindowRef}
      onScroll={(e) => {
        if (e.currentTarget.scrollTop !== 0 || e.currentTarget.scrollLeft !== 0) {
          e.currentTarget.scrollTop = 0;
          e.currentTarget.scrollLeft = 0;
        }
      }}
      className={`soundy-window ${isMaximized ? "maximized" : ""}`}
      onPointerDownCapture={event => {
        if (event.button === 0 && event.isPrimary) animateMaterialPress(event.currentTarget, event.nativeEvent);
      }}
      onKeyDownCapture={event => {
        if (!event.repeat && (event.key === "Enter" || event.key === " ")) animateMaterialPress(event.currentTarget, event.nativeEvent);
      }}
      onClickCapture={event => {
        if (event.detail === 0) animateMaterialPress(event.currentTarget, event.nativeEvent);
      }}
      data-theme={theme}
      data-handheld={handheld || undefined}
      data-handheld-track={handheld && Boolean(currentTrack.title) || undefined}
      data-handheld-player={mobilePlayerOpen || undefined}
      data-native-android={nativeAndroid || undefined}
      data-amoled={prefs.amoled && theme !== "light" || undefined}
      data-ui-radius={prefs.radius}
      data-element-style={prefs.elementStyle}
      data-system-emojis={prefs.systemEmojis || undefined}
      data-avatar-motion={prefs.avatarMotion && animationsEnabled || undefined}
      data-md3-loading={prefs.elementStyle === "material" && prefs.md3Loading || undefined}
      data-md3-slider={prefs.elementStyle === "material" && prefs.md3Slider || undefined}
      data-md3-switch={prefs.elementStyle === "material" && prefs.md3Switch || undefined}
      data-md3-headings={prefs.elementStyle === "material" && prefs.md3Headings || undefined}
      data-md3-navigation={prefs.elementStyle === "material" && prefs.md3Navigation || undefined}
      data-md3-floating={prefs.elementStyle === "material" && prefs.md3Floating || undefined}
      data-md3-profile={prefs.elementStyle === "material" && prefs.md3Profile || undefined}
      data-md3-player={prefs.elementStyle === "material" && prefs.md3Player || undefined}
      data-nothing-dots={prefs.nothingDots || undefined}
      data-no-motion={!animationsEnabled || undefined}
      data-progress-style={prefs.progressStyle}
      data-custom-font={fontFamily ? true : undefined}
      data-glass-cards={prefs.glassCards || undefined}
      data-density={prefs.uiDensity}
      data-hide-meta={prefs.hideTrackMeta || undefined}
      data-has-wallpaper={prefs.wallpaperEnabled || undefined}
      style={{
        ...(!handheld && interfaceScale !== 100 && {
          zoom: interfaceScale / 100,
          width: `${10000 / interfaceScale}vw`,
          height: `${10000 / interfaceScale}dvh`,
        }),
        "--soundy-font": fontFamily,
        "--soundy-motion": animationsEnabled ? 1 / prefs.animationSpeed : 0,
        "--soundy-theme-cover": themeCover,
        "--soundy-theme-accent": prefs.customAccent || undefined,
      } as React.CSSProperties}
    >
      <AppWallpaper preferences={prefs} suspended={effectsSuspended} />
      
      {/* 1. TOP PLAYER DOCK (MIRRORS BOTTOM DOCK: HEIGHT 56px, RADIUS 26px, #080808) */}
      {!handheld && <TopPlayerDock
        currentTrack={effectiveCurrentTrack}
        materialPlayer={prefs.elementStyle === "material" && prefs.md3Player}
        isPlaying={isPlaying}
        progressEnabled={!isFullscreenPlayerOpen}
        animated={animationsEnabled}
        duration={duration}
        isLiked={isLiked}
        isRepeat={isRepeat}
        isShuffle={isShuffle}
        isMaximized={isMaximized}
        onTogglePlay={togglePlay}
        onNext={handleNext}
        onPrev={handlePrev}
        onSeek={handleSeek}
        onToggleLike={() => toggleLike()}
        onToggleRepeat={handleToggleRepeat}
        onToggleShuffle={handleToggleShuffle}
        onVolumeChange={handleVolumeChange}
        onOpenArtist={openArtist}
        onTrackContextMenu={handleTrackContextMenu}
        onOpenFullscreen={() => setIsFullscreenPlayerOpen(true)}
        onOpenAfk={() => setIsAfkOpen(true)}
        playlistOptions={playlistMenuOptions}
        onAddToPlaylist={handlePlaylistMenuSelect}
        onOpenSearch={() => { setInitialSearchQuery(""); navigateTo("search"); }}
        onOpenQueue={openQueue}
        onMinimize={minimizeWin}
        onToggleMaximize={toggleMaximizeWin}
        onClose={closeWin}
      />}

      {/* 2. MAIN LAYOUT (CARD 1: APP SURFACE + CARD 2: SIDE SETTINGS PANEL) */}
      <main className={`main-workspace ${isSettingsOpen ? "with-side-panel" : notificationsOpen && !handheld ? "with-notifications-panel" : ""}`} inert={mobilePlayerOpen}>
        
        {/* CARD 1: MAIN APPLICATION SURFACE (26px Radius, #080808) */}
        <section className="main-card-surface" inert={handheld && isSettingsOpen}>
          {!handheld && (
            <button
              ref={notificationsTriggerRef}
              type="button"
              className={`surface-notifications-btn${notificationsOpen ? " is-active" : ""}`}
              onClick={() => {
                if (!notificationsOpen && isSettingsOpen) setIsSettingsOpen(false);
                setNotificationsOpen(open => !open);
              }}
              aria-label={hasUnreadNotifications ? "Уведомления, есть новые" : "Уведомления"}
              aria-haspopup="dialog"
              aria-expanded={notificationsOpen}
              aria-controls={notificationsOpen ? "soundy-notifications" : undefined}
              title="Уведомления"
            >
              <AppleDockBell size={19} active={notificationsOpen} />
              {hasUnreadNotifications && <span className="surface-notifications-dot" aria-hidden="true" />}
            </button>
          )}
          <div className={`surface-scroll-area${currentView === "artist" || currentView === "chat" || currentView === "userProfile" ? ` surface-scroll-area--${currentView}` : ""}`} ref={mainScrollRef}>
            <div key={currentView} className={`view-transition-container soundy-page-enter-${slideDirection}`}>
            <Suspense fallback={null}>
            {currentView === "chat" && (profileStore.isAuthenticated()
              ? <ChatView key={profileId} me={profileStore.getActiveProfile()} currentTrack={effectiveCurrentTrack}
                initialPeer={chatInitialPeer}
                onOpenUserProfile={person => {
                  setPreviousView("chat");
                  setViewedUser({ identifier: person.username || person.id, seed: person });
                  setCurrentView("userProfile");
                }}
                onTrack={track => {
                  setInitialSearchQuery([track.artist, track.title].filter(Boolean).join(" "));
                  navigateTo("search");
                }} />
              : <div className="soundy-chat-signin"><button type="button" className="btn-primary-pill" onClick={showProfilePicker}>Войти в Soundy</button></div>)}
            
            {/* VIEW 1: HOME PAGE */}
            {homeActive && (
              <div className="view-content home-view">
              <div className="home-wave-hero" data-tracks-ready={hasCoverflowTracks}>
                {!handheld && effectiveCurrentTrack.cover && (
                  <div className="home-wave-background" data-animated={animationsEnabled && !isFullscreenPlayerOpen} aria-hidden="true">
                    <LiquidBackground
                      coverUrl={effectiveCurrentTrack.cover}
                      animated={animationsEnabled && !isFullscreenPlayerOpen}
                      speed={prefs.animationSpeed}
                    />
                  </div>
                )}

                {/* Hero Header */}
                {!handheld && <div className="hero-header-row centered-hero">
                  <div className="hero-title-group centered">
                    <div className="hero-soundy-logo-badge" aria-hidden="true">
                      <img src={getAppIconSrc(prefs.appIcon)} alt="Soundy" className="hero-soundy-logo" />
                    </div>
                    <h1 className="main-headline">Добрый день</h1>
                    <p className="headline-sub">
                      Бесконечный поток треков, подобранных для тебя
                    </p>
                  </div>

                  <div className="hero-actions-group floating-actions">
                    <button 
                      className={`btn-primary-pill ${isWaveLoading ? "loading" : ""}`} 
                      onClick={() => handleStartWave()}
                      disabled={isWaveLoading}
                    >
                      {isWaveLoading ? (
                        <LoadingIndicator className="mini-spinner" size={15} />
                      ) : (
                        <svg width="11" height="12" viewBox="0 0 11 12" fill="currentColor">
                          <polygon points="1,1 10,6 1,11"/>
                        </svg>
                      )}
                      <span>{isWaveLoading ? "Подбираем..." : "Включить волну"}</span>
                    </button>
                    <button 
                      className={`btn-glass-pill ${isSettingsOpen && sideSettingsSection === "taste" ? "active" : ""}`}
                      onClick={() => {
                        setSideSettingsSection("taste");
                        openSettings();
                      }}
                      title="Настроить оттенки вкуса и волну"
                    >
                      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                        <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>
                      </svg>
                      <span>Вкус</span>
                    </button>
                    <button
                      className={`btn-glass-pill ${prefs.selectedTasteArtists.length > 0 ? "active" : ""}`}
                      onClick={() => setIsFiveArtistPickerOpen(true)}
                      title="Выбрать 5 артистов для волны, похожих и релизов"
                    >
                      <span>
                        {prefs.selectedTasteArtists.length > 0
                          ? `Артисты ${prefs.selectedTasteArtists.length}/5`
                          : "5 артистов"}
                      </span>
                    </button>
                    <button className="btn-glass-pill" onClick={() => {
                      if (playlistTracks.length > 0) {
                        const randomTrack = playlistTracks[Math.floor(Math.random() * playlistTracks.length)];
                        playTrack(randomTrack);
                      }
                    }}>
                      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                        <path d="M16 3h5v5M4 20L21 3M21 16v5h-5M15 15l6 6M4 4l5 5"/>
                      </svg>
                      <span>Перемешать</span>
                    </button>
                    <button className="btn-glass-pill" onClick={openQueue}>
                      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                        <line x1="8" y1="6" x2="21" y2="6"/>
                        <line x1="8" y1="12" x2="21" y2="12"/>
                        <line x1="8" y1="18" x2="21" y2="18"/>
                        <line x1="3" y1="6" x2="3.01" y2="6"/>
                        <line x1="3" y1="12" x2="3.01" y2="12"/>
                        <line x1="3" y1="18" x2="3.01" y2="18"/>
                      </svg>
                      <span>Очередь{upcoming.length > 0 ? ` • ${upcoming.length}` : ""}</span>
                    </button>
                  </div>
                </div>}

                {handheld ? (
                  <div className="mobile-wave-intro">
                    <HomeAudioVisualizer enabled={animationsEnabled && !isSettingsOpen && !isFullscreenPlayerOpen} playing={isPlaying} />
                    <div className="mobile-wave-caption">
                      <div><h1>Моя волна</h1><p>Музыка под твой вкус</p></div>
                      <button type="button" className="mobile-wave-play" aria-label="Включить волну"
                        disabled={isWaveLoading} onClick={() => handleStartWave()}>
                        {isWaveLoading ? <LoadingIndicator className="mini-spinner" size={22} /> : <ApplePlayIcon size={25} />}
                      </button>
                    </div>
                  </div>
                ) : <div
                  className="coverflow-stage"
                  ref={coverflowStageRef}
                  data-entering={hasCoverflowTracks && !coverflowEntered || undefined}
                  onAnimationEnd={event => {
                    if (event.target === event.currentTarget && event.animationName === "coverflowReveal") {
                      setCoverflowEntered(true);
                    }
                  }}
                >
                  <div className="coverflow-perspective">
                    {coverFlowItems.items.map((item, index) => {
                      const offset = index - coverFlowItems.centerIndex;
                      const absOffset = Math.abs(offset);
                      const isCenter = offset === 0;
                      const isPrev = offset === -1;
                      const isNext = offset === 1;

                      if (absOffset > 4) return null;

                      const rad = (offset * 24 * Math.PI) / 180;
                      const wheelX = Math.round(370 * Math.sin(rad));
                      const wheelY = Math.round(370 * (1 - Math.cos(rad)));
                      const wheelRot = offset * 17;
                      const wheelScale = isCenter ? 1.08 : absOffset === 1 ? 0.91 : absOffset === 2 ? 0.81 : absOffset === 3 ? 0.72 : 0.64;

                      return (
                        <div 
                          key={`cf-${(item.artist || "").trim().toLowerCase()}::${(item.title || "").trim().toLowerCase()}`} 
                          className={`carousel-card ${isCenter ? "active" : ""} ${isPrev ? "is-prev" : ""} ${isNext ? "is-next" : ""}`}
                          data-offset={offset}
                          style={{
                            "--abs-offset": absOffset,
                            "--wheel-x": `${wheelX}px`,
                            "--wheel-y": `${wheelY}px`,
                            "--wheel-rot": `${wheelRot}deg`,
                            "--wheel-scale": wheelScale,
                          } as React.CSSProperties}
                          {...trackActivation(() => {
                            if (isCenter) {
                              togglePlay();
                            } else if (isPrev) {
                              audioPlayer.prev(true);
                            } else if (isNext) {
                              audioPlayer.next();
                            } else {
                              const queue = audioPlayer.getQueue();
                              const qIndex = queue.findIndex(track => getTrackKey(track) === getTrackKey(item));
                              if (qIndex >= 0) void audioPlayer.playTrack(queue[qIndex], undefined, qIndex);
                              else playTrack(item, playlistTracks);
                            }
                          })}
                          onContextMenu={(e) => handleTrackContextMenu(e, item)}
                          title={`${isCenter ? (isPlaying ? "Сейчас играет: " : "На паузе: ") : isPrev ? "Предыдущий трек: " : isNext ? "Следующий трек: " : ""}${item.artist} — ${item.title}`}
                        >
                          {/* Card Artwork */}
                          <div className="card-artwork-box">
                            <CoverImage 
                              src={item.cover} 
                              alt={`${item.artist} - ${item.title}`} 
                              className="card-artwork-img" 
                              spinnerSize="md"
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                  {wheelInfoTrack?.title && (
                    <div className="wave-wheel-now-info" data-phase={wheelInfoPhase}>
                      <div className="wave-wheel-now-inner">
                        <div className="wave-wheel-now-title" title={wheelInfoTrack.title}>
                          {wheelInfoTrack.title}
                        </div>
                        <div className="wave-wheel-now-artist" title={wheelInfoTrack.artist}>
                          <TrackArtistLinks track={wheelInfoTrack} onOpenArtist={openArtist} />
                        </div>
                      </div>
                    </div>
                  )}
                </div>}

                {/* Mood Filter Pill Row */}
                <div className="home-wave-filters">
                  {handheld && <Dropdown label="Настроить волну" triggerClassName="mobile-library-tool"
                    triggerContent={<AppleDockGear size={20} />}
                    options={[
                      { value: "taste", label: "Настроить вкус" },
                      { value: "artists", label: `Выбрать артистов (${prefs.selectedTasteArtists.length}/5)` },
                    ]}
                    onChange={action => {
                      if (action === "artists") setIsFiveArtistPickerOpen(true);
                      else {
                        setSideSettingsSection("taste");
                        openSettings();
                      }
                    }} />}
                  <div className="moods-pill-row fade-edges-h">
                  {moods.map(mood => (
                    <button 
                      key={mood} 
                      className={`mood-chip ${activeMood === mood ? "active" : ""}`}
                      aria-pressed={activeMood === mood}
                      disabled={isWaveLoading}
                      onClick={() => {
                        setActiveMood(mood);
                        handleStartWave(mood);
                      }}
                    >
                      {mood}
                    </button>
                  ))}
                  </div>
                </div>
              </div>

                {/* 1. Vibe Cards under Wave (Vertical Editorial Mix Cards - Screenshot 5 inspiration) */}
                <div className="home-vibe-grid">
                  {homeMixes.map(([mood, title]) => {
                    const { covers, subtitle } = recentMixPreviews[mood] ?? toHomeMixPreview(localMixTracks[mood]);
                    return (
                    <button type="button"
                      key={mood}
                      className="home-vibe-card vibe-card-editorial"
                      onClick={() => handleStartWave(
                        mood,
                        mood === "вкус по треку" ? similarSeedArtist : undefined,
                        mood === "вкус по треку" ? currentTrack.title : undefined,
                        mood,
                      )}
                    >
                      <span className="vibe-card-covers" aria-hidden="true">
                        <span className="vibe-card-art" data-count={covers.length}>
                          {covers.map(cover =>
                            <img key={cover} src={cover} alt="" loading="lazy" onError={handleCoverError} />
                          )}
                        </span>
                        <img src={getAppIconSrc(prefs.appIcon)} className="vibe-card-logo" width="23" height="23" alt="" />
                      </span>
                      <span className="vibe-card-copy">
                        <span className="vibe-card-title">{title}</span>
                        {(subtitle || !handheld) && <span className="vibe-card-desc" title={subtitle}>{subtitle || "Собрать подборку"}</span>}
                      </span>
                      <span className="vibe-card-play-action" aria-hidden="true">
                        <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor">
                          <polygon points="6 4 20 12 6 20 6 4" />
                        </svg>
                      </span>
                    </button>
                    );
                  })}
                </div>

                {/* 2. Недавнее (4 container cards side-by-side with 5 tracks each) */}
                <div className="home-recent-section">
                  <div className="home-recent-header">
                    <h2 className="home-recent-heading">
                      <button type="button" className="home-recent-history" onClick={() => {
                        setProfileInitialTab("history");
                        navigateTo("profile");
                      }}>Недавнее <span className="home-heading-arrow" aria-hidden="true">›</span></button>
                    </h2>
                  </div>
                  <div className="home-recent-grid" ref={recentGridRef}>
                    {!homeRecent20.length && <p>Здесь появятся треки, которые ты послушаешь.</p>}
                    {Array.from({ length: Math.min(4, Math.ceil(homeRecent20.length / 5)) }, (_, colIdx) => {
                      const colTracks = homeRecent20.slice(colIdx * 5, colIdx * 5 + 5);
                      return (
                        <div key={colIdx} className="home-recent-col-card">
                          {colTracks.map((track) => {
                            const rKey = getTrackKey(track);
                            const isCurr = currentTrack && getTrackKey(currentTrack) === rKey;
                            return (
                              <div 
                                key={rKey} 
                                data-recent-key={rKey}
                                className={`home-recent-row ${isCurr ? "is-playing" : ""}`}
                                {...trackActivation(() => playTrack(track, homeRecent20))}
                                onContextMenu={(e) => handleTrackContextMenu(e, track)}
                              >
                                <div className="recent-row-cover-box">
                                  <CoverImage 
                                    src={track.cover}
                                    alt="" 
                                    className="recent-row-img" 
                                    spinnerSize="sm" 
                                  />
                                  <CoverBeatVisualizer className="recent-row-equalizer" active={Boolean(isCurr && isPlaying)} />
                                </div>
                                <div className="recent-row-info">
                                  <div className="recent-row-title" title={track.title}>{track.title}</div>
                                  <div className="recent-row-artist" title={track.artist}><TrackArtistLinks track={track} onOpenArtist={openArtist} /></div>
                                </div>
                                <div className="recent-row-right">
                                  <div className="recent-row-quick-actions">
                                    <button
                                      type="button"
                                      className="recent-row-quick-btn"
                                      aria-label="Добавить в очередь"
                                      title="В очередь"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        audioPlayer.appendQueue([track]);
                                        showToast("Добавлено в очередь");
                                      }}
                                    >
                                      <ContextMenuQueueIcon size={14} />
                                    </button>
                                    <button
                                      type="button"
                                      className={`recent-row-quick-btn ${profileStore.isLiked(track) ? "is-liked" : ""}`}
                                      aria-label={profileStore.isLiked(track) ? "Убрать из любимого" : "В любимое"}
                                      title={profileStore.isLiked(track) ? "Убрать из любимого" : "В любимое"}
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        toggleLike(track);
                                      }}
                                    >
                                      <AppleHeartIcon size={14} liked={profileStore.isLiked(track)} />
                                    </button>
                                  </div>
                                  {track.duration && <span className="recent-row-dur">{track.duration}</span>}
                                  <button 
                                    className="recent-row-more" 
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleTrackContextMenu(e, track);
                                    }}
                                    title="Меню"
                                  >
                                    ⋮
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* 3. Релизы (Horizontal Shelf) */}
                <div className="shelf-section">
                  <div className="section-header">
                    <h2 className="section-title">Релизы</h2>
                  </div>
                  <ShelfScrollRow>
                    {(releasesTracks.length > 0 ? releasesTracks : HOME_RELEASES).map((rel: any, i: number) => {
                      const relKey = getTrackKey(rel);
                      const isRelPlaying = Boolean(currentTrack && getTrackKey(currentTrack) === relKey && isPlaying);
                      return (
                      <div 
                        key={rel.id || i} 
                        className={`shelf-item-card ${isRelPlaying ? "is-playing" : ""}`} 
                        onClick={() => {
                          if (rel.audioUrl || rel.source) {
                            playTrack(rel, releasesTracks);
                          } else {
                            openArtist(rel.artist.split(',')[0].trim());
                          }
                        }}
                        onContextMenu={(e) => handleTrackContextMenu(e, rel)}
                      >
                        <div className="item-artwork-box">
                          <CoverImage 
                            src={rel.cover || rel.coverUrl} 
                            alt={`${rel.artist} - ${rel.title}`} 
                            className="artwork-img" 
                            spinnerSize="sm"
                          />
                          <CoverBeatVisualizer className="cover-hover-eq" active={isRelPlaying} />
                        </div>
                        <div className="item-info">
                          <div className="item-title" title={rel.title}>{rel.title}</div>
                          <div className="item-subtitle" title={rel.artist}>
                            <TrackArtistLinks track={rel} onOpenArtist={openArtist} />{rel.year ? ` · ${rel.year}` : ""}
                          </div>
                        </div>
                      </div>
                      );
                    })}
                  </ShelfScrollRow>
                </div>

                {/* 4. Похоже на (with tags and items) */}
                <div className="shelf-section" ref={similarSection.ref}>
                  <div className="section-header similar-section-header">
                    <h2 className="section-title">{"\u041f\u043e\u0445\u043e\u0436\u0435 \u043d\u0430"}</h2>
                    <span className="similar-current-artist" title={currentTrack.artist}><TrackArtistLinks track={currentTrack} onOpenArtist={openArtist} /></span>
                  </div>
                  <ShelfScrollRow>
                    {visibleSimilarItems.map((item) => {
                        const relatedTrack = similarHomeTrackQueue.find((track) => track.id === item.id);
                        return (
                          <div
                            key={item.id}
                            className={`shelf-item-card ${item.type === "artist" ? "soundy-artist-shelf-card" : ""}`}
                            onClick={() => {
                              if (item.type === "artist") {
                                openArtist(item.title, currentTrack.source || "ym");
                              } else if (relatedTrack) {
                                playTrack(relatedTrack, similarHomeTrackQueue);
                              }
                            }}
                            onContextMenu={(event) => {
                              if (item.type === "track" && relatedTrack) handleTrackContextMenu(event, relatedTrack);
                            }}
                          >
                            <div className={`item-artwork-box ${item.type === "artist" ? "soundy-artist-avatar-wrap" : ""}`}>
                              <CoverImage
                                src={item.cover}
                                alt={item.title}
                                className={`artwork-img ${item.type === "artist" ? "soundy-artist-avatar-img" : ""}`}
                                spinnerSize="sm"
                              />
                            </div>
                            <div className={`item-info ${item.type === "artist" ? "center-info" : ""}`}>
                              <div className="item-title" title={item.title}>{item.title}</div>
                              <div className="item-subtitle">{item.type === "artist" ? item.followers : <TrackArtistLinks track={{ artist: item.artist || "", source: item.source }} onOpenArtist={openArtist} />}</div>
                            </div>
                          </div>
                        );
                      })}
                    </ShelfScrollRow>
                </div>
                {/* 5. Чарты (Top tracks and Top artists) */}
                <div className="home-charts-slot">
                  <Suspense fallback={null}>
                    <WorldChartsSection
                      onPlayTrack={(track, queue) => playTrack(track as Track, queue as Track[])}
                      onOpenArtist={(artist) => openArtist(artist, "ym")}
                      onOpenPlaylist={(playlist) => openPlaylist({
                        id: playlist.id,
                        title: playlist.title,
                        author: playlist.author,
                        trackCount: playlist.trackCount,
                        duration: playlist.duration,
                        description: playlist.description,
                        cover: playlist.cover,
                        tracks: playlist.tracks as Track[],
                      })}
                    />
                  </Suspense>
                </div>
              </div>
            )}

            {/* VIEW: BROWSE / EXPLORE */}
            {currentView === "browse" && (
              <div className="view-content browse-view">
                <div className="hero-header-row">
                  <div className="hero-title-group">
                    <h1 className="main-headline">Обзор</h1>
                    <p className="headline-sub">
                      Ожидаемые релизы • Чарты • Новые подборки
                    </p>
                  </div>
                </div>

                {/* 1. MINIMALIST PRE-SAVES (Скоро выйдет) */}
                {handheld && <Suspense fallback={null}>
                  <WorldChartsSection
                    onPlayTrack={(track, queue) => playTrack(track as Track, queue as Track[])}
                    onOpenArtist={artist => openArtist(artist, "ym")}
                    onOpenPlaylist={playlist => openPlaylist({ ...playlist, tracks: playlist.tracks as Track[] })}
                  />
                </Suspense>}

                {presaveReleases.length > 0 && (
                  <div className="presave-section">
                    <div className="section-header">
                      <div className="section-header-titles">
                        <h2 className="section-title">Скоро выйдет</h2>
                        <p className="section-subtitle">Ближайшие релизы артистов из вашей музыки</p>
                      </div>
                    </div>

                    <div className="presave-minimal-grid">
                      {presaveReleases.map((item) => {
                        const isSaved = presavedIds.includes(item.id);
                        return (
                          <div 
                            key={item.id} 
                            className="presave-minimal-item"
                            onClick={() => openArtist(item.artist.split(",")[0].trim(), "ym")}
                          >
                            <div className="presave-art-wrap">
                              <img 
                                src={item.cover} 
                                alt={item.title} 
                                className="presave-art-img"
                                loading="lazy"
                              />
                              <button
                                className={`presave-bookmark-btn ${isSaved ? "active" : ""}`}
                                onClick={(e) => togglePresave(item.id, e)}
                                title={isSaved ? "Пресейв сохранен" : "Сохранить релиз"}
                              >
                                {isSaved ? (
                                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round">
                                    <polyline points="20 6 9 17 4 12" />
                                  </svg>
                                ) : (
                                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                                    <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" />
                                  </svg>
                                )}
                              </button>
                            </div>

                            <div className="presave-meta">
                              <span className="presave-date-label">
                                {formatPresaveDate(item.date)}
                              </span>
                              <div className="presave-title" title={item.title}>
                                {item.title}
                              </div>
                              <div 
                                className="presave-artist"
                              >
                                <TrackArtistLinks track={{ ...item, source: "ym" }} onOpenArtist={openArtist} />
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {releasesTracks.length > 0 && (
                  <div className="shelf-section">
                    <div className="section-header">
                      <h2 className="section-title">Актуальные релизы</h2>
                    </div>
                    <ShelfScrollRow>
                      {releasesTracks.map((track, i) => (
                        <div 
                          key={track.id || i} 
                          className="shelf-item-card" 
                          {...trackActivation(() => playTrack(track, releasesTracks))}
                          onContextMenu={(e) => handleTrackContextMenu(e, track)}
                        >
                          <div className="item-artwork-box">
                            <CoverImage 
                              src={track.cover} 
                              alt={`${track.artist} - ${track.title}`} 
                              className="artwork-img" 
                              spinnerSize="sm"
                            />
                          </div>
                          <div className="item-info">
                            <div className="item-title">{track.title}</div>
                            <div className="item-subtitle"><TrackArtistLinks track={track} onOpenArtist={openArtist} /></div>
                          </div>
                        </div>
                      ))}
                    </ShelfScrollRow>
                  </div>
                )}

                {modernTracks.length > 0 && (
                  <div className="shelf-section">
                    <div className="section-header">
                      <h2 className="section-title">Современное</h2>
                    </div>
                    <ShelfScrollRow>
                      {modernTracks.map((track, i) => (
                        <div 
                          key={track.id || i} 
                          className="shelf-item-card" 
                          {...trackActivation(() => playTrack(track, modernTracks))}
                          onContextMenu={(e) => handleTrackContextMenu(e, track)}
                        >
                          <div className="item-artwork-box">
                            <CoverImage 
                              src={track.cover} 
                              alt={`${track.artist} - ${track.title}`} 
                              className="artwork-img" 
                              spinnerSize="sm"
                            />
                          </div>
                          <div className="item-info">
                            <div className="item-title">{track.title}</div>
                            <div className="item-subtitle"><TrackArtistLinks track={track} onOpenArtist={openArtist} /></div>
                          </div>
                        </div>
                      ))}
                    </ShelfScrollRow>
                  </div>
                )}

                {playlists.length > 0 && (
                  <div className="shelf-section">
                    <div className="section-header">
                      <h2 className="section-title">Подборки и плейлисты</h2>
                    </div>
                    <ShelfScrollRow>
                      {playlists.map(renderPlaylistCard)}
                    </ShelfScrollRow>
                  </div>
                )}
              </div>
            )}

            {/* VIEW 2: ARTIST PAGE */}
            {currentView === "artist" && (
              <div className="view-content artist-view">
                <ArtistView
                  key={artistPage?.info.id || selectedArtist.name}
                  artist={selectedArtist}
                  isLoading={isArtistLoading}
                  unavailable={artistUnavailable}
                  popularTracks={artistPage?.top ?? []}
                  catalogOnly={artistPage?.catalogOnly ?? false}
                  releases={artistPage?.releases ?? []}
                  appearances={artistPage?.appearances ?? []}
                  upcoming={artistPage?.upcoming ?? []}
                  similarArtists={artistPage?.related ?? []}
                  savedReleaseIds={presavedIds}
                  currentTrackId={currentTrack.id}
                  isPlaying={isPlaying}
                  onPlayTrack={(track, queue) => playTrack(track as Track, queue)}
                  onTogglePlay={togglePlay}
                  onQueueTracks={tracks => {
                    if (profileStore.getAccountId() !== profileId || !profileStore.isAuthenticated()) return;
                    audioPlayer.appendQueue(tracks);
                    showToast("Треки добавлены в очередь");
                  }}
                  onToggleLike={toggleLike}
                  isLiked={track => profileStore.isLiked(track)}
                  onToggleFollow={toggleFollowArtist}
                  onStartWave={() => handleStartWave(undefined, selectedArtist.name)}
                  onOpenArtist={openArtist}
                  onOpenRelease={release => void handleOpenRelease(release)}
                  onTogglePresave={togglePresave}
                  onTrackContextMenu={handleTrackContextMenu}
                  onRetry={() => {
                    const origin = artistOrigin.current;
                    if (origin) void openArtist(origin.name, origin.source, origin.context);
                  }}
                  onBack={goBack}
                />
              </div>
            )}

            {currentView === "album" && selectedAlbum && (
              <section className="view-content playlist-view artist-album-page" aria-labelledby="artist-album-title">
                <div className="subpage-topbar">
                  <button type="button" className="btn-circular-back" onClick={closeAlbum} aria-label="Назад к артисту">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" aria-hidden="true">
                      <polyline points="15 18 9 12 15 6" />
                    </svg>
                  </button>
                </div>
                <header className="playlist-hero-container">
                  <div className="playlist-cover-pod">
                    <img
                      className="playlist-large-cover"
                      src={selectedAlbum.release.cover || selectedAlbum.release.img || "/assets/placeholder.png"}
                      alt=""
                      onError={handleCoverError}
                    />
                  </div>
                  <div className="playlist-meta-col">
                    <h1 className="playlist-main-title" id="artist-album-title">{selectedAlbum.release.title}</h1>
                    <div className="playlist-author-row">
                      <span className="author-name">{selectedAlbum.release.artist || selectedArtist.name}</span>
                    </div>
                  </div>
                </header>
                {selectedAlbum.loading ? (
                  <p className="artist-album-status" role="status">Загружаем треки…</p>
                ) : selectedAlbum.tracks.length ? (
                  <>
                    <div className="playlist-actions-toolbar">
                      <div className="actions-left-group">
                        <button type="button" className="btn-primary-pill"
                          onClick={() => playTrack(selectedAlbum.tracks[0], selectedAlbum.tracks)}>
                          <svg width="11" height="12" viewBox="0 0 11 12" fill="currentColor" aria-hidden="true">
                            <polygon points="1,1 10,6 1,11" />
                          </svg>
                          Слушать всё
                        </button>
                      </div>
                    </div>
                    <ol className="artist-album-tracks" aria-label="Треки релиза">
                      {selectedAlbum.tracks.map((track, index) => (
                        <li key={JSON.stringify([track.source, track.id, index])}
                          onContextMenu={event => handleTrackContextMenu(event, track)}>
                          <button type="button" className="artist-album-play-track" onClick={() => playTrack(track, selectedAlbum.tracks)}
                            aria-label={"Слушать: " + track.title} title={track.title}>
                            <span className="artist-album-index">{index + 1}</span>
                            <span className="artist-album-track-name">{track.title}<small>{track.artist}</small></span>
                          </button>
                          <TrackRowDetails track={track} onMenu={event => handleTrackContextMenu(event, track)} />
                        </li>
                      ))}
                    </ol>
                  </>
                ) : (
                  <div className="artist-album-status">
                    <p role="status">Не удалось загрузить треки этого релиза.</p>
                    <button type="button" className="btn-primary-pill"
                      onClick={() => void handleOpenRelease(selectedAlbum.release)}>Повторить</button>
                  </div>
                )}
              </section>
            )}

            {/* VIEW 3: PLAYLIST VIEW */}
            {currentView === "playlist" && (
              <div className="view-content playlist-view">
                
                {/* Single Clean Back Navigation */}
                <div className="subpage-topbar">
                  <button className="btn-circular-back" onClick={goBack} aria-label="Назад">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4">
                      <polyline points="15 18 9 12 15 6"/>
                    </svg>
                  </button>
                </div>

                {/* Playlist Hero Info Header */}
                <div className="playlist-hero-container">
                  <div className="playlist-cover-pod">
                    <img 
                      src={selectedPlaylist.cover || "/assets/placeholder.png"} 
                      alt="" 
                      className="playlist-large-cover" 
                      onError={handleCoverError} 
                    />
                  </div>

                  <div className="playlist-meta-col">
                    <h1 className="playlist-main-title">{selectedPlaylist.title}</h1>
                    <div className="playlist-author-row">
                      <span className="author-name">{selectedPlaylist.author}</span>
                      <span className="author-arrow">›</span>
                    </div>
                    <p className="playlist-stats-text">
                      Плейлист • {selectedPlaylist.trackCount} песен • {selectedPlaylist.duration}
                    </p>
                    <p className="playlist-desc-text">
                      {selectedPlaylist.description}
                    </p>
                  </div>
                </div>

                {/* Playlist Action Bar */}
                <div className="playlist-actions-toolbar">
                  <div className="actions-left-group">
                    <button className="btn-primary-pill" onClick={() => {
                      if (playlistTracks.length > 0) playTrack(playlistTracks[0], playlistTracks);
                    }}>
                      <svg width="11" height="12" viewBox="0 0 11 12" fill="currentColor">
                        <polygon points="1,1 10,6 1,11"/>
                      </svg>
                      <span>Слушать все</span>
                    </button>
                    <button className="btn-glass-icon" onClick={() => {
                      if (playlistTracks.length > 0) {
                        const rand = playlistTracks[Math.floor(Math.random() * playlistTracks.length)];
                        playTrack(rand, playlistTracks);
                      }
                    }} aria-label="Перемешать">
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                        <path d="M16 3h5v5M4 20L21 3M21 16v5h-5M15 15l6 6M4 4l5 5"/>
                      </svg>
                    </button>
                    <button className="btn-glass-icon playlist-legacy-action" aria-label="Нравится">
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                        <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/>
                      </svg>
                    </button>
                    <button className="btn-glass-icon playlist-legacy-action" aria-label="Добавить">
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                        <line x1="12" y1="5" x2="12" y2="19"/>
                        <line x1="5" y1="12" x2="19" y2="12"/>
                      </svg>
                    </button>
                    <button className="btn-glass-icon playlist-legacy-action" aria-label="Скачать">
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                        <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"/>
                      </svg>
                    </button>
                  </div>

                  <div className="actions-right-group">
                    <form role="search" onSubmit={event => event.preventDefault()} className="search-filter-box">
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <circle cx="11" cy="11" r="8"/>
                        <line x1="21" y1="21" x2="16.65" y2="16.65"/>
                      </svg>
                      <input 
                        type="text" 
                        placeholder="Поиск по плейлисту"
                        aria-label="Поиск по плейлисту"
                        inputMode="search" 
                        className="search-inner-input"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                      />
                    </form>
                  </div>
                </div>

                {/* Playlist Table Header */}
                <div className="table-header-row">
                  <div className="th-col th-num">#</div>
                  <div className="th-col th-art"></div>
                  <div className="th-col th-title">Название</div>
                  <div className="th-col th-time">Время</div>
                  <div className="th-col th-actions"></div>
                </div>

                {/* Playlist Tracks List */}
                <div className="clean-tracklist">
                  {playlistFilter && !visiblePlaylistTracks.length && <p className="playlist-filter-empty">В плейлисте ничего не найдено</p>}
                  {visiblePlaylistTracks.map(track => (
                    <div 
                      key={track.num || track.title} 
                      className="track-row" 
                      {...trackActivation(() => playTrack(track, playlistTracks))}
                      onContextMenu={(e) => handleTrackContextMenu(e, track)}
                    >
                      <div className="col-num">
                        <span className="index-num">{track.num}</span>
                        <button className="pure-play-icon" aria-label="Воспроизвести">
                          <svg width="12" height="12" viewBox="0 0 11 12" fill="currentColor">
                            <polygon points="1,1 10,6 1,11"/>
                          </svg>
                        </button>
                      </div>

                      <div className="col-art">
                        <img 
                          src={track.cover || "/assets/placeholder.png"} 
                          alt="" 
                          className="track-mini-art" 
                          onError={handleCoverError} 
                          loading="lazy" 
                        />
                      </div>

                      <div className="col-main">
                        {handheld
                          ? <button type="button" className="track-title-text mobile-playlist-track-title">{track.title}</button>
                          : <div className="track-title-text">{track.title}</div>}
                        <div className="track-artist-text"><TrackArtistLinks track={track} onOpenArtist={openArtist} /></div>
                      </div>

                      <div className="col-time">{track.duration}</div>

                      <div className="col-actions">
                        <button className="btn-row-action" onClick={(e) => { e.stopPropagation(); toggleLike(track); }} aria-label="Лайк">
                          <svg width="14" height="14" viewBox="0 0 24 24" fill={profileStore.isLiked(track) ? "#ff2d55" : "none"} stroke={profileStore.isLiked(track) ? "#ff2d55" : "currentColor"} strokeWidth="2">
                            <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/>
                          </svg>
                        </button>
                        <button type="button" className="mobile-track-menu" aria-label={`Меню трека: ${track.title}`}
                          onClick={event => handleTrackContextMenu(event, track)}>⋯</button>
                      </div>
                    </div>
                  ))}
                </div>

              </div>
            )}

            {/* VIEW 4: DEDICATED SEARCH VIEW (IMAGE 1 & 2 MATCH) */}
            {currentView === "search" && (
              <SearchView
                key={profileId}
                handheld={handheld}
                historyKey={accountStorageKey("search-history", profileId)}
                playlists={playlists}
                onOpenPlaylist={openPlaylist}
                initialQuery={initialSearchQuery}
                currentTrackId={currentTrack.id}
                currentTrackSource={currentTrack.source}
                onTogglePlay={togglePlay}
                isPlaying={isPlaying}
                onPlayTrack={(t, q) => playTrack(t as any, q as any)}
                onOpenArtist={openArtist}
                onTrackContextMenu={handleTrackContextMenu}
              />
            )}

            {/* VIEW 5: USER PROFILE VIEW (FULL PROFILE SYSTEM) */}
            {currentView === "profile" && (
              <ProfileView
                key={profileInitialTab}
                initialTab={profileInitialTab}
                currentTrack={effectiveCurrentTrack}
                isPlaying={isPlaying}
                onTogglePlay={togglePlay}
                onPlayTrack={playTrack}
                onCreatePlaylist={() => setIsCreatePlaylistOpen(true)}
                onOpenArtist={openArtist}
                onTrackContextMenu={handleTrackContextMenu}
                recentTracks={recentlyPlayed}
                likedTracks={likedTracks}
                savedArtists={savedArtists}
                onOpenPlaylist={id => { const playlist = playlists.find(item => item.id === id); if (playlist) openPlaylist(playlist); }}
                onOpenAuth={showProfilePicker}
                onOpenSettings={handheld ? section => { setSideSettingsSection(section); openSettings(); } : undefined}
              />
            )}

            {currentView === "userProfile" && viewedUser && (
              <UserProfileView
                identifier={viewedUser.identifier}
                seed={viewedUser.seed}
                me={profileStore.getActiveProfile()}
                myArtists={[
                  ...savedArtists.map(a => a.name),
                  ...likedTracks.flatMap(t => t.artist.split(/,|&|\bfeat\.?|\bft\.?/i)),
                  ...recentlyPlayed.flatMap(t => t.artist.split(/,|&|\bfeat\.?|\bft\.?/i)),
                  ...(effectiveCurrentTrack?.artist ? effectiveCurrentTrack.artist.split(/,|&|\bfeat\.?|\bft\.?/i) : []),
                ]}
                myTrackKeys={[...likedTracks, ...recentlyPlayed, ...(effectiveCurrentTrack ? [effectiveCurrentTrack] : [])]
                  .map(t => `${t.title} ${t.artist}`.toLowerCase().replace(/[^a-zа-яё0-9]+/gi, " ").trim())}
                artistAvatars={artistAvatars}
                onBack={() => setCurrentView(previousView === "userProfile" ? "chat" : previousView)}
                onMessageUser={person => {
                  setChatInitialPeer(person);
                  setCurrentView("chat");
                }}
                onOpenArtist={(artistName, source) => openArtist(artistName, source)}
                onPlayTrack={(t, q) => playTrack(t, q)}
              />
            )}


              {/* VIEW 5: LIBRARY VIEW */}
            {currentView === "library" && (
              <div className="view-content library-view">
                
                {handheld ? (
                  <div className="mobile-library-tools">
                    <div className="mobile-library-tools-row">
                      <div className="mobile-library-tool-group">
                        <button type="button" className="mobile-library-tool" aria-label="Сортировать плейлисты по названию"
                          aria-pressed={sortLibrary} onClick={() => setSortLibrary(value => !value)}>
                          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
                            <path d="M7 4v16m-4-4 4 4 4-4m6 4V4m-4 4 4-4 4 4" />
                          </svg>
                        </button>
                        <button type="button" className="mobile-library-tool" aria-label="Поиск по медиатеке"
                          aria-expanded={librarySearchOpen} onClick={() => {
                            setLibrarySearchOpen(open => !open);
                            setLibraryFilter("");
                            setLibraryTab("playlists");
                          }}><AppleDockSearch size={20} /></button>
                      </div>
                      <Dropdown label="Добавить в медиатеку" placeholder="Добавить"
                        options={[
                          { value: "playlist", label: "Создать плейлист" },
                          { value: "file", label: "Загрузить аудиофайл" },
                          { value: "folder", label: "Добавить папку" },
                          { value: "link", label: "Импорт по ссылке" },
                        ]}
                        onChange={value => {
                          switch (value) {
                            case "playlist": setIsCreatePlaylistOpen(true); break;
                            case "file": trackFileInputRef.current?.click(); break;
                            case "folder": folderInputRef.current?.click(); break;
                            case "link": setIsImportLinkOpen(true); break;
                          }
                        }} />
                    </div>
                    {pinnedPlaylists.length > 0 && <Dropdown label="Закреплённые плейлисты" placeholder="Закреплённые"
                      options={pinnedPlaylists.map(list => ({ value: list.id, label: list.title }))}
                      onChange={id => {
                        const list = pinnedPlaylists.find(item => item.id === id);
                        if (list) openPlaylist(list);
                      }} />}
                    {librarySearchOpen && <input className="mobile-library-search" aria-label="Найти плейлист"
                      placeholder="Найти плейлист" value={libraryFilter} onChange={event => {
                        setLibraryTab("playlists");
                        setLibraryFilter(event.target.value);
                      }} />}
                  </div>
                ) : <div className="library-header-row">
                  <div className="library-title-group">
                    <h1 className="main-headline">Медиатека</h1>
                    <p className="headline-sub">Ваши плейлисты, любимые треки и сохранённые артисты</p>
                  </div>

                  <div className="library-actions-group">
                    <button className="btn-primary-pill" onClick={() => trackFileInputRef.current?.click()} title="Загрузить локальные аудиофайлы">
                      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                        <line x1="12" y1="5" x2="12" y2="19"/>
                        <line x1="5" y1="12" x2="19" y2="12"/>
                      </svg>
                      <span>Загрузить трек</span>
                    </button>
                    <button className="btn-glass-pill" onClick={() => folderInputRef.current?.click()} title="Сканировать папку с музыкой">
                      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/>
                      </svg>
                      <span>Добавить папку</span>
                    </button>
                    <button className="btn-glass-pill" onClick={() => setIsCreatePlaylistOpen(true)} title="Создать новый плейлист">
                      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <line x1="12" y1="5" x2="12" y2="19"/>
                        <line x1="5" y1="12" x2="19" y2="12"/>
                      </svg>
                      <span>Создать плейлист</span>
                    </button>
                    <button className="btn-glass-pill" onClick={() => setIsImportLinkOpen(true)} title="Импортировать трек по ссылке">
                      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/>
                        <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>
                      </svg>
                      <span>Импорт по ссылке</span>
                    </button>
                  </div>
                </div>}

                {/* Library Subnav Tabs */}
                <div className="library-tabs-row">
                  <button className={`lib-tab ${libraryTab === 'all' ? 'active' : ''}`} onClick={() => setLibraryTab('all')}>Все</button>
                  <button className={`lib-tab ${libraryTab === 'playlists' ? 'active' : ''}`} onClick={() => setLibraryTab('playlists')}>Плейлисты</button>
                  <button className={`lib-tab ${libraryTab === 'favorites' ? 'active' : ''}`} onClick={() => setLibraryTab('favorites')}>Любимые треки</button>
                  <button className={`lib-tab ${libraryTab === 'downloaded' ? 'active' : ''}`} onClick={() => setLibraryTab('downloaded')}>Скачанные треки</button>
                  <button className={`lib-tab ${libraryTab === 'artists' ? 'active' : ''}`} onClick={() => setLibraryTab('artists')}>Артисты</button>
                </div>
                {/* 1. PLAYLISTS SECTION (Show for 'all' and 'playlists') */}
                {(libraryTab === 'all' || libraryTab === 'playlists') && (
                  <div className="library-section">
                    <div className="section-header">
                      <h2 className="section-title">Плейлисты <span className="counter-badge">{playlists.length}</span></h2>
                    </div>

                    <div className="library-grid-shelf">
                      {handheld && !libraryFilter.trim() && <>
                        <button type="button" className="shelf-item-card mobile-library-card" onClick={() => setLibraryTab("favorites")}>
                          <span className="create-artwork-box"><AppleHeartIcon size={34} liked /></span>
                          <span className="item-info"><span className="item-title">Любимые</span><span className="item-subtitle">{likedTracks.length} треков</span></span>
                        </button>
                        <button type="button" className="shelf-item-card mobile-library-card" onClick={() => setLibraryTab("downloaded")}>
                          <span className="create-artwork-box">
                            <svg width="33" height="33" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
                              <path d="M12 3v12m-5-5 5 5 5-5M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4" />
                            </svg>
                          </span>
                          <span className="item-info"><span className="item-title">Скачанные</span><span className="item-subtitle">{localTracks.length} треков</span></span>
                        </button>
                      </>}
                      {!handheld && <div className="shelf-item-card" onClick={() => setIsCreatePlaylistOpen(true)} title="Создать плейлист">
                        <div className="create-artwork-box">
                          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                            <line x1="12" y1="5" x2="12" y2="19"/>
                            <line x1="5" y1="12" x2="19" y2="12"/>
                          </svg>
                        </div>
                        <div className="item-info">
                          <div className="item-title">Создать плейлист</div>
                          <div className="item-subtitle">Новая подборка</div>
                        </div>
                      </div>}
                      {handheld && libraryFilter.trim() && visibleLibraryPlaylists.length === 0 && <p className="playlist-filter-empty">Плейлисты не найдены</p>}
                      {visibleLibraryPlaylists.map(renderPlaylistCard)}
                    </div>
                  </div>
                )}

                {/* 2. FAVORITES SECTION (Show for 'favorites') */}
                {libraryTab === 'favorites' && (
                  <div className="library-section">
                    <div className="section-header">
                      <h2 className="section-title">Любимые треки <span className="counter-badge">{likedTracks.length}</span></h2>
                    </div>

                    {likedTracks.length === 0 ? (
                      <div className="library-empty-state">
                        <div className="library-empty-icon">
                          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                            <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/>
                          </svg>
                        </div>
                        <div className="library-empty-title">У вас пока нет любимых треков</div>
                        <div className="library-empty-sub">Ставьте лайки трекам во время прослушивания, чтобы они появились здесь.</div>
                      </div>
                    ) : (
                      <div className="clean-tracklist">
                        {likedTracks.map((track, idx) => (
                          <div 
                            key={`${track.id || track.title}-${idx}`} 
                            className="track-row" 
                            {...trackActivation(() => playTrack(track, likedTracks))}
                            onContextMenu={(e) => handleTrackContextMenu(e, track)}
                          >
                            <div className="col-num">
                              <span className="index-num">{idx + 1}</span>
                              <button className="pure-play-icon" aria-label="Воспроизвести">
                                <svg width="12" height="12" viewBox="0 0 11 12" fill="currentColor">
                                  <polygon points="1,1 10,6 1,11"/>
                                </svg>
                              </button>
                            </div>

                            <div className="col-art">
                              <img 
                                src={track.cover || "/assets/placeholder.png"} 
                                alt="" 
                                className="track-mini-art" 
                                onError={handleCoverError} 
                                loading="lazy" 
                              />
                            </div>

                            <div className="col-main">
                              <div className="track-title-text">{track.title}</div>
                              <div className="track-artist-text"><TrackArtistLinks track={track} onOpenArtist={openArtist} /></div>
                            </div>

                            <div className="col-source">
                              <SourceBadge source={track.source} size={15} />
                            </div>

                            <div className="col-time">{track.duration}</div>

                            <div className="col-actions">
                              <button className="btn-row-action" onClick={(e) => { e.stopPropagation(); toggleLike(track); }} aria-label="Лайк">
                                <svg width="14" height="14" viewBox="0 0 24 24" fill="#ff2d55" stroke="#ff2d55" strokeWidth="2">
                                  <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/>
                                </svg>
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* 3. DOWNLOADED / LOCAL TRACKS SECTION (Show for 'all' and 'downloaded') */}
                {(libraryTab === 'all' ? localTracks.length > 0 : libraryTab === 'downloaded') && (
                  <div className="library-section">
                    <div className="section-header">
                      <h2 className="section-title">Скачанные и локальные треки <span className="counter-badge">{localTracks.length}</span></h2>
                      {localTracks.length > 0 && (
                        <button className="btn-glass-pill" style={{ height: "30px", fontSize: "12px" }} onClick={() => trackFileInputRef.current?.click()}>
                          + Добавить файлы
                        </button>
                      )}
                    </div>

                    {localTracks.length === 0 ? (
                      <div className="library-empty-state">
                        <div className="library-empty-icon">
                          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
                            <polyline points="17 8 12 3 7 8"/>
                            <line x1="12" y1="3" x2="12" y2="15"/>
                          </svg>
                        </div>
                        <div className="library-empty-title">Нет скачанных треков</div>
                        <div className="library-empty-sub">Вы можете загрузить треки со своего компьютера или добавить целую папку с музыкой.</div>
                        <div style={{ display: "flex", gap: "10px" }}>
                          <button className="btn-primary-pill" onClick={() => trackFileInputRef.current?.click()}>
                            + Загрузить трек
                          </button>
                          <button className="btn-glass-pill" onClick={() => folderInputRef.current?.click()}>
                            Добавить папку
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="clean-tracklist">
                        {localTracks.map((track, idx) => (
                          <div 
                            key={`${track.id}-${idx}`} 
                            className="track-row" 
                            {...trackActivation(() => playTrack(track, localTracks))}
                            onContextMenu={(e) => handleTrackContextMenu(e, track)}
                          >
                            <div className="col-num">
                              <span className="index-num">{idx + 1}</span>
                              <button className="pure-play-icon" aria-label="Воспроизвести">
                                <svg width="12" height="12" viewBox="0 0 11 12" fill="currentColor">
                                  <polygon points="1,1 10,6 1,11"/>
                                </svg>
                              </button>
                            </div>

                            <div className="col-art">
                              <img 
                                src={track.cover || "/assets/placeholder.png"} 
                                alt="" 
                                className="track-mini-art" 
                                onError={handleCoverError} 
                                loading="lazy" 
                              />
                            </div>

                            <div className="col-main">
                              <div className="track-title-text">{track.title}</div>
                              <div className="track-artist-text"><TrackArtistLinks track={track} onOpenArtist={openArtist} /></div>
                            </div>

                            <div className="col-source">
                              <SourceBadge source={track.source} size={15} />
                            </div>

                            <div className="col-time">{track.duration}</div>

                            <div className="col-actions">
                              <button className="btn-row-action" onClick={(e) => { e.stopPropagation(); toggleLike(track); setLocalTracks([...localTracks]); }} aria-label="Лайк">
                                <svg width="14" height="14" viewBox="0 0 24 24" fill={profileStore.isLiked(track) ? "#ff2d55" : "none"} stroke={profileStore.isLiked(track) ? "#ff2d55" : "currentColor"} strokeWidth="2">
                                  <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/>
                                </svg>
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* 4. ARTISTS SECTION (Show for 'all' and 'artists') */}
                {(libraryTab === 'all' || libraryTab === 'artists') && (
                  <div className="library-section">
                    <div className="section-header">
                      <h2 className="section-title">Артисты <span className="counter-badge">{savedArtists.length}</span></h2>
                      <span className="sub-link-muted">Сохранённые профили</span>
                    </div>

                    {savedArtists.length === 0 ? (
                      <div className="library-empty-state">
                        <div className="library-empty-icon">
                          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                            <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/>
                            <circle cx="12" cy="7" r="4"/>
                          </svg>
                        </div>
                        <div className="library-empty-title">У вас пока нет сохранённых артистов</div>
                        <div className="library-empty-sub">Нажмите на сердечко на странице любого исполнителя, чтобы подписаться на него.</div>
                      </div>
                    ) : (
                      <div className="library-grid-shelf">
                        {savedArtists.map((artist) => (
                          <div 
                            key={artist.name} 
                            className="shelf-item-card" 
                            onClick={() => openArtist(artist.name, artist.source)}
                            title={`Открыть профиль ${artist.name}`}
                          >
                            <div className="item-artwork-box artist-avatar-box">
                              <img 
                                src={artist.avatar || "/assets/placeholder.png"} 
                                alt={artist.name} 
                                className="artwork-img round-avatar" 
                                onError={handleCoverError} 
                                loading="lazy" 
                              />
                            </div>
                            <div className="item-info">
                              <div className="item-title">{artist.name}</div>
                              <div className="item-subtitle">{artist.subscribers || "Исполнитель"}</div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

              </div>
            )}

            </Suspense>
            </div>
          </div>
        </section>

        {/* CARD 2: SIDE SETTINGS PANEL (32px Radius, #0B0B0B matching main card) */}
        {hasOpenedSettings && <Suspense fallback={null}><SideSettingsPanel
          isOpen={isSettingsOpen}
          focusOnOpen={handheld}
          isFullscreen={isFullscreen}
          onClose={closeSettings}
          onToggleFullscreen={toggleFullscreen}
          onOpenProfile={showProfilePicker}
          playlists={playlists}
          initialSection={sideSettingsSection}
          onSelectSection={setSideSettingsSection}
        /></Suspense>}

        <NotificationsView
          open={notificationsOpen}
          entries={notificationEntries}
          triggerRef={handheld ? mobileMoreTriggerRef : notificationsTriggerRef}
          onClose={closeNotifications}
          onClear={() => setNotificationHistory(previous => previous.filter(entry => entry.profileId !== profileId))}
        />

      </main>

      <div className="player-navigation-dock" inert={mobilePlayerOpen}>
        {handheld && <div className="mobile-player-reveal" inert={!currentTrack.title}>
        {currentTrack.title && (
          <div className="mobile-floating-mini-player" onClick={() => setIsFullscreenPlayerOpen(true)}>
            <MiniPlayerProgress duration={duration} enabled={!isFullscreenPlayerOpen} />
            <div className="mini-player-content">
              <button type="button" className="mini-player-art-pod" aria-label="Развернуть плеер"
                onClick={event => { event.stopPropagation(); setIsFullscreenPlayerOpen(true); }}>
                <CoverImage 
                  src={effectiveCurrentTrack.cover}
                  alt={currentTrack.title} 
                  className="mini-player-art"
                  spinnerSize="sm"
                />
              </button>
              <div className="mini-player-info">
                <div className="mini-player-title">{currentTrack.title}</div>
                <div className="mini-player-artist"><TrackArtistLinks track={currentTrack} onOpenArtist={openArtist} /></div>
              </div>
              <div className="mini-player-actions" onClick={(e) => e.stopPropagation()}>
                {prefs.miniLike && <button 
                  className="mini-player-btn like-btn" 
                  onClick={() => toggleLike()}
                  aria-label="Лайк"
                  title={isLiked ? "В любимых" : "Добавить в любимые"}
                >
                  <AppleHeartIcon liked={isLiked} size={18} />
                </button>}
                {quickPlaylist && <button type="button" className="mini-player-btn" aria-label={`Сохранить в ${quickPlaylist.title}`}
                  title={`Сохранить в «${quickPlaylist.title}»`} onClick={quickSaveTrack}>＋</button>}
                <button 
                  className="mini-player-btn play-btn" 
                  onClick={togglePlay}
                  aria-label={isPlaying ? "Пауза" : "Воспроизвести"}
                  title={isPlaying ? "Пауза" : "Воспроизвести"}
                >
                  <AnimatedPlayPause isPlaying={isPlaying} size={20} />
                </button>
                {prefs.miniNext && <button 
                  className="mini-player-btn next-btn" 
                  onClick={handleNext}
                  aria-label="Следующий трек"
                  title="Следующий трек"
                >
                  <ModernNextIcon size={17} />
                </button>}
              </div>
            </div>
          </div>
        )}
        </div>}

        <nav className="bottom-nav-dock" aria-label="Навигация Soundy">
          
          {/* Left: Official Soundy Logo */}
          <div className="dock-left-zone">
            <button className="dock-btn-logo" onClick={() => navigateTo('home')} aria-label="Soundy Главная" title="Soundy">
              <img src={getAppIconSrc(prefs.appIcon)} alt="Soundy" className="dock-logo-img" />
            </button>
            {pinnedPlaylists.length > 0 && <Dropdown label="Закреплённые плейлисты" placeholder="Плейлисты" placement="above"
              options={pinnedPlaylists.map(list => ({ value: list.id, label: list.title }))}
              onChange={id => {
                const list = pinnedPlaylists.find(item => item.id === id);
                if (list) openPlaylist(list);
              }} />}
          </div>

          {/* Center: Main Navigation Icons (Figma Future-bs design system: Главная, Обзор, Поиск, Медиатека) */}
          <div className="dock-center-zone">
            <button 
              className={`dock-nav-btn ${currentView === 'home' && !isSpotlightOpen ? 'active' : ''}`}
              onClick={() => {
                setIsSpotlightOpen(false);
                navigateTo('home');
              }}
              aria-label="Главная"
              title="Главная"
            >
              {handheld && <span className="mobile-nav-label" aria-hidden="true">Главная</span>}
              <span className="dock-icon-fill" aria-hidden="true">
                <AppleDockHome size={24} />
                <AppleDockHome size={24} active />
              </span>
            </button>

            <button 
              className={`dock-nav-btn ${currentView === 'browse' ? 'active' : ''}`}
              onClick={() => {
                setIsSpotlightOpen(false);
                navigateTo('browse');
              }}
              aria-label="Обзор"
              title="Обзор"
            >
              {handheld && <span className="mobile-nav-label" aria-hidden="true">Обзор</span>}
              <span className="dock-icon-fill" aria-hidden="true">
                <AppleDockBrowse size={30} />
                <AppleDockBrowse size={30} active />
              </span>
            </button>
            
            <button 
              className={`dock-nav-btn ${currentView === 'search' ? 'active' : ''}`}
              onClick={() => {
                setInitialSearchQuery("");
                navigateTo('search');
              }}
              aria-label="Поиск"
              title="Поиск музыки"
            >
              {handheld && <span className="mobile-nav-label" aria-hidden="true">Поиск</span>}
              <span className="dock-icon-fill" aria-hidden="true">
                <AppleDockSearch size={24} />
                <AppleDockSearch size={24} active />
              </span>
            </button>
            
            <button 
              className={`dock-nav-btn ${currentView === 'library' ? 'active' : ''}`}
              onClick={() => {
                navigateTo('library');
              }}
              aria-label="Медиатека"
              title="Медиатека"
            >
              {handheld && <span className="mobile-nav-label" aria-hidden="true">Медиатека</span>}
              <span className="dock-icon-fill" aria-hidden="true">
                <AppleDockLibrary size={24} />
                <AppleDockLibrary size={24} active />
              </span>
            </button>
          </div>

          {/* Right: Utility Icons & Profile (Чат, Уведомления, Настройки, Профиль) */}
          {handheld ? <Dropdown label="Ещё" placement="above" triggerRef={mobileMoreTriggerRef} menuClassName="mobile-more-menu"
            triggerClassName={`dock-util-btn mobile-more-btn${currentView === "chat" || currentView === "profile" || notificationsOpen || isSettingsOpen ? " active" : ""}`}
            triggerContent={<>
              <span className="mobile-nav-label" aria-hidden="true">Ещё</span>
              <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <circle cx="5" cy="12" r="1.7" /><circle cx="12" cy="12" r="1.7" /><circle cx="19" cy="12" r="1.7" />
              </svg>
              {hasUnreadNotifications && <span className="dock-notifications-dot" aria-hidden="true" />}
            </>}
            options={[
              { value: "queue", label: upcoming.length ? `Очередь (${upcoming.length})` : "Очередь", icon: <AppleQueueIcon size={20} /> },
              ...(playlistTracks.length && currentView === "home" ? [{ value: "random", label: "Перемешать треки", icon: <AppleShuffleIcon size={20} /> }] : []),
              { value: "chat", label: "Чат", icon: <AppleDockChat size={20} /> },
              { value: "notifications", label: hasUnreadNotifications ? "Уведомления · новые" : "Уведомления", icon: <AppleDockBell size={20} /> },
              { value: "settings", label: "Настройки", icon: <AppleDockGear size={20} /> },
              { value: "profile", label: "Профиль", icon: <img src={activeProfileAvatar || "/assets/placeholder.png"} alt="" onError={handleCoverError} /> },
            ]}
            onChange={action => {
              switch (action) {
                case "queue": openQueue(); break;
                case "random": playTrack(playlistTracks[Math.floor(Math.random() * playlistTracks.length)]); break;
                case "chat": profileStore.isAuthenticated() ? navigateTo("chat") : showProfilePicker(); break;
                case "notifications": setNotificationsOpen(true); break;
                case "settings": openSettings(); break;
                case "profile": setProfileInitialTab("overview"); navigateTo("profile"); break;
              }
            }} /> : <div className="dock-right-zone" ref={dockHubRef}>
            <button 
              ref={settingsTriggerRef}
              className={`dock-util-btn ${isSettingsOpen ? 'active' : ''}`} 
              onClick={toggleSettings}
              aria-label="Настройки" 
              title="Настройки"
              aria-expanded={isSettingsOpen}
              aria-controls={isSettingsOpen ? "soundy-settings-dialog" : undefined}
            >
              <AppleDockGear size={22} active={isSettingsOpen} />
            </button>

            <div className="dock-hub-anchor">
              {dockHubOpen && (
                <div className="dock-hub-menu" role="menu" aria-label="Меню профиля и разделов">
                  <button
                    type="button"
                    role="menuitem"
                    className={`dock-hub-item${currentView === "profile" ? " is-active" : ""}`}
                    style={{ "--hub-i": 2 } as React.CSSProperties}
                    onClick={() => {
                      setDockHubOpen(false);
                      setProfileInitialTab("overview");
                      navigateTo("profile");
                    }}
                  >
                    <span className="dock-hub-icon">
                      <img src={activeProfileAvatar || "/assets/placeholder.png"} alt="" className="dock-hub-mini-avatar" onError={handleCoverError} />
                    </span>
                    <span className="dock-hub-label">
                      <strong>Профиль</strong>
                      <small>{profileStore.getActiveProfile().name || "Аккаунт"}</small>
                    </span>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    className={`dock-hub-item${currentView === "chat" ? " is-active" : ""}`}
                    style={{ "--hub-i": 1 } as React.CSSProperties}
                    onClick={() => {
                      setDockHubOpen(false);
                      if (profileStore.isAuthenticated()) navigateTo("chat");
                      else showProfilePicker();
                    }}
                  >
                    <span className="dock-hub-icon">
                      <AppleDockChat size={19} />
                    </span>
                    <span className="dock-hub-label">
                      <strong>Чат</strong>
                      <small>Сообщения и комнаты</small>
                    </span>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    className="dock-hub-item is-workshop"
                    style={{ "--hub-i": 0 } as React.CSSProperties}
                    onClick={() => {
                      setDockHubOpen(false);
                      showToast("Магазин и мастерская скоро откроются");
                    }}
                  >
                    <span className="dock-hub-icon">
                      <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <path d="M3 9l1.5-5h15L21 9" />
                        <path d="M3 9a3 3 0 0 0 6 0 3 3 0 0 0 6 0 3 3 0 0 0 6 0" />
                        <path d="M5 12v8h14v-8" />
                      </svg>
                    </span>
                    <span className="dock-hub-label">
                      <strong>Магазин</strong>
                      <small>Мастерская тем и эффектов</small>
                    </span>
                  </button>
                </div>
              )}

              <button
                type="button"
                className={`dock-profile-btn dock-hub-trigger${dockHubOpen ? " is-open" : ""}${currentView === "profile" || currentView === "chat" ? " active" : ""}`}
                onClick={() => setDockHubOpen(open => !open)}
                onContextMenu={(e) => {
                  e.preventDefault();
                  setDockHubOpen(false);
                  setIsAuthOpen(true);
                }}
                aria-label="Меню профиля"
                aria-haspopup="menu"
                aria-expanded={dockHubOpen}
                title="Профиль, чат и магазин"
              >
                <div className="avatar-capsule">
                  <img
                    src={activeProfileAvatar || "/assets/placeholder.png"}
                    alt=""
                    className="avatar-photo-dock"
                    onError={handleCoverError}
                  />
                  <span className="online-indicator-dot" />
                </div>
              </button>
            </div>
          </div>}

        </nav>
      </div>

      {/* 4. FULLSCREEN NOW PLAYING OVERLAY (SOUNDY C# MATCH) */}
      {prefs.karaoke && !isFullscreenPlayerOpen && !isAfkOpen && isPlaying && syncedLyrics &&
        <Suspense fallback={null}><KaraokeOverlay syncedLyrics={syncedLyrics} offset={prefs.lyricOffset} /></Suspense>}
      {isAfkOpen && <Suspense fallback={null}><AfkOverlay
        currentTrack={effectiveCurrentTrack}
        isPlaying={isPlaying}
        duration={duration}
        syncedLyrics={syncedLyrics}
        plainLyrics={plainLyrics}
        lyricOffset={prefs.lyricOffset}
        onTogglePlay={togglePlay}
        onNext={handleNext}
        onPrev={handlePrev}
        onSeek={handleSeek}
        onOpenArtist={openArtist}
        onClose={() => setIsAfkOpen(false)}
      /></Suspense>}
      {isFullscreenPlayerOpen && <Suspense fallback={null}><FullscreenPlayer
        handheld={handheld}
        effectsSuspended={effectsSuspended}
        isOpen={isFullscreenPlayerOpen}
        isClosing={isFullscreenPlayerClosing}
        isMaximized={isMaximized}
        onRequestClose={requestFullscreenClose}
        onClose={closeFullscreenPlayer}
        onToggleMaximize={toggleMaximizeWin}
        isRepeat={isRepeat}
        isShuffle={isShuffle}
        onToggleRepeat={handleToggleRepeat}
        onToggleShuffle={handleToggleShuffle}
        currentTrack={effectiveCurrentTrack}
        isPlaying={isPlaying}
        duration={duration}
        isLiked={isLiked}
        artistAvatar={artistAvatars[currentTrack.artist] || artistAvatars[currentTrack.artist?.toLowerCase()]}
        contextName={selectedPlaylist.title ? `Плейлист: ${selectedPlaylist.title}` : "Из моей музыки"}
        syncedLyrics={syncedLyrics}
        plainLyrics={plainLyrics}
        lyricsLoading={lyricsLoading}
        playlistOptions={playlistMenuOptions}
        onAddToPlaylist={handlePlaylistMenuSelect}
        onTogglePlay={togglePlay}
        onPrev={handlePrev}
        onNext={handleNext}
        onSeek={handleSeek}
        onToggleLike={() => toggleLike()}
        onVolumeChange={handleVolumeChange}
        onOpenArtist={openArtist}
        onTrackContextMenu={handleTrackContextMenu}
        onOpenQueue={openQueue}
      /></Suspense>}

      {/* 5. SPOTLIGHT SEARCH OVERLAY MODAL */}
      {isSpotlightOpen && <Suspense fallback={null}><SpotlightSearch
        isOpen={isSpotlightOpen}
        onClose={() => setIsSpotlightOpen(false)}
        onPlayTrack={(t, q) => playTrack(t as any, q as any)}
        onOpenArtist={openArtist}
        currentTrackId={currentTrack.id}
        isPlaying={isPlaying}
      /></Suspense>}

      {/* Soundy account sign-in */}
      {isAuthOpen && <Suspense fallback={null}>
        <AuthView
          handheld={handheld}
          onSuccess={(_user) => {
            setIsAuthOpen(false);
          }}
          onClose={() => setIsAuthOpen(false)}
          canClose={profileStore.isAuthenticated()}
        />
      </Suspense>}

      {/* 6. RIGHT-CLICK CONTEXT MENU (PREMIUM APPLE/OLED GLASS) */}
      <dialog ref={queueDialog} className="upcoming-dialog soundy-popup-surface" aria-labelledby="upcoming-heading"
        onClose={() => setQueueOpen(false)}
        onClick={event => { if (event.target === event.currentTarget) queueDialog.current?.close(); }}>
        <div className="upcoming-content">
          <header>
            <h2 id="upcoming-heading">Следующие треки</h2>
            <button type="button" onClick={() => queueDialog.current?.close()} aria-label="Закрыть очередь">×</button>
          </header>
          {queueOpen && (upcoming.length ? <ol>{upcoming.map((track, index) => (
            <li key={index}>
              <button type="button" onClick={() => {
                void audioPlayer.playTrack(track, undefined, playerIndex + index + 1);
                queueDialog.current?.close();
              }}>
                <CoverImage src={track.cover || track.coverUrl} alt="" />
                <span><strong>{track.title}</strong><small>{track.artist}</small></span>
              </button>
            </li>
          ))}</ol> : <p>В очереди больше нет треков.</p>)}
        </div>
      </dialog>

      {isFiveArtistPickerOpen && <Suspense fallback={null}><FiveArtistPickerModal
        isOpen={isFiveArtistPickerOpen}
        knownAvatars={artistAvatars}
        onClose={() => setIsFiveArtistPickerOpen(false)}
        onApplyAndLaunchWave={(artists: SelectedTasteArtist[]) => {
          if (artists.length > 0) {
            showToast(`Волна и главная подстроены под ${artists.length} артистов`);
            void handleStartWave("для вас", artists[0].name, undefined, undefined, artists.map((a) => a.name));
          }
        }}
      /></Suspense>}

      <ContextMenu
        isOpen={contextMenu.isOpen}
        x={contextMenu.x}
        y={contextMenu.y}
        track={contextMenu.track ? { ...contextMenu.track, cover: getCustomTrackCover(contextMenu.track) || contextMenu.track.cover } : null}
        playlist={playlistContext}
        artistAvatar={contextMenu.artistAvatar}
        hasCustomCover={Boolean(getCustomTrackCover(contextMenu.track))}
        onClose={() => setContextMenu(prev => ({ ...prev, isOpen: false }))}
        onPlayNext={handlePlayNext}
        onAddToQueue={handleAddToQueue}
        onStartWave={(t) => handleStartWave("вкус по треку", t?.artist || contextMenu.track?.artist, t?.title || contextMenu.track?.title)}
        onToggleLike={toggleLike}
        onPinToProfile={handlePinToProfile}
        onOpenArtist={openArtist}
        onDislike={() => handleNext()}
        onShare={handleShareTrack}
        onDownload={handleDownloadTrack}
        onShowProperties={setPropertiesTrack}
        onChangeCover={handleChangeTrackCover}
        onResetCover={handleResetTrackCover}
      />

      {propertiesTrack && <Suspense fallback={null}><TrackProperties track={propertiesTrack} onDismiss={() => setPropertiesTrack(null)} /></Suspense>}

      {/* HIDDEN FILE & FOLDER INPUTS */}
      <input
        type="file"
        ref={trackCoverFileInputRef}
        accept="image/*"
        style={{ display: "none" }}
        onChange={handleTrackCoverFileChange}
      />
      <input 
        type="file" 
        ref={trackFileInputRef} 
        accept="audio/*,.mp3,.flac,.wav,.ogg,.m4a,.aac" 
        multiple 
        style={{ display: "none" }} 
        onChange={handleTrackFilesUpload} 
      />
      <input 
        type="file" 
        ref={folderInputRef} 
        {...({ webkitdirectory: "", directory: "" } as any)} 
        multiple 
        style={{ display: "none" }} 
        onChange={handleFolderUpload} 
      />
      <input 
        type="file" 
        ref={coverFileInputRef} 
        accept="image/*" 
        style={{ display: "none" }} 
        onChange={handleCoverUpload} 
      />

      {playlistEdit && <MusicDialog titleId="edit-playlist-title" onDismiss={() => setPlaylistEdit(null)}>
        <form onSubmit={event => { event.preventDefault(); applyPlaylistEdit(); }}>
          <div className="soundy-dialog-header">
            <h3 id="edit-playlist-title" className="soundy-dialog-title">
              {playlistEdit.action === "rename" ? "Переименовать плейлист" : "Удалить плейлист?"}
            </h3>
          </div>
          <div className="soundy-dialog-body">
            {playlistEdit.action === "rename"
              ? <input className="soundy-input" aria-label="Название плейлиста" maxLength={200} required value={playlistEdit.title}
                  onChange={event => setPlaylistEdit({ ...playlistEdit, title: event.target.value })} />
              : <p>«{playlistEdit.title}» будет удалён из медиатеки.</p>}
          </div>
          <div className="soundy-dialog-footer">
            <button type="button" className="btn-glass-pill" onClick={() => setPlaylistEdit(null)}>Отмена</button>
            <button type="submit" className="btn-primary-pill" disabled={playlistEdit.action === "rename" && !playlistEdit.title.trim()}>
              {playlistEdit.action === "rename" ? "Сохранить" : "Удалить"}
            </button>
          </div>
        </form>
      </MusicDialog>}

      {/* CREATE PLAYLIST MODAL */}
      {isCreatePlaylistOpen && (
        <MusicDialog titleId="create-playlist-title" onDismiss={closeCreatePlaylist}>
            <div className="soundy-dialog-header">
              <div className="soundy-dialog-title-group">
                <h3 id="create-playlist-title" className="soundy-dialog-title">Создать плейлист</h3>
              </div>
              <button type="button" className="soundy-dialog-close" aria-label="Закрыть" onClick={closeCreatePlaylist}>✕</button>
            </div>

            <div className="soundy-dialog-body">
              <div className="soundy-cover-picker-row">
                <img src={newPlCover} alt="Обложка плейлиста" className="soundy-cover-preview" onError={handleCoverError} />
                <div className="soundy-cover-options">
                  <div className="soundy-cover-presets">
                    {[
                      "https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=600&q=80",
                      "https://images.unsplash.com/photo-1550684848-fac1c5b4e853?w=600&q=80",
                      "https://images.unsplash.com/photo-1518709268805-4e9042af9f23?w=600&q=80",
                      "https://images.unsplash.com/photo-1614613535308-eb5fbd3d2c17?w=600&q=80"
                    ].map((c, i) => (
                      <button type="button" key={c} className="soundy-preset-thumb" aria-label={`Обложка ${i + 1}`}
                        aria-pressed={newPlCover === c} onClick={() => setNewPlCover(c)}>
                        <img src={c} alt="" onError={handleCoverError} />
                      </button>
                    ))}
                  </div>
                  <button className="soundy-upload-cover-btn" onClick={() => coverFileInputRef.current?.click()}>
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <rect x="3" y="3" width="18" height="18" rx="2" ry="2"/>
                      <circle cx="8.5" cy="8.5" r="1.5"/>
                      <polyline points="21 15 16 10 5 21"/>
                    </svg>
                    <span>Загрузить свою обложку</span>
                  </button>
                </div>
              </div>

              <div className="soundy-form-group">
                <label className="soundy-label" htmlFor="playlist-name">Название</label>
                <input 
                  id="playlist-name"
                  type="text" 
                  className="soundy-input" 
                  placeholder="Название плейлиста"
                  value={newPlTitle} 
                  onChange={(e) => setNewPlTitle(e.target.value)} 
                  autoFocus 
                  onKeyDown={(e) => { if (e.key === "Enter") handleCreatePlaylist(); }}
                />
              </div>

              <div className="soundy-form-group">
                <label className="soundy-label" htmlFor="playlist-description">Описание (необязательно)</label>
                <textarea
                  id="playlist-description"
                  className="soundy-input soundy-textarea" 
                  placeholder="Добавьте короткое описание..." 
                  value={newPlDesc} 
                  onChange={(e) => setNewPlDesc(e.target.value)} 
                />
              </div>
            </div>

            <div className="soundy-dialog-footer">
              <button className="btn-glass-pill" onClick={closeCreatePlaylist}>Отмена</button>
              <button className="btn-primary-pill" onClick={handleCreatePlaylist}>Создать плейлист</button>
            </div>
        </MusicDialog>
      )}

      {/* IMPORT BY LINK MODAL */}
      {isImportLinkOpen && (
        <MusicDialog titleId="import-link-title" onDismiss={() => setIsImportLinkOpen(false)}>
            <div className="soundy-dialog-header">
              <div className="soundy-dialog-title-group">
                <h3 id="import-link-title" className="soundy-dialog-title">Импорт музыки по ссылке</h3>
                <p className="soundy-dialog-sub">Вставьте прямую ссылку на трек или страницу сервиса</p>
              </div>
              <button type="button" className="soundy-dialog-close" aria-label="Закрыть" onClick={() => setIsImportLinkOpen(false)}>✕</button>
            </div>

            <div className="soundy-dialog-body">
              <div className="soundy-service-chips">
                <span className="soundy-service-chip">SoundCloud</span>
                <span className="soundy-service-chip">YouTube</span>
                <span className="soundy-service-chip">VK Музыка</span>
                <span className="soundy-service-chip">Яндекс</span>
                <span className="soundy-service-chip">MP3 / WAV</span>
              </div>

              <div className="soundy-form-group">
                <label className="soundy-label" htmlFor="import-track-url">Ссылка на трек</label>
                <div className="soundy-input-row">
                  <input 
                    id="import-track-url"
                    type="url" 
                    className="soundy-input" 
                    placeholder="https://…"
                    value={importUrl} 
                    onChange={(e) => setImportUrl(e.target.value)} 
                    autoFocus 
                    onKeyDown={(e) => { if (e.key === "Enter" && !isImporting) handleImportUrl(); }}
                  />
                  <button 
                    className="btn-glass-pill" 
                    style={{ flexShrink: 0 }} 
                    onClick={async () => {
                      try {
                        const text = await navigator.clipboard.readText();
                        if (text) setImportUrl(text);
                      } catch {}
                    }}
                  >
                    Вставить
                  </button>
                </div>
              </div>

              <div className="soundy-form-group">
                <span className="soundy-label">Куда добавить</span>
                <Dropdown label="Куда добавить" value={importTargetPlaylistId}
                  onChange={setImportTargetPlaylistId}
                  options={[
                    { value: "new", label: "Создать новый плейлист «Импортированные треки»" },
                    ...playlists.map(p => ({ value: p.id, label: `В плейлист «${p.title}»` })),
                  ]} />
              </div>
            </div>

            <div className="soundy-dialog-footer">
              <button className="btn-glass-pill" onClick={() => setIsImportLinkOpen(false)}>Отмена</button>
              <button 
                className="btn-primary-pill" 
                onClick={handleImportUrl} 
                disabled={!importUrl.trim() || isImporting}
              >
                {isImporting ? "Импорт..." : "Импортировать"}
              </button>
            </div>
        </MusicDialog>
      )}

      <div className={`soundy-toast-container${toast?.error ? " soundy-toast-error" : ""}`}>
        {profileStore.getSyncProblem() && (
          <SoundyToast kind="info" message="Синхронизация приостановлена. Изменения сохранены на устройстве." />
        )}
        {toast && (
          <SoundyToast key={toast.message} kind={toast.error ? "error" : "success"} message={toast.message}>
            {toast.yandexLink && (
              <a className="soundy-toast-link" href={toast.yandexLink} target="_blank" rel="noreferrer" onClick={event => {
                if (isTauri()) {
                  event.preventDefault();
                  void openUrl(event.currentTarget.href).catch(() => showToast("Не удалось открыть ссылку", { error: true }));
                }
              }}>Открыть в Яндексе</a>
            )}
          </SoundyToast>
        )}
      </div>

    </div>
  );
}

import { useSyncExternalStore } from "react";
import { isTauri } from "@tauri-apps/api/core";
import { accountStorageKey } from "./profileStore";

const key = "soundy_player_preferences_v1";
export const trackSearchServices = [
  ["ym", "Яндекс Музыка"], ["sc", "SoundCloud"], ["ytm", "YouTube Music"],
  ["vk", "VK Музыка"], ["am", "Apple Music"], ["zvuk", "СберЗвук"], ["td", "TIDAL"], ["sp", "Spotify"],
] as const;
export type TrackSearchService = typeof trackSearchServices[number][0];
export const trackSearchServiceLimit = 3;
export const trackMenuActions = {
  queue: "В очередь",
  share: "Поделиться",
  next: "Следующим",
  wave: "Волна по треку",
  favorite: "В избранное",
  artist: "К исполнителю",
  pin: "Закрепить в профиле",
  download: "Скачать",
  dislike: "Не интересно",
  properties: "Свойства трека",
};
export type MenuAction = keyof typeof trackMenuActions;
export const defaultMenuOrder = Object.keys(trackMenuActions) as MenuAction[];
export const layoutItems = ["transport", "navigation", "mini"] as const;
export type LayoutItem = typeof layoutItems[number];
export type ControlLayout = Partial<Record<LayoutItem, { x: number; y: number }>>;
export interface SelectedTasteArtist {
  name: string;
  avatar?: string;
}
export const colorThemes = [
  ["midnight", "Midnight"],
  ["cherry", "Вишня"],
  ["pine", "Хвоя"],
  ["mist", "Дымка"],
  ["cocoa", "Какао"],
] as const;

export const fontCatalog = [
  { id: "inter", label: "Inter", family: undefined, google: undefined },
  { id: "manrope", label: "Manrope", family: "'Manrope', Inter, sans-serif", google: "Manrope:wght@400;500;600;700;800" },
  { id: "montserrat", label: "Montserrat", family: "'Montserrat', Inter, sans-serif", google: "Montserrat:wght@400;500;600;700;800" },
  { id: "rubik", label: "Rubik", family: "'Rubik', Inter, sans-serif", google: "Rubik:wght@400;500;600;700;800" },
  { id: "nunito", label: "Nunito", family: "'Nunito', Inter, sans-serif", google: "Nunito:wght@400;600;700;800" },
  { id: "comfortaa", label: "Comfortaa", family: "'Comfortaa', Inter, sans-serif", google: "Comfortaa:wght@400;600;700" },
  { id: "plusjakarta", label: "Jakarta Sans", family: "'Plus Jakarta Sans', Inter, sans-serif", google: "Plus+Jakarta+Sans:wght@400;500;600;700;800" },
  { id: "spacegrotesk", label: "Space Grotesk", family: "'Space Grotesk', Inter, sans-serif", google: "Space+Grotesk:wght@400;500;600;700" },
  { id: "ptsans", label: "PT Sans", family: "'PT Sans', Inter, sans-serif", google: "PT+Sans:wght@400;700" },
  { id: "oswald", label: "Oswald", family: "'Oswald', Inter, sans-serif", google: "Oswald:wght@400;500;600;700" },
  { id: "unbounded", label: "Unbounded", family: "'Unbounded', Inter, sans-serif", google: "Unbounded:wght@400;500;600;700;800" },
  { id: "russo", label: "Russo One", family: "'Russo One', Inter, sans-serif", google: "Russo+One" },
  { id: "delagothic", label: "Dela Gothic", family: "'Dela Gothic One', Inter, sans-serif", google: "Dela+Gothic+One" },
  { id: "playfair", label: "Playfair", family: "'Playfair Display', Georgia, serif", google: "Playfair+Display:wght@400;600;700;800" },
  { id: "cormorant", label: "Cormorant", family: "'Cormorant Garamond', Georgia, serif", google: "Cormorant+Garamond:wght@400;600;700" },
  { id: "serif", label: "Georgia", family: "Georgia, serif", google: undefined },
  { id: "jetbrains", label: "JetBrains Mono", family: "'JetBrains Mono', Consolas, monospace", google: "JetBrains+Mono:wght@400;500;600;700" },
  { id: "firacode", label: "Fira Code", family: "'Fira Code', Consolas, monospace", google: "Fira+Code:wght@400;500;600;700" },
  { id: "ibmplex", label: "IBM Plex Mono", family: "'IBM Plex Mono', Consolas, monospace", google: "IBM+Plex+Mono:wght@400;500;600;700" },
  { id: "mono", label: "Consolas", family: "Consolas, monospace", google: undefined },
  { id: "caveat", label: "Caveat", family: "'Caveat', cursive, sans-serif", google: "Caveat:wght@500;600;700" },
  { id: "segoe", label: "Segoe UI", family: "'Segoe UI', system-ui, sans-serif", google: undefined },
  { id: "trebuchet", label: "Trebuchet MS", family: "'Trebuchet MS', sans-serif", google: undefined },
  { id: "impact", label: "Impact", family: "Impact, sans-serif", google: undefined },
  { id: "system", label: "Системный", family: "system-ui, sans-serif", google: undefined },
  { id: "custom", label: "Свой", family: "'Soundy Custom', Inter, sans-serif", google: undefined },
] as const;

export type FontOptionId = typeof fontCatalog[number]["id"];

const options = {
  theme: ["light", "dark", "gray", "dynamic", ...colorThemes.map(([id]) => id)],
  elementStyle: ["standard", "material"],
  radius: ["none", "small", "medium", "pill"],
  font: fontCatalog.map(item => item.id) as unknown as readonly FontOptionId[],
  coverStyle: ["vinyl", "full", "blur"],
  progressStyle: ["classic", "wave", "material"],
  particles: ["none", "dust", "rain", "glow"],
  lyricAlign: ["left", "center"],
  lyricEffect: ["none", "zoom", "blur", "slide", "gradient", "shadow", "outline"],
  lyricReveal: ["none", "letters", "words", "typewriter"],
  reverb: ["off", "room", "club", "hall", "surf"],
  waveExploration: ["familiar", "balance", "discover"],
  waveLanguage: ["all", "ru", "non-ru"],
  uiDensity: ["compact", "normal", "cozy"],
  resourceSaving: ["off", "minimized", "background"],
} as const;
const defaults = {
  theme: "dark" as typeof options.theme[number],
  elementStyle: "standard" as typeof options.elementStyle[number],
  md3Loading: true, md3Slider: true, md3Switch: true, md3Headings: true,
  md3Navigation: true, md3Floating: true, md3Profile: true, md3Player: true,
  md3PlayerCoverColors: true, nothingDots: false,
  radius: "medium" as typeof options.radius[number],
  font: "inter" as typeof options.font[number],
  coverStyle: "blur" as typeof options.coverStyle[number],
  progressStyle: "classic" as typeof options.progressStyle[number],
  particles: "none" as typeof options.particles[number],
  interfaceScale: 100, amoled: false, scheduled: false,
  lightStart: "07:00", darkStart: "20:00",
  animations: true, animationSpeed: 1, avatarMotion: true, systemEmojis: false,
  resourceSaving: "off" as typeof options.resourceSaving[number],
  effectOpacity: 35, showCustomOverlay: false, appIcon: 0,
  wallpaperEnabled: false, wallpaperOpacity: 45, wallpaperBlur: 0, glassCards: false,
  customAccent: "", uiDensity: "normal" as typeof options.uiDensity[number],
  waveSpeed: 2200, waveHeight: 10, hideTrackMeta: false,
  karaoke: false, miniLike: true, miniNext: true, quickPlaylist: "",
  requestCacheLimit: 250,
  preferredTrackServices: [] as TrackSearchService[],
  proxyUrl: "",
  soundyProxy: typeof navigator !== "undefined" && isTauri() && /\bAndroid\b/i.test(navigator.userAgent),
  yandexToken: "y0__xCsv_LXBxje-AYgp-a1uRYwsr7o6QdVUU9H6coojoSEsFqnp-1t2pBoRg",
  layout: {} as ControlLayout,
  pinnedPlaylists: [] as string[],
  menuOrder: defaultMenuOrder, hiddenMenuActions: [] as MenuAction[],
  playbackRate: 1, pitchWithSpeed: true, preloadNext: true, repeatQueue: true,
  wholeCover: false, fullscreenVideoBackground: false, fullscreenLyrics: true, lyricSize: 100, lyricOffset: 0, lyricAutoScroll: true,
  lyricAlign: "left" as typeof options.lyricAlign[number],
  lyricEffect: "none" as typeof options.lyricEffect[number],
  lyricReveal: "none" as typeof options.lyricReveal[number],
  previousImmediately: false, seekStep: 10, doubleClickTracks: false,
  continueSimilar: false, pauseOnDisconnect: false, mediaKeys: true,
  outputDevice: "", crossfade: 0, skipFadeInAlbum: false,
  bassBoost: 0, channelBalance: 0,
  reverb: "off" as typeof options.reverb[number],
  eq: [0, 0, 0, 0, 0], rememberEq: false, deviceEq: {} as Record<string, number[]>,
  beatPulse: false, timbreLighting: false,
  waveExploration: "balance" as typeof options.waveExploration[number],
  waveLanguage: "all" as typeof options.waveLanguage[number],
  wavePureSound: true,
  waveTasteOverrides: {} as Record<string, "more" | "normal" | "less" | "never">,
  selectedTasteArtists: [] as SelectedTasteArtist[],
};
export type Preferences = typeof defaults;
export const appIconCatalog = [
  { id: 0, label: "Стандарт", src: "/assets/nav_logo_hires.png", bg: "#141416" },
  { id: 1, label: "Спокойствие", src: "/assets/app-icons/calm.svg", bg: "#F7F6EE" },
  { id: 2, label: "Энергия", src: "/assets/app-icons/energy.svg", bg: "#12111F" },
  { id: 3, label: "Игра", src: "/assets/app-icons/play.svg", bg: "#FFEAD2" },
  { id: 4, label: "Премиум", src: "/assets/app-icons/premium.svg", bg: "#1A1815" },
  { id: 5, label: "Soundy NY", src: "/assets/app-icons/ny.svg", bg: "#101824" },
] as const;

export function getAppIconMeta(appIcon: number) {
  return appIconCatalog[appIcon] ?? appIconCatalog[0];
}

export function getAppIconSrc(appIcon: number): string {
  return getAppIconMeta(appIcon).src;
}

export async function syncWindowTaskbarIcon(appIcon: number): Promise<void> {
  if (!isTauri() || typeof document === "undefined") return;
  try {
    const { invoke } = await import("@tauri-apps/api/core");
    if (appIcon === 0) {
      await invoke("set_app_window_icon", { rgba: null, width: 0, height: 0 });
      return;
    }
    const meta = getAppIconMeta(appIcon);
    const size = 128;
    const img = new Image();
    img.crossOrigin = "anonymous";
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error("Icon load failed"));
      img.src = meta.src;
    });
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, size, size);
    ctx.save();
    ctx.beginPath();
    ctx.arc(size / 2, size / 2, size / 2 - 2, 0, Math.PI * 2);
    ctx.closePath();
    ctx.clip();
    ctx.fillStyle = meta.bg;
    ctx.fillRect(0, 0, size, size);
    const pad = Math.round(size * 0.18);
    const box = size - pad * 2;
    const ratio = img.naturalWidth && img.naturalHeight ? img.naturalWidth / img.naturalHeight : 1;
    const drawW = ratio >= 1 ? box : box * ratio;
    const drawH = ratio >= 1 ? box / ratio : box;
    ctx.drawImage(img, (size - drawW) / 2, (size - drawH) / 2, drawW, drawH);
    ctx.restore();
    const imageData = ctx.getImageData(0, 0, size, size);
    await invoke("set_app_window_icon", {
      rgba: Array.from(imageData.data),
      width: size,
      height: size,
    });
  } catch {}
}

const limits = {
  interfaceScale: [75, 125], playbackRate: [0.75, 1.5],
  lyricSize: [80, 140], lyricOffset: [-3, 3],
  animationSpeed: [0.5, 2], effectOpacity: [0, 100], appIcon: [0, 5],
  wallpaperOpacity: [10, 100], wallpaperBlur: [0, 32], waveSpeed: [800, 4000], waveHeight: [6, 16],
  requestCacheLimit: [25, 500],
  crossfade: [0, 12], bassBoost: [0, 100], channelBalance: [-100, 100],
} as const;

export function normalizeProxyUrl(value: string): string {
  const input = value.trim();
  if (!input) return "";
  let proxy: URL;
  try {
    proxy = new URL(input);
  } catch {
    throw new Error("Введи адрес прокси в формате http://хост:порт.");
  }
  const port = Number(proxy.port);
  if (!["http:", "https:", "socks5:"].includes(proxy.protocol) ||
      !proxy.hostname || !proxy.port || !Number.isInteger(port) || port < 1 || port > 65535 ||
      proxy.username || proxy.password || proxy.pathname !== "/" || proxy.search || proxy.hash) {
    throw new Error("Поддерживается HTTP(S) или SOCKS5 с портом, без логина и пароля.");
  }
  return proxy.protocol + "//" + proxy.host;
}

export function validatePreferences(saved: Record<string, unknown>): Preferences {
    const prefs = { ...defaults };
    if (Array.isArray(saved.preferredTrackServices)) {
      prefs.preferredTrackServices = [...new Set(saved.preferredTrackServices.filter(
        (value): value is TrackSearchService => trackSearchServices.some(([id]) => id === value),
      ))].slice(0, trackSearchServiceLimit);
    }
    for (const name of ["preloadNext", "repeatQueue", "wholeCover", "amoled", "scheduled", "animations", "avatarMotion", "systemEmojis",
      "md3Loading", "md3Slider", "md3Switch", "md3Headings", "md3Navigation", "md3Floating", "md3Profile", "md3Player", "md3PlayerCoverColors", "nothingDots", "showCustomOverlay", "karaoke", "miniLike", "miniNext",
      "fullscreenVideoBackground", "fullscreenLyrics", "lyricAutoScroll", "previousImmediately", "doubleClickTracks", "continueSimilar", "pauseOnDisconnect", "mediaKeys", "skipFadeInAlbum",
      "rememberEq", "beatPulse", "timbreLighting", "wavePureSound",
      "pitchWithSpeed", "wallpaperEnabled", "glassCards", "hideTrackMeta", "soundyProxy"] as const) {
      const value = saved[name];
      if (typeof value === "boolean") prefs[name] = value;
    }
    for (const name of Object.keys(limits) as (keyof typeof limits)[]) {
      const value = saved[name];
      if (typeof value === "number" && Number.isFinite(value)) {
        const [min, max] = limits[name];
        prefs[name] = Math.max(min, Math.min(max, value));
      }
    }
    for (const name of Object.keys(options) as (keyof typeof options)[]) {
      if ((options[name] as readonly unknown[]).includes(saved[name])) {
        Object.assign(prefs, { [name]: saved[name] });
      }
    }
    for (const name of ["lightStart", "darkStart"] as const) {
      const value = saved[name];
      if (typeof value === "string" && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value)) prefs[name] = value;
    }
    if (saved.theme === undefined && saved.graphite === true) prefs.theme = "gray";
    if (saved.font === undefined && saved.systemFont === true) prefs.font = "system";
    if (typeof saved.seekStep === "number" && [5, 10, 15, 30].includes(saved.seekStep)) prefs.seekStep = saved.seekStep;
    if (typeof saved.outputDevice === "string" && saved.outputDevice.length <= 256) prefs.outputDevice = saved.outputDevice;
    if (typeof saved.proxyUrl === "string" && saved.proxyUrl.length <= 512) {
      try { prefs.proxyUrl = normalizeProxyUrl(saved.proxyUrl); } catch {}
    }
    if (typeof saved.yandexToken === "string" && saved.yandexToken.trim().length > 0 && saved.yandexToken.length <= 512) {
      prefs.yandexToken = saved.yandexToken.trim();
    }
    if (typeof saved.customAccent === "string" && /^#[0-9a-fA-F]{6}$/.test(saved.customAccent.trim())) {
      prefs.customAccent = saved.customAccent.trim();
    }
    const eq = (value: unknown) => Array.isArray(value) && value.length === 5 &&
      value.every(band => typeof band === "number" && Number.isFinite(band))
      ? value.map(band => Math.max(-12, Math.min(12, band))) : null;
    prefs.eq = eq(saved.eq) ?? prefs.eq;
    if (saved.deviceEq && typeof saved.deviceEq === "object") {
      prefs.deviceEq = Object.fromEntries(Object.entries(saved.deviceEq).slice(0, 30).flatMap(([id, curve]) => {
        const bands = eq(curve);
        return bands && id.length <= 260 ? [[id, bands]] : [];
      }));
    }
    const ids = (value: unknown): string[] => Array.isArray(value)
      ? [...new Set(value.filter((id): id is string => typeof id === "string" && id.length <= 200))]
      : [];
    const actions = (value: unknown) => ids(value).filter((id): id is MenuAction => defaultMenuOrder.includes(id as MenuAction));
    prefs.menuOrder = [...new Set([...actions(saved.menuOrder), ...defaultMenuOrder])];
    prefs.hiddenMenuActions = actions(saved.hiddenMenuActions);
    prefs.pinnedPlaylists = ids(saved.pinnedPlaylists).slice(0, 4);
    if (typeof saved.quickPlaylist === "string" && saved.quickPlaylist.length <= 200) prefs.quickPlaylist = saved.quickPlaylist;
    if (saved.waveTasteOverrides && typeof saved.waveTasteOverrides === "object") {
      const validFreqs = ["more", "normal", "less", "never"] as const;
      const overrides: Record<string, "more" | "normal" | "less" | "never"> = {};
      for (const [key, val] of Object.entries(saved.waveTasteOverrides as Record<string, unknown>)) {
        if (typeof key === "string" && key.length <= 100 && typeof val === "string" && (validFreqs as readonly string[]).includes(val)) {
          overrides[key] = val as "more" | "normal" | "less" | "never";
        }
      }
      prefs.waveTasteOverrides = overrides;
    }
    if (Array.isArray(saved.selectedTasteArtists)) {
      const seenNames = new Set<string>();
      const validArtists: SelectedTasteArtist[] = [];
      for (const item of saved.selectedTasteArtists) {
        if (!item || typeof item !== "object") continue;
        const name = typeof (item as any).name === "string" ? (item as any).name.trim() : "";
        const avatar = typeof (item as any).avatar === "string" ? (item as any).avatar.trim() : undefined;
        if (!name || name.length > 100 || seenNames.has(name.toLowerCase())) continue;
        seenNames.add(name.toLowerCase());
        validArtists.push({ name, avatar: avatar && avatar.length <= 512 ? avatar : undefined });
        if (validArtists.length >= 5) break;
      }
      prefs.selectedTasteArtists = validArtists;
    }
    if (saved.layout && typeof saved.layout === "object") {
      const positions = saved.layout as ControlLayout;
      for (const item of layoutItems) {
        const point = positions[item];
        if (point && Number.isInteger(point.x) && point.x >= 0 && point.x <= 12 &&
            Number.isInteger(point.y) && point.y >= 0 && point.y <= 8) {
          prefs.layout = { ...prefs.layout, [item]: { x: point.x, y: point.y } };
        }
      }
    }
    return prefs;
}

function read(): Preferences {
  try {
    const saved = JSON.parse(localStorage.getItem(accountStorageKey(key)) || "{}");
    return saved && typeof saved === "object" ? validatePreferences(saved) : defaults;
  } catch {
    return defaults;
  }
}

let preferences = read();
const listeners = new Set<() => void>();
export function loadAccountPreferences() {
  preferences = read();
  listeners.forEach(listener => listener());
}
export const getPlayerPreferences = () => preferences;
export function subscribePlayerPreferences(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
export function usePlayerPreferences() {
  return useSyncExternalStore(subscribePlayerPreferences, getPlayerPreferences);
}
export function setPlayerPreference<K extends keyof Preferences>(name: K, value: Preferences[K]) {
  if (preferences[name] === value) return;
  replacePlayerPreferences({ ...preferences, [name]: value });
}
export function setPlayerPreferences(patch: Partial<Preferences>) {
  replacePlayerPreferences({ ...preferences, ...patch });
}
export function replacePlayerPreferences(next: Preferences) {
  preferences = next;
  try { localStorage.setItem(accountStorageKey(key), JSON.stringify(preferences)); } catch {}
  listeners.forEach(listener => listener());
}
export function resetPlayerPreferences() { replacePlayerPreferences(defaults); }
export function trackActivation(run: () => void) {
  return {
    onClick: (event: { detail: number }) => {
      if (event.detail === 0 || !getPlayerPreferences().doubleClickTracks) run();
    },
    onDoubleClick: () => { if (getPlayerPreferences().doubleClickTracks) run(); },
  };
}

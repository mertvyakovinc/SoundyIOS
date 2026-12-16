import type { UserProfile, PinnedTrack } from "../types/profile";
import type { TrackItem } from "./audioPlayer";
import { AccountError, accountOrigin, accountRequest, type AccountUser, type AuthResult, type ManagedAccount, type AccountModeration, type SecurityPath } from "./accountApi";

type Collection = "history" | "likes" | "playlists" | "stats";
type Change = { col: Collection; id: string; data: any; modifiedAt: number; deleted?: boolean };
type Library = { seq: number; items: Record<string, Change>; pending: Record<string, Change> };
export type AccountPlaylist = {
  id: string; title: string; author: string; cover: string; description: string;
  duration: string; trackCount: number; tracks?: AccountTrack[];
};
export type AccountTrack = TrackItem & { duration: string; cover: string; source: string };
const sessionKey = "soundy_account_session_v1";
const rememberedAccountKey = "soundy_last_account_v1";
type RememberedAccount = { email: string; name: string; avatar: string };
const guest: UserProfile = {
  id: "guest", name: "Гость", username: "", bio: "", status: "",
  avatar: "/assets/placeholder.png", bannerGradient: "#181818", badge: "", isOnline: false,
  pinnedTrack: null, likedTrackIds: [], playlists: [],
  stats: { tracksPlayed: 0, hoursListened: 0, favoriteGenre: "" },
};
const deviceId = getDeviceId();
function getDeviceId() {
  const key = "soundy_account_device_v1";
  try {
    let id = localStorage.getItem(key);
    if (!id) {
      id = crypto.randomUUID();
      localStorage.setItem(key, id);
    }
    return id;
  } catch { return crypto.randomUUID(); }
}
const empty = (): Library => ({ seq: 0, items: {}, pending: {} });
const itemKey = ({ col, id }: Pick<Change, "col" | "id">) => col + ":" + id;
const get = <T>(key: string, fallback: T): T => {
  try { return JSON.parse(localStorage.getItem(key) || "null") ?? fallback; } catch { return fallback; }
};
const put = (key: string, value: unknown) => {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch {}
};
const syncPart = (s: string) => s.toLowerCase().replace(/ё/g, "е")
  .replace(/\s*[([][^)\]]*(official|audio|video|lyric|visuali[sz]er|remaster|hd|4k)[^)\]]*[)\]]/g, "")
  .replace(/[^\p{L}\p{N}]+/gu, " ").trim();
export const accountTrackKey = (t: Pick<TrackItem, "artist" | "title">) =>
  (syncPart(t.artist.split(",")[0]) + "|" + syncPart(t.title)).slice(0, 300);

const safeMedia = (value?: string) => value && /^(https?:\/\/|\/assets\/|data:image\/(?:png|jpeg|webp);base64,)/i.test(value) ? value : "";
const portable = (t: TrackItem) => t.source !== "local" && !/^(?:blob|file|asset|data):/i.test(t.audioUrl || t.url || "");
const wire = (t: TrackItem) => ({
  id: t.id, title: t.title, artist: t.artist, album: t.album, source: t.source,
  img: safeMedia(t.cover || t.coverUrl), url: safeMedia(t.audioUrl || t.url),
  duration: t.durationSec || (typeof t.duration === "number" ? t.duration :
    (t.duration || "").split(":").reduce((seconds, part) => seconds * 60 + (Number(part) || 0), 0)),
  durationStr: typeof t.duration === "string" ? t.duration : "",
  ...(t.explicit !== undefined ? { explicit: t.explicit } : {}),
  ...(t.aiGenerated ? { aiGenerated: true } : {}),
});
const unpack = (t: ReturnType<typeof wire>): AccountTrack => ({
  id: t.id, title: t.title, artist: t.artist, album: t.album, source: t.source || "",
  cover: safeMedia(t.img) || "/assets/placeholder.png", audioUrl: safeMedia(t.url),
  durationSec: t.duration, duration: t.durationStr || (t.duration
    ? Math.floor(t.duration / 60) + ":" + String(t.duration % 60).padStart(2, "0") : "0:00"),
  ...(t.explicit !== undefined ? { explicit: t.explicit } : {}),
  ...(t.aiGenerated ? { aiGenerated: true } : {}),
});

class ProfileStore {
  private session: AuthResult | null = null;
  private library = empty();
  private devicePlaylists: Record<string, AccountPlaylist> = {};
  private deviceLikes: AccountTrack[] = [];
  private listeners = new Set<() => void>();
  private version = 0;
  private timer: ReturnType<typeof setTimeout>;
  private activeSync: Promise<void> | null = null;
  private restored: Promise<void> | null = null;
  private retryCount = 0;
  private syncProblem = false;

  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => { this.listeners.delete(fn); };
  };
  getVersion = () => this.version;
  getAccountId = () => this.session?.user.id || guest.id;
  getSessionToken = () => this.session?.token || "";
  getSyncProblem = () => this.syncProblem;
  isAuthenticated = () => this.session !== null;
  chatRequest<T>(path: `/api/chat/${string}`, body?: unknown): Promise<T> {
    if (!this.session) return Promise.reject(new Error("Войди в Soundy, чтобы открыть чат."));
    return accountRequest<T>(path, body, this.session.token);
  }
  roomRequest<T>(path: `/api/rooms${string}`, body?: unknown): Promise<T> {
    if (!this.session) return Promise.reject(new Error("Войди в Soundy, чтобы использовать комнаты."));
    return accountRequest<T>(path, body, this.session.token);
  }
  async securityRequest<T>(path: SecurityPath, body?: unknown): Promise<T> {
    const session = this.session;
    if (!session) throw new Error("Сначала войди в аккаунт Soundy.");
    try {
      const data = await accountRequest<T>(path, body, session.token);
      if (this.session !== session) throw new Error("Аккаунт сменился.");
      return data;
    } catch (error) {
      if (this.session === session && error instanceof AccountError && error.status === 401 && error.code === "auth") {
        this.activate(null);
      }
      throw error;
    }
  }
  canManageAccounts = () => this.session?.user.role === "owner";

  private notify() {
    this.version++;
    this.listeners.forEach(fn => fn());
  }

  private cacheKey(id: string) { return "soundy_account_library:" + id; }

  private activate(session: AuthResult | null) {
    clearTimeout(this.timer);
    this.activeSync = null;
    this.retryCount = 0;
    this.syncProblem = false;
    this.session = session;
    this.library = session ? get(this.cacheKey(session.user.id), empty()) : empty();
    this.devicePlaylists = session ? get(accountStorageKey("soundy_device_playlists", session.user.id), {}) : {};
    this.deviceLikes = session ? get(accountStorageKey("soundy_device_likes", session.user.id), []) : [];
    put(sessionKey, session);
    if (session?.user.email) {
      const { name, email, avatar } = this.getActiveProfile();
      put(rememberedAccountKey, { name, email, avatar });
    }
    this.notify();
    if (session) this.schedule(30000);
  }

  getRememberedAccount = () => get<RememberedAccount | null>(rememberedAccountKey, null);

  forgetRememberedAccount = () => put(rememberedAccountKey, null);

  restore() {
    return this.restored ??= (async () => {
      const session = get<AuthResult | null>(sessionKey, null);
      if (!session?.token || !session.user?.id) return;
      let user = session.user;
      try {
        user = (await accountRequest<{ user: AccountUser }>("/api/me", undefined, session.token)).user;
      } catch (error) {
        if (error instanceof AccountError && (error.status === 401 || error.status === 403)) {
          put(sessionKey, null);
          return;
        }
      }
      this.activate({ token: session.token, user });
      void this.sync();
    })();
  }

  async signIn(session: AuthResult) {
    if (!session?.user?.id || !session.token) throw new Error("Сервер не вернул сессию.");
    const previous = this.session;
    if (previous && previous.token !== session.token) {
      void this.closeSession(previous);
    }
    this.activate(session);
    void this.sync();
    return this.getActiveProfile();
  }

  async logout() {
    const session = this.session;
    if (!session) return;
    const outgoing = this.closeSession(session);
    this.activate(null);
    await outgoing;
  }

  private async closeSession(session: AuthResult) {
    await this.flush().catch(() => {});
    await accountRequest("/api/auth/logout", {}, session.token).catch(() => {});
  }

  private schedule(delay: number) {
    clearTimeout(this.timer);
    if (this.session) this.timer = setTimeout(() => void this.sync(), delay);
  }

  refresh = () => { if (this.session) void this.sync(); };

  private async flush() {
    const session = this.session;
    if (this.activeSync) await this.activeSync;
    if (this.session === session && Object.keys(this.library.pending).length) await this.sync();
  }

  private sync(): Promise<void> {
    const session = this.session;
    if (!session) return Promise.resolve();
    if (this.activeSync) return this.activeSync;
    clearTimeout(this.timer);
    const library = this.library;
    const batch: Change[] = [];
    let size = 0;
    let fullReload = false;
    for (const change of Object.values(library.pending)) {
      // Keep requests below the server's 8 MB JSON limit even for large playlists.
      size += new TextEncoder().encode(JSON.stringify(change)).length + 1;
      if (size > 6 * 1024 * 1024) break;
      batch.push(change);
    }
    const task = accountRequest<{ seq: number; changes: Change[] }>("/api/sync", {
      since: library.seq, changes: batch,
    }, session.token).then(({ seq, changes }) => {
      if (this.library !== library) return;
      if (!Array.isArray(changes) || !Number.isSafeInteger(seq)) throw new Error("Invalid library response");
      if (seq < library.seq) {
        library.seq = 0;
        library.items = {};
        fullReload = true;
      } else {
        for (const change of changes) {
          const key = itemKey(change);
          if (change.deleted) delete library.items[key];
          else library.items[key] = change;
        }
        library.seq = seq;
      }
      for (const change of batch) {
        const key = itemKey(change);
        if (library.pending[key] === change) delete library.pending[key];
      }
      this.retryCount = 0;
      const recovered = this.syncProblem;
      this.syncProblem = false;
      if (batch.length || changes.length || recovered || fullReload) {
        this.save();
      }
    }).catch(error => {
      if (this.library !== library) return;
      if (error instanceof AccountError && (error.status === 401 || error.status === 403)) {
        this.activate(null);
        return;
      }
      this.retryCount++;
      if (!this.syncProblem) {
        this.syncProblem = true;
        this.notify();
      }
    }).finally(() => {
      if (this.library !== library) return;
      this.activeSync = null;
      this.schedule(this.retryCount ? Math.min(120000, 3000 * 2 ** Math.min(this.retryCount, 6))
        : fullReload || Object.keys(library.pending).length ? 750 : 30000);
    });
    this.activeSync = task;
    return task;
  }

  private save() {
    if (this.session) put(this.cacheKey(this.session.user.id), this.library);
    this.notify();
  }

  private enqueue(col: Collection, id: string, data: unknown, deleted = false) {
    if (!this.session) return;
    const change = { col, id, data, deleted, modifiedAt: Date.now() };
    this.library.pending[itemKey(change)] = change;
    this.save();
    this.schedule(800);
  }

  private items(col: Collection) {
    return Object.values({ ...this.library.items, ...this.library.pending })
      .filter(item => item.col === col && !item.deleted);
  }

  private getStats(id: string) {
    const key = itemKey({ col: "stats", id });
    return (this.library.pending[key] || this.library.items[key])?.data;
  }

  getSetting<T>(id: string, fallback: T): T { return this.getStats("tauri-" + id)?.value ?? fallback; }
  setSetting(id: string, value: unknown) { this.enqueue("stats", "tauri-" + id, { value }); }

  getLikes() {
    return [...this.items("likes").sort((a, b) => b.modifiedAt - a.modifiedAt)
      .map(item => ({ ...unpack(item.data.track), liked: true })), ...this.deviceLikes];
  }
  isLiked(track: TrackItem) {
    if (!portable(track)) return this.deviceLikes.some(item => item.id === track.id);
    const key = "likes:" + accountTrackKey(track);
    const item = this.library.pending[key] || this.library.items[key];
    return !!item && !item.deleted;
  }
  toggleLike(track: TrackItem) {
    if (!this.session) return;
    if (!portable(track)) {
      this.deviceLikes = this.isLiked(track)
        ? this.deviceLikes.filter(item => item.id !== track.id)
        : [{ ...unpack(wire(track)), source: "local", audioUrl: track.audioUrl, liked: true }, ...this.deviceLikes];
      put(accountStorageKey("soundy_device_likes"), this.deviceLikes.map(item => ({ ...item, audioUrl: "" })));
      this.notify();
      return;
    }
    this.enqueue("likes", accountTrackKey(track), { track: wire(track) }, this.isLiked(track));
  }
  getHistory() {
    return this.items("history").sort((a, b) => b.data.playedAt - a.data.playedAt)
      .map(item => unpack(item.data.track));
  }
  recordPlay(track: TrackItem) {
    if (!portable(track)) return;
    const id = "tauri-playback-" + deviceId;
    const stats = this.getStats(id) || {};
    this.enqueue("history", accountTrackKey(track), { track: wire(track), playedAt: Date.now() });
    this.enqueue("stats", id, { ...stats, TotalPlays: (Number(stats.TotalPlays) || 0) + 1 });
  }
  recordListening(seconds: number) {
    if (!this.session || seconds < 1) return;
    const id = "tauri-playback-" + deviceId;
    const stats = this.getStats(id) || {};
    this.enqueue("stats", id, { ...stats, ListenedSeconds: (Number(stats.ListenedSeconds) || 0) + Math.floor(seconds) });
  }

  getPlaylists(): AccountPlaylist[] {
    return [...this.items("playlists").sort((a, b) => b.modifiedAt - a.modifiedAt).map(item => {
      const tracks = (item.data.tracks || []).map(unpack);
      return {
        id: item.id, title: item.data.title, author: this.session?.user.name || "",
        cover: safeMedia(item.data.cover) || "/assets/placeholder.png",
        description: item.data.description || "", duration: "", trackCount: tracks.length, tracks,
      };
    }), ...Object.values(this.devicePlaylists)];
  }

  updatePlaylists(update: (current: AccountPlaylist[]) => AccountPlaylist[]) {
    const previous = this.getPlaylists();
    const next = update(previous);
    const old = new Map(previous.map(item => [item.id, item]));
    const local: Record<string, AccountPlaylist> = Object.create(null);
    for (const list of next) {
      const before = old.get(list.id);
      old.delete(list.id);
      if (list.tracks?.some(track => !portable(track))) {
        local[list.id] = list;
      } else if (before !== list) {
        this.enqueue("playlists", list.id, {
          title: list.title, cover: safeMedia(list.cover).slice(0, 1000),
          description: list.description, tracks: (list.tracks || []).slice(0, 2000).map(wire),
        });
      }
    }
    for (const list of old.values()) {
      if (!list.tracks?.some(track => !portable(track))) this.enqueue("playlists", list.id, null, true);
    }
    this.devicePlaylists = local;
    put(accountStorageKey("soundy_device_playlists"), Object.fromEntries(Object.entries(local).map(([id, list]) => [
      id, { ...list, tracks: list.tracks?.map(track => ({ ...track, audioUrl: /^blob:/i.test(track.audioUrl || "") ? "" : track.audioUrl })) },
    ])));
    this.notify();
  }

  getActiveProfile(): UserProfile {
    const user = this.session?.user;
    if (!user) return guest;
    const history = this.getHistory();
    const counts = new Map<string, number>();
    for (const track of history) counts.set(track.artist, (counts.get(track.artist) || 0) + 1);
    const artist = user.music?.topArtists?.[0] || [...counts].sort((a, b) => b[1] - a[1])[0]?.[0] || "";
    const deviceStats = this.items("stats").filter(item => item.id.startsWith("tauri-playback-"));
    const plays = deviceStats.reduce((sum, item) => sum + (Number(item.data.TotalPlays) || 0), 0);
    const seconds = deviceStats.reduce((sum, item) => sum + (Number(item.data.ListenedSeconds) || 0), 0);
    const avatarPreset = this.getSetting<string>("avatar-preset", "");
    return {
      ...guest, id: user.id, name: user.name, email: user.email,
      username: user.username ? "@" + user.username : "",
      bio: user.bio || "", status: user.statusText || "",
      avatar: avatarPreset.startsWith("/assets/Covers/") ? avatarPreset : user.avatar?.startsWith("/api/avatar/") ? accountOrigin + user.avatar : guest.avatar,
      badge: user.badges?.[0] || "", isOnline: user.presence === "online",
      pinnedTrack: this.getSetting<PinnedTrack | null>("pinned-track", null),
      likedTrackIds: this.getLikes().map(accountTrackKey),
      playlists: this.getPlaylists().map(p => ({ ...p, createdAt: "", tracks: p.tracks || [] })),
      stats: {
        tracksPlayed: Math.max((user.music?.totalPlays || 0) + plays, history.length),
        hoursListened: ((user.music?.listenedSeconds || 0) + seconds) / 3600,
        favoriteGenre: artist,
      },
    };
  }

  async listManagedAccounts() {
    const session = this.session;
    if (!session || session.user.role !== "owner") throw new Error("Управление доступно владельцу Soundy.");
    const users = await accountRequest<ManagedAccount[]>("/api/admin/users", undefined, session.token);
    if (this.session !== session) throw new Error("Аккаунт сменился.");
    if (!Array.isArray(users)) throw new Error("Сервер не вернул список аккаунтов.");
    return users;
  }

  async moderateAccount(id: string, changes: AccountModeration) {
    const session = this.session;
    if (!session || session.user.role !== "owner" || id === session.user.id || !/^[a-f0-9]{16}$/i.test(id)) {
      throw new Error("Нельзя изменить этот аккаунт.");
    }
    const user = await accountRequest<ManagedAccount>("/api/admin/users/" + id, changes, session.token);
    if (this.session !== session) throw new Error("Аккаунт сменился.");
    if (user.id !== id || typeof user.banned !== "boolean") throw new Error("Сервер не подтвердил изменение.");
    return user;
  }

  async updateActiveProfile(updates: { name: string; username?: string; bio: string; status: string }) {
    const session = this.session;
    if (!session) return;
    const { user } = await accountRequest<{ user: AccountUser }>("/api/me", {
      name: updates.name, username: updates.username, bio: updates.bio, statusText: updates.status,
    }, session.token);
    if (this.session !== session) return;
    session.user = user;
    put(sessionKey, session);
    this.notify();
  }

  setPinnedTrack(track: PinnedTrack | null) {
    if (!track || portable(track)) this.setSetting("pinned-track", track);
  }
  createPlaylist(title: string, cover = "/assets/placeholder.png") {
    const list = {
      id: crypto.randomUUID(), title, cover, author: this.session?.user.name || "",
      description: "", duration: "", trackCount: 0, tracks: [],
    };
    this.updatePlaylists(items => [list, ...items]);
  }
}

export const profileStore = new ProfileStore();

export const accountStorageKey = (key: string, id = profileStore.getAccountId()) => key + ":" + id;


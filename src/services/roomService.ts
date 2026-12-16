import { useSyncExternalStore } from "react";
import { accountOrigin } from "./accountApi";
import { audioPlayer, type TrackItem } from "./audioPlayer";
import { profileStore } from "./profileStore";

export interface RoomUser {
  id: string;
  name: string;
  username?: string;
  avatar?: string;
  isHost?: boolean;
}

export interface RoomTrack {
  id: string;
  title: string;
  artist: string;
  cover?: string;
  source?: string;
  duration?: string;
  durationSec?: number;
  streamUrl?: string;
}

export interface RoomMessage {
  id: string;
  timestamp: number;
  text: string;
  imageUrl?: string;
  reply?: { id: string; author: string; text: string } | null;
  reactions?: Record<string, string[]> | null;
  user: RoomUser;
}

export interface RoomDetails {
  id: string;
  name: string;
  isPublic: boolean;
  hostId: string;
  host: RoomUser;
  memberCount: number;
  members: RoomUser[];
  track: RoomTrack | null;
  isPlaying: boolean;
  positionSec: number;
  updatedAt: number;
  seq: number;
  messages: RoomMessage[];
}

export interface RoomSummary {
  id: string;
  name: string;
  isPublic: boolean;
  hostId: string;
  host: RoomUser;
  memberCount: number;
  track: RoomTrack | null;
  isPlaying: boolean;
}

interface RoomSnapshot {
  room: RoomDetails | null;
  publicRooms: RoomSummary[];
  loading: boolean;
  error: string;
  clockOffsetMs: number;
}

type SyncCallbacks = {
  playTrack: (track: TrackItem) => void;
  getCurrentTrack: () => TrackItem | null;
  getIsPlaying: () => boolean;
};

class RoomService {
  private snapshot: RoomSnapshot = {
    room: null,
    publicRooms: [],
    loading: false,
    error: "",
    clockOffsetMs: 0,
  };
  private listeners = new Set<() => void>();
  private pollTimer: ReturnType<typeof setTimeout> | null = null;
  private hostPushTimer: ReturnType<typeof setInterval> | null = null;
  private callbacks: SyncCallbacks | null = null;
  private lastAppliedSeq = -1;
  private lastSyncedTrackKey = "";
  private lastSyncedStreamUrl = "";
  private suppressingHostPushUntil = 0;
  private uploadedBlobUrls = new Map<string, string>();
  private uploadingBlobUrls = new Set<string>();
  private convertedCovers = new Map<string, string>();
  private convertingCovers = new Set<string>();

  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => { this.listeners.delete(fn); };
  };

  getSnapshot = () => this.snapshot;

  private update(patch: Partial<RoomSnapshot>) {
    this.snapshot = { ...this.snapshot, ...patch };
    this.listeners.forEach(fn => fn());
  }

  attachCallbacks(callbacks: SyncCallbacks) {
    this.callbacks = callbacks;
  }

  isHost(): boolean {
    const room = this.snapshot.room;
    if (!room) return false;
    return room.hostId === profileStore.getAccountId();
  }

  private toRoomTrack(track: TrackItem | null, overrideStreamUrl?: string): RoomTrack | null {
    if (!track || !track.title) return null;
    const direct = overrideStreamUrl || audioPlayer.getCurrentStreamUrl() || (typeof track.audioUrl === "string" && /^https:\/\//i.test(track.audioUrl) ? track.audioUrl : typeof track.url === "string" && /^https:\/\//i.test(track.url) ? track.url : "");
    const rawCover = track.cover || "";
    const shareCover = rawCover.startsWith("blob:")
      ? (this.convertedCovers.get(rawCover) || "")
      : rawCover;
    return {
      id: String(track.id || ""),
      title: track.title,
      artist: track.artist || "",
      cover: shareCover,
      source: track.source || "",
      duration: typeof track.duration === "string" ? track.duration : "",
      durationSec: Number.isFinite(Number(track.durationSec)) ? Number(track.durationSec) : 0,
      streamUrl: direct,
    };
  }

  private async ensureCoverDataUrl(blobCoverUrl: string): Promise<string | null> {
    const existing = this.convertedCovers.get(blobCoverUrl);
    if (existing) return existing;
    if (this.convertingCovers.has(blobCoverUrl)) return null;
    this.convertingCovers.add(blobCoverUrl);
    try {
      const img = new Image();
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error("cover load failed"));
        img.src = blobCoverUrl;
      });
      const maxDim = 400;
      const scale = Math.min(1, maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
      const w = Math.max(1, Math.round((img.naturalWidth || maxDim) * scale));
      const h = Math.max(1, Math.round((img.naturalHeight || maxDim) * scale));
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d");
      if (!ctx) return null;
      ctx.drawImage(img, 0, 0, w, h);
      const dataUrl = canvas.toDataURL("image/jpeg", 0.82);
      if (dataUrl.length <= 95_000) {
        this.convertedCovers.set(blobCoverUrl, dataUrl);
        return dataUrl;
      }
      return null;
    } catch {
      return null;
    } finally {
      this.convertingCovers.delete(blobCoverUrl);
    }
  }

  private async ensureLocalAudioUploaded(roomId: string, blobUrl: string): Promise<string | null> {
    const cacheKey = `${roomId}::${blobUrl}`;
    const existing = this.uploadedBlobUrls.get(cacheKey);
    if (existing) return existing;
    if (this.uploadingBlobUrls.has(cacheKey)) return null;

    const token = profileStore.getSessionToken();
    if (!token) return null;
    this.uploadingBlobUrls.add(cacheKey);
    try {
      const blob = await fetch(blobUrl).then(r => r.blob());
      if (!blob || blob.size === 0 || blob.size > 150 * 1024 * 1024) return null;
      const base = (typeof import.meta !== "undefined" && (import.meta as any).env?.DEV) ? "" : accountOrigin;
      const res = await fetch(`${base}/api/rooms/${encodeURIComponent(roomId)}/audio`, {
        method: "POST",
        headers: {
          "X-Soundy-Token": token,
          "Content-Type": blob.type && blob.type.startsWith("audio/") ? blob.type : "audio/flac",
        },
        body: blob,
      });
      if (!res.ok) return null;
      const data = await res.json();
      if (typeof data?.url === "string" && data.url.startsWith("https://")) {
        this.uploadedBlobUrls.set(cacheKey, data.url);
        return data.url;
      }
      return null;
    } catch {
      return null;
    } finally {
      this.uploadingBlobUrls.delete(cacheKey);
    }
  }

  private trackKey(t: { id?: string; title?: string; artist?: string } | null): string {
    if (!t) return "";
    return `${t.id || ""}::${t.artist || ""}::${t.title || ""}`;
  }

  async refreshPublicRooms(): Promise<RoomSummary[]> {
    if (!profileStore.isAuthenticated()) return [];
    try {
      const data = await profileStore.roomRequest<{ rooms: RoomSummary[]; serverTime: number }>("/api/rooms");
      const list = Array.isArray(data.rooms) ? data.rooms : [];
      this.update({ publicRooms: list, error: "" });
      return list;
    } catch (err) {
      this.update({ error: err instanceof Error ? err.message : "Не удалось загрузить комнаты" });
      return [];
    }
  }

  async createRoom(name?: string, isPublic = true): Promise<RoomDetails | null> {
    this.update({ loading: true, error: "" });
    try {
      const current = this.callbacks?.getCurrentTrack() ?? null;
      const isPlaying = this.callbacks?.getIsPlaying() ?? false;
      const positionSec = audioPlayer.getCurrentTime();
      const data = await profileStore.roomRequest<{ room: RoomDetails; serverTime: number }>("/api/rooms", {
        name,
        isPublic,
        track: this.toRoomTrack(current),
        isPlaying,
        positionSec,
      });
      this.enterRoom(data.room, data.serverTime, true);
      return data.room;
    } catch (err) {
      this.update({ loading: false, error: err instanceof Error ? err.message : "Не удалось создать комнату" });
      return null;
    }
  }

  async joinRoom(code: string): Promise<RoomDetails | null> {
    const clean = code.trim().toUpperCase();
    if (!clean) {
      this.update({ error: "Введи код комнаты." });
      return null;
    }
    this.update({ loading: true, error: "" });
    try {
      const data = await profileStore.roomRequest<{ room: RoomDetails; serverTime: number }>(`/api/rooms/${encodeURIComponent(clean)}/join`, {});
      this.enterRoom(data.room, data.serverTime, false);
      return data.room;
    } catch (err) {
      this.update({ loading: false, error: err instanceof Error ? err.message : "Комната не найдена" });
      return null;
    }
  }

  async leaveRoom(): Promise<void> {
    const room = this.snapshot.room;
    this.stopLoops();
    this.lastAppliedSeq = -1;
    this.lastSyncedTrackKey = "";
    this.lastSyncedStreamUrl = "";
    this.update({ room: null, loading: false, error: "" });
    if (room && profileStore.isAuthenticated()) {
      try {
        await profileStore.roomRequest(`/api/rooms/${encodeURIComponent(room.id)}/leave`, {});
      } catch {}
    }
    void this.refreshPublicRooms();
  }

  private async uploadChatImage(roomId: string, blob: Blob): Promise<string> {
    const token = profileStore.getSessionToken();
    if (!token) throw new Error("Нужна авторизация");
    const base = (typeof import.meta !== "undefined" && (import.meta as any).env?.DEV) ? "" : accountOrigin;
    const res = await fetch(`${base}/api/rooms/${encodeURIComponent(roomId)}/chat-image`, {
      method: "POST",
      headers: {
        "X-Soundy-Token": token,
        "Content-Type": blob.type && blob.type.startsWith("image/") ? blob.type : "image/webp",
      },
      body: blob,
    });
    if (!res.ok) {
      let msg = "Не удалось загрузить фото";
      try {
        const err = await res.json();
        if (typeof err?.message === "string" && err.message) msg = err.message;
      } catch {}
      throw new Error(msg);
    }
    const data = await res.json();
    if (typeof data?.imageUrl !== "string" || !data.imageUrl) {
      throw new Error("Сервер не вернул ссылку на фото");
    }
    return data.imageUrl;
  }

  async sendMessage(text: string, imageBlob?: Blob | null, replyId?: string | null): Promise<void> {
    const room = this.snapshot.room;
    if (!room) return;
    const clean = text.trim();
    if (!clean && !imageBlob) return;
    let imageUrl: string | undefined;
    if (imageBlob) {
      imageUrl = await this.uploadChatImage(room.id, imageBlob);
    }
    const data = await profileStore.roomRequest<{ room: RoomDetails; serverTime: number }>(
      `/api/rooms/${encodeURIComponent(room.id)}/chat`,
      {
        text: clean,
        ...(imageUrl ? { imageUrl } : {}),
        ...(replyId ? { replyId } : {}),
      },
    );
    this.applyRoomUpdate(data.room, data.serverTime);
  }

  async reactToMessage(messageId: string, emoji: string): Promise<void> {
    const room = this.snapshot.room;
    if (!room) return;
    const data = await profileStore.roomRequest<{ reactions: Record<string, string[]> }>(
      `/api/rooms/${encodeURIComponent(room.id)}/react`,
      { messageId, emoji },
    );
    const updatedMessages = room.messages.map((m) =>
      m.id === messageId ? { ...m, reactions: data.reactions } : m,
    );
    this.update({ room: { ...room, messages: updatedMessages } });
  }

  async pushHostState(force = false): Promise<void> {
    const room = this.snapshot.room;
    if (!room || !this.isHost()) return;
    if (!force && Date.now() < this.suppressingHostPushUntil) return;
    const current = this.callbacks?.getCurrentTrack() ?? null;
    const isPlaying = this.callbacks?.getIsPlaying() ?? false;
    const positionSec = audioPlayer.getCurrentTime();
    let uploadedUrl: string | undefined;
    const activeSrc = audioPlayer.getCurrentAudioSrc();
    const blobCandidate = activeSrc.startsWith("blob:")
      ? activeSrc
      : (typeof current?.audioUrl === "string" && current.audioUrl.startsWith("blob:") ? current.audioUrl : "");
    if (blobCandidate) {
      const cacheKey = `${room.id}::${blobCandidate}`;
      uploadedUrl = this.uploadedBlobUrls.get(cacheKey);
      if (!uploadedUrl && !this.uploadingBlobUrls.has(cacheKey)) {
        void this.ensureLocalAudioUploaded(room.id, blobCandidate).then((url) => {
          if (url && this.isHost() && this.snapshot.room?.id === room.id) {
            void this.pushHostState(true);
          }
        });
      }
    }
    const coverUrl = current?.cover || "";
    if (coverUrl.startsWith("blob:") && !this.convertedCovers.has(coverUrl) && !this.convertingCovers.has(coverUrl)) {
      void this.ensureCoverDataUrl(coverUrl).then((dataUrl) => {
        if (dataUrl && this.isHost() && this.snapshot.room?.id === room.id) {
          void this.pushHostState(true);
        }
      });
    }
    try {
      const data = await profileStore.roomRequest<{ room: RoomDetails; serverTime: number }>(
        `/api/rooms/${encodeURIComponent(room.id)}/state`,
        {
          track: this.toRoomTrack(current, uploadedUrl),
          isPlaying,
          positionSec,
        },
      );
      this.lastAppliedSeq = data.room.seq;
      this.lastSyncedTrackKey = this.trackKey(data.room.track);
      this.applyRoomUpdate(data.room, data.serverTime, false);
    } catch {}
  }

  private enterRoom(room: RoomDetails, serverTime: number, asCreator: boolean) {
    this.stopLoops();
    this.lastAppliedSeq = asCreator ? room.seq : -1;
    this.lastSyncedTrackKey = asCreator ? this.trackKey(room.track) : "";
    this.lastSyncedStreamUrl = asCreator ? (room.track?.streamUrl || "") : "";
    if (!asCreator && !room.track) {
      audioPlayer.pause();
    }
    this.applyRoomUpdate(room, serverTime, !asCreator);
    this.update({ loading: false, error: "" });
    this.startPolling();
    this.startHostHeartbeat();
  }

  private applyRoomUpdate(room: RoomDetails, serverTime: number, syncPlayback = true) {
    const clockOffsetMs = Number.isFinite(serverTime) ? serverTime - Date.now() : this.snapshot.clockOffsetMs;
    this.update({ room, clockOffsetMs });

    if (!syncPlayback || this.isHost() || !this.callbacks) return;
    const remoteKey = this.trackKey(room.track);
    const localKey = this.trackKey(audioPlayer.getCurrentTrack() || this.callbacks.getCurrentTrack());
    const remoteStream = room.track?.streamUrl || "";
    const isLocalHostTrack = Boolean(room.track && (room.track.source === "local" || /^(?:local|folder)_/.test(room.track.id || "")));
    const seqChanged = room.seq !== this.lastAppliedSeq;
    this.lastAppliedSeq = room.seq;

    if (isLocalHostTrack && !remoteStream) {
      if (localKey !== remoteKey) audioPlayer.pause();
      // Wait for host's local Hi-Res file upload to finish instead of falling back to YouTube.
      return;
    }

    const streamUpdated = Boolean(remoteStream && remoteStream !== this.lastSyncedStreamUrl);
    if (room.track && (remoteKey !== this.lastSyncedTrackKey || remoteKey !== localKey || streamUpdated)) {
      this.lastSyncedTrackKey = remoteKey;
      this.lastSyncedStreamUrl = remoteStream;
      this.suppressingHostPushUntil = Date.now() + 1500;
      const item: TrackItem & { allowQueryFallback?: boolean } = {
        id: room.track.id || `room:${room.track.artist}:${room.track.title}`,
        title: room.track.title,
        artist: room.track.artist,
        cover: room.track.cover || "/assets/placeholder.png",
        source: (room.track.source as TrackItem["source"]) || "ym",
        duration: room.track.duration || "0:00",
        durationSec: room.track.durationSec || 0,
        ...(remoteStream ? { audioUrl: remoteStream } : {}),
        allowQueryFallback: !isLocalHostTrack,
      };
      this.callbacks.playTrack(item);
      return;
    }

    const estimatedPos = room.isPlaying
      ? room.positionSec + Math.max(0, (Date.now() + clockOffsetMs - room.updatedAt) / 1000)
      : room.positionSec;

    const localPlaying = this.callbacks.getIsPlaying();
    if (room.track && room.isPlaying !== localPlaying) {
      if (room.isPlaying) audioPlayer.play();
      else audioPlayer.pause();
    }

    const drift = Math.abs(audioPlayer.getCurrentTime() - estimatedPos);
    if (room.track && (drift > 0.9 || (seqChanged && drift > 0.35))) {
      audioPlayer.seek(estimatedPos);
    }
  }

  private startPolling() {
    let active = true;
    const prevStop = this.stopLoops.bind(this);
    const loopId = Date.now();
    (this as any)._loopId = loopId;

    const tick = async () => {
      if (!active || (this as any)._loopId !== loopId) return;
      const room = this.snapshot.room;
      if (!room || !profileStore.isAuthenticated()) return;
      try {
        const endpoint = this.isHost()
          ? `/api/rooms/${encodeURIComponent(room.id)}`
          : `/api/rooms/${encodeURIComponent(room.id)}/wait?seq=${room.seq}&msgCount=${room.messages.length}`;
        const data = await profileStore.roomRequest<{ room?: RoomDetails; unchanged?: boolean; serverTime: number }>(
          endpoint as `/api/rooms${string}`,
        );
        if (this.snapshot.room?.id === room.id && data.room) {
          this.applyRoomUpdate(data.room, data.serverTime, true);
        }
      } catch (err: any) {
        if (err?.status === 404) {
          this.stopLoops();
          this.update({ room: null, error: "Комната была закрыта." });
          return;
        }
        await new Promise(r => setTimeout(r, 800));
      }
      if (active && (this as any)._loopId === loopId && this.snapshot.room?.id === room.id) {
        if (this.isHost()) {
          this.pollTimer = setTimeout(tick, 4000);
        } else {
          void tick();
        }
      }
    };
    void prevStop;
    void tick();
  }

  private startHostHeartbeat() {
    this.hostPushTimer = setInterval(() => {
      if (this.isHost()) {
        void this.pushHostState(false);
      }
    }, 5000);
  }

  private stopLoops() {
    (this as any)._loopId = 0;
    if (this.pollTimer) {
      clearTimeout(this.pollTimer);
      this.pollTimer = null;
    }
    if (this.hostPushTimer) {
      clearInterval(this.hostPushTimer);
      this.hostPushTimer = null;
    }
  }
}

export const roomService = new RoomService();

export function useRoomState() {
  return useSyncExternalStore(roomService.subscribe, roomService.getSnapshot);
}

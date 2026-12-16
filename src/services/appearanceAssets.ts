import { accountStorageKey } from "./profileStore";
import { useEffect, useState, useSyncExternalStore } from "react";

type Asset = "font" | "overlay" | "wallpaper";
const eventName = "soundy-appearance-asset";
const coverEventName = "soundy-custom-covers-changed";
const COVER_PREFIX = "track_cover::";

const customCoverUrls = new Map<string, string>();
let customCoverVersion = 0;
let coversInitialized = false;

function openAssets(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("soundy-appearance", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("assets");
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function readAppearanceAsset(key: Asset): Promise<File | null> {
  const storageKey = accountStorageKey(key);
  const db = await openAssets();
  try {
    return await new Promise((resolve, reject) => {
      const request = db.transaction("assets").objectStore("assets").get(storageKey);
      request.onsuccess = () => resolve(request.result ?? null);
      request.onerror = () => reject(request.error);
    });
  } finally { db.close(); }
}

export async function saveAppearanceAsset(key: Asset, file: File | null) {
  const storageKey = accountStorageKey(key);
  const db = await openAssets();
  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction("assets", "readwrite");
      const store = transaction.objectStore("assets");
      if (file) store.put(file, storageKey);
      else store.delete(storageKey);
      transaction.oncomplete = () => resolve();
      transaction.onabort = () => reject(transaction.error);
    });
  } finally { db.close(); }
  window.dispatchEvent(new CustomEvent(eventName, { detail: key }));
}

export function useAppearanceAsset(key: Asset, enabled = true) {
  const [file, setFile] = useState<File | null>(null);
  useEffect(() => {
    if (!enabled) return;
    let request = 0;
    const load = async () => {
      const id = ++request;
      const next = await readAppearanceAsset(key).catch(() => null);
      if (id === request) setFile(next);
    };
    const changed = (event: Event) => {
      if ((event as CustomEvent<Asset>).detail === key) void load();
    };
    void load();
    window.addEventListener(eventName, changed);
    return () => {
      request++;
      window.removeEventListener(eventName, changed);
    };
  }, [key, enabled]);
  return enabled ? file : null;
}

export function getTrackCoverKey(track: { id?: string; artist?: string; title?: string } | null | undefined): string {
  if (!track) return "";
  const artist = String(track.artist || "").trim().toLowerCase();
  const title = String(track.title || "").trim().toLowerCase();
  if (artist && title) return `${COVER_PREFIX}${artist}:::${title}`;
  if (track.id) return `${COVER_PREFIX}id:${track.id}`;
  return "";
}

function notifyCoversChanged() {
  customCoverVersion++;
  window.dispatchEvent(new CustomEvent(coverEventName));
}

export async function initCustomCovers(): Promise<void> {
  if (coversInitialized || typeof indexedDB === "undefined") return;
  coversInitialized = true;
  try {
    const db = await openAssets();
    try {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction("assets", "readonly");
        const store = tx.objectStore("assets");
        const req = store.openCursor();
        req.onsuccess = () => {
          const cursor = req.result;
          if (!cursor) { resolve(); return; }
          const k = String(cursor.key || "");
          if (k.includes(COVER_PREFIX) && cursor.value instanceof Blob) {
            const normalizedKey = k.slice(k.indexOf(COVER_PREFIX));
            const old = customCoverUrls.get(normalizedKey);
            if (old) URL.revokeObjectURL(old);
            customCoverUrls.set(normalizedKey, URL.createObjectURL(cursor.value));
          }
          cursor.continue();
        };
        req.onerror = () => reject(req.error);
      });
      if (customCoverUrls.size > 0) notifyCoversChanged();
    } finally {
      db.close();
    }
  } catch {}
}

export async function saveTrackCover(
  track: { id?: string; artist?: string; title?: string },
  file: File | null
): Promise<void> {
  const rawKey = getTrackCoverKey(track);
  if (!rawKey) return;
  const db = await openAssets();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction("assets", "readwrite");
      const store = tx.objectStore("assets");
      if (file) store.put(file, rawKey);
      else store.delete(rawKey);
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
  const prev = customCoverUrls.get(rawKey);
  if (prev) URL.revokeObjectURL(prev);
  if (file) {
    customCoverUrls.set(rawKey, URL.createObjectURL(file));
  } else {
    customCoverUrls.delete(rawKey);
  }
  notifyCoversChanged();
}

export async function clearAllTrackCovers(): Promise<void> {
  const db = await openAssets();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction("assets", "readwrite");
      const store = tx.objectStore("assets");
      const req = store.openCursor();
      req.onsuccess = () => {
        const cursor = req.result;
        if (!cursor) { resolve(); return; }
        if (String(cursor.key || "").includes(COVER_PREFIX)) {
          cursor.delete();
        }
        cursor.continue();
      };
      req.onerror = () => reject(req.error);
    });
  } finally {
    db.close();
  }
  for (const url of customCoverUrls.values()) {
    URL.revokeObjectURL(url);
  }
  customCoverUrls.clear();
  notifyCoversChanged();
}

export function getCustomTrackCover(track: { id?: string; artist?: string; title?: string } | null | undefined): string | undefined {
  const key = getTrackCoverKey(track);
  return key ? customCoverUrls.get(key) : undefined;
}

export function getCustomCoverCount(): number {
  return customCoverUrls.size;
}

const subscribeCovers = (cb: () => void) => {
  window.addEventListener(coverEventName, cb);
  return () => window.removeEventListener(coverEventName, cb);
};

export function useCustomCoverVersion(): number {
  return useSyncExternalStore(subscribeCovers, () => customCoverVersion, () => 0);
}

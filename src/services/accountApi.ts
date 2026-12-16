import { invoke, isTauri } from "@tauri-apps/api/core";

export const accountOrigin = "https://soundy.space";

export type AccountRole = "owner" | "admin" | "moderator" | "user";
export type AssignableAccountRole = Exclude<AccountRole, "owner">;

export interface PublicUserTrack {
  id: string;
  title: string;
  artist: string;
  cover?: string;
  source?: string;
  duration?: number;
}

export interface AccountUser {
  id: string;
  email: string;
  role?: AccountRole;
  name: string;
  username?: string;
  avatar?: string;
  banner?: string;
  avatarFrame?: string;
  createdAt?: number;
  lastSeen?: number;
  bio?: string;
  statusText?: string;
  presence?: string;
  badges?: string[];
  shareListening?: boolean;
  music?: {
    totalPlays: number;
    uniqueTracks?: number;
    listenedSeconds: number;
    topArtists?: string[];
    topTracks?: PublicUserTrack[];
  };
}

export async function fetchPublicUser(identifier: string): Promise<AccountUser> {
  const clean = identifier.trim().replace(/^@/, "");
  const res = await accountRequest<{ user: AccountUser }>(`/api/user/${encodeURIComponent(clean)}`);
  return res.user;
}

export class AccountError extends Error {
  constructor(public status: number, public code: string, message: string) { super(message); }
}

export async function accountRequest<T>(path: string, body?: unknown, token?: string): Promise<T> {
  const method = body === undefined ? "GET" : "POST";
  const requestBody = body === undefined ? undefined : JSON.stringify(body);
  let status: number;
  let raw: string;
  try {
    let handledByTauri = false;
    if (isTauri() && !path.startsWith("/api/rooms")) {
      try {
        ({ status, body: raw } = await invoke<{ status: number; body: string }>("account_request", {
          path, method, body: requestBody, token,
        }));
        handledByTauri = true;
      } catch (err) {
        console.warn("[Soundy Auth] invoke account_request failed, falling back to fetch:", err);
      }
    }
    if (!handledByTauri) {
      const url = import.meta.env.DEV && !isTauri() ? path : accountOrigin + path;
      const response = await fetch(url, {
        method, body: requestBody, cache: "no-store", credentials: "omit", redirect: "error",
        headers: {
          ...(requestBody !== undefined ? { "Content-Type": "application/json" } : {}),
          ...(token ? { "X-Soundy-Token": token } : {}),
        },
        signal: AbortSignal.timeout(15000),
      });
      status = response.status;
      raw = await response.text();
    }
  } catch {
    throw new AccountError(0, "network", "Нет связи с сервером Soundy. Попробуй ещё раз.");
  }
  let data;
  try { data = JSON.parse(raw); } catch { data = null; }
  if (status < 200 || status >= 300 || !data || typeof data !== "object") {
    throw new AccountError(status, data?.error || "server", data?.message || "Сервер Soundy не смог выполнить запрос.");
  }
  return data as T;
}

export type ManagedAccount = AccountUser & { banned: boolean; banReason?: string };
export type AccountModeration = { role: AssignableAccountRole } | { banned: boolean; banReason?: string };

export type AuthResult = { token: string; user: AccountUser };
export type AuthProgress = AuthResult | { twoFactorRequired: true; challenge: string };

export interface AccountSecurity {
  email: string;
  twoFactorEnabled: boolean;
  recoveryRemaining: number;
  sessions: { id: string; current: boolean; device: string; createdAt: number; lastSeen: number }[];
}

export type SecurityPath =
  | "/api/auth/security" | "/api/auth/sessions/revoke" | "/api/auth/password"
  | "/api/auth/2fa/setup" | "/api/auth/2fa/enable" | "/api/auth/2fa/disable" | "/api/auth/2fa/recovery";


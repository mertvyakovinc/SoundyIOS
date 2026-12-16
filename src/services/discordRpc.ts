import { accountStorageKey } from "./profileStore";
import { invoke } from "@tauri-apps/api/core";

export interface DiscordActivity {
  title: string;
  artist: string;
  album?: string;
  cover_url?: string;
  duration_sec?: number;
  current_time_sec?: number;
  is_playing: boolean;
}

class DiscordRpcService {
  private isEnabled: boolean = true;
  private lastActivity: DiscordActivity | null = null;
  private debounceTimer: number | null = null;

  constructor() { this.loadAccount(); }

  public loadAccount() {
    this.isEnabled = false;
    try {
      const saved = localStorage.getItem(accountStorageKey("soundy_discord_rpc_enabled"));
      if (saved !== null) {
        this.isEnabled = saved === "true";
      }
    } catch {}
  }

  public setEnabled(enabled: boolean) {
    this.isEnabled = enabled;
    try {
      localStorage.setItem(accountStorageKey("soundy_discord_rpc_enabled"), enabled ? "true" : "false");
    } catch {}
    if (!enabled) {
      this.clearActivity();
    } else if (this.lastActivity) {
      this.updateActivity(this.lastActivity);
    }
  }

  public getEnabled(): boolean {
    return this.isEnabled;
  }

  public updateActivity(activity: DiscordActivity) {
    this.lastActivity = activity;
    if (!this.isEnabled) return;

    if (this.debounceTimer !== null) {
      window.clearTimeout(this.debounceTimer);
    }

    this.debounceTimer = window.setTimeout(async () => {
      try {
        await invoke("set_discord_activity", { activity });
      } catch (err) {
        console.warn("[Discord RPC] Failed to set activity:", err);
      }
    }, 80);
  }

  public async clearActivity() {
    this.lastActivity = null;
    if (this.debounceTimer !== null) window.clearTimeout(this.debounceTimer);
    this.debounceTimer = null;
    try {
      await invoke("clear_discord_activity");
    } catch (err) {
      console.warn("[Discord RPC] Failed to clear activity:", err);
    }
  }
}

export const discordRpc = new DiscordRpcService();

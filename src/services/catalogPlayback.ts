import type { TrackItem } from "./audioPlayer";

export type CatalogProvider = never;

export interface CatalogPlayback {
  url: string;
  kind: "flac" | "youtube";
}

export const MUSICBRAINZ_API = "https://musicbrainz.org/ws/2/";
export const catalogProviderNames: Record<string, string> = {};

export function catalogProvider(_source?: string): CatalogProvider | undefined {
  return undefined;
}

export function catalogTrackId(_id: unknown, _provider: CatalogProvider): string | undefined {
  return undefined;
}

export function trackCatalogProvider(_track: TrackItem): CatalogProvider | undefined {
  return undefined;
}

export function catalogTrackLink(_value: string): { provider: CatalogProvider; id: string } | undefined {
  return undefined;
}

export async function resolveCatalogPlayback(
  _track: TrackItem,
  _quality: "4k" | "1411k" | "320k",
  _loadText: (url: string) => Promise<string>,
  _checkDuration: (url: string, expectedSeconds?: number) => Promise<boolean>,
): Promise<CatalogPlayback | null> {
  return null;
}

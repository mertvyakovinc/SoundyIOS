import { TrackArtistLinks } from "./TrackArtistLinks";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { normalizeCoverUrl } from "./CoverImage";
import { musicApi, YandexChartEntry, YandexPlaylistPreview } from "../services/musicApi";
import { TrackItem } from "../services/audioPlayer";
import "../worldCharts.css";

type ChartRegion = "world" | "russia";

export interface OpenedChartPlaylist {
  id: string;
  title: string;
  author: string;
  trackCount: number;
  duration: string;
  description: string;
  cover: string;
  tracks: TrackItem[];
}

interface WorldChartsSectionProps {
  onPlayTrack: (track: TrackItem, queue: TrackItem[]) => void;
  onOpenArtist: (name: string) => void;
  onOpenPlaylist: (playlist: OpenedChartPlaylist) => void;
}

interface ChartRow {
  id: string;
  rank: number;
  title: string;
  subtitle: string;
  artistLinks?: React.ReactNode;
  cover: string;
  duration?: string;
  trend?: "up" | "down" | "same";
  round?: boolean;
  busy?: boolean;
  onActivate: () => void;
}

const labels = {
  title: "\u0427\u0430\u0440\u0442\u044b",
  subtitle: "\u0422\u043e\u043f\u044b \u044f\u043d\u0434\u0435\u043a\u0441 \u043c\u0443\u0437\u044b\u043a\u0438 \u043f\u043e \u043f\u043e\u043f\u0443\u043b\u044f\u0440\u043d\u043e\u0441\u0442\u0438",
  world: "\u041c\u0438\u0440",
  russia: "\u0420\u043e\u0441\u0441\u0438\u044f",
  tracks: "\u0422\u0440\u0435\u043a\u0438",
  playlists: "\u041f\u043b\u0435\u0439\u043b\u0438\u0441\u0442\u044b",
  artists: "\u0418\u0441\u043f\u043e\u043b\u043d\u0438\u0442\u0435\u043b\u0438",
  albums: "\u0410\u043b\u044c\u0431\u043e\u043c\u044b",
  retry: "\u041e\u0431\u043d\u043e\u0432\u0438\u0442\u044c",
  showAll: "\u041f\u043e\u043a\u0430\u0437\u0430\u0442\u044c \u0432\u0441\u0435",
  collapse: "\u0421\u0432\u0435\u0440\u043d\u0443\u0442\u044c",
  loading: "\u0417\u0430\u0433\u0440\u0443\u0436\u0430\u0435\u043c \u043c\u0438\u0440\u043e\u0432\u043e\u0439 \u0447\u0430\u0440\u0442...",
  empty: "\u0427\u0430\u0440\u0442 \u043f\u043e\u043a\u0430 \u043d\u0435\u0434\u043e\u0441\u0442\u0443\u043f\u0435\u043d",
  playlistError: "\u041d\u0435 \u0443\u0434\u0430\u043b\u043e\u0441\u044c \u0437\u0430\u0433\u0440\u0443\u0437\u0438\u0442\u044c \u043f\u043b\u0435\u0439\u043b\u0438\u0441\u0442",
  worldChart: "\u041c\u0438\u0440\u043e\u0432\u043e\u0439 \u0447\u0430\u0440\u0442",
  worldTopTen: "\u0422\u043e\u043f-10 \u043c\u0438\u0440\u0430",
  rising: "\u0420\u0430\u0441\u0442\u0443\u0442 \u0432 \u0447\u0430\u0440\u0442\u0435",
  inChart: "\u0442\u0440\u0435\u043a\u043e\u0432 \u0432 \u0447\u0430\u0440\u0442\u0435",
  chartMix: "\u0421\u0431\u043e\u0440\u043a\u0430 \u0438\u0437 \u0447\u0430\u0440\u0442\u0430",
  source: "Yandex Music",
};

function formatDuration(value?: string | number): string {
  if (typeof value === "string") return value;
  if (typeof value !== "number" || !Number.isFinite(value)) return "";
  const seconds = value > 10000 ? Math.round(value / 1000) : Math.round(value);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

function trendSymbol(trend?: ChartRow["trend"]): string {
  if (trend === "up") return "\u2191";
  if (trend === "down") return "\u2193";
  return "\u2014";
}

function ChartCard({
  title,
  icon,
  rows,
  loading,
  error,
}: {
  title: string;
  icon: React.ReactNode;
  rows: ChartRow[];
  loading: boolean;
  expanded?: boolean;
  onToggle?: () => void;
  error?: string;
}) {
  const visibleRows = useMemo(() => rows.slice(0, 25), [rows]);

  return (
    <section className="global-chart-card">
      <div className="global-chart-card-heading">
        <div className="global-chart-card-title">
          {icon}
          <span>{title}</span>
        </div>
        <span className="global-chart-count">{visibleRows.length || "—"}</span>
      </div>

      {loading ? (
        <div className="global-chart-state">{labels.loading}</div>
      ) : visibleRows.length ? (
        <div className="global-chart-list">
          {visibleRows.map((row) => (
            <div className="global-chart-row" key={row.id} aria-busy={row.busy}>
              <button className="global-chart-row-action" onClick={row.onActivate} type="button" disabled={row.busy} aria-label={row.title} />
              <span className={`global-chart-rank ${row.trend ? `trend-${row.trend}` : ""}`}>
                {row.rank}
                {row.trend && <small>{trendSymbol(row.trend)}</small>}
              </span>
              <span className={`global-chart-cover ${row.round ? "is-round" : ""}`}>
                <img
                  src={normalizeCoverUrl(row.cover)}
                  alt=""
                  loading="lazy"
                  decoding="async"
                  className="global-chart-cover-img"
                  onError={(e) => { (e.currentTarget as HTMLImageElement).style.visibility = "hidden"; }}
                />
              </span>
              <span className="global-chart-copy">
                <span className="global-chart-row-title" title={row.title}>{row.title}</span>
                <span className="global-chart-row-subtitle" title={row.subtitle}>{row.artistLinks || row.subtitle}</span>
              </span>
              {row.duration && <span className="global-chart-duration">{row.duration}</span>}
              {row.busy && <span className="global-chart-busy">...</span>}
            </div>
          ))}
        </div>
      ) : (
        <div className="global-chart-state">{labels.empty}</div>
      )}

      {!loading && error && <div className="global-chart-inline-error">{error}</div>}
    </section>
  );
}

export function WorldChartsSection({ onPlayTrack, onOpenArtist, onOpenPlaylist }: WorldChartsSectionProps) {
  const [region, setRegion] = useState<ChartRegion>("russia");
  const [entries, setEntries] = useState<YandexChartEntry[]>([]);
  const [editorialPlaylists, setEditorialPlaylists] = useState<YandexPlaylistPreview[]>(() => {
    try {
      const saved = localStorage.getItem("soundy_cached_editorial_playlists");
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {}
    return [];
  });
  const [loading, setLoading] = useState(true);
  const requestId = useRef(0);
  const [updatingPlaylists, setUpdatingPlaylists] = useState(false);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [openingPlaylist, setOpeningPlaylist] = useState("");
  const [playlistError, setPlaylistError] = useState("");

  const loadChart = useCallback(async (isSilent = false) => {
    const request = ++requestId.current;
    setLoading(!isSilent);
    setExpanded({});
    try {
      const result = await musicApi.getYandexChart(region);
      if (request === requestId.current && result && result.length > 0) {
        setEntries(result);
        setLastUpdated(new Date());
        try {
          localStorage.setItem("soundy_cached_chart_" + region, JSON.stringify(result));
        } catch {}
      }
    } finally {
      if (request === requestId.current) setLoading(false);
    }
  }, [region]);

  useEffect(() => {
    let cached: YandexChartEntry[] = [];
    try {
      const parsed = JSON.parse(localStorage.getItem("soundy_cached_chart_" + region) || "[]");
      if (Array.isArray(parsed)) cached = parsed;
    } catch {}
    setEntries(cached);
    setLastUpdated(null);
    void loadChart(cached.length > 0);
    return () => { requestId.current++; };
  }, [region, loadChart]);

  useEffect(() => {
    let active = true;
    setUpdatingPlaylists(true);
    musicApi.getYandexNewPlaylists().then((result) => {
      if (active && result.length > 0) {
        setEditorialPlaylists(result);
        try {
          localStorage.setItem("soundy_cached_editorial_playlists", JSON.stringify(result));
        } catch {}
      }
    }).finally(() => {
      if (active) setUpdatingPlaylists(false);
    });
    return () => { active = false; };
  }, []);

  const chartQueue = useMemo(() => entries.map(entry => entry.track), [entries]);
  const trackRows = useMemo<ChartRow[]>(() => entries.map((entry) => ({
    id: entry.track.id || `chart-track-${entry.rank}`,
    rank: entry.rank,
    title: entry.track.title,
    subtitle: entry.track.artist,
    artistLinks: <TrackArtistLinks track={entry.track} onOpenArtist={onOpenArtist} />,
    cover: entry.track.cover || entry.track.coverUrl || "",
    duration: formatDuration(entry.track.duration),
    trend: entry.trend,
    onActivate: () => onPlayTrack(entry.track, chartQueue),
  })), [entries, chartQueue, onPlayTrack, onOpenArtist]);

  const artistRows = useMemo<ChartRow[]>(() => {
    const byArtist = new Map<string, { name: string; cover: string; firstRank: number; count: number }>();
    entries.forEach((entry) => entry.artists.forEach((artist) => {
      const key = (artist.id || artist.name).toLocaleLowerCase();
      const current = byArtist.get(key);
      if (current) {
        current.count += 1;
        current.firstRank = Math.min(current.firstRank, entry.rank);
        if (!current.cover && artist.cover) current.cover = artist.cover;
      } else {
        byArtist.set(key, {
          name: artist.name,
          cover: artist.cover || entry.track.cover || "",
          firstRank: entry.rank,
          count: 1,
        });
      }
    }));

    return [...byArtist.values()]
      .sort((a, b) => b.count - a.count || a.firstRank - b.firstRank)
      .map((artist, index) => ({
        id: `artist-${artist.name.toLowerCase()}`,
        rank: index + 1,
        title: artist.name,
        subtitle: `${artist.count} ${labels.inChart}`,
        cover: artist.cover,
        round: true,
        onActivate: () => onOpenArtist(artist.name),
      }));
  }, [entries, onOpenArtist]);

  const albumRows = useMemo<ChartRow[]>(() => {
    const byAlbum = new Map<string, { id?: string; title: string; artist: string; cover: string; firstRank: number; tracks: TrackItem[] }>();
    entries.forEach((entry) => {
      const album = entry.album;
      if (!album?.title) return;
      const key = (album.id || `${album.title}:${album.artist}`).toLocaleLowerCase();
      const current = byAlbum.get(key);
      if (current) {
        current.firstRank = Math.min(current.firstRank, entry.rank);
        current.tracks.push(entry.track);
      } else {
        byAlbum.set(key, {
          id: album.id,
          title: album.title,
          artist: album.artist,
          cover: album.cover || entry.track.cover || "",
          firstRank: entry.rank,
          tracks: [entry.track],
        });
      }
    });

    return [...byAlbum.values()]
      .sort((a, b) => b.tracks.length - a.tracks.length || a.firstRank - b.firstRank)
      .map((album, index) => ({
        id: `album-${album.id || album.title}`,
        rank: index + 1,
        title: album.title,
        subtitle: album.artist,
        artistLinks: <TrackArtistLinks track={{ artist: album.artist, source: "ym" }} onOpenArtist={onOpenArtist} />,
        cover: album.cover,
        onActivate: () => album.tracks.length && onPlayTrack(album.tracks[0], album.tracks),
      }));
  }, [entries, onPlayTrack]);

  const playlistRows = useMemo<ChartRow[]>(() => {
    const allTracks = entries.map((entry) => entry.track);
    const risingTracks = entries.filter((entry) => entry.trend === "up").map((entry) => entry.track);
    const chartMixes: Array<{ id: string; title: string; tracks: TrackItem[] }> = [
      { id: "chart-world-all", title: labels.worldChart, tracks: allTracks },
      { id: "chart-world-top-10", title: labels.worldTopTen, tracks: allTracks.slice(0, 10) },
      { id: "chart-world-rising", title: labels.rising, tracks: risingTracks.length ? risingTracks : allTracks.slice(0, 10) },
    ].filter((mix) => mix.tracks.length > 0);

    const rows: ChartRow[] = chartMixes.map((mix, index) => ({
      id: mix.id,
      rank: index + 1,
      title: mix.title,
      subtitle: `${mix.tracks.length} ${labels.inChart}`,
      cover: mix.tracks[0]?.cover || "",
      onActivate: () => onOpenPlaylist({
        id: mix.id,
        title: mix.title,
        author: labels.source,
        trackCount: mix.tracks.length,
        duration: "",
        description: labels.chartMix,
        cover: mix.tracks[0]?.cover || "",
        tracks: mix.tracks,
      }),
    }));

    editorialPlaylists.slice(0, Math.max(0, 10 - rows.length)).forEach((playlist) => {
      rows.push({
        id: playlist.id,
        rank: rows.length + 1,
        title: playlist.title,
        subtitle: playlist.author || labels.source,
        cover: playlist.cover,
        busy: openingPlaylist === playlist.id,
        onActivate: () => {
          if (playlist.uid == null || playlist.kind == null) return;
          setOpeningPlaylist(playlist.id);
          setPlaylistError("");
          void musicApi.getYandexPlaylistTracks(playlist.uid, playlist.kind).then((tracks) => {
            if (!tracks.length) {
              setPlaylistError(labels.playlistError);
              return;
            }
            onOpenPlaylist({
              id: playlist.id,
              title: playlist.title,
              author: playlist.author,
              trackCount: tracks.length || playlist.trackCount,
              duration: "",
              description: "Yandex Music",
              cover: playlist.cover || tracks[0]?.cover || "",
              tracks,
            });
          }).finally(() => setOpeningPlaylist(""));
        },
      });
    });

    return rows;
  }, [entries, editorialPlaylists, onOpenPlaylist, openingPlaylist]);

  const icon = (kind: "tracks" | "playlists" | "artists" | "albums") => {
    if (kind === "tracks") {
      return (
        <svg viewBox="0 0 24 24" width="17" height="17" shapeRendering="geometricPrecision" aria-hidden="true" fill="currentColor">
          <path d="M8 5v14l11-7z" />
        </svg>
      );
    }
    if (kind === "playlists") {
      return (
        <svg viewBox="0 0 24 24" width="17" height="17" shapeRendering="geometricPrecision" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
          <line x1="8" y1="6" x2="21" y2="6" />
          <line x1="8" y1="12" x2="21" y2="12" />
          <line x1="8" y1="18" x2="21" y2="18" />
          <line x1="3" y1="6" x2="3.01" y2="6" strokeWidth="3" />
          <line x1="3" y1="12" x2="3.01" y2="12" strokeWidth="3" />
          <line x1="3" y1="18" x2="3.01" y2="18" strokeWidth="3" />
        </svg>
      );
    }
    if (kind === "artists") {
      return (
        <svg viewBox="0 0 24 24" width="17" height="17" shapeRendering="geometricPrecision" aria-hidden="true" fill="currentColor">
          <path d="M16 11c1.66 0 2.99-1.34 2.99-3S17.66 5 16 5s-3 1.34-3 3 1.34 3 3 3zm-8 0c1.66 0 2.99-1.34 2.99-3S9.66 5 8 5 5 6.34 5 8s1.34 3 3 3zm0 2c-2.33 0-7 1.17-7 3.5V19h14v-2.5c0-2.33-4.67-3.5-7-3.5zm8 0c-.29 0-.62.02-.97.05 1.16.84 1.97 1.97 1.97 3.45V19h6v-2.5c0-2.33-4.67-3.5-7-3.5z"/>
        </svg>
      );
    }
    return (
      <svg viewBox="0 0 24 24" width="17" height="17" shapeRendering="geometricPrecision" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <rect x="3" y="3" width="18" height="18" rx="4" />
        <circle cx="12" cy="12" r="4.5" />
        <circle cx="12" cy="12" r="1.5" fill="currentColor" />
      </svg>
    );
  };

  const toggleExpanded = (category: string) => setExpanded((current) => ({ ...current, [category]: !current[category] }));
  const updatedLabel = lastUpdated
    ? `${labels.source} \u00b7 ${lastUpdated.toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" })}`
    : labels.source;

  return (
    <section className="global-charts-section">
      <div className="global-charts-header">
        <div className="global-charts-title-block">
          <h2>{labels.title}</h2>
          <p>{labels.subtitle}<span className="global-charts-updated">{updatedLabel}</span></p>
        </div>
        <div className="global-charts-controls">
          <div className="global-chart-region-switch" role="group" aria-label={labels.title}>
            <button className={region === "world" ? "active" : ""} onClick={() => setRegion("world")} type="button">{labels.world}</button>
            <button className={region === "russia" ? "active" : ""} onClick={() => setRegion("russia")} type="button">{labels.russia}</button>
          </div>
          <button className="global-chart-refresh" data-spinning={loading ? "true" : undefined} type="button" onClick={() => void loadChart()} disabled={loading} aria-label={labels.retry} title={labels.retry}>
            <svg viewBox="0 0 24 24" width="17" height="17" shapeRendering="geometricPrecision" aria-hidden="true"><path d="M20 7v5h-5M4 17v-5h5M5.5 9a7 7 0 0 1 11.6-2L20 12M4 12l2.9 5a7 7 0 0 0 11.6-2" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" /></svg>
          </button>
        </div>
      </div>

      {!loading && !entries.length ? (
        <div className="global-chart-empty-state">
          <span>{labels.empty}</span>
          <button type="button" onClick={() => void loadChart()}>{labels.retry}</button>
        </div>
      ) : (
        <div className="global-charts-grid">
          <ChartCard title={labels.tracks} icon={icon("tracks")} rows={trackRows} loading={loading} />
          <ChartCard title={labels.artists} icon={icon("artists")} rows={artistRows} loading={loading} />
        </div>
      )}
    </section>
  );
}

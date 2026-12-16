import { getPlayerPreferences, setPlayerPreference } from "./playerPreferences";

export type TasteFrequency = "more" | "normal" | "less" | "never";

export interface TasteCluster {
  id: string;
  title: string;
  subtitle: string;
  percentage: number;
  artists: string[];
  covers: string[];
  trackCount: number;
  frequency: TasteFrequency;
}

export interface TasteStats {
  totalTracksAnalyzed: number;
  uniqueArtistsCount: number;
  topArtistSummary: Array<{ name: string; percentage: number }>;
  clusters: TasteCluster[];
}

export const USER_CURATED_ARTISTS: string[] = [
  "9mice", "Kai Angel", "kurokov", "madk1d", "тёмный принц", "onda andar", "villian", "toxis", "tewiq",
  "greyrock", "icegergert", "dabbackwood", "whitek3d", "снял цепи", "lazzy2wive", "fortuna 812",
  "FRIENDLY THUG 52 NGG", "ALBLAK 52", "Big Baby Tape", "OG Buda", "Scally Milano", "Платина", "LOV66", "SODA LUV", "newlightchild",
  "Кишлак", "Пошлая Молли", "Три дня дождя", "cupsize", "Валентин Стрыкало", "Дайте танк (!)", "автоспорт", "4 позиции Бруно",
  "Playboi Carti", "Travis Scott", "Yeat", "Lil Uzi Vert", "Kendrick Lamar", "Snoop Dogg",
  "MORGENSHTERN", "Егор Крид", "Дора", "Мэйби Бэйби", "Slava Marlow", "baby cute",
  "Radiohead", "Limp Bizkit"
];

const DEFAULT_CLUSTERS: Array<{
  id: string;
  title: string;
  artists: string[];
  covers: string[];
  percentage: number;
  trackCount: number;
}> = [
  {
    id: "viperr-dark-rage",
    title: "9mice, Kai Angel, kurokov, madk1d и ещё 9",
    artists: ["9mice", "Kai Angel", "kurokov", "madk1d", "тёмный принц", "onda andar", "villian", "tewiq", "greyrock", "dabbackwood", "whitek3d", "снял цепи", "lazzy2wive"],
    covers: [
      "https://avatars.yandex.net/get-music-content/17696724/22edf7c6.p.13739916/400x400",
      "https://avatars.yandex.net/get-music-content/20164422/7997c3d6.p.16509384/400x400",
      "https://avatars.yandex.net/get-music-content/14715139/b76db9f6.p.22195568/400x400",
      "https://avatars.yandex.net/get-music-content/11409831/e41e5760.p.15682894/400x400",
    ],
    percentage: 28,
    trackCount: 46,
  },
  {
    id: "russian-trap-52",
    title: "FRIENDLY THUG 52 NGG, Big Baby Tape, OG Buda и ещё 8",
    artists: ["FRIENDLY THUG 52 NGG", "ALBLAK 52", "Big Baby Tape", "OG Buda", "toxis", "Scally Milano", "Платина", "LOV66", "SODA LUV", "icegergert", "newlightchild"],
    covers: [
      "https://avatars.yandex.net/get-music-content/17681324/7e300dbc.p.12666124/400x400",
      "https://avatars.yandex.net/get-music-content/2809610/b1786ba1.p.5982845/400x400",
      "https://avatars.yandex.net/get-music-content/2431522/d4da8b13.p.6138982/400x400",
      "https://avatars.yandex.net/get-music-content/11409831/icegergert/400x400",
    ],
    percentage: 22,
    trackCount: 38,
  },
  {
    id: "alt-rock-indie",
    title: "Кишлак, Пошлая Молли, Три дня дождя и ещё 5",
    artists: ["Кишлак", "Пошлая Молли", "Три дня дождя", "cupsize", "Валентин Стрыкало", "Дайте танк (!)", "автоспорт", "4 позиции Бруно"],
    covers: [
      "https://avatars.yandex.net/get-music-content/16485602/c2ee8023.p.9478135/400x400",
      "https://avatars.yandex.net/get-music-content/17681324/991a0fc0.p.4880918/400x400",
      "https://avatars.yandex.net/get-music-content/17696724/0f1bc5ee.p.8188172/400x400",
      "https://avatars.yandex.net/get-music-content/6051515/cupsize/400x400",
    ],
    percentage: 20,
    trackCount: 34,
  },
  {
    id: "western-rage-hiphop",
    title: "Playboi Carti, Travis Scott, Yeat и ещё 3",
    artists: ["Playboi Carti", "Travis Scott", "Yeat", "Lil Uzi Vert", "Kendrick Lamar", "Snoop Dogg"],
    covers: [
      "https://avatars.yandex.net/get-music-content/2789402/39e870a3.p.4113580/400x400",
      "https://avatars.yandex.net/get-music-content/17681324/5b24479e.p.2384992/400x400",
      "https://avatars.yandex.net/get-music-content/17696724/c48fa397.p.12353344/400x400",
      "https://avatars.yandex.net/get-music-content/17681324/ecda6f61.p.3582490/400x400",
    ],
    percentage: 14,
    trackCount: 25,
  },
  {
    id: "modern-pop-rap",
    title: "MORGENSHTERN, Егор Крид, Дора и ещё 3",
    artists: ["MORGENSHTERN", "Егор Крид", "Дора", "Мэйби Бэйби", "Slava Marlow", "baby cute"],
    covers: [
      "https://avatars.yandex.net/get-music-content/2431522/025e1a06.p.5804678/400x400",
      "https://avatars.yandex.net/get-music-content/17681324/7610fa7e.p.7820546/400x400",
      "https://avatars.yandex.net/get-music-content/2431522/29690186.p.2120300/400x400",
    ],
    percentage: 10,
    trackCount: 18,
  },
  {
    id: "legend-nu-metal",
    title: "Radiohead, Limp Bizkit, fortuna 812",
    artists: ["Radiohead", "Limp Bizkit", "fortuna 812"],
    covers: [
      "https://avatars.yandex.net/get-music-content/5314916/561eaa85.p.36825/400x400",
      "https://avatars.yandex.net/get-music-content/63210/d8d05eb4.p.1287/400x400",
    ],
    percentage: 6,
    trackCount: 12,
  },
];

export function analyzeUserTaste(
  playlists: any[] = [],
  recentTracks: any[] = [],
  savedArtists: any[] = [],
  overrides?: Record<string, TasteFrequency>
): TasteStats {
  const effectiveOverrides = overrides || getPlayerPreferences().waveTasteOverrides || {};

  const cleanArtist = (raw: string) => {
    return String(raw || "").split(/,|&|\bfeat\.?|\bft\.?/i)[0].trim();
  };

  const allTracks: any[] = [];
  const artistCounts: Record<string, { count: number; originalName: string; covers: Set<string> }> = {};

  const recordTrack = (t: any) => {
    if (!t) return;
    const title = String(t.title || t.Title || "").trim();
    const artist = cleanArtist(t.artist || t.Artist);
    if (!artist) return;
    allTracks.push(t);

    const key = artist.toLowerCase();
    if (!artistCounts[key]) {
      artistCounts[key] = { count: 0, originalName: artist, covers: new Set() };
    }
    artistCounts[key].count++;

    const cover = t.cover || t.Cover || t.artwork || t.image;
    if (cover && typeof cover === "string" && !cover.includes("default_") && artistCounts[key].covers.size < 4) {
      artistCounts[key].covers.add(cover);
    }
  };

  playlists.forEach(pl => {
    const tracks = Array.isArray(pl?.tracks) ? pl.tracks : (Array.isArray(pl?.Tracks) ? pl.Tracks : []);
    tracks.forEach(recordTrack);
  });

  recentTracks.forEach(recordTrack);

  savedArtists.forEach(a => {
    const name = cleanArtist(a?.name || a?.Name);
    if (!name) return;
    const key = name.toLowerCase();
    if (!artistCounts[key]) {
      artistCounts[key] = { count: 0, originalName: name, covers: new Set() };
    }
    artistCounts[key].count += 3; // weight bonus for explicitly saved artists
  });

  // Anchor user's 5 selected taste artists at the top of the taste profile
  const selectedTaste = getPlayerPreferences().selectedTasteArtists || [];
  selectedTaste.forEach((a, idx) => {
    const name = cleanArtist(a?.name);
    if (!name) return;
    const key = name.toLowerCase();
    if (!artistCounts[key]) {
      artistCounts[key] = { count: 0, originalName: name, covers: new Set() };
    }
    artistCounts[key].count += Math.max(10, 20 - idx * 2);
    if (a.avatar && !a.avatar.includes("placeholder") && artistCounts[key].covers.size < 4) {
      artistCounts[key].covers.add(a.avatar);
    }
  });

  const sortedArtists = Object.entries(artistCounts)
    .sort((a, b) => b[1].count - a[1].count)
    .map(([key, data]) => ({
      key,
      name: data.originalName,
      count: data.count,
      covers: Array.from(data.covers),
    }));

  const totalWeightedTracks = sortedArtists.reduce((sum, a) => sum + a.count, 0);

  if (!sortedArtists.length) {
    return { totalTracksAnalyzed: 0, uniqueArtistsCount: 0, topArtistSummary: [], clusters: [] };
  }

  // Group top artists into clusters
  const clusters: TasteCluster[] = [];
  const chunkSize = Math.max(1, Math.min(3, Math.ceil(sortedArtists.length / 5)));

  for (let i = 0; i < sortedArtists.length && clusters.length < 6; i += chunkSize) {
    const chunk = sortedArtists.slice(i, i + chunkSize);
    const primary = chunk[0];
    const artistNames = chunk.map(c => c.name);
    const clusterCount = chunk.reduce((sum, c) => sum + c.count, 0);
    const pct = Math.max(1, Math.round((clusterCount / totalWeightedTracks) * 100));

    const clusterCovers: string[] = [];
    chunk.forEach(c => {
      c.covers.forEach(cov => {
        if (clusterCovers.length < 4 && !clusterCovers.includes(cov)) {
          clusterCovers.push(cov);
        }
      });
    });

    const title = artistNames.length > 2
      ? `${artistNames.slice(0, 2).join(", ")} и ещё ${artistNames.length - 2}`
      : artistNames.join(", ");

    const clusterId = primary.key;

    clusters.push({
      id: clusterId,
      title,
      subtitle: `в оттенке ${Math.min(99, Math.round(pct * 1.45))} %`,
      percentage: pct,
      artists: artistNames,
      covers: clusterCovers,
      trackCount: clusterCount,
      frequency: effectiveOverrides[clusterId] || "normal",
    });
  }

  // Ensure clusters sum up pleasantly
  const topArtistSummary = sortedArtists.slice(0, 6).map(a => ({
    name: a.name,
    percentage: Math.max(1, Math.round((a.count / totalWeightedTracks) * 100)),
  }));

  return {
    totalTracksAnalyzed: allTracks.length,
    uniqueArtistsCount: sortedArtists.length,
    topArtistSummary,
    clusters,
  };
}

export function setClusterFrequency(clusterId: string, frequency: TasteFrequency, clusterArtists?: string[]) {
  const current = getPlayerPreferences().waveTasteOverrides || {};
  const next = { ...current, [clusterId]: frequency };
  const artists = clusterArtists || DEFAULT_CLUSTERS.find(c => c.id === clusterId)?.artists;
  if (Array.isArray(artists)) {
    for (const a of artists) {
      next[a.toLowerCase()] = frequency;
    }
  }
  setPlayerPreference("waveTasteOverrides", next);
}

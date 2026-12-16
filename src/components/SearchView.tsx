import { useEffect, useRef, useState, type MouseEvent } from "react";
import { trackActivation } from "../services/playerPreferences";
import { isNamedSearchArtist } from "../services/musicApi";
import { useTrackSearch } from "../services/useTrackSearch";
import type { AccountPlaylist } from "../services/profileStore";
import type { TrackItem } from "../services/audioPlayer";
import { CoverImage } from "./CoverImage";
import { LoadingIndicator } from "./LoadingIndicator";
import { TrackRowDetails } from "./TrackRowDetails";
import { TrackArtistLinks } from "./TrackArtistLinks";
import { ApplePlayIcon, ApplePauseIcon, SearchFilterArtistsIcon } from "./AppleMusicIcons";
import "./SearchView.css";

export interface SearchTrackItem {
  id?: string;
  num?: number;
  title: string;
  artist: string;
  artists?: string[];
  album?: string;
  duration?: string;
  durationSec?: number;
  cover: string;
  source: string;
  audioUrl?: string;
  catalogUrl?: string;
  liked?: boolean;
}

interface SearchViewProps {
  handheld?: boolean;
  historyKey: string;
  playlists: AccountPlaylist[];
  onOpenPlaylist: (playlist: AccountPlaylist) => void;
  initialQuery?: string;
  currentTrackId?: string;
  currentTrackSource?: string;
  isPlaying: boolean;
  onTogglePlay: () => void;
  onPlayTrack: (track: SearchTrackItem, queue?: SearchTrackItem[]) => void;
  onOpenArtist: (artist: string, source?: string, track?: TrackItem) => void;
  onTrackContextMenu: (event: MouseEvent, track: SearchTrackItem) => void;
}

const categories = [
  ["all", "Всё"], ["tracks", "Треки"], ["artists", "Артисты"], ["albums", "Альбомы"], ["playlists", "Плейлисты"],
  ["lyrics", "По тексту"],
] as const;
type Category = typeof categories[number][0];

function readRecents(key: string) {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(key) ?? "[]");
    return Array.isArray(stored) ? stored.filter((item): item is string => typeof item === "string" && Boolean(item.trim())).slice(0, 10) : [];
  } catch {
    return [];
  }
}

function collectMatches(tracks: SearchTrackItem[]) {
  const artists = new Map<string, { name: string; track: SearchTrackItem }>();
  const albums = new Map<string, SearchTrackItem[]>();
  for (const track of tracks) {
    for (const name of track.artists?.length ? track.artists : [track.artist]) {
      const key = name.trim().toLocaleLowerCase();
      if (isNamedSearchArtist(name) && !artists.has(key)) artists.set(key, { name, track });
    }
    if (track.album?.trim()) {
      const key = JSON.stringify([track.artist, track.album].map(value => value.trim().toLocaleLowerCase()));
      const group = albums.get(key);
      if (group) group.push(track);
      else albums.set(key, [track]);
    }
  }
  return { artists: [...artists.values()], albums: [...albums.values()] };
}

export function SearchView({
  handheld, historyKey, playlists, onOpenPlaylist, initialQuery = "", currentTrackId, currentTrackSource,
  isPlaying, onTogglePlay, onPlayTrack, onOpenArtist, onTrackContextMenu,
}: SearchViewProps) {
  const [query, setQuery] = useState(initialQuery);
  const [category, setCategory] = useState<Category>("all");
  const [recents, setRecents] = useState(() => readRecents(historyKey));
  const inputRef = useRef<HTMLInputElement>(null);
  const term = query.trim();
  const lyrics = category === "lyrics";
  const { results, isLoading, hasError } = useTrackSearch(query, category !== "playlists", lyrics ? "lyrics" : "catalog");
  const { artists, albums } = collectMatches(results);
  const matchingPlaylists = term ? playlists.filter(playlist => playlist.title.toLocaleLowerCase().includes(term.toLocaleLowerCase())) : [];
  const all = category === "all";
  const best = all ? results[0] : undefined;
  const listedTracks = all ? results.slice(1, 7) : results;
  const hasResults = all ? Boolean(best || matchingPlaylists.length) :
    category === "tracks" || lyrics ? Boolean(results.length) :
    category === "artists" ? Boolean(artists.length) :
    category === "albums" ? Boolean(albums.length) : Boolean(matchingPlaylists.length);

  useEffect(() => { if (!handheld) inputRef.current?.focus({ preventScroll: true }); }, [handheld]);

  function updateRecents(next: string[]) {
    setRecents(next);
    try { localStorage.setItem(historyKey, JSON.stringify(next)); } catch {}
  }

  function remember(value = term) {
    const text = value.trim();
    if (text) updateRecents([text, ...recents.filter(item => item.toLocaleLowerCase() !== text.toLocaleLowerCase())].slice(0, 10));
  }

  function selectCategory(next: Category) {
    setCategory(next);
    inputRef.current?.closest(".surface-scroll-area")?.scrollTo({ top: 0 });
  }

  function selectArtist(name: string, source?: string, track?: TrackItem) {
    remember();
    onOpenArtist(name, source, track);
  }

  function isCurrent(track: SearchTrackItem) {
    return Boolean(track.id && track.id === currentTrackId && track.source === currentTrackSource);
  }

  function play(track: SearchTrackItem, queue: SearchTrackItem[]) {
    remember();
    if (isCurrent(track)) onTogglePlay();
    else onPlayTrack(track, queue);
  }

  function openTrackMenu(event: MouseEvent, track: SearchTrackItem) {
    event.preventDefault();
    event.stopPropagation();
    remember();
    onTrackContextMenu(event, track);
  }

  function trackRow(track: SearchTrackItem, featured = false) {
    const current = isCurrent(track);
    const playing = current && isPlaying;
    const playLabel = (playing ? "Пауза: " : "Слушать: ") + track.title;
    return <li className={featured ? "soundy-search-track soundy-search-best" : "soundy-search-track"}
      data-current={current || undefined} key={JSON.stringify([track.source, track.id, track.artist, track.title])}
      onContextMenu={event => openTrackMenu(event, track)}>
      <button type="button" className="soundy-search-cover-action" aria-label={playLabel} onClick={() => play(track, results)}>
        <CoverImage src={track.cover} alt="" />
        <span aria-hidden="true">{playing ? <ApplePauseIcon size={18} /> : <ApplePlayIcon size={18} />}</span>
      </button>
      <div className="soundy-search-track-text">
        <button type="button" className="soundy-search-track-title" title={track.title} aria-label={playLabel}
          {...trackActivation(() => play(track, results))}>{track.title}</button>
        <div className="soundy-search-artist"><TrackArtistLinks track={track} onOpenArtist={selectArtist} /></div>
      </div>
      <TrackRowDetails track={track} onMenu={event => openTrackMenu(event, track)} />
    </li>;
  }

  return <section className="search-view-root soundy-search-page" aria-label="Поиск музыки">
    <div className="soundy-search-toolbar">
      <form className="search-input-capsule" role="search" onSubmit={event => {
        event.preventDefault();
        remember();
        if (handheld) inputRef.current?.blur();
      }}>
        <span className="search-lens-wrapper" aria-hidden="true">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            <circle cx="10.5" cy="10.5" r="6.5" /><path d="m16 16 4 4" />
          </svg>
        </span>
        <input ref={inputRef} className="search-main-input" type="text" aria-label="Поиск музыки"
          placeholder={lyrics ? "Введи строку из песни" : "Трек, артист или альбом"} enterKeyHint="search" value={query} onChange={event => setQuery(event.target.value)} />
        {query && <button className="search-clear-btn" type="button" aria-label="Очистить запрос" onClick={() => {
          setQuery("");
          inputRef.current?.focus({ preventScroll: true });
        }}>×</button>}
      </form>
      <div className="soundy-search-filters">
        <div className="soundy-search-tabs" role="group" aria-label="Тип результата">
          {categories.map(([key, label]) => <button key={key} type="button" className="category-tab-pill"
            aria-pressed={category === key} onClick={() => selectCategory(key)}>{label}</button>)}
        </div>
      </div>
    </div>

    {!term ? <section className="search-recents soundy-search-section">
      <div className="soundy-search-heading">
        <h2>Недавние запросы</h2>
        {recents.length > 0 && <button type="button" onClick={() => updateRecents([])}>Очистить</button>}
      </div>
      {recents.length ? <ul>
        {recents.map(value => <li key={value}>
          <button type="button" className="search-recent-query" onClick={() => { remember(value); setQuery(value); }}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
              <path d="M3 5v5h5m-4.8 0a9 9 0 1 1 1.6 8M12 7v5l3 2" />
            </svg><span>{value}</span>
          </button>
          <button type="button" className="search-recent-remove" aria-label={"Удалить запрос «" + value + "»"}
            onClick={() => updateRecents(recents.filter(item => item !== value))}>×</button>
        </li>)}
      </ul> : <p className="soundy-search-status">История поиска пока пуста.</p>}
    </section> : <>
      {!hasResults && <div className="soundy-search-status" role="status">
        {isLoading ? <><LoadingIndicator className="search-spinner" size={18} /> Ищем…</> :
          lyrics ? (hasError ? "Поиск по тексту сейчас недоступен." : "По этой строке ничего не найдено.") :
          category === "playlists" ? "В твоих плейлистах ничего не найдено." : "Ничего не найдено."}
      </div>}

      {best && <section className="soundy-search-section">
        <div className="soundy-search-heading"><h2>Лучший результат</h2></div>
        <ul className="soundy-search-tracks">{trackRow(best, true)}</ul>
      </section>}

      {(all || category === "tracks" || lyrics) && listedTracks.length > 0 && <section className="soundy-search-section">
        <div className="soundy-search-heading"><h2>{lyrics ? "Совпадения по тексту" : "Треки"}</h2>
          {all && results.length > 7 && <button type="button" onClick={() => selectCategory("tracks")}>Все треки</button>}
        </div>
        <ul className="soundy-search-tracks">{listedTracks.map(track => trackRow(track))}</ul>
      </section>}

      {(all || category === "artists") && artists.length > 0 && <section className="soundy-search-section">
        <div className="soundy-search-heading"><h2>Артисты</h2>
          {all && artists.length > 4 && <button type="button" onClick={() => selectCategory("artists")}>Все артисты</button>}
        </div>
        <ul className="search-match-list">
          {(all ? artists.slice(0, 4) : artists).map(artist => <li key={artist.name}>
            <button type="button" onClick={() => selectArtist(artist.name, artist.track.source, artist.track)}>
              <SearchFilterArtistsIcon size={18} /><span>{artist.name}</span><span aria-hidden="true">›</span>
            </button>
          </li>)}
        </ul>
      </section>}

      {(all || category === "albums") && albums.length > 0 && <section className="soundy-search-section">
        <div className="soundy-search-heading"><h2>Альбомы</h2>
          {all && albums.length > 4 && <button type="button" onClick={() => selectCategory("albums")}>Все альбомы</button>}
        </div>
        <ul className="search-match-list">
          {(all ? albums.slice(0, 4) : albums).map(tracks => {
            const first = tracks[0];
            return <li key={JSON.stringify([first.artist, first.album])}><button type="button"
              aria-label={"Слушать найденные треки альбома «" + first.album + "»"} onClick={() => play(first, tracks)}>
              <CoverImage src={first.cover} alt="" /><span>{first.album}<small>{first.artist}</small></span><ApplePlayIcon size={16} />
            </button></li>;
          })}
        </ul>
      </section>}

      {(all || category === "playlists") && matchingPlaylists.length > 0 && <section className="soundy-search-section">
        <div className="soundy-search-heading"><h2>Твои плейлисты</h2>
          {all && matchingPlaylists.length > 4 && <button type="button" onClick={() => selectCategory("playlists")}>Все плейлисты</button>}
        </div>
        <ul className="search-match-list">
          {(all ? matchingPlaylists.slice(0, 4) : matchingPlaylists).map(playlist => <li key={playlist.id}>
            <button type="button" onClick={() => { remember(); onOpenPlaylist(playlist); }}>
              <CoverImage src={playlist.cover} alt="" /><span>{playlist.title}<small>{playlist.trackCount} треков</small></span>
              <span aria-hidden="true">›</span>
            </button>
          </li>)}
        </ul>
      </section>}
    </>}
  </section>;
}

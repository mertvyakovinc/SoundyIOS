import { useState, type MouseEvent } from "react";
import { trackActivation } from "../services/playerPreferences";
import { translateToRussian, type ArtistRelease, type PresaveItem, type RelatedArtist } from "../services/musicApi";
import { getTrackKey, type TrackItem } from "../services/audioPlayer";
import { CoverImage } from "./CoverImage";
import { useCoverAccent } from "../services/useCoverAccent";
import { LoadingIndicator } from "./LoadingIndicator";
import { ShelfScrollRow } from "./ShelfScrollRow";
import { TrackArtistLinks } from "./TrackArtistLinks";
import { getServiceMeta } from "./SourceBadge";
import { AppleHeartIcon, ApplePauseIcon, ApplePlayIcon, AppleQueueIcon, ContextMenuWaveIcon } from "./AppleMusicIcons";
import "./ArtistView.css";

export interface ArtistProfile {
  name: string;
  avatar: string;
  bio?: string;
  subscribers?: string;
  releasesCount?: string;
  tags: string[];
  isFavorite: boolean;
  source?: string;
}

interface ArtistViewProps {
  artist: ArtistProfile;
  isLoading: boolean;
  unavailable: boolean;
  popularTracks: TrackItem[];
  catalogOnly: boolean;
  releases: ArtistRelease[];
  appearances: ArtistRelease[];
  upcoming: PresaveItem[];
  similarArtists: RelatedArtist[];
  currentTrackId?: string;
  isPlaying: boolean;
  savedReleaseIds: string[];
  onPlayTrack: (track: TrackItem, queue?: TrackItem[]) => void;
  onTogglePlay: () => void;
  onQueueTracks: (tracks: TrackItem[]) => void;
  onToggleLike: (track: TrackItem) => void;
  isLiked: (track: TrackItem) => boolean;
  onToggleFollow: () => void;
  onStartWave: () => void;
  onOpenArtist: (name: string, source?: string, context?: string | TrackItem) => void;
  onOpenRelease: (release: ArtistRelease) => void;
  onTogglePresave: (id: string) => void;
  onTrackContextMenu: (event: MouseEvent, track: TrackItem) => void;
  onRetry: () => void;
  onBack: () => void;
}

const releaseTabs = [
  ["all", "Всё"],
  ["album", "Альбомы"],
  ["single", "Синглы и EP"],
] as const;
type ReleaseTab = typeof releaseTabs[number][0];
const dateFormat = new Intl.DateTimeFormat("ru", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

function dateLabel(date?: string, fallback = "") {
  if (!date) return fallback;
  const time = Date.parse(date);
  return Number.isFinite(time) ? dateFormat.format(time) : fallback;
}

function durationLabel(track: TrackItem) {
  if (typeof track.duration === "string" && track.duration) return track.duration;
  const seconds = track.durationSec ?? (typeof track.duration === "number" ? track.duration : 0);
  return seconds > 0 ? Math.floor(seconds / 60) + ":" + String(Math.floor(seconds % 60)).padStart(2, "0") : "";
}

function releaseDescription(release: ArtistRelease) {
  return [release.typeLabel, dateLabel(release.date, release.year)].filter(Boolean).join(" · ");
}

function ReleaseTile({ release, onOpen }: { release: ArtistRelease; onOpen: () => void }) {
  return <button type="button" className="artist-catalog-tile" onClick={onOpen} aria-label={"Открыть «" + release.title + "»"}>
    <CoverImage className="artist-catalog-art" src={release.cover || release.img} alt="" />
    <strong title={release.title}>{release.title}</strong>
    <small>{releaseDescription(release)}</small>
  </button>;
}

function ArtistBio({ bio }: { bio: string }) {
  const [translated, setTranslated] = useState("");
  const [showTranslation, setShowTranslation] = useState(false);
  const [translating, setTranslating] = useState(false);
  const [translationError, setTranslationError] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const canTranslate = /[a-z]{3,}/i.test(bio) && !/[а-яё]{3,}/i.test(bio);
  const text = showTranslation ? translated : bio;
  const isLong = text.length > 240;

  async function toggleTranslation() {
    if (showTranslation || translated) {
      setShowTranslation(value => !value);
      return;
    }
    setTranslating(true);
    setTranslationError(false);
    try {
      const result = await translateToRussian(bio);
      if (result) {
        setTranslated(result);
        setShowTranslation(true);
      } else setTranslationError(true);
    } catch {
      setTranslationError(true);
    } finally {
      setTranslating(false);
    }
  }

  return <aside className="artist-catalog-about">
    <div className="artist-catalog-section-head">
      <h2>Об артисте</h2>
      <div className="artist-catalog-about-actions">
        {canTranslate && <button type="button" className="artist-catalog-text-button" onClick={() => void toggleTranslation()} disabled={translating}>
          {translating ? "Переводим…" : showTranslation ? "Оригинал" : "Перевести"}
        </button>}
        {isLong && <button type="button" className="artist-catalog-text-button" onClick={() => setExpanded(value => !value)}>
          {expanded ? "Свернуть" : "Подробнее"}
        </button>}
      </div>
    </div>
    <p className={expanded ? "is-expanded" : undefined}>{text}</p>
    {translationError && <p role="status">Не удалось загрузить перевод.</p>}
  </aside>;
}

export function ArtistView(props: ArtistViewProps) {
  const { artist, popularTracks, releases, appearances, upcoming, similarArtists } = props;
  const [filter, setFilter] = useState<ReleaseTab>("all");
  const [expandedReleases, setExpandedReleases] = useState(false);
  const [expandedTracks, setExpandedTracks] = useState(false);
  const latest = releases[0];
  const heroAccent = useCoverAccent(artist.avatar || latest?.cover);
  const tags = [...new Set(artist.tags.filter(Boolean))];
  const filtered = releases.filter(release => filter === "all" ||
    (filter === "single" ? release.type === "single" || release.type === "ep" : release.type === "album"));
  const showRail = Boolean(upcoming.length || latest);
  const isPlayingArtist = props.isPlaying && popularTracks.some(track => track.id === props.currentTrackId);
  const sourceLabel = artist.source && artist.source !== "ym" ? getServiceMeta(artist.source).name : undefined;
  const stats = [sourceLabel, artist.subscribers, artist.releasesCount].filter(Boolean);

  function releaseTiles(items: ArtistRelease[]) {
    return items.map(release => <ReleaseTile key={release.id} release={release} onOpen={() => props.onOpenRelease(release)} />);
  }

  function playArtist() {
    if (isPlayingArtist) props.onTogglePlay();
    else if (popularTracks[0]) props.onPlayTrack(popularTracks[0], popularTracks);
  }

  function playTrack(track: TrackItem) {
    if (track.id && track.id === props.currentTrackId) props.onTogglePlay();
    else props.onPlayTrack(track, popularTracks);
  }

  return <div className="soundy-artist-catalog">
    <header className="artist-catalog-hero">
      {(artist.avatar || latest?.cover) && (
        <div
          className="artist-catalog-colorwash"
          aria-hidden="true"
          style={heroAccent ? ({ "--artist-accent": heroAccent } as React.CSSProperties) : undefined}
        >
          <CoverImage className="artist-catalog-colorwash-image is-primary" src={artist.avatar || latest!.cover} alt="" loading="eager" fetchPriority="low" />
          <CoverImage className="artist-catalog-colorwash-image is-echo" src={latest?.cover || artist.avatar} alt="" loading="eager" fetchPriority="low" />
          <svg className="artist-catalog-wave-svg is-wave-1" viewBox="0 0 1440 240" preserveAspectRatio="none">
            <defs>
              <linearGradient id="artistWaveGrad1" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="currentColor" stopOpacity="0.68" />
                <stop offset="55%" stopColor="currentColor" stopOpacity="0.22" />
                <stop offset="100%" stopColor="currentColor" stopOpacity="0" />
              </linearGradient>
            </defs>
            <path fill="url(#artistWaveGrad1)" d="M0,96 C90,26 270,166 360,96 C450,26 630,166 720,96 C810,26 990,166 1080,96 C1170,26 1350,166 1440,96 L1440,240 L0,240 Z" />
          </svg>
          <svg className="artist-catalog-wave-svg is-wave-2" viewBox="0 0 1440 240" preserveAspectRatio="none">
            <defs>
              <linearGradient id="artistWaveGrad2" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="currentColor" stopOpacity="0.54" />
                <stop offset="60%" stopColor="currentColor" stopOpacity="0.16" />
                <stop offset="100%" stopColor="currentColor" stopOpacity="0" />
              </linearGradient>
            </defs>
            <path fill="url(#artistWaveGrad2)" d="M0,122 C90,188 270,54 360,122 C450,188 630,54 720,122 C810,188 990,54 1080,122 C1170,188 1350,54 1440,122 L1440,240 L0,240 Z" />
          </svg>
          <svg className="artist-catalog-wave-svg is-wave-3" viewBox="0 0 1440 240" preserveAspectRatio="none">
            <defs>
              <linearGradient id="artistWaveGrad3" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="currentColor" stopOpacity="0.42" />
                <stop offset="65%" stopColor="currentColor" stopOpacity="0.12" />
                <stop offset="100%" stopColor="currentColor" stopOpacity="0" />
              </linearGradient>
            </defs>
            <path fill="url(#artistWaveGrad3)" d="M0,76 C120,144 240,12 360,76 C480,144 600,12 720,76 C840,144 960,12 1080,76 C1200,144 1320,12 1440,76 L1440,240 L0,240 Z" />
          </svg>
        </div>
      )}
      <div className="artist-catalog-hero-inner">
        <button type="button" className="artist-catalog-back" onClick={props.onBack} aria-label="Назад">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <path d="m14 6-6 6 6 6" />
          </svg>
        </button>
        {artist.avatar && <CoverImage className="artist-catalog-portrait" src={artist.avatar} alt="" loading="eager" fetchPriority="high" />}
        <div className="artist-catalog-identity">
          <h1>{artist.name}</h1>
          {stats.length > 0 && <p className="artist-catalog-stats">{stats.join(" · ")}</p>}
          {tags.length > 0 && <ul className="artist-catalog-genres" aria-label="Жанры">
            {tags.map(tag => <li key={tag}>{tag}</li>)}
          </ul>}
          <div className="artist-catalog-actions">
            <button type="button" className="artist-catalog-play" disabled={!popularTracks.length} onClick={playArtist}>
              {isPlayingArtist ? <ApplePauseIcon size={16} /> : <ApplePlayIcon size={16} />}
              {isPlayingArtist ? "Пауза" : "Слушать"}
            </button>
            <button type="button" disabled={!popularTracks.length} onClick={() => props.onQueueTracks(popularTracks)}>
              <AppleQueueIcon size={16} /> В очередь
            </button>
            <button type="button" disabled={props.isLoading || props.unavailable} onClick={props.onStartWave}>
              <ContextMenuWaveIcon size={16} /> Волна
            </button>
            <button type="button" aria-pressed={artist.isFavorite} disabled={props.isLoading || props.unavailable} onClick={props.onToggleFollow}>
              <AppleHeartIcon size={16} liked={artist.isFavorite} /> {artist.isFavorite ? "В избранном" : "В избранное"}
            </button>
          </div>
        </div>
        {artist.bio && <ArtistBio bio={artist.bio} />}
      </div>
    </header>

    <div className="artist-catalog-content">
      {props.isLoading && <div className="artist-catalog-state" role="status">
        <LoadingIndicator className="artist-catalog-spinner" size={18} /> Загружаем профиль…
      </div>}
      {!props.isLoading && props.unavailable && <div className="artist-catalog-state">
        <p>Не удалось загрузить профиль артиста.</p>
        <button type="button" className="artist-catalog-text-button" onClick={props.onRetry}>Повторить</button>
      </div>}
      {!props.isLoading && !props.unavailable && <>
        {(popularTracks.length > 0 || showRail) && <div className="artist-catalog-lead" data-has-rail={showRail || undefined}>
          {popularTracks.length > 0 && <section className="artist-catalog-featured">
            <div className="artist-catalog-section-head">
              <h2>{props.catalogOnly ? "Треки в каталоге" : "Популярные треки"}</h2>
              {popularTracks.length > 5 && <button type="button" className="artist-catalog-text-button"
                aria-expanded={expandedTracks} onClick={() => setExpandedTracks(value => !value)}>
                {expandedTracks ? "Свернуть" : "Ещё треки"}
              </button>}
            </div>
            <ol className="artist-catalog-tracklist">
              {(expandedTracks ? popularTracks : popularTracks.slice(0, 5)).map((track, index) => {
                const active = Boolean(track.id && props.currentTrackId === track.id);
                const liked = props.isLiked(track);
                const playing = active && props.isPlaying;
                return <li key={String(getTrackKey(track)) + ":" + index} data-current={active || undefined}
                  onContextMenu={event => props.onTrackContextMenu(event, track)}>
                  <span className="artist-catalog-index">{index + 1}</span>
                  <button type="button" className="artist-catalog-track-cover" onClick={() => playTrack(track)}
                    aria-label={(playing ? "Пауза: " : "Слушать: ") + track.title}>
                    <CoverImage src={track.cover || track.coverUrl} alt="" />
                    <span aria-hidden="true">{playing ? <ApplePauseIcon size={15} /> : <ApplePlayIcon size={15} />}</span>
                  </button>
                  <div className="artist-catalog-track-copy">
                    <button type="button" title={track.title} {...trackActivation(() => playTrack(track))}>{track.title}</button>
                    <div><TrackArtistLinks track={track} currentArtist={artist.name} onOpenArtist={props.onOpenArtist} /></div>
                  </div>
                  <span className="artist-catalog-duration">{durationLabel(track)}</span>
                  <button className="artist-catalog-icon artist-catalog-track-like" type="button" aria-pressed={liked}
                    aria-label={(liked ? "Убрать из любимого: " : "В любимое: ") + track.title} onClick={() => props.onToggleLike(track)}>
                    <AppleHeartIcon size={16} liked={liked} />
                  </button>
                  <button className="artist-catalog-icon" type="button" aria-label={"Меню трека: " + track.title}
                    onClick={event => props.onTrackContextMenu(event, track)}>⋯</button>
                </li>;
              })}
            </ol>
          </section>}
          {showRail && <aside className="artist-catalog-rail" aria-label="Релизы артиста">
            {upcoming.length > 0 && <section>
              <h2>На подходе</h2>
              {upcoming.map(item => {
                const saved = props.savedReleaseIds.includes(item.id);
                return <article className="artist-catalog-announcement" key={item.id}>
                  {item.cover && <CoverImage className="artist-catalog-art" src={item.cover} alt="" />}
                  <div>
                    <h3>{item.title}</h3>
                    <p>{[item.type, dateLabel(item.date, "Скоро")].filter(Boolean).join(" · ")}</p>
                    <button type="button" aria-pressed={saved} onClick={() => props.onTogglePresave(item.id)}>
                      {saved ? "В списке ожидания" : "В список ожидания"}
                    </button>
                  </div>
                </article>;
              })}
            </section>}
            {latest && <section>
              <h2>Свежий релиз</h2>
              <ReleaseTile release={latest} onOpen={() => props.onOpenRelease(latest)} />
            </section>}
          </aside>}
        </div>}

        {releases.length > 0 && <section className="artist-catalog-section">
          <div className="artist-catalog-section-head">
            <h2>{props.catalogOnly ? "Релизы в каталоге" : "Дискография"}</h2>
            <div className="artist-catalog-release-filters" role="group" aria-label="Тип релиза">
              {releaseTabs.map(([key, title]) => <button key={key} type="button" aria-pressed={filter === key}
                onClick={() => { setFilter(key); setExpandedReleases(false); }}>{title}</button>)}
            </div>
          </div>
          {filtered.length > 0 ? (
            expandedReleases
              ? <div className="artist-catalog-grid artist-catalog-grid-expanded">{releaseTiles(filtered)}</div>
              : <ShelfScrollRow key={filter} className="artist-catalog-grid">{releaseTiles(filtered)}</ShelfScrollRow>
          ) : <p className="artist-catalog-muted">В этой категории пока нет релизов.</p>}
          {filtered.length > 6 && <button type="button" className="artist-catalog-text-button artist-catalog-grid-toggle"
            aria-expanded={expandedReleases} onClick={() => setExpandedReleases(value => !value)}>
            {expandedReleases ? "Свернуть" : "Показать все релизы"}
          </button>}
        </section>}

        {appearances.length > 0 && <section className="artist-catalog-section">
          <div className="artist-catalog-section-head"><h2>На других релизах</h2></div>
          <ShelfScrollRow className="artist-catalog-grid">{releaseTiles(appearances)}</ShelfScrollRow>
        </section>}

        {similarArtists.length > 0 && <section className="artist-catalog-section">
          <div className="artist-catalog-section-head"><h2>Рядом по звуку</h2></div>
          <ShelfScrollRow className="artist-catalog-grid">
            {similarArtists.map(item => <button type="button" className="artist-catalog-tile artist-catalog-related" key={item.id || item.name}
              onClick={() => props.onOpenArtist(item.name, artist.source, artist.source === "ym" ? item.id : undefined)}>
              <CoverImage className="artist-catalog-art" src={item.avatar || item.img} alt="" />
              <strong title={item.name}>{item.name}</strong>
            </button>)}
          </ShelfScrollRow>
        </section>}

        {popularTracks.length === 0 && releases.length === 0 && appearances.length === 0 && !showRail &&
          <p className="artist-catalog-state">В каталоге пока нет доступных записей.</p>}
      </>}
    </div>
  </div>;
}


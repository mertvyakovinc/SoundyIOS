import { TrackArtistLinks } from "./TrackArtistLinks";
import { trackActivation } from "../services/playerPreferences";
import React, { useState, useEffect, useRef } from "react";
import "../spotlight.css";
import { useTrackSearch } from "../services/useTrackSearch";
import { SourceBadge } from "./SourceBadge";
import { ApplePlayIcon, ApplePauseIcon, AppleHeartIcon } from "./AppleMusicIcons";

export interface SearchTrack {
  id?: string;
  num?: number;
  title: string;
  artist: string;
  album?: string;
  duration: string;
  cover: string;
  source: string;
  audioUrl?: string;
  liked?: boolean;
}

interface SpotlightSearchProps {
  isOpen: boolean;
  onClose: () => void;
  onPlayTrack: (track: SearchTrack, queue: SearchTrack[]) => void;
  onOpenArtist: (artistName: string, source?: string) => void;
  currentTrackId?: string;
  isPlaying?: boolean;
}

const QUICK_QUERIES = ["Моя волна", "dekma", "Платина", "dead larry", "OG Buda", "shadowraze", "LXST CXNTURY"];
const POPULAR_GENRES = ["Фонк", "Дрилл", "Хип-хоп", "Инди", "Рок", "Электроника", "Поп"];

export const SpotlightSearch: React.FC<SpotlightSearchProps> = ({
  isOpen,
  onClose,
  onPlayTrack,
  onOpenArtist,
  currentTrackId,
  isPlaying,
}) => {
  const [query, setQuery] = useState("");
  const [currentCategory, setCurrentCategory] = useState<"All" | "Track" | "Playlist" | "Album" | "Artist">("All");
  const { results: filteredResults, isLoading } = useTrackSearch(query, isOpen);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) inputRef.current?.focus();
    else setQuery("");
  }, [isOpen]);

  if (!isOpen) return null;

  const handleQuickChipClick = (text: string) => {
    setQuery(text);
  };

  return (
    <div className="spotlight-overlay" onClick={onClose}>
      <div className="spotlight-card" onClick={(e) => e.stopPropagation()}>
        
        {/* Search Input Bar */}
        <div className="spotlight-search-header">
          <div className="spotlight-search-box">
            <svg className="spotlight-search-icon" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
              <circle cx="10.5" cy="10.5" r="7" />
              <line x1="15.5" y1="15.5" x2="21" y2="21" strokeWidth="2.5" />
            </svg>
            <input
              ref={inputRef}
              type="text"
              className="spotlight-input"
              placeholder="Поиск музыки, артистов, альбомов..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape") onClose();
              }}
            />
            {query && (
              <button className="spotlight-clear-btn" onClick={() => setQuery("")} aria-label="Очистить">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                  <line x1="18" y1="6" x2="6" y2="18"/>
                  <line x1="6" y1="6" x2="18" y2="18"/>
                </svg>
              </button>
            )}
          </div>

          <button className="spotlight-close-btn" onClick={onClose} aria-label="Закрыть">
            esc
          </button>
        </div>

        {/* Filter Pills Header */}
        <div className="spotlight-category-bar">
          {(["All", "Track", "Playlist", "Album", "Artist"] as const).map((cat) => {
            const labels: Record<string, string> = {
              All: "Все",
              Track: "Треки",
              Playlist: "Плейлисты",
              Album: "Альбомы",
              Artist: "Артисты",
            };
            const active = currentCategory === cat;
            return (
              <button
                key={cat}
                className={`spotlight-cat-pill ${active ? "active" : ""}`}
                onClick={() => setCurrentCategory(cat)}
              >
                {labels[cat]}
              </button>
            );
          })}
        </div>

        {/* Main Content Area */}
        <div className="spotlight-body">
          {isLoading && filteredResults.length === 0 && (
            <div className="spotlight-loading-state">
              <div className="spotlight-spinner"></div>
              <span>Ищем «{query}»...</span>
            </div>
          )}

          {!isLoading && !query.trim() && (
            <div className="spotlight-initial-state">
              {/* Quick Suggestions Chips */}
              <div className="spotlight-chips-section">
                <div className="spotlight-section-label">ЧАСТО ИЩУТ</div>
                <div className="spotlight-chips-row">
                  {QUICK_QUERIES.map((q) => (
                    <button key={q} className="spotlight-chip-btn" onClick={() => handleQuickChipClick(q)}>
                      {q}
                    </button>
                  ))}
                </div>
              </div>

              {/* Popular Genres Chips */}
              <div className="spotlight-chips-section">
                <div className="spotlight-section-label">ПОПУЛЯРНЫЕ НАПРАВЛЕНИЯ</div>
                <div className="spotlight-chips-row">
                  {POPULAR_GENRES.map((g) => (
                    <button key={g} className="spotlight-chip-btn" onClick={() => handleQuickChipClick(g)}>
                      {g}
                    </button>
                  ))}
                </div>
              </div>

              {/* Smart Search Info Banner */}
              <div className="spotlight-hint-card">
                <div className="spotlight-hint-icon">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <circle cx="11" cy="11" r="8"/>
                    <line x1="21" y1="21" x2="16.65" y2="16.65"/>
                  </svg>
                </div>
                <div className="spotlight-hint-text">
                  <h4>Умный поиск по всей музыке</h4>
                  <p>Ищите по артистам, трекам, альбомам или строчкам текста через Apple Music, СберЗвук, SoundCloud, Яндекс Музыку, VK и YouTube.</p>
                </div>
              </div>
            </div>
          )}

          {!isLoading && query.trim() && filteredResults.length === 0 && (
            <div className="spotlight-empty-state">
              <div className="spotlight-empty-icon">
                <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <circle cx="11" cy="11" r="8"/>
                  <line x1="21" y1="21" x2="16.65" y2="16.65"/>
                </svg>
              </div>
              <div className="spotlight-empty-info">
                <h3>Ничего не найдено</h3>
                <p>По запросу «{query}» не найдено подходящих результатов. Проверьте правильность написания.</p>
              </div>
            </div>
          )}

          {filteredResults.length > 0 && (
            <div className="spotlight-results-list">
              <div className="spotlight-results-count">
                Найдено {filteredResults.length} треков
              </div>
              {filteredResults.map((track) => {
                const isThisPlaying = currentTrackId === track.id && isPlaying;
                return (
                  <div
                    key={track.id || track.title}
                    className={`spotlight-track-item ${isThisPlaying ? "playing" : ""}`}
                    {...trackActivation(() => onPlayTrack(track, filteredResults))}
                  >
                    <div className="spotlight-item-art">
                      <img src={track.cover} alt={track.title} loading="lazy" decoding="async" />
                    </div>

                    <div className="spotlight-item-info">
                      <div className="spotlight-item-title">{track.title}</div>
                      <div className="spotlight-item-artist">
                        <TrackArtistLinks track={track} onOpenArtist={(artist, source) => { onClose(); onOpenArtist(artist, source); }} /> {track.album ? `• ${track.album}` : ""}
                      </div>
                    </div>

                    <div className="spotlight-item-time">{track.duration}</div>

                    <button
                      className="spotlight-play-btn"
                      onClick={(e) => {
                        e.stopPropagation();
                        onPlayTrack(track, filteredResults);
                      }}
                      aria-label="Воспроизвести"
                    >
                      {isThisPlaying ? <ApplePauseIcon size={14} /> : <ApplePlayIcon size={14} />}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>

      </div>
    </div>
  );
};

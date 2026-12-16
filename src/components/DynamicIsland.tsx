import React, { useState, useEffect, useRef, useMemo } from "react";
import { LoadingIndicator } from "./LoadingIndicator";
import { musicApi } from "../services/musicApi";
import { SourceBadge } from "./SourceBadge";

export interface IslandTrack {
  id?: string;
  num?: number;
  title: string;
  artist: string;
  album?: string;
  duration: string;
  durationSec?: number;
  cover: string;
  source: string;
  audioUrl?: string;
  liked?: boolean;
}

interface DynamicIslandProps {
  currentTrack: IslandTrack;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  onTogglePlay: () => void;
  onNext: () => void;
  onPrev: () => void;
  onPlayTrack: (track: IslandTrack, queue?: IslandTrack[]) => void;
  onOpenArtist: (artist: string) => void;
  onOpenFullscreen: () => void;
  isDotAnimating: boolean;
  islandMode: "track" | "search";
  setIslandMode: (mode: "track" | "search") => void;
  onSeek?: (seconds: number) => void;
  isRepeat?: boolean;
  onToggleRepeat?: () => void;
  isShuffle?: boolean;
  onToggleShuffle?: () => void;
}

const QUICK_CHIPS = ["Моя волна", "dekma", "Платина", "dead larry", "OG Buda", "shadowraze", "LXST CXNTURY"];

const SEARCH_SERVICES = [
  { id: "all", label: "Все" },
  { id: "ytm", label: "YouTube Music" },
  { id: "sc", label: "SoundCloud" },
  { id: "ym", label: "Яндекс Музыка" },
  { id: "vk", label: "VK Музыка" },
  { id: "am", label: "Apple Music" },
  { id: "zvuk", label: "СберЗвук" },
  { id: "td", label: "TIDAL" },
];

function formatTime(seconds: number): string {
  if (isNaN(seconds) || seconds < 0) return "0:00";
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${s < 10 ? "0" : ""}${s}`;
}

export const DynamicIsland: React.FC<DynamicIslandProps> = ({
  currentTrack,
  isPlaying,
  currentTime,
  duration,
  onTogglePlay,
  onNext,
  onPrev,
  onPlayTrack,
  onOpenArtist,
  onOpenFullscreen,
  isDotAnimating,
  islandMode,
  setIslandMode,
  onSeek,
  isRepeat: externalRepeat,
  onToggleRepeat,
  isShuffle: externalShuffle,
  onToggleShuffle,
}) => {
  const [isExpanded, setIsExpanded] = useState(false);
  const [localRepeat, setLocalRepeat] = useState(false);
  const [localShuffle, setLocalShuffle] = useState(false);

  const repeatActive = externalRepeat !== undefined ? externalRepeat : localRepeat;
  const shuffleActive = externalShuffle !== undefined ? externalShuffle : localShuffle;

  const handleToggleRepeat = () => {
    if (onToggleRepeat) {
      onToggleRepeat();
    } else {
      setLocalRepeat(!localRepeat);
    }
  };

  const handleToggleShuffle = () => {
    if (onToggleShuffle) {
      onToggleShuffle();
    } else {
      setLocalShuffle(!localShuffle);
    }
  };

  const [query, setQuery] = useState("");
  const [selectedService, setSelectedService] = useState<string>("all");
  const [results, setResults] = useState<IslandTrack[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isDropdownVisible, setIsDropdownVisible] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const clusterRef = useRef<HTMLDivElement>(null);
  const searchDebounceRef = useRef<any>(null);
  const activeRequestIdRef = useRef<number>(0);
  const searchCacheRef = useRef<Map<string, IslandTrack[]>>(new Map());

  // Close expanded card when clicking outside
  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (clusterRef.current && !clusterRef.current.contains(e.target as Node)) {
        setIsExpanded(false);
      }
    };
    if (isExpanded) {
      document.addEventListener("mousedown", handleOutsideClick);
      return () => document.removeEventListener("mousedown", handleOutsideClick);
    }
  }, [isExpanded]);

  // Autofocus input when switching to search mode
  useEffect(() => {
    if (islandMode === "search") {
      setIsExpanded(false);
      setIsDropdownVisible(true);
      setTimeout(() => {
        inputRef.current?.focus();
        inputRef.current?.select();
      }, 50);
    } else {
      setIsDropdownVisible(false);
    }
  }, [islandMode]);

  // Optimized debounced search with query caching, stale request cancellation & smooth typing
  useEffect(() => {
    if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current);

    const requestId = ++activeRequestIdRef.current;
    const trimmed = query.trim();
    if (!trimmed) {
      setResults([]);
      setIsLoading(false);
      return;
    }

    // Instant cache hit: 0ms render without touching network or lagging
    const cacheKey = `${selectedService}:${trimmed.toLowerCase()}`;
    if (searchCacheRef.current.has(cacheKey)) {
      setResults(searchCacheRef.current.get(cacheKey)!);
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    searchDebounceRef.current = setTimeout(async () => {
      try {
        const raw = await musicApi.search(trimmed, selectedService);
        // If user kept typing, discard this stale response to prevent UI stutter
        if (activeRequestIdRef.current !== requestId) return;

        const mapped: IslandTrack[] = raw.map((t, idx) => ({
          id: t.id || `island_search_${idx}`,
          num: idx + 1,
          title: t.title,
          artist: t.artist,
          album: t.album,
          duration: typeof t.duration === "string" ? t.duration : "2:30",
          durationSec: t.durationSec,
          cover: t.cover || t.coverUrl || "/assets/placeholder.png",
          source: t.source || "sc",
          catalogUrl: t.catalogUrl,
          audioUrl: t.audioUrl || t.url,
          liked: false,
        }));

        searchCacheRef.current.set(cacheKey, mapped);
        setResults(mapped);
      } catch (err) {
        if (activeRequestIdRef.current === requestId) {
          console.error("Island search failed:", err);
        }
      } finally {
        if (activeRequestIdRef.current === requestId) {
          setIsLoading(false);
        }
      }
    }, 320); // 320ms debounce gives smooth keystrokes without spamming API

    return () => {
      if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current);
    };
  }, [query, selectedService]);

  // Memoized source counts to eliminate repeated O(N) filters on every frame
  const serviceCounts = useMemo(() => {
    const counts: Record<string, number> = { all: results.length };
    for (let i = 0; i < results.length; i++) {
      const src = (results[i].source || "").toLowerCase();
      counts[src] = (counts[src] || 0) + 1;
    }
    return counts;
  }, [results]);

  // Client-side filtering by selected service ("скроллинг сервисов сделай откуда искать")
  const filteredResults = useMemo(() => {
    if (selectedService === "all") return results;
    return results.filter(
      (t) => (t.source || "").toLowerCase() === selectedService.toLowerCase()
    );
  }, [results, selectedService]);

  // Render top 20 visible items to avoid DOM overload and mass image decoding lag
  const visibleResults = useMemo(() => {
    return filteredResults.slice(0, 20);
  }, [filteredResults]);

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(e.target as Node) &&
        inputRef.current &&
        !inputRef.current.contains(e.target as Node)
      ) {
        setIsDropdownVisible(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleSelectTrack = (track: IslandTrack) => {
    onPlayTrack(track, results.length > 0 ? results : undefined);
    setIslandMode("track");
    setIsDropdownVisible(false);
    setQuery("");
  };

  const effectiveDuration = duration > 0 ? duration : (currentTrack.durationSec || 180);
  const progressPct = effectiveDuration > 0 ? Math.min(100, Math.max(0, (currentTime / effectiveDuration) * 100)) : 0;

  return (
    <div className="dynamic-island-anchor" data-tauri-drag-region={false}>
      {isDotAnimating ? (
        /* 1. INITIAL DOT (Pure clean white dot, no neon) */
        <div className="android-dot-morph" />
      ) : (
        /* 2. DYNAMIC ISLAND CLUSTER */
        <div ref={clusterRef} className={`dynamic-island-cluster mode-${islandMode} ${isExpanded ? "is-expanded" : ""}`}>
          
          {/* PRIMARY ELEMENT: NOTCH OR SEARCH */}
          {islandMode === "track" ? (
            isExpanded ? (
              /* ==========================================================
                 EXPANDED CARD MODE ("РАСКРЫТЫЙ РЕЖИМ", SCREENSHOT 4)
                 Pure black, 0 borders, rounded corners, clean scrubber,
                 minimalist controls
                 ========================================================== */
              <div className="island-expanded-card" onClick={(e) => e.stopPropagation()}>
                {/* Top Row: Left Info + Right Album Cover */}
                <div className="expanded-top-row">
                  <div className="expanded-meta-col">
                    <div className="expanded-track-title" title={currentTrack?.title || "Soundy"}>
                      {currentTrack?.title || "Soundy"}
                    </div>
                    <div 
                      className="expanded-track-artist"
                      onClick={() => currentTrack?.artist && onOpenArtist(currentTrack.artist)}
                      title={currentTrack?.artist || "Музыка"}
                    >
                      {currentTrack?.artist || "Музыка"}
                    </div>
                    <div className="expanded-track-time">
                      {formatTime(currentTime)} / {formatTime(effectiveDuration)}
                    </div>
                  </div>

                  <div 
                    className="expanded-cover-box" 
                    onClick={() => setIsExpanded(false)} 
                    title="Нажмите, чтобы свернуть в челку"
                  >
                    <img 
                      src={currentTrack?.cover || "/assets/placeholder.png"} 
                      alt={currentTrack?.title || "Track"} 
                      className="expanded-cover-img" 
                    />
                  </div>
                </div>

                {/* Middle Row: Neutral Scrubber Bar */}
                <div 
                  className="expanded-scrubber-track"
                  onClick={(e) => {
                    e.stopPropagation();
                    const rect = e.currentTarget.getBoundingClientRect();
                    const pct = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
                    const targetSec = pct * effectiveDuration;
                    onSeek?.(targetSec);
                  }}
                  title="Перемотка трека"
                >
                  <div className="expanded-scrubber-fill" style={{ width: `${progressPct}%` }} />
                </div>

                {/* Bottom Row: 5 Transport Controls */}
                <div className="expanded-controls-row">
                  {/* Repeat Button */}
                  <button 
                    className={`expanded-ctrl-btn repeat-btn ${repeatActive ? "active" : ""}`}
                    onClick={handleToggleRepeat}
                    title={repeatActive ? "Повтор включен" : "Повтор выключен"}
                  >
                    <svg width="17" height="17" viewBox="0 0 24 24" fill="currentColor">
                      <path d="M7 7h10v3l4-4-4-4v3H5v6h2V7zm10 10H7v-3l-4 4 4 4v-3h12v-6h-2v4z"/>
                    </svg>
                  </button>

                  {/* Prev Button (|◄) */}
                  <button 
                    className="expanded-ctrl-btn prev-btn"
                    onClick={onPrev}
                    title="Предыдущий"
                  >
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
                      <path d="M6 6h2v12H6zm3.5 6l8.5 6V6z"/>
                    </svg>
                  </button>

                  {/* Play / Pause Hero Button (Solid glyph, NO circle background) */}
                  <button 
                    className="expanded-ctrl-btn play-pause-btn"
                    onClick={onTogglePlay}
                    title={isPlaying ? "Пауза" : "Воспроизведение"}
                  >
                    {isPlaying ? (
                      <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
                        <rect x="5.5" y="4" width="4.5" height="16" rx="2"/>
                        <rect x="14" y="4" width="4.5" height="16" rx="2"/>
                      </svg>
                    ) : (
                      <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
                        <polygon points="6,4 20,12 6,20"/>
                      </svg>
                    )}
                  </button>

                  {/* Next Button (►|) */}
                  <button 
                    className="expanded-ctrl-btn next-btn"
                    onClick={onNext}
                    title="Следующий"
                  >
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
                      <path d="M6 18l8.5-6L6 6v12zM16 6v12h2V6h-2z"/>
                    </svg>
                  </button>

                  {/* Shuffle Button */}
                  <button 
                    className={`expanded-ctrl-btn shuffle-btn ${shuffleActive ? "active" : ""}`}
                    onClick={handleToggleShuffle}
                    title={shuffleActive ? "Случайный порядок включен" : "Случайный порядок выключен"}
                  >
                    <svg width="17" height="17" viewBox="0 0 24 24" fill="currentColor">
                      <path d="M10.59 9.17L5.41 4 4 5.41l5.17 5.17 1.42-1.41zM14.5 4l2.04 2.04L4 18.59 5.41 20 17.96 7.46 20 9.5V4h-5.5zm.33 9.41l-1.41 1.41 3.13 3.13L14.5 20H20v-5.5l-2.04 2.04-3.13-3.13z"/>
                    </svg>
                  </button>
                </div>
              </div>
            ) : (
              /* ==========================================================
                 COMPACT NOTCH MODE ("ЧЕЛКА", SCREENSHOT 2 & 3)
                 Flush to top, pure black, 0 borders, minimalist controls
                 ========================================================== */
              <div 
                className="island-pill track-island compact-notch" 
                onClick={() => setIsExpanded(true)} 
                title="Нажмите, чтобы раскрыть плеер"
              >
                {/* Mini Album Cover (No border, no pulse ring) */}
                <div 
                  className="notch-cover-box" 
                  onClick={(e) => {
                    e.stopPropagation();
                    setIsExpanded(true);
                  }}
                >
                  <img 
                    src={currentTrack?.cover || "/assets/placeholder.png"} 
                    alt={currentTrack?.title || "Track"} 
                    className="notch-cover-img" 
                  />
                </div>

                {/* Title & Artist */}
                <div className="notch-meta">
                  <span className="notch-title">{currentTrack?.title || "Soundy"}</span>
                  <span className="notch-artist">{currentTrack?.artist || "Музыка"}</span>
                </div>

                {/* Minimalist Controls (Screenshot 3: |◄, ▌▌ / ▶, ►|) */}
                <div className="notch-controls" onClick={(e) => e.stopPropagation()}>
                  <button className="notch-ctrl-btn prev" onClick={onPrev} title="Предыдущий (Ctrl+←)">
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor">
                      <path d="M6 6h2v12H6zm3.5 6l8.5 6V6z"/>
                    </svg>
                  </button>
                  <button className="notch-ctrl-btn play" onClick={onTogglePlay} title={isPlaying ? "Пауза (Пробел)" : "Воспроизведение (Пробел)"}>
                    {isPlaying ? (
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
                        <rect x="6" y="5" width="4.2" height="14" rx="2"/>
                        <rect x="13.8" y="5" width="4.2" height="14" rx="2"/>
                      </svg>
                    ) : (
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
                        <polygon points="7,5 19,12 7,19"/>
                      </svg>
                    )}
                  </button>
                  <button className="notch-ctrl-btn next" onClick={onNext} title="Следующий (Ctrl+→)">
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor">
                      <path d="M6 18l8.5-6L6 6v12zM16 6v12h2V6h-2z"/>
                    </svg>
                  </button>
                </div>

                {/* Micro Neutral Timeline along bottom edge (No neon, single neutral fill) */}
                <div className="notch-timeline-edge">
                  <div className="notch-timeline-fill" style={{ width: `${progressPct}%` }} />
                </div>
              </div>
            )
          ) : (
            /* ==========================================================
               SEARCH NOTCH MODE (Expanded Search Field)
               Pure black, 0 borders, smooth typing
               ========================================================== */
            <div className="island-pill search-island compact-notch">
              <svg className="island-search-glyph" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="10.5" cy="10.5" r="7" />
                <line x1="15.5" y1="15.5" x2="21" y2="21" strokeWidth="2.5" />
              </svg>

              <input
                ref={inputRef}
                type="text"
                className="island-search-field"
                placeholder="Поиск треков, артистов..."
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setIsDropdownVisible(true);
                }}
                onFocus={() => setIsDropdownVisible(true)}
                onKeyDown={(e) => {
                  if (e.key === "Escape") {
                    setIslandMode("track");
                  }
                }}
              />

              {query ? (
                <button 
                  className="island-search-clear-btn" 
                  onClick={() => {
                    setQuery("");
                    inputRef.current?.focus();
                  }} 
                  title="Очистить"
                >
                  <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                    <line x1="18" y1="6" x2="6" y2="18"/>
                    <line x1="6" y1="6" x2="18" y2="18"/>
                  </svg>
                </button>
              ) : (
                <span className="island-esc-pill">Esc</span>
              )}
            </div>
          )}

          {/* SECONDARY CIRCULAR COMPANION ORB ("а кругляшок оставь") */}
          {islandMode === "track" ? (
            /* 1. SEARCH ORB: Pure Black Circle with Magnifying Glass */
            <button 
              className="island-orb search-orb"
              onClick={() => {
                setIsExpanded(false);
                setIslandMode("search");
              }}
              title="Поиск в островке (Ctrl+K)"
              aria-label="Поиск"
            >
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="10.5" cy="10.5" r="7" />
                <line x1="15.5" y1="15.5" x2="21" y2="21" strokeWidth="2.5" />
              </svg>
            </button>
          ) : (
            /* 2. TRACK ORB: Pure Black Circle with Mini Album Cover */
            <button 
              className="island-orb track-orb"
              onClick={() => setIslandMode("track")}
              title={`Вернуться к плееру: ${currentTrack?.title || ""} — ${currentTrack?.artist || ""}`}
              aria-label="Вернуться к треку"
            >
              <img 
                src={currentTrack?.cover || "/assets/placeholder.png"} 
                alt={currentTrack?.title || "Track"} 
                className={`orb-cover-thumb ${isPlaying ? "spin-slow" : ""}`} 
              />
            </button>
          )}

          {/* SEARCH RESULTS DROPDOWN (Directly below notch, pure black, 0 borders) */}
          {islandMode === "search" && isDropdownVisible && (
            <div ref={dropdownRef} className="island-search-dropdown">
              
              {/* Horizontal Scrollable Services Filter Bar ("скроллинг сервисов сделай откуда искать") */}
              <div className="island-services-scroll-container">
                <div 
                  className="island-services-scroll-track"
                  onWheel={(e) => {
                    e.currentTarget.scrollLeft += e.deltaY;
                  }}
                >
                  {SEARCH_SERVICES.map((srv) => {
                    const count = serviceCounts[srv.id] || 0;
                    const isActive = selectedService === srv.id;
                    return (
                      <button
                        key={srv.id}
                        type="button"
                        className={`service-chip-btn ${isActive ? "active" : ""}`}
                        onClick={() => setSelectedService(srv.id)}
                        title={`Фильтр: ${srv.label}`}
                      >
                        {srv.id !== "all" && <SourceBadge source={srv.id} size={12} />}
                        <span className="service-chip-label">{srv.label}</span>
                        {results.length > 0 && (
                          <span className={`service-chip-count ${count > 0 ? "has-items" : ""}`}>
                            {count}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Quick Suggestion Chips */}
              {!query.trim() && (
                <div className="island-quick-chips-zone">
                  <div className="dropdown-section-label">Быстрый поиск</div>
                  <div className="island-chips-row">
                    {QUICK_CHIPS.map((chip) => (
                      <button
                        key={chip}
                        type="button"
                        className="island-chip-btn"
                        onClick={() => {
                          setQuery(chip);
                          inputRef.current?.focus();
                        }}
                      >
                        {chip}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Loading State */}
              {isLoading && (
                <div className="island-search-loading">
                  <LoadingIndicator className="island-loading-spinner" size={16} />
                  <span>Поиск треков...</span>
                </div>
              )}

              {/* Results List */}
              {!isLoading && visibleResults.length > 0 && (
                <div className="island-results-list">
                  {visibleResults.map((track) => (
                    <div 
                      key={track.id || track.title} 
                      className="island-result-item" 
                      onClick={() => handleSelectTrack(track)}
                    >
                      <div className="item-cover-box">
                        <img 
                          src={track.cover} 
                          alt={track.title} 
                          className="item-cover-img" 
                          loading="lazy" 
                          decoding="async" 
                        />
                      </div>
                      <div className="item-info-col">
                        <span className="item-title-txt">{track.title}</span>
                        <span 
                          className="item-artist-txt" 
                          onClick={(e) => {
                            e.stopPropagation();
                            onOpenArtist(track.artist);
                            setIslandMode("track");
                          }}
                        >
                          {track.artist}
                        </span>
                      </div>
                      <span className="item-time-txt">{track.duration}</span>
                    </div>
                  ))}
                  {filteredResults.length > visibleResults.length && (
                    <div className="island-more-results-hint">
                      Показаны первые {visibleResults.length} из {filteredResults.length} треков
                    </div>
                  )}
                </div>
              )}

              {/* Empty state for filtered service */}
              {!isLoading && query.trim() && results.length > 0 && filteredResults.length === 0 && (
                <div className="island-empty-results">
                  <div>В сервисе «{SEARCH_SERVICES.find(s => s.id === selectedService)?.label}» ничего не найдено</div>
                  <button 
                    type="button"
                    className="island-chip-btn" 
                    style={{ marginTop: 8 }} 
                    onClick={() => setSelectedService("all")}
                  >
                    Показать все ({results.length})
                  </button>
                </div>
              )}

              {/* Empty Results State */}
              {!isLoading && query.trim() && results.length === 0 && (
                <div className="island-empty-results">
                  Ничего не найдено по запросу «{query}»
                </div>
              )}

            </div>
          )}

        </div>
      )}
    </div>
  );
};

import React, { useEffect, useMemo, useRef, useState } from "react";
import { musicApi } from "../services/musicApi";
import { USER_CURATED_ARTISTS } from "../services/tasteProfile";
import { setPlayerPreference, usePlayerPreferences, type SelectedTasteArtist } from "../services/playerPreferences";
import { LoadingIndicator } from "./LoadingIndicator";
import "./FiveArtistPickerModal.css";

interface FiveArtistPickerModalProps {
  isOpen: boolean;
  knownAvatars?: Record<string, string>;
  onClose: () => void;
  onApplyAndLaunchWave: (artists: SelectedTasteArtist[]) => void;
}

const MAX_ARTISTS = 5;

export const FiveArtistPickerModal: React.FC<FiveArtistPickerModalProps> = ({
  isOpen,
  knownAvatars = {},
  onClose,
  onApplyAndLaunchWave,
}) => {
  const prefs = usePlayerPreferences();
  const [selected, setSelected] = useState<SelectedTasteArtist[]>(prefs.selectedTasteArtists || []);
  const [query, setQuery] = useState("");
  const [searchResults, setSearchResults] = useState<Array<{ name: string; avatar: string; genre?: string }>>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [resolvedAvatars, setResolvedAvatars] = useState<Record<string, string>>({});
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      setSelected(prefs.selectedTasteArtists || []);
      setQuery("");
      setSearchResults([]);
      setTimeout(() => inputRef.current?.focus(), 60);
    }
  }, [isOpen, prefs.selectedTasteArtists]);

  // Escape key closes modal
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isOpen, onClose]);

  // Fetch missing avatars for curated artists lazily when modal opens
  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    const toFetch = USER_CURATED_ARTISTS.slice(0, 18).filter(
      name => !knownAvatars[name] && !knownAvatars[name.toLowerCase()] && !resolvedAvatars[name.toLowerCase()]
    );
    if (toFetch.length === 0) return;

    const loadBatch = async () => {
      const updates: Record<string, string> = {};
      await Promise.all(
        toFetch.slice(0, 12).map(async (name) => {
          try {
            const url = await musicApi.getArtistAvatar(name);
            if (url && !url.includes("placeholder")) {
              updates[name.toLowerCase()] = url;
            }
          } catch {}
        })
      );
      if (!cancelled && Object.keys(updates).length > 0) {
        setResolvedAvatars(prev => ({ ...prev, ...updates }));
      }
    };
    void loadBatch();
    return () => { cancelled = true; };
  }, [isOpen]);

  // Debounced live artist search
  useEffect(() => {
    const trimmed = query.trim();
    if (!isOpen || !trimmed) {
      setSearchResults([]);
      setIsSearching(false);
      return;
    }
    let cancelled = false;
    setIsSearching(true);
    const timer = setTimeout(() => {
      musicApi.searchArtistsForPicker(trimmed, 15).then(res => {
        if (!cancelled) {
          setSearchResults(res);
          setIsSearching(false);
        }
      }).catch(() => {
        if (!cancelled) setIsSearching(false);
      });
    }, 240);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query, isOpen]);

  const curatedCards = useMemo(() => {
    return USER_CURATED_ARTISTS.slice(0, 24).map(name => ({
      name,
      avatar:
        resolvedAvatars[name.toLowerCase()] ||
        knownAvatars[name] ||
        knownAvatars[name.toLowerCase()] ||
        "",
    }));
  }, [knownAvatars, resolvedAvatars]);

  if (!isOpen) return null;

  const isSelected = (name: string) =>
    selected.some(a => a.name.toLowerCase() === name.toLowerCase());

  const toggleArtist = (artist: { name: string; avatar?: string }) => {
    const lower = artist.name.toLowerCase();
    if (selected.some(a => a.name.toLowerCase() === lower)) {
      setSelected(prev => prev.filter(a => a.name.toLowerCase() !== lower));
      return;
    }
    if (selected.length >= MAX_ARTISTS) {
      // Replace the oldest slot or keep cap at 5
      setSelected(prev => [...prev.slice(1), { name: artist.name, avatar: artist.avatar }]);
      return;
    }
    setSelected(prev => [...prev, { name: artist.name, avatar: artist.avatar }]);
  };

  const handleConfirm = () => {
    setPlayerPreference("selectedTasteArtists", selected);
    onApplyAndLaunchWave(selected);
    onClose();
  };

  const displayList = query.trim() ? searchResults : curatedCards;

  return (
    <div
      className="five-artist-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="five-artist-title"
      onClick={onClose}
    >
      <div className="five-artist-modal" onClick={e => e.stopPropagation()}>
        <div className="five-artist-header">
          <div className="five-artist-heading">
            <h2 id="five-artist-title">Выбери 5 артистов</h2>
            <p>Моя волна, похожие треки и релизы сразу подстроятся под твой вкус</p>
          </div>
          <div className="five-artist-header-right">
            <span className="five-artist-counter" aria-live="polite">
              {selected.length} / {MAX_ARTISTS}
            </span>
            <button
              type="button"
              className="five-artist-close"
              aria-label="Закрыть выбор артистов"
              onClick={onClose}
            >
              ×
            </button>
          </div>
        </div>

        {/* 5 Selected Slots */}
        <div className="five-artist-slots" aria-label="Выбранные артисты">
          {Array.from({ length: MAX_ARTISTS }).map((_, idx) => {
            const item = selected[idx];
            if (!item) {
              return (
                <div key={`empty-${idx}`} className="five-artist-slot is-empty" aria-hidden="true">
                  <div className="five-artist-slot-circle">
                    <span>+</span>
                  </div>
                  <span className="five-artist-slot-name">Артист {idx + 1}</span>
                </div>
              );
            }
            const avatar =
              item.avatar ||
              resolvedAvatars[item.name.toLowerCase()] ||
              knownAvatars[item.name] ||
              knownAvatars[item.name.toLowerCase()] ||
              "";
            return (
              <button
                key={item.name}
                type="button"
                className="five-artist-slot is-filled"
                onClick={() => toggleArtist(item)}
                title={`Убрать ${item.name}`}
              >
                <div className="five-artist-slot-circle">
                  {avatar ? (
                    <img src={avatar} alt="" />
                  ) : (
                    <span className="five-artist-initial">{item.name.slice(0, 1).toUpperCase()}</span>
                  )}
                  <span className="five-artist-slot-remove" aria-hidden="true">×</span>
                </div>
                <span className="five-artist-slot-name">{item.name}</span>
              </button>
            );
          })}
        </div>

        {/* Search Input */}
        <div className="five-artist-search-wrap">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
            <circle cx="11" cy="11" r="8" />
            <line x1="21" y1="21" x2="16.65" y2="16.65" />
          </svg>
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder="Найти любого артиста (например: 9mice, Кишлак, Travis Scott)…"
            aria-label="Поиск артиста"
          />
          {query && (
            <button
              type="button"
              className="five-artist-search-clear"
              aria-label="Очистить поиск"
              onClick={() => setQuery("")}
            >
              ×
            </button>
          )}
        </div>

        {/* Artist Grid */}
        <div className="five-artist-grid-wrap">
          {isSearching ? (
            <div className="five-artist-loading">
              <LoadingIndicator className="mini-spinner" size={24} />
              <span>Ищем артистов…</span>
            </div>
          ) : displayList.length === 0 ? (
            <div className="five-artist-empty">
              <span>Никого не найдено по запросу «{query}»</span>
              <button type="button" onClick={() => setQuery("")}>Показать подборку</button>
            </div>
          ) : (
            <div className="five-artist-grid">
              {displayList.map(art => {
                const active = isSelected(art.name);
                return (
                  <button
                    key={art.name}
                    type="button"
                    className={`five-artist-card ${active ? "is-selected" : ""}`}
                    aria-pressed={active}
                    onClick={() => toggleArtist(art)}
                  >
                    <div className="five-artist-card-avatar">
                      {art.avatar ? (
                        <img src={art.avatar} alt="" loading="lazy" />
                      ) : (
                        <span className="five-artist-initial">{art.name.slice(0, 1).toUpperCase()}</span>
                      )}
                      {active && (
                        <span className="five-artist-check" aria-hidden="true">
                          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                            <polyline points="20 6 9 17 4 12" />
                          </svg>
                        </span>
                      )}
                    </div>
                    <span className="five-artist-card-name">{art.name}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="five-artist-footer">
          <button
            type="button"
            className="five-artist-btn-secondary"
            onClick={() => setSelected([])}
            disabled={selected.length === 0}
          >
            Сбросить
          </button>
          <button
            type="button"
            className="five-artist-btn-primary"
            disabled={selected.length === 0}
            onClick={handleConfirm}
          >
            Запустить мою волну ({selected.length}/{MAX_ARTISTS})
          </button>
        </div>
      </div>
    </div>
  );
};

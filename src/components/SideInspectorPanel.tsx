import React, { useState } from "react";
import "./SideInspectorPanel.css";

interface SideInspectorPanelProps {
  isOpen: boolean;
  onClose: () => void;
  currentTrack?: {
    id?: string;
    title: string;
    artist: string;
    album?: string;
    cover?: string;
    duration?: string;
    liked?: boolean;
    source?: string;
  } | null;
  isPlaying?: boolean;
  onTogglePlay?: () => void;
  onNext?: () => void;
  onPrev?: () => void;
  onToggleLike?: () => void;
  isLiked?: boolean;
  upcoming?: Array<{
    title: string;
    artist: string;
    duration?: string | number;
    cover?: string;
  }>;
}

export const SideInspectorPanel: React.FC<SideInspectorPanelProps> = ({
  isOpen,
  onClose,
  currentTrack,
  isPlaying = false,
  onTogglePlay,
  onNext,
  onPrev,
  onToggleLike,
  isLiked = false,
  upcoming = [],
}) => {
  const [activeTab, setActiveTab] = useState<"now" | "queue" | "lyrics">("now");

  if (!isOpen) return null;

  // Fallback track details for rich preview if no track is playing yet
  const title = currentTrack?.title || "Баллистика";
  const artist = currentTrack?.artist || "симочка";
  const album = currentTrack?.album || "Студийный альбом • 2026";
  const cover = currentTrack?.cover || "/assets/cover_placeholder.png";

  const queueItems = upcoming.length > 0 ? upcoming.slice(0, 3) : [
    { title: "праздник", artist: "симочка", duration: "2:41", cover: "/assets/cover_placeholder.png" },
    { title: "блондинка", artist: "симочка", duration: "3:15", cover: "/assets/cover_placeholder.png" },
    { title: "ножевое", artist: "симочка", duration: "1:58", cover: "/assets/cover_placeholder.png" },
  ];

  return (
    <aside className="side-panel-surface" aria-label="Панель воспроизведения и очереди">
      {/* 1. Header with segmented tabs and close button */}
      <div className="side-panel-header">
        <div className="side-panel-tabs" role="tablist">
          <button
            type="button"
            className={`side-panel-tab-btn ${activeTab === "now" ? "active" : ""}`}
            onClick={() => setActiveTab("now")}
            role="tab"
            aria-selected={activeTab === "now"}
          >
            Сейчас
          </button>
          <button
            type="button"
            className={`side-panel-tab-btn ${activeTab === "queue" ? "active" : ""}`}
            onClick={() => setActiveTab("queue")}
            role="tab"
            aria-selected={activeTab === "queue"}
          >
            Очередь ({queueItems.length})
          </button>
          <button
            type="button"
            className={`side-panel-tab-btn ${activeTab === "lyrics" ? "active" : ""}`}
            onClick={() => setActiveTab("lyrics")}
            role="tab"
            aria-selected={activeTab === "lyrics"}
          >
            Текст
          </button>
        </div>

        <button
          type="button"
          className="side-panel-close-btn"
          onClick={onClose}
          aria-label="Свернуть панель"
          title="Свернуть панель"
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <line x1="18" y1="6" x2="6" y2="18" />
            <line x1="6" y1="6" x2="18" y2="18" />
          </svg>
        </button>
      </div>

      {/* 2. Scrollable Body */}
      <div className="side-panel-scroll-area">
        {/* Showcase Now Playing Card */}
        <section className="side-now-playing-card">
          <div className="side-cover-box">
            <img
              src={cover}
              alt={title}
              className="side-cover-img"
              onError={(e) => {
                e.currentTarget.src = "/assets/cover_placeholder.png";
              }}
            />
          </div>

          <div className="side-track-info-col">
            <h3 className="side-track-title" title={title}>{title}</h3>
            <div className="side-track-artist-row">
              <span>{artist}</span>
              <svg className="side-verified-badge" viewBox="0 0 24 24">
                <title>Верифицированный артист</title>
                <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-2 15l-5-5 1.41-1.41L10 14.17l7.59-7.59L19 8l-9 9z" />
              </svg>
            </div>
            <span className="side-track-album">{album}</span>
          </div>

          {/* Hi-Res Lossless Bitrate Badge */}
          <div className="side-codec-pill" title="Поток без потерь качества">
            <span className="side-codec-dot" />
            <span>Hi-Res Lossless • 24-bit / 96 kHz • 9216 kbps</span>
          </div>

          {/* Action Row */}
          <div className="side-actions-strip">
            <button
              type="button"
              className={`side-action-btn ${isLiked ? "active" : ""}`}
              onClick={onToggleLike}
              title={isLiked ? "В любимых треках" : "Добавить в избранное"}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill={isLiked ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2">
                <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
              </svg>
            </button>

            <button type="button" className="side-action-btn" title="Добавить в плейлист">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
                <line x1="12" y1="5" x2="12" y2="19" />
                <line x1="5" y1="12" x2="19" y2="12" />
              </svg>
            </button>

            <button type="button" className="side-action-btn" title="Эквалайзер и DSP эффекты">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                <line x1="4" y1="21" x2="4" y2="14" />
                <line x1="4" y1="10" x2="4" y2="3" />
                <line x1="12" y1="21" x2="12" y2="12" />
                <line x1="12" y1="8" x2="12" y2="3" />
                <line x1="20" y1="21" x2="20" y2="16" />
                <line x1="20" y1="12" x2="20" y2="3" />
                <line x1="1" y1="14" x2="7" y2="14" />
                <line x1="9" y1="8" x2="15" y2="8" />
                <line x1="17" y1="16" x2="23" y2="16" />
              </svg>
            </button>

            <button type="button" className="side-action-btn" title="Поделиться треком">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="18" cy="5" r="3" />
                <circle cx="6" cy="12" r="3" />
                <circle cx="18" cy="19" r="3" />
                <line x1="8.59" y1="13.51" x2="15.42" y2="17.49" />
                <line x1="15.41" y1="6.51" x2="8.59" y2="10.49" />
              </svg>
            </button>
          </div>
        </section>

        {/* Mini Scrubber & Transport Box */}
        <section className="side-scrubber-box">
          <div className="side-timeline-bar" title="Перемотка">
            <div className="side-timeline-fill" style={{ width: "42%" }}>
              <div className="side-timeline-thumb" />
            </div>
          </div>
          <div className="side-timeline-times">
            <span>1:18</span>
            <span>-1:47</span>
          </div>

          <div className="side-transport-controls">
            <button type="button" className="side-transport-btn" onClick={onPrev} title="Предыдущий">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
                <polygon points="19,20 9,12 19,4" />
                <line x1="5" y1="4" x2="5" y2="20" stroke="currentColor" strokeWidth="2.5" />
              </svg>
            </button>

            <button type="button" className="side-play-btn-circle" onClick={onTogglePlay} title={isPlaying ? "Пауза" : "Играть"}>
              {isPlaying ? (
                <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
                  <rect x="6" y="4" width="4" height="16" rx="1.5" />
                  <rect x="14" y="4" width="4" height="16" rx="1.5" />
                </svg>
              ) : (
                <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
                  <polygon points="6,4 20,12 6,20" />
                </svg>
              )}
            </button>

            <button type="button" className="side-transport-btn" onClick={onNext} title="Следующий">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
                <polygon points="5,4 15,12 5,20" />
                <line x1="19" y1="4" x2="19" y2="20" stroke="currentColor" strokeWidth="2.5" />
              </svg>
            </button>
          </div>
        </section>

        {/* Section: Queue Preview */}
        <section className="side-queue-block">
          <div className="side-section-header-row">
            <span className="side-section-title">
              Далее по очереди
              <span className="side-badge-count">{queueItems.length}</span>
            </span>
            <button type="button" className="side-queue-action-link">Перемешать</button>
          </div>

          <div className="side-queue-list">
            {queueItems.map((item, index) => (
              <div key={index} className="side-queue-item" title={`Включить ${item.title}`}>
                <div className="side-queue-thumb">
                  <img
                    src={item.cover || cover}
                    alt={item.title}
                    onError={(e) => {
                      e.currentTarget.src = "/assets/cover_placeholder.png";
                    }}
                  />
                </div>
                <div className="side-queue-meta">
                  <span className="side-queue-name">{item.title}</span>
                  <span className="side-queue-sub">{item.artist}</span>
                </div>
                <span className="side-queue-time">{item.duration || "3:00"}</span>
              </div>
            ))}
          </div>
        </section>

        {/* Section: Synced Lyrics Preview */}
        <section className="side-lyrics-snippet-card">
          <div className="side-section-header-row">
            <span className="side-section-title">Слова песни</span>
            <button type="button" className="side-queue-action-link">Синхронно</button>
          </div>

          <div className="side-lyrics-preview-lines">
            <span className="side-lyric-line">Я смотрю в твои глаза</span>
            <span className="side-lyric-line active">И теряю высоту в ночи</span>
            <span className="side-lyric-line">Всё вокруг горит холодными огнями</span>
          </div>

          <button type="button" className="side-lyrics-expand-btn">
            Развернуть полный текст
          </button>
        </section>

        {/* Section: Audio Device & DSP Engine */}
        <section className="side-dsp-engine-card">
          <div className="side-dsp-device-row">
            <span className="side-dsp-device-name">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
                <path d="M19.07 4.93a10 10 0 0 1 0 14.14M15.54 8.46a5 5 0 0 1 0 7.07" />
              </svg>
              Soundy Core DSP
            </span>
            <span className="side-dsp-pill">Bit-Perfect</span>
          </div>
          <div className="side-dsp-specs-row">
            <span>Direct Sound Out</span>
            <span>Задержка: 0.8 ms</span>
          </div>
        </section>
      </div>
    </aside>
  );
};

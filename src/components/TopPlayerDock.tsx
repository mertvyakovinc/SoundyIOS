import { TrackArtistLinks } from "./TrackArtistLinks";
import React, { useId, useState, useRef, useEffect } from "react";
import { isTauri } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { CoverImage } from "./CoverImage";
import { usePlaybackTime, usePlaybackVolume } from "../services/usePlaybackTime";
import { getAppIconSrc, usePlayerPreferences } from "../services/playerPreferences";
import type { DropdownOption } from "./Dropdown";
import { PlaylistMenu } from "./PlaylistMenu";
import { formatTimelineTime, RollingTimelineTime } from "./RollingTimelineTime";
import "./MaterialMiniPlayer.css";
import { 
  AnimatedPlayPause,
  ApplePlayIcon, 
  ApplePauseIcon, 
  AppleHeartIcon, 
  AppleVolumeIcon,
  ModernPrevIcon,
  ModernNextIcon,
  ModernRepeatIcon,
  ModernShuffleIcon
} from "./AppleMusicIcons";

// Nine identical lobes around the center of the normalized clip box.
const materialCoverOutline = `
  M0.5 0.003
  C0.55783 0.003 0.60075 0.07588 0.64809 0.09311
  C0.69544 0.11034 0.77517 0.0821 0.81947 0.11928
  C0.86376 0.15645 0.8498 0.23987 0.87499 0.2835
  C0.90018 0.32713 0.97941 0.35675 0.98945 0.4137
  C0.99949 0.47065 0.93517 0.52557 0.92642 0.57519
  C0.91767 0.62481 0.95933 0.69842 0.93041 0.7485
  C0.9015 0.79858 0.81692 0.79931 0.77833 0.8317
  C0.73973 0.86408 0.72433 0.94725 0.66998 0.96703
  C0.61564 0.98681 0.55038 0.933 0.5 0.933
  C0.44962 0.933 0.38436 0.98681 0.33002 0.96703
  C0.27567 0.94725 0.26027 0.86408 0.22167 0.8317
  C0.18308 0.79931 0.0985 0.79858 0.06959 0.7485
  C0.04067 0.69842 0.08233 0.62481 0.07358 0.57519
  C0.06483 0.52557 0.00051 0.47065 0.01055 0.4137
  C0.02059 0.35675 0.09982 0.32713 0.12501 0.2835
  C0.1502 0.23987 0.13624 0.15645 0.18053 0.11928
  C0.22483 0.0821 0.30456 0.11034 0.35191 0.09311
  C0.39925 0.07588 0.44217 0.003 0.5 0.003
  Z
`;

const dockControls = [
  "button", "input", "a", "select", "textarea", "[contenteditable]",
  "[role='button']", "[role='slider']", ".top-modern-volume-wrap", ".top-dock-bottom-scrubber",
].join(", ");

export interface TopPlayerTrack {
  id?: string;
  num?: number;
  title: string;
  artist: string;
  artists?: string[];
  album?: string;
  duration: string;
  durationSec?: number;
  cover: string;
  source: string;
  audioUrl?: string;
  liked?: boolean;
}

interface TopPlayerDockProps {
  currentTrack: TopPlayerTrack;
  isPlaying: boolean;
  progressEnabled: boolean;
  animated: boolean;
  duration: number;
  isLiked: boolean;
  isRepeat: boolean;
  isShuffle: boolean;
  isMaximized: boolean;
  materialPlayer: boolean;
  onTogglePlay: () => void;
  onNext: () => void;
  onPrev: () => void;
  onSeek: (seconds: number) => void;
  onToggleLike: () => void;
  onToggleRepeat: () => void;
  onToggleShuffle: () => void;
  onVolumeChange: (vol: number) => void;
  onOpenArtist: (artist: string, source?: string) => void;
  onOpenFullscreen: () => void;
  onOpenAfk: () => void;
  playlistOptions: DropdownOption[];
  onAddToPlaylist: (value: string) => void;
  onOpenSearch: () => void;
  onOpenQueue: () => void;
  onTrackContextMenu?: (e: React.MouseEvent, track: any) => void;
  onMinimize: () => void;
  onToggleMaximize: () => void;
  onClose: () => void;
}

function DockProgress({ effectiveDuration, progressEnabled, onSeek, material, animated }: Pick<TopPlayerDockProps, "onSeek" | "progressEnabled" | "animated"> & { effectiveDuration: number; material: boolean }) {
  const currentTime = usePlaybackTime(progressEnabled);
  const progressPct = Math.min(100, Math.max(0, currentTime / effectiveDuration * 100));
  const [isScrubberHovered, setIsScrubberHovered] = useState(false);
  const progressBarRef = useRef<HTMLDivElement>(null);
  const handleSeekMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if (!progressBarRef.current || effectiveDuration <= 0) return;
    const rect = progressBarRef.current.getBoundingClientRect();
    if (rect.width === 0) return;
    const calcTime = (clientX: number) => {
      const clickX = Math.max(0, Math.min(clientX - rect.left, rect.width));
      return (clickX / rect.width) * effectiveDuration;
    };
    onSeek(calcTime(e.clientX));

    const handleMouseMove = (moveEvent: MouseEvent) => {
      onSeek(calcTime(moveEvent.clientX));
    };

    const handleMouseUp = () => {
      window.removeEventListener("mousemove", handleMouseMove);
      window.removeEventListener("mouseup", handleMouseUp);
    };

    window.addEventListener("mousemove", handleMouseMove);
    window.addEventListener("mouseup", handleMouseUp);
  };

  if (material) return (
    <div className="material-player-timeline">
      <RollingTimelineTime seconds={currentTime} duration={effectiveDuration} animated={animated} />
      <input type="range" min={0} max={effectiveDuration} step={0.1}
        value={Math.min(currentTime, effectiveDuration)} aria-label="Позиция трека"
        aria-valuetext={formatTimelineTime(currentTime)}
        style={{ "--player-progress": `${progressPct}%` } as React.CSSProperties}
        onChange={event => onSeek(Number(event.currentTarget.value))} />
      <RollingTimelineTime seconds={effectiveDuration} duration={effectiveDuration} animated={animated} />
    </div>
  );

  return (
    <div 
      ref={progressBarRef}
      className={`top-dock-bottom-scrubber ${isScrubberHovered ? "hovered" : ""}`}
      onMouseEnter={() => setIsScrubberHovered(true)}
      onMouseLeave={() => setIsScrubberHovered(false)}
      onMouseDown={handleSeekMouseDown}
      title={`${formatTimelineTime(currentTime)} / ${formatTimelineTime(effectiveDuration)}`}
    >
      <div 
        className="top-dock-scrubber-fill" 
        style={{ width: `${progressPct}%` }}
      />
      {/* Live Hover Time Badge (Underneath, no capsule) */}
      <div className="top-dock-scrubber-time-badge">
        <RollingTimelineTime seconds={currentTime} duration={effectiveDuration} animated={animated} />
        <span className="badge-sep">/</span>
        <RollingTimelineTime seconds={effectiveDuration} duration={effectiveDuration} animated={animated} />
      </div>
    </div>
  );
}

export const TopPlayerDock: React.FC<TopPlayerDockProps> = ({
  currentTrack,
  isPlaying,
  progressEnabled,
  animated,
  duration,
  isLiked,
  isRepeat,
  isShuffle,
  isMaximized,
  materialPlayer,
  onTogglePlay,
  onNext,
  onPrev,
  onSeek,
  onToggleLike,
  onToggleRepeat,
  onToggleShuffle,
  onVolumeChange,
  onOpenArtist,
  onOpenFullscreen,
  onOpenAfk,
  playlistOptions = [],
  onAddToPlaylist,
  onOpenSearch,
  onOpenQueue,
  onTrackContextMenu,
  onMinimize,
  onToggleMaximize,
  onClose,
}) => {
  const [hasStartedPlaying, setHasStartedPlaying] = useState(false);
  const pendingDockDrag = useRef<AbortController | null>(null);
  const didDragDock = useRef(false);
  useEffect(() => () => pendingDockDrag.current?.abort(), []);
  const coverShapeId = useId();
  const [isVolumeHovered, setIsVolumeHovered] = useState(false);
  const [isMobileDevice, setIsMobileDevice] = useState(() => {
    if (typeof window === "undefined") return false;
    return (
      /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent) ||
      ("ontouchstart" in window && window.innerWidth <= 768) ||
      window.innerWidth <= 768
    );
  });
  const volumeBarRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleResize = () => {
      setIsMobileDevice(
        /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent) ||
        ("ontouchstart" in window && window.innerWidth <= 768) ||
        window.innerWidth <= 768
      );
    };
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  useEffect(() => {
    if (isPlaying) {
      setHasStartedPlaying(true);
    }
  }, [isPlaying]);

  const effectiveDuration = duration > 0 ? duration : (currentTrack?.durationSec || 180);

  const volumePercent = usePlaybackVolume();

  const handleVolumeMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if (!volumeBarRef.current) return;
    const updateFromClientX = (clientX: number) => {
      if (!volumeBarRef.current) return;
      const rect = volumeBarRef.current.getBoundingClientRect();
      const clickX = Math.max(0, Math.min(clientX - rect.left, rect.width));
      const pct = Math.round((clickX / rect.width) * 100);
      onVolumeChange(pct);
    };

    updateFromClientX(e.clientX);

    const handleMouseMove = (moveEvent: MouseEvent) => {
      updateFromClientX(moveEvent.clientX);
    };

    const handleMouseUp = () => {
      window.removeEventListener("mousemove", handleMouseMove);
      window.removeEventListener("mouseup", handleMouseUp);
    };

    window.addEventListener("mousemove", handleMouseMove);
    window.addEventListener("mouseup", handleMouseUp);
  };

  const handleVolumeWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    e.stopPropagation();
    const delta = e.deltaY < 0 ? 5 : -5;
    const nextVol = Math.max(0, Math.min(100, volumePercent + delta));
    onVolumeChange(nextVol);
  };

  const handleDockPointerDown = (event: React.PointerEvent<HTMLElement>) => {
    pendingDockDrag.current?.abort();
    didDragDock.current = false;
    if (!isTauri() || isMobileDevice || event.pointerType !== "mouse" || event.button !== 0 ||
        !(event.target instanceof Element) || event.target.closest(dockControls)) return;

    const { pointerId, clientX, clientY } = event;
    const controller = new AbortController();
    pendingDockDrag.current = controller;
    const options = { signal: controller.signal };
    const stop = () => controller.abort();
    window.addEventListener("pointerup", stop, options);
    window.addEventListener("pointercancel", stop, options);
    window.addEventListener("blur", stop, options);
    window.addEventListener("pointermove", move => {
      if (move.pointerId !== pointerId) return;
      if ((move.buttons & 1) === 0) { stop(); return; }
      if (Math.hypot(move.clientX - clientX, move.clientY - clientY) < 4) return;
      stop();
      didDragDock.current = true;
      void getCurrentWindow().startDragging().catch(error => console.warn("[Soundy] Window drag failed:", error));
    }, options);
  };

  const handleEmptyDockClick = (e: React.MouseEvent) => {
    // Only toggle fullscreen when clicking directly on empty dock background / drag region
    const target = e.target as HTMLElement;
    const isControl = target.closest(dockControls);
    if (!isControl && (
      e.target === e.currentTarget ||
      target.classList.contains("top-dock-player-content") ||
      target.classList.contains("top-player-dock") ||
      target.classList.contains("top-dock-zone-center-modern")
    )) {
      onOpenFullscreen();
    }
  };

  const prefs = usePlayerPreferences();
  const useMaterialPlayer = materialPlayer && !isMobileDevice && hasStartedPlaying;

  return (
    <header
      className={`top-player-dock ${hasStartedPlaying ? "is-player-active" : "is-idle"}${useMaterialPlayer ? " material-mini-player" : ""}`}
      onPointerDown={handleDockPointerDown}
      onClickCapture={event => {
        if (!didDragDock.current || event.detail === 0) return;
        didDragDock.current = false;
        event.preventDefault();
        event.stopPropagation();
      }}
      onClick={handleEmptyDockClick}
      onDoubleClick={(e) => {
        const target = e.target as HTMLElement;
        if (!target.closest(dockControls)) {
          onToggleMaximize();
        }
      }}
    >
      {/* =========================================================
          MODE 1: IDLE / TITLEBAR (Before any playback starts)
          ========================================================= */}
      {!hasStartedPlaying && (
        <div className="top-dock-idle-content" onClick={handleEmptyDockClick}>
          {/* Left: Soundy Logo + Brand */}
          <div className="top-dock-left-idle">
            <div className="top-dock-logo-badge" onClick={(e) => e.stopPropagation()}>
              <img src={getAppIconSrc(prefs.appIcon)} alt="Soundy" className="top-dock-logo-img" />
              <span className="top-dock-brand-name">Soundy</span>
            </div>
          </div>

          {/* Right: Window Controls (Desktop Only) */}
          {!isMobileDevice && (
            <div className="top-dock-right-idle" onClick={(e) => e.stopPropagation()}>
              <div className="top-dock-caption-capsule">
                <button className="top-caption-btn min" onClick={onMinimize} aria-label="Свернуть">
                  <svg width="10" height="2" viewBox="0 0 10 2">
                    <rect width="10" height="1.5" rx="0.75" fill="currentColor"/>
                  </svg>
                </button>
                <button className="top-caption-btn max" onClick={onToggleMaximize} aria-label={isMaximized ? "Восстановить" : "Развернуть"}>
                  {isMaximized ? (
                    <svg width="10" height="10" viewBox="0 0 10 10" fill="none" stroke="currentColor" strokeWidth="1.2">
                      <rect x="2.5" y="0.5" width="7" height="7" rx="1.5" />
                      <path d="M0.5 2.5V8.5C0.5 9.05 0.95 9.5 1.5 9.5H7.5" />
                    </svg>
                  ) : (
                    <svg width="10" height="10" viewBox="0 0 10 10" fill="none" stroke="currentColor" strokeWidth="1.2">
                      <rect x="0.5" y="0.5" width="9" height="9" rx="1.5"/>
                    </svg>
                  )}
                </button>
                <button className="top-caption-btn close" onClick={onClose} aria-label="Закрыть">
                  <svg width="10" height="10" viewBox="0 0 10 10" stroke="currentColor" strokeWidth="1.3">
                    <line x1="1" y1="1" x2="9" y2="9"/>
                    <line x1="9" y1="1" x2="1" y2="9"/>
                  </svg>
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* =========================================================
          MODE 2: SLEEK 1-ROW PLAYER DOCK (Matching Image 2 Reference)
          ========================================================= */}
      {hasStartedPlaying && (
        <div className="top-dock-player-content animate-slide-in" onClick={handleEmptyDockClick}>
          
          {/* ZONE 1: LEFT TRACK INFO */}
          <div 
            className="top-dock-zone-left"
            onClick={(e) => e.stopPropagation()}
            onContextMenu={(e) => currentTrack && onTrackContextMenu?.(e, currentTrack)}
          >
            {/* Album Cover Thumbnail with Smooth Rounded Corners and Screen 2 Circular Loader (NO service icon on cover) */}
            <button
              type="button"
              className="top-player-cover-box"
              data-spinning={useMaterialPlayer && isPlaying || undefined}
              onClick={onOpenFullscreen}
              aria-label="Развернуть плеер"
              style={useMaterialPlayer ? { "--soundy-cover-clip": `url("#${coverShapeId}")` } as React.CSSProperties : undefined}
            >
              <CoverImage
                src={currentTrack.cover}
                alt=""
                className="top-player-cover-img"
                spinnerSize="sm"
              />
              {useMaterialPlayer && (
                <svg className="material-player-cover-shape" width="0" height="0" aria-hidden="true">
                  <defs>
                    <clipPath id={coverShapeId} clipPathUnits="objectBoundingBox">
                      <path d={materialCoverOutline} />
                    </clipPath>
                  </defs>
                </svg>
              )}
            </button>

            {/* Track Title & Artist with Avatar */}
            <div className="top-player-meta">
              <button
                type="button"
                className="top-player-title"
                title={currentTrack?.title || "Soundy"}
                onClick={onOpenFullscreen}
              >
                {currentTrack?.title || "Soundy"}
              </button>
              
              <div className="top-player-artist-row" onClick={(e) => e.stopPropagation()}>
                <div className="top-player-artist-avatar">
                  <img 
                    src={currentTrack?.cover || "/assets/placeholder.png"} 
                    alt="" 
                    onError={(e) => { (e.target as HTMLElement).style.display = "none"; }} 
                  />
                </div>
                <span 
                  className="top-player-artist" 
                  title={currentTrack?.artist || "Музыка"}
                >
                  {currentTrack?.artist ? <TrackArtistLinks track={currentTrack} onOpenArtist={onOpenArtist} /> : "Музыка"}
                </span>
              </div>
            </div>

            {/* Action Buttons: Plus & Like Heart */}
            <div className="top-player-quick-actions" onClick={(e) => e.stopPropagation()}>
              <PlaylistMenu
                track={currentTrack}
                buttonClassName="top-player-quick-btn plus-btn"
                options={playlistOptions}
                onSelect={onAddToPlaylist}
                iconSize={13}
              />

              <button 
                className={`top-player-quick-btn like-btn ${isLiked ? "active" : ""}`}
                onClick={onToggleLike}
                title={isLiked ? "В любимых ❤️" : "Добавить в избранное"}
              >
                <AppleHeartIcon active={isLiked} size={15} />
              </button>
            </div>
          </div>

          {/* ZONE 2: CENTER TRANSPORT CONTROLS (ONE SINGLE HORIZONTAL ROW!) */}
          <div className="top-dock-zone-center-modern" onClick={(e) => e.stopPropagation()}>
            
            {/* 1. Repeat */}
            <button 
              className={`top-modern-btn repeat ${isRepeat ? "active" : ""}`} 
              onClick={(e) => { e.stopPropagation(); onToggleRepeat(); }}
              title={isRepeat ? "Повтор включен" : "Повтор выключен"}
            >
              <ModernRepeatIcon active={isRepeat} size={17} />
            </button>

            {/* 2. Previous */}
            <button 
              className="top-modern-btn prev" 
              onClick={(e) => { e.stopPropagation(); onPrev(); }}
              title="Предыдущий трек (Ctrl+←)"
            >
              <ModernPrevIcon size={17} />
            </button>

            {/* 3. Play / Pause with Smooth Morphing Transition */}
            <button 
              className="top-modern-btn play-pause-btn" 
              onClick={(e) => { e.stopPropagation(); onTogglePlay(); }}
              title={isPlaying ? "Пауза (Пробел)" : "Воспроизведение (Пробел)"}
            >
              <AnimatedPlayPause isPlaying={isPlaying} size={20} />
            </button>

            {/* 4. Next */}
            <button 
              className="top-modern-btn next" 
              onClick={(e) => { e.stopPropagation(); onNext(); }}
              title="Следующий трек (Ctrl+→)"
            >
              <ModernNextIcon size={17} />
            </button>

            {/* 5. Shuffle */}
            <button 
              className={`top-modern-btn shuffle ${isShuffle ? "active" : ""}`} 
              onClick={(e) => { e.stopPropagation(); onToggleShuffle(); }}
              title={isShuffle ? "Случайный порядок включен" : "Случайный порядок выключен"}
            >
              <ModernShuffleIcon active={isShuffle} size={17} />
            </button>

          </div>

          {/* ZONE 3: RIGHT UTILITIES & WINDOW BUTTONS CAPSULE */}
          <div className="top-dock-zone-right-modern" onClick={(e) => e.stopPropagation()}>
            <div className="top-modern-tools-capsule">
              
              {/* Volume Button & Sleek Modern Slider */}
              {useMaterialPlayer ? <div className="material-player-volume">
                <input type="range" min={0} max={100} value={volumePercent}
                  aria-label="Громкость" style={{ "--player-progress": `${volumePercent}%` } as React.CSSProperties}
                  onChange={event => onVolumeChange(Number(event.currentTarget.value))} />
              </div> : <div 
                className="top-modern-volume-wrap"
                onMouseEnter={() => setIsVolumeHovered(true)}
                onMouseLeave={() => setIsVolumeHovered(false)}
                onWheel={handleVolumeWheel}
              >
                <button 
                  className="top-modern-icon-btn volume-btn"
                  onClick={() => onVolumeChange(volumePercent > 0 ? 0 : 80)}
                  title={volumePercent === 0 ? "Включить звук" : "Выключить звук"}
                >
                  <AppleVolumeIcon volume={volumePercent} size={17} />
                </button>

                <div className={`top-modern-volume-slider ${isVolumeHovered ? "open" : ""}`}>
                  <div 
                    ref={volumeBarRef}
                    className="top-modern-volume-track"
                    onMouseDown={handleVolumeMouseDown}
                    title={`Громкость: ${volumePercent}%`}
                  >
                    <div 
                      className="top-modern-volume-fill" 
                      style={{ width: `${volumePercent}%` }} 
                    />
                  </div>
                </div>
              </div>}

              {/* Search Shortcut */}
              <button 
                className="top-modern-icon-btn" 
                onClick={onOpenSearch}
                title="Поиск музыки (Ctrl+K)"
              >
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="10.5" cy="10.5" r="7" />
                  <line x1="15.5" y1="15.5" x2="21" y2="21" strokeWidth="2.5" />
                </svg>
              </button>

              {/* Fullscreen / Lyrics */}
              <button 
                className="top-modern-icon-btn" 
                onClick={onOpenFullscreen}
                title="Текст песни и холст"
              >
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="3" y="3" width="18" height="18" rx="4" />
                  <line x1="9" y1="3" x2="9" y2="21" />
                </svg>
              </button>

              {/* AFK Mode */}
              <button
                type="button"
                className="top-modern-icon-btn"
                onClick={onOpenAfk}
                aria-label="АФК режим"
                title="АФК режим"
              >
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
                </svg>
              </button>

              {useMaterialPlayer && <button type="button" className="top-modern-icon-btn"
                onClick={onOpenQueue} aria-label="Очередь воспроизведения" title="Очередь воспроизведения">
                <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                  <path d="M4 6h16M4 12h12M4 18h7m4-3 5 3-5 3z" />
                </svg>
              </button>}

              {!isMobileDevice && <div className="top-modern-inner-divider" />}

              {/* Window Controls (Desktop Only) */}
              {!isMobileDevice && (
                <div className="top-modern-caption-group">
                  <button className="top-caption-btn min" onClick={onMinimize} aria-label="Свернуть">
                    <svg width="10" height="2" viewBox="0 0 10 2">
                      <rect width="10" height="1.5" rx="0.75" fill="currentColor"/>
                    </svg>
                  </button>
                  <button className="top-caption-btn max" onClick={onToggleMaximize} aria-label={isMaximized ? "Восстановить" : "Развернуть"}>
                    {isMaximized ? (
                      <svg width="9" height="9" viewBox="0 0 10 10" fill="none" stroke="currentColor" strokeWidth="1.2">
                        <rect x="2.5" y="0.5" width="7" height="7" rx="1.5" />
                        <path d="M0.5 2.5V8.5C0.5 9.05 0.95 9.5 1.5 9.5H7.5" />
                      </svg>
                    ) : (
                      <svg width="9" height="9" viewBox="0 0 10 10" fill="none" stroke="currentColor" strokeWidth="1.2">
                        <rect x="0.5" y="0.5" width="9" height="9" rx="1.5"/>
                      </svg>
                    )}
                  </button>
                  <button className="top-caption-btn close" onClick={onClose} aria-label="Закрыть">
                    <svg width="9" height="9" viewBox="0 0 10 10" stroke="currentColor" strokeWidth="1.3">
                      <line x1="1" y1="1" x2="9" y2="9"/>
                      <line x1="9" y1="1" x2="1" y2="9"/>
                    </svg>
                  </button>
                </div>
              )}

            </div>
          </div>

          {/* =========================================================
              CLEAN FLAT BOTTOM PROGRESS SCRUBBER (No neon, no ball)
              ========================================================= */}
          <DockProgress effectiveDuration={effectiveDuration} progressEnabled={progressEnabled && !isMobileDevice}
            onSeek={onSeek} material={useMaterialPlayer} animated={animated} />

        </div>
      )}
    </header>
  );
};

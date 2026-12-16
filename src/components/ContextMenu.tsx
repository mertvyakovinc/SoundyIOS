import { TrackArtistLinks } from "./TrackArtistLinks";
import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { CoverImage } from "./CoverImage";
import { useCoverAccent } from "../services/useCoverAccent";
import { getServiceMeta } from "./SourceBadge";
import type { TrackItem } from "../services/audioPlayer";
import { isTrackAi, toggleTrackAiMark, useAiTrackMarks } from "../services/aiTrackMarks";
import { trackMenuActions, usePlayerPreferences, type MenuAction } from "../services/playerPreferences";
import {
  ContextMenuPlayNextIcon,
  ContextMenuQueueIcon,
  ContextMenuWaveIcon,
  ContextMenuPinIcon,
  ContextMenuShareIcon,
  ContextMenuDownloadIcon,
  ContextMenuArtistIcon,
  AppleHeartIcon,
  AppleDislikeIcon,
  ServiceYandexWhiteIcon,
  ServiceSoundCloudWhiteIcon,
  ServiceVkWhiteIcon,
  ServiceYoutubeWhiteIcon,
  ServiceSpotifyWhiteIcon,
  ServiceAppleMusicWhiteIcon,
  ServiceZvukIcon,
  ServiceTidalIcon
} from "./AppleMusicIcons";

export interface ContextMenuTrack {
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

interface ContextMenuProps {
  isOpen: boolean;
  x: number;
  y: number;
  track: ContextMenuTrack | null;
  playlist?: {
    title: string;
    cover: string;
    trackCount: number;
    actions: Array<{ id: string; label: string; icon: React.ReactNode; run: () => void; className?: string }>;
  };
  artistAvatar?: string;
  onClose: () => void;
  onPlayNext?: (track: ContextMenuTrack) => void;
  onAddToQueue?: (track: ContextMenuTrack) => void;
  onStartWave?: (track: ContextMenuTrack) => void;
  onToggleLike?: (track: ContextMenuTrack) => void;
  onPinToProfile?: (track: ContextMenuTrack) => void;
  onOpenArtist?: (artist: string, source?: string, track?: TrackItem) => void;
  onDislike?: (track: ContextMenuTrack) => void;
  onShare?: (track: ContextMenuTrack) => void;
  onDownload?: (track: ContextMenuTrack) => void;
  onShowProperties?: (track: ContextMenuTrack) => void;
  onChangeCover?: (track: ContextMenuTrack) => void;
  onResetCover?: (track: ContextMenuTrack) => void;
  hasCustomCover?: boolean;
}

function TrackServiceBadge({ track }: { track: ContextMenuTrack }) {
  const s = (track.source || "").toLowerCase().trim();
  const id = String(track.id || "").toLowerCase();

  let source = s;
  if (!source || source === "unknown") {
    if (id.startsWith("ym:") || id.includes("yandex")) source = "ym";
    else if (id.startsWith("sc:") || id.includes("soundcloud")) source = "sc";
    else if (id.startsWith("ytm:") || id.startsWith("yt:") || id.includes("youtube")) source = "ytm";
    else if (id.startsWith("vk:") || id.includes("vk")) source = "vk";
    else if (id.startsWith("sp:") || id.includes("spotify")) source = "sp";
    else if (id.startsWith("am:") || id.includes("apple")) source = "am";
    else if (id.startsWith("zvuk:") || id.includes("zvuk")) source = "zvuk";
    else if (id.startsWith("td:") || id.includes("tidal")) source = "td";
    else source = "ym";
  }

  const meta = getServiceMeta(source);

  const renderIcon = () => {
    switch (source) {
      case "ym":
        return <ServiceYandexWhiteIcon size={22} />;
      case "sc":
        return <ServiceSoundCloudWhiteIcon size={24} />;
      case "vk":
        return <ServiceVkWhiteIcon size={20} />;
      case "yt":
      case "ytm":
        return <ServiceYoutubeWhiteIcon size={20} />;
      case "sp":
        return <ServiceSpotifyWhiteIcon size={20} />;
      case "am":
        return <ServiceAppleMusicWhiteIcon size={20} />;
      case "zvuk":
        return <ServiceZvukIcon size={20} />;
      case "td":
        return <ServiceTidalIcon size={20} />;
      default:
        return (
          <img
            src={meta.icon}
            alt={meta.name}
            className="ctx-service-img"
            onError={(e) => {
              (e.currentTarget as HTMLElement).style.display = "none";
            }}
          />
        );
    }
  };

  return (
    <div className="ctx-service-badge" title={`Источник: ${meta.name}`}>
      {renderIcon()}
    </div>
  );
}

export const ContextMenu: React.FC<ContextMenuProps> = ({
  isOpen,
  x,
  y,
  track,
  playlist,
  artistAvatar,
  onClose,
  onPlayNext,
  onAddToQueue,
  onStartWave,
  onToggleLike,
  onPinToProfile,
  onOpenArtist,
  onDislike,
  onShare,
  onDownload,
  onShowProperties,
  onChangeCover,
  onResetCover,
  hasCustomCover,
}) => {
  const { menuOrder, hiddenMenuActions, theme } = usePlayerPreferences();
  const cover = playlist?.cover ?? track?.cover;
  const coverAccent = useCoverAccent(isOpen && theme === "dynamic" ? cover : undefined);
  const menuRef = useRef<HTMLDivElement>(null);
  const [coords, setCoords] = useState({ top: 8, left: 8 });
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  useLayoutEffect(() => {
    const menu = menuRef.current;
    if (!menu || !isOpen) return;

    const placeMenu = () => {
      const zoom = menu.getBoundingClientRect().width / menu.offsetWidth;
      if (!zoom) return;
      menu.style.maxHeight = `${(window.innerHeight - 16) / zoom}px`;
      menu.style.maxWidth = `${(window.innerWidth - 16) / zoom}px`;
      const { width, height } = menu.getBoundingClientRect();
      const left = Math.max(8, Math.min(Number.isFinite(x) ? x : 8, window.innerWidth - width - 8)) / zoom;
      const top = Math.max(8, Math.min(Number.isFinite(y) ? y : 8, window.innerHeight - height - 8)) / zoom;
      setCoords(current => current.left === left && current.top === top ? current : { left, top });
    };

    placeMenu();
    const observer = new ResizeObserver(placeMenu);
    observer.observe(menu);
    window.addEventListener("resize", placeMenu);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", placeMenu);
    };
  }, [isOpen, x, y, track, playlist?.title, playlist?.trackCount]);

  useEffect(() => { setToastMessage(null); }, [isOpen, track]);

  const closeMenu = useRef(onClose);
  closeMenu.current = onClose;
  useEffect(() => {
    if (!toastMessage || !isOpen) return;
    const timer = window.setTimeout(() => closeMenu.current(), 700);
    return () => window.clearTimeout(timer);
  }, [toastMessage, isOpen, track]);

  // Click outside & Escape listener
  useEffect(() => {
    if (!isOpen) return;

    const handleClickOutside = (e: PointerEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        onClose();
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };

    window.addEventListener("pointerdown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown, true);
    return () => {
      window.removeEventListener("pointerdown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown, true);
    };
  }, [isOpen, onClose]);

  if (!track && !playlist) return null;

  const renderMenu = (label: string, title: string, subtitle: React.ReactNode, items: React.ReactNode, badge?: React.ReactNode) => (
    <div ref={menuRef} className="soundy-context-menu soundy-popup-surface" role="group"
      aria-label={label}
      data-closed={!isOpen || undefined} inert={!isOpen}
      style={{ top: coords.top, left: coords.left, "--ctx-accent": coverAccent } as React.CSSProperties}
      onClick={event => event.stopPropagation()} onContextMenu={event => event.preventDefault()}>
      <div className="ctx-banner-header">
        <CoverImage src={cover} alt="" className="ctx-banner-img" />
        <div className="ctx-banner-meta">
          <span className="ctx-banner-title" title={title}>{title}</span>
          <span className="ctx-banner-artist">{subtitle}</span>
        </div>
        {badge}
      </div>
      {toastMessage && <div className="ctx-toast-notice" role="status"><span>{toastMessage}</span></div>}
      <div className="ctx-actions-panel">{items}</div>
    </div>
  );

  if (playlist) return renderMenu("Действия с плейлистом", playlist.title, `Треков: ${playlist.trackCount}`,
    playlist.actions.map(action => (
      <button key={action.id} type="button" className={`ctx-item ${action.className ?? ""}`}
        onClick={() => { onClose(); action.run(); }}>
        <span className="ctx-item-icon">{action.icon}</span>
        <span className="ctx-item-label">{action.label}</span>
      </button>
    )));
  if (!track) return null;

  const command = (run: ((item: ContextMenuTrack) => void) | undefined, message?: string) => run && (() => {
    run(track);
    if (message) setToastMessage(message);
    else onClose();
  });

  const actions: Record<MenuAction, { run?: () => void; icon: React.ReactNode; label?: string; className?: string }> = {
    queue: {
      run: command(onAddToQueue, "Добавлено в очередь"),
      icon: <ContextMenuQueueIcon size={17} />,
      label: "В очередь",
    },
    share: {
      run: command(onShare, "Ссылка скопирована"),
      icon: <ContextMenuShareIcon size={17} />,
      label: "Поделиться",
    },
    next: {
      run: command(onPlayNext, "Будет сыгран следующим"),
      icon: <ContextMenuPlayNextIcon size={17} />,
      label: "Следующим",
    },
    wave: {
      run: command(onStartWave),
      icon: <ContextMenuWaveIcon size={17} />,
      label: "Волна по треку",
    },
    favorite: {
      run: command(onToggleLike, track.liked ? "Удалено из любимых" : "Добавлено в избранное"),
      label: track.liked ? "Удалить из любимых" : "В избранное",
      icon: <AppleHeartIcon size={17} liked={track.liked} />,
    },
    artist: {
      run: onOpenArtist && (() => { onOpenArtist(track.artists?.[0] || track.artist, track.source, track); onClose(); }),
      icon: (
        <span className="ctx-artist-icon-wrap">
          {artistAvatar ? (
            <img
              src={artistAvatar}
              alt=""
              className="ctx-artist-avatar-thumb"
              onError={(e) => {
                e.currentTarget.style.display = "none";
                const parent = e.currentTarget.parentElement;
                const fallback = parent?.querySelector(".ctx-artist-avatar-fallback") as HTMLElement;
                if (fallback) fallback.style.display = "flex";
              }}
            />
          ) : null}
          <span
            className="ctx-artist-avatar-fallback"
            style={{ display: artistAvatar ? "none" : "flex" }}
          >
            <ContextMenuArtistIcon size={12} />
          </span>
        </span>
      ),
      label: "К исполнителю",
    },
    pin: {
      run: command(onPinToProfile, "Закреплено в профиле"),
      icon: <ContextMenuPinIcon size={17} />,
      label: "Закрепить в профиле",
      className: "highlight",
    },
    download: {
      run: command(onDownload, "Загрузка трека начата…"),
      icon: <ContextMenuDownloadIcon size={17} />,
      label: "Скачать",
    },
    dislike: {
      run: command(onDislike, "Не рекомендовать этот трек"),
      icon: <AppleDislikeIcon size={17} />,
      label: "Не интересно",
      className: "muted",
    },
    properties: {
      run: command(onShowProperties),
      icon: <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true">
        <circle cx="12" cy="12" r="9" />
        <path d="M12 11v5m0-8h.01" />
      </svg>,
    },
  };

  return renderMenu("Действия с треком", track.title,
    <span title={track.artist}><TrackArtistLinks track={track} onOpenArtist={(artist, source, originTrack) => {
      onClose();
      onOpenArtist?.(artist, source, originTrack);
    }} /></span>,
    <>
        {menuOrder.filter(id => !hiddenMenuActions.includes(id)).map(id => {
          const action = actions[id];
          if (!action || !action.run) return null;
          return (
            <button
              key={id}
              type="button"
              className={`ctx-item ${action.className ?? ""}`}
              onClick={action.run}
            >
              <span className="ctx-item-icon">{action.icon}</span>
              <span className="ctx-item-label">{action.label ?? trackMenuActions[id]}</span>
            </button>
          );
        })}
        {onChangeCover && (
          <button
            type="button"
            className="ctx-item"
            onClick={() => {
              onChangeCover(track);
              onClose();
            }}
          >
            <span className="ctx-item-icon">
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <rect x="3" y="3" width="18" height="18" rx="3" />
                <circle cx="8.5" cy="8.5" r="1.5" />
                <path d="M21 15l-5-5L5 21" />
              </svg>
            </span>
            <span className="ctx-item-label">{hasCustomCover ? "Сменить свою обложку" : "Заменить обложку"}</span>
          </button>
        )}
        {hasCustomCover && onResetCover && (
          <button
            type="button"
            className="ctx-item muted"
            onClick={() => {
              onResetCover(track);
              onClose();
            }}
          >
            <span className="ctx-item-icon">
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
                <path d="M3 3v5h5" />
              </svg>
            </span>
            <span className="ctx-item-label">Сбросить обложку</span>
          </button>
        )}
        <AiMarkContextItem track={track} onDone={setToastMessage} />
    </>,
    <TrackServiceBadge track={track} />);
};

function AiMarkContextItem({ track, onDone }: { track: ContextMenuTrack; onDone: (msg: string) => void }) {
  const aiMarks = useAiTrackMarks();
  const isAi = isTrackAi(track, aiMarks);
  return (
    <button
      type="button"
      className="ctx-item"
      onClick={() => {
        const next = toggleTrackAiMark(track);
        onDone(next ? "Помечено: сделано нейросетью" : "Метка ИИ снята");
      }}
    >
      <span className="ctx-item-icon">
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 3l1.9 4.6L18.5 9.5l-4.6 1.9L12 16l-1.9-4.6L5.5 9.5l4.6-1.9L12 3z" />
          <path d="M19 16l.9 2.1 2.1.9-2.1.9L19 22l-.9-2.1-2.1-.9 2.1-.9L19 16z" />
        </svg>
      </span>
      <span className="ctx-item-label">{isAi ? "Снять метку «нейросеть»" : "Пометить: трек нейросети"}</span>
    </button>
  );
}

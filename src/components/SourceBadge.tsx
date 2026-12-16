import React from "react";

export const DEFAULT_COVER_PLACEHOLDER = 
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 500 500' width='100%25' height='100%25'%3E%3Cdefs%3E%3ClinearGradient id='bg' x1='0%25' y1='0%25' x2='100%25' y2='100%25'%3E%3Cstop offset='0%25' stop-color='%231f2029'/%3E%3Cstop offset='50%25' stop-color='%2314151c'/%3E%3Cstop offset='100%25' stop-color='%230a0a0d'/%3E%3C/linearGradient%3E%3C/defs%3E%3Crect width='500' height='500' rx='28' fill='url(%23bg)'/%3E%3Ccircle cx='250' cy='250' r='100' fill='none' stroke='rgba(255,255,255,0.06)' stroke-width='4'/%3E%3Ccircle cx='250' cy='250' r='50' fill='none' stroke='rgba(255,255,255,0.04)' stroke-width='3'/%3E%3Cpath d='M235 190v95a28 28 0 1 1-22-27.3V200h54v55a28 28 0 1 1-22-27.3V190h-10z' fill='rgba(255,255,255,0.22)'/%3E%3C/svg%3E";

export function handleCoverError(e: React.SyntheticEvent<HTMLImageElement, Event>) {
  const img = e.currentTarget;
  if (img.src !== DEFAULT_COVER_PLACEHOLDER) {
    img.src = DEFAULT_COVER_PLACEHOLDER;
  }
}

export interface ServiceMeta {
  id: string;
  name: string;
  icon: string;
  mark?: string;
  color: string;
  badgeBg: string;
}

export function getServiceMeta(source?: string): ServiceMeta {
  const s = (source || "").toLowerCase().trim();

  if (s === "sp" || s.includes("spotify")) {
    return {
      id: "sp",
      name: "Spotify",
      icon: "/assets/ServiceLogos/spotify.svg",
      color: "#1ED760",
      badgeBg: "#121212",
    };
  }
  if (s === "sc" || s.includes("soundcloud")) {
    return {
      id: "sc",
      name: "SoundCloud",
      icon: "/assets/ServiceLogos/soundcloud.svg",
      color: "#FF5500",
      badgeBg: "#ff5500",
    };
  }
  if (s === "ym" || s.includes("yandex")) {
    return {
      id: "ym",
      name: "Яндекс Музыка",
      icon: "/assets/ServiceLogos/yandexmusic.svg",
      color: "#FFBC0D",
      badgeBg: "rgba(18, 18, 20, 0.95)",
    };
  }
  if (s === "yt" || s === "ytm" || s.includes("youtube")) {
    return {
      id: "ytm",
      name: "YouTube Music",
      icon: "/assets/ServiceLogos/youtubemusic.svg",
      mark: "/assets/ServiceLogos/youtubemusic-mark.svg",
      color: "#FF0000",
      badgeBg: "#212121",
    };
  }
  if (s === "vk") {
    return {
      id: "vk",
      name: "VK Музыка",
      icon: "/assets/ServiceLogos/vk.svg",
      color: "#4AA8FF",
      badgeBg: "#0077ff",
    };
  }
  if (s === "am" || s.includes("apple")) {
    return {
      id: "am",
      name: "Apple Music",
      icon: "/assets/ServiceLogos/applemusic.svg",
      color: "#FA2D48",
      badgeBg: "#fa2d48",
    };
  }
  if (s.includes("zvuk")) {
    return {
      id: "zvuk",
      name: "Звук",
      icon: "/assets/ServiceLogos/zvuk.svg",
      color: "#43FF50",
      badgeBg: "#101010",
    };
  }
  if (s === "td" || s.includes("tidal")) {
    return {
      id: "td",
      name: "TIDAL",
      icon: "/assets/ServiceLogos/tidal.svg",
      color: "#00FFFF",
      badgeBg: "#000000",
    };
  }

  return {
    id: "soundy",
    name: "Soundy",
    icon: "/assets/cloudifylogo.svg",
    color: "#ffffff",
    badgeBg: "rgba(18, 18, 22, 0.95)",
  };
}

export function CardServiceFooter({ source, className = "" }: { source?: string; className?: string }) {
  const meta = getServiceMeta(source);
  return (
    <div className={`card-service-footer ${className}`} title={`Источник: ${meta.name}`}>
      <img src={meta.icon} alt={meta.name} className="card-service-icon" />
      <span className="card-service-name">{meta.name}</span>
    </div>
  );
}

interface SourceBadgeProps {
  source?: string;
  size?: number;
  className?: string;
  inline?: boolean;
}

export function SourceBadge({ source, size = 18, className = "", inline = false }: SourceBadgeProps) {
  if (!source) return null;
  const meta = getServiceMeta(source);
  const s = source.toLowerCase().trim();
  const iconScale = s === "sc" ? 0.82 : (s === "dz" || s === "td" ? 0.78 : 0.72);

  return (
    <div
      className={`source-badge-corner ${className}`}
      style={{
        position: inline ? "static" : "absolute",
        right: inline ? undefined : "6px",
        bottom: inline ? undefined : "6px",
        width: `${size}px`,
        height: `${size}px`,
        borderRadius: "50%",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: meta.badgeBg,
        boxShadow: "0 2px 8px rgba(0,0,0,0.55)",
        border: "1px solid rgba(255,255,255,0.14)",
        overflow: "hidden",
        pointerEvents: "none",
        zIndex: 5,
        backdropFilter: "blur(6px)"
      }}
      title={`Источник: ${meta.name}`}
    >
      <img
        src={meta.icon}
        alt={meta.name}
        style={{
          width: `${size * iconScale}px`,
          height: `${size * iconScale}px`,
          objectFit: "contain",
          display: "block"
        }}
      />
    </div>
  );
}

export default SourceBadge;


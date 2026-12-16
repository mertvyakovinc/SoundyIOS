import React, { useEffect, useState } from "react";
import { isTauri } from "@tauri-apps/api/core";
import { openUrl } from "@tauri-apps/plugin-opener";
import { audioPlayer, type TrackItem } from "../services/audioPlayer";
import { musicApi } from "../services/musicApi";
import { useCoverAccent } from "../services/useCoverAccent";
import { buildDeepLinkUrl, type ShareTrackPayload } from "../services/shareLink";
import { CoverImage } from "./CoverImage";
import { LiquidBackground } from "./LiquidBackground";
import { ApplePlayIcon } from "./AppleMusicIcons";
import "./ShareTrackView.css";

export function ShareTrackView({
  payload: initialPayload,
  onOpenApp,
}: {
  payload: ShareTrackPayload;
  onOpenApp: (track: TrackItem) => void;
}) {
  const [payload, setPayload] = useState<ShareTrackPayload>(initialPayload);
  const accent = useCoverAccent(payload.cover);
  const [downloading, setDownloading] = useState(false);
  const [status, setStatus] = useState("");

  useEffect(() => {
    setPayload(initialPayload);
    if (!initialPayload.needsResolve || !initialPayload.id) return;
    let active = true;
    void musicApi.getYandexTrack(initialPayload.id).then((resolved) => {
      if (!active || !resolved) return;
      setPayload((prev) => ({
        ...prev,
        id: resolved.id || prev.id,
        source: resolved.source || "ym",
        title: resolved.title,
        artist: resolved.artist,
        album: resolved.album,
        cover: resolved.cover,
        duration: resolved.duration,
        needsResolve: false,
      }));
    });
    return () => { active = false; };
  }, [initialPayload]);

  const trackItem: TrackItem = {
    id: payload.id || `share_${payload.artist}_${payload.title}`,
    title: payload.title,
    artist: payload.artist,
    album: payload.album,
    cover: payload.cover || "/assets/placeholder.png",
    duration: payload.duration || "0:00",
    source: payload.source || "ym",
  };

  const openDesktopDeepLink = () => {
    if (isTauri()) return;
    try {
      window.location.href = buildDeepLinkUrl(payload);
      setStatus("Открываем Soundy…");
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    if (!isTauri()) {
      const timer = window.setTimeout(() => openDesktopDeepLink(), 160);
      return () => window.clearTimeout(timer);
    }
  }, []);

  const handleListen = () => {
    if (isTauri()) {
      onOpenApp(trackItem);
      return;
    }
    openDesktopDeepLink();
  };

  const handleDownload = async () => {
    if (downloading) return;
    setDownloading(true);
    setStatus("");
    try {
      const url = await audioPlayer.resolvePlayableStream(trackItem);
      if (!url) {
        setStatus("Аудио для скачивания недоступно");
        return;
      }
      const downloadUrl = url.startsWith("https://soundy.space/api/stream/") ? `${url}&download=1` : url;
      if (isTauri() && /^https?:\/\//.test(downloadUrl)) {
        await openUrl(downloadUrl);
      } else {
        window.open(downloadUrl, "_blank", "noopener");
      }
    } catch {
      setStatus("Не удалось получить ссылку на скачивание");
    } finally {
      setDownloading(false);
    }
  };

  const sharerInitial = (payload.by || "S").trim().charAt(0).toUpperCase();

  return (
    <div
      className="soundy-share-page"
      style={accent ? ({ "--share-accent": accent } as React.CSSProperties) : undefined}
    >
      <div className="soundy-share-bg" aria-hidden="true">
        <LiquidBackground coverUrl={payload.cover} animated speed={1.15} />
        <div className="soundy-share-aurora" />
        <div className="soundy-share-vignette" />
      </div>

      <header className="soundy-share-header">
        <button type="button" className="soundy-share-brand" onClick={() => onOpenApp(trackItem)}>
          <img src={`${import.meta.env.BASE_URL}assets/nav_logo_hires.png`} alt="" />
          <span>Soundy</span>
        </button>

        <button
          type="button"
          className="soundy-share-open-app"
          onClick={() => {
            openDesktopDeepLink();
            onOpenApp(trackItem);
          }}
        >
          Открыть в Soundy
        </button>
      </header>

      <main className="soundy-share-stage">
        <section className="soundy-share-card" aria-label={`${payload.title} — ${payload.artist}`}>
          <div className="soundy-share-cover-wrap">
            <CoverImage
              src={payload.cover || "/assets/placeholder.png"}
              alt={payload.title}
              className="soundy-share-cover-img"
              spinnerSize="lg"
            />
          </div>

          <div className="soundy-share-meta">
            <h1 className="soundy-share-title">{payload.title}</h1>
            <p className="soundy-share-artist">{payload.artist}</p>

            <div className="soundy-share-sharer">
              {payload.byAvatar ? (
                <img src={payload.byAvatar} alt="" className="soundy-share-sharer-avatar" />
              ) : (
                <span className="soundy-share-sharer-dot" aria-hidden="true">{sharerInitial}</span>
              )}
              <span>
                {payload.by ? `${payload.by} поделился треком` : "Трек из Soundy"}
              </span>
            </div>

            <div className="soundy-share-actions">
              <button type="button" className="soundy-share-btn-primary" onClick={handleListen}>
                <ApplePlayIcon size={16} />
                <span>Слушать</span>
              </button>

              <button
                type="button"
                className="soundy-share-btn-secondary"
                disabled={downloading}
                onClick={() => void handleDownload()}
              >
                {downloading ? "Загрузка…" : "Скачать"}
              </button>
            </div>

            {status && <p className="soundy-share-status" role="status">{status}</p>}
          </div>
        </section>
      </main>
    </div>
  );
}

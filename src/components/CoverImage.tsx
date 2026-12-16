import React, { useState, useEffect, useRef } from "react";
import { LoadingIndicator } from "./LoadingIndicator";
import { getPlayerPreferences, usePlayerPreferences } from "../services/playerPreferences";

export interface CoverImageProps extends React.ImgHTMLAttributes<HTMLImageElement> {
  src?: string;
  fallback?: string;
  className?: string;
  alt?: string;
  spinnerSize?: "sm" | "md" | "lg";
  onArtworkSettled?: () => void;
}

// Global in-memory cache of verified loaded cover URLs for instantaneous rendering
const memoryCoverCache = new Set<string>();
const queuedCoverUrls = new Set<string>();
const preloadQueue: string[] = [];
let activePreloads = 0;
let preloadDrainScheduled = false;

function drainPreloadQueue() {
  preloadDrainScheduled = false;

  while (activePreloads < 3 && preloadQueue.length > 0) {
    const url = preloadQueue.shift();
    if (!url) continue;

    activePreloads += 1;
    const img = new Image();
    img.decoding = "async";
    img.setAttribute("fetchpriority", "low");
    const finish = () => {
      if (img.naturalWidth > 0) memoryCoverCache.add(url);
      queuedCoverUrls.delete(url);
      activePreloads = Math.max(0, activePreloads - 1);
      schedulePreloadDrain();
    };
    img.onload = finish;
    img.onerror = finish;
    img.src = url;
  }
}

function schedulePreloadDrain() {
  if (preloadDrainScheduled || activePreloads >= 3 || preloadQueue.length === 0) return;
  preloadDrainScheduled = true;

  const idleWindow = window as Window & {
    requestIdleCallback?: (callback: () => void, options?: { timeout: number }) => number;
  };
  if (idleWindow.requestIdleCallback) {
    idleWindow.requestIdleCallback(drainPreloadQueue, { timeout: 1200 });
  } else {
    window.setTimeout(drainPreloadQueue, 180);
  }
}

/**
 * Normalizes and optimizes cover URL for maximum resolution / speed balance.
 * Replaces heavy 1000x1000 covers with retina-sharp 400x400 versions (5-10x faster download).
 */
export function normalizeCoverUrl(url?: string): string {
  if (!url) return "";
  
  let target = url.trim();
  if (!target || target === "/assets/placeholder.png" || target.includes("placeholder") || target.includes("d41d8cd98f00b204e9800998ecf8427e") || target.includes("9e5c981d0c1344d8fb8f8260d88c2c06")) return "";

  if (target.includes("soundy.space/api/img?url=")) {
    try {
      const match = target.match(/url=([^&]+)/);
      if (match && match[1]) {
        target = decodeURIComponent(match[1]);
      }
    } catch {}
  }

  if (target.startsWith("//")) {
    target = "https:" + target;
  }

  target = target.replace(
    /^(?:https?:\/\/)?music-avatars\.music\.yandex\.net(?=\/get-music-content\/)/i,
    "https://avatars.yandex.net",
  );

  if (/^avatars\.(?:mds\.)?yandex\.net\//i.test(target)) target = "https://" + target;
  // Optimize Yandex Music cover resolution: 1000x1000 or %% -> 400x400
  if (/^https?:\/\/avatars\.(?:mds\.)?yandex\.net\//i.test(target)) {
    target = target.replace(/^http:/i, "https:").replace(/1000x1000|%%|%25%25/i, "400x400");
  }

  // Optimize Deezer cover resolution to 400x400 for 7x faster loading
  if (target.includes("dzcdn.net")) {
    target = target.replace(/(\d+)x(\d+)-/, "400x400-");
  }

  return target;
}

export function artworkRequest(url: string, useSoundyProxy: boolean): string {
  if (useSoundyProxy && /^https:\/\/avatars\.(?:mds\.)?yandex\.net\//i.test(url)) {
    return "https://soundy.space/api/img?" + new URLSearchParams({ url });
  }
  return url;
}

/**
 * Preloads a batch of cover image URLs into the browser cache in background
 */
export function preloadCovers(urls: (string | undefined)[]) {
  if (typeof window === "undefined" || !urls || urls.length === 0) return;
  
  const { soundyProxy } = getPlayerPreferences();
  const toLoad = [...new Set(urls
    .map(u => artworkRequest(normalizeCoverUrl(u), soundyProxy))
    .filter(u => u && !memoryCoverCache.has(u) && !queuedCoverUrls.has(u)))];

  // Keep prefetch low priority and bounded so image work cannot crowd the UI.
  toLoad.slice(0, 6).forEach((url) => {
    queuedCoverUrls.add(url);
    preloadQueue.push(url);
  });
  schedulePreloadDrain();
}

export const CoverImage: React.FC<CoverImageProps> = ({
  src,
  fallback = "/assets/placeholder.png",
  className = "",
  alt = "",
  spinnerSize = "md",
  onArtworkSettled,
  ...props
}) => {
  const { soundyProxy } = usePlayerPreferences();
  const normalizedInitial = artworkRequest(normalizeCoverUrl(src), soundyProxy);
  const isInitiallyCached = normalizedInitial ? memoryCoverCache.has(normalizedInitial) : false;

  const [isLoaded, setIsLoaded] = useState<boolean>(isInitiallyCached);
  const [hasError, setHasError] = useState(!normalizedInitial);
  const [currentSrc, setCurrentSrc] = useState<string>(normalizedInitial);
  const [showSpinner, setShowSpinner] = useState<boolean>(false);
  const imgRef = useRef<HTMLImageElement>(null);

  useEffect(() => {
    if (currentSrc === normalizedInitial && (isLoaded || hasError)) onArtworkSettled?.();
  }, [currentSrc, normalizedInitial, isLoaded, hasError, onArtworkSettled]);

  useEffect(() => {
    const norm = normalizedInitial;
    setCurrentSrc(norm);
    setShowSpinner(false);

    if (!norm) {
      setHasError(true);
      setIsLoaded(true);
      return;
    }

    if (memoryCoverCache.has(norm)) {
      setIsLoaded(true);
      setHasError(false);
    } else {
      setIsLoaded(false);
      setHasError(false);
      if (spinnerSize !== "lg" && props.loading !== "eager") return;
      const timer = setTimeout(() => {
        if (imgRef.current && !imgRef.current.complete) setShowSpinner(true);
      }, 420);
      return () => clearTimeout(timer);
    }
  }, [normalizedInitial, spinnerSize, props.loading]);

  // Synchronous check on mount / src change if image is already complete in browser cache
  useEffect(() => {
    if (imgRef.current && imgRef.current.complete && imgRef.current.naturalWidth > 0) {
      if (currentSrc) memoryCoverCache.add(currentSrc);
      setIsLoaded(true);
      setShowSpinner(false);
    }
  }, [currentSrc]);

  const handleLoad = () => {
    if (currentSrc) memoryCoverCache.add(currentSrc);
    setIsLoaded(true);
    setShowSpinner(false);
    setHasError(false);
  };

  const handleError = () => {
    setHasError(true);
    setIsLoaded(true);
    setShowSpinner(false);
  };

  return (
    <div className={`soundy-cover-container ${className}`} aria-label={alt}>
      {/* Clean dark placeholder art with music glyph when cover is absent or failed to load */}
      {hasError && (
        <div className="soundy-cover-placeholder-art">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,0.22)" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="M9 18V5l12-2v13" />
            <circle cx="6" cy="18" r="3" />
            <circle cx="18" cy="16" r="3" />
          </svg>
        </div>
      )}

      {/* Loading backdrop with smooth spinner */}
      {!isLoaded && !hasError && (
        <div className="soundy-cover-loader-backdrop">
          {showSpinner && (
            <LoadingIndicator className={`soundy-cover-spinner-ring ${spinnerSize} animate-fade-in`}
              size={spinnerSize === "lg" ? 38 : spinnerSize === "sm" ? 18 : 28} />
          )}
        </div>
      )}

      {/* Actual target image - Note: empty alt prevents browser broken icon from appearing */}
      {!hasError && currentSrc && (
        <img
          {...props}
          ref={imgRef}
          src={currentSrc}
          alt=""
          className={`soundy-cover-target-img ${isLoaded ? "is-loaded" : "is-loading"}`}
          onLoad={handleLoad}
          onError={handleError}
          loading={props.loading || "lazy"}
          decoding="async"
        />
      )}
    </div>
  );
};

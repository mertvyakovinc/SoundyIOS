import React, { useEffect, useLayoutEffect, useState, useRef, useCallback, useMemo } from "react";
import { audioPlayer, type TrackItem } from "../services/audioPlayer";
import { usePlaybackTime } from "../services/usePlaybackTime";
import { usePlayerPreferences } from "../services/playerPreferences";
import { CoverImage } from "./CoverImage";
import { LiquidBackground } from "./LiquidBackground";
import { TrackArtistLinks } from "./TrackArtistLinks";
import { parseLrc, renderRevealedLyric, type LyricLine } from "./FullscreenPlayer";
import { AnimatedPlayPause, ModernNextIcon, ModernPrevIcon } from "./AppleMusicIcons";
import "./AfkOverlay.css";

interface AfkOverlayProps {
  currentTrack: TrackItem;
  isPlaying: boolean;
  duration: number;
  syncedLyrics?: string;
  plainLyrics?: string;
  lyricOffset?: number;
  onTogglePlay: () => void;
  onNext: () => void;
  onPrev: () => void;
  onSeek: (seconds: number) => void;
  onOpenArtist: (artist: string, source?: string, track?: TrackItem) => void;
  onClose: () => void;
}

export const AfkOverlay: React.FC<AfkOverlayProps> = ({
  currentTrack,
  isPlaying,
  duration,
  syncedLyrics = "",
  plainLyrics = "",
  lyricOffset = 0,
  onTogglePlay,
  onNext,
  onPrev,
  onSeek,
  onOpenArtist,
  onClose,
}) => {
  const prefs = usePlayerPreferences();
  const [now, setNow] = useState(() => new Date());
  const [awake, setAwake] = useState(true);
  const [closing, setClosing] = useState(false);
  const wakeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lyricsContainerRef = useRef<HTMLDivElement | null>(null);
  const activeLineRef = useRef<HTMLDivElement | null>(null);
  const vfxCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const isPlayingRef = useRef(isPlaying);
  isPlayingRef.current = isPlaying;
  const manualScrollUntilRef = useRef<number>(0);
  const previousLyric = useRef<{ lines: unknown; index: number } | null>(null);
  const lyricMotions = useRef(new Map<HTMLElement, Animation>());
  const currentTime = usePlaybackTime(true);

  const parsedLines: LyricLine[] = useMemo(() => (syncedLyrics ? parseLrc(syncedLyrics) : []), [syncedLyrics]);
  const plainLines = useMemo(
    () => (parsedLines.length === 0 && plainLyrics ? plainLyrics.split(/\r?\n/) : []),
    [parsedLines.length, plainLyrics]
  );
  const hasLyrics = parsedLines.length > 0 || plainLines.length > 0;
  const animationSpeed = Math.max(0.25, prefs.animationSpeed || 1);

  const activeLineIdx = useMemo(() => {
    if (parsedLines.length === 0) return -1;
    const eff = currentTime + lyricOffset + 0.25;
    let idx = -1;
    for (let i = 0; i < parsedLines.length; i++) {
      if (parsedLines[i].timeSec <= eff) idx = i;
      else break;
    }
    return idx;
  }, [parsedLines, currentTime, lyricOffset]);

  // Karaoke word/char reveal progress (--lyric-p) matching FullscreenPlayer
  useEffect(() => {
    const el = activeLineRef.current;
    if (el) el.style.removeProperty("--lyric-p");
    if (closing || prefs.lyricReveal === "none" || !el || parsedLines.length === 0 || activeLineIdx < 0) return;
    const line = parsedLines[activeLineIdx];
    if (!line || !line.text) return;

    const computeProgress = (t: number): number => {
      const nextTime = parsedLines[activeLineIdx + 1]?.timeSec;
      const rawDur = nextTime && nextTime > line.timeSec ? nextTime - line.timeSec : Math.max(2.6, duration - line.timeSec);
      const singDur = Math.max(0.75, Math.min(rawDur, Math.max(2.4, line.text.length * 0.13)));
      const eff = t + lyricOffset + 0.20;
      return Math.max(0, Math.min(1, (eff - line.timeSec) / singDur));
    };

    const update = () => {
      el.style.setProperty("--lyric-p", computeProgress(audioPlayer.getCurrentTime()).toFixed(4));
    };

    update();
    if (!isPlaying) return;

    let rafId = 0;
    const tick = () => {
      update();
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [closing, isPlaying, prefs.lyricReveal, parsedLines, activeLineIdx, duration, lyricOffset, currentTime]);

  // Staggered Apple-Music spring scroll matching FullscreenPlayer
  useLayoutEffect(() => {
    const container = lyricsContainerRef.current;
    const line = activeLineRef.current;
    const motions = lyricMotions.current;
    const cancelMotions = () => {
      for (const motion of motions.values()) motion.cancel();
      motions.clear();
    };
    if (closing || !container || parsedLines.length === 0) {
      previousLyric.current = null;
      cancelMotions();
      return;
    }
    if (Date.now() < manualScrollUntilRef.current) {
      cancelMotions();
      return;
    }

    const previous = previousLyric.current;
    previousLyric.current = { lines: parsedLines, index: activeLineIdx };
    const focus = 0.42;
    const viewportHeight = container.clientHeight;
    const start = container.scrollTop;
    const center = line ? line.offsetTop + line.offsetHeight / 2 - viewportHeight * focus : 0;
    const top = Math.max(0, Math.min(center, container.scrollHeight - viewportHeight));
    const motionEnabled = prefs.animations !== false && !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const adjacent =
      previous?.lines === parsedLines &&
      previous.index !== activeLineIdx &&
      Math.abs(previous.index - activeLineIdx) <= 2 &&
      Math.abs(top - start) < viewportHeight;

    if (!motionEnabled || !adjacent || !line) {
      cancelMotions();
      container.scrollTo({ top, behavior: motionEnabled && previous?.lines === parsedLines ? "smooth" : "instant" });
      return;
    }

    const visibleStart = Math.min(start, top) - 48;
    const visibleEnd = Math.max(start, top) + viewportHeight + 48;
    const visibleLines = Array.from(container.querySelectorAll<HTMLElement>(".fs-lyric-line")).flatMap((element, index) => {
      if (element.offsetTop > visibleEnd || element.offsetTop + element.offsetHeight < visibleStart) return [];
      const currentOffset = motions.has(element) ? parseFloat(getComputedStyle(element).translate.split(" ")[1]) || 0 : 0;
      return [{ element, distance: Math.abs(index - activeLineIdx), currentOffset }];
    });

    cancelMotions();
    container.scrollTo({ top, behavior: "instant" });
    const delta = container.scrollTop - start;
    for (const { element, distance, currentOffset } of visibleLines) {
      const from = delta + currentOffset;
      if (Math.abs(from) < 1) continue;
      const delaySteps = Math.min(distance, 5);
      const overshoot = -Math.sign(from) * Math.min(5, 2 + delaySteps, Math.abs(from) * 0.04);
      const motion = element.animate(
        [
          { translate: `0 ${from}px`, easing: "cubic-bezier(.3, .15, .3, 1)" },
          { translate: `0 ${overshoot}px`, offset: 0.82, easing: "cubic-bezier(.25, .6, .35, 1)" },
          { translate: "0 0" },
        ],
        {
          delay: (delaySteps * 46) / animationSpeed,
          duration: (800 + delaySteps * 18) / animationSpeed,
          fill: "backwards",
        }
      );
      motions.set(element, motion);
      motion.addEventListener(
        "finish",
        () => {
          if (motions.get(element) === motion) motions.delete(element);
        },
        { once: true }
      );
    }
  }, [closing, activeLineIdx, parsedLines, prefs.animations, animationSpeed]);

  useEffect(() => {
    const motions = lyricMotions.current;
    return () => {
      for (const motion of motions.values()) motion.cancel();
      motions.clear();
    };
  }, []);

  // Ambient drifting stars & soft snow particles on canvas
  useEffect(() => {
    const canvas = vfxCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let width = 0;
    let height = 0;
    let dpr = 1;

    interface Particle {
      x: number;
      y: number;
      r: number;
      vx: number;
      vy: number;
      alpha: number;
      twinkleSpeed: number;
      twinklePhase: number;
      swayAmp: number;
      swayFreq: number;
      soft: boolean;
    }

    const particles: Particle[] = [];
    const COUNT = 72;

    const spawn = (randomY: boolean): Particle => {
      const layer = Math.random();
      const soft = layer > 0.84;
      const r = soft ? 2.6 + Math.random() * 2.8 : layer > 0.45 ? 1.1 + Math.random() * 1.2 : 0.6 + Math.random() * 0.8;
      return {
        x: Math.random() * (width || window.innerWidth),
        y: randomY ? Math.random() * (height || window.innerHeight) : -12,
        r,
        vx: (Math.random() - 0.5) * (soft ? 10 : 6),
        vy: soft ? 14 + Math.random() * 14 : layer > 0.45 ? 9 + Math.random() * 12 : 4 + Math.random() * 7,
        alpha: soft ? 0.08 + Math.random() * 0.14 : 0.18 + Math.random() * 0.42,
        twinkleSpeed: 0.7 + Math.random() * 1.6,
        twinklePhase: Math.random() * Math.PI * 2,
        swayAmp: 6 + Math.random() * 16,
        swayFreq: 0.3 + Math.random() * 0.6,
        soft,
      };
    };

    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (particles.length === 0) {
        for (let i = 0; i < COUNT; i++) particles.push(spawn(true));
      }
    };

    resize();
    window.addEventListener("resize", resize);

    let rafId = 0;
    let lastTime = performance.now();

    const render = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      if (!document.hidden) {
        ctx.clearRect(0, 0, width, height);
        const speedMul = reducedMotion.matches ? 0.15 : isPlayingRef.current ? 1 : 0.42;
        const t = now / 1000;

        for (let i = 0; i < particles.length; i++) {
          const p = particles[i];
          p.x += (p.vx + Math.sin(t * p.swayFreq + p.twinklePhase) * p.swayAmp * 0.35) * dt * speedMul;
          p.y += p.vy * dt * speedMul;

          if (p.y > height + 16) {
            particles[i] = spawn(false);
            continue;
          }
          if (p.x < -16) p.x = width + 16;
          else if (p.x > width + 16) p.x = -16;

          const twinkle = 0.65 + 0.35 * Math.sin(t * p.twinkleSpeed + p.twinklePhase);
          const a = p.alpha * twinkle;

          if (p.soft) {
            const grad = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r * 2.2);
            grad.addColorStop(0, `rgba(255, 255, 255, ${a})`);
            grad.addColorStop(1, "rgba(255, 255, 255, 0)");
            ctx.fillStyle = grad;
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.r * 2.2, 0, Math.PI * 2);
            ctx.fill();
          } else {
            ctx.fillStyle = `rgba(255, 255, 255, ${a})`;
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener("resize", resize);
    };
  }, []);

  const triggerClose = useCallback(() => {
    if (closing) return;
    setClosing(true);
    setTimeout(onClose, 250);
  }, [closing, onClose]);

  const bumpAwake = useCallback(() => {
    setAwake(true);
    if (wakeTimerRef.current) clearTimeout(wakeTimerRef.current);
    wakeTimerRef.current = setTimeout(() => setAwake(false), 2600);
  }, []);

  useEffect(() => {
    bumpAwake();
    const clockInterval = setInterval(() => setNow(new Date()), 1000);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        triggerClose();
      } else if (e.code === "Space") {
        e.preventDefault();
        onTogglePlay();
        bumpAwake();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      clearInterval(clockInterval);
      if (wakeTimerRef.current) clearTimeout(wakeTimerRef.current);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [bumpAwake, onTogglePlay, triggerClose]);

  const timeStr = now.toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" });
  const dateStr = now.toLocaleDateString("ru-RU", { weekday: "long", day: "numeric", month: "long" });
  const effectiveDuration = Math.max(1, duration || currentTrack.durationSec || 180);
  const progressPct = Math.min(100, Math.max(0, (currentTime / effectiveDuration) * 100));
  const coverSrc = currentTrack.cover || currentTrack.coverUrl || "/assets/placeholder.png";

  return (
    <div
      className={`afk-overlay ${awake ? "is-awake" : ""} ${closing ? "is-closing" : ""}`}
      onMouseMove={bumpAwake}
      onTouchStart={bumpAwake}
      onClick={(e) => {
        if (e.target === e.currentTarget) triggerClose();
      }}
    >
      <LiquidBackground coverUrl={coverSrc} animated={true} speed={0.85} />
      <canvas ref={vfxCanvasRef} className="afk-vfx-canvas" aria-hidden="true" />
      <div className="afk-vignette" />

      <div className="afk-top-bar">
        <div className="afk-clock-block">
          <div className="afk-clock-time">{timeStr}</div>
          <div className="afk-clock-date">{dateStr}</div>
        </div>
        <button
          type="button"
          className="afk-close-btn"
          onClick={(e) => {
            e.stopPropagation();
            triggerClose();
          }}
        >
          Выйти (Esc)
        </button>
      </div>

      <div className={`afk-stage ${hasLyrics ? "" : "no-lyrics"}`} onClick={(e) => e.stopPropagation()}>
        <div className="afk-left-col">
          {currentTrack?.title && (
            <>
              <div className={`afk-track-cover-wrap ${isPlaying ? "" : "is-paused"}`}>
                <CoverImage src={coverSrc} alt={currentTrack.title} className="afk-track-cover" />
              </div>
              <div className="afk-track-meta">
                <div className="afk-track-title">{currentTrack.title}</div>
                <div className="afk-track-artist">
                  <TrackArtistLinks
                    track={currentTrack}
                    onOpenArtist={(artist, source, track) => {
                      triggerClose();
                      onOpenArtist(artist, source, track);
                    }}
                  />
                </div>
              </div>
            </>
          )}

          <div className="afk-controls">
            <button type="button" className="afk-ctrl-btn prev" onClick={onPrev} aria-label="Предыдущий трек">
              <ModernPrevIcon size={17} />
            </button>
            <button type="button" className="afk-ctrl-btn primary" onClick={onTogglePlay} aria-label={isPlaying ? "Пауза" : "Играть"}>
              <AnimatedPlayPause isPlaying={isPlaying} size={22} />
            </button>
            <button type="button" className="afk-ctrl-btn next" onClick={onNext} aria-label="Следующий трек">
              <ModernNextIcon size={17} />
            </button>
          </div>
        </div>

        {hasLyrics && (
          <div
            key={currentTrack.id || currentTrack.title}
            className="afk-lyrics-col"
            data-lyric-reveal={prefs.lyricReveal}
            data-lyric-align={prefs.lyricAlign}
          >
            <div
              className="fs-lyrics-wrapper"
              ref={lyricsContainerRef}
              onWheel={() => { manualScrollUntilRef.current = Date.now() + 4000; }}
              onTouchMove={() => { manualScrollUntilRef.current = Date.now() + 4000; }}
            >
              {parsedLines.length > 0 ? (
                <div className="fs-lyrics-stream">
                  {parsedLines.map((line, idx) => {
                    const isActive = idx === activeLineIdx;
                    const distance = activeLineIdx === -1 ? undefined : Math.min(3, Math.abs(idx - activeLineIdx));
                    return (
                      <div
                        key={idx}
                        ref={isActive ? activeLineRef : null}
                        className={isActive ? "fs-lyric-line active" : "fs-lyric-line"}
                        data-distance={distance}
                        aria-current={isActive ? "true" : undefined}
                        onClick={() => {
                          manualScrollUntilRef.current = 0;
                          onSeek(Math.max(0, line.timeSec - lyricOffset));
                        }}
                      >
                        {line.text ? (
                          <p className="fs-lyric-text">
                            {isActive && prefs.lyricReveal !== "none"
                              ? renderRevealedLyric(line.text, prefs.lyricReveal)
                              : line.text}
                          </p>
                        ) : (
                          <span className={`fs-vocal-dots${isActive && isPlaying ? " is-running" : ""}`} aria-label="Инструментальная пауза">
                            <span /><span /><span />
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="fs-lyrics-stream fs-lyrics-plain-stream">
                  {plainLines.map((text, idx) => (
                    <div key={idx} className="fs-lyric-line fs-lyric-line-plain">
                      <p className="fs-lyric-text">{text || "♪"}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      <div
        className="afk-bottom-progress"
        onClick={(e) => {
          e.stopPropagation();
          const rect = e.currentTarget.getBoundingClientRect();
          const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
          onSeek(ratio * effectiveDuration);
        }}
      >
        <div className="afk-bottom-progress-fill" style={{ width: `${progressPct}%` }} />
      </div>
    </div>
  );
};

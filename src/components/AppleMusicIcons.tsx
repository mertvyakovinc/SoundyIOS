import React from "react";

// Authentic Apple Music / SF Symbols Vector Icons

export function ApplePlayIcon({ size = 20, className = "" }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" className={className}>
      <path d="M8 5.14v13.72a1 1 0 0 0 1.5.86l11-6.86a1 1 0 0 0 0-1.72l-11-6.86a1 1 0 0 0-1.5.86z" />
    </svg>
  );
}

function useButtonTrigger(svgRef: React.RefObject<SVGSVGElement | null>) {
  const [animKey, setAnimKey] = React.useState(0);
  React.useEffect(() => {
    const btn = svgRef.current?.closest("button");
    if (!btn) return;
    const onClick = () => setAnimKey((k) => k + 1);
    btn.addEventListener("click", onClick);
    return () => btn.removeEventListener("click", onClick);
  }, []);
  return animKey;
}

const MODERN_PREV_BAR = "M6 5a1 1 0 0 1 1 1v12a1 1 0 1 1-2 0V6a1 1 0 0 1 1-1z";
const MODERN_PREV_TRI = "M9.8 11.13l8.74-5.46A1 1 0 0 1 20 6.51v10.98a1 1 0 0 1-1.46.84L9.8 12.87a1 1 0 0 1 0-1.74z";
const MODERN_NEXT_BAR = "M18 5a1 1 0 0 1 1 1v12a1 1 0 1 1-2 0V6a1 1 0 0 1 1-1z";
const MODERN_NEXT_TRI = "M4 6.51a1 1 0 0 1 1.46-.84l8.74 5.46a1 1 0 0 1 0 1.74l-8.74 5.46A1 1 0 0 1 4 17.49V6.51z";

export function ModernPrevIcon({ size = 18 }: { size?: number }) {
  const svgRef = React.useRef<SVGSVGElement | null>(null);
  const animKey = useButtonTrigger(svgRef);
  return (
    <svg ref={svgRef} width={size} height={size} viewBox="0 0 24 24" fill="currentColor" className="soundy-skip-svg">
      <path d={MODERN_PREV_BAR} />
      {animKey === 0 ? (
        <path d={MODERN_PREV_TRI} />
      ) : (
        <g key={animKey}>
          <path d={MODERN_PREV_TRI} className="soundy-skip-tri-out is-prev" />
          <path d={MODERN_PREV_TRI} className="soundy-skip-tri-in is-prev" />
        </g>
      )}
    </svg>
  );
}

export function ModernNextIcon({ size = 18 }: { size?: number }) {
  const svgRef = React.useRef<SVGSVGElement | null>(null);
  const animKey = useButtonTrigger(svgRef);
  return (
    <svg ref={svgRef} width={size} height={size} viewBox="0 0 24 24" fill="currentColor" className="soundy-skip-svg">
      <path d={MODERN_NEXT_BAR} />
      {animKey === 0 ? (
        <path d={MODERN_NEXT_TRI} />
      ) : (
        <g key={animKey}>
          <path d={MODERN_NEXT_TRI} className="soundy-skip-tri-out is-next" />
          <path d={MODERN_NEXT_TRI} className="soundy-skip-tri-in is-next" />
        </g>
      )}
    </svg>
  );
}

export function ModernRepeatIcon({ size = 18, active = false }: { size?: number; active?: boolean }) {
  const svgRef = React.useRef<SVGSVGElement | null>(null);
  const animKey = useButtonTrigger(svgRef);
  return (
    <svg ref={svgRef} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={active ? "2.4" : "1.8"} strokeLinecap="round" strokeLinejoin="round" className="soundy-skip-svg" style={{ color: active ? "#ffffff" : "rgba(255,255,255,0.65)" }}>
      {animKey === 0 ? (
        <>
          <path d="M17 2l4 4-4 4" />
          <path d="M3 11v-1a4 4 0 0 1 4-4h14" />
          <path d="M7 22l-4-4 4-4" />
          <path d="M21 13v1a4 4 0 0 1-4 4H3" />
        </>
      ) : (
        <g key={animKey} className="soundy-repeat-pulse">
          <path d="M3 11v-1a4 4 0 0 1 4-4h14" pathLength={100} className="soundy-repeat-arc-out" />
          <path d="M21 13v1a4 4 0 0 1-4 4H3" pathLength={100} className="soundy-repeat-arc-out" />
          <path d="M17 2l4 4-4 4" className="soundy-repeat-head-out-top" />
          <path d="M7 22l-4-4 4-4" className="soundy-repeat-head-out-bot" />

          <path d="M3 11v-1a4 4 0 0 1 4-4h14" pathLength={100} className="soundy-repeat-arc-in" />
          <path d="M21 13v1a4 4 0 0 1-4 4H3" pathLength={100} className="soundy-repeat-arc-in" />
          <path d="M17 2l4 4-4 4" className="soundy-repeat-head-in-top" />
          <path d="M7 22l-4-4 4-4" className="soundy-repeat-head-in-bot" />
        </g>
      )}
    </svg>
  );
}

export function ModernShuffleIcon({ size = 18, active = false }: { size?: number; active?: boolean }) {
  const svgRef = React.useRef<SVGSVGElement | null>(null);
  const animKey = useButtonTrigger(svgRef);
  return (
    <svg ref={svgRef} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={active ? "2.4" : "1.8"} strokeLinecap="round" strokeLinejoin="round" className="soundy-skip-svg" style={{ color: active ? "#ffffff" : "rgba(255,255,255,0.65)" }}>
      <path d="M4 20L21 3" />
      <path d="M15 15l6 6" />
      <path d="M4 4l5 5" />
      {animKey === 0 ? (
        <>
          <path d="M16 3h5v5" />
          <path d="M21 16v5h-5" />
        </>
      ) : (
        <g key={animKey}>
          <path d="M16 3h5v5" className="soundy-shuffle-head-out-tr" />
          <path d="M21 16v5h-5" className="soundy-shuffle-head-out-br" />
          <path d="M16 3h5v5" className="soundy-shuffle-head-in-tr" />
          <path d="M21 16v5h-5" className="soundy-shuffle-head-in-br" />
        </g>
      )}
    </svg>
  );
}

export function ApplePauseIcon({ size = 20, className = "" }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" className={className}>
      <rect x="6" y="4.5" width="4" height="15" rx="2" />
      <rect x="14" y="4.5" width="4" height="15" rx="2" />
    </svg>
  );
}

export function AnimatedPlayPause({
  isPlaying,
  size = 20,
  className = "",
}: {
  isPlaying: boolean;
  size?: number;
  className?: string;
}) {
  return (
    <div className={`soundy-play-pause-morph ${className}`} style={{ width: size, height: size }}>
      <div className={`soundy-icon-layer play-layer ${!isPlaying ? "is-active" : "is-hidden"}`}>
        <ApplePlayIcon size={size} />
      </div>
      <div className={`soundy-icon-layer pause-layer ${isPlaying ? "is-active" : "is-hidden"}`}>
        <ApplePauseIcon size={size} />
      </div>
    </div>
  );
}

const APPLE_PREV_LEFT = "M11 5L3 12l8 7V5z";
const APPLE_PREV_RIGHT = "M20 5l-8 7 8 7V5z";
const APPLE_NEXT_LEFT = "M4 5l8 7-8 7V5z";
const APPLE_NEXT_RIGHT = "M13 5l8 7-8 7V5z";

export function ApplePrevIcon({ size = 20, className = "" }: { size?: number; className?: string }) {
  const svgRef = React.useRef<SVGSVGElement | null>(null);
  const animKey = useButtonTrigger(svgRef);
  return (
    <svg ref={svgRef} width={size} height={size} viewBox="0 0 24 24" fill="currentColor" className={`soundy-skip-svg ${className}`.trim()}>
      {animKey === 0 ? (
        <path d={`${APPLE_PREV_LEFT}${APPLE_PREV_RIGHT}`} />
      ) : (
        <g key={animKey}>
          <path d={APPLE_PREV_LEFT} className="soundy-skip-apple-out is-prev" />
          <path d={APPLE_PREV_RIGHT} className="soundy-skip-apple-shift is-prev" />
          <path d={APPLE_PREV_RIGHT} className="soundy-skip-apple-in is-prev" />
        </g>
      )}
    </svg>
  );
}

export function AppleNextIcon({ size = 20, className = "" }: { size?: number; className?: string }) {
  const svgRef = React.useRef<SVGSVGElement | null>(null);
  const animKey = useButtonTrigger(svgRef);
  return (
    <svg ref={svgRef} width={size} height={size} viewBox="0 0 24 24" fill="currentColor" className={`soundy-skip-svg ${className}`.trim()}>
      {animKey === 0 ? (
        <path d={`${APPLE_NEXT_LEFT}${APPLE_NEXT_RIGHT}`} />
      ) : (
        <g key={animKey}>
          <path d={APPLE_NEXT_RIGHT} className="soundy-skip-apple-out is-next" />
          <path d={APPLE_NEXT_LEFT} className="soundy-skip-apple-shift is-next" />
          <path d={APPLE_NEXT_LEFT} className="soundy-skip-apple-in is-next" />
        </g>
      )}
    </svg>
  );
}

export function AppleShuffleIcon({ size = 18, active = false, className = "" }: { size?: number; active?: boolean; className?: string }) {
  return (
    <svg 
      width={size} 
      height={size} 
      viewBox="0 0 24 24" 
      fill="none" 
      stroke="currentColor" 
      strokeWidth={active ? "2.5" : "2"} 
      strokeLinecap="round" 
      strokeLinejoin="round" 
      className={className}
      style={{ color: active ? "#ffffff" : "inherit" }}
    >
      <path d="M14.5 4.5l3.5 3.5-3.5 3.5M18 8H14c-2.5 0-4.5 2-6 5s-3.5 5-6 5H1" />
      <path d="M14.5 19.5l3.5-3.5-3.5-3.5M18 16h-4c-1.5 0-3-.8-4.2-2.3M5.8 7.3C4.6 5.8 3.1 5 1 5" />
    </svg>
  );
}

export function AppleRepeatIcon({ size = 18, active = false, className = "" }: { size?: number; active?: boolean; className?: string }) {
  return (
    <svg 
      width={size} 
      height={size} 
      viewBox="0 0 24 24" 
      fill="none" 
      stroke="currentColor" 
      strokeWidth={active ? "2.5" : "2"} 
      strokeLinecap="round" 
      strokeLinejoin="round" 
      className={className}
      style={{ color: active ? "#ffffff" : "inherit" }}
    >
      <polyline points="17 1 21 5 17 9" />
      <path d="M3 11V9a4 4 0 0 1 4-4h14" />
      <polyline points="7 23 3 19 7 15" />
      <path d="M21 13v2a4 4 0 0 1-4 4H3" />
    </svg>
  );
}

export function AppleHeartIcon({ size = 18, liked = false, active = false, className = "" }: { size?: number; liked?: boolean; active?: boolean; className?: string }) {
  const isLiked = liked || active;
  if (isLiked) {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="#ff3b30" stroke="#ff3b30" strokeWidth="1.5" className={className}>
        <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z" />
      </svg>
    );
  }
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
      <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z" />
    </svg>
  );
}

export function AppleDislikeIcon({ size = 18, className = "" }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
      <path d="M10 15v4a3 3 0 0 0 3 3l4-9V2H5.72a2 2 0 0 0-2 1.7l-1.38 9a2 2 0 0 0 2 2.3zm7-13h2.67A2.31 2.31 0 0 1 22 4v7a2.31 2.31 0 0 1-2.33 2H17" />
    </svg>
  );
}

export function AppleLyricsIcon({ size = 18, active = false, className = "" }: { size?: number; active?: boolean; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} style={{ color: active ? "#ffffff" : "inherit" }}>
      <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
      <line x1="8" y1="9" x2="16" y2="9" />
      <line x1="8" y1="13" x2="13" y2="13" />
    </svg>
  );
}

export function AppleVolumeIcon({ size = 18, isMuted = false, volume = 75, className = "" }: { size?: number; isMuted?: boolean; volume?: number; className?: string }) {
  if (isMuted || volume === 0) {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
        <path d="M11 5L6 9H2v6h4l5 4V5z" fill="currentColor" stroke="none" />
        <line x1="23" y1="9" x2="17" y2="15" />
        <line x1="17" y1="9" x2="23" y2="15" />
      </svg>
    );
  }
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
      <path d="M11 5L6 9H2v6h4l5 4V5z" fill="currentColor" stroke="none" />
      {volume > 20 && <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />}
      {volume > 60 && <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />}
    </svg>
  );
}

export function AppleQueueIcon({ size = 18, className = "" }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
      <line x1="4" y1="6" x2="20" y2="6" />
      <line x1="4" y1="12" x2="20" y2="12" />
      <line x1="4" y1="18" x2="14" y2="18" />
    </svg>
  );
}

// Apple Music / Figma Design Dock Icons (Imported from Future-bs design system)
export function AppleDockHome({ size = 22, active = false }: { size?: number; active?: boolean }) {
  if (active) {
    return (
      <svg width={size} height={size} viewBox="0 0 48 48" fill="currentColor">
        <path
          fillRule="evenodd"
          clipRule="evenodd"
          d="M46.4266 17.1751L30.1516 4.6501C26.5516 1.8751 21.4516 1.8751 17.7766 4.6501L1.57656 17.1751C1.05156 17.5501 0.976563 18.3001 1.35156 18.7501C1.72656 19.2751 2.47656 19.3501 2.92656 18.9751L4.95156 17.4001L7.35156 36.6001C7.95156 41.6251 12.3016 45.4501 17.4016 45.4501H30.6766C35.7766 45.4501 40.0516 41.6251 40.7266 36.6001L43.1266 17.4001L45.1516 18.9751C45.3766 19.1251 45.6016 19.2001 45.8266 19.2001C46.2016 19.2001 46.5016 19.0501 46.7266 18.7501C47.0266 18.2251 46.8766 17.5501 46.4266 17.1751ZM29.2516 37.2751H18.7516C18.1516 37.2751 17.6266 36.7501 17.6266 36.1501C17.6266 35.5501 18.1516 35.0251 18.7516 35.0251H29.2516C29.8516 35.0251 30.3766 35.5501 30.3766 36.1501C30.3766 36.7501 29.9266 37.2751 29.2516 37.2751Z"
        />
      </svg>
    );
  }
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none">
      <path d="M42.1516 15.45L39.5266 36.525C39.0016 41.025 35.1766 44.4 30.6016 44.4H17.4016C12.9016 44.4 9.07656 41.025 8.47656 36.525L5.85156 15.45" stroke="currentColor" strokeWidth="2.8" strokeMiterlimit="10" strokeLinecap="round" />
      <path d="M45.75 18.075L29.475 5.54995C26.25 2.99995 21.75 2.99995 18.525 5.54995L2.25 18.075" stroke="currentColor" strokeWidth="2.8" strokeMiterlimit="10" strokeLinecap="round" />
      <path d="M18.75 36.1499H29.25" stroke="currentColor" strokeWidth="2.8" strokeMiterlimit="10" strokeLinecap="round" />
    </svg>
  );
}

export function AppleDockRadio({ size = 22, active = false }: { size?: number; active?: boolean }) {
  if (active) {
    return (
      <svg width={size} height={size} viewBox="0 0 48 48" fill="currentColor">
        <path d="M23.2938 42.5637L35.0262 35.8199C36.8019 34.8114 37.88 32.9207 37.88 30.9038V17.4162C37.88 15.3993 36.8019 13.5086 35.0262 12.5001L23.2938 5.75632C21.5181 4.74789 19.3619 4.74789 17.5862 5.75632L5.85382 12.5001C4.07811 13.5086 3 15.3993 3 17.4162V30.9038C3 32.9207 4.07811 34.8114 5.85382 35.8199L17.5862 42.5637C19.3619 43.5721 21.5181 43.5721 23.2938 42.5637ZM13.4434 24.1701C13.4434 20.4291 16.6342 17.3532 20.4286 17.3532C24.3092 17.3532 27.5 20.4291 27.5 24.1701C27.5 27.911 24.3092 30.9038 20.4286 30.9038C16.5479 30.9038 13.4434 27.911 13.4434 24.1701Z" />
      </svg>
    );
  }
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none">
      <path d="M41.3984 30.5999V17.3999C41.3984 15.2249 40.2734 13.2749 38.3984 12.1499L26.9984 5.6249C25.1234 4.5749 22.7984 4.5749 20.9234 5.6249L9.52344 12.2249C7.64844 13.2749 6.52344 15.2999 6.52344 17.4749V30.5999C6.52344 32.7749 7.64844 34.7249 9.52344 35.8499L20.9984 42.3749C22.8734 43.4249 25.1984 43.4249 27.0734 42.3749L38.4734 35.7749C40.2734 34.7249 41.3984 32.6999 41.3984 30.5999Z" stroke="currentColor" strokeWidth="2.8" strokeMiterlimit="10" />
      <path d="M24 30.375C27.5208 30.375 30.375 27.5208 30.375 24C30.375 20.4792 27.5208 17.625 24 17.625C20.4792 17.625 17.625 20.4792 17.625 24C17.625 27.5208 20.4792 30.375 24 30.375Z" stroke="currentColor" strokeWidth="2.8" strokeMiterlimit="10" />
    </svg>
  );
}

// Figma Future-bs Design System: Map / Explore / Browse Tri-Fold Icon (node-id 1090:3953)
export function AppleDockBrowse({ size = 22, active = false }: { size?: number; active?: boolean }) {
  if (active) {
    return (
      <svg width={size} height={size} viewBox="0 0 48 48" fill="currentColor">
        {/* Left Panel */}
        <path d="M6.8 9.8C5.5 10.4 5 11.4 5 12.8V32.6C5 33.9 5.8 34.9 7.1 35.2L16.8 38.6C17.2 38.7 17.6 38.4 17.6 38V13.2C17.6 12.8 17.2 12.5 16.8 12.4L8.2 9.7C7.8 9.5 7.3 9.6 6.8 9.8Z" />
        {/* Middle Panel */}
        <path d="M28.8 9.2C28.4 9 27.9 9.3 27.9 9.8V34.5C27.9 34.9 28.3 35.2 28.7 35.4L19.2 38.8C18.8 39 18.3 38.7 18.3 38.2V13.5C18.3 13.1 18.7 12.8 19.1 12.6L28.8 9.2Z" />
        {/* Right Panel */}
        <path d="M30.4 9.8V34.5C30.4 34.9 30.8 35.2 31.2 35.4L37.8 37.7C39 38.1 40.2 37.8 41 37C42 36.1 43 35 43 33.5V14C43 12.6 42.1 11.6 41 11.2L31.2 9.3C30.8 9.2 30.4 9.5 30.4 9.8Z" />
      </svg>
    );
  }
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none">
      <path
        d="M6 12.5C6 10.8 7.3 9.6 8.8 10.2L17.8 13.6C18.1 13.7 18.5 13.6 18.7 13.3L29.2 9.2C29.7 9 30.3 9 30.8 9.2L39.2 12.6C40.7 13.2 42 14.5 42 16.2V33.5C42 35.2 40.7 36.4 39.2 35.8L30.2 32.4C29.9 32.3 29.5 32.4 29.3 32.7L18.8 36.8C18.3 37 17.7 37 17.2 36.8L8.8 33.4C7.3 32.8 6 31.5 6 29.8V12.5Z"
        stroke="currentColor"
        strokeWidth="2.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d="M18 13.8V36.2" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" />
      <path d="M30 9.8V32.2" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" />
    </svg>
  );
}

export const AppleDockMap = AppleDockBrowse;

// Normalized to visually match Home & Search in bounding scale
export function AppleDockLibrary({ size = 22, active = false }: { size?: number; active?: boolean }) {
  if (active) {
    return (
      <svg width={size} height={size} viewBox="6 7 36 34" fill="currentColor">
        <path d="M13.3379 8.32471H17.7031C19.4897 8.32471 21.0814 9.11421 22.2227 10.4517H22.2236L24.999 13.8267L25.0107 13.8413L25.0234 13.855C25.8972 14.8159 27.1411 15.4496 28.5029 15.4497H32.8535C37.0094 15.4499 40.4407 18.8648 40.5781 23.0493V32.1001C40.5781 36.3359 37.1635 39.7505 32.9277 39.7505H15.2285C10.9971 39.7505 7.57812 36.2652 7.57812 32.1001V14.1001C7.57813 10.8998 10.1785 8.25889 13.3379 8.32471Z" stroke="currentColor" strokeWidth="0.8" />
      </svg>
    );
  }
  return (
    <svg width={size} height={size} viewBox="6 7 36 34" fill="none">
      <path d="M13.3379 8.32471H17.7031C19.4897 8.32471 21.0814 9.11421 22.2227 10.4517H22.2236L24.999 13.8267L25.0107 13.8413L25.0234 13.855C25.8972 14.8159 27.1411 15.4496 28.5029 15.4497H32.8535C37.0094 15.4499 40.4407 18.8648 40.5781 23.0493V32.1001C40.5781 36.3359 37.1635 39.7505 32.9277 39.7505H15.2285C10.9971 39.7505 7.57812 36.2652 7.57812 32.1001V14.1001C7.57813 10.8998 10.1785 8.25889 13.3379 8.32471Z" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function AppleDockSearch({ size = 22, active = false }: { size?: number; active?: boolean }) {
  if (active) {
    return (
      <svg width={size} height={size} viewBox="0 0 48 48" fill="currentColor">
        <path d="M47.3969 47.4C47.1719 47.625 46.8719 47.7 46.5719 47.7C46.2719 47.7 45.9719 47.55 45.7469 47.4L33.7469 35.4C30.1469 38.55 25.4969 40.5 20.3219 40.5C9.29688 40.5 0.296875 31.5 0.296875 20.4C0.296875 9.30005 9.29688 0.300049 20.3969 0.300049C31.4969 0.300049 40.4969 9.30005 40.4969 20.4C40.4969 25.5751 38.5469 30.225 35.3969 33.825L47.3969 45.825C47.8469 46.2 47.8469 46.95 47.3969 47.4Z" />
      </svg>
    );
  }
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none">
      <path d="M20.3969 39.375C30.8765 39.375 39.3719 30.8797 39.3719 20.4C39.3719 9.92045 30.8765 1.42505 20.3969 1.42505C9.91727 1.42505 1.42188 9.92045 1.42188 20.4C1.42188 30.8797 9.91727 39.375 20.3969 39.375Z" stroke="currentColor" strokeWidth="2.8" strokeMiterlimit="10" strokeLinecap="round" />
      <path d="M33.8203 33.825L46.5703 46.575" stroke="currentColor" strokeWidth="2.8" strokeMiterlimit="10" strokeLinecap="round" />
    </svg>
  );
}

// Future-bs Design System Navigation Icons: Chat, Bell, Settings (Gear/Hexagon)
export function AppleDockChat({ size = 22, active = false }: { size?: number; active?: boolean }) {
  if (active) {
    return (
      <svg width={size} height={size} viewBox="0 0 48 48" fill="none">
        <path
          fillRule="evenodd"
          clipRule="evenodd"
          d="M 21.45 7.12 C 15.94 7.94, 11.14 11.88, 8.66 17.05 C 7.01 20.51, 6.40 24.52, 7.66 28.01 C 8.27 29.70, 9.32 31.27, 9.46 33.05 C 9.58 34.56, 9.04 36.23, 9.20 37.75 C 9.32 38.98, 9.90 40.12, 10.82 40.71 C 12.28 41.65, 14.62 41.23, 16.79 41.02 C 20.98 40.62, 24.56 41.03, 28.23 40.06 C 29.99 39.59, 31.76 38.81, 33.34 37.77 C 36.54 35.66, 38.89 32.49, 40.01 28.92 C 41.69 23.57, 40.62 17.31, 36.97 13.00 C 33.30 8.66, 27.01 6.30, 21.45 7.12 Z M 15.25 21 a 2.5 2.5 0 1 0 0.001 0 M 23.5 21 a 2.5 2.5 0 1 0 0.001 0 M 31.75 21 a 2.5 2.5 0 1 0 0.001 0"
          fill="currentColor"
        />
      </svg>
    );
  }
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none">
      <path
        d="M 21.45 7.12 C 15.94 7.94, 11.14 11.88, 8.66 17.05 C 7.01 20.51, 6.40 24.52, 7.66 28.01 C 8.27 29.70, 9.32 31.27, 9.46 33.05 C 9.58 34.56, 9.04 36.23, 9.20 37.75 C 9.32 38.98, 9.90 40.12, 10.82 40.71 C 12.28 41.65, 14.62 41.23, 16.79 41.02 C 20.98 40.62, 24.56 41.03, 28.23 40.06 C 29.99 39.59, 31.76 38.81, 33.34 37.77 C 36.54 35.66, 38.89 32.49, 40.01 28.92 C 41.69 23.57, 40.62 17.31, 36.97 13.00 C 33.30 8.66, 27.01 6.30, 21.45 7.12 Z"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="15.25" cy="23.5" r="2.2" fill="currentColor" />
      <circle cx="23.50" cy="23.5" r="2.2" fill="currentColor" />
      <circle cx="31.75" cy="23.5" r="2.2" fill="currentColor" />
    </svg>
  );
}

export function AppleDockBell({ size = 22, active = false }: { size?: number; active?: boolean }) {
  if (active) {
    return (
      <svg width={size} height={size} viewBox="0 0 48 48" fill="none">
        <path
          d="M 22.05 6.22 C 17.61 6.89, 13.52 10.25, 11.93 14.43 C 11.41 15.80, 11.16 17.25, 11.12 18.73 C 11.08 20.33, 11.30 21.96, 10.85 23.45 C 10.42 24.83, 9.42 26.10, 8.93 27.53 C 8.47 28.85, 8.46 30.31, 9.05 31.49 C 9.71 32.78, 11.11 33.72, 12.55 34.43 C 15.36 35.84, 18.30 36.41, 21.26 36.66 C 25.77 37.04, 30.35 36.69, 34.63 34.69 C 36.03 34.04, 37.40 33.21, 38.27 32.02 C 39.08 30.92, 39.46 29.52, 39.17 28.25 C 38.86 26.86, 37.73 25.62, 37.21 24.24 C 36.66 22.79, 36.79 21.20, 36.74 19.61 C 36.69 18.09, 36.49 16.59, 36.03 15.14 C 35.59 13.71, 34.90 12.33, 33.98 11.13 C 31.23 7.53, 26.47 5.55, 22.05 6.22 Z"
          fill="currentColor"
        />
        <path
          d="M 18.5 39.5 C 21.5 41.5, 25.5 41.5, 28.5 39.5"
          stroke="currentColor"
          strokeWidth="2.8"
          strokeLinecap="round"
          fill="none"
        />
      </svg>
    );
  }
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none">
      <path
        d="M 22.05 6.22 C 17.61 6.89, 13.52 10.25, 11.93 14.43 C 11.41 15.80, 11.16 17.25, 11.12 18.73 C 11.08 20.33, 11.30 21.96, 10.85 23.45 C 10.42 24.83, 9.42 26.10, 8.93 27.53 C 8.47 28.85, 8.46 30.31, 9.05 31.49 C 9.71 32.78, 11.11 33.72, 12.55 34.43 C 15.36 35.84, 18.30 36.41, 21.26 36.66 C 25.77 37.04, 30.35 36.69, 34.63 34.69 C 36.03 34.04, 37.40 33.21, 38.27 32.02 C 39.08 30.92, 39.46 29.52, 39.17 28.25 C 38.86 26.86, 37.73 25.62, 37.21 24.24 C 36.66 22.79, 36.79 21.20, 36.74 19.61 C 36.69 18.09, 36.49 16.59, 36.03 15.14 C 35.59 13.71, 34.90 12.33, 33.98 11.13 C 31.23 7.53, 26.47 5.55, 22.05 6.22 Z"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M 18.5 39.5 C 21.5 41.5, 25.5 41.5, 28.5 39.5"
        stroke="currentColor"
        strokeWidth="2.8"
        strokeLinecap="round"
        fill="none"
      />
    </svg>
  );
}

export function AppleDockGear({ size = 22, active = false }: { size?: number; active?: boolean }) {
  if (active) {
    return (
      <svg width={size} height={size} viewBox="0 0 48 48" fill="none">
        <path
          fillRule="evenodd"
          clipRule="evenodd"
          d="M 26.8538 42.3937 L 38.5862 35.6499 C 40.3619 34.6414 41.4400 32.7507 41.4400 30.7338 V 17.2462 C 41.4400 15.2293 40.3619 13.3386 38.5862 12.3301 L 26.8538 5.5863 C 25.0781 4.5779 22.9219 4.5779 21.1462 5.5863 L 9.4138 12.3301 C 7.6381 13.3386 6.5600 15.2293 6.5600 17.2462 V 30.7338 C 6.5600 32.7507 7.6381 34.6414 9.4138 35.6499 L 21.1462 42.3937 C 22.9219 43.4021 25.0781 43.4021 26.8538 42.3937 Z M 17.0034 24.0001 C 17.0034 20.2591 20.1942 17.1832 23.9886 17.1832 C 27.8692 17.1832 31.0600 20.2591 31.0600 24.0001 C 31.0600 27.7410 27.8692 30.7338 23.9886 30.7338 C 20.1079 30.7338 17.0034 27.7410 17.0034 24.0001 Z"
          fill="currentColor"
        />
      </svg>
    );
  }
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none">
      <path
        d="M41.3984 30.5999V17.3999C41.3984 15.2249 40.2734 13.2749 38.3984 12.1499L26.9984 5.6249C25.1234 4.5749 22.7984 4.5749 20.9234 5.6249L9.52344 12.2249C7.64844 13.2749 6.52344 15.2999 6.52344 17.4749V30.5999C6.52344 32.7749 7.64844 34.7249 9.52344 35.8499L20.9984 42.3749C22.8734 43.4249 25.1984 43.4249 27.0734 42.3749L38.4734 35.7749C40.2734 34.7249 41.3984 32.6999 41.3984 30.5999Z"
        stroke="currentColor"
        strokeWidth="2.8"
        strokeMiterlimit="10"
      />
      <circle cx="24" cy="24" r="6.375" stroke="currentColor" strokeWidth="2.8" />
    </svg>
  );
}

// --------------------------------------------------------------------------
// CONTEXT MENU ICONS (PREMIUM APPLE/OLED VECTOR ICONS)
// --------------------------------------------------------------------------

export function ContextMenuPlayNextIcon({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <polygon points="5 4 15 12 5 20 5 4" fill="currentColor" stroke="none" />
      <line x1="19" y1="5" x2="19" y2="19" strokeWidth="2.4" />
    </svg>
  );
}

export function ContextMenuQueueIcon({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <line x1="4" y1="6" x2="16" y2="6" />
      <line x1="4" y1="12" x2="16" y2="12" />
      <line x1="4" y1="18" x2="11" y2="18" />
      <line x1="18" y1="15" x2="18" y2="21" />
      <line x1="15" y1="18" x2="21" y2="18" />
    </svg>
  );
}

export function ContextMenuWaveIcon({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
      <line x1="4" y1="10" x2="4" y2="14" />
      <line x1="8" y1="6" x2="8" y2="18" />
      <line x1="12" y1="3" x2="12" y2="21" />
      <line x1="16" y1="7" x2="16" y2="17" />
      <line x1="20" y1="11" x2="20" y2="13" />
    </svg>
  );
}

export function ContextMenuPinIcon({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 17v5" />
      <path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V5a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1z" />
    </svg>
  );
}

export function ContextMenuShareIcon({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <line x1="22" y1="2" x2="11" y2="13" />
      <polygon points="22 2 15 22 11 13 2 9 22 2" fill="currentColor" stroke="none" opacity="0.15" />
      <polygon points="22 2 15 22 11 13 2 9 22 2" />
    </svg>
  );
}

export function ContextMenuDownloadIcon({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
      <polyline points="7 10 12 15 17 10" />
      <line x1="12" y1="15" x2="12" y2="3" />
    </svg>
  );
}

export function ContextMenuArtistIcon({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
      <circle cx="12" cy="7" r="4" />
    </svg>
  );
}

export function ServiceYandexWhiteIcon({ size = 22 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 22 22" fill="white">
      <path d="M21.79,8.39l-.09-.43-3.63-.63,2.11-2.85-.25-.27-3.1,1.49.39-3.95-.32-.18-1.89,3.19L12.91,0h-.37l.5,4.6L7.71.33l-.45.13,4.11,5.16L3.24,2.91l-.37.41,7.26,4.13L.11,8.29l-.11.62,10.41,1.13L1.73,17.22l.37.5,10.33-5.62-2.05,9.9h.63l3.96-9.31,2.41,7.29.43-.33-.99-7.41,3.76,4.27.25-.39-2.88-5.29,4.02,1.49.04-.45-3.6-2.66,3.4-.82Z"/>
    </svg>
  );
}

export function ServiceSoundCloudWhiteIcon({ size = 22 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="white">
      <path d="M11.56 8.87c-.24 0-.48.02-.71.07A4.87 4.87 0 0 0 6.1 4.5c-2.45 0-4.5 1.77-4.94 4.13A4.33 4.33 0 0 0 0 12.83c0 2.42 1.96 4.37 4.38 4.37h14.73c2.7 0 4.89-2.19 4.89-4.89 0-2.65-2.11-4.8-4.74-4.89a5.1 5.1 0 0 0-2.7.45z"/>
    </svg>
  );
}

export function ServiceVkWhiteIcon({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="white">
      <path d="M13.162 16.5c-4.453 0-6.985-3.048-7.091-8.118h2.228c.074 3.722 1.713 5.3 3.015 5.626V8.382h2.097v3.21c1.284-.138 2.607-1.602 3.064-3.21h2.097a5.973 5.973 0 0 1-2.825 3.99c1.787.828 3.328 2.508 3.868 4.128h-2.31c-.425-1.328-1.488-2.355-2.883-2.493v2.493h-1.26z" />
    </svg>
  );
}

export function ServiceYoutubeWhiteIcon({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="white">
      <circle cx="12" cy="12" r="9.5" strokeWidth="2" />
      <polygon points="10,8 16,12 10,16" fill="white" stroke="none" />
    </svg>
  );
}

export function ServiceSpotifyWhiteIcon({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="white">
      <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm4.59 14.42c-.18.29-.56.38-.85.2-2.34-1.43-5.28-1.75-8.75-.96-.33.07-.66-.13-.74-.46-.07-.33.13-.66.46-.74 3.8-.87 7.07-.5 9.68 1.1.29.19.38.57.2.86zm1.22-2.72c-.22.37-.7.48-1.07.25-2.68-1.65-6.76-2.12-9.93-1.16-.42.13-.85-.11-.98-.52-.13-.42.11-.85.52-.98 3.63-1.1 8.12-.57 11.2 1.33.37.23.49.71.26 1.08zm.11-2.83C14.74 8.91 9.44 8.73 6.36 9.66c-.49.15-1.02-.13-1.17-.62-.15-.49.13-1.02.62-1.17 3.56-1.08 9.42-.87 13.09 1.31.45.27.6.86.33 1.31-.27.44-.86.6-1.31.33z"/>
    </svg>
  );
}

export function ServiceAppleMusicWhiteIcon({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="white" aria-hidden="true">
      <path d="M16.365 1.43c0 1.14-.493 2.27-1.177 3.08-.744.9-1.99 1.57-2.987 1.57-.12 0-.23-.02-.3-.03-.01-.06-.04-.22-.04-.39 0-1.15.572-2.27 1.206-2.98.804-.94 2.142-1.64 3.248-1.68.03.13.05.28.05.43zm4.565 15.71c-.03.07-.463 1.58-1.518 3.12-.945 1.34-1.94 2.71-3.43 2.71-1.517 0-1.9-.88-3.63-.88-1.698 0-2.302.91-3.67.91-1.377 0-2.332-1.26-3.428-2.8-1.287-1.82-2.323-4.63-2.323-7.28 0-4.28 2.797-6.55 5.552-6.55 1.448 0 2.675.95 3.6.95.865 0 2.222-1.01 3.902-1.01.613 0 2.886.06 4.374 2.19-.13.09-2.383 1.37-2.383 4.19 0 3.26 2.854 4.42 2.955 4.45z" />
    </svg>
  );
}

export function SparkleBadgeIcon({ size = 20, className = "" }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" className={className}>
      <path
        d="M12 0.5L13.8 8.4L20.8 4L16.4 11L24 12L16.4 13L20.8 20L13.8 15.6L12 23.5L10.2 15.6L3.2 20L7.6 13L0 12L7.6 11L3.2 4L10.2 8.4L12 0.5Z"
        fill="white"
      />
    </svg>
  );
}

// --------------------------------------------------------------------------
// SERVICE ICONS FOR SEARCH DROPDOWN (IMAGE 2 MATCH)
// --------------------------------------------------------------------------

export function ServiceAllIcon({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <rect width="24" height="24" rx="5.5" fill="rgba(255,255,255,0.14)" />
      <rect x="5.5" y="5.5" width="5" height="5" rx="1.5" fill="#FFFFFF" />
      <rect x="13.5" y="5.5" width="5" height="5" rx="1.5" fill="#FFFFFF" />
      <rect x="5.5" y="13.5" width="5" height="5" rx="1.5" fill="#FFFFFF" />
      <rect x="13.5" y="13.5" width="5" height="5" rx="1.5" fill="#FFFFFF" />
    </svg>
  );
}

export function ServiceSoundCloudIcon({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="#ff5500">
      <path d="M11.56 8.87c-.24 0-.48.02-.71.07A4.87 4.87 0 0 0 6.1 4.5c-2.45 0-4.5 1.77-4.94 4.13A4.33 4.33 0 0 0 0 12.83c0 2.42 1.96 4.37 4.38 4.37h14.73c2.7 0 4.89-2.19 4.89-4.89 0-2.65-2.11-4.8-4.74-4.89a5.1 5.1 0 0 0-2.7.45z"/>
    </svg>
  );
}

export function ServiceYoutubeIcon({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <rect x="2" y="5.5" width="20" height="13" rx="4" fill="#FF0000" />
      <polygon points="10,8.5 16,12 10,15.5" fill="#FFFFFF" />
    </svg>
  );
}

export function ServiceVkIcon({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <rect width="24" height="24" rx="5.5" fill="#0077FF" />
      <path d="M13.162 16.5c-4.453 0-6.985-3.048-7.091-8.118h2.228c.074 3.722 1.713 5.3 3.015 5.626V8.382h2.097v3.21c1.284-.138 2.607-1.602 3.064-3.21h2.097a5.973 5.973 0 0 1-2.825 3.99c1.787.828 3.328 2.508 3.868 4.128h-2.31c-.425-1.328-1.488-2.355-2.883-2.493v2.493h-1.26z" fill="#FFFFFF" />
    </svg>
  );
}

export function ServiceYandexIcon({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 22 22" fill="none">
      <path fill="#FFBC0D" d="M21.79,8.39l-.09-.43-3.63-.63,2.11-2.85-.25-.27-3.1,1.49.39-3.95-.32-.18-1.89,3.19L12.91,0h-.37l.5,4.6L7.71.33l-.45.13,4.11,5.16L3.24,2.91l-.37.41,7.26,4.13L.11,8.29l-.11.62,10.41,1.13L1.73,17.22l.37.5,10.33-5.62-2.05,9.9h.63l3.96-9.31,2.41,7.29.43-.33-.99-7.41,3.76,4.27.25-.39-2.88-5.29,4.02,1.49.04-.45-3.6-2.66,3.4-.82Z"/>
    </svg>
  );
}

export function ServiceSpotifyIcon({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 304 304" fill="none">
      <path d="M152 0C67.925 0 0 68.1007 0 152C0 236.075 68.1007 304 152 304C236.075 304 304 235.899 304 152C304 68.1007 235.899 0 152 0ZM221.73 219.374C219.008 223.915 213.194 225.183 208.653 222.462C172.876 200.669 128.022 195.766 74.9883 207.751C69.9057 208.843 64.8232 205.756 63.7308 200.673C62.6382 195.591 65.7257 190.508 70.8083 189.416C128.739 176.163 178.491 181.787 218.448 206.307C219.524 206.948 220.463 207.796 221.21 208.801C221.958 209.806 222.499 210.95 222.803 212.165C223.106 213.381 223.167 214.644 222.98 215.883C222.794 217.122 222.364 218.311 221.716 219.383L221.73 219.374ZM240.255 177.968C236.807 183.597 229.539 185.236 223.915 181.958C183.055 156.897 120.764 149.635 72.4613 164.16C66.1058 165.975 59.5698 162.526 57.7505 156.351C55.936 149.995 59.3845 143.46 65.74 141.64C120.944 124.935 189.592 132.924 236.626 161.799C242.074 165.067 243.704 172.33 240.26 177.964L240.255 177.968ZM241.889 134.743C192.855 105.688 112.043 102.966 65.189 117.13C57.741 119.491 49.7515 115.135 47.3908 107.687C45.03 100.239 49.3857 92.2497 56.8338 89.889C110.59 73.549 199.937 76.8122 256.239 110.229C262.96 114.218 265.135 122.939 261.141 129.656C257.507 136.558 248.61 138.738 241.889 134.738V134.743Z" fill="#1ED760"/>
    </svg>
  );
}

export function ServiceZvukIcon({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="#00c970">
      <path d="M11.8014 0C8.33376 0 6.5777 0.467176 5.1834 1.04623C3.30849 1.82416 1.82013 3.31685 1.04392 5.19487C0.466145 6.59226 0 8.35219 0 11.8286C0 15.3049 0.466145 17.0638 1.04392 18.4623C1.82013 20.3413 3.30952 21.833 5.1834 22.6109C6.57874 23.19 8.33376 23.6561 11.8014 23.6561C15.2691 23.6561 17.0251 23.1889 18.4205 22.6109C20.2954 21.833 21.7837 20.3403 22.56 18.4623C23.1377 17.0638 23.6028 15.3049 23.6028 11.8286C23.6028 8.35219 23.1367 6.59329 22.56 5.19487C21.7837 3.31581 20.2943 1.82416 18.4205 1.04623C17.0262 0.467176 15.2701 0 11.8014 0ZM6.36065 3.89279C7.31568 3.49605 8.66037 3.0817 11.8025 3.0817C14.9456 3.0817 16.2892 3.49605 17.2443 3.89279C18.3647 4.35789 19.2556 5.25081 19.7207 6.37472C20.1166 7.33187 20.53 8.67953 20.53 11.8286C20.53 14.9776 20.1166 16.3253 19.7207 17.2824C19.515 17.7796 19.2267 18.2313 18.8711 18.6218C18.7471 18.7575 18.6716 18.8393 18.6127 18.889C18.5858 18.8041 18.5641 18.6746 18.53 18.4633C17.4272 11.6059 12.0247 6.19241 5.1834 5.08714C4.97255 5.05296 4.84336 5.03121 4.7586 5.00427C4.80822 4.94523 4.88987 4.86961 5.02527 4.74531C5.41389 4.38897 5.86557 4.09996 6.36169 3.89382L6.36065 3.89279ZM4.70279 4.98045H4.70072V4.97941H4.70176L4.70279 4.98045ZM3.34983 8.17817C3.36844 8.07665 3.37981 8.02279 3.39118 7.98653C3.42942 7.98446 3.48523 7.98861 3.58962 7.99689C10.0133 8.48168 15.1419 13.6206 15.6257 20.0596C15.6339 20.1642 15.637 20.2201 15.636 20.2584C15.5998 20.2698 15.5461 20.2802 15.4448 20.2999C14.8515 20.4128 14.1187 20.5019 13.1802 20.5454C13.0624 20.5506 12.9973 20.5537 12.9528 20.5506C12.9394 20.5029 12.9301 20.4335 12.9125 20.3082C12.2128 15.3453 8.29552 11.4194 3.34363 10.7181C3.21857 10.7005 3.15035 10.6901 3.10281 10.6777C3.09971 10.6321 3.10281 10.5679 3.10798 10.4498C3.15139 9.50926 3.24027 8.77483 3.35293 8.18024L3.34983 8.17817ZM3.16379 14.0971C3.15139 13.95 3.14415 13.8661 3.14622 13.8091C3.201 13.8133 3.27955 13.8288 3.41805 13.8568C6.60458 14.5177 9.11618 17.0338 9.77664 20.2284C9.80558 20.3672 9.82108 20.447 9.82418 20.5019C9.76733 20.5039 9.68361 20.4977 9.53684 20.4843C7.93376 20.3413 7.04902 20.0492 6.35962 19.7623C5.23922 19.2972 4.34827 18.4042 3.88316 17.2803C3.59686 16.5894 3.30539 15.7017 3.16276 14.095L3.16379 14.0971Z" />
    </svg>
  );
}

export function ServiceAppleIcon({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="#fa2d48">
      <path d="M18.71 19.5c-.83 1.24-1.71 2.45-3.05 2.47-1.34.03-1.77-.79-3.29-.79-1.53 0-2 .77-3.27.82-1.31.05-2.3-1.32-3.14-2.53C4.25 17 2.94 12.45 4.7 9.39c.87-1.52 2.43-2.48 4.12-2.51 1.28-.02 2.5.87 3.29.87.78 0 2.26-1.07 3.81-.91.65.03 2.47.26 3.64 1.98-.09.06-2.17 1.28-2.15 3.81.03 3.02 2.65 4.03 2.68 4.04-.03.07-.42 1.44-1.38 2.83M15.97 6.87c.66-.82 1.11-1.96.99-3.1-.96.04-2.11.64-2.79 1.44-.59.69-1.12 1.83-.98 2.94 1.07.08 2.15-.55 2.78-1.28z"/>
    </svg>
  );
}



export function ServiceQobuzIcon({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <path d="M12 3.25A8.75 8.75 0 1 0 20.75 12a8.76 8.76 0 0 0-8.75-8.75Zm0 3.1a5.65 5.65 0 1 1-5.65 5.65A5.66 5.66 0 0 1 12 6.35Z" fill="#FFFFFF"/>
      <path d="M14.8 14.8 21 21" stroke="#FFFFFF" strokeWidth="2.7" strokeLinecap="round"/>
    </svg>
  );
}

export function ServiceDeezerIcon({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="#A238FF">
      <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/>
    </svg>
  );
}

export function ServiceTidalIcon({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="#00FFFF">
      <path d="M6 3L9 6L6 9L3 6L6 3ZM12 3L15 6L12 9L9 6L12 3ZM18 3L21 6L18 9L15 6L18 3ZM12 9L15 12L12 15L9 12L12 9ZM6 15L9 18L6 21L3 18L6 15ZM12 15L15 18L12 21L9 18L12 15ZM18 15L21 18L18 21L15 18L18 15Z"/>
    </svg>
  );
}

// --------------------------------------------------------------------------
// SEARCH FILTER PILLS ICONS (IMAGE 1 MATCH)
// --------------------------------------------------------------------------

export function SearchFilterAllIcon({ size = 15 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="11" cy="11" r="8"/>
      <line x1="21" y1="21" x2="16.65" y2="16.65"/>
    </svg>
  );
}

export function SearchFilterTracksIcon({ size = 15 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M9 18V5l12-2v13" />
      <circle cx="6" cy="18" r="3" />
      <circle cx="18" cy="16" r="3" />
    </svg>
  );
}

export function SearchFilterPlaylistsIcon({ size = 15 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <line x1="8" y1="6" x2="21" y2="6"/>
      <line x1="8" y1="12" x2="21" y2="12"/>
      <line x1="8" y1="18" x2="21" y2="18"/>
      <polyline points="3 6 4 7 6 5"/>
      <polyline points="3 12 4 13 6 11"/>
      <polyline points="3 18 4 19 6 17"/>
    </svg>
  );
}

export function SearchFilterAlbumsIcon({ size = 15 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="9"/>
      <circle cx="12" cy="12" r="3"/>
      <line x1="12" y1="3" x2="12" y2="5"/>
      <line x1="12" y1="19" x2="12" y2="21"/>
    </svg>
  );
}

export function SearchFilterArtistsIcon({ size = 15 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/>
      <circle cx="9" cy="7" r="4"/>
      <path d="M23 21v-2a4 4 0 0 0-3-3.87"/>
      <path d="M16 3.13a4 4 0 0 1 0 7.75"/>
    </svg>
  );
}

import React, { Component, ErrorInfo, ReactNode } from "react";
import ReactDOM from "react-dom/client";
import "@fontsource/inter/400.css";
import "@fontsource/inter/500.css";
import "@fontsource/inter/600.css";
import "@fontsource/inter/700.css";
import "@fontsource/inter/800.css";
import App from "./App";
import { profileStore } from "./services/profileStore";
import { loadAccountPreferences } from "./services/playerPreferences";
import { discordRpc } from "./services/discordRpc";
import { audioPlayer } from "./services/audioPlayer";
import { clearShareUrlParams, parseShareUrl } from "./services/shareLink";
import { ShareTrackView } from "./components/ShareTrackView";
import { initSmoothButtonWidths } from "./utils/smoothButtons";
import "./utils/overflowMarquee.css";
import { initOverflowMarquee } from "./utils/overflowMarquee";

initSmoothButtonWidths();
initOverflowMarquee();

window.addEventListener("vite:preloadError", () => {
  window.location.reload();
});

const stripNativeTitles = (target: EventTarget | null) => {
  let node = target instanceof Element ? target : null;
  while (node) {
    if (node.hasAttribute("title")) node.removeAttribute("title");
    node = node.parentElement;
  }
};
window.addEventListener("pointerover", (e) => stripNativeTitles(e.target), { capture: true, passive: true });
window.addEventListener("mouseover", (e) => stripNativeTitles(e.target), { capture: true, passive: true });
window.addEventListener("focusin", (e) => stripNativeTitles(e.target), { capture: true, passive: true });

let mountedAccount = profileStore.getAccountId();
profileStore.subscribe(() => {
  const id = profileStore.getAccountId();
  if (id === mountedAccount) return;
  mountedAccount = id;
  discordRpc.loadAccount();
  loadAccountPreferences();
  audioPlayer.switchAccount();
});

const MAINTENANCE_MODE = false;
const MAINTENANCE_MESSAGE = "братаны, погодите пока что тех.работы идут, сообщу по готовности";

function MaintenanceGate() {
  React.useEffect(() => {
    const splash = document.querySelector<HTMLElement>(".soundy-startup");
    if (splash) splash.remove();
  }, []);

  return (
    <div
      data-tauri-drag-region
      style={{
        position: "fixed",
        inset: 0,
        display: "grid",
        placeItems: "center",
        padding: "24px",
        background: "#080808",
        color: "#f5f5f5",
        fontFamily: "Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
        userSelect: "none",
      }}
    >
      <div
        style={{
          maxWidth: "440px",
          width: "100%",
          padding: "32px 28px",
          borderRadius: "24px",
          background: "#121212",
          border: "1px solid rgba(255, 255, 255, 0.08)",
          textAlign: "center",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          gap: "16px",
        }}
      >
        <img
          src={`${import.meta.env.BASE_URL}assets/nav_logo_hires.png`}
          alt="Soundy"
          width={52}
          height={52}
          style={{ objectFit: "contain" }}
        />
        <h1 style={{ margin: 0, fontSize: "20px", fontWeight: 700, letterSpacing: "-0.02em" }}>
          Технические работы
        </h1>
        <p style={{ margin: 0, fontSize: "15px", lineHeight: 1.5, color: "rgba(255, 255, 255, 0.78)" }}>
          «{MAINTENANCE_MESSAGE}»
        </p>
      </div>
    </div>
  );
}

function AccountApp() {
  if (MAINTENANCE_MODE) return <MaintenanceGate />;
  const [sharePayload, setSharePayload] = React.useState(() => parseShareUrl());
  const id = React.useSyncExternalStore(profileStore.subscribe, profileStore.getAccountId);
  const [ready, setReady] = React.useState(false);
  React.useEffect(() => {
    if (!sharePayload) return;
    const splash = document.querySelector<HTMLElement>(".soundy-startup");
    if (splash) splash.remove();
  }, [sharePayload]);
  React.useEffect(() => {
    let mounted = true;
    void profileStore.restore().finally(() => { if (mounted) setReady(true); });
    window.addEventListener("online", profileStore.refresh);
    window.addEventListener("focus", profileStore.refresh);
    return () => {
      mounted = false;
      window.removeEventListener("online", profileStore.refresh);
      window.removeEventListener("focus", profileStore.refresh);
    };
  }, []);
  React.useEffect(() => {
    if (!ready) return;
    const splash = document.querySelector<HTMLElement>(".soundy-startup");
    if (!splash || splash.dataset.leaving) return;
    splash.dataset.leaving = "1";

    let done = false;
    let rafId = 0;
    let timerId = 0;

    const cleanup = (target?: HTMLElement | null) => {
      if (done) return;
      done = true;
      if (target) target.style.opacity = "";
      splash.remove();
    };

    rafId = window.requestAnimationFrame(() => {
      const target = document.querySelector<HTMLImageElement>(".dock-logo-img");
      const targetRect = target?.getBoundingClientRect();
      const splashLogo = splash.querySelector<HTMLElement>("img");
      const logoRect = splashLogo?.getBoundingClientRect();
      const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

      if (
        !reducedMotion &&
        target &&
        targetRect &&
        targetRect.width > 0 &&
        targetRect.height > 0 &&
        splashLogo &&
        logoRect &&
        logoRect.width > 0
      ) {
        const dx = targetRect.left + targetRect.width / 2 - (logoRect.left + logoRect.width / 2);
        const dy = targetRect.top + targetRect.height / 2 - (logoRect.top + logoRect.height / 2);
        const scale = targetRect.width / logoRect.width;

        target.style.opacity = "0";
        splash.classList.add("is-leaving");
        splashLogo.style.willChange = "transform";
        splashLogo.style.transition = "transform 0.56s cubic-bezier(0.22, 1, 0.36, 1)";
        splashLogo.style.transform = `translate3d(${dx}px, ${dy}px, 0) scale(${scale})`;

        timerId = window.setTimeout(() => {
          target.style.opacity = "";
          window.setTimeout(() => cleanup(), 40);
        }, 560);
      } else {
        splash.classList.add("is-fade-out");
        timerId = window.setTimeout(() => cleanup(target), 260);
      }
    });

    return () => {
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(timerId);
    };
  }, [ready]);

  if (sharePayload) {
    return (
      <ShareTrackView
        payload={sharePayload}
        onOpenApp={(track) => {
          clearShareUrlParams();
          setSharePayload(null);
          void audioPlayer.playTrack(track, [track], 0);
        }}
      />
    );
  }

  return ready ? <App key={id} /> : null;
}

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    error: null,
  };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error("Uncaught error:", error, errorInfo);
  }

  public render() {
    if (this.state.hasError) {
      return (
        <div style={{
          padding: 32,
          color: "#fff",
          background: "#080808",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          fontFamily: "Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
          textAlign: "center"
        }}>
          <h2 style={{ marginBottom: 16, fontSize: 20 }}>Произошла ошибка при загрузке интерфейса</h2>
          <pre style={{
            background: "#161616",
            padding: 16,
            borderRadius: 12,
            color: "#ff5252",
            maxWidth: "85%",
            overflow: "auto",
            marginBottom: 20,
            fontSize: 13,
            lineHeight: 1.5,
            border: "1px solid rgba(255,255,255,0.08)"
          }}>
            {this.state.error?.message || "Unknown error"}
          </pre>
          <button
            onClick={() => window.location.reload()}
            style={{
              padding: "10px 24px",
              borderRadius: 20,
              border: "none",
              background: "#ffffff",
              color: "#000000",
              fontWeight: 600,
              cursor: "pointer"
            }}
          >
            Перезагрузить приложение
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <ErrorBoundary>
      <AccountApp />
    </ErrorBoundary>
  </React.StrictMode>
);

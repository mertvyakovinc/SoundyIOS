import React, { useState } from "react";
import "./SettingsView.css";
import { discordRpc } from "../services/discordRpc";
import { musicApi } from "../services/musicApi";
import { audioPlayer } from "../services/audioPlayer";
import { profileStore } from "../services/profileStore";

interface SettingsViewProps {
  onBack: () => void;
  onOpenAuth?: () => void;
}

type SettingsTab = "appearance" | "player" | "queue" | "custom" | "audio";

export const SettingsView: React.FC<SettingsViewProps> = ({ onBack, onOpenAuth }) => {
  // Navigation
  const [activeTab, setActiveTab] = useState<SettingsTab>("appearance");

  // === ВИД (Appearance) State ===
  const [activeTheme, setActiveTheme] = useState<"dark" | "light" | "system">("dark");
  const [activeAccent, setActiveAccent] = useState<string>("default");
  const [adaptiveTheme, setAdaptiveTheme] = useState<boolean>(false);
  const [activePalette, setActivePalette] = useState<string>("amoled");
  const [fontCategory, setFontCategory] = useState<string>("system");
  const [activeFont, setActiveFont] = useState<string>("Inter");
  const [fontWeightSlider, setFontWeightSlider] = useState<number>(600);
  const [fontWeightPill, setFontWeightPill] = useState<string>("auto");
  const [systemFontEnabled, setSystemFontEnabled] = useState<boolean>(false);
  const [fontSize, setFontSize] = useState<string>("16");
  const [activeRadius, setActiveRadius] = useState<number>(3);
  const [windowControlStyle, setWindowControlStyle] = useState<string>("windows");
  const [scaleWindow, setScaleWindow] = useState<string>("100%");
  const [scaleFullscreen, setScaleFullscreen] = useState<string>("100%");
  const [interfaceScale, setInterfaceScale] = useState<number>(100);
  const [tabPosition, setTabPosition] = useState<string>("left");
  const [tabStyle, setTabStyle] = useState<string>("default");
  const [searchStyle, setSearchStyle] = useState<string>("top");
  const [adaptTabs, setAdaptTabs] = useState<boolean>(false);
  const [hideInactive, setHideInactive] = useState<boolean>(false);
  const [sidebarPlaylists, setSidebarPlaylists] = useState<boolean>(false);

  // === ПЛЕЕР (Player) State ===
  const [playerStyle, setPlayerStyle] = useState<string>("default");
  const [titleAlignment, setTitleAlignment] = useState<string>("center");
  const [artistAvatars, setArtistAvatars] = useState<boolean>(false);
  const [visualizerType, setVisualizerType] = useState<string>("none");
  const [sliderType, setSliderType] = useState<string>("normal");
  const [canvasEnabled, setCanvasEnabled] = useState<boolean>(false);
  const [coverPosition, setCoverPosition] = useState<string>("left");
  const [coverInCover, setCoverInCover] = useState<boolean>(false);

  // === ОЧЕРЕДЬ (Queue) State ===
  const [restoreOnStart, setRestoreOnStart] = useState<string>("none");
  const [showQueue, setShowQueue] = useState<boolean>(false);
  const [previewNextTrack, setPreviewNextTrack] = useState<boolean>(false);
  const [queuePosition, setQueuePosition] = useState<string>("bottom");
  const [queueViewStyle, setQueueViewStyle] = useState<string>("compact");
  const [continueQueue, setContinueQueue] = useState<boolean>(true);
  const [addNextTracks, setAddNextTracks] = useState<boolean>(true);

  // === ЗВУК И СИСТЕМА (Functional State) ===
  const [discordRpcEnabled, setDiscordRpcEnabled] = useState(discordRpc.getEnabled());
  const [musixmatchEnabled, setMusixmatchEnabled] = useState(musicApi.isMusixmatchEnabled());
  const [crossfade, setCrossfade] = useState(3);
  const [normalizeVolume, setNormalizeVolume] = useState(true);
  const [audioQuality, setAudioQuality] = useState<"4k" | "1411k" | "320k">(() => audioPlayer.getAudioQuality());

  const handleQualityChange = (q: "4k" | "1411k" | "320k") => {
    setAudioQuality(q);
    audioPlayer.setAudioQuality(q);
  };

  const handleToggleDiscord = (val: boolean) => {
    setDiscordRpcEnabled(val);
    discordRpc.setEnabled(val);
  };

  const navItems = [
    {
      id: "appearance" as SettingsTab,
      title: "Оформление",
      subtitle: "Темы, акценты, шрифты",
      icon: (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <circle cx="12" cy="12" r="10" />
          <path d="M12 2a10 10 0 0 1 10 10" />
          <path d="M12 18a6 6 0 0 0 0-12" />
        </svg>
      ),
    },
    {
      id: "player" as SettingsTab,
      title: "Плеер",
      subtitle: "Стили, обложки, спектр",
      icon: (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <circle cx="12" cy="12" r="10" />
          <polygon points="10 8 16 12 10 16 10 8" />
        </svg>
      ),
    },
    {
      id: "queue" as SettingsTab,
      title: "Очередь",
      subtitle: "Порядок и автоплей",
      icon: (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <line x1="8" y1="6" x2="21" y2="6" />
          <line x1="8" y1="12" x2="21" y2="12" />
          <line x1="8" y1="18" x2="21" y2="18" />
          <line x1="3" y1="6" x2="3.01" y2="6" />
          <line x1="3" y1="12" x2="3.01" y2="12" />
          <line x1="3" y1="18" x2="3.01" y2="18" />
        </svg>
      ),
    },
    {
      id: "custom" as SettingsTab,
      title: "Кастомизация",
      subtitle: "Фоны, курсоры, пресеты",
      icon: (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83" />
        </svg>
      ),
    },
    {
      id: "audio" as SettingsTab,
      title: "Звук и система",
      subtitle: "Качество, аккаунт, сеть",
      icon: (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
          <path d="M19.07 4.93a10 10 0 0 1 0 14.14M15.54 8.46a5 5 0 0 1 0 7.07" />
        </svg>
      ),
    },
  ];

  const accents = [
    { id: "default", name: "По умолчанию", color: "#8e8e93" },
    { id: "blue", name: "Синий", color: "#3b82f6" },
    { id: "red", name: "Красный", color: "#ef4444" },
    { id: "green", name: "Зелёный", color: "#22c55e" },
    { id: "purple", name: "Фиолетовый", color: "#a855f7" },
    { id: "orange", name: "Оранжевый", color: "#f97316" },
    { id: "cyan", name: "Голубой", color: "#06b6d4" },
    { id: "pink", name: "Розовый", color: "#ec4899" },
    { id: "yellow", name: "Жёлтый", color: "#eab308" },
    { id: "teal", name: "Бирюзовый", color: "#14b8a6" },
  ];

  const palettes = [
    { id: "track", name: "Под трек", line1: "#555", line2: "#777" },
    { id: "neutral", name: "Neutral", line1: "#888", line2: "#555" },
    { id: "amoled", name: "AMOLED", line1: "#ffffff", line2: "#333" },
    { id: "crimson", name: "Crimson", line1: "#e11d48", line2: "#666" },
    { id: "nord", name: "Nord", line1: "#88c0d0", line2: "#4c566a" },
  ];

  const fonts = [
    { id: "std", name: "Стандартный", family: "system-ui" },
    { id: "Inter", name: "Inter", family: "'Inter', sans-serif" },
    { id: "Arial", name: "Arial", family: "Arial, sans-serif" },
    { id: "Segoe", name: "Segoe UI", family: "'Segoe UI', sans-serif" },
  ];

  const radii = [
    { id: 1, radius: "4px" },
    { id: 2, radius: "8px" },
    { id: 3, radius: "14px" },
    { id: 4, radius: "20px" },
    { id: 5, radius: "30px" },
  ];

  const sectionMeta: Record<SettingsTab, { kicker: string; description: string }> = {
    appearance: {
      kicker: "Интерфейс",
      description: "Тема, типографика и плотность интерфейса.",
    },
    player: {
      kicker: "Воспроизведение",
      description: "Внешний вид плеера, обложки и визуализация.",
    },
    queue: {
      kicker: "Следующие треки",
      description: "Поведение очереди и непрерывное воспроизведение.",
    },
    custom: {
      kicker: "Персонализация",
      description: "Локальные медиа, слоты оформления и пресеты.",
    },
    audio: {
      kicker: "Приложение",
      description: "Качество звука, профиль, интеграции и обновления.",
    },
  };

  const activeNavItem = navItems.find((item) => item.id === activeTab) ?? navItems[0];
  const activeSectionIndex = navItems.findIndex((item) => item.id === activeTab) + 1;

  return (
    <div className="view-content settings-view">
      <div className="settings-view-wrapper">
        <header className="settings-header">
          <button className="settings-back-button" onClick={onBack} aria-label="Вернуться назад">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <polyline points="15 18 9 12 15 6" />
            </svg>
          </button>
          <div className="settings-heading">
            <span className="settings-kicker">Soundy Desktop</span>
            <h1 className="settings-main-title">Настройки</h1>
            <p>Настрой интерфейс, воспроизведение и звук под себя.</p>
          </div>
          <span className="settings-progress" aria-label={`Раздел ${activeSectionIndex} из ${navItems.length}`}>
            {String(activeSectionIndex).padStart(2, "0")} <i>/</i> {String(navItems.length).padStart(2, "0")}
          </span>
        </header>

        <div className="settings-layout">
          {/* Navigation Sidebar Rail */}
          <nav className="settings-sidebar" aria-label="Категории настроек">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`settings-sidebar-item ${activeTab === item.id ? "active" : ""}`}
                onClick={() => setActiveTab(item.id)}
                aria-pressed={activeTab === item.id}
              >
                <div className="sidebar-item-icon-box">{item.icon}</div>
                <div className="sidebar-item-info">
                  <span className="sidebar-item-title">{item.title}</span>
                  <span className="sidebar-item-subtitle">{item.subtitle}</span>
                </div>
              </button>
            ))}
          </nav>

          {/* Content Pane */}
          <main className="settings-content-area" aria-labelledby="settings-section-title">
            <header className="settings-section-header">
              <span>{sectionMeta[activeTab].kicker}</span>
              <h2 id="settings-section-title">{activeNavItem.title}</h2>
              <p>{sectionMeta[activeTab].description}</p>
            </header>
            {/* =========================================================================
                TAB 1: ОФОРМЛЕНИЕ (Appearance)
               ========================================================================= */}
            {activeTab === "appearance" && (
              <div className="settings-group">
                {/* 1.1 ТЕМА */}
                <div className="settings-block">
                  <div className="settings-item-header">
                    <div className="settings-item-text">
                      <span className="settings-item-title">Тема</span>
                      <p className="settings-item-sub">Тёмный, светлый или системный режим</p>
                    </div>
                    <div className="settings-pills-row">
                      <button
                        type="button"
                        className={`settings-pill-option ${activeTheme === "dark" ? "active" : ""}`}
                        onClick={() => setActiveTheme("dark")}
                      >
                        Тёмная
                      </button>
                      <button
                        type="button"
                        className={`settings-pill-option ${activeTheme === "light" ? "active" : ""}`}
                        onClick={() => setActiveTheme("light")}
                      >
                        Светлая
                      </button>
                      <button
                        type="button"
                        className={`settings-pill-option ${activeTheme === "system" ? "active" : ""}`}
                        onClick={() => setActiveTheme("system")}
                      >
                        Системная
                      </button>
                    </div>
                  </div>

                  {/* Theme Mockup Cards */}
                  <div className="settings-theme-grid">
                    <div
                      className={`settings-theme-card ${activeTheme === "dark" ? "active" : ""}`}
                      onClick={() => setActiveTheme("dark")}
                    >
                      <div className="settings-theme-preview-box theme-mock-dark">
                        <div className="theme-mock-sidebar">
                          <div className="theme-mock-dot" />
                          <div className="theme-mock-dot" />
                          <div className="theme-mock-dot" />
                        </div>
                        <div className="theme-mock-content">
                          <div className="theme-mock-bar-long" />
                          <div className="theme-mock-bar-short" />
                        </div>
                        {activeTheme === "dark" && (
                          <div className="theme-badge-check">
                            <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3">
                              <polyline points="20 6 9 17 4 12" />
                            </svg>
                          </div>
                        )}
                      </div>
                      <div className="settings-theme-card-caption">
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                          <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
                        </svg>
                        Тёмная
                      </div>
                    </div>

                    <div
                      className={`settings-theme-card ${activeTheme === "light" ? "active" : ""}`}
                      onClick={() => setActiveTheme("light")}
                    >
                      <div className="settings-theme-preview-box theme-mock-light">
                        <div className="theme-mock-sidebar">
                          <div className="theme-mock-dot" />
                          <div className="theme-mock-dot" />
                          <div className="theme-mock-dot" />
                        </div>
                        <div className="theme-mock-content">
                          <div className="theme-mock-bar-long" />
                          <div className="theme-mock-bar-short" />
                        </div>
                        {activeTheme === "light" && (
                          <div className="theme-badge-check">
                            <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3">
                              <polyline points="20 6 9 17 4 12" />
                            </svg>
                          </div>
                        )}
                      </div>
                      <div className="settings-theme-card-caption">
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                          <circle cx="12" cy="12" r="5" />
                          <line x1="12" y1="1" x2="12" y2="3" />
                          <line x1="12" y1="21" x2="12" y2="23" />
                          <line x1="4.22" y1="4.22" x2="5.64" y2="5.64" />
                          <line x1="18.36" y1="18.36" x2="19.78" y2="19.78" />
                          <line x1="1" y1="12" x2="3" y2="12" />
                          <line x1="21" y1="12" x2="23" y2="12" />
                          <line x1="4.22" y1="19.78" x2="5.64" y2="18.36" />
                          <line x1="18.36" y1="5.64" x2="19.78" y2="4.22" />
                        </svg>
                        Светлая
                      </div>
                    </div>

                    <div
                      className={`settings-theme-card ${activeTheme === "system" ? "active" : ""}`}
                      onClick={() => setActiveTheme("system")}
                    >
                      <div className="settings-theme-preview-box theme-mock-system">
                        <div className="theme-mock-sidebar">
                          <div className="theme-mock-dot" />
                          <div className="theme-mock-dot" />
                          <div className="theme-mock-dot" />
                        </div>
                        <div className="theme-mock-content">
                          <div className="theme-mock-bar-long" />
                          <div className="theme-mock-bar-short" />
                        </div>
                        {activeTheme === "system" && (
                          <div className="theme-badge-check">
                            <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3">
                              <polyline points="20 6 9 17 4 12" />
                            </svg>
                          </div>
                        )}
                      </div>
                      <div className="settings-theme-card-caption">
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                          <rect x="2" y="3" width="20" height="14" rx="2" ry="2" />
                          <line x1="8" y1="21" x2="16" y2="21" />
                          <line x1="12" y1="17" x2="12" y2="21" />
                        </svg>
                        Системная
                      </div>
                    </div>
                  </div>
                </div>

                {/* 1.2 АКЦЕНТНЫЙ ЦВЕТ (10 Color Cards) */}
                <div className="settings-block">
                  <div className="settings-item-text">
                    <span className="settings-item-title">Акцентный цвет</span>
                    <p className="settings-item-sub">Выберите акцентный оттенок для подсветки элементов</p>
                  </div>

                  <div className="settings-accents-grid">
                    {accents.map((acc) => (
                      <button
                        key={acc.id}
                        type="button"
                        className={`settings-accent-card ${activeAccent === acc.id ? "active" : ""}`}
                        onClick={() => setActiveAccent(acc.id)}
                        aria-pressed={activeAccent === acc.id}
                      >
                        <div className="accent-card-preview">
                          <div className="accent-card-sidebar">
                            <div
                              style={{
                                width: 6,
                                height: 6,
                                borderRadius: "50%",
                                background: acc.color,
                              }}
                            />
                            <div
                              style={{
                                width: 6,
                                height: 6,
                                borderRadius: "50%",
                                background: "rgba(255,255,255,0.2)",
                              }}
                            />
                          </div>
                          <div className="accent-card-content">
                            <div
                              style={{
                                height: 5,
                                width: "80%",
                                borderRadius: 3,
                                background: acc.color,
                              }}
                            />
                            <div
                              style={{
                                height: 5,
                                width: "50%",
                                borderRadius: 3,
                                background: "rgba(255,255,255,0.2)",
                              }}
                            />
                          </div>
                          {activeAccent === acc.id && (
                            <div className="theme-badge-check" style={{ width: 16, height: 16, top: 6, right: 6 }}>
                              <svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3">
                                <polyline points="20 6 9 17 4 12" />
                              </svg>
                            </div>
                          )}
                        </div>
                        <div className="accent-card-strip" style={{ background: acc.color }} />
                        <div className="accent-card-label">{acc.name}</div>
                      </button>
                    ))}
                  </div>

                  <div className="settings-item-spacer" />

                  {/* Адаптивная тема приложения */}
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
                      <div
                        style={{
                          width: 40,
                          height: 40,
                          borderRadius: 12,
                          background: "rgba(255, 255, 255, 0.06)",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          color: "#ffffff",
                        }}
                      >
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                          <path d="M19 11l-8-8-8.6 8.6a2 2 0 0 0 0 2.8l5.2 5.2c.8.8 2 .8 2.8 0L19 11z" />
                          <path d="M5 2l5 5" />
                          <path d="M2 13h15" />
                          <path d="M22 20a2 2 0 1 1-4 0c0-1.6 1.7-2.4 2-4 .3 1.6 2 2.4 2 4z" />
                        </svg>
                      </div>
                      <div>
                        <span className="settings-item-title">Адаптивная тема приложения</span>
                        <p className="settings-item-sub">Автоматически подстраивать акцент под обложку активного трека</p>
                      </div>
                    </div>
                    <label className="settings-switch">
                      <input
                        type="checkbox"
                        checked={adaptiveTheme}
                        onChange={(e) => setAdaptiveTheme(e.target.checked)}
                      />
                      <span className="settings-slider round"></span>
                    </label>
                  </div>
                </div>

                {/* 1.3 ГОТОВЫЕ ПАЛИТРЫ / ЦВЕТ & ПРОЗРАЧНОСТЬ */}
                <div className="settings-block">
                  <div className="settings-item-text">
                    <span className="settings-item-title">Цветовая палитра</span>
                    <p className="settings-item-sub">Готовые цветовые схемы и настройка прозрачности фона</p>
                  </div>

                  <div className="settings-palette-row">
                    {palettes.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        className={`settings-palette-card ${activePalette === p.id ? "active" : ""}`}
                        onClick={() => setActivePalette(p.id)}
                        aria-pressed={activePalette === p.id}
                      >
                        <div className="palette-mock-box">
                          <div className="palette-mock-line" style={{ background: p.line1, width: "70%" }} />
                          <div className="palette-mock-line" style={{ background: p.line2, width: "45%" }} />
                        </div>
                        <span className="palette-card-name">{p.name}</span>
                      </button>
                    ))}
                  </div>

                  <div className="settings-item-spacer" />

                  {/* Прозрачность */}
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                    <div>
                      <span className="settings-item-title">Стекло и прозрачность</span>
                      <p className="settings-item-sub">Стекло включается автоматически при установке своего фона</p>
                    </div>
                    <button type="button" className="settings-pill-btn">Выбрать</button>
                  </div>
                </div>

                {/* 1.4 ТЕКСТ & НАСТРОЙКИ ШРИФТА */}
                <div className="settings-block">
                  <h2 className="settings-group-title">Типографика</h2>

                  {/* Шрифт */}
                  <div className="settings-item-header">
                    <div className="settings-item-text">
                      <span className="settings-item-title">Семейство шрифта</span>
                      <p className="settings-item-sub">Основной шрифт интерфейса приложения</p>
                    </div>
                    <div className="settings-pills-row">
                      {["Система", "Модерн", "Засечки", "Моно"].map((cat) => (
                        <button
                          key={cat}
                          type="button"
                          className={`settings-pill-option ${fontCategory === cat ? "active" : ""}`}
                          onClick={() => setFontCategory(cat)}
                        >
                          {cat}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Font cards */}
                  <div className="settings-font-cards-row">
                    {fonts.map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        className={`settings-font-card ${activeFont === f.id ? "active" : ""}`}
                        onClick={() => setActiveFont(f.id)}
                        aria-pressed={activeFont === f.id}
                      >
                        <span className="font-card-glyph" style={{ fontFamily: f.family }}>
                          Aa
                        </span>
                        <span className="font-card-label">{f.name}</span>
                      </button>
                    ))}
                  </div>

                  <div className="settings-item-spacer" />

                  {/* Жирный шрифт Slider */}
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 20 }}>
                    <div className="settings-item-text" style={{ flex: 1 }}>
                      <span className="settings-item-title">Плотность шрифта</span>
                      <p className="settings-item-sub">
                        Увеличивает плотность начертания для лучшей контрастности
                      </p>
                    </div>
                    <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 6 }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                        <span style={{ fontSize: 13, fontWeight: 700, color: "#fff" }}>{fontWeightSlider}</span>
                        <button
                          type="button"
                          className="settings-pill-option"
                          style={{ background: "rgba(255,255,255,0.08)", padding: "3px 10px", fontSize: 12 }}
                          onClick={() => setFontWeightSlider(400)}
                        >
                          400
                        </button>
                      </div>
                      <input
                        type="range"
                        min="400"
                        max="750"
                        step="50"
                        value={fontWeightSlider}
                        onChange={(e) => setFontWeightSlider(Number(e.target.value))}
                        style={{ width: 140, accentColor: "#ffffff", cursor: "pointer" }}
                      />
                      <div style={{ display: "flex", justifyContent: "space-between", width: 140, fontSize: 10, color: "rgba(255,255,255,0.4)" }}>
                        <span>400</span>
                        <span>750</span>
                      </div>
                    </div>
                  </div>

                  <div className="settings-item-spacer" />

                  {/* Системный шрифт Switch */}
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                    <div>
                      <span className="settings-item-title">Системный шрифт</span>
                      <p className="settings-item-sub">Использовать стандартный шрифт ОС вместо встроенного Inter</p>
                    </div>
                    <label className="settings-switch">
                      <input
                        type="checkbox"
                        checked={systemFontEnabled}
                        onChange={(e) => setSystemFontEnabled(e.target.checked)}
                      />
                      <span className="settings-slider round"></span>
                    </label>
                  </div>

                  <div className="settings-item-spacer" />

                  {/* Размер шрифта */}
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                    <div>
                      <span className="settings-item-title">Размер шрифта</span>
                      <p className="settings-item-sub">Масштаб базового текста в приложении</p>
                    </div>
                    <div className="settings-pills-row">
                      {["12", "14", "16 Авто", "18", "20"].map((sz) => (
                        <button
                          key={sz}
                          type="button"
                          className={`settings-pill-option ${fontSize === sz ? "active" : ""}`}
                          onClick={() => setFontSize(sz)}
                        >
                          {sz}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="settings-item-spacer" />

                  {/* Жирность шрифта Pills */}
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                    <div>
                      <span className="settings-item-title">Ступени жирности</span>
                      <p className="settings-item-sub">Предустановленные значения веса шрифта</p>
                    </div>
                    <div className="settings-pills-row">
                      {["Авто", "400", "500", "600", "700"].map((w) => (
                        <button
                          key={w}
                          type="button"
                          className={`settings-pill-option ${fontWeightPill === w ? "active" : ""}`}
                          onClick={() => setFontWeightPill(w)}
                        >
                          {w}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* 1.5 ФОРМА / СКРУГЛЕНИЕ УГЛОВ */}
                <div className="settings-block">
                  <div className="settings-item-text">
                    <span className="settings-item-title">Скругление углов</span>
                    <p className="settings-item-sub">Форма панелей, карточек и обложек</p>
                  </div>

                  <div className="settings-radius-row">
                    {radii.map((r) => (
                      <button
                        key={r.id}
                        type="button"
                        className={`settings-radius-card ${activeRadius === r.id ? "active" : ""}`}
                        style={{ borderRadius: r.radius }}
                        onClick={() => setActiveRadius(r.id)}
                        aria-label={`Скругление ${r.radius}`}
                        aria-pressed={activeRadius === r.id}
                      />
                    ))}
                  </div>
                </div>

                {/* 1.6 ОКНО И МАСШТАБ */}
                <div className="settings-block">
                  <div className="settings-item-text">
                    <span className="settings-item-title">Кнопки управления окном</span>
                    <p className="settings-item-sub">Внешний вид системных кнопок свернуть, развернуть и закрыть</p>
                  </div>

                  {/* Window Frame Mockup */}
                  <div className="settings-window-mockup">
                    <div className="window-mock-topbar">
                      <div className="window-mock-dots">
                        <div className="window-mock-dot" />
                        <div className="window-mock-dot" />
                        <div className="window-mock-dot" />
                      </div>
                      <div className="window-mock-line" />
                      <div className="window-mock-controls">
                        <span>-</span>
                        <span>▢</span>
                        <span>✕</span>
                      </div>
                    </div>
                    <div className="window-mock-blocks">
                      <div className="window-mock-block" />
                      <div className="window-mock-block" />
                      <div className="window-mock-block" />
                      <div className="window-mock-block" />
                      <div className="window-mock-block" />
                    </div>
                  </div>

                  <div style={{ display: "flex", justifyContent: "center" }}>
                    <div className="settings-pills-row">
                      {["Авто", "Windows", "macOS"].map((btnStyle) => (
                        <button
                          key={btnStyle}
                          type="button"
                          className={`settings-pill-option ${windowControlStyle === btnStyle ? "active" : ""}`}
                          onClick={() => setWindowControlStyle(btnStyle)}
                        >
                          {btnStyle}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="settings-item-spacer" />

                  {/* Масштаб в окне */}
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                    <div>
                      <span className="settings-item-title">Масштаб в окне</span>
                      <p className="settings-item-sub">Размер интерфейса в оконном режиме</p>
                    </div>
                    <div className="settings-pills-row">
                      {["75%", "90%", "100%", "110%", "125%"].map((s) => (
                        <button
                          key={s}
                          type="button"
                          className={`settings-pill-option ${scaleWindow === s ? "active" : ""}`}
                          onClick={() => setScaleWindow(s)}
                        >
                          {s}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="settings-item-spacer" />

                  {/* Масштаб на весь экран */}
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                    <div>
                      <span className="settings-item-title">Масштаб во весь экран</span>
                      <p className="settings-item-sub">Размер интерфейса при полноэкранном окне</p>
                    </div>
                    <div className="settings-pills-row">
                      {["Авто", "75%", "90%", "100%", "110%", "125%"].map((s) => (
                        <button
                          key={s}
                          type="button"
                          className={`settings-pill-option ${scaleFullscreen === s ? "active" : ""}`}
                          onClick={() => setScaleFullscreen(s)}
                        >
                          {s}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="settings-item-spacer" />

                  {/* Масштаб интерфейса (Stepper) */}
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                    <div>
                      <span className="settings-item-title">Масштаб интерфейса</span>
                      <p className="settings-item-sub">Сочетание клавиш Ctrl + / - / 0</p>
                    </div>
                    <div className="settings-stepper">
                      <button
                        type="button"
                        className="settings-stepper-btn"
                        onClick={() => setInterfaceScale((prev) => Math.max(prev - 5, 75))}
                      >
                        -
                      </button>
                      <span className="settings-stepper-val">{interfaceScale}%</span>
                      <button
                        type="button"
                        className="settings-stepper-btn"
                        onClick={() => setInterfaceScale((prev) => Math.min(prev + 5, 150))}
                      >
                        +
                      </button>
                      <button
                        type="button"
                        className="settings-pill-btn"
                        onClick={() => setInterfaceScale(100)}
                        style={{ padding: "6px 14px", fontSize: "12px" }}
                      >
                        Сбросить
                      </button>
                    </div>
                  </div>
                </div>

                {/* 1.7 ВКЛАДКИ */}
                <div className="settings-block">
                  <h2 className="settings-group-title">Панели и вкладки</h2>

                  {/* Позиция вкладок */}
                  <div className="settings-item-header">
                    <div className="settings-item-text">
                      <span className="settings-item-title">Позиция панели</span>
                      <p className="settings-item-sub">У какого края окна расположена панель навигации</p>
                    </div>
                    <div className="settings-icon-btns-row">
                      {["top", "bottom", "left", "right"].map((pos) => (
                        <button
                          key={pos}
                          type="button"
                          className={`settings-icon-btn ${tabPosition === pos ? "active" : ""}`}
                          onClick={() => setTabPosition(pos)}
                        >
                          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                            {pos === "top" && <rect x="3" y="3" width="18" height="5" rx="1" />}
                            {pos === "bottom" && <rect x="3" y="16" width="18" height="5" rx="1" />}
                            {pos === "left" && <rect x="3" y="3" width="5" height="18" rx="1" />}
                            {pos === "right" && <rect x="16" y="3" width="5" height="18" rx="1" />}
                            <rect x="3" y="3" width="18" height="18" rx="2" strokeDasharray="3 3" />
                          </svg>
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Стиль вкладок */}
                  <div>
                    <span className="settings-item-title">Стиль вкладок</span>
                    <p className="settings-item-sub" style={{ marginBottom: 10 }}>
                      Оформление элементов переключения
                    </p>
                    <div className="settings-palette-row">
                      {[
                        { id: "default", name: "По умолчанию" },
                        { id: "compact", name: "Компактный" },
                        { id: "full", name: "Полный" },
                        { id: "round", name: "Круглый" },
                      ].map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          className={`settings-palette-card ${tabStyle === item.id ? "active" : ""}`}
                          onClick={() => setTabStyle(item.id)}
                          aria-pressed={tabStyle === item.id}
                        >
                          <div className="palette-mock-box" style={{ alignItems: "center", justifyContent: "center" }}>
                            <div style={{ display: "flex", gap: 4 }}>
                              <div style={{ width: 6, height: 6, borderRadius: "50%", background: "#fff" }} />
                              <div style={{ width: 6, height: 6, borderRadius: "50%", background: "rgba(255,255,255,0.3)" }} />
                              <div style={{ width: 6, height: 6, borderRadius: "50%", background: "rgba(255,255,255,0.3)" }} />
                            </div>
                          </div>
                          <span className="palette-card-name">{item.name}</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="settings-item-spacer" />

                  {/* Поиск */}
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                    <div>
                      <span className="settings-item-title">Режим поиска</span>
                      <p className="settings-item-sub">Вырезом сверху или всплывающим окном Spotlight</p>
                    </div>
                    <div className="settings-pills-row">
                      {["Сверху", "Окном"].map((m) => (
                        <button
                          key={m}
                          type="button"
                          className={`settings-pill-option ${searchStyle === m ? "active" : ""}`}
                          onClick={() => setSearchStyle(m)}
                        >
                          {m}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="settings-item-spacer" />

                  {/* Подстраивать вкладки */}
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                    <div>
                      <span className="settings-item-title">Подстраивать вкладки</span>
                      <p className="settings-item-sub">В библиотеке и списках вместо вкладок встает компактный переключатель</p>
                    </div>
                    <label className="settings-switch">
                      <input
                        type="checkbox"
                        checked={adaptTabs}
                        onChange={(e) => setAdaptTabs(e.target.checked)}
                      />
                      <span className="settings-slider round"></span>
                    </label>
                  </div>

                  <div className="settings-item-spacer" />

                  {/* Скрытие элементов */}
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                    <div>
                      <span className="settings-item-title">Скрытие неактивных элементов</span>
                      <p className="settings-item-sub">Панели автоматически прячутся при отсутствии фокуса</p>
                    </div>
                    <label className="settings-switch">
                      <input
                        type="checkbox"
                        checked={hideInactive}
                        onChange={(e) => setHideInactive(e.target.checked)}
                      />
                      <span className="settings-slider round"></span>
                    </label>
                  </div>

                  <div className="settings-item-spacer" />

                  {/* Плейлисты в боковой панели */}
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                    <div>
                      <span className="settings-item-title">Плейлисты в боковой панели</span>
                      <p className="settings-item-sub">Отображать мини-обложки для быстрого доступа</p>
                    </div>
                    <label className="settings-switch">
                      <input
                        type="checkbox"
                        checked={sidebarPlaylists}
                        onChange={(e) => setSidebarPlaylists(e.target.checked)}
                      />
                      <span className="settings-slider round"></span>
                    </label>
                  </div>
                </div>
              </div>
            )}

            {/* =========================================================================
                TAB 2: ПЛЕЕР (Player)
               ========================================================================= */}
            {activeTab === "player" && (
              <div className="settings-group">
                <div className="settings-block">
                  <div className="settings-item-text">
                    <span className="settings-item-title">Стиль плеера</span>
                    <p className="settings-item-sub">Визуальный макет развернутого плеера</p>
                  </div>

                  {/* Visual Preview Card */}
                  <div className="settings-player-mockup-card">
                    <div className="player-mock-cover" />
                    <div className="player-mock-info">
                      <div className="player-mock-title" />
                      <div className="player-mock-artist" />
                      <div className="player-mock-bar-wrap">
                        <div className="player-mock-bar-fill" />
                      </div>
                      <div className="player-mock-dots">
                        <div className="player-mock-ctrl-dot" />
                        <div className="player-mock-ctrl-dot big" />
                        <div className="player-mock-ctrl-dot" />
                      </div>
                    </div>
                  </div>

                  <div style={{ display: "flex", justifyContent: "center" }}>
                    <div className="settings-pills-row">
                      {["Обычный", "Пластинка", "Большой"].map((style) => (
                        <button
                          key={style}
                          type="button"
                          className={`settings-pill-option ${playerStyle === style ? "active" : ""}`}
                          onClick={() => setPlayerStyle(style)}
                        >
                          {style}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="settings-item-spacer" />

                  {/* Выравнивание заголовка */}
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                    <div>
                      <span className="settings-item-title">Выравнивание заголовка</span>
                      <p className="settings-item-sub">Позиционирование названия и исполнителя</p>
                    </div>
                    <div className="settings-icon-btns-row">
                      {[
                        { id: "left", path: "M4 6h16M4 12h10M4 18h14" },
                        { id: "center", path: "M4 6h16M7 12h10M5 18h14" },
                        { id: "right", path: "M4 6h16M10 12h10M6 18h14" },
                      ].map((align) => (
                        <button
                          key={align.id}
                          type="button"
                          className={`settings-icon-btn ${titleAlignment === align.id ? "active" : ""}`}
                          onClick={() => setTitleAlignment(align.id)}
                        >
                          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                            <path d={align.path} />
                          </svg>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="settings-item-spacer" />

                  {/* Аватарки артистов */}
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                    <div>
                      <span className="settings-item-title">Аватарки артистов</span>
                      <p className="settings-item-sub">Миниатюрное фото автора трека в строке воспроизведения</p>
                    </div>
                    <label className="settings-switch">
                      <input
                        type="checkbox"
                        checked={artistAvatars}
                        onChange={(e) => setArtistAvatars(e.target.checked)}
                      />
                      <span className="settings-slider round"></span>
                    </label>
                  </div>

                  <div className="settings-item-spacer" />

                  {/* Визуализатор (4 Cards) */}
                  <div>
                    <span className="settings-item-title">Спектральный визуализатор</span>
                    <p className="settings-item-sub" style={{ marginBottom: 10 }}>
                      Индикация аудиочастот в плеере
                    </p>
                    <div className="settings-vis-grid">
                      {[
                        { id: "none", name: "Выключено" },
                        { id: "bar", name: "Полоса" },
                        { id: "cover", name: "На обложке" },
                        { id: "onbar", name: "На полосе" },
                      ].map((v) => (
                        <button
                          key={v.id}
                          type="button"
                          className={`settings-vis-card ${visualizerType === v.id ? "active" : ""}`}
                          onClick={() => setVisualizerType(v.id)}
                          aria-pressed={visualizerType === v.id}
                        >
                          <div className="vis-card-preview">
                            {v.id === "none" && (
                              <div style={{ display: "flex", alignItems: "center", gap: 6, opacity: 0.35 }}>
                                <div style={{ width: 14, height: 14, borderRadius: "50%", background: "rgba(255,255,255,0.4)" }} />
                                <div style={{ width: 28, height: 4, background: "#fff", borderRadius: 2 }} />
                              </div>
                            )}
                            {v.id === "bar" && (
                              <svg width="48" height="24" viewBox="0 0 48 24" fill="none" stroke="#ffffff" strokeWidth="2">
                                <path d="M2 12 Q 12 4, 24 12 T 46 12" />
                              </svg>
                            )}
                            {v.id === "cover" && (
                              <div style={{ display: "flex", alignItems: "flex-end", gap: 3 }}>
                                {[8, 18, 24, 14, 20, 10].map((h, i) => (
                                  <div key={i} style={{ width: 3, height: h, background: "#ffffff", borderRadius: 2 }} />
                                ))}
                              </div>
                            )}
                            {v.id === "onbar" && (
                              <div style={{ width: "80%", height: 4, background: "rgba(255,255,255,0.2)", position: "relative" }}>
                                <div style={{ width: "50%", height: "100%", background: "#fff" }} />
                              </div>
                            )}
                          </div>
                          <span className="vis-card-label">{v.name}</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="settings-item-spacer" />

                  {/* Тип ползунка */}
                  <div>
                    <span className="settings-item-title">Тип ползунка времени</span>
                    <p className="settings-item-sub" style={{ marginBottom: 10 }}>
                      Стиль таймлайна прогресса трека
                    </p>
                    <div className="settings-slider-type-grid">
                      {[
                        { id: "normal", name: "Обычный" },
                        { id: "thin", name: "Тонкий" },
                        { id: "smooth", name: "Плавный" },
                      ].map((s) => (
                        <button
                          key={s.id}
                          type="button"
                          className={`settings-slider-type-card ${sliderType === s.id ? "active" : ""}`}
                          onClick={() => setSliderType(s.id)}
                          aria-pressed={sliderType === s.id}
                        >
                          <div className="slider-type-preview">
                            {s.id === "normal" && (
                              <div style={{ width: "100%", height: 5, borderRadius: 3, background: "rgba(255,255,255,0.2)" }}>
                                <div style={{ width: "45%", height: "100%", borderRadius: 3, background: "#fff" }} />
                              </div>
                            )}
                            {s.id === "thin" && (
                              <div style={{ width: "100%", height: 2, background: "rgba(255,255,255,0.2)", position: "relative" }}>
                                <div style={{ width: "45%", height: "100%", background: "#fff" }} />
                                <div style={{ position: "absolute", left: "45%", top: -4, width: 10, height: 10, borderRadius: "50%", background: "#fff" }} />
                              </div>
                            )}
                            {s.id === "smooth" && (
                              <div style={{ width: "100%", height: 8, borderRadius: 4, background: "rgba(255,255,255,0.2)" }}>
                                <div style={{ width: "45%", height: "100%", borderRadius: 4, background: "#fff" }} />
                              </div>
                            )}
                          </div>
                          <span className="vis-card-label">{s.name}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* 2.2 ОБЛОЖКА */}
                <div className="settings-block">
                  <h2 className="settings-group-title">Обложка</h2>

                  {/* Канвас */}
                  <div className="settings-item-header">
                    <div className="settings-item-text">
                      <span className="settings-item-title">Видеоканвас</span>
                      <p className="settings-item-sub">Анимированное видео вместо статичной картинки, если доступно</p>
                    </div>
                    <label className="settings-switch">
                      <input
                        type="checkbox"
                        checked={canvasEnabled}
                        onChange={(e) => setCanvasEnabled(e.target.checked)}
                      />
                      <span className="settings-slider round"></span>
                    </label>
                  </div>

                  <div className="settings-item-spacer" />

                  {/* Позиция обложки */}
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                    <div>
                      <span className="settings-item-title">Позиция обложки</span>
                      <p className="settings-item-sub">Расположение обложки относительно элементов управления</p>
                    </div>
                    <div className="settings-pills-row">
                      {["Слева", "Справа"].map((pos) => (
                        <button
                          key={pos}
                          type="button"
                          className={`settings-pill-option ${coverPosition === pos ? "active" : ""}`}
                          onClick={() => setCoverPosition(pos)}
                        >
                          {pos}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="settings-item-spacer" />

                  {/* Обложка в обложке */}
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                    <div>
                      <span className="settings-item-title">Обложка в обложке</span>
                      <p className="settings-item-sub">Размытый фон и мини-карточка внутри плеера</p>
                    </div>
                    <label className="settings-switch">
                      <input
                        type="checkbox"
                        checked={coverInCover}
                        onChange={(e) => setCoverInCover(e.target.checked)}
                      />
                      <span className="settings-slider round"></span>
                    </label>
                  </div>
                </div>
              </div>
            )}

            {/* =========================================================================
                TAB 3: ОЧЕРЕДЬ (Queue)
               ========================================================================= */}
            {activeTab === "queue" && (
              <div className="settings-group">
                <div className="settings-block">
                  {/* При запуске */}
                  <div className="settings-item-header">
                    <div className="settings-item-text">
                      <span className="settings-item-title">Действие при запуске</span>
                      <p className="settings-item-sub">Восстанавливать последний трек или всю сохраненную очередь</p>
                    </div>
                    <div className="settings-pills-row">
                      {["Ничего", "Трек", "Очередь"].map((rst) => (
                        <button
                          key={rst}
                          type="button"
                          className={`settings-pill-option ${restoreOnStart === rst ? "active" : ""}`}
                          onClick={() => setRestoreOnStart(rst)}
                        >
                          {rst}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="settings-item-spacer" />

                  {/* Показывать очередь */}
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                    <div>
                      <span className="settings-item-title">Панель очереди</span>
                      <p className="settings-item-sub">Отображать список следующих композиций рядом с плеером</p>
                    </div>
                    <label className="settings-switch">
                      <input
                        type="checkbox"
                        checked={showQueue}
                        onChange={(e) => setShowQueue(e.target.checked)}
                      />
                      <span className="settings-slider round"></span>
                    </label>
                  </div>

                  <div className="settings-item-spacer" />

                  {/* Предпросмотр следующего трека */}
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                    <div>
                      <span className="settings-item-title">Предпросмотр следующего трека</span>
                      <p className="settings-item-sub">Всплывающая подсказка о песне, которая играет следом</p>
                    </div>
                    <label className="settings-switch">
                      <input
                        type="checkbox"
                        checked={previewNextTrack}
                        onChange={(e) => setPreviewNextTrack(e.target.checked)}
                      />
                      <span className="settings-slider round"></span>
                    </label>
                  </div>

                  <div className="settings-item-spacer" />

                  {/* Положение очереди */}
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                    <div>
                      <span className="settings-item-title">Расположение очереди</span>
                      <p className="settings-item-sub">С какой стороны закреплена панель очереди</p>
                    </div>
                    <div className="settings-pills-row">
                      {["Снизу", "Слева", "Справа"].map((qp) => (
                        <button
                          key={qp}
                          type="button"
                          className={`settings-pill-option ${queuePosition === qp ? "active" : ""}`}
                          onClick={() => setQueuePosition(qp)}
                        >
                          {qp}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="settings-item-spacer" />

                  {/* Вид очереди */}
                  <div>
                    <span className="settings-item-title">Детализация очереди</span>
                    <p className="settings-item-sub" style={{ marginBottom: 10 }}>
                      Насколько подробно оформлены карточки в списке
                    </p>
                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }}>
                      {[
                        { id: "compact", name: "Обычный" },
                        { id: "detailed", name: "Развернутый" },
                      ].map((qv) => (
                        <button
                          key={qv.id}
                          type="button"
                          className={`settings-vis-card ${queueViewStyle === qv.id ? "active" : ""}`}
                          onClick={() => setQueueViewStyle(qv.id)}
                          aria-pressed={queueViewStyle === qv.id}
                        >
                          <div className="vis-card-preview" style={{ height: 80 }}>
                            {qv.id === "compact" ? (
                              <div style={{ display: "flex", flexDirection: "column", gap: 5, width: "80%" }}>
                                {[1, 2, 3, 4].map((i) => (
                                  <div key={i} style={{ display: "flex", alignItems: "center", gap: 6 }}>
                                    <div style={{ width: 6, height: 6, borderRadius: "50%", background: "rgba(255,255,255,0.4)" }} />
                                    <div style={{ height: 4, width: "70%", borderRadius: 2, background: "rgba(255,255,255,0.3)" }} />
                                  </div>
                                ))}
                              </div>
                            ) : (
                              <div style={{ display: "flex", flexDirection: "column", gap: 6, width: "85%" }}>
                                {[1, 2].map((i) => (
                                  <div key={i} style={{ display: "flex", alignItems: "center", gap: 8, background: "rgba(255,255,255,0.05)", padding: 4, borderRadius: 8 }}>
                                    <div style={{ width: 16, height: 16, borderRadius: 4, background: "rgba(255,255,255,0.4)" }} />
                                    <div style={{ display: "flex", flexDirection: "column", gap: 3, flex: 1 }}>
                                      <div style={{ height: 4, width: "60%", borderRadius: 2, background: "rgba(255,255,255,0.6)" }} />
                                      <div style={{ height: 3, width: "40%", borderRadius: 2, background: "rgba(255,255,255,0.3)" }} />
                                    </div>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                          <span className="vis-card-label">{qv.name}</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="settings-item-spacer" />

                  {/* Продолжать очередь */}
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                    <div>
                      <span className="settings-item-title">Бесконечное воспроизведение</span>
                      <p className="settings-item-sub">После окончания очереди запускать похожие рекомендации</p>
                    </div>
                    <label className="settings-switch">
                      <input
                        type="checkbox"
                        checked={continueQueue}
                        onChange={(e) => setContinueQueue(e.target.checked)}
                      />
                      <span className="settings-slider round"></span>
                    </label>
                  </div>

                  <div className="settings-item-spacer" />

                  {/* Добавлять следующие */}
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                    <div>
                      <span className="settings-item-title">Автодобавление следующего трека</span>
                      <p className="settings-item-sub">При клике по треку сразу ставить в очередь последующие из альбома</p>
                    </div>
                    <label className="settings-switch">
                      <input
                        type="checkbox"
                        checked={addNextTracks}
                        onChange={(e) => setAddNextTracks(e.target.checked)}
                      />
                      <span className="settings-slider round"></span>
                    </label>
                  </div>
                </div>
              </div>
            )}

            {/* =========================================================================
                TAB 4: КАСТОМИЗАЦИЯ (Custom Slots, Files & Presets)
               ========================================================================= */}
            {activeTab === "custom" && (
              <div className="settings-group">
                {/* Custom slots list */}
                <div className="settings-block">
                  <h2 className="settings-group-title">Слоты оформления</h2>
                  <div className="settings-custom-slots-list">
                    {[
                      {
                        name: "Фон",
                        desc: "Пользовательское изображение или видео за всем окном",
                        icon: (
                          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                            <rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
                            <circle cx="8.5" cy="8.5" r="1.5" />
                            <polyline points="21 15 16 10 5 21" />
                          </svg>
                        ),
                      },
                      {
                        name: "Обложка",
                        desc: "Собственный графический стиль вместо стандартных обложек",
                        icon: (
                          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                            <circle cx="12" cy="12" r="10" />
                            <circle cx="12" cy="12" r="3" />
                          </svg>
                        ),
                      },
                      {
                        name: "Визуализатор",
                        desc: "Пользовательская анимация волн в плеере",
                        icon: (
                          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                            <line x1="12" y1="2" x2="12" y2="22" />
                            <line x1="6" y1="8" x2="6" y2="16" />
                            <line x1="18" y1="8" x2="18" y2="16" />
                          </svg>
                        ),
                      },
                      {
                        name: "Курсор",
                        desc: "Индивидуальный стиль указателя мыши внутри окна",
                        icon: (
                          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                            <path d="M3 3l7.07 16.97 2.51-7.39 7.39-2.51L3 3z" />
                          </svg>
                        ),
                      },
                      {
                        name: "Ползунок",
                        desc: "Иконка или шейп на бегунке таймлайна и громкости",
                        icon: (
                          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                            <line x1="4" y1="12" x2="20" y2="12" />
                            <circle cx="12" cy="12" r="4" />
                          </svg>
                        ),
                      },
                    ].map((slot) => (
                      <div key={slot.name} className="settings-custom-slot-row">
                        <div className="custom-slot-left">
                          <div className="custom-slot-icon-box">{slot.icon}</div>
                          <div className="custom-slot-info">
                            <span className="custom-slot-name">{slot.name}</span>
                            <span className="custom-slot-desc">{slot.desc}</span>
                          </div>
                        </div>
                        <button type="button" className="custom-slot-add-btn" aria-label={`Добавить ${slot.name}`}>
                          +
                        </button>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Ваши файлы */}
                <div className="settings-block">
                  <span className="settings-item-title">Хранилище медиа</span>
                  <div className="settings-empty-card">
                    <span className="empty-card-title">Файлы пока не добавлены</span>
                    <p className="empty-card-subtitle">
                      Загрузите картинку, GIF или видео с компьютера или вставьте прямую ссылку
                    </p>
                    <div className="empty-card-btns-row">
                      <button type="button" className="settings-pill-btn">
                        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                          <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                          <polyline points="17 8 12 3 7 8" />
                          <line x1="12" y1="3" x2="12" y2="15" />
                        </svg>
                        Файл
                      </button>
                      <button type="button" className="settings-pill-btn">
                        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                          <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
                          <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
                        </svg>
                        Ссылка
                      </button>
                    </div>
                  </div>
                </div>

                {/* Пресеты */}
                <div className="settings-block">
                  <span className="settings-item-title">Пресеты оформления</span>
                  <div className="settings-empty-card">
                    <span className="empty-card-title">Пресетов пока нет</span>
                    <p className="empty-card-subtitle">
                      Пресет сохраняет всю комбинацию темы, шрифтов и кастомных слотов
                    </p>
                    <div className="empty-card-btns-row">
                      <button type="button" className="settings-pill-btn">
                        + Сохранить
                      </button>
                      <button type="button" className="settings-pill-btn">
                        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                          <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                          <polyline points="7 10 12 15 17 10" />
                          <line x1="12" y1="15" x2="12" y2="3" />
                        </svg>
                        Импорт
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* =========================================================================
                TAB 5: ЗВУК И СИСТЕМА (Functional System & Account)
               ========================================================================= */}
            {activeTab === "audio" && (
              <div className="settings-group">
                {/* Account Profile Card */}
                <div className="settings-block">
                  <span className="settings-item-title">Профиль Soundy</span>
                  <div className="settings-row" style={{ padding: 0 }}>
                    <div className="settings-row-icon" style={{ borderRadius: "50%", overflow: "hidden", width: "44px", height: "44px" }}>
                      <img
                        src={profileStore.getActiveProfile().avatar || "/assets/placeholder.png"}
                        alt=""
                        style={{ width: "100%", height: "100%", objectFit: "cover" }}
                      />
                    </div>

                    <div className="settings-row-info">
                      <span className="settings-row-title">{profileStore.getActiveProfile().name}</span>
                      <p className="settings-row-desc">{profileStore.getActiveProfile().email || profileStore.getActiveProfile().username}</p>
                    </div>

                    <div className="settings-row-control">
                      <button
                        type="button"
                        onClick={onOpenAuth}
                        className="settings-pill-btn"
                      >
                        Сменить профиль
                      </button>
                    </div>
                  </div>
                </div>

                {/* Audio Engine */}
                <div className="settings-block">
                  <h2 className="settings-group-title">Звуковой движок</h2>

                  {/* Quality */}
                  <div className="settings-row" style={{ padding: "6px 0" }}>
                    <div className="settings-row-info">
                      <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                        <span className="settings-row-title">Качество аудио</span>
                        {audioQuality === "4k" && (
                          <span className="settings-badge-active">
                            HI-RES
                          </span>
                        )}
                      </div>
                      <p className="settings-row-desc">
                        {audioQuality === "4k"
                          ? "Максимальное доступное качество источника: до 24-bit 192kHz без сжатия."
                          : audioQuality === "1411k"
                          ? "Предпочитать поток Lossless FLAC, когда он доступен."
                          : "Поток высокого качества 320 kbps с меньшим расходом трафика."}
                      </p>
                    </div>
                    <div className="settings-row-control">
                      <select
                        value={audioQuality}
                        onChange={(e) => handleQualityChange(e.target.value as any)}
                        className="settings-select"
                        style={{
                          background: "rgba(255, 255, 255, 0.08)",
                          color: "#ffffff",
                          border: "none",
                          borderRadius: "14px",
                          padding: "8px 14px",
                          fontSize: "12.5px",
                          fontWeight: 500,
                          outline: "none",
                          cursor: "pointer",
                        }}
                      >
                        <option value="4k" style={{ background: "#181820", color: "#fff" }}>
                          Максимальное качество (Hi-Res)
                        </option>
                        <option value="1411k" style={{ background: "#181820", color: "#fff" }}>
                          Предпочитать Lossless
                        </option>
                        <option value="320k" style={{ background: "#181820", color: "#fff" }}>
                          Высокое качество (320k)
                        </option>
                      </select>
                    </div>
                  </div>

                  <div className="settings-item-spacer" />

                  {/* Volume Normalization */}
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                    <div>
                      <span className="settings-row-title">Нормализация громкости</span>
                      <p className="settings-row-desc">Выравнивает уровень звучания между тихими и громкими записями</p>
                    </div>
                    <label className="settings-switch">
                      <input
                        type="checkbox"
                        checked={normalizeVolume}
                        onChange={(e) => setNormalizeVolume(e.target.checked)}
                      />
                      <span className="settings-slider round"></span>
                    </label>
                  </div>

                  <div className="settings-item-spacer" />

                  {/* Crossfade */}
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                    <div>
                      <span className="settings-row-title">Плавное затухание (Crossfade)</span>
                      <p className="settings-row-desc">Мягкий бесшовный переход между треками ({crossfade} сек)</p>
                    </div>
                    <input
                      type="range"
                      min="0"
                      max="10"
                      value={crossfade}
                      onChange={(e) => setCrossfade(Number(e.target.value))}
                      style={{ width: "120px", accentColor: "#ffffff", cursor: "pointer" }}
                    />
                  </div>
                </div>

                {/* Integrations */}
                <div className="settings-block">
                  <h2 className="settings-group-title">Интеграции</h2>

                  {/* Discord RPC */}
                  <div className="settings-row" style={{ padding: "6px 0" }}>
                    <div className="settings-row-icon discord-icon-box">
                      <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor">
                        <path d="M20.317 4.37a19.791 19.791 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 0 0 .031.057 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028 14.09 14.09 0 0 0 1.226-1.994.076.076 0 0 0-.041-.106 13.107 13.107 0 0 1-1.872-.892.077.077 0 0 1-.008-.128 10.2 10.2 0 0 0 .372-.292.074.074 0 0 1 .077-.01c3.929 1.793 8.18 1.793 12.061 0a.074.074 0 0 1 .078.01c.12.098.246.198.373.292a.077.077 0 0 1-.006.127 12.299 12.299 0 0 1-1.873.894.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.839 19.839 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.028zM8.02 15.33c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.956-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.956 2.418-2.157 2.418zm7.975 0c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.955-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.946 2.418-2.157 2.418z" />
                      </svg>
                    </div>
                    <div className="settings-row-info">
                      <div className="settings-row-title-wrap">
                        <span className="settings-row-title">Discord Rich Presence</span>
                        {discordRpcEnabled && <span className="settings-badge-active">Активно</span>}
                      </div>
                      <p className="settings-row-desc">
                        Отображает текущий трек, автора, обложку и интерактивный прогресс в статусе вашего Discord.
                      </p>
                    </div>
                    <div className="settings-row-control">
                      <label className="settings-switch">
                        <input
                          type="checkbox"
                          checked={discordRpcEnabled}
                          onChange={(e) => handleToggleDiscord(e.target.checked)}
                        />
                        <span className="settings-slider round"></span>
                      </label>
                    </div>
                  </div>

                  <div className="settings-item-spacer" />

                  {/* Musixmatch */}
                  <div className="settings-row" style={{ padding: "6px 0" }}>
                    <div className="settings-row-icon musixmatch-icon-box">
                      <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
                        <path d="M12 3v10.55c-.59-.34-1.27-.55-2-.55-2.21 0-4 1.79-4 4s1.79 4 4 4 4-1.79 4-4V7h4V3h-6z" />
                      </svg>
                    </div>
                    <div className="settings-row-info">
                      <div className="settings-row-title-wrap">
                        <span className="settings-row-title">Musixmatch Lyrics</span>
                        {musixmatchEnabled && <span className="settings-badge-active">Подключено</span>}
                      </div>
                      <p className="settings-row-desc">
                        Синхронизированные построчные тексты (LRC) и переводы из каталога Musixmatch.
                      </p>
                    </div>
                    <div className="settings-row-control">
                      <label className="settings-switch">
                        <input
                          type="checkbox"
                          checked={musixmatchEnabled}
                          onChange={(e) => {
                            const val = e.target.checked;
                            setMusixmatchEnabled(val);
                            musicApi.setMusixmatchEnabled(val);
                          }}
                        />
                        <span className="settings-slider round"></span>
                      </label>
                    </div>
                  </div>
                </div>

                {/* About App */}
                <div className="settings-block">
                  <h2 className="settings-group-title">О приложении</h2>
                  <div className="settings-row" style={{ padding: "6px 0" }}>
                    <div className="settings-row-info">
                      <span className="settings-row-title">Soundy Desktop</span>
                      <p className="settings-row-desc">Версия 0.1.0 (Tauri 2.0 Native Edition)</p>
                    </div>
                    <div className="settings-row-control">
                      <a
                        href="https://soundy.space"
                        target="_blank"
                        rel="noreferrer"
                        className="settings-pill-btn"
                        style={{ textDecoration: "none" }}
                      >
                        soundy.space
                      </a>
                    </div>
                  </div>

                  <div className="settings-item-spacer" />

                  <div className="settings-row" style={{ padding: "6px 0" }}>
                    <div className="settings-row-info">
                      <span className="settings-row-title">Сообщество и обновления</span>
                      <p className="settings-row-desc">Официальный Telegram-канал проекта</p>
                    </div>
                    <div className="settings-row-control">
                      <a
                        href="https://t.me/soundyspace"
                        target="_blank"
                        rel="noreferrer"
                        className="settings-pill-btn"
                        style={{ textDecoration: "none" }}
                      >
                        @soundyspace
                      </a>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </main>
        </div>
      </div>
    </div>
  );
};

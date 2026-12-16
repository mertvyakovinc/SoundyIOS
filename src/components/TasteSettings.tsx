import { useMemo, useState, useSyncExternalStore } from "react";
import {
  analyzeUserTaste,
  setClusterFrequency,
  type TasteCluster,
  type TasteFrequency,
} from "../services/tasteProfile";
import {
  setPlayerPreference,
  usePlayerPreferences,
} from "../services/playerPreferences";
import { profileStore } from "../services/profileStore";
import "./TasteSettings.css";

export function TasteSettings() {
  const prefs = usePlayerPreferences();

  const version = useSyncExternalStore(profileStore.subscribe, profileStore.getVersion);
  const tasteStats = useMemo(() => analyzeUserTaste(
    profileStore.getPlaylists(),
    [...profileStore.getHistory(), ...profileStore.getLikes()],
    profileStore.getSetting("saved-artists", []),
    prefs.waveTasteOverrides,
  ), [version, prefs.waveTasteOverrides, prefs.selectedTasteArtists]);

  const handleFrequencyChange = (clusterId: string, freq: TasteFrequency, artists?: string[]) => {
    setClusterFrequency(clusterId, freq, artists);
  };

  const explorationOptions = [
    { id: "familiar", label: "Знакомое" },
    { id: "balance", label: "Баланс" },
    { id: "discover", label: "Открытия" },
  ] as const;

  const languageOptions = [
    { id: "all", label: "Любой язык" },
    { id: "ru", label: "Только RU" },
    { id: "non-ru", label: "Без RU" },
  ] as const;

  return (
    <div className="taste-settings-container">
      {/* 0. Selected 5 Artists Card */}
      <div className="taste-controls-box" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
        <div style={{ display: "flex", flexDirection: "column", gap: 4, minWidth: 0, flex: 1 }}>
          <span className="taste-control-label">Мои 5 артистов</span>
          <span style={{ fontSize: 13, fontWeight: 600, color: "var(--soundy-theme-text, #fff)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
            {prefs.selectedTasteArtists.length > 0
              ? prefs.selectedTasteArtists.map(a => a.name).join(", ")
              : "Выбери 5 артистов для мгновенной настройки волны"}
          </span>
        </div>
        <button
          type="button"
          className="taste-pill-btn"
          data-active="true"
          onClick={() => window.dispatchEvent(new CustomEvent("soundy-open-five-artist-picker"))}
        >
          {prefs.selectedTasteArtists.length > 0 ? `Изменить (${prefs.selectedTasteArtists.length}/5)` : "Выбрать 5 артистов"}
        </button>
      </div>

      {/* 1. Quick Wave Controls (Mode, Language, Pure sound) */}
      <div className="taste-controls-box">
        <div className="taste-control-row">
          <span className="taste-control-label">Вектор открытий</span>
          <div className="taste-pills-group">
            {explorationOptions.map(opt => (
              <button
                key={opt.id}
                type="button"
                className="taste-pill-btn"
                data-active={prefs.waveExploration === opt.id}
                onClick={() => setPlayerPreference("waveExploration", opt.id)}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="taste-control-row">
          <span className="taste-control-label">Язык треков</span>
          <div className="taste-pills-group">
            {languageOptions.map(opt => (
              <button
                key={opt.id}
                type="button"
                className="taste-pill-btn"
                data-active={prefs.waveLanguage === opt.id}
                onClick={() => setPlayerPreference("waveLanguage", opt.id)}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="taste-control-row">
          <span className="taste-control-label">Чистота звука</span>
          <div className="taste-pills-group">
            <button
              type="button"
              className="taste-pill-btn"
              data-active={prefs.wavePureSound}
              onClick={() => setPlayerPreference("wavePureSound", !prefs.wavePureSound)}
            >
              {prefs.wavePureSound ? "✓ Студийный звук (без slowed/live)" : "Разрешить ремиксы и лайвы"}
            </button>
          </div>
        </div>
      </div>

      {/* 2. Top Artist Distribution Summary (like in screenshot top right) */}
      {tasteStats.topArtistSummary.length > 0 && (
        <div className="taste-summary-bar">
          <div className="taste-summary-header">
            <span>Распределение вкуса</span>
            <span>{tasteStats.totalTracksAnalyzed} треков проанализировано</span>
          </div>
          <div className="taste-summary-list">
            {tasteStats.topArtistSummary.slice(0, 5).map(item => (
              <div key={item.name} className="taste-summary-item">
                <div className="taste-summary-item-left">
                  <span className="taste-summary-dot" />
                  <span className="taste-summary-name">{item.name}</span>
                </div>
                <span className="taste-summary-pct">{item.percentage}%</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 3. "Оттенки вкуса" Stack */}
      <div className="taste-section-header">
        <span className="taste-section-title">Оттенки вкуса</span>
      </div>

      <div className="taste-cards-stack">
        {!tasteStats.clusters.length && <p>Послушай несколько треков или сохрани любимых артистов, чтобы здесь появился твой вкус.</p>}
        {tasteStats.clusters.map(cluster => (
          <div key={cluster.id} className="taste-card">
            <div className="taste-card-top">
              {/* Artwork / 2x2 Collage */}
              <div
                className={`taste-card-art-box ${
                  cluster.covers.length <= 1 ? "taste-card-art-single" : ""
                }`}
              >
                {cluster.covers.length > 0 ? (
                  cluster.covers.slice(0, 4).map((c, idx) => (
                    <img
                      key={idx}
                      src={c}
                      alt=""
                      className="taste-card-art-img"
                      loading="lazy"
                    />
                  ))
                ) : (
                  <div className="taste-card-art-placeholder">✦</div>
                )}
              </div>

              {/* Cluster Info */}
              <div className="taste-card-info">
                <div className="taste-card-percentage">{cluster.percentage}%</div>
                <div className="taste-card-artists" title={cluster.title}>
                  {cluster.title}
                </div>
                <div className="taste-card-subtitle">{cluster.subtitle}</div>
              </div>
            </div>

            {/* 4-way Segmented Button Control: [Чаще] [Средне] [Реже] [Нет] */}
            <div className="taste-segmented-control" role="group" aria-label="Частота кластера">
              <button
                type="button"
                className="taste-segmented-btn"
                data-state="more"
                data-active={cluster.frequency === "more"}
                onClick={() => handleFrequencyChange(cluster.id, "more", cluster.artists)}
              >
                Чаще
              </button>
              <button
                type="button"
                className="taste-segmented-btn"
                data-state="normal"
                data-active={cluster.frequency === "normal"}
                onClick={() => handleFrequencyChange(cluster.id, "normal", cluster.artists)}
              >
                Средне
              </button>
              <button
                type="button"
                className="taste-segmented-btn"
                data-state="less"
                data-active={cluster.frequency === "less"}
                onClick={() => handleFrequencyChange(cluster.id, "less", cluster.artists)}
              >
                Реже
              </button>
              <button
                type="button"
                className="taste-segmented-btn"
                data-state="never"
                data-active={cluster.frequency === "never"}
                onClick={() => handleFrequencyChange(cluster.id, "never", cluster.artists)}
              >
                Нет
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

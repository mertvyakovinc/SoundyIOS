import React, { useEffect, useId, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { invoke, isTauri } from "@tauri-apps/api/core";
import { audioPlayer } from "../services/audioPlayer";
import { eqCurve, equalizerBands } from "../services/audioEffects";
import { discordRpc } from "../services/discordRpc";
import { musicApi } from "../services/musicApi";
import { appIconCatalog, colorThemes, defaultMenuOrder, fontCatalog, normalizeProxyUrl, resetPlayerPreferences, setPlayerPreference, trackMenuActions, trackSearchServiceLimit, trackSearchServices, usePlayerPreferences } from "../services/playerPreferences";
import { clearAllTrackCovers, getCustomCoverCount, saveAppearanceAsset, useAppearanceAsset, useCustomCoverVersion } from "../services/appearanceAssets";
import { InterfacePresets } from "./InterfacePresets";
import { ControlLayoutEditor } from "./ControlLayoutEditor";
import { Dropdown } from "./Dropdown";
import { TasteSettings } from "./TasteSettings";
import { settingsIcons } from "./settingsIcons";
import { AppleLyricsIcon } from "./AppleMusicIcons";
import { getServiceMeta } from "./SourceBadge";
import { ServiceMark } from "./ServiceMark";

type DesktopStartupSettings = { autostart: boolean; closeToTray: boolean };

const sections = [
  { id: "general", title: "Общее" },
  { id: "taste", title: "Вкус" },
  { id: "appearance", title: "Внешний вид" },
  { id: "playback", title: "Воспроизведение" },
  { id: "audio", title: "Аудио" },
  { id: "lyrics", title: "Тексты песен" },
  { id: "effects", title: "Эффекты" },
  { id: "navigation", title: "Навигация" },
  { id: "presets", title: "Пресеты" },
] as const;

export type Section = typeof sections[number]["id"];

const md3Components = [
  ["md3Loading", "Индикаторы загрузки", "Обложки и поиск"],
  ["md3Slider", "Стиль слайдера", "Настройки и полноэкранный плеер"],
  ["md3Switch", "Стиль переключателей", "Переключатели настроек"],
  ["md3Headings", "Заголовки экранов", "Поиск, артист и профиль"],
  ["md3Navigation", "Нижняя панель навигации", "Выбранный раздел и кнопки"],
  ["md3Floating", "Плавающая кнопка", "Кнопка возврата к плееру"],
  ["md3Profile", "Кнопки профиля", "Действия на странице профиля"],
  ["md3Player", "Плеер", "Панель управления и полноэкранный режим"],
] as const;

interface Props {
  isOpen: boolean;
  focusOnOpen?: boolean;
  isFullscreen: boolean;
  onClose: () => void;
  onToggleFullscreen: () => void;
  onOpenProfile: () => void;
  playlists: { id: string; title: string }[];
  initialSection?: Section;
  onSelectSection?: (section: Section) => void;
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return <section className="soundy-pref-group" aria-label={title}>
    <h3>{title}</h3>
    <div className="soundy-pref-stack">{children}</div>
  </section>;
}

function Disclosure({ title, count, children }: { title: string; count?: string; children: ReactNode }) {
  const [expanded, setExpanded] = useState(false);
  const id = useId();
  return <div className="soundy-pref-disclosure" data-expanded={expanded}>
    <button type="button" className="soundy-pref-disclosure-trigger" aria-expanded={expanded}
      aria-controls={id} onClick={() => setExpanded(value => !value)}>
      <span>{title}</span>
      {count && <span className="soundy-pref-md3-count">{count}</span>}
    </button>
    <div className="soundy-pref-disclosure-motion" id={id} inert={!expanded}>
      <div className="soundy-pref-disclosure-clip">
        <div className="soundy-pref-disclosure-content">{children}</div>
      </div>
    </div>
  </div>;
}

function Row({ title, detail, children }: { title: string; detail?: string; children: ReactNode }) {
  return <div className="soundy-pref-row">
    <div className="soundy-pref-copy">
      <span>{title}</span>
      {detail && <small>{detail}</small>}
    </div>
    {children}
  </div>;
}

function Toggle({ label, checked, onChange, disabled = false }: { label: string; checked: boolean; onChange: (value: boolean) => void; disabled?: boolean }) {
  return <button type="button" className="soundy-pref-switch" role="switch"
    aria-label={label} aria-checked={checked} disabled={disabled} onClick={() => onChange(!checked)}>
    <span aria-hidden="true">{checked && "✓"}</span>
  </button>;
}

function Choices<T extends string | number>({ label, value, options, onChange, preview }: {
  label: string; value: T; options: readonly (readonly [T, string])[];
  onChange: (value: T) => void; preview?: "theme" | "palette" | "radius" | "cover" | "progress";
}) {
  return <div className={preview ? "soundy-pref-preview-grid" : "soundy-pref-choices"} role="group" aria-label={label}>
    {options.map(([key, title]) => <button type="button" key={key} aria-pressed={key === value} onClick={() => onChange(key)}>
      {preview && <span className={`soundy-pref-preview preview-${preview}`} data-preview={key} aria-hidden="true" />}
      {title}
    </button>)}
  </div>;
}

function FileSlot({ kind }: { kind: "font" | "overlay" | "wallpaper" }) {
  const file = useAppearanceAsset(kind);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const isFont = kind === "font";
  const isWallpaper = kind === "wallpaper";
  async function choose(next: File | null) {
    setError("");
    setBusy(true);
    try {
      if (next) {
        const allowed = isFont
          ? /\.(ttf|otf)$/i
          : isWallpaper
            ? /\.(png|jpe?g|webp|gif|mp4|webm|mov)$/i
            : /\.(png|gif|mp4|webm)$/i;
        if (!allowed.test(next.name)) throw new Error("Формат файла не поддерживается.");
        const limit = isFont ? 10 : isWallpaper ? 100 : 50;
        if (next.size > limit * 1024 * 1024) throw new Error(`Максимальный размер файла: ${limit} МБ.`);
        if (isFont) {
          await new FontFace("Soundy Font Check", await next.arrayBuffer()).load()
            .catch(() => { throw new Error("Не удалось прочитать шрифт."); });
        }
      }
      await saveAppearanceAsset(kind, next);
      if (isFont) setPlayerPreference("font", next ? "custom" : "inter");
      else if (isWallpaper) setPlayerPreference("wallpaperEnabled", Boolean(next));
      else setPlayerPreference("showCustomOverlay", Boolean(next));
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Не удалось сохранить файл.");
    } finally { setBusy(false); }
  }
  const title = isFont ? "Свой шрифт" : isWallpaper ? "Живые / фото обои" : "Свой оверлей";
  const hint = isFont
    ? "TTF или OTF, до 10 МБ"
    : isWallpaper
      ? "PNG, JPG, WebP, GIF, MP4 или WebM, до 100 МБ"
      : "PNG, GIF, MP4 или WebM, до 50 МБ";
  const accept = isFont
    ? ".ttf,.otf"
    : isWallpaper
      ? ".png,.jpg,.jpeg,.webp,.gif,.mp4,.webm,.mov,image/*,video/mp4,video/webm"
      : ".png,.gif,.mp4,.webm";
  return <div className="soundy-pref-block">
    <span>{title}</span>
    <small>{file?.name ?? hint}</small>
    <div className="soundy-pref-choices">
      <label className="soundy-pref-file">
        {busy ? "Сохраняю…" : file ? "Заменить файл" : isFont ? "Загрузить свой шрифт" : isWallpaper ? "Выбрать обои" : "Загрузить оверлей"}
        <input type="file" disabled={busy} accept={accept}
          onChange={event => {
            const next = event.currentTarget.files?.[0];
            event.currentTarget.value = "";
            if (next) void choose(next);
          }} />
      </label>
      {file && <button type="button" disabled={busy} onClick={() => void choose(null)}>Убрать</button>}
      {file && isFont && <button type="button" onClick={() => setPlayerPreference("font", "custom")}>Применить</button>}
    </div>
    {error && <small role="alert">{error}</small>}
  </div>;
}

interface RangeProps {
  title: string;
  detail: string;
  value: number;
  min: number;
  max: number;
  step: number;
  display: string;
  onChange: (value: number) => void;
  reset: number;
  children?: ReactNode;
}

function Range({ title, detail, value, min, max, step, display, onChange, reset, children }: RangeProps) {
  const id = useId();
  return <div className="soundy-pref-range">
    <div className="soundy-pref-range-head">
      <label htmlFor={id}>{title}</label>
      <output>{display}</output>
      <button type="button" className="soundy-pref-reset" aria-label={`Сбросить: ${title}`} title="Сбросить"
        disabled={value === reset} onClick={() => onChange(reset)}>↺</button>
    </div>
    {children}
    <input type="range" aria-label={title} aria-valuetext={display} value={value} min={min} max={max} step={step}
      id={id}
      style={{ "--fill": `${((value - min) / (max - min)) * 100}%` } as CSSProperties}
      onChange={e => onChange(Number(e.target.value))} />
    {detail && <small>{detail}</small>}
  </div>;
}

function AudioSettings() {
  const prefs = usePlayerPreferences();
  useCustomCoverVersion();
  const customCoversCount = getCustomCoverCount();
  const [outputs, setOutputs] = useState<MediaDeviceInfo[]>([]);
  const [routing, setRouting] = useState(false);
  const [message, setMessage] = useState("");
  const eqDialog = useRef<HTMLDialogElement>(null);
  const outputSupported = audioPlayer.canSelectOutput();
  const curve = eqCurve(prefs);
  const [effectStatus, setEffectStatus] = useState(() => audioPlayer.effectStatus());
  useEffect(() => audioPlayer.subscribe(() => setEffectStatus(audioPlayer.effectStatus())), []);
  useEffect(() => {
    if (!outputSupported) return;
    let active = true;
    const refresh = () => void audioPlayer.listOutputs().then(devices => {
      if (active) setOutputs(devices);
    }).catch(() => { if (active) setMessage("Система не предоставила список аудиоустройств."); });
    refresh();
    navigator.mediaDevices.addEventListener("devicechange", refresh);
    return () => {
      active = false;
      navigator.mediaDevices.removeEventListener("devicechange", refresh);
    };
  }, [outputSupported]);
  async function selectOutput(id: string) {
    setRouting(true);
    setMessage("");
    try { await audioPlayer.setOutput(id); }
    catch (error) { setMessage(error instanceof Error ? error.message : "Не удалось выбрать устройство вывода."); }
    finally { setRouting(false); }
  }
  function setCurve(next: number[]) {
    if (prefs.rememberEq) setPlayerPreference("deviceEq", { ...prefs.deviceEq, [prefs.outputDevice || "@system"]: next });
    else setPlayerPreference("eq", next);
  }
  const signed = (value: number) => value > 0 ? `+${value}` : value.toString();

  return <>
    <Group title="Устройство вывода">
      <div className="soundy-pref-block">
        <span>Колонки и наушники</span>
        <Dropdown label="Колонки и наушники" value={prefs.outputDevice} disabled={!outputSupported || routing}
          onChange={id => void selectOutput(id)}
          options={[
            { value: "", label: "Системное" },
            ...(prefs.outputDevice && !outputs.some(device => device.deviceId === prefs.outputDevice)
              ? [{ value: prefs.outputDevice, label: "Ранее выбранное устройство" }] : []),
            ...outputs.map((device, index) => ({ value: device.deviceId, label: device.label || `Устройство ${index + 1}` })),
          ]} />
        {message && <small role="status">{message}</small>}
        {!outputSupported && <small>Эта среда использует только системный выход.</small>}
        {outputSupported && !outputs.length && <small>Система пока не показала дополнительные устройства.</small>}
      </div>
      <div className="soundy-pref-note">Эксклюзивный вывод в обход системного микшера требует отдельного нативного аудиодвижка.</div>
    </Group>
    <Group title="Плавный переход">
      <Range title="Плавный переход (Crossfade)" detail="Применяется, когда следующий поток уже готов к воспроизведению."
        value={prefs.crossfade} min={0} max={12} step={1} reset={0}
        display={prefs.crossfade ? `${prefs.crossfade} сек` : "Выкл"} onChange={v => setPlayerPreference("crossfade", v)} />
      <Row title="Отключать внутри одного альбома">
        <Toggle label="Отключать внутри одного альбома" checked={prefs.skipFadeInAlbum} onChange={v => setPlayerPreference("skipFadeInAlbum", v)} />
      </Row>
    </Group>
    <Group title="Обработка звука">
      <p className="soundy-pref-note" role="status">{effectStatus === "active"
        ? "Обработка звука подключена к текущему треку."
        : effectStatus === "unsupported"
          ? "Этот поток сейчас играет без обработки."
          : "Эффекты применяются к локальным файлам и поддерживаемым потокам."}</p>
      <Range title="Усиление баса (Bass Boost)" detail="Поднимает нижние частоты" value={prefs.bassBoost}
        min={0} max={100} step={5} reset={0} display={`${prefs.bassBoost}%`} onChange={v => setPlayerPreference("bassBoost", v)} />
      <Row title="Объём и сцена (Reverb)" detail={prefs.reverb === "surf" ? "Стереоэхо волнами с рассыпающимся хвостом" : "Пространственная реверберация звучания"}>
        <Choices label="Объём и сцена (Reverb)" value={prefs.reverb}
          options={[["off","Выкл"],["room","Комната"],["club","Клуб"],["hall","Зал"],["surf","Прибой"]]} onChange={v => setPlayerPreference("reverb", v)} />
      </Row>
      <Range title="Баланс каналов" detail="−100% (Л) · 0 · +100% (П)" value={prefs.channelBalance}
        min={-100} max={100} step={5} reset={0} display={`${signed(prefs.channelBalance)}%`} onChange={v => setPlayerPreference("channelBalance", v)} />
      <p className="soundy-pref-note">Изменение тональности без влияния на скорость пока недоступно.</p>
      <Row title="Эквалайзер" detail="Пять полос от 80 Гц до 10 кГц">
        <button type="button" className="soundy-pref-action" onClick={() => eqDialog.current?.showModal()}>Открыть эквалайзер</button>
      </Row>
      <Row title="Запоминать профиль для каждого устройства">
        <Toggle label="Запоминать профиль для каждого устройства" checked={prefs.rememberEq} onChange={v => setPlayerPreference("rememberEq", v)} />
      </Row>
    </Group>
    <dialog ref={eqDialog} className="soundy-layout-dialog soundy-eq-dialog" aria-labelledby="soundy-eq-title"
      onKeyDown={e => { if (e.key === "Escape") e.stopPropagation(); }}>
      <h2 id="soundy-eq-title">Эквалайзер</h2>
      <div className="soundy-pref-stack">
        {equalizerBands.map((frequency, i) => <Range key={frequency} title={frequency >= 1000 ? `${frequency / 1000} кГц` : `${frequency} Гц`}
          detail="" value={curve[i]} min={-12} max={12} step={1} reset={0} display={`${signed(curve[i])} дБ`}
          onChange={v => setCurve(curve.map((band, index) => index === i ? v : band))} />)}
      </div>
      <div className="soundy-pref-choices soundy-layout-actions">
        <button type="button" onClick={() => setCurve([0,0,0,0,0])}>Сбросить полосы</button>
        <button type="button" onClick={() => eqDialog.current?.close()}>Готово</button>
      </div>
    </dialog>
  </>;
}

export function SideSettingsPanel({ isOpen, focusOnOpen, isFullscreen, onClose, onToggleFullscreen, onOpenProfile, playlists, initialSection, onSelectSection }: Props) {
  const [section, setSection] = useState<Section>(initialSection || "general");
  const navRef = useRef<HTMLElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const prefs = usePlayerPreferences();

  useEffect(() => {
    if (isOpen && focusOnOpen) closeRef.current?.focus({ preventScroll: true });
  }, [isOpen, focusOnOpen]);

  React.useLayoutEffect(() => {
    const nav = navRef.current;
    const tab = nav?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (!nav || !tab) return;
    const position = () => {
      nav.style.setProperty("--tab-left", (tab.offsetLeft + 3) + "px");
      nav.style.setProperty("--tab-width", Math.max(0, tab.offsetWidth - 6) + "px");
    };
    position();
    const observer = new ResizeObserver(position);
    observer.observe(nav);
    Array.from(nav.children).forEach(button => observer.observe(button));
    return () => observer.disconnect();
  }, [section, isOpen]);

  useEffect(() => {
    const nav = navRef.current;
    if (!nav || !isOpen) return;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let frame = 0;
    let position = nav.scrollLeft;
    let target = position;
    let lastFrameAt = 0;

    function stopScroll() {
      cancelAnimationFrame(frame);
      frame = 0;
    }

    function animateScroll(now: number) {
      if (!nav) return;
      target = Math.min(target, Math.max(0, nav.scrollWidth - nav.clientWidth));
      const step = 1 - Math.exp(-(now - lastFrameAt) * prefs.animationSpeed / 65);
      lastFrameAt = now;
      position += (target - position) * step;
      if (Math.abs(target - position) <= 0.5) {
        nav.scrollLeft = target;
        frame = 0;
        return;
      }
      nav.scrollLeft = position;
      frame = requestAnimationFrame(animateScroll);
    }

    const onWheel = (event: WheelEvent) => {
      if (event.ctrlKey || nav.scrollWidth <= nav.clientWidth) return;
      if (Math.abs(event.deltaX) >= Math.abs(event.deltaY)) {
        stopScroll();
        return;
      }
      const unit = event.deltaMode === 1 ? 32 : event.deltaMode === 2 ? nav.clientWidth : 1;
      const delta = event.deltaY * unit;
      event.preventDefault();

      if (!prefs.animations || reducedMotion.matches) {
        stopScroll();
        nav.scrollLeft += delta;
        return;
      }

      if (!frame) {
        position = target = nav.scrollLeft;
        lastFrameAt = performance.now();
      }
      target = Math.max(0, Math.min(nav.scrollWidth - nav.clientWidth, target + delta));
      if (!frame && target !== position) frame = requestAnimationFrame(animateScroll);
    };
    nav.addEventListener("wheel", onWheel, { passive: false });
    nav.addEventListener("pointerdown", stopScroll);
    reducedMotion.addEventListener("change", stopScroll);
    return () => {
      stopScroll();
      nav.removeEventListener("wheel", onWheel);
      nav.removeEventListener("pointerdown", stopScroll);
      reducedMotion.removeEventListener("change", stopScroll);
    };
  }, [isOpen, section, prefs.animations, prefs.animationSpeed]);

  useEffect(() => {
    const nav = navRef.current;
    const tab = nav?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (!isOpen || !nav || !tab) return;
    const navBounds = nav.getBoundingClientRect();
    const tabBounds = tab.getBoundingClientRect();
    const left = tabBounds.left - navBounds.left;
    const right = tabBounds.right - navBounds.right;
    const delta = left < 0 ? left : Math.max(0, right);
    if (Math.abs(delta) < 1) return;
    const smooth = prefs.animations && !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    nav.scrollBy({ left: delta / (nav.currentCSSZoom || 1), behavior: smooth ? "smooth" : "instant" });
  }, [isOpen, section, prefs.animations]);


  useEffect(() => {
    if (initialSection) setSection(initialSection);
  }, [initialSection]);
  useCustomCoverVersion();
  const customCoversCount = getCustomCoverCount();
  const [quality, setQuality] = useState(() => audioPlayer.getAudioQuality());
  const [discord, setDiscord] = useState(() => discordRpc.getEnabled());
  const [musixmatch, setMusixmatch] = useState(() => musicApi.isMusixmatchEnabled());
  const [cacheMessage, setCacheMessage] = useState("");
  const [proxyDraft, setProxyDraft] = useState(prefs.proxyUrl);
  const [proxyMessage, setProxyMessage] = useState("");
  const [proxyBusy, setProxyBusy] = useState(false);
  const resetDialog = useRef<HTMLDialogElement>(null);
  const offset = prefs.lyricOffset;
  const tauri = isTauri();
  const proxyAvailable = tauri && typeof navigator !== "undefined" && /Windows/i.test(navigator.userAgent);
  const [startupSettings, setStartupSettings] = useState<DesktopStartupSettings | null>(null);
  const [startupBusy, setStartupBusy] = useState(false);
  const [startupMessage, setStartupMessage] = useState("");

  useEffect(() => {
    if (!isOpen || !proxyAvailable) return;
    let active = true;
    void invoke<DesktopStartupSettings>("desktop_startup_settings").then(settings => {
      if (active) setStartupSettings(settings);
    }).catch(() => {
      if (active) setStartupMessage("Не удалось прочитать параметры запуска Windows.");
    });
    return () => { active = false; };
  }, [isOpen, proxyAvailable]);

  async function changeStartupSetting(setting: keyof DesktopStartupSettings, enabled: boolean) {
    if (startupBusy) return;
    setStartupBusy(true);
    setStartupMessage("");
    try {
      await invoke("set_desktop_startup_setting", { setting, enabled });
      setStartupSettings(previous => previous && { ...previous, [setting]: enabled });
    } catch (error) {
      setStartupMessage(String(error));
    } finally {
      setStartupBusy(false);
    }
  }

  async function checkSoundyProxy(enable = false) {
    setProxyMessage("");
    setProxyBusy(true);
    try {
      await musicApi.testSoundyProxy();
      if (enable) setPlayerPreference("soundyProxy", true);
      setProxyMessage("Прокси Soundy получил ответ от Яндекс Музыки.");
    } catch (error) {
      const message = error instanceof Error ? error.message : "";
      setProxyMessage(message.includes("HTTP 451")
        ? message
        : "Прокси Soundy не ответил или Яндекс Музыка недоступна с сервера.");
    } finally {
      setProxyBusy(false);
    }
  }

  useEffect(() => setProxyDraft(prefs.proxyUrl), [prefs.proxyUrl]);

  const applyProxy = async () => {
    let proxyUrl: string;
    try {
      proxyUrl = normalizeProxyUrl(proxyDraft);
    } catch (error) {
      setProxyMessage(error instanceof Error ? error.message : "Проверь адрес прокси.");
      return;
    }
    setProxyBusy(true);
    setProxyMessage("");
    try {
      await musicApi.saveNetworkProxy(proxyUrl);
      setPlayerPreference("proxyUrl", proxyUrl);
      setProxyMessage(proxyUrl
        ? "Сохранено. Перезапусти Soundy, чтобы прокси использовался и для аудио."
        : "Прокси отключён. Перезапусти Soundy, чтобы это применилось к аудио.");
    } catch (error) {
      setProxyMessage(error instanceof Error ? error.message : "Не удалось сохранить прокси.");
    } finally {
      setProxyBusy(false);
    }
  };

  const verifyProxy = async () => {
    setProxyBusy(true);
    setProxyMessage("");
    try {
      const contentType = await musicApi.testProxy(proxyDraft);
      setProxyMessage("Прокси отвечает (" + contentType + ").");
    } catch (error) {
      setProxyMessage(error instanceof Error ? error.message : "Прокси не ответил.");
    } finally {
      setProxyBusy(false);
    }
  };

  return <aside id="soundy-settings-dialog" className="soundy-preferences"
    aria-label="Настройки Soundy" inert={!isOpen}
    onKeyDown={e => {
      if (isOpen && e.key === "Escape") { e.stopPropagation(); onClose(); }
    }}>
    <header className="soundy-pref-header">
      <strong>Настройки</strong>
      <button ref={closeRef} type="button" className="soundy-pref-close" onClick={onClose} aria-label="Закрыть настройки"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg></button>
    </header>
    <nav ref={navRef} className="soundy-pref-nav" aria-label="Разделы настроек">
      {sections.map(({ id, title }) => (
        <button key={id} type="button" aria-pressed={id === section} onClick={() => { setSection(id); onSelectSection?.(id); }}>
          {id === "lyrics" ? <AppleLyricsIcon className="soundy-pref-nav-icon" size={20} /> : (
            <svg className="soundy-pref-nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor"
              strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d={settingsIcons[id]} />
            </svg>
          )}
          {title}
        </button>
      ))}
    </nav>
    <div key={section} className="soundy-pref-content">
      <h2>{sections.find(item => item.id === section)?.title}</h2>
      {section === "taste" && <TasteSettings />}
      {section === "appearance" && <>
        <Group title="Тема">
          <div className="soundy-pref-block">
            <Choices label="Основные темы" value={prefs.theme} preview="theme"
              options={[["light","Светлая"],["dark","Тёмная"],["gray","Серая"],["dynamic","Динамическая"]]}
              onChange={v => setPlayerPreference("theme", v)} />
          </div>
          <div className="soundy-pref-block">
            <span>Цветовые темы</span>
            <Choices label="Цветовые темы" value={prefs.theme} preview="palette" options={colorThemes}
              onChange={v => setPlayerPreference("theme", v)} />
          </div>
          <Row title="Чисто чёрный AMOLED-режим" detail="Убирает оттенок с основных поверхностей тёмной темы">
            <Toggle label="Чисто чёрный AMOLED-режим" checked={prefs.amoled} onChange={v => setPlayerPreference("amoled", v)} />
          </Row>
          <Row title="Автопереключение по расписанию">
            <Toggle label="Автопереключение по расписанию" checked={prefs.scheduled} onChange={v => setPlayerPreference("scheduled", v)} />
          </Row>
          {prefs.scheduled && <div className="soundy-pref-block soundy-pref-schedule">
            <label>Светлая с <input type="time" value={prefs.lightStart} onChange={e => e.target.value && setPlayerPreference("lightStart", e.target.value)} /></label>
            <label>Тёмная с <input type="time" value={prefs.darkStart} onChange={e => e.target.value && setPlayerPreference("darkStart", e.target.value)} /></label>
            {prefs.lightStart === prefs.darkStart && <small>Укажи разное время для светлой и тёмной темы.</small>}
          </div>}
        </Group>
        <Group title="Разметка">
          <Row title="Системные шрифты" detail="Использовать системный шрифт вместо выбранного в списке">
            <Toggle label="Системные шрифты" checked={prefs.font === "system"}
              onChange={v => setPlayerPreference("font", v ? "system" : "inter")} />
          </Row>
          <Row title="Системные эмодзи" detail="Показывать эмодзи в цветном системном начертании">
            <Toggle label="Системные эмодзи" checked={prefs.systemEmojis} onChange={v => setPlayerPreference("systemEmojis", v)} />
          </Row>
        </Group>
        <Group title="Material Design 3">
          <Row title="Элементы Material 3" detail="Применить обновлённые элементы к выбранным частям Soundy">
            <Toggle label="Элементы Material 3" checked={prefs.elementStyle === "material"}
              onChange={v => setPlayerPreference("elementStyle", v ? "material" : "standard")} />
          </Row>
          <Row title="Точечный шрифт Nothing" detail="Точечные заголовки, таймкоды и красные акценты в стиле Nothing OS">
            <Toggle label="Точечный шрифт Nothing" checked={prefs.nothingDots}
              onChange={v => setPlayerPreference("nothingDots", v)} />
          </Row>
          <Disclosure title="Настроить компоненты"
            count={`${md3Components.filter(([key]) => prefs[key]).length}/${md3Components.length}`}>
            <div className={`soundy-pref-md3-list ${prefs.elementStyle !== "material" ? "is-inactive" : ""}`}>
              {md3Components.map(([key, title, detail]) => <React.Fragment key={key}>
                <Row title={title} detail={detail}>
                  <Toggle label={title} checked={prefs[key]} disabled={prefs.elementStyle !== "material"}
                    onChange={value => setPlayerPreference(key, value)} />
                </Row>
                {key === "md3Player" && prefs.md3Player && prefs.elementStyle === "material" && (
                  <div className="soundy-pref-md3-subsetting">
                    <Row title="Цвета из обложки" detail="Кнопки и прогресс в полноэкранном плеере">
                      <Toggle label="Цвета из обложки" checked={prefs.md3PlayerCoverColors}
                        onChange={value => setPlayerPreference("md3PlayerCoverColors", value)} />
                    </Row>
                  </div>
                )}
              </React.Fragment>)}
            </div>
            {prefs.elementStyle !== "material" && <small className="soundy-pref-md3-hint">Включи Material 3, чтобы применять эти варианты.</small>}
          </Disclosure>
          <div className="soundy-pref-block"><span>Скругление углов</span>
            <Choices label="Скругление углов" value={prefs.radius} preview="radius"
              options={[["none","Нет"],["small","Маленькое"],["medium","Среднее"],["pill","Капсула"]]}
              onChange={v => setPlayerPreference("radius", v)} />
          </div>
          <div className="soundy-pref-block desktop-interface-scale"><span>Масштаб интерфейса</span>
            <Choices label="Масштаб интерфейса" value={prefs.interfaceScale}
              options={[75,90,100,110,125].map(value => [value,`${value}%`] as const)}
              onChange={v => setPlayerPreference("interfaceScale", v)} />
          </div>
        </Group>
        <Group title="Шрифты">
          <div className="soundy-pref-block">
            {prefs.font === "system"
              ? <span>Используется системный шрифт</span>
              : <Choices label="Шрифт" value={prefs.font}
                options={fontCatalog
                  .filter(item => item.id !== "system" && (item.id !== "custom" || prefs.font === "custom"))
                  .map(item => [item.id, item.label] as const)}
                onChange={v => setPlayerPreference("font", v)} />}
            {prefs.font === "custom" && <small>Используется загруженный шрифт.</small>}
          </div>
          <FileSlot kind="font" />
        </Group>
        <Group title="Анимации">
          <Row title="Включить анимации">
            <Toggle label="Включить анимации" checked={prefs.animations} onChange={v => setPlayerPreference("animations", v)} />
          </Row>
          <Row title="Упругая реакция аватаров" detail="Аватары слегка реагируют на наведение и нажатие">
            <Toggle label="Упругая реакция аватаров" checked={prefs.avatarMotion} onChange={v => setPlayerPreference("avatarMotion", v)} />
          </Row>
          {prefs.animations && <Range title="Скорость анимаций" detail="Переходы и фон полноэкранного плеера" min={0.5} max={2} step={0.1}
            value={prefs.animationSpeed} reset={1} display={`${prefs.animationSpeed}×`} onChange={v => setPlayerPreference("animationSpeed", v)} />}
        </Group>
        <Group title="Живые и фото-обои">
          <FileSlot kind="wallpaper" />
          <Row title="Показывать обои" detail="Фон из фото, GIF или видео за всем окном">
            <Toggle label="Показывать обои" checked={prefs.wallpaperEnabled} onChange={v => setPlayerPreference("wallpaperEnabled", v)} />
          </Row>
          <Row title="Стеклянные панели" detail="Полупрозрачный фон с размытием, чтобы видеть обои сквозь интерфейс">
            <Toggle label="Стеклянные панели" checked={prefs.glassCards} onChange={v => setPlayerPreference("glassCards", v)} />
          </Row>
          <Range title="Прозрачность обоев" detail="Насыщенность фона за интерфейсом" min={10} max={100} step={5} value={prefs.wallpaperOpacity} reset={45}
            display={`${prefs.wallpaperOpacity}%`} onChange={v => setPlayerPreference("wallpaperOpacity", v)} />
          <Range title="Размытие обоев" detail="Сила размытия фото или видео-фона" min={0} max={32} step={1} value={prefs.wallpaperBlur} reset={0}
            display={`${prefs.wallpaperBlur} px`} onChange={v => setPlayerPreference("wallpaperBlur", v)} />
        </Group>
        <Group title="Акцент, плотность и обложки">
          <div className="soundy-pref-block">
            <span>Свой акцентный цвет</span>
            <div className="soundy-pref-choices" style={{ alignItems: "center" }}>
              <input
                type="color"
                aria-label="Выбрать акцентный цвет"
                value={prefs.customAccent || "#ffffff"}
                onChange={e => setPlayerPreference("customAccent", e.currentTarget.value)}
                style={{ width: 34, height: 28, padding: 0, border: "1px solid rgba(255,255,255,0.2)", borderRadius: 8, background: "transparent", cursor: "pointer" }}
              />
              {["#ff3b5c", "#8b5cf6", "#3b82f6", "#10b981", "#f59e0b"].map(hex => (
                <button
                  key={hex}
                  type="button"
                  aria-label={`Цвет ${hex}`}
                  aria-pressed={prefs.customAccent.toLowerCase() === hex}
                  onClick={() => setPlayerPreference("customAccent", hex)}
                  style={{ width: 26, height: 26, minWidth: 26, padding: 0, borderRadius: "50%", background: hex, border: prefs.customAccent.toLowerCase() === hex ? "2px solid #fff" : "1px solid rgba(255,255,255,0.2)" }}
                />
              ))}
              {prefs.customAccent && (
                <button type="button" onClick={() => setPlayerPreference("customAccent", "")}>Сброс</button>
              )}
            </div>
          </div>
          <div className="soundy-pref-block">
            <span>Плотность списков</span>
            <Choices label="Плотность списков" value={prefs.uiDensity}
              options={[["compact", "Компактно"], ["normal", "Обычно"], ["cozy", "Уютно"]]}
              onChange={v => setPlayerPreference("uiDensity", v)} />
          </div>
          <Row title="Минимализм в списках" detail="Скрывать длительность и лишние подписи у треков">
            <Toggle label="Минимализм в списках" checked={prefs.hideTrackMeta} onChange={v => setPlayerPreference("hideTrackMeta", v)} />
          </Row>
          <Range title="Скорость волны прогресса" detail="Длительность одного цикла волны в Material 3" min={800} max={4000} step={100} value={prefs.waveSpeed} reset={2200}
            display={`${(prefs.waveSpeed / 1000).toFixed(1)} с`} onChange={v => setPlayerPreference("waveSpeed", v)} />
          <Range title="Высота волны прогресса" detail="Амплитуда и толщина волнистой полосы" min={6} max={16} step={1} value={prefs.waveHeight} reset={10}
            display={`${prefs.waveHeight} px`} onChange={v => setPlayerPreference("waveHeight", v)} />
          <div className="soundy-pref-block">
            <span>Свои обложки треков</span>
            <small>Нажми правой кнопкой мыши по любому треку → «Заменить обложку». Заменено: {customCoversCount}</small>
            {customCoversCount > 0 && (
              <div className="soundy-pref-choices">
                <button type="button" onClick={() => void clearAllTrackCovers()}>Сбросить все обложки</button>
              </div>
            )}
          </div>
        </Group>
        <Group title="Иконка приложения">
          <div className="soundy-pref-block"><small>Меняет логотип в интерфейсе и значок окна на панели задач.</small>
            <div className="soundy-pref-icon-grid" role="radiogroup" aria-label="Вариант иконки">
              {appIconCatalog.map(item => <label key={item.id} title={item.label}>
                <span aria-hidden="true" style={{ background: item.bg }}><img src={item.src} alt="" /></span>
                <input type="radio" name="soundy-app-icon" aria-label={item.label}
                  checked={prefs.appIcon === item.id} onChange={() => setPlayerPreference("appIcon", item.id)} />
              </label>)}
            </div>
          </div>
        </Group>
      </>}
      {section === "playback" && <>
        <Group title="Плеер">
          <div className="soundy-pref-block"><span>Стиль обложки</span>
            <Choices label="Стиль обложки" value={prefs.coverStyle} preview="cover"
              options={[["vinyl","Винил"],["full","Полноэкранная"],["blur","Размытый фон"]]}
              onChange={v => setPlayerPreference("coverStyle", v)} />
          </div>
          <div className="soundy-pref-block"><span>Вид прогресс-бара</span>
            <Choices label="Вид прогресс-бара" value={prefs.progressStyle} preview="progress"
              options={[["classic","Классика"],["wave","Волна"],["material","Material You"]]}
              onChange={v => setPlayerPreference("progressStyle", v)} />
          </div>
          <Range title="Скорость трека" detail={prefs.pitchWithSpeed ? "Темп и высота тона меняются вместе" : "Темп трека с сохранением высоты тона"} value={prefs.playbackRate}
            min={0.75} max={1.5} step={0.05} reset={1} display={`${prefs.playbackRate.toFixed(2).replace(".", ",")}×`} onChange={v => setPlayerPreference("playbackRate", v)} />
          <Row title="Менять тон со скоростью" detail="Slowed / Nightcore эффект: высота тона меняется пропорционально скорости">
            <Toggle label="Менять тон со скоростью" checked={prefs.pitchWithSpeed} onChange={v => setPlayerPreference("pitchWithSpeed", v)} />
          </Row>
          <Row title="Обложка целиком" detail="Сохранять края обложки в полноэкранном плеере">
            <Toggle label="Обложка целиком" checked={prefs.wholeCover} onChange={v => setPlayerPreference("wholeCover", v)} />
          </Row>
          <Row title="Клип" detail="Показывать видеошот или фрагмент клипа из Яндекс Музыки за полноэкранным плеером">
            <Toggle label="Клип" checked={prefs.fullscreenVideoBackground}
              onChange={enabled => setPlayerPreference("fullscreenVideoBackground", enabled)} />
          </Row>
        </Group>
        <Group title="Очередь">
          <Row title="Предзагрузка трека" detail="Подготовить следующий доступный поток заранее">
            <Toggle label="Предзагрузка трека" checked={prefs.preloadNext} onChange={v => setPlayerPreference("preloadNext", v)} />
          </Row>
          <Row title="Зациклить очередь" detail="После последнего трека вернуться к первому">
            <Toggle label="Зациклить очередь" checked={prefs.repeatQueue} onChange={v => setPlayerPreference("repeatQueue", v)} />
          </Row>
          <Row title="Продолжать очередь похожими треками" detail="После окончания списка искать похожую музыку. Если подходящих треков нет, применяется настройка повтора.">
            <Toggle label="Продолжать очередь похожими треками" checked={prefs.continueSimilar} onChange={v => setPlayerPreference("continueSimilar", v)} />
          </Row>
          <Row title="Пауза при отключении наушников" detail="Работает для выбранного устройства вывода, если система сообщает о его отключении.">
            <Toggle label="Пауза при отключении наушников" checked={prefs.pauseOnDisconnect} onChange={v => setPlayerPreference("pauseOnDisconnect", v)} />
          </Row>
        </Group>
        <Group title="Управление">
          <Row title="Запуск трека">
            <Choices label="Запуск трека" value={prefs.doubleClickTracks ? "double" : "single"}
              options={[["single","Один клик"],["double","Двойной клик"]]} onChange={v => setPlayerPreference("doubleClickTracks", v === "double")} />
          </Row>
          <Row title="Кнопка «Назад»">
            <Choices label="Кнопка «Назад»" value={prefs.previousImmediately ? "previous" : "restart"}
              options={[["restart","В начало трека"],["previous","Сразу предыдущий"]]} onChange={v => setPlayerPreference("previousImmediately", v === "previous")} />
          </Row>
          <Row title="Шаг перемотки" detail="Стрелки влево и вправо в полноэкранном плеере.">
            <Choices label="Шаг перемотки" value={prefs.seekStep} options={[5,10,15,30].map(v => [v, `${v} сек`] as const)}
              onChange={v => setPlayerPreference("seekStep", v)} />
          </Row>
        </Group>
      </>}
      {section === "effects" && <><Group title="Полноэкранный плеер">
        <div className="soundy-pref-block"><span>Атмосферные эффекты</span>
          <Choices label="Частицы" value={prefs.particles} options={[["none","Нет"],["dust","Пыль"],["rain","Дождь"],["glow","Свечение"]]}
            onChange={v => setPlayerPreference("particles", v)} />
        </div>
        <Range title="Прозрачность" detail="Интенсивность частиц и загруженного слоя" value={prefs.effectOpacity}
          min={0} max={100} step={5} reset={35} display={`${prefs.effectOpacity}%`} onChange={v => setPlayerPreference("effectOpacity", v)} />
        <FileSlot kind="overlay" />
        <Row title="Караоке-оверлей" detail="Текущая строка песни поверх вкладок Soundy">
          <Toggle label="Караоке-оверлей" checked={prefs.karaoke} onChange={v => setPlayerPreference("karaoke", v)} />
        </Row>
      </Group>
      <Group title="Аудио-реактив">
        <p className="soundy-pref-note">Анализ звучания доступен для локальных файлов.</p>
        <Row title="Пульсация волны под бит" detail="Фоновая волна в полноэкранном плеере реагирует на ритм">
          <Toggle label="Пульсация волны под бит" checked={prefs.beatPulse} onChange={v => setPlayerPreference("beatPulse", v)} />
        </Row>
        <Row title="Умная подсветка под звучание" detail="Оттенок меняется по тембру, яркость по интенсивности звука">
          <Toggle label="Умная подсветка под звучание" checked={prefs.timbreLighting} onChange={v => setPlayerPreference("timbreLighting", v)} />
        </Row>
      </Group>
      <Group title="Системный мини-оверлей">
        <p className="soundy-pref-note">Оверлей поверх других окон и игр пока недоступен.</p>
      </Group></>}
      {section === "presets" && <>
        <Group title="Раскладка интерфейса">
          <ControlLayoutEditor value={prefs.layout} onApply={layout => setPlayerPreference("layout", layout)} />
        </Group>
        <Group title="Кнопки мини-плеера">
          <Row title="Кнопка избранного"><Toggle label="Кнопка избранного" checked={prefs.miniLike} onChange={v => setPlayerPreference("miniLike", v)} /></Row>
          <Row title="Следующий трек"><Toggle label="Кнопка следующего трека" checked={prefs.miniNext} onChange={v => setPlayerPreference("miniNext", v)} /></Row>
          <div className="soundy-pref-block">
            <span>Быстрое сохранение в плейлист</span>
            <Dropdown label="Быстрое сохранение в плейлист"
              value={playlists.some(p => p.id === prefs.quickPlaylist) ? prefs.quickPlaylist : ""}
              onChange={id => setPlayerPreference("quickPlaylist", id)}
              options={[{ value: "", label: "Выключено" }, ...playlists.map(p => ({ value: p.id, label: p.title }))]} />
          </div>
        </Group>
        <Group title="Сборки интерфейса"><InterfacePresets /></Group>
      </>}
      {section === "navigation" && <>
        <Group title="Закреплённые плейлисты">
          <p className="soundy-pref-note">До четырёх плейлистов в меню нижней панели на компьютере.</p>
          {playlists.length === 0 && <p className="soundy-pref-note">Плейлистов пока нет.</p>}
          {playlists.map(({id, title}) => {
            const active = prefs.pinnedPlaylists.includes(id);
            return <label key={id} className="soundy-pref-row">
              <span className="soundy-pref-copy">{title}</span>
              <input type="checkbox" checked={active} disabled={!active && prefs.pinnedPlaylists.length >= 4}
                onChange={() => setPlayerPreference("pinnedPlaylists", active ? prefs.pinnedPlaylists.filter(item => item !== id) : [...prefs.pinnedPlaylists, id])} />
            </label>;
          })}
        </Group>
        <Group title="Контекстное меню">
          <Disclosure title="Настроить контекстное меню (ПКМ)">
            {prefs.menuOrder.map((id, index) => {
              const move = (direction: number) => {
                const next = [...prefs.menuOrder];
                [next[index], next[index + direction]] = [next[index + direction], next[index]];
                setPlayerPreference("menuOrder", next);
              };
              return <div key={id} className="soundy-pref-menu-line">
                <label><input type="checkbox" checked={!prefs.hiddenMenuActions.includes(id)} onChange={e => {
                  setPlayerPreference("hiddenMenuActions", e.target.checked ? prefs.hiddenMenuActions.filter(item => item !== id) : [...prefs.hiddenMenuActions, id]);
                }} /> {trackMenuActions[id]}</label>
                <div className="soundy-pref-choices">
                  <button type="button" disabled={index === 0} aria-label={`Выше: ${trackMenuActions[id]}`} onClick={() => move(-1)}>↑</button>
                  <button type="button" disabled={index === prefs.menuOrder.length - 1} aria-label={`Ниже: ${trackMenuActions[id]}`} onClick={() => move(1)}>↓</button>
                </div>
              </div>;
            })}
            <div className="soundy-pref-choices">
              <button type="button" onClick={() => { setPlayerPreference("menuOrder", defaultMenuOrder); setPlayerPreference("hiddenMenuActions", []); }}>Сбросить меню</button>
            </div>
          </Disclosure>
        </Group>
      </>}
      {section === "lyrics" && <>
        <Group title="Чтение и синхронизация">
          <Range title="Размер текста" detail="Размер строк в полноэкранном плеере" value={prefs.lyricSize}
            min={80} max={140} step={5} reset={100} display={`${prefs.lyricSize}%`} onChange={v => setPlayerPreference("lyricSize", v)}>
            <p className="soundy-pref-lyric-preview" data-lyric-effect={prefs.lyricEffect} data-lyric-reveal={prefs.lyricReveal} style={{ fontSize: `${22 * prefs.lyricSize / 100}px` }}>
              {(() => {
                const sample = "Музыка ближе, когда знаешь слова";
                if (prefs.lyricReveal === "none") return sample;
                if (prefs.lyricReveal === "words") {
                  const words = sample.split(" ");
                  return words.map((word, idx) => (
                    <React.Fragment key={idx}>
                      <span className="soundy-pref-lyric-unit" style={{ "--unit-i": idx, "--unit-n": words.length } as CSSProperties}>{word}</span>
                      {idx < words.length - 1 ? " " : null}
                    </React.Fragment>
                  ));
                }
                const chars = Array.from(sample);
                return chars.map((ch, idx) => (
                  ch === " "
                    ? " "
                    : <span key={idx} className="soundy-pref-lyric-unit" style={{ "--unit-i": idx, "--unit-n": chars.length } as CSSProperties}>{ch}</span>
                ));
              })()}
            </p>
          </Range>
          <Range title="Сдвиг текста" detail="Общий сдвиг поверх поправки для конкретного трека" value={offset}
            min={-3} max={3} step={0.1} reset={0} display={offset === 0 ? "0 с" : `${Math.abs(offset).toFixed(1).replace(".", ",")} с ${offset > 0 ? "раньше" : "позже"}`}
            onChange={v => setPlayerPreference("lyricOffset", v)} />
          <Row title="Выравнивание текста">
            <Choices label="Выравнивание текста" value={prefs.lyricAlign}
              options={[["center","По центру"],["left","По левому краю"]]} onChange={v => setPlayerPreference("lyricAlign", v)} />
          </Row>
          <Row title="Стиль текста" detail="Оформление активной и фоновых строк">
            <Choices label="Стиль текста" value={prefs.lyricEffect}
              options={[["none","Обычный"],["zoom","Масштаб"],["blur","Размытие"],["slide","Сдвиг"],["gradient","Градиент"],["shadow","Тень"],["outline","Контур"]]}
              onChange={v => setPlayerPreference("lyricEffect", v)} />
          </Row>
          <Row title="Появление текста" detail="Плавное осветление строки вслед за вокалом">
            <Choices label="Появление текста" value={prefs.lyricReveal}
              options={[["none","Вся строка"],["letters","Буква за буквой"],["words","Слово за словом"],["typewriter","Печать"]]}
              onChange={v => setPlayerPreference("lyricReveal", v)} />
          </Row>
          <Row title="Автопрокрутка за текущей строкой">
            <Toggle label="Автопрокрутка за текущей строкой" checked={prefs.lyricAutoScroll} onChange={v => setPlayerPreference("lyricAutoScroll", v)} />
          </Row>
        </Group>
        <Group title="Источники">
          <Row title="Musixmatch" detail="Искать текст песни также в Musixmatch">
            <Toggle label="Musixmatch" checked={musixmatch} onChange={v => { musicApi.setMusixmatchEnabled(v); setMusixmatch(v); }} />
          </Row>
        </Group>
      </>}
      {section === "audio" && <><Group title="Качество потока">
        {([
          ["320k", "Стандартное", "320", "Быстрее загружается"],
          ["1411k", "Lossless", "1411", "Если доступен поток без потерь"],
          ["4k", "Максимальное", "4000", "При наличии у источника"],
        ] as const).map(([value, label, bitrate, detail]) => (
          <button key={value} type="button" className="soundy-pref-quality" aria-pressed={quality === value}
            onClick={() => { audioPlayer.setAudioQuality(value); setQuality(value); }}>
            <span className="soundy-pref-copy"><span>{label}</span><small>{detail}</small></span>
            <span className="soundy-pref-bitrate">{bitrate} <small>кбит/с</small></span>
          </button>
        ))}
        <div className="soundy-pref-note">Фактический битрейт зависит от источника. Выбор применяется к следующему потоку.</div>
      </Group><AudioSettings /></>}
      {section === "general" && <>
        {proxyAvailable && <Group title="Запуск">
          <Row title="Автозапуск" detail="Открывает Soundy при входе в Windows.">
            <Toggle label="Автозапуск" checked={startupSettings?.autostart ?? false}
              disabled={!startupSettings || startupBusy} onChange={enabled => void changeStartupSetting("autostart", enabled)} />
          </Row>
          <Row title="Сворачивать в трей" detail="Крестик прячет окно в трей. Музыка продолжает играть.">
            <Toggle label="Сворачивать в трей" checked={startupSettings?.closeToTray ?? false}
              disabled={!startupSettings || startupBusy} onChange={enabled => void changeStartupSetting("closeToTray", enabled)} />
          </Row>
          <div className="soundy-pref-block">
            <span>Экономия ресурсов</span>
            <small>Приостанавливает анимированный фон и эффекты, пока окно свёрнуто или не в фокусе.</small>
            <Choices label="Экономия ресурсов" value={prefs.resourceSaving}
              options={[["off", "Выключено"], ["minimized", "При сворачивании"], ["background", "В фоне"]]}
              onChange={value => setPlayerPreference("resourceSaving", value)} />
          </div>
          {startupMessage && <p className="soundy-pref-note" role="status">{startupMessage}</p>}
        </Group>}
        <Group title="Предпочтительные сервисы треков">
          <div className="soundy-pref-block">
            <div className="soundy-pref-services" role="group" aria-label="Сервисы для поиска треков">
              {trackSearchServices.map(([id, title]) => {
                const selected = prefs.preferredTrackServices.includes(id);
                const { color } = getServiceMeta(id);
                return <button key={id} type="button" aria-pressed={selected} aria-label={title} title={title}
                  style={{ "--service-tint": color } as CSSProperties}
                  disabled={!selected && prefs.preferredTrackServices.length >= trackSearchServiceLimit}
                  onClick={() => setPlayerPreference("preferredTrackServices", selected
                    ? prefs.preferredTrackServices.filter(service => service !== id)
                    : [...prefs.preferredTrackServices, id])}>
                  <ServiceMark service={id} className="soundy-pref-service-logo" aria-hidden="true" />
                </button>;
              })}
            </div>
            <small>Выбери до трёх сервисов для поиска. Если ничего не выбрано, Soundy ищет по всем доступным сервисам.</small>
          </div>
        </Group>
        <Group title="Кэш запросов">
          <div className="soundy-pref-block">
            <span>Лимит записей в памяти</span>
            <Choices label="Лимит кэша запросов" value={prefs.requestCacheLimit}
              options={[[25,"25"],[100,"100"],[250,"250"],[500,"500"]]}
              onChange={v => { setCacheMessage(""); setPlayerPreference("requestCacheLimit", v); }} />
          </div>
          <Row title="Очистить кэш запросов" detail="Временные ответы сервиса. Загрузки и плейлисты не удаляются.">
            <button type="button" className="soundy-pref-action" onClick={() => { musicApi.clearRequestCache(); setCacheMessage("Кэш запросов очищен."); }}>Очистить</button>
          </Row>
          {cacheMessage && <p className="soundy-pref-note" role="status">{cacheMessage}</p>}
        </Group>
        {tauri && <Group title="Сеть">
          <Row title="Прокси Soundy" detail="Загружает каталог и доступные аудиопотоки Яндекс Музыки через сервер Soundy.">
            <Toggle label="Прокси Soundy" checked={prefs.soundyProxy} disabled={proxyBusy} onChange={enabled => {
              if (enabled) void checkSoundyProxy(true);
              else {
                setProxyMessage("");
                setPlayerPreference("soundyProxy", false);
              }
            }} />
          </Row>
          <Row title="Подключение к серверу Soundy">
            <button type="button" className="soundy-pref-action" disabled={proxyBusy} onClick={() => void checkSoundyProxy()}>Проверить</button>
          </Row>
          {proxyAvailable && <div className="soundy-pref-block">
            <label htmlFor="soundy-proxy-url">Адрес своего прокси</label>
            <input id="soundy-proxy-url" type="text" inputMode="url" autoComplete="off" spellCheck={false}
              placeholder="http://127.0.0.1:8080" value={proxyDraft}
              onChange={event => { setProxyDraft(event.target.value); setProxyMessage(""); }} />
            <small>HTTP, HTTPS или SOCKS5. Укажи адрес с портом без логина и пароля. API использует прокси сразу, аудиопотоки — после перезапуска Soundy.</small>
            <div className="soundy-pref-choices soundy-pref-proxy-actions">
              <button type="button" className="soundy-pref-action" disabled={proxyBusy} onClick={() => void applyProxy()}>Применить</button>
              <button type="button" className="soundy-pref-action" disabled={proxyBusy || !proxyDraft.trim()} onClick={() => void verifyProxy()}>Проверить</button>
            </div>
          </div>}
          {proxyMessage && <p className="soundy-pref-note" role="status">{proxyMessage}</p>}
        </Group>}
        <Group title="Приложение">
          <Row title="Перехватывать медиа-клавиши клавиатуры" detail="Воспроизведение, пауза и переключение треков через системные медиа-команды.">
            <Toggle label="Перехватывать медиа-клавиши клавиатуры" checked={prefs.mediaKeys} onChange={v => setPlayerPreference("mediaKeys", v)} />
          </Row>
          <div className="soundy-pref-block">
            <span>Резервная копия</span>
            <small>Сохраняет текущие настройки в JSON. Аудиофайлы, шрифты, оверлеи и данные входа в копию не входят.</small>
            <div className="soundy-pref-choices">
              <button type="button" onClick={() => {
                const { volume, isMuted } = audioPlayer.getState();
                const blob = new Blob([JSON.stringify({
                  format: "soundy-settings", version: 1, preferences: prefs,
                  playback: { quality, volume, isMuted }, integrations: { discord, musixmatch },
                }, null, 2)], {type:"application/json"});
                const url = URL.createObjectURL(blob);
                const link = document.createElement("a");
                link.href = url;
                link.download = "soundy-settings.json";
                link.click();
                setTimeout(() => URL.revokeObjectURL(url), 1000);
              }}>Экспорт настроек</button>
              <button type="button" onClick={() => resetDialog.current?.showModal()}>Сбросить всё</button>
            </div>
          </div>
          <dialog ref={resetDialog} className="soundy-layout-dialog" aria-labelledby="soundy-reset-title"
            onKeyDown={e => { if (e.key === "Escape") e.stopPropagation(); }}>
            <h2 id="soundy-reset-title">Сбросить настройки?</h2>
            <p>Вернутся стандартные параметры. Плейлисты, файлы и сохранённые пресеты останутся.</p>
            <div className="soundy-pref-choices soundy-layout-actions">
              <button type="button" autoFocus onClick={() => resetDialog.current?.close()}>Отмена</button>
              <button type="button" onClick={async () => {
                await audioPlayer.setOutput("").catch(() => {});
                await musicApi.saveNetworkProxy("").catch(() => {});
                if (proxyAvailable) {
                  const results = await Promise.allSettled((["autostart", "closeToTray"] as const)
                    .map(setting => invoke("set_desktop_startup_setting", { setting, enabled: false })));
                  if (results.every(result => result.status === "fulfilled")) {
                    setStartupSettings({ autostart: false, closeToTray: false });
                    setStartupMessage("");
                  } else {
                    setStartupMessage("Не удалось сбросить параметры запуска Windows.");
                    await invoke<DesktopStartupSettings>("desktop_startup_settings").then(setStartupSettings).catch(() => {});
                  }
                }
                resetPlayerPreferences();
                audioPlayer.setAudioQuality("4k"); setQuality("4k");
                audioPlayer.setVolume(75);
                discordRpc.setEnabled(true); setDiscord(true);
                musicApi.setMusixmatchEnabled(true); setMusixmatch(true);
                resetDialog.current?.close();
              }}>Сбросить настройки</button>
            </div>
          </dialog>
          <Row title="Профиль" detail="Открыть выбор аккаунта Soundy">
            <button type="button" className="soundy-pref-action" onClick={onOpenProfile}>Открыть</button>
          </Row>
          {tauri && <Row title="Режим окна" detail={isFullscreen ? "Полноэкранный" : "Оконный"}>
            <button type="button" className="soundy-pref-action" onClick={onToggleFullscreen}>{isFullscreen ? "Выйти" : "Во весь экран"}</button>
          </Row>}
        </Group>
        {tauri && <Group title="Интеграции">
          <Row title="Discord Rich Presence" detail="Показывать текущий трек в Discord">
            <Toggle label="Discord Rich Presence" checked={discord} onChange={v => { discordRpc.setEnabled(v); setDiscord(v); }} />
          </Row>
        </Group>}
      </>}
    </div>
  </aside>;
}

import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent, type MouseEvent } from "react";
import { accountTrackKey, profileStore, type AccountTrack } from "../services/profileStore";
import { trackActivation } from "../services/playerPreferences";
import type { PinnedTrack, UserPlaylist, UserProfile } from "../types/profile";
import type { SavedArtist } from "../App";
import { AppleHeartIcon, ApplePauseIcon, ApplePlayIcon, ContextMenuPinIcon } from "./AppleMusicIcons";
import { CoverImage } from "./CoverImage";
import { AccountManagement } from "./AccountManagement";
import { AccountSecurityView } from "./AccountSecurityView";
import { Dropdown } from "./Dropdown";
import { MusicDialog } from "./MusicDialog";
import { SourceBadge } from "./SourceBadge";
import { TrackArtistLinks } from "./TrackArtistLinks";
import type { Section } from "./SideSettingsPanel";
import "./ProfileView.css";

interface ProfileViewProps {
  initialTab?: Tab;
  currentTrack?: AccountTrack;
  isPlaying: boolean;
  onTogglePlay: () => void;
  onPlayTrack: (track: AccountTrack, queue?: AccountTrack[]) => void;
  onOpenArtist: (artist: string, source?: string) => void;
  onTrackContextMenu: (event: MouseEvent, track: AccountTrack) => void;
  recentTracks: AccountTrack[];
  likedTracks: AccountTrack[];
  savedArtists: SavedArtist[];
  onOpenPlaylist: (id: string) => void;
  onCreatePlaylist: () => void;
  onOpenAuth: () => void;
  onOpenSettings?: (section: Section) => void;
}

const tabs = [
  ["overview", "Обзор"], ["playlists", "Плейлисты"], ["liked", "Любимое"],
  ["artists", "Артисты"], ["history", "История"],
] as const;
type Tab = typeof tabs[number][0];
const placeholder = "/assets/placeholder.png";
const pinLimit = 3;
const avatarPresets = [
  "/assets/Covers/000282be7b8067c6d84789c3d5e075dd.jpg",
  "/assets/Covers/000011935303c33b773a58b2b37a5b1f.jpg",
  "/assets/Covers/0000cecedd2521e6ffb47ca1c9069802.jpg",
  "/assets/Covers/0003d8bbe57f491757c8e9d1aff12553.jpg",
  "/assets/Covers/00058b966f7bbf094072dc596421cde3.jpg",
  "/assets/Covers/0008a856ba958e6c60707560763b8a45.jpg",
];

function trackIdentity(track: PinnedTrack) {
  return track.id ? track.source + ":" + track.id : accountTrackKey(track);
}

function asTrack(track: PinnedTrack): AccountTrack {
  return { ...track, duration: track.duration || "0:00", cover: track.cover || placeholder };
}

function trackCount(count: number) {
  const last = count % 10, lastTwo = count % 100;
  const word = lastTwo >= 11 && lastTwo <= 14 ? "треков"
    : last === 1 ? "трек" : last >= 2 && last <= 4 ? "трека" : "треков";
  return new Intl.NumberFormat("ru").format(count) + " " + word;
}

function PlaylistShelf({ playlists, onOpen, compact = false }: {
  playlists: UserPlaylist[]; onOpen: (id: string) => void; compact?: boolean;
}) {
  return <ul className={compact ? "soundy-profile-shelf is-compact" : "soundy-profile-shelf"}>
    {playlists.map(playlist => (
      <li key={playlist.id}>
        <button type="button" className="soundy-profile-playlist" onClick={() => onOpen(playlist.id)}>
          <div className="soundy-profile-tile-cover">
            <CoverImage src={playlist.cover || placeholder} alt="" draggable={false} />
          </div>
          <strong>{playlist.title}</strong>
          <small>{trackCount(playlist.trackCount)}</small>
        </button>
      </li>
    ))}
  </ul>;
}

function ProfileTracks({ tracks, props, compact = false }: { tracks: AccountTrack[]; props: ProfileViewProps; compact?: boolean }) {
  const current = props.currentTrack?.title && trackIdentity(props.currentTrack);
  return <ol className={compact ? "soundy-profile-tracks is-compact" : "soundy-profile-tracks"}>
    {tracks.map((track, index) => {
      const key = trackIdentity(track);
      const isCurrent = current === key;
      const isPlaying = isCurrent && props.isPlaying;
      const liked = profileStore.isLiked(track);
      const play = () => isCurrent ? props.onTogglePlay() : props.onPlayTrack(track, tracks);
      const activation = trackActivation(play);
      return <li key={key + ":" + index} className="soundy-profile-track" data-current={isCurrent || undefined}
        onClick={event => { if (!(event.target as Element).closest("button")) activation.onClick(event); }}
        onDoubleClick={event => { if (!(event.target as Element).closest("button")) activation.onDoubleClick(); }}
        onContextMenu={event => props.onTrackContextMenu(event, track)}>
        <button type="button" className="soundy-profile-track-cover"
          aria-label={(isPlaying ? "На паузу: " : "Слушать: ") + track.title}
          onClick={event => { event.stopPropagation(); play(); }}>
          <CoverImage src={track.cover || placeholder} alt="" draggable={false} />
          <span aria-hidden="true">{isPlaying ? <ApplePauseIcon size={18} /> : <ApplePlayIcon size={18} />}</span>
        </button>
        <div className="soundy-profile-track-meta">
          <strong title={track.title}>{track.title}</strong>
          <span><TrackArtistLinks track={track} onOpenArtist={props.onOpenArtist} /></span>
        </div>
        <div className="soundy-profile-source"><SourceBadge source={track.source} size={14} /></div>
        <small className="soundy-profile-track-time">{track.duration}</small>
        <button className="soundy-profile-icon soundy-profile-like" type="button" aria-pressed={liked}
          aria-label={(liked ? "Убрать из любимого: " : "В любимое: ") + track.title}
          onClick={event => { event.stopPropagation(); profileStore.toggleLike(track); }}>
          <AppleHeartIcon size={17} liked={liked} />
        </button>
        <button className="soundy-profile-icon" type="button" aria-label={"Меню трека: " + track.title}
          onClick={event => { event.stopPropagation(); props.onTrackContextMenu(event, track); }}>
          <span aria-hidden="true">⋯</span>
        </button>
      </li>;
    })}
  </ol>;
}

function ProfileEdit({ profile, onDismiss }: { profile: UserProfile; onDismiss: () => void }) {
  const [name, setName] = useState(profile.name);
  const [username, setUsername] = useState(profile.username);
  const [bio, setBio] = useState(profile.bio);
  const [status, setStatus] = useState(profile.status);
  const [avatar, setAvatar] = useState(() => profileStore.getSetting("avatar-preset", ""));
  const [issue, setIssue] = useState("");
  const [saving, setSaving] = useState(false);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving || !name.trim()) return;
    setSaving(true);
    setIssue("");
    try {
      await profileStore.updateActiveProfile({
        name: name.trim(), username: username === profile.username ? undefined : username.trim(),
        status: status.trim(), bio: bio.trim(),
      });
      if (profileStore.getAccountId() !== profile.id) return;
      if (avatar !== profileStore.getSetting("avatar-preset", "")) profileStore.setSetting("avatar-preset", avatar);
      onDismiss();
    } catch (error) {
      setIssue(error instanceof Error ? error.message : "Не удалось обновить профиль.");
    } finally { setSaving(false); }
  }

  return <MusicDialog titleId="soundy-profile-edit-title" onDismiss={() => { if (!saving) onDismiss(); }}>
    <form className="soundy-profile-editor" onSubmit={save} aria-busy={saving}>
      <div className="soundy-dialog-header">
        <h2 className="soundy-dialog-title" id="soundy-profile-edit-title">Редактировать профиль</h2>
        <button type="button" className="soundy-dialog-close" aria-label="Закрыть" disabled={saving} onClick={onDismiss}>×</button>
      </div>
      <div className="soundy-dialog-body">
        <label>Имя<input className="soundy-input" maxLength={40} required value={name} onChange={event => setName(event.target.value)} /></label>
        <label>Никнейм<input className="soundy-input" maxLength={21} value={username}
          placeholder="@soundy" onChange={event => setUsername(event.target.value)} /></label>
        <label>Статус<input className="soundy-input" maxLength={60} value={status} onChange={event => setStatus(event.target.value)} /></label>
        <label>О себе<textarea className="soundy-input" maxLength={160} rows={3} value={bio} onChange={event => setBio(event.target.value)} /></label>
        <fieldset>
          <legend>Аватар</legend>
          <div className="soundy-profile-avatar-options">
            {avatarPresets.map((preset, index) => (
              <button key={preset} type="button" aria-label={"Аватар " + (index + 1)}
                aria-pressed={avatar === preset} onClick={() => setAvatar(preset)}>
                <img src={preset} width="40" height="40" alt="" />
              </button>
            ))}
            {avatar && <button className="soundy-profile-action" type="button" onClick={() => setAvatar("")}>Сбросить</button>}
          </div>
        </fieldset>
        {issue && <p className="auth-issue" role="alert">{issue}</p>}
      </div>
      <div className="soundy-dialog-footer">
        <button className="btn-glass-pill" type="button" disabled={saving} onClick={onDismiss}>Отмена</button>
        <button className="btn-primary-pill" type="submit" disabled={saving || !name.trim()}>{saving ? "Сохраняем…" : "Сохранить"}</button>
      </div>
    </form>
  </MusicDialog>;
}

function ShowcaseEdit({ profile, tracks, pinnedIds, onDismiss }: {
  profile: UserProfile; tracks: AccountTrack[]; pinnedIds: string[]; onDismiss: () => void;
}) {
  const candidates = new Map<string, PinnedTrack>();
  for (const track of [profile.pinnedTrack, ...tracks]) {
    if (track?.title && track.source !== "local" && !/^(?:blob|file|asset|data):/i.test(track.audioUrl || "")) {
      candidates.set(trackIdentity(track), track);
    }
  }
  const [trackKey, setTrackKey] = useState(profile.pinnedTrack ? trackIdentity(profile.pinnedTrack) : "");
  const [selected, setSelected] = useState(pinnedIds);
  const [limitMessage, setLimitMessage] = useState(false);
  const byId = new Map(profile.playlists.map(playlist => [playlist.id, playlist]));

  function toggle(id: string) {
    if (selected.includes(id)) {
      setSelected(ids => ids.filter(item => item !== id));
      setLimitMessage(false);
    } else if (selected.length >= pinLimit) {
      setLimitMessage(true);
    } else {
      setSelected(ids => [...ids, id]);
      setLimitMessage(false);
    }
  }

  function move(index: number, step: number) {
    const next = [...selected];
    [next[index], next[index + step]] = [next[index + step], next[index]];
    setSelected(next);
  }

  function save() {
    if (profileStore.getAccountId() !== profile.id) return;
    const previousTrack = profile.pinnedTrack ? trackIdentity(profile.pinnedTrack) : "";
    if (trackKey !== previousTrack) profileStore.setPinnedTrack(candidates.get(trackKey) ?? null);
    profileStore.setSetting("showcase-playlists", selected.filter(id => byId.has(id)));
    onDismiss();
  }

  return <MusicDialog titleId="soundy-profile-showcase-title" onDismiss={onDismiss}>
    <div className="soundy-dialog-header">
      <h2 className="soundy-dialog-title" id="soundy-profile-showcase-title">Настроить витрину</h2>
      <button type="button" className="soundy-dialog-close" aria-label="Закрыть" onClick={onDismiss}>×</button>
    </div>
    <div className="soundy-dialog-body soundy-profile-showcase-editor">
      <section>
        <h3>Трек профиля</h3>
        {candidates.size > 0 ? <Dropdown label="Трек профиля" value={trackKey} onChange={setTrackKey}
          options={[{ value: "", label: "Без трека" }, ...Array.from(candidates, ([value, track]) => ({
            value, label: track.title + " · " + track.artist,
          }))]} /> : <p>Открой меню у любого трека в Soundy и нажми «Закрепить в профиле».</p>}
      </section>
      <section>
        <h3>Закреплённые плейлисты <small>{selected.length} из {pinLimit}</small></h3>
        {selected.length > 0 && <ol className="soundy-profile-pin-order" aria-label="Порядок плейлистов">
          {selected.map((id, index) => {
            const playlist = byId.get(id);
            if (!playlist) return null;
            return <li key={id}><strong>{playlist.title}</strong>
              <button className="soundy-profile-icon" type="button" aria-label={"Выше: " + playlist.title}
                disabled={index === 0} onClick={() => move(index, -1)}>↑</button>
              <button className="soundy-profile-icon" type="button" aria-label={"Ниже: " + playlist.title}
                disabled={index === selected.length - 1} onClick={() => move(index, 1)}>↓</button>
              <button className="soundy-profile-icon" type="button" aria-label={"Открепить: " + playlist.title}
                onClick={() => toggle(id)}>×</button>
            </li>;
          })}
        </ol>}
        {!profile.playlists.length && <p>Создай плейлист в коллекции, чтобы закрепить его здесь.</p>}
        {profile.playlists.some(playlist => !selected.includes(playlist.id)) &&
          <ul className="soundy-profile-pin-options" aria-label="Доступные плейлисты">
            {profile.playlists.filter(playlist => !selected.includes(playlist.id)).map(playlist => (
              <li key={playlist.id}><button className="soundy-profile-pin-choice" type="button"
                aria-label={"Закрепить: " + playlist.title} onClick={() => toggle(playlist.id)}>
                <CoverImage src={playlist.cover || placeholder} alt="" draggable={false} />
                <span>{playlist.title}</span><span aria-hidden="true">+</span>
              </button></li>
            ))}
          </ul>}
        {limitMessage && <p role="status">Для нового плейлиста сначала освободи место на витрине.</p>}
      </section>
    </div>
    <div className="soundy-dialog-footer">
      <button className="btn-glass-pill" type="button" onClick={onDismiss}>Отмена</button>
      <button className="btn-primary-pill" type="button" onClick={save}>Сохранить</button>
    </div>
  </MusicDialog>;
}

export function ProfileView(props: ProfileViewProps) {
  useSyncExternalStore(profileStore.subscribe, profileStore.getVersion);
  const profile = profileStore.getActiveProfile();
  const [tab, setTab] = useState<Tab>(props.initialTab ?? "overview");
  const [dialog, setDialog] = useState<"profile" | "showcase" | "accounts" | "security" | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const menu = useRef<HTMLDivElement>(null);
  const menuTrigger = useRef<HTMLButtonElement>(null);
  const playlists = profile.playlists;
  const storedPins = profileStore.getSetting<unknown>("showcase-playlists", []);
  const byId = new Map(playlists.map(item => [item.id, item]));
  const pinnedIds = Array.isArray(storedPins)
    ? [...new Set(storedPins.filter((id): id is string => typeof id === "string" && byId.has(id)))].slice(0, pinLimit) : [];
  const pinnedPlaylists = pinnedIds.map(id => byId.get(id)!);
  const recentPlaylists = playlists.filter(playlist => !pinnedIds.includes(playlist.id)).slice(0, 4);
  const pinnedTrack = profile.pinnedTrack && asTrack(profile.pinnedTrack);
  const current = props.currentTrack?.title && trackIdentity(props.currentTrack);
  const pinnedCurrent = pinnedTrack && trackIdentity(pinnedTrack) === current;
  const pinnedPlaying = pinnedCurrent && props.isPlaying;
  const hours = new Intl.NumberFormat("ru", { maximumFractionDigits: 1 }).format(profile.stats.hoursListened);

  useEffect(() => {
    if (!menuOpen) return;
    const dismiss = (event: PointerEvent) => {
      if (event.target instanceof Node && !menu.current?.contains(event.target)) setMenuOpen(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.stopPropagation();
      setMenuOpen(false);
      menuTrigger.current?.focus();
    };
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("keydown", closeOnEscape, true);
    return () => {
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("keydown", closeOnEscape, true);
    };
  }, [menuOpen]);

  return <div className="soundy-profile">
    <header className="soundy-profile-header">
      <div className="soundy-profile-identity">
        <CoverImage className="soundy-profile-avatar" src={profile.avatar || placeholder} alt="" />
        <div className="soundy-profile-name">
          <div className="soundy-profile-title-row">
            <h1>{profile.name}</h1>
            {profile.badge.trim().toLowerCase() === "creator" || profileStore.canManageAccounts() ? (
              <span className="soundy-profile-crown" role="img" aria-label="Создатель Soundy" title="Создатель Soundy">
                <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true">
                  <path d="M3 7l4.8 3.6L12 4l4.2 6.6L21 7l-2 11H5L3 7zm2 12.5h14V21H5z" />
                </svg>
              </span>
            ) : profile.badge && <span className="soundy-profile-badge">{profile.badge}</span>}
          </div>
          <div className="soundy-profile-sub-row">
            {profile.username && <span className="soundy-profile-handle">{profile.username}</span>}
            {profile.status && <span className="soundy-profile-status">{profile.status}</span>}
          </div>
          {(profile.stats.tracksPlayed > 0 || profile.stats.hoursListened > 0 || playlists.length > 0) && (
            <div className="soundy-profile-kpis" aria-label="Краткая статистика">
              {profile.stats.tracksPlayed > 0 && (
                <span><strong>{new Intl.NumberFormat("ru").format(profile.stats.tracksPlayed)}</strong> прослушиваний</span>
              )}
              {profile.stats.hoursListened > 0 && (
                <span><strong>{hours === "0" ? "< 0,1" : hours}</strong> ч в музыке</span>
              )}
              <span><strong>{new Intl.NumberFormat("ru").format(playlists.length)}</strong> плейлистов</span>
            </div>
          )}
        </div>
      </div>
      <div className="soundy-profile-actions">
        <button type="button" className="soundy-profile-action" onClick={() => setDialog("profile")}>
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M12 20h9" />
            <path d="M16.5 3.5a2.121 2.121 0 1 1 3 3L7 19l-4 1 1-4L16.5 3.5z" />
          </svg>
          <span>Редактировать</span>
        </button>
        <div ref={menu} className="soundy-profile-menu-anchor" onBlur={event => {
          if (!event.currentTarget.contains(event.relatedTarget)) setMenuOpen(false);
        }}>
          <button type="button" className="soundy-profile-action soundy-profile-more" ref={menuTrigger}
            aria-label="Действия с аккаунтом" aria-expanded={menuOpen} aria-controls={menuOpen ? "soundy-profile-account-menu" : undefined}
            onClick={() => setMenuOpen(open => !open)}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <circle cx="5" cy="12" r="2" />
              <circle cx="12" cy="12" r="2" />
              <circle cx="19" cy="12" r="2" />
            </svg>
          </button>
          {menuOpen && <div id="soundy-profile-account-menu" className="soundy-profile-account-menu soundy-popup-surface">
            {profileStore.isAuthenticated() && <button type="button" onClick={() => { setMenuOpen(false); setDialog("security"); }}>Управление аккаунтом</button>}
            {profileStore.canManageAccounts() && <button type="button" onClick={() => { setMenuOpen(false); setDialog("accounts"); }}>Управление аккаунтами</button>}
            <button type="button" onClick={() => { setMenuOpen(false); props.onOpenAuth(); }}>Сменить аккаунт</button>
            <button type="button" onClick={() => { setMenuOpen(false); void profileStore.logout(); }}>Выйти</button>
          </div>}
        </div>
      </div>
    </header>

    {tab === "overview" && props.onOpenSettings && <div className="mobile-profile-settings">
      <section>
        <h2>Приложение</h2>
        <div>
          <button type="button" onClick={() => props.onOpenSettings?.("general")}>Общее <span aria-hidden="true">›</span></button>
          <button type="button" onClick={() => props.onOpenSettings?.("audio")}>Аудио <span aria-hidden="true">›</span></button>
          <button type="button" onClick={() => props.onOpenSettings?.("taste")}>Вкус <span aria-hidden="true">›</span></button>
        </div>
      </section>
      <section>
        <h2>Интерфейс</h2>
        <div>
          <button type="button" onClick={() => props.onOpenSettings?.("appearance")}>Внешний вид <span aria-hidden="true">›</span></button>
          <button type="button" onClick={() => props.onOpenSettings?.("playback")}>Плеер <span aria-hidden="true">›</span></button>
          <button type="button" onClick={() => props.onOpenSettings?.("lyrics")}>Тексты <span aria-hidden="true">›</span></button>
          <button type="button" onClick={() => props.onOpenSettings?.("effects")}>Эффекты <span aria-hidden="true">›</span></button>
          <button type="button" onClick={() => props.onOpenSettings?.("navigation")}>Навигация <span aria-hidden="true">›</span></button>
          <button type="button" onClick={() => props.onOpenSettings?.("presets")}>Пресеты <span aria-hidden="true">›</span></button>
        </div>
      </section>
    </div>}
    <nav className="soundy-profile-nav" aria-label="Коллекция профиля">
      {tabs.map(([id, title]) => {
        const count = id === "playlists" ? playlists.length
          : id === "liked" ? props.likedTracks.length
          : id === "artists" ? props.savedArtists.length
          : id === "history" ? props.recentTracks.length
          : 0;
        return (
          <button type="button" key={id} aria-current={tab === id ? "page" : undefined}
            onClick={() => setTab(id)}>
            <span>{title}</span>
            {count > 0 && <span className="soundy-profile-nav-count">{count}</span>}
          </button>
        );
      })}
    </nav>

    {tab === "overview" && <div className="soundy-profile-overview">
      <div className="soundy-profile-main-column">
        <section>
          <div className="soundy-profile-section-head">
            <h2>Витрина</h2>
            <button type="button" className="soundy-profile-text-button" onClick={() => setDialog("showcase")}>Настроить</button>
          </div>
          <div className="soundy-profile-showcase">
          {pinnedTrack ? <article className="soundy-profile-feature" onContextMenu={event => props.onTrackContextMenu(event, pinnedTrack)}>
            <div className="soundy-profile-feature-art">
              <CoverImage src={pinnedTrack.cover} alt="" draggable={false} />
            </div>
            <div className="soundy-profile-feature-body">
              <span className="soundy-profile-feature-label"><ContextMenuPinIcon size={14} /> Трек профиля</span>
              <h3>{pinnedTrack.title}</h3>
              <div className="soundy-profile-feature-artist"><TrackArtistLinks track={pinnedTrack} onOpenArtist={props.onOpenArtist} /></div>
              <button type="button" className="soundy-profile-action soundy-profile-primary"
                onClick={() => pinnedCurrent ? props.onTogglePlay() : props.onPlayTrack(pinnedTrack, [pinnedTrack])}>
                {pinnedPlaying ? <ApplePauseIcon size={16} /> : <ApplePlayIcon size={16} />}
                {pinnedPlaying ? "Пауза" : "Слушать"}
              </button>
            </div>
          </article> : !pinnedPlaylists.length && (
            <div className="soundy-profile-empty-card">
              <p className="soundy-profile-empty">Закрепи любимый трек или плейлисты, к которым хочется возвращаться в один клик.</p>
              <button type="button" className="soundy-profile-action" onClick={() => setDialog("showcase")}>Выбрать для витрины</button>
            </div>
          )}
          {pinnedPlaylists.length > 0 && <div className="soundy-profile-pinned-shelf">
            <h3>Закреплённые плейлисты</h3>
            <PlaylistShelf playlists={pinnedPlaylists} compact onOpen={props.onOpenPlaylist} />
          </div>}
          </div>
        </section>

        {recentPlaylists.length > 0 && <section>
          <div className="soundy-profile-section-head">
            <h2>Плейлисты</h2>
            <button type="button" className="soundy-profile-text-button" onClick={() => setTab("playlists")}>Все плейлисты</button>
          </div>
          <PlaylistShelf playlists={recentPlaylists} onOpen={props.onOpenPlaylist} />
        </section>}
        {props.likedTracks.length > 0 && <section>
          <div className="soundy-profile-section-head">
            <h2>Любимое</h2>
            <button type="button" className="soundy-profile-text-button" onClick={() => setTab("liked")}>Все любимые</button>
          </div>
          <ProfileTracks tracks={props.likedTracks.slice(0, 4)} props={props} />
        </section>}
      </div>

      {(profile.bio || profile.stats.tracksPlayed > 0 || profile.stats.hoursListened > 0 || profile.stats.favoriteGenre || props.recentTracks.length > 0) && (
        <aside className="soundy-profile-about">
          {profile.bio && <section><h2>О себе</h2><p>{profile.bio}</p></section>}
          {(profile.stats.tracksPlayed > 0 || profile.stats.hoursListened > 0 || profile.stats.favoriteGenre) && <section>
            <h2>Прослушивания</h2>
            <dl>
              {profile.stats.tracksPlayed > 0 && <div><dt>Треков</dt><dd>{new Intl.NumberFormat("ru").format(profile.stats.tracksPlayed)}</dd></div>}
              {profile.stats.hoursListened > 0 && <div><dt>В музыке</dt><dd>{hours === "0" ? "< 0,1" : hours} ч</dd></div>}
              {profile.stats.favoriteGenre && <div className="soundy-profile-top-artist"><dt>Чаще всего</dt><dd>{profile.stats.favoriteGenre}</dd></div>}
            </dl>
          </section>}
          {props.recentTracks.length > 0 && <section>
            <div className="soundy-profile-side-heading">
              <h2>Недавно слушали</h2>
              <button type="button" className="soundy-profile-text-button" onClick={() => setTab("history")}>Вся история</button>
            </div>
            <ProfileTracks compact tracks={props.recentTracks.slice(0, 3)} props={props} />
          </section>}
        </aside>
      )}
    </div>}

    {tab === "playlists" && <section className="soundy-profile-collection">
      <div className="soundy-profile-section-head">
        <h2>Плейлисты</h2>
        <button type="button" className="soundy-profile-action" onClick={props.onCreatePlaylist}>Создать плейлист</button>
      </div>
      {playlists.length ? <PlaylistShelf playlists={playlists} onOpen={props.onOpenPlaylist} />
        : <p className="soundy-profile-empty">Здесь появятся твои плейлисты.</p>}
    </section>}

    {tab === "liked" && <section className="soundy-profile-collection">
      <div className="soundy-profile-section-head">
        <h2>Любимое</h2>
        {props.likedTracks.length > 0 && <button type="button" className="soundy-profile-action soundy-profile-primary"
          onClick={() => props.onPlayTrack(props.likedTracks[0], props.likedTracks)}><ApplePlayIcon size={16} /> Слушать всё</button>}
      </div>
      {props.likedTracks.length ? <ProfileTracks tracks={props.likedTracks} props={props} />
        : <p className="soundy-profile-empty">Поставь сердечко треку, чтобы сохранить его здесь.</p>}
    </section>}

    {tab === "artists" && <section className="soundy-profile-collection">
      <div className="soundy-profile-section-head"><h2>Артисты</h2></div>
      {props.savedArtists.length ? <ul className="soundy-profile-shelf">
        {props.savedArtists.map(artist => <li key={(artist.source || "") + ":" + artist.name}>
          <button type="button" className="soundy-profile-playlist" onClick={() => props.onOpenArtist(artist.name, artist.source)}>
            <div className="soundy-profile-tile-cover is-artist"><CoverImage src={artist.avatar || placeholder} alt="" draggable={false} /></div>
            <strong>{artist.name}</strong>
          </button>
        </li>)}
      </ul> : <p className="soundy-profile-empty">Здесь будут артисты, которых ты сохранишь.</p>}
    </section>}

    {tab === "history" && <section className="soundy-profile-collection">
      <div className="soundy-profile-section-head"><h2>История</h2></div>
      {props.recentTracks.length ? <ProfileTracks tracks={props.recentTracks} props={props} />
        : <p className="soundy-profile-empty">Здесь появятся прослушанные треки.</p>}
    </section>}

    {dialog === "accounts" && profileStore.canManageAccounts() && <AccountManagement key={profile.id} onDismiss={() => setDialog(null)} />}
    {dialog === "security" && profileStore.isAuthenticated() && <AccountSecurityView key={profile.id} onDismiss={() => setDialog(null)} />}
    {dialog === "profile" && <ProfileEdit profile={profile} onDismiss={() => setDialog(null)} />}
    {dialog === "showcase" && <ShowcaseEdit profile={profile} pinnedIds={pinnedIds}
      tracks={[...(props.currentTrack ? [props.currentTrack] : []), ...props.likedTracks.slice(0, 40), ...props.recentTracks.slice(0, 30)]}
      onDismiss={() => setDialog(null)} />}
  </div>;
}


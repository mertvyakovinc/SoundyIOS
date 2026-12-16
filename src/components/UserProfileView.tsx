import { useEffect, useMemo, useState } from "react";
import { accountOrigin, fetchPublicUser, type AccountUser, type PublicUserTrack } from "../services/accountApi";
import { musicApi } from "../services/musicApi";
import type { TrackItem } from "../services/audioPlayer";
import { CoverImage } from "./CoverImage";
import { LoadingIndicator } from "./LoadingIndicator";
import "./UserProfileView.css";

interface UserProfileViewProps {
  identifier: string;
  seed?: { id: string; name: string; username?: string; avatar?: string; presence?: string };
  me: { id: string; name: string; avatar?: string };
  myArtists: string[];
  myTrackKeys: string[];
  artistAvatars: Record<string, string>;
  onBack: () => void;
  onMessageUser: (person: { id: string; name: string; username?: string; avatar?: string; presence: "online" | "idle" | "dnd" | "offline" }) => void;
  onOpenArtist: (artistName: string, source?: string) => void;
  onPlayTrack: (track: TrackItem, queue: TrackItem[]) => void;
}

const presenceLabels: Record<string, string> = {
  online: "В сети",
  idle: "Отошёл",
  dnd: "Не беспокоить",
  offline: "Не в сети",
};

const badgeLabels: Record<string, string> = {
  CREATOR: "Создатель",
  DEVELOPER: "Разработчик",
  VERIFIED: "Подтверждён",
  MODERATOR: "Модератор",
};

function mediaUrl(value?: string) {
  if (!value) return "";
  if (value.startsWith("/api/avatar/") || value.startsWith("/api/profile-banner/")) return accountOrigin + value;
  return value;
}

function normalizeName(value: string) {
  return value.toLowerCase().replace(/[^a-zа-яё0-9]+/gi, " ").trim();
}

const regDateFmt = new Intl.DateTimeFormat("ru", { day: "numeric", month: "long", year: "numeric" });
const lastSeenTimeFmt = new Intl.DateTimeFormat("ru", { hour: "2-digit", minute: "2-digit" });

function formatLastSeen(ts?: number): string {
  if (!ts) return "Не в сети";
  const d = new Date(ts);
  return `${regDateFmt.format(d)} в ${lastSeenTimeFmt.format(d)}`;
}

function toTrackItem(t: PublicUserTrack): TrackItem {
  const dur = t.duration || 0;
  return {
    id: t.id || `pub_${t.title}`,
    title: t.title,
    artist: t.artist,
    album: "",
    duration: dur > 0 ? `${Math.floor(dur / 60)}:${String(Math.floor(dur % 60)).padStart(2, "0")}` : "—",
    durationSec: dur,
    cover: t.cover || "",
    coverUrl: t.cover || "",
    audioUrl: "",
    source: t.source || "ym",
    liked: false,
  };
}

export function UserProfileView(props: UserProfileViewProps) {
  const [user, setUser] = useState<AccountUser | null>(() => props.seed ? {
    id: props.seed.id,
    email: "",
    name: props.seed.name,
    username: props.seed.username,
    avatar: props.seed.avatar,
    presence: props.seed.presence || "offline",
  } : null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const [copiedId, setCopiedId] = useState(false);
  const [resolvedAvatars, setResolvedAvatars] = useState<Record<string, string>>({});

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    fetchPublicUser(props.identifier)
      .then(loaded => {
        if (!active) return;
        setUser(loaded);
      })
      .catch(err => {
        if (!active) return;
        setError(err instanceof Error ? err.message : "Не удалось загрузить профиль.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [props.identifier]);

  const topArtists = user?.music?.topArtists?.filter(Boolean).slice(0, 5) ?? [];
  const topTracks = user?.music?.topTracks?.filter(t => t.title) ?? [];

  useEffect(() => {
    if (!topArtists.length) return;
    let active = true;
    for (const artist of topArtists) {
      const cached = props.artistAvatars[artist] || props.artistAvatars[artist.toLowerCase()];
      if (cached) {
        setResolvedAvatars(prev => (prev[artist] ? prev : { ...prev, [artist]: cached }));
        continue;
      }
      if (resolvedAvatars[artist]) continue;
      musicApi.getYandexArtistPhoto(artist).then(photo => {
        if (!active || !photo) return;
        setResolvedAvatars(prev => ({ ...prev, [artist]: photo }));
      }).catch(() => {});
    }
    return () => { active = false; };
  }, [topArtists.join("|")]);

  const compatibility = useMemo(() => {
    const myArtistSet = new Set(props.myArtists.map(normalizeName).filter(Boolean));
    const myTrackSet = new Set(props.myTrackKeys);
    const commonArtists = topArtists.filter(a => myArtistSet.has(normalizeName(a)));
    const commonTracks = topTracks.filter(t => myTrackSet.has(normalizeName(`${t.title} ${t.artist}`)));
    const artistRatio = topArtists.length ? commonArtists.length / topArtists.length : 0;
    const trackRatio = topTracks.length ? commonTracks.length / topTracks.length : 0;
    let score = Math.round((artistRatio * 0.72 + trackRatio * 0.28) * 100);
    if (score === 0 && (commonArtists.length > 0 || commonTracks.length > 0)) score = 12;
    score = Math.min(99, Math.max(0, score));
    const label = score >= 70 ? "На одной волне" : score >= 35 ? "Много общего" : score > 0 ? "Немного общего" : "Разные вкусы";
    return { score, label, commonArtists };
  }, [props.myArtists, props.myTrackKeys, topArtists, topTracks]);

  const avatarSrc = mediaUrl(user?.avatar);
  const bannerSrc = mediaUrl(user?.banner);
  const backdropSrc = bannerSrc || avatarSrc;
  const myAvatarSrc = mediaUrl(props.me.avatar);
  const presence = (user?.presence || "offline") as "online" | "idle" | "dnd" | "offline";
  const plays = user?.music?.totalPlays ?? 0;
  const uniqueTracks = user?.music?.uniqueTracks ?? 0;
  const hours = user?.music?.listenedSeconds ? (user.music.listenedSeconds / 3600).toFixed(1).replace(".", ",") : "0";
  const queue = useMemo(() => topTracks.map(toTrackItem), [topTracks]);

  const summaryParts: string[] = [];
  if (plays > 0) summaryParts.push(`${new Intl.NumberFormat("ru").format(plays)} прослушиваний`);
  if (uniqueTracks > 0) summaryParts.push(`${new Intl.NumberFormat("ru").format(uniqueTracks)} треков`);
  if (Number(hours.replace(",", ".")) > 0) summaryParts.push(`${hours} ч в музыке`);

  function copyHandle() {
    const text = user?.username ? `@${user.username}` : user?.name || "";
    navigator.clipboard?.writeText(text).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    }).catch(() => {});
  }

  function copyUserId() {
    const text = `#${user?.id.slice(0, 6) || ""}`;
    navigator.clipboard?.writeText(text).then(() => {
      setCopiedId(true);
      setTimeout(() => setCopiedId(false), 1600);
    }).catch(() => {});
  }

  return (
    <div className="soundy-up-page">
      <header className="soundy-up-hero">
        {backdropSrc && (
          <div className="soundy-up-wash" aria-hidden="true">
            <img className="soundy-up-wash-img is-primary" src={backdropSrc} alt="" />
            <img className="soundy-up-wash-img is-echo" src={backdropSrc} alt="" />
            <svg className="soundy-up-wave" viewBox="0 0 1440 240" preserveAspectRatio="none">
              <defs>
                <linearGradient id="userWaveGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="rgba(255,255,255,0)" />
                  <stop offset="28%" stopColor="rgba(255,255,255,0.14)" />
                  <stop offset="55%" stopColor="rgba(255,255,255,0.22)" />
                  <stop offset="82%" stopColor="rgba(255,255,255,0.10)" />
                  <stop offset="100%" stopColor="rgba(255,255,255,0)" />
                </linearGradient>
              </defs>
              <path fill="url(#userWaveGrad)" d="M0,124 C200,48 420,188 720,104 C1020,20 1240,176 1440,96 L1440,240 L0,240 Z" />
            </svg>
          </div>
        )}
        <div className="soundy-up-hero-inner">
          <button type="button" className="soundy-up-back" onClick={props.onBack} aria-label="Назад">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <path d="m14 6-6 6 6 6" />
            </svg>
          </button>

          {loading && !user ? (
            <div className="soundy-up-loading">
              <LoadingIndicator className="soundy-up-spinner" size={18} />
              <span>Загружаем профиль…</span>
            </div>
          ) : error && !user ? (
            <div className="soundy-up-loading">
              <p>{error}</p>
            </div>
          ) : user && (
            <>
              <div className="soundy-up-person">
                <div className="soundy-up-avatar-wrap">
                  {avatarSrc
                    ? <CoverImage className="soundy-up-avatar" src={avatarSrc} alt="" />
                    : <span className="soundy-up-avatar soundy-up-avatar-fallback">{(user.name || "?").slice(0, 1).toUpperCase()}</span>}
                  <span className="soundy-up-presence" data-presence={presence} title={presenceLabels[presence] || ""} />
                </div>

                <div className="soundy-up-identity">
                  <div className="soundy-up-eyebrow">
                    {user.username && <span>@{user.username}</span>}
                    <span>{presenceLabels[presence] || "Не в сети"}</span>
                    {user.badges?.slice(0, 2).map(badge => (
                      <span key={badge} className="soundy-up-badge">{badgeLabels[badge] || badge}</span>
                    ))}
                  </div>
                  <h1>{user.name}</h1>
                  {(user.statusText || user.bio) && (
                    <p className="soundy-up-bio">{user.statusText || user.bio}</p>
                  )}
                  {summaryParts.length > 0 && (
                    <p className="soundy-up-stats-line">{summaryParts.join(" · ")}</p>
                  )}
                  <div className="soundy-up-actions">
                    {user.id !== props.me.id && (
                      <button
                        type="button"
                        className="soundy-up-btn is-primary"
                        onClick={() => props.onMessageUser({
                          id: user.id,
                          name: user.name,
                          username: user.username,
                          avatar: user.avatar,
                          presence,
                        })}
                      >
                        Написать
                      </button>
                    )}
                    <button type="button" className="soundy-up-btn" onClick={copyHandle}>
                      {copied ? "Скопировано" : "Поделиться"}
                    </button>
                  </div>
                </div>
              </div>

              {user.id !== props.me.id && (
                <aside className="soundy-up-match" aria-label="Совместимость вкусов">
                  <div className="soundy-up-match-pair">
                    <span>{myAvatarSrc ? <img src={myAvatarSrc} alt="" /> : (props.me.name || "Я").slice(0, 1).toUpperCase()}</span>
                    <span>{avatarSrc ? <img src={avatarSrc} alt="" /> : (user.name || "?").slice(0, 1).toUpperCase()}</span>
                  </div>
                  <div className="soundy-up-match-copy">
                    <strong>{compatibility.score}%</strong>
                    <span>{compatibility.label}</span>
                    {compatibility.commonArtists.length > 0 && (
                      <small>Общие: {compatibility.commonArtists.slice(0, 2).join(", ")}</small>
                    )}
                  </div>
                </aside>
              )}
            </>
          )}
        </div>
      </header>

      {user && (
        <div className="soundy-up-body">
          {topArtists.length > 0 && (
            <section className="soundy-up-section">
              <div className="soundy-up-section-head">
                <h2>Артисты в топе</h2>
              </div>
              <div className="soundy-up-artists-shelf">
                {topArtists.map(artist => (
                  <button
                    key={artist}
                    type="button"
                    className="soundy-up-artist-item"
                    onClick={() => props.onOpenArtist(artist)}
                  >
                    <span className="soundy-up-artist-pic">
                      {resolvedAvatars[artist]
                        ? <CoverImage src={resolvedAvatars[artist]} alt="" />
                        : <span>{artist.slice(0, 1).toUpperCase()}</span>}
                    </span>
                    <strong>{artist}</strong>
                  </button>
                ))}
              </div>
            </section>
          )}

          <div className="soundy-up-split">
            {topTracks.length > 0 && (
              <section className="soundy-up-section">
                <div className="soundy-up-section-head">
                  <h2>Недавно и любимое</h2>
                  <button
                    type="button"
                    className="soundy-up-link-btn"
                    onClick={() => props.onPlayTrack(queue[0], queue)}
                  >
                    Слушать всё
                  </button>
                </div>
                <ol className="soundy-up-tracks-list">
                  {topTracks.map((track, idx) => (
                    <li key={track.id || `${track.title}-${idx}`}>
                      <button type="button" onClick={() => props.onPlayTrack(queue[idx], queue)}>
                        <span className="soundy-up-track-num">{idx + 1}</span>
                        {track.cover
                          ? <CoverImage className="soundy-up-track-art" src={track.cover} alt="" />
                          : <span className="soundy-up-track-art is-empty">♪</span>}
                        <span className="soundy-up-track-info">
                          <strong>{track.title}</strong>
                          <small>{track.artist}</small>
                        </span>
                        <span className="soundy-up-track-dur">{queue[idx].duration}</span>
                      </button>
                    </li>
                  ))}
                </ol>
              </section>
            )}

            <aside className="soundy-up-section soundy-up-meta-section">
              <div className="soundy-up-section-head">
                <h2>О профиле</h2>
              </div>
              <ul className="soundy-up-meta-list">
                {user.createdAt && (
                  <li>
                    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                      <rect x="3" y="4" width="18" height="18" rx="3" />
                      <path d="M16 2v4M8 2v4M3 10h18" />
                    </svg>
                    <span>{regDateFmt.format(new Date(user.createdAt))}</span>
                  </li>
                )}
                <li>
                  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                    <circle cx="12" cy="12" r="9" />
                    <path d="M12 7v5l3 2" />
                  </svg>
                  <span>{presence === "online" ? "Сейчас в сети" : formatLastSeen(user.lastSeen)}</span>
                </li>
                <li>
                  <button type="button" className="soundy-up-meta-copy" onClick={copyUserId}>
                    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                      <path d="M4 9h16M4 15h16M10 3 8 21M16 3l-2 18" />
                    </svg>
                    <span>{copiedId ? "ID скопирован" : `#${user.id.slice(0, 6)}`}</span>
                  </button>
                </li>
                {plays > 0 && (
                  <li>
                    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                      <path d="M3 18v-6a9 9 0 0 1 18 0v6" />
                      <path d="M21 19a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3zM3 19a2 2 0 0 0 2 2h1a2 2 0 0 0 2-2v-3a2 2 0 0 0-2-2H3z" />
                    </svg>
                    <span>
                      {new Intl.NumberFormat("ru").format(plays)} прослушиваний
                      {Number(hours.replace(",", ".")) > 0 ? ` · ${hours} ч` : ""}
                    </span>
                  </li>
                )}
              </ul>
            </aside>
          </div>

          {!loading && topArtists.length === 0 && topTracks.length === 0 && (
            <p className="soundy-up-empty">Пользователь ещё не открыл публичную историю прослушиваний.</p>
          )}
        </div>
      )}
    </div>
  );
}

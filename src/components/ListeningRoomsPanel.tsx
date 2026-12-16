import { useEffect, useRef, useState, type ClipboardEvent, type FormEvent } from "react";
import { accountOrigin } from "../services/accountApi";
import { roomService, useRoomState } from "../services/roomService";
import { EmojiReactionBar, IosEmojiInput, IosEmojiPicker, IosEmojiText, type IosEmojiInputHandle } from "./IosEmoji";

type RoomQuote = { id: string; author: string; text: string };

function RoomChatIcon({ type }: { type: "reply" | "copy" | "close" | "smile" | "emoji" }) {
  const paths = {
    reply: "M9 10l-4 4 4 4M5 14h10a4 4 0 0 0 4-4V6",
    copy: "M9 9h10v11H9zM15 5H5v11",
    close: "M6 6l12 12M18 6 6 18",
    smile: "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zm-4-8s1.5 2 4 2 4-2 4-2M9 9h.01M15 9h.01",
    emoji: "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zm-4-8s1.5 2 4 2 4-2 4-2M9 9h.01M15 9h.01",
  };
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={paths[type]} />
    </svg>
  );
}

function mediaUrl(value?: string) {
  if (!value) return undefined;
  if (value.startsWith("/api/avatar/") || value.startsWith("/api/rooms/")) return accountOrigin + value;
  return /^https:\/\/|^http:\/\/|^\/assets\//.test(value) ? value : undefined;
}

const MAX_IMAGE_DIM = 1280;
const MAX_IMAGE_BYTES = 1_900_000;

async function compressRoomImage(file: File | Blob): Promise<{ blob: Blob; previewUrl: string }> {
  if (file.type === "image/gif" && file.size > 0 && file.size <= MAX_IMAGE_BYTES) {
    return { blob: file, previewUrl: URL.createObjectURL(file) };
  }
  const srcUrl = URL.createObjectURL(file);
  try {
    const img = new Image();
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error("Не удалось прочитать изображение"));
      img.src = srcUrl;
    });
    const w0 = img.naturalWidth || 1;
    const h0 = img.naturalHeight || 1;
    const scale = Math.min(1, MAX_IMAGE_DIM / Math.max(w0, h0));
    const w = Math.max(1, Math.round(w0 * scale));
    const h = Math.max(1, Math.round(h0 * scale));
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Не удалось подготовить изображение");
    ctx.drawImage(img, 0, 0, w, h);

    const toBlob = (mime: string, quality: number) =>
      new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, mime, quality));

    let blob = await toBlob("image/webp", 0.84);
    if (!blob || blob.type !== "image/webp") {
      blob = await toBlob("image/jpeg", 0.85);
    }
    if (blob && blob.size > MAX_IMAGE_BYTES) {
      blob = await toBlob(blob.type === "image/webp" ? "image/webp" : "image/jpeg", 0.68);
    }
    if (!blob || blob.size === 0 || blob.size > 2 * 1024 * 1024) {
      throw new Error("Изображение слишком большое (макс. 2 МБ)");
    }
    return { blob, previewUrl: URL.createObjectURL(blob) };
  } finally {
    URL.revokeObjectURL(srcUrl);
  }
}

const clock = new Intl.DateTimeFormat("ru", { hour: "2-digit", minute: "2-digit" });

export function ListeningRoomsPanel({ me }: { me: { id: string; name: string } }) {
  const { room, publicRooms, loading, error } = useRoomState();
  const [roomName, setRoomName] = useState("");
  const [isPublic, setIsPublic] = useState(true);
  const [joinCode, setJoinCode] = useState("");
  const [copied, setCopied] = useState(false);
  const [chatText, setChatText] = useState("");
  const [sending, setSending] = useState(false);
  const [pendingImage, setPendingImage] = useState<{ blob: Blob; previewUrl: string; name: string } | null>(null);
  const [chatError, setChatError] = useState("");
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);
  const [quote, setQuote] = useState<RoomQuote | null>(null);
  const [reactTargetId, setReactTargetId] = useState<string | null>(null);
  const [emojiPickerOpen, setEmojiPickerOpen] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<IosEmojiInputHandle>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const pendingPreviewRef = useRef<string | null>(null);

  useEffect(() => {
    pendingPreviewRef.current = pendingImage?.previewUrl ?? null;
  }, [pendingImage]);

  useEffect(() => () => {
    if (pendingPreviewRef.current) URL.revokeObjectURL(pendingPreviewRef.current);
  }, []);

  useEffect(() => {
    if (!lightboxUrl) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setLightboxUrl(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [lightboxUrl]);

  useEffect(() => {
    if (room) return;
    void roomService.refreshPublicRooms();
    const timer = setInterval(() => {
      if (!document.hidden) void roomService.refreshPublicRooms();
    }, 6000);
    return () => clearInterval(timer);
  }, [room]);

  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [room?.messages.length]);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    await roomService.createRoom(roomName.trim() || undefined, isPublic);
  };

  const handleJoin = async (e: FormEvent) => {
    e.preventDefault();
    await roomService.joinRoom(joinCode);
  };

  const handleCopyCode = () => {
    if (!room) return;
    navigator.clipboard?.writeText(room.id).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const stageImageFile = async (file: File | Blob, name = "Фото") => {
    setChatError("");
    try {
      const { blob, previewUrl } = await compressRoomImage(file);
      setPendingImage(prev => {
        if (prev?.previewUrl) URL.revokeObjectURL(prev.previewUrl);
        return { blob, previewUrl, name };
      });
    } catch (err) {
      setChatError(err instanceof Error ? err.message : "Не удалось загрузить фото");
    }
  };

  const clearPendingImage = () => {
    setPendingImage(prev => {
      if (prev?.previewUrl) URL.revokeObjectURL(prev.previewUrl);
      return null;
    });
  };

  const handlePaste = (e: ClipboardEvent<HTMLElement>) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (const item of Array.from(items)) {
      if (item.type.startsWith("image/")) {
        const file = item.getAsFile();
        if (file) {
          e.preventDefault();
          void stageImageFile(file, file.name || "Вставленное фото");
          return;
        }
      }
    }
  };

  const handleSendChat = async (e: FormEvent) => {
    e.preventDefault();
    if ((!chatText.trim() && !pendingImage) || sending) return;
    setSending(true);
    setChatError("");
    try {
      await roomService.sendMessage(chatText, pendingImage?.blob ?? null, quote?.id ?? null);
      setChatText("");
      setQuote(null);
      clearPendingImage();
    } catch (err) {
      setChatError(err instanceof Error ? err.message : "Не удалось отправить сообщение");
    } finally {
      setSending(false);
    }
  };

  const insertEmoji = (emoji: string) => {
    if (inputRef.current) inputRef.current.insertEmoji(emoji);
    else setChatText(prev => (prev + emoji).slice(0, 400));
  };

  if (!room) {
    return (
      <section className="soundy-rooms-panel">
        <header className="soundy-chat-header">
          <div>
            <strong>Комнаты</strong>
            <small>Слушайте музыку синхронно с друзьями</small>
          </div>
        </header>

        <div className="soundy-rooms-body">
          {error && <p className="soundy-rooms-error">{error}</p>}

          <div className="soundy-rooms-grid">
            <form className="soundy-room-card" onSubmit={handleCreate}>
              <h3>Создать комнату</h3>
              <p>Ваш плеер станет ведущим — все участники будут слышать ваши треки в реальном времени.</p>
              <input
                type="text"
                maxLength={48}
                placeholder={`Комната ${me.name}`}
                value={roomName}
                onChange={e => setRoomName(e.target.value)}
              />
              <label className="soundy-room-checkbox">
                <input type="checkbox" checked={isPublic} onChange={e => setIsPublic(e.target.checked)} />
                <span>Публичная комната (видна в списке)</span>
              </label>
              <button type="submit" className="soundy-room-btn-primary" disabled={loading}>
                {loading ? "Создаём…" : "Создать комнату"}
              </button>
            </form>

            <form className="soundy-room-card" onSubmit={handleJoin}>
              <h3>Войти по коду</h3>
              <p>Попросите 6-значный код приглашения у друга и подключитесь к его комнате.</p>
              <input
                type="text"
                maxLength={10}
                placeholder="Код (например K7M9P2)"
                value={joinCode}
                onChange={e => setJoinCode(e.target.value.toUpperCase())}
              />
              <button type="submit" className="soundy-room-btn-secondary" disabled={loading || !joinCode.trim()}>
                Подключиться
              </button>
            </form>
          </div>

          <div className="soundy-rooms-public">
            <div className="soundy-rooms-public-head">
              <h3>Открытые комнаты</h3>
              <button type="button" className="soundy-room-refresh" onClick={() => void roomService.refreshPublicRooms()}>
                Обновить
              </button>
            </div>
            {publicRooms.length === 0 ? (
              <p className="soundy-rooms-empty">Сейчас нет открытых комнат — создайте первую!</p>
            ) : (
              <div className="soundy-rooms-list">
                {publicRooms.map(item => (
                  <div key={item.id} className="soundy-room-list-item">
                    <img
                      src={mediaUrl(item.track?.cover) || "/assets/placeholder.png"}
                      alt=""
                      className="soundy-room-item-cover"
                    />
                    <div className="soundy-room-item-meta">
                      <strong>{item.name}</strong>
                      <small>
                        Хост: {item.host.name} · {item.memberCount} чел.
                        {item.track ? ` · ${item.track.artist} — ${item.track.title}` : ""}
                      </small>
                    </div>
                    <button type="button" className="soundy-room-btn-secondary" onClick={() => void roomService.joinRoom(item.id)}>
                      Войти
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>
    );
  }

  const isHost = room.hostId === me.id;
  return (
    <section className="soundy-rooms-panel soundy-rooms-active">
      <header className="soundy-chat-header soundy-room-active-header">
        <div>
          <strong>{room.name}</strong>
          <small>
            {isHost ? "Вы хост · ваш плеер синхронизируется со всеми" : `Хост: ${room.host.name}`}
            {` · ${room.memberCount} чел.`}
          </small>
        </div>
        <div className="soundy-room-header-actions">
          <button type="button" className="soundy-room-code-pill" onClick={handleCopyCode} title="Нажми, чтобы скопировать код">
            {copied ? "Скопировано!" : `Код: ${room.id}`}
          </button>
          <button type="button" className="soundy-room-btn-leave" onClick={() => void roomService.leaveRoom()}>
            Выйти
          </button>
        </div>
      </header>

      <div className="soundy-room-now-playing">
        <img
          src={mediaUrl(room.track?.cover) || "/assets/placeholder.png"}
          alt=""
          className="soundy-room-np-cover"
        />
        <div className="soundy-room-np-info">
          <span className="soundy-room-np-badge">{room.isPlaying ? "Сейчас играет" : "На паузе"}</span>
          <strong>{room.track?.title || "Трек ещё не выбран"}</strong>
          <small>{room.track?.artist || (isHost ? "Включите любой трек у себя в плеере" : "Ожидание трека от хоста…")}</small>
        </div>
      </div>

      <div className="soundy-room-members">
        {room.members.map(member => (
          <span key={member.id} className={`soundy-room-member-chip${member.isHost ? " is-host" : ""}`}>
            {member.name}{member.isHost ? " · хост" : ""}
          </span>
        ))}
      </div>

      <div className="soundy-chat-messages" ref={listRef}>
        {room.messages.length === 0 ? (
          <p className="soundy-rooms-empty">Чат комнаты пуст — напишите что-нибудь!</p>
        ) : (
          room.messages.map(msg => {
            const imgSrc = mediaUrl(msg.imageUrl);
            const copyText = msg.text || (imgSrc ? "Фото" : "");
            return (
              <div key={msg.id} className="soundy-chat-message" data-own={msg.user.id === me.id || undefined}>
                <div className="soundy-chat-bubble-row">
                  <div className="soundy-chat-bubble">
                    <div className="soundy-chat-author">
                      <span>{msg.user.name}</span>
                      <time>{clock.format(msg.timestamp)}</time>
                    </div>
                    {msg.reply && (
                      <div className="soundy-chat-quote">
                        <b>{msg.reply.author}</b>
                        <span>{msg.reply.text}</span>
                      </div>
                    )}
                    {imgSrc && (
                      <button
                        type="button"
                        className="soundy-room-chat-image-btn"
                        onClick={() => setLightboxUrl(imgSrc)}
                        aria-label="Открыть фото"
                      >
                        <img src={imgSrc} alt="Фото в чате" className="soundy-room-chat-image" loading="lazy" />
                      </button>
                    )}
                    {msg.text && <p><IosEmojiText text={msg.text} /></p>}
                    <EmojiReactionBar
                      reactions={msg.reactions}
                      myUserId={me.id}
                      onToggle={(emoji) => {
                        void roomService.reactToMessage(msg.id, emoji).catch(() => {});
                      }}
                    />
                  </div>
                  <div className="soundy-chat-message-actions">
                    <div className="soundy-chat-react-anchor">
                      <button
                        type="button"
                        aria-label="Реакция"
                        title="Реакция"
                        onClick={() => setReactTargetId(prev => (prev === msg.id ? null : msg.id))}
                      >
                        <RoomChatIcon type="smile" />
                      </button>
                      {reactTargetId === msg.id && (
                        <div className="soundy-chat-react-popover">
                          <IosEmojiPicker
                            compact
                            onSelect={(emoji) => {
                              setReactTargetId(null);
                              void roomService.reactToMessage(msg.id, emoji).catch(() => {});
                            }}
                            onClose={() => setReactTargetId(null)}
                          />
                        </div>
                      )}
                    </div>
                    <button
                      type="button"
                      aria-label="Ответить"
                      title="Ответить"
                      onClick={() => {
                        setQuote({ id: msg.id, author: msg.user.name || "Участник", text: msg.text || (imgSrc ? "Фото" : "") });
                        inputRef.current?.focus({ preventScroll: true });
                      }}
                    >
                      <RoomChatIcon type="reply" />
                    </button>
                    <button
                      type="button"
                      aria-label="Копировать"
                      title="Копировать"
                      onClick={() => {
                        if (!copyText) return;
                        void (async () => {
                          try {
                            await navigator.clipboard.writeText(copyText);
                            setChatError("Скопировано");
                          } catch {
                            setChatError("Не удалось скопировать");
                          }
                        })();
                      }}
                    >
                      <RoomChatIcon type="copy" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      <form ref={formRef} className="soundy-chat-composer" onSubmit={handleSendChat}>
        {emojiPickerOpen && (
          <IosEmojiPicker
            onSelect={(emoji) => {
              insertEmoji(emoji);
              setEmojiPickerOpen(false);
            }}
            onClose={() => setEmojiPickerOpen(false)}
          />
        )}
        {quote && (
          <div className="soundy-chat-draft-extra">
            <div className="soundy-chat-quote">
              <b>{quote.author}</b>
              <span>{quote.text}</span>
            </div>
            <button type="button" aria-label="Отменить ответ" onClick={() => setQuote(null)}>
              <RoomChatIcon type="close" />
            </button>
          </div>
        )}
        {pendingImage && (
          <div className="soundy-chat-draft-extra soundy-room-image-draft">
            <div className="soundy-room-image-draft-info">
              <img src={pendingImage.previewUrl} alt="" className="soundy-room-image-draft-thumb" />
              <span>{pendingImage.name}</span>
            </div>
            <button type="button" aria-label="Убрать фото" onClick={clearPendingImage}>✕</button>
          </div>
        )}
        {chatError && <p className="soundy-chat-feedback" role="status">{chatError}</p>}
        <div className="soundy-chat-input-row">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif"
            hidden
            onChange={e => {
              const file = e.currentTarget.files?.[0];
              e.currentTarget.value = "";
              if (file) void stageImageFile(file, file.name);
            }}
          />
          <button
            type="button"
            className="soundy-room-attach-btn"
            aria-label="Прикрепить фото"
            title="Прикрепить фото"
            disabled={sending}
            onClick={() => fileInputRef.current?.click()}
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <rect x="3" y="4" width="18" height="16" rx="3" />
              <circle cx="8.5" cy="9.5" r="1.5" />
              <path d="M21 15l-4.5-4.5L6 20" />
            </svg>
          </button>
          <button
            type="button"
            className="soundy-room-attach-btn"
            aria-label="Эмодзи"
            title="Эмодзи"
            disabled={sending}
            onClick={() => setEmojiPickerOpen(prev => !prev)}
          >
            <RoomChatIcon type="emoji" />
          </button>
          <IosEmojiInput
            ref={inputRef}
            maxLength={400}
            placeholder="Написать в комнату…"
            ariaLabel="Написать в комнату"
            value={chatText}
            onChange={setChatText}
            onPaste={handlePaste}
            onSubmit={() => formRef.current?.requestSubmit()}
          />
          <button type="submit" className="soundy-chat-send" disabled={(!chatText.trim() && !pendingImage) || sending} aria-label="Отправить">
            ➤
          </button>
        </div>
      </form>

      {lightboxUrl && (
        <div className="soundy-room-lightbox" role="dialog" aria-modal="true" onClick={() => setLightboxUrl(null)}>
          <button type="button" className="soundy-room-lightbox-close" aria-label="Закрыть" onClick={() => setLightboxUrl(null)}>
            ✕
          </button>
          <img src={lightboxUrl} alt="Просмотр фото" onClick={e => e.stopPropagation()} />
        </div>
      )}
    </section>
  );
}

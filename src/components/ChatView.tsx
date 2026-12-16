import { useEffect, useLayoutEffect, useRef, useState, type ClipboardEvent, type FormEvent } from "react";
import { isTauri } from "@tauri-apps/api/core";
import { accountOrigin } from "../services/accountApi";
import { profileStore } from "../services/profileStore";
import type { TrackItem } from "../services/audioPlayer";
import { useRoomState } from "../services/roomService";
import { ListeningRoomsPanel } from "./ListeningRoomsPanel";
import { IosEmojiText, IosEmojiPicker, IosEmojiInput, EmojiReactionBar, type IosEmojiInputHandle, type MessageReactions } from "./IosEmoji";
import "./ChatView.css";

type Person = { id: string; name: string; username?: string; avatar?: string; presence: "online" | "idle" | "dnd" | "offline" };
type SharedTrack = { id?: string; title: string; artist: string; img?: string };
type Quote = { id: string; author: string; text: string };
type Message = {
  id: string; timestamp: number; text: string; track?: SharedTrack | null;
  imageUrl?: string | null; reactions?: MessageReactions | null;
  reply?: Quote | null; user?: Person; senderId?: string;
};
type Thread = { messages: Message[]; peer?: Person; streak?: number; onlineCount?: number; onlineUsers?: Person[] };
type Conversation = { peer: Person; streak: number; unreadCount: number; lastMessage: { text: string; track?: SharedTrack; imageUrl?: string | null } };
type ChatViewProps = {
  me: { id: string; name: string; avatar?: string };
  currentTrack: TrackItem;
  onTrack: (track: SharedTrack) => void;
  onOpenUserProfile?: (person: Person) => void;
  initialPeer?: Person | null;
};

const clock = new Intl.DateTimeFormat("ru", { hour: "2-digit", minute: "2-digit" });
const calendar = new Intl.DateTimeFormat("ru", { day: "numeric", month: "long", year: "numeric" });
const presenceText = { online: "В сети", idle: "Нет на месте", dnd: "Не беспокоить", offline: "Не в сети" };

function mediaUrl(value?: string) {
  if (!value) return undefined;
  if (value.startsWith("/api/avatar/") || value.startsWith("/api/chat/image/")) return accountOrigin + value;
  return /^https:\/\//.test(value) ? value : undefined;
}

const MAX_IMAGE_DIM = 1280;
const MAX_IMAGE_BYTES = 1_900_000;

async function compressChatImage(file: File | Blob): Promise<{ blob: Blob; previewUrl: string }> {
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

async function uploadChatImage(blob: Blob): Promise<string> {
  const token = profileStore.getSessionToken();
  if (!token) throw new Error("Войди в Soundy, чтобы отправить фото.");
  const base = import.meta.env.DEV && !isTauri() ? "" : accountOrigin;
  const res = await fetch(`${base}/api/chat/image`, {
    method: "POST",
    headers: {
      "X-Soundy-Token": token,
      "Content-Type": blob.type && blob.type.startsWith("image/") ? blob.type : "image/webp",
    },
    body: blob,
  });
  if (!res.ok) {
    let msg = "Не удалось загрузить фото";
    try {
      const err = await res.json();
      if (typeof err?.message === "string" && err.message) msg = err.message;
    } catch {}
    throw new Error(msg);
  }
  const data = await res.json();
  if (typeof data?.imageUrl !== "string" || !data.imageUrl) {
    throw new Error("Сервер не вернул ссылку на фото");
  }
  return data.imageUrl;
}

function Avatar({ person }: { person: Pick<Person, "name" | "avatar"> & { presence?: Person["presence"] } }) {
  const [failedUrl, setFailedUrl] = useState<string>();
  const src = mediaUrl(person.avatar);
  return <span className="soundy-chat-avatar">
    {src && failedUrl !== src
      ? <img src={src} alt="" loading="lazy" onError={() => setFailedUrl(src)} />
      : <span aria-hidden="true">{Array.from(person.name.trim())[0]?.toUpperCase() || "?"}</span>}
    {person.presence && person.presence !== "offline" &&
      <i data-presence={person.presence} title={presenceText[person.presence]} />}
  </span>;
}

function ChatIcon({ type }: { type: "reply" | "copy" | "send" | "track" | "close" | "react" | "image" }) {
  const paths = {
    reply: "M9 10l-4 4 4 4M5 14h10a4 4 0 0 0 4-4V6",
    copy: "M9 9h10v11H9zM15 5H5v11",
    send: "M4 12l16-7-5 15-3-7-8-1zM12 13l8-8",
    track: "M9 18V6l10-2v12M9 18a3 2 0 1 1-3-2c2 0 3 1 3 2zm10-2a3 2 0 1 1-3-2c2 0 3 1 3 2z",
    close: "M6 6l12 12M18 6 6 18",
    react: "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM8 14s1.5 2 4 2 4-2 4-2M9 9h.01M15 9h.01",
    image: "M3 6a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6zm5.5 3.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3zM21 15l-4.5-4.5L6 20",
  };
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={paths[type]} />
  </svg>;
}

function ChatThread({ room, me, currentTrack, onTrack, onOpen, onSummary, onOpenUserProfile }: ChatViewProps & {
  room: Person | null;
  onOpen: (person: Person) => void;
  onSummary: (thread: Thread) => void;
}) {
  const endpoint = room ? `/api/chat/dm/${room.id}` as const : "/api/chat/global";
  const [thread, setThread] = useState<Thread>();
  const [draft, setDraft] = useState("");
  const [quote, setQuote] = useState<Quote | null>(null);
  const [attachment, setAttachment] = useState<SharedTrack | null>(null);
  const [pendingImage, setPendingImage] = useState<{ blob: Blob; previewUrl: string; name: string } | null>(null);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);
  const [showComposerEmoji, setShowComposerEmoji] = useState(false);
  const [reactingMessageId, setReactingMessageId] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [messageStatus, setMessageStatus] = useState("");
  const [connected, setConnected] = useState(true);
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<IosEmojiInputHandle>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const pendingPreviewRef = useRef<string | null>(null);
  const shouldFollow = useRef(true);
  const sendingRef = useRef(false);
  const sequence = useRef(0);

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
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    const poll = async () => {
      try {
        if (document.hidden) return;
        const request = sequence.current;
        const next = await profileStore.chatRequest<Thread>(endpoint);
        if (!active || request !== sequence.current) return;
        setThread(next);
        setConnected(true);
        if (!room) onSummary(next);
      } catch {
        if (active) setConnected(false);
      } finally {
        if (active) timer = setTimeout(poll, 4500);
      }
    };
    void poll();
    return () => { active = false; clearTimeout(timer); };
  }, [endpoint, onSummary, room]);

  const latestId = thread?.messages.at(-1)?.id;
  useLayoutEffect(() => {
    const list = listRef.current;
    if (list && shouldFollow.current) list.scrollTop = list.scrollHeight;
  }, [latestId]);

  async function stageImageFile(file: File | Blob, name = "Фото") {
    setMessageStatus("");
    try {
      const { blob, previewUrl } = await compressChatImage(file);
      setPendingImage(prev => {
        if (prev?.previewUrl) URL.revokeObjectURL(prev.previewUrl);
        return { blob, previewUrl, name };
      });
    } catch (error) {
      setMessageStatus(error instanceof Error ? error.message : "Не удалось подготовить фото.");
    }
  }

  function clearPendingImage() {
    setPendingImage(prev => {
      if (prev?.previewUrl) URL.revokeObjectURL(prev.previewUrl);
      return null;
    });
  }

  function handlePaste(event: ClipboardEvent<HTMLElement>) {
    const items = event.clipboardData?.items;
    if (!items) return;
    for (const item of Array.from(items)) {
      if (item.type.startsWith("image/")) {
        const file = item.getAsFile();
        if (file) {
          event.preventDefault();
          void stageImageFile(file, file.name || "Вставленное фото");
          return;
        }
      }
    }
  }

  async function toggleReaction(messageId: string, emoji: string) {
    setReactingMessageId(null);
    setThread(previous => {
      if (!previous) return previous;
      return {
        ...previous,
        messages: previous.messages.map(item => {
          if (item.id !== messageId) return item;
          const prevReactions = item.reactions ?? {};
          const prevUsers = prevReactions[emoji] ?? [];
          const nextUsers = prevUsers.includes(me.id)
            ? prevUsers.filter(u => u !== me.id)
            : [...prevUsers, me.id];
          const nextReactions: MessageReactions = { ...prevReactions };
          if (nextUsers.length === 0) delete nextReactions[emoji];
          else nextReactions[emoji] = nextUsers;
          return { ...item, reactions: nextReactions };
        }),
      };
    });
    try {
      const { reactions } = await profileStore.chatRequest<{ reactions: MessageReactions }>(`${endpoint}/react`, {
        messageId, emoji,
      });
      setThread(previous => previous ? {
        ...previous,
        messages: previous.messages.map(item => item.id === messageId ? { ...item, reactions } : item),
      } : previous);
    } catch (error) {
      setMessageStatus(error instanceof Error ? error.message : "Не удалось поставить реакцию.");
    }
  }

  async function send(event: FormEvent) {
    event.preventDefault();
    const text = draft.trim();
    if (sendingRef.current || (!text && !attachment && !pendingImage)) return;
    sendingRef.current = true;
    setSending(true);
    setMessageStatus("");
    sequence.current++;
    try {
      const imageUrl = pendingImage ? await uploadChatImage(pendingImage.blob) : undefined;
      const { message } = await profileStore.chatRequest<{ message: Message }>(endpoint, {
        text, ...(attachment && { track: attachment }), ...(quote && { replyId: quote.id }), ...(imageUrl && { imageUrl }),
      });
      sequence.current++;
      shouldFollow.current = true;
      setThread(previous => {
        if (previous?.messages.some(item => item.id === message.id)) return previous;
        return { ...previous, messages: [...(previous?.messages ?? []), message].slice(-80) };
      });
      setDraft("");
      setQuote(null);
      setAttachment(null);
      clearPendingImage();
    } catch (error) {
      setMessageStatus(error instanceof Error ? error.message : "Сообщение не отправилось.");
    } finally {
      sendingRef.current = false;
      setSending(false);
      inputRef.current?.focus({ preventScroll: true });
    }
  }

  const peer = thread?.peer ?? room;
  return <section className="soundy-chat-thread" aria-label={peer ? `Чат с ${peer.name}` : "Общий чат"}>
    <header className="soundy-chat-header">
      {peer ? (
        <button
          type="button"
          className="soundy-chat-author-avatar"
          onClick={() => (onOpenUserProfile ? onOpenUserProfile(peer) : undefined)}
          title="Открыть профиль"
          style={{ display: "inline-flex", alignItems: "center", gap: 10, textAlign: "left" }}
        >
          <Avatar person={peer} />
          <div>
            <h1>{peer.name}</h1>
            <small>{!connected ? "Нет связи с чатом" : presenceText[peer.presence]}</small>
          </div>
        </button>
      ) : (
        <div>
          <h1>{"Общий чат"}</h1>
          <small>{!connected ? "Нет связи с чатом" : thread?.onlineCount === undefined ? "Подключаемся…" : `В сети: ${thread.onlineCount}`}</small>
        </div>
      )}
      {peer && Boolean(thread?.streak) && <span className="soundy-chat-streak"
        title="Дни подряд, когда вы оба писали. День считается по UTC.">🔥 {thread?.streak}</span>}
    </header>
    <div className="soundy-chat-messages" ref={listRef} role="region" aria-label="Сообщения" tabIndex={0}
      onScroll={event => {
        const list = event.currentTarget;
        shouldFollow.current = list.scrollHeight - list.scrollTop - list.clientHeight < 75;
      }}>
      {!thread?.messages.length && <p className="soundy-chat-empty">{thread ? "Начни разговор" : connected ? "Загружаем сообщения…" : "Пытаемся восстановить связь…"}</p>}
      {thread?.messages.map((message, index, history) => {
        const author = message.user ?? (message.senderId === me.id ? me : peer);
        const previous = history[index - 1];
        const date = calendar.format(message.timestamp);
        const newDay = !previous || calendar.format(previous.timestamp) !== date;
        const grouped = !newDay && author?.id === (previous?.user?.id ?? previous?.senderId);
        const other = message.user && message.user.id !== me.id ? message.user : undefined;
        const imgSrc = mediaUrl(message.imageUrl ?? undefined);
        return <div key={message.id}>
          {newDay && <p className="soundy-chat-date">{date}</p>}
          <div className="soundy-chat-message" data-grouped={grouped || undefined}>
            {!grouped && author && (other
              ? <button type="button" className="soundy-chat-author-avatar" onClick={() => (onOpenUserProfile ? onOpenUserProfile(other) : onOpen(other))} aria-label={`Профиль ${other.name}`}><Avatar person={author} /></button>
              : <Avatar person={author} />)}
            <div className="soundy-chat-message-body">
              {!grouped && (other && onOpenUserProfile
                ? <button type="button" className="soundy-chat-author" onClick={() => onOpenUserProfile(other)} style={{ background: "none", border: 0, padding: 0, color: "inherit", cursor: "pointer", textAlign: "left" }}>{author?.name || "Пользователь"}</button>
                : <span className="soundy-chat-author">{author?.name || "Пользователь"}</span>)}
              <div className="soundy-chat-bubble-row">
                <div className="soundy-chat-bubble">
                  {message.reply && <div className="soundy-chat-quote"><b>{message.reply.author}</b><span>{message.reply.text}</span></div>}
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
                  {message.text && <p><IosEmojiText text={message.text} /></p>}
                  {message.track && <button type="button" className="soundy-chat-shared-track" onClick={() => onTrack(message.track!)}>
                    {mediaUrl(message.track.img)
                      ? <img src={mediaUrl(message.track.img)} alt="" loading="lazy" />
                      : <ChatIcon type="track" />}
                    <span><b>{message.track.title}</b><small>{message.track.artist}</small></span>
                  </button>}
                  <time dateTime={new Date(message.timestamp).toISOString()}>{clock.format(message.timestamp)}</time>
                </div>
                <div className="soundy-chat-message-actions">
                  <div className="soundy-chat-react-anchor">
                    <button type="button" aria-label="Реакция" title="Реакция"
                      onClick={() => setReactingMessageId(prev => prev === message.id ? null : message.id)}>
                      <ChatIcon type="react" />
                    </button>
                    {reactingMessageId === message.id && (
                      <div className="soundy-chat-react-popover">
                        <IosEmojiPicker
                          compact
                          onSelect={(emoji) => void toggleReaction(message.id, emoji)}
                          onClose={() => setReactingMessageId(null)}
                        />
                      </div>
                    )}
                  </div>
                  <button type="button" aria-label="Ответить" title="Ответить" onClick={() => {
                    setQuote({ id: message.id, author: author?.name || "Пользователь", text: message.text || message.track?.title || (message.imageUrl ? "Фото" : "") });
                    inputRef.current?.focus({ preventScroll: true });
                  }}><ChatIcon type="reply" /></button>
                  <button type="button" aria-label="Копировать" title="Копировать" onClick={() => {
                    void (async () => {
                      try {
                        await navigator.clipboard.writeText(message.text || message.track?.title || "");
                        setMessageStatus("Скопировано");
                      } catch { setMessageStatus("Не удалось скопировать"); }
                    })();
                  }}><ChatIcon type="copy" /></button>
                </div>
              </div>
              <EmojiReactionBar
                reactions={message.reactions}
                myUserId={me.id}
                onToggle={(emoji) => void toggleReaction(message.id, emoji)}
              />
            </div>
          </div>
        </div>;
      })}
    </div>
    <form ref={formRef} className="soundy-chat-composer" onSubmit={send}>
      {showComposerEmoji && (
        <IosEmojiPicker
          onSelect={(emoji) => {
            if (inputRef.current) inputRef.current.insertEmoji(emoji);
            else setDraft(prev => prev + emoji);
            setShowComposerEmoji(false);
          }}
          onClose={() => setShowComposerEmoji(false)}
        />
      )}
      {quote && <div className="soundy-chat-draft-extra"><div className="soundy-chat-quote"><b>{quote.author}</b><span>{quote.text}</span></div>
        <button type="button" aria-label="Отменить ответ" onClick={() => setQuote(null)}><ChatIcon type="close" /></button></div>}
      {attachment && <div className="soundy-chat-draft-extra"><span>{attachment.title}</span>
        <button type="button" aria-label="Убрать трек" onClick={() => setAttachment(null)}><ChatIcon type="close" /></button></div>}
      {pendingImage && (
        <div className="soundy-chat-draft-extra soundy-room-image-draft">
          <div className="soundy-room-image-draft-info">
            <img src={pendingImage.previewUrl} alt="" className="soundy-room-image-draft-thumb" />
            <span>{pendingImage.name}</span>
          </div>
          <button type="button" aria-label="Убрать фото" onClick={clearPendingImage}><ChatIcon type="close" /></button>
        </div>
      )}
      {messageStatus && <p className="soundy-chat-feedback" role="status">{messageStatus}</p>}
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
        <button type="button" aria-label="Эмодзи" title="Эмодзи" disabled={sending}
          onClick={() => setShowComposerEmoji(prev => !prev)}><ChatIcon type="react" /></button>
        <button type="button" aria-label="Прикрепить фото" title="Прикрепить фото" disabled={sending}
          onClick={() => fileInputRef.current?.click()}><ChatIcon type="image" /></button>
        {Boolean(currentTrack.title) && <button type="button" aria-label="Прикрепить текущий трек" title="Прикрепить текущий трек"
          disabled={sending} onClick={() => setAttachment({ id: currentTrack.id, title: currentTrack.title, artist: currentTrack.artist, img: currentTrack.cover })}><ChatIcon type="track" /></button>}
        <IosEmojiInput
          ref={inputRef}
          value={draft}
          maxLength={800}
          disabled={sending}
          placeholder="Сообщение…"
          ariaLabel="Сообщение"
          onChange={setDraft}
          onPaste={handlePaste}
          onSubmit={() => formRef.current?.requestSubmit()}
        />
        <button type="submit" className="soundy-chat-send" aria-label="Отправить" title="Отправить"
          disabled={sending || (!draft.trim() && !attachment && !pendingImage)}><ChatIcon type="send" /></button>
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
  </section>;
}

export function ChatView(props: ChatViewProps) {
  const { room: activeRoom } = useRoomState();
  const [mode, setMode] = useState<"chat" | "rooms">(activeRoom ? "rooms" : "chat");
  const [selected, setSelected] = useState<Person | null>(props.initialPeer ?? null);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [online, setOnline] = useState<Person[]>([]);
  const [showRooms, setShowRooms] = useState(!props.initialPeer);
  const onSummary = useRef((thread: Thread) => setOnline(thread.onlineUsers ?? [])).current;

  useEffect(() => {
    if (props.initialPeer) {
      setMode("chat");
      setSelected(props.initialPeer);
      setShowRooms(false);
    }
  }, [props.initialPeer]);

  useEffect(() => {
    let live = true;
    let timer: ReturnType<typeof setTimeout>;
    const poll = async () => {
      try {
        if (document.hidden) return;
        const result = await profileStore.chatRequest<{ conversations: Conversation[]; onlineUsers?: Person[] }>("/api/chat/conversations");
        if (live) {
          setConversations(result.conversations);
          if (result.onlineUsers) setOnline(result.onlineUsers);
        }
      } catch { /* The active thread reports connection failures. */ }
      finally { if (live) timer = setTimeout(poll, 9000); }
    };
    void poll();
    return () => { live = false; clearTimeout(timer); };
  }, []);

  const open = (person: Person | null) => {
    setMode("chat");
    setSelected(person);
    setShowRooms(false);
  };
  const openRoomsTab = () => {
    setMode("rooms");
    setShowRooms(false);
  };
  const newPeers = online.filter(person => person.id !== props.me.id && !conversations.some(item => item.peer.id === person.id));
  return <div className="soundy-chat" data-show-rooms={showRooms || undefined}>
    <aside className="soundy-chat-sidebar" aria-label="Список чатов">
      <h2>Чаты</h2>
      <button type="button" className="soundy-chat-room" aria-pressed={mode === "rooms"} onClick={openRoomsTab}>
        <span className="soundy-chat-avatar soundy-chat-global-avatar" aria-hidden="true">🎧</span>
        <span>Комнаты{activeRoom ? ` · ${activeRoom.name}` : ""}</span>
        {activeRoom && <small>{activeRoom.memberCount}</small>}
      </button>
      <button type="button" className="soundy-chat-room" aria-pressed={mode === "chat" && !selected} onClick={() => open(null)}>
        <span className="soundy-chat-avatar soundy-chat-global-avatar" aria-hidden="true">#</span>
        <span>Общий чат</span>
      </button>
      {conversations.map(({ peer, streak, unreadCount, lastMessage }) => (
        <button type="button" key={peer.id} className="soundy-chat-room" aria-pressed={mode === "chat" && selected?.id === peer.id} onClick={() => open(peer)}>
          <Avatar person={peer} />
          <span>{peer.name}<small>{lastMessage.text || lastMessage.track?.title || (lastMessage.imageUrl ? "📷 Фото" : "")}</small></span>
          {unreadCount > 0 ? <small>{unreadCount}</small> : streak > 0 ? <small>🔥 {streak}</small> : null}
        </button>
      ))}
      {newPeers.length > 0 && <div className="soundy-chat-online">
        <h3>В сети</h3>
        {newPeers.map(person => <button type="button" className="soundy-chat-room" key={person.id} onClick={() => open(person)}>
          <Avatar person={person} /><span>{person.name}</span>
        </button>)}
      </div>}
    </aside>
    <div className="soundy-chat-main">
      <button type="button" className="soundy-chat-show-rooms" onClick={() => setShowRooms(true)}>‹ Чаты</button>
      {mode === "rooms"
        ? <ListeningRoomsPanel me={props.me} />
        : <ChatThread key={selected?.id ?? "global"} {...props} room={selected} onOpen={open} onSummary={onSummary} />}
    </div>
  </div>;
}

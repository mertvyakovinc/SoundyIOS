import { forwardRef, useEffect, useImperativeHandle, useRef, useState, type ClipboardEvent } from "react";

const APPLE_EMOJI_CDN = "https://cdn.jsdelivr.net/npm/emoji-datasource-apple@15.1.2/img/apple/64";

export type EmojiItem = {
  emoji: string;
  hex: string;
  label: string;
};

export const IOS_EMOJIS: EmojiItem[] = [
  { emoji: "❤️", hex: "2764-fe0f", label: "Сердце" },
  { emoji: "🔥", hex: "1f525", label: "Огонь" },
  { emoji: "😂", hex: "1f602", label: "Смех" },
  { emoji: "😭", hex: "1f62d", label: "Плач" },
  { emoji: "🥹", hex: "1f979", label: "Умиление" },
  { emoji: "😍", hex: "1f60d", label: "Влюблён" },
  { emoji: "🥰", hex: "1f970", label: "Нежность" },
  { emoji: "😘", hex: "1f618", label: "Поцелуй" },
  { emoji: "😎", hex: "1f60e", label: "Круто" },
  { emoji: "🤩", hex: "1f929", label: "Восторг" },
  { emoji: "🥳", hex: "1f973", label: "Праздник" },
  { emoji: "🤯", hex: "1f92f", label: "Шок" },
  { emoji: "😱", hex: "1f631", label: "Ужас" },
  { emoji: "😮", hex: "1f62e", label: "Ого" },
  { emoji: "🤔", hex: "1f914", label: "Хм" },
  { emoji: "🫡", hex: "1fae1", label: "Салют" },
  { emoji: "🫠", hex: "1fae0", label: "Таю" },
  { emoji: "😈", hex: "1f608", label: "Чёртик" },
  { emoji: "💀", hex: "1f480", label: "Череп" },
  { emoji: "🤡", hex: "1f921", label: "Клоун" },
  { emoji: "👍", hex: "1f44d", label: "Лайк" },
  { emoji: "👎", hex: "1f44e", label: "Дизлайк" },
  { emoji: "👏", hex: "1f44f", label: "Аплодисменты" },
  { emoji: "🙏", hex: "1f64f", label: "Спасибо" },
  { emoji: "🤝", hex: "1f91d", label: "Рукопожатие" },
  { emoji: "🫶", hex: "1faf6", label: "Сердечко руками" },
  { emoji: "💯", hex: "1f4af", label: "100" },
  { emoji: "⚡", hex: "26a1", label: "Молния" },
  { emoji: "✨", hex: "2728", label: "Блёстки" },
  { emoji: "💥", hex: "1f4a5", label: "Взрыв" },
  { emoji: "💔", hex: "1f494", label: "Разбитое сердце" },
  { emoji: "💜", hex: "1f49c", label: "Фиолетовое сердце" },
  { emoji: "🖤", hex: "1f5a4", label: "Чёрное сердце" },
  { emoji: "🤍", hex: "1f90d", label: "Белое сердце" },
  { emoji: "🎵", hex: "1f3b5", label: "Нота" },
  { emoji: "🎶", hex: "1f3b6", label: "Ноты" },
  { emoji: "🎧", hex: "1f3a7", label: "Наушники" },
  { emoji: "🎤", hex: "1f3a4", label: "Микрофон" },
  { emoji: "🪩", hex: "1faa9", label: "Диско" },
  { emoji: "🚀", hex: "1f680", label: "Ракета" },
];

export const QUICK_REACTION_EMOJIS = ["❤️", "🔥", "😂", "👍", "😭", "😮", "🎵", "💀"];

const EMOJI_HEX_MAP = new Map<string, string>(IOS_EMOJIS.map((item) => [item.emoji, item.hex]));

export function emojiToAppleHex(emoji: string): string {
  const known = EMOJI_HEX_MAP.get(emoji);
  if (known) return known;
  const codePoints = Array.from(emoji).map((ch) => ch.codePointAt(0)!.toString(16));
  // Strip single trailing fe0f unless it's a 2-codepoint BMP symbol like 2764-fe0f
  if (codePoints.length > 2 && codePoints[codePoints.length - 1] === "fe0f") {
    codePoints.pop();
  }
  return codePoints.join("-");
}

export function iosEmojiUrl(emoji: string): string {
  return `${APPLE_EMOJI_CDN}/${emojiToAppleHex(emoji)}.png`;
}

export function IosEmoji({
  emoji,
  size = 18,
  className = "",
}: {
  emoji: string;
  size?: number;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);
  if (failed) {
    return (
      <span className={`soundy-ios-emoji-fallback ${className}`} aria-label={emoji}>
        {emoji}
      </span>
    );
  }
  return (
    <img
      src={iosEmojiUrl(emoji)}
      alt={emoji}
      width={size}
      height={size}
      className={`soundy-ios-emoji ${className}`}
      loading="lazy"
      draggable={false}
      onError={() => setFailed(true)}
    />
  );
}

const EMOJI_SPLIT_RE = /(\p{Extended_Pictographic}(?:\uFE0F|\u200D\p{Extended_Pictographic}|\p{Emoji_Modifier})*)/gu;

export function IosEmojiText({ text }: { text: string }) {
  const parts = text.split(EMOJI_SPLIT_RE);
  return (
    <>
      {parts.map((part, idx) => {
        if (!part) return null;
        if (idx % 2 === 1) {
          return <IosEmoji key={idx} emoji={part} size={18} />;
        }
        return <span key={idx}>{part}</span>;
      })}
    </>
  );
}

export function IosEmojiPicker({
  onSelect,
  onClose,
  compact = false,
}: {
  onSelect: (emoji: string) => void;
  onClose: () => void;
  compact?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onPointerDown = (e: PointerEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        onClose();
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [onClose]);

  const items = compact
    ? IOS_EMOJIS.filter((item) => QUICK_REACTION_EMOJIS.includes(item.emoji))
    : IOS_EMOJIS;

  return (
    <div
      ref={ref}
      className={`soundy-emoji-picker${compact ? " compact" : ""}`}
      role="dialog"
      aria-label="Выбор эмодзи"
    >
      {items.map((item) => (
        <button
          key={item.emoji}
          type="button"
          className="soundy-emoji-picker-btn"
          title={item.label}
          aria-label={item.label}
          onClick={() => onSelect(item.emoji)}
        >
          <IosEmoji emoji={item.emoji} size={22} />
        </button>
      ))}
    </div>
  );
}

export type MessageReactions = Record<string, string[]>;

export function EmojiReactionBar({
  reactions,
  myUserId,
  onToggle,
}: {
  reactions?: MessageReactions | null;
  myUserId: string;
  onToggle: (emoji: string) => void;
}) {
  if (!reactions) return null;
  const entries = Object.entries(reactions).filter(([, users]) => Array.isArray(users) && users.length > 0);
  if (entries.length === 0) return null;

  return (
    <div className="soundy-chat-reactions">
      {entries.map(([emoji, users]) => {
        const active = users.includes(myUserId);
        return (
          <button
            key={emoji}
            type="button"
            className={`soundy-chat-reaction-pill${active ? " active" : ""}`}
            onClick={() => onToggle(emoji)}
            title={`${emoji} · ${users.length}`}
          >
            <IosEmoji emoji={emoji} size={15} />
            <span>{users.length}</span>
          </button>
        );
      })}
    </div>
  );
}

export type IosEmojiInputHandle = {
  focus: (options?: FocusOptions) => void;
  insertEmoji: (emoji: string) => void;
};

type IosEmojiInputProps = {
  value: string;
  onChange: (value: string) => void;
  onSubmit?: () => void;
  onPaste?: (event: ClipboardEvent<HTMLDivElement>) => void;
  placeholder?: string;
  ariaLabel?: string;
  maxLength?: number;
  disabled?: boolean;
};

function createEmojiImg(emoji: string): HTMLImageElement {
  const img = document.createElement("img");
  img.src = iosEmojiUrl(emoji);
  img.alt = emoji;
  img.dataset.emoji = emoji;
  img.className = "soundy-ios-emoji-input-img";
  img.draggable = false;
  img.onerror = () => {
    const span = document.createTextNode(emoji);
    img.replaceWith(span);
  };
  return img;
}

function appendFragmentWithEmojis(target: Node, text: string) {
  const parts = text.split(EMOJI_SPLIT_RE);
  for (let i = 0; i < parts.length; i++) {
    const part = parts[i];
    if (!part) continue;
    if (i % 2 === 1) {
      target.appendChild(createEmojiImg(part));
    } else {
      const lines = part.split("\n");
      lines.forEach((line, idx) => {
        if (idx > 0) target.appendChild(document.createElement("br"));
        if (line) target.appendChild(document.createTextNode(line));
      });
    }
  }
}

function serializeEditorNode(node: Node): string {
  if (node.nodeType === Node.TEXT_NODE) return node.textContent || "";
  if (node instanceof HTMLImageElement) return node.dataset.emoji || node.alt || "";
  if (node instanceof HTMLBRElement) return "\n";
  let out = "";
  const isBlock = node instanceof HTMLDivElement || node instanceof HTMLParagraphElement;
  node.childNodes.forEach((child) => {
    out += serializeEditorNode(child);
  });
  return isBlock ? `${out}\n` : out;
}

function serializeEditorRoot(root: HTMLElement): string {
  let out = "";
  root.childNodes.forEach((child) => {
    out += serializeEditorNode(child);
  });
  return out.replace(/\u200B/g, "").replace(/\n$/, "");
}

export const IosEmojiInput = forwardRef<IosEmojiInputHandle, IosEmojiInputProps>(function IosEmojiInput(
  { value, onChange, onSubmit, onPaste, placeholder = "", ariaLabel, maxLength = 800, disabled = false },
  ref
) {
  const editorRef = useRef<HTMLDivElement>(null);
  const lastSyncedRef = useRef<string>("");
  const savedRangeRef = useRef<Range | null>(null);

  const saveSelection = () => {
    const el = editorRef.current;
    const sel = window.getSelection();
    if (!el || !sel || sel.rangeCount === 0) return;
    const range = sel.getRangeAt(0);
    if (el.contains(range.commonAncestorContainer)) {
      savedRangeRef.current = range.cloneRange();
    }
  };

  useEffect(() => {
    const el = editorRef.current;
    if (!el || value === lastSyncedRef.current) return;
    el.innerHTML = "";
    if (value) appendFragmentWithEmojis(el, value);
    lastSyncedRef.current = value;
  }, [value]);

  const emitFromDom = () => {
    const el = editorRef.current;
    if (!el) return;
    let next = serializeEditorRoot(el);
    if (next.length > maxLength) {
      next = next.slice(0, maxLength);
      el.innerHTML = "";
      if (next) appendFragmentWithEmojis(el, next);
    }
    if (next === "") el.innerHTML = "";
    lastSyncedRef.current = next;
    onChange(next);
  };

  const insertNodesAtCaret = (nodes: Node[]) => {
    const el = editorRef.current;
    if (!el || disabled) return;
    el.focus({ preventScroll: true });
    const sel = window.getSelection();
    let range = savedRangeRef.current;
    if (!range || !el.contains(range.commonAncestorContainer)) {
      range = document.createRange();
      range.selectNodeContents(el);
      range.collapse(false);
    }
    range.deleteContents();
    let lastNode: Node | null = null;
    for (const node of nodes) {
      range.insertNode(node);
      range.setStartAfter(node);
      range.collapse(true);
      lastNode = node;
    }
    if (lastNode && sel) {
      sel.removeAllRanges();
      sel.addRange(range);
      savedRangeRef.current = range.cloneRange();
    }
    emitFromDom();
  };

  useImperativeHandle(ref, () => ({
    focus: (options?: FocusOptions) => editorRef.current?.focus(options),
    insertEmoji: (emoji: string) => {
      if ((lastSyncedRef.current + emoji).length > maxLength) return;
      insertNodesAtCaret([createEmojiImg(emoji)]);
    },
  }));

  return (
    <div
      ref={editorRef}
      className="soundy-ios-emoji-input"
      contentEditable={!disabled}
      suppressContentEditableWarning
      role="textbox"
      aria-multiline="true"
      aria-label={ariaLabel}
      aria-disabled={disabled || undefined}
      data-placeholder={placeholder}
      onInput={() => {
        saveSelection();
        emitFromDom();
      }}
      onKeyUp={saveSelection}
      onMouseUp={saveSelection}
      onBlur={saveSelection}
      onPaste={(e) => {
        onPaste?.(e);
        if (e.defaultPrevented) return;
        e.preventDefault();
        const plain = e.clipboardData.getData("text/plain");
        if (!plain) return;
        const frag = document.createDocumentFragment();
        appendFragmentWithEmojis(frag, plain);
        insertNodesAtCaret(Array.from(frag.childNodes));
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
          e.preventDefault();
          onSubmit?.();
        }
      }}
    />
  );
});

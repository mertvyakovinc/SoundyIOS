import { useLayoutEffect, useRef, type RefObject } from "react";
import { AppleDockBell } from "./AppleMusicIcons";
import "./NotificationsView.css";

export interface NotificationEntry {
  id: number;
  message: string;
  error?: boolean;
  createdAt: number;
}

const timeFormatter = new Intl.DateTimeFormat("ru", { hour: "2-digit", minute: "2-digit" });

export function NotificationsView({ open, entries, triggerRef, onClose, onClear }: {
  open: boolean;
  entries: NotificationEntry[];
  triggerRef: RefObject<HTMLButtonElement | null>;
  onClose: () => void;
  onClear: () => void;
}) {
  const frameRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  useLayoutEffect(() => {
    if (!open) return;
    const frame = frameRef.current;
    const workspace = frame?.parentElement;
    const trigger = triggerRef.current;
    if (!frame || !workspace || !trigger) return;

    const updatePosition = () => {
      if (!frame.closest(".soundy-window[data-handheld]")) {
        frame.style.left = "";
        return;
      }
      const bounds = workspace.getBoundingClientRect();
      const anchor = trigger.getBoundingClientRect();
      if (!bounds.width || !workspace.offsetWidth) return;
      const scale = bounds.width / workspace.offsetWidth;
      const center = (anchor.left + anchor.width / 2 - bounds.left) / scale;
      const width = frame.offsetWidth;
      const left = Math.max(8, Math.min(center - width / 2, workspace.clientWidth - width - 8));
      frame.style.left = `${left}px`;
    };
    const observer = new ResizeObserver(updatePosition);
    observer.observe(workspace);
    observer.observe(frame);
    observer.observe(trigger);
    window.addEventListener("resize", updatePosition);
    updatePosition();
    closeRef.current?.focus({ preventScroll: true });

    const dismissOutside = (event: PointerEvent) => {
      if (event.target instanceof Node && !frame.contains(event.target) && !trigger.contains(event.target)) onClose();
    };
    const dismissOnEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      onClose();
      trigger.focus({ preventScroll: true });
    };
    document.addEventListener("pointerdown", dismissOutside, true);
    window.addEventListener("keydown", dismissOnEscape, true);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", updatePosition);
      document.removeEventListener("pointerdown", dismissOutside, true);
      window.removeEventListener("keydown", dismissOnEscape, true);
    };
  }, [open, onClose, triggerRef]);

  return (
    <div ref={frameRef} className="notifications-cutout" data-open={open || undefined} inert={!open}>
      <section id="soundy-notifications" role="dialog" className="notifications-view" aria-labelledby="notifications-title">
        <header className="notifications-header">
          <h1 id="notifications-title">Уведомления</h1>
          {entries.length > 0 && <button type="button" className="notifications-clear" onClick={() => {
            onClear();
            closeRef.current?.focus({ preventScroll: true });
          }}>Очистить</button>}
          <button ref={closeRef} type="button" className="notifications-close" onClick={() => {
            onClose();
            triggerRef.current?.focus({ preventScroll: true });
          }} aria-label="Закрыть уведомления">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor"
              strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="m6 6 12 12M18 6 6 18" />
            </svg>
          </button>
        </header>
        {entries.length > 0 ? (
          <ul className="notifications-list">
            {entries.map(entry => (
              <li key={entry.id}>
                <span className="notifications-status" aria-hidden="true">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                    strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                    <path d={entry.error ? "M12 5v9m0 4h.01" : "m5 12 4 4L19 6"} />
                  </svg>
                </span>
                <span>{entry.message}</span>
                <time dateTime={new Date(entry.createdAt).toISOString()}>{timeFormatter.format(entry.createdAt)}</time>
              </li>
            ))}
          </ul>
        ) : (
          <div className="notifications-empty">
            <AppleDockBell size={32} />
            <p>Пока нет уведомлений</p>
          </div>
        )}
      </section>
    </div>
  );
}

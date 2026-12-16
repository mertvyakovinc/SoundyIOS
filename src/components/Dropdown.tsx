import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode, type RefObject } from "react";
import "./Dropdown.css";

export type DropdownOption = { value: string; label: string; icon?: ReactNode; detail?: string };
type Props = {
  label: string;
  placeholder?: string;
  value?: string;
  options: DropdownOption[];
  onChange: (value: string) => void;
  disabled?: boolean;
  placement?: "above" | "below";
  triggerContent?: ReactNode;
  triggerClassName?: string;
  menuClassName?: string;
  triggerRef?: RefObject<HTMLButtonElement | null>;
};

export function Dropdown({
  label, placeholder, value, options, onChange, disabled, placement = "below",
  triggerContent, triggerClassName = "soundy-dropdown-trigger", menuClassName = "", triggerRef,
}: Props) {
  const id = useId();
  const internalTrigger = useRef<HTMLButtonElement>(null);
  const trigger = triggerRef ?? internalTrigger;
  const popup = useRef<HTMLDivElement>(null);
  const [expanded, setExpanded] = useState(false);
  const items = () => Array.from(popup.current?.querySelectorAll<HTMLButtonElement>("button") ?? []);

  useEffect(() => {
    if (!expanded) return;
    const dismiss = (event: Event) => {
      const menu = popup.current;
      if (menu?.matches(":popover-open") && !(event.target instanceof Node && menu.contains(event.target))) {
        menu.hidePopover();
      }
    };
    window.addEventListener("resize", dismiss);
    document.addEventListener("scroll", dismiss, true);
    return () => {
      window.removeEventListener("resize", dismiss);
      document.removeEventListener("scroll", dismiss, true);
    };
  }, [expanded]);

  function close(restoreFocus = true) {
    if (popup.current?.matches(":popover-open")) popup.current.hidePopover();
    if (restoreFocus) trigger.current?.focus({ preventScroll: true });
  }

  function open(preferLast = false) {
    const anchor = trigger.current;
    const menu = popup.current;
    if (!anchor || !menu || !options.length || menu.matches(":popover-open")) return;
    menu.showPopover();
    const zoom = menu.currentCSSZoom || 1;
    const rect = anchor.getBoundingClientRect();
    const edge = 8;
    const gap = 6;
    const above = rect.top - edge - gap;
    const viewport = document.documentElement;
    const below = viewport.clientHeight - rect.bottom - edge - gap;
    const opensAbove = placement === "above" ? above >= Math.min(160, below) : below < Math.min(160, above);
    menu.dataset.placement = opensAbove ? "above" : "below";
    menu.style.maxHeight = `${Math.max(0, Math.min(300, opensAbove ? above : below)) / zoom}px`;
    menu.style.minWidth = `${Math.min(rect.width, viewport.clientWidth - edge * 2) / zoom}px`;
    menu.style.maxWidth = `${(viewport.clientWidth - edge * 2) / zoom}px`;
    const bounds = menu.getBoundingClientRect();
    menu.style.left = `${Math.max(edge, Math.min(rect.left, viewport.clientWidth - bounds.width - edge)) / zoom}px`;
    menu.style.top = `${(opensAbove ? rect.top - gap - bounds.height : rect.bottom + gap) / zoom}px`;
    const buttons = items();
    const selected = buttons.find(button => button.getAttribute("aria-checked") === "true");
    (selected ?? (preferLast ? buttons.at(-1) : buttons[0]))?.focus();
  }

  function moveFocus(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === "Escape" || event.key === "Tab") {
      if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); }
      close();
      return;
    }
    if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    event.stopPropagation();
    const buttons = items();
    const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
    if (event.key === "Home") buttons[0]?.focus();
    else if (event.key === "End") buttons.at(-1)?.focus();
    else buttons[(index + (event.key === "ArrowDown" ? 1 : -1) + buttons.length) % buttons.length]?.focus();
  }

  const title = options.find(option => option.value === value)?.label ?? placeholder ?? label;
  return <div className={`soundy-dropdown ${placement === "above" ? "soundy-dropdown-dock" : ""}`}>
    <button type="button" ref={trigger} className={triggerClassName}
      aria-label={value === undefined || label === title ? label : `${label}: ${title}`}
      title={triggerContent ? label : undefined}
      aria-haspopup="menu" aria-controls={id} aria-expanded={expanded} disabled={disabled || !options.length}
      onClick={() => popup.current?.matches(":popover-open") ? close() : open()}
      onKeyDown={event => {
        if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
        event.preventDefault();
        event.stopPropagation();
        open(event.key === "ArrowUp");
      }}>
      {triggerContent ?? <><span>{title}</span><span className="soundy-chevron" aria-hidden="true" /></>}
    </button>
    <div id={id} ref={popup} popover="auto" role="menu" aria-label={label} className={`soundy-dropdown-menu ${menuClassName}`}
      onToggle={event => setExpanded(event.currentTarget.matches(":popover-open"))}
      onKeyDown={moveFocus}
      onBlur={event => {
        if (event.relatedTarget && event.relatedTarget !== trigger.current && !event.currentTarget.contains(event.relatedTarget)) close(false);
      }}>
      {options.map(option => <button type="button" key={option.value} tabIndex={-1}
        role={value === undefined ? "menuitem" : "menuitemradio"}
        aria-checked={value === undefined ? undefined : option.value === value}
        onClick={() => { close(); onChange(option.value); }}>
        {option.icon && <span className="soundy-dropdown-option-icon" aria-hidden="true">{option.icon}</span>}
        {option.detail !== undefined
          ? <span className="soundy-dropdown-option-text"><span>{option.label}</span><small>{option.detail}</small></span>
          : <span>{option.label}</span>}
        {option.value === value && <span className="soundy-checkmark" aria-hidden="true" />}
      </button>)}
    </div>
  </div>;
}

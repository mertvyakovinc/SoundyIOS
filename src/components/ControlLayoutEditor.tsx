import { useRef, useState } from "react";
import { layoutItems, type ControlLayout, type LayoutItem } from "../services/playerPreferences";

const labels: Record<LayoutItem, string> = { transport: "Управление", navigation: "Навигация", mini: "Мини-плеер" };
const defaults = { transport: { x: 6, y: 0 }, navigation: { x: 6, y: 8 }, mini: { x: 6, y: 7 } };
const clamp = (value: number, max: number) => Math.min(max, Math.max(0, value));

export function ControlLayoutEditor({ value, onApply }: { value: ControlLayout; onApply: (layout: ControlLayout) => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const canvas = useRef<HTMLDivElement>(null);
  const [draft, setDraft] = useState<ControlLayout>(value);
  const [selected, setSelected] = useState<LayoutItem>("transport");
  const position = draft[selected] ?? defaults[selected];

  function move(item: LayoutItem, x: number, y: number) {
    setDraft(current => ({ ...current, [item]: { x: clamp(x, 12), y: clamp(y, 8) } }));
  }

  return <div className="soundy-pref-block">
    <button type="button" className="soundy-layout-open" onClick={() => { setDraft(value); dialog.current?.showModal(); }}>Открыть редактор управления</button>
    <small>Перемещай кнопки, навигацию и мини-плеер по сетке. Стандартную раскладку можно вернуть.</small>
    <dialog ref={dialog} className="soundy-layout-dialog" aria-labelledby="soundy-layout-title"
      onKeyDown={e => { if (e.key === "Escape") e.stopPropagation(); }}>
      <h2 id="soundy-layout-title">Редактор управления</h2>
      <div className="soundy-pref-choices" role="group" aria-label="Элемент раскладки">
        {layoutItems.map(item => <button key={item} type="button" aria-pressed={selected === item}
          onClick={() => {
            setSelected(item);
            canvas.current?.querySelector<HTMLButtonElement>(`[data-layout-item="${item}"]`)?.focus();
          }}>{labels[item]}</button>)}
      </div>
      <div className="soundy-layout-canvas" ref={canvas}>
        {layoutItems.map(item => {
          const point = draft[item] ?? defaults[item];
          return <button key={item} type="button" data-layout-item={item} aria-pressed={selected === item}
            aria-label={`Переместить: ${labels[item]}`}
            className="soundy-layout-marker" style={{ left: `${point.x / 12 * 100}%`, top: `${point.y / 8 * 100}%` }}
            onClick={() => setSelected(item)}
            onFocus={() => setSelected(item)}
            onKeyDown={e => {
              const direction = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
              if (!direction) return;
              e.preventDefault(); e.stopPropagation();
              move(item, point.x + direction[0], point.y + direction[1]);
            }}
            onPointerDown={e => { if (e.button === 0) { setSelected(item); e.currentTarget.setPointerCapture(e.pointerId); } }}
            onPointerMove={e => {
              const rect = canvas.current?.getBoundingClientRect();
              if (!rect || !e.currentTarget.hasPointerCapture(e.pointerId)) return;
              move(item, Math.round((e.clientX - rect.left) / rect.width * 12), Math.round((e.clientY - rect.top) / rect.height * 8));
            }}>{labels[item]}</button>;
        })}
      </div>
      <p>Перетащи элемент или перемещай его стрелками с клавиатуры.</p>
      <div className="soundy-pref-choices soundy-layout-actions">
        <button type="button" onClick={() => setDraft({})}>Сбросить</button>
        <button type="button" onClick={() => dialog.current?.close()}>Отмена</button>
        <button type="button" className="active" onClick={() => { onApply(draft); dialog.current?.close(); }}>Применить</button>
      </div>
      <output aria-live="polite">{labels[selected]} · {position.x + 1}, {position.y + 1}</output>
    </dialog>
  </div>;
}

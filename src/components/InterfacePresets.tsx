import { accountStorageKey } from "../services/profileStore";
import { useState } from "react";
import { getPlayerPreferences, replacePlayerPreferences, validatePreferences, type Preferences } from "../services/playerPreferences";

type Preset = { id: string; name: string; preferences: Preferences };
const key = "soundy_interface_presets_v1";
const maxPresets = 20;
const object = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);

function parse(value: unknown): Omit<Preset, "id"> | null {
  if (!object(value) || typeof value.name !== "string" || !object(value.preferences)) return null;
  const name = value.name.trim().slice(0, 60);
  return name ? { name, preferences: validatePreferences(value.preferences) } : null;
}

function loadPresets(): Preset[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(accountStorageKey(key)) ?? "[]");
    if (!Array.isArray(saved)) return [];
    return saved.slice(0, maxPresets).flatMap(value => {
      const preset = parse(value);
      return preset && typeof value.id === "string" ? [{ ...preset, id: value.id }] : [];
    });
  } catch { return []; }
}

export function InterfacePresets() {
  const [presets, setPresets] = useState(loadPresets);
  const [name, setName] = useState("");
  const [message, setMessage] = useState("");
  const [importing, setImporting] = useState(false);

  function save(next: Preset[], status: string) {
    try {
      localStorage.setItem(accountStorageKey(key), JSON.stringify(next));
      setPresets(next);
      setMessage(status);
    } catch { setMessage("Не удалось сохранить пресеты на этом устройстве."); }
  }

  function exportPreset(preset: Omit<Preset, "id">) {
    const file = new Blob([JSON.stringify({ format: "soundy-interface", version: 1, ...preset }, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(file);
    const download = document.createElement("a");
    download.href = url;
    download.download = "soundy-interface.json";
    download.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function importPreset(file: File) {
    setImporting(true);
    try {
      if (file.size > 64 * 1024) throw new Error("Файл пресета слишком большой.");
      const decoded: unknown = JSON.parse(await file.text());
      if (!object(decoded) || decoded.format !== "soundy-interface" || decoded.version !== 1) throw new Error("Это не поддерживаемый пресет Soundy.");
      const preset = parse(decoded);
      if (!preset) throw new Error("В файле отсутствуют настройки пресета.");
      if (presets.length >= maxPresets) throw new Error("Освободи место в списке пресетов.");
      save([...presets, { ...preset, id: crypto.randomUUID() }], "Пресет импортирован.");
    } catch (error) {
      setMessage(error instanceof SyntaxError ? "Не удалось прочитать JSON." : error instanceof Error ? error.message : "Не удалось импортировать пресет.");
    } finally { setImporting(false); }
  }

  return <>
    <form className="soundy-pref-block" onSubmit={e => {
      e.preventDefault();
      if (!name.trim() || presets.length >= maxPresets || importing) return;
      save([...presets, { id: crypto.randomUUID(), name: name.trim(), preferences: getPlayerPreferences() }], "Пресет сохранён.");
    }}>
      <label>Название пресета <input value={name} onChange={e => setName(e.target.value)} maxLength={60} /></label>
      <div className="soundy-pref-choices">
        <button type="submit" className="soundy-pref-btn-primary" disabled={!name.trim() || importing || presets.length >= maxPresets}>Сохранить текущий</button>
        <button type="button" onClick={() => exportPreset({ name: name.trim() || "Мой Soundy", preferences: getPlayerPreferences() })}>Экспорт</button>
        <label className="soundy-pref-file">{importing ? "Импортирую…" : "Импорт"}
          <input type="file" accept=".json,application/json" disabled={importing} onChange={e => {
            const file = e.currentTarget.files?.[0];
            e.currentTarget.value = "";
            if (file) void importPreset(file);
          }} />
        </label>
      </div>
      <small>Файлы шрифтов и оверлеев хранятся на устройстве и не входят в JSON.</small>
      <small role="status">{message || (presets.length >= maxPresets ? "Достигнут лимит пресетов." : "")}</small>
    </form>
    {!presets.length && <p className="soundy-pref-note">Сохранённых пресетов пока нет.</p>}
    {presets.map(preset => <div key={preset.id} className="soundy-pref-row">
      <span className="soundy-pref-copy">{preset.name}</span>
      <div className="soundy-pref-choices">
        <button type="button" className="soundy-pref-btn-primary" onClick={() => { replacePlayerPreferences(preset.preferences); setMessage("Пресет применён."); }}>Применить</button>
        <button type="button" onClick={() => exportPreset(preset)}>Экспорт</button>
        <button type="button" className="soundy-pref-btn-danger" disabled={importing} onClick={() => save(presets.filter(item => item.id !== preset.id), "Пресет удалён.")}>Удалить</button>
      </div>
    </div>)}
  </>;
}

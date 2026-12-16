import { useEffect, useState } from "react";
import { invoke, isTauri } from "@tauri-apps/api/core";
import type { Preferences } from "./playerPreferences";

export function useResourceSaving(mode: Preferences["resourceSaving"]) {
  const [suspended, setSuspended] = useState(false);

  useEffect(() => {
    if (mode === "off") return;
    let active = true;
    let request = 0;
    let retry: ReturnType<typeof setTimeout>;

    async function update() {
      clearTimeout(retry);
      const currentRequest = ++request;
      const focused = document.hasFocus();
      if (mode === "background" || !isTauri() || !/Windows/i.test(navigator.userAgent)) {
        setSuspended(document.hidden || (mode === "background" && !focused));
        return;
      }

      const hidden = await invoke<boolean>("desktop_window_hidden").catch(() => document.hidden);
      if (!active || currentRequest !== request) return;
      setSuspended(hidden);
      // An already unfocused window can be minimized or restored without another focus event.
      if (!focused) retry = setTimeout(update, 500);
    }

    window.addEventListener("focus", update);
    window.addEventListener("blur", update);
    document.addEventListener("visibilitychange", update);
    void update();
    return () => {
      active = false;
      clearTimeout(retry);
      window.removeEventListener("focus", update);
      window.removeEventListener("blur", update);
      document.removeEventListener("visibilitychange", update);
    };
  }, [mode]);

  return mode !== "off" && suspended;
}

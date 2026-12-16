import { invoke, isTauri } from "@tauri-apps/api/core";

const inTauri = typeof location !== "undefined" && isTauri();
const desktop = inTauri && /Windows/i.test(navigator.userAgent);
const android = inTauri && /\bAndroid\b/i.test(navigator.userAgent) && location.hostname === "tauri.localhost";
let desktopEndpoint = "";
const ready = desktop
  ? invoke<string>("start_audio_relay").then(endpoint => { desktopEndpoint = endpoint; }).catch(() => {})
  : Promise.resolve();

function supportedSource(source: string) {
  try {
    const url = new URL(source);
    if (url.protocol !== "https:" || url.username || url.password || url.port) return false;
    if (url.hostname === "soundy.space") {
      if (/^\/api\/soundy-relay\/yandex\/audio\/\d{1,15}$/.test(url.pathname)) return true;
      return /^\/api\/(?:stream\/(?:sc|yt|vk)|catalog\/audio\/(?:dz|td|qb)\/\d+\/stream)$/.test(url.pathname);
    }
    if (url.hostname.endsWith(".sndcdn.com")) return true;
    if (desktop && (url.hostname.endsWith(".vkuseraudio.net") ||
        (url.hostname.endsWith(".googlevideo.com") && url.pathname === "/videoplayback"))) return true;
    return (/\.(?:music|storage)\.yandex\.net$/.test(url.hostname) && url.pathname.startsWith("/get-mp3/")) ||
      (url.hostname.endsWith(".strm.yandex.net") && url.pathname.startsWith("/music-v2/"));
  } catch {
    return false;
  }
}

export function isDesktopRelaySource(source: string) {
  return Boolean(desktopEndpoint && source.startsWith(desktopEndpoint + "?"));
}

export async function playbackUrl(source: string) {
  if ((!desktop && !android) || !supportedSource(source)) return source;
  await ready;
  const endpoint = android ? location.origin + "/_soundy_media" : desktopEndpoint;
  return endpoint ? endpoint + "?" + new URLSearchParams({ source }) : source;
}

export function relayOriginal(source: string) {
  if (isDesktopRelaySource(source) || (android && source.startsWith(location.origin + "/_soundy_media?"))) {
    return new URL(source).searchParams.get("source");
  }
  return null;
}

export function setPlaybackSource(audio: HTMLAudioElement, source: string, cors = false) {
  if (cors || isDesktopRelaySource(source)) audio.crossOrigin = "anonymous";
  else audio.removeAttribute("crossorigin");
  audio.src = source;
}

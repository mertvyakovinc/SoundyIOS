import { useEffect, useState } from "react";
import { audioPlayer } from "../services/audioPlayer";
import { playbackUrl, relayOriginal } from "../services/audioRelay";
import { describeTrackAudioSource, readTrackAudioInfo, type TrackAudioInfo } from "../services/trackAudioInfo";
import type { ContextMenuTrack } from "./ContextMenu";
import { CoverImage } from "./CoverImage";
import { MusicDialog } from "./MusicDialog";
import { getServiceMeta } from "./SourceBadge";
import "./TrackProperties.css";

const number = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 2 });

function isPositive(value?: number): value is number {
  return typeof value === "number" && Number.isFinite(value) && value > 0;
}

function durationLabel(seconds?: number) {
  if (!isPositive(seconds)) return undefined;
  const total = Math.round(seconds);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

function PropertyRows({ rows }: { rows: [string, string | undefined][] }) {
  return <dl className="track-properties-rows">
    {rows.map(([label, value]) => <div key={label}>
      <dt>{label}</dt>
      <dd>{value || "—"}</dd>
    </div>)}
  </dl>;
}

export function TrackProperties({ track, onDismiss }: { track: ContextMenuTrack; onDismiss: () => void }) {
  const [result, setResult] = useState<TrackAudioInfo | null>(null);
  const [stream, setStream] = useState<{ loaded: boolean; provider?: string } | null>(null);
  const [pending, setPending] = useState(true);

  useEffect(() => {
    setResult(null);
    setStream(null);
    setPending(true);
    const controller = new AbortController();
    let active = true;
    const timeout = window.setTimeout(() => {
      controller.abort();
      setPending(false);
    }, 12000);

    const read = async () => {
      try {
        const loaded = audioPlayer.getLoadedStream(track);
        const source = loaded?.url || await audioPlayer.resolvePlayableStream(track);
        if (!source || !active || controller.signal.aborted) return;
        setStream({
          loaded: Boolean(loaded),
          provider: describeTrackAudioSource(relayOriginal(source) || source, track.source === "local"),
        });
        const url = loaded?.url || await playbackUrl(source);
        const info = await readTrackAudioInfo(url, controller.signal, loaded?.duration);
        if (active) setResult(info);
      } catch {
        // Catalog data remains visible when a stream cannot be inspected.
      } finally {
        window.clearTimeout(timeout);
        if (active) setPending(false);
      }
    };
    void read();
    return () => {
      active = false;
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [track]);

  const format = result?.format;
  const sampleRate = isPositive(format?.sampleRate) ? format.sampleRate : undefined;
  const bitDepth = result?.lossless !== false && isPositive(format?.bitsPerSample) ? format.bitsPerSample : undefined;
  const bitrate = result?.bitrate;
  const label = track.source === "local" ? "Локальный файл" : track.source ? getServiceMeta(track.source).name : undefined;

  return <MusicDialog titleId="track-properties-title" onDismiss={onDismiss}>
    <div className="soundy-dialog-header">
      <h2 className="soundy-dialog-title" id="track-properties-title">Свойства трека</h2>
      <button type="button" className="soundy-dialog-close" aria-label="Закрыть" onClick={onDismiss}>
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">
          <path d="m4 4 8 8m0-8-8 8" />
        </svg>
      </button>
    </div>
    <div className="soundy-dialog-body track-properties">
      <div className="track-properties-track">
        <CoverImage src={track.cover} alt="" />
        <div><strong>{track.title}</strong><p>{track.artist}</p></div>
      </div>
      <PropertyRows rows={[
        ["Каталог", label],
        ...(track.album ? [["Альбом", track.album] as [string, string]] : []),
        ["Продолжительность", durationLabel(format?.duration) || track.duration || durationLabel(track.durationSec)],
      ]} />
      <section aria-labelledby="track-properties-audio">
        <h3 id="track-properties-audio">{stream?.loaded ? "Поток плеера" : "Доступное аудио"}</h3>
        <PropertyRows rows={[
          ["Источник аудио", stream ? stream.provider ?? "Не определён" : undefined],
          ["Битрейт", isPositive(bitrate) ? `${result?.averageBitrate ? "≈ " : ""}${number.format(Math.round(bitrate / 1000))} кбит/с` : undefined],
          ["Качество", result?.lossless === true ? "Без потерь" : result?.lossless === false ? "С потерями" : undefined],
          ["Формат", format?.container],
          ["Кодек", format?.codec],
          ["Частота дискретизации", sampleRate ? `${number.format(sampleRate / 1000)} кГц` : undefined],
          ["Разрядность", bitDepth ? `${bitDepth} бит` : undefined],
          ["Каналы", isPositive(format?.numberOfChannels) ? String(format.numberOfChannels) : undefined],
        ]} />
        {!result && <p className="track-properties-status" role="status">
          {pending ? "Читаем параметры аудио…" : "Не удалось прочитать параметры аудио."}
        </p>}
      </section>
      {(sampleRate || bitDepth) && <section aria-labelledby="track-properties-signal">
        <h3 id="track-properties-signal">Теоретические пределы сигнала</h3>
        <PropertyRows rows={[
          ...(sampleRate ? [["Частота Найквиста", `${number.format(sampleRate / 2000)} кГц`] as [string, string]] : []),
          ...(bitDepth ? [["Динамический диапазон", `${Math.round(bitDepth * 6.02)} дБ`] as [string, string]] : []),
        ]} />
      </section>}
    </div>
  </MusicDialog>;
}

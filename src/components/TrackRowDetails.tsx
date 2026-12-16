import type { MouseEventHandler } from "react";
import { getServiceMeta } from "./SourceBadge";
import { ServiceMark } from "./ServiceMark";
import { isTrackAi, useAiTrackMarks } from "../services/aiTrackMarks";
import "./TrackRowDetails.css";

interface TrackRowDetailsProps {
  track: { id?: string; title: string; artist?: string; album?: string; source?: string; duration?: string; aiGenerated?: boolean; explicit?: boolean };
  onMenu: MouseEventHandler<HTMLButtonElement>;
}

export function TrackRowDetails({ track, onMenu }: TrackRowDetailsProps) {
  const aiMarks = useAiTrackMarks();
  const isAi = isTrackAi({ ...track, artist: track.artist || "" }, aiMarks);
  const service = track.source ? getServiceMeta(track.source) : undefined;
  const sourceLabel = service && `Источник: ${service.name}`;

  return <>
    <span className="track-row-time">
      {isAi && <span className="soundy-ai-tag" title="Сделано нейросетью">ИИ</span>}
      {service && <ServiceMark service={service.id} className="track-row-source" role="img"
        aria-label={sourceLabel} style={{ color: service.color }}>
        <title>{sourceLabel}</title>
      </ServiceMark>}
      <span className="track-row-duration">{track.duration}</span>
    </span>
    <button type="button" className="track-row-menu" aria-label={"Меню трека: " + track.title} onClick={onMenu}>⋯</button>
  </>;
}

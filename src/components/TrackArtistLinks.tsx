import { Fragment, useEffect } from "react";
import type { TrackItem } from "../services/audioPlayer";
import { isTrackExplicit, queueExplicitResolve, useExplicitTrackCache } from "../services/explicitTracks";
import { ExplicitBadge } from "./ExplicitBadge";

export function TrackArtistLinks({ track, onOpenArtist, currentArtist }: {
  track: Partial<TrackItem> & Pick<TrackItem, "artist">;
  onOpenArtist?: (artist: string, source?: string, track?: TrackItem) => void;
  currentArtist?: string;
}) {
  const explicitCache = useExplicitTrackCache();
  const isExplicit = isTrackExplicit(track, explicitCache);

  useEffect(() => {
    if (track.explicit === undefined && track.title) {
      queueExplicitResolve(track);
    }
  }, [track.id, track.title, track.artist, track.explicit]);

  const names = track.artists?.length ? track.artists : track.artist.split(/,\s+|\s+(?:feat\.?|ft\.?)\s+/i);
  const artists = [...new Set(names.map(name => name.trim()).filter(Boolean))];
  const currentArtistKey = currentArtist?.toLocaleLowerCase();
  return <>{artists.map((name, index) => <Fragment key={name}>
    {index > 0 && ", "}
    {name.toLocaleLowerCase() === currentArtistKey ? name :
      <button type="button" className="track-artist-link" onClick={event => {
        event.stopPropagation();
        onOpenArtist?.(name, track.source, track.title ? { ...track, title: track.title } : undefined);
      }}>{name}</button>}
  </Fragment>)}{isExplicit && <ExplicitBadge className="soundy-explicit-badge--inline" />}</>;
}

import { memo, useCallback, useLayoutEffect, useState } from "react";
import { CoverImage } from "./CoverImage";

export const MobilePlayerArtwork = memo(function MobilePlayerArtwork({ cover, title }: { cover: string; title: string }) {
  const [layers, setLayers] = useState({ visible: cover, covers: [cover] });

  useLayoutEffect(() => {
    setLayers(current => current.visible === cover
      ? current.covers.length === 1 ? current : { visible: cover, covers: [cover] }
      : { ...current, covers: [current.visible, cover] });
  }, [cover]);

  const reveal = useCallback((src: string) => {
    setLayers(current => src === cover && src !== current.visible && current.covers.includes(src)
      ? { ...current, visible: src } : current);
  }, [cover]);

  return <div className="fs-mobile-artwork" role="img" aria-label={title}>
    {layers.covers.map(src => <MobileCover key={src} src={src} visible={layers.visible === src} onReady={reveal} />)}
  </div>;
});

const MobileCover = memo(function MobileCover({ src, visible, onReady }: {
  src: string;
  visible: boolean;
  onReady: (src: string) => void;
}) {
  const ready = useCallback(() => onReady(src), [src, onReady]);
  return <div className="fs-mobile-artwork-layer" data-visible={visible || undefined} aria-hidden="true">
    <CoverImage src={src} className="fs-artwork-img" loading="eager" onArtworkSettled={ready} />
  </div>;
});

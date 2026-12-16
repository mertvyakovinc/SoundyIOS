import { Dropdown, type DropdownOption } from "./Dropdown";

type PlaylistMenuProps = {
  track: { source: string; id?: string; audioUrl?: string; title: string; artist: string };
  options: DropdownOption[];
  onSelect: (value: string) => void;
  buttonClassName: string;
  iconSize: number;
};

export function PlaylistMenu({ track, options, onSelect, buttonClassName, iconSize }: PlaylistMenuProps) {
  return (
    <Dropdown
      key={JSON.stringify([track.source, track.id, track.audioUrl, track.title, track.artist])}
      label="Добавить в плейлист"
      triggerClassName={buttonClassName}
      menuClassName="soundy-playlist-picker"
      options={options}
      onChange={onSelect}
      triggerContent={
        <svg width={iconSize} height={iconSize} viewBox="0 0 24 24" fill="none" stroke="currentColor"
          strokeWidth="2.5" strokeLinecap="round" aria-hidden="true">
          <path d="M12 5v14M5 12h14" />
        </svg>
      }
    />
  );
}

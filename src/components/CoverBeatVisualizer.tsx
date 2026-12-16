interface CoverBeatVisualizerProps {
  active: boolean;
  className: string;
}

export function CoverBeatVisualizer({ active, className }: CoverBeatVisualizerProps) {
  return (
    <div
      className={`${className}${active ? " is-active" : ""}`}
      aria-hidden="true"
    >
      <span className="r-bar" />
      <span className="r-bar" />
      <span className="r-bar" />
    </div>
  );
}

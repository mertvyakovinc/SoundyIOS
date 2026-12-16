export function ExplicitBadge({ className = "" }: { className?: string }) {
  return (
    <span
      className={className ? `soundy-explicit-badge ${className}` : "soundy-explicit-badge"}
      title="Ненормативная лексика (Explicit)"
      aria-label="Explicit"
    >
      E
    </span>
  );
}

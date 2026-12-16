import "./LoadingIndicator.css";

export function LoadingIndicator({ className, size }: { className: string; size: number }) {
  return (
    <div className={`soundy-loading-indicator ${className}`} aria-hidden="true">
      <svg className="soundy-loading-shape" width={size} height={size} viewBox="0 0 36 36">
        <path />
      </svg>
    </div>
  );
}

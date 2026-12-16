import { useState } from "react";

export function formatTimelineTime(seconds: number) {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const minutes = Math.floor(seconds / 60);
  const remainder = Math.floor(seconds % 60);
  return `${minutes}:${String(remainder).padStart(2, "0")}`;
}

export function RollingTimelineTime({ seconds, duration, animated, className }: {
  seconds: number;
  duration: number;
  animated: boolean;
  className?: string;
}) {
  const second = Number.isFinite(seconds) ? Math.max(0, Math.floor(seconds)) : 0;
  const [values, setValues] = useState({ current: second, previous: second });
  if (values.current !== second) {
    setValues({ current: second, previous: values.current });
  }

  const time = formatTimelineTime(second);
  const previousTime = formatTimelineTime(values.previous).padStart(time.length);
  return (
    <span
      className={className ? `rolling-timeline-time ${className}` : "rolling-timeline-time"}
      role="timer"
      aria-label={time}
      style={{ minInlineSize: `${formatTimelineTime(duration).length}ch` }}
      data-roll={animated && second !== values.previous ? (second > values.previous ? "up" : "down") : undefined}
    >
      <span className="fs-time-digits" aria-hidden="true">
        {Array.from(time, (digit, index) => {
          const previousDigit = previousTime[previousTime.length - time.length + index];
          const changed = animated && digit !== ":" && digit !== previousDigit;
          return (
            <span className="fs-time-slot" key={time.length - index}>
              {changed && <span className="fs-time-out" key={`out-${second}`}>{previousDigit}</span>}
              <span className={changed ? "fs-time-in" : undefined} key={digit}>{digit}</span>
            </span>
          );
        })}
      </span>
    </span>
  );
}

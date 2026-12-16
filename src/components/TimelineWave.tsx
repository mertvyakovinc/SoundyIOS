import { useEffect, useRef } from "react";

const WAVELENGTH = 36;
const CENTER_Y = 9;
const END_TAPER = 28;

interface TimelineWaveProps {
  moving: boolean;
  height: number;
  period: number;
}

export function TimelineWave({ moving, height, period }: TimelineWaveProps) {
  const svgRef = useRef<SVGSVGElement>(null);
  const pathRef = useRef<SVGPathElement>(null);
  const phaseRef = useRef(0);

  useEffect(() => {
    const svg = svgRef.current;
    const path = pathRef.current;
    if (!svg || !path) return;

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const amplitude = (height - 3.5) / 2;
    let width = svg.getBoundingClientRect().width;
    let frame = 0;
    let previousTime: number | undefined;

    function draw() {
      if (!path) return;
      if (width <= 0) {
        path.removeAttribute("d");
        return;
      }

      const points: string[] = [];
      for (let x = 0; x < width; x += 2) {
        const remaining = Math.min(1, (width - x) / END_TAPER);
        const envelope = remaining * remaining * (3 - 2 * remaining);
        const y = CENTER_Y + amplitude * envelope * Math.sin(x / WAVELENGTH * 2 * Math.PI - phaseRef.current);
        points.push(`${x === 0 ? "M" : "L"}${x} ${y.toFixed(2)}`);
      }
      path.setAttribute("d", `${points.join(" ")} L${width} ${CENTER_Y}`);
    }

    function animate(time: number) {
      if (previousTime !== undefined) {
        phaseRef.current = (phaseRef.current + Math.min(time - previousTime, 50) / period * 2 * Math.PI) % (2 * Math.PI);
      }
      previousTime = time;
      draw();
      frame = requestAnimationFrame(animate);
    }

    function syncMotion() {
      cancelAnimationFrame(frame);
      previousTime = undefined;
      if (moving && !reducedMotion.matches) frame = requestAnimationFrame(animate);
    }

    const observer = new ResizeObserver(([entry]) => {
      width = entry.contentRect.width;
      draw();
    });
    observer.observe(svg);
    reducedMotion.addEventListener("change", syncMotion);
    draw();
    syncMotion();
    return () => {
      observer.disconnect();
      reducedMotion.removeEventListener("change", syncMotion);
      cancelAnimationFrame(frame);
    };
  }, [moving, height, period]);

  return (
    <svg ref={svgRef} className="fs-timeline-wave" aria-hidden="true">
      <path ref={pathRef} fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

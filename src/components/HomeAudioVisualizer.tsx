import { useEffect, useRef } from "react";
import { audioPlayer } from "../services/audioPlayer";

export function HomeAudioVisualizer({ enabled, playing }: { enabled: boolean; playing: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context) return;

    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    let width = 0;
    let height = 0;
    let ink = "";
    let frame = 0;
    let visible = false;
    let lastDraw = 0;
    const bands = [0, 0, 0];

    function draw(levels = [0, 0, 0]) {
      if (!context || !width || !height) return;
      context.clearRect(0, 0, width, height);
      context.fillStyle = ink;
      const spacing = Math.max(5, width / 64);
      const clouds = [
        [0.24, 0.62, 0.32, 0.51, levels[0]],
        [0.52, 0.38, 0.28, 0.54, levels[1]],
        [0.78, 0.68, 0.26, 0.44, levels[2]],
      ];
      const paths = Array.from({ length: 5 }, () => new Path2D());
      for (let y = spacing / 2; y < height; y += spacing) {
        for (let x = spacing / 2; x < width; x += spacing) {
          let brightness = 0;
          for (const [cx, cy, rx, ry, level] of clouds) {
            const distance = Math.hypot((x / width - cx) / rx, (y / height - cy + level * 0.12) / (ry * (1 + level * 0.48)));
            brightness = Math.max(brightness, (1 - distance) * (0.50 + level * 1.05));
          }
          if (brightness < 0.07) continue;
          const index = Math.min(paths.length - 1, Math.floor(brightness * paths.length));
          const radius = spacing * (0.16 + index * 0.06);
          paths[index].moveTo(x + radius, y);
          paths[index].arc(x, y, radius, 0, 2 * Math.PI);
        }
      }
      paths.forEach((path, index) => {
        context.globalAlpha = 0.16 + index * 0.18;
        context.fill(path);
      });
      context.globalAlpha = 1;
    }

    function tick(time: number) {
      frame = requestAnimationFrame(tick);
      if (time - lastDraw < 32) return;
      lastDraw = time;
      const signal = audioPlayer.readAudioLevels();
      const values = signal ? [signal.bass, signal.mids, signal.treble] : [0, 0, 0];
      values.forEach((value, index) => {
        const target = Math.max(0, (value - 0.045) / 0.955);
        bands[index] += (target - bands[index]) * (target > bands[index] ? 0.72 : 0.24);
      });
      draw(bands);
    }

    function sync() {
      cancelAnimationFrame(frame);
      frame = 0;
      if (enabled && playing && visible && !document.hidden && !motion.matches) {
        frame = requestAnimationFrame(tick);
      } else {
        bands.fill(0);
        draw();
      }
    }

    const resize = new ResizeObserver(() => {
      width = canvas.clientWidth;
      height = canvas.clientHeight;
      const scale = Math.min(devicePixelRatio, 2);
      canvas.width = Math.round(width * scale);
      canvas.height = Math.round(height * scale);
      context.setTransform(scale, 0, 0, scale, 0, 0);
      ink = getComputedStyle(canvas).color;
      draw(bands);
    });
    const visibility = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      sync();
    });
    const release = enabled ? audioPlayer.requestVisualization() : undefined;
    resize.observe(canvas);
    visibility.observe(canvas);
    const theme = new MutationObserver(() => {
      ink = getComputedStyle(canvas).color;
      draw(bands);
    });
    const app = canvas.closest(".soundy-window");
    if (app) theme.observe(app, { attributes: true });
    motion.addEventListener("change", sync);
    document.addEventListener("visibilitychange", sync);
    return () => {
      release?.();
      cancelAnimationFrame(frame);
      resize.disconnect();
      visibility.disconnect();
      theme.disconnect();
      motion.removeEventListener("change", sync);
      document.removeEventListener("visibilitychange", sync);
    };
  }, [enabled, playing]);

  return <canvas ref={ref} className="mobile-wave-visualizer" aria-hidden="true" />;
}

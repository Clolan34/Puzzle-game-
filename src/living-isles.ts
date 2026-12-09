import "./living-isles.css";
import { qualityFor } from "./motion";
type SceneOptions = {
  world: number;
  page: string;
  prefs: { quality?: string; reduced?: boolean };
};
type Layer = { canvas: HTMLCanvasElement; g: CanvasRenderingContext2D };
type Point = { x: number; y: number; s: number; t: number };
const mounts = new WeakMap<HTMLElement, () => void>();
const supported = new Set([
  "splash",
  "home",
  "atlas",
  "levels",
  "pre",
  "game",
  "win",
  "restore",
  "story",
  "allies",
]);
const planets = [
  "lagoon",
  "embers",
  "lagoon",
  "aurora",
  "dust",
  "snow",
  "leaves",
  "mist",
  "storm",
  "aurora",
  "embers",
  "lagoon",
  "leaves",
  "aurora",
  "dust",
  "storm",
  "mist",
  "aurora",
  "embers",
  "aurora",
] as const;
const tau = 2 * Math.PI;
const seed = (i: number) => {
  const f = Math.sin(i * 119.163 + 16.22) * 43825.279;
  return f - Math.floor(f);
};
const make = (name: string): Layer | null => {
  const canvas = document.createElement("canvas");
  canvas.dataset.layer = name;
  const g = canvas.getContext("2d", { alpha: true });
  return g ? { canvas, g } : null;
};
export function stopLivingIsles(root: HTMLElement) {
  mounts.get(root)?.();
}
export function mountLivingIsles(root: HTMLElement, opt: SceneOptions) {
  stopLivingIsles(root);
  if (!supported.has(opt.page)) return;
  const water = make("water"),
    sky = make("sky"),
    light = make("light");
  if (!water || !sky || !light) return;
  const host = document.createElement("div");
  host.className = "living-isles";
  host.dataset.climate = planets[opt.world] ?? "lagoon";
  host.dataset.page = opt.page;
  host.setAttribute("aria-hidden", "true");
  host.append(light.canvas, water.canvas, sky.canvas);
  root.prepend(host);
  const layers = [water, sky, light];
  let w = 0,
    h = 0,
    raf = 0,
    live = true,
    repaint = true,
    last = 0,
    frame = 0,
    penalty = 0;
  const start = performance.now();
  const media = matchMedia("(prefers-reduced-motion: reduce)");
  const quality = () => qualityFor(opt.prefs);
  // All scenery is generated locally. Timing changes visuals only, never the puzzle clock.
  const sparks: Point[] = Array.from({ length: 52 }, (_, i) => ({
    x: seed(i + 2),
    y: seed(i + 96),
    s: seed(i + 180),
    t: seed(i + 272) * tau,
  }));
  const resize = () => {
    const box = host.getBoundingClientRect();
    const scale = Math.min(
      window.devicePixelRatio || 1,
      1.4,
      620 / Math.max(1, box.width),
    );
    w = Math.max(1, Math.round(box.width * scale));
    h = Math.max(1, Math.round(box.height * scale));
    for (const p of layers) {
      p.canvas.width = w;
      p.canvas.height = h;
    }
    repaint = true;
    wake();
  };
  const ripple = (
    g: CanvasRenderingContext2D,
    x: number,
    y: number,
    rx: number,
    t: number,
    alpha: number,
  ) => {
    g.strokeStyle = "rgba(158,248,248," + alpha + ")";
    g.lineWidth = Math.max(0.6, h * 0.0014);
    g.beginPath();
    for (let k = 0; k <= 12; k++) {
      const u = k / 12;
      const px = x + (u - 0.5) * rx,
        py =
          y +
          Math.sin(t + u * 4.8) * h * 0.0025 +
          Math.sin(u * tau) * h * 0.004;
      if (k === 0) g.moveTo(px, py);
      else g.lineTo(px, py);
    }
    g.stroke();
  };
  function drawWater(t: number, q: string) {
    const g = water!.g;
    g.clearRect(0, 0, w, h);
    const density =
      q === "ultra" ? 28 : q === "high" ? 22 : q === "medium" ? 16 : 8;
    const climate = host.dataset.climate;
    if (["lagoon", "mist", "storm", "snow"].includes(climate ?? "")) {
      const tint = climate === "snow" ? "#d7f8ff" : "#aef7ee";
      if (
        opt.page === "home" ||
        opt.page === "splash" ||
        climate === "lagoon"
      ) {
        const falls =
          opt.page === "home" || opt.page === "splash"
            ? [
                [0.565, 0.255, 0.15, 0.117],
                [0.485, 0.472, 0.23, 0.13],
                [0.135, 0.555, 0.14, 0.14],
              ]
            : [[0.57, 0.25, 0.12, 0.12]];
        for (const [x, y, width, len] of falls) {
          const gradient = g.createLinearGradient(0, y * h, 0, (y + len) * h);
          gradient.addColorStop(0, "#72dbff00");
          gradient.addColorStop(0.39, "#aaf6ff69");
          gradient.addColorStop(0.87, "#aafcff3f");
          gradient.addColorStop(1, "#b0fcff00");
          g.fillStyle = gradient;
          g.beginPath();
          g.ellipse(
            x * w,
            (y + 0.56 * len) * h,
            width * w * 0.55,
            len * h * 0.56,
            0,
            0,
            tau,
          );
          g.fill();
          for (let i = 0; i < density; i++) {
            const z = (seed(i + 33) + t * (0.32 + seed(i + 3) * 0.63)) % 1,
              p = Math.sin(z * Math.PI);
            const px =
                (x +
                  (seed(i + 23) - 0.5) * width +
                  Math.sin(z * 4 + i) * width * 0.068) *
                w,
              py = (y + z * len) * h;
            g.strokeStyle = "rgba(223,254,255," + (0.12 + p * 0.4) + ")";
            g.lineWidth = 1 + seed(i + 77) * 2.5;
            g.beginPath();
            g.moveTo(px, py);
            g.lineTo(
              px + (seed(i + 7) - 0.5) * 4,
              py + ((4 + p * 13) * h) / 720,
            );
            g.stroke();
          }
          for (let i = 0; i < 4; i++) {
            const a = (t * 1.2 + i * 0.25) % 1;
            ripple(
              g,
              x * w + (seed(i + 5) - 0.5) * w * 0.15,
              (y + len + 0.018 * a) * h,
              w * (0.032 + 0.12 * a),
              t * 4,
              0.31 * (1 - a),
            );
          }
        }
      }
      for (let i = 0; i < density + 4; i++) {
        const y = 0.625 + (i / (density + 4)) * 0.37;
        const sway = (seed(i + 571) + t * (0.035 + 0.035 * y)) % 1;
        const strength = 0.45 + 0.55 * Math.sin(t * 2 + i * 0.67) ** 2;
        ripple(
          g,
          sway * w,
          y * h + Math.sin(t * 1.6 + i * 2) * h * 0.011,
          w * (0.045 + seed(i + 99) * 0.26) * y,
          t * 3 + i,
          0.19 * strength * y,
        );
        g.fillStyle = tint;
        g.globalAlpha = 0.11 * strength;
        g.fillRect(sway * w, y * h, w * 0.025, h * 0.0018);
        g.globalAlpha = 1;
      }
    }
  }
  function cloud(
    g: CanvasRenderingContext2D,
    x: number,
    y: number,
    s: number,
    a: number,
  ) {
    const fill = g.createRadialGradient(x, y, 0, x, y, s * 1.6);
    fill.addColorStop(0, "rgba(239,250,255," + a + ")");
    fill.addColorStop(1, "rgba(226,248,255,0)");
    g.fillStyle = fill;
    for (let i = 0; i < 5; i++) {
      g.beginPath();
      g.ellipse(
        x + (i - 2) * s * 0.44,
        y + Math.sin(i * 1.9) * s * 0.23,
        s * (0.58 + (i % 3) * 0.17),
        s * 0.35,
        0,
        0,
        tau,
      );
      g.fill();
    }
  }
  function drawSky(t: number, q: string) {
    const g = sky!.g;
    g.clearRect(0, 0, w, h);
    const density =
      q === "ultra" ? 52 : q === "high" ? 40 : q === "medium" ? 28 : 12;
    const climate = host.dataset.climate;
    cloud(g, (((t * 0.011 + 0.2) % 1.42) - 0.2) * w, 0.096 * h, w * 0.17, 0.37);
    cloud(g, (((t * 0.023 + 0.62) % 1.42) - 0.2) * w, 0.21 * h, w * 0.2, 0.31);
    if (["snow", "mist", "storm"].includes(climate ?? ""))
      cloud(
        g,
        (((t * 0.014 + 0.9) % 1.55) - 0.22) * w,
        0.53 * h,
        w * 0.34,
        0.39,
      );
    if (q !== "battery")
      for (let i = 0; i < 3; i++) {
        const x =
            (((t * (0.059 + i * 0.003) + 0.2 + i * 0.095) % 1.28) - 0.14) * w,
          y = (0.13 + i * 0.036 + 0.013 * Math.sin(t * 2 + i)) * h;
        const span = w * (i === 0 ? 0.029 : 0.016),
          wing = Math.sin(t * 9 + i) * span * 0.59;
        g.strokeStyle = i === 0 ? "#252052c6" : "#eeeef3ca";
        g.lineWidth = Math.max(1.1, span * 0.1);
        g.beginPath();
        g.moveTo(x - span, y - wing);
        g.quadraticCurveTo(x - span * 0.48, y - wing - span * 0.32, x, y);
        g.quadraticCurveTo(
          x + span * 0.48,
          y - wing - span * 0.33,
          x + span,
          y - wing,
        );
        if (i === 0) {
          g.moveTo(x, y);
          g.quadraticCurveTo(
            x - span * 0.11,
            y + span * 0.7,
            x - span * 0.8,
            y + span * 0.67,
          );
        }
        g.stroke();
      }
    for (let i = 0; i < density; i++) {
      const s = sparks[i],
        x = ((s.x + Math.sin(s.t + t * 0.6) * 0.031 + 1) % 1) * w;
      const mode = climate === "snow" || climate === "storm" ? "down" : "up";
      const y =
        ((s.y +
          (mode === "down" ? t * 0.082 : -t * 0.051) * (s.s + 0.4) +
          100) %
          1) *
        h;
      if (mode === "down" && climate === "storm") {
        g.strokeStyle = "rgba(185,231,255,.35)";
        g.lineWidth = 0.9;
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x - 8, y + 14 + s.s * 11);
        g.stroke();
        continue;
      }
      const glow = 0.24 + 0.56 * Math.sin(t * 2.5 + s.t) ** 2,
        size = 1 + s.s * 2.7;
      g.fillStyle =
        climate === "embers"
          ? "rgba(255,160,84," + glow + ")"
          : mode === "down"
            ? "rgba(228,248,255," + glow + ")"
            : "rgba(255,227,142," + glow + ")";
      g.beginPath();
      g.arc(x, y, size, 0, tau);
      g.fill();
      if (i % 7 === 0 && q !== "battery") {
        g.strokeStyle = g.fillStyle;
        g.lineWidth = 1;
        g.beginPath();
        g.moveTo(x - size * 2, y);
        g.lineTo(x + size * 2, y);
        g.moveTo(x, y - size * 2);
        g.lineTo(x, y + size * 2);
        g.stroke();
      }
    }
  }
  function drawLight(t: number, q: string) {
    const g = light!.g;
    g.clearRect(0, 0, w, h);
    const climate = host.dataset.climate;
    const p = (Math.sin(t * 0.079 - 1.4) + 1) * 0.5;
    const wash = g.createLinearGradient(0, 0, w * 0.2, h);
    wash.addColorStop(0, "rgba(28,14,92," + (0.025 + 0.15 * p) + ")");
    wash.addColorStop(1, "rgba(18,39,71," + (0.02 + 0.09 * p) + ")");
    g.fillStyle = wash;
    g.fillRect(0, 0, w, h);
    const x = (0.74 + 0.11 * Math.sin(t * 0.22)) * w;
    const sun = g.createRadialGradient(x, 0.18 * h, 0, x, 0.18 * h, w * 0.77);
    sun.addColorStop(
      0,
      climate === "aurora"
        ? "#77ffc976"
        : climate === "embers"
          ? "#ff984466"
          : "#ffe7a253",
    );
    sun.addColorStop(1, "#ffe7a200");
    g.fillStyle = sun;
    g.globalAlpha = 0.42 + p * 0.34;
    g.fillRect(0, 0, w, h);
    g.globalAlpha = 1;
    if (q === "ultra" || q === "high") {
      g.fillStyle = "rgba(18,26,76,.075)";
      const shift = Math.sin(t * 0.7) * w * 0.1;
      g.beginPath();
      g.ellipse(w * 0.22 + shift, h * 0.72, w * 0.4, h * 0.12, -0.32, 0, tau);
      g.fill();
    }
  }
  function wake() {
    if (!live || raf || document.hidden) return;
    raf = requestAnimationFrame(draw);
  }
  function draw(now: number) {
    raf = 0;
    if (!live || document.hidden) return;
    const kind = quality(),
      still = kind === "reduced";
    host.dataset.running = still ? "false" : "true";
    host.dataset.quality = kind;
    if (still && !repaint) return;
    const target =
      kind === "battery"
        ? 92
        : kind === "low"
          ? 65
          : kind === "medium"
            ? 42
            : 34;
    if (repaint || now - last >= target + penalty) {
      const elapsed = (now - start) / 1000,
        t = still ? 0 : elapsed;
      const begin = performance.now();
      drawLight(t, kind);
      drawWater(t, kind);
      drawSky(t, kind);
      const cost = performance.now() - begin;
      penalty =
        cost > 13 ? Math.min(35, penalty + 3) : Math.max(0, penalty - 1);
      last = now;
      repaint = false;
      host.dataset.frames = String(++frame);
    }
    if (!still) wake();
  }
  const observe = new ResizeObserver(resize);
  observe.observe(host);
  const show = () => {
    if (document.hidden) {
      cancelAnimationFrame(raf);
      raf = 0;
      host.dataset.running = "false";
    } else {
      repaint = true;
      wake();
    }
  };
  const changed = () => {
    repaint = true;
    wake();
  };
  media.addEventListener("change", changed);
  document.addEventListener("visibilitychange", show);
  resize();
  mounts.set(root, () => {
    live = false;
    cancelAnimationFrame(raf);
    observe.disconnect();
    document.removeEventListener("visibilitychange", show);
    media.removeEventListener("change", changed);
    host.remove();
    mounts.delete(root);
  });
}

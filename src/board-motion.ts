import type { ElementName, Step } from "./engine";

export const gemMotion = [
  { tint: 0xff64a3, angle: -9, seed: 0.4 },
  { tint: 0x55dbff, angle: 7, seed: 1.1 },
  { tint: 0xffdf72, angle: -5, seed: 2.2 },
  { tint: 0x91fa76, angle: 8, seed: 3.1 },
  { tint: 0xc592ff, angle: -7, seed: 4.4 },
  { tint: 0xffaa55, angle: 5, seed: 5.2 },
] as const;

export const elementMotion = {
  Fire: { tint: 0xff6737, accent: 0xffd387, shape: "flame" },
  Water: { tint: 0x4cdafa, accent: 0xb0f7ff, shape: "wave" },
  Lightning: { tint: 0xf5df62, accent: 0xffffff, shape: "bolt" },
  Earth: { tint: 0xcb9960, accent: 0xe4d29b, shape: "stone" },
  Ice: { tint: 0x9deeff, accent: 0xe6fbff, shape: "snow" },
  Shadow: { tint: 0x9b5df6, accent: 0xf69cff, shape: "portal" },
  Celestial: { tint: 0xffce58, accent: 0xffffff, shape: "star" },
} as const;

export type VisualElement = ElementName | "Celestial";
export type Pattern = "triple" | "stripe" | "prism" | "tee" | "ell" | "special";

export function matchPattern(cells: number[], width: number): Pattern {
  const positions = new Set(cells);
  let best = 1;
  let bend: Pattern | null = null;
  for (const i of cells) {
    const y = Math.floor(i / width);
    const steps = (dx: number, dy: number) => {
      let n = 0;
      for (
        let j = i + dx + width * dy;
        positions.has(j) && (dy !== 0 || Math.floor(j / width) === y);
        j += dx + width * dy
      )
        n++;
      return n;
    };
    const left = steps(-1, 0),
      right = steps(1, 0),
      up = steps(0, -1),
      down = steps(0, 1);
    const horizontal = 1 + left + right,
      vertical = 1 + up + down;
    best = Math.max(best, horizontal, vertical);
    if (horizontal >= 3 && vertical >= 3) {
      const next = (left && right) || (up && down) ? "tee" : "ell";
      if (bend !== "tee") bend = next;
    }
  }
  if (best >= 5) return "prism";
  if (bend) return bend;
  return best >= 4 ? "stripe" : "triple";
}

export function comboName(cascade: number, legendary = false) {
  if (cascade >= 7) return "Divine Combo!";
  if (cascade >= 5) return "Unstoppable!";
  if (legendary) return "Guardian Power!";
  if (cascade >= 4) return "Legendary!";
  if (cascade >= 3) return "Fantastic!";
  if (cascade >= 2) return "Amazing!";
  return "";
}

export function boardBudget(quality: string, reduced: boolean) {
  if (reduced || quality.toLowerCase() === "reduced")
    return { particles: 0, emitters: 0, accents: 0, scale: 0, fps: 30 };
  switch (quality.toLowerCase()) {
    case "low":
    case "battery":
    case "battery saver":
      return { particles: 18, emitters: 3, accents: 2, scale: 0.7, fps: 30 };
    case "high":
      return { particles: 60, emitters: 9, accents: 8, scale: 1, fps: 60 };
    case "ultra":
      return { particles: 80, emitters: 10, accents: 12, scale: 1.04, fps: 60 };
    default:
      return { particles: 36, emitters: 6, accents: 5, scale: 0.86, fps: 60 };
  }
}

export function motionFor(
  phase: Step["phase"],
  cascade: number,
  quality: string,
  reduced: boolean,
) {
  const { scale } = boardBudget(quality, reduced);
  const pace = cascade >= 5 ? 0.63 : cascade >= 3 ? 0.79 : 1;
  return Math.round(
    scale * pace * { swap: 140, clear: 124, fall: 165, shuffle: 142 }[phase],
  );
}

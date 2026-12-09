import "./motion.css";
export const graphics = ["ultra", "high", "medium", "low", "battery"] as const;
export type Graphics = (typeof graphics)[number];
type Prefs = { quality?: string; reduced?: boolean; screenShake?: boolean };
export function selectedQuality(p: Prefs): Graphics {
  if (graphics.includes(p.quality as Graphics)) return p.quality as Graphics;
  if (
    typeof navigator !== "undefined" &&
    ((navigator.hardwareConcurrency || 8) <= 2 ||
      ((navigator as Navigator & { deviceMemory?: number }).deviceMemory ??
        8) <= 2)
  )
    return "low";
  return "medium";
}
export function qualityFor(p: Prefs): Graphics | "reduced" {
  return p.reduced ||
    (typeof matchMedia !== "undefined" &&
      matchMedia("(prefers-reduced-motion: reduce)").matches)
    ? "reduced"
    : selectedQuality(p);
}
let entrance: Animation | undefined;
const route: Record<string, string> = {
  splash: "crest",
  home: "arrival",
  atlas: "cloud",
  levels: "portal",
  pre: "crystal",
  game: "crystal",
  win: "gold",
  fail: "dusk",
  relicvault: "drawer",
  shop: "vault",
  story: "story",
  restore: "arrival",
  allies: "drawer",
  crew: "drawer",
};
export function transition(
  root: HTMLElement,
  page: string,
  previous: string,
  p: Prefs,
) {
  entrance?.cancel();
  entrance = undefined;
  const quality = qualityFor(p);
  root.dataset.motionQuality = quality;
  root.dataset.motionRoute = route[page] ?? "arrival";
  const target = root.querySelector<HTMLElement>(".stage");
  if (!target || quality === "reduced" || page === previous || !target.animate)
    return;
  const type = route[page] ?? "arrival";
  const low = quality === "battery" || quality === "low";
  const transforms: Record<string, string> = {
    crest: "scale(.95)",
    arrival: "translateY(8px)",
    cloud: "scale(1.018) translateY(10px)",
    portal: "scale(.965)",
    crystal: "translateY(5px)",
    gold: "scale(.98)",
    dusk: "translateY(4px)",
    drawer: "translateY(13px)",
    vault: "translateY(10px) scale(.99)",
    story: "translateX(6px)",
  };
  entrance = target.animate(
    [
      {
        opacity: low ? 0.86 : 0.58,
        transform: low ? "none" : transforms[type],
      },
      { opacity: 1, transform: "none" },
    ],
    {
      duration: low ? 145 : page === "game" ? 235 : 340,
      easing: "cubic-bezier(.2,.75,.2,1)",
    },
  );
}
let messageAnimation: Animation | undefined;
export function announce(host: HTMLElement, title: string, p: Prefs) {
  messageAnimation?.cancel();
  host.textContent = title;
  const quiet = qualityFor(p) === "reduced";
  messageAnimation = host.animate?.(
    [
      { opacity: 0, transform: "translateY(4px) scale(.93)" },
      { opacity: 1, transform: "none", offset: 0.21 },
      { opacity: 1, offset: 0.68 },
      { opacity: 0, transform: quiet ? "none" : "translateY(-8px)" },
    ].map((k) => (quiet ? { ...k, transform: "none" } : k)),
    { duration: quiet ? 860 : 710, fill: "forwards", easing: "ease-out" },
  );
}
export function guardianCue(
  root: HTMLElement,
  kind: "entrance" | "ward" | "strike" | "defeated",
  title: string,
  p: Prefs,
) {
  const wrapper = root.querySelector<HTMLElement>(".gamewrap");
  if (!wrapper || !document.contains(wrapper)) return;
  const tag = document.createElement("div");
  tag.className = "motion-guardian-cue";
  tag.dataset.cue = kind;
  // This is visual duplicate of an already readable phase/hazard indicator.
  tag.setAttribute("aria-hidden", "true");
  tag.textContent = title;
  wrapper.querySelector(".motion-guardian-cue")?.remove();
  wrapper.append(tag);
  const anim = tag.animate(
    [
      { opacity: 0 },
      { opacity: 1, offset: 0.22 },
      { opacity: 1, offset: 0.68 },
      { opacity: 0 },
    ],
    { duration: qualityFor(p) === "reduced" ? 650 : 1150 },
  );
  void anim.finished.then(
    () => tag.remove(),
    () => tag.remove(),
  );
}
export function feedback(
  p: Prefs & { vibration?: boolean; hapticStrength?: number },
  intensity: "light" | "power" | "victory",
) {
  if (!p.vibration || typeof navigator === "undefined" || document.hidden)
    return false;
  const strength = Math.max(0, Math.min(1, (p.hapticStrength ?? 100) / 100));
  if (!strength) return false;
  const source =
    intensity === "light"
      ? [13]
      : intensity === "power"
        ? [19, 26, 21]
        : [24, 32, 31];
  try {
    return (
      navigator.vibrate?.(
        source.map((d, i) =>
          i % 2 ? d : Math.max(1, Math.round(d * strength)),
        ),
      ) ?? false
    );
  } catch {
    return false;
  }
}
const walletRuns = new WeakMap<HTMLElement, number>();
export function animateAmount(
  node: HTMLElement,
  from: number,
  to: number,
  p: Prefs,
) {
  cancelAnimationFrame(walletRuns.get(node) ?? 0);
  if (from === to || qualityFor(p) === "reduced" || document.hidden) {
    node.textContent = String(to);
    return;
  }
  const start = performance.now();
  const animate = (now: number) => {
    if (!node.isConnected) return;
    const x = Math.min(1, (now - start) / 430);
    node.textContent = String(
      Math.round(from + (to - from) * (1 - (1 - x) ** 3)),
    );
    if (x < 1) walletRuns.set(node, requestAnimationFrame(animate));
    else walletRuns.delete(node);
  };
  walletRuns.set(node, requestAnimationFrame(animate));
}

import "./presentation-motion.css";
import { allies, type Save } from "./state";
import { abilityCooldownBonus } from "./progression";

type Quality = "low" | "medium" | "high" | "ultra" | "battery";
type Preferences = { reduced?: boolean; quality?: Quality | string };
type Rarity = "common" | "rare" | "epic" | "legendary" | "mythical";
type Outcome = { score?: number; portrait?: string };
type Reveal = {
  kind: "evolution" | "level-up" | "chest" | "restoration";
  title: string;
  detail?: string;
  icon?: string;
  rarity?: Rarity;
  target?: HTMLElement | null;
  major?: boolean;
  site?: number;
};

const rarityScore: Record<Rarity, number> = {
  common: 0,
  rare: 1,
  epic: 2,
  legendary: 3,
  mythical: 4,
};
const dialogs = new WeakMap<HTMLElement, () => void>();
const screens = new WeakMap<HTMLElement, () => void>();
const reduced = (prefs: Preferences) =>
  !!prefs.reduced || matchMedia("(prefers-reduced-motion: reduce)").matches;
const economy = (prefs: Preferences) =>
  prefs.quality === "battery" || prefs.quality === "low";
const node = <K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className: string,
  value?: string,
) => {
  const e = document.createElement(tag);
  e.className = className;
  if (value !== undefined) e.textContent = value;
  return e;
};

export function companionCooldown(save: Save, index: number) {
  const base = allies[index]?.cool;
  if (base === undefined) return 0;
  return Math.max(
    1,
    base - (save.up[index] ?? 1) + 1 - abilityCooldownBonus(save, index),
  );
}

function sparks(
  host: HTMLElement,
  count: number,
  shape: "ray" | "confetti" | "vine",
) {
  const effect = node("span", "ri-motion-sparks ri-sparks-" + shape);
  effect.setAttribute("aria-hidden", "true");
  const parts = document.createDocumentFragment();
  for (let i = 0; i < count; i++) {
    const item = node("i", "ri-motion-particle");
    item.style.setProperty("--a", i * 137.508 + "deg");
    item.style.setProperty(
      "--x",
      Math.sin(i * 2.4) * (38 + (i % 8) * 17) + "px",
    );
    item.style.setProperty(
      "--y",
      Math.cos(i * 2.4) * (30 + (i % 7) * 15) + "px",
    );
    item.style.setProperty("--d", (i % 7) * 31 + "ms");
    item.style.setProperty("--c", String(i % 4));
    parts.append(item);
  }
  effect.append(parts);
  host.append(effect);
  return effect;
}
function replay(element: HTMLElement, name: string, max = 720) {
  element.classList.remove(name);
  // Restart only a directly interacted item, not the whole screen.
  void element.offsetWidth;
  element.classList.add(name);
  window.setTimeout(() => element.classList.remove(name), max);
}

/** Hook after publishing a new screen's actual HTML. This never changes game state. */
export function mountPresentation(
  root: HTMLElement,
  page: string,
  prefs: Preferences,
  detail: Outcome = {},
) {
  dialogs.get(root)?.();
  screens.get(root)?.();
  root.dataset.presentationMotion = reduced(prefs)
    ? "static"
    : economy(prefs)
      ? "light"
      : "full";
  const clean: (() => void)[] = [];
  screens.set(root, () => {
    for (const f of clean) f();
    screens.delete(root);
  });
  if (page === "allies") {
    root
      .querySelectorAll<HTMLElement>("article .portrait")
      .forEach((portrait, i) => {
        portrait.classList.add("ri-companion-idle");
        portrait.style.setProperty("--start", `${i * -820}ms`);
        if (i === 1 || i === 3) portrait.classList.add("ri-companion-airborne");
        const react = () => {
          if (!reduced(prefs)) replay(portrait, "ri-companion-react");
        };
        portrait
          .closest("article")
          ?.addEventListener("pointerup", react, { passive: true });
        clean.push(() =>
          portrait.closest("article")?.removeEventListener("pointerup", react),
        );
      });
  }
  if (page !== "win" && page !== "fail") return;
  const panel = root.querySelector<HTMLElement>(".paper");
  if (!panel) return;
  const winning = page === "win";
  panel.classList.add(winning ? "ri-outcome-win" : "ri-outcome-fail");
  if (detail.portrait) {
    const figure = node("figure", "ri-outcome-companion");
    const art = node("img", "ri-outcome-companion-art");
    art.src = detail.portrait;
    art.alt = "";
    figure.append(
      art,
      node(
        "figcaption",
        "ri-outcome-quote",
        winning
          ? "Another step toward restoring the Isles."
          : "Take a breath. Your companion is still with you.",
      ),
    );
    panel.querySelector(".ribbon")?.after(figure);
  }
  if (!winning || reduced(prefs)) return;
  panel.querySelector(".bigstars")?.classList.add("ri-celebration-stars");
  if (!economy(prefs)) {
    const fx = sparks(panel, prefs.quality === "ultra" ? 22 : 15, "confetti");
    const timeout = window.setTimeout(() => fx.remove(), 1150);
    clean.push(() => {
      window.clearTimeout(timeout);
      fx.remove();
    });
  }
  const scoreboard = panel.querySelector("h2:not(.ribbon)");
  if (!economy(prefs) && scoreboard && Number.isFinite(detail.score)) {
    const total = detail.score!,
      started = performance.now();
    const original = scoreboard.textContent;
    const animated = node("span", "ri-motion-live-count");
    animated.setAttribute("aria-hidden", "true");
    const accessible = node("span", "ri-motion-sr", original ?? String(total));
    scoreboard.replaceChildren(animated, accessible);
    let timer = 0;
    function frame(now: number) {
      if (!scoreboard!.isConnected) return;
      const t = Math.min(1, (now - started) / 640);
      animated.textContent = Math.round(
        total * (1 - (1 - t) ** 3),
      ).toLocaleString();
      if (t < 1) timer = requestAnimationFrame(frame);
    }
    timer = requestAnimationFrame(frame);
    clean.push(() => cancelAnimationFrame(timer));
  }
}

function restorationEffect(
  target: HTMLElement,
  prefs: Preferences,
  site?: number,
) {
  target.querySelector(".ri-restoration-film")?.remove();
  if (reduced(prefs)) return;
  const film = node("span", "ri-restoration-film");
  if (site !== undefined) film.dataset.site = String(site);
  film.setAttribute("aria-hidden", "true");
  film.append(node("i", "ri-restoration-beam"));
  if (!economy(prefs)) sparks(film, 12, "vine");
  target.append(film);
  window.setTimeout(() => film.remove(), 960);
}

/** A visual-only reveal. Restore focus on dismissal; Skip shows the final state instantly. */
export function showPresentation(
  root: HTMLElement,
  prefs: Preferences,
  options: Reveal,
) {
  if (options.kind === "restoration" && options.target) {
    restorationEffect(options.target, prefs, options.site);
    if (!options.major) return;
  }
  const still = reduced(prefs),
    low = economy(prefs),
    rare = options.rarity ?? "common";
  dialogs.get(root)?.();
  const returning =
    document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null;
  const dialog = node("dialog", "ri-motion-dialog");
  dialog.dataset.kind = options.kind;
  dialog.dataset.rarity = rare;
  dialog.dataset.motion = still ? "static" : low ? "light" : "full";
  dialog.dataset.reveal = still ? "done" : "running";
  const shell = node("div", "ri-motion-reveal");
  const label = {
    evolution: "Companion evolution",
    "level-up": "Companion rank raised",
    chest: rare + " reward",
    restoration: "Island milestone",
  }[options.kind];
  const badge = node("p", "ri-motion-eyebrow", label);
  const stage = node("div", "ri-motion-stage");
  stage.setAttribute("aria-hidden", "true");
  const ring = node("span", "ri-motion-ring");
  stage.append(ring);
  if (options.kind === "chest") {
    const chest = node("div", "ri-reward-chest");
    const crest = node(
      "span",
      "ri-reward-crest",
      ["✧", "◆", "✦", "✹", "❖"][rarityScore[rare]],
    );
    chest.append(
      node("i", "ri-reward-vault"),
      node("i", "ri-reward-lid"),
      node("i", "ri-reward-lock"),
      crest,
    );
    if (rarityScore[rare] >= 2) stage.append(node("span", "ri-reward-aura"));
    stage.append(chest);
  } else if (options.icon) {
    const picture = node("img", "ri-motion-emblem");
    picture.alt = "";
    picture.src = options.icon;
    stage.append(picture);
  } else {
    stage.append(node("span", "ri-motion-emblem ri-motion-glyph", "✧"));
  }
  stage.append(node("span", "ri-motion-flare"));
  if (!still && !low)
    sparks(stage, Math.min(22, 9 + rarityScore[rare] * 3), "ray");
  const text = node("div", "ri-motion-reward");
  const title = node("h2", "ri-motion-title", options.title);
  text.append(title);
  if (options.detail)
    text.append(node("p", "ri-motion-detail", options.detail));
  dialog.setAttribute("aria-label", options.title);
  const controls = node("div", "ri-motion-controls");
  const skip = node(
    "button",
    "ri-motion-continue",
    still ? "Continue" : "Skip animation",
  );
  skip.type = "button";
  controls.append(skip);
  shell.append(badge, stage, text, controls);
  dialog.append(shell);
  document.body.append(dialog);
  let timer = 0;
  const duration = low
    ? 480
    : options.kind === "evolution"
      ? 1250
      : options.kind === "level-up"
        ? 780
        : 940 + rarityScore[rare] * 100;
  dialog.style.setProperty("--reveal-duration", duration + "ms");
  const done = () => {
    window.clearTimeout(timer);
    dialog.dataset.reveal = "done";
    skip.textContent = "Continue";
  };
  const close = () => {
    window.clearTimeout(timer);
    try {
      if (dialog.open) dialog.close();
    } catch {}
    dialog.remove();
    if (dialogs.get(root) === close) dialogs.delete(root);
    if (returning?.isConnected && returning !== document.body) {
      returning.focus({ preventScroll: true });
    } else {
      const destination = root.querySelector<HTMLElement>(
        ".bar h1, .gamebar h2, .paper h2",
      );
      if (destination) {
        destination.tabIndex = -1;
        destination.focus({ preventScroll: true });
      }
    }
  };
  dialogs.set(root, close);
  dialog.addEventListener("cancel", (e) => {
    e.preventDefault();
    close();
  });
  skip.addEventListener("click", () => {
    if (dialog.dataset.reveal === "running") done();
    else close();
  });
  try {
    dialog.showModal();
  } catch {
    dialog.open = true;
  }
  skip.focus({ preventScroll: true });
  if (!still) timer = window.setTimeout(done, duration);
}

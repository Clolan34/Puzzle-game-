type SceneOptions = {
  reduced?: boolean;
  world?: number;
  quality?: string;
  unlocked?: number;
  storyBeat?: number;
  companionSrc?: string;
  skipStory?: boolean;
};
type OnlineReveal = {
  kind: "tournament" | "friend" | "crew";
  score: number;
  reduced?: boolean;
  crewCleared?: boolean;
};

const landscapes = [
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
const scenicPages = new Set([
  "splash",
  "home",
  "atlas",
  "levels",
  "story",
  "restore",
  "game",
]);
const sessions = new WeakMap<HTMLElement, { stop: () => void }>();
const exploration = new WeakMap<
  HTMLElement,
  { atlasLevel: number; markerLevel: number; zoom: number }
>();

function part(tag: "span" | "div", classes: string) {
  const el = document.createElement(tag);
  el.className = classes;
  return el;
}
function decorative(el: HTMLElement) {
  el.setAttribute("aria-hidden", "true");
  return el;
}
function clamp(v: number, low: number, high: number) {
  return Math.max(low, Math.min(high, v));
}
function qualityOf(value?: string) {
  const q = (value ?? "high").toLowerCase().replace(/[^a-z]/g, "");
  return q === "ultra" || q === "medium" || q === "low"
    ? q
    : ["battery", "saver", "batterysaver"].includes(q)
      ? "battery"
      : "high";
}

function makeSky(page: string, world: number, q: string, companion?: string) {
  const sky = decorative(part("div", "ri-scene-env"));
  const climate =
    page === "home" || page === "splash" || page === "atlas"
      ? "lagoon"
      : (landscapes[world] ?? "lagoon");
  sky.dataset.climate = climate;
  sky.append(
    part("span", "ri-sky-light"),
    part("span", "ri-weather-cloud ri-cloud-near"),
  );
  if (q === "battery" || q === "low") return sky;
  sky.append(part("span", "ri-weather-cloud ri-cloud-far"));
  if (climate === "lagoon") sky.append(part("span", "ri-water-light"));
  if (climate === "storm") sky.append(part("span", "ri-rain"));
  if (climate === "aurora") sky.append(part("span", "ri-aurora"));
  if (climate === "lagoon" && page === "home") {
    sky.append(
      part("span", "ri-water-falls"),
      part("span", "ri-floating-islet"),
    );
  }
  const count = q === "ultra" ? 20 : q === "high" ? 12 : 6;
  const glints = part("div", "ri-sky-motes");
  for (let i = 0; i < count; i++) {
    const dot = part("span", "ri-sky-mote");
    dot.style.setProperty("--x", String((19 + 47 * i) % 91));
    dot.style.setProperty("--y", String(((35 + 31 * i) % 79) + 6));
    dot.style.setProperty("--delay", String(i * -0.69));
    dot.style.setProperty("--size", String(2 + ((i * 7) % 5)));
    glints.append(dot);
  }
  sky.append(glints);
  if ((page === "home" || page === "atlas") && q !== "medium") {
    const flock = part("div", "ri-sky-flock");
    for (let i = 0; i < 3; i++) {
      const bird = part("span", "ri-sky-bird");
      bird.style.setProperty("--n", String(i));
      flock.append(bird);
    }
    sky.append(flock);
  }
  if (companion && page === "home" && q !== "medium") {
    const frame = part("span", "ri-sky-companion");
    const image = document.createElement("img");
    image.src = companion;
    image.alt = "";
    image.decoding = "async";
    frame.append(image);
    sky.append(frame);
  }
  return sky;
}

function mountMap(
  atlas: HTMLElement,
  state: { zoom: number },
  signal: AbortSignal,
) {
  if (!atlas.parentElement) return;
  const content = part("div", "ri-map-content");
  content.append(...Array.from(atlas.children));
  atlas.classList.add("ri-atlas-surface");
  atlas.append(content);

  const controls = part("div", "ri-map-controls");
  const route = decorative(part("span", "ri-map-route"));
  route.textContent = "Voyage atlas";
  const boat = part("span", "ri-map-boat");
  route.prepend(boat);
  const buttons = part("div", "ri-map-zoom");
  buttons.setAttribute("role", "group");
  buttons.setAttribute("aria-label", "Map zoom");
  const button = (label: string, text: string) => {
    const el = document.createElement("button");
    el.type = "button";
    el.setAttribute("aria-label", label);
    el.textContent = text;
    buttons.append(el);
    return el;
  };
  const minus = button("Zoom out", "−");
  const reset = button("Reset map zoom", "100%");
  const plus = button("Zoom in", "+");
  controls.append(route, buttons);
  atlas.before(controls);

  function measure() {
    const css = getComputedStyle(atlas);
    const pad =
      Number.parseFloat(css.paddingLeft) + Number.parseFloat(css.paddingRight);
    content.style.setProperty(
      "--ri-map-base",
      Math.max(1, atlas.clientWidth - (pad || 0)) + "px",
    );
  }
  function zoom(
    desired: number,
    x = atlas.clientWidth / 2,
    y = atlas.clientHeight / 2,
  ) {
    const from = state.zoom;
    const to = Math.round(clamp(desired, 1, 1.75) * 100) / 100;
    const left = atlas.scrollLeft,
      top = atlas.scrollTop;
    state.zoom = to;
    content.style.setProperty("--ri-map-scale", String(to));
    reset.textContent = Math.round(to * 100) + "%";
    reset.setAttribute(
      "aria-label",
      "Reset map zoom. Current zoom " + Math.round(to * 100) + " percent",
    );
    minus.disabled = to <= 1;
    plus.disabled = to >= 1.75;
    if (to !== from && from > 0) {
      atlas.scrollLeft = (left + x) * (to / from) - x;
      atlas.scrollTop = (top + y) * (to / from) - y;
    }
  }
  minus.addEventListener("click", () => zoom(state.zoom - 0.2), { signal });
  plus.addEventListener("click", () => zoom(state.zoom + 0.2), { signal });
  reset.addEventListener("click", () => zoom(1), { signal });
  atlas.addEventListener(
    "wheel",
    (event) => {
      if (!event.ctrlKey) return;
      event.preventDefault();
      const bounds = atlas.getBoundingClientRect();
      zoom(
        state.zoom * Math.exp(-event.deltaY * 0.006),
        event.clientX - bounds.x,
        event.clientY - bounds.y,
      );
    },
    { passive: false, signal },
  );

  let touchBase: { span: number; zoom: number } | null = null;
  let lastPinch = -Infinity;
  const point = (e: TouchEvent) => {
    const a = e.touches.item(0),
      b = e.touches.item(1);
    if (!a || !b) return null;
    const rect = atlas.getBoundingClientRect();
    return {
      span: Math.max(
        4,
        Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY),
      ),
      x: (a.clientX + b.clientX) / 2 - rect.x,
      y: (a.clientY + b.clientY) / 2 - rect.y,
    };
  };
  atlas.addEventListener(
    "touchstart",
    (e) => {
      if (e.touches.length !== 2) return;
      const p = point(e);
      if (p) {
        if (e.cancelable) e.preventDefault();
        touchBase = { span: p.span, zoom: state.zoom };
        lastPinch = performance.now();
      }
    },
    { passive: false, signal },
  );
  atlas.addEventListener(
    "touchmove",
    (e) => {
      if (!touchBase || e.touches.length !== 2) return;
      const p = point(e);
      if (p) {
        if (e.cancelable) e.preventDefault();
        zoom((touchBase.zoom * p.span) / touchBase.span, p.x, p.y);
        lastPinch = performance.now();
      }
    },
    { passive: false, signal },
  );
  const end = (e: TouchEvent) => {
    if (touchBase && e.touches.length < 2) {
      touchBase = null;
      lastPinch = performance.now();
    }
  };
  atlas.addEventListener("touchend", end, { signal });
  atlas.addEventListener("touchcancel", end, { signal });
  atlas.addEventListener(
    "click",
    (e) => {
      if (e.detail > 0 && performance.now() - lastPinch < 280) {
        e.preventDefault();
        e.stopPropagation();
      }
    },
    { capture: true, signal },
  );
  const ro =
    typeof ResizeObserver !== "undefined"
      ? new ResizeObserver(measure)
      : undefined;
  ro?.observe(atlas);
  signal.addEventListener(
    "abort",
    () => {
      ro?.disconnect();
      atlas.classList.remove("ri-atlas-surface");
      atlas.replaceChildren(...Array.from(content.children));
      controls.remove();
    },
    { once: true },
  );
  measure();
  zoom(state.zoom);
}

export function stopSceneMotion(app: HTMLElement) {
  sessions.get(app)?.stop();
}

export function mountSceneMotion(
  app: HTMLElement,
  page: string,
  options: SceneOptions = {},
) {
  stopSceneMotion(app);
  const world = Math.max(0, Math.trunc(options.world ?? 0));
  const unlocked = Math.max(1, Math.trunc(options.unlocked ?? 1));
  let progress = exploration.get(app);
  if (!progress) {
    progress = { atlasLevel: unlocked, markerLevel: unlocked, zoom: 1 };
    exploration.set(app, progress);
  }
  if (!scenicPages.has(page)) return;
  const q = qualityOf(options.quality);
  const reduced =
    options.reduced === true ||
    window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  const ctl = new AbortController();
  const { signal } = ctl;
  app.classList.add("ri-scenic");
  app.dataset.riQuality = q;
  app.classList.toggle("ri-motion-reduced", reduced);
  const syncVisibility = () =>
    app.classList.toggle(
      "ri-motion-hidden",
      document.visibilityState === "hidden",
    );
  syncVisibility();
  document.addEventListener("visibilitychange", syncVisibility, { signal });
  const sky = makeSky(
    page,
    world,
    page === "game" && q === "high" ? "medium" : q,
    options.companionSrc,
  );
  app.prepend(sky);
  const marked: HTMLElement[] = [];
  const mark = (el: HTMLElement | null, cls: string) => {
    if (el) {
      el.classList.add(cls);
      marked.push(el);
    }
  };
  const scroll = app.querySelector<HTMLElement>(".atlas");
  if (page === "atlas" && scroll) {
    mountMap(scroll, progress, signal);
    if (
      Math.floor((unlocked - 1) / 50) >
      Math.floor((progress.atlasLevel - 1) / 50)
    ) {
      mark(
        scroll.querySelector(
          '[data-a="island:' + Math.floor((unlocked - 1) / 50) + '"]',
        ),
        "ri-unlock-arrival",
      );
    }
    progress.atlasLevel = unlocked;
  }
  if (page === "levels") {
    const current = app.querySelector<HTMLElement>(
      ".node.current:not([disabled])",
    );
    if (unlocked > progress.markerLevel) mark(current, "ri-unlock-arrival");
    else mark(current, "ri-marker-current");
    progress.markerLevel = unlocked;
    mark(app.querySelector(".banner"), "ri-region-window");
  }
  let skip: HTMLButtonElement | undefined;
  if (page === "story") {
    const frame = app.querySelector<HTMLElement>(".storyshot");
    const line = app.querySelector<HTMLElement>(".dialog");
    mark(frame, "ri-story-frame");
    mark(line, "ri-story-line");
    if (frame) frame.dataset.riStoryBeat = String(options.storyBeat ?? 0);
    if (options.skipStory && (options.storyBeat ?? 0) < 2) {
      const next = app.querySelector('[data-a="storynext"]');
      if (next) {
        skip = document.createElement("button");
        skip.type = "button";
        skip.dataset.a = "storyskip";
        skip.className = "soft ri-story-skip";
        skip.textContent = "Skip to discovery";
        next.after(skip);
      }
    }
  }
  if (page === "restore")
    mark(app.querySelector(".vista"), "ri-restoration-window");
  if (!reduced && q !== "battery" && q !== "low") {
    let frame = 0;
    app.addEventListener(
      "pointermove",
      (event) => {
        if (
          event.pointerType !== "mouse" ||
          document.hidden ||
          frame ||
          page !== "home"
        )
          return;
        const bounds = app.getBoundingClientRect();
        const x = clamp(
          (event.clientX - bounds.x) / bounds.width - 0.5,
          -0.5,
          0.5,
        );
        const y = clamp(
          (event.clientY - bounds.y) / bounds.height - 0.5,
          -0.5,
          0.5,
        );
        frame = requestAnimationFrame(() => {
          sky.style.setProperty("--ri-pan-x", Math.round(x * 14) + "px");
          sky.style.setProperty("--ri-pan-y", Math.round(y * 10) + "px");
          frame = 0;
        });
      },
      { passive: true, signal },
    );
    signal.addEventListener(
      "abort",
      () => {
        if (frame) cancelAnimationFrame(frame);
      },
      { once: true },
    );
  }
  sessions.set(app, {
    stop: () => {
      ctl.abort();
      sky.remove();
      skip?.remove();
      marked.forEach((el) => {
        el.classList.remove(
          "ri-unlock-arrival",
          "ri-marker-current",
          "ri-region-window",
          "ri-story-frame",
          "ri-story-line",
          "ri-restoration-window",
        );
        delete el.dataset.riStoryBeat;
      });
      app.classList.remove(
        "ri-scenic",
        "ri-motion-reduced",
        "ri-motion-hidden",
      );
      delete app.dataset.riQuality;
      sessions.delete(app);
    },
  });
}

export function revealOnlineResult(app: HTMLElement, result: OnlineReveal) {
  if (
    app.dataset.page !== "verified" ||
    !Number.isSafeInteger(result.score) ||
    result.score < 0
  )
    return;
  const panel = app.querySelector<HTMLElement>(".paper");
  if (!panel) return;
  panel.querySelector(".ri-verified-seal")?.remove();
  const seal = part("div", "ri-verified-seal");
  const labels = {
    tournament: "Tournament replay verified",
    friend: "Friend challenge replay verified",
    crew: "Crew expedition replay verified",
  };
  seal.textContent =
    result.crewCleared && result.kind === "crew"
      ? "Crew Guardian defeated this week"
      : labels[result.kind];
  seal.dataset.kind = result.kind;
  if (
    result.reduced ||
    window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
  )
    seal.classList.add("ri-verify-still");
  const target =
    panel.querySelector("h2:not(.ribbon)") ?? panel.querySelector("h2");
  if (target) target.after(seal);
  else panel.prepend(seal);
}

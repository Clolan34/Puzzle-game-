import Phaser from "phaser";
import { group, type Run, type Step, type Cover, type Gem } from "./engine";
import {
  boardBudget,
  comboName,
  elementMotion,
  gemMotion,
  matchPattern,
  motionFor,
  type Pattern,
  type VisualElement,
} from "./board-motion";

declare global {
  interface Window {
    RELIC_ART?: Record<string, string>;
  }
}
export const asset = (n: string) =>
  window.RELIC_ART?.[n] ?? new URL("./art/" + n, document.baseURI).href;

const size = 72;
const obstacle: Record<string, [string, number]> = {
  crate: ["▧", 0xeeb05f],
  stone: ["◆", 0xb1c7cd],
  ice: ["❄", 0x8defff],
  chain: ["∞", 0xddd5ff],
  relic: ["♦", 0xffcc56],
  vine: ["∿", 0x8df578],
  statue: ["♜", 0xd0c3a3],
  lava: ["≋", 0xff8147],
  portal: ["◎", 0xc4a1ff],
  crystal: ["◇", 0xf2b0ff],
};
const defaultQuality = () => "medium";
const signs = { row: "━", column: "┃", prism: "✧", burst: "✹", "": "" };
const priorities: Record<Pattern, number> = {
  triple: 0,
  stripe: 1,
  ell: 2,
  tee: 3,
  prism: 4,
  special: 5,
};
type ParticleKind = "star" | "bubble" | "shard" | "ember" | "mist";
type SigilKind =
  | "ring"
  | "ray"
  | "flame"
  | "wave"
  | "bolt"
  | "stone"
  | "snow"
  | "portal"
  | "star";
type Particle = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  radius: number;
  tint: number;
  kind: ParticleKind;
};
type Sigil = {
  x: number;
  y: number;
  life: number;
  max: number;
  radius: number;
  tint: number;
  kind: SigilKind;
  vertical: boolean;
};
type GemView = {
  shell: Phaser.GameObjects.Container;
  image: Phaser.GameObjects.Image;
  label: Phaser.GameObjects.Text;
  special: Gem["sp"];
  color: number;
};
const makeParticle = (): Particle => ({
  x: 0,
  y: 0,
  vx: 0,
  vy: 0,
  life: 0,
  max: 1,
  radius: 0,
  tint: 0,
  kind: "star",
});
const makeSigil = (): Sigil => ({
  x: 0,
  y: 0,
  life: 0,
  max: 1,
  radius: 0,
  tint: 0,
  kind: "ring",
  vertical: false,
});

export class PuzzleScene extends Phaser.Scene {
  private gems = new Map<number, GemView>();
  private covered = new Map<
    number,
    { k: string; hp: number; art: Phaser.GameObjects.Container }
  >();
  private marks!: Phaser.GameObjects.Graphics;
  private accents!: Phaser.GameObjects.Graphics;
  private particlesArt!: Phaser.GameObjects.Graphics;
  private terrain!: Phaser.GameObjects.Container;
  private particles = Array.from({ length: 80 }, makeParticle);
  private sigils = Array.from({ length: 12 }, makeSigil);
  private poolAt = 0;
  private sigilAt = 0;
  private hints: number[] = [];
  private chosen = -1;
  private lastAccents = -100;
  private lastFX = -100;
  private animating = false;
  private sparkleSerial = 0;
  private rare: GemView[] = [];
  private ready = false;
  private ordinary: GemView[] = [];
  constructor(
    public r: Run,
    private low: () => boolean,
    private labels: () => boolean,
    private done: () => void,
    private quality: () => string = defaultQuality,
  ) {
    super("puzzle");
  }
  private quiet() {
    return this.low() || this.quality().toLowerCase() === "reduced";
  }
  preload() {
    this.load.spritesheet("jewels", asset("gems.png"), {
      frameWidth: 80,
      frameHeight: 80,
    });
  }
  pos(i: number) {
    return {
      x: ((i % this.r.l.w) + 0.5) * size,
      y: (Math.floor(i / this.r.l.w) + 0.5) * size,
    };
  }
  create() {
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.ready = false;
      this.gems.clear();
      this.covered.clear();
      this.rare = [];
      this.ordinary = [];
    });
    const grid = this.add.graphics();
    for (let i = 0; i < this.r.b.length; i++) {
      const { x, y } = this.pos(i);
      grid
        .fillStyle(
          ((i % this.r.l.w) + Math.floor(i / this.r.l.w)) % 2
            ? 0x173758
            : 0x224663,
        )
        .fillRoundedRect(x - 35, y - 35, 70, 70, 9)
        .lineStyle(1, 0x73e2de, 0.19)
        .strokeRoundedRect(x - 35, y - 35, 70, 70, 9);
    }
    this.terrain = this.add.container().setDepth(2);
    this.accents = this.add.graphics().setDepth(3);
    this.marks = this.add.graphics().setDepth(4);
    this.particlesArt = this.add.graphics().setDepth(6);
    this.ready = true;
    this.draw(this.r.b, this.r.tiles, 0, "fall");
    this.done();
  }
  mark(ids: number[], chosen = -1) {
    if (!this.ready) return;
    this.hints = [...new Set(ids)]
      .filter((i) => i >= 0 && i < this.r.b.length)
      .slice(0, 18);
    this.chosen = chosen >= 0 && chosen < this.r.b.length ? chosen : -1;
    this.paintMarks(0);
  }
  private paintMarks(t: number) {
    const pulse = this.quiet() ? 0 : (1 + Math.sin(t / 115)) * 0.5;
    this.marks.clear();
    this.hints.forEach((i, order) => {
      if (i === this.chosen) return;
      const { x, y } = this.pos(i),
        blink = this.quiet() ? 0 : (1 + Math.sin(t / 135 + order * 0.7)) * 0.5;
      this.marks
        .lineStyle(3, 0x8effff, 0.7 + 0.3 * blink)
        .strokeRoundedRect(
          x - 33 - blink,
          y - 33 - blink,
          66 + blink * 2,
          66 + blink * 2,
          8,
        );
      if (!this.quiet())
        this.marks
          .lineStyle(2, 0xcafff5, 0.32 + blink * 0.38)
          .lineBetween(x - 20, y - 26, x - 28, y - 26)
          .lineBetween(x + 20, y + 26, x + 28, y + 26);
    });
    if (this.chosen >= 0) {
      const { x, y } = this.pos(this.chosen);
      this.marks
        .lineStyle(4, 0xffdb65, 0.82 + pulse * 0.18)
        .strokeRoundedRect(x - 33, y - 33, 66, 66, 9);
      if (!this.quiet())
        this.marks
          .lineStyle(2, 0xffe8a0, 0.25 + pulse * 0.45)
          .strokeRoundedRect(
            x - 30 + pulse * 3,
            y - 30 + pulse * 3,
            60 - pulse * 6,
            60 - pulse * 6,
            9,
          );
    }
  }
  private emit(
    i: number,
    tint: number,
    count: number,
    kind: ParticleKind = "star",
  ) {
    const limit = boardBudget(this.quality(), this.quiet()).particles;
    if (!limit) return;
    const { x, y } = this.pos(i);
    for (let j = 0; j < Math.min(count, limit); j++) {
      const p = this.particles[this.poolAt++ % limit],
        seed = ++this.sparkleSerial;
      const angle = (j / Math.max(1, count)) * Math.PI * 2 + seed * 0.618,
        distance = 47 + (seed % 29);
      p.x = x;
      p.y = y;
      p.tint = tint;
      p.radius = 2 + (seed % 4) * 0.7;
      p.max = p.life = 190 + (seed % 5) * 22;
      p.vx = Math.cos(angle) * distance;
      p.vy = Math.sin(angle) * distance;
      if (kind === "ember") p.vy = -Math.abs(p.vy) * 1.8 - 35;
      if (kind === "bubble") p.vy = -Math.abs(p.vy) - 18;
      if (kind === "mist") {
        p.vx *= 0.65;
        p.vy *= 0.65;
      }
      p.kind = kind;
    }
  }
  private sigil(
    i: number,
    tint: number,
    kind: SigilKind,
    radius: number,
    life: number,
    vertical = false,
  ) {
    if (this.quiet()) return;
    const s = this.sigils[this.sigilAt++ % this.sigils.length];
    const { x, y } = this.pos(i);
    Object.assign(s, { x, y, tint, kind, radius, max: life, life, vertical });
  }
  private paintEffects(t: number, elapsed: number) {
    const g = this.particlesArt;
    g.clear();
    const limit = boardBudget(this.quality(), this.quiet()).particles;
    for (let i = 0; i < limit; i++) {
      const p = this.particles[i];
      if (p.life <= 0) continue;
      p.life -= elapsed;
      if (p.life <= 0) continue;
      const alpha = p.life / p.max,
        r = p.radius * (0.45 + 0.55 * alpha);
      const dt = elapsed / 1000;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.kind === "bubble")
        g.lineStyle(1.6, p.tint, alpha).strokeCircle(p.x, p.y, r + 1);
      else if (p.kind === "shard")
        g.fillStyle(p.tint, alpha).fillTriangle(
          p.x,
          p.y - r,
          p.x - r * 0.7,
          p.y + r * 0.55,
          p.x + r * 0.95,
          p.y + r,
        );
      else if (p.kind === "ember")
        g.fillStyle(p.tint, alpha).fillEllipse(p.x, p.y, r * 1.35, r * 2.8);
      else if (p.kind === "mist")
        g.fillStyle(p.tint, alpha * 0.38).fillCircle(p.x, p.y, r * 2.4);
      else
        g.fillStyle(p.tint, alpha * 0.82)
          .fillCircle(p.x, p.y, r * 0.65)
          .lineStyle(1, p.tint, alpha)
          .lineBetween(p.x - r * 1.25, p.y, p.x + r * 1.25, p.y)
          .lineBetween(p.x, p.y - r * 1.25, p.x, p.y + r * 1.25);
    }
    for (const s of this.sigils) {
      s.life -= elapsed;
      if (s.life <= 0) continue;
      const a = s.life / s.max,
        progress = 1 - a,
        reach = 10 + progress * s.radius;
      const { x, y } = s;
      g.lineStyle(2.5 + 2 * a, s.tint, a * 0.86);
      if (s.kind === "wave") {
        g.beginPath().moveTo(x - reach, y);
        for (let n = 1; n <= 15; n++) {
          const offset = -reach + (n * reach) / 7.5;
          g.lineTo(x + offset, y + Math.sin(n * 0.9 + t / 37) * 9 * a);
        }
        g.strokePath()
          .lineStyle(1.8, s.tint, a * 0.5)
          .strokeCircle(x, y, reach * 0.32);
      } else if (s.kind === "bolt") {
        g.beginPath().moveTo(x - reach * 0.45, y - reach);
        for (let n = 1; n <= 7; n++)
          g.lineTo(
            x + (n % 2 ? 1 : -1) * reach * 0.27,
            y - reach + (n * reach) / 3.5,
          );
        g.strokePath();
      } else if (s.kind === "ray") {
        if (s.vertical) g.lineBetween(x, y - reach, x, y + reach);
        else g.lineBetween(x - reach, y, x + reach, y);
        g.lineStyle(1, 0xffffff, a * 0.7).strokeCircle(
          x,
          y,
          18 + 28 * progress,
        );
      } else if (s.kind === "flame") {
        for (let n = -1; n <= 1; n++)
          g.fillStyle(s.tint, a * 0.36).fillTriangle(
            x + n * 15 - 10,
            y + 17,
            x + n * 14 + reach * 0.19,
            y - reach * 0.85,
            x + n * 15 + 10,
            y + 17,
          );
        g.lineStyle(2, s.tint, a * 0.76).strokeEllipse(
          x,
          y,
          reach * 1.6,
          reach * 0.75,
        );
      } else if (s.kind === "snow" || s.kind === "star") {
        g.strokeCircle(x, y, reach * 0.72);
        const spokes = s.kind === "snow" ? 6 : 8;
        for (let n = 0; n < spokes; n++) {
          const theta =
              (n / spokes) * Math.PI * 2 + (s.kind === "star" ? t * 0.001 : 0),
            c = Math.cos(theta),
            d = Math.sin(theta);
          g.lineBetween(
            x + c * reach * 0.65,
            y + d * reach * 0.65,
            x + c * reach,
            y + d * reach,
          );
          if (s.kind === "snow")
            g.lineBetween(
              x + c * reach * 0.8,
              y + d * reach * 0.8,
              x + c * reach * 0.59 - d * 8,
              y + d * reach * 0.59 + c * 8,
            );
        }
      } else if (s.kind === "portal") {
        g.strokeEllipse(x, y, reach * 2, reach * 0.91)
          .lineStyle(2, s.tint, a * 0.42)
          .strokeEllipse(
            x + progress * 8,
            y - progress * 8,
            reach * 1.35,
            reach * 1.24,
          );
      } else if (s.kind === "stone") {
        g.beginPath();
        for (let n = 0; n < 8; n++) {
          const theta = (n * Math.PI) / 4,
            r = reach * (n % 2 ? 0.76 : 1),
            q = x + Math.cos(theta) * r,
            z = y + Math.sin(theta) * r;
          if (n === 0) g.moveTo(q, z);
          else g.lineTo(q, z);
        }
        g.closePath().strokePath();
      } else g.strokeCircle(x, y, reach);
    }
  }
  update(time: number, delta: number) {
    if (!this.ready) return;
    const p = boardBudget(this.quality(), this.quiet());
    if (!p.particles) return;
    if (time - this.lastAccents >= 38) {
      this.lastAccents = time;
      if (this.hints.length || this.chosen >= 0) this.paintMarks(time);
      this.accents.clear();
      if (!this.animating) {
        const length = this.ordinary.length;
        if (length)
          for (let i = 0; i < Math.min(p.accents, 3); i++) {
            const v =
                this.ordinary[(Math.floor(time / 1550) * 3 + i * 11) % length],
              m = gemMotion[v.color];
            const envelope = Math.max(
              0,
              Math.sin(Math.PI * ((time % 1550) / 1550) + i * 0.2),
            );
            const offset = ((time % 1550) / 1550) * 34 - 17,
              { x, y } = v.shell;
            this.accents
              .lineStyle(1.25, m.tint, envelope * 0.72)
              .lineBetween(x + offset, y - 18, x + offset + 5, y - 22)
              .lineStyle(1, 0xffffff, envelope * 0.68)
              .lineBetween(x + offset + 2, y - 17, x + offset + 7, y - 21);
          }
        this.rare.slice(0, p.accents).forEach((v, i) => {
          const m = gemMotion[v.color],
            phase = m.seed + time * 0.0026 + i * 0.7;
          const pulse = (1 + Math.sin(phase)) * 0.5,
            { x, y } = v.shell;
          v.image
            .setY(Math.sin(phase) * 2.4)
            .setAngle(Math.sin(phase * 0.7) * 2.5);
          this.accents
            .lineStyle(1.6, m.tint, 0.16 + pulse * 0.36)
            .strokeCircle(x, y, 28 + pulse * 3)
            .lineStyle(1, 0xffffff, 0.3 + pulse * 0.52)
            .lineBetween(
              x - 17 + pulse * 34,
              y - 21,
              x - 10 + pulse * 34,
              y - 24,
            );
        });
      }
    }
    if (
      this.particles.some((p) => p.life > 0) ||
      this.sigils.some((s) => s.life > 0)
    ) {
      const elapsed =
        this.lastFX < 0 ? delta : Math.min(80, time - this.lastFX);
      this.lastFX = time;
      this.paintEffects(time, elapsed);
    } else this.particlesArt.clear();
  }
  private draw(b: Gem[], tiles: Cover[], ms: number, phase: Step["phase"]) {
    const ids = new Set(b.map((g) => g.id));
    for (const [id, v] of this.gems)
      if (!ids.has(id)) {
        this.tweens.killTweensOf([v.shell, v.image, v.label]);
        v.shell.destroy();
        this.gems.delete(id);
      }
    this.rare = [];
    this.ordinary = [];
    b.forEach((g, i) => {
      const { x, y } = this.pos(i),
        shape = gemMotion[g.c];
      let v = this.gems.get(g.id);
      const spawn = !v;
      if (!v) {
        const shell = this.add
          .container(x, ms && phase === "fall" ? Math.min(-32, y - 135) : y)
          .setDepth(1);
        const image = this.add
          .image(0, 0, "jewels", g.c)
          .setDisplaySize(63, 63);
        const label = this.add
          .text(0, 0, "", {
            font: "bold 33px sans-serif",
            stroke: "#512848",
            strokeThickness: 4,
          })
          .setOrigin(0.5);
        shell.add([image, label]);
        v = { shell, image, label, special: g.sp, color: g.c };
        this.gems.set(g.id, v);
      }
      const { shell, image, label } = v;
      image.setFrame(g.c).setY(0).setAngle(0);
      v.color = g.c;
      label.setText(signs[g.sp] || (this.labels() ? String(g.c + 1) : ""));
      if (ms) {
        this.tweens.killTweensOf([shell, image, label]);
        if (spawn) shell.setScale(0.77).setAlpha(0.32);
        else shell.setScale(1).setAlpha(1);
        if (spawn || shell.x !== x || shell.y !== y) {
          this.tweens.add({
            targets: shell,
            x,
            y,
            duration: ms,
            ease:
              phase === "swap"
                ? "Back.Out"
                : phase === "fall"
                  ? "Cubic.In"
                  : "Sine.InOut",
          });
          if (spawn) {
            image.setAngle(shape.angle);
            this.tweens.add({
              targets: image,
              angle: 0,
              duration: ms,
              ease: "Sine.Out",
            });
            this.tweens.add({
              targets: shell,
              alpha: 1,
              scaleX: 1,
              scaleY: 1,
              duration: ms,
              ease: "Back.Out",
            });
          } else if (phase === "fall")
            this.tweens.add({
              targets: shell,
              scaleX: 1.08,
              scaleY: 0.92,
              yoyo: true,
              delay: ms * 0.63,
              duration: ms * 0.18,
              ease: "Sine.Out",
            });
        }
        if (g.sp && g.sp !== v.special) {
          label.setScale(0.48);
          this.tweens.add({
            targets: label,
            scaleX: 1,
            scaleY: 1,
            duration: ms,
            ease: "Back.Out",
          });
          this.sigil(i, shape.tint, "star", 40, 325);
          this.emit(i, shape.tint, 5, "star");
        }
      } else shell.setPosition(x, y).setScale(1).setAlpha(1);
      v.special = g.sp;
      if (g.sp) this.rare.push(v);
      else this.ordinary.push(v);
    });
    tiles.forEach((c, i) => {
      const old = this.covered.get(i);
      if (old?.k === c?.k && old?.hp === c?.hp) return;
      if (old) {
        old.art.destroy();
        this.covered.delete(i);
      }
      if (!c) {
        if (old && ms) this.emit(i, obstacle[old.k][1], 4, "shard");
        return;
      }
      const { x, y } = this.pos(i),
        [symbol, color] = obstacle[c.k];
      const art = this.add.container(x, y);
      const frame = this.add
        .graphics()
        .lineStyle(c.hp + 2, color, 0.8)
        .strokeRoundedRect(-33, -33, 66, 66, 8)
        .fillStyle(0x17304a, 0.91)
        .fillRoundedRect(-30, 10, 31, 21, 4);
      for (let k = 0; k < c.hp; k++)
        frame.fillStyle(color).fillCircle(1 + k * 5, 26, 2);
      art.add([
        frame,
        this.add.text(-27, 7, symbol, {
          font: "bold 21px sans-serif",
          color: "#" + color.toString(16).padStart(6, "0"),
        }),
      ]);
      this.terrain.add(art);
      this.covered.set(i, { k: c.k, hp: c.hp, art });
    });
  }
  private wait(n: number) {
    return n > 0
      ? new Promise<void>((r) => setTimeout(r, n))
      : Promise.resolve();
  }
  async invalid(a: number, b: number) {
    if (!this.ready || this.quiet()) return;
    const { x, y } = this.pos(a),
      { x: qx, y: qy } = this.pos(b);
    for (const [i, j] of [
      [a, b],
      [b, a],
    ]) {
      const v = this.gems.get(this.r.b[i].id);
      if (!v) continue;
      const from = this.pos(i),
        to = this.pos(j);
      this.tweens.add({
        targets: v.shell,
        x: from.x + (to.x - from.x) * 0.33,
        y: from.y + (to.y - from.y) * 0.33,
        yoyo: true,
        duration: 66,
        ease: "Sine.InOut",
      });
    }
    this.sigil(a, 0xff9a8f, "ring", 29, 165);
    if (x !== qx || y !== qy) this.sigil(b, 0xff9a8f, "ring", 26, 145);
    await this.wait(135);
  }
  private stageFX(
    f: Step,
    pattern: Pattern,
    style: VisualElement | undefined,
    k: string,
    ms: number,
  ) {
    const p = boardBudget(this.quality(), this.quiet());
    const cells = f.cells,
      length = cells.length;
    if (!length) return;
    const center = cells[Math.floor(length / 2)],
      profile = style ? elementMotion[style] : null;
    const special = pattern !== "triple",
      scale = special ? 1.4 : 1;
    const tint =
      profile?.tint ??
      (
        {
          lightning: 0x7effff,
          bomb: 0xff83e6,
          blast: 0xff923f,
          shell: 0x96ff75,
          flame: 0xff7347,
        } as Record<string, number>
      )[k] ??
      gemMotion[f.b[center].c].tint;
    const count = Math.min(p.emitters, length),
      type: ParticleKind =
        style === "Water"
          ? "bubble"
          : style === "Fire"
            ? "ember"
            : style === "Shadow"
              ? "mist"
              : style === "Earth" || style === "Ice"
                ? "shard"
                : "star";
    for (let n = 0; n < count; n++) {
      const i = cells[Math.floor((n * length) / count)];
      this.emit(
        i,
        n % 3 === 0 ? (profile?.accent ?? 0xffffff) : tint,
        Math.min(8, 3 + f.combo + (special ? 1 : 0)),
        type,
      );
    }
    if (pattern === "stripe") {
      const vertical =
        cells.filter((i) => i % this.r.l.w === center % this.r.l.w).length >= 4;
      this.sigil(
        center,
        tint,
        "ray",
        size * (vertical ? this.r.l.h : this.r.l.w) * 0.75,
        260,
        vertical,
      );
    } else if (pattern === "tee") this.sigil(center, tint, "ring", 102, 280);
    else if (pattern === "ell") this.sigil(center, tint, "stone", 88, 260);
    else if (pattern === "prism" || pattern === "special")
      this.sigil(
        center,
        tint,
        "star",
        pattern === "special" ? Math.max(155, this.r.l.w * 30) : 109,
        310,
      );
    if (profile)
      this.sigil(
        center,
        profile.tint,
        profile.shape,
        Math.round(77 * scale),
        310,
      );
    for (const i of cells) {
      const v = this.gems.get(f.b[i].id);
      if (v)
        this.tweens.add({
          targets: v.shell,
          alpha: 0.06,
          scaleX: 0.7,
          scaleY: 0.7,
          duration: ms,
          ease: "Sine.In",
        });
    }
  }
  async animate(
    frames: Step[],
    notify: (n: number, title?: string) => void,
    k = "",
  ) {
    if (!this.ready) return;
    this.animating = true;
    let comboSpecial = false;
    try {
      for (const [index, f] of frames.entries()) {
        if (!this.ready) return;
        const low = this.quiet(),
          ms = motionFor(f.phase, f.combo, this.quality(), low);
        if (f.phase === "clear") {
          let pattern: Pattern = "triple";
          const all = new Set(f.cells);
          const groups = group({ ...this.r, b: f.b, tiles: f.tiles }).filter(
            (m) => m.list.every((i) => all.has(i)),
          );
          for (const g of groups) {
            const p = matchPattern(g.list, this.r.l.w);
            if (priorities[p] > priorities[pattern]) pattern = p;
          }
          const legendary =
            comboSpecial || f.cells.length >= Math.ceil(f.b.length * 0.74);
          if (legendary) pattern = "special";
          comboSpecial = false;
          const title = comboName(f.combo, legendary);
          notify(f.combo, title || undefined);
          if (ms)
            this.stageFX(
              f,
              pattern,
              f.effect || (legendary ? "Celestial" : undefined),
              k,
              ms,
            );
        } else {
          if (
            index === 0 &&
            f.phase === "swap" &&
            !f.hazard &&
            f.cells.length === 2
          )
            comboSpecial = f.cells.every((i) => !!f.b[i]?.sp);
          if (ms && f.hazard === "rotation") {
            this.sigil(
              Math.floor(f.b.length / 2) + Math.floor(this.r.l.w / 2),
              0xc4a2ff,
              "portal",
              size * 2.5,
              270,
            );
          }
          if (ms && f.hazard === "lava")
            f.cells.forEach((i) => {
              this.sigil(i, elementMotion.Fire.tint, "flame", 57, 236);
              this.emit(i, elementMotion.Fire.accent, 6, "ember");
            });
          this.draw(f.b, f.tiles, ms, f.phase);
        }
        if (ms) await this.wait(ms);
      }
      if (this.ready) this.draw(this.r.b, this.r.tiles, 0, "fall");
    } finally {
      this.animating = false;
    }
  }
}
export function mount(
  host: HTMLElement,
  r: Run,
  low: () => boolean,
  labels: () => boolean,
  done: () => void,
  quality: () => string = defaultQuality,
) {
  const fps = boardBudget(quality(), low()).fps;
  const scene = new PuzzleScene(r, low, labels, done, quality);
  const game = new Phaser.Game({
    type: Phaser.AUTO,
    parent: host,
    width: r.l.w * size,
    height: r.l.h * size,
    scene,
    banner: false,
    backgroundColor: "#132b49",
    audio: { noAudio: true },
    fps: { target: fps, limit: fps === 30 ? 30 : 0 },
    render: { powerPreference: "low-power" },
  });
  return { scene, destroy: () => game.destroy(true) };
}

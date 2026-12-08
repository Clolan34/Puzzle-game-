import Phaser from "phaser";
import { type Run, type Step, type Cover, type Gem } from "./engine";
declare global {
  interface Window {
    RELIC_ART?: Record<string, string>;
  }
}
export const asset = (n: string) => window.RELIC_ART?.[n] ?? "./art/" + n;
const size = 72,
  obstacle: Record<string, [string, number]> = {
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
export class PuzzleScene extends Phaser.Scene {
  objects = new Map<number, Phaser.GameObjects.Container>();
  marks!: Phaser.GameObjects.Graphics;
  terrain!: Phaser.GameObjects.Container;
  old: Cover[] = [];
  ready = false;
  constructor(
    public r: Run,
    private low: () => boolean,
    private labels: () => boolean,
    private done: () => void,
  ) {
    super("puzzle");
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
    const grid = this.add.graphics();
    for (let i = 0; i < this.r.b.length; i++) {
      const { x, y } = this.pos(i);
      grid
        .fillStyle(
          ((i % this.r.l.w) + Math.floor(i / this.r.l.w)) % 2
            ? 0x183658
            : 0x23486a,
        )
        .fillRoundedRect(x - 35, y - 35, 70, 70, 8);
      grid
        .lineStyle(1, 0x6be2e2, 0.25)
        .strokeRoundedRect(x - 35, y - 35, 70, 70, 8);
    }
    this.terrain = this.add.container().setDepth(2);
    this.marks = this.add.graphics().setDepth(4);
    this.ready = true;
    this.draw(this.r.b, this.r.tiles, false);
    this.done();
  }
  mark(ids: number[], chosen = -1) {
    if (!this.ready) return;
    this.marks.clear();
    for (const i of [...ids, chosen])
      if (i >= 0) {
        const { x, y } = this.pos(i);
        this.marks
          .lineStyle(i === chosen ? 5 : 3, i === chosen ? 0xffd652 : 0x95ffff)
          .strokeRoundedRect(x - 33, y - 33, 66, 66, 8);
      }
  }
  spark(i: number, c: number) {
    const { x, y } = this.pos(i);
    for (let j = 0; j < 5; j++) {
      const p = this.add.star(x, y, 4, 1.5, 5, c).setDepth(6);
      this.tweens.add({
        targets: p,
        x: x + Math.cos(j * 1.256) * 35,
        y: y + Math.sin(j * 1.256) * 35,
        alpha: 0,
        angle: 80,
        duration: 200,
        onComplete: () => p.destroy(),
      });
    }
  }
  draw(b: Gem[], tiles: Cover[], anim: boolean) {
    const ids = new Set(b.map((g) => g.id));
    for (const [id, p] of this.objects)
      if (!ids.has(id)) {
        p.destroy();
        this.objects.delete(id);
      }
    b.forEach((g, i) => {
      const { x, y } = this.pos(i);
      let p = this.objects.get(g.id);
      if (!p) {
        p = this.add.container(x, anim ? y - 84 : y).setDepth(1);
        p.add(this.add.image(0, 0, "jewels", g.c).setDisplaySize(63, 63));
        p.add(
          this.add
            .text(0, 0, "", {
              font: "bold 33px sans-serif",
              stroke: "#512848",
              strokeThickness: 4,
            })
            .setOrigin(0.5),
        );
        this.objects.set(g.id, p);
      }
      (p.getAt(1) as Phaser.GameObjects.Text).setText(
        { row: "━", column: "┃", prism: "✧", burst: "✹", "": "" }[g.sp] ||
          (this.labels() ? String(g.c + 1) : ""),
      );
      if (anim && (p.x !== x || p.y !== y))
        this.tweens.add({ targets: p, x, y, duration: 135, ease: "Cubic.Out" });
      else p.setPosition(x, y);
    });
    this.terrain.removeAll(true);
    tiles.forEach((c, i) => {
      const { x, y } = this.pos(i);
      if (!c) {
        if (this.old[i] && anim) this.spark(i, obstacle[this.old[i]!.k][1]);
        return;
      }
      const [symbol, color] = obstacle[c.k],
        gr = this.add.graphics();
      gr.lineStyle(c.hp + 2, color).strokeRoundedRect(
        x - 33,
        y - 33,
        66,
        66,
        8,
      );
      gr.fillStyle(0x17304a).fillRoundedRect(x - 30, y + 10, 31, 21, 4);
      for (let k = 0; k < c.hp; k++)
        gr.fillStyle(color).fillCircle(x + 1 + k * 5, y + 26, 2);
      this.terrain.add(gr);
      this.terrain.add(
        this.add.text(x - 27, y + 7, symbol, {
          font: "bold 21px sans-serif",
          color: "#" + color.toString(16),
        }),
      );
    });
    this.old = tiles.map((t) => t && { ...t });
  }
  wait(n: number) {
    return new Promise((r) => setTimeout(r, n));
  }
  async invalid(a: number, b: number) {
    if (this.low()) return;
    for (const [i, j] of [
      [a, b],
      [b, a],
    ])
      this.tweens.add({
        targets: this.objects.get(this.r.b[i].id),
        ...this.pos(j),
        duration: 75,
        yoyo: true,
      });
    await this.wait(160);
  }
  async animate(frames: Step[], notify: (n: number) => void, k = "") {
    for (const f of frames) {
      if (f.phase === "clear") {
        notify(f.combo);
        if (!this.low()) {
          f.cells.slice(0, 24).forEach((i) =>
            this.spark(
              i,
              (
                {
                  lightning: 0x7effff,
                  bomb: 0xff83e6,
                  blast: 0xff923f,
                  shell: 0x96ff75,
                  flame: 0xff7347,
                } as Record<string, number>
              )[k] ?? 0xffdd77,
            ),
          );
          await this.wait(95);
        }
      } else {
        this.draw(f.b, f.tiles, !this.low());
        if (!this.low()) await this.wait(145);
      }
    }
    this.draw(this.r.b, this.r.tiles, false);
  }
}
export function mount(
  host: HTMLElement,
  r: Run,
  low: () => boolean,
  labels: () => boolean,
  done: () => void,
) {
  const scene = new PuzzleScene(r, low, labels, done),
    game = new Phaser.Game({
      type: Phaser.AUTO,
      parent: host,
      width: r.l.w * size,
      height: r.l.h * size,
      scene,
      banner: false,
      backgroundColor: "#132b49",
      audio: { noAudio: true },
      fps: { target: low() ? 30 : 60, limit: low() ? 30 : 0 },
      render: { powerPreference: "low-power" },
    });
  return { scene, destroy: () => game.destroy(true) };
}

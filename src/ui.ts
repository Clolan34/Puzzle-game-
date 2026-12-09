import { asset } from "./board";
import { type Save, type Store, type ally } from "./state";
export const esc = (v: unknown) =>
  String(v ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ]!,
  );
export const icon = (n: string) =>
  '<img class="ico" alt="" src="' + asset(n + ".svg") + '">';
export const pic = (n: string, c = "", alt = "") =>
  '<img class="' +
  c +
  '" src="' +
  asset(n + ".webp") +
  '" alt="' +
  esc(alt) +
  '">';
export const btn = (a: string, t: string, c = "soft", off = false) =>
  '<button data-a="' +
  esc(a) +
  '" class="' +
  c +
  '" ' +
  (off ? "disabled" : "") +
  ">" +
  t +
  "</button>";
export const green = (a: string, t: string, off = false) =>
  btn(a, t, "green wide", off);
export const tag = (t: string) => '<small class="tag">' + t + "</small>";
export const panel = (t: string, b: string) =>
  '<section class="paper"><h2 class="ribbon">' + t + "</h2>" + b + "</section>";
export const row = (t: string, sub: string, end: string, ic = "") =>
  '<div class="row">' +
  (ic ? icon(ic) : "") +
  "<div><b>" +
  t +
  "</b><small>" +
  sub +
  "</small></div>" +
  end +
  "</div>";
export const stars = (n: number) =>
  '<span class="stars">' +
  [1, 2, 3]
    .map(
      (i) =>
        '<img class="' +
        (i > n ? "dim" : "") +
        '" alt="' +
        (i <= n ? "earned" : "empty") +
        ' star" src="' +
        asset("star.svg") +
        '">',
    )
    .join("") +
  "</span>";
export const meter = (a: number, b: number) =>
  '<div class="meter"><i style="width:' +
  Math.min(100, (100 * a) / b) +
  '%"></i></div>';
export class AudioBus {
  ctx?: AudioContext;
  timer = 0;
  beat = 0;
  world = 0;
  boss = false;
  constructor(private prefs: () => Save["prefs"]) {}
  unlock() {
    try {
      this.ctx ??= new AudioContext();
      void this.ctx.resume();
      if (!this.timer) this.music(this.world, this.boss);
    } catch {}
  }
  tone(f: number, t: number, d: number, v: number, shape: OscillatorType) {
    if (
      !this.ctx ||
      this.ctx.state !== "running" ||
      v <= 0.0001 ||
      document.hidden
    )
      return;
    const o = this.ctx.createOscillator(),
      a = this.ctx.createGain();
    o.type = shape;
    o.frequency.value = f;
    a.gain.setValueAtTime(0.0001, t);
    a.gain.exponentialRampToValueAtTime(v, t + 0.015);
    a.gain.exponentialRampToValueAtTime(0.0001, t + d);
    o.connect(a);
    a.connect(this.ctx.destination);
    o.start(t);
    o.stop(t + d + 0.01);
  }
  play(k: string) {
    const n: Record<string, number[]> = {
      tap: [510],
      swap: [440, 580],
      invalid: [190, 150],
      combo: [587, 740, 880],
      hammer: [200, 85],
      shuffle: [350, 520, 405],
      bomb: [195, 330, 660],
      lightning: [980, 430, 1100],
      moves: [390, 490, 587, 784],
      blast: [172, 110, 72],
      chest: [523, 659, 784, 1046],
      win: [523, 659, 784, 1046, 988, 1046],
      lose: [394, 350, 292],
      ally: [659, 880, 989, 1319],
      portal: [302, 440, 540, 660],
      Fire: [261, 391, 523],
      Water: [590, 450, 648],
      Ice: [931, 702, 1054],
      Earth: [130, 165, 195],
      Shadow: [315, 190, 140],
      Lightning: [798, 1120, 860],
      guardian: [143, 196, 247],
    };
    const gain = (this.prefs().effectVolume ?? 100) / 100;
    if (this.ctx && this.prefs().sound && gain > 0)
      (n[k] ?? n.tap).forEach((f, i) =>
        this.tone(
          f,
          this.ctx!.currentTime + i * 0.07,
          0.14,
          0.04 * gain,
          "triangle",
        ),
      );
  }
  music(w: number, boss = false) {
    this.world = w;
    this.boss = boss;
    clearInterval(this.timer);
    if (!this.ctx) return;
    this.timer = window.setInterval(
      () => {
        if (document.hidden || !this.prefs().music) return;
        const gain = (this.prefs().musicVolume ?? 100) / 100;
        if (gain <= 0) return;
        const degree = (
            boss
              ? [0, 3, 7, 6, 0, 10, 7, 3, 5, 7, 12, 10, 7, 6, 3, 0]
              : [0, 7, 12, 9, 4, 7, 2, 7, 5, 9, 12, 7, 4, 2, 7, 4]
          )[(this.beat + w) % 16],
          midi = 58 + ((w * 7) % 12);
        this.tone(
          440 * 2 ** ((midi + degree - 69) / 12),
          this.ctx!.currentTime,
          0.39,
          0.019 * gain,
          boss ? "triangle" : "sine",
        );
        if (this.beat++ % 4 === 0)
          this.tone(
            440 * 2 ** ((midi - 93) / 12),
            this.ctx!.currentTime,
            0.56,
            0.026 * gain,
            "triangle",
          );
      },
      30000 / (boss ? 114 : 76 + ((w * 7) % 35)),
    );
  }
}
export const french: Record<string, string> = {
  Play: "Jouer",
  Resume: "Reprendre",
  Islands: "Îles",
  Shop: "Boutique",
  Events: "Événements",
  Settings: "Réglages",
  "Explorer camp": "Camp des explorateurs",
  "Current voyage": "Voyage en cours",
  "Adventure atlas": "Atlas des îles",
  "Island progress": "Progression",
  Moves: "Coups",
  Goals: "Objectifs",
  "Expedition goals": "Objectifs",
  "Select a booster": "Choisir un bonus",
  Optional: "Facultatif",
  Continue: "Continuer",
  "Next level": "Niveau suivant",
  Replay: "Rejouer",
  "Level complete!": "Niveau réussi !",
  Preferences: "Préférences",
  Music: "Musique",
  "Sound effects": "Effets sonores",
  "Reduced effects": "Effets réduits",
  "Shape labels": "Numéros sur les gemmes",
  Language: "Langue",
  Privacy: "Confidentialité",
  Hint: "Indice",
  Claim: "Recevoir",
  Claimed: "Reçu",
  Equipped: "Équipé",
  Equip: "Équiper",
  "Island restoration": "Restauration des îles",
  Companions: "Compagnons",
  "Story journal": "Journal",
  "Puzzle modes": "Modes de jeu",
  "Reward collection": "Récompenses",
  "Online expeditions": "Expéditions en ligne",
  Visit: "Visiter",
  Open: "Ouvrir",
  Build: "Bâtir",
  Read: "Lire",
  Reread: "Relire",
  Locked: "Verrouillé",
  "Record discovery": "Consigner la découverte",
  Paused: "En pause",
  "Save & exit": "Sauvegarder et quitter",
  "Player profile": "Profil",
  Achievements: "Succès",
  Retry: "Réessayer",
  "Return to map": "Retour à la carte",
  "Out of moves": "Plus de coups",
  "Match three gems of the same shape.": "Alignez trois gemmes identiques.",
};

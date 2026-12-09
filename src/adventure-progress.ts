import type { Run } from "./engine";
export type AdventureTraining = {
  losses: Record<string, number>;
  active?: { id: number; used: boolean; assisted: boolean; charge?: number };
};
const whole = (x: unknown, hi: number, lo = 0) =>
  typeof x === "number" && Number.isInteger(x) && x >= lo && x <= hi;
export function validTraining(t: unknown): t is AdventureTraining {
  if (!t || typeof t !== "object") return false;
  const v = t as AdventureTraining;
  return (
    !!v.losses &&
    typeof v.losses === "object" &&
    !Array.isArray(v.losses) &&
    Object.entries(v.losses).every(
      ([k, n]) => /^(?:[1-9]|[1-4][0-9]|50)$/.test(k) && whole(n, 99),
    ) &&
    (v.active === undefined ||
      (whole(v.active.id, 50, 1) &&
        typeof v.active.used === "boolean" &&
        typeof v.active.assisted === "boolean" &&
        (v.active.charge === undefined || whole(v.active.charge, 3))))
  );
}
export function canAssist(id: number, t?: AdventureTraining) {
  return id >= 1 && id <= 50 && (t?.losses[id] ?? 0) >= 2;
}
export function tacticalBonus(r: Run, t?: AdventureTraining) {
  return (
    !r.event &&
    !r.ticket &&
    r.l.id >= 1 &&
    r.l.id <= 50 &&
    r.moves >= 3 &&
    t?.active?.id === r.l.id &&
    !t.active.used &&
    !t.active.assisted
  );
}

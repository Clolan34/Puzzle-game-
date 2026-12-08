import fs from "node:fs";
import { level, certify } from "../src/content";
const count = Number(process.argv[2] || 1000),
  ls = [],
  paths = [];
for (let i = 1; i <= count; i++) {
  const { l, proof } = certify(level(i));
  ls.push(l);
  paths.push(proof);
}
if (process.argv.includes("--write")) {
  fs.writeFileSync("data/levels.json", JSON.stringify(ls));
  fs.writeFileSync("docs/solutions.json", JSON.stringify(paths));
}
console.log(
  JSON.stringify({
    verified: count,
    averageMoves: paths.reduce((n, p) => n + p.moves.length, 0) / count,
    tightFinishes: paths.filter((p) => p.remaining <= 2).length,
  }),
);

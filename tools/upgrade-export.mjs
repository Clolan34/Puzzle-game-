import {readFileSync, writeFileSync} from "node:fs";

function upgradeRelicIsles(source) {
  function replace(anchor, replacement) {
    const index=source.indexOf(anchor);
    if(index<0 || source.indexOf(anchor,index+anchor.length)>=0) throw new Error("Expected one baseline anchor: "+anchor.slice(0,110));
    source=source.slice(0,index)+replacement+source.slice(index+anchor.length);
  }
  const engine = `
function ri3Hint(run) {
  if (Vt(run)!=="playing" || run.ticket) return null;
  const goals=run.l.goals[run.stage], candidates=fe(run).slice(0,10);
  let best=null, bestValue=-Infinity;
  for (const move of candidates) {
    const sim=structuredClone(run);
    if (!xi(sim,move.a,move.b)) continue;
    const status=Vt(sim);
    let value=status==="won"?10000:status==="lost"?-1000:0;
    if (sim.stage>run.stage) value+=100*(sim.stage-run.stage);
    else goals.forEach((g,i)=>{
      const needed=Math.max(1,g.n-run.progress[i]);
      value+=24*(sim.progress[i]-run.progress[i])/needed;
    });
    value+=Math.min(8,(sim.score-run.score)/500)+Math.min(0,sim.moves-run.moves+1)*5+move.v/100;
    if (value>bestValue) { bestValue=value; best=move; }
  }
  return best;
}
function ri3Trial(seed,difficulty) {
  const name="Guardian trial";
  if (!Number.isInteger(seed)||seed<1||seed>10000000||![0,1,2].includes(difficulty)) throw Error("Choose a seed from 1 to 10,000,000.");
  const base=Ii(seed+1000,difficulty,"Boss battle");
  const first=base.goals[0][0].c, second=(first+1+Be(name+"/"+seed)%5)%6;
  return Ni({...base,seed:Be(name+"/"+seed+"/"+difficulty),moves:30-difficulty*3,
    goals:[
      [{k:"guardian",n:4+difficulty,c:first}],
      [{k:"guardian",n:5+difficulty,c:second},{k:"score",n:500+difficulty*150,c:second}]
    ]}).l;
}
const ri3Elements=["Ruby","Sapphire","Topaz","Emerald","Amethyst","Amber"];
function ri3GuardianPanel(run) {
  const phase=run.stage, goal=run.l.goals[phase]?.find(g=>g.k==="guardian");
  if (run.event!=="Guardian trial" || !goal) return "";
  const hp=goal.n-run.progress[run.l.goals[phase].indexOf(goal)];
  const total=run.l.goals.length, name=phase===0?"Break the ward":"Strike the core";
  return '<section class="ri3-guardian" aria-label="Guardian trial phase"><div><small>ANCIENT GUARDIAN · PHASE '+(phase+1)+' / '+total+'</small><strong>'+name+'</strong></div><div><strong>'+ri3Elements[goal.c]+' weakness</strong><meter min="0" max="'+goal.n+'" value="'+hp+'" aria-label="Guardian ward or core remaining"></meter></div></section>';
}
`;
  replace('const Bt=(X=Date.now())',engine+'const Bt=(X=Date.now())');
  replace('"Custom expedition"];function Be','"Custom expedition","Guardian trial"];function Be');
  replace('"Choose a seed and difficulty"][p]','"Choose a seed and difficulty","Break the ward, then strike a different gem weakness"][p]');
  replace('function di(X,H,W){if(bt=1,Ke=0,X==="Adventure"){',
    'function di(X,H,W){if(bt=1,Ke=0,X==="Guardian trial"){Qt(ri3Trial(H,W),X);return}if(X==="Adventure"){');
  replace('??1200),Wt("#inventory")','??1200)+ri3GuardianPanel(X),Wt("#inventory")');
  replace('function ii(X=1){!q.active||Ut||q.active.ticket||It==null||It.scene.mark(fe(q.active).slice(0,X).flatMap(H=>[H.a,H.b]),Jt)}',
    'function ii(X=1){if(!q.active||Ut||q.active.ticket||It==null)return;const best=X===1?ri3Hint(q.active):null,moves=best?[best]:fe(q.active).slice(0,X);It.scene.mark(moves.flatMap(H=>[H.a,H.b]),Jt)}');
  replace('</style></head>', '.ri3-guardian{display:grid;grid-template-columns:1fr auto;gap:8px;align-items:center;margin-top:6px;padding:7px 10px;border:1px solid #ffd36999;border-radius:12px;background:#271d49;color:#fff7e6}.ri3-guardian strong,.ri3-guardian small{display:block}.ri3-guardian small{font-size:.62rem;color:#ffd369}.ri3-guardian strong{font-size:.77rem}.ri3-guardian meter{width:100%;height:8px;display:block;accent-color:#ffd369}</style></head>');
  replace('<title>Relic Isles · Gem Quest</title>','<title>Relic Isles · Rise of the Ancient Guardians</title>');
  return source;
}

const input=process.argv[2];
const output=process.argv[3]??"Relic-Isles-V3-Milestone-1.html";
if(!input) throw new Error("Usage: node tools/upgrade-export.mjs ORIGINAL.html [OUTPUT.html]");
writeFileSync(output,upgradeRelicIsles(readFileSync(input,"utf8")),{flag:"wx"});

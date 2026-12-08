import {readFileSync} from "node:fs";

function runTests(html,clone) {
 const section=html.slice(html.indexOf("const le="),html.indexOf("function $i("));
 const match=html.match(/<script type="module">([\s\S]+)<\/script><\/body>/);
 if (!match) throw Error("missing bundled module"); new Function(match[1]);
 const g=new Function("structuredClone",section+"\nreturn {de,vi,Di,mi,fe,ci,xi,Vt,Gi,ze,Ie,Vi,Xi,Wi,ri3Hint,ri3Trial,ri3GuardianPanel};")(clone);
 const assert=(ok,msg)=>{if(!ok)throw Error(msg)};
 const problems=[];let valid=0, campaignProofs=0;
 for(const l of g.de){
   const r=g.mi(l);
   if(g.vi(r).length||!g.fe(r).length)problems.push(l.id);else valid++;
   if(l.id%50===0&&g.Gi(l))campaignProofs++;
 }
 assert(!problems.length,"invalid opening boards: "+problems.join(","));
 const seeds=[1,2,3,4,9,12,37,50,101,212,585,913,1000,1414,4902,65001,980009,999999,3391478,10000000];
 let trials=0, upgradedHints=0, hintWin=0, hintTotal=0;let saved, guardian, phase2;
 for(const seed of seeds)for(const difficulty of [0,1,2]){
   const level=g.ri3Trial(seed,difficulty);
   assert(JSON.stringify(level)===JSON.stringify(g.ri3Trial(seed,difficulty)),"unstable trial seed");
   assert(level.goals[0][0].c!==level.goals[1][0].c,"same weakness");
   const proof=g.Gi(level);
   assert(proof?.moves.length,"no trial solution");
   const r=g.mi(level,"Guardian trial"), invalid=g.ri3GuardianPanel(r);
   assert(invalid.includes("Break the ward")&&invalid.includes("PHASE 1 / 2"),"missing phase 1 HUD");
   const before=JSON.stringify(r);
   assert(!g.xi(r,0,0)&&before===JSON.stringify(r),"invalid swap mutated state");
   for(const [a,b] of proof.moves){
     const originalRank=g.fe(r)[0];
     const prev=JSON.stringify(r), hint=g.ri3Hint(r);
     assert(hint&&g.ci(r,hint.a,hint.b)&&prev===JSON.stringify(r),"invalid or mutating hint");
     hintTotal++;if(hint.a!==originalRank.a||hint.b!==originalRank.b)upgradedHints++;
     assert(g.xi(r,a,b),"invalid proof");
     if(r.stage===1&&!phase2){
       assert(g.ri3GuardianPanel(r).includes("Strike the core"),"phase 2 missing");
       phase2=clone(r);
     }
   }
   assert(g.Vt(r)==="won","trial proof did not win");
   if(!guardian){guardian=r;saved=level;}
   const rh=g.mi(level,"Guardian trial");
   while(g.Vt(rh)==="playing"){const h=g.ri3Hint(rh);if(!h)break;g.xi(rh,h.a,h.b)}
   if(g.Vt(rh)==="won")hintWin++;
   trials++;
 }
 const save=g.ze();save.active=phase2;save.unlocked=26;save.stars={1:3};
 const cells=new Map(),storage={getItem:k=>cells.get(k)??null,setItem:(k,v)=>cells.set(k,v)};
 assert(g.Ie(save)&&g.Vi(storage,save),"could not save active trial");
 const restored=g.Xi(storage);
 assert(restored.unlocked===26&&restored.stars[1]===3&&JSON.stringify(restored.active)===JSON.stringify(phase2),"save did not round-trip");
 save.active=guardian; const beforeCoins=save.coins,beforeGems=save.gems;
 assert(g.Wi(save)?.coins===18&&save.gems===beforeGems+1&&save.coins===beforeCoins+18,"first reward incorrect");
 save.active=guardian;
 assert(g.Wi(save)?.coins===0&&save.coins===beforeCoins+18&&save.gems===beforeGems+1,"reward duplicated");
 const ranked=g.mi(saved,"Guardian trial");ranked.ticket="ranked";
 assert(g.ri3Hint(ranked)===null,"ranked hints leaked");
 assert(!g.ri3GuardianPanel(g.mi(saved)),"panel leaked into campaign");
 for (const seed of [0,1.1,10000001]) {let bad=false;try{g.ri3Trial(seed,1)}catch{bad=true}assert(bad,"invalid seed accepted");}
 assert(upgradedHints>0,"smart hint never changed the old ranking");
 return {campaignOpenings:valid,campaignGuardianProofs:campaignProofs,guardianTrialProofs:trials,hintCandidatesValidated:hintTotal,hintsChanged:upgradedHints,guardianTrialsWonUsingHintsOnly:hintWin,saveRoundTrip:true,firstRewardOnly:true,rankedHintsDisabled:true,bundleSyntax:true};
}

const html=readFileSync(process.argv[2]??new URL("../Relic-Isles-V3-Milestone-1.html",import.meta.url),"utf8");
console.log(JSON.stringify(runTests(html,structuredClone),null,2));

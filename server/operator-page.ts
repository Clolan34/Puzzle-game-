export const operatorHTML = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="dark"><title>Relic Isles · Local operator</title>
<link rel="stylesheet" href="/operator.css"><script src="/operator.js" defer></script></head>
<body><main><header><span>RELIC ISLES / OPERATIONS</span><h1>Expedition control</h1>
<p>Local operator console. No public publishing controls or player credentials are shown.</p></header>
<section id="signin"><h2>Connect an operator</h2><p>Use your individually provisioned operator token. It is held only in this tab’s memory.</p>
<form id="credential"><label>Operator token <input id="token" type="password" autocomplete="off" maxlength="47" required></label>
<button>Unlock console</button></form></section>
<p id="status" role="status" aria-live="polite"></p>
<div id="console" hidden>
<div class="bar"><b id="identity"></b><button type="button" id="reload">Refresh</button><button type="button" id="logout">Lock console</button></div>
<section><h2>Game server snapshot</h2><dl id="stats"></dl></section>
<section><h2>Public announcement</h2><p>Rendered as plain text. Publishing makes this content public on the game API.</p>
<div id="current-announcement"></div>
<form id="announcement" hidden><label>Title <input id="ann-title" maxlength="80" required></label>
<label>Message <textarea id="ann-body" maxlength="600" rows="4" required></textarea></label>
<label><input id="published" type="checkbox"> Publish announcement</label><button>Save announcement</button></form></section>
<section><h2>Server switches</h2><p>Pausing modes blocks new attempts, not score submissions already underway. Existing saves stay intact.</p><div id="flags"></div></section>
<section id="draft-section" hidden><h2>Level drafts</h2><p>Accepts exported Workshop JSON. Drafts are checked against the game engine and never replace packaged or ranked levels.</p>
<div id="draft-list" class="bar"></div>
<form id="draft-form"><label>Draft ID <input id="slug" maxlength="48" pattern="[a-z0-9][a-z0-9-]{1,47}" required></label>
<label>Workshop JSON <textarea id="draft-json" rows="9" maxlength="32000" required spellcheck="false"></textarea></label>
<p id="revision">New draft · revision 0</p><button>Validate and save draft</button></form></section>
<section id="audit-section" hidden><h2>Operator audit</h2><p>The most recent 100 authorized changes. No tokens, player names, or private save data.</p><ol id="audit"></ol></section>
</div></main></body></html>`;
export const operatorCSS = `
:root{font:16px system-ui,sans-serif;color:#f6f2d9;background:#101d2f;color-scheme:dark}*{box-sizing:border-box}
body{margin:0}main{max-width:880px;margin:auto;padding:24px 16px 60px}header{padding:16px 0}
header span,h2{color:#f9d784}header span{font-size:.74rem;letter-spacing:.13em}h1,h2,p{margin:0 0 12px}p{line-height:1.5}
section{background:#18283e;border:1px solid #38546a;border-radius:12px;padding:16px;margin:12px 0}
.bar{display:flex;align-items:center;flex-wrap:wrap;gap:9px}.bar b{margin-right:auto}.bar button{margin:4px 0}
form{display:grid;gap:9px}label{display:grid;gap:4px}
label:has(input[type=checkbox]){display:flex;align-items:center;gap:9px}
input,textarea,button{font:inherit}input,textarea{padding:7px 9px;width:100%;border:1px solid #537691;border-radius:8px;background:#152237;color:#fff9d9}
input[type=checkbox]{width:auto}button{display:inline-flex;width:max-content;max-width:100%;padding:7px 12px;min-height:40px;align-items:center;border:1px solid #97d2bf;border-radius:9px;background:#25625a;color:#fff6d4;cursor:pointer}
button:disabled{opacity:.48;cursor:default}button:focus-visible,input:focus-visible,textarea:focus-visible{outline:2px solid #e5cf6e;outline-offset:2px}
#status{color:#f9d784;min-height:1.4em}dl{display:grid;grid-template-columns:1fr max-content;gap:6px 12px;margin:0}dt,dd{margin:0}
#flags div{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:6px 0}
#current-announcement{white-space:pre-wrap;margin-bottom:8px;color:#ffe6ad}ol{padding-left:24px;font-size:.83rem;overflow-wrap:anywhere}.bar button,.bar b{overflow-wrap:anywhere}
[hidden]{display:none!important}
`;
export const operatorJS = String.raw`
"use strict";
const by=(id)=>document.getElementById(id);
let token="", identity=null, draftSlug="", draftRevision=0, busy=false;
const nameFor={accounts:"Accounts",registered:"Registered accounts",cloudSaves:"Cloud saves",scoredEntries:"Scored board entries",crews:"Active crews",openAttempts:"Open attempts",tournaments:"New weekly tournaments",friendChallenges:"New friend challenges",crewExpeditions:"New crew expeditions",cloudWrites:"Cloud save uploads"};
const make=(tag,text)=>{const n=document.createElement(tag);n.textContent=text;return n;};
const status=(text)=>{by("status").textContent=text;};
function lock(){
  token="";identity=null;draftSlug="";draftRevision=0;
  by("token").value="";by("signin").hidden=false;by("console").hidden=true;
  by("draft-json").value="";by("slug").value="";
  by("audit").replaceChildren();by("draft-list").replaceChildren();
  by("current-announcement").replaceChildren();by("ann-title").value="";by("ann-body").value="";
}
async function api(path,method="GET",body) {
  const response=await fetch("/operator/api/"+path,{method,cache:"no-store",redirect:"error",credentials:"omit",
    headers:{Authorization:"Bearer "+token,...(body===undefined?{}:{"Content-Type":"application/json"})},
    body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(8000)});
  const payload=await response.json();
  if(response.status===401)lock();
  if(!response.ok)throw Error(typeof payload.error==="string"?payload.error:"Request not completed.");
  return payload;
}
async function task(fn){
  if(busy)return;busy=true;
  try{await fn();}catch(e){status(e instanceof Error?e.message:"Request not completed.");}
  finally{busy=false;}
}
function renderFlags(flags){
  const rows=Object.entries(flags).map(([key,isEnabled])=>{
    const row=make("div", ""), label=make("span",(nameFor[key]||key)+" · "+(isEnabled?"Enabled":"Paused"));
    row.append(label);
    if(identity.role==="owner"){
      const button=make("button",isEnabled?"Pause":"Enable");
      button.setAttribute("aria-label",(isEnabled?"Pause ":"Enable ")+(nameFor[key]||key));
      button.type="button";
      button.onclick=()=>task(async()=>{
        const changed=await api("flag","PUT",{key,enabled:!isEnabled});
        renderFlags(changed.flags);await refreshAudit();status("Feature switch saved.");
      });
      row.append(button);
    }
    return row;
  });
  by("flags").replaceChildren(...rows);
}
async function refreshAudit(){
  if(identity.role!=="owner")return;
  const {rows}=await api("audit");
  by("audit").replaceChildren(...rows.map(r=>make("li",new Date(r.created).toLocaleString()+" · "+r.actor+" ("+r.role+") · "+r.operation+" · "+r.target)));
}
async function listDrafts(){
  if(identity.role==="viewer")return;
  const {drafts}=await api("drafts");
  by("draft-list").replaceChildren(...drafts.map(d=>{
    const b=make("button",d.slug+" · r"+d.revision);b.type="button";
    b.onclick=()=>task(async()=>{
      const loaded=await api("drafts/"+d.slug);
      draftSlug=loaded.slug;draftRevision=loaded.revision;
      by("slug").value=draftSlug;by("draft-json").value=JSON.stringify(loaded.draft,null,2);
      by("revision").textContent="Editing "+draftSlug+" · revision "+draftRevision;
      status("Loaded "+loaded.title+".");
    });
    return b;
  }));
}
async function load(){
  identity=await api("session");
  by("identity").textContent=identity.actor+" · "+identity.role;
  by("signin").hidden=true;by("console").hidden=false;
  by("announcement").hidden=identity.role==="viewer";
  by("draft-section").hidden=identity.role==="viewer";
  by("audit-section").hidden=identity.role!=="owner";
  const [stats,{announcement}]=await Promise.all([api("stats"),api("announcement")]);
  by("stats").replaceChildren(...Object.entries(stats).flatMap(([key,n])=>[make("dt",nameFor[key]||key),make("dd",String(n))]));
  by("current-announcement").replaceChildren(make("p",announcement?(announcement.published?"Published: ":"Unpublished: ")+announcement.title+"\n"+announcement.body:"No announcement."));
  by("ann-title").value=announcement?.title||"";by("ann-body").value=announcement?.body||"";by("published").checked=!!announcement?.published;
  renderFlags(identity.flags);
  await Promise.all([listDrafts(),refreshAudit()]);
}
by("credential").addEventListener("submit",(event)=>{event.preventDefault();void task(async()=>{
  token=by("token").value.trim();by("token").value="";
  await load();status("Operator console unlocked.");
});});
by("logout").onclick=()=>{if(!busy){lock();status("Console locked.");}};
by("reload").onclick=()=>task(async()=>{await load();status("Console refreshed.");});
by("announcement").addEventListener("submit",(event)=>{event.preventDefault();void task(async()=>{
  await api("announcement","PUT",{title:by("ann-title").value,body:by("ann-body").value,published:by("published").checked});
  await load();status("Announcement saved.");
});});
by("draft-form").addEventListener("submit",(event)=>{event.preventDefault();void task(async()=>{
  const slug=by("slug").value.trim();
  if(!/^[a-z0-9][a-z0-9-]{1,47}$/.test(slug))throw Error("Enter a valid lowercase draft ID.");
  const draft=JSON.parse(by("draft-json").value);
  const saved=await api("drafts/"+slug,"PUT",{draft,revision:slug===draftSlug?draftRevision:0});
  draftSlug=slug;draftRevision=saved.revision;
  by("revision").textContent="Editing "+draftSlug+" · revision "+draftRevision;
  await Promise.all([listDrafts(),refreshAudit()]);status("Validated level draft saved. It is not live.");
});});
`;

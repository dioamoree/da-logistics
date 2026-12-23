// "Mark all delivered" on the Assign packages page (today). One tap marks every package that is with a driver and still out
// as delivered, written exactly like the tracker editor's "Delivered" (trackedit.js): intake/<date>.pk[t] = {...pk, dl:{at,by}}.
// Still out = has a driver (d), not "Not picked up by us" (np), not already delivered (dl, or pkgs.js says delivered),
// no not-delivered / returned report, not taken off a driver. All of them, or one driver's, from a confirm sheet with the
// per-driver breakdown. One DA.merge. Undo for 30 seconds puts back only the packages this tap changed (and only if nobody
// changed them since). Team only (the CEO app); Firestore rules allow intake writes to the team only.
// window.DAMARK = {list, open, close, confirm, undo, state}
(function(){'use strict';
const A=()=>window.DA,S=()=>window.DA.S,E=s=>window.DA.esc(String(s==null?'':s));
const UNDO_MS=30000,OWNN={'own:konnor':'Konnor','own:bryan':'Bryan'};
const me=()=>{const u=A().user;return (u&&u.email)||''};
const today=()=>A().today();
const st={open:false,dt:'',only:'',undo:null,busy:false};
const drv=id=>(S().drivers||[]).find(d=>d.id===id);
const first=id=>OWNN[id]||(drv(id)?String(drv(id).name).split(' ')[0]:'Unknown driver');
function intakeOf(dt){const r=(S().intake||[]).find(x=>x.id===dt),o={};if(r&&r.pk)for(const [t,v] of Object.entries(r.pk))if(v)o[t]=v;return o}
function undOpen(t){return (S().undeliv||[]).some(u=>u&&u.tracking===t&&u.status!=='mistake')}
// Every package still out today, grouped by driver (most first).
function list(dt){dt=dt||today();const IN=intakeOf(dt),P=window.DAPKG&&DAPKG.day&&DAPKG.statusOf?(()=>{try{return DAPKG.day(dt)}catch(e){return null}})():null;
 const out=Object.entries(IN).filter(([t,v])=>{if(!v.d||v.np||v.dl||undOpen(t))return false;
  if(P&&P[t]){try{const k=DAPKG.statusOf(P[t]).k;if(['delivered','und','returned','np'].includes(k))return false}catch(e){}}return true});
 const by={};out.forEach(([t,v])=>(by[v.d]=by[v.d]||[]).push(t));
 const groups=Object.entries(by).map(([id,ts])=>({id,first:first(id),ts})).sort((a,b)=>b.ts.length-a.ts.length||a.first.localeCompare(b.first));
 return{dt,n:out.length,groups}}
const CSS=`
.mago{display:flex;align-items:center;justify-content:center;gap:8px;width:100%;min-height:52px;margin:0 0 12px;border-radius:16px;cursor:pointer;border:1px solid rgba(143,227,168,.45);background:rgba(143,227,168,.08);color:#bff0cd;font:700 16px/1.15 'Space Grotesk',Inter,sans-serif}
.mago svg{flex:none}.mago small{font:600 13.5px Inter,sans-serif;opacity:.8}.mago[aria-disabled=true]{border:1px dashed #3a3a3a;background:#141414;color:#8d877b;cursor:default}
.manote{margin:-6px 0 12px;color:#a8a29a;font-size:13px;text-align:center}
.maov{position:fixed;inset:0;z-index:2147483000;background:rgba(0,0,0,.72);backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);display:flex;align-items:flex-end;justify-content:center;color:#f5f1e6;font:16px/1.4 Inter,-apple-system,system-ui,sans-serif}
.mash{width:100%;max-width:560px;max-height:calc(100% - env(safe-area-inset-top) - 18px);overflow:auto;box-sizing:border-box;background:linear-gradient(180deg,#141a15,#0e0e0e 160px);border:1px solid rgba(143,227,168,.35);border-bottom:0;border-radius:24px 24px 0 0;padding:18px 16px calc(18px + env(safe-area-inset-bottom));box-shadow:0 -20px 60px rgba(0,0,0,.6);animation:maup .22s ease-out}
@keyframes maup{from{transform:translateY(24px);opacity:.4}}
@media (min-width:700px){.maov{align-items:center}.mash{border-radius:24px;border-bottom:1px solid rgba(143,227,168,.35)}}
html.uxT2 .mash{zoom:1.22}
.mash .mak{font:700 12px/1 Inter,sans-serif;letter-spacing:.14em;text-transform:uppercase;color:#a8a29a;margin:0 0 6px}
.mash h2{margin:0;font:700 22px/1.2 'Space Grotesk',Inter,sans-serif;color:#bff0cd}.mash p.man{margin:6px 0 12px;color:#bdb6a8;font-size:15px}
.marow{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:6px 10px;align-items:center;padding:10px 12px;border-radius:16px;background:#151515;border:1px solid #262626;margin:0 0 8px}
.marow.on{border-color:rgba(143,227,168,.6);background:rgba(143,227,168,.07)}
.marow b{font-size:17px}.marow small{display:block;color:#a8a29a;font-size:13px;margin-top:2px}.marow .man2{font:700 20px/1 'Space Grotesk',Inter,sans-serif;color:#bff0cd;font-variant-numeric:tabular-nums}
.marow button{grid-column:1/-1;min-height:44px;border-radius:12px;border:1px solid #333;background:transparent;color:#cfc8bb;font:600 14.5px Inter,sans-serif;cursor:pointer}
.mabtns{display:flex;gap:8px;margin-top:12px;position:sticky;bottom:0;padding-top:8px;background:linear-gradient(180deg,transparent,#0e0e0e 30%)}
.mabtn{min-height:54px;padding:0 18px;border-radius:16px;border:1px solid #3a3a3a;background:#1a1a1a;color:#f5f1e6;font-weight:700;font-size:16px;cursor:pointer}
.mabtn.go{flex:1;border:0;background:linear-gradient(180deg,#9be6b0,#4fae6c);color:#08140b}.mabtn[disabled]{opacity:.45;cursor:default}
.mamsg{margin:0 0 10px;padding:10px 12px;border-radius:12px;background:rgba(229,83,75,.12);border:1px solid rgba(229,83,75,.5);color:#ffb0a8;font-size:15px}
.maundo{position:fixed;left:12px;right:12px;margin:0 auto;max-width:520px;bottom:calc(env(safe-area-inset-bottom) + 86px);z-index:2147482990;display:flex;gap:10px;align-items:center;padding:8px 8px 8px 16px;border-radius:999px;background:#1d1d1d;border:1px solid rgba(143,227,168,.55);box-shadow:0 10px 30px rgba(0,0,0,.55);color:#f5f1e6;font:600 15px Inter,sans-serif}
.maundo span{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.maundo button{min-height:44px;padding:0 18px;border-radius:999px;border:0;background:linear-gradient(180deg,#e3c25a,#b8901f);color:#111;font-weight:700;font-size:15px;cursor:pointer}
html.uxT2 .maundo{zoom:1.22}
@media (prefers-reduced-motion:reduce){.mash{animation:none}}`;
function css(){if(document.getElementById('maCss'))return;const s=document.createElement('style');s.id='maCss';s.textContent=CSS;document.head.appendChild(s)}
const ICON='<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M3 7.5 12 3l9 4.5v9L12 21l-9-4.5z"/><path d="m8.5 12 2.5 2.5 4.5-5"/></svg>';
const pl=(n,a,b)=>n+' '+(n===1?a:b);
// Button under "Copy list for client" on the Assign page.
function mountBtn(){const root=document.getElementById('asRoot');if(!root)return;css();const copy=root.querySelector('#asCopy');if(!copy)return;
 let w=root.querySelector('#maWrap');if(!w){w=document.createElement('div');w.id='maWrap';copy.after(w)}
 const L=list(),h=L.n?`<button type="button" class="mago" id="maGo" data-ma="open">${ICON}<span>Mark all delivered <small>${pl(L.n,'package','packages')} out · ${pl(L.groups.length,'driver','drivers')}</small></span></button>`
  :`<button type="button" class="mago" id="maGo" aria-disabled="true" data-ma="none">${ICON}<span>Mark all delivered</span></button><p class="manote" id="maNote">Nothing is out with a driver right now.</p>`;
 if(w.dataset.h!==h){w.dataset.h=h;w.innerHTML=h}}
function open(only){css();st.open=true;st.only=only||'';st.dt=today();let ov=document.getElementById('maOv');
 if(!ov){ov=document.createElement('div');ov.id='maOv';ov.className='maov';ov.setAttribute('role','dialog');ov.setAttribute('aria-modal','true');ov.setAttribute('aria-labelledby','maH');document.documentElement.appendChild(ov)}
 render();setTimeout(()=>{const b=document.querySelector('#maOv [data-ma=go]');if(b)b.focus({preventScroll:true})},30)}
function close(){st.open=false;const ov=document.getElementById('maOv');if(ov)ov.remove()}
function render(msg){const ov=document.getElementById('maOv');if(!ov||!st.open)return;const L=list(st.dt),G=st.only?L.groups.filter(g=>g.id===st.only):L.groups,n=G.reduce((a,g)=>a+g.ts.length,0);
 if(st.only&&!G.length)st.only='';
 ov.innerHTML=`<div class="mash"><p class="mak">Assign packages · today</p><h2 id="maH">${n?`Mark ${pl(n,'package','packages')} delivered?`:'Nothing to mark'}</h2>
 <p class="man">${st.only&&G.length?`Only ${E(G[0].first)}'s packages that are still out.`:n?'Every package that is with a driver and still out. Not-delivered reports and returns are left alone.':'Nothing is out with a driver right now.'}</p>
 ${msg?`<div class="mamsg" role="alert">${E(msg)}</div>`:''}
 ${(st.only?G:L.groups).map(g=>`<div class="marow${st.only===g.id?' on':''}"><div><b>${E(g.first)}</b><small>${pl(g.ts.length,'package','packages')} out</small></div><span class="man2">${g.ts.length}</span>
  ${L.groups.length>1&&!st.only?`<button type="button" data-ma="only" data-id="${E(g.id)}">Mark only ${E(g.first)}'s delivered</button>`:''}</div>`).join('')}
 ${st.only&&L.groups.length>1?`<button type="button" class="mabtn" data-ma="all" style="width:100%;margin:0 0 4px">Show all drivers (${L.n})</button>`:''}
 <div class="mabtns"><button type="button" class="mabtn" data-ma="x">Cancel</button><button type="button" class="mabtn go" data-ma="go"${n&&!st.busy?'':' disabled'}>${st.busy?'Saving…':n?`Mark ${n} delivered`:'Nothing to mark'}</button></div></div>`}
async function confirm(){if(st.busy)return false;const dt=st.dt||today(),L=list(dt),G=st.only?L.groups.filter(g=>g.id===st.only):L.groups,IN=intakeOf(dt),now=Date.now(),em=me(),pk={},prev={};
 G.forEach(g=>g.ts.forEach(t=>{const cur=IN[t];if(!cur)return;prev[t]={...cur};pk[t]={...cur,dl:{at:now,by:em}}}));
 const ts=Object.keys(pk);if(!ts.length){render('Nothing is out anymore.');return false}
 st.busy=true;render();let ok=false;try{ok=(await A().merge('intake/'+dt,{date:dt,pk}))!==false}catch(e){ok=false}st.busy=false;
 if(!ok){render("Not saved. Check your connection and try again.");return false}
 st.undo={dt,prev,at:now,n:ts.length,k:new Set(ts.map(t=>pk[t].d)).size};close();undoBar();refresh();return true}
async function undo(){const u=st.undo;if(!u||Date.now()-u.at>UNDO_MS){st.undo=null;undoBar();return false}
 const IN=intakeOf(u.dt),pk={};Object.entries(u.prev).forEach(([t,v])=>{const c=IN[t];if(c&&c.dl&&c.dl.at===u.at)pk[t]={...c,dl:null}});
 st.undo=null;undoBar();if(!Object.keys(pk).length){try{A().toast('Those packages were already changed.')}catch(e){}return false}
 let ok=false;try{ok=(await A().merge('intake/'+u.dt,{date:u.dt,pk}))!==false}catch(e){}
 try{A().toast(ok?'Undone: back to out for delivery':'Undo not saved. Check your connection.')}catch(e){}refresh();return ok}
function undoBar(){let el=document.getElementById('maUndo');const x=st.undo,live=x&&Date.now()-x.at<UNDO_MS;
 if(!live){if(el)el.remove();clearInterval(undoBar.t);undoBar.t=0;if(x)st.undo=null;return}css();
 if(!el){el=document.createElement('div');el.id='maUndo';el.className='maundo';el.setAttribute('role','status');document.documentElement.appendChild(el)}
 const s=Math.ceil((UNDO_MS-(Date.now()-x.at))/1000);el.innerHTML=`<span>${pl(x.n,'package','packages')} marked delivered · ${s}s</span><button type="button" data-ma="undo">Undo</button>`;
 if(!undoBar.t)undoBar.t=setInterval(undoBar,1000)}
function refresh(){try{mountBtn();if(window.DAASSIGN&&DAASSIGN.render)DAASSIGN.render(true)}catch(e){}}
document.addEventListener('click',e=>{const b=e.target.closest('[data-ma]');if(!b)return;const a=b.dataset.ma;
 if(a==='open'){e.preventDefault();open();return}if(a==='none'){e.preventDefault();try{A().toast('Nothing is out with a driver right now.')}catch(x){}return}
 if(a==='x'){close();return}if(a==='only'){st.only=b.dataset.id||'';render();return}if(a==='all'){st.only='';render();return}
 if(a==='go'){confirm();return}if(a==='undo'){undo();return}});
document.addEventListener('click',e=>{if(e.target&&e.target.id==='maOv')close()});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&st.open)close()});
function start(){(window.DA_RENDER=window.DA_RENDER||[]).push(v=>{if(v==='assign')mountBtn();if(st.open)render()});if(A().view==='assign')mountBtn()}
window.DAMARK={list,open,close,confirm,undo,state:st};
(function wait(n){if(window.DA&&window.DA.S)start();else if(n<200)setTimeout(()=>wait(n+1),50)})(0);
})();

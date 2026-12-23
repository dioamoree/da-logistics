// "Mark all delivered" on the Assign packages page (today). One tap marks every package that is with a driver and still out
// as delivered, written exactly like the tracker editor's "Delivered" (trackedit.js): intake/<date>.pk[t] = {...pk, dl:{at,by}}.
// Still out = has a driver (d), not "Not picked up by us" (np), not already delivered (dl, or pkgs.js says delivered),
// no not-delivered / returned report, not taken off a driver. All of them, or one driver's, from a confirm sheet with the
// per-driver breakdown. One DA.merge. Undo for 30 seconds puts back only the packages this tap changed (and only if nobody
// changed them since). Team only (the CEO app); Firestore rules allow intake writes to the team only.
// Shared with the Packages tracker (pkgbulk.js): skipWhy / plan / openFor(items) / write — same write, same confirm sheet,
// same 30s undo for a hand-picked selection (any day), so there is one copy of the mark-delivered logic.
// window.DAMARK = {list, plan, skipWhy, WHY, open, openFor, close, confirm, undo, write, css, state}
(function(){'use strict';
const A=()=>window.DA,S=()=>window.DA.S,E=s=>window.DA.esc(String(s==null?'':s));
const UNDO_MS=30000,OWNN={'own:konnor':'Konnor','own:bryan':'Bryan'};
const me=()=>{const u=A().user;return (u&&u.email)||''};
const today=()=>A().today();
const st={open:false,dt:'',only:'',items:null,src:'',cb:null,undo:null,busy:false};
const drv=id=>(S().drivers||[]).find(d=>d.id===id);
const first=id=>OWNN[id]||(drv(id)?String(drv(id).name).split(' ')[0]:'Unknown driver');
function intakeOf(dt){const r=(S().intake||[]).find(x=>x.id===dt),o={};if(r&&r.pk)for(const [t,v] of Object.entries(r.pk))if(v)o[t]=v;return o}
function undOf(t){return (S().undeliv||[]).find(u=>u&&u.tracking===t&&u.status!=='mistake')}
const WHY={gone:"not on that day's list",np:'not picked up by us',delivered:'already delivered',und:'open not-delivered report',returned:'returned to the warehouse',nodriver:'not with a driver'};
function pday(dt){if(!(window.DAPKG&&DAPKG.day&&DAPKG.statusOf))return null;try{return DAPKG.day(dt)}catch(e){return null}}
// Why a package can't be marked delivered ('' = it can): with a driver, still out, not np / delivered / not-delivered / removed.
function skipWhy(t,dt,IN,P){IN=IN||intakeOf(dt);const v=IN[t];if(!v)return'gone';if(v.np)return'np';if(v.dl)return'delivered';
 const u=undOf(t);if(u){const k=u.status||'open';return k==='returned'?'returned':(k==='redelivered'||k==='resolved')?'delivered':'und'}
 if(!v.d)return'nodriver';P=P===undefined?pday(dt):P;
 if(P&&P[t]){try{const k=DAPKG.statusOf(P[t]).k;if(k==='delivered')return'delivered';if(k==='und')return'und';if(k==='returned')return'returned';if(k==='np')return'np'}catch(e){}}return''}
function group(ts){const by={};ts.forEach(x=>(by[x.d]=by[x.d]||[]).push(x));
 return Object.entries(by).map(([id,L])=>({id,first:first(id),ts:L.map(x=>x.t),items:L})).sort((a,b)=>b.ts.length-a.ts.length||a.first.localeCompare(b.first))}
// Every package still out on a day, grouped by driver (most first).
function list(dt){dt=dt||today();const IN=intakeOf(dt),P=pday(dt);
 const out=Object.keys(IN).filter(t=>!skipWhy(t,dt,IN,P)).map(t=>({t,dt,d:IN[t].d}));
 return{dt,n:out.length,groups:group(out)}}
// A hand-picked selection [{t,dt}] → what can be marked (by driver) and what is skipped (by reason).
function plan(items){const seen=new Set(),ok=[],skip={},cache={};let skipN=0;
 (items||[]).forEach(x=>{if(!x||!x.t||!x.dt)return;const key=x.t+'|'+x.dt;if(seen.has(key))return;seen.add(key);
  const c=cache[x.dt]||(cache[x.dt]={IN:intakeOf(x.dt),P:pday(x.dt)}),w=skipWhy(x.t,x.dt,c.IN,c.P);
  if(w){skip[w]=(skip[w]||0)+1;skipN++}else ok.push({t:x.t,dt:x.dt,d:c.IN[x.t].d})});
 return{n:ok.length,items:ok,groups:group(ok),skip,skipN,total:seen.size}}
// "3 skipped: 2 already delivered, 1 not with a driver"
function skipLine(P){if(!P.skipN)return'';const r=Object.entries(P.skip).sort((a,b)=>b[1]-a[1]);
 return P.skipN+' skipped: '+(r.length===1?WHY[r[0][0]]:r.map(([k,n])=>n+' '+WHY[k]).join(', '))}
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
.mabtn.go{flex:1;width:auto;font-size:16px;line-height:1.2;padding:0 18px;border:0;background:linear-gradient(180deg,#9be6b0,#4fae6c);color:#08140b}.mabtn[disabled]{opacity:.45;cursor:default}
.maskip{margin:0 0 12px;padding:10px 12px;border-radius:12px;background:rgba(212,175,55,.08);border:1px solid rgba(212,175,55,.4);color:#f3d77a;font-size:15px}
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
function sheetEl(){let ov=document.getElementById('maOv');
 if(!ov){ov=document.createElement('div');ov.id='maOv';ov.className='maov';ov.setAttribute('role','dialog');ov.setAttribute('aria-modal','true');ov.setAttribute('aria-labelledby','maH');document.documentElement.appendChild(ov)}return ov}
// open(only) = the Assign page (today). open(only,{dt,src}) = another day (Packages tracker).
function open(only,o){o=o||{};css();st.open=true;st.only=only||'';st.items=null;st.cb=o.done||null;st.dt=o.dt||today();st.src=o.src||'Assign packages · today';st.ret=document.activeElement;sheetEl();
 render();setTimeout(()=>{const b=document.querySelector('#maOv [data-ma=go]');if(b)b.focus({preventScroll:true})},30)}
// A hand-picked selection from the Packages tracker: [{t,dt}].
function openFor(items,o){o=o||{};css();st.open=true;st.only='';st.items=(items||[]).slice();st.cb=o.done||null;st.dt=o.dt||today();st.src=o.src||'Package tracker · selected';st.ret=document.activeElement;sheetEl();
 render();setTimeout(()=>{const b=document.querySelector('#maOv [data-ma=go]:not([disabled])')||document.querySelector('#maOv [data-ma=x]');if(b)b.focus({preventScroll:true})},30)}
function close(){st.open=false;st.items=null;const ov=document.getElementById('maOv');if(ov)ov.remove();const r=st.ret;st.ret=null;if(r&&r.isConnected&&r.focus)try{r.focus({preventScroll:true})}catch(e){}}
const rowH=(g,btn)=>`<div class="marow${st.only===g.id?' on':''}"><div><b>${E(g.first)}</b><small>${pl(g.ts.length,'package','packages')} out</small></div><span class="man2">${g.ts.length}</span>${btn||''}</div>`;
const btns=(n)=>`<div class="mabtns"><button type="button" class="mabtn" data-ma="x">Cancel</button><button type="button" class="mabtn go" data-ma="go"${n&&!st.busy?'':' disabled'}>${st.busy?'Saving…':n?`Mark ${n} delivered`:'Nothing to mark'}</button></div>`;
function render(msg){const ov=document.getElementById('maOv');if(!ov||!st.open)return;
 if(st.items){const P=plan(st.items),n=P.n,sk=skipLine(P);
  ov.innerHTML=`<div class="mash"><p class="mak">${E(st.src)}</p><h2 id="maH">${n?`Mark ${pl(n,'package','packages')} delivered?`:'Nothing to mark'}</h2>
  <p class="man">${pl(P.total,'package','packages')} selected. ${n?(n===P.total?(n===1?'It is out with a driver.':'All of them are out with a driver.'):`${n} ${n===1?'is':'are'} out with a driver.`):'None of them are out with a driver.'}</p>
  ${sk?`<div class="maskip" role="note" data-maskip>${E(sk)}</div>`:''}${msg?`<div class="mamsg" role="alert">${E(msg)}</div>`:''}
  ${P.groups.map(g=>rowH(g)).join('')}${btns(n)}</div>`;return}
 const L=list(st.dt),G=st.only?L.groups.filter(g=>g.id===st.only):L.groups,n=G.reduce((a,g)=>a+g.ts.length,0);
 if(st.only&&!G.length)st.only='';
 ov.innerHTML=`<div class="mash"><p class="mak">${E(st.src)}</p><h2 id="maH">${n?`Mark ${pl(n,'package','packages')} delivered?`:'Nothing to mark'}</h2>
 <p class="man">${st.only&&G.length?`Only ${E(G[0].first)}'s packages that are still out.`:n?'Every package that is with a driver and still out. Not-delivered reports and returns are left alone.':'Nothing is out with a driver right now.'}</p>
 ${msg?`<div class="mamsg" role="alert">${E(msg)}</div>`:''}
 ${(st.only?G:L.groups).map(g=>rowH(g,L.groups.length>1&&!st.only?`<button type="button" data-ma="only" data-id="${E(g.id)}">Mark only ${E(g.first)}'s delivered</button>`:'')).join('')}
 ${st.only&&L.groups.length>1?`<button type="button" class="mabtn" data-ma="all" style="width:100%;margin:0 0 4px">Show all drivers (${L.n})</button>`:''}
 ${btns(n)}</div>`}
// The one write: dl:{at,by} on intake/<date>.pk[t], one DA.merge per day (one for a single day). Undo for 30s.
// Returns {ok, n}. Packages that aren't there anymore are left out.
async function write(T){const now=Date.now(),em=me(),by={},prev={};
 (T||[]).forEach(({t,dt})=>{const cur=intakeOf(dt)[t];if(!cur)return;(by[dt]=by[dt]||{})[t]={...cur,dl:{at:now,by:em}};(prev[dt]=prev[dt]||{})[t]={...cur}});
 const dts=Object.keys(by),done={};let ok=true,n=0;
 for(const dt of dts){let r=false;try{r=(await A().merge('intake/'+dt,{date:dt,pk:by[dt]}))!==false}catch(e){r=false}if(r){done[dt]=prev[dt];n+=Object.keys(by[dt]).length}else ok=false}
 if(n){const ds=new Set();Object.entries(done).forEach(([dt,o])=>Object.keys(o).forEach(t=>ds.add(by[dt][t].d)));st.undo={prev:done,at:now,n,k:ds.size};undoBar()}
 return{ok:ok&&n>0,n,partial:!ok&&n>0}}
async function confirm(){if(st.busy)return false;const dt=st.dt||today();let T;
 if(st.items)T=plan(st.items).items;else{const L=list(dt),G=st.only?L.groups.filter(g=>g.id===st.only):L.groups;T=[];G.forEach(g=>g.ts.forEach(t=>T.push({t,dt})))}
 if(!T.length){render('Nothing is out anymore.');return false}
 st.busy=true;render();const r=await write(T);st.busy=false;
 if(!r.n){render("Not saved. Check your connection and try again.");return false}
 const cb=st.cb;close();if(r.partial)try{A().toast('Some days were not saved. Check your connection.')}catch(e){}
 try{cb&&cb(r)}catch(e){}refresh();return true}
async function undo(){const u=st.undo;if(!u||Date.now()-u.at>UNDO_MS){st.undo=null;undoBar();return false}
 const by={};Object.entries(u.prev).forEach(([dt,o])=>{const IN=intakeOf(dt);Object.keys(o).forEach(t=>{const c=IN[t];if(c&&c.dl&&c.dl.at===u.at)(by[dt]=by[dt]||{})[t]={...c,dl:null}})});
 st.undo=null;undoBar();if(!Object.keys(by).length){try{A().toast('Those packages were already changed.')}catch(e){}return false}
 let ok=true;for(const [dt,pk] of Object.entries(by)){let r=false;try{r=(await A().merge('intake/'+dt,{date:dt,pk}))!==false}catch(e){}if(!r)ok=false}
 try{A().toast(ok?'Undone: back to out for delivery':'Undo not saved. Check your connection.')}catch(e){}refresh();return ok}
function undoBar(){let el=document.getElementById('maUndo');const x=st.undo,live=x&&Date.now()-x.at<UNDO_MS;
 if(!live){if(el)el.remove();clearInterval(undoBar.t);undoBar.t=0;if(x)st.undo=null;return}css();
 if(!el){el=document.createElement('div');el.id='maUndo';el.className='maundo';el.setAttribute('role','status');document.documentElement.appendChild(el)}
 const s=Math.ceil((UNDO_MS-(Date.now()-x.at))/1000);el.innerHTML=`<span>${pl(x.n,'package','packages')} marked delivered · ${s}s</span><button type="button" data-ma="undo">Undo</button>`;
 if(!undoBar.t)undoBar.t=setInterval(undoBar,1000)}
function refresh(){try{mountBtn();if(A().view==='assign'){if(window.DAASSIGN&&DAASSIGN.render)DAASSIGN.render(true)}else A().paint()}catch(e){}}
document.addEventListener('click',e=>{const b=e.target.closest('[data-ma]');if(!b)return;const a=b.dataset.ma;
 if(a==='open'){e.preventDefault();open();return}if(a==='none'){e.preventDefault();try{A().toast('Nothing is out with a driver right now.')}catch(x){}return}
 if(a==='x'){close();return}if(a==='only'){st.only=b.dataset.id||'';render();return}if(a==='all'){st.only='';render();return}
 if(a==='go'){confirm();return}if(a==='undo'){undo();return}});
document.addEventListener('click',e=>{if(e.target&&e.target.id==='maOv')close()});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&st.open){e.stopPropagation();close()}},true);
function start(){(window.DA_RENDER=window.DA_RENDER||[]).push(v=>{if(v==='assign')mountBtn();if(st.open)render()});if(A().view==='assign')mountBtn()}
window.DAMARK={list,plan,skipWhy,skipLine,WHY,open,openFor,close,confirm,undo,write,css,state:st};
(function wait(n){if(window.DA&&window.DA.S)start();else if(n<200)setTimeout(()=>wait(n+1),50)})(0);
})();

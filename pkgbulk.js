// Bulk "mark delivered" in the Packages tracker (team only, CEO app).
// - "Mark all out-for-delivery as delivered" for the tracker's day: markall.js's confirm sheet (per-driver breakdown) for that day.
// - "Select" mode: checkboxes on the open driver lists, tracker search results and Find-a-package results,
//   "Select all in this list", select by handwritten number range ("#500–540", parsed by DAPKG.parseRange), a count chip,
//   and a sticky bar with "Mark delivered (N)". Packages that can't be marked (already delivered, not picked up by us,
//   open not-delivered report, not with a driver) are skipped and named in the confirm sheet ("3 skipped: already delivered").
// All writes, the confirm sheet and the 30s undo are markall.js (DAMARK.openFor / DAMARK.open) — one copy of the logic.
// window.DAPKBULK = {deco, state, sel, toggle, selectRange, selectList, exit}
(function(){'use strict';
const A=()=>window.DA,S=()=>window.DA.S,E=s=>window.DA.esc(String(s==null?'':s)),$=s=>document.querySelector(s);
const st={on:false,sel:new Map(),rq:'',msg:'',mk:''};
const pl=(n,a,b)=>n+' '+(n===1?a:b);
const day=()=>{const i=$('#pkDate');return (i&&i.value)||A().today()};
const nice=d=>{try{return A().nice(d)}catch(e){return d}};
const team=()=>!!(A()&&A().user);
const SVG=(p,w)=>`<svg viewBox="0 0 24 24" width="${w||20}" height="${w||20}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${p}</svg>`;
const I_BOX=SVG('<path d="M3 7.5 12 3l9 4.5v9L12 21l-9-4.5z"/><path d="m8.5 12 2.5 2.5 4.5-5"/>');
const I_SEL=SVG('<rect x="3.5" y="3.5" width="17" height="17" rx="4"/><path d="m8 12 3 3 5-6"/>',18);
const I_CK='<svg class="pbckv" viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false"><rect x="2.5" y="2.5" width="19" height="19" rx="5" fill="none" stroke="currentColor" stroke-width="2"/><path d="m7.5 12.5 3 3 6-7" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const CSS=`
.pbbar{margin:0 0 10px;display:flex;flex-direction:column;gap:8px}
.pbone{display:flex;align-items:center;justify-content:center;gap:8px;width:100%;min-height:52px;padding:6px 12px;border-radius:16px;cursor:pointer;border:1px solid rgba(143,227,168,.45);background:rgba(143,227,168,.08);color:#bff0cd;font:700 15.5px/1.2 'Space Grotesk',Inter,sans-serif;text-align:center}
.pbone svg{flex:none}.pbone small{display:block;font:600 13px Inter,sans-serif;opacity:.8;margin-top:2px}.pbone[aria-disabled=true]{border:1px dashed #3a3a3a;background:#141414;color:#8d877b;cursor:default}
.pbrow{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
.pbsel,.pbsm{display:inline-flex;align-items:center;gap:6px;min-height:44px;padding:0 14px;border-radius:999px;border:1px solid rgba(212,175,55,.45);background:transparent;color:#f3d77a;font:700 14.5px Inter,sans-serif;cursor:pointer}
.pbsel[aria-pressed=true]{background:linear-gradient(180deg,#f3d77a,#d4af37);color:#111;border-color:transparent}
.pbsm{border-color:#3a3a3a;color:#cfc8bb;font-weight:600}
.pbcnt{display:inline-flex;align-items:center;min-height:32px;padding:0 12px;border-radius:999px;background:rgba(212,175,55,.14);border:1px solid rgba(212,175,55,.45);color:#f3d77a;font:700 14px 'Space Grotesk',Inter,sans-serif;font-variant-numeric:tabular-nums}
.pbrng{display:flex;flex-wrap:wrap;gap:8px;align-items:center}.pbrng label{flex:1 1 100%;font:600 13px Inter,sans-serif;color:#a8a29a;margin:0}
.pbrng input{flex:1 1 140px;min-width:0;min-height:44px;font-size:17px}
.pbmsg{margin:0;font-size:14px;color:#bff0cd}.pbmsg.bad{color:#ffb0a8}.pbmsg:empty{display:none}
.pbhint{margin:0;font-size:13px;color:#a8a29a}
.pbla{display:flex;margin:6px 0 4px}.pbla .pbsm{min-height:40px}
#scanCard.pbon .sclist2 .pkrow{grid-template-columns:26px 72px minmax(0,1fr)}
#scanCard .sclist2 .pbck,.pbck{display:inline-flex;align-items:center;justify-content:center;width:26px;height:26px;padding:0;border:0;border-radius:0;background:none;color:#8d877b}.pbck svg{flex:none}.pbck .pbckv path{opacity:0}
#scanCard .sclist2 [aria-checked=true] .pbck,[aria-checked=true] .pbck,[aria-checked=true].pbrck{color:#f3d77a}[aria-checked=true] .pbck .pbckv path,[aria-checked=true].pbrck .pbckv path{opacity:1}
#scanCard.pbon .sclist2 [aria-checked=true]{border-color:rgba(212,175,55,.7)!important;background:rgba(212,175,55,.09)!important}
.pbrck{display:inline-flex;align-items:center;gap:8px;min-height:44px;padding:0 12px 0 8px;margin:0 0 4px;border-radius:12px;border:1px solid #333;background:transparent;color:#a8a29a;font:600 14px Inter,sans-serif;cursor:pointer}
.pbrck[aria-checked=true]{border-color:rgba(212,175,55,.7);background:rgba(212,175,55,.09);color:#f3d77a}
.pbbar button:focus-visible,.pbla button:focus-visible,.pbrck:focus-visible,#scanCard.pbon [role=checkbox]:focus-visible,.pbact button:focus-visible{outline:2px solid #f3d77a;outline-offset:2px}
.pbact{position:fixed;left:12px;right:12px;margin:0 auto;max-width:560px;bottom:calc(env(safe-area-inset-bottom) + 86px);z-index:2147482980;display:flex;flex-wrap:wrap;gap:8px;align-items:center;box-sizing:border-box;padding:10px;border-radius:20px;background:linear-gradient(180deg,#1d170b,#0e0d0a);border:1px solid rgba(212,175,55,.55);box-shadow:0 12px 34px rgba(0,0,0,.6);color:#f5f1e6;font:15px/1.3 Inter,-apple-system,system-ui,sans-serif}
.pbat{flex:1 1 150px;min-width:0;padding:0 4px}.pbat b{display:block;font:700 16px 'Space Grotesk',Inter,sans-serif;color:#f3d77a}.pbat small{display:block;color:#a8a29a;font-size:13px;overflow-wrap:anywhere}
.pbact .pbx{min-height:48px;padding:0 14px;border-radius:14px;border:1px solid #3a3a3a;background:#1a1a1a;color:#f5f1e6;font:700 15px Inter,sans-serif;cursor:pointer}
.pbact .pbgo{display:inline-flex;align-items:center;justify-content:center;gap:6px;flex:1 1 170px;min-height:48px;padding:0 14px;border-radius:14px;border:0;background:linear-gradient(180deg,#f3d77a,#d4af37);color:#111;font:700 15.5px Inter,sans-serif;cursor:pointer}
.pbact .pbgo[disabled]{opacity:.45;cursor:default}
html.uxT2 .pbact{zoom:1.22}
html.pbOn section[data-view=packages]{padding-bottom:170px}`;
function css(){if(document.getElementById('pbCss'))return;const s=document.createElement('style');s.id='pbCss';s.textContent=CSS;document.head.appendChild(s)}
// ---------- selection
const K=(t,dt)=>t+'|'+dt;
function latestDay(t){let best='';(S().intake||[]).forEach(r=>{if(r&&r.pk&&r.pk[t]&&/^\d{4}-\d{2}-\d{2}$/.test(r.id)&&r.id>best)best=r.id});return best}
// The package a tracker element stands for: {t,dt} or null.
function itemOf(el){if(!el)return null;const o=el.dataset.trkopen||el.dataset.pbk||'';if(o){const [t,dt]=o.split('|');return t&&dt?{t,dt}:null}
 if(el.dataset.pkpick)return{t:el.dataset.pkpick,dt:day()};return null}
function toggle(it,on){if(!it)return;const k=K(it.t,it.dt);if(on===undefined)on=!st.sel.has(k);if(on)st.sel.set(k,{t:it.t,dt:it.dt});else st.sel.delete(k)}
// ---------- lists on the page (each = the packages behind one "Select all in this list")
function chipsIn(box){return [...box.querySelectorAll('[data-trkopen],[data-pkpick]')].filter(c=>!c.classList.contains('pked'))}
function selectList(items,on){items.forEach(it=>toggle(it,on));st.msg='';deco()}
function selectRange(q){const R=window.DAPKG&&DAPKG.parseRange?DAPKG.parseRange(q):null,dt=day();
 if(!R){st.msg='!Type a number or a range, like #500–540.';deco();return 0}
 if(R.b-R.a>2000){st.msg='!That range is too big. Up to 2,000 numbers at a time.';deco();return 0}
 let P={};try{P=DAPKG.day(dt)}catch(e){}
 const L=Object.values(P).filter(p=>p.in&&p.num&&+p.num>=R.a&&+p.num<=R.b),lab='#'+R.a+(R.b!==R.a?'–'+R.b:'');
 L.forEach(p=>toggle({t:p.t,dt},true));
 st.msg=L.length?`Selected ${pl(L.length,'package','packages')} numbered ${lab}.`:`!No packages numbered ${lab} on ${nice(dt)}.`;deco();return L.length}
// ---------- tracker bar (inside #scanCard, under the tiles)
function barHTML(){const dt=day(),M=window.DAMARK?DAMARK.list(dt):{n:0,groups:[]},n=st.sel.size,msg=st.msg,bad=msg.startsWith('!');
 return`<button type="button" class="pbone" data-pb="all"${M.n?'':' aria-disabled="true"'}>${I_BOX}<span>Mark all out-for-delivery as delivered<small>${M.n?`${pl(M.n,'package','packages')} out · ${pl(M.groups.length,'driver','drivers')} · ${E(nice(dt))}`:`Nothing is out with a driver on ${E(nice(dt))}`}</small></span></button>
 <div class="pbrow"><button type="button" class="pbsel" data-pb="sel" aria-pressed="${st.on}">${I_SEL}${st.on?'Selecting':'Select'}</button>
 ${st.on?`<span class="pbcnt" id="pbCount">${n} selected</span>${n?'<button type="button" class="pbsm" data-pb="clr">Clear</button>':''}`:''}</div>
 ${st.on?`<div class="pbrng"><label for="pbRange">Select by handwritten number</label><input id="pbRange" type="text" inputmode="text" autocomplete="off" placeholder="#500–540" value="${E(st.rq)}"><button type="button" class="pbsm" data-pb="rng">Select range</button></div>
 <p class="pbhint">Open a driver below, then tap packages to pick them.</p>`:''}
 <p class="pbmsg${bad?' bad':''}" id="pbMsg" role="status" aria-live="polite">${E(bad?msg.slice(1):msg)}</p>`}
function listBtn(items){const all=items.length&&items.every(it=>st.sel.has(K(it.t,it.dt)));
 return`<button type="button" class="pbsm" data-pb="list" data-on="${all?0:1}">${all?'Clear this list':'Select all in this list'} (${items.length})</button>`}
function mark(el,on,label){el.setAttribute('role','checkbox');el.setAttribute('aria-checked',on?'true':'false');if(label&&!el.dataset.pbl){el.dataset.pbl=el.getAttribute('aria-label')||'';el.setAttribute('aria-label',label)}}
function deco(){if(!team()||!window.DA||!S())return;css();const sc=$('#scanCard');
 if(sc&&sc.querySelector('.pktiles')){sc.classList.toggle('pbon',st.on);let bar=sc.querySelector('#pbBar');
  if(!bar){bar=document.createElement('div');bar.id='pbBar';bar.className='pbbar';sc.querySelector('.pktiles').after(bar)}
  const a=document.activeElement,typing=a&&a.id==='pbRange'&&bar.contains(a),h=barHTML();
  if(typing){const c=bar.querySelector('#pbCount');if(c)c.textContent=st.sel.size+' selected';const m=bar.querySelector('#pbMsg');if(m){const bad=st.msg.startsWith('!');m.className='pbmsg'+(bad?' bad':'');m.textContent=bad?st.msg.slice(1):st.msg}}
  else if(bar.dataset.h!==h){const f=a&&bar.contains(a)&&a.dataset.pb;bar.dataset.h=h;bar.innerHTML=h;if(f){const b=bar.querySelector('[data-pb="'+f+'"]');if(b)b.focus({preventScroll:true})}}
  // open driver lists
  sc.querySelectorAll('.scdrv').forEach(dv=>{const box=dv.querySelector('.sclist2');let la=dv.querySelector(':scope > .pbla');
   if(!st.on||!box){if(la)la.remove();return}const C=chipsIn(box),items=C.map(itemOf).filter(Boolean);
   if(!la){la=document.createElement('div');la.className='pbla';box.before(la)}const h2=listBtn(items);if(la.dataset.h!==h2){la.dataset.h=h2;la.innerHTML=h2}
   C.forEach(c=>{const it=itemOf(c);if(!it)return;if(!c.querySelector(':scope > .pbck'))c.insertAdjacentHTML('afterbegin','<span class="pbck" aria-hidden="true">'+I_CK+'</span>');
    mark(c,st.sel.has(K(it.t,it.dt)),(((c.querySelector('.pkn')||{}).textContent||'').replace('—','')+' '+it.t).trim())})});
  // tracker search results
  const res=sc.querySelector('.scres');if(res)decoResults(res,[...res.querySelectorAll(':scope > div')].map(d=>{const b=d.querySelector('[data-undcopy]'),t=b&&b.dataset.undcopy,dt=t&&latestDay(t);return dt?{host:d,t,dt}:null}).filter(Boolean))}
 const pf=$('#pgFind');if(pf)decoResults(pf,[...pf.querySelectorAll('.pgres')].map(d=>{const h=d.querySelector('.pgresh[data-pgopen]');if(!h)return null;const [t,dt]=h.dataset.pgopen.split('|');
  return t&&t!=='n'&&dt&&(S().intake||[]).some(r=>r.id===dt&&r.pk&&r.pk[t])?{host:d,t,dt}:null}).filter(Boolean));
 actBar()}
// Search / find results: a checkbox button on each result + "Select all in this list".
function decoResults(box,R){if(!st.on||!R.length){box.querySelectorAll('.pbrck,.pbla').forEach(x=>x.remove());return}
 let la=box.querySelector(':scope > .pbla');const items=R.map(r=>({t:r.t,dt:r.dt}));
 if(!la){la=document.createElement('div');la.className='pbla';R[0].host.before(la)}const h=listBtn(items);if(la.dataset.h!==h){la.dataset.h=h;la.innerHTML=h}la.dataset.items=JSON.stringify(items);
 R.forEach(r=>{let b=r.host.querySelector(':scope > .pbrck');const on=st.sel.has(K(r.t,r.dt));
  if(!b){b=document.createElement('button');b.type='button';b.className='pbrck';b.dataset.pbk=K(r.t,r.dt);b.innerHTML=I_CK+'<span>Select</span>';r.host.prepend(b)}
  b.setAttribute('role','checkbox');b.setAttribute('aria-checked',on?'true':'false');b.setAttribute('aria-label','Select '+r.t+' ('+nice(r.dt)+')');b.lastChild.textContent=on?'Selected':'Select'})}
// Sticky action bar (on <html>, large-text safe).
function actBar(){let el=document.getElementById('pbAct');const show=st.on&&A().view==='packages';document.documentElement.classList.toggle('pbOn',!!show);
 if(!show){if(el)el.remove();return}
 const n=st.sel.size,P=window.DAMARK?DAMARK.plan([...st.sel.values()]):{n:0,skipN:0},sub=n?(P.skipN?`${P.n} can be marked · ${P.skipN} will be skipped`:`${pl(P.n,'package','packages')} out with a driver`):'Tap packages to pick them';
 const h=`<span class="pbat"><b>${n} selected</b><small>${E(sub)}</small></span><button type="button" class="pbx" data-pb="done">Done</button><button type="button" class="pbgo" data-pb="go"${n?'':' disabled'}>${SVG('<path d="m5 12.5 4.5 4.5L19 7.5"/>',18)}Mark delivered (${n})</button>`;
 if(!el){el=document.createElement('div');el.id='pbAct';el.className='pbact';el.setAttribute('role','region');el.setAttribute('aria-label','Selected packages');document.documentElement.appendChild(el)}
 if(el.dataset.h!==h){const f=el.contains(document.activeElement)&&document.activeElement.dataset.pb;el.dataset.h=h;el.innerHTML=h;if(f){const b=el.querySelector('[data-pb="'+f+'"]');if(b&&!b.disabled)b.focus({preventScroll:true})}}}
function setOn(on){st.on=!!on;st.msg='';if(!on){st.sel.clear();st.rq=''}const sc=$('#scanCard');if(sc&&!on)sc.querySelectorAll('.pbck').forEach(x=>x.remove());try{A().paint()}catch(e){}deco()}
const exit=()=>setOn(false);
function go(){const items=[...st.sel.values()];if(!items.length||!window.DAMARK)return;const dt=day();
 DAMARK.openFor(items,{dt,src:'Package tracker · '+pl(items.length,'selected','selected'),done:()=>{st.sel.clear();st.on=false;st.rq='';st.msg=''}})}
// ---------- events
// In select mode a tap on a package picks it instead of opening the editor (the pencil still edits).
window.addEventListener('click',e=>{if(!st.on)return;const c=e.target.closest('#scanCard .sclist2 [data-trkopen],#scanCard .sclist2 [data-pkpick]');if(!c||c.classList.contains('pked'))return;
 e.preventDefault();e.stopImmediatePropagation();const it=itemOf(c);toggle(it);st.msg='';deco()},true);
document.addEventListener('click',e=>{const b=e.target.closest('[data-pb],.pbrck');if(!b)return;
 if(b.classList.contains('pbrck')){e.preventDefault();toggle(itemOf(b));st.msg='';deco();return}
 const a=b.dataset.pb;e.preventDefault();
 if(a==='all'){if(b.getAttribute('aria-disabled')==='true'){st.msg='!Nothing is out with a driver on '+nice(day())+'.';deco();return}
  const dt=day();if(window.DAMARK)DAMARK.open('',{dt,src:'Package tracker · '+nice(dt)});return}
 if(a==='sel'){setOn(!st.on);return}
 if(a==='clr'){st.sel.clear();st.msg='';deco();return}
 if(a==='done'){exit();const s=$('#pbBar [data-pb=sel]');if(s)s.focus({preventScroll:true});return}
 if(a==='go'){go();return}
 if(a==='rng'){const i=$('#pbRange');st.rq=i?i.value:st.rq;selectRange(st.rq);return}
 if(a==='list'){const on=b.dataset.on==='1',la=b.closest('.pbla');let items=[];
  if(la&&la.dataset.items)items=JSON.parse(la.dataset.items);else{const box=la&&la.nextElementSibling;if(box)items=chipsIn(box).map(itemOf).filter(Boolean)}
  selectList(items,on);const nb=la&&la.querySelector('[data-pb=list]');if(nb)nb.focus({preventScroll:true});return}});
document.addEventListener('input',e=>{if(e.target&&e.target.id==='pbRange')st.rq=e.target.value});
document.addEventListener('keydown',e=>{if(e.target&&e.target.id==='pbRange'&&e.key==='Enter'){e.preventDefault();st.rq=e.target.value;selectRange(st.rq);return}
 if(e.key==='Escape'&&st.on&&!document.getElementById('maOv')&&!document.getElementById('trkSheet')&&!document.getElementById('pgPad')&&A().view==='packages'){exit();const s=$('#pbBar [data-pb=sel]');if(s)s.focus({preventScroll:true})}});
function start(){(window.DA_RENDER=window.DA_RENDER||[]).push(v=>{if(v!=='packages'&&st.on){st.on=false;st.sel.clear();st.rq='';st.msg=''}if(v==='packages')deco();else actBar()});if(A().view==='packages')deco()}
window.DAPKBULK={deco,state:st,get sel(){return [...st.sel.values()]},toggle:(t,dt,on)=>{toggle({t,dt},on);deco()},selectRange,selectList,exit,on:()=>setOn(true)};
(function wait(n){if(window.DA&&window.DA.S)start();else if(n<200)setTimeout(()=>wait(n+1),50)})(0);
})();

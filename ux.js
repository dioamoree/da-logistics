// Ease-of-use add-ons for the main app: search for everything, long-press driver actions,
// appearance (text size + Sunlight mode), swipe between days, tap feedback, first-time tour, loading placeholders.
// Uses only window.DA and the page's own elements. Anything that fails is skipped; the app keeps working.
(function(){
'use strict';
const D=()=>window.DA,$=s=>document.querySelector(s),E=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const calm=matchMedia('(prefers-reduced-motion:reduce)');
const PK='uxPrefs';
function prefs(){try{return Object.assign({t:0,sun:false,hap:true},JSON.parse(localStorage.getItem(PK)||'{}'))}catch(e){return{t:0,sun:false,hap:true}}}
function setPrefs(p){try{localStorage.setItem(PK,JSON.stringify(p))}catch(e){}applyPrefs()}
function applyPrefs(){const p=prefs(),h=document.documentElement;h.classList.toggle('uxT1',p.t===1);h.classList.toggle('uxT2',p.t===2);h.classList.toggle('uxSun',!!p.sun)}
applyPrefs();

const css=`
html.uxT1 body{zoom:1.1}html.uxT2 body{zoom:1.22}
html.uxSun{--ink:#ffffff;--soft:#ddd6c8;--line:#5c5340;--card:#211d15}
html.uxSun body{background:#0e0c08}html.uxSun .card,html.uxSun .tile{border-color:#6b5f45!important}
html.uxSun .note,html.uxSun .muted{color:#e6dfd2!important}html.uxSun a{color:#f3d77a}
a.dl{-webkit-touch-callout:none}
.uxpress{transition:transform .12s}.uxpress:active{transform:scale(.97)}
.uxgrp h4{color:var(--gold,#d4af37)}
.uxsheetbg{position:fixed;inset:0;z-index:300;background:rgba(0,0,0,.55);display:flex;align-items:flex-end;justify-content:center;animation:uxfade .18s ease both}
.uxsheet{width:min(520px,100%);background:#14120d;border:1px solid rgba(212,175,55,.4);border-bottom:0;border-radius:22px 22px 0 0;padding:14px 14px calc(16px + env(safe-area-inset-bottom));box-shadow:0 -12px 40px rgba(0,0,0,.6);animation:uxup .24s cubic-bezier(.2,.8,.2,1) both}
.uxsheet h3{margin:4px 4px 2px;font-size:20px}.uxsheet .uxsub{margin:0 4px 10px;color:var(--soft,#a8a29a);font-size:13px}
.uxsheet .uxgrab{width:40px;height:4px;border-radius:4px;background:#3a3427;margin:0 auto 10px}
.uxact{display:flex;align-items:center;gap:12px;width:100%;padding:13px 12px;margin:0 0 6px;border-radius:14px;border:1px solid var(--line,#2b2b2b);background:rgba(255,255,255,.03);color:var(--ink,#f5f1e6);font:600 16px/1.2 inherit;text-decoration:none;cursor:pointer;text-align:left}
.uxact:active{transform:scale(.98)}.uxact svg{width:20px;height:20px;flex:none;fill:none;stroke:var(--gold,#d4af37);stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
.uxact.uxcancel{justify-content:center;color:var(--soft,#a8a29a);background:transparent}
.uxseg{display:flex;gap:6px;margin:6px 0 14px}.uxseg button{flex:1;padding:11px 6px;border-radius:12px;border:1px solid var(--line,#2b2b2b);background:transparent;color:var(--ink,#f5f1e6);font:600 14px/1 inherit;cursor:pointer}
.uxseg button[aria-pressed=true]{background:linear-gradient(160deg,#f3d77a,#c9a227);color:#0b0b0b;border-color:transparent}
.uxlab{display:block;margin:4px 4px 0;font-size:13px;color:var(--soft,#a8a29a);font-weight:600;letter-spacing:.04em;text-transform:uppercase}
.uxtour{position:fixed;inset:0;z-index:400;pointer-events:auto}
.uxring{position:fixed;border-radius:16px;box-shadow:0 0 0 3px #f3d77a,0 0 24px rgba(243,215,122,.45);transition:all .3s cubic-bezier(.2,.8,.2,1);pointer-events:none}.uxdim{position:fixed;background:rgba(0,0,0,.72);transition:all .3s cubic-bezier(.2,.8,.2,1)}
.uxtip{position:fixed;left:12px;right:12px;max-width:420px;margin:0 auto;background:#16130c;border:1px solid rgba(212,175,55,.55);border-radius:18px;padding:14px 16px;box-shadow:0 14px 40px rgba(0,0,0,.6);animation:uxfade .2s ease both}
.uxtip b{display:block;font-size:17px;margin-bottom:4px}.uxtip p{margin:0 0 12px;color:var(--soft,#a8a29a);font-size:14px;line-height:1.45}
.uxtip .uxrow{display:flex;justify-content:space-between;align-items:center;gap:8px}.uxtip small{color:var(--soft,#a8a29a)}
.uxskel{display:grid;gap:10px;margin:12px 0}.uxskel i{display:block;height:84px;border-radius:16px;background:linear-gradient(90deg,rgba(255,255,255,.04),rgba(255,255,255,.10),rgba(255,255,255,.04));background-size:200% 100%;animation:uxsh 1.2s linear infinite}
.uxskel i:nth-child(2){height:120px}.uxskel i:nth-child(3){height:64px}
@keyframes uxsh{from{background-position:200% 0}to{background-position:-200% 0}}
@keyframes uxfade{from{opacity:0}to{opacity:1}}@keyframes uxup{from{transform:translateY(40px);opacity:.4}to{transform:none;opacity:1}}
@media (prefers-reduced-motion:reduce){.uxsheetbg,.uxsheet,.uxtip,.uxskel i{animation:none}.uxring{transition:none}}
`;
function addCss(){if($('#uxCss'))return;const s=document.createElement('style');s.id='uxCss';s.textContent=css;document.head.appendChild(s)}
addCss();

// ---------- tap feedback ----------
let lastBuzz=0;
function buzz(ms){const p=prefs();if(!p.hap||calm.matches||!navigator.vibrate)return;const n=performance.now();if(n-lastBuzz<80)return;lastBuzz=n;try{navigator.vibrate(ms||10)}catch(e){}}
document.addEventListener('click',e=>{if(e.target.closest&&e.target.closest('.btn,#nav a,.ibtn,.uxact'))buzz(10)},true);

// ---------- #20 search for everything (adds groups to the existing search dialog) ----------
const PAGES=[['home','Home','Dashboard'],['log','Operations','Log deliveries, crew, route plan'],['packages','Packages','Package tracker, scanning, not delivered'],['drivers','Drivers','Driver list and profiles'],['payroll','Payroll','Weekly pay'],['money','Money','Profit, invoices, expenses, clients'],['apps','Applications','New applicants'],['team','Team','Team, recruiters, hours']];
const RK='uxRecent';
const recent=()=>{try{return JSON.parse(localStorage.getItem(RK)||'[]')}catch(e){return[]}};
function remember(q){q=String(q||'').trim();if(q.length<2)return;const r=[q,...recent().filter(x=>x.toLowerCase()!==q.toLowerCase())].slice(0,6);try{localStorage.setItem(RK,JSON.stringify(r))}catch(e){}}
function uxGroups(q){const S=D().S,ql=q.toLowerCase(),qt=q.toUpperCase().replace(/[^A-Z0-9-]/g,''),G=[];
 const hl=v=>{const t=String(v??''),i=t.toLowerCase().indexOf(ql);return i<0?E(t):E(t.slice(0,i))+'<mark>'+E(t.slice(i,i+q.length))+'</mark>'+E(t.slice(i+q.length))};
 const add=(title,items)=>{if(items.length)G.push(`<div class="sgrp uxgrp"><h4>${title} · ${items.length}</h4>${items.slice(0,6).join('')}${items.length>6?`<p class="note" style="margin:4px 8px">+${items.length-6} more</p>`:''}</div>`)};
 // packages by handwritten number: "#580", "580", "# 580" (today first, then most recent)
 {const qn=q.replace(/[\s#]/g,'');if(/^[0-9]{1,6}$/.test(qn)){const hits=[];(S.intake||[]).forEach(r=>Object.entries(r.pk||{}).forEach(([t,v])=>{if(v&&String(v.num||'')===qn)hits.push({t,date:r.id,v})}));
  const st=t=>{try{return window.DAPKG&&DAPKG.status?DAPKG.status(t):''}catch(e){return''}};
  add('Package #'+qn,hits.sort((a,b)=>String(b.date).localeCompare(String(a.date))).map(p=>`<a class="sit" href="#packages" data-uxpk="${E(p.t)}" data-uxday="${E(p.date)}"><span><b>#${E(qn)}</b> — ${E(p.v.np?'Not picked up by us':st(p.t)||'Received')}</span><small><span style="font-family:ui-monospace,Menlo,monospace">${E(p.t)}</span> · ${E(D().nice(p.date))}</small></a>`))}}
 // packages by tracking number
 if(qt.length>=4){const seen=new Map();
  (S.intake||[]).forEach(r=>Object.entries(r.pk||{}).forEach(([t,v])=>{if(v&&t.includes(qt)&&!seen.has(t))seen.set(t,{t,date:r.id,how:'Received'})}));
  (S.scans||[]).forEach(s=>(s.items||[]).forEach(i=>{if(i.t&&i.t.includes(qt)&&!seen.has(i.t))seen.set(i.t,{t:i.t,date:s.date,how:'Scanned by a driver'})}));
  (S.undeliv||[]).forEach(u=>{if(u.tracking&&u.tracking.includes(qt)&&!seen.has(u.tracking))seen.set(u.tracking,{t:u.tracking,date:u.date,how:'Not delivered'})});
  add('Packages',[...seen.values()].sort((a,b)=>String(b.date).localeCompare(String(a.date))).map(p=>`<a class="sit" href="#packages" data-uxpk="${E(p.t)}" data-uxday="${E(p.date)}"><span style="font-family:ui-monospace,Menlo,monospace">${E(p.t)}</span><small>${E(p.how)} · ${E(D().nice(p.date))}</small></a>`))}
 // applicants
 add('Applications',(S.applications||[]).filter(a=>String(a.name||'').toLowerCase().includes(ql)||String(a.text||'').toLowerCase().includes(ql)).map(a=>`<a class="sit" href="#apps"><span>${hl(a.name||'Applicant')}</span><small>${a.at?E(new Date(a.at).toLocaleDateString('en-US',{month:'short',day:'numeric'})):''}</small></a>`));
 // recruiters
 add('Recruiters',(S.roles||[]).filter(r=>r.role==='recruiter'&&(String(r.name||'').toLowerCase().includes(ql)||String(r.id||r.email||'').toLowerCase().includes(ql))).map(r=>`<a class="sit" href="#team"><span>${hl(r.name||r.id)}</span><small>${r.active?'Active':'Paused'} recruiter</small></a>`));
 // pages + actions
 const acts=[...PAGES.filter(([k,l,d])=>l.toLowerCase().includes(ql)||d.toLowerCase().includes(ql)).map(([k,l,d])=>`<a class="sit" href="#${k}"><span>${hl(l)}</span><small>${E(d)}</small></a>`)];
 if('scan packages scanner barcode'.includes(ql)||ql.startsWith('scan'))acts.unshift(`<a class="sit" href="#" data-uxdo="scan"><span>Scan packages</span><small>Open the scanner</small></a>`);
 if('settings appearance text size sunlight bigger contrast'.includes(ql)||/sett|appear|text|sun|big|contr/.test(ql))acts.push(`<a class="sit" href="#" data-uxdo="settings"><span>Appearance & settings</span><small>Text size, Sunlight mode, tap feedback</small></a>`);
 if(/tour|help|how/.test(ql))acts.push(`<a class="sit" href="#" data-uxdo="tour"><span>Show the tour again</span><small>A quick walk-through of the app</small></a>`);
 add('Pages & actions',acts);
 return G.join('')}
function uxSearch(){try{const q=($('#sQ')||{}).value||'',el=$('#sRes');if(!el||!D()||!D().S)return;let box=$('#uxS');
 if(q.trim().length<2){const r=recent();const h=`<div class="sgrp uxgrp"><h4>Quick</h4><a class="sit" href="#" data-uxdo="scan"><span>Scan packages</span><small>Open the scanner</small></a><a class="sit" href="#packages"><span>Packages</span><small>Package tracker</small></a><a class="sit" href="#" data-uxdo="settings"><span>Appearance & settings</span><small>Text size, Sunlight mode</small></a></div>${r.length?`<div class="sgrp uxgrp"><h4>Recent searches</h4>${r.map(x=>`<a class="sit" href="#" data-uxq="${E(x)}"><span>${E(x)}</span><small>Search again</small></a>`).join('')}</div>`:''}`;
  if(!box){box=document.createElement('div');box.id='uxS'}box.innerHTML=h;if(box.parentNode!==el||el.firstChild!==box)el.insertBefore(box,el.firstChild);return}
 const h=uxGroups(q.trim());if(!h){box&&box.remove();if(el.querySelector('.sgrp'))return;return}
 if(!box){box=document.createElement('div');box.id='uxS'}box.innerHTML=h;
 const empty=el.querySelector(':scope > p.muted');if(empty&&!el.querySelector('.sgrp:not(.uxgrp)'))empty.remove();
 el.insertBefore(box,el.firstChild)}catch(e){console.error('ux search',e)}}
function hookSearch(){const q=$('#sQ'),dlg=$('#srch');if(!q||!dlg||q.dataset.ux)return;q.dataset.ux=1;
 q.addEventListener('input',()=>setTimeout(uxSearch,0));
 dlg.addEventListener('click',e=>{const a=e.target.closest('a.sit');if(!a)return;remember(q.value);
  if(a.dataset.uxq){e.preventDefault();e.stopPropagation();q.value=a.dataset.uxq;q.dispatchEvent(new Event('input'));q.focus();return}
  if(a.dataset.uxdo){e.preventDefault();e.stopPropagation();dlg.close();const d=a.dataset.uxdo;setTimeout(()=>{if(d==='scan')openScan();else if(d==='settings')openSettings();else if(d==='tour')startTour(true)},60);return}
  if(a.dataset.uxpk){const t=a.dataset.uxpk,day=a.dataset.uxday;setTimeout(()=>findPkg(t,day),250)}},true);
 const obs=new MutationObserver(()=>{if(dlg.open&&!$('#uxS')&&(q.value||'').trim().length<2)uxSearch()});obs.observe(dlg,{attributes:true,attributeFilter:['open']});
 $('#srchBtn')&&$('#srchBtn').addEventListener('click',()=>setTimeout(uxSearch,0))}
function findPkg(t,day,tries){tries=tries||0;const d=$('#pkDate');if(d&&day&&d.value!==day&&tries===0){d.value=day;d.dispatchEvent(new Event('change',{bubbles:true}));d.dispatchEvent(new Event('input',{bubbles:true}))}
 const i=$('#scanQ');if(!i){if(tries<10)setTimeout(()=>findPkg(t,day,tries+1),150);return}
 i.value=t;i.dispatchEvent(new Event('input',{bubbles:true}));setTimeout(()=>{const r=document.querySelector('#scanCard .scres')||$('#scanQ');r&&r.scrollIntoView({block:'center',behavior:calm.matches?'auto':'smooth'})},150)}
function openScan(mode){try{if(window.DA_WH&&window.DA_WH.open){window.DA_WH.open(mode);return true}}catch(e){}location.hash='#packages';return false}

// ---------- sheets ----------
let sheetEl=null;
function closeSheet(){if(sheetEl){sheetEl.remove();sheetEl=null;document.removeEventListener('keydown',escSheet)}}
function escSheet(e){if(e.key==='Escape')closeSheet()}
function openSheet(html,id){closeSheet();const bg=document.createElement('div');bg.className='uxsheetbg';bg.id=id||'uxSheet';bg.innerHTML=`<div class="uxsheet" role="dialog" aria-modal="true">${'<div class="uxgrab"></div>'+html}</div>`;
 bg.addEventListener('click',e=>{if(e.target===bg||e.target.closest('[data-uxclose]'))closeSheet()});document.body.appendChild(bg);sheetEl=bg;document.addEventListener('keydown',escSheet);
 const f=bg.querySelector('button,a');f&&f.focus({preventScroll:true});return bg}
const IC={call:'<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2"/>',text:'<path d="M4 5h16v11H8l-4 4z"/>',user:'<circle cx="12" cy="8" r="4"/><path d="M4 21c1-4 4-6 8-6s7 2 8 6"/>',page:'<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M9 8h6M9 12h6M9 16h4"/>',scan:'<path d="M4 7V5a1 1 0 0 1 1-1h2M17 4h2a1 1 0 0 1 1 1v2M20 17v2a1 1 0 0 1-1 1h-2M7 20H5a1 1 0 0 1-1-1v-2M8 8v8M11 8v8M14 8v8M17 8v8"/>'};
const ic=k=>`<svg viewBox="0 0 24 24" aria-hidden="true">${IC[k]}</svg>`;

// ---------- #21 long-press on a driver name ----------
let lp=null,suppress=0;
function driverFromLink(a){const id=decodeURIComponent((a.getAttribute('href')||'').replace(/^#driver\//,''));return(D().S.drivers||[]).find(x=>x.id===id)}
document.addEventListener('pointerdown',e=>{const a=e.target.closest&&e.target.closest('a.dl[href^="#driver/"]');if(!a||e.button>0)return;const x=e.clientX,y=e.clientY;
 clearTimeout(lp&&lp.t);lp={a,x,y,t:setTimeout(()=>{lp=null;const d=driverFromLink(a);if(!d)return;suppress=performance.now();buzz(25);driverSheet(d)},500)}},{passive:true});
document.addEventListener('pointermove',e=>{if(lp&&Math.hypot(e.clientX-lp.x,e.clientY-lp.y)>10){clearTimeout(lp.t);lp=null}},{passive:true});
['pointerup','pointercancel','scroll'].forEach(ev=>document.addEventListener(ev,()=>{if(lp){clearTimeout(lp.t);lp=null}},{passive:true,capture:true}));
document.addEventListener('click',e=>{if(suppress&&performance.now()-suppress<800&&e.target.closest&&e.target.closest('a.dl')){e.preventDefault();e.stopPropagation();suppress=0}},true);
document.addEventListener('contextmenu',e=>{if(e.target.closest&&e.target.closest('a.dl[href^="#driver/"]'))e.preventDefault()});
function driverSheet(d){const ph=String(d.phone||'').replace(/[^0-9+]/g,''),first=String(d.name||'').split(' ')[0];
 let portal='';try{portal=d.portal&&D().portalUrl?D().portalUrl(d.portal)+'&from=app':''}catch(e){}
 const el=openSheet(`<h3>${E(d.name)}</h3><p class="uxsub">${E(d.status||'')}${d.phone?' · '+E(d.phone):''}</p>
 ${ph?`<a class="uxact" href="tel:${E(ph)}">${ic('call')}Call ${E(first)}</a><a class="uxact" href="sms:${E(ph)}">${ic('text')}Text ${E(first)}</a>`:''}
 <a class="uxact" href="#driver/${encodeURIComponent(d.id)}" data-uxclose>${ic('user')}Open profile</a>
 ${portal?`<a class="uxact" href="${E(portal)}" target="_blank" rel="noopener" data-uxclose>${ic('page')}Open driver page</a>`:''}
 <button type="button" class="uxact" data-uxassign="${E(d.id)}">${ic('scan')}Assign packages to ${E(first)}</button>
 <button type="button" class="uxact uxcancel" data-uxclose>Cancel</button>`,'uxDrvSheet');
 el.addEventListener('click',e=>{const b=e.target.closest('[data-uxassign]');if(!b)return;closeSheet();assignTo(b.dataset.uxassign)})}
function assignTo(id){try{localStorage.setItem('wh:drv',id);localStorage.setItem('wh:mode','as')}catch(e){}
 if(!openScan('as'))return;setTimeout(()=>{const s=$('#whDrv');if(s&&s.value!==id){s.value=id;s.dispatchEvent(new Event('change',{bubbles:true}))}},120)}

// ---------- #22 appearance & settings ----------
function openSettings(){const p=prefs(),seg=(k,opts)=>`<div class="uxseg" role="group">${opts.map(([v,l])=>`<button type="button" data-uxset="${k}" data-v="${v}" aria-pressed="${String(p[k])===String(v)}">${l}</button>`).join('')}</div>`;
 const el=openSheet(`<h3>Appearance</h3><p class="uxsub">Saved on this phone.</p>
 <span class="uxlab">Text size</span>${seg('t',[[0,'Normal'],[1,'Large'],[2,'Extra large']])}
 <span class="uxlab">Sunlight mode</span><p class="uxsub" style="margin-top:2px">Brighter text and borders for outside or the warehouse.</p>${seg('sun',[[false,'Off'],[true,'On']])}
 <span class="uxlab">Tap feedback</span>${seg('hap',[[true,'Vibrate'],[false,'Off']])}
 <button type="button" class="uxact" data-uxtour>${ic('page')}Show the tour again</button>
 <button type="button" class="uxact uxcancel" data-uxclose>Done</button>`,'uxSettings');
 el.addEventListener('click',e=>{const b=e.target.closest('[data-uxset]');if(b){const q=prefs(),k=b.dataset.uxset,v=b.dataset.v;q[k]=k==='t'?+v:v==='true';setPrefs(q);b.parentNode.querySelectorAll('button').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));if(k==='hap'&&q.hap)buzz(15);return}
  if(e.target.closest('[data-uxtour]')){closeSheet();setTimeout(()=>startTour(true),80)}})}
function addGear(){if($('#uxGear'))return;const bell=$('#bell');if(!bell||innerWidth<600)return;const b=document.createElement('button');b.type='button';b.className='ibtn';b.id='uxGear';b.setAttribute('aria-label','Appearance and settings');b.title='Appearance';
 b.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>';
 b.addEventListener('click',openSettings);
 // Only add it if the header has room; otherwise settings stay in Search.
 bell.parentNode.insertBefore(b,bell.nextSibling);const hi=bell.parentNode;if(hi.scrollWidth>hi.clientWidth+1||document.documentElement.scrollWidth>innerWidth+1)b.remove()}

// ---------- #25 swipe between days / back ----------
// The app already swipes left/right between main pages. On top of that:
//  - swiping on the date strip (Ops or Packages) changes the day instead of the page
//  - on a driver profile, swiping right goes back to where you came from
// We listen on window in the capture phase so, when we handle a swipe, the page-swipe doesn't also fire.
let sw=null;
const DAYSTRIP='section[data-view="log"] .opshd,.pkdate,[data-uxdaystrip]';
const noSwipe=t=>{for(let n=t;n&&n!==document.body;n=n.parentElement){if(n.matches&&n.matches('input,textarea,select,table,.scroll,dialog,.scui,.uxsheetbg,[data-noswipe]'))return true;try{const cs=getComputedStyle(n);if(/(auto|scroll)/.test(cs.overflowX)&&n.scrollWidth>n.clientWidth+2)return true}catch(e){}}return false};
addEventListener('touchstart',e=>{sw=null;const v=D()&&D().view;if(e.touches.length!==1||document.querySelector('dialog[open]')||noSwipe(e.target))return;const t=e.touches[0],strip=e.target.closest&&e.target.closest(DAYSTRIP);
 if(strip||v==='profile')sw={x:t.clientX,y:t.clientY,at:performance.now(),v,strip:!!strip}},{passive:true,capture:true});
addEventListener('touchend',e=>{if(!sw)return;const t=e.changedTouches[0],dx=t.clientX-sw.x,dy=t.clientY-sw.y,dt=performance.now()-sw.at,st=sw;sw=null;
 if(dt>700||Math.abs(dx)<60||Math.abs(dy)>45||Math.abs(dx)<Math.abs(dy)*2)return;
 if(st.strip&&st.v==='log'){const b=$(dx<0?'#opsNext':'#opsPrev');if(b&&b.getAttribute('aria-disabled')!=='true'){e.stopPropagation();b.click();buzz(10)}else e.stopPropagation();return}
 if(st.strip&&st.v==='packages'){const b=document.querySelector(`[data-pkday="${dx<0?1:-1}"]`);e.stopPropagation();if(b){b.click();buzz(10)}return}
 if(st.v==='profile'&&dx>0){e.stopPropagation();const b=document.querySelector('#profile a.back')||$('#backFab');if(b){b.click();buzz(10)}else history.back()}},{passive:true,capture:true});

// ---------- #27 first-time tour ----------
const STEPS=[['#nav','Your main pages','Home, Packages, Deliveries and Drivers live in this bar. More has every other dashboard.'],
 ['#scanFab:not([hidden]),#pkBtn','Scan packages','Receive packages from the warehouse, assign them to drivers and mark ones not delivered.'],
 ['#bell','Alerts','Anything that needs you (no-shows, late pay, missing packages) shows up here.'],
 ['#srchBtn','Search everything','Find a driver, a tracking number, an applicant or a page in one place.'],
 ['#uxGear,#srchBtn','Make it yours','Bigger text and Sunlight mode for the warehouse. Find it here or by searching "settings".']];
let tourEl=null;
function tourKey(){let em='';try{em=(D().user&&D().user.email)||''}catch(e){}return 'uxTour:'+(em||'me')}
function vis(sel){for(const s of sel.split(',')){const el=document.querySelector(s.trim());if(el){const r=el.getBoundingClientRect();if(r.width>0&&r.height>0)return el}}return null}
function startTour(force){if(tourEl)return;if(!force){try{if(localStorage.getItem(tourKey()))return}catch(e){return}}
 const steps=STEPS.map(([s,t,p])=>({el:vis(s),t,p})).filter(x=>x.el);if(!steps.length)return;let i=0;
 tourEl=document.createElement('div');tourEl.className='uxtour';tourEl.id='uxTour';tourEl.innerHTML='<i class="uxdim"></i><i class="uxdim"></i><i class="uxdim"></i><i class="uxdim"></i><div class="uxring"></div><div class="uxtip" role="dialog" aria-live="polite"></div>';document.body.appendChild(tourEl);
 const ring=tourEl.querySelector('.uxring'),tip=tourEl.lastChild,dims=[...tourEl.querySelectorAll('.uxdim')];
 const done=()=>{try{localStorage.setItem(tourKey(),'1')}catch(e){}tourEl&&tourEl.remove();tourEl=null};
 const show=()=>{const s=steps[i],r=s.el.getBoundingClientRect(),pad=6;const L=Math.max(0,r.left-pad),T=Math.max(0,r.top-pad),R=Math.min(innerWidth,r.right+pad),B=Math.min(innerHeight,r.bottom+pad);Object.assign(ring.style,{left:L+'px',top:T+'px',width:(R-L)+'px',height:(B-T)+'px'});
  const px=v=>v+'px';[[0,0,innerWidth,T],[0,B,innerWidth,innerHeight-B],[0,T,L,B-T],[R,T,innerWidth-R,B-T]].forEach(([x,y,w,h],k)=>Object.assign(dims[k].style,{left:px(x),top:px(y),width:px(Math.max(0,w)),height:px(Math.max(0,h))}));
  tip.innerHTML=`<b>${E(s.t)}</b><p>${E(s.p)}</p><div class="uxrow"><small>${i+1} of ${steps.length}</small><span><button type="button" class="btn ghost sm" data-uxskip>Skip</button> <button type="button" class="btn sm" data-uxnext>${i===steps.length-1?'Done':'Next'}</button></span></div>`;
  const below=r.top<innerHeight/2;tip.style.top=below?Math.min(innerHeight-190,r.bottom+16)+'px':'auto';tip.style.bottom=below?'auto':Math.max(12,innerHeight-r.top+16)+'px'};
 tourEl.addEventListener('click',e=>{if(e.target.closest('[data-uxskip]')){done();return}if(e.target.closest('[data-uxnext]')){i++;if(i>=steps.length)done();else show()}});
 show()}

// ---------- #30 loading placeholders ----------
function skel(){const home=document.querySelector('section[data-view="home"]');if(!home)return;
 if(document.body.classList.contains('skel')){if(!$('#uxSkel')){const s=document.createElement('div');s.className='uxskel';s.id='uxSkel';s.setAttribute('aria-hidden','true');s.innerHTML='<i></i><i></i><i></i>';const anchor=home.querySelector('#kgrid')||home.firstElementChild;anchor&&anchor.parentNode.insertBefore(s,anchor.nextSibling)}}
 else{const s=$('#uxSkel');s&&s.remove()}}
skel();new MutationObserver(skel).observe(document.body,{attributes:true,attributeFilter:['class']});

// ---------- wire up ----------
function render(view){try{hookSearch();addGear();document.querySelectorAll('.btn:not(.uxpress)').forEach(b=>b.classList.add('uxpress'));
 const S=D().S;if(S&&S.loaded&&(view==='home'||view==='hub')&&!tourEl)setTimeout(()=>{try{if(D().view==='hub')startTour(false)}catch(e){}},900)}catch(e){console.error('ux',e)}}
(window.DA_RENDER=window.DA_RENDER||[]).push(render);
window.DA_UX={openSettings,startTour,driverSheet,search:uxSearch,prefs};
function boot(){try{if(window.DA&&D().S&&D().S.loaded)render(D().view)}catch(e){}}
if(document.readyState==='complete')boot();else addEventListener('load',boot);
})();

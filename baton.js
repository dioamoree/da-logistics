// Pass the baton (main app add-on). A driver taps "Emergency — pass my route" on their page (drvbaton.js): their packages that are
// still with them go into a request. Konnor/Bryan get a red alert + a red bar on every page, open it, see the list (#ranges, count,
// where the driver is if they sent a route status), and tap "Give to…" — drivers ranked by who can take it (working today, done or
// light load, room left in their car via DA_CAR, never blacklisted). One tap moves the packages exactly like assign.js "Move"
// (intake/<date>.pk[t] = {...pk, d:to, as, aby, np:null} + bt:{f:from,at,id}), records the baton on the request, offers prefilled
// texts to both drivers, and the original driver's page shows "Your packages were passed to Jessica U.".
// Records:
//   baton/{portal}_{date}  driver writes (strict rule) {driverId,portal,date,reason,note,items:[tracking],count,status:'open'|'cancelled',at}
//                          team adds on pass: {status:'passed',to,toName,fromName,by,passedAt,moved,ranges}  or {status:'closed',by,closedAt}
// window.DA_BATON = {list, open(id), close, give(id,to), dismiss(id), undo, cands(id), events(tracking), portalPart(driver), alerts, state}
(function(){'use strict';
if(window.DA_BATON)return;
const A=()=>window.DA,S=()=>window.DA.S,E=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const $=s=>document.querySelector(s);
const REASON={car:'Car trouble',sick:'Sick',family:'Family emergency',other:'Other'};
const LIVE={loaded:'Loaded up',out:'On the road',half:'Halfway done',last:'On the last stops',done:'Done for the day',issue:'Has a problem on the route'};
const OWNN={'own:konnor':'Konnor Cleveland','own:bryan':'Bryan Corredor'};
const X={started:false,list:[],live:[],liveOn:false,seen:null,open:'',step:'pick',to:'',all:false,done:null,undo:null,busy:false};
const today=()=>A().today();
const me=()=>{const u=A().user;return (u&&u.email)||''},who=()=>/bryan/i.test(me())?'Bryan':'Konnor',myOwn=()=>/bryan/i.test(me())?'own:bryan':'own:konnor';
const drv=id=>(S().drivers||[]).find(d=>d.id===id);
const isBL=id=>{const d=drv(id);return !!(d&&d.status==='Blacklisted')};
function dName(id){if(OWNN[id])return OWNN[id];const d=drv(id);return d?String(d.name||''):'Unknown driver'}
const dFirst=id=>dName(id).split(' ')[0]||'Driver';
function dShort(id){const p=dName(id).trim().split(/\s+/);return p.length>1?p[0]+' '+p[p.length-1][0].toUpperCase()+'.':p[0]}
const ms=v=>v&&typeof v==='object'&&v.toMillis?v.toMillis():v&&typeof v==='object'&&v.seconds?v.seconds*1000:+v||0;
const tm=x=>x?new Date(x).toLocaleTimeString('en-US',{timeZone:'America/Phoenix',hour:'numeric',minute:'2-digit'}):'';
const pkTxt=n=>n+' '+(n===1?'package':'packages');
const IC={alert:'<path d="M12 3l9.5 17h-19z"/><path d="M12 10v4M12 17.2v.3"/>',x:'<path d="M6 6l12 12M18 6L6 18"/>',pin:'<path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>',
 msg:'<path d="M4 5h16v11H8l-4 4z"/>',check:'<path d="M5 12.5l4.2 4.2L19 7"/>',hand:'<path d="M3 12h4l3-3 4 1 4 3-2 2-3-1M7 12v6h4l7-3"/>',undo:'<path d="M9 7L4 12l5 5"/><path d="M4 12h10a6 6 0 0 1 0 12"/>',car:'<path d="M3 16v-3l2-5h11l3 4h2v4z"/><circle cx="7.5" cy="16.5" r="1.8"/><circle cx="16.5" cy="16.5" r="1.8"/>'};
const SV=(k,s=18)=>`<svg viewBox="0 0 24 24" width="${s}" height="${s}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${IC[k]}</svg>`;

// ---------- data ----------
function intakeOf(dt){const r=(S().intake||[]).find(x=>x.id===dt),o={};if(r&&r.pk)for(const [t,v] of Object.entries(r.pk))if(v)o[t]=v;return o}
const undOpen=t=>(S().undeliv||[]).some(u=>u&&u.tracking===t&&u.status!=='mistake'&&(u.status||'open')!=='redelivered');
function rangesOf(nums,extra){const n=[...new Set(nums.filter(x=>/^[0-9]{1,6}$/.test(String(x))).map(Number))].sort((a,b)=>a-b),R=[];
 n.forEach(x=>{const r=R[R.length-1];if(r&&x===r[1]+1)r[1]=x;else R.push([x,x])});const s=R.map(([a,b])=>a===b?'#'+a:'#'+a+'–'+b).join(', ');
 return (s+(extra?(s?' + ':'')+extra+' without a number':'')).slice(0,300)}
function rangesFor(ts,dt){const IN=intakeOf(dt),nums=[],none=[];ts.forEach(t=>{const n=IN[t]&&IN[t].num;if(/^[0-9]{1,6}$/.test(String(n||'')))nums.push(String(n));else none.push(t)});return rangesOf(nums,none.length)}
const byId=id=>X.list.find(b=>b.id===id);
// Packages in the request that are still with the driver who asked (not delivered, not reported, not moved already).
function still(b){const IN=intakeOf(b.date);return (b.items||[]).filter(t=>{const v=IN[t];return v&&v.d===b.driverId&&!v.np&&!v.dl&&!undOpen(t)})}
function openList(){const t=today();return X.list.filter(b=>b.status==='open'&&b.date===t&&drv(b.driverId)&&!isBL(b.driverId)).sort((a,b)=>ms(a.at)-ms(b.at))}
function liveOf(id,dt){const L=X.live.filter(x=>x.driverId===id&&x.date===dt).sort((a,b)=>ms(b.at)-ms(a.at));return L[0]||null}
function loadOf(id,dt){const IN=intakeOf(dt);return Object.entries(IN).filter(([t,v])=>v.d===id&&!v.np&&!v.dl&&!undOpen(t)).length}
// Who can take it: everyone working (Active/Trial) or who said yes today, never the driver who asked, never blacklisted / applicants.
function cands(id){const b=byId(id);if(!b)return[];const dt=b.date,n=still(b).length||b.count||0,yes=new Set((S().schedule||[]).filter(x=>x.date===dt&&x.reply==='yes').map(x=>x.driverId)),
 work=A().working||(d=>d.status==='Active'||d.status==='Trial');
 const L=(S().drivers||[]).filter(d=>d.id!==b.driverId&&d.status!=='Blacklisted'&&d.status!=='Applicant'&&(work(d)||yes.has(d.id))).map(d=>{const lv=liveOf(d.id,dt),load=loadOf(d.id,dt),cap=window.DA_CAR?(+DA_CAR.capOf(d)||0):0,
  ci=window.DA_CAR?DA_CAR.info(d):null,room=cap?cap-load:null,fits=room==null||room>=n,done=!!(lv&&lv.status==='done');
  const score=(yes.has(d.id)?0:100)+(done?0:20)+(fits?0:10);return{id:d.id,name:d.name,yes:yes.has(d.id),lv,load,cap,room,fits,done,car:ci&&ci.short||'',score}});
 L.sort((a,b)=>a.score-b.score||a.load-b.load||String(a.name).localeCompare(String(b.name)));
 return L}

// ---------- writes ----------
function restoreVal(prev,now){if(!prev)return null;const o={...prev};Object.keys(now||{}).forEach(k=>{if(!(k in o))o[k]=null});return o}
async function give(id,to){const b=byId(id);if(!b||X.busy)return false;if(!to||isBL(to)||(!OWNN[to]&&!drv(to))){A().toast('Pick a driver first');return false}
 const dt=b.date,IN=intakeOf(dt),ts=still(b),now=Date.now();if(!ts.length){A().toast('Nothing left to move — those packages were already moved or finished.');return false}
 X.busy=true;const pk={},prev={};ts.forEach(t=>{prev[t]={...IN[t]};pk[t]={...IN[t],d:to,as:now,aby:me(),np:null,bt:{f:b.driverId,at:now,id:b.id}}});
 const ranges=rangesFor(ts,dt),rec={status:'passed',to,toName:dShort(to),fromName:dShort(b.driverId),by:who(),passedAt:now,moved:ts.length,ranges};
 try{await A().merge('intake/'+dt,{date:dt,pk});await A().merge('baton/'+b.id,rec)}catch(e){X.busy=false;A().toast('Not saved. Check your connection.');return false}
 X.busy=false;X.undo={id:b.id,dt,prev,pk,at:now};X.done={id:b.id,to,n:ts.length,ranges};X.step='done';
 const i=X.list.findIndex(x=>x.id===b.id);if(i>=0)X.list[i]={...X.list[i],...rec};
 try{A().syncPortals&&A().syncPortals(true)}catch(e){}try{A().alertsRefresh&&A().alertsRefresh()}catch(e){}
 try{A().toast(`${pkTxt(ts.length)} moved to ${dFirst(to)}`,()=>undo(),15000)}catch(e){}paint();return true}
async function undo(){const u=X.undo;if(!u)return false;X.undo=null;const pk={};Object.entries(u.prev).forEach(([t,v])=>pk[t]=restoreVal(v,u.pk[t]));
 try{await A().merge('intake/'+u.dt,{date:u.dt,pk});await A().merge('baton/'+u.id,{status:'open',to:null,toName:null,fromName:null,by:null,passedAt:null,moved:null,ranges:null})}catch(e){A().toast('Undo could not be saved.');return false}
 const i=X.list.findIndex(x=>x.id===u.id);if(i>=0)X.list[i]={...X.list[i],status:'open',to:null,toName:null,passedAt:null,moved:null,ranges:null};
 if(X.done&&X.done.id===u.id){X.done=null;X.step='pick';X.to=''}try{A().syncPortals&&A().syncPortals(true)}catch(e){}A().toast('Undone: packages back with '+dFirst(byId(u.id)?byId(u.id).driverId:''));paint();return true}
async function dismiss(id){const b=byId(id);if(!b)return false;try{await A().merge('baton/'+id,{status:'closed',by:who(),closedAt:Date.now()})}catch(e){A().toast('Not saved. Check your connection.');return false}
 const i=X.list.findIndex(x=>x.id===id);if(i>=0)X.list[i]={...X.list[i],status:'closed'};close();try{A().syncPortals&&A().syncPortals(true);A().alertsRefresh()}catch(e){}A().toast('Marked handled');paint();return true}

// ---------- texts ----------
function smsTo(id,body){const d=drv(id),ph=d&&String(d.phone||'').replace(/[^0-9+]/g,'');return ph?`sms:${ph}?&body=${encodeURIComponent(body)}`:''}
function textNew(b,done){return`Hi ${dFirst(done.to)}, it's ${who()} at D.A. Logistics. ${dFirst(b.driverId)} can't finish today (${(REASON[b.reason]||'emergency').toLowerCase()}). I moved ${pkTxt(done.n)} to you: ${done.ranges}. They're on your driver page now. Reply OK and I'll text you where to grab them. Thank you!`}
function textOld(b,done){return`Hi ${dFirst(b.driverId)}, it's ${who()}. Got your message. ${dShort(done.to)} is taking your ${pkTxt(done.n)} (${done.ranges}). Please keep them safe until they're picked up. Hope you're OK.`}

// ---------- package timeline ----------
function events(t){t=String(t||'').toUpperCase();const out=[];X.list.forEach(b=>{if(b.status!=='passed'||!(b.items||[]).includes(t))return;
 const IN=intakeOf(b.date),v=IN[t];if(!v||!v.bt||v.bt.id!==b.id)return;
 out.push({at:ms(b.at),dt:b.date,x:`${dName(b.driverId)} asked to pass their route (${REASON[b.reason]||'Other'}${b.note?' · “'+b.note+'”':''})`,drv:b.driverId,bad:1});
 out.push({at:ms(b.passedAt),dt:b.date,x:`Baton: passed from ${dName(b.driverId)} to ${dName(b.to)} by ${b.by||'the team'} (${pkTxt(+b.moved||0)}${b.ranges?' · '+b.ranges:''})`,drv:b.to})});return out}
// Driver page part: their own request today (passed → "Your packages were passed to …") and batons they got today.
function portalPart(d){if(!d||d.status==='Blacklisted')return null;const t=today(),mine=X.list.filter(b=>b.driverId===d.id&&b.date===t).sort((a,b)=>ms(b.at)-ms(a.at))[0],
 got=X.list.filter(b=>b.to===d.id&&b.date===t&&b.status==='passed').map(b=>({fr:dShort(b.driverId),n:+b.moved||0,rg:String(b.ranges||'').slice(0,120)}));
 if(!mine&&!got.length)return null;return{...(mine?{st:mine.status,to:mine.status==='passed'?mine.toName||dShort(mine.to):'',n:+mine.moved||+mine.count||0,rg:mine.status==='passed'?String(mine.ranges||'').slice(0,120):'',at:ms(mine.passedAt||mine.at)}:{}),...(got.length?{got:got.slice(0,5)}:{})}}

// ---------- alerts + red bar ----------
function line(b){const n=still(b).length,rg=rangesFor(still(b),b.date);return`${pkTxt(n)}${rg?' ('+rg+')':''} · ${REASON[b.reason]||'Other'}`}
function alerts(){if(!X.started)return[];return openList().map(b=>({cat:'Drivers',hot:true,key:'baton:'+b.id,html:`<strong>${E(dShort(b.driverId))}</strong> can't finish and needs their route passed: ${E(line(b))}. Sent ${E(tm(ms(b.at)))}. <a href="#home" data-baton="${E(b.id)}">Give to…</a>`}))}
let cssDone=false;function css(){if(cssDone)return;cssDone=true;const s=document.createElement('style');s.id='btnCss';s.textContent=`
.btbar{position:fixed;left:10px;right:10px;margin:0 auto;max-width:560px;z-index:2147482980;display:flex;gap:10px;align-items:center;padding:10px 10px 10px 14px;border-radius:18px;background:linear-gradient(135deg,#5a1410,#2a0b09);border:1px solid #e5534b;box-shadow:0 14px 36px rgba(0,0,0,.55),0 0 0 3px rgba(229,83,75,.18);color:#ffe3df;font:600 14.5px/1.3 Inter,system-ui,sans-serif;box-sizing:border-box}
.btbar svg{flex:0 0 auto;color:#ff9a92}.btbar .t{flex:1 1 auto;min-width:0;overflow-wrap:anywhere}.btbar b{color:#fff}
.btbar button{flex:0 0 auto;min-height:46px;padding:0 14px;border-radius:13px;border:0;background:#ff6b61;color:#1a0503;font:800 15px Inter,sans-serif;cursor:pointer}
html.uxT2 .btbar{zoom:1.22}
@media (prefers-reduced-motion:no-preference){.btbar{animation:btpulse 2.4s ease-in-out infinite}@keyframes btpulse{0%,100%{box-shadow:0 14px 36px rgba(0,0,0,.55),0 0 0 3px rgba(229,83,75,.18)}50%{box-shadow:0 14px 36px rgba(0,0,0,.55),0 0 0 7px rgba(229,83,75,.08)}}}
.btov{position:fixed;inset:0;z-index:2147483000;display:flex;flex-direction:column;overflow-y:auto;overscroll-behavior:contain;background:radial-gradient(circle at 50% -10%,rgba(229,83,75,.22),#0b0b0b 58%),#0b0b0b;color:#f5f1e6;padding:calc(env(safe-area-inset-top) + 14px) 16px calc(env(safe-area-inset-bottom) + 20px);font:16px/1.45 Inter,system-ui,sans-serif;box-sizing:border-box}
html.uxT2 .btov{zoom:1.22}.btov *{box-sizing:border-box}
.btov .in{width:100%;max-width:520px;margin:0 auto}
.btov .hd{display:flex;justify-content:space-between;gap:10px;align-items:flex-start}
.btov .k{display:flex;align-items:center;gap:6px;font:800 12px/1.2 Inter,sans-serif;letter-spacing:.14em;color:#ff9a92;text-transform:uppercase}
.btov h2{margin:4px 0 0;font:700 26px/1.15 'Space Grotesk',Inter,sans-serif;overflow-wrap:anywhere}
.btov .x{width:48px;height:48px;flex:0 0 auto;border-radius:14px;border:1px solid #333;background:#151515;color:#f5f1e6;display:flex;align-items:center;justify-content:center;cursor:pointer}
.btov .why{margin:10px 0 0;padding:12px 14px;border-radius:16px;background:rgba(229,83,75,.1);border:1px solid rgba(229,83,75,.4);overflow-wrap:anywhere}
.btov .why b{color:#ffc9c3}.btov .why q{display:block;margin-top:4px;color:#f5f1e6;font-style:italic}
.btov .rg{margin:14px 0 0;padding:16px 14px;border-radius:18px;border:1px solid rgba(212,175,55,.5);background:linear-gradient(160deg,rgba(212,175,55,.14),rgba(20,18,14,.95) 60%)}
.btov .rg .n{font:700 40px/1 'Space Grotesk',Inter,sans-serif;color:#f3d77a;font-variant-numeric:tabular-nums}
.btov .rg .r{margin:6px 0 0;font:700 19px/1.3 'Space Grotesk',Inter,sans-serif;color:#f5f1e6;overflow-wrap:anywhere}
.btov .rg small{display:block;margin-top:6px;color:#cfc8bb;font-size:13.5px}
.btov .lv{display:flex;gap:8px;align-items:flex-start;margin:10px 0 0;color:#cfc8bb;font-size:14.5px;overflow-wrap:anywhere}.btov .lv svg{flex:0 0 auto;color:#d4af37;margin-top:2px}
.btov h3{margin:18px 0 8px;font:700 17px 'Space Grotesk',Inter,sans-serif}
.btov .cd{display:flex;width:100%;text-align:left;gap:10px;align-items:center;padding:12px 14px;margin:0 0 8px;border-radius:16px;border:1px solid #2b2b2b;background:#141414;color:#f5f1e6;cursor:pointer;font:inherit;min-height:64px}
.btov .cd[aria-pressed=true]{border-color:#d4af37;box-shadow:0 0 0 1px rgba(212,175,55,.4);background:linear-gradient(160deg,rgba(212,175,55,.16),#141414 70%)}
.btov .cd .nm{flex:1 1 auto;min-width:0}.btov .cd .nm b{display:block;font-size:16.5px}.btov .cd .nm span{display:flex;flex-wrap:wrap;gap:5px;margin-top:5px}
.btov .cd i{font-style:normal;font:700 12px/1.3 Inter,sans-serif;padding:3px 8px;border-radius:99px;border:1px solid rgba(255,255,255,.14);color:#e9e2d0;white-space:nowrap}
.btov .cd i.ok{border-color:rgba(143,227,168,.5);color:#bff0cd}.btov .cd i.g{border-color:rgba(212,175,55,.55);color:#f3d77a}.btov .cd i.w{border-color:rgba(255,170,90,.55);color:#ffcf9a}.btov .cd i.m{color:#a8a29a}
.btov .cd .go{flex:0 0 auto;white-space:nowrap;font:800 14px Inter,sans-serif;color:#d4af37}
.btov .bt{display:flex;gap:8px;flex-wrap:wrap;margin:14px 0 0}
.btov .bt>*{flex:1 1 160px;min-height:52px;border-radius:15px;font:800 16px Inter,sans-serif;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:8px;padding:0 16px;border:1px solid rgba(212,175,55,.5);background:transparent;color:#f3d77a;text-decoration:none;text-align:center}
.btov .bt .g{border:0;background:linear-gradient(160deg,#f3d77a,#d4af37 55%,#b8901f);color:#0b0b0b}
.btov .bt .q{border-color:#333;color:#cfc8bb;font-weight:700}
.btov .note{color:#a8a29a;font-size:14px;margin:8px 0 0}.btov .warn{color:#ffcf9a}
.btov .more{background:none;border:0;color:#d4af37;font:700 15px Inter,sans-serif;cursor:pointer;min-height:44px;padding:0}
.btov .ok{display:flex;gap:10px;align-items:flex-start;margin:14px 0 0;padding:14px;border-radius:16px;border:1px solid rgba(143,227,168,.45);background:rgba(143,227,168,.08);font-size:16px;overflow-wrap:anywhere}.btov .ok svg{color:#8fe3a8;flex:0 0 auto;margin-top:2px}
@media (prefers-reduced-motion:no-preference){.btov .in{animation:btin .22s ease-out}@keyframes btin{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:none}}}`;document.head.appendChild(s)}
function bar(){const L=openList();let el=$('#btBar');if(!L.length||X.open){if(el)el.remove();return}css();
 if(!el){el=document.createElement('div');el.id='btBar';el.className='btbar';el.setAttribute('role','alert');document.documentElement.appendChild(el)}
 const b=L[0],h=`${SV('alert',22)}<span class="t"><b>${E(dShort(b.driverId))}</b> needs their route passed · ${E(pkTxt(still(b).length))}${L.length>1?` <span>+${L.length-1} more</span>`:''}</span><button type="button" data-baton="${E(b.id)}">Give to…</button>`;
 if(el.dataset.sig!==h){el.innerHTML=h;el.dataset.sig=h}
 const nav=$('#nav');let off=12;if(nav){const r=nav.getBoundingClientRect();if(r.height&&r.top>innerHeight/2)off=Math.max(12,innerHeight-r.top+10)}el.style.bottom=`calc(env(safe-area-inset-bottom) + ${off}px)`}

// ---------- the sheet ----------
function sheetHtml(){const b=byId(X.open);if(!b)return'';const n=still(b),rg=rangesFor(n,b.date),lv=liveOf(b.driverId,b.date),gone=b.count-n.length;
 const head=`<div class="hd"><div><span class="k">${SV('alert',14)} Emergency · pass the route</span><h2>${E(dName(b.driverId))}</h2></div><button type="button" class="x" data-btx aria-label="Close">${SV('x',22)}</button></div>`;
 if(X.step==='done'&&X.done&&X.done.id===b.id){const d=X.done,a=smsTo(d.to,textNew(b,d)),o=smsTo(b.driverId,textOld(b,d));
  return head+`<div class="ok">${SV('check',22)}<div><b>Passed to ${E(dShort(d.to))}</b><br>${E(pkTxt(d.n))} · ${E(d.ranges)}. ${E(dFirst(b.driverId))}'s page now says their packages were passed.</div></div>
  <div class="bt">${a?`<a class="g" href="${E(a)}" data-bttext="new">${SV('msg')} Text ${E(dFirst(d.to))}</a>`:`<span class="q">No phone for ${E(dFirst(d.to))}</span>`}${o?`<a href="${E(o)}" data-bttext="old">${SV('msg')} Text ${E(dFirst(b.driverId))}</a>`:''}</div>
  <div class="bt">${X.undo&&X.undo.id===b.id?`<button type="button" class="q" data-btundo>${SV('undo')} Undo</button>`:''}<button type="button" class="q" data-btx>Done</button></div>`}
 const why=`<div class="why"><b>${E(REASON[b.reason]||'Other')}</b> · sent ${E(tm(ms(b.at)))}${b.note?`<q>${E(b.note)}</q>`:''}</div>`;
 const box=`<div class="rg"><span class="n">${n.length}</span> <span class="note" style="display:inline">${n.length===1?'package still with':'packages still with'} ${E(dFirst(b.driverId))}</span><div class="r">${E(rg||'—')}</div>${gone>0?`<small>${gone} of the ${b.count} they listed were already moved, delivered or reported.</small>`:''}</div>
  ${lv?`<div class="lv">${SV('pin')}<span>Route status: <b>${E(LIVE[lv.status]||lv.status)}</b>${lv.left>=0?' · '+lv.left+' left':''} · ${E(tm(ms(lv.at)))}</span></div>`:`<div class="lv">${SV('pin')}<span>No route status from ${E(dFirst(b.driverId))} today — call or text to find out where they are.</span></div>`}`;
 if(!n.length)return head+why+box+`<p class="note">Nothing left to move.</p><div class="bt"><button type="button" class="q" data-btdismiss>Mark handled</button></div>`;
 const C=cands(b.id),show=X.all?C:C.slice(0,6),mine=myOwn(),other=mine==='own:konnor'?'own:bryan':'own:konnor';
 if(X.step==='confirm'&&X.to){const c=C.find(x=>x.id===X.to),over=c&&c.cap&&c.load+n.length>c.cap;
  return head+why+box+`<h3>Give ${E(pkTxt(n.length))} to ${E(dShort(X.to))}?</h3><p class="note">Moves them off ${E(dFirst(b.driverId))}'s list and onto ${E(dFirst(X.to))}'s, like Move on the Assign page.${over?` <span class="warn">That's ${c.load+n.length} for ${E(dFirst(X.to))} — more than a ${E(c.car)} usually fits (${c.cap}).</span>`:''}</p>
  <div class="bt"><button type="button" class="g" data-btgo>${SV('hand')} Give to ${E(dFirst(X.to))}</button><button type="button" class="q" data-btback>Back</button></div>`}
 const row=c=>{const ch=[c.done?'<i class="ok">Done for the day</i>':c.lv?`<i>${E(LIVE[c.lv.status]||c.lv.status)}${c.lv.left>=0?' · '+c.lv.left+' left':''}</i>`:c.yes?'<i>Working today</i>':'<i class="m">Not on today\'s crew</i>',
   `<i class="m">Has ${c.load} today</i>`,c.cap?(c.fits?`<i class="g">${E(c.car||'Max')} · room for ${Math.max(0,c.room)}</i>`:`<i class="w">${E(c.car||'Max')} · over by ${c.load+n.length-c.cap}</i>`):''].join('');
  return`<button type="button" class="cd" data-btto="${E(c.id)}" aria-pressed="${X.to===c.id}"><span class="nm"><b>${E(c.name)}</b><span>${ch}</span></span><span class="go">Give ›</span></button>`};
 return head+why+box+`<h3>Give to…</h3>${C.length?show.map(row).join(''):'<p class="note">No other driver is working today.</p>'}${C.length>6&&!X.all?`<button type="button" class="more" data-btall>Show all ${C.length} drivers</button>`:''}
  <button type="button" class="cd" data-btto="${mine}"><span class="nm"><b>${E(dName(mine))} (me)</b><span><i class="m">Owner route</i></span></span><span class="go">Give ›</span></button>
  <button type="button" class="cd" data-btto="${other}"><span class="nm"><b>${E(dName(other))}</b><span><i class="m">Owner route</i></span></span><span class="go">Give ›</span></button>
  <div class="bt"><button type="button" class="q" data-btdismiss>Handled another way</button></div>`}
function paint(){bar();const ov=$('#btOv');if(!X.open){if(ov)ov.remove();return}css();let el=ov;
 if(!el){el=document.createElement('div');el.id='btOv';el.className='btov';el.setAttribute('role','dialog');el.setAttribute('aria-modal','true');el.setAttribute('aria-label','Pass the route');el.innerHTML='<div class="in"></div>';document.documentElement.appendChild(el)}
 const h=sheetHtml();if(!h){close();return}const i=el.querySelector('.in');if(i.dataset.sig!==h){i.innerHTML=h;i.dataset.sig=h}}
function open(id){if(!byId(id))return false;X.open=id;X.to='';X.all=false;X.step=byId(id).status==='passed'&&X.done&&X.done.id===id?'done':'pick';
 const dl=$('#alerts');try{if(dl&&dl.open)dl.close()}catch(e){}watchLive();paint();const x=$('#btOv .x');if(x)x.focus();return true}
function close(){X.open='';X.to='';X.step='pick';paint()}

document.addEventListener('click',async e=>{const b=e.target.closest('[data-baton],#btOv [data-btx],#btOv [data-btto],#btOv [data-btgo],#btOv [data-btback],#btOv [data-btall],#btOv [data-btundo],#btOv [data-btdismiss]');if(!b)return;
 if(b.dataset.baton){e.preventDefault();open(b.dataset.baton);return}
 if(b.matches('[data-btx]')){e.preventDefault();close();return}
 if(b.dataset.btto){e.preventDefault();X.to=b.dataset.btto;X.step='confirm';paint();return}
 if(b.matches('[data-btback]')){e.preventDefault();X.step='pick';paint();return}
 if(b.matches('[data-btall]')){e.preventDefault();X.all=true;paint();return}
 if(b.matches('[data-btgo]')){e.preventDefault();b.disabled=true;await give(X.open,X.to);return}
 if(b.matches('[data-btundo]')){e.preventDefault();await undo();return}
 if(b.matches('[data-btdismiss]')){e.preventDefault();if(b.dataset.sure){await dismiss(X.open)}else{b.dataset.sure=1;b.textContent='Tap again: mark handled (no packages move)'}}});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&X.open)close()});
addEventListener('resize',()=>{if($('#btBar'))bar()});

// ---------- watch ----------
function watchLive(){if(X.liveOn)return;X.liveOn=true;try{A().watch('live',L=>{X.live=L;paint()})}catch(e){}}
let tries=0;
function start(){if(X.started)return;const da=A();if(!da||!da.S||!da.S.loaded||!da.watch||!da.user){if(tries++<120)setTimeout(start,500);return}X.started=true;
 try{da.watch('baton',L=>{const fresh=X.seen?L.filter(b=>b.status==='open'&&b.date===today()&&!X.seen.has(b.id+':open')&&!isBL(b.driverId)):[];
  X.list=L;X.seen=new Set(L.map(b=>b.id+':'+b.status));if(openList().length)watchLive();
  fresh.forEach(b=>{try{da.toast(`${dShort(b.driverId)} needs their route passed (${REASON[b.reason]||'emergency'})`)}catch(e){}try{navigator.vibrate&&navigator.vibrate([120,60,120])}catch(e){}});
  try{da.syncPortals&&da.syncPortals()}catch(e){}try{da.alertsRefresh&&da.alertsRefresh()}catch(e){}paint()})}catch(e){console.error('baton',e)}paint()}
(window.DA_RENDER=window.DA_RENDER||[]).push(()=>{start();paint()});
(window.DA_ALERTS=window.DA_ALERTS||[]).push(alerts);
window.DA_BATON={list:()=>X.list,openList,open,close,give,undo,dismiss,cands,still,events,portalPart,alerts,rangesFor,textNew,textOld,REASON,state:X};
setTimeout(start,0);
})();

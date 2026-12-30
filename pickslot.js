// Staggered pickup times (main app add-on, section #pickslot "Pickup times").
// From tomorrow's confirmed drivers, the pickup time each one asked for (replies → schedule.pickup) and how many packages they're
// expected to carry (route plan → today's assignments → their usual load), it proposes pickup slots 10:00 AM–3:00 PM so the warehouse
// never has more than N drivers in a 15-minute window (setting, default 2). Bigger routes go earlier; drivers' own times are kept
// when there's room, and every move away from what a driver asked for is shown as a conflict.
// Saves the chosen time next to the driver's own request: schedule/<date>_<driverId>.slot = 'HH:MM' (+ slotBy, slotAt, slotSent),
// written with DA.merge so the reply sync keeps it. The driver page shows "Your pickup: 10:30 AM" (portal JSON sched[].slot).
// "Send times" = one prefilled text per driver (sms: link, no paid SMS). Warehouse tab: today's arrivals timeline.
// Blacklisted drivers are never listed or texted.
(function(){'use strict';
if(window.DAPICKSLOT)return;
const A=()=>window.DA,S=()=>window.DA.S,E=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const $=s=>document.querySelector(s);
const FIRST=10*60,LAST=15*60,STEP=15;
const SLOTS=(()=>{const o=[];for(let m=FIRST;m<=LAST;m+=STEP)o.push(m);return o})();
const toM=v=>{const m=String(v||'').match(/^(\d{1,2}):(\d{2})$/);return m?+m[1]*60+ +m[2]:null};
const toS=m=>String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0');
const nice=v=>{const m=typeof v==='number'?v:toM(v);if(m==null)return'';const h=Math.floor(m/60),mi=m%60;return (h%12||12)+':'+String(mi).padStart(2,'0')+(h<12?' AM':' PM')};
const snap=m=>Math.min(LAST,Math.max(FIRST,Math.round((m-FIRST)/STEP)*STEP+FIRST));
const st={started:false,tab:'plan',cap:2,draft:{},sel:'',drag:null,sig:'',sheet:null,dt:''};
try{const c=+localStorage.getItem('ps:cap');if(c>=1&&c<=6)st.cap=c;st.tab=localStorage.getItem('ps:tab')==='today'?'today':'plan'}catch(e){}
const me=()=>{const u=A().user;return (u&&u.email)||''};
const IC={clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',alert:'<path d="M12 3l9.5 17h-19z"/><path d="M12 10v4M12 17.2v.3"/>',check:'<path d="M5 12.5l4.2 4.2L19 7"/>',msg:'<path d="M4 5h16v11H8l-4 4z"/>',spark:'<path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5L18 18M6 18l2.5-2.5M15.5 8.5L18 6"/>',grip:'<path d="M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01"/>',x:'<path d="M6 6l12 12M18 6L6 18"/>',truck:'<path d="M3 6h11v9H3zM14 9h4l3 3v3h-7z"/><circle cx="7" cy="17.5" r="1.8"/><circle cx="17" cy="17.5" r="1.8"/>'};
const SV=(k,s=18)=>`<svg viewBox="0 0 24 24" width="${s}" height="${s}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${IC[k]}</svg>`;
const drv=id=>(S().drivers||[]).find(d=>d.id===id);
const bl=d=>d&&d.status==='Blacklisted';
function shortN(n){const p=String(n||'').trim().split(/\s+/);return p.length>1?p[0]+' '+p[p.length-1][0].toUpperCase()+'.':p[0]||'Driver'}
const tomorrow=()=>A().addDays(A().today(),1);
const dayName=dt=>new Date(dt+'T12:00:00').toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric'});
const nowM=()=>{const p=new Date().toLocaleTimeString('en-GB',{timeZone:'America/Phoenix',hour:'2-digit',minute:'2-digit',hour12:false});return toM(p)};

// ---------- data ----------
function intakeCount(id,dt){const r=(S().intake||[]).find(x=>x.id===dt),pk=r&&r.pk||{};let n=0,g=0;Object.values(pk).forEach(v=>{if(v&&v.d===id&&!v.np){n++;if(v.g)g++}});return{n,g}}
function usual(name){const t=A().today(),from=A().addDays(t,-14),R=(S().deliveries||[]).filter(x=>x.driver===name&&x.date>=from&&x.date<t),days=new Set(R.map(x=>x.date)).size;return days?Math.round(R.reduce((a,x)=>a+(+x.packages||0),0)/days):0}
// Expected packages: tomorrow's route plan, then packages already assigned for that day, then their usual load (last 14 days).
function expected(id,dt,name){const p=(S().schedule||[]).find(x=>x.id==='plan_'+dt),a=p&&p.assign&&p.assign[id];if(a&&!a.noShow&&+a.pk>0)return{n:+a.pk,src:'route plan'};
 const c=intakeCount(id,dt).n;if(c)return{n:c,src:'assigned'};const u=usual(name);return u?{n:u,src:'usual'}:{n:0,src:''}}
function crew(dt){return (S().schedule||[]).filter(x=>x.date===dt&&x.reply==='yes'&&x.driverId).map(x=>{const d=drv(x.driverId);if(!d||bl(d)||d.status==='Applicant')return null;
  const e=expected(d.id,dt,d.name);return{id:d.id,name:d.name,short:shortN(d.name),first:String(d.name).split(' ')[0],phone:d.phone||'',req:toM(x.pickup)!=null&&toM(x.pickup)>=FIRST&&toM(x.pickup)<=LAST?x.pickup:'',slot:toM(x.slot)!=null?x.slot:'',sent:+x.slotSent||0,schId:x.id||dt+'_'+d.id,exp:e.n,src:e.src}})
 .filter(Boolean).sort((a,b)=>b.exp-a.exp||a.name.localeCompare(b.name))}

// ---------- suggestion ----------
// 1) drivers who asked for a time, earliest request first (bigger route first on ties): their own slot if there's room, otherwise the
//    nearest slot with room (bigger routes look earlier first, smaller ones later first). 2) everyone else, biggest route first,
//    gets the earliest slot with room.
function suggest(C,cap){const load={},out={},take=m=>{load[m]=(load[m]||0)+1};const free=m=>(load[m]||0)<cap;
 const ex=C.map(c=>c.exp).sort((a,b)=>a-b),med=ex.length?ex[Math.floor(ex.length/2)]:0;
 const near=(m,early)=>{for(let k=0;k<=SLOTS.length;k++){const L=k?(early?[m-k*STEP,m+k*STEP]:[m+k*STEP,m-k*STEP]):[m];for(const x of L)if(x>=FIRST&&x<=LAST&&free(x))return x}return null};
 C.filter(c=>c.req).sort((a,b)=>toM(a.req)-toM(b.req)||b.exp-a.exp).forEach(c=>{const m=near(snap(toM(c.req)),c.exp>=med);const s=m==null?snap(toM(c.req)):m;out[c.id]=toS(s);take(s)});
 C.filter(c=>!c.req).sort((a,b)=>b.exp-a.exp||a.name.localeCompare(b.name)).forEach(c=>{const m=near(FIRST,false);const s=m==null?LAST:m;out[c.id]=toS(s);take(s)});
 return out}
// Effective plan: unsaved change → saved slot → suggestion.
function planOf(dt){const C=crew(dt),sug=suggest(C,st.cap),L=C.map(c=>{if(st.draft[c.id]&&st.draft[c.id]===c.slot)delete st.draft[c.id];const s=st.draft[c.id]||c.slot||sug[c.id];return{...c,eff:s,saved:!!c.slot&&c.slot===s,changed:!!st.draft[c.id]&&st.draft[c.id]!==c.slot,conflict:!!c.req&&c.req!==s}});
 const per={};L.forEach(c=>{const m=toM(c.eff);(per[m]=per[m]||[]).push(c)});const over=Object.entries(per).filter(([m,l])=>l.length>st.cap).map(([m])=>+m);return{C:L,per,over,sug}}

// ---------- writes ----------
async function saveAll(dt){const P=planOf(dt),now=Date.now();let n=0;P.C.forEach(c=>{st.draft[c.id]=c.eff});
 for(const c of P.C){if(c.slot===c.eff)continue;try{await A().merge('schedule/'+c.schId,{slot:c.eff,slotBy:me(),slotAt:now,slotSent:null});n++}catch(e){toast('Some times weren\'t saved. Check your connection.');return -1}}
 return n}
async function markSent(dt,id){const c=crew(dt).find(x=>x.id===id);if(!c)return;try{await A().merge('schedule/'+c.schId,{slotSent:Date.now()})}catch(e){}}
function toast(m){try{A().toast(m)}catch(e){}}
function smsText(c,dt){const asked=c.req&&c.req!==c.eff?` You asked for ${nice(c.req)}; we moved you a little so the warehouse isn't crowded.`:'';
 return `Hi ${c.first}, your pickup time for ${dayName(dt)} is ${nice(c.eff)} at the warehouse.${asked} Please come at your time so everyone is in and out fast. Reply if it doesn't work. - D.A. Logistics`}
const smsHref=(c,dt)=>`sms:${String(c.phone).replace(/[^0-9+]/g,'')}?&body=${encodeURIComponent(smsText(c,dt))}`;

// ---------- view ----------
const STYLE=`
.ps{--g:#d4af37;--g2:#f3d77a}
.ps .pstabs{display:grid;grid-template-columns:1fr 1fr;gap:6px;padding:4px;border-radius:16px;background:#121212;border:1px solid #262626;margin:0 0 12px}
.ps .pstabs button{min-height:46px;border:0;border-radius:12px;background:transparent;color:#cfc8bb;font:600 15px Inter,sans-serif;cursor:pointer}
.ps .pstabs button[aria-pressed="true"]{background:linear-gradient(180deg,#e3c25a,#b8901f);color:#111}
.ps .pscard{border:1px solid #262626;background:#131313;border-radius:18px;padding:14px;margin:0 0 12px}
.ps .pshd{display:flex;justify-content:space-between;align-items:flex-start;gap:10px;flex-wrap:wrap}
.ps .pshd h3{margin:0;font:700 19px/1.2 'Space Grotesk',Inter,sans-serif}.ps .pshd p{margin:2px 0 0;color:#a8a29a;font-size:14px}
.ps .pscap{display:flex;align-items:center;gap:6px;font-size:14px;color:#cfc8bb}
.ps .pscap button{width:44px;height:44px;border-radius:12px;border:1px solid #333;background:#161616;color:#f5f1e6;font-size:20px;cursor:pointer}
.ps .pscap b{min-width:22px;text-align:center;font:700 20px 'Space Grotesk',sans-serif;color:var(--g2)}
.ps .psbad{display:flex;gap:8px;align-items:flex-start;margin:10px 0 0;padding:10px 12px;border-radius:14px;border:1px solid rgba(240,162,74,.55);background:rgba(240,162,74,.08);color:#f3c07a;font-size:14.5px}
.ps .psbad svg{flex:0 0 auto;margin-top:2px}.ps .psbad ul{margin:4px 0 0;padding-left:18px}
.ps .psbtns{display:flex;gap:8px;flex-wrap:wrap;margin:12px 0 0}
.ps .psbtn{flex:1 1 140px;min-height:50px;border-radius:14px;border:1px solid #3a3a3a;background:#1a1a1a;color:#f5f1e6;font:700 15px Inter,sans-serif;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:8px}
.ps .psbtn.gold{border:0;background:linear-gradient(160deg,#f3d77a,#d4af37 55%,#b8901f);color:#0b0b0b}
.ps .pstl{position:relative;margin:4px 0 0}
.ps .psrow{display:grid;grid-template-columns:70px minmax(0,1fr);align-items:stretch;min-height:44px;border-top:1px solid #1f1f1f}
.ps .psrow:first-child{border-top:0}
.ps .psrow .pst{font:600 13px/1 Inter,sans-serif;color:#7d776e;padding-top:14px;font-variant-numeric:tabular-nums;white-space:nowrap}
.ps .psrow.hr .pst{color:#cfc8bb}
.ps .psrow .psl{display:flex;flex-wrap:wrap;gap:6px;align-items:center;padding:5px 6px;border-radius:12px;min-width:0;transition:background .12s}
.ps .psrow.full .psl{background:rgba(212,175,55,.05)}
.ps .psrow.over .psl{background:rgba(229,83,75,.12);box-shadow:inset 0 0 0 1px rgba(229,83,75,.5)}
.ps .psrow.over .pst{color:#ff9a92}
.ps .psrow.hot .psl{background:rgba(212,175,55,.16);box-shadow:inset 0 0 0 2px rgba(212,175,55,.7)}
.ps .psrow .pscnt{margin-left:auto;font:600 12px Inter,sans-serif;color:#7d776e;padding:0 4px}
.ps .psrow.over .pscnt{color:#ff9a92}
.ps.pick .psrow .psl{cursor:pointer}.ps.pick .psrow:hover .psl{background:rgba(212,175,55,.08)}
.ps .pschip{display:inline-flex;align-items:center;gap:6px;min-height:36px;max-width:100%;padding:3px 10px 3px 6px;border-radius:12px;border:1px solid rgba(212,175,55,.45);background:linear-gradient(180deg,#1e1a10,#15130e);color:#f5f1e6;font:600 14px Inter,sans-serif;cursor:grab;touch-action:none;user-select:none;-webkit-user-select:none}
.ps .pschip svg.grip{color:#6f6758;flex:0 0 auto}
.ps .pschip b{font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0}
.ps .pschip small{color:var(--g2);font:700 12.5px 'Space Grotesk',sans-serif;white-space:nowrap}
.ps .pschip .ask{color:#f3c07a;font:600 11.5px Inter,sans-serif;white-space:nowrap}
.ps .pschip.cf{border-color:rgba(240,162,74,.7)}
.ps .pschip.ch{box-shadow:0 0 0 2px rgba(212,175,55,.35)}
.ps .pschip[aria-pressed="true"]{border-color:var(--g);background:linear-gradient(180deg,rgba(212,175,55,.35),rgba(212,175,55,.12))}
.ps .pschip:focus-visible{outline:3px solid var(--g2);outline-offset:2px}
.ps .psleg{display:flex;flex-wrap:wrap;gap:6px 14px;margin:10px 0 0;color:#a8a29a;font-size:13px}
.ps .psleg i{display:inline-block;width:12px;height:12px;border-radius:4px;vertical-align:-1px;margin-right:5px;border:1px solid rgba(212,175,55,.45)}
.ps .psleg i.cf{border-color:rgba(240,162,74,.8)}.ps .psleg i.ov{background:rgba(229,83,75,.25);border-color:rgba(229,83,75,.6)}
.ps .psempty{color:#a8a29a;text-align:center;padding:18px 6px;margin:0}
.ps .psnow{position:relative;display:flex;align-items:center;gap:8px;margin:0;color:#ff9a92;font:700 12.5px Inter,sans-serif}
.ps .psnow:after{content:"";flex:1;height:2px;background:linear-gradient(90deg,#e5534b,transparent)}
.ps .psar{display:grid;grid-template-columns:70px minmax(0,1fr) auto;gap:10px;align-items:center;min-height:56px;padding:6px 0;border-top:1px solid #1f1f1f}
.ps .psar:first-child{border-top:0}
.ps .psar .t{font:700 15px 'Space Grotesk',sans-serif;color:var(--g2);font-variant-numeric:tabular-nums;white-space:nowrap}
.ps .psar .n{min-width:0}.ps .psar .n b{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.ps .psar .n small{display:block;color:#a8a29a;font-size:13px}
.ps .pill{display:inline-flex;align-items:center;gap:5px;padding:4px 10px;border-radius:999px;font:700 12.5px Inter,sans-serif;white-space:nowrap;border:1px solid #444;color:#cfc8bb}
.ps .pill.ok{border-color:rgba(212,175,55,.6);color:var(--g2);background:rgba(212,175,55,.1)}
.ps .pill.due{border-color:rgba(240,162,74,.6);color:#f3c07a}
.ps .pill.late{border-color:rgba(229,83,75,.6);color:#ff9a92;background:rgba(229,83,75,.1)}
.ps .psnext{display:flex;gap:10px;align-items:center;padding:12px;border-radius:14px;background:linear-gradient(160deg,rgba(212,175,55,.16),rgba(212,175,55,.04));border:1px solid rgba(212,175,55,.45);margin:0 0 10px;font-size:15px}
.ps .psnext svg{color:var(--g);flex:0 0 auto}
.ps .psheat{display:flex;gap:2px;margin:10px 0 2px;height:26px;align-items:flex-end}
.ps .psheat i{flex:1;background:#232323;border-radius:3px 3px 0 0;min-height:3px}
.ps .psheat i.on{background:linear-gradient(180deg,#f3d77a,#b8901f)}.ps .psheat i.ov{background:#e5534b}
.ps .psaxis{display:flex;justify-content:space-between;color:#7d776e;font-size:11.5px}
.psghost{position:fixed;z-index:2147482500;pointer-events:none;padding:8px 12px;border-radius:12px;background:#d4af37;color:#0b0b0b;font:700 14px Inter,sans-serif;box-shadow:0 12px 30px rgba(0,0,0,.5);transform:translate(-50%,-120%)}
.pssheet{position:fixed;inset:0;z-index:2147482000;display:flex;flex-direction:column;overflow-y:auto;overscroll-behavior:contain;background:rgba(8,8,8,.97);color:#f5f1e6;padding:calc(env(safe-area-inset-top) + 14px) 16px calc(env(safe-area-inset-bottom) + 18px);font:16px/1.45 Inter,system-ui,sans-serif;box-sizing:border-box}
html.uxT2 .pssheet{zoom:1.22}
.pssheet *{box-sizing:border-box}.pssheet .in{max-width:480px;width:100%;margin:0 auto}
.pssheet .hd{display:flex;justify-content:space-between;align-items:flex-start;gap:10px}
.pssheet .k{display:block;font:700 12px Inter,sans-serif;letter-spacing:.14em;color:#d4af37}.pssheet h2{margin:3px 0 0;font:700 24px/1.15 'Space Grotesk',Inter,sans-serif}
.pssheet .hd button{width:48px;height:48px;border-radius:14px;border:1px solid rgba(212,175,55,.5);background:transparent;color:#f3d77a;display:grid;place-items:center;cursor:pointer;flex:0 0 auto}
.pssheet p{color:#cfc8bb;font-size:14.5px;margin:8px 0 0}
.pssheet .row{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:10px;align-items:center;padding:10px 0;border-top:1px solid #222}
.pssheet .row b{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.pssheet .row small{display:block;color:#a8a29a;font-size:13px}
.pssheet .row a,.pssheet .row span.np{min-height:48px;min-width:110px;padding:0 14px;border-radius:14px;display:inline-flex;align-items:center;justify-content:center;gap:6px;font:700 15px Inter,sans-serif;text-decoration:none;background:linear-gradient(160deg,#f3d77a,#d4af37 55%,#b8901f);color:#0b0b0b}
.pssheet .row a.done{background:transparent;border:1px solid rgba(212,175,55,.5);color:#f3d77a}
.pssheet .row span.np{background:#1b1b1b;color:#7d776e;font-weight:600;font-size:13px}
.pssheet .go{display:flex;align-items:center;justify-content:center;gap:8px;width:100%;min-height:56px;margin:14px 0 6px;border-radius:16px;background:linear-gradient(160deg,#f3d77a,#d4af37 55%,#b8901f);color:#0b0b0b;font:700 17px 'Space Grotesk',Inter,sans-serif;text-decoration:none}
@media (prefers-reduced-motion:reduce){.ps .psrow .psl{transition:none}}
@media (min-width:900px){.ps .psgrid{display:grid;grid-template-columns:minmax(0,1.4fr) minmax(0,1fr);gap:14px;align-items:start}}
`;
function css(){if(!document.getElementById('psCss')){const s=document.createElement('style');s.id='psCss';s.textContent=STYLE;document.head.appendChild(s)}}
const onView=()=>A()&&A().view==='pickslot';

function planHtml(dt){const P=planOf(dt),C=P.C;
 if(!C.length)return`<div class="pscard"><div class="pshd"><div><h3>Pickups for ${E(dayName(dt))}</h3><p>Nobody has said yes for ${E(dayName(dt))} yet. Drivers who say yes and pick a time on their page show up here.</p></div></div></div>`;
 const cf=C.filter(c=>c.conflict),unsaved=C.filter(c=>c.slot!==c.eff).length,unsent=C.filter(c=>c.slot&&c.slot===c.eff&&!c.sent).length;
 const lastM=Math.max(...C.map(c=>toM(c.eff))),end=st.all?LAST:Math.min(LAST,Math.max(lastM+60,13*60));
 const rows=SLOTS.filter(m=>m<=end).map(m=>{const L=(P.per[m]||[]).slice().sort((a,b)=>b.exp-a.exp),n=L.length,cls=(n>st.cap?' over':n===st.cap?' full':'')+(m%60===0?' hr':'');
  return`<div class="psrow${cls}" data-pst="${toS(m)}"><span class="pst">${E(nice(m))}</span><div class="psl" data-psl="${toS(m)}">${L.map(c=>`<button type="button" class="pschip${c.conflict?' cf':''}${c.changed||c.slot!==c.eff?' ch':''}" data-psd="${E(c.id)}" aria-pressed="${st.sel===c.id}" aria-label="${E(c.name)}, ${E(nice(c.eff))}${c.req?', asked '+E(nice(c.req)):''}. Use arrow keys to move 15 minutes.">${SV('grip',14).replace('<svg','<svg class="grip"')}<b>${E(c.short)}</b>${c.exp?`<small>${c.exp}</small>`:''}${c.conflict?`<span class="ask">asked ${E(nice(c.req))}</span>`:''}</button>`).join('')}${n?`<span class="pscnt">${n}/${st.cap}</span>`:''}</div></div>`}).join('');
 return`<div class="psgrid"><div class="pscard ps-tl"><div class="pshd"><div><h3>Pickups for ${E(dayName(dt))}</h3><p>${C.length} ${C.length===1?'driver':'drivers'} · bigger routes earlier · drag a name to change a time${st.sel?'':' (or tap a name, then a time)'}</p></div>
  <div class="pscap" role="group" aria-label="Most drivers per 15 minutes"><span>Max per 15 min</span><button type="button" data-pscap="-1" aria-label="Fewer per 15 minutes">−</button><b id="psCap">${st.cap}</b><button type="button" data-pscap="1" aria-label="More per 15 minutes">+</button></div></div>
  ${P.over.length?`<div class="psbad" role="status">${SV('alert',18)}<span>${P.over.map(m=>`${nice(m)} has ${(P.per[m]||[]).length} drivers`).join(' · ')} (max ${st.cap}). Drag someone to another time.</span></div>`:''}
  ${cf.length?`<div class="psbad" id="psConf">${SV('clock',18)}<span><b>${cf.length} ${cf.length===1?'driver':'drivers'} moved from the time they asked for</b><ul>${cf.map(c=>`<li>${E(c.short)}: asked ${E(nice(c.req))} → ${E(nice(c.eff))}</li>`).join('')}</ul></span></div>`:''}
  <div class="pstl" id="psTl" role="list" aria-label="Pickup timeline, 15-minute windows">${rows}</div>
  ${end<LAST?`<button type="button" class="psbtn" data-psall="1" style="width:100%;margin-top:8px">Show later times (to 3:00 PM)</button>`:st.all?`<button type="button" class="psbtn" data-psall="0" style="width:100%;margin-top:8px">Hide empty later times</button>`:''}<div class="psleg"><span><i></i>${C.length} drivers</span><span><i class="cf"></i>moved from their time</span><span><i class="ov"></i>too many in 15 min</span></div>
  </div><div class="pscard"><div class="pshd"><div><h3>Send the times</h3><p>${unsaved?`${unsaved} ${unsaved===1?'time isn\'t':'times aren\'t'} saved yet.`:unsent?`${unsent} ${unsent===1?'driver hasn\'t':'drivers haven\'t'} been texted.`:'Everyone has their time.'} Each driver gets one prefilled text from your phone.</p></div></div>
  <div class="psbtns"><button type="button" class="psbtn" data-psact="suggest">${SV('spark',18)}Suggest times</button><button type="button" class="psbtn gold" data-psact="send">${SV('msg',18)}Send times</button></div>
  <div style="margin-top:12px">${C.slice().sort((a,b)=>toM(a.eff)-toM(b.eff)||b.exp-a.exp).map(c=>`<div class="psar"><span class="t">${E(nice(c.eff))}</span><span class="n"><b>${E(c.name)}</b><small>${c.exp?c.exp+' packages ('+E(c.src)+')':'packages unknown'}${c.req?` · asked ${E(nice(c.req))}`:' · no time picked'}</small></span>${c.slot===c.eff?(c.sent?`<span class="pill ok">${SV('check',13)}Texted</span>`:`<span class="pill">Saved</span>`):`<span class="pill due">Not saved</span>`}</div>`).join('')}</div></div></div>`}

function arrivalsHtml(){const dt=A().today(),C=crew(dt),now=nowM();
 if(!C.length)return`<div class="pscard"><h3 style="margin:0 0 4px">Today's arrivals</h3><p class="psempty">No drivers on today's crew.</p></div>`;
 const scans={};(S().scans||[]).filter(s=>s.date===dt).forEach(s=>{const a=(s.items||[]).map(i=>+i.at||0).filter(Boolean);if(a.length)scans[s.driverId]=Math.min(...a)});
 const L=C.map(c=>{const t=toM(c.slot||c.req),pk=intakeCount(c.id,dt),r=window.DAHANDOFF&&DAHANDOFF.receiptFor(c.id,dt),sc=scans[c.id];let s;
  if(r)s={k:'ok',l:'Picked up '+new Date(+(r.confirmedAt&&r.confirmedAt.toMillis?r.confirmedAt.toMillis():r.confirmedAt)||Date.now()).toLocaleTimeString('en-US',{timeZone:'America/Phoenix',hour:'numeric',minute:'2-digit'}),done:1};
  else if(sc)s={k:'ok',l:'Loading since '+new Date(sc).toLocaleTimeString('en-US',{timeZone:'America/Phoenix',hour:'numeric',minute:'2-digit'}),done:1};
  else if(t==null)s={k:'',l:'No time set'};
  else if(now>t+15)s={k:'late',l:'Late · '+(now-t)+' min'};
  else if(now>=t-5)s={k:'due',l:'Due now'};
  else s={k:'',l:'In '+((t-now)>=60?Math.floor((t-now)/60)+' h '+((t-now)%60)+' min':(t-now)+' min')};
  return{...c,t,pk,s}}).sort((a,b)=>(a.t==null)-(b.t==null)||(a.t||0)-(b.t||0)||b.exp-a.exp);
 const nx=L.find(x=>!x.s.done&&x.t!=null&&x.t>=now-15),per={};L.forEach(x=>{if(x.t!=null)per[x.t]=(per[x.t]||0)+1});const mx=Math.max(st.cap,...Object.values(per),1);
 let nowShown=false;const rows=L.map(x=>{let pre='';if(!nowShown&&x.t!=null&&x.t>now){nowShown=true;pre=`<p class="psnow">Now ${E(nice(now))}</p>`}
  return pre+`<div class="psar" data-psarr="${E(x.id)}"><span class="t">${x.t!=null?E(nice(x.t)):'—'}</span><span class="n"><b>${E(x.name)}</b><small>${x.pk.n?`${x.pk.n} packages ready${x.pk.g?` · ${x.pk.g} pulled`:''}`:'no packages assigned yet'}${x.slot?'':x.req?' · their time':''}</small></span><span class="pill ${x.s.k}">${x.s.k==='ok'?SV('check',13):x.s.k==='late'?SV('alert',13):''}${E(x.s.l)}</span></div>`}).join('')+(nowShown?'':`<p class="psnow">Now ${E(nice(now))}</p>`);
 return`<div class="pscard"><div class="pshd"><div><h3>Today's arrivals</h3><p>${E(dayName(dt))} · ${L.filter(x=>x.s.done).length} of ${L.length} picked up</p></div></div>
  ${nx?`<div class="psnext">${SV('truck',22)}<span>Next: <b>${E(nx.short)}</b> at ${E(nice(nx.t))}${nx.pk.n?` · ${nx.pk.n} packages`:''}</span></div>`:''}
  <div class="psheat" aria-hidden="true">${SLOTS.map(m=>`<i class="${per[m]>st.cap?'ov':per[m]?'on':''}" style="height:${per[m]?Math.round(per[m]/mx*100):10}%"></i>`).join('')}</div><div class="psaxis"><span>7 AM</span><span>11 AM</span><span>3 PM</span></div>
  <div style="margin-top:10px">${rows}</div></div>`}

function render(force){if(!onView())return;css();const box=A().section('pickslot',{owner:'pickslot'});const dt=tomorrow();if(st.dt&&st.dt!==dt){st.draft={};st.sel=''}st.dt=dt;
 const sig=JSON.stringify([st.all,st.tab,st.cap,st.draft,st.sel,(S().schedule||[]).filter(x=>x.date===dt||x.date===A().today()||x.id==='plan_'+dt),(S().drivers||[]).map(d=>[d.id,d.status,d.name,d.phone]),st.tab==='today'?[(S().intake||[]).find(x=>x.id===A().today()),(S().scans||[]).filter(s=>s.date===A().today()).map(s=>s.id+(s.items||[]).length),nowM(),window.DAHANDOFF&&DAHANDOFF.receiptsOn(A().today()).map(r=>r.id)]:0]);
 if(!force&&sig===st.sig&&box.querySelector('#psRoot'))return;st.sig=sig;
 const fx=document.activeElement&&document.activeElement.dataset&&document.activeElement.dataset.psd;
 box.innerHTML=`<div class="ps${st.sel?' pick':''}" id="psRoot"><div class="pstabs" role="group" aria-label="View"><button type="button" data-pstab="plan" aria-pressed="${st.tab==='plan'}">Tomorrow</button><button type="button" data-pstab="today" aria-pressed="${st.tab==='today'}">Today's arrivals</button></div>${st.tab==='plan'?planHtml(dt):arrivalsHtml()}</div>`;
 if(fx){const n=box.querySelector(`[data-psd="${CSS.escape(fx)}"]`);n&&n.focus({preventScroll:true})}if(st.sheet)paintSheet()}

function move(id,to){const dt=tomorrow(),c=crew(dt).find(x=>x.id===id);if(!c)return;const m=snap(toM(to));st.draft[id]=toS(m);st.sel='';render(true)}

// ---------- send sheet ----------
function openSheet(){const dt=tomorrow();closeSheet();const o=document.createElement('div');o.className='pssheet';o.setAttribute('role','dialog');o.setAttribute('aria-modal','true');o.setAttribute('aria-labelledby','psSh');document.documentElement.appendChild(o);st.sheet={el:o,dt,prev:document.activeElement};paintSheet();
 o.addEventListener('click',e=>{const b=e.target.closest('[data-pssh],[data-pstext]');if(!b)return;if(b.dataset.pssh==='close'){e.preventDefault();closeSheet();return}
  if(b.dataset.pstext){markSent(dt,b.dataset.pstext);b.classList.add('done');setTimeout(paintSheet,400)}});
 o.addEventListener('keydown',e=>{if(e.key==='Escape')closeSheet()});const f=o.querySelector('[data-pssh=close]');f&&f.focus({preventScroll:true})}
function paintSheet(){const s=st.sheet;if(!s)return;const P=planOf(s.dt),C=P.C.slice().sort((a,b)=>toM(a.eff)-toM(b.eff)),nx=C.find(c=>!c.sent&&c.phone);
 s.el.innerHTML=`<div class="in"><div class="hd"><div><span class="k">SEND PICKUP TIMES</span><h2 id="psSh">${E(dayName(s.dt))}</h2></div><button type="button" data-pssh="close" aria-label="Close">${SV('x',22)}</button></div>
 <p>Times are saved and show on each driver's page. Tap to text each one from your phone.</p>
 ${nx?`<a class="go" href="${E(smsHref(nx,s.dt))}" data-pstext="${E(nx.id)}">${SV('msg',20)}Text next: ${E(nx.first)} · ${E(nice(nx.eff))}</a>`:`<p style="color:#f3d77a">${SV('check',16)} Everyone with a phone number has been texted.</p>`}
 ${C.map(c=>`<div class="row"><span><b>${E(c.name)} · ${E(nice(c.eff))}</b><small>${c.req&&c.req!==c.eff?'asked '+E(nice(c.req))+' · ':''}${c.exp?c.exp+' packages':''}</small></span>${c.phone?`<a href="${E(smsHref(c,s.dt))}" data-pstext="${E(c.id)}" class="${c.sent?'done':''}">${c.sent?SV('check',16)+'Texted':SV('msg',16)+'Text'}</a>`:`<span class="np">No phone on file</span>`}</div>`).join('')}</div>`}
function closeSheet(){const s=st.sheet;if(!s)return;st.sheet=null;s.el.remove();try{s.prev&&document.contains(s.prev)&&s.prev.focus({preventScroll:true})}catch(e){}}

// ---------- events ----------
document.addEventListener('click',async e=>{const b=e.target.closest('#psRoot [data-pstab],#psRoot [data-pscap],#psRoot [data-psact],#psRoot [data-psd],#psRoot [data-psl],#psRoot [data-psall]');if(!b)return;
 if(st.drag&&st.drag.moved)return;
 if(b.dataset.psall){st.all=b.dataset.psall==='1';render(true);return}
 if(b.dataset.pstab){st.tab=b.dataset.pstab;try{localStorage.setItem('ps:tab',st.tab)}catch(x){}render(true);return}
 if(b.dataset.pscap){st.cap=Math.max(1,Math.min(6,st.cap+(+b.dataset.pscap)));try{localStorage.setItem('ps:cap',String(st.cap))}catch(x){}render(true);return}
 if(b.dataset.psact==='suggest'){const P=planOf(tomorrow());const d={};P.C.forEach(c=>{if(P.sug[c.id]!==c.slot)d[c.id]=P.sug[c.id]});st.draft=d;st.sel='';render(true);toast(Object.keys(d).length?'Suggested times. Tap Send times to save and text them.':'These are already the suggested times.');return}
 if(b.dataset.psact==='send'){b.disabled=true;const n=await saveAll(tomorrow());b.disabled=false;if(n<0)return;render(true);openSheet();return}
 if(b.dataset.psd!==undefined){e.stopPropagation();st.sel=st.sel===b.dataset.psd?'':b.dataset.psd;render(true);return}
 if(b.dataset.psl!==undefined&&st.sel){move(st.sel,b.dataset.psl)}});
document.addEventListener('keydown',e=>{const c=e.target.closest&&e.target.closest('#psRoot [data-psd]');if(!c)return;if(e.key!=='ArrowUp'&&e.key!=='ArrowDown')return;e.preventDefault();
 const P=planOf(tomorrow()),x=P.C.find(y=>y.id===c.dataset.psd);if(!x)return;move(x.id,toS(snap(toM(x.eff)+(e.key==='ArrowUp'?-STEP:STEP))));const n=document.querySelector(`#psRoot [data-psd="${CSS.escape(x.id)}"]`);n&&n.focus()});
// Drag a name to another 15-minute row (mouse, pen or finger).
document.addEventListener('pointerdown',e=>{const c=e.target.closest&&e.target.closest('#psRoot [data-psd]');if(!c||e.button>0)return;st.drag={id:c.dataset.psd,x:e.clientX,y:e.clientY,moved:false,ghost:null,row:null,pid:e.pointerId};});
document.addEventListener('pointermove',e=>{const d=st.drag;if(!d)return;if(!d.moved&&Math.hypot(e.clientX-d.x,e.clientY-d.y)<6)return;
 if(!d.moved){d.moved=true;const g=document.createElement('div');g.className='psghost';const c=crew(tomorrow()).find(x=>x.id===d.id);g.textContent=c?c.short:'';document.documentElement.appendChild(g);d.ghost=g}
 e.preventDefault();d.ghost.style.left=e.clientX+'px';d.ghost.style.top=e.clientY+'px';
 const el=document.elementFromPoint(e.clientX,e.clientY),r=el&&el.closest&&el.closest('#psRoot .psrow');if(d.row&&d.row!==r)d.row.classList.remove('hot');if(r){r.classList.add('hot');d.row=r}
 if(r&&d.ghost)d.ghost.textContent=(crew(tomorrow()).find(x=>x.id===d.id)||{}).short+' → '+nice(r.dataset.pst)},{passive:false});
function endDrag(e,cancel){const d=st.drag;if(!d)return;if(d.ghost)d.ghost.remove();if(d.row)d.row.classList.remove('hot');
 if(d.moved&&!cancel&&d.row){move(d.id,d.row.dataset.pst)}if(d.moved)setTimeout(()=>{st.drag=null},0);else st.drag=null}
document.addEventListener('pointerup',e=>endDrag(e,false));document.addEventListener('pointercancel',e=>endDrag(e,true));

// ---------- start ----------
function count(){try{return crew(tomorrow()).length}catch(e){return 0}}
function start(){if(st.started||!window.DA||!A().section||!A().S)return;st.started=true;
 A().section('pickslot',{title:'Pickup times',kicker:'Warehouse',note:'Stagger pickups so the warehouse never gets crowded. Drivers see their time on their page.',owner:'pickslot',
  tile:{label:'Pickups',num:()=>count(),sub:()=>{try{const P=planOf(tomorrow());const u=P.C.filter(c=>c.slot!==c.eff||!c.sent).length;return P.C.length?(u?u+' to send for tomorrow':'tomorrow · all sent'):'tomorrow'}catch(e){return'tomorrow'}},hot:()=>{try{return planOf(tomorrow()).over.length>0}catch(e){return false}}}});
 (window.DA_RENDER=window.DA_RENDER||[]).push(v=>{if(v==='pickslot')render()});
 setInterval(()=>{if(onView()&&st.tab==='today'&&!document.hidden)render()},60000);
 if(onView())render(true)}
window.DAPICKSLOT={start,render:()=>render(true),crew:dt=>crew(dt||tomorrow()),suggest,plan:dt=>planOf(dt||tomorrow()),move,saveAll:()=>saveAll(tomorrow()),smsText:(id)=>{const c=planOf(tomorrow()).C.find(x=>x.id===id);return c?smsText(c,tomorrow()):''},state:st,openSheet,closeSheet};
(function boot(n){if(window.DA&&window.DA.section&&window.DA.S)start();else if(n<200)setTimeout(()=>boot(n+1),100)})(0);
})();

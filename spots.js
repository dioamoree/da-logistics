// Auto-backup when someone says no. When a driver we were counting on answers "not working tomorrow", the CEO alerts show
// "Spot open: Rudy said no" with a ranked list of backups (Active/Trial, not blacklisted, not already answering for tomorrow,
// best tier first, then show-up rate and pace). Each backup has a one-tap prefilled text ("Route open tomorrow, pickup 10:30 AM.
// Reply YES"), and first-to-reply tracking: tapping Text marks them Offered; "Took it" marks Accepted and puts them on
// tomorrow's crew (schedule/<date>_<id> reply 'yes', the same record the driver page's Yes ends up in); "Said no" marks Declined.
// "Expected" = the team asked them for that day, or they work regularly (2+ days in the last 14), or said Yes in the last 7 days.
// Also: "Short 2 drivers for tomorrow" when confirmed Yes < the usual number of drivers per day (last 14 days of deliveries).
// Data: spots/<date> {date, offers:{<driverId>:{st:'offered'|'accepted'|'declined', at, by}}} — team only.
// Blacklisted drivers are never offered anything and never counted.
// window.DASPOT = {info(dt), open(dt), close(), offerText(dt), backups(dt), accept(id,dt), mark(id,st,dt)}
(function(){'use strict';
const A=()=>window.DA,S=()=>window.DA.S,E=s=>window.DA.esc(String(s==null?'':s));
const OWN=new Set(['own:konnor']),TIER={gold:0,silver:1,bronze:2};
const st={spots:[],watching:false,open:'',sig:''};
const me=()=>{const u=A().user;return (u&&u.email)||''};
const tomorrow=()=>A().addDays(A().today(),1);
const drv=id=>(S().drivers||[]).find(d=>d.id===id);
const isBL=d=>!!d&&(A().isBL?A().isBL(d):d.status==='Blacklisted');
const first=d=>String(d&&d.name||'?').split(' ')[0];
const phone=d=>String(d&&d.phone||'').replace(/[^0-9+]/g,'');
const pk12=p=>{if(!p)return'';const [h,m]=String(p).split(':').map(Number);if(isNaN(h))return'';return (h%12||12)+':'+String(m||0).padStart(2,'0')+(h<12?' AM':' PM')};
const dayName=dt=>{try{return A().parse(dt).toLocaleDateString('en-US',{weekday:'long',month:'short',day:'numeric'})}catch(e){return dt}};
const rec=(dt,id)=>(S().schedule||[]).find(x=>x.date===dt&&x.driverId===id);
const spotDoc=dt=>st.spots.find(x=>x.id===dt)||{offers:{}};
const offers=dt=>spotDoc(dt).offers||{};

function workedDays(d,days){const t=A().today(),from=A().addDays(t,-days);return new Set((S().deliveries||[]).filter(x=>x.driver===d.name&&x.date>=from&&x.date<t).map(x=>x.date)).size}
function expected(d,r,dt){if(r&&r.asked)return true;if(workedDays(d,14)>=2)return true;const from=A().addDays(A().today(),-7);
 return (S().schedule||[]).some(x=>x.driverId===d.id&&x.reply==='yes'&&x.date>=from&&x.date<dt)}
// Usual number of drivers on a working day: distinct drivers per delivery day over the last 14 days (owner rows left out).
function usualNeed(){const t=A().today(),from=A().addDays(t,-14),by={};(S().deliveries||[]).forEach(x=>{if(!x.date||x.date<from||x.date>=t||x.driver===A().OWNERS||!(+x.packages>0))return;(by[x.date]=by[x.date]||new Set()).add(x.driver)});
 const L=Object.values(by).map(s=>s.size);return L.length?Math.round(L.reduce((a,x)=>a+x,0)/L.length):0}
function tierOf(id){try{const p=(S().pub||S().public||[]).find(x=>x.id==='tiers');const j=p&&p.json?JSON.parse(p.json):null;return j&&j.t&&j.t[id]?j.t[id].tier||'':''}catch(e){return''}}

function info(dt){dt=dt||tomorrow();const O=offers(dt),sch=(S().schedule||[]).filter(x=>x.date===dt&&x.driverId);
 const yes=sch.filter(x=>x.reply==='yes'&&!OWN.has(x.driverId)&&drv(x.driverId)&&!isBL(drv(x.driverId)));
 const no=sch.filter(x=>x.reply==='no').map(r=>({r,d:drv(r.driverId)})).filter(({r,d})=>d&&!isBL(d)&&!OWN.has(d.id)&&expected(d,r,dt));
 const acc=Object.entries(O).filter(([id,o])=>o&&o.st==='accepted').map(([id])=>id);
 const need=usualNeed(),short=Math.max(0,need-yes.length),open=Math.max(0,no.length-acc.length);
 return{dt,yes:yes.length,no,acc,need,short,open,pickup:pickupFor(dt,no)}}
// Pickup time in the offer: the time the driver who said no had picked, else the most common pickup on tomorrow's crew.
function pickupFor(dt,no){for(const {r} of no||[]){const p=r.pickup||r.pickupWas;if(p&&p>='10:00')return p}
 const c={};(S().schedule||[]).filter(x=>x.date===dt&&x.reply==='yes'&&x.pickup&&x.pickup>='10:00').forEach(x=>c[x.pickup]=(c[x.pickup]||0)+1);
 return Object.entries(c).sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0])).map(x=>x[0])[0]||''}
function offerText(dt){dt=dt||tomorrow();const p=info(dt).pickup;return`D.A. Logistics: Route open tomorrow (${dayName(dt)}), pickup ${p?pk12(p):'time flexible'}. Reply YES if you want it. First to reply gets it.`}
const smsHref=(d,dt)=>`sms:${phone(d)}?&body=${encodeURIComponent(offerText(dt))}`;

// Ranked backups: Active/Trial, not blacklisted, not an applicant, has a phone, hasn't answered for that day yet.
function backups(dt){dt=dt||tomorrow();const O=offers(dt),w=A().working||(d=>d.status==='Active'||d.status==='Trial'),from=A().addDays(A().today(),-29);
 return (S().drivers||[]).filter(d=>w(d)&&!isBL(d)&&!OWN.has(d.id)&&!/^a_/.test(d.id||'')&&d.status!=='Applicant'&&phone(d)).filter(d=>{const r=rec(dt,d.id);return !(r&&(r.reply==='yes'||r.reply==='no'))||(O[d.id]&&O[d.id].st==='accepted')})
  .map(d=>{let s={};try{s=A().scoreOf?A().scoreOf(d,from):{}}catch(e){}const t=tierOf(d.id),show=s.showRate==null?null:Math.round(s.showRate);
   return{d,tier:t,show,avg:Math.round(s.avg||0),days:s.days||0,o:O[d.id]||null,rank:[TIER[t]!=null?TIER[t]:3,-(show==null?75:show),-(s.avg||0),-(s.days||0)]}})
  .sort((a,b)=>{for(let i=0;i<a.rank.length;i++)if(a.rank[i]!==b.rank[i])return a.rank[i]-b.rank[i];return a.d.name.localeCompare(b.d.name)})}

// ---------- writes
async function mark(id,stt,dt){dt=dt||tomorrow();const o={st:stt,at:Date.now(),by:me()};try{await A().merge('spots/'+dt,{date:dt,offers:{[id]:o}})}catch(e){try{A().toast('Not saved. Check your connection.')}catch(x){}return false}
 const doc=st.spots.find(x=>x.id===dt);if(doc){doc.offers=doc.offers||{};doc.offers[id]=o}else st.spots.push({id:dt,date:dt,offers:{[id]:o}});render();return true}
// Took it: on tomorrow's crew as Yes with the offered pickup time (same schedule record the team's Yes and the driver page's Yes use).
async function accept(id,dt){dt=dt||tomorrow();const d=drv(id);if(!d||isBL(d))return false;const k=dt+'_'+id,old=(S().schedule||[]).find(x=>x.id===k)||{},p=info(dt).pickup||old.pickup||'';
 const ok=await A().save('schedule/'+k,{asked:null,reply:'',...old,id:k,date:dt,driverId:id,name:d.name,reply:'yes',pickup:p,...(p&&p!==(old.pickup||'')?{pickupAt:Date.now(),pickupWas:old.pickup||''}:{}),repliedAt:Date.now(),via:'team',asked:old.asked||Date.now(),backup:true});
 if(!ok)return false;await mark(id,'accepted',dt);try{A().toast(`${first(d)} is on tomorrow's crew`)}catch(e){}try{A().alertsRefresh&&A().alertsRefresh()}catch(e){}return true}

// ---------- alerts (CEO bell) + Today's plan card
function alerts(){const L=[];if(!S().loaded)return L;const i=info();const B=i.open||i.short?backups(i.dt).filter(x=>!x.o||x.o.st!=='declined').length:0;
 i.no.slice(i.acc.length).forEach(({d})=>L.push({cat:'Drivers',hot:true,html:`<strong>Spot open:</strong> ${E(first(d))} said no for tomorrow. <a href="#today" data-spot="${E(i.dt)}">Find a backup</a> (${B} ready)`}));
 if(i.short&&!i.open)L.push({cat:'Drivers',hot:i.short>=2,html:`<strong>Short ${i.short} ${i.short===1?'driver':'drivers'}</strong> for tomorrow: ${i.yes} confirmed, usually ${i.need}. <a href="#today" data-spot="${E(i.dt)}">Find backups</a>`});
 return L}
const CSS=`
.spban{display:flex;align-items:center;gap:12px;margin:0 0 12px;padding:12px 14px;border-radius:16px;border:1px solid rgba(240,162,74,.6);background:linear-gradient(135deg,rgba(240,162,74,.16),rgba(212,175,55,.06));color:#f5f1e6;font-size:16px}
.spban b{color:#f3c07a}.spban button{margin-left:auto;flex:0 0 auto;min-height:44px;padding:0 14px;border-radius:12px;border:0;background:linear-gradient(180deg,#e3c25a,#b8901f);color:#111;font-weight:700;font-size:15px;cursor:pointer}
.spov{position:fixed;inset:0;z-index:2147483000;background:rgba(0,0,0,.72);backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);display:flex;align-items:flex-end;justify-content:center;color:#f5f1e6;font:16px/1.4 Inter,-apple-system,system-ui,sans-serif}
.spsh{width:100%;max-width:560px;max-height:calc(100% - env(safe-area-inset-top) - 18px);overflow:auto;box-sizing:border-box;background:linear-gradient(180deg,#171511,#0e0e0e 160px);border:1px solid rgba(212,175,55,.35);border-bottom:0;border-radius:24px 24px 0 0;padding:18px 16px calc(18px + env(safe-area-inset-bottom));box-shadow:0 -20px 60px rgba(0,0,0,.6);animation:spup .22s ease-out}
@keyframes spup{from{transform:translateY(24px);opacity:.4}}@media (min-width:700px){.spov{align-items:center}.spsh{border-radius:24px;border-bottom:1px solid rgba(212,175,55,.35)}}
html.uxT2 .spsh{zoom:1.22}
.spsh h2{margin:0;font:700 22px/1.2 'Space Grotesk',Inter,sans-serif;color:#f3d77a}.spk{font:700 12px/1 Inter,sans-serif;letter-spacing:.14em;text-transform:uppercase;color:#a8a29a;margin:0 0 6px}
.spn{margin:6px 0 12px;color:#bdb6a8;font-size:15px}.spn b{color:#f3d77a}
.spmsg{margin:0 0 12px;padding:10px 12px;border-radius:12px;background:#111;border:1px solid #2a2a2a;font:14px/1.45 ui-monospace,Menlo,monospace;color:#e9e4d8;white-space:pre-wrap}
.sprow{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:8px 10px;align-items:center;padding:10px 12px;border-radius:16px;background:#151515;border:1px solid #262626;margin:0 0 8px}
.sprow.acc{border-color:#d4af37;background:linear-gradient(180deg,rgba(212,175,55,.16),rgba(212,175,55,.04))}.sprow.dec{opacity:.5}
.sprow b{font-size:17px}.sprow small{display:block;color:#a8a29a;font-size:13px;margin-top:2px}
.spt{display:inline-block;margin-left:6px;padding:2px 8px;border-radius:999px;font:700 11px/1.4 Inter,sans-serif;letter-spacing:.04em;text-transform:uppercase;vertical-align:2px}
.spt.gold{background:#d4af37;color:#111}.spt.silver{background:#cfd3d8;color:#111}.spt.bronze{background:#b3743b;color:#111}
.spst{font:700 12px/1 Inter,sans-serif;letter-spacing:.06em;text-transform:uppercase;padding:5px 9px;border-radius:999px;border:1px solid #444;color:#cfc8bb;white-space:nowrap}
.spst.offered{border-color:#f0a24a;color:#f3c07a}.spst.accepted{border-color:#d4af37;background:#d4af37;color:#111}.spst.declined{color:#8d877b}
.spact{grid-column:1/-1;display:flex;gap:8px;flex-wrap:wrap}
.spbtn{min-height:46px;padding:0 14px;border-radius:14px;border:1px solid #3a3a3a;background:#1a1a1a;color:#f5f1e6;font-weight:700;font-size:15px;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:6px;text-decoration:none}
.spbtn.gold{background:linear-gradient(180deg,#e3c25a,#b8901f);border:0;color:#111}.spbtn.txt{flex:1}
.spclose{position:sticky;bottom:0;display:flex;padding-top:8px;background:linear-gradient(180deg,transparent,#0e0e0e 30%)}.spclose .spbtn{flex:1;min-height:52px}
@media (prefers-reduced-motion:reduce){.spsh{animation:none}}`;
function css(){if(document.getElementById('spCss'))return;const s=document.createElement('style');s.id='spCss';s.textContent=CSS;document.head.appendChild(s)}
function banner(){const i=info();if(!i.open&&!i.short)return'';const t=i.open?`<b>${i.open} ${i.open===1?'spot':'spots'} open</b> for tomorrow: ${E(i.no.slice(i.acc.length).map(x=>first(x.d)).join(', '))} said no`:`<b>Short ${i.short} ${i.short===1?'driver':'drivers'}</b> for tomorrow: ${i.yes} confirmed, usually ${i.need}`;
 return`<div class="spban" role="status"><span>${t}</span><button type="button" data-spot="${E(i.dt)}">Find backups</button></div>`}
function mountToday(){if(A().view!=='home')return;let box;try{box=A().section('today',{owner:'spots'})}catch(e){return}if(!box)return;css();
 const sec=box.parentNode,head=sec&&sec.querySelector(':scope>.mdhead,:scope>h2');if(sec&&!box.dataset.placed){box.dataset.placed='1';if(head)head.after(box);else sec.prepend(box)}
 const h=banner();if(box.innerHTML!==h)box.innerHTML=h}

function open(dt){css();st.open=dt||tomorrow();let ov=document.getElementById('spOv');if(!ov){ov=document.createElement('div');ov.id='spOv';ov.className='spov';ov.setAttribute('role','dialog');ov.setAttribute('aria-modal','true');ov.setAttribute('aria-label','Find a backup driver');document.documentElement.appendChild(ov)}render()}
function close(){st.open='';const ov=document.getElementById('spOv');if(ov)ov.remove()}
function render(){const ov=document.getElementById('spOv');if(!ov||!st.open)return;const dt=st.open,i=info(dt),B=backups(dt),acc=B.filter(x=>x.o&&x.o.st==='accepted');
 const head=i.open?`<b>${i.open} ${i.open===1?'spot':'spots'} open</b> · ${E(i.no.map(x=>first(x.d)+' said no').join(' · '))}`:i.short?`<b>Short ${i.short}</b> · ${i.yes} confirmed, usually ${i.need}`:`<b>All covered</b> · ${i.yes} confirmed${i.need?', usually '+i.need:''}`;
 const row=x=>{const s=x.o&&x.o.st,d=x.d;return`<div class="sprow${s==='accepted'?' acc':s==='declined'?' dec':''}" data-sprow="${E(d.id)}"><div><b>${E(d.name)}</b>${x.tier?`<span class="spt ${E(x.tier)}">${E(x.tier)}</span>`:''}<small>${x.show!=null?'shows up '+x.show+'%':'new'} · ${x.avg?x.avg+' pkgs/day':'no deliveries yet'}${x.days?' · '+x.days+' days in 30':''}</small></div>${s?`<span class="spst ${E(s)}">${s==='offered'?'Offered':s==='accepted'?'Took it':'Said no'}</span>`:'<span></span>'}
  ${s==='accepted'?'':`<div class="spact"><a class="spbtn txt${s?'':' gold'}" href="${E(smsHref(d,dt))}" data-spoffer="${E(d.id)}">${s==='offered'?'Text again':'Text offer'}</a>${s==='offered'?`<button type="button" class="spbtn gold" data-spacc="${E(d.id)}">Took it</button><button type="button" class="spbtn" data-spdec="${E(d.id)}">Said no</button>`:''}</div>`}</div>`};
 ov.innerHTML=`<div class="spsh"><p class="spk">Tomorrow · ${E(dayName(dt))}</p><h2>Find a backup</h2><p class="spn">${head}</p>
 <p class="spn" style="margin:0 0 6px">Text sent:</p><div class="spmsg">${E(offerText(dt))}</div>
 ${acc.length?`<p class="spn" style="margin:0 0 6px">✓ ${E(acc.map(x=>first(x.d)).join(', '))} took ${acc.length===1?'it':'them'}.${i.open?'':' All spots are filled. Let anyone else you texted know it\'s taken.'}</p>`:''}
 ${B.length?B.map(row).join(''):'<p class="spn">No one else is free: every active driver has already answered for tomorrow.</p>'}
 <p class="spn" style="font-size:13px">Best first: tier, then show-up rate, then packages per day. Tap "Took it" for the first one who replies YES.</p>
 <div class="spclose"><button type="button" class="spbtn" data-spx>Done</button></div></div>`}

document.addEventListener('click',async e=>{const o=e.target.closest('[data-spot]');if(o){e.preventDefault();try{document.getElementById('alerts')&&document.getElementById('alerts').open&&document.getElementById('alerts').close()}catch(x){}open(o.dataset.spot);return}
 if(e.target.id==='spOv'||e.target.closest('#spOv [data-spx]')){e.preventDefault();close();return}
 const of=e.target.closest('#spOv [data-spoffer]');if(of){const id=of.dataset.spoffer,cur=offers(st.open)[id];if(!cur||cur.st!=='offered')mark(id,'offered',st.open);return}// the sms: link opens Messages
 const ac=e.target.closest('#spOv [data-spacc]');if(ac){e.preventDefault();await accept(ac.dataset.spacc,st.open);return}
 const dc=e.target.closest('#spOv [data-spdec]');if(dc){e.preventDefault();await mark(dc.dataset.spdec,'declined',st.open);return}});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&st.open)close()});

function watch(){if(st.watching)return;st.watching=true;try{A().watch('spots',L=>{st.spots=L;render();try{mountToday()}catch(e){}},()=>{st.watching=false})}catch(e){st.watching=false}}
function start(){watch();(window.DA_ALERTS=window.DA_ALERTS||[]).push(alerts);(window.DA_RENDER=window.DA_RENDER||[]).push(v=>{watch();if(v==='home')mountToday();if(st.open)render()});try{mountToday()}catch(e){}}
window.DASPOT={info:dt=>info(dt),open,close,offerText,backups:dt=>backups(dt),accept,mark,banner,alerts,state:st};
(function boot(n){if(window.DA&&window.DA.S&&window.DA.esc&&window.DA.merge){start()}else if(n<200)setTimeout(()=>boot(n+1),100)})(0);
})();

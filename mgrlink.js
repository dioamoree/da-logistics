// CEO-app add-on for the manager role (manager.html). Uses window.DA (index.html).
// - Team page: "Manager access" card — add a manager (email + name), pause / resume, "Link to driver" picker (roles/<email>.driverId),
//   open the manager dashboard. Mirrors how HR / recruiters are added (roles/<email>).
// - Payroll page (and Team): "Manager hours" — her clocked hours (hours/* kind 'mgr') by week and task, fixed punches flagged,
//   estimated pay at the owner-only rate (settings/mgr {rate}, default 18). Konnor approves a week: one owner-only extra on her
//   driver record (kind 'mgrhrs', label "Manager hours Mon–Sun: N.N h × $18"), so it flows into her Friday pay / statement / 1099,
//   and every approved hours entry gets ok:true + extraId (she can't change it after that). Nothing is paid without approval.
// - Drivers: a "Manager" badge on the linked driver (lists + profile).
// Her manager hours are NOT HR hourly pay: don't add her to Rates → hourly (hrRates), or the hours would be counted twice.
(function(){'use strict';
const A=()=>window.DA,S=()=>window.DA.S,E=s=>window.DA.esc(String(s==null?'':s));
const TN={sort:'Sorting / labeling',scan:'Scanning in & tracking packages',checkin:'Checking drivers in',counts:'Logging daily counts',paper:'New-hire paperwork follow-up',other:'Other'};
const DEF_RATE=18,st={rate:null,started:false,wk:'',busy:false};
const pd=s=>{const[y,m,d]=String(s).split('-').map(Number);return new Date(Date.UTC(y,(m||1)-1,d||1,12))};
const addD=(s,n)=>{const d=pd(s);d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10)};
const mon=s=>addD(s,-((pd(s).getUTCDay()+6)%7));
const nice=d=>pd(d).toLocaleDateString('en-US',{month:'short',day:'numeric',timeZone:'UTC'});
const h12=p=>{if(!p)return'';const[h,m]=String(p).split(':').map(Number);return(h%12||12)+':'+String(m||0).padStart(2,'0')+(h<12?' AM':' PM')};
const fm=v=>'$'+(+v||0).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
const rateTxt=v=>'$'+(Math.round(v*100)%100?(+v).toFixed(2):String(Math.round(v)));
const hrsOf=h=>{if(h.start&&h.end){const[a,b]=h.start.split(':').map(Number),[c,d]=h.end.split(':').map(Number);let m=(c*60+d)-(a*60+b);if(m<0)m+=1440;return Math.round(m/6)/10}return+h.hours||0};
const r1=x=>Math.round(x*10)/10;
const mgrs=()=>(S().roles||[]).filter(r=>r.role==='manager');
const rate=()=>st.rate>0?st.rate:DEF_RATE;
const drv=id=>(S().drivers||[]).find(d=>d.id===id);
const SVG=p=>`<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
function css(){if(document.getElementById('mgCss'))return;const s=document.createElement('style');s.id='mgCss';s.textContent=`
.mgc h3{display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin:0 0 6px}.mgc .mgrow{display:flex;gap:10px;align-items:center;flex-wrap:wrap;padding:10px 0;border-top:1px solid rgba(255,255,255,.07)}.mgc .mgrow:first-of-type{border-top:0}
.mgc .grow{flex:1 1 180px;min-width:0}.mgc .grow b{display:block}.mgc small{display:block;color:var(--soft,#a8a29a);font-size:12.5px}.mgc select,.mgc input{min-height:44px}
.mgc .mgf{display:grid;grid-template-columns:1fr 1fr auto;gap:8px;align-items:end;margin-top:10px}@media(max-width:640px){.mgc .mgf{grid-template-columns:1fr}}
.mgc .mgwk{display:flex;gap:6px;flex-wrap:wrap;margin:8px 0}.mgc .mgwk button{min-height:40px}
.mgc .mgtk{display:grid;grid-template-columns:minmax(90px,40%) 1fr auto;gap:8px;align-items:center;font-size:13px;margin:5px 0}.mgc .mgtk i{display:block;height:10px;border-radius:99px;background:#d4af37}
.mgc .mgsum{display:flex;gap:14px;flex-wrap:wrap;align-items:baseline;margin:6px 0}.mgc .mgsum b{font:700 24px 'Space Grotesk',sans-serif;color:#f6e7b0}
.mgc .flag{color:#ffb37a;font-weight:700}.mgbadge,.mgrbadge{display:inline-block;margin-left:6px;padding:1px 8px;border-radius:99px;font:700 11px/1.6 Inter,sans-serif;color:#0b0b0b;background:linear-gradient(160deg,#f3d77a,#c9a227);vertical-align:middle}`;document.head.appendChild(s)}
function start(){if(st.started||!A()||!A().watch)return;st.started=true;try{A().watch('settings',L=>{const m=L.find(x=>x.id==='mgr');st.rate=m&&+m.rate>0?+m.rate:null;render()})}catch(e){}}
function hoursOf(em){return (S().hours||[]).filter(h=>h.kind==='mgr'&&h.by===em)}
// ---------- Team: manager access ----------
function teamCard(){let box;try{box=A().section('team',{owner:'mgr'})}catch(e){return}if(!box)return;css();let el=box.querySelector('#mgCard');if(!el){el=document.createElement('div');el.id='mgCard';el.className='card mgc';box.appendChild(el)}
 const D=(S().drivers||[]).filter(d=>d.status!=='Blacklisted').sort((a,b)=>a.name.localeCompare(b.name)),L=mgrs();
 const h=`<h3><span>Manager access</span><a class="btn ghost sm" href="manager.html">Open manager dashboard</a></h3>
 <p class="note" style="margin:0 0 6px">The manager runs packages, warehouse and crew from manager.html. They sign in with the email you add here (first time: "Create your password"). They can't see pay, rates, W-9s or money, and can't fire or delete drivers.</p>
 ${L.length?L.map(r=>{const em=r.email||r.id,d=r.driverId&&drv(r.driverId);return`<div class="mgrow"><div class="grow"><b>${E(r.name||em)} <span class="pill ${r.active===false?'warn':'ok'}">${r.active===false?'Paused':'Active'}</span></b><small>${E(em)}${d?' · driver record: '+E(d.name):' · not linked to a driver'}</small></div>
  <label style="margin:0;min-width:180px"><span class="note">Link to driver</span><select data-mglink="${E(em)}" aria-label="Link ${E(r.name||em)} to a driver record"><option value="">Not a driver</option>${D.map(x=>`<option value="${E(x.id)}" ${x.id===r.driverId?'selected':''}>${E(x.name)}</option>`).join('')}</select></label>
  <button type="button" class="btn ghost sm" data-mgpause="${E(em)}">${r.active===false?'Resume':'Pause'}</button></div>`}).join(''):'<p class="note">No manager yet.</p>'}
 <div class="mgf"><label style="margin:0"><span class="note">Manager email</span><input id="mgEmail" type="email" autocomplete="off" placeholder="name@gmail.com"></label><label style="margin:0"><span class="note">Name</span><input id="mgName" autocomplete="off" placeholder="First and last name"></label><button type="button" class="btn sm" id="mgAdd">Add manager</button></div>`;
 if(el.__h!==h&&!el.contains(document.activeElement)){el.innerHTML=h;el.__h=h}}
// ---------- Payroll: manager hours ----------
function weeks(em){const W={};hoursOf(em).forEach(h=>{const w=mon(h.date);(W[w]=W[w]||[]).push(h)});return W}
function hoursCard(sec){let box;try{box=A().section(sec,{owner:'mgrhrs'})}catch(e){return}if(!box)return;css();let el=box.querySelector('#mhCard');if(!el){el=document.createElement('div');el.id='mhCard';el.className='card mgc';box.appendChild(el)}
 const own=!!A().owner,L=mgrs(),rt=rate();
 if(!L.length){const h='<h3>Manager hours</h3><p class="note" style="margin:0">Add a manager on Team to track their hours here.</p>';if(el.__h!==h){el.innerHTML=h;el.__h=h}return}
 const parts=L.map(r=>{const em=r.email||r.id,Wk=weeks(em),keys=Object.keys(Wk).sort().reverse(),pend=keys.filter(w=>Wk[w].some(h=>!h.ok)),wk=st.wk&&Wk[st.wk]?st.wk:(pend[pend.length-1]||keys[0]||mon(A().today())),Hs=(Wk[wk]||[]).slice().sort((a,b)=>a.date.localeCompare(b.date)||(a.start||'').localeCompare(b.start||''));
  const open=Hs.filter(h=>!h.ok),done=Hs.filter(h=>h.ok),tot=r1(open.reduce((a,h)=>a+hrsOf(h),0)),byT={};open.forEach(h=>{const tg=h.tasks&&h.tasks.length?h.tasks:['other'];tg.forEach(k=>byT[k]=(byT[k]||0)+hrsOf(h)/tg.length)});
  const d=r.driverId&&drv(r.driverId),mx=Math.max(1,...Object.values(byT));
  return`<div class="mgrow" style="display:block"><b>${E(r.name||em)}</b>${d?'':' <small class="flag">Link to a driver record on Team before approving — pay goes on her driver pay.</small>'}
   <div class="mgwk">${keys.slice(0,6).map(w=>`<button type="button" class="chip" data-mhwk="${E(w)}" aria-pressed="${w===wk}">${E(nice(w))} – ${E(nice(addD(w,6)))}${Wk[w].some(h=>!h.ok)?' ·  to approve':''}</button>`).join('')||'<span class="note">No hours yet.</span>'}</div>
   ${open.length?`<div class="mgsum"><b>${tot} h</b><span>× ${rateTxt(rt)}/hr = <strong>${fm(tot*rt)}</strong> waiting for approval</span></div>
    ${Object.entries(byT).sort((a,b)=>b[1]-a[1]).map(([k,v])=>`<div class="mgtk"><span>${E(TN[k]||k)}</span><i style="width:${Math.max(4,Math.round(v/mx*100))}%"></i><b>${r1(v)} h</b></div>`).join('')}
    ${open.map(h=>`<div class="mgrow"><div class="grow"><b>${E(nice(h.date))} · ${E(h12(h.start))} – ${E(h12(h.end))} (${hrsOf(h)} h)</b><small>${(h.tasks||[]).map(k=>E(TN[k]||k)).join(', ')}${h.note?' · '+E(h.note):''}${h.fix?' · <span class="flag">Fixed punch — check it</span>':''}</small></div></div>`).join('')}
    ${own?`<button type="button" class="btn" data-mhok="${E(em)}|${E(wk)}" ${d?'':'disabled'}>${SVG('<path d="M5 12l5 5 9-10"/>')}Approve ${tot} h · ${fm(tot*rt)}</button>`:'<p class="note">Konnor approves manager hours.</p>'}`:''}
   ${done.length?`<p class="note" style="margin:8px 0 0"><span class="pill ok">Approved</span> ${r1(done.reduce((a,h)=>a+hrsOf(h),0))} h this week — on ${E(d?d.name:'her')}'s pay as an extra.</p>`:''}
   ${!Hs.length?'<p class="note">No hours this week.</p>':''}</div>`}).join('');
 const h=`<h3><span>Manager hours</span><span class="note">${rateTxt(rt)}/hr</span></h3><p class="note" style="margin:0 0 4px">Clocked on the manager dashboard. Separate from driving pay (per package). Approving adds the amount to her driver pay for that week.</p>${parts}
  ${own?`<div class="mgf" style="grid-template-columns:1fr auto"><label style="margin:0"><span class="note">Manager hourly rate (only you can change this)</span><input id="mhRate" type="number" inputmode="decimal" min="1" max="100" step="0.25" value="${E(rt)}"></label><button type="button" class="btn ghost sm" id="mhRateGo">Save rate</button></div>`:''}`;
 if(el.__h!==h&&!el.contains(document.activeElement)){el.innerHTML=h;el.__h=h}}
async function approve(em,wk){if(st.busy||!A().owner)return;const r=mgrs().find(x=>(x.email||x.id)===em),d=r&&r.driverId&&drv(r.driverId);if(!d){A().toast('Link the manager to a driver record first');return}
 const L=hoursOf(em).filter(h=>!h.ok&&mon(h.date)===wk);if(!L.length)return;const tot=r1(L.reduce((a,h)=>a+hrsOf(h),0)),rt=rate(),amount=Math.round(tot*rt*100)/100;
 const fixN=L.filter(h=>h.fix).length;if(fixN&&!confirm(fixN+' fixed punch'+(fixN>1?'es':'')+' in this week. Approve anyway?'))return;
 st.busy=true;const id='mh'+wk.replace(/-/g,'')+'_'+Date.now().toString(36),label=`Manager hours ${nice(wk)}–${nice(addD(wk,6))}: ${tot} h × ${rateTxt(rt)}`;
 const ok=await A().save('extras/'+id,{id,date:addD(wk,6),driver:d.name,amount,note:label,kind:'mgrhrs',label,hours:tot,rate:rt,by:(A().user||{}).email||''});
 if(ok){for(const h of L){try{await A().merge('hours/'+h.id,{ok:true,okAt:Date.now(),okBy:(A().user||{}).email||'',extraId:id})}catch(e){}}A().toast('Approved '+tot+' h · '+fm(amount)+' added to '+d.name.split(' ')[0]+"'s pay")}
 st.busy=false;render()}
// ---------- badge ----------
function badge(){const ids=new Set(mgrs().filter(r=>r.active!==false&&r.driverId).map(r=>r.driverId));if(!ids.size)return;css();
 document.querySelectorAll('a[href^="#driver/"]').forEach(a=>{const id=decodeURIComponent(a.getAttribute('href').slice(8));if(ids.has(id)&&!a.querySelector('.mgbadge')){const s=document.createElement('span');s.className='mgbadge';s.textContent='Manager';a.appendChild(s)}});
 const m=(location.hash||'').match(/^#driver\/(.+)$/);if(m&&ids.has(decodeURIComponent(m[1]))){const sec=document.querySelector('section[data-view="profile"]');const h=sec&&sec.querySelector('h2,.phero h2,h1');if(h&&!h.querySelector('.mgrbadge')){const s=document.createElement('span');s.className='mgrbadge';s.textContent='Manager';h.appendChild(s)}}}
function render(){if(!A()||!S()||!S().loaded)return;const v=A().view;try{if(v==='team'){teamCard();hoursCard('team')}if(v==='payroll')hoursCard('payroll');badge()}catch(e){console.error('mgrlink',e)}}
document.addEventListener('click',async e=>{const b=e.target.closest('#mgAdd,[data-mgpause],[data-mhok],[data-mhwk],#mhRateGo');if(!b)return;e.preventDefault();
 if(b.id==='mgAdd'){const em=(document.getElementById('mgEmail').value||'').trim().toLowerCase(),nm=(document.getElementById('mgName').value||'').trim().slice(0,80);
  if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em))return A().toast('Type the manager\'s email');if(!nm)return A().toast('Type their name');if((window.DA_TEAM||[]).includes(em))return A().toast('That email is already on the CEO team');
  const old=(S().roles||[]).find(r=>r.id===em);if(old&&old.role&&old.role!=='manager'&&!confirm(em+' is set up as '+old.role+'. Make them manager instead?'))return;
  try{await A().setDoc('roles/'+em,{role:'manager',email:em,name:nm,active:true,addedAt:Date.now()});A().toast('Added '+nm+' as manager. They sign in at manager.html with "First time? Create your password".');document.getElementById('mgEmail').value='';document.getElementById('mgName').value=''}catch(x){A().toast('Could not save. Check your connection.')}return}
 if(b.dataset.mgpause){const r=mgrs().find(x=>(x.email||x.id)===b.dataset.mgpause);if(!r)return;const on=r.active===false;try{await A().merge('roles/'+b.dataset.mgpause,{active:on});A().toast(on?'Manager access resumed':'Manager access paused')}catch(x){A().toast('Could not save.')}return}
 if(b.dataset.mhwk){st.wk=b.dataset.mhwk;const c=document.getElementById('mhCard');if(c)c.__h='';render();return}
 if(b.dataset.mhok){const[em,wk]=b.dataset.mhok.split('|');b.disabled=true;await approve(em,wk);return}
 if(b.id==='mhRateGo'){if(!A().owner)return;const v=+document.getElementById('mhRate').value;if(!(v>=1&&v<=100))return A().toast('Rate must be between $1 and $100');if(await A().save('settings/mgr',{rate:Math.round(v*100)/100,at:Date.now(),by:(A().user||{}).email||''})){st.rate=v;A().toast('Manager rate set to '+rateTxt(v)+'/hr')}}});
document.addEventListener('change',async e=>{const s=e.target.closest('[data-mglink]');if(!s)return;try{await A().merge('roles/'+s.dataset.mglink,{driverId:s.value||null});const d=drv(s.value);A().toast(d?'Linked to driver '+d.name:'Not linked to a driver')}catch(x){A().toast('Could not save.')}});
(window.DA_RENDER=window.DA_RENDER||[]).push(()=>{start();render()});
new MutationObserver(()=>{clearTimeout(badge.t);badge.t=setTimeout(()=>{try{if(A()&&S()&&S().loaded)badge()}catch(e){}},120)}).observe(document.documentElement,{childList:true,subtree:true});
window.DA_MGRLINK={render,approve,rate,weeks};
})();

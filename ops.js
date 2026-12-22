// Ops add-on for the main app (reads through window.DA). Free — no paid Firebase features.
// 1) Activity center: a bell-style button with unread count, read/unread kept per person in seen/{email},
//    and phone/browser pop-ups while the app is open (pickup chosen, not delivered, new applicant, claim, incident, driver message).
// 4) Driver messages inbox (Team page) — msgs/{portal}
// 5) Shift swaps (Drivers page) — swaps/{id}, approved swaps update the schedule; open swaps published to public/swaps for driver pages
// 6) Receipts + profit after costs (Money page) — expenses/{id} (+ img), owner-only changes
// 7) Weekly driver report card texts (Drivers page), sent one by one
// HR: Konnor can add an HR person (roles/{email} role 'hr') on the Team page and preview the HR dashboard (hrdash.html).
(function(){
'use strict';
const D=()=>window.DA;
const X={msgs:{},swaps:{},claims:{},incidents:{},seen:{}};let watching=false,openThread='',panel=false,lastNoteAt=0,rcNext=0,boot=Date.now();
const LS={g:(k,d)=>{try{const v=localStorage.getItem(k);return v==null?d:JSON.parse(v)}catch(e){return d}},s:(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}}};
const tms=v=>v&&v.toMillis?v.toMillis():v&&v.seconds?v.seconds*1000:+v||0;
const E=s=>D().esc(String(s==null?'':s));
const me=()=>{try{return String((D().user&&D().user.email)||'').toLowerCase()}catch(e){return''}};
const first=n=>String(n||'').trim().split(/\s+/)[0]||'Driver';
const ago=ms=>{const m=Math.round((Date.now()-tms(ms))/6e4);return m<1?'just now':m<60?m+' min ago':m<1440?Math.round(m/60)+' h ago':Math.round(m/1440)+' d ago'};
const drvBy=id=>(D().S.drivers||[]).find(x=>x.id===id);
const drvByPortal=k=>(D().S.drivers||[]).find(x=>x.portal===k);
const hm=t=>{if(!t)return'';const [h,m]=String(t).split(':').map(Number);return (h%12||12)+':'+String(m).padStart(2,'0')+(h<12?' AM':' PM')};
const css=`
#opsBell{position:relative}#opsBell .badge{position:absolute;top:2px;right:2px}
.opsScrim{position:fixed;inset:0;background:rgba(0,0,0,.55);z-index:60;animation:opsF .15s ease-out}
.opsPanel{position:fixed;z-index:61;top:0;right:0;bottom:0;width:min(420px,100%);background:#0f0e0b;border-left:1px solid var(--line);display:flex;flex-direction:column;animation:opsS .22s cubic-bezier(.2,.8,.2,1);padding-top:env(safe-area-inset-top)}
.opsPanel header{all:unset;display:flex;align-items:center;justify-content:space-between;gap:10px;padding:14px 16px;border-bottom:1px solid var(--line)}
.opsPanel h3{margin:0;font:700 18px 'Space Grotesk',sans-serif}.opsList{overflow:auto;flex:1;padding:6px 10px calc(16px + env(safe-area-inset-bottom))}
.opsEv{display:flex;gap:10px;align-items:flex-start;padding:11px 8px;border-radius:12px;text-decoration:none;color:inherit;border-bottom:1px solid var(--line)}
.opsEv .ic{flex:none;width:34px;height:34px;border-radius:50%;display:grid;place-items:center;background:rgba(255,255,255,.05);font-size:16px}
.opsEv.new{background:linear-gradient(90deg,rgba(212,175,55,.12),transparent 70%)}.opsEv.new b::after{content:'';display:inline-block;width:7px;height:7px;border-radius:50%;background:var(--gold);margin-left:6px;vertical-align:2px}
.opsEv small{display:block;color:var(--soft);font-size:12px;margin-top:2px}
.ops .row{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:10px 0;border-top:1px solid var(--line)}.ops .row:first-of-type{border-top:0}
.ops .pill{display:inline-flex;align-items:center;gap:4px;font-size:12px;font-weight:700;padding:5px 10px;border-radius:99px;border:1px solid var(--line);white-space:nowrap}
.ops .pill.gold{color:var(--gold);border-color:rgba(212,175,55,.55);background:rgba(212,175,55,.08)}.ops .pill.ok{color:#8fe3a8;border-color:rgba(143,227,168,.5)}.ops .pill.hot{color:#ff8a80;border-color:rgba(255,138,128,.55)}
.ops textarea,.ops input,.ops select{width:100%;box-sizing:border-box}.ops textarea{min-height:60px}
.ops .thr{display:flex;flex-direction:column;gap:6px;max-height:340px;overflow:auto;padding:8px 2px;margin:6px 0}
.ops .bub{max-width:82%;padding:8px 11px;border-radius:14px;font-size:14px;line-height:1.35;white-space:pre-wrap;word-break:break-word}
.ops .bub small{display:block;font-size:10.5px;opacity:.65;margin-top:3px}
.ops .bub.t{align-self:flex-end;background:linear-gradient(160deg,#f3d77a,#c9a133);color:#0b0b0b;border-bottom-right-radius:4px}
.ops .bub.d{align-self:flex-start;background:rgba(255,255,255,.07);border:1px solid var(--line);border-bottom-left-radius:4px}
.ops button.th{all:unset;box-sizing:border-box;display:flex;width:100%;justify-content:space-between;align-items:center;gap:10px;padding:10px 4px;border-top:1px solid var(--line);cursor:pointer}
.ops button.th:first-of-type{border-top:0}.ops button.th.unr b{color:var(--gold)}.ops button.th small{color:var(--soft);display:block;font-size:12.5px;max-width:240px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ops table{width:100%;border-collapse:collapse;font-size:13.5px}.ops th,.ops td{padding:7px 4px;text-align:left;border-top:1px solid var(--line)}.ops td.n,.ops th.n{text-align:right}
.ops .rc{display:grid;grid-template-columns:1fr auto;gap:4px 10px;align-items:center}
.ops .thumb{width:44px;height:44px;object-fit:cover;border-radius:8px;border:1px solid var(--line);cursor:pointer}
.ops .g2{display:grid;grid-template-columns:1fr 1fr;gap:8px}
@keyframes opsF{from{opacity:0}to{opacity:1}}@keyframes opsS{from{transform:translateX(30px);opacity:0}to{transform:none;opacity:1}}
@media (prefers-reduced-motion:reduce){.opsScrim,.opsPanel{animation:none}}
`;
function style(){if(document.getElementById('opsCss'))return;const s=document.createElement('style');s.id='opsCss';s.textContent=css;document.head.appendChild(s)}
// start only once signed in (cached data can paint first); a denied/failed listen lets the next render retry
function watch(){if(!D()||!D().watch||!D().user)return;watching=watching||{};const on=(c,f)=>{if(watching[c])return;watching[c]=1;const re=()=>{watching[c]=0};try{D().watch(c,f,re)}catch(e){re()}};
 ['msgs','swaps','claims','incidents'].forEach(c=>on(c,docs=>{const o={};(docs||[]).forEach(x=>{if(x&&x.id)o[x.id]=x});X[c]=o;refresh()}));
 on('seen',docs=>{const o={};(docs||[]).forEach(x=>{if(x&&x.id)o[x.id]=x});X.seen=o;bell()})}
let rT=0;function refresh(){clearTimeout(rT);rT=setTimeout(()=>{try{render(D().view);if(D().view==='more')D().paint();bell();notify();syncSwaps();D().alertsRefresh&&D().alertsRefresh()}catch(e){console.error('ops',e)}},60)}

// ---------------- 1) Activity center ----------------
function events(){const d=D(),S=d.S,out=[],cut=Date.now()-7*864e5;if(!S)return out;
 (S.schedule||[]).forEach(x=>{const at=tms(x.pickupAt);if(x.pickup&&at>cut&&x.reply==='yes')out.push({id:'pk_'+x.id+'_'+x.pickup,at,ic:'⏰',t:`${first(x.name)} picks up at ${hm(x.pickup)}`,s:x.date===d.today()?'Today':d.nice(x.date),href:'#packages'})});
 (S.undeliv||[]).forEach(x=>{const at=tms(x.at);if(at>cut){const dv=drvBy(x.driverId)||drvByPortal(x.portal);out.push({id:'ud_'+x.id,at,ic:'📦',t:`${dv?first(dv.name):'A driver'} marked ${x.tracking} not delivered`,s:String(x.reason||''),href:'#packages',hot:true})}});
 (S.applications||[]).forEach(x=>{const at=tms(x.at);if(at>cut)out.push({id:'ap_'+x.id,at,ic:'🙋',t:`New applicant: ${x.name||'someone'}`,s:'Applications',href:'#apps'})});
 Object.values(X.claims).forEach(x=>{const at=tms(x.at);if(at>cut&&x.status!=='found')out.push({id:'cl_'+x.id+'_'+x.status,at,ic:'🚨',t:`Claim: ${x.t||x.id} — ${({not_received:'customer says not received',stolen:'stolen / missing',returned:'returned'})[x.status]||x.status}`,s:'Packages',href:'#packages',hot:true})});
 Object.values(X.incidents).forEach(x=>{const at=tms(x.at);if(at>cut){const dv=drvBy(x.driverId);out.push({id:'in_'+x.id,at,ic:'⚠️',t:`Incident report from ${dv?first(dv.name):'a driver'}`,s:String(x.kind||''),href:'#drivers',hot:true})}});
 Object.entries(X.msgs).forEach(([k,m])=>{(m.items||[]).forEach((it,i)=>{if(it.from==='driver'&&tms(it.at)>cut){const dv=drvByPortal(k)||drvBy(m.driverId);out.push({id:'ms_'+k+'_'+i,at:tms(it.at),ic:'💬',t:`${dv?first(dv.name):it.by||'Driver'}: ${String(it.text).slice(0,80)}`,s:'Messages',href:'#team',msg:k})}})});
 (window.DA_OPS_EVENTS||[]).forEach(f=>{try{(f()||[]).forEach(e=>e&&e.id&&out.push(e))}catch(e){}});
 return out.sort((a,b)=>b.at-a.at).slice(0,60)}
const seenAt=()=>+((X.seen[me()]||{}).at)||+LS.g('ops:seen',0)||0;
function unread(){const s=seenAt();return events().filter(e=>e.at>s).length}
function bell(){const h=document.querySelector('.hicons');if(!h)return;let b=document.getElementById('opsBell');
 if(!b){b=document.createElement('button');b.type='button';b.className='ibtn';b.id='opsBell';b.title='Activity';
  b.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 12h4l3-8 4 16 3-8h4"/></svg><span class="badge" id="opsBellN" hidden></span>';
  const ref=document.getElementById('bell');ref?h.insertBefore(b,ref):h.appendChild(b)}
 const n=unread(),bn=document.getElementById('opsBellN');if(bn){bn.hidden=!n;bn.textContent=n>9?'9+':n}b.setAttribute('aria-label',n?`Activity, ${n} new`:'Activity');
 if(panel)drawPanel()}
function drawPanel(){let sc=document.getElementById('opsScrim');if(!panel){if(sc)sc.remove();const p=document.getElementById('opsPanel');if(p)p.remove();return}
 if(!sc){sc=document.createElement('div');sc.id='opsScrim';sc.className='opsScrim';sc.dataset.ops='close';document.body.appendChild(sc)}
 let p=document.getElementById('opsPanel');if(!p){p=document.createElement('aside');p.id='opsPanel';p.className='opsPanel';p.setAttribute('role','dialog');p.setAttribute('aria-label','Activity');document.body.appendChild(p)}
 const ev=events(),s=+p.dataset.seen||seenAt(),perm=('Notification' in window)?Notification.permission:'na',on=LS.g('ops:notify',false)&&perm==='granted';
 p.innerHTML=`<header><h3>Activity</h3><div style="display:flex;gap:6px"><button type="button" class="btn sm ghost" data-ops="readall">Mark all read</button><button type="button" class="btn sm ghost" data-ops="close" aria-label="Close">✕</button></div></header>
 <div style="padding:10px 16px;border-bottom:1px solid var(--line);display:flex;justify-content:space-between;align-items:center;gap:10px"><span class="note" style="margin:0">${perm==='na'?'Pop-ups aren\'t supported in this browser.':perm==='denied'?'Pop-ups are blocked in this browser\'s settings.':on?'🔔 Pop-ups are on while the app is open.':'Get a pop-up when something happens (while the app is open).'}</span>${perm!=='na'&&perm!=='denied'?`<button type="button" class="btn sm${on?' ghost':''}" data-ops="notify">${on?'Turn off':'Turn on'}</button>`:''}</div>
 <div class="opsList">${ev.length?ev.map(e=>`<a class="opsEv${e.at>s?' new':''}" href="${E(e.href||'#home')}" data-ops="go"${e.msg?` data-msg="${E(e.msg)}"`:''}><span class="ic">${e.ic||'•'}</span><span><b>${E(e.t)}</b><small>${E(e.s||'')} · ${ago(e.at)}</small></span></a>`).join(''):'<p class="note" style="padding:20px 8px">Nothing new in the last 7 days.</p>'}</div>`}
async function markRead(){const at=Date.now(),em=me();LS.s('ops:seen',at);X.seen[em]={...(X.seen[em]||{}),at,id:em};bell();if(em)try{await D().save('seen/'+em,{at})}catch(e){}}
async function askNotify(){if(!('Notification' in window))return D().toast('Pop-ups aren\'t supported here');
 if(LS.g('ops:notify',false)&&Notification.permission==='granted'){LS.s('ops:notify',false);D().toast('Pop-ups off');bell();return}
 let p=Notification.permission;if(p==='default')try{p=await Notification.requestPermission()}catch(e){}
 if(p==='granted'){LS.s('ops:notify',true);lastNoteAt=Date.now();LS.s('ops:noteAt',lastNoteAt);D().toast('Pop-ups on while the app is open')}else D().toast('Pop-ups were blocked');bell()}
function notify(){if(!LS.g('ops:notify',false)||!('Notification' in window)||Notification.permission!=='granted')return;
 const since=Math.max(+LS.g('ops:noteAt',0)||0,boot-60e3),fresh=events().filter(e=>e.at>since).slice(0,3);if(!fresh.length)return;
 LS.s('ops:noteAt',Math.max(...fresh.map(e=>e.at)));
 fresh.forEach(e=>{const o={body:e.t,tag:e.id,icon:'apple-touch-icon.png?v=4',badge:'favicon.png?v=4'};
  const plain=()=>{try{const n=new Notification('D.A. Logistics',o);n.onclick=()=>{window.focus();location.hash=e.href||'#home';n.close()}}catch(x){}};
  try{navigator.serviceWorker&&navigator.serviceWorker.getRegistration?navigator.serviceWorker.getRegistration().then(r=>r&&r.showNotification?r.showNotification('D.A. Logistics',o):plain()).catch(plain):plain()}catch(x){plain()}})}

// ---------------- 4) Messages (Team page) ----------------
function thread(k){const m=X.msgs[k]||{items:[]},dv=drvByPortal(k)||drvBy(m.driverId);return{k,m,dv,name:dv?dv.name:'Driver',items:m.items||[],last:(m.items||[]).slice(-1)[0],un:(m.items||[]).filter(i=>i.from==='driver'&&tms(i.at)>(+m.readTeam||0)).length}}
function unreadMsgs(){return Object.keys(X.msgs).reduce((a,k)=>a+thread(k).un,0)}
function renderMsgs(){const S0=sec('inbox','team');if(!S0)return;const el=card(S0,'opsMsgs','top');
 const T=Object.keys(X.msgs).map(thread).filter(t=>t.items.length).sort((a,b)=>tms(b.last&&b.last.at)-tms(a.last&&a.last.at)),un=unreadMsgs();
 if(openThread){const t=thread(openThread);
  el.innerHTML=`<div style="display:flex;justify-content:space-between;align-items:center;gap:8px"><h3 style="margin:0">💬 ${E(t.name)}</h3><button type="button" class="btn sm ghost" data-ops="tclose">← All messages</button></div>
  <div class="thr" id="opsThr">${t.items.length?t.items.map(i=>`<div class="bub ${i.from==='team'?'t':'d'}">${E(i.text)}<small>${i.from==='team'?E(first(i.by||'Team')):E(first(t.name))} · ${ago(i.at)}</small></div>`).join(''):'<p class="note">No messages yet. Say hi 👋</p>'}</div>
  <textarea id="opsReply" maxlength="500" placeholder="Write to ${E(first(t.name))}…"></textarea><div style="display:flex;justify-content:space-between;align-items:center;margin-top:8px"><span class="note" style="margin:0">They see it on the Help tab of their page.</span><button type="button" class="btn sm" data-ops="send">Send</button></div>`;
  const th=document.getElementById('opsThr');if(th)th.scrollTop=th.scrollHeight;
  if(t.un)markThread(openThread);return}
 const W=(D().S.drivers||[]).filter(x=>x.portal&&D().working&&D().working(x));
 el.innerHTML=`<h3 style="margin:0 0 6px">💬 Driver messages ${un?`<span class="pill gold">${un} new</span>`:''}</h3>
 ${T.length?T.map(t=>`<button type="button" class="th${t.un?' unr':''}" data-ops="topen" data-k="${E(t.k)}"><span><b>${E(t.name)}</b><small>${t.last?(t.last.from==='team'?'You: ':'')+E(t.last.text):''}</small></span><span class="note" style="margin:0;white-space:nowrap">${t.un?`<span class="pill gold">${t.un}</span> `:''}${t.last?ago(t.last.at):''}</span></button>`).join(''):'<p class="note">No messages yet. Drivers can write to you from the Help tab of their page.</p>'}
 ${W.length?`<div style="display:flex;gap:8px;margin-top:10px"><select id="opsNew" aria-label="Driver to message"><option value="">Message a driver…</option>${W.map(x=>`<option value="${E(x.portal)}">${E(x.name)}</option>`).join('')}</select><button type="button" class="btn sm" data-ops="tnew">Open</button></div>`:''}`}
async function markThread(k){const m=X.msgs[k];if(!m)return;const n={...m,readTeam:Date.now()};delete n.id;X.msgs[k]={...n,id:k};try{await D().save('msgs/'+k,n)}catch(e){}bell()}
async function sendMsg(){const k=openThread,tx=(document.getElementById('opsReply')||{}).value||'';const text=tx.trim().slice(0,500);if(!text)return D().toast('Write a message first');
 const m=X.msgs[k]||{},dv=drvByPortal(k),items=[...(m.items||[]),{from:'team',by:first(({'konnorcleveland@gmail.com':'Konnor','bryandalogistics@gmail.com':'Bryan'})[me()]||me()),text,at:Date.now()}].slice(-500);
 const n={driverId:m.driverId||(dv&&dv.id)||'',portal:k,items,readTeam:Date.now(),readDrv:+m.readDrv||0,at:Date.now()};
 if(await D().save('msgs/'+k,n)){X.msgs[k]={...n,id:k};renderMsgs();D().toast('Sent')}}

// ---------------- 5) Shift swaps ----------------
function renderSwaps(sec){const d=D(),t=d.today(),L=Object.values(X.swaps).filter(x=>x.date>=t&&['open','claimed'].includes(x.status)).sort((a,b)=>(a.status==='claimed'?0:1)-(b.status==='claimed'?0:1)||a.date.localeCompare(b.date));
 const el=card(sec,'opsSwaps');
 el.innerHTML=`<h3 style="margin:0 0 6px">🔁 Shift swaps ${L.some(x=>x.status==='claimed')?`<span class="pill hot">${L.filter(x=>x.status==='claimed').length} to approve</span>`:''}</h3><p class="note" style="margin:0 0 6px">Drivers post a day they can't work; another driver claims it; you approve and the schedule updates.</p>
 ${L.length?L.map(x=>{const a=drvBy(x.driverId),b=x.claimBy&&drvBy(x.claimBy);return`<div class="row"><div><b>${E(d.nice(x.date))}</b> · ${E(a?a.name:x.first||'Driver')}${x.status==='claimed'?` → <b>${E(b?b.name:x.claimName||'Driver')}</b>`:''}${x.note?`<div class="note" style="margin:0">“${E(x.note)}”</div>`:''}</div>
 <div style="display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end">${x.status==='claimed'?`<button type="button" class="btn sm" data-ops="swok" data-id="${E(x.id)}">Approve</button><button type="button" class="btn sm ghost" data-ops="swno" data-id="${E(x.id)}">Deny</button>`:`<span class="pill">Waiting for a driver</span><button type="button" class="btn sm ghost" data-ops="swno" data-id="${E(x.id)}">Cancel</button>`}</div></div>`}).join(''):'<p class="note">No swap requests.</p>'}`}
async function approveSwap(id){const d=D(),x=X.swaps[id];if(!x||x.status!=='claimed')return;const a=drvBy(x.driverId),b=drvBy(x.claimBy);if(!a||!b)return d.toast('Driver not found');
 const ka=x.date+'_'+a.id,kb=x.date+'_'+b.id,ra=(d.S.schedule||[]).find(s=>s.id===ka)||{},rb=(d.S.schedule||[]).find(s=>s.id===kb)||{};
 const ok1=await d.save('schedule/'+ka,{asked:null,...ra,id:ka,date:x.date,driverId:a.id,name:a.name,reply:'no',swappedTo:b.id,via:'swap'});
 const ok2=ok1&&await d.save('schedule/'+kb,{asked:null,...rb,id:kb,date:x.date,driverId:b.id,name:b.name,reply:'yes',swapFrom:a.id,...(ra.pickup&&!rb.pickup?{pickup:ra.pickup}:{}),via:'swap'});
 if(!ok2)return;const n={...x,status:'approved',decidedAt:Date.now(),decidedBy:me()};delete n.id;X.swaps[id]={...n,id};
 if(await d.save('swaps/'+id,n)){d.toast(`${first(b.name)} now works ${d.nice(x.date)}`);const ph=String(b.phone||'').replace(/\D/g,'');if(ph){const a2=document.createElement('a');a2.href=`sms:${ph}?&body=${encodeURIComponent(`Hi ${first(b.name)}, your swap is approved — you're on for ${d.nice(x.date)}${ra.pickup?' (pickup '+hm(ra.pickup)+')':''}. Thanks for covering! — D.A. Logistics`)}`;a2.style.display='none';document.body.appendChild(a2);a2.click();a2.remove()}}refresh()}
async function denySwap(id){const d=D(),x=X.swaps[id];if(!x)return;const n={...x,status:x.status==='open'?'cancelled':'denied',decidedAt:Date.now(),decidedBy:me()};delete n.id;X.swaps[id]={...n,id};if(await d.save('swaps/'+id,n))d.toast(x.status==='open'?'Swap request cancelled':'Swap denied');refresh()}
let swJson=null;async function syncSwaps(){const d=D();if(!d||!d.S||!d.S.loaded||!(d.S.drivers||[]).length)return;const t=d.today();
 const items=Object.values(X.swaps).filter(x=>x.status==='open'&&x.date>=t).sort((a,b)=>a.date.localeCompare(b.date)).slice(0,30).map(x=>({id:x.id,date:x.date,did:x.driverId,first:first(x.first||(drvBy(x.driverId)||{}).name),note:String(x.note||'').slice(0,120)}));
 const json=JSON.stringify({items}),cur=((d.S.pub||[]).find(p=>p.id==='swaps')||{}).json;if(json===cur||json===swJson)return;if(!cur&&!items.length&&swJson===null){swJson=json;return}swJson=json;try{await d.save('public/swaps',{json,updatedAt:Date.now()})}catch(e){}}

// ---------------- 6) Receipts + profit after costs (Money) ----------------
const CATS=['Gas','Vehicle','Supplies','Phones','Insurance','Software','Marketing','Meals','Other'];
let exImg='';
function weekStart(dt){const g=new Date(dt+'T12:00:00Z').getUTCDay();return D().addDays(dt,-((g+6)%7))}
function renderExp(){const S0=sec('money','money');if(!S0)return;const d=D(),own=!!d.owner,el=card(S0,'opsExp','top');
 const keep={};['opsExDate','opsExAmt','opsExCat','opsExTo','opsExNote'].forEach(i=>{const x=document.getElementById(i);if(x)keep[i]=x.value});const wasOpen=!!(el.querySelector('details')||{}).open;
 const w0=weekStart(d.today()),W=Array.from({length:6},(_,i)=>d.addDays(w0,-7*i));let rows='';
 try{rows=W.map(w=>{const st=d.periodStats(w,d.addDays(w,6)),pp=st.pk?st.profit/st.pk:0;return`<tr><td>${E(d.nice(w))}${w===w0?' <span class="pill gold">now</span>':''}</td><td class="n">${st.pk}</td><td class="n">${d.money(st.exp)}</td><td class="n"><b>${d.money(st.profit)}</b></td><td class="n">${st.pk?'$'+pp.toFixed(2):'—'}</td></tr>`}).join('')}catch(e){rows=''}
 const R=(d.S.expenses||[]).filter(x=>x.img).sort((a,b)=>String(b.date).localeCompare(String(a.date))).slice(0,8);
 el.innerHTML=`<h3 style="margin:0 0 4px">Profit after costs</h3><p class="note" style="margin:0 0 6px">Each week's profit after driver pay, bonuses, hours and expenses — and what you keep per package.</p>
 ${rows?`<div style="overflow-x:auto"><table><thead><tr><th>Week of</th><th class="n">Pkgs</th><th class="n">Expenses</th><th class="n">Profit</th><th class="n">Per pkg</th></tr></thead><tbody>${rows}</tbody></table></div>`:''}
 ${own?`<details style="margin-top:12px"${exImg?' open':''}><summary class="btn sm" style="display:inline-flex">📸 Add a receipt</summary>
 <div style="margin-top:10px;display:grid;gap:8px"><div class="g2"><input type="date" id="opsExDate" value="${E(d.today())}" aria-label="Date"><input type="number" id="opsExAmt" min="0.01" step="0.01" inputmode="decimal" placeholder="Amount $" aria-label="Amount"></div>
 <div class="g2"><select id="opsExCat" aria-label="Category">${CATS.map(c=>`<option>${c}</option>`).join('')}</select><input id="opsExTo" maxlength="60" placeholder="Paid to (store)" aria-label="Paid to"></div>
 <input id="opsExNote" maxlength="120" placeholder="Note (optional)" aria-label="Note">
 <label class="btn sm ghost" style="justify-content:center">${exImg?'✅ Receipt photo added — change':'Take / choose receipt photo'}<input type="file" id="opsExImg" accept="image/*" capture="environment" hidden></label>
 ${exImg?`<img src="${exImg}" alt="Receipt preview" style="max-height:160px;border-radius:10px;justify-self:start">`:''}
 <button type="button" class="btn" data-ops="exsave">Save expense</button></div></details>`:'<p class="note" style="margin:10px 0 0">Only Konnor can add or change expenses.</p>'}
 ${R.length?`<div style="margin-top:12px"><b style="font-size:13px">Recent receipts</b><div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:6px">${R.map(x=>`<img class="thumb" src="${E(x.img)}" alt="${E((x.category||'Receipt')+' '+d.money(+x.amount||0))}" title="${E((x.category||'')+' · '+d.money(+x.amount||0)+' · '+d.nice(x.date))}" data-ops="exview" data-id="${E(x.id)}">`).join('')}</div></div>`:''}`;Object.entries(keep).forEach(([i,v])=>{const x=document.getElementById(i);if(x&&v!=='')x.value=v});if(wasOpen){const dd=el.querySelector('details');if(dd)dd.open=true}}
function shrink(file,max=1280,limit=300000){return new Promise((res,rej)=>{const r=new FileReader();r.onerror=rej;r.onload=()=>{const im=new Image();im.onerror=rej;im.onload=()=>{let w=im.width,h=im.height,s=Math.min(1,max/Math.max(w,h));
 const go=(sc,q)=>{const c=document.createElement('canvas');c.width=Math.round(w*sc);c.height=Math.round(h*sc);c.getContext('2d').drawImage(im,0,0,c.width,c.height);return c.toDataURL('image/jpeg',q)};
 let q=.8,u=go(s,q);while(u.length>limit&&(q>.4||s>.3)){if(q>.4)q-=.1;else s*=.8;u=go(s,q)}res(u)};im.src=r.result};r.readAsDataURL(file)})}
async function saveExp(){const d=D();if(!d.owner)return;const g=id=>document.getElementById(id),a=Math.round((+g('opsExAmt').value||0)*100)/100;if(!(a>0))return d.toast('Enter the amount');
 const id='e'+Date.now().toString(36)+Math.random().toString(36).slice(2,5),x={id,date:g('opsExDate').value||d.today(),category:g('opsExCat').value,amount:a,paidTo:g('opsExTo').value.trim(),note:g('opsExNote').value.trim(),...(exImg?{img:exImg}:{})};
 if(await d.save('expenses/'+id,x)){exImg='';['opsExAmt','opsExTo','opsExNote'].forEach(i=>{const y=g(i);if(y)y.value=''});d.toast(`Saved ${d.money(a)} ${x.category.toLowerCase()} expense`);renderExp()}}

// ---------------- 7) Weekly report cards ----------------
function cards(){const d=D(),S=d.S,w=d.addDays(weekStart(d.today()),-7),end=d.addDays(w,6),inW=x=>x>=w&&x<=end;
 return (S.drivers||[]).filter(x=>d.working&&d.working(x)&&x.phone).map(dv=>{const rows=(S.deliveries||[]).filter(x=>x.driver===dv.name&&inW(x.date));
  const pk=rows.reduce((a,x)=>a+(+x.packages||0),0),f=rows.reduce((a,x)=>a+(+x.failed||0),0),days=new Set(rows.map(x=>x.date)).size,clean=new Set(rows.filter(x=>!(+x.failed)).map(x=>x.date)).size;
  const cl=Object.values(X.claims).filter(c=>c.driverId===dv.id&&inW(new Date(tms(c.at)).toLocaleDateString('en-CA',{timeZone:'America/Phoenix'}))).length;
  const pct=pk?Math.round((pk-f)/pk*1000)/10:0,badge=clean>=7?'🏆 Clean week badge!':clean>=3?'🥉 Clean 3 badge':'';
  const msg=`${first(dv.name)}, your D.A. Logistics report card (${d.nice(w)} – ${d.nice(end)}):\n📦 ${pk} packages in ${days} day${days===1?'':'s'}\n✅ ${pct}% delivered${f?` (${f} not delivered)`:''}\n${cl?`⚠️ ${cl} customer claim${cl===1?'':'s'}`:'🛡️ No customer claims'}\n✨ ${clean} clean day${clean===1?'':'s'}${badge?' — '+badge:''}\nThank you for the hard work! — Konnor & Bryan`;
  return{dv,pk,f,days,clean,cl,pct,msg}}).filter(c=>c.days>0)}
function renderCards(sec){const d=D(),w=d.addDays(weekStart(d.today()),-7),C=cards(),sent=LS.g('ops:rc:'+w,{}),el=card(sec,'opsRC');
 const next=C.find(c=>!sent[c.dv.id]);
 el.innerHTML=`<h3 style="margin:0 0 4px">📋 Weekly report cards</h3><p class="note" style="margin:0 0 8px">Last week (${E(d.nice(w))}). Tap to text each driver their card, one after another.</p>
 ${C.length?`${next?`<a class="btn" style="display:flex;justify-content:center;text-decoration:none;margin-bottom:8px" href="${E(smsTo(next.dv.phone,next.msg))}" data-ops="rcsent" data-id="${E(next.dv.id)}">Text next: ${E(first(next.dv.name))}</a>`:'<p class="note">✅ All report cards sent for last week.</p>'}
 ${C.map(c=>`<div class="row"><div><b>${E(c.dv.name)}</b><div class="note" style="margin:0">${c.pk} pkgs · ${c.pct}% delivered · ${c.cl} claim${c.cl===1?'':'s'} · ${c.clean} clean</div></div>${sent[c.dv.id]?'<span class="pill ok">Sent ✓</span>':`<a class="btn sm ghost" href="${E(smsTo(c.dv.phone,c.msg))}" data-ops="rcsent" data-id="${E(c.dv.id)}">Text</a>`}</div>`).join('')}`:'<p class="note">No deliveries logged last week yet.</p>'}`}
const smsTo=(ph,body)=>`sms:${String(ph||'').replace(/\D/g,'')}?&body=${encodeURIComponent(body)}`;

// ---------------- HR people (Team page, Konnor) ----------------
function renderHR(sec){const d=D(),el=card(sec,'opsHR'),L=(d.S.roles||[]).filter(r=>r.role==='hr');
 el.innerHTML=`<h3 style="margin:0 0 4px">🧑‍💼 HR team</h3><p class="note" style="margin:0 0 8px">HR sees hiring, interviews, driver contacts, notes and their own clock. No money pages.</p>
 ${L.map(r=>`<div class="row"><div><b>${E(r.name||r.id)}</b><div class="note" style="margin:0">${E(r.id)}${r.active?'':' · paused'}</div></div>${d.owner?`<button type="button" class="btn sm ghost" data-ops="hrdel" data-id="${E(r.id)}">Remove</button>`:''}</div>`).join('')||'<p class="note">No HR accounts yet.</p>'}
 <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px">${L.length?L.map(r=>`<a class="btn sm ghost" href="hrdash.html?as=${encodeURIComponent(r.id)}" style="text-decoration:none">👀 View ${E(first(r.name||r.id))}'s dashboard</a>`).join(''):`<a class="btn sm ghost" href="hrdash.html" style="text-decoration:none">👀 Preview HR dashboard</a>`}</div>
 ${d.owner?`<div style="display:grid;gap:8px;margin-top:12px"><b style="font-size:13px">Add an HR person</b><div class="g2"><input id="opsHrName" maxlength="60" placeholder="Name" aria-label="HR name"><input id="opsHrEm" type="email" maxlength="120" placeholder="Their Google / sign-in email" aria-label="HR email"></div><button type="button" class="btn sm" data-ops="hradd">Add to HR</button><p class="note" style="margin:0">They sign in at the app link with that email and land on the HR dashboard.</p></div>`:''}`}
async function addHR(){const d=D();if(!d.owner)return;const nm=document.getElementById('opsHrName').value.trim().slice(0,60),em=document.getElementById('opsHrEm').value.trim().toLowerCase();
 if(!nm)return d.toast('Add their name');if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em))return d.toast('Enter a valid email');
 if(['konnorcleveland@gmail.com','bryandalogistics@gmail.com'].includes(em)||(d.S.roles||[]).some(r=>r.id===em))return d.toast('That email already has access');
 if(await d.save('roles/'+em,{role:'hr',active:true,name:nm,email:em,addedAt:Date.now()})){d.toast(nm+' added to HR');renderTeam()}}

// ---------------- wiring ----------------
// Mini dashboards: if the app offers DA.section(id) (a container per section), render there; else into the old page.
function sec(id,view){try{const d=D();if(d&&d.section){const el=d.section(id);if(el)return el}}catch(e){}return document.querySelector(`section[data-view="${view}"]`)}
function card(sec,id,where){let el=document.getElementById(id);if(!el){el=document.createElement('div');el.id=id;el.className='card ops';el.style.marginTop='16px';where==='top'?sec.prepend(el):sec.appendChild(el)}return el}
function renderTeam(){renderMsgs();const S0=sec('hr','team');if(S0)renderHR(S0)}
function renderDrivers(){const S0=sec('drivers','drivers');if(!S0)return;renderSwaps(S0);renderCards(S0)}
function render(v){try{style();watch();bell();if(v==='team'||v==='inbox'||v==='hr')renderTeam();if(v==='drivers')renderDrivers();if(v==='money')renderExp()}catch(e){console.error('ops',e)}}
function alerts(){const o=[];try{const u=unreadMsgs();if(u)o.push({cat:'Team',hot:true,html:`💬 ${u} new driver message${u>1?'s':''} — <a href="#team">read</a>`});
 const c=Object.values(X.swaps).filter(x=>x.status==='claimed'&&x.date>=D().today()).length;if(c)o.push({cat:'Drivers',hot:true,html:`🔁 ${c} shift swap${c>1?'s':''} waiting for approval — <a href="#drivers">review</a>`});
 const g=new Date(D().today()+'T12:00:00Z').getUTCDay(),w=D().addDays(weekStart(D().today()),-7),sent=LS.g('ops:rc:'+w,{}),C=(g===1||g===2)?cards():[];const left=C.filter(x=>!sent[x.dv.id]).length;if(left)o.push({cat:'Drivers',html:`📋 Send last week's report cards (${left} left) — <a href="#drivers">open</a>`})}catch(e){}return o}
document.addEventListener('change',async ev=>{if(ev.target&&ev.target.id==='opsExImg'){const f=ev.target.files&&ev.target.files[0];if(!f)return;try{exImg=await shrink(f);renderExp()}catch(e){D().toast('Could not read that photo')}}});
document.addEventListener('click',async ev=>{const b=ev.target.closest&&ev.target.closest('[data-ops]');if(!b)return;const a=b.dataset.ops,id=b.dataset.id,d=D();if(!d)return;
 if(ev.target.closest('#opsBell'))return;
 if(a==='close'){panel=false;drawPanel();return}
 if(a==='readall'){await markRead();const p=document.getElementById('opsPanel');if(p)p.dataset.seen=Date.now();drawPanel();return}
 if(a==='notify'){await askNotify();return}
 if(a==='go'){panel=false;drawPanel();markRead();if(b.dataset.msg){openThread=b.dataset.msg;setTimeout(()=>render('team'),50)}return}
 if(a==='topen'){openThread=b.dataset.k;renderMsgs();return}
 if(a==='tclose'){openThread='';renderMsgs();return}
 if(a==='tnew'){const k=document.getElementById('opsNew').value;if(!k)return d.toast('Pick a driver');openThread=k;renderMsgs();const r=document.getElementById('opsReply');if(r)r.focus();return}
 if(a==='send'){ev.preventDefault();await sendMsg();return}
 if(a==='swok'){ev.preventDefault();await approveSwap(id);return}
 if(a==='swno'){ev.preventDefault();await denySwap(id);return}
 if(a==='exsave'){ev.preventDefault();await saveExp();return}
 if(a==='exview'){const x=(d.S.expenses||[]).find(e=>e.id===id);if(!x)return;const w=window.open('','_blank');if(w){w.document.write(`<title>Receipt</title><body style="margin:0;background:#000;display:grid;place-items:center;min-height:100vh"><img src="${x.img}" style="max-width:100%;max-height:100vh">`);w.document.close()}else d.toast('Allow pop-ups to view');return}
 if(a==='rcsent'){const w=d.addDays(weekStart(d.today()),-7),s=LS.g('ops:rc:'+w,{});s[id]=Date.now();LS.s('ops:rc:'+w,s);setTimeout(()=>{if(d.view==='drivers')renderDrivers()},400);return}
 if(a==='hradd'){ev.preventDefault();await addHR();return}
 if(a==='hrdel'){if(!d.owner)return;if(b.dataset.sure!=='1'){b.dataset.sure='1';b.textContent='Tap again to remove';setTimeout(()=>{if(b.isConnected){b.dataset.sure='';b.textContent='Remove'}},3000);return}
  if(await d.del('roles/'+id))d.toast('Removed from HR');renderTeam();return}
});
document.addEventListener('click',ev=>{if(ev.target.closest&&ev.target.closest('#opsBell')){panel=!panel;const p=document.getElementById('opsPanel');if(p)delete p.dataset.seen;if(panel){drawPanel();const pp=document.getElementById('opsPanel');if(pp)pp.dataset.seen=seenAt();drawPanel();markRead()}else drawPanel()}});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&panel){panel=false;drawPanel()}});
window.DA_OPS={events,unread,unreadMsgs,askNotify,markRead,X,cards,syncSwaps,open:()=>{panel=true;drawPanel()}};
(window.DA_RENDER=window.DA_RENDER||[]).push(render);(window.DA_ALERTS=window.DA_ALERTS||[]).push(alerts);
if(window.DA)try{render(window.DA.view)}catch(e){}
})();

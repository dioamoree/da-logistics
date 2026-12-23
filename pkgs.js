// Package tracking add-on for the main app (Packages page). Uses window.DA (see index.html).
// - Handwritten number per package on the CEO warehouse scanner (Receive / Assign): number pad + OCR suggestion.
//   Stored as intake/<date>.pk[tracking].num. No house info.
// - Package lookup: tracking OR handwritten number → "503 — Out for delivery @Asma" + full history + case actions (claims/…).
// - Batch check: each driver's number range vs what they have → gaps, each looked up ("With @Rudy", "In warehouse"…).
// - Pie chart: day / week / month, always adds up to the total.
// - Number ranges (ranges/<date> and ranges/default) → suggest or auto-assign the driver after a number is entered.
// - Morning count: received vs assigned vs loaded, flagged before pickup.
(function(){'use strict';
const FS='https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
const OWN={'own:konnor':'Konnor Cleveland','own:bryan':'Bryan Corredor'};
const REASON={address:'Address wrong',access:'Gate / access',closed:'Business closed',signature:'Needs signature',nosafe:'No safe place',refused:'Refused',damaged:'Damaged',unsafe:'Dog / unsafe',other:'Other'};
const CLAIM={not_received:['Customer says not received','bad',1],stolen:['Stolen / missing','bad',1],missing:['Missing – never found','bad',1],found:['Found – delivered','ok',0],returned:['Returned to warehouse','due',0]};
const COLORS=['#d4af37','#7fe7ff','#c792ea','#8fe3a8','#ff9e64','#f78fb3','#89ddff','#e6c07b','#a3be8c','#f6c177','#9ccfd8','#eb6f92'];
const st={started:false,claims:[],ranges:[],live:[],pad:null,seen:{},q:'',open:'',period:'day',recOpen:'',ocr:null,ver:0};
const ls={get:(k,d)=>{try{const v=localStorage.getItem(k);return v==null?d:JSON.parse(v)}catch(e){return d}},set:(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}}};
const A=()=>window.DA,S=()=>window.DA.S,E=s=>window.DA.esc(String(s==null?'':s));
const today=()=>A().today(),addDays=(d,n)=>A().addDays(d,n),nice=d=>A().nice(d);
const me=()=>{const u=A().user;return (u&&u.email)||''},myOwn=()=>/bryan/i.test(me())?'own:bryan':'own:konnor';
const $=s=>document.querySelector(s);
function dName(id){if(!id)return'';if(OWN[id])return OWN[id];const d=S().drivers.find(x=>x.id===id);return d?d.name:'Unknown driver'}
const dFirst=id=>dName(id).split(' ')[0];
// "Not picked up by us" (assign.js): those packages/numbers are never ours — skipped in gaps, counts, pie, cases.
const isNPp=p=>!!(p&&p.in&&p.in.np);
const npBtn=(x,dt)=>window.DAASSIGN?`<button type="button" class="btn ghost sm" onclick="DAASSIGN.notPickedUp('${E(x)}',{dt:'${E(dt)}'}).then(()=>DA.paint())">Not picked up by us</button>`:'';
const rmBtn=p=>p.d&&window.DAASSIGN?`<button type="button" class="btn ghost sm" style="border-color:#e5534b;color:#ff9a92" onclick="DAASSIGN.removeFromDriver('${E(p.t)}',{dt:'${E(p.dt)}'}).then(()=>DA.paint())">Remove from ${E(dFirst(p.d))}</button>`:'';
const tm=v=>v?new Date(v).toLocaleTimeString('en-US',{timeZone:'America/Phoenix',hour:'numeric',minute:'2-digit'}):'';
const numOK=n=>/^[0-9]{1,6}$/.test(String(n||''));
async function merge(path,v){const D=A();if(D.merge)return D.merge(path,v);const m=await import(FS);await m.setDoc(m.doc(m.getFirestore(),path),v,{merge:true});return true}

// ---------- data
function intakeOf(dt){const r=S().intake.find(x=>x.id===dt),o={};if(r&&r.pk)for(const [t,v] of Object.entries(r.pk))if(v)o[t]=v;return o}
// Every package seen on a day: received, assigned, driver-scanned, not delivered.
function day(dt){const P={},get=t=>P[t]=P[t]||{t,dt,by:[],sat:0};
 Object.entries(intakeOf(dt)).forEach(([t,v])=>{const p=get(t);p.in=v;p.d=v.d||'';p.num=numOK(v.num)?String(v.num):''});
 S().scans.filter(s=>s.date===dt).forEach(s=>(s.items||[]).forEach(i=>{const p=get(i.t);if(!p.by.includes(s.driverId))p.by.push(s.driverId);p.sat=p.sat||i.at||0}));
 S().undeliv.filter(u=>u.date===dt).forEach(u=>{const p=get(u.tracking);p.und=u;if(!p.num&&numOK(u.num))p.num=String(u.num)});
 return P}
const claimOf=t=>st.claims.find(c=>c.id===t||c.t===t);
const liveOf=(drv,dt)=>st.live.find(l=>l.driverId===drv&&l.date===dt);
function pickupOf(drv,dt){const s=S().schedule.find(x=>x.driverId===drv&&x.date===dt);return s&&s.pickup||''}
const nowHM=()=>new Date().toLocaleTimeString('en-GB',{timeZone:'America/Phoenix',hour:'2-digit',minute:'2-digit',hour12:false});
// Where a package is now, in plain words.
function status(p){if(p.in&&p.in.np)return{k:'np',cls:'np',line:'Not picked up by us'};const c=claimOf(p.t),d=p.d||p.by[0]||(p.und&&p.und.driverId)||'',who=d?' @'+dFirst(d):'';
 if(c&&CLAIM[c.status])return{k:c.status,cls:CLAIM[c.status][1],line:CLAIM[c.status][0]+who};
 if(p.und){const s=p.und.status||'open';if(s==='returned')return{k:'returned',cls:'due',line:'Returned to warehouse'+who};if(s==='redelivered'||s==='resolved')return{k:'delivered',cls:'ok',line:'Delivered later'+who};
  return{k:'und',cls:'bad',line:'Not delivered'+who+' · '+(REASON[p.und.reason]||'Other')}}
 if(window.DADLV){const dv=DADLV.of(p.t,p.dt);if(dv)return{k:'delivered',cls:'ok',line:'Delivered'+who+' · driver confirmed'+(dv.at?' '+tm(dv.at):'')}}
 if(p.in&&p.in.dl)return{k:'delivered',cls:'ok',line:'Delivered'+who}; // marked delivered by the team (tracker editor)
 const past=p.dt<today();
 if(p.d){if(past)return{k:'delivered',cls:'ok',line:'Delivered'+who};const L=liveOf(p.d,p.dt);if(L&&L.status==='done')return{k:'delivered',cls:'ok',line:'Delivered (route finished)'+who};
  const pu=pickupOf(p.d,p.dt),loaded=p.by.includes(p.d)||(L&&L.status!=='help')||S().scans.some(s=>s.date===p.dt&&s.driverId===p.d)||(pu&&nowHM()>=pu)||OWN[p.d];
  if(p.by.length&&!p.by.includes(p.d))return{k:'wrong',cls:'bad',line:'Assigned to @'+dFirst(p.d)+' but scanned by @'+dFirst(p.by[0])};
  return loaded?{k:'out',cls:'ok',line:'Out for delivery'+who}:{k:'wait',cls:'due',line:'Assigned to @'+dFirst(p.d)+' — waiting for pickup'+(pu?' ('+hm12(pu)+')':'')}}
 if(p.by.length)return past?{k:'delivered',cls:'ok',line:'Delivered'+who+' (never received in warehouse)'}:{k:'out',cls:'ok',line:'Out for delivery'+who+' (driver scanned it)'};
 if(p.in)return past?{k:'wh',cls:'due',line:'In warehouse since '+nice(p.dt)+' — never assigned'}:{k:'wh',cls:'due',line:'In warehouse — waiting for driver'};
 return{k:'none',cls:'bad',line:'Never scanned in'}}
function hm12(h){const [a,b]=String(h).split(':').map(Number);return (a%12||12)+(b?':'+String(b).padStart(2,'0'):'')+(a<12?' AM':' PM')}
// All days with any package data, newest first.
function days(){const s=new Set();S().intake.forEach(r=>r.id&&/^\d{4}-\d{2}-\d{2}$/.test(r.id)&&s.add(r.id));S().scans.forEach(x=>x.date&&s.add(x.date));S().undeliv.forEach(x=>x.date&&s.add(x.date));return [...s].sort().reverse()}
const byNum=(a,b)=>{const x=a.num?+a.num:null,y=b.num?+b.num:null;return x!=null&&y!=null?(x-y)||String(a.t).localeCompare(String(b.t)):x!=null?-1:y!=null?1:String(a.t).localeCompare(String(b.t))};
function find(q){q=String(q||'').trim().toUpperCase().replace(/[^A-Z0-9-]/g,'');if(!q)return[];const out=[],isNum=/^[0-9]{1,6}$/.test(q)&&q.length<=6;
 // "#580" / "580" = handwritten number (today first, then most recent days); 4–6 digits also match the end of a tracking number
 for(const dt of days()){const P=day(dt);Object.values(P).sort(byNum).forEach(p=>{if(isNum?(p.num===q||(q.length>=4&&p.t.endsWith(q))):(q.length>=4&&p.t.includes(q)))out.push(p)});if(out.length>=8)break}
 if(isNum&&!out.length){const c=st.claims.find(x=>x.num===q&&!x.t);if(c)out.push({t:'',dt:c.date||today(),by:[],num:q,claimOnly:c})}
 return out.slice(0,8)}
function timeline(t){const ev=[];S().intake.forEach(r=>{const v=r.pk&&r.pk[t];if(!v)return;ev.push({at:v.at,dt:r.id,x:'Received from the warehouse'+(v.by?' by '+(/bryan/i.test(v.by)?'Bryan':/konnor/i.test(v.by)?'Konnor':v.by):'')});
  if(numOK(v.num))ev.push({at:v.numAt||v.at,dt:r.id,x:'Number #'+v.num+' written on the box'});if(v.d)ev.push({at:v.as||v.at,dt:r.id,x:'Assigned to '+dName(v.d)})});
 S().scans.forEach(s=>(s.items||[]).forEach(i=>{if(i.t===t)ev.push({at:i.at,dt:s.date,x:'Loaded / scanned by '+dName(s.driverId)+(i.m?' (typed in)':'')})}));
 S().undeliv.filter(u=>u.tracking===t).forEach(u=>{ev.push({at:u.at||0,dt:u.date,x:dName(u.driverId)+' marked it not delivered: '+(REASON[u.reason]||'Other')+(u.note?' · “'+u.note+'”':''),bad:1});if(u.status&&u.status!=='open')ev.push({at:u.statusAt||u.at||0,dt:u.date,x:u.status==='returned'?'Returned to warehouse':u.status==='redelivered'?'Delivered later':'Resolved'})});
 if(window.DAHANDOFF)DAHANDOFF.events(t).forEach(e=>ev.push(e));
 if(window.DA_BATON)DA_BATON.events(t).forEach(e=>ev.push(e));
 const c=claimOf(t);if(c)(c.hist||[{s:c.status,at:c.at,by:c.by,n:c.notes}]).forEach(h=>ev.push({at:h.at,dt:new Date(h.at||0).toLocaleDateString('en-CA',{timeZone:'America/Phoenix'}),x:(CLAIM[h.s]||[h.s])[0]+(h.n?' · “'+h.n+'”':''),bad:CLAIM[h.s]&&CLAIM[h.s][2]}));
 if(window.DADLV){const dv=DADLV.of(t);if(dv)ev.push({at:dv.at,dt:dv.date,x:'Driver said delivered'+(dv.via==='voice'?' (hands-free)':dv.via==='keypad'?' (keypad)':'')})}
 return ev.sort((a,b)=>String(a.dt).localeCompare(String(b.dt))||(a.at||0)-(b.at||0))}

// ---------- number ranges
// "#500–540", "500-540", "500 to 540", "#503" → {a,b} (handwritten numbers, same rule as numOK). null if not a number / range.
function parseRange(q){const m=String(q||'').trim().replace(/[\u2012-\u2015\u2212]/g,'-').replace(/\s*(?:-|to|through|thru)\s*/gi,'-').replace(/#/g,'').replace(/\s+/g,'').match(/^([0-9]{1,6})(?:-([0-9]{1,6}))?$/);
 if(!m||!numOK(m[1])||(m[2]!=null&&!numOK(m[2])))return null;const x=+m[1],y=m[2]==null?x:+m[2];return{a:Math.min(x,y),b:Math.max(x,y)}}
function rangesFor(dt){const r={},add=doc=>{if(doc&&doc.r)Object.entries(doc.r).forEach(([d,L])=>{if(!r[d])r[d]=(Array.isArray(L)?L:[L]).filter(x=>x&&x.a!=null&&x.b!=null).map(x=>({a:+x.a,b:+x.b}))})};
 add(st.ranges.find(x=>x.id===dt));const def=st.ranges.find(x=>x.id==='default');if(def)Object.entries(def.r||{}).forEach(([d,L])=>{if(!r[d]){r[d]=(Array.isArray(L)?L:[L]).map(x=>({a:+x.a,b:+x.b,def:1}))}});return r}
function rangeOwner(n,dt){n=+n;const R=rangesFor(dt);for(const [d,L] of Object.entries(R))for(const x of L)if(n>=x.a&&n<=x.b)return{d,x};return null}
async function setRange(dt,drv,a,b,every){const id=every?'default':dt,cur=st.ranges.find(x=>x.id===id)||{r:{}},r={...(cur.r||{})};
 if(a===''||b===''||a==null)delete r[drv];else r[drv]=[{a:+Math.min(a,b),b:+Math.max(a,b)}];
 const ok=await A().save('ranges/'+id,{...(every?{}:{date:dt}),r,at:Date.now(),by:me()});if(ok){const i=st.ranges.findIndex(x=>x.id===id);const v={id,r};if(i>=0)st.ranges[i]=v;else st.ranges.push(v);A().toast('Saved range for '+dFirst(drv))}return ok}

// ---------- number pad (CEO warehouse scanner only)
const padOn=()=>ls.get('pkg:num',true),autoOn=()=>ls.get('pkg:auto',false);
function afterScan(t,ctx){ctx=ctx||{};window.DAVOICE&&DAVOICE.scanned(t,ctx&&ctx.dt);const mode=ctx.mode||(($('#whUI')||{}).dataset||{}).mode||'in';if(!padOn()||!['in','as'].includes(mode))return;
 const dt=ctx.dt||today(),v=intakeOf(dt)[t];if(mode==='as'&&v&&numOK(v.num))return;if(st.pad&&st.pad.t===t)return;
 st.seen[dt+'|'+t]=1;if(st.pad)commitOrDrop();st.pad={t,dt,mode,v:'',sug:'',ocr:'busy'};padPaint();ocr(t)}
function commitOrDrop(){const p=st.pad;if(p&&p.v.length>=3)saveNum(p,p.v,true);st.pad=null;padPaint()}
function dupOf(dt,t,n){const P=intakeOf(dt);for(const [x,v] of Object.entries(P))if(x!==t&&String(v.num||'')===n)return{t:x,d:v.d};return null}
async function saveNum(p,n,force){n=String(n);if(!numOK(n))return;const cur=intakeOf(p.dt)[p.t];if(!cur){toastPad('That package was undone. Number not saved.');st.pad=null;padPaint();return}
 const dup=dupOf(p.dt,p.t,n);if(dup&&!force&&!p.dupOK){p.dup=dup;padPaint();return}
 const v={num:n,numAt:Date.now()},own=rangeOwner(n,p.dt);let note='#'+n+' saved';
 if(own&&p.mode==='in'&&!cur.d&&autoOn()){v.d=own.d;v.as=Date.now();v.aby=me();note+=' → '+dFirst(own.d)}
 try{await merge('intake/'+p.dt,{date:p.dt,pk:{[p.t]:v}});if(st.pad===p){p.saved=n;p.own=own&&!v.d&&!cur.d?own:null;if(!p.own){st.pad=null}}flash(note,'ok');padPaint()}
 catch(e){flash('Number not saved. Check your connection.','bad');padPaint()}}
async function giveTo(p,drv){try{await merge('intake/'+p.dt,{date:p.dt,pk:{[p.t]:{d:drv,as:Date.now(),aby:me()}}});flash('→ '+dFirst(drv),'ok')}catch(e){flash('Not saved','bad')}st.pad=null;padPaint()}
function flash(txt,k){const f=document.createElement('div');f.className='pgflash '+(k||'');f.textContent=txt;document.body.appendChild(f);setTimeout(()=>f.remove(),1600);try{navigator.vibrate&&navigator.vibrate(k==='bad'?[40,60,40]:30)}catch(e){}}
const toastPad=t=>flash(t,'bad');
function padPaint(){let el=$('#pgPad');const p=st.pad;if(!p){if(el)el.remove();return}
 if(!el){el=document.createElement('div');el.id='pgPad';el.className='pgpad';el.setAttribute('role','dialog');el.setAttribute('aria-label','Handwritten number');document.body.appendChild(el)}
 const dig=p.v.padEnd(Math.max(4,p.v.length),'·');
 el.innerHTML=`<div class="pgpadin">
 <div class="pghd"><div><span class="pgk">Handwritten number</span><small>${E(p.t)}</small></div><button type="button" class="pgx" data-pg="skip">Skip</button></div>
 <div class="pgdisp${p.v?'':' empty'}" aria-live="polite">${p.v?E(dig):'Type the number on the box'}</div>
 ${p.ocr==='busy'?`<p class="pgsug note">Reading the box…</p>`:p.sug&&!p.v?`<button type="button" class="pgsugb" data-pg="sug">Looks like <b>${E(p.sug)}</b> — tap to use</button>`:''}
 ${p.dup?`<div class="pgwarn">#${E(p.v)} is already on ${E(p.dup.t)}${p.dup.d?' ('+E(dFirst(p.dup.d))+')':''}. <button type="button" class="btn sm" data-pg="dupok">Save anyway</button> <button type="button" class="btn ghost sm" data-pg="clr">Fix it</button></div>`:''}
 ${p.own?`<div class="pgown">Number #${E(p.saved)} is in ${E(dFirst(p.own.d))}'s batch (${p.own.x.a}–${p.own.x.b}). <button type="button" class="btn sm" data-pg="give">Give to ${E(dFirst(p.own.d))}</button> <button type="button" class="btn ghost sm" data-pg="done">Not now</button></div>`:''}
 <div class="pgkeys">${[1,2,3,4,5,6,7,8,9].map(n=>`<button type="button" data-pgk="${n}">${n}</button>`).join('')}<button type="button" data-pgk="del" aria-label="Delete">⌫</button><button type="button" data-pgk="0">0</button><button type="button" class="ok" data-pgk="ok" aria-label="Save number"${p.v.length>=1?'':' disabled'}>✓</button></div>
 <p class="pgfoot note">4 digits save by themselves. 3 digits: tap ✓. <button type="button" class="pglink" data-pg="off">Stop asking for numbers</button></p></div>`}
document.addEventListener('click',e=>{const k=e.target.closest('#pgPad [data-pgk],#pgPad [data-pg]');if(!k||!st.pad)return;e.preventDefault();padKey(k.dataset.pgk||k.dataset.pg)});
document.addEventListener('keydown',e=>{if(!st.pad||!$('#pgPad'))return;if(/^[0-9]$/.test(e.key)){e.preventDefault();padKey(e.key)}else if(e.key==='Backspace'){e.preventDefault();padKey('del')}else if(e.key==='Enter'){e.preventDefault();padKey('ok')}else if(e.key==='Escape'){e.preventDefault();padKey('skip')}},true);
function padKey(k){const p=st.pad;if(!p)return;
 if(/^[0-9]$/.test(k)){if(p.saved)return;if(p.v.length<6)p.v+=k;p.dup=null;p.dupOK=false;if(p.v.length===4){padPaint();return saveNum(p,p.v)}}
 else if(k==='del'){p.v=p.v.slice(0,-1);p.dup=null}
 else if(k==='ok'){if(p.v.length)return saveNum(p,p.v)}
 else if(k==='sug'){p.v=p.sug;padPaint();return saveNum(p,p.v)}
 else if(k==='dupok'){p.dupOK=true;return saveNum(p,p.v,true)}
 else if(k==='clr'){p.v='';p.dup=null}
 else if(k==='give'){return giveTo(p,p.own.d)}
 else if(k==='done'||k==='skip'){st.pad=null}
 else if(k==='off'){ls.set('pkg:num',false);st.pad=null;A().toast('Number entry is off. Turn it back on in Packages → Batch check.')}
 padPaint()}
// OCR suggestion: grab one frame from the scanner camera and read digits (Tesseract.js, loaded only when needed).
let tessP=null;function tess(){return tessP||(tessP=window.Tesseract?Promise.resolve(window.Tesseract):new Promise((ok,no)=>{const s=document.createElement('script');s.src='https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js';s.onload=()=>ok(window.Tesseract);s.onerror=()=>{tessP=null;no(new Error('tess'))};document.head.appendChild(s)}))}
async function worker(){if(st.ocr)return st.ocr;const T=await tess();st.ocr=(async()=>{const w=await T.createWorker('eng');await w.setParameters({tessedit_char_whitelist:'0123456789',tessedit_pageseg_mode:'11'});return w})();return st.ocr}
function frame(){const v=document.querySelector('#whCam video');if(!v||!v.videoWidth)return null;const W=Math.min(1280,v.videoWidth),H=Math.round(v.videoHeight*W/v.videoWidth),c=document.createElement('canvas');c.width=W;c.height=H;const g=c.getContext('2d');g.filter='grayscale(1) contrast(1.6)';g.drawImage(v,0,0,W,H);return c}
async function ocr(t){const p=st.pad;const done=sug=>{if(st.pad===p){p.ocr='';p.sug=sug||'';padPaint()}};
 try{if(window.DAPKG.ocrHook){return done(await window.DAPKG.ocrHook(t))}const c=frame();if(!c)return done('');
  const w=await Promise.race([worker(),new Promise((_,n)=>setTimeout(()=>n(new Error('slow')),8000))]);const r=await Promise.race([w.recognize(c),new Promise((_,n)=>setTimeout(()=>n(new Error('slow')),6000))]);
  const digitsOfT=String(t).replace(/\D/g,''),words=((r&&r.data&&r.data.words)||[]).map(x=>({s:String(x.text||'').replace(/\D/g,''),c:x.confidence||0,h:x.bbox?x.bbox.y1-x.bbox.y0:0})).filter(x=>x.s.length>=3&&x.s.length<=4&&!digitsOfT.includes(x.s));
  words.sort((a,b)=>(b.h*b.c)-(a.h*a.c));done(words[0]&&words[0].c>=45?words[0].s:'')}catch(e){done('')}}
// Fallback when index.html doesn't call DAPKG.afterScan: notice a package I just received / assigned with one scan.
function autoDetect(){const ui=$('#whUI');if(!ui||window.DAPKG.hooked)return;const mode=ui.dataset.mode;if(!['in','as'].includes(mode))return;const dt=today(),now=Date.now(),em=me(),fresh=[];
 Object.entries(intakeOf(dt)).forEach(([t,v])=>{if(st.seen[dt+'|'+t])return;const at=mode==='in'?(v.by===em&&v.at):(v.aby===em&&v.as);if(at&&now-at<9000)fresh.push([t,at,v.as])});
 if(!fresh.length)return;fresh.forEach(([t])=>st.seen[dt+'|'+t]=1);if(fresh.length>1&&mode==='as'&&new Set(fresh.map(x=>x[2])).size===1)return; // group scan: no pad
 fresh.sort((a,b)=>b[1]-a[1]);afterScan(fresh[0][0],{mode,dt})}

// ---------- claims (cases)
async function setClaim(p,s,notes){const id=p.t||('n_'+p.dt+'_'+p.num),cur=st.claims.find(c=>c.id===id)||{},now=Date.now(),drv=p.d||p.by&&p.by[0]||(p.und&&p.und.driverId)||cur.driverId||'';
 const v={t:p.t||'',num:p.num||'',date:p.dt,status:s,driverId:drv,notes:String(notes||'').slice(0,500),opened:cur.opened||now,at:now,by:me(),hist:[...(cur.hist||[]),{s,at:now,by:me(),n:String(notes||'').slice(0,200)}].slice(-20)};
 const ok=await A().save('claims/'+id,v);if(ok){const i=st.claims.findIndex(c=>c.id===id);if(i>=0)st.claims[i]={id,...v};else st.claims.push({id,...v});A().toast('Marked: '+CLAIM[s][0]);render()}}

// ---------- UI
function ensure(){const sec=(A().section&&A().section('packages'))||document.querySelector('section[data-view="packages"]');if(!sec)return null;
 if(!$('#pgFind')){const steps=sec.querySelector('.pksteps'),mk=(id,cls)=>{const d=document.createElement('div');d.id=id;d.className='card pgcard'+(cls?' '+cls:'');d.style.marginBottom='12px';return d};
  const f=mk('pgFind'),m=mk('pgMorning'),pie=mk('pgPie'),rec=mk('pgRec'),cl=mk('pgClaims');
  if(steps)steps.after(f);else sec.prepend(f);f.after(m);const sc=$('#scanCard');if(sc){sc.before(pie);sc.after(rec)}else{m.after(pie);pie.after(rec)}const ud=$('#undCard');(ud||rec).after(cl)}
 return sec}
const pkDay=()=>{const i=$('#pkDate');return (i&&i.value)||today()};
function render(){if(!S().loaded&&!S().intake)return;const v=A().view;if(v==='packages'&&ensure()){if(!busy('#pgFind'))rFind();rMorning();rPie();if(!busy('#pgRec'))rRec();if(!busy('#pgClaims'))rClaims()}decorate()}
const busy=sel=>{const el=$(sel),a=document.activeElement;return el&&a&&el.contains(a)&&a.matches('input,select,textarea')};
function chip(s){return`<span class="pgst ${s.cls}">${E(s.line)}</span>`}
function rFind(){const el=$('#pgFind');const R=st.q.trim()?find(st.q):[];
 el.innerHTML=`<div class="pgrow"><h3>Find a package</h3><span class="note">tracking or # number</span></div>
 <div class="pgsearch"><input type="search" id="pgQ" placeholder="Type 503 or TBA… — or scan" value="${E(st.q)}" inputmode="search" autocomplete="off" aria-label="Find a package by tracking or handwritten number"><button type="button" class="btn sm" data-pgscanfind aria-label="Scan to find">Scan</button></div>
 ${st.q.trim()?(R.length?R.map(p=>{const s=p.claimOnly?{cls:'bad',line:CLAIM[p.claimOnly.status][0]}:status(p),key=(p.t||'n')+'|'+p.dt,op=st.open===key;
  return`<div class="pgres"><button type="button" class="pgresh" data-pgopen="${E(key)}" aria-expanded="${op}"><span class="pgline"><b>${p.num?'#'+E(p.num):E(p.t.slice(-8))}</b> — ${E(s.line)}</span><span class="note">${E(p.t||'No tracking number')} · ${E(nice(p.dt))}</span></button>
  ${op?`<ul class="pgtl">${p.t?timeline(p.t).map(e=>`<li class="${e.bad?'bad':''}"><span>${E(nice(e.dt))} ${E(tm(e.at))}</span>${E(e.x)}</li>`).join(''):''}</ul>
  <div class="pgcase"${isNPp(p)?' hidden':''}><label class="note" for="pgN_${E(key)}">Notes for this case</label><input id="pgN_${E(key)}" data-pgnote placeholder="e.g. Customer called 2pm, porch camera checked" maxlength="200" value="${E((claimOf(p.t)||{}).notes||'')}">
  <div class="pgbtns">${Object.entries(CLAIM).filter(([k])=>k!=='missing').map(([k,[l,c]])=>`<button type="button" class="chipq pgc ${c}" data-pgclaim="${k}" data-pgkey="${E(key)}">${E(l)}</button>`).join('')}</div></div>`:''}${op&&!p.claimOnly?`<div class="pgbtns" style="margin-top:6px">${p.t&&window.DATRK?`<button type="button" class="btn sm" data-trkopen="${E(p.t)}|${E(p.dt)}">✎ Edit package</button>`:''}${rmBtn(p)}${isNPp(p)?'':npBtn(p.t||p.num,p.dt)}</div>`:''}</div>`}).join(''):(()=>{const q0=st.q.trim().replace(/^#/,'').toUpperCase(),np=window.DAASSIGN&&DAASSIGN.isNP(q0);return`<p class="pgline" style="margin:8px 0 0"><b>${E(q0)}</b> — ${np?'<span class="pgst np">Not picked up by us</span>':'Never scanned in <span class="note">(nothing in the last 45 days)</span>'}</p>${np?'':`<div class="pgbtns" style="margin-top:6px">${npBtn(q0,today())}</div>`}`})()):''}`;
 const q=$('#pgQ');q.oninput=()=>{st.q=q.value;const c=q.selectionStart;rFind();const n=$('#pgQ');n.focus();try{n.setSelectionRange(c,c)}catch(x){}}
 try{window.DAPKBULK&&DAPKBULK.deco()}catch(x){}}
document.addEventListener('click',e=>{const b=e.target.closest('[data-pgopen],[data-pgclaim],[data-pgscanfind],[data-pgper],[data-pgrec],[data-pggap],[data-pgrng],[data-pgrsave],[data-pgtog],[data-pgcf]');if(!b)return;e.preventDefault();
 if(b.dataset.pgopen){st.open=st.open===b.dataset.pgopen?'':b.dataset.pgopen;rFind();return}
 if(b.dataset.pgclaim){const [t,dt]=b.dataset.pgkey.split('|'),p=(t==='n'?null:day(dt)[t])||{t:'',dt,by:[],num:st.q.replace(/\D/g,'')},n=(b.closest('.pgcase')||document).querySelector('[data-pgnote]');setClaim(p,b.dataset.pgclaim,n?n.value:'');return}
 if(b.dataset.pgscanfind!=null){scanFind();return}
 if(b.dataset.pgper){st.period=b.dataset.pgper;rPie();return}
 if(b.dataset.pgrec!=null){st.recOpen=st.recOpen===b.dataset.pgrec?'':b.dataset.pgrec;rRec();return}
 if(b.dataset.pggap){gapAct(b.dataset.pggap,b.dataset.pga);return}
 if(b.dataset.pgrng){st.rngEdit=st.rngEdit===b.dataset.pgrng?'':b.dataset.pgrng;rRec();return}
 if(b.dataset.pgrsave){const box=b.closest('.pgrng'),a=box.querySelector('[data-a]').value.trim(),z=box.querySelector('[data-b]').value.trim(),ev=box.querySelector('[data-every]').checked;
  if((a||z)&&(!numOK(a)||!numOK(z))){flash('Numbers only, like 450 and 499','bad');return}setRange(pkDay(),b.dataset.pgrsave,a,z,ev).then(()=>{st.rngEdit='';rRec()});return}
 if(b.dataset.pgtog){const k=b.dataset.pgtog;ls.set(k,!ls.get(k,k==='pkg:num'));rRec();return}
 if(b.dataset.pgcf){st.claimF=b.dataset.pgcf;rClaims();return}});
// Scan to find: reuse the shared scanner engine in a small sheet.
async function scanFind(){if(!window.DAScan){flash('Scanner not loaded','bad');return}const d=document.createElement('div');d.className='pgpad';d.id='pgScanF';d.innerHTML=`<div class="pgpadin"><div class="pghd"><div><span class="pgk">Scan to find</span><small>Point at the barcode or QR</small></div><button type="button" class="pgx" id="pgSFx">Close</button></div><div id="pgSFcam" class="pgcam"></div></div>`;document.body.appendChild(d);let c=null;const close=async()=>{try{c&&await c.stop()}catch(x){}d.remove()};$('#pgSFx').onclick=close;
 try{c=await window.DAScan.start($('#pgSFcam'),{onCode:async t=>{st.q=t;await close();rFind();const r=find(t)[0];if(r){st.open=r.t+'|'+r.dt;rFind()}}})}catch(x){flash('Camera didn\'t start','bad');close()}}

// Morning count
function morning(dt){const P=Object.values(day(dt)),rec=P.filter(p=>p.in&&!p.in.np),asg=rec.filter(p=>p.d),loaded=asg.filter(p=>p.by.includes(p.d)),drv=[...new Set(asg.map(p=>p.d))];
 const out=drv.filter(d=>{const L=liveOf(d,dt);return (L&&L.status!=='loaded')||S().scans.some(s=>s.date===dt&&s.driverId===d)}),notLoaded=asg.filter(p=>!p.by.includes(p.d)&&!OWN[p.d]&&!p.und&&!p.in.dl),un=rec.filter(p=>!p.d&&!p.by.length&&!p.und&&!p.in.dl);
 const pus=drv.map(d=>pickupOf(d,dt)).filter(Boolean).sort();return{rec:rec.length,asg:asg.length,loaded:loaded.length,drv:drv.length,out:out.length,notLoaded,un,first:pus[0]||''}}
function rMorning(){const el=$('#pgMorning'),dt=pkDay(),M=morning(dt);if(!M.rec){el.hidden=true;return}el.hidden=false;const late=dt===today()&&(nowHM()>='10:00'||(M.first&&nowHM()>=M.first));
 const L=[...M.un.slice().sort(byNum).map(p=>({p,w:'Not given to a driver'})),...M.notLoaded.slice().sort(byNum).map(p=>({p,w:'@'+dFirst(p.d)+' hasn\'t scanned it'}))];
 el.innerHTML=`<div class="pgrow"><h3>Morning count</h3><span class="note">${E(nice(dt))}${M.first?' · first pickup '+E(hm12(M.first)):''}</span></div>
 <div class="pgflow"><div><b>${M.rec}</b><span>received</span></div><i>→</i><div><b>${M.asg}</b><span>assigned</span></div><i>→</i><div><b>${M.loaded}</b><span>loaded</span></div><i>→</i><div><b>${M.out}/${M.drv}</b><span>drivers out</span></div></div>
 ${L.length?`<p class="${late?'pgbad':'note'}" style="margin:8px 0 4px">${L.length} package${L.length>1?'s':''} came in but ${L.length>1?"haven't":"hasn't"} gone out${late?' — check before drivers leave':''}.</p><div class="pgchips">${L.slice(0,30).map(x=>`<${window.DATRK?'button type="button" data-trkopen="'+E(x.p.t)+'|'+E(dt)+'"':'span'} class="pgchip pgcol" title="${E(x.w)}"><b class="pkn${x.p.num?'':' none'}">${x.p.num?'#'+E(x.p.num):'—'}</b><span class="pkt">${E(x.p.t.slice(-6))} <small>${E(x.w)}</small></span></${window.DATRK?'button':'span'}>`).join('')}</div>`:`<p class="pgok" style="margin:8px 0 0">✓ Everything received is with a driver.</p>`}`}

// Pie chart
function period(){const t=today();if(st.period==='week'){const d=new Date(t+'T12:00:00Z'),wd=(d.getUTCDay()+6)%7;return[addDays(t,-wd),t,'This week']}if(st.period==='month')return[t.slice(0,8)+'01',t,'This month'];return[t,t,'Today']}
function pieData(){const [a,b]=period(),cats={delivered:{},out:{},und:0,wh:0},seen=new Set();let total=0;
 days().filter(d=>d>=a&&d<=b).forEach(dt=>Object.values(day(dt)).forEach(p=>{const k=dt+'|'+p.t;if(seen.has(k)||isNPp(p))return;seen.add(k);total++;const s=status(p),drv=p.d||p.by[0]||'';
  if(['und','returned','not_received','stolen','missing','wrong'].includes(s.k)&&s.k!=='wrong')cats.und++;else if(s.k==='delivered'||s.k==='found')cats.delivered[drv]=(cats.delivered[drv]||0)+1;else if(s.k==='out'||s.k==='wrong')cats.out[drv]=(cats.out[drv]||0)+1;else cats.wh++}));
 // Driver logs for the same days (only days with scanning) — if they say more were delivered than we tracked, show the gap.
 const tracked=new Set(days().filter(d=>d>=a&&d<=b));const logged=S().deliveries.filter(x=>tracked.has(x.date)).reduce((s,x)=>s+(+x.packages||0),0),sum=o=>Object.values(o).reduce((s,x)=>s+x,0);
 const handled=sum(cats.delivered)+sum(cats.out)+cats.und,un=Math.max(0,logged-handled);return{a,b,total,cats,un,logged,sum}}
function arc(cx,cy,r0,r1,s,e){if(e-s>=Math.PI*2-1e-6)e=s+Math.PI*2-1e-4;const p=(r,a)=>[cx+r*Math.sin(a),cy-r*Math.cos(a)],L=e-s>Math.PI?1:0,[x1,y1]=p(r1,s),[x2,y2]=p(r1,e),[x3,y3]=p(r0,e),[x4,y4]=p(r0,s);
 return`M${x1.toFixed(2)} ${y1.toFixed(2)}A${r1} ${r1} 0 ${L} 1 ${x2.toFixed(2)} ${y2.toFixed(2)}L${x3.toFixed(2)} ${y3.toFixed(2)}A${r0} ${r0} 0 ${L} 0 ${x4.toFixed(2)} ${y4.toFixed(2)}Z`}
function rPie(){const el=$('#pgPie'),D=pieData(),{cats,sum}=D,dl=sum(cats.delivered),ou=sum(cats.out),T=D.total+D.un;
 const drvs=[...new Set([...Object.keys(cats.out),...Object.keys(cats.delivered)])].sort((x,y)=>((cats.out[y]||0)+(cats.delivered[y]||0))-((cats.out[x]||0)+(cats.delivered[x]||0))),col={};drvs.forEach((d,i)=>col[d]=COLORS[1+i%(COLORS.length-1)]);
 const outer=[['Delivered (at the house)',dl,'#d4af37','delivered'],['Out for delivery',ou,'#5b8def','out'],['Not delivered / returned',cats.und,'#ff8a80','und'],['In warehouse',cats.wh,'#8a8478','wh'],['Unaccounted',D.un,'#ff3b30','un']].filter(x=>x[1]>0);
 let svg='',ang=0;const cx=110,cy=110;
 if(T){outer.forEach(([l,n,c,k])=>{const e=ang+n/T*Math.PI*2;svg+=`<path d="${arc(cx,cy,74,104,ang,e)}" fill="${c}" data-slice="${k}"><title>${E(l)}: ${n}</title></path>`;
  if(k==='out'){let a2=ang;const src=cats.out;drvs.forEach(d=>{const m=src[d]||0;if(!m)return;const e2=a2+m/T*Math.PI*2;svg+=`<path d="${arc(cx,cy,44,72,a2,e2)}" fill="${col[d]}" opacity="${k==='out'?1:.55}" data-drv="${E(d||'none')}"><title>${E(d?dName(d):'No driver')}: ${m} ${k==='out'?'out for delivery':'delivered'}</title></path>`;a2=e2})}ang=e})}
 else svg=`<circle cx="${cx}" cy="${cy}" r="89" fill="none" stroke="rgba(255,255,255,.08)" stroke-width="30"/>`;
 const check=outer.map(x=>x[1]).reduce((s,x)=>s+x,0);
 el.innerHTML=`<div class="pgrow"><h3>Where every package is</h3><p class="note" style="margin:0">Whole circle = all ${T} packages ${E(period()[2].toLowerCase())}</p><div class="seg sm">${[['day','Day'],['week','Week'],['month','Month']].map(([k,l])=>`<button type="button" data-pgper="${k}" aria-pressed="${st.period===k}">${l}</button>`).join('')}</div></div>
 <div class="pgpie"><svg viewBox="0 0 220 220" role="img" aria-label="${E(period()[2])}: ${T} packages. ${E(outer.map(x=>x[0]+' '+x[1]).join(', '))}">${svg}<text x="110" y="100" text-anchor="middle" class="pgps">Delivered</text><text x="110" y="122" text-anchor="middle" class="pgpt" data-pgcenter>${dl} of ${T}</text><text x="110" y="140" text-anchor="middle" class="pgps">${T?Math.round(dl/T*100):0}% · ${E(period()[2].toLowerCase())}</text></svg>
 <div class="pgleg">${outer.map(([l,n,c,k])=>`<div class="pgli"><i style="background:${c}"></i><span>${E(l)}</span><b>${n}</b><small>${T?Math.round(n/T*100):0}%</small></div>${k==='out'?drvs.filter(d=>(k==='out'?cats.out:cats.delivered)[d]).map(d=>{const m=(k==='out'?cats.out:cats.delivered)[d];return`<div class="pgli sub"><i style="background:${col[d]};opacity:${k==='out'?1:.55}"></i><span>${E(d?dFirst(d):'No driver')}</span><b>${m}</b><small>${Math.round(m/T*100)}%</small></div>`}).join(''):''}`).join('')||'<p class="note">No packages yet.</p>'}</div></div>
 <p class="pgcheck ${check===T?'ok':'bad'}" data-pgcheck="${check===T?1:0}">${check===T?'✓':'⚠'} Total ${T} = ${outer.map(x=>x[1]+' '+x[0].toLowerCase()).join(' + ')||'0'}${D.un?` <br><small>Drivers logged ${D.logged} but only ${D.logged-D.un} were tracked by scans — ${D.un} unaccounted.</small>`:''}</p>`}

// Batch check (gaps in each driver's number sequence)
function batches(dt){const P=Object.values(day(dt)),R=rangesFor(dt),by={};P.forEach(p=>{if(p.d&&!isNPp(p))(by[p.d]=by[p.d]||[]).push(p)});
 const npn=new Set([...Object.keys(window.DAASSIGN&&DAASSIGN.npNums?DAASSIGN.npNums(dt):{}),...P.filter(p=>isNPp(p)&&p.num).map(p=>p.num)]);
 const ids=[...new Set([...Object.keys(by),...Object.keys(R)])];
 return ids.map(d=>{const mine=by[d]||[],nums=mine.map(p=>+p.num).filter(n=>n>0).sort((a,b)=>a-b),L=(R[d]&&R[d].length)?R[d]:(nums.length>=2?[{a:nums[0],b:nums[nums.length-1],auto:1}]:[]),have=new Set(nums);
  const gaps=[];L.forEach(x=>{if(x.b-x.a>2000)return;for(let n=x.a;n<=x.b;n++)if(!have.has(n)&&!npn.has(String(n)))gaps.push(n)});
  const outside=L.length?nums.filter(n=>!L.some(x=>n>=x.a&&n<=x.b)):[];
  return{d,mine,nums,L,gaps,outside,noNum:mine.filter(p=>!p.num).length}}).sort((x,y)=>y.gaps.length-x.gaps.length||y.mine.length-x.mine.length)}
function gapWhere(n,dt,owner){n=String(n);const p=Object.values(day(dt)).find(x=>x.num===n);const c=st.claims.find(x=>x.num===n&&x.date===dt&&!x.t);
 if(c)return{p:null,line:CLAIM[c.status][0],cls:'bad'};if(!p)return{p:null,line:'Never scanned in — still hoping it\'s with us',cls:'bad'};
 if(p.d&&p.d!==owner)return{p,line:'With @'+dFirst(p.d)+' (other batch)',cls:'due'};const s=status(p);return{p,line:s.line,cls:s.cls}}
async function gapAct(key,act){const [dt,n,owner]=key.split('|');const g=gapWhere(n,dt,owner);
 if(act==='found'){if(window.DA_WH){window.DA_WH.open('in')}return}
 if(act==='give'&&g.p){try{await merge('intake/'+dt,{date:dt,pk:{[g.p.t]:{d:owner,as:Date.now(),aby:me()}}});A().toast('#'+n+' given to '+dFirst(owner))}catch(e){A().toast('Not saved')}return}
 if(act==='missing'){await setClaim(g.p||{t:'',dt,by:[],num:n,d:owner},'missing','#'+n+' missing from '+dFirst(owner)+'\'s batch');return}}
function rRec(){const el=$('#pgRec'),dt=pkDay(),B=batches(dt),gaps=B.reduce((s,b)=>s+b.gaps.length,0),drvs=(S().drivers||[]).filter(d=>A().working?A().working(d):true);
 el.innerHTML=`<div class="pgrow"><h3>Batch check</h3><span class="note">${E(nice(dt))}</span></div>
 <p class="note" style="margin:2px 0 8px">Each driver's handwritten numbers in order. A missing number shows where that package is now.</p>
 ${B.length?B.map(b=>{const op=st.recOpen===b.d,rg=b.L.map(x=>x.a+'–'+x.b).join(', ');return`<div class="scdrv"><button type="button" class="scdh" data-pgrec="${E(b.d)}" aria-expanded="${op}"><span><strong>${E(dName(b.d))}</strong><span class="note">${rg?'#'+E(rg)+(b.L[0].auto?' (from numbers)':b.L[0].def?' (every day)':''):'No range set'} · ${b.mine.length} package${b.mine.length===1?'':'s'}${b.noNum?' · '+b.noNum+' without a number':''}${b.outside.length?' · '+b.outside.length+' outside range':''}</span></span><b class="${b.gaps.length?'pgbadn':'pgokn'}">${b.gaps.length?b.gaps.length+' missing':'✓'}</b></button>
  ${op?`<div class="pggaps">${b.gaps.slice(0,60).map(n=>{const w=gapWhere(n,dt,b.d),k=dt+'|'+n+'|'+b.d;return`<div class="pggap"><span class="pgline"><b>#${n}</b> — <span class="pgst ${w.cls}">${E(w.line)}</span></span><span class="pgbtns">${w.p&&w.p.d!==b.d?`<button type="button" class="chipq" data-pggap="${E(k)}" data-pga="give">Give to ${E(dFirst(b.d))}</button>`:''}${!w.p?`<button type="button" class="chipq" data-pggap="${E(k)}" data-pga="found">Found — scan it</button>`:''}${npBtn(String(n),dt)}<button type="button" class="chipq bad" data-pggap="${E(k)}" data-pga="missing">Mark missing</button></span></div>`}).join('')||'<p class="pgok" style="margin:4px 0">✓ No gaps in this batch.</p>'}
  ${b.outside.length?`<p class="note">Outside the range: ${b.outside.map(n=>'#'+n).join(', ')}</p>`:''}
  ${rngBox(b.d,b.L)}</div>`:''}</div>`}).join(''):'<p class="muted" style="margin:0 0 6px">No numbered packages assigned yet.</p>'}
 <div class="pgset"><button type="button" class="chipq ghost" data-pgrng="_new">+ Set a driver's number range</button>${st.rngEdit==='_new'?`<div class="pgrng"><select data-drv aria-label="Driver"><option value="${myOwn()}">${E(dFirst(myOwn()))} (me)</option>${drvs.map(d=>`<option value="${E(d.id)}">${E(d.name)}</option>`).join('')}</select>${rngInputs()}<button type="button" class="btn sm" data-pgrsave="_new">Save</button></div>`:''}</div>
 <div class="pgtogs"><button type="button" class="pgtog" data-pgtog="pkg:num" aria-pressed="${padOn()}">Ask for the number after each scan</button><button type="button" class="pgtog" data-pgtog="pkg:auto" aria-pressed="${autoOn()}">Auto-assign by number range</button></div>
 <p class="note" style="margin:6px 0 0">${gaps?gaps+' number'+(gaps>1?'s':'')+' missing today.':'All batches complete.'}</p>`;
 const nb=el.querySelector('[data-pgrsave="_new"]');if(nb){nb.dataset.pgrsave='';nb.onclick=e=>{e.stopPropagation();const box=nb.closest('.pgrng'),d=box.querySelector('[data-drv]').value,a=box.querySelector('[data-a]').value.trim(),z=box.querySelector('[data-b]').value.trim();if(!numOK(a)||!numOK(z)){flash('Numbers only, like 450 and 499','bad');return}setRange(dt,d,a,z,box.querySelector('[data-every]').checked).then(()=>{st.rngEdit='';rRec()})}}}
const rngInputs=(a,b)=>`<input data-a inputmode="numeric" placeholder="From" aria-label="From number" value="${a==null?'':a}"><span>–</span><input data-b inputmode="numeric" placeholder="To" aria-label="To number" value="${b==null?'':b}"><label class="note"><input type="checkbox" data-every> every day</label>`;
function rngBox(d,L){const x=L[0]&&!L[0].auto?L[0]:null;return st.rngEdit===d?`<div class="pgrng">${rngInputs(x&&x.a,x&&x.b)}<button type="button" class="btn sm" data-pgrsave="${E(d)}">Save</button></div>`:`<button type="button" class="chipq ghost" data-pgrng="${E(d)}">${x?'Change range':'Set range'}</button>`}

// Claims list
function rClaims(){const el=$('#pgClaims'),f=st.claimF||'open',all=st.claims.slice().sort((a,b)=>(b.at||0)-(a.at||0)),open=all.filter(c=>CLAIM[c.status]&&CLAIM[c.status][2]);
 if(!all.length){el.hidden=true;return}el.hidden=false;const L=f==='open'?open:f==='all'?all:all.filter(c=>c.status===f),byD={};open.forEach(c=>{if(c.driverId)byD[c.driverId]=(byD[c.driverId]||0)+1});
 el.innerHTML=`<div class="pgrow"><h3>Package cases</h3><span class="note">${open.length} open</span></div>
 <div class="pgchips">${[['open','Open'],['not_received','Not received'],['stolen','Stolen'],['missing','Missing'],['found','Found'],['returned','Returned'],['all','All']].map(([k,l])=>`<button type="button" class="chipq${f===k?'':' ghost'}" data-pgcf="${k}" aria-pressed="${f===k}">${l}</button>`).join('')}</div>
 ${Object.keys(byD).length?`<p class="note" style="margin:6px 0">Open cases by driver: ${Object.entries(byD).sort((a,b)=>b[1]-a[1]).map(([d,n])=>E(dFirst(d))+' '+n).join(' · ')}</p>`:''}
 ${L.slice(0,40).map(c=>{const age=Math.floor((Date.now()-(c.opened||c.at||0))/864e5);return`<div class="pgres"><span class="pgline">${c.num?'<b>#'+E(c.num)+'</b> · ':''}${E(c.t||'no tracking')} — <span class="pgst ${CLAIM[c.status]?CLAIM[c.status][1]:''}">${E(CLAIM[c.status]?CLAIM[c.status][0]:c.status)}</span></span><span class="note">${c.driverId?'@'+E(dFirst(c.driverId))+' · ':''}${E(nice(c.date||''))}${CLAIM[c.status]&&CLAIM[c.status][2]&&age>=2?` · <b style="color:var(--bad)">open ${age} days</b>`:''}${c.notes?' · “'+E(c.notes)+'”':''}</span></div>`}).join('')||'<p class="muted">None.</p>'}`}

// #number next to tracking numbers elsewhere on the Packages page and in the scanner list
const numIdx=()=>{const m={};S().intake.slice().sort((a,b)=>String(a.id).localeCompare(String(b.id))).forEach(r=>Object.entries(r.pk||{}).forEach(([t,v])=>{if(v&&numOK(v.num))m[t]=String(v.num)}));S().undeliv.forEach(u=>{if(!m[u.tracking]&&numOK(u.num))m[u.tracking]=String(u.num)});return m};
function decorate(){const M=numIdx();if(!Object.keys(M).length)return;document.querySelectorAll('#undCard .undtrk,#scanCard .undtrk,#scanCard .pk,#whL .scrow>span').forEach(el=>{const t=(el.firstChild&&el.firstChild.nodeType===3?el.firstChild.nodeValue:el.textContent).trim().split(/\s/)[0],n=M[t];
 const has=el.parentNode.querySelector(':scope > .pgnum[data-for="'+CSS.escape(t)+'"]')||(el.nextElementSibling&&el.nextElementSibling.classList.contains('pgnum')&&el.nextElementSibling);if(!n||has)return;const s=document.createElement('span');s.className='pgnum';s.dataset.for=t;s.textContent='#'+n;el.after(s)})}
let mo=null;function observe(){if(mo)return;mo=new MutationObserver(()=>{clearTimeout(observe.t);observe.t=setTimeout(()=>{decorate();autoDetect()},60)});mo.observe(document.body,{childList:true,subtree:true})}

// Alerts on the home screen
function alerts(){const out=[];try{const t=today(),old=st.claims.filter(c=>CLAIM[c.status]&&CLAIM[c.status][2]&&Date.now()-(c.opened||c.at||0)>=2*864e5);
 if(old.length)out.push({cat:'Packages',hot:true,html:`<strong>${old.length} package case${old.length>1?'s':''}</strong> open 2+ days (${old.slice(0,3).map(c=>E(c.num?'#'+c.num:c.t.slice(-6))).join(', ')}). <a href="#packages">Open Packages</a>`});
 const M=morning(t);if(M.rec){const n=M.un.length+M.notLoaded.length,late=nowHM()>='10:00'||(M.first&&nowHM()>=M.first);if(n&&late)out.push({cat:'Packages',hot:true,html:`<strong>${n} package${n>1?'s':''}</strong> came in today but ${n>1?"haven't":"hasn't"} gone out with a driver. <a href="#packages">Check the morning count</a>`})}
 const g=batches(t).filter(b=>b.gaps.length);if(g.length)out.push({cat:'Packages',html:`Missing numbers in today's batches: ${g.slice(0,3).map(b=>E(dFirst(b.d))+' '+b.gaps.slice(0,3).map(n=>'#'+n).join(', ')+(b.gaps.length>3?'…':'')).join(' · ')}. <a href="#packages">Batch check</a>`})}catch(e){}return out}

function start(){if(st.started||!window.DA||!A().watch)return;st.started=true;const W=(c,k)=>{try{A().watch(c,L=>{st[k]=L;st.ver++;if(A().view==='packages')render();try{A().alertsRefresh()}catch(e){}})}catch(e){}};W('claims','claims');W('ranges','ranges');W('live','live');observe()}
(window.DA_RENDER=window.DA_RENDER||[]).push(v=>{start();render()});
(window.DA_ALERTS=window.DA_ALERTS||[]).push(alerts);
window.DAPKG={start,day,statusOf:status,timeline,days,afterScan:(t,ctx)=>{window.DAPKG.hooked=true;afterScan(t,ctx)},find,status:t=>{for(const dt of days()){const p=day(dt)[t];if(p)return status(p).line}return'Never scanned in'},lookup:q=>{if(window.DAASSIGN&&DAASSIGN.isNP(q))return [String(q).replace(/^#/,'').trim()+' — Not picked up by us'];return find(q).map(p=>(p.num?p.num+' — ':'')+status(p).line)},batches,pieData,morning,rangeOwner,parseRange,ocrHook:null,get pad(){return st.pad},render,setClaim};

const css=document.createElement('style');css.textContent=`
.pgcard h3{margin:0}.pgrow{display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin:0 0 6px}
.pgsearch{display:flex;gap:8px;margin:6px 0 4px}.pgsearch input{flex:1;min-width:0;font-size:17px}
.pgres{border-top:1px solid var(--line,rgba(255,255,255,.08));padding:8px 0}.pgresh{display:flex;flex-direction:column;align-items:flex-start;gap:2px;width:100%;text-align:left;background:none;border:0;color:inherit;padding:0;cursor:pointer;font:inherit}
.pgline{font-size:15px;line-height:1.35;overflow-wrap:anywhere}.pgline b{color:var(--gold,#d4af37);font-size:17px}
.pgst{font-weight:600}.pgst.ok{color:#8fe3a8}.pgst.bad{color:var(--bad,#ff8a80)}.pgst.due{color:#f3d77a}.pgst.np{color:#a9a49a;background:rgba(255,255,255,.07);border-radius:999px;padding:1px 8px;font-weight:600}
.pgtl{list-style:none;margin:8px 0;padding:0 0 0 12px;border-left:2px solid rgba(212,175,55,.35)}.pgtl li{font-size:13px;margin:0 0 6px;overflow-wrap:anywhere}.pgtl li span{display:block;color:var(--soft,#a8a29a);font-size:12px}.pgtl li.bad{color:var(--bad,#ff8a80)}
.pgcase input{width:100%;margin:4px 0 8px}.pgbtns{display:flex;flex-wrap:wrap;gap:6px}.chipq.pgc.bad,.chipq.bad{border-color:rgba(255,138,128,.5);color:#ffb4ab}.chipq.pgc.ok{border-color:rgba(143,227,168,.5);color:#8fe3a8}
.pgflow{display:flex;align-items:center;gap:6px;flex-wrap:wrap}.pgflow div{display:flex;flex-direction:column;align-items:center;padding:8px 10px;border-radius:12px;border:1px solid rgba(212,175,55,.25);background:rgba(212,175,55,.05);min-width:64px}.pgflow b{color:var(--gold,#d4af37);font-size:20px}.pgflow span{font-size:12px;opacity:.85}.pgflow i{opacity:.5;font-style:normal}
.pgchips{display:flex;flex-wrap:wrap;gap:6px}.pgchips:has(.pgcol){flex-direction:column;flex-wrap:nowrap}.pgcol{display:grid;grid-template-columns:84px minmax(0,1fr);align-items:center;gap:10px}.pgchip{font-size:13px;padding:4px 8px;border-radius:10px;border:1px solid rgba(255,138,128,.35)}.pgchip small{opacity:.75;margin-left:4px}
.pgbad{color:var(--bad,#ff8a80);font-weight:600}.pgok{color:#8fe3a8}.pgbadn{color:var(--bad,#ff8a80)}.pgokn{color:#8fe3a8}
.pgpie{display:grid;grid-template-columns:minmax(0,190px) minmax(0,1fr);gap:12px;align-items:center}.pgpie svg{width:100%;height:auto;display:block}.pgpie path{stroke:#0b0b0b;stroke-width:1.5}.pgpt{fill:var(--ink,#f5f1e6);font:700 19px 'Space Grotesk',Inter,sans-serif}.pgps{fill:var(--soft,#a8a29a);font:500 12px Inter,sans-serif}
@media(max-width:420px){.pgpie{grid-template-columns:1fr}.pgpie svg{max-width:220px;margin:0 auto}}
.pgleg{display:flex;flex-direction:column;gap:4px;min-width:0}.pgli{display:grid;grid-template-columns:12px minmax(0,1fr) auto 38px;gap:8px;align-items:center;font-size:14px}.pgli i{width:12px;height:12px;border-radius:3px}.pgli small{opacity:.7;text-align:right}.pgli.sub{padding-left:14px;font-size:13px;opacity:.95}.pgli span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.pgcheck{margin:10px 0 0;font-size:13px;padding:6px 10px;border-radius:10px}.pgcheck.ok{background:rgba(143,227,168,.08);color:#8fe3a8}.pgcheck.bad{background:rgba(255,59,48,.12);color:#ff8a80}
.pggaps{padding:6px 0 10px}.pggap{display:flex;justify-content:space-between;gap:8px;align-items:center;flex-wrap:wrap;padding:6px 0;border-top:1px dashed rgba(255,255,255,.08)}
.pgrng{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin:8px 0}.pgrng input[data-a],.pgrng input[data-b]{width:78px}.pgrng select{max-width:170px}.pgset{margin:10px 0 4px}
.pgtogs{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px}.pgtog{font:inherit;font-size:13px;padding:6px 10px;border-radius:999px;border:1px solid rgba(255,255,255,.15);background:none;color:inherit;cursor:pointer}.pgtog[aria-pressed="true"]{border-color:var(--gold,#d4af37);color:var(--gold,#d4af37)}.pgtog[aria-pressed="true"]::before{content:"✓ "}
.pgnum{display:inline-block;margin-left:6px;padding:1px 7px;border-radius:8px;background:rgba(212,175,55,.16);color:#f3d77a;font:700 12px/1.5 'Space Grotesk',Inter,sans-serif;vertical-align:middle}
.pgpad{position:fixed;inset:0;z-index:2147483000;background:rgba(0,0,0,.55);display:flex;align-items:flex-end;justify-content:center}
.pgpadin{width:min(460px,100%);background:linear-gradient(165deg,#1d170b,#0b0a07 60%);border:1px solid rgba(212,175,55,.45);border-radius:22px 22px 0 0;padding:14px 16px calc(14px + env(safe-area-inset-bottom));box-shadow:0 -10px 40px rgba(0,0,0,.6);animation:pgup .18s cubic-bezier(.2,.8,.2,1)}
@keyframes pgup{from{transform:translateY(30px);opacity:0}}@media(prefers-reduced-motion:reduce){.pgpadin{animation:none}}
.pghd{display:flex;justify-content:space-between;align-items:flex-start;gap:8px}.pgk{display:block;font:800 11px/1.2 Inter,sans-serif;letter-spacing:.16em;text-transform:uppercase;color:#f3d77a}.pghd small{font-size:13px;opacity:.8;overflow-wrap:anywhere}
.pgx{background:none;border:1px solid rgba(255,255,255,.2);color:inherit;border-radius:999px;padding:6px 14px;font:inherit;cursor:pointer}
.pgdisp{margin:12px 0 8px;text-align:center;font:700 46px/1.1 'Space Grotesk',Inter,sans-serif;letter-spacing:.18em;color:#f5f1e6}.pgdisp.empty{font-size:16px;letter-spacing:0;color:#a8a29a;padding:14px 0}
.pgsug{text-align:center;margin:0 0 8px}.pgsugb{display:block;width:100%;margin:0 0 8px;padding:10px;border-radius:12px;border:1px dashed #d4af37;background:rgba(212,175,55,.08);color:inherit;font:inherit;cursor:pointer}.pgsugb b{color:#f3d77a;font-size:18px}
.pgwarn,.pgown{margin:0 0 8px;padding:8px 10px;border-radius:12px;font-size:14px}.pgwarn{background:rgba(255,138,128,.1);border:1px solid rgba(255,138,128,.4)}.pgown{background:rgba(212,175,55,.1);border:1px solid rgba(212,175,55,.4)}
.pgkeys{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}.pgkeys button{height:58px;border-radius:14px;border:1px solid rgba(212,175,55,.25);background:rgba(255,255,255,.04);color:#f5f1e6;font:600 24px 'Space Grotesk',Inter,sans-serif;cursor:pointer;touch-action:manipulation}.pgkeys button:active{transform:scale(.96);background:rgba(212,175,55,.15)}.pgkeys .ok{background:linear-gradient(180deg,#f3d77a,#d4af37);color:#111;border:0}.pgkeys .ok[disabled]{opacity:.35}
.pgfoot{text-align:center;margin:10px 0 0}.pglink{background:none;border:0;color:#f3d77a;text-decoration:underline;font:inherit;cursor:pointer;padding:0}
.pgcam{min-height:240px;margin-top:10px;border-radius:14px;overflow:hidden;background:#000}
.pgflash{position:fixed;left:50%;top:calc(14px + env(safe-area-inset-top));transform:translateX(-50%);z-index:2147483001;padding:8px 14px;border-radius:999px;background:#111;border:1px solid #d4af37;color:#f5f1e6;font-weight:600;font-size:14px;pointer-events:none}.pgflash.ok{border-color:#34d27b}.pgflash.bad{border-color:#ff8a80}`;
document.head.appendChild(css);
if(window.DA&&A().S&&A().S.loaded)setTimeout(()=>{start();render()},0);
})();

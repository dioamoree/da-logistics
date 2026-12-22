// Package tracker editing for the team (Konnor / Bryan). Tap any package on the Packages page (tracker rows,
// lookup card, morning count) → edit sheet: driver, handwritten #, date received, status, grabbed, note.
// Data: intake/<date>.pk[tracking] (merge only — never set, or the whole day is wiped), undeliv/<id>, scans/<portal>_<date>.
// Every save keeps a snapshot of everything it touched; the 10s Undo puts all of it back.
// Also: "⛶ Full screen" on each open tracker list (picklist.js, shared grabbed checks pk.g).
(function(){'use strict';
const FS='https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
const OWN={'own:konnor':'Konnor Cleveland','own:bryan':'Bryan Corredor'};
const REASON={address:'Address wrong',access:'Gate / access',closed:'Business closed',signature:'Needs signature',nosafe:'No safe place',refused:'Refused',damaged:'Damaged',unsafe:'Dog / unsafe',other:'Other'};
const STAT=[['wh','In warehouse'],['with','With driver'],['del','Delivered'],['und','Not delivered'],['np','Not picked up by us'],['ret','Returned']];
const A=()=>window.DA,S=()=>window.DA.S,E=s=>window.DA.esc(String(s==null?'':s)),$=s=>document.querySelector(s);
const today=()=>A().today(),nice=d=>A().nice(d);
const me=()=>{const u=A().user;return (u&&u.email)||''},myOwn=()=>/bryan/i.test(me())?'own:bryan':'own:konnor';
const numOK=n=>/^[0-9]{1,6}$/.test(String(n==null?'':n));
const dateOK=d=>/^\d{4}-\d{2}-\d{2}$/.test(String(d||''));
function dName(id){if(!id)return'Unassigned';if(OWN[id])return OWN[id];const d=S().drivers.find(x=>x.id===id);return d?d.name:'Unknown driver'}
const dFirst=id=>dName(id).split(' ')[0];
const label=(t,v)=>v&&numOK(v.num)?'#'+v.num:'…'+String(t).slice(-6);
// ---------- low-level writes
async function merge(path,v){const D=A();if(D.merge)return D.merge(path,v);const m=await import(FS);return m.setDoc(m.doc(m.getFirestore(),path),v,{merge:true})}
async function put(path,v){const D=A();if(D.setDoc)return D.setDoc(path,v);const m=await import(FS);return m.setDoc(m.doc(m.getFirestore(),path),v)}
async function drop(path){const D=A();if(D.delDoc)return D.delDoc(path);const m=await import(FS);return m.deleteDoc(m.doc(m.getFirestore(),path))}
function dayDoc(dt){return (S().intake||[]).find(r=>r.id===dt)}
function pkOf(dt,t){const r=dayDoc(dt),v=r&&r.pk&&r.pk[t];return v?JSON.parse(JSON.stringify(v)):null}
// Restore value for pk[t]: old object, with every key the new value added set back to null (merge would keep them).
function restoreVal(prev,now){if(!prev)return null;const o={...prev};Object.keys(now||{}).forEach(k=>{if(!(k in o))o[k]=null});return o}
function undOf(t,dt){const L=(S().undeliv||[]).filter(u=>u.tracking===t&&u.status!=='mistake');return L.find(u=>u.date===dt)||L.sort((a,b)=>(b.at||0)-(a.at||0))[0]||null}
function scansOf(drv,dt,t){return (S().scans||[]).filter(s=>s.driverId===drv&&s.date===dt&&(s.items||[]).some(i=>i.t===t))}
// ---------- current state → sheet values
function initial(t,dt){const v=pkOf(dt,t)||{},u=undOf(t,dt);let s='wh';
 if(v.np)s='np';else if(u){const k=u.status||'open';s=k==='returned'?'ret':(k==='redelivered'||k==='resolved')?'del':'und'}else if(v.dl)s='del';else if(v.d)s='with';
 return{t,dt,d:v.np?'':(v.d||''),num:numOK(v.num)?String(v.num):'',date:dt,s,reason:(u&&u.reason)||'',g:!!v.g,note:v.note||'',had:!!pkOf(dt,t),u}}
// ---------- save (one careful sequence; undo list built as we go)
async function apply(f,undo){undo=undo||[];const t=f.t,oldDt=f.dt,newDt=dateOK(f.date)?f.date:oldDt,cur=pkOf(oldDt,t),now=Date.now(),em=me();
 const base=cur||{at:now,by:em};const v={...base};
 // driver
 let d=f.d||'';if(f.s==='wh'||f.s==='np')d='';
 const oldD=(cur&&cur.d)||'';
 if(d!==oldD){if(d){v.d=d;v.as=now;v.aby=em;v.rmBy=null;v.rmAt=null}else{v.d='';v.as=null;v.aby=null;if(oldD){v.rmBy=em;v.rmAt=now}}}
 // number, grabbed, note
 const n=String(f.num||'').replace(/\D/g,'').slice(0,6);if(n!==String((cur&&cur.num)||'')){v.num=n||null;v.numAt=n?now:null}
 if(!!f.g!==!!(cur&&cur.g))v.g=f.g?{at:now,by:em}:null;
 const note=String(f.note||'').trim().slice(0,200);if(note!==((cur&&cur.note)||''))v.note=note||null;
 // status on the intake row
 if(f.s==='np'){if(!(cur&&cur.np)){v.np=true;v.npAt=now;v.npBy=em}}else if(cur&&cur.np){v.np=null;v.npAt=null;v.npBy=null}
 if(f.s==='del'){if(!(cur&&cur.dl))v.dl={at:now,by:em}}else if(cur&&cur.dl)v.dl=null;
 // 1) write the package (new day first when the date moves, then take it off the old day)
 if(newDt!==oldDt){const prevNew=pkOf(newDt,t);await merge('intake/'+newDt,{date:newDt,pk:{[t]:v}});undo.push(()=>merge('intake/'+newDt,{date:newDt,pk:{[t]:restoreVal(prevNew,v)}}));
  if(cur){await merge('intake/'+oldDt,{date:oldDt,pk:{[t]:null}});undo.push(()=>merge('intake/'+oldDt,{date:oldDt,pk:{[t]:cur}}))}}
 else{await merge('intake/'+oldDt,{date:oldDt,pk:{[t]:v}});undo.push(()=>merge('intake/'+oldDt,{date:oldDt,pk:{[t]:restoreVal(cur,v)}}))}
 // 2) driver changed → off the old driver's load-out scans that day (same as Remove from driver)
 if(oldD&&d!==oldD)for(const sc of scansOf(oldD,oldDt,t)){const prev={items:sc.items||[],count:(sc.items||[]).length},items=prev.items.filter(i=>i.t!==t);await merge('scans/'+sc.id,{items,count:items.length});undo.push(()=>merge('scans/'+sc.id,prev))}
 // 3) not-delivered report
 const u=f.u&&(S().undeliv||[]).find(x=>x.id===f.u.id)||f.u;
 const clearU=async()=>{if(!u)return;const mid=u.id+'~m'+now,rec={...u,id:mid,status:'mistake',prevStatus:u.status||'open',undoneBy:em,undoneAt:now,backTo:d||'',origId:u.id};delete rec.img;
  await put('undeliv/'+mid,rec);await drop('undeliv/'+u.id);undo.push(async()=>{await put('undeliv/'+u.id,u);await drop('undeliv/'+mid)})};
 const setU=async patch=>{if(u){const nu={...u,...patch,updatedBy:em};await put('undeliv/'+u.id,nu);undo.push(()=>put('undeliv/'+u.id,u))}
  else{const id='team_'+t,nu={id,driverId:d||(cur&&cur.d)||myOwn(),date:newDt,tracking:t,reason:'other',note:'',status:'open',at:now,by:em,...patch};await put('undeliv/'+id,nu);undo.push(()=>drop('undeliv/'+id))}};
 if(f.s==='und')await setU({status:'open',reason:REASON[f.reason]?f.reason:((u&&u.reason)||'other'),...(d?{driverId:d}:{}),statusAt:now});
 else if(f.s==='ret')await setU({status:'returned',statusAt:now});
 else if(f.s==='del'){if(u&&(u.status||'open')!=='redelivered'&&u.status!=='resolved')await setU({status:'redelivered',statusAt:now})}
 else if(f.s==='wh'||f.s==='with'||f.s==='np')await clearU();
 return undo}
async function runUndo(undo,msg){try{for(const fn of undo.slice().reverse())await fn();A().toast('Undone: '+msg)}catch(e){A().toast('Undo could not be saved. Check your connection.')}repaint()}
function repaint(){try{A().paint()}catch(e){}}
// Remove from the day's list: pk[t]=null and off every driver's scans that day. Undo restores both.
async function removeRow(t,dt){const cur=pkOf(dt,t),undo=[];if(!cur&&!(S().scans||[]).some(s=>s.date===dt&&(s.items||[]).some(i=>i.t===t)))return false;
 if(cur){await merge('intake/'+dt,{date:dt,pk:{[t]:null}});undo.push(()=>merge('intake/'+dt,{date:dt,pk:{[t]:cur}}))}
 for(const sc of (S().scans||[]).filter(s=>s.date===dt&&(s.items||[]).some(i=>i.t===t))){const prev={items:sc.items||[],count:(sc.items||[]).length},items=prev.items.filter(i=>i.t!==t);await merge('scans/'+sc.id,{items,count:items.length});undo.push(()=>merge('scans/'+sc.id,prev))}
 return undo}
// ---------- sheet UI
let F=null;
function drivers(cur){const w=A().working||(()=>true),L=(S().drivers||[]).filter(d=>w(d)||d.id===cur).map(d=>[d.id,d.name]).sort((a,b)=>a[1].localeCompare(b[1]));
 return [['','Unassigned'],['own:konnor','Konnor (CEO)'],['own:bryan','Bryan (CEO)'],...L]}
function dupNum(){if(!F||!numOK(F.num))return'';const r=dayDoc(dateOK(F.date)?F.date:F.dt);if(!r||!r.pk)return'';const hit=Object.entries(r.pk).find(([x,v])=>v&&x!==F.t&&String(v.num||'')===F.num);return hit?hit[0]:''}
function sheet(){let el=$('#trkSheet');if(!F){if(el)el.remove();document.documentElement.classList.remove('trk-lock');return}
 if(!el){el=document.createElement('div');el.id='trkSheet';el.className='trk';el.setAttribute('role','dialog');el.setAttribute('aria-modal','true');el.setAttribute('aria-label','Edit package');document.documentElement.appendChild(el);document.documentElement.classList.add('trk-lock')}
 const st=window.DAPKG&&DAPKG.status?DAPKG.status(F.t):'',dup=dupNum(),isToday=F.dt===today(),needD=F.s==='with'&&!F.d;
 el.innerHTML=`<div class="trkin" tabindex="-1">
 <div class="trkhd"><div class="trkid"><b class="trkn">${F.num?'#'+E(F.num):'—'}</b><span><span class="trkt">${E(F.t)}</span><small>${E(st)}</small></span></div><button type="button" class="trkx" data-trk="close" aria-label="Close">✕</button></div>
 <div class="trkbody">
 <label class="trkl">Driver<select data-tf="d">${drivers(F.d).map(([id,n])=>`<option value="${E(id)}"${id===F.d?' selected':''}>${E(n)}</option>`).join('')}</select></label>
 <div class="trk2"><label class="trkl">Handwritten #<input data-tf="num" inputmode="numeric" pattern="[0-9]*" maxlength="6" placeholder="580" value="${E(F.num)}" autocomplete="off"></label>
 <label class="trkl">Date received<input type="date" data-tf="date" value="${E(F.date)}"></label></div>
 ${dup?`<p class="trkwarn">#${E(F.num)} is also on ${E(dup)}.</p>`:''}${F.date!==F.dt?`<p class="trknote">Moves it from ${E(nice(F.dt))} to ${E(nice(F.date))}.</p>`:''}
 <div class="trkl" role="group" aria-label="Status">Status<div class="trkst">${STAT.map(([k,l])=>`<button type="button" data-trkst="${k}" aria-pressed="${F.s===k}" class="${k==='und'||k==='np'?'warn':''}">${E(l)}</button>`).join('')}</div></div>
 ${needD?'<p class="trkwarn">Pick the driver it is with.</p>':''}
 ${F.s==='und'?`<div class="trkl" role="group" aria-label="Reason">Why not delivered?<div class="trkrs">${Object.entries(REASON).map(([k,l])=>`<button type="button" data-trkrs="${k}" aria-pressed="${F.reason===k}">${E(l)}</button>`).join('')}</div></div>`:''}
 <label class="trkchk"><input type="checkbox" data-tf="g"${F.g?' checked':''}><span>Grabbed from the warehouse</span></label>
 <label class="trkl">Note<textarea data-tf="note" rows="2" maxlength="200" placeholder="Seen by the team only">${E(F.note)}</textarea></label>
 <div class="trkmore">${F.u&&(F.u.status||'open')!=='mistake'&&window.DA.undPutBack?`<button type="button" class="trkb ghost" data-trk="clear">↩ Clear not-delivered mark${F.u.driverId?' (back to '+E(dFirst(F.u.driverId))+')':''}</button>`:''}
 ${F.had||F.scanned?(F.rm?`<div class="trkconf"><p>Take ${E(label(F.t,{num:F.num}))} off ${isToday?"today's":E(nice(F.dt))+"'s"} list? It leaves every count and the driver's list.</p><button type="button" class="trkb red" data-trk="rmyes">Yes, remove it</button><button type="button" class="trkb ghost" data-trk="rmno">Keep it</button></div>`:`<button type="button" class="trkb redg" data-trk="rm">Remove from ${isToday?"today's":E(nice(F.dt))+"'s"} list</button>`):''}</div>
 </div>
 <div class="trkft"><button type="button" class="trkb ghost" data-trk="close">Cancel</button><button type="button" class="trkb gold" data-trk="save"${needD||(F.s==='und'&&!F.reason)||F.busy?' disabled':''}>${F.busy?'Saving…':'Save'}</button></div></div>`}
function open(t,dt){if(!t||!window.DA)return;dt=dateOK(dt)?dt:today();F=initial(String(t).trim().toUpperCase(),dt);F.scanned=(S().scans||[]).some(s=>s.date===dt&&(s.items||[]).some(i=>i.t===F.t));
 if(!F.d){const by=(S().scans||[]).find(s=>s.date===dt&&(s.items||[]).some(i=>i.t===F.t));if(F.s!=='wh'&&F.s!=='np'&&F.u&&F.u.driverId)F.d=F.u.driverId;else if(by&&F.s!=='wh')F.d=by.driverId}
 if(!F.reason&&F.s==='und')F.reason='other';sheet();const i=$('#trkSheet .trkin');if(i)i.focus()}
function close(){F=null;sheet()}
function read(){const el=$('#trkSheet');if(!el||!F)return;el.querySelectorAll('[data-tf]').forEach(x=>{const k=x.dataset.tf;F[k]=x.type==='checkbox'?x.checked:x.value})}
document.addEventListener('input',e=>{const x=e.target.closest('#trkSheet [data-tf]');if(!x||!F)return;
 if(x.dataset.tf==='num'){x.value=x.value.replace(/\D/g,'').slice(0,6);F.num=x.value;const b=$('#trkSheet .trkn');if(b)b.textContent=F.num?'#'+F.num:'—';const w=dupNum(),p=$('#trkSheet .trkwarn.dup');if(w&&!p){const q=document.createElement('p');q.className='trkwarn dup';x.closest('.trk2').after(q)}const q=$('#trkSheet .trkwarn.dup');if(q){if(w)q.textContent='#'+F.num+' is also on '+w+'.';else q.remove()}return}
 if(x.dataset.tf==='note')F.note=x.value});
document.addEventListener('change',e=>{const x=e.target.closest('#trkSheet [data-tf]');if(!x||!F)return;read();
 if(x.dataset.tf==='d'){if(F.d&&(F.s==='wh'||F.s==='np'))F.s='with';if(!F.d&&F.s==='with')F.s='wh'}
 if(x.dataset.tf==='date'&&!dateOK(F.date))F.date=F.dt;
 if(x.dataset.tf!=='note'&&x.dataset.tf!=='num')sheet()});
document.addEventListener('keydown',e=>{if(F&&e.key==='Escape'&&$('#trkSheet')){e.preventDefault();close()}});
document.addEventListener('click',async e=>{const o=e.target.closest('[data-trkopen]');if(o){e.preventDefault();const [t,dt]=o.dataset.trkopen.split('|');open(t,dt);return}
 const fb=e.target.closest('[data-pkfull]');if(fb){e.preventDefault();full(fb.dataset.pkfull,fb.dataset.pkdt);return}
 const el=$('#trkSheet');if(!el||!F)return;if(e.target===el){close();return}
 const b=e.target.closest('#trkSheet [data-trk],#trkSheet [data-trkst],#trkSheet [data-trkrs]');if(!b)return;e.preventDefault();read();
 if(b.dataset.trkst){F.s=b.dataset.trkst;if(F.s==='wh'||F.s==='np')F.d='';if(F.s==='und'&&!F.reason)F.reason='other';sheet();return}
 if(b.dataset.trkrs){F.reason=b.dataset.trkrs;sheet();return}
 const k=b.dataset.trk;
 if(k==='close'){close();return}
 if(k==='rm'){F.rm=true;sheet();return}if(k==='rmno'){F.rm=false;sheet();return}
 if(k==='rmyes'){const t=F.t,dt=F.dt,lb=label(t,{num:F.num});F.busy=true;sheet();let undo;try{undo=await removeRow(t,dt)}catch(x){undo=null}
  if(!undo){F.busy=false;F.rm=false;sheet();A().toast('Could not remove it. Check your connection.');return}close();repaint();A().toast('Removed '+lb+' from the list',()=>runUndo(undo,lb+' is back on the list'),10000);return}
 if(k==='clear'){const u=F.u;if(!u)return;F.busy=true;sheet();const ok=await window.DA.undPutBack(u,u.driverId||F.d||myOwn());if(ok){close();repaint()}else{F.busy=false;sheet()}return}
 if(k==='save'){if(F.s==='with'&&!F.d)return;const f={...F},lb=label(f.t,{num:f.num});F.busy=true;sheet();const undo=[];
  try{await apply(f,undo)}catch(x){F.busy=false;sheet();A().toast('Not saved. Check your connection.');if(undo.length)runUndo(undo,lb);return}
  close();repaint();const sl=(STAT.find(s=>s[0]===f.s)||[])[1]||'';A().toast('Saved '+lb+' · '+sl+(f.d&&f.s!=='wh'&&f.s!=='np'?' · '+dFirst(f.d):''),()=>runUndo(undo,lb),10000);return}});
// ---------- full-screen pick list for a tracker list
let fullKey=null;
function fullItems(key,dt){const r=dayDoc(dt),pk=(r&&r.pk)||{};return Object.entries(pk).filter(([t,v])=>v&&!v.np&&(key==='_un'?!v.d:v.d===key)).sort((a,b)=>{const x=a[1].num,y=b[1].num;return (numOK(x)&&numOK(y))?(+x-+y)||a[0].localeCompare(b[0]):numOK(x)?-1:numOK(y)?1:a[0].localeCompare(b[0])}).map(([t,v])=>({t,num:numOK(v.num)?String(v.num):'',done:!!v.g}))}
function runs(nums){const n=[...new Set(nums.map(Number).filter(x=>x>0))].sort((a,b)=>a-b),R=[];n.forEach(x=>{const r=R[R.length-1];if(r&&x===r[1]+1)r[1]=x;else R.push([x,x])});return R.map(([a,b])=>(a===b?'#'+a:'#'+a+'–#'+b)).join(' · ')}
function full(key,dt){if(!window.DAPICK){A().toast('Full screen is still loading. Try again.');return}dt=dateOK(dt)?dt:today();const items=fullItems(key,dt);fullKey={key,dt};
 DAPICK.open({title:key==='_un'?'Not assigned yet':dName(key)+'\'s packages',subtitle:runs(items.map(x=>x.num).filter(Boolean)),items,onToggle:async(t,done)=>{try{await merge('intake/'+dt,{date:dt,pk:{[t]:{g:done?{at:Date.now(),by:me()}:null}}})}catch(e){A().toast('Not saved. Check your connection.')}}})}
(window.DA_RENDER=window.DA_RENDER||[]).push(()=>{try{if(fullKey&&window.DAPICK){if(!DAPICK.isOpen()){fullKey=null;return}DAPICK.update(fullItems(fullKey.key,fullKey.dt))}if(F&&!F.busy&&!$('#trkSheet'))F=null}catch(e){}});
window.DATRK={open,close,full,apply,removeRow,get form(){return F}};
const css=document.createElement('style');css.textContent=`
html.trk-lock,html.trk-lock body{overflow:hidden}
.trk{font-family:Inter,system-ui,-apple-system,sans-serif;-webkit-text-size-adjust:100%;position:fixed;inset:0;z-index:2147482900;background:rgba(0,0,0,.6);display:flex;align-items:flex-end;justify-content:center}
.trkin{width:min(480px,100%);max-height:calc(100dvh - 12px - env(safe-area-inset-top));display:flex;flex-direction:column;background:linear-gradient(165deg,#1d170b,#0b0a07 60%);border:1px solid rgba(212,175,55,.45);border-bottom:0;border-radius:22px 22px 0 0;box-shadow:0 -10px 40px rgba(0,0,0,.6);color:#f5f1e6;outline:none;animation:trkup .18s cubic-bezier(.2,.8,.2,1)}
@keyframes trkup{from{transform:translateY(30px);opacity:0}}@media(prefers-reduced-motion:reduce){.trkin{animation:none}}
.trkhd{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:14px 16px 10px;border-bottom:1px solid rgba(212,175,55,.2)}
.trkid{display:grid;grid-template-columns:84px minmax(0,1fr);gap:10px;align-items:center;min-width:0;flex:1}
.trkn{font:700 24px/1 'Space Grotesk',Inter,sans-serif;font-variant-numeric:tabular-nums;color:#f3d77a;text-align:right;white-space:nowrap}
.trkid>span{min-width:0;display:flex;flex-direction:column}.trkt{font-weight:700;font-size:14px;overflow-wrap:anywhere}.trkid small{font-size:12px;color:#a8a29a}
.trkx{flex:0 0 auto;width:44px;height:44px;border-radius:999px;border:1px solid rgba(255,255,255,.2);background:none;color:inherit;font-size:18px;cursor:pointer}
.trkbody{flex:1 1 auto;overflow-y:auto;-webkit-overflow-scrolling:touch;overscroll-behavior:contain;padding:12px 16px 6px;display:flex;flex-direction:column;gap:12px}
.trkl{display:flex;flex-direction:column;gap:6px;font:700 11px/1.2 Inter,sans-serif;letter-spacing:.12em;text-transform:uppercase;color:#f3d77a}
.trkl select,.trkl input,.trkl textarea{font:500 17px Inter,sans-serif;letter-spacing:0;text-transform:none;color:#f5f1e6;background:rgba(255,255,255,.05);border:1px solid rgba(212,175,55,.35);border-radius:12px;min-height:48px;padding:10px 12px;width:100%;box-sizing:border-box}
.trkl textarea{min-height:64px;resize:vertical}.trk2{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.3fr);gap:10px}
.trkst,.trkrs{display:grid;grid-template-columns:1fr 1fr;gap:8px}.trkrs{grid-template-columns:repeat(3,1fr)}
.trkst button,.trkrs button{min-height:48px;padding:6px 8px;border-radius:12px;border:1px solid rgba(255,255,255,.15);background:rgba(255,255,255,.04);color:#f5f1e6;font:600 15px Inter,sans-serif;letter-spacing:0;text-transform:none;cursor:pointer;touch-action:manipulation}
.trkrs button{font-size:13px;min-height:44px}
.trkst button[aria-pressed="true"],.trkrs button[aria-pressed="true"]{background:linear-gradient(180deg,#f3d77a,#d4af37);color:#111;border-color:#d4af37}
.trkst button.warn[aria-pressed="true"]{background:#ff8a80;border-color:#ff8a80;color:#111}
#trkSheet .trkchk{display:flex;flex-direction:row;align-items:center;justify-content:flex-start;gap:12px;min-height:48px;margin:0;font:500 16px Inter,sans-serif;color:#f5f1e6;text-transform:none;letter-spacing:0;cursor:pointer}#trkSheet .trkchk input{flex:0 0 30px;width:30px;height:30px;min-height:30px;margin:0;padding:0;accent-color:#d4af37}
.trkwarn{margin:-4px 0 0;color:#ffb4ab;font-size:14px}.trknote{margin:-4px 0 0;color:#f3d77a;font-size:14px}
.trkmore{display:flex;flex-direction:column;gap:8px;padding-top:4px;border-top:1px dashed rgba(255,255,255,.1)}
.trkconf{padding:10px;border-radius:12px;background:rgba(255,59,48,.1);border:1px solid rgba(255,138,128,.45);display:flex;flex-direction:column;gap:8px}.trkconf p{margin:0;font-size:14px}
.trkb{min-height:48px;padding:0 16px;border-radius:12px;font:700 16px Inter,sans-serif;cursor:pointer;touch-action:manipulation;border:1px solid rgba(212,175,55,.5);background:none;color:#f5f1e6}
.trkb.gold{background:linear-gradient(180deg,#f3d77a,#d4af37);color:#111;border:0}.trkb[disabled]{opacity:.4;cursor:default}
.trkb.red{background:#e5534b;border-color:#e5534b;color:#fff}.trkb.redg{border-color:#e5534b;color:#ff9a92}
.trkft{display:grid;grid-template-columns:1fr 2fr;gap:10px;padding:10px 16px calc(12px + env(safe-area-inset-bottom));border-top:1px solid rgba(212,175,55,.2);background:#0b0a07}
button.pgchip.pgcol{background:none;color:inherit;font:inherit;text-align:left;cursor:pointer;min-height:44px}`;
document.head.appendChild(css);
})();

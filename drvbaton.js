// Pass the baton (driver.html add-on). "Emergency — pass my route": the driver says why (car trouble / sick / family / other + a note),
// checks which packages are still in the car, confirms, and Konnor/Bryan get a red alert right away (baton.js). The card then shows
// "Help is on the way", and once the team gives the packages to someone, "Your packages were passed to Jessica U.".
// The driver who receives them sees "Passed to you: 41 packages from Rudy T." (from P.bt, which the team app publishes).
// Card sits on Home right after section#pkSum (the package summary), or after #today.
// mountBaton(ctx) with ctx = {fs, P, key, fb:{doc,getDoc,setDoc,serverTimestamp}, today:()=>'YYYY-MM-DD', home (Home pane), office (phone), readOnly}
// Reads/writes only baton/{key}_{date} (strict rule: own page link, own driver id, server time, status open|cancelled, no team fields).
// Blacklisted (P.gone), applicants and drivers not on today's crew see nothing. View-as is read-only.
const css=`
.dbt{margin:0 0 14px}
.dbt .go{width:100%;appearance:none;display:flex;align-items:center;justify-content:center;gap:9px;min-height:54px;padding:12px 14px;border-radius:16px;border:1px solid rgba(229,83,75,.6);background:linear-gradient(135deg,rgba(229,83,75,.16),rgba(229,83,75,.04));color:#ffb0a8;font:800 15.5px/1.2 Inter,sans-serif;cursor:pointer;transition:transform .15s}
.dbt .go:active{transform:scale(.98)}.dbt .go:disabled{opacity:.55;cursor:default}
.dbt .sub{margin:6px 2px 0;font-size:13px;color:var(--soft,#a8a29a);text-align:center}
.dbt .cd{padding:16px;border-radius:20px;border:1px solid rgba(229,83,75,.55);background:radial-gradient(120% 90% at 100% 0,rgba(229,83,75,.18),transparent 60%),linear-gradient(160deg,#1d1311,#0f0d0c 70%);box-shadow:0 14px 34px rgba(0,0,0,.4)}
.dbt .cd.ok{border-color:rgba(212,175,55,.55);background:radial-gradient(120% 90% at 100% 0,rgba(212,175,55,.18),transparent 60%),linear-gradient(160deg,#1b1810,#0f0e0b 70%)}
.dbt .k{display:flex;align-items:center;gap:6px;font:800 11.5px/1.2 Inter,sans-serif;letter-spacing:.14em;text-transform:uppercase;color:#ff9a92}.dbt .cd.ok .k{color:#d4af37}
.dbt h3{margin:5px 0 0;font:700 20px/1.2 'Space Grotesk',Inter,sans-serif;overflow-wrap:anywhere}
.dbt p{margin:6px 0 0;font-size:15px;line-height:1.45;color:#e9e2d0;overflow-wrap:anywhere}.dbt p.m{color:var(--soft,#a8a29a);font-size:13.5px}
.dbt .rg{margin:8px 0 0;font:700 22px/1.2 'Space Grotesk',Inter,sans-serif;color:#f3d77a;overflow-wrap:anywhere}
.dbt .bt{display:flex;gap:8px;flex-wrap:wrap;margin:12px 0 0}
.dbt .bt>*{flex:1 1 140px;min-height:50px;border-radius:14px;font:700 15px Inter,sans-serif;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:8px;padding:0 14px;border:1px solid rgba(212,175,55,.5);background:transparent;color:#f3d77a;text-decoration:none}
.dbtov{position:fixed;inset:0;z-index:2147483000;display:flex;flex-direction:column;overflow-y:auto;overscroll-behavior:contain;background:radial-gradient(circle at 50% -10%,rgba(229,83,75,.22),#0b0b0b 60%),#0b0b0b;color:#f5f1e6;padding:calc(env(safe-area-inset-top) + 14px) 16px calc(env(safe-area-inset-bottom) + 20px);font:16px/1.45 Inter,system-ui,sans-serif;box-sizing:border-box}
html.uxT2 .dbtov{zoom:1.22}.dbtov *{box-sizing:border-box}
.dbtov .in{width:100%;max-width:480px;margin:0 auto}
.dbtov .hd{display:flex;justify-content:space-between;gap:10px;align-items:flex-start}
.dbtov .k{display:flex;align-items:center;gap:6px;font:800 12px/1.2 Inter,sans-serif;letter-spacing:.14em;color:#ff9a92;text-transform:uppercase}
.dbtov h2{margin:4px 0 0;font:700 25px/1.15 'Space Grotesk',Inter,sans-serif}
.dbtov .x{width:48px;height:48px;flex:0 0 auto;border-radius:14px;border:1px solid #333;background:#151515;color:#f5f1e6;display:flex;align-items:center;justify-content:center;cursor:pointer}
.dbtov .lb{display:block;margin:16px 0 8px;font:700 14px Inter,sans-serif;color:#cfc8bb}
.dbtov .rs{display:grid;grid-template-columns:1fr 1fr;gap:8px}
.dbtov .rs button{min-height:58px;border-radius:15px;border:1px solid #2b2b2b;background:#151515;color:#f5f1e6;font:700 15.5px Inter,sans-serif;cursor:pointer;display:flex;align-items:center;justify-content:center;gap:8px;padding:6px 10px;text-align:center}
.dbtov .rs button[aria-pressed=true]{border-color:#e5534b;background:linear-gradient(160deg,rgba(229,83,75,.22),rgba(229,83,75,.05));box-shadow:0 0 0 1px rgba(229,83,75,.4)}
.dbtov textarea{width:100%;min-height:76px;border-radius:14px;border:1px solid #333;background:#0f0f0f;color:#f5f1e6;font:16px/1.4 Inter,sans-serif;padding:10px 12px;resize:vertical}
.dbtov .pk{display:flex;flex-wrap:wrap;gap:6px;max-height:240px;overflow:auto;padding:2px}
.dbtov .pk button{min-height:40px;min-width:62px;border-radius:11px;border:1px solid rgba(212,175,55,.5);background:rgba(212,175,55,.1);color:#f3d77a;font:700 14px/1 'Space Grotesk',Inter,sans-serif;cursor:pointer;padding:0 10px;font-variant-numeric:tabular-nums}
.dbtov .pk button[aria-pressed=false]{border-color:#2b2b2b;background:#121212;color:#77716a;text-decoration:line-through}
.dbtov .row{display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap}.dbtov .row .lb{margin-bottom:8px}
.dbtov .lnk{background:none;border:0;color:#d4af37;font:700 14px Inter,sans-serif;cursor:pointer;min-height:40px;padding:0 4px}
.dbtov .sum{margin:16px 0 0;padding:14px;border-radius:16px;border:1px solid rgba(212,175,55,.45);background:rgba(212,175,55,.07)}
.dbtov .sum b{font:700 30px/1 'Space Grotesk',Inter,sans-serif;color:#f3d77a}.dbtov .sum p{margin:6px 0 0;color:#e9e2d0}
.dbtov .bt{display:flex;gap:8px;flex-wrap:wrap;margin:16px 0 0}
.dbtov .bt button{flex:1 1 160px;min-height:54px;border-radius:15px;font:800 16px Inter,sans-serif;cursor:pointer;padding:0 16px;border:1px solid #333;background:transparent;color:#cfc8bb}
.dbtov .bt .r{border:0;background:linear-gradient(160deg,#ff8a80,#e5534b 60%,#b9352e);color:#160403}
.dbtov .msg{margin:10px 0 0;font-size:14.5px;color:#ff9a92}
@media (prefers-reduced-motion:no-preference){.dbtov .in{animation:dbtin .22s ease-out}@keyframes dbtin{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:none}}}
@media (prefers-reduced-motion:reduce){.dbt .go{transition:none}}`;
const IC={alert:'<path d="M12 3l9.5 17h-19z"/><path d="M12 10v4M12 17.2v.3"/>',x:'<path d="M6 6l12 12M18 6L6 18"/>',check:'<path d="M5 12.5l4.2 4.2L19 7"/>',hand:'<path d="M3 12h4l3-3 4 1 4 3-2 2-3-1M7 12v6h4l7-3"/>',
 car:'<path d="M3 16v-3l2-5h11l3 4h2v4z"/><circle cx="7.5" cy="16.5" r="1.8"/><circle cx="16.5" cy="16.5" r="1.8"/>',sick:'<path d="M9 3h6v6l4 9a2 2 0 0 1-2 3H7a2 2 0 0 1-2-3l4-9z"/><path d="M7 14h10"/>',
 home:'<path d="M3 11l9-7 9 7v9H3z"/><path d="M9 20v-6h6v6"/>',dots:'<circle cx="6" cy="12" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="18" cy="12" r="1.4"/>',phone:'<path d="M5 3h4l2 5-3 2a12 12 0 0 0 6 6l2-3 5 2v4a2 2 0 0 1-2 2A18 18 0 0 1 3 5a2 2 0 0 1 2-2z"/>'};
const SV=(k,s=18)=>`<svg viewBox="0 0 24 24" width="${s}" height="${s}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${IC[k]}</svg>`;
const REASONS=[['car','Car trouble','car'],['sick','Sick','sick'],['family','Family emergency','home'],['other','Other','dots']];
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const tms=v=>v&&typeof v==='object'&&v.toMillis?v.toMillis():v&&typeof v==='object'&&v.seconds?v.seconds*1000:v&&typeof v==='object'&&v.__ts?Date.now():+v||0;
const clock=x=>x?new Date(x).toLocaleTimeString('en-US',{timeZone:'America/Phoenix',hour:'numeric',minute:'2-digit'}):'';
const pkTxt=n=>n+' '+(n===1?'package':'packages');
function rangesOf(nums,extra){const n=[...new Set(nums.filter(x=>/^[0-9]{1,6}$/.test(String(x))).map(Number))].sort((a,b)=>a-b),R=[];n.forEach(x=>{const r=R[R.length-1];if(r&&x===r[1]+1)r[1]=x;else R.push([x,x])});
 const s=R.map(([a,b])=>a===b?'#'+a:'#'+a+'–'+b).join(', ');return s+(extra?(s?' + ':'')+extra+' without a number':'')}

export function mountBaton(ctx){
 let P=ctx.P;const {fs,key,fb}=ctx,today=ctx.today,RO=!!ctx.readOnly;let B=null,loaded=false,ov=null,form=null,busy=false,poll=0,msg='';
 if(!document.getElementById('dbtCss')){const s=document.createElement('style');s.id='dbtCss';s.textContent=css;document.head.appendChild(s)}
 let box=document.getElementById('dbtBox');if(!box){box=document.createElement('section');box.id='dbtBox';box.className='dbt';const h=ctx.home,at=h&&(h.querySelector(':scope>#pkSum')||h.querySelector(':scope>#today'));if(at)at.after(box);else if(h)h.appendChild(box)}
 const dt=()=>today(),id=()=>key+'_'+dt();
 const und=()=>new Set((P.undeliv||[]).filter(x=>x.date===dt()).map(x=>x.tracking));
 // Packages that are still with me: on my list today and not reported not-delivered.
 function mine(){const U=und(),N=P.pkn||{};return (P.pkgs||[]).filter(t=>!U.has(t)).map(t=>({t,n:N[t]||''})).sort((a,b)=>a.n&&b.n?(+a.n-+b.n)||a.t.localeCompare(b.t):a.n?-1:b.n?1:a.t.localeCompare(b.t))}
 const allowed=()=>!!P&&!P.gone&&!P.applicant&&!!P.crew;
 const bt=()=>P.bt||null;
 async function load(){try{const s=await fb.getDoc(fb.doc(fs,'baton/'+id()));B=s.exists()?s.data():null}catch(e){}loaded=true;render();schedule()}
 function schedule(){clearTimeout(poll);if(B&&B.status==='open'&&!RO)poll=setTimeout(()=>{if(document.visibilityState==='hidden')return schedule();load()},20000)}
 document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&B&&B.status==='open')load()});
 function state(){const p=bt();if(B&&B.status==='passed')return{k:'passed',to:B.toName||'',n:+B.moved||+B.count||0,rg:B.ranges||'',at:tms(B.passedAt)};
  if(p&&p.st==='passed')return{k:'passed',to:p.to,n:p.n,rg:p.rg,at:p.at};
  if(B&&B.status==='open')return{k:'open',n:+B.count||0,at:tms(B.at),reason:B.reason};
  if(B&&B.status==='closed')return{k:'closed'};return{k:'none'}}
 function gotHtml(){const g=(bt()&&bt().got)||[];return g.map(x=>`<div class="cd ok" style="margin:0 0 10px"><span class="k">${SV('hand',14)} Passed to you</span><h3>${esc(pkTxt(x.n))} from ${esc(x.fr)}</h3>${x.rg?`<div class="rg">${esc(x.rg)}</div>`:''}<p class="m">They're on your list below. Konnor or Bryan will text you where to grab them.</p></div>`).join('')}
 function render(){if(!allowed()){box.innerHTML='';box.hidden=true;closeOv();return}box.hidden=false;const s=state(),L=mine(),office=String(ctx.office||'').replace(/\D/g,'');let h=gotHtml();
  if(s.k==='passed')h+=`<div class="cd ok"><span class="k">${SV('check',14)} Route passed</span><h3>Your packages were passed to ${esc(s.to||'another driver')}</h3><p>${esc(pkTxt(s.n))}${s.rg?' · '+esc(s.rg):''}${s.at?' · '+esc(clock(s.at)):''}</p><p class="m">Thanks for letting us know. Keep them safe until they're picked up. Take care of yourself.</p></div>`;
  else if(s.k==='open')h+=`<div class="cd" role="status"><span class="k">${SV('alert',14)} Help is on the way</span><h3>Konnor and Bryan got your message</h3><p>${esc(pkTxt(s.n))} · sent ${esc(clock(s.at))}. They're picking a driver to take them.</p><p class="m">Keep the packages in your car until someone picks them up. This page updates by itself.</p>
   <div class="bt">${office?`<a href="tel:${office}">${SV('phone',16)} Call the office</a>`:''}${RO?'':`<button type="button" data-dbt="cancel">${msg==='sure'?'Tap again to cancel':'Cancel — I can finish'}</button>`}</div></div>`;
  else if(s.k==='closed')h+=`<div class="cd ok"><span class="k">${SV('check',14)} Handled</span><h3>Konnor or Bryan is taking care of it</h3><p class="m">They'll text you. Nothing else to do here.</p></div>`;
  else if(L.length)h+=`<button type="button" class="go" data-dbt="open"${RO?' disabled':''}>${SV('alert',20)} Emergency — pass my route</button><p class="sub">${RO?'View only.':'Car trouble or sick? We\'ll move your packages to another driver.'}</p>`;
  if(box.innerHTML!==h)box.innerHTML=h}
 // ---------- the form (full screen) ----------
 function openOv(){if(RO)return;const L=mine();if(!L.length)return;form={step:1,reason:'',note:'',keep:new Set(L.map(x=>x.t)),err:''};
  ov=document.createElement('div');ov.className='dbtov';ov.id='dbtOv';ov.setAttribute('role','dialog');ov.setAttribute('aria-modal','true');ov.setAttribute('aria-label','Pass my route');ov.innerHTML='<div class="in"></div>';document.documentElement.appendChild(ov);paintOv();const x=ov.querySelector('.x');if(x)x.focus()}
 function closeOv(){if(ov){ov.remove();ov=null}form=null}
 function paintOv(){if(!ov||!form)return;const L=mine(),N=L.filter(x=>form.keep.has(x.t)),nums=N.map(x=>x.n).filter(Boolean),rg=rangesOf(nums,N.length-nums.length);
  const head=`<div class="hd"><div><span class="k">${SV('alert',14)} Emergency</span><h2>${form.step===1?'Pass my route':'Pass '+esc(pkTxt(N.length))+'?'}</h2></div><button type="button" class="x" data-dbt="x" aria-label="Close">${SV('x',22)}</button></div>`;
  let h;
  if(form.step===1)h=head+`<span class="lb" id="dbtWhy">What happened?</span><div class="rs" role="group" aria-labelledby="dbtWhy">${REASONS.map(([k,l,i])=>`<button type="button" data-dbt="r" data-v="${k}" aria-pressed="${form.reason===k}">${SV(i,18)} ${esc(l)}</button>`).join('')}</div>
   <label class="lb" for="dbtNote">Anything we should know? <span style="font-weight:500;color:#8f897f">(optional)</span></label><textarea id="dbtNote" maxlength="200" placeholder="e.g. Flat tire on Baseline Rd, I'm safe">${esc(form.note)}</textarea>
   <div class="row"><span class="lb">Still in my car (${N.length} of ${L.length})</span><span><button type="button" class="lnk" data-dbt="all">All</button><button type="button" class="lnk" data-dbt="none">None</button></span></div>
   <p class="m" style="margin:-4px 0 8px;font-size:13.5px;color:#a8a29a">Tap any you already delivered to take it off.</p>
   <div class="pk">${L.map(x=>`<button type="button" data-dbt="t" data-v="${esc(x.t)}" aria-pressed="${form.keep.has(x.t)}" aria-label="${esc(x.n?'#'+x.n:x.t)}${form.keep.has(x.t)?' still in my car':' delivered'}">${esc(x.n?'#'+x.n:'…'+x.t.slice(-5))}</button>`).join('')}</div>
   ${form.err?`<p class="msg" role="alert">${esc(form.err)}</p>`:''}<div class="bt"><button type="button" class="r" data-dbt="next">Next</button></div>`;
  else h=head+`<div class="sum"><b>${N.length}</b><p>${esc(rg||'')}</p><p>${esc((REASONS.find(r=>r[0]===form.reason)||[])[1]||'')}${form.note?' · “'+esc(form.note)+'”':''}</p></div>
   <p style="margin:14px 0 0">Konnor and Bryan get an alert right away and give your packages to another driver. Keep them safe in your car until someone picks them up.</p>
   ${form.err?`<p class="msg" role="alert">${esc(form.err)}</p>`:''}<div class="bt"><button type="button" class="r" data-dbt="send"${busy?' disabled':''}>${busy?'Sending…':'Yes, pass my route'}</button><button type="button" data-dbt="back">Back</button></div>`;
  const i=ov.querySelector('.in');if(i.innerHTML!==h)i.innerHTML=h}
 async function send(){if(RO||busy||!form)return;const L=mine(),items=L.filter(x=>form.keep.has(x.t)).map(x=>x.t).slice(0,800);if(!items.length){form.err='Pick at least one package.';form.step=1;return paintOv()}
  busy=true;form.err='';paintOv();const v={driverId:P.driverId,portal:key,date:dt(),reason:form.reason,note:String(form.note||'').trim().slice(0,200),items,count:items.length,status:'open',at:fb.serverTimestamp()};
  try{await fb.setDoc(fb.doc(fs,'baton/'+id()),v);B={...v,at:Date.now()};busy=false;closeOv();render();schedule();try{navigator.vibrate&&navigator.vibrate(60)}catch(e){}}
  catch(e){busy=false;form.err=/permission/i.test(String(e&&e.message||e&&e.code))?'That didn\'t go through. Your packages may have been passed already — call the office.':'It didn\'t send. Check your signal and try again, or call the office.';paintOv()}}
 async function cancel(){if(RO||busy||!B||B.status!=='open')return;if(msg!=='sure'){msg='sure';return render()}msg='';busy=true;
  const v={driverId:P.driverId,portal:key,date:B.date||dt(),reason:B.reason,note:B.note||'',items:B.items||[],count:B.count||0,status:'cancelled',at:fb.serverTimestamp()};
  try{await fb.setDoc(fb.doc(fs,'baton/'+id()),v);B={...v,at:Date.now()}}catch(e){await load()}busy=false;render()}
 const onClick=e=>{const b=e.target.closest('[data-dbt]');if(!b||!(box.contains(b)||(ov&&ov.contains(b))))return;e.preventDefault();const a=b.dataset.dbt;
  if(a==='open')return openOv();if(a==='cancel')return cancel();if(!form)return;
  if(a==='x')return closeOv();
  if(a==='r'){form.reason=b.dataset.v;form.err='';return paintOv()}
  if(a==='t'){const t=b.dataset.v;if(form.keep.has(t))form.keep.delete(t);else form.keep.add(t);return paintOv()}
  if(a==='all'){mine().forEach(x=>form.keep.add(x.t));return paintOv()}
  if(a==='none'){form.keep.clear();return paintOv()}
  if(a==='next'){const n=document.getElementById('dbtNote');if(n)form.note=n.value;if(!form.reason){form.err='Tap what happened.';return paintOv()}if(!form.keep.size){form.err='Pick at least one package that\'s still in your car.';return paintOv()}form.err='';form.step=2;return paintOv()}
  if(a==='back'){form.step=1;form.err='';return paintOv()}
  if(a==='send')return send()};
 document.addEventListener('click',onClick);
 document.addEventListener('input',e=>{if(form&&e.target&&e.target.id==='dbtNote')form.note=e.target.value});
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&ov)closeOv()});
 render();if(allowed()||bt())load();
 return{refresh(np){P=np||P;render();if(allowed()&&!loaded)load()},reload:load,get state(){return{B,form}}}}

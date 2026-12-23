// Package handoff receipt (driver.html add-on). When Konnor/Bryan hand packages over, the driver scans the QR on their phone
// (or taps "Confirm handoff" here), sees the exact list, flags anything missing, and confirms. The receipt is write-once.
// mountHandoff(ctx) with ctx = {fs, P, key, fb:{doc,getDoc,setDoc,serverTimestamp}, today:()=>'YYYY-MM-DD', home (pane),
//   scan:(cb)=>void  (driver page's camera in pick mode: cb(trackingLikeText)), readOnly}
// Reads: hopend/{key} -> handoffs/{hid}, handrcpt/{hid}. Writes: handrcpt/{hid} only (see firestore.rules).
// Also sets window.DRVHO.code(text) so the normal load-out scanner can hand a DAHO-… QR to this module.
const css=`
.dho{margin:0 0 14px;padding:16px;border-radius:20px;border:1px solid rgba(212,175,55,.55);background:linear-gradient(160deg,rgba(212,175,55,.14),rgba(20,18,14,.95) 60%);box-shadow:0 14px 34px rgba(0,0,0,.38)}
.dho .k{display:block;font:700 11.5px/1.2 Inter,sans-serif;letter-spacing:.14em;color:#d4af37}
.dho h3{margin:3px 0 0;font:700 20px/1.2 'Space Grotesk',Inter,sans-serif}
.dho .rg{margin:8px 0 0;font:700 26px/1.15 'Space Grotesk',Inter,sans-serif;color:#f3d77a;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}
.dho .rg small{display:block;font:600 14px Inter,sans-serif;color:#cfc8bb;margin-top:2px}
.dho .bt{display:flex;gap:8px;flex-wrap:wrap;margin-top:12px}
.dho button,.dhov button{min-height:50px;border-radius:14px;font:700 15.5px Inter,sans-serif;cursor:pointer;padding:0 16px;display:inline-flex;align-items:center;justify-content:center;gap:8px;border:1px solid rgba(212,175,55,.5);background:transparent;color:#f3d77a}
.dho button.g,.dhov button.g{border:0;background:linear-gradient(160deg,#f3d77a,#d4af37 55%,#b8901f);color:#0b0b0b}
.dho .bt button{flex:1 1 140px}
.dho .ok{display:flex;gap:10px;align-items:flex-start;font-size:15px;line-height:1.4;overflow-wrap:anywhere}.dho .ok svg{flex:0 0 auto;color:#d4af37;margin-top:2px}
.dho .ok b{color:#f3d77a}.dho .ok em{font-style:normal;color:#ffb0a8;display:block;margin-top:2px}
.dho .msg{margin:8px 0 0;font-size:14px;color:#cfc8bb}.dho .msg.bad{color:#ff9a92}
.dhov{position:fixed;inset:0;z-index:2147483000;display:flex;flex-direction:column;overflow-y:auto;overscroll-behavior:contain;background:radial-gradient(circle at 50% -10%,rgba(212,175,55,.2),rgba(11,11,11,0) 60%),#0b0b0b;color:#f5f1e6;padding:calc(env(safe-area-inset-top) + 14px) 16px calc(env(safe-area-inset-bottom) + 18px);font:16px/1.45 Inter,system-ui,sans-serif;box-sizing:border-box}
html.uxT2 .dhov{zoom:1.22}
.dhov *{box-sizing:border-box}
.dhov .in{width:100%;max-width:460px;margin:0 auto}
.dhov .hd{display:flex;justify-content:space-between;gap:10px;align-items:flex-start}
.dhov .hd button{width:48px;min-height:48px;padding:0;flex:0 0 auto}
.dhov .k{display:block;font:700 12px/1.2 Inter,sans-serif;letter-spacing:.14em;color:#d4af37}
.dhov h2{margin:3px 0 0;font:700 26px/1.15 'Space Grotesk',Inter,sans-serif}
.dhov .rg{margin:16px 0 0;padding:18px 14px;border-radius:20px;border:1px solid rgba(212,175,55,.5);background:rgba(212,175,55,.08);text-align:center;font:700 34px/1.1 'Space Grotesk',Inter,sans-serif;color:#f3d77a;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}
.dhov .rg small{display:block;font:600 17px Inter,sans-serif;color:#f5f1e6;margin-top:6px}
.dhov p{margin:12px 0 0;color:#cfc8bb;font-size:15px}
.dhov .lnk{background:none;border:0;min-height:44px;padding:0;color:#f3d77a;text-decoration:underline;text-underline-offset:3px;font:600 15px Inter,sans-serif}
.dhov .grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(72px,1fr));gap:6px;margin:10px 0 0}
.dhov .grid button{min-height:46px;padding:0 4px;border-radius:12px;border:1px solid #333;background:#151515;color:#f5f1e6;font:700 16px 'Space Grotesk',Inter,sans-serif;font-variant-numeric:tabular-nums;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.dhov .grid button[aria-pressed="true"]{border-color:#e5534b;background:rgba(229,83,75,.18);color:#ffb0a8;text-decoration:line-through}
.dhov .grid button.tk{font:600 12.5px ui-monospace,Menlo,monospace}
.dhov .act{position:sticky;bottom:0;margin-top:16px;padding-top:10px;background:linear-gradient(transparent,#0b0b0b 30%);display:flex;flex-direction:column;gap:8px}
.dhov .act button{width:100%;min-height:56px;font-size:17px}
.dhov .act button.red{border:0;background:linear-gradient(160deg,#ffb0a8,#e5534b);color:#1a0705}
.dhov .done{width:150px;height:150px;margin:26px auto 6px;border-radius:50%;display:grid;place-items:center;color:#f3d77a;background:radial-gradient(circle,rgba(212,175,55,.3),rgba(212,175,55,.03) 70%);animation:dhoPop .45s cubic-bezier(.2,1.4,.4,1) both}
.dhov .done.miss{color:#ffb0a8;background:radial-gradient(circle,rgba(229,83,75,.28),rgba(229,83,75,.03) 70%)}
.dhov .bad{color:#ff9a92}
@keyframes dhoPop{from{transform:scale(.6);opacity:0}}
@media (prefers-reduced-motion:reduce){.dhov .done{animation:none}}
`;
const IC={check:'<path d="M5 12.5l4.2 4.2L19 7"/>',qr:'<path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2v2h-2zM18 14h2v2h-2zM14 18h2v2h-2zM18 18h2v2h-2z"/>',box:'<path d="M3 7.5L12 3l9 4.5v9L12 21l-9-4.5z"/><path d="M3 7.5l9 4.5 9-4.5M12 12v9"/>',alert:'<path d="M12 3l9.5 17h-19z"/><path d="M12 10v4M12 17.2v.3"/>',x:'<path d="M6 6l12 12M18 6L6 18"/>'};
const SV=(k,s=18)=>`<svg viewBox="0 0 24 24" width="${s}" height="${s}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${IC[k]}</svg>`;
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const tm=ms=>ms?new Date(ms).toLocaleTimeString('en-US',{timeZone:'America/Phoenix',hour:'numeric',minute:'2-digit'}):'';
const msOf=v=>v&&typeof v==='object'&&v.toMillis?v.toMillis():v&&typeof v==='object'&&v.seconds?v.seconds*1000:+v||0;
const pkTxt=n=>n+' '+(n===1?'package':'packages');
const who=em=>/bryan/i.test(em||'')?'Bryan':/konnor/i.test(em||'')?'Konnor':'the team';
function hashOf(items){const s=items.map(i=>String(i.t)).sort().join('|');let h=0x811c9dc5;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,0x01000193)>>>0}return h.toString(16).padStart(8,'0')}
const HID=/^DAHO-([A-Z]{20})$/;

export function mountHandoff(ctx){let P=ctx.P;const {fs,key,fb}=ctx;
 if(!P||P.gone||!ctx.home)return null;
 if(!document.getElementById('dhoCss')){const s=document.createElement('style');s.id='dhoCss';s.textContent=css;document.head.appendChild(s)}
 const box=document.createElement('section');box.id='dho';box.className='dho';box.hidden=true;box.setAttribute('aria-live','polite');
 const anchor=document.getElementById('today');if(anchor&&anchor.parentElement===ctx.home)anchor.after(box);else ctx.home.prepend(box);
 const st={h:null,r:null,msg:'',bad:false,busy:false,polls:0,ov:null,miss:new Set(),showMiss:false,how:'tap'};
 const toast=m=>{try{window.DX&&DX.toast?DX.toast(m):null}catch(e){}};
 async function load(hid){let h=null,r=null;
  try{if(!hid){const p=await fb.getDoc(fb.doc(fs,'hopend/'+key));if(!p.exists())return{h,r};hid=p.data().hid}
   if(!/^[A-Z]{20}$/.test(hid||''))return{h,r};
   const s=await fb.getDoc(fb.doc(fs,'handoffs/'+hid));if(!s.exists())return{h,r};h={id:hid,...s.data()};
   const x=await fb.getDoc(fb.doc(fs,'handrcpt/'+hid));if(x.exists())r={id:hid,...x.data()}}catch(e){}
  return{h,r}}
 const live=h=>h&&h.driverId===P.driverId&&h.portal===key&&h.date===ctx.today()&&h.status==='pending'&&Date.now()<(+h.exp||0);
 async function check(){const {h,r}=await load();if(h&&h.driverId===P.driverId&&h.date===ctx.today()){st.h=h;st.r=r}else{st.h=null;st.r=null}paint();return !!st.h}
 function paint(){const h=st.h,r=st.r;if(!h||(!r&&!live(h))){box.hidden=true;box.innerHTML='';return}box.hidden=false;
  if(r){const m=(r.missing||[]).length;box.innerHTML=`<span class="k">PACKAGE HANDOFF</span><div class="ok" style="margin-top:6px">${SV(m?'alert':'check',22)}<span><b>Received</b> ${esc(tm(msOf(r.confirmedAt)))} — ${esc(pkTxt(r.count))} ${esc(r.ranges)}${m?`<em>You reported ${m} missing: ${esc(missTxt(r.missing))}. ${esc(who(h.by))} has been told.</em>`:''}</span></div>`;return}
  box.innerHTML=`<span class="k">PACKAGE HANDOFF</span><h3>${esc(who(h.by))} is handing you your packages</h3><p class="rg">${esc(h.ranges)}<small>${esc(pkTxt(h.count))}</small></p>
  <div class="bt">${ctx.scan?`<button type="button" data-dho="scan">${SV('qr',20)}Scan the QR code</button>`:''}<button type="button" class="g" data-dho="confirm">${SV('box',20)}Confirm handoff</button></div>${st.msg?`<p class="msg${st.bad?' bad':''}" role="status">${esc(st.msg)}</p>`:''}`}
 const missTxt=L=>(L||[]).slice(0,8).map(x=>/^[0-9]{1,6}$/.test(x)?'#'+x:'…'+String(x).slice(-6)).join(', ')+((L||[]).length>8?' +'+((L||[]).length-8):'');
 // Full-screen confirm sheet with the exact list.
 function openSheet(how){const h=st.h;if(!h||st.r||!live(h))return;closeSheet();st.how=how;st.miss=new Set();st.showMiss=false;
  const o=document.createElement('div');o.className='dhov';o.setAttribute('role','dialog');o.setAttribute('aria-modal','true');o.setAttribute('aria-labelledby','dhoH');
  st.ov={el:o,prev:document.activeElement};document.documentElement.appendChild(o);paintSheet();
  o.addEventListener('click',onSheet);o.addEventListener('keydown',e=>{if(e.key==='Escape')closeSheet()});
  const b=o.querySelector('[data-dhs=ok]');b&&b.focus({preventScroll:true})}
 function paintSheet(done){const ov=st.ov;if(!ov)return;const h=st.h,r=st.r,items=h.items||[],m=st.miss.size,got=h.count-m;
  if(done&&r){const k=(r.missing||[]).length;ov.el.innerHTML=`<div class="in"><div class="done${k?' miss':''}" aria-hidden="true">${SV(k?'alert':'check',80)}</div><h2 id="dhoH" style="text-align:center">${k?'Receipt sent':'Got them!'}</h2>
   <p style="text-align:center;font-size:17px;color:#f5f1e6"><b style="color:#f3d77a">Received</b> ${esc(tm(msOf(r.confirmedAt)))} — ${esc(pkTxt(r.count))} ${esc(r.ranges)}</p>${k?`<p class="bad" style="text-align:center">Missing: ${esc(missTxt(r.missing))}. ${esc(who(h.by))} sees this right away.</p>`:`<p style="text-align:center">${esc(who(h.by))} sees your receipt right away.</p>`}
   <div class="act"><button type="button" class="g" data-dhs="close">Done</button></div></div>`;return}
  ov.el.innerHTML=`<div class="in"><div class="hd"><div><span class="k">CONFIRM HANDOFF</span><h2 id="dhoH">From ${esc(who(h.by))}</h2></div><button type="button" data-dhs="close" aria-label="Close">${SV('x',22)}</button></div>
  <div class="rg">${esc(h.ranges)}<small>${esc(pkTxt(h.count))}</small></div>
  <p>Check the boxes in your car match this list before you confirm.</p>
  ${st.showMiss?`<p style="color:#f5f1e6"><b>Tap every number you did NOT get.</b></p><div class="grid" role="group" aria-label="Packages">${items.map(i=>{const v=i.n||i.t;return`<button type="button" class="${i.n?'':'tk'}" data-dhm="${esc(v)}" aria-pressed="${st.miss.has(v)}" aria-label="${i.n?'#'+esc(i.n):esc(i.t)}">${i.n?'#'+esc(i.n):'…'+esc(i.t.slice(-6))}</button>`}).join('')}</div>`:`<button type="button" class="lnk" data-dhs="miss">Something missing?</button>`}
  ${st.msg?`<p class="${st.bad?'bad':''}" role="status">${esc(st.msg)}</p>`:''}
  <div class="act">${m?`<button type="button" class="red" data-dhs="ok"${st.busy?' disabled':''}>${st.busy?'Sending…':`Confirm ${got} · report ${m} missing`}</button>`:`<button type="button" class="g" data-dhs="ok"${st.busy?' disabled':''}>${st.busy?'Sending…':`I have all ${h.count}`}</button>`}</div></div>`}
 function closeSheet(){const ov=st.ov;if(!ov)return;st.ov=null;ov.el.remove();st.msg='';st.bad=false;try{ov.prev&&document.contains(ov.prev)&&ov.prev.focus({preventScroll:true})}catch(e){}paint()}
 async function onSheet(e){const b=e.target.closest('[data-dhs],[data-dhm]');if(!b)return;
  if(b.dataset.dhm!=null){const v=b.dataset.dhm;st.miss.has(v)?st.miss.delete(v):st.miss.add(v);paintSheet();const n=st.ov&&st.ov.el.querySelector(`[data-dhm="${CSS.escape(v)}"]`);n&&n.focus({preventScroll:true});return}
  const a=b.dataset.dhs;if(a==='close')return closeSheet();if(a==='miss'){st.showMiss=true;paintSheet();return}
  if(a==='ok'){if(ctx.readOnly){toast('View only');st.msg='View only — this is the driver\'s page.';st.bad=true;paintSheet();return}if(st.busy)return;await confirm()}}
 async function confirm(){const h=st.h;if(!live(h)){st.msg='This handoff has ended. Ask for a new code.';st.bad=true;paintSheet();return}
  const items=h.items||[],hash=hashOf(items);if(hash!==h.hash||items.length!==h.count){st.msg='This list doesn\'t match. Ask for a new code.';st.bad=true;paintSheet();return}
  st.busy=true;st.msg='';paintSheet();
  const v={handoffId:h.id,driverId:P.driverId,portal:key,date:h.date,hash:h.hash,count:h.count,ranges:h.ranges,missing:[...st.miss].slice(0,200),how:st.how,confirmedAt:fb.serverTimestamp(),ua:String(navigator.userAgent||'').slice(0,300)};
  try{await fb.setDoc(fb.doc(fs,'handrcpt/'+h.id),v);st.r={id:h.id,...v,confirmedAt:Date.now()};st.busy=false;try{navigator.vibrate&&navigator.vibrate(40)}catch(x){}paintSheet(true);paint()}
  catch(x){st.busy=false;const {r}=await load(h.id);if(r){st.r=r;paintSheet(true);paint();return}
   st.msg=navigator.onLine===false?'No signal. Try again when you\'re back online.':/permission/i.test(String(x&&(x.code||x.message)))?'This handoff can\'t be confirmed anymore. Ask for a new code.':'It didn\'t send. Try again.';st.bad=true;paintSheet()}}
 // A scanned QR (from the pick scanner or the load-out scanner).
 async function code(raw){const t=String(raw||'').toUpperCase().replace(/[^A-Z0-9-]/g,''),m=t.match(HID);
  if(!m){st.msg='That isn\'t a handoff code. Scan the QR on Konnor\'s or Bryan\'s phone.';st.bad=true;paint();return false}
  const {h,r}=await load(m[1]);
  if(!h||h.driverId!==P.driverId||h.portal!==key){st.msg='That handoff is for another driver.';st.bad=true;paint();return false}
  st.h=h;st.r=r;st.msg='';st.bad=false;paint();
  if(r){toast('Already confirmed');return true}
  if(!live(h)){st.msg='That handoff has ended. Ask for a new code.';st.bad=true;paint();return false}
  openSheet('scan');return true}
 box.addEventListener('click',e=>{const b=e.target.closest('[data-dho]');if(!b)return;const a=b.dataset.dho;
  if(a==='confirm')return openSheet('tap');
  if(a==='scan'&&ctx.scan){st.msg='';ctx.scan(t=>code(t))}});
 // Light polling only while packages are assigned today and nothing is confirmed yet (keeps reads low on the free plan).
 const want=()=>P&&!P.gone&&P.crew!==false&&(P.pkgs||[]).length&&!st.r&&!document.hidden;
 const tick=setInterval(()=>{if(want()&&st.polls++<60)check()},30000);
 const vis=()=>{if(!document.hidden&&P&&!P.gone&&!st.r)check()};document.addEventListener('visibilitychange',vis);
 const api={code,check,refresh(p){if(p)P=p;if(P.gone){box.remove();clearInterval(tick);return}check()},open:()=>openSheet('tap'),get state(){return st},el:box};
 window.DRVHO=api;check();return api}

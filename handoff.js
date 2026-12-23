// Package handoff receipts (main app add-on). Konnor/Bryan tap "Hand off to Rudy" on the Assign page (or in the full-screen pick list):
// a full-screen QR code holds a one-time handoff id. Rudy scans it from his driver page (or taps "Confirm handoff" there), sees the exact
// list "#500–540 (41 packages)", and confirms. His page writes a write-once receipt the team can't fake or edit.
// Records:
//   handoffs/{hid}  team writes  {hid,driverId,portal,date,items:[{t,n}],count,hash,ranges,status:'pending'|'cancelled'|'replaced'|'expired',by,at,exp,upd?}
//   hopend/{portal} team writes  {hid,date,at}  (pointer so the driver page finds today's pending handoff by its own link)
//   handrcpt/{hid}  driver writes once {handoffId,driverId,portal,date,hash,count,ranges,missing:[..],how:'scan'|'tap',confirmedAt,ua}
// hid = 20 random capital letters (no digits, so no scanner mistakes it for a tracking number). QR text: DAHO-<hid>.
// Blacklisted drivers never get a handoff. Pending handoffs stop working at midnight Phoenix time (exp), enforced by the rules.
(function(){'use strict';
if(window.DAHANDOFF)return;
const FS='https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
const QRLIB=['vendor/qrcode.js?v=1','https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.js'];
const A=()=>window.DA,S=()=>window.DA.S,E=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const $=s=>document.querySelector(s);
const X={started:false,ho:[],rc:[],ov:null,seen:null,qr:null,wl:null};
const today=()=>A().today();
const me=()=>{const u=A().user;return (u&&u.email)||''};
const who=em=>/bryan/i.test(em||'')?'Bryan':/konnor/i.test(em||'')?'Konnor':'the team';
const drv=id=>(S().drivers||[]).find(d=>d.id===id);
const isBL=id=>{const d=drv(id);return !!(d&&d.status==='Blacklisted')};
function dShort(id){const d=drv(id);if(!d)return 'Driver';const p=String(d.name||'').trim().split(/\s+/);return p.length>1?p[0]+' '+p[p.length-1][0].toUpperCase()+'.':p[0]}
const dFirst=id=>{const d=drv(id);return d?String(d.name||'').split(' ')[0]:'Driver'};
const tm=ms=>ms?new Date(ms).toLocaleTimeString('en-US',{timeZone:'America/Phoenix',hour:'numeric',minute:'2-digit'}):'';
const ms=v=>v&&typeof v==='object'&&v.toMillis?v.toMillis():v&&typeof v==='object'&&v.seconds?v.seconds*1000:+v||0;
const IC={check:'<path d="M5 12.5l4.2 4.2L19 7"/>',qr:'<path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2v2h-2zM18 14h2v2h-2zM14 18h2v2h-2zM18 18h2v2h-2z"/>',alert:'<path d="M12 3l9.5 17h-19z"/><path d="M12 10v4M12 17.2v.3"/>',clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',x:'<path d="M6 6l12 12M18 6L6 18"/>'};
const SV=(k,s=18)=>`<svg viewBox="0 0 24 24" width="${s}" height="${s}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${IC[k]}</svg>`;

// ---------- shared helpers (same math on the driver page: drvhandoff.js) ----------
// Numbers as runs: [500..540] -> "#500–540"; gaps -> "#500–510, #512–540"; packages without a number are counted after.
function rangesOf(items){const n=[...new Set(items.map(i=>String(i.n||'')).filter(x=>/^[0-9]{1,6}$/.test(x)).map(Number))].sort((a,b)=>a-b),R=[];
 n.forEach(x=>{const r=R[R.length-1];if(r&&x===r[1]+1)r[1]=x;else R.push([x,x])});const none=items.filter(i=>!/^[0-9]{1,6}$/.test(String(i.n||''))).length;
 const s=R.map(([a,b])=>a===b?'#'+a:'#'+a+'–'+b).join(', ');return (s+(none?(s?' + ':'')+none+' without a number':'')).slice(0,300)}
// FNV-1a of the sorted tracking numbers: both sides compute it, the receipt must repeat it exactly.
function hashOf(items){const s=items.map(i=>String(i.t)).sort().join('|');let h=0x811c9dc5;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,0x01000193)>>>0}return h.toString(16).padStart(8,'0')}
// End of the Phoenix day (Arizona has no daylight saving: midnight = 07:00 UTC next day).
function expOf(dt){const [y,m,d]=dt.split('-').map(Number);return Date.UTC(y,m-1,d+1,7,0,0)}
function newId(){const L='ABCDEFGHJKLMNPQRSTUVWXYZ',a=new Uint32Array(20);crypto.getRandomValues(a);return [...a].map(x=>L[x%L.length]).join('')}
const pkTxt=n=>n+' '+(n===1?'package':'packages');

// ---------- data ----------
function dayIntake(dt){const r=(S().intake||[]).find(x=>x.id===dt);return r&&r.pk||{}}
function itemsFor(id,dt){return Object.entries(dayIntake(dt)).filter(([t,v])=>v&&v.d===id&&!v.np).map(([t,v])=>({t,n:/^[0-9]{1,6}$/.test(String(v.num||''))?String(v.num):''}))
 .sort((a,b)=>(a.n&&b.n)?(+a.n-+b.n)||a.t.localeCompare(b.t):a.n?-1:b.n?1:a.t.localeCompare(b.t))}
const rcOf=hid=>X.rc.find(r=>r.id===hid);
function hoFor(id,dt){return X.ho.filter(h=>h.driverId===id&&h.date===dt).sort((a,b)=>(b.at||0)-(a.at||0))}
// Latest receipt today for a driver (with its handoff).
function receiptFor(id,dt){dt=dt||today();const L=X.rc.filter(r=>r.driverId===id&&r.date===dt).sort((a,b)=>ms(b.confirmedAt)-ms(a.confirmedAt));return L[0]||null}
function receiptsOn(dt){return X.rc.filter(r=>r.date===dt).sort((a,b)=>ms(a.confirmedAt)-ms(b.confirmedAt))}
function line(r){const got=r.count-(r.missing||[]).length;return `Received by ${dShort(r.driverId)} ${tm(ms(r.confirmedAt))} — ${pkTxt(r.count)} ${r.ranges}`.replace(/ $/,'')+((r.missing||[]).length?` · ${got} of ${r.count}, missing ${missTxt(r.missing)}`:'')}
const missTxt=L=>(L||[]).slice(0,6).map(x=>/^[0-9]{1,6}$/.test(x)?'#'+x:'…'+String(x).slice(-6)).join(', ')+((L||[]).length>6?' +'+((L||[]).length-6):'');
function rcHtml(r,big){const m=(r.missing||[]).length;
 return `<div class="horc${m?' miss':''}${big?' big':''}" data-horc="${E(r.id)}"><span class="hoic">${SV(m?'alert':'check',big?22:16)}</span><span><b>Received</b> by ${E(dShort(r.driverId))} ${E(tm(ms(r.confirmedAt)))} — ${E(pkTxt(r.count))} ${E(r.ranges)}${m?`<br><em>${E(dFirst(r.driverId))} says ${m===1?'this one is':'these are'} missing: ${E(missTxt(r.missing))} (${r.count-m} of ${r.count} received)</em>`:''}</span></div>`}

// ---------- package timeline / dispute evidence ----------
// events(tracking) -> [{at,dt,x,drv,bad?}] for pkgs.js timeline() and disputes.js history().
function events(t){t=String(t||'').toUpperCase();const out=[];
 X.ho.forEach(h=>{const it=(h.items||[]).find(i=>i.t===t);if(!it)return;const r=rcOf(h.id);if(!r)return;
  const miss=(r.missing||[]).some(x=>x===t||(it.n&&x===it.n));
  out.push({at:ms(r.confirmedAt),dt:h.date,drv:h.driverId,x:`Handed to ${dShort(h.driverId)} — receipt confirmed on their phone ${tm(ms(r.confirmedAt))} (${pkTxt(r.count)} ${r.ranges})`});
  if(miss)out.push({at:ms(r.confirmedAt)+1,dt:h.date,drv:h.driverId,bad:1,x:`${dShort(h.driverId)} said it was missing at the handoff`})});
 return out}

// ---------- writes ----------
async function create(id){const dt=today(),d=drv(id);
 if(!d||isBL(id))return null;
 if(!d.portal){toast(`${dFirst(id)} doesn't have a driver page link yet. Send it from their profile first.`);return null}
 const items=itemsFor(id,dt);if(!items.length){toast(`No packages assigned to ${dFirst(id)} today yet.`);return null}
 const hash=hashOf(items),prev=hoFor(id,dt);
 const same=prev.find(h=>h.hash===hash&&(h.status==='pending'||rcOf(h.id)));if(same)return same;
 const now=Date.now(),hid=newId(),h={hid,driverId:id,portal:d.portal,date:dt,items:items.slice(0,800),count:Math.min(800,items.length),hash,ranges:rangesOf(items),status:'pending',by:me(),at:now,exp:expOf(dt)};
 try{for(const p of prev.filter(x=>x.status==='pending'&&!rcOf(x.id)))await A().merge('handoffs/'+p.id,{status:'replaced',upd:now});
  await A().setDoc('handoffs/'+hid,h);await A().setDoc('hopend/'+d.portal,{hid,date:dt,at:now})}
 catch(e){toast('Not saved. Check your connection.');return null}
 const o={id:hid,...h};if(!X.ho.some(x=>x.id===hid))X.ho.push(o);return o}
async function cancel(hid){const h=X.ho.find(x=>x.id===hid);if(!h||rcOf(hid))return false;try{await A().merge('handoffs/'+hid,{status:'cancelled',upd:Date.now()});h.status='cancelled';return true}catch(e){toast('Not saved. Check your connection.');return false}}
// Yesterday's (and older) pending handoffs are marked expired once (the rules already refuse them after midnight).
async function expireOld(){const t=today();for(const h of X.ho.filter(x=>x.status==='pending'&&x.date<t&&!rcOf(x.id)).slice(0,30)){try{await A().merge('handoffs/'+h.id,{status:'expired',upd:Date.now()});h.status='expired'}catch(e){}}}
function toast(m){try{A().toast(m)}catch(e){}}

// ---------- QR ----------
let qrP=null;
function loadQR(){if(window.qrcode)return Promise.resolve(window.qrcode);if(qrP)return qrP;
 qrP=QRLIB.reduce((p,src)=>p.catch(()=>new Promise((ok,no)=>{const s=document.createElement('script');s.src=src;s.async=true;s.onload=()=>window.qrcode?ok(window.qrcode):no();s.onerror=()=>{s.remove();no()};document.head.appendChild(s)})),Promise.reject()).catch(()=>{qrP=null;throw new Error('qr')});return qrP}
function qrSvg(text){const q=window.qrcode(0,'M');q.addData(text);q.make();const n=q.getModuleCount(),Q=4,N=n+Q*2;let d='';
 for(let r=0;r<n;r++)for(let c=0;c<n;c++)if(q.isDark(r,c))d+=`M${c+Q} ${r+Q}h1v1h-1z`;
 return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${N} ${N}" shape-rendering="crispEdges" role="img" aria-label="Handoff QR code"><rect width="${N}" height="${N}" fill="#fff"/><path d="${d}" fill="#000"/></svg>`}

// ---------- full-screen handoff ----------
const STYLE=`
.hoov{position:fixed;inset:0;z-index:2147482000;display:flex;flex-direction:column;align-items:center;justify-content:flex-start;overflow-y:auto;overscroll-behavior:contain;padding:calc(env(safe-area-inset-top) + 14px) 16px calc(env(safe-area-inset-bottom) + 18px);background:radial-gradient(circle at 50% -10%,rgba(212,175,55,.22),rgba(11,11,11,0) 60%),#0b0b0b;color:#f5f1e6;font:16px/1.45 Inter,system-ui,sans-serif;box-sizing:border-box}
html.uxT2 .hoov{zoom:1.22}
.hoov *{box-sizing:border-box}
.hoov .hohd{width:100%;max-width:440px;display:flex;align-items:flex-start;justify-content:space-between;gap:10px}
.hoov .hokick{display:block;font:700 12px/1.2 Inter,sans-serif;letter-spacing:.14em;color:#d4af37}
.hoov h2{margin:2px 0 0;font:700 28px/1.1 'Space Grotesk',Inter,sans-serif;overflow-wrap:anywhere}
.hoov .hox{flex:0 0 auto;width:48px;height:48px;border-radius:14px;border:1px solid rgba(212,175,55,.5);background:rgba(0,0,0,.4);color:#f3d77a;display:grid;place-items:center;cursor:pointer}
.hoov .hoqr{width:min(100%,340px);aspect-ratio:1;margin:16px auto 10px;border-radius:22px;background:#fff;padding:10px;box-shadow:0 0 0 1px rgba(212,175,55,.6),0 18px 50px rgba(0,0,0,.6),0 0 60px rgba(212,175,55,.25);display:grid;place-items:center}
.hoov .hoqr svg{width:100%;height:100%;display:block}
.hoov .hoqr.noqr{background:#141414;color:#f5f1e6;text-align:center;padding:18px;font-size:15px}
.hoov .hoqr.noqr b{display:block;font:700 22px/1.3 ui-monospace,Menlo,monospace;letter-spacing:.06em;color:#f3d77a;margin-top:8px;overflow-wrap:anywhere}
.hoov .horng{margin:4px 0 0;text-align:center;font:700 30px/1.15 'Space Grotesk',Inter,sans-serif;color:#f3d77a;font-variant-numeric:tabular-nums;overflow-wrap:anywhere;max-width:440px}
.hoov .horng small{display:block;font:600 16px Inter,sans-serif;color:#cfc8bb;margin-top:4px}
.hoov .hostat{margin:12px 0 0;max-width:440px;text-align:center;color:#cfc8bb;font-size:15px}
.hoov .hostat .dot{display:inline-block;width:9px;height:9px;border-radius:50%;background:#d4af37;margin-right:8px;vertical-align:middle;animation:hoPulse 1.4s ease-in-out infinite}
.hoov .hobtns{display:flex;gap:10px;width:100%;max-width:440px;margin-top:18px}
.hoov .hobtns button{flex:1;min-height:52px;border-radius:16px;font:700 16px Inter,sans-serif;cursor:pointer;border:1px solid #3a3a3a;background:#1a1a1a;color:#f5f1e6}
.hoov .hobtns button.gold{border:0;background:linear-gradient(160deg,#f3d77a,#d4af37 55%,#b8901f);color:#0b0b0b}
.hoov .hodone{width:min(100%,340px);aspect-ratio:1;margin:16px auto 10px;border-radius:50%;display:grid;place-items:center;background:radial-gradient(circle,rgba(212,175,55,.28),rgba(212,175,55,.04) 70%);color:#f3d77a;animation:hoPop .45s cubic-bezier(.2,1.4,.4,1) both}
.hoov .hodone.miss{color:#ffb0a8;background:radial-gradient(circle,rgba(229,83,75,.25),rgba(229,83,75,.03) 70%)}
.hoov .hodone svg{width:46%;height:46%;stroke-width:2.4}
.horc{display:flex;gap:10px;align-items:flex-start;padding:10px 12px;border-radius:14px;border:1px solid rgba(212,175,55,.45);background:rgba(212,175,55,.08);font-size:15px;line-height:1.35;margin:0 0 8px;overflow-wrap:anywhere}
.horc b{color:#f3d77a}.horc .hoic{flex:0 0 auto;color:#d4af37;display:inline-flex;margin-top:1px}
.horc.miss{border-color:rgba(229,83,75,.6);background:rgba(229,83,75,.1)}.horc.miss .hoic{color:#ff9a92}.horc em{font-style:normal;color:#ffb0a8;font-weight:600}
.horc.big{font-size:17px;max-width:440px;margin:4px auto 0}
.hobar{margin:0 0 10px}
.hobar .hobtn{display:flex;align-items:center;justify-content:center;gap:10px;width:100%;min-height:56px;border:0;border-radius:16px;background:linear-gradient(160deg,#f3d77a,#d4af37 55%,#b8901f);color:#0b0b0b;font:700 17px 'Space Grotesk',Inter,sans-serif;cursor:pointer;box-shadow:0 6px 22px rgba(212,175,55,.22)}
.hobar .hobtn small{font:600 13.5px Inter,sans-serif;opacity:.8}
.hobar .hopend{display:flex;align-items:center;gap:8px;color:#cfc8bb;font-size:14px;margin:8px 2px 0}
.hobar .hopend button{margin-left:auto;min-height:40px;border-radius:12px;border:1px solid #3a3a3a;background:#161616;color:#f3d77a;font:600 14px Inter,sans-serif;padding:0 12px;cursor:pointer}
.hobar .hotl{margin:8px 0 0}.hobar .hotl summary{cursor:pointer;color:#a8a29a;font-size:14px;min-height:40px;display:flex;align-items:center}
.hochip{display:inline-flex;align-items:center;gap:5px;margin:6px 0 0;padding:4px 10px;border-radius:999px;border:1px solid rgba(212,175,55,.5);background:rgba(212,175,55,.1);color:#f3d77a;font:600 12.5px Inter,sans-serif;white-space:nowrap;max-width:100%;overflow:hidden;text-overflow:ellipsis}
.hochip.miss{border-color:rgba(229,83,75,.6);background:rgba(229,83,75,.1);color:#ffb0a8}
.dapk-top .dapk-ho{flex:0 0 auto;min-height:48px;padding:0 14px;border-radius:12px;border:2px solid #d4af37;background:transparent;color:#f3d77a;font-size:15px;font-weight:800;cursor:pointer;display:inline-flex;align-items:center;gap:6px}
.hoprof h3{margin:0 0 8px}
@keyframes hoPulse{50%{opacity:.25}}@keyframes hoPop{from{transform:scale(.6);opacity:0}}
@media (prefers-reduced-motion:reduce){.hoov .hostat .dot,.hoov .hodone{animation:none}}
`;
function css(){if(!document.getElementById('hoCss')){const s=document.createElement('style');s.id='hoCss';s.textContent=STYLE;document.head.appendChild(s)}}
async function open(id){if(!id||/^own:/.test(id)||isBL(id))return null;css();const h=await create(id);if(!h)return null;show(h);return h.id}
function show(h){close(true);const o=document.createElement('div');o.className='hoov';o.setAttribute('role','dialog');o.setAttribute('aria-modal','true');o.setAttribute('aria-labelledby','hoH');o.dataset.hid=h.id;
 X.ov={el:o,hid:h.id,prevFocus:document.activeElement};document.documentElement.appendChild(o);paintOv();
 o.addEventListener('click',async e=>{const b=e.target.closest('[data-hoov]');if(!b)return;const a=b.dataset.hoov;
  if(a==='close')return close();
  if(a==='cancel'){if(await cancel(h.id)){toast('Handoff cancelled');close();render()}}});
 o.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();close()}});
 try{navigator.wakeLock&&navigator.wakeLock.request('screen').then(l=>{X.wl=l},()=>{})}catch(e){}
 const f=o.querySelector('[data-hoov=close]');f&&f.focus({preventScroll:true});
 if(!window.qrcode)loadQR().then(()=>{if(X.ov&&X.ov.hid===h.id)paintOv()},()=>{if(X.ov&&X.ov.hid===h.id){X.qr='fail';paintOv()}})}
function paintOv(){const ov=X.ov;if(!ov)return;const h=X.ho.find(x=>x.id===ov.hid);if(!h)return;const r=rcOf(h.id),fn=E(dFirst(h.driverId)),m=r&&(r.missing||[]).length;
 const qr=window.qrcode?`<div class="hoqr">${qrSvg('DAHO-'+h.id)}</div>`:X.qr==='fail'?`<div class="hoqr noqr"><div>The QR code didn't load.<br>${fn} can tap <b style="font:inherit;color:#f3d77a;display:inline">Confirm handoff</b> on their page. Code:<b>${E(h.id.replace(/(.{5})/g,'$1 ').trim())}</b></div></div>`:`<div class="hoqr noqr"><div>Making the code…</div></div>`;
 ov.el.innerHTML=`<div class="hohd"><div><span class="hokick">${r?'HANDOFF RECEIPT':'HAND OFF PACKAGES'}</span><h2 id="hoH">${r?'Received':'Hand off to '+E(dShort(h.driverId))}</h2></div><button type="button" class="hox" data-hoov="close" aria-label="Close">${SV('x',22)}</button></div>
 ${r?`<div class="hodone${m?' miss':''}" aria-hidden="true">${SV(m?'alert':'check',120)}</div>${rcHtml(r,1)}`:`${qr}<p class="horng">${E(h.ranges||'')}<small>${E(pkTxt(h.count))}</small></p>
 <p class="hostat" role="status"><span class="dot"></span>${h.status==='pending'?`Waiting for ${fn} to scan this from their driver page. Or ${fn} can tap <b>Confirm handoff</b> on their page.`:h.status==='cancelled'?'This handoff was cancelled.':'This handoff is no longer active.'}</p>`}
 <div class="hobtns">${r?`<button type="button" class="gold" data-hoov="close">Done</button>`:`<button type="button" data-hoov="cancel">Cancel handoff</button><button type="button" class="gold" data-hoov="close">Close</button>`}</div>`}
function close(silent){const ov=X.ov;if(!ov)return;X.ov=null;ov.el.remove();try{X.wl&&X.wl.release()}catch(e){}X.wl=null;if(!silent&&ov.prevFocus&&document.contains(ov.prevFocus))try{ov.prevFocus.focus({preventScroll:true})}catch(e){}}

// ---------- Assign page bar ----------
function selDriver(){const st=window.DAASSIGN&&DAASSIGN.state;if(!st)return '';const id=st.mode==='tap'&&st.src&&st.src!=='un'&&st.src!=='np'?st.src:st.sel;return id&&!/^own:/.test(id)&&drv(id)&&!isBL(id)?id:''}
function barHtml(){const dt=today(),id=selDriver(),R=receiptsOn(dt);let h='';
 if(id){const items=itemsFor(id,dt),hs=hoFor(id,dt),cur=hs[0],r=receiptFor(id,dt),hash=items.length?hashOf(items):'';
  if(r&&r.hash===hash)h+=rcHtml(r);
  else if(items.length)h+=`<button type="button" class="hobtn" data-hoopen="${E(id)}">${SV('qr',22)} Hand off to ${E(dShort(id))} <small>${E(pkTxt(items.length))}</small></button>`+
   (r?`<p class="hopend">${SV('alert',16)} ${E(dFirst(id))}'s list changed since their last receipt. Hand off again for the new list.</p>`:'')+
   (cur&&cur.status==='pending'&&!rcOf(cur.id)?`<p class="hopend">${SV('clock',16)} Waiting for ${E(dFirst(id))} to confirm (${E(tm(cur.at))})${cur.hash!==hash?' · list changed':''}<button type="button" data-hoshow="${E(cur.id)}">Show code</button></p>`:'')}
 const others=R.filter(r=>r.driverId!==id);
 if(others.length)h+=`<details class="hotl"${others.some(r=>(r.missing||[]).length)?' open':''}><summary>${id?'Other handoffs today':'Today\'s handoff receipts'} (${others.length})</summary>${others.slice(-12).reverse().map(r=>rcHtml(r)).join('')}</details>`;
 return h}
function render(){if(!window.DA||!A().S||!A().S.loaded)return;try{const v=A().view;if(v==='assign')assignBar();if(v==='drivers')driverChips();if(v==='profile')profile()}catch(e){console.error('handoff',e)}if(X.ov)paintOv()}
let mo=null;
function assignBar(){const root=$('#asRoot .asmain');if(!root)return;css();let b=$('#hoBar');if(!b){b=document.createElement('div');b.id='hoBar';b.className='hobar';const f=$('#asFlash');if(f)f.after(b);else root.prepend(b)}
 const h=barHtml();if(b.dataset.sig!==h){b.innerHTML=h;b.dataset.sig=h}b.hidden=!h;
 const chips=$('#asChips');if(chips&&(!mo||mo.el!==chips)){if(mo)mo.o.disconnect();const o=new MutationObserver(()=>{clearTimeout(mo.t);mo.t=setTimeout(assignBar,30)});o.observe(chips,{childList:true,subtree:true,attributes:true,attributeFilter:['aria-pressed']});mo={el:chips,o,t:0}}}
function driverChips(){const dt=today();document.querySelectorAll('#driverCards a.dl[href^="#driver/"]').forEach(a=>{const id=decodeURIComponent(a.getAttribute('href').slice(8)),r=receiptFor(id,dt),host=a.parentElement;let c=host.querySelector('.hochip');
 if(!r){if(c)c.remove();return}css();const m=(r.missing||[]).length,t=`Received ${tm(ms(r.confirmedAt))} · ${r.count}${m?' · '+m+' missing':''}`;
 if(!c){c=document.createElement('span');c.className='hochip';host.appendChild(c)}c.classList.toggle('miss',!!m);const h=SV(m?'alert':'check',13)+E(t);if(c.innerHTML!==h)c.innerHTML=h;c.title=line(r)})}
function profile(){const id=decodeURIComponent((location.hash||'').replace(/^#driver\//,''));if(!id||!drv(id))return;const box=A().section('profile',{owner:'ho'});css();
 const L=X.rc.filter(r=>r.driverId===id).sort((a,b)=>ms(b.confirmedAt)-ms(a.confirmedAt)).slice(0,5),pend=hoFor(id,today()).find(h=>h.status==='pending'&&!rcOf(h.id));
 const h=L.length||pend?`<div class="card hoprof"><h3>Package handoffs</h3>${pend?`<p class="note" style="margin:0 0 8px">Waiting for ${E(dFirst(id))} to confirm today's handoff (${E(pkTxt(pend.count))} ${E(pend.ranges)}).</p>`:''}${L.map(r=>`${r.date!==today()?`<p class="note" style="margin:6px 0 2px">${E(A().nice?A().nice(r.date):r.date)}</p>`:''}${rcHtml(r)}`).join('')}</div>`:'';
 if(box.dataset.sig!==h){box.innerHTML=h;box.dataset.sig=h}}

// "Hand off" button in the full-screen pick list when it shows a driver's packages.
function wrapPick(){const P=window.DAPICK;if(!P||P.__ho)return;const o=P.open;P.open=function(opts){o.apply(this,arguments);try{const st=window.DAASSIGN&&DAASSIGN.state,id=st&&st.src;if(!id||id==='un'||id==='np'||/^own:/.test(id)||isBL(id)||!drv(id))return;
 const top=document.querySelector('.dapk .dapk-top');if(!top||top.querySelector('.dapk-ho'))return;css();const b=document.createElement('button');b.type='button';b.className='dapk-ho';b.innerHTML=SV('qr',18)+'Hand off';b.setAttribute('aria-label','Hand off to '+dShort(id));
 b.addEventListener('click',e=>{e.stopPropagation();P.close();open(id)});top.insertBefore(b,top.querySelector('.dapk-exit'))}catch(e){}};P.__ho=1}

document.addEventListener('click',e=>{const b=e.target.closest('#hoBar [data-hoopen],#hoBar [data-hoshow]');if(!b)return;e.preventDefault();
 if(b.dataset.hoopen)open(b.dataset.hoopen);else{const h=X.ho.find(x=>x.id===b.dataset.hoshow);if(h){css();show(h)}}});

// ---------- alerts (missing at handoff) ----------
function alerts(){if(!X.started)return[];return receiptsOn(today()).filter(r=>(r.missing||[]).length).map(r=>({cat:'Packages',hot:true,html:`<strong>${E(dShort(r.driverId))}</strong> says ${E(missTxt(r.missing))} ${r.missing.length===1?'is':'are'} missing from today's handoff (${r.count-r.missing.length} of ${r.count} received). <a href="#assign">Open Assign</a>`}))}

// ---------- watch ----------
let tries=0;
async function start(){if(X.started)return;const da=A();if(!da||!da.S||!da.S.loaded||!da.user||!da.section){if(tries++<120)setTimeout(start,500);return}X.started=true;
 try{const M=await import(FS),fs=M.getFirestore(),from=da.addDays(today(),-30);
  // A listener refused before sign-in finishes is retried a few times.
  const sub=(c,fn,n=0)=>M.onSnapshot(M.query(M.collection(fs,c),M.where('date','>=',from)),q=>{fn(q.docs.map(d=>({id:d.id,...d.data()})));render();try{da.alertsRefresh&&da.alertsRefresh()}catch(e){}},()=>{if(n<6)setTimeout(()=>sub(c,fn,n+1),1500*(n+1))});
  sub('handoffs',L=>{X.ho=L;expireOld()});
  sub('handrcpt',L=>{const fresh=X.seen?L.filter(r=>!X.seen.has(r.id)&&r.date===today()):[];X.rc=L;X.seen=new Set(L.map(r=>r.id));
   fresh.forEach(r=>{const m=(r.missing||[]).length;toast(m?`${dShort(r.driverId)} received ${r.count-m} of ${r.count} — ${missTxt(r.missing)} missing`:`${dShort(r.driverId)} received ${pkTxt(r.count)}`)})})}
 catch(e){console.error('handoff watch',e)}
 wrapPick();render()}
(window.DA_RENDER=window.DA_RENDER||[]).push(v=>{start();wrapPick();render()});
(window.DA_ALERTS=window.DA_ALERTS||[]).push(alerts);
window.DAHANDOFF={open,create,cancel,show:hid=>{const h=X.ho.find(x=>x.id===hid);if(h){css();show(h)}},close,events,receiptFor,receiptsOn,line,rangesOf,hashOf,expOf,itemsFor,render,state:X};
setTimeout(start,0);
})();

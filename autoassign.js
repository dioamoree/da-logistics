// One-tap auto-assign (Assign page). Splits today's unassigned packages between today's confirmed drivers in consecutive
// handwritten-number order: lowest numbers to the earliest pickup, each driver gets one unbroken block.
// Block size = each driver's recent pace (packages per worked day, last 14 days) as a share of what's here; no history for
// anyone = an even split. Capped by the new-driver cap (DA_ONB.capInfo, default 50 for the first 3 days) and an optional
// per-driver max (kept on this device). Preview first: nudge with − / +, drag the boundary between two drivers, leave a
// driver out. Confirm writes exactly like assign.js "Split in order": intake/<date>.pk[t] = {...pk, d, as, aby, np:null},
// one merge. Packages that got assigned meanwhile are never overwritten. Undo for 30 seconds.
// Blacklisted drivers are never offered packages. Packages marked "Not picked up by us" (np) are left out.
// window.DAAUTO = {plan, open, close, confirm, undo, state}
(function(){'use strict';
const A=()=>window.DA,S=()=>window.DA.S,E=s=>window.DA.esc(String(s==null?'':s));
const OWN=new Set(['own:konnor','own:bryan']);
const NEW_CAP=50,NEW_DAYS=3,UNDO_MS=30000;
const me=()=>{const u=A().user;return (u&&u.email)||''};
const today=()=>A().today();
const st={open:false,dt:'',ex:new Set(),counts:null,max:{},undo:null,busy:false,drag:null};
try{st.max=JSON.parse(localStorage.getItem('aa:max')||'{}')||{}}catch(e){st.max={}}
const saveMax=()=>{try{localStorage.setItem('aa:max',JSON.stringify(st.max))}catch(e){}};

const drv=id=>(S().drivers||[]).find(d=>d.id===id);
const isBL=id=>{const d=drv(id);return !!d&&(A().isBL?A().isBL(d):d.status==='Blacklisted')};
const first=id=>{const d=drv(id);return d?String(d.name).split(' ')[0]:'?'};
const pk12=p=>{if(!p)return'';const [h,m]=String(p).split(':').map(Number);if(isNaN(h))return'';return (h%12||12)+(m?':'+String(m).padStart(2,'0'):'')+(h<12?' AM':' PM')};
function intakeOf(dt){const r=(S().intake||[]).find(x=>x.id===dt),o={};if(r&&r.pk)for(const [t,v] of Object.entries(r.pk))if(v)o[t]=v;return o}
const isUn=v=>!!v&&!v.d&&!v.np;
const numOf=v=>v&&/^[0-9]{1,6}$/.test(String(v.num||''))?+v.num:null;
function npNums(dt){const r=(S().intake||[]).find(x=>x.id===dt),s=new Set();if(r&&r.nopick)Object.entries(r.nopick).forEach(([n,v])=>{if(v&&v.np)s.add(String(n))});
 Object.values(intakeOf(dt)).forEach(v=>{if(v.np&&v.num)s.add(String(v.num))});return s}

// Today's unassigned packages in the order they're handed out: numbered lowest first, then the ones without a number.
function packages(dt){return Object.entries(intakeOf(dt)).filter(([,v])=>isUn(v)).sort((a,b)=>{const x=numOf(a[1]),y=numOf(b[1]);
 return (x!=null&&y!=null)?(x-y)||a[0].localeCompare(b[0]):x!=null?-1:y!=null?1:a[0].localeCompare(b[0])})}
// Drivers confirmed for today: said Yes (yesterday's "working tomorrow?" answer, synced to schedule/<today>_<id>). Earliest pickup first.
function crew(dt){const seen=new Set(),L=[];(S().schedule||[]).filter(x=>x.date===dt&&x.reply==='yes'&&x.driverId).forEach(x=>{const id=x.driverId,d=drv(id);
  if(!d||OWN.has(id)||seen.has(id)||isBL(id)||d.status==='Applicant')return;seen.add(id);L.push({id,pickup:x.pickup||''})});
 return L.sort((a,b)=>(a.pickup||'99').localeCompare(b.pickup||'99')||String(drv(a.id).name).localeCompare(String(drv(b.id).name)))}
// Pace: average packages per worked day over the last 14 days (deliveries log). 0 = no history.
function pace(id){const d=drv(id);if(!d)return 0;const t=today(),from=A().addDays(t,-14),R=(S().deliveries||[]).filter(x=>x.driver===d.name&&x.date>=from&&x.date<t),days=new Set(R.map(x=>x.date)).size;
 return days?Math.round(R.reduce((a,x)=>a+(+x.packages||0),0)/days):0}
// New-driver cap: onbx.js decides when it's loaded; otherwise 50 packages until they have 3 worked days.
function newCap(id){if(window.DA_ONB&&typeof DA_ONB.capInfo==='function'){try{const c=DA_ONB.capInfo(id);return c&&c.cap?{cap:+c.cap,day:c.day}:null}catch(e){return null}}
 const d=drv(id);if(!d)return null;const t=today(),days=new Set((S().deliveries||[]).filter(x=>x.driver===d.name&&x.date<t).map(x=>x.date)).size;
 return days<NEW_DAYS?{cap:NEW_CAP,day:days+1}:null}
function carCap(id){try{return window.DA_CAR?(+DA_CAR.capOf(id)||0):0}catch(e){return 0}}
function capOf(id){const c=newCap(id),m=+st.max[id]||0,L=[c&&c.cap,m,carCap(id)].filter(x=>x>0);return L.length?Math.min(...L):Infinity}

// Shares by pace, capped; what a capped driver can't take flows to the others. Whatever nobody can take is left over.
function allocate(D,N){const w0=D.map(x=>x.pace),has=w0.some(x=>x>0),avg=has?w0.filter(x=>x>0).reduce((a,x)=>a+x,0)/w0.filter(x=>x>0).length:1;
 const w=D.map((x,i)=>has?(w0[i]||avg):1),cap=D.map(x=>x.cap),out=D.map(()=>0);let free=D.map((x,i)=>i),left=N;
 for(let guard=0;left>0&&free.length&&guard<50;guard++){const W=free.reduce((a,i)=>a+w[i],0)||1,give={};let tot=0;
  free.forEach(i=>{give[i]=Math.floor(left*w[i]/W);tot+=give[i]});
  let r=left-tot;const byFrac=[...free].sort((a,b)=>((left*w[b]/W)%1)-((left*w[a]/W)%1)||a-b);for(let k=0;r>0&&k<byFrac.length;k++,r--)give[byFrac[k]]++;
  let over=0;free.forEach(i=>{const room=cap[i]-out[i],g=Math.min(give[i],room);out[i]+=g;over+=give[i]-g});
  left=over;free=free.filter(i=>out[i]<cap[i])}
 return out}

function plan(dt){dt=dt||today();const P=packages(dt),N=P.length,np=npNums(dt);
 const all=crew(dt).map(x=>({...x,pace:pace(x.id),cap:capOf(x.id),nc:newCap(x.id)})),D=all.filter(x=>!st.ex.has(x.id));
 let counts;if(st.counts&&st.dt===dt&&D.every(x=>x.id in st.counts))counts=D.map(x=>Math.max(0,st.counts[x.id]|0));else counts=allocate(D,N);
 // never more than we have: trim from the end
 let tot=counts.reduce((a,x)=>a+x,0);for(let i=counts.length-1;tot>N&&i>=0;i--){const c=Math.min(counts[i],tot-N);counts[i]-=c;tot-=c}
 let i=0;const blocks=D.map((x,k)=>{const L=P.slice(i,i+counts[k]);i+=L.length;const nums=L.map(([,v])=>numOf(v)).filter(n=>n!=null),a=nums[0],b=nums[nums.length-1],have=new Set(nums),miss=[];
  if(nums.length&&b-a<3000)for(let n=a;n<=b;n++)if(!have.has(n)&&!np.has(String(n)))miss.push(n);
  return{id:x.id,first:first(x.id),pickup:x.pickup,pace:x.pace,cap:x.cap,nc:x.nc,count:L.length,ts:L.map(([t])=>t),a,b,nn:L.length-nums.length,miss,over:L.length>x.cap}});
 return{dt,N,blocks,left:P.slice(i).map(([t])=>t),out:all.filter(x=>st.ex.has(x.id)).map(x=>({id:x.id,first:first(x.id)})),crew:all.length}}
const fixCounts=P=>{st.counts={};P.blocks.forEach(b=>st.counts[b.id]=b.count);st.dt=P.dt};

// ---------- writes (same fields as assign.js split; one merge; nothing already assigned is touched)
async function merge(path,v){const D=A();if(D.merge)return D.merge(path,v);throw new Error('no merge')}
async function confirm(){if(st.busy)return 0;const P=plan(),IN=intakeOf(P.dt),now=Date.now(),by=me(),pk={},prev={},skipped=[];
 P.blocks.forEach(b=>b.ts.forEach(t=>{const v=IN[t];if(!isUn(v)){skipped.push(t);return}prev[t]={...v};pk[t]={...v,d:b.id,as:now,aby:by,np:null}}));
 const n=Object.keys(pk).length;if(!n){say(skipped.length?'Those were just assigned by someone else. Nothing changed.':'Nothing to assign.');render();return 0}
 st.busy=true;try{await merge('intake/'+P.dt,{date:P.dt,pk})}catch(e){st.busy=false;say('Not saved. Check your connection.',1);return 0}st.busy=false;
 const k=new Set(Object.values(pk).map(v=>v.d)).size;st.undo={dt:P.dt,prev,set:Object.fromEntries(Object.entries(pk).map(([t,v])=>[t,v.d])),as:now,at:Date.now(),n,k};
 st.counts=null;close();undoBar();try{navigator.vibrate&&navigator.vibrate(50)}catch(e){}
 const msg=`✓ ${n} assigned in order to ${k} ${k===1?'driver':'drivers'}${skipped.length?` · ${skipped.length} skipped (already assigned)`:''}`;try{A().toast(msg)}catch(e){}
 try{window.DAASSIGN&&DAASSIGN.render()}catch(e){}return n}
// Undo: put back only the packages that are still exactly as auto-assign left them.
async function undo(){const u=st.undo;if(!u||Date.now()-u.at>UNDO_MS){st.undo=null;undoBar();return false}
 const IN=intakeOf(u.dt),pk={},K=['d','as','aby','np'];Object.entries(u.prev).forEach(([t,v])=>{const c=IN[t];if(!c||c.d!==u.set[t]||c.as!==u.as)return;const o={...v};K.forEach(k=>{if(!(k in o))o[k]=null});if(!o.d)o.d='';pk[t]=o});
 st.undo=null;undoBar();if(!Object.keys(pk).length){say('Nothing to undo: those packages changed since.');return false}
 try{await merge('intake/'+u.dt,{date:u.dt,pk})}catch(e){say('Undo not saved. Check your connection.',1);return false}
 try{A().toast(`Undone: ${Object.keys(pk).length} back to Unassigned`)}catch(e){}try{window.DAASSIGN&&DAASSIGN.render()}catch(e){}return true}

// ---------- UI
const CSS=`
.aago{display:flex;align-items:center;justify-content:center;gap:10px;width:100%;min-height:60px;margin:0 0 12px;border-radius:18px;border:0;cursor:pointer;
 background:linear-gradient(135deg,#f3d77a,#d4af37 45%,#a8841c);color:#111;font:700 18px/1.15 'Space Grotesk',Inter,sans-serif;box-shadow:0 8px 26px rgba(212,175,55,.28),inset 0 1px 0 rgba(255,255,255,.35);transition:transform .12s}
.aaic{display:inline-flex;align-items:center;justify-content:center;width:32px;height:32px;flex:0 0 32px;border-radius:50%;background:#111;box-shadow:inset 0 0 0 1px rgba(212,175,55,.45)}.aago:active{transform:scale(.98)}.aago small{font:600 14px Inter,sans-serif;opacity:.78}.aago[disabled]{background:#1a1a1a;color:#8d877b;box-shadow:none;border:1px dashed #3a3a3a;cursor:default}
.aaov{position:fixed;inset:0;z-index:2147483000;background:rgba(0,0,0,.72);backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);display:flex;align-items:flex-end;justify-content:center;color:#f5f1e6;font:16px/1.4 Inter,-apple-system,system-ui,sans-serif}
.aash{width:100%;max-width:560px;max-height:calc(100% - env(safe-area-inset-top) - 18px);overflow:auto;box-sizing:border-box;background:linear-gradient(180deg,#171511,#0e0e0e 160px);border:1px solid rgba(212,175,55,.35);border-bottom:0;border-radius:24px 24px 0 0;padding:18px 16px calc(18px + env(safe-area-inset-bottom));box-shadow:0 -20px 60px rgba(0,0,0,.6);animation:aaup .22s ease-out}
@keyframes aaup{from{transform:translateY(24px);opacity:.4}}
@media (min-width:700px){.aaov{align-items:center}.aash{border-radius:24px;border-bottom:1px solid rgba(212,175,55,.35)}}
html.uxT2 .aash{zoom:1.22}
.aash h2{margin:0;font:700 22px/1.2 'Space Grotesk',Inter,sans-serif;color:#f3d77a}.aash .aak{font:700 12px/1 Inter,sans-serif;letter-spacing:.14em;text-transform:uppercase;color:#a8a29a;margin:0 0 6px}
.aash p.aan{margin:6px 0 12px;color:#bdb6a8;font-size:15px}
.aabar{position:relative;display:flex;height:46px;border-radius:14px;overflow:hidden;background:#1b1b1b;border:1px solid #2c2c2c;margin:8px 0 14px;touch-action:none;user-select:none;-webkit-user-select:none}
.aabar>i{display:flex;align-items:center;justify-content:center;min-width:0;overflow:hidden;font:700 14px/1 'Space Grotesk',Inter,sans-serif;color:#111;white-space:nowrap}
.aabar>i:nth-of-type(4n+1){background:#d4af37}.aabar>i:nth-of-type(4n+2){background:#f3d77a}.aabar>i:nth-of-type(4n+3){background:#b8901f}.aabar>i:nth-of-type(4n){background:#e9cf86}
.aabar>i.left{background:repeating-linear-gradient(45deg,#2a2a2a 0 6px,#222 6px 12px);color:#bbb}
.aabar>b{position:absolute;top:0;bottom:0;width:28px;margin-left:-14px;cursor:ew-resize;display:flex;align-items:center;justify-content:center;z-index:2}
.aabar>b::after{content:'';width:6px;height:30px;border-radius:4px;background:#111;box-shadow:0 0 0 2px #f8eab8}
.aarow{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:6px 10px;align-items:center;padding:10px 12px;border-radius:16px;background:#151515;border:1px solid #262626;margin:0 0 8px}
.aarow.off{opacity:.55}.aarow .aanm{min-width:0}.aarow .aanm b{font-size:17px}.aarow .aanm small{display:block;color:#a8a29a;font-size:13px;margin-top:2px}
.aarow .aarg{font:700 18px/1.2 'Space Grotesk',Inter,sans-serif;color:#f3d77a;font-variant-numeric:tabular-nums}
.aarow .aawarn{grid-column:1/-1;font-size:13px;color:#f3c07a}
.aactl{display:flex;align-items:center;gap:6px}.aactl button{width:44px;height:44px;border-radius:12px;border:1px solid #3a3a3a;background:#1c1c1c;color:#f1e9d6;font-size:21px;cursor:pointer}
.aactl output{min-width:42px;text-align:center;font:700 20px/1 'Space Grotesk',Inter,sans-serif}
.aax{grid-column:1/-1;display:flex;gap:8px;flex-wrap:wrap}.aax button,.aax label{min-height:40px;padding:0 12px;border-radius:12px;border:1px solid #333;background:transparent;color:#cfc8bb;font-size:14px;display:inline-flex;align-items:center;gap:6px;cursor:pointer}
.aax input{width:64px;min-height:34px;border-radius:9px;border:1px solid #3a3a3a;background:#0f0f0f;color:#fff;text-align:center;font-size:16px}
.aabtns{display:flex;gap:8px;margin-top:12px;position:sticky;bottom:0;padding-top:8px;background:linear-gradient(180deg,transparent,#0e0e0e 30%)}
.aabtn{min-height:54px;padding:0 18px;border-radius:16px;border:1px solid #3a3a3a;background:#1a1a1a;color:#f5f1e6;font-weight:700;font-size:16px;cursor:pointer}
.aabtn.gold{flex:1;border:0;background:linear-gradient(180deg,#e3c25a,#b8901f);color:#111}.aabtn[disabled]{opacity:.45;cursor:default}
.aamsg{margin:0 0 10px;padding:10px 12px;border-radius:12px;background:rgba(229,83,75,.12);border:1px solid rgba(229,83,75,.5);color:#ffb0a8;font-size:15px}.aamsg.ok{background:rgba(212,175,55,.1);border-color:rgba(212,175,55,.5);color:#f3d77a}
.aaundo{position:fixed;left:12px;right:12px;margin:0 auto;max-width:520px;bottom:calc(env(safe-area-inset-bottom) + 86px);z-index:2147482990;display:flex;gap:10px;align-items:center;padding:8px 8px 8px 16px;border-radius:999px;background:#1d1d1d;border:1px solid rgba(212,175,55,.55);box-shadow:0 10px 30px rgba(0,0,0,.55);color:#f5f1e6;font:600 15px/1.3 Inter,system-ui,sans-serif;box-sizing:border-box}
.aaundo span{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.aaundo button{min-height:44px;padding:0 18px;border-radius:999px;border:0;background:linear-gradient(180deg,#e3c25a,#b8901f);color:#111;font-weight:700;font-size:15px;cursor:pointer}
html.uxT2 .aaundo{zoom:1.22}
@media (prefers-reduced-motion:reduce){.aash{animation:none}.aago{transition:none}}`;
function css(){if(document.getElementById('aaCss'))return;const s=document.createElement('style');s.id='aaCss';s.textContent=CSS;document.head.appendChild(s)}
let msgT=0;function say(m,bad){const el=document.getElementById('aaMsg');if(el){el.className='aamsg'+(bad?'':' ok');el.textContent=m;el.hidden=false;clearTimeout(msgT);msgT=setTimeout(()=>{el.hidden=true},4000)}else try{A().toast(m)}catch(e){}}
const rng=b=>b.a==null?'no numbers':b.a===b.b?'#'+b.a:'#'+b.a+'–#'+b.b;

function open(){css();st.open=true;st.counts=null;st.dt=today();let ov=document.getElementById('aaOv');
 if(!ov){ov=document.createElement('div');ov.id='aaOv';ov.className='aaov';ov.setAttribute('role','dialog');ov.setAttribute('aria-modal','true');ov.setAttribute('aria-label','Auto-assign preview');document.documentElement.appendChild(ov)}
 render();setTimeout(()=>{const b=document.querySelector('#aaOv [data-aa=go]');if(b)b.focus({preventScroll:true})},30)}
function close(){st.open=false;st.drag=null;const ov=document.getElementById('aaOv');if(ov)ov.remove()}
function render(){const ov=document.getElementById('aaOv');if(!ov||!st.open)return;const P=plan(),tot=P.blocks.reduce((a,b)=>a+b.count,0);
 const bar=P.N?`<div class="aabar" id="aaBar" aria-hidden="true">${P.blocks.map(b=>`<i style="flex:${b.count} 0 0">${b.count>=Math.max(4,P.N*.08)?E(b.first)+' '+b.count:''}</i>`).join('')}${P.left.length?`<i class="left" style="flex:${P.left.length} 0 0">${P.left.length>=Math.max(4,P.N*.08)?'left '+P.left.length:''}</i>`:''}${(()=>{let c=0;return P.blocks.slice(0,-1).map((b,k)=>{c+=b.count;return`<b data-aadrag="${k}" style="left:${(c/P.N*100).toFixed(3)}%"></b>`}).join('')})()}</div>`:'';
 const rows=P.blocks.map((b,k)=>`<div class="aarow" data-aarow="${E(b.id)}"><div class="aanm"><b>${E(b.first)}</b> <span class="aarg">${E(rng(b))}</span><small>${b.count} ${b.count===1?'package':'packages'}${b.nn?` · ${b.nn} without a number`:''}${b.pickup?' · pickup '+E(pk12(b.pickup)):''} · ${b.pace?'usual '+b.pace+'/day':'no history yet'}${b.cap<Infinity?' · max '+b.cap:''}</small></div>
 <div class="aactl"><button type="button" data-aa="minus" data-id="${E(b.id)}" aria-label="One less for ${E(b.first)}">−</button><output aria-live="polite">${b.count}</output><button type="button" data-aa="plus" data-id="${E(b.id)}" aria-label="One more for ${E(b.first)}">+</button></div>
 ${b.over?`<div class="aawarn">Heads up: ${E(b.first)} ${b.nc&&b.nc.cap===b.cap?`is new (day ${b.nc.day}).`:carCap(b.id)===b.cap&&window.DA_CAR?`drives a ${E(DA_CAR.info(b.id).label||'car')} (fits about ${b.cap}).`:'has a max set.'} ${b.count} is over the ${b.cap} limit.</div>`:''}${b.miss.length?`<div class="aawarn" style="color:#a8a29a">${b.miss.length} ${b.miss.length===1?'number':'numbers'} missing in this block: ${E(b.miss.slice(0,6).map(n=>'#'+n).join(', '))}${b.miss.length>6?'…':''}</div>`:''}
 <div class="aax"><button type="button" data-aa="ex" data-id="${E(b.id)}">Leave ${E(b.first)} out</button><label>Max <input type="number" inputmode="numeric" min="0" data-aamax="${E(b.id)}" value="${st.max[b.id]||''}" placeholder="—" aria-label="Most packages for ${E(b.first)}"></label></div></div>`).join('');
 const outs=P.out.map(x=>`<div class="aarow off"><div class="aanm"><b>${E(x.first)}</b><small>left out today</small></div><div class="aactl"><button type="button" data-aa="in" data-id="${E(x.id)}" style="width:auto;padding:0 14px;font-size:15px">Add back</button></div></div>`).join('');
 const body=!P.crew?`<p class="aan">Nobody has said Yes for today yet. Drivers who confirm they're working show up here.</p>`:!P.N?`<p class="aan">Every package received today is already assigned.</p>`:`<p class="aan">${P.N} unassigned ${P.N===1?'package':'packages'} → ${P.blocks.length} ${P.blocks.length===1?'driver':'drivers'}, lowest numbers to the earliest pickup. Sized by each driver's usual pace. Drag a divider or use − / + to change.</p>${bar}`;
 ov.innerHTML=`<div class="aash"><p class="aak">Assign packages</p><h2>Auto-assign preview</h2><div class="aamsg" id="aaMsg" hidden></div>${body}${rows}${outs}
 ${P.left.length&&P.blocks.length?`<p class="aan" style="color:#f3c07a">${P.left.length} left over (everyone's at their limit). They stay Unassigned; add more with +.</p>`:''}
 <div class="aabtns"><button type="button" class="aabtn" data-aa="x">Cancel</button>${st.counts||st.ex.size?'<button type="button" class="aabtn" data-aa="reset">Reset</button>':''}<button type="button" class="aabtn gold" data-aa="go" ${tot?'':'disabled'}>${tot?`Confirm ${tot}`:'Nothing to assign'}</button></div></div>`}
function nudge(id,d){const P=plan();fixCounts(P);const B=P.blocks,i=B.findIndex(b=>b.id===id);if(i<0)return;
 if(d>0){if(P.left.length)st.counts[id]++;else{const j=[...B.keys()].filter(j=>j!==i&&st.counts[B[j].id]>0).sort((a,b)=>Math.abs(a-i)-Math.abs(b-i)||b-a)[0];if(j==null)return;st.counts[B[j].id]--;st.counts[id]++}}
 else{if(st.counts[id]<=0)return;st.counts[id]--;const j=i+1<B.length?i+1:i-1;if(j>=0&&j!==i)st.counts[B[j].id]++}
 render()}
function setBoundary(k,pos){const P=plan();fixCounts(P);const B=P.blocks;if(!B[k]||!B[k+1])return;let before=0;for(let j=0;j<k;j++)before+=B[j].count;
 const pair=B[k].count+B[k+1].count,c=Math.max(0,Math.min(pair,pos-before));st.counts[B[k].id]=c;st.counts[B[k+1].id]=pair-c;render()}

// Assign page: the big button above the modes.
// Lightning icon: gold stroke on a small dark disc so it reads on the gold button (and on the dark disabled one).
const BOLT='<span class="aaic" aria-hidden="true"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="#d4af37" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" focusable="false"><path d="M13 2 4 14h7l-1 8 9-12h-7l1-8z"/></svg></span>';
function mountBtn(){const root=document.getElementById('asRoot');if(!root)return;css();const modes=root.querySelector('.asmodes');if(!modes)return;let b=root.querySelector('#aaGo');
 if(!b){b=document.createElement('button');b.type='button';b.id='aaGo';b.className='aago';modes.before(b)}else if(b.nextElementSibling!==modes)modes.before(b);
 const dt=today(),n=packages(dt).length,k=crew(dt).length,I=BOLT,h=!k?I+'Auto-assign <small>no drivers confirmed yet</small>':n?`${I}Auto-assign ${n} <small>to ${k} ${k===1?'driver':'drivers'} · preview first</small>`:I+'Auto-assign <small>everything is assigned</small>';
 if(b.innerHTML!==h)b.innerHTML=h;b.disabled=!k||!n}
function undoBar(){let u=document.getElementById('aaUndo');const x=st.undo,live=x&&Date.now()-x.at<UNDO_MS;
 if(!live){if(u)u.remove();clearInterval(undoBar.t);return}css();
 if(!u){u=document.createElement('div');u.id='aaUndo';u.className='aaundo';u.setAttribute('role','status');document.documentElement.appendChild(u)}
 const s=Math.ceil((UNDO_MS-(Date.now()-x.at))/1000);u.innerHTML=`<span>✓ ${x.n} assigned to ${x.k} ${x.k===1?'driver':'drivers'} · ${s}s</span><button type="button" data-aa="undo">Undo</button>`;
 clearInterval(undoBar.t);undoBar.t=setInterval(()=>{if(!st.undo||Date.now()-st.undo.at>=UNDO_MS){st.undo=null;const e=document.getElementById('aaUndo');if(e)e.remove();clearInterval(undoBar.t);return}
  const sp=document.querySelector('#aaUndo span');if(sp)sp.textContent=`✓ ${st.undo.n} assigned to ${st.undo.k} ${st.undo.k===1?'driver':'drivers'} · ${Math.ceil((UNDO_MS-(Date.now()-st.undo.at))/1000)}s`},1000)}

document.addEventListener('click',async e=>{const go=e.target.closest('#aaGo');if(go){e.preventDefault();if(!go.disabled){st.ex.clear();open()}return}
 const b=e.target.closest('#aaOv [data-aa],#aaUndo [data-aa]');if(!b){if(e.target.id==='aaOv')close();return}e.preventDefault();const a=b.dataset.aa,id=b.dataset.id;
 if(a==='x')return close();if(a==='go')return confirm();if(a==='undo')return undo();
 if(a==='reset'){st.counts=null;st.ex.clear();return render()}
 if(a==='plus'||a==='minus')return nudge(id,a==='plus'?1:-1);
 if(a==='ex'){st.ex.add(id);st.counts=null;return render()}
 if(a==='in'){st.ex.delete(id);st.counts=null;return render()}});
document.addEventListener('change',e=>{const i=e.target.closest&&e.target.closest('#aaOv [data-aamax]');if(!i)return;const n=parseInt(String(i.value).replace(/\D/g,''),10);
 if(n>0)st.max[i.dataset.aamax]=n;else delete st.max[i.dataset.aamax];saveMax();st.counts=null;setTimeout(render,0)});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&st.open)close()});
// Drag a divider: the two drivers on either side trade packages; everyone else stays put.
document.addEventListener('pointerdown',e=>{const h=e.target.closest('#aaBar [data-aadrag]');if(!h)return;e.preventDefault();const bar=document.getElementById('aaBar');st.drag={k:+h.dataset.aadrag,rect:bar.getBoundingClientRect()};try{h.setPointerCapture(e.pointerId)}catch(x){}});
document.addEventListener('pointermove',e=>{const d=st.drag;if(!d)return;const P=plan(),x=Math.max(0,Math.min(1,(e.clientX-d.rect.left)/d.rect.width)),pos=Math.round(x*P.N);
 let cur=0;for(let j=0;j<=d.k;j++)cur+=P.blocks[j].count;if(pos!==cur){setBoundary(d.k,pos);const bar=document.getElementById('aaBar');if(bar)d.rect=bar.getBoundingClientRect()}});
document.addEventListener('pointerup',()=>{st.drag=null});document.addEventListener('pointercancel',()=>{st.drag=null});

function start(){(window.DA_RENDER=window.DA_RENDER||[]).push(v=>{if(v==='assign')mountBtn();if(st.open)render()});if(A().view==='assign')mountBtn();
 // assign.js redraws on every intake change; keep the button's count fresh without a full paint
 let q=0;new MutationObserver(()=>{if(q||A().view!=='assign')return;q=requestAnimationFrame(()=>{q=0;try{mountBtn()}catch(e){}})}).observe(document.body,{childList:true,subtree:true})}
window.DAAUTO={plan:()=>plan(),open,close,confirm,undo,render,mount:mountBtn,state:st,allocate};
(function boot(n){if(window.DA&&window.DA.S&&window.DA.esc){start()}else if(n<200)setTimeout(()=>boot(n+1),100)})(0);
})();

// Driver-page ops (ES module): messages with the team (Help tab) and shift swaps (Home tab).
// Mount from driver.html like drvx.js:
//   import('./drvops.js?v=1').then(m=>m.mountDriverOps({fs,P,key,fb:{doc,getDoc,setDoc,serverTimestamp},today:()=>azDay(0),home,help,readOnly}))
// Data: msgs/{portal} {driverId,portal,items:[{from,by,text,at}],readTeam,readDrv,at} · swaps/{id} · public/swaps (open swaps, written by the CEO app)
const CSS=`
.dxo{margin-top:14px}.dxo h3{margin:0 0 4px;font:700 18px 'Space Grotesk',sans-serif}
.dxo .thr{display:flex;flex-direction:column;gap:6px;max-height:300px;overflow:auto;margin:8px 0;padding:2px}
.dxo .bub{max-width:82%;padding:8px 11px;border-radius:14px;font-size:14px;line-height:1.4;word-wrap:break-word}
.dxo .bub small{display:block;font-size:11px;opacity:.7;margin-top:3px}
.dxo .bub.t{align-self:flex-start;background:rgba(255,255,255,.07);border:1px solid rgba(255,255,255,.08)}
.dxo .bub.d{align-self:flex-end;background:linear-gradient(160deg,#f3d77a,#c9a227);color:#111}
.dxo textarea,.dxo input{width:100%;box-sizing:border-box;font:inherit;font-size:16px;color:inherit;background:#111;border:1px solid #3a3a3a;border-radius:12px;padding:10px 12px}
.dxo textarea{min-height:60px;resize:vertical}
.dxo .r{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:10px 0;border-top:1px solid rgba(255,255,255,.08)}.dxo .r:first-of-type{border-top:0}
.dxo .pill{display:inline-block;font-size:12px;font-weight:700;padding:4px 9px;border-radius:99px;border:1px solid rgba(212,175,55,.5);color:#e3c25a;white-space:nowrap}
.dxo .new{display:inline-block;min-width:18px;padding:1px 6px;border-radius:99px;background:#ff8a80;color:#111;font-size:12px;font-weight:800;margin-left:6px}
.dxo .ro{opacity:.55;pointer-events:none}`;
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const first=n=>String(n||'').trim().split(/\s+/)[0]||'';
const tms=v=>v&&v.toMillis?v.toMillis():v&&v.seconds?v.seconds*1000:+v||0;
const ago=t=>{const m=Math.round((Date.now()-tms(t))/6e4);return m<1?'just now':m<60?m+' min ago':m<1440?Math.round(m/60)+' h ago':Math.round(m/1440)+' d ago'};
const nice=d=>{const x=new Date(d+'T12:00:00');return isNaN(x)?d:x.toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric'})};
const LS={g:(k,d)=>{try{const v=localStorage.getItem(k);return v==null?d:JSON.parse(v)}catch(e){return d}},s:(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}}};

export function mountDriverOps(ctx){
 const {fs,key,fb}=ctx,{doc,getDoc,setDoc,serverTimestamp}=fb,today=ctx.today||(()=>new Date().toLocaleDateString('en-CA',{timeZone:'America/Phoenix'}));
 let P=ctx.P||{},M=null,PUB=[],MINE={},timer=null;const ro=!!ctx.readOnly;
 const toast=ctx.toast||(t=>{let b=document.getElementById('dxoToast');if(!b){b=document.createElement('div');b.id='dxoToast';b.setAttribute('role','status');b.style.cssText='position:fixed;left:50%;bottom:90px;transform:translateX(-50%);background:#1b1913;border:1px solid rgba(212,175,55,.5);padding:10px 16px;border-radius:12px;z-index:99;font-size:14px';document.body.appendChild(b)}b.textContent=t;b.hidden=false;clearTimeout(b.t);b.t=setTimeout(()=>b.hidden=true,2400)});
 if(!document.getElementById('dxoCss')){const s=document.createElement('style');s.id='dxoCss';s.textContent=CSS;document.head.appendChild(s)}
 const box=(pane,id,top)=>{if(!pane)return null;let el=document.getElementById(id);if(!el){el=document.createElement('div');el.id=id;el.className='card dxo';top?pane.prepend(el):pane.appendChild(el)}return el};
 const driverId=()=>P.driverId||P.id||(ctx.driverId||'');
 const unread=()=>M?(M.items||[]).filter(i=>i.from==='team'&&tms(i.at)>(+M.readDrv||0)).length:0;
 async function load(){try{const s=await getDoc(doc(fs,'msgs/'+key));M=s.exists()?s.data():null}catch(e){}
  try{const s=await getDoc(doc(fs,'public/swaps'));PUB=s.exists()?(JSON.parse(s.data().json||'{}').items||[]):[]}catch(e){PUB=[]}
  const ids=LS.g('dxo:swaps:'+key,[]);MINE={};for(const id of ids){try{const s=await getDoc(doc(fs,'swaps/'+id));if(s.exists())MINE[id]={id,...s.data()}}catch(e){}}
  draw()}
 function draw(){drawMsgs();drawSwaps();const b=document.querySelector('[data-tab="help"],.dtab [data-pane="help"]');if(b){let d=b.querySelector('.dxoDot');const n=unread();if(n&&!d){d=document.createElement('i');d.className='dxoDot';d.style.cssText='position:absolute;top:4px;right:calc(50% - 16px);width:8px;height:8px;border-radius:50%;background:#ff8a80';b.style.position='relative';b.appendChild(d)}if(!n&&d)d.remove()}}
 function drawMsgs(){const el=box(ctx.help,'dxoMsgs',true);if(!el)return;const it=(M&&M.items)||[],n=unread();
  el.innerHTML=`<h3>💬 Message Konnor & Bryan${n?`<span class="new">${n}</span>`:''}</h3><p style="margin:0;font-size:14px;opacity:.75">Questions about a route, a package or pay? Write here — the team sees it in the app.</p>
  <div class="thr" id="dxoThr">${it.length?it.map(i=>`<div class="bub ${i.from==='driver'?'d':'t'}">${esc(i.text)}<small>${i.from==='driver'?'You':esc(first(i.by)||'Team')} · ${ago(i.at)}</small></div>`).join(''):'<p style="font-size:14px;opacity:.7;margin:6px 0">No messages yet.</p>'}</div>
  <div class="${ro?'ro':''}"><textarea id="dxoText" maxlength="500" placeholder="Write a message…" aria-label="Message to the team"></textarea><button type="button" class="btn" id="dxoSend" style="width:100%;margin-top:8px">Send</button></div>`;
  const th=document.getElementById('dxoThr');if(th)th.scrollTop=th.scrollHeight;
  if(n&&!ro&&ctx.help&&!ctx.help.hidden&&ctx.help.offsetParent!==null)markRead()}
 async function markRead(){if(ro||!M)return;const v={driverId:driverId(),portal:key,items:M.items||[],readTeam:+M.readTeam||0,readDrv:Date.now(),at:serverTimestamp()};try{await setDoc(doc(fs,'msgs/'+key),v);M={...M,readDrv:v.readDrv};draw()}catch(e){}}
 async function send(){if(ro)return toast('View only — this is the driver\'s page');const t=(document.getElementById('dxoText').value||'').trim().slice(0,500);if(!t)return toast('Write a message first');
  const items=[...((M&&M.items)||[]),{from:'driver',by:first(P.name)||'Driver',text:t,at:Date.now()}];if(items.length>500)return toast('Message limit reached — text Konnor at 520-370-2162');
  const v={driverId:driverId(),portal:key,items,readTeam:+((M&&M.readTeam)||0),readDrv:Date.now(),at:serverTimestamp()};
  const b=document.getElementById('dxoSend');b.disabled=true;try{await setDoc(doc(fs,'msgs/'+key),v);M={...v};toast('Sent');draw()}catch(e){toast('Couldn\'t send. Check your connection and try again.')}b.disabled=false}
 function drawSwaps(){const el=box(ctx.home,'dxoSwaps');if(!el)return;const t=today(),me=driverId();
  const mine=Object.values(MINE).filter(x=>x.date>=t).sort((a,b)=>a.date.localeCompare(b.date)),others=PUB.filter(x=>x.did!==me&&x.date>=t&&!mine.some(m=>m.id===x.id));
  const st={open:'Waiting for someone',claimed:'Covered — waiting for Konnor',approved:'Approved ✓',denied:'Not approved',cancelled:'Cancelled'};
  el.innerHTML=`<h3>🔁 Shift swaps</h3><p style="margin:0 0 6px;font-size:14px;opacity:.75">Can't work a day? Post it — another driver can cover and Konnor approves.</p>
  ${mine.map(x=>`<div class="r"><div><b>${esc(nice(x.date))}</b><div style="font-size:13px;opacity:.75">Your day${x.claimName?' · '+esc(first(x.claimName))+' covering':''}</div></div><span class="pill">${esc(st[x.status]||x.status)}</span></div>`).join('')}
  ${others.map(x=>`<div class="r"><div><b>${esc(nice(x.date))}</b><div style="font-size:13px;opacity:.75">${esc(x.first||'A driver')} needs cover${x.note?' — “'+esc(x.note)+'”':''}</div></div><button type="button" class="btn sm${ro?' ro':''}" data-dxo-claim="${esc(x.id)}">I'll cover</button></div>`).join('')}
  ${!mine.length&&!others.length?'<p style="font-size:14px;opacity:.7;margin:6px 0">No open swaps.</p>':''}
  <details class="${ro?'ro':''}" style="margin-top:8px"><summary class="btn sm ghost" style="display:inline-flex">Post a day I can't work</summary>
  <div style="display:grid;gap:8px;margin-top:10px"><input type="date" id="dxoSwD" min="${esc(t)}" aria-label="Day you can't work"><input id="dxoSwN" maxlength="120" placeholder="Note (optional)" aria-label="Note"><button type="button" class="btn" id="dxoSwGo">Post swap</button></div></details>`}
 async function postSwap(){if(ro)return toast('View only — this is the driver\'s page');const d=document.getElementById('dxoSwD').value,n=(document.getElementById('dxoSwN').value||'').trim().slice(0,120);
  if(!d||d<today())return toast('Pick a day from today on');const id='s'+Date.now().toString(36)+Math.random().toString(36).slice(2,6);
  const v={date:d,driverId:driverId(),portal:key,first:first(P.name)||'Driver',note:n,status:'open',at:serverTimestamp()};
  try{await setDoc(doc(fs,'swaps/'+id),v);MINE[id]={id,...v};LS.s('dxo:swaps:'+key,[...new Set([...LS.g('dxo:swaps:'+key,[]),id])].slice(-20));toast('Posted — we\'ll let you know when someone covers');drawSwaps()}catch(e){toast('Couldn\'t post. Try again.')}}
 async function claim(id){if(ro)return toast('View only — this is the driver\'s page');try{const s=await getDoc(doc(fs,'swaps/'+id));if(!s.exists())return toast('That swap is gone');const x=s.data();if(x.status!=='open')return toast('Someone already covered it');
  await setDoc(doc(fs,'swaps/'+id),{...x,status:'claimed',claimBy:driverId(),claimPortal:key,claimName:P.name||'Driver',claimAt:serverTimestamp()});
  PUB=PUB.filter(p=>p.id!==id);MINE[id]={id,...x,status:'claimed',claimName:P.name};LS.s('dxo:swaps:'+key,[...new Set([...LS.g('dxo:swaps:'+key,[]),id])].slice(-20));toast('Thanks! Konnor will approve it.');drawSwaps()}catch(e){toast('Couldn\'t claim it. Try again.')}}
 const onClick=ev=>{const t=ev.target;if(t.closest('#dxoSend'))send();else if(t.closest('#dxoSwGo'))postSwap();else{const c=t.closest('[data-dxo-claim]');if(c)claim(c.dataset.dxoClaim)}};
 document.addEventListener('click',onClick);
 const vis=()=>{if(document.visibilityState==='visible')load()};document.addEventListener('visibilitychange',vis);
 load();timer=setInterval(()=>{if(document.visibilityState==='visible')load()},45000);
 return{refresh:p=>{if(p)P=p;load()},unread,destroy:()=>{clearInterval(timer);document.removeEventListener('click',onClick);document.removeEventListener('visibilitychange',vis)},_state:()=>({M,PUB,MINE})}}

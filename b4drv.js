// Batch 4, driver page (driver.html). One call: mountB4(ctx) after the driver's data (P) is loaded; call .refresh(P) again after re-renders.
// ctx = {fs, P, key, fb:{doc,getDoc,setDoc,serverTimestamp}, today:()=>'YYYY-MM-DD', home (Home pane), train (#train element), readOnly}
// Writes: late/{key}_{date}. Reads: late/{key}_{date} · public/tiers · public/videos. "Watched" marks stay on this phone (localStorage).
const REASONS=[['traffic','🚦','Traffic'],['car','🔧','Car trouble'],['warehouse','🏭','Warehouse delay'],['personal','🏠','Personal'],['other','💬','Other']];
const MINS=[10,20,30,45,60];
const TN={gold:'Gold',silver:'Silver',bronze:'Bronze',starter:'Starter'},TI={gold:'🏆',silver:'🥈',bronze:'🥉',starter:'🌱'};
const css=`
.b4d{margin-top:14px}.b4d h3{margin:0 0 4px;font-size:16px}.b4d .sub{color:var(--soft,#9aa);font-size:12.5px;margin:0 0 10px}
.b4chips{display:flex;flex-wrap:wrap;gap:6px}.b4c{appearance:none;border:1px solid var(--line,#333);background:rgba(255,255,255,.03);color:inherit;border-radius:99px;padding:9px 12px;font:600 13px/1 inherit;cursor:pointer;transition:transform .15s,background .2s,border-color .2s}
.b4c:active{transform:scale(.96)}.b4c.on{border-color:var(--gold,#d4af37);background:rgba(212,175,55,.14);color:var(--gold,#d4af37)}.b4c:disabled{opacity:.5;cursor:default}
.b4late{width:100%;appearance:none;border:1px solid rgba(255,170,90,.55);background:linear-gradient(135deg,rgba(255,170,90,.14),rgba(255,170,90,.04));color:#ffc38a;border-radius:14px;padding:13px 14px;font:700 15px/1.2 inherit;display:flex;align-items:center;justify-content:center;gap:8px;cursor:pointer;transition:transform .15s}
.b4late:active{transform:scale(.98)}.b4late:disabled{opacity:.55}
.b4sent{border:1px solid rgba(255,170,90,.5);background:rgba(255,170,90,.07);border-radius:14px;padding:11px 12px;display:flex;justify-content:space-between;align-items:center;gap:10px;font-size:14px}
.b4sent button{appearance:none;border:1px solid var(--line,#333);background:none;color:inherit;border-radius:10px;padding:7px 10px;font:600 13px inherit;cursor:pointer}
.b4d input[type=text]{width:100%;box-sizing:border-box;background:rgba(255,255,255,.04);border:1px solid var(--line,#333);color:inherit;border-radius:10px;padding:10px;font:inherit;font-size:16px;margin-top:8px}
.b4lbl{font-size:12.5px;color:var(--soft,#9aa);margin:10px 0 6px;font-weight:600}
.b4go{margin-top:10px;width:100%;appearance:none;border:0;border-radius:12px;padding:12px;font:700 15px/1 inherit;color:#1a1405;background:linear-gradient(135deg,#f4dc8a,#d4af37 55%,#b8902a);cursor:pointer}.b4go:disabled{opacity:.6}
.b4msg{font-size:13px;margin-top:6px;min-height:1em}.b4msg.bad{color:#ff8a80}.b4msg.good{color:#8fe3a8}
.b4tier{border-radius:18px;padding:14px;border:1px solid var(--line,#333);background:linear-gradient(160deg,rgba(255,255,255,.05),rgba(255,255,255,.01));position:relative;overflow:hidden}
.b4tier.gold{border-color:rgba(212,175,55,.7);background:linear-gradient(160deg,rgba(212,175,55,.2),rgba(212,175,55,.03))}.b4tier.silver{border-color:rgba(220,220,220,.5)}.b4tier.bronze{border-color:rgba(201,138,85,.6);background:linear-gradient(160deg,rgba(201,138,85,.16),rgba(201,138,85,.02))}
.b4tier .tt{display:flex;align-items:center;gap:12px}.b4tier .ic{font-size:30px;line-height:1}.b4tier .nm{font:700 22px/1.1 'Space Grotesk',sans-serif}.b4tier.gold .nm{color:var(--gold,#d4af37)}
.b4tier .k{font-size:11px;letter-spacing:.12em;color:var(--soft,#9aa);font-weight:700}
.b4tier ul{margin:10px 0 0;padding-left:18px;font-size:13.5px}.b4tier li{margin:3px 0}
.b4bar{height:10px;border-radius:99px;background:rgba(255,255,255,.08);overflow:hidden;margin:10px 0 4px}.b4bar i{display:block;height:100%;background:linear-gradient(90deg,#b8902a,var(--gold,#d4af37),#f4dc8a);border-radius:99px;transition:width .8s cubic-bezier(.2,.8,.2,1)}
.b4need{font-size:12.5px;color:var(--soft,#9aa);margin:2px 0 0}
.b4vid{margin:12px 0 14px;border:1px solid rgba(212,175,55,.4);border-radius:14px;overflow:hidden;background:#000}
.b4vid .fr{position:relative;padding-top:56.25%}.b4vid iframe,.b4vid video{position:absolute;inset:0;width:100%;height:100%;border:0;display:block}
.b4vid .vb{display:flex;justify-content:space-between;align-items:center;gap:8px;padding:9px 11px;background:#0e0e0e;font-size:13px}
.b4vid .vb button{appearance:none;border:1px solid var(--line,#333);background:none;color:inherit;border-radius:99px;padding:6px 10px;font:600 12.5px inherit;cursor:pointer}.b4vid .vb button.on{border-color:#8fe3a8;color:#8fe3a8}
.b4vtag{display:inline-block;margin-left:6px;font-size:11px;font-weight:700;color:var(--gold,#d4af37);border:1px solid rgba(212,175,55,.45);border-radius:99px;padding:2px 7px;vertical-align:middle}
@media (prefers-reduced-motion:reduce){.b4c,.b4late,.b4bar i{transition:none}}
`;
const esc=s=>String(s==null?'':s).replace(/[&<>"]/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[x]));
const ls={get:(k,d)=>{try{const v=localStorage.getItem(k);return v==null?d:JSON.parse(v)}catch(e){return d}},set:(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}}};
const tms=v=>!v?0:typeof v==='number'?v:v.toMillis?v.toMillis():v.seconds?v.seconds*1000:v.__ts?Date.now():+new Date(v)||0;
const clock=ms=>ms?new Date(ms).toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit',timeZone:'America/Phoenix'}):'';

// Same rules as b4.js embedOf. Only https links from YouTube, Vimeo, Google Drive or a direct video file.
export function embedOf(u){u=String(u||'').trim();let m;if(!/^https:\/\//i.test(u))return null;
 if((m=u.match(/^https:\/\/(?:www\.|m\.)?youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/|embed\/|live\/)([\w-]{11})/i))||(m=u.match(/^https:\/\/youtu\.be\/([\w-]{11})/i)))return{kind:'frame',src:'https://www.youtube-nocookie.com/embed/'+m[1]+'?rel=0&playsinline=1&modestbranding=1'};
 if((m=u.match(/^https:\/\/(?:www\.)?vimeo\.com\/(?:video\/)?(\d{5,12})/i))||(m=u.match(/^https:\/\/player\.vimeo\.com\/video\/(\d{5,12})/i)))return{kind:'frame',src:'https://player.vimeo.com/video/'+m[1]};
 if((m=u.match(/^https:\/\/drive\.google\.com\/(?:file\/d\/|open\?id=)([\w-]{20,})/i)))return{kind:'frame',src:'https://drive.google.com/file/d/'+m[1]+'/preview'};
 if(/^https:\/\/[^\s"'<>]+\.(mp4|webm|mov|m4v)(\?[^\s"'<>]*)?$/i.test(u))return{kind:'video',src:u};
 return null}

export function mountB4(ctx){
 const {fs,key,fb}=ctx;let P=ctx.P;const RO=!!ctx.readOnly,today=()=>ctx.today();
 if(!document.getElementById('b4dCss')){const s=document.createElement('style');s.id='b4dCss';s.textContent=css;document.head.appendChild(s)}
 let LATE=null,TIERS=null,VIDS={},open=false,pick={reason:'',mins:0},busy=false,msg={t:'',c:''};
 const WKEY='b4watched:'+key,watched=()=>ls.get(WKEY,{});
 // Home: running-late card + tier card, placed after the driver extras banner if it is there.
 function host(){const h=ctx.home;if(!h)return null;let el=document.getElementById('b4Top');if(!el){el=document.createElement('div');el.id='b4Top';const dx=document.getElementById('dxTop');dx&&dx.parentElement===h?dx.after(el):h.prepend(el)}return el}
 function lateHtml(){const sentToday=LATE&&LATE.date===today();
  if(sentToday&&!open)return`<div class="b4sent" id="b4LateSent"><div>⏰ <b>Sent: running ~${+LATE.mins>=60?'60+':+LATE.mins} min late</b> (${esc((REASONS.find(r=>r[0]===LATE.reason)||[])[2]||LATE.reason)})<div class="sub" style="margin:2px 0 0">Konnor and Bryan were told${LATE.at?' at '+esc(clock(tms(LATE.at))):''}.</div></div>${RO?'':'<button type="button" data-b4="lopen">Update</button>'}</div>`;
  if(!open)return`<button type="button" class="b4late" data-b4="lopen"${RO?' disabled':''}>⏰ I'm running late</button>${RO?'<p class="sub" style="margin:6px 0 0">View only.</p>':''}`;
  return`<div class="card" style="padding:14px"><h3>Running late?</h3><p class="sub">Tap why and about how late. We'll see it right away.</p>
  <div class="b4lbl">Why</div><div class="b4chips">${REASONS.map(([k,i,l])=>`<button type="button" class="b4c${pick.reason===k?' on':''}" data-b4="reason" data-v="${k}" aria-pressed="${pick.reason===k}">${i} ${l}</button>`).join('')}</div>
  <div class="b4lbl">About how late</div><div class="b4chips">${MINS.map(m=>`<button type="button" class="b4c${pick.mins===m?' on':''}" data-b4="mins" data-v="${m}" aria-pressed="${pick.mins===m}">${m===60?'60+':m} min</button>`).join('')}</div>
  <input type="text" id="b4LateNote" maxlength="120" placeholder="Note (optional)" value="${esc(pick.note||'')}">
  <button type="button" class="b4go" data-b4="lsend"${busy?' disabled':''}>${busy?'Sending…':'Send to Konnor & Bryan'}</button>
  <button type="button" class="b4c" data-b4="lclose" style="margin-top:8px;width:100%">Cancel</button>
  <p class="b4msg ${msg.c}" role="status">${esc(msg.t)}</p></div>`}
 function tierHtml(){const t=TIERS&&TIERS.t&&TIERS.t[P.driverId];if(!t)return'';const R=(TIERS.rules||[]),cur=R.find(r=>r.k===t.tier)||{perks:[]},nx=R.find(r=>r.k===t.next);
  return`<div class="b4tier ${esc(t.tier)}" id="b4Tier"><div class="tt"><span class="ic" aria-hidden="true">${TI[t.tier]||'🌱'}</span><div><div class="k">YOUR TIER</div><div class="nm">${esc(TN[t.tier]||t.tier)}</div></div><div style="margin-left:auto;text-align:right"><div class="k">SCORE</div><div class="nm" style="font-size:20px">${+t.score||0}</div></div></div>
  <ul>${(cur.perks||[]).map(p=>`<li>${esc(p)}</li>`).join('')}</ul>
  ${nx?`<div class="b4bar" role="img" aria-label="Score ${+t.score||0} of 100"><i style="width:${Math.max(4,Math.min(100,+t.score||0))}%"></i></div><p class="b4need"><b style="color:inherit">To reach ${esc(nx.n)}:</b> ${t.need&&t.need.length?esc(t.need.join(' · ')):'keep it up — it updates after each day.'}</p>`:'<p class="b4need" style="margin-top:8px">Top tier. Keep it up! 🔥</p>'}
  <p class="b4need">Last 30 days · ${+t.avg||0}/day · ${+t.fail||0}% returned${t.show!=null?' · '+t.show+'% show-up':''}${t.streak?' · '+t.streak+'-day clean streak':''}</p></div>`}
 function renderHome(){const el=host();if(!el)return;const f=document.activeElement&&document.activeElement.id==='b4LateNote';if(f)return;
  el.innerHTML=`<div class="b4d" id="b4Late">${lateHtml()}</div>${tierHtml()?`<div class="b4d">${tierHtml()}</div>`:''}`}
 // Training: a player inside each open lesson. driver.html re-renders #train, so this re-attaches after each change.
 function decorate(){const tr=ctx.train||document.getElementById('train');if(!tr)return;const W=watched();
  tr.querySelectorAll('.tr[data-t]').forEach(row=>{const id=row.dataset.t,v=VIDS[id];const b=row.querySelector('b');if(!b)return;let tag=row.querySelector('.b4vtag');
   if(!v){if(tag)tag.remove();return}const txt=W[id]?'▶ Watched ✓':'▶ Video';if(!tag){b.insertAdjacentHTML('afterend',`<span class="b4vtag">${txt}</span>`)}else if(tag.textContent!==txt)tag.textContent=txt;
   const ls_=row.nextElementSibling;if(!ls_||!ls_.classList.contains('lesson')||ls_.querySelector('.b4vid'))return;const e=embedOf(v.url);if(!e)return;
   const player=e.kind==='video'?`<video src="${esc(e.src)}" controls playsinline preload="metadata"></video>`:`<iframe src="${esc(e.src)}" title="${esc(v.title||'Training video')}" loading="lazy" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe>`;
   const html=`<div class="b4vid" data-vid="${esc(id)}"><div class="fr">${player}</div><div class="vb"><span>▶ ${esc(v.title||'Watch this first')}${v.mins?' · '+esc(v.mins)+' min':''}</span><button type="button" data-b4="watched" data-id="${esc(id)}" class="${W[id]?'on':''}" aria-pressed="${!!W[id]}">${W[id]?'Watched ✓':'Mark watched'}</button></div></div>`;
   const back=ls_.querySelector('.lsback');back?back.insertAdjacentHTML('afterend',html):ls_.insertAdjacentHTML('afterbegin',html);
   const vd=ls_.querySelector('.b4vid video');if(vd)vd.addEventListener('ended',()=>{const w=watched();w[id]=Date.now();ls.set(WKEY,w);decorate()})})}
 let mo=null;function observe(){const tr=ctx.train||document.getElementById('train');if(!tr||mo)return;mo=new MutationObserver(()=>{mo.disconnect();try{decorate()}finally{mo.observe(tr,{childList:true,subtree:true})}});mo.observe(tr,{childList:true,subtree:true})}
 async function load(){const g=async p=>{try{const r=await fb.getDoc(fb.doc(fs,p));return r.exists()?r.data():null}catch(e){return null}};
  const [l,t,v]=await Promise.all([g('late/'+key+'_'+today()),g('public/tiers'),g('public/videos')]);LATE=l;
  try{TIERS=t&&t.json?JSON.parse(t.json):null}catch(e){TIERS=null}try{VIDS=v&&v.json?JSON.parse(v.json)||{}:{}}catch(e){VIDS={}}}
 async function sendLate(){if(RO||busy)return;const nb=document.getElementById('b4LateNote');if(nb)pick.note=nb.value.trim().slice(0,120);if(!pick.reason){msg={t:'Tap why you\'re late.',c:'bad'};renderHome();return}if(!pick.mins){msg={t:'Tap about how late.',c:'bad'};renderHome();return}
  const note=pick.note||'',dt=today();busy=true;msg={t:'',c:''};renderHome();
  const v={driverId:P.driverId,portal:key,date:dt,reason:pick.reason,mins:pick.mins,note,at:fb.serverTimestamp()};
  try{await fb.setDoc(fb.doc(fs,'late/'+key+'_'+dt),v);LATE={...v,at:Date.now()};open=false;busy=false;msg={t:'',c:''};renderHome()}
  catch(e){busy=false;msg={t:'It didn\'t send. Check your connection and try again, or text Konnor at 520-370-2162.',c:'bad'};renderHome()}}
 const onClick=ev=>{const b=ev.target.closest&&ev.target.closest('[data-b4]');if(!b)return;const a=b.dataset.b4;
  if(a==='watched'){ev.preventDefault();ev.stopPropagation();const w=watched(),id=b.dataset.id;if(w[id])delete w[id];else w[id]=Date.now();ls.set(WKEY,w);const box=b.closest('.b4vid');if(box)box.remove();decorate();return}
  if(RO)return;
  if(a==='lopen'){open=true;if(LATE&&LATE.date===today())pick={reason:LATE.reason,mins:+LATE.mins,note:LATE.note||''};msg={t:'',c:''};renderHome();return}
  if(a==='lclose'){open=false;msg={t:'',c:''};renderHome();return}
  if(a==='reason'||a==='mins'){const n=document.getElementById('b4LateNote');if(n)pick.note=n.value;pick[a]=a==='mins'?+b.dataset.v:b.dataset.v;msg={t:'',c:''};renderHome();return}
  if(a==='lsend'){sendLate();return}};
 document.addEventListener('click',onClick);
 const ready=load().then(()=>{renderHome();decorate();observe();window.__b4Ready=true});
 return{ready,refresh(p){if(p)P=p;renderHome();decorate();observe()},reload(){return load().then(()=>{renderHome();decorate()})},destroy(){document.removeEventListener('click',onClick);mo&&mo.disconnect()}}}

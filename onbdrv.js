// New-hire onboarding on the driver page (driver.html). One call: mountOnb(ctx) after P is loaded; call .refresh(P) after re-renders.
// ctx = {fs, P, key, fb:{doc,getDoc,setDoc,serverTimestamp}, today:()=>'YYYY-MM-DD', home (Home pane), go:tab=>void (showTab),
//        readOnly:bool, OB (window.DA_ONBOARD), office:'5203702162'}
// Shows on Home, at the top: "Get started" checklist (each step taps to where it's done), today's/tomorrow's ride-along, and
// first-week bonus progress (only when Konnor turned it on). Data: P.onb from the CEO app (portal JSON) plus the driver's own
// training/{key}, w9status/{key}, public/videos and the "watched" marks b4drv.js keeps on this phone.
// Writes: onbv/{key} {driverId,portal,vids,at} — which training videos were watched, so the office sees it too.
const ORDER=['w9','license','insurance','contract','videos','quiz','payout'];
const LBL={w9:['Fill out your W-9','So we can pay you. Takes 3 minutes.'],license:["Driver's license",'A clear photo of the front.'],insurance:['Car insurance','A photo of your current insurance card.'],
 contract:['Sign your agreement','About 5 minutes, filled in for you.'],videos:['Watch the training videos','Short clips inside your lessons.'],quiz:['Pass the quizzes + sign the handbook','One try per quiz, so read first.'],payout:['Choose how you get paid','Zelle, direct deposit or check.']};
const css=`
.onbd{margin:0 0 14px}.onbd .card{position:relative;overflow:hidden}
.onbd .ogs{border-color:rgba(212,175,55,.6);background:radial-gradient(140% 120% at 100% 0,rgba(212,175,55,.16),rgba(212,175,55,0) 55%),var(--card,#141414)}
.onbd .ohd{display:flex;align-items:center;gap:14px}.onbd .oring{--p:0;width:58px;height:58px;flex:none;border-radius:50%;display:grid;place-items:center;
 background:conic-gradient(var(--gold,#d4af37) calc(var(--p)*1%),rgba(255,255,255,.08) 0);transition:--p .8s}
.onbd .oring b{width:46px;height:46px;border-radius:50%;display:grid;place-items:center;background:var(--card,#141414);font:800 15px/1 'Space Grotesk',sans-serif;color:var(--gold,#d4af37)}
.onbd .ohd h3{margin:0;font-size:18px}.onbd .ohd p{margin:3px 0 0;font-size:13px;color:var(--soft,#9aa)}
.onbd .ostep{appearance:none;width:100%;display:flex;align-items:center;gap:12px;text-align:left;background:none;border:0;border-top:1px solid var(--line,#2a2a2a);color:inherit;padding:12px 0;font:inherit;cursor:pointer;transition:transform .15s}
.onbd .ostep:first-of-type{border-top:0}.onbd .ostep:active{transform:scale(.985)}.onbd .ostep:disabled{cursor:default}
.onbd .ono{width:28px;height:28px;flex:none;border-radius:50%;display:grid;place-items:center;font:800 13px/1 Inter,sans-serif;border:1.5px solid rgba(212,175,55,.55);color:var(--gold,#d4af37)}
.onbd .ostep.ok .ono{background:linear-gradient(160deg,#f3d77a,#b8901f);border-color:transparent;color:#111}.onbd .ostep.rev .ono{border-style:dashed}
.onbd .ostep span.t{flex:1;min-width:0}.onbd .ostep b{display:block;font-size:15px}.onbd .ostep small{display:block;font-size:12.5px;color:var(--soft,#9aa);margin-top:2px}
.onbd .ostep.ok b{opacity:.7}.onbd .ogo{font-size:13px;font-weight:700;color:var(--gold,#d4af37);white-space:nowrap}
.onbd .opay{display:flex;gap:6px;flex-wrap:wrap;margin:0 0 10px 40px}.onbd .opay a{flex:1 1 90px;text-align:center;text-decoration:none;border:1px solid rgba(212,175,55,.5);border-radius:12px;padding:10px 8px;font-weight:700;font-size:14px;color:var(--gold,#d4af37)}
.onbd .opay a[aria-disabled=true]{opacity:.5;pointer-events:none}
.onbd .oride{display:flex;gap:12px;align-items:center}.onbd .oride .ic{font-size:28px;line-height:1}.onbd .oride>div>b{font-size:15.5px}.onbd .oride p b{font-size:inherit;color:inherit}.onbd .oride p{margin:2px 0 0;font-size:13px;color:var(--soft,#9aa)}
.onbd .ofw .obar{height:10px;border-radius:99px;background:rgba(255,255,255,.08);overflow:hidden;margin:10px 0 4px}.onbd .ofw .obar i{display:block;height:100%;border-radius:99px;background:linear-gradient(90deg,#b8902a,var(--gold,#d4af37),#f4dc8a);transition:width .8s cubic-bezier(.2,.8,.2,1)}
.onbd .ofw h3{margin:0;font-size:16px}.onbd .ofw p{margin:4px 0 0;font-size:13px;color:var(--soft,#9aa)}
.onbd .odone{display:flex;align-items:center;gap:10px}.onbd .odone .ono{background:linear-gradient(160deg,#f3d77a,#b8901f);color:#111;border:0}
.onbflash{animation:onbfl 1.4s ease}@keyframes onbfl{0%,100%{box-shadow:none}30%{box-shadow:0 0 0 3px rgba(212,175,55,.8)}}
@media (prefers-reduced-motion:reduce){.onbd .ostep,.onbd .ofw .obar i{transition:none}.onbflash{animation:none}}
`;
const esc=s=>String(s==null?'':s).replace(/[&<>"]/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[x]));
const ls={get:(k,d)=>{try{const v=localStorage.getItem(k);return v==null?d:JSON.parse(v)}catch(e){return d}},set:(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}}};
const pk12=v=>{const m=/^(\d\d):(\d\d)$/.exec(v||'');if(!m)return'';const h=+m[1];return(h%12||12)+':'+m[2]+(h<12?' AM':' PM')};
const addD=(d,n)=>{const x=new Date(d+'T12:00:00Z');x.setUTCDate(x.getUTCDate()+n);return x.toISOString().slice(0,10)};
const nice=d=>new Date(d+'T12:00:00Z').toLocaleDateString('en-US',{month:'short',day:'numeric',timeZone:'UTC'});
const usd=n=>'$'+(+n||0).toLocaleString('en-US',{minimumFractionDigits:(+n%1)?2:0,maximumFractionDigits:2});

// Pure: step list from P plus what this page read itself. Exported for tests.
export function stepsOf(P,loc){loc=loc||{};P=P||{};const O=P.onb||{},S=O.steps||{},R=O.review||[],docs=P.docs||{},sent=loc.sent||{},vids=loc.vids||[],seen=loc.seen||{};
 const onFile=k=>!!S[k]||!!(docs[k]&&docs[k].onFile),sentK=k=>R.includes(k)||!!(docs[k]&&docs[k].pending)||!!sent[k];
 const st={w9:!!S.w9||!!loc.w9,license:onFile('license')||sentK('license'),insurance:onFile('insurance')||sentK('insurance'),
  contract:!!S.contract||!!(P.onFile&&P.onFile.contract)||!!(P.contract&&P.contract.status==='signed'),
  videos:!!S.videos||(vids.length>0&&vids.every(v=>seen[v])),quiz:!!S.quiz||!!loc.quiz,payout:!!S.payout};
 return ORDER.filter(k=>k!=='videos'||vids.length>0||'videos' in S).map(k=>({k,done:st[k],review:(k==='license'||k==='insurance')&&!onFile(k)&&sentK(k),title:LBL[k][0],sub:LBL[k][1]}))}

export function mountOnb(ctx){
 const {fs,key,fb}=ctx;let P=ctx.P;const RO=!!ctx.readOnly,today=()=>ctx.today(),OB=()=>ctx.OB||window.DA_ONBOARD||{lessons:[],handbook:{}},OFFICE=ctx.office||'5203702162';
 if(!document.getElementById('onbdCss')){const s=document.createElement('style');s.id='onbdCss';s.textContent=css;document.head.appendChild(s)}
 const st={w9:false,quiz:false,vids:[],seenSrv:[],readAt:0,payOpen:false,signed:false};
 const WKEY='b4watched:'+key,PKEY='onbPayAsk:'+key;
 let el=null;
 function box(){const home=ctx.home;if(!home)return null;if(el&&el.isConnected)return el;el=document.getElementById('onbTop');
  if(!el){el=document.createElement('div');el.id='onbTop';el.className='onbd'}const dx=document.getElementById('dxTop');
  if(dx&&dx.parentNode===home){if(dx.nextElementSibling!==el)dx.after(el)}else if(home.firstElementChild!==el)home.prepend(el);return el}
 const get=async p=>{try{const s=await fb.getDoc(fb.doc(fs,p));return s.exists()?s.data():null}catch(e){return null}};
 const quizOK=t=>{const o=OB();if(!o.lessons||!o.lessons.length)return true;const at=t&&t.attempts||{};
  return o.lessons.every(l=>{const a=at[l.id];return a&&Array.isArray(a.picks)&&l.quiz.every((q,i)=>a.picks[i]===q.a)})&&!!(t&&t.hbName&&t.hbVer===(o.handbook||{}).version)};
 async function read(force){if(P.gone)return;const now=Date.now();if(!force&&now-st.readAt<20000)return;st.readAt=now;
  const s=stepsOf(P,{...st,seen:ls.get(WKEY,{})});const need=k=>{const x=s.find(y=>y.k===k);return !x||!x.done};
  const jobs=[need('w9')?get('w9status/'+key).then(v=>{st.w9=!!v}):0,need('quiz')?get('training/'+key).then(v=>{st.quiz=quizOK(v)}):0,
   st.vids.length&&st.readAt!==now?0:get('public/videos').then(v=>{let V={};try{V=v&&v.json?JSON.parse(v.json):{}}catch(e){}st.vids=Object.keys(V).filter(k=>V[k]&&/^https:\/\//i.test(V[k].url||''))}),
   st.seenSrv.length?0:get('onbv/'+key).then(v=>{st.seenSrv=(v&&Array.isArray(v.vids))?v.vids:[]})];
  await Promise.all(jobs);paint();syncVids()}
 // Training videos watched on this phone → onbv/{key}, so the office knows. Only adds, only when something changed.
 let vBusy=false;async function syncVids(){if(RO||P.gone||vBusy||!st.vids.length)return;const W=ls.get(WKEY,{}),mine=st.vids.filter(v=>W[v]),all=[...new Set([...st.seenSrv,...mine])].filter(v=>st.vids.includes(v)).slice(0,40);
  if(all.length===st.seenSrv.filter(v=>st.vids.includes(v)).length)return;vBusy=true;
  try{await fb.setDoc(fb.doc(fs,'onbv/'+key),{driverId:P.driverId,portal:key,vids:all,at:fb.serverTimestamp()});st.seenSrv=all}catch(e){}vBusy=false}
 const steps=()=>stepsOf(P,{...st,seen:{...Object.fromEntries(st.seenSrv.map(v=>[v,1])),...ls.get(WKEY,{})}});
 const show=()=>{if(P.gone||P.applicant)return false;const O=P.onb;if(O)return O.show!==false;return((P.totals&&P.totals.days)||0)<14};
 function gsHtml(){if(!show())return'';const L=steps(),n=L.filter(s=>s.done).length,N=L.length,pct=Math.round(n/N*100);
  if(n===N)return(P.onb&&P.onb.day>3)?'':`<div class="card odone"><span class="ono">✓</span><div><b>You're all set</b><p class="note" style="margin:2px 0 0">Paperwork, training and payout are done. Welcome to the team!</p></div></div>`;
  const asked=ls.get(PKEY,'');let i=0;
  return`<div class="card ogs" id="onbGs"><div class="ohd"><span class="oring" style="--p:${pct}"><b>${pct}%</b></span><div><h3>Get started · ${n} of ${N} done</h3><p>Finish these before your first route. Tap a step to do it.</p></div></div>
  <div style="margin-top:8px">${L.map(s=>{i++;const pay=s.k==='payout'&&!s.done;return`<button type="button" class="ostep${s.done?' ok':s.review?' rev':''}" data-onbgo="${s.k}">
   <span class="ono">${s.done?'✓':i}</span><span class="t"><b>${esc(s.title)}</b><small>${s.done?(s.k==='license'||s.k==='insurance')&&s.review?'Sent, we\'ll check it soon':'Done':s.review?'Sent, we\'ll check it soon':pay&&asked?'Sent to the office: '+esc(asked)+'. We\'ll confirm.':esc(s.sub)}</small></span>${s.done?'':`<span class="ogo">${pay&&st.payOpen?'▲':'Go ›'}</span>`}</button>
   ${pay&&st.payOpen?`<div class="opay">${[['Zelle','Zelle phone or email: '],['Direct deposit','I\'ll send my bank details.'],['Check','Please mail checks to: ']].map(([m,t])=>`<a href="sms:${OFFICE}?&body=${encodeURIComponent(`Hi, this is ${P.name||P.first}. Please pay me by ${m}. ${t}`)}" data-onbpay="${esc(m)}"${RO?' aria-disabled="true"':''}>${esc(m)}</a>`).join('')}</div>`:''}`}).join('')}</div></div>`}
 function rideHtml(){const O=P.onb||{},t=today(),R=(O.ride||[]).filter(r=>r&&(r.date===t||r.date===addD(t,1)));
  return R.map(r=>{const when=r.date===t?'today':'tomorrow';return`<div class="card oride" data-onbride="${esc(r.date)}"><span class="ic">🤝</span><div><b>Ride-along ${when}${r.date===t?'':' ('+esc(nice(r.date))+')'}</b><p>${r.role==='new'?`You're riding with <b>${esc(r.with)}</b>, one of our top drivers.`:`<b>${esc(r.with)}</b> is riding with you to learn the route. Thanks for showing them the ropes!`}${r.pickup?' Pickup '+esc(pk12(r.pickup))+'.':''}${r.note?' '+esc(/[.!?]$/.test(r.note)?r.note:r.note+'.'):''}</p></div></div>`}).join('')}
 function fwHtml(){const f=(P.onb||{}).fwb;if(!f||!f.n||P.gone)return'';const amt=usd(f.amount);
  if(f.status==='progress'){const d=Math.min(f.day||0,f.n);return`<div class="card ofw" id="onbFw"><h3>${d?`Day ${d} of ${f.n}`:`${f.n} days to go`} — first-week bonus ${amt}</h3><div class="obar"><i style="width:${Math.round(d/f.n*100)}%"></i></div><p>Work your first ${f.n} days with ${f.x}%+ of packages delivered.${f.rate!=null&&d?` You're at ${f.rate}% so far.`:''}</p></div>`}
  if(f.status==='pending')return`<div class="card ofw" id="onbFw"><h3>🎉 First-week bonus earned — ${amt}</h3><div class="obar"><i style="width:100%"></i></div><p>${f.rate}% delivered over your first ${f.n} days. Konnor approves it, then it's added to your pay.</p></div>`;
  if(f.status==='approved')return(P.onb.day||0)>f.n+7?'':`<div class="card ofw" id="onbFw"><h3>✓ First-week bonus ${amt} added to your pay</h3><p>Nice work on your first week!</p></div>`;
  if(f.status==='missed')return(P.onb.day||0)>f.n+3?'':`<div class="card ofw" id="onbFw"><h3>First-week bonus: not this time</h3><p>${f.rate}% delivered over your first ${f.n} days (${f.x}% needed). Keep it up — weekly bonuses are still on.</p></div>`;
  return''}
 function paint(){const b=box();if(!b)return;const h=P.gone?'':gsHtml()+rideHtml()+fwHtml();if(b._h!==h){b.innerHTML=h;b._h=h}b.style.display=h?'':'none';window.__onbReady=true}
 // Tap a step → open the tab where it's done and point at it.
 function point(sel,open){const t=typeof sel==='string'?document.querySelector(sel):sel;if(!t)return false;if(open){const dt=t.closest('details')||(t.tagName==='DETAILS'?t:null);if(dt)dt.open=true}
  setTimeout(()=>{try{t.scrollIntoView({block:'center',behavior:'smooth'})}catch(e){t.scrollIntoView()}t.classList.remove('onbflash');void t.offsetWidth;t.classList.add('onbflash')},120);return true}
 const tabOf=n=>{const p=n&&n.closest&&n.closest('.pane');return p?p.dataset.pane:''};
 function go(k){const g=t=>{try{ctx.go&&ctx.go(t)}catch(e){}};
  if(k==='w9'){const w=document.getElementById('w9drv');if(w){g(tabOf(w)||'pay');point(w);return}g('help');point('#docs');return}
  if(k==='license'){const f=document.getElementById('licF');if(f&&f.closest('#start')){g('home');point(f.closest('.step')||'#start');return}g('help');point('#f_license',true)||point('#docs');return}
  if(k==='insurance'){g('help');point('#f_insurance',true)||point('#docs');return}
  if(k==='contract'){g('home');const s=document.querySelector('#start [data-s="sign"]');point(s?(s.closest('.step')||s):'#start')||point('#todo');return}
  if(k==='videos'||k==='quiz'){g('learn');point('#train');return}
  if(k==='payout'){st.payOpen=!st.payOpen;paint();return}}
 const onClick=ev=>{const p=ev.target.closest&&ev.target.closest('[data-onbpay]');if(p){if(RO){ev.preventDefault();return}ls.set(PKEY,p.dataset.onbpay);st.payOpen=false;setTimeout(paint,60);return}
  const b=ev.target.closest&&ev.target.closest('[data-onbgo]');if(b&&el&&el.contains(b)){ev.preventDefault();go(b.dataset.onbgo);return}
  if(ev.target.closest&&ev.target.closest('[data-b4="watched"]'))setTimeout(()=>{paint();syncVids()},300)};
 document.addEventListener('click',onClick);
 paint();read(true);
 return{refresh(p){if(p)P=p;paint();read(false)},steps,destroy(){document.removeEventListener('click',onClick);if(el)el.remove()}}}

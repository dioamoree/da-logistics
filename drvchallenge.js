// Crew challenge card on the driver page (driver.html add-on). Read-only: everything comes from P.chal, which the team app
// works out from real delivery records (challenge.js portalPart). The reward is whatever Konnor or Bryan typed; nothing here
// is a pay promise. Blacklisted drivers (P.gone) and pages without P.chal show nothing.
// mountChallenge(ctx) with ctx = {P, home (Home pane), today:()=>'YYYY-MM-DD', readOnly}. Call .refresh(P) when P is re-read.
const css=`
.dch{margin:0 0 14px;padding:16px;border-radius:22px;border:1px solid rgba(212,175,55,.5);background:radial-gradient(120% 90% at 100% 0,rgba(212,175,55,.2),transparent 60%),linear-gradient(160deg,#1b1810,#0f0e0b 70%);box-shadow:0 16px 40px rgba(0,0,0,.42);position:relative;overflow:hidden}
.dch.won{border-color:#d4af37;box-shadow:0 0 0 1px rgba(212,175,55,.4),0 16px 44px rgba(212,175,55,.16)}
.dch.soon{border-color:rgba(255,255,255,.14);background:linear-gradient(160deg,#17161300,#121110)}
.dch .k{display:flex;align-items:center;gap:6px;font:700 11px/1 Inter,sans-serif;letter-spacing:.14em;color:#d4af37;text-transform:uppercase}
.dch h3{margin:6px 0 0;font:700 21px/1.15 'Space Grotesk',Inter,sans-serif;overflow-wrap:anywhere}
.dch .when{margin:3px 0 0;color:var(--soft,#a8a29a);font-size:13px}
.dch .ring{display:flex;align-items:center;gap:14px;margin:14px 0 0}
.dch .ring svg{flex:none}.dch .ring .rv{font:700 34px/1 'Space Grotesk',sans-serif;color:#f3d77a}.dch .ring .rl{color:var(--soft,#a8a29a);font-size:13.5px;margin-top:4px}
.dch .arc{transition:stroke-dashoffset 1s cubic-bezier(.2,.8,.2,1)}
.dch .bar{position:relative;height:10px;border-radius:99px;background:rgba(255,255,255,.08);margin:12px 0 4px}.dch .bar i{display:block;height:100%;border-radius:99px;background:linear-gradient(90deg,#b8902a,#d4af37,#f4dc8a)}
.dch .bar em{position:absolute;top:-4px;width:2px;height:18px;background:#f5f1e6;border-radius:2px;transform:translateX(-1px)}
.dch .chips{display:flex;flex-wrap:wrap;gap:6px;margin:12px 0 0}.dch .chips span{display:inline-flex;align-items:center;gap:5px;font:700 12.5px Inter,sans-serif;padding:5px 10px;border-radius:99px;border:1px solid rgba(255,255,255,.14);color:#e9e2d0;white-space:nowrap}
.dch .chips span.g{color:#1a1405;background:linear-gradient(135deg,#f4dc8a,#d4af37 55%,#b8902a);border-color:#d4af37}
.dch .rw{display:flex;gap:10px;align-items:flex-start;margin:12px 0 0;padding:11px 12px;border-radius:14px;border:1px dashed rgba(212,175,55,.55);background:rgba(212,175,55,.06);font-size:14.5px;overflow-wrap:anywhere}.dch .rw svg{flex:none;color:#d4af37;margin-top:2px}
.dch .who{margin:12px 0 0;border-top:1px solid rgba(255,255,255,.08);padding-top:8px}.dch .who h4{margin:0 0 6px;font:600 13px Inter,sans-serif;color:var(--soft,#a8a29a)}
.dch .wr{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:2px 10px;align-items:center;padding:4px 0;font-size:14px}.dch .wr.me b:first-child{color:#f3d77a}
.dch .wr i{grid-column:1/-1;display:block;height:4px;border-radius:99px;background:rgba(255,255,255,.06);overflow:hidden}.dch .wr i s{display:block;height:100%;background:rgba(212,175,55,.75);border-radius:99px;text-decoration:none}
.dch .wr b{font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.dch .wr b+b{font-family:'Space Grotesk',sans-serif;font-weight:700}
.dch .fine{margin:10px 0 0;font-size:12px;color:var(--soft,#a8a29a)}
.dch+.dch{margin-top:-2px}
.dchcel{position:fixed;inset:0;z-index:2147483000;display:flex;align-items:center;justify-content:center;padding:20px;background:rgba(0,0,0,.74);-webkit-backdrop-filter:blur(4px);backdrop-filter:blur(4px)}
html.uxT2 .dchcel{zoom:1.22}
.dchcel .cc{position:relative;max-width:340px;width:100%;text-align:center;padding:26px 20px 20px;border-radius:24px;border:1px solid #d4af37;background:radial-gradient(circle at 50% 0,rgba(212,175,55,.3),#141210 65%);color:#f5f1e6;box-shadow:0 20px 60px rgba(0,0,0,.6);animation:dchPop .5s cubic-bezier(.2,1.4,.4,1) both}
.dchcel .md{width:86px;height:86px;margin:0 auto 12px;border-radius:50%;display:grid;place-items:center;color:#1a1405;background:linear-gradient(135deg,#f4dc8a,#d4af37 55%,#b8902a);box-shadow:0 0 0 6px rgba(212,175,55,.18),0 0 40px rgba(212,175,55,.45);animation:dchGlow 1.6s ease-in-out infinite alternate}
.dchcel h4{margin:0;font:700 23px/1.15 'Space Grotesk',sans-serif;overflow-wrap:anywhere}.dchcel p{margin:6px 0 0;color:#cfc8bb;font-size:14.5px;overflow-wrap:anywhere}
.dchcel button{margin-top:16px;min-height:48px;width:100%;border:0;border-radius:14px;font:700 16px Inter,sans-serif;background:linear-gradient(160deg,#f3d77a,#d4af37 55%,#b8901f);color:#0b0b0b;cursor:pointer}
.dchcel .cf{position:absolute;top:40%;left:50%;width:8px;height:12px;border-radius:2px;opacity:0;animation:dchConf 1.4s cubic-bezier(.2,.7,.3,1) forwards}
@keyframes dchPop{from{opacity:0;transform:scale(.8) translateY(12px)}to{opacity:1;transform:none}}
@keyframes dchGlow{from{box-shadow:0 0 0 6px rgba(212,175,55,.18),0 0 24px rgba(212,175,55,.3)}to{box-shadow:0 0 0 10px rgba(212,175,55,.1),0 0 52px rgba(212,175,55,.55)}}
@keyframes dchConf{0%{opacity:1;transform:translate(-50%,-50%) rotate(0)}100%{opacity:0;transform:translate(calc(-50% + var(--x)),calc(-50% + var(--y))) rotate(var(--r))}}
@media (prefers-reduced-motion:reduce){.dchcel .cc,.dchcel .md{animation:none}.dchcel .cf{display:none}.dch .arc{transition:none}}`;
const esc=v=>String(v==null?'':v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const nf=n=>(+n||0).toLocaleString('en-US');
const r1=v=>Math.round(v*10)/10;
const nice=s=>{if(!/^\d{4}-\d\d-\d\d$/.test(s||''))return '';const [y,m,d]=s.split('-').map(Number);return new Date(Date.UTC(y,m-1,d,12)).toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric',timeZone:'UTC'})};
const SV=(d,w)=>`<svg viewBox="0 0 24 24" width="${w||18}" height="${w||18}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${d}</svg>`;
const IC={trophy:'<path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0V4Z"/><path d="M17 5h3v2a3 3 0 0 1-3 3M7 5H4v2a3 3 0 0 0 3 3"/>',gift:'<rect x="3" y="8" width="18" height="4" rx="1"/><path d="M12 8v13M5 12v9h14v-9M12 8c-2-3-6-3-6-.5S10 8 12 8Zm0 0c2-3 6-3 6-.5S14 8 12 8Z"/>',users:'<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 7M18 14a5.5 5.5 0 0 1 3.5 6"/>',clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'};
const TL={pk:'Team packages',rate:'Team success rate',zerofail:'Zero-failed days',show:'Everyone shows up'};
const pctT=t=>t==='rate'||t==='show';
export function mountChallenge(ctx){
 let P=ctx.P;const RO=!!ctx.readOnly;
 if(!document.getElementById('dchCss')){const s=document.createElement('style');s.id='dchCss';s.textContent=css;document.head.appendChild(s)}
 const box=document.createElement('div');box.id='dchBox';box.hidden=true;
 const home=ctx.home;if(home){const at=home.querySelector(':scope>#dslot')||home.querySelector(':scope>#dho')||home.querySelector('#today');home.insertBefore(box,at?at.nextSibling:home.firstChild)}
 const L=()=>P&&!P.gone&&Array.isArray(P.chal)?P.chal.filter(c=>c&&c.id&&TL[c.ty]):[];
 function ring(c){const p=Math.max(0,Math.min(100,+c.pct||0)),R=34,C=2*Math.PI*R;
  return`<svg width="84" height="84" viewBox="0 0 84 84" role="img" aria-label="${p}% ${pctT(c.ty)?'success':'of the goal'}"><circle cx="42" cy="42" r="${R}" fill="none" stroke="rgba(255,255,255,.09)" stroke-width="9"/>
  <circle class="arc" cx="42" cy="42" r="${R}" fill="none" stroke="url(#dchG${esc(c.id)})" stroke-width="9" stroke-linecap="round" stroke-dasharray="${C.toFixed(1)}" stroke-dashoffset="${(C*(1-p/100)).toFixed(1)}" transform="rotate(-90 42 42)"/>
  <defs><linearGradient id="dchG${esc(c.id)}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f4dc8a"/><stop offset=".55" stop-color="#d4af37"/><stop offset="1" stop-color="#b8902a"/></linearGradient></defs>
  <text x="42" y="47" text-anchor="middle" fill="#f5f1e6" style="font:700 16px 'Space Grotesk',sans-serif">${pctT(c.ty)?(c.v==null?'—':Math.round(c.v)+'%'):p+'%'}</text></svg>`}
 function value(c){if(c.ty==='pk')return[nf(c.v),`of ${nf(c.t)} packages${c.v<c.t?' · '+nf(c.t-c.v)+' to go':''}`];
  if(c.ty==='zerofail')return[nf(c.v),`of ${nf(c.t)} zero-failed ${c.t===1?'day':'days'}`];
  if(c.ty==='rate')return[c.v==null?'—':r1(c.v)+'%',c.pk?`delivered without a fail · goal ${r1(c.t)}%`:`no deliveries yet · goal ${r1(c.t)}%`];
  return[c.v==null?'—':r1(c.v)+'%',c.yes?`${nf(c.came)} of ${nf(c.yes)} shifts showed up · goal ${r1(c.t)}%`:`no shifts yet · goal ${r1(c.t)}%`]}
 function status(c){if(c.st==='soon')return`<span>${SV(IC.clock,13)} Starts ${esc(nice(c.from))}</span>`;
  if(c.st==='won')return`<span class="g">${SV(IC.trophy,13)} ${c.left?'Goal reached!':'You did it!'}</span>`+(c.left?`<span>${c.left} ${c.left===1?'day':'days'} left</span>`:'');
  if(c.st==='missed')return'<span>Ended · not this time</span>';
  const ok=pctT(c.ty)&&c.v!=null&&c.v>=c.t;return`<span>${SV(IC.clock,13)} ${c.left} ${c.left===1?'day':'days'} left${c.left===1?' (today)':''}</span>${ok?'<span class="g">On track</span>':''}`}
 function mine(c){if(c.ty==='show'){const m=Array.isArray(c.me)?c.me:[0,0];return m[1]?`You: ${nf(m[0])} of ${nf(m[1])} shifts`:''}return+c.me>0?`You: ${nf(c.me)} packages`:''}
 function who(c){if(!Array.isArray(c.ind)||!c.ind.length)return'';const mx=Math.max(1,...c.ind.map(x=>+x[1]||0));
  return`<div class="who"><h4>${SV(IC.users,13)} Team${c.ty==='show'?' (shifts showed up)':c.ty==='zerofail'||c.ty==='rate'?' (packages)':''}</h4>${c.ind.map((x,i)=>{const me=c.mi===i;
   return`<div class="wr${me?' me':''}"><b>${esc(x[0])}${me?' (you)':''}</b><b>${c.ty==='show'?nf(x[1])+'/'+nf(x[2]):nf(x[1])}</b><i><s style="width:${Math.round((+x[1]||0)/(c.ty==='show'?Math.max(1,+x[2]||1):mx)*100)}%"></s></i></div>`}).join('')}</div>`}
 function card(c){const [v,l]=value(c),soon=c.st==='soon',m=mine(c);
  return`<section class="dch ${esc(c.st)}" data-dch="${esc(c.id)}" aria-label="Team challenge"><div class="k">${SV(IC.trophy,14)} Team challenge</div><h3>${esc(c.ti)}</h3>
  <p class="when">${esc(TL[c.ty])} · ${esc(nice(c.from))} – ${esc(nice(c.to))}</p>
  ${soon?'':`<div class="ring">${ring(c)}<div><div class="rv">${esc(v)}</div><div class="rl">${esc(l)}</div></div></div>${pctT(c.ty)?`<div class="bar" aria-hidden="true"><i style="width:${Math.max(0,Math.min(100,+c.pct||0))}%"></i><em style="left:${Math.max(0,Math.min(100,+c.t))}%"></em></div>`:''}`}
  <div class="chips">${status(c)}${m&&!soon?`<span>${esc(m)}</span>`:''}</div>
  ${c.rw?`<div class="rw">${SV(IC.gift,18)}<div><b>Reward:</b> ${esc(c.rw)}</div></div>`:''}
  ${soon?'':who(c)}
  <p class="fine">Counts come from the deliveries logged by the office${pctT(c.ty)?'; the final number is set on the last day':''}. The reward is set by Konnor and Bryan.</p></section>`}
 function paint(){const A=L();if(!A.length){box.hidden=true;box.innerHTML='';return}box.hidden=false;box.innerHTML=A.map(card).join('');celebrate(A)}
 let celT=null;
 // Waits for any other celebration on the page (streak milestones) to close first, so two never stack.
 function celebrate(A){if(RO||celT)return;const c=A.find(x=>x.st==='won');if(!c)return;const k='dch:cel:'+c.id;try{if(localStorage.getItem(k))return}catch(e){return}
  let n=0;const tick=()=>{celT=null;if(document.querySelector('.dchcel'))return;if(document.querySelector('.dskcel,dialog[open]')&&n++<150){celT=setTimeout(tick,700);return}show(c,k)};celT=setTimeout(tick,1200)}
 function show(c,k){try{localStorage.setItem(k,'1')}catch(e){return}
  const red=matchMedia('(prefers-reduced-motion:reduce)').matches,o=document.createElement('div');o.className='dchcel';o.setAttribute('role','dialog');o.setAttribute('aria-modal','true');o.setAttribute('aria-labelledby','dchCelT');
  o.innerHTML=`<div class="cc">${red?'':Array.from({length:22},(_,i)=>`<i class="cf" style="background:${['#d4af37','#f4dc8a','#fff3c4','#b8902a'][i%4]};--x:${Math.round(Math.cos(i/22*6.283)*(120+i*3))}px;--y:${Math.round(Math.sin(i/22*6.283)*(140+i*2))}px;--r:${i*37}deg;animation-delay:${i*18}ms"></i>`).join('')}
  <div class="md">${SV(IC.trophy,42)}</div><h4 id="dchCelT">The team did it!</h4><p>${esc(c.ti)}</p>${c.rw?`<p><b style="color:#f3d77a">Reward:</b> ${esc(c.rw)}</p>`:''}<button type="button" data-dchclose>Nice!</button></div>`;
  document.documentElement.appendChild(o);const close=()=>o.remove();o.addEventListener('click',e=>{if(e.target===o||e.target.closest('[data-dchclose]'))close()});
  const btn=o.querySelector('button');try{btn.focus({preventScroll:true})}catch(e){}document.addEventListener('keydown',function k2(e){if(e.key==='Escape'){close();document.removeEventListener('keydown',k2)}})}
 paint();
 return{refresh(np){if(np)P=np;paint()},el:box}}

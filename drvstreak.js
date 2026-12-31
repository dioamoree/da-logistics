// Driver streaks & weekly goal (driver.html add-on). Recognition only: streaks never change pay and nothing is promised.
// mountStreaks(ctx) with ctx = {fs, P, key, fb:{doc,getDoc,setDoc,serverTimestamp}, today:()=>'YYYY-MM-DD', home (pane), readOnly}
// Numbers come from P.strk (computed by the team app from real delivery records, see streaks.js). No private reads:
// the only read/write is the driver's own goal, drvgoal/{key} {driverId, portal, goal:int 0..3000 (0 = "beat last week"), at}.
// Blacklisted drivers (P.gone) and pages without P.strk show nothing.
const css=`
.dsk{margin:0 0 14px;padding:16px;border-radius:20px;border:1px solid rgba(212,175,55,.4);background:linear-gradient(160deg,rgba(212,175,55,.1),rgba(20,18,14,.94) 55%);box-shadow:0 14px 34px rgba(0,0,0,.38)}
.dsk h3{margin:0;font:700 19px/1.2 'Space Grotesk',Inter,sans-serif}.dsk .sub{margin:3px 0 0;color:var(--soft,#a8a29a);font-size:13px}
.dsk .g2{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;margin:12px 0 0}
.dsk .st{border:1px solid rgba(255,255,255,.1);border-radius:16px;padding:12px;background:rgba(0,0,0,.25)}
.dsk .st b{display:block;font:700 30px/1 'Space Grotesk',sans-serif;color:#f3d77a}.dsk .st b{display:flex;align-items:center;gap:6px}.dsk .st b i.ic{display:inline-flex;color:#d4af37}
.dskcel .md{color:#1a1405}
.dsk .st span{display:block;font-size:13px;font-weight:600;margin-top:5px}.dsk .st small{display:block;color:var(--soft,#a8a29a);font-size:12px;margin-top:2px}
.dsk .goal{margin:12px 0 0;border:1px solid rgba(255,255,255,.1);border-radius:16px;padding:12px;background:rgba(0,0,0,.25)}
.dsk .gtop{display:flex;justify-content:space-between;align-items:baseline;gap:8px;flex-wrap:wrap}.dsk .gtop b{font:700 18px 'Space Grotesk',sans-serif}
.dsk .bar{height:10px;border-radius:99px;background:rgba(255,255,255,.08);overflow:hidden;margin:8px 0 6px}
.dsk .bar i{display:block;height:100%;border-radius:99px;background:linear-gradient(90deg,#b8902a,#d4af37,#f4dc8a);transition:width .6s cubic-bezier(.2,.8,.2,1)}
.dsk .gnote{font-size:13px;color:var(--soft,#a8a29a)}.dsk .gnote.win{color:#f3d77a;font-weight:700}
.dsk .lnk{background:none;border:0;color:#f3d77a;font:600 13.5px Inter,sans-serif;padding:6px 0;cursor:pointer;min-height:36px;text-decoration:underline;text-underline-offset:3px}
.dsk .gedit{display:flex;gap:8px;flex-wrap:wrap;margin-top:8px}.dsk .gedit input{flex:1 1 120px;min-height:46px;border-radius:12px;border:1px solid rgba(255,255,255,.18);background:rgba(0,0,0,.4);color:inherit;font:16px Inter,sans-serif;padding:0 12px}
.dsk .gedit button{min-height:46px;border-radius:12px;border:0;padding:0 16px;font:700 15px Inter,sans-serif;cursor:pointer;background:linear-gradient(160deg,#f3d77a,#d4af37 55%,#b8901f);color:#0b0b0b}
.dsk .gedit button.gh{background:transparent;color:#f3d77a;border:1px solid rgba(212,175,55,.45)}
.dsk .pbs{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:8px;margin:12px 0 0}
.dsk .pb{border-radius:14px;padding:10px 12px;border:1px solid rgba(255,255,255,.08)}.dsk .pb small{display:block;color:var(--soft,#a8a29a);font-size:12px}.dsk .pb b{font:700 18px 'Space Grotesk',sans-serif}.dsk .pb em{display:block;font-style:normal;color:var(--soft,#a8a29a);font-size:12px}
.dsk .ms{display:flex;flex-wrap:wrap;gap:6px;margin:12px 0 0}
.dsk .m{display:inline-flex;align-items:center;gap:5px;padding:6px 10px;border-radius:99px;font:700 12.5px Inter,sans-serif;border:1px solid rgba(255,255,255,.14);color:var(--soft,#a8a29a)}
.dsk .m.on{color:#1a1405;background:linear-gradient(135deg,#f4dc8a,#d4af37 55%,#b8902a);border-color:#d4af37}
.dsk .nx{font-size:13px;color:var(--soft,#a8a29a);margin:8px 0 0}
.dskg #dxGoal{margin:10px 0 0;border:1px solid rgba(255,255,255,.1);border-radius:16px;padding:12px;background:rgba(0,0,0,.25)}
.dskg #dxGoal>.card{background:none;border:0;box-shadow:none;padding:0;margin:0;contain:none}
.dskg #dxGoal h3{margin:0 0 4px;font:700 18px 'Space Grotesk',sans-serif}
.dskg #dxGoal .dxbig{font-size:22px}
.dsk .fine{font-size:12px;color:var(--soft,#a8a29a);margin:10px 0 0}
.dskcel{font-family:Inter,sans-serif;position:fixed;inset:0;z-index:2147483000;display:flex;align-items:center;justify-content:center;padding:20px;background:rgba(0,0,0,.72);-webkit-backdrop-filter:blur(4px);backdrop-filter:blur(4px)}
html.uxT2 .dskcel{zoom:1.22}
.dskcel .cc{position:relative;max-width:340px;width:100%;text-align:center;padding:26px 20px 20px;border-radius:24px;border:1px solid #d4af37;background:radial-gradient(circle at 50% 0,rgba(212,175,55,.28),#141210 65%);color:#f5f1e6;box-shadow:0 20px 60px rgba(0,0,0,.6);animation:dskPop .5s cubic-bezier(.2,1.4,.4,1) both}
.dskcel .md{width:86px;height:86px;margin:0 auto 12px;border-radius:50%;display:grid;place-items:center;font-size:42px;background:linear-gradient(135deg,#f4dc8a,#d4af37 55%,#b8902a);box-shadow:0 0 0 6px rgba(212,175,55,.18),0 0 40px rgba(212,175,55,.45);animation:dskGlow 1.6s ease-in-out infinite alternate}
.dskcel h4{margin:0;font:700 23px/1.15 'Space Grotesk',sans-serif}.dskcel p{margin:6px 0 0;color:#cfc8bb;font-size:14.5px}
.dskcel button{margin-top:16px;min-height:48px;width:100%;border:0;border-radius:14px;font:700 16px Inter,sans-serif;background:linear-gradient(160deg,#f3d77a,#d4af37 55%,#b8901f);color:#0b0b0b;cursor:pointer}
.dskcel .cf{position:absolute;top:40%;left:50%;width:8px;height:12px;border-radius:2px;opacity:0;animation:dskConf 1.4s cubic-bezier(.2,.7,.3,1) forwards}
@keyframes dskPop{from{opacity:0;transform:scale(.8) translateY(12px)}to{opacity:1;transform:none}}
@keyframes dskGlow{from{box-shadow:0 0 0 6px rgba(212,175,55,.18),0 0 24px rgba(212,175,55,.3)}to{box-shadow:0 0 0 10px rgba(212,175,55,.1),0 0 52px rgba(212,175,55,.55)}}
@keyframes dskConf{0%{opacity:1;transform:translate(-50%,-50%) rotate(0)}100%{opacity:0;transform:translate(calc(-50% + var(--x)),calc(-50% + var(--y))) rotate(var(--r))}}
@media (prefers-reduced-motion:reduce){.dskcel .cc,.dskcel .md{animation:none}.dskcel .cf{display:none}.dsk .bar i{transition:none}}`;
const esc=v=>String(v==null?'':v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const nf=n=>(+n||0).toLocaleString('en-US');
const nice=s=>{if(!/^\d{4}-\d\d-\d\d$/.test(s||''))return '';const [y,m,d]=s.split('-').map(Number);return new Date(Date.UTC(y,m-1,d,12)).toLocaleDateString('en-US',{month:'short',day:'numeric',timeZone:'UTC'})};
const plural=(n,a,b)=>n===1?a:b;
const ALL=[100,500,1000,2500,5000,10000];
const SV=(d,w)=>`<svg viewBox="0 0 24 24" width="${w||20}" height="${w||20}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${d}</svg>`;
const IC={flame:'<path d="M12 2.5c.6 3.2 2.6 4.9 4.3 6.7A7 7 0 0 1 19 14a7 7 0 0 1-14 0c0-2.3 1-4.2 2.4-5.6.3 1.7 1.1 2.9 2.3 3.6C9.6 8.4 10.6 5 12 2.5Z"/><path d="M12 21a3 3 0 0 1-3-3c0-1.7 1.4-2.6 3-4.5 1.6 1.9 3 2.8 3 4.5a3 3 0 0 1-3 3Z"/>',check:'<circle cx="12" cy="12" r="9"/><path d="m8 12.5 2.8 2.8L16.5 9.5"/>',star:'<path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9Z"/>',medal:'<circle cx="12" cy="15" r="6"/><path d="M8.5 9.5 6 2h4l2 5 2-5h4l-2.5 7.5"/>',ring:'<circle cx="12" cy="12" r="7"/>'};
export function mountStreaks(ctx){
 const {fs,key,fb}=ctx;let P=ctx.P;const st={goal:null,loaded:false,edit:false,busy:false,msg:''};
 if(!document.getElementById('dskCss')){const s=document.createElement('style');s.id='dskCss';s.textContent=css;document.head.appendChild(s)}
 const box=document.createElement('div');box.id='dsk';box.hidden=true;
 const gbox=document.createElement('div');gbox.id='dskGoals';gbox.hidden=true;
 const home=ctx.home;if(home){const after=home.querySelector('#week')||home.firstElementChild;home.insertBefore(box,after?after.nextSibling:null);home.insertBefore(gbox,box.nextSibling)}
 const toast=m=>{try{if(window.DX&&DX.toast)return DX.toast(m)}catch(e){}st.msg=m;paint()};
 const S=()=>P&&!P.gone&&P.strk&&P.strk.v===1?P.strk:null;
 async function load(){try{const r=await fb.getDoc(fb.doc(fs,'drvgoal/'+key));const g=r.exists()?+r.data().goal:0;st.goal=Number.isInteger(g)&&g>0?g:0}catch(e){st.goal=0}st.loaded=true;paint();celebrate()}
 function goalOf(s){const own=st.goal>0?st.goal:0;return own?{n:own,own:true}:s.wk.auto>0?{n:s.wk.auto,own:false}:null}
 function paint(){const s=S();const dx=document.getElementById('dxGoal');if(!s){box.hidden=true;box.innerHTML='';gbox.hidden=true;if(dx&&dx.parentNode===gbox){const h=ctx.home;h&&h.appendChild(dx)}gbox.innerHTML='';return}box.hidden=false;box.className='dsk';gbox.hidden=false;gbox.className='dsk dskg';
  const g=goalOf(s),pk=s.wk.pk,pct=g?Math.min(100,Math.round(pk/g.n*100)):0,left=g?Math.max(0,g.n-pk):0;
  const earned=new Set(s.ms.map(m=>m.k)),ro=!!ctx.readOnly;
  const pace=s.pb.pace;
  box.innerHTML=`<h3>Your streaks</h3><p class="sub">From your delivery records. Just for bragging rights.</p>
  <div class="g2">
   <div class="st"><b>${s.perf.cur}<i class="ic">${SV(IC.flame,22)}</i></b><span>Perfect ${plural(s.perf.cur,'day','days')} in a row</span><small>No failed or not-delivered packages · best ${s.perf.best}</small></div>
   ${s.show.n?`<div class="st"><b>${s.show.cur}<i class="ic">${SV(IC.check,22)}</i></b><span>Showed up when scheduled</span><small>${plural(s.show.cur,'Shift','Shifts')} in a row you said Yes · best ${s.show.best}</small></div>`
    :`<div class="st"><b>${s.pw.cur}<i class="ic">${SV(IC.star,22)}</i></b><span>Perfect ${plural(s.pw.cur,'week','weeks')} in a row</span><small>Best ${s.pw.best}</small></div>`}
  </div>
  ${s.pb.day||s.pb.week||pace?`<div class="pbs">${s.pb.day?`<div class="pb"><small>Most in a day</small><b>${nf(s.pb.day.pk)}</b><em>${esc(nice(s.pb.day.date))}</em></div>`:''}${s.pb.week?`<div class="pb"><small>Best week</small><b>${nf(s.pb.week.pk)}</b><em>Week of ${esc(nice(s.pb.week.w))}</em></div>`:''}${pace?`<div class="pb"><small>Fastest pace</small><b>${pace.ph}/hr</b><em>${esc(nice(pace.date))}</em></div>`:''}</div>`:''}
  <div class="ms" aria-label="Milestones">${ALL.filter(n=>earned.has('p'+n)||n<=Math.max(1000,(s.next&&+s.next.k.slice(1))||0)).map(n=>`<span class="m${earned.has('p'+n)?' on':''}">${SV(earned.has('p'+n)?IC.medal:IC.ring,14)} ${nf(n)}</span>`).join('')}<span class="m${earned.has('pw4')?' on':''}">${SV(earned.has('pw4')?IC.medal:IC.ring,14)} 4 perfect weeks</span></div>
  ${s.next?`<p class="nx">${nf(s.next.need)} more ${plural(s.next.need,'package','packages')} to ${esc(s.next.l)} (${nf(s.tot)} so far).</p>`:`<p class="nx">${nf(s.tot)} packages delivered. Legend.</p>`}
  ${s.pw4?`<p class="nx">Perfect weeks in a row: ${s.pw4.have} of 4.</p>`:''}
  <p class="fine">Streaks are for recognition only and don't change your pay.</p>`;
  gbox.innerHTML=`<h3>Goals this week</h3><p class="sub">Packages and pay, side by side.</p>
  <div class="goal" id="dskGoal">
   <div class="gtop"><b>Package goal this week</b><span class="gnote">${g?(g.own?'Your goal':'Beat last week ('+nf(s.wk.last)+')'):'No goal yet'}</span></div>
   ${g?`<div class="bar" role="progressbar" aria-valuemin="0" aria-valuemax="${g.n}" aria-valuenow="${Math.min(pk,g.n)}" aria-label="Weekly goal progress"><i style="width:${pct}%"></i></div>
   <div class="gnote${pk>=g.n?' win':''}">${pk>=g.n?`Goal reached: ${nf(pk)} of ${nf(g.n)} packages`:`${nf(pk)} of ${nf(g.n)} packages · ${nf(left)} to go`}</div>`
   :`<p class="gnote" style="margin:6px 0 0">${nf(pk)} packages so far this week. Set a number to aim for.</p>`}
   ${st.edit&&!ro?`<div class="gedit"><input id="dskGoalIn" type="number" inputmode="numeric" min="1" max="3000" placeholder="Packages this week" value="${st.goal||''}" aria-label="Weekly package goal"><button type="button" data-dsk="save"${st.busy?' disabled':''}>${st.busy?'Saving…':'Save'}</button>${st.goal?`<button type="button" class="gh" data-dsk="auto">Use “beat last week”</button>`:''}<button type="button" class="gh" data-dsk="cancel">Cancel</button></div>`
   :`<button type="button" class="lnk" data-dsk="edit">${st.goal?'Change my goal':'Set my own goal'}</button>`}
   ${st.msg?`<p class="gnote" role="status">${esc(st.msg)}</p>`:''}
  </div>
  `;
  if(dx)gbox.appendChild(dx)}
 const onClick=async e=>{const b=e.target.closest('[data-dsk]');if(!b)return;const a=b.dataset.dsk;
  if(ctx.readOnly){toast('View only');return}
  if(a==='edit'){st.edit=true;st.msg='';paint();const i=document.getElementById('dskGoalIn');i&&i.focus({preventScroll:true});return}
  if(a==='cancel'){st.edit=false;st.msg='';paint();return}
  if((a==='save'||a==='auto')&&!st.busy){let n=0;if(a==='save'){n=Math.round(+((document.getElementById('dskGoalIn')||{}).value||0));if(!(n>=1&&n<=3000)){st.msg='Pick a number from 1 to 3,000.';paint();return}}
   st.busy=true;paint();
   try{await fb.setDoc(fb.doc(fs,'drvgoal/'+key),{driverId:P.driverId,portal:key,goal:n,at:fb.serverTimestamp()});st.goal=n;st.edit=false;st.msg=n?'Goal saved.':'Back to “beat last week”.'}
   catch(x){st.msg=navigator.onLine===false?"You're offline. Try again soon.":"Couldn't save. Try again."}
   st.busy=false;paint()}};
 box.addEventListener('click',onClick);gbox.addEventListener('click',onClick);
 // ---------- milestone celebration (once per milestone, only for ones reached in the last 7 days) ----------
 const seenK='strkSeen:'+key;
 let celW=0;
 function celebrate(){const s=S();if(!s||ctx.readOnly||document.querySelector('.dskcel'))return;
  // A crew-challenge celebration (.dchcel) is open: wait for it to close so two never stack.
  if(document.querySelector('.dchcel')){if(!celW&&celW!==-1){let n=0;const w=()=>{if(document.querySelector('.dchcel')&&n++<150){celW=setTimeout(w,700);return}celW=0;celebrate()};celW=setTimeout(w,700)}return}let seen;try{seen=JSON.parse(localStorage.getItem(seenK)||'null')}catch(e){seen=null}
  // gradfx.js (day recap / trial finished) already popped up this visit: hold this one for the next visit, or drop it if the recap was about the same milestone.
  const G=window.GFX_SHOWN;if(G){if(G.ms)try{localStorage.setItem(seenK,JSON.stringify([...(seen||[]),...s.ms.filter(m=>+m.k.slice(1)===G.ms).map(m=>m.k)]))}catch(e){}return}
  const t=ctx.today(),cut=(()=>{const [y,m,d]=t.split('-').map(Number),x=new Date(Date.UTC(y,m-1,d-7));return x.toISOString().slice(0,10)})();
  const fresh=s.ms.filter(m=>m.d>=cut&&!(seen||[]).includes(m.k));
  try{localStorage.setItem(seenK,JSON.stringify(s.ms.map(m=>m.k)))}catch(e){}
  if(!fresh.length)return;const m=fresh[fresh.length-1];show(m)}
 function show(m){const calm=matchMedia('(prefers-reduced-motion:reduce)').matches;const o=document.createElement('div');o.className='dskcel';o.setAttribute('role','dialog');o.setAttribute('aria-modal','true');o.setAttribute('aria-labelledby','dskCelH');
  const cols=['#f4dc8a','#d4af37','#fff4cf','#b8902a'];
  const conf=calm?'':Array.from({length:26},(_,i)=>{const a=i/26*Math.PI*2,r=110+((i*37)%70);return`<i class="cf" style="--x:${Math.round(Math.cos(a)*r)}px;--y:${Math.round(Math.sin(a)*r)}px;--r:${(i*47)%360}deg;background:${cols[i%4]};animation-delay:${(i%5)*40}ms"></i>`}).join('');
  o.innerHTML=`<div class="cc">${conf}<div class="md" aria-hidden="true">${SV(IC.medal,44)}</div><h4 id="dskCelH">${esc(m.k==='pw4'?'4 perfect weeks in a row!':nf(+m.k.slice(1))+' packages!')}</h4><p>${esc(m.k==='pw4'?'Four weeks back to back with no failed or not-delivered packages.':'You just passed '+m.l+' delivered with D.A. Logistics.')} Nice work.</p><button type="button" data-dskclose="1">Thanks!</button></div>`;
  const close=()=>{o.remove();document.removeEventListener('keydown',kd)};const kd=e=>{if(e.key==='Escape')close()};
  o.addEventListener('click',e=>{if(e.target===o||e.target.closest('[data-dskclose]'))close()});document.addEventListener('keydown',kd);
  document.documentElement.appendChild(o);const btn=o.querySelector('button');btn&&btn.focus({preventScroll:true});try{!calm&&navigator.vibrate&&navigator.userActivation&&navigator.userActivation.hasBeenActive&&navigator.vibrate([12,40,12])}catch(e){}}
 paint();load();
 return{refresh(p){if(p)P=p;paint();if(st.loaded)celebrate()},el:box,goals:gbox}}

// New hires + check-ins on Hailey's HR page (hrdash.html). One call: mountOnbHR(ctx); call .render() from hrdash's render().
// ctx = {fs, fb:{doc,setDoc}, state:()=>({onb, drv, checks, ROLE, VIEWAS, ME}), home (the Home pane), toast, base (page URL for driver links)}
// onb = hrstats/onboard (the CEO app publishes it: HR can't read deliveries, uploads or training). drv = drivers, checks = checkins.
// Writes (HR rules already allow): checkins/onb_<driverId>_d<n> {driverId,name,kind,text,by,at}. View-as (Konnor/Bryan previewing) writes nothing.
const ASK={w9:'fill out your W-9',license:"send a photo of your driver's license",insurance:'send a photo of your car insurance',contract:'sign your contractor agreement',videos:'watch the training videos',quiz:'pass the training quizzes and sign the handbook',payout:'tell us how you want to be paid (Zelle, direct deposit or check)'};
const LBL={w9:'W-9',license:'License',insurance:'Insurance',contract:'Contract',videos:'Videos',quiz:'Quizzes',payout:'Payout'};
const CI={1:'how did your first day go? Anything confusing or anything we can help with?',3:'how are your first few days going? Any questions about routes, scanning or pay?',7:"you made it through your first week! How's everything going? Anything we could do better?"};
const KIND=[['call','📞 Called'],['text','💬 Texted'],['in person','🤝 In person']];
const css=`
.onbh .onb-row{padding:11px 0;border-top:1px solid var(--line,#2a2a2a)}.onbh .onb-row:first-of-type{border-top:0}
.onbh .onb-top{display:flex;justify-content:space-between;align-items:center;gap:10px}.onbh .onb-top>div{min-width:0}
.onbh .onb-pct{font:800 19px/1 'Space Grotesk',sans-serif;color:var(--gold2,#e3c25a)}.onbh .onb-pct.ok{color:#8fe3a8}
.onbh .onb-bar{height:6px;border-radius:99px;background:rgba(255,255,255,.07);overflow:hidden;margin:7px 0 5px}.onbh .onb-bar i{display:block;height:100%;border-radius:99px;background:linear-gradient(90deg,#b8902a,#d4af37,#f4dc8a)}
.onbh .ochip{display:inline-flex;align-items:center;font:700 11.5px/1 Inter,sans-serif;padding:5px 8px;border-radius:99px;border:1px solid var(--line,#2a2a2a);color:var(--soft,#9aa);margin:2px 3px 0 0;white-space:nowrap}
.onbh .ochip.miss{color:#ffb4a8;border-color:rgba(255,138,128,.45)}.onbh .ochip.rev{color:#f3d77a;border-color:rgba(243,215,122,.45)}.onbh .ochip.hot{color:#ff8a80;border-color:rgba(255,138,128,.6);background:rgba(255,138,128,.08)}.onbh .ochip.new{color:#1a1405;background:linear-gradient(135deg,#f4dc8a,#d4af37);border-color:#d4af37}
.onbh .onb-btns{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px}.onbh .onb-btns .btn{margin:0}
.onbh.hot{border-color:rgba(255,138,128,.5)}
`;
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const PHX='America/Phoenix';
const tod=()=>new Date().toLocaleDateString('en-CA',{timeZone:PHX});
const addD=(d,n)=>{const x=new Date(d+'T12:00:00Z');x.setUTCDate(x.getUTCDate()+n);return x.toISOString().slice(0,10)};
const nice=d=>new Date(d+'T12:00:00Z').toLocaleDateString('en-US',{month:'short',day:'numeric',timeZone:'UTC'});
const first=n=>String(n||'').trim().split(/\s+/)[0]||'';
const sms=(p,b)=>`sms:${String(p||'').replace(/[^0-9+]/g,'')}?&body=${encodeURIComponent(b)}`;
const pk12=v=>{const m=/^(\d\d):(\d\d)$/.exec(v||'');if(!m)return'';const h=+m[1];return(h%12||12)+':'+m[2]+(h<12?' AM':' PM')};
const ms=v=>!v?0:typeof v==='number'?v:v.toMillis?v.toMillis():v.seconds?v.seconds*1000:(+new Date(v)||0);
const GONE=['Blacklisted','Inactive','Fired','Quit','Former'];

export function mountOnbHR(ctx){
 const {fs,fb}=ctx;const busy=new Set();
 if(!document.getElementById('onbhCss')){const s=document.createElement('style');s.id='onbhCss';s.textContent=css;document.head.appendChild(s)}
 const me=()=>{const s=ctx.state();return String((s.ROLE&&s.ROLE.name)||'')};
 function data(){const s=ctx.state()||{};let o=null;try{o=s.onb&&s.onb.json?JSON.parse(s.onb.json):null}catch(e){}
  const D={};(s.drv||[]).forEach(d=>{if(d&&d.id)D[d.id]=d});
  const hires=((o&&o.hires)||[]).map(h=>({...h,d:D[h.id]})).filter(h=>h.d&&!GONE.includes(h.d.status)&&h.d.status!=='Applicant');
  const C=s.checks||[],done=(id,n)=>C.some(x=>x&&(x.id==='onb_'+id+'_d'+n||(x.driverId===id&&new RegExp('^Day '+n+' check-in','i').test(x.text||''))));
  const t=tod(),due=[];hires.forEach(h=>(h.checks||[]).forEach(c=>{if(c.due<=t&&!done(h.id,c.n))due.push({h,n:c.n,due:c.due,late:c.due<addD(t,-1)})}));
  due.sort((a,b)=>a.due.localeCompare(b.due)||a.n-b.n);return{o,hires,due,at:s.onb?ms(s.onb.at):0,s}}
 const hrFirst=()=>first(me())||'Hailey';
 const link=d=>d.portal?new URL('driver.html?k='+d.portal,ctx.base||location.href).href:'';
 const nudge=h=>{const m=(h.miss||[]).map(k=>ASK[k]).filter(Boolean),j=m.length>1?m.slice(0,-1).join(', ')+' and '+m[m.length-1]:m[0]||'';const u=link(h.d);
  return`Hi ${first(h.d.name)}, it's ${hrFirst()} from D.A. Logistics. To finish getting set up, please ${j} on your driver page${u?': '+u:'.'} Thanks!`};
 const ciText=(d,n)=>`Hi ${first(d.name)}! It's ${hrFirst()} from D.A. Logistics — ${CI[n]}`;
 function cardEl(id,before){let el=document.getElementById(id);if(el)return el;const home=ctx.home;if(!home)return null;el=document.createElement('div');el.id=id;el.className='card onbh';
  const anchor=home.querySelector('#readyCard');if(anchor&&anchor.parentNode){anchor.parentNode.insertBefore(el,before?anchor:anchor)}else{const c=home.querySelector('.col:last-child')||home;c.prepend(el)}return el}
 const put=(el,h)=>{if(el&&el._h!==h){el.innerHTML=h;el._h=h}};
 function render(){if(!ctx.home)return;const {o,hires,due,at,s}=data(),RO=!!s.VIEWAS;
  const ce=cardEl('onbhChecks',true),he=cardEl('onbhHires',true);if(!ce||!he)return;
  if(he.previousElementSibling!==ce&&ce.parentNode===he.parentNode)he.parentNode.insertBefore(ce,he);
  ce.classList.toggle('hot',due.some(x=>x.late));
  put(ce,`<h3>Check-ins due ${due.length?`<span class="pill ${due.some(x=>x.late)?'bad':'gold'}">${due.length}</span>`:''}</h3><p class="note" style="margin:0 0 4px">Day 1, 3 and 7 after a new driver's first day. Text or call, then tap how you checked in.</p>
  ${!o?'<p class="note">Check-ins show up here once Konnor or Bryan opens the app.</p>':due.map(x=>{const d=x.h.d,k=x.h.id+'|'+x.n;return`<div class="onb-row" data-onbhci="${esc(k)}"><div class="onb-top"><div><b>${esc(d.name)}</b> <span class="ochip ${x.late?'hot':'new'}">Day ${x.n} · ${x.late?'overdue since '+esc(nice(x.due)):x.due===tod()?'due today':'due '+esc(nice(x.due))}</span></div></div>
   <div class="onb-btns">${d.phone?`<a class="btn sm" href="${esc(sms(d.phone,ciText(d,x.n)))}">Text ${esc(first(d.name))}</a><a class="btn sm ghost" href="tel:${esc(String(d.phone).replace(/[^0-9+]/g,''))}">Call</a>`:'<span class="note">No phone on file</span>'}
   ${KIND.map(([kd,l])=>`<button type="button" class="btn sm ghost" data-onbh="ci" data-id="${esc(x.h.id)}" data-n="${x.n}" data-kind="${esc(kd)}"${RO||busy.has(k)?' disabled':''}>${l}</button>`).join('')}</div></div>`}).join('')||'<p class="note">No check-ins due right now. 🎉</p>'}`);
  const inc=hires.filter(h=>h.pct<100).length;
  put(he,`<h3>New hires ${hires.length?`<span class="pill gold">${hires.length}</span>`:''}${inc?` <span class="pill bad">${inc} missing paperwork</span>`:''}</h3><p class="note" style="margin:0 0 4px">Drivers in their first two weeks, with what they still need to do.${at?' Updated '+esc(new Date(at).toLocaleString('en-US',{month:'short',day:'numeric',hour:'numeric',minute:'2-digit',timeZone:PHX}))+'.':''}</p>
  ${!o?'<p class="note">This list fills in once Konnor or Bryan opens the app.</p>':hires.map(h=>{const d=h.d,ok=h.pct>=100;return`<div class="onb-row" data-onbhhire="${esc(h.id)}"><div class="onb-top"><div><b>${esc(d.name)}</b><div class="note" style="margin:2px 0 0">${h.first?(h.day<=(o.days||3)?'<span class="ochip new">New – day '+h.day+'</span>':'Started '+esc(nice(h.first))):'No route yet'} · ${h.n} of ${h.N} done</div></div><span class="onb-pct${ok?' ok':''}">${h.pct}%</span></div>
   <div class="onb-bar"><i style="width:${Math.max(0,Math.min(100,+h.pct||0))}%"></i></div>
   <div>${(h.miss||[]).map(k=>`<span class="ochip miss">✗ ${esc(LBL[k]||k)}</span>`).join('')}${(h.review||[]).map(k=>`<span class="ochip rev">⏳ ${esc(LBL[k]||k)} in review</span>`).join('')}${ok?'<span class="ochip" style="color:#8fe3a8">✓ All done</span>':''}</div>
   ${h.ride?`<p class="note" style="margin:6px 0 0">🤝 Ride-along ${esc(nice(h.ride.date))} with ${esc(h.ride.with)}${h.ride.pickup?' · pickup '+esc(pk12(h.ride.pickup)):''}</p>`:''}
   ${(h.miss||[]).length&&d.phone?`<div class="onb-btns"><a class="btn sm" href="${esc(sms(d.phone,nudge(h)))}">Text what's missing</a></div>`:''}</div>`}).join('')||'<p class="note">No new drivers right now.</p>'}`)}
 async function logCheck(id,n,kind){const s=ctx.state()||{};if(s.VIEWAS){ctx.toast&&ctx.toast('View only');return}const d=(s.drv||[]).find(x=>x.id===id);if(!d||GONE.includes(d.status))return;
  const k=id+'|'+n;if(busy.has(k))return;busy.add(k);render();
  const rec={driverId:id,name:d.name||'',kind,text:`Day ${n} check-in: ${kind==='call'?'called':kind==='text'?'texted':'talked in person'}.`,by:first(s.ROLE&&s.ROLE.name)||String(s.ME||''),at:Date.now()};
  try{await fb.setDoc(fb.doc(fs,'checkins/onb_'+id+'_d'+n),rec);if(Array.isArray(s.checks))s.checks.push({...rec,id:'onb_'+id+'_d'+n});ctx.toast&&ctx.toast(`Day ${n} check-in logged for ${first(d.name)}`)}
  catch(e){ctx.toast&&ctx.toast('That didn\'t save. Try again.')}busy.delete(k);render()}
 const onClick=ev=>{const b=ev.target.closest&&ev.target.closest('[data-onbh]');if(!b)return;ev.preventDefault();if(b.dataset.onbh==='ci')logCheck(b.dataset.id,+b.dataset.n,b.dataset.kind)};
 document.addEventListener('click',onClick);render();
 return{render,data,destroy(){document.removeEventListener('click',onClick)}}}

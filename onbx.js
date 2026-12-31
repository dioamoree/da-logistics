// New-hire onboarding, CEO app side (Konnor). Reads through window.DA.
// 6  "Get started" progress for every new hire: W-9, license, insurance, contract, training videos, quizzes + handbook, payout method.
//    New hires page (#newhires + tile): % and what's missing, one-tap nudge text. The same numbers go to the driver page
//    (DA_ONB.portalPart → portal JSON "onb") and to Hailey's HR page (hrstats/onboard, because HR can't read deliveries).
// 7  Easy first week: "New driver package cap" for the first N days worked (team setting, onb/config). Assign packages shows a
//    "New – day 2" badge and warns (never blocks) above the cap. Ride-alongs: onb/ride_<newId>_<date>, shown on both driver pages.
// 8  Check-ins on day 1, 3 and 7 after the first day worked: due tasks for HR (and CEO alerts). Done = checkins/onb_<id>_d<n>.
// 9  First-week bonus (settings/fwb, Konnor only, off by default). Qualifying drivers show "Earned – pending approval";
//    Konnor approves → extras/fwb_<id> (kind 'fwb'), skip → same doc with amount 0. Never paid automatically.
// Blacklisted drivers are never listed, nudged, checked in on, paired or paid a bonus.
(function(){
'use strict';
const D=()=>window.DA;
const X={w9status:{},onbv:{},checkins:{},onb:{},settings:{}};
const CAP_DEF=50,DAYS_DEF=3,NEW_WINDOW=13,FWB_DEF={on:false,amount:null,n:5,x:95};
const STEP={w9:'W-9',license:"Driver's license",insurance:'Car insurance',contract:'Contract signed',videos:'Training videos',quiz:'Quizzes + handbook',payout:'Payout method'};
const ASK={w9:'fill out your W-9',license:"send a photo of your driver's license",insurance:'send a photo of your car insurance',contract:'sign your contractor agreement',videos:'watch the training videos',quiz:'pass the training quizzes and sign the handbook',payout:'tell us how you want to be paid (Zelle, direct deposit or check)'};
const CI={1:'how did your first day go? Anything confusing or anything we can help with?',3:"how are your first few days going? Any questions about routes, scanning or pay?",7:"you made it through your first week! How's everything going? Anything we could do better?"};
const KIND=[['call','📞 Called'],['text','💬 Texted'],['in person','🤝 In person']];
let watching=false,booted=false,mo=null,moT=0,pubT=0,lastPub='',pubAt=0,cfgSeeded=false,rideFor='',fwbEdit=false,busy=new Set();
const lastCnt={},warned={};
const esc=v=>D().esc(v);
const tod=()=>D().today(),add=(d,n)=>D().addDays(d,n);
const first=n=>String(n||'').trim().split(/\s+/)[0]||'';
const short=n=>{const w=String(n||'').trim().split(/\s+/);return w.length>1?w[0]+' '+w[w.length-1][0].toUpperCase()+'.':w[0]||''};
const me=()=>{try{return String((D().user&&D().user.email)||'').toLowerCase()}catch(e){return''}};
const isOwner=()=>{try{return !!D().owner}catch(e){return false}};
const digits=p=>String(p||'').replace(/[^0-9+]/g,'');
const sms=(p,b)=>`sms:${digits(p)}?&body=${encodeURIComponent(b)}`;
const pk12=v=>{const m=/^(\d\d):(\d\d)$/.exec(v||'');if(!m)return'';const h=+m[1];return(h%12||12)+':'+m[2]+(h<12?' AM':' PM')};
const PICKS=(()=>{const o=[];for(let m=10*60;m<=15*60;m+=30)o.push(String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0'));return o})();
const dayWord=dt=>dt===tod()?'today':dt===add(tod(),1)?'tomorrow':D().nice(dt);
const hrName=()=>{const r=(D().S.roles||[]).find(x=>x.role==='hr'&&x.active!==false&&x.name);return r?first(r.name):'Hailey'};
const drv=id=>(D().S.drivers||[]).find(x=>x.id===id);
const pubDoc=id=>{const x=(D().S.pub||[]).find(p=>p.id===id);if(!x)return null;try{return JSON.parse(x.json||'{}')}catch(e){return null}};

// ---------- settings ----------
function cfg(){const c=X.onb.config||{};const cap=+c.cap>0?Math.round(+c.cap):CAP_DEF,days=+c.days>0?Math.min(14,Math.round(+c.days)):DAYS_DEF;return{cap,days,since:/^\d{4}-\d\d-\d\d$/.test(c.since||'')?c.since:''}}
function fwbCfg(){const f=X.settings.fwb||{};return{on:f.on===true&&+f.amount>0,amount:+f.amount>0?+f.amount:null,n:+f.n>=1?Math.round(+f.n):FWB_DEF.n,x:+f.x>0&&+f.x<=100?+f.x:FWB_DEF.x,since:/^\d{4}-\d\d-\d\d$/.test(f.since||'')?f.since:'',raw:f}}

// ---------- per-driver facts ----------
function worked(d){const by={};(D().S.deliveries||[]).forEach(x=>{if(x.driver!==d.name||!/^\d{4}-\d\d-\d\d$/.test(x.date||''))return;const o=by[x.date]||(by[x.date]={pk:0,f:0});o.pk+=+x.packages||0;o.f+=+x.failed||0});
 return Object.keys(by).filter(k=>by[k].pk>0&&k<=tod()).sort().map(k=>({date:k,pk:by[k].pk,f:by[k].f}))}
const firstDay=d=>{const w=worked(d);return w.length?w[0].date:''};
// Day number for today: days worked before today + 1 (day 1 = their first day).
const dayN=d=>worked(d).filter(x=>x.date<tod()).length+1;
const inScope=d=>!!d&&D().working(d)&&!D().isBL(d);
function isNew(d){if(!inScope(d))return false;const f=firstDay(d);return !f||f>=add(tod(),-NEW_WINDOW)}
const newHires=()=>D().blLast((D().S.drivers||[]).filter(isNew)).sort((a,b)=>(firstDay(b)||'9999').localeCompare(firstDay(a)||'9999')||a.name.localeCompare(b.name));
function capInfo(id){const d=drv(id);if(!d||!inScope(d))return null;const c=cfg(),n=dayN(d),f=firstDay(d);if(d.status==='Trial'&&d.trialCap!=null&&d.trialCap!=='')return +d.trialCap>0?{day:n,cap:+d.trialCap,days:c.days}:null; // set in the trial tracker (trials.js); 0 = no limit
 if(f&&f<add(tod(),-NEW_WINDOW))return null;return n<=c.days?{day:n,cap:c.cap,days:c.days}:null}

const OB=()=>window.DA_ONBOARD||{lessons:[],handbook:{version:''}};
function trainOf(d){const T=D().S.training||[];return T.find(t=>t.driverId===d.id&&(!d.portal||t.portal===d.portal))||T.find(t=>t.driverId===d.id)||null}
function quizOK(d){const o=OB(),t=trainOf(d)||{},at=t.attempts&&typeof t.attempts==='object'?t.attempts:{};if(!o.lessons.length)return true;
 const all=o.lessons.every(l=>{const a=at[l.id];return a&&Array.isArray(a.picks)&&l.quiz.every((q,i)=>a.picks[i]===q.a)});return all&&!!(t.hbName&&t.hbVer===(o.handbook||{}).version)}
function videoIds(){const V=pubDoc('videos')||{},emb=window.DA_B4&&window.DA_B4.embedOf;return Object.keys(V).filter(k=>V[k]&&V[k].url&&(emb?!!emb(V[k].url):/^https:\/\//.test(V[k].url)))}
const upPending=(d,k)=>{const u=(D().S.uploads||[]).filter(x=>x.driverId===d.id&&x.kind===k).sort((a,b)=>(b.at||0)-(a.at||0))[0];return !!(u&&!u.status)};
const w9Of=d=>(d.portal&&X.w9status[d.portal])||Object.values(X.w9status).find(x=>x&&x.kind==='driver'&&x.who===d.id)||null;
const contractOK=d=>!!d.contract||(D().S.contracts||[]).some(c=>c.driverId===d.id&&c.status==='signed');
function steps(d){const V=videoIds(),seen=(X.onbv[d.portal]||{}).vids||[];
 const L=[{k:'w9',done:!!w9Of(d)},{k:'license',done:!!d.license,review:!d.license&&upPending(d,'license')},{k:'insurance',done:!!d.insurance,review:!d.insurance&&upPending(d,'insurance')},{k:'contract',done:contractOK(d)}];
 if(V.length)L.push({k:'videos',done:V.every(v=>seen.includes(v))});
 L.push({k:'quiz',done:quizOK(d)},{k:'payout',done:!!String(d.payMethod||'').trim()});
 return L.map(s=>({...s,label:STEP[s.k]}))}
function prog(d){const L=steps(d),n=L.filter(s=>s.done).length;return{L,n,N:L.length,pct:Math.round(n/L.length*100),miss:L.filter(s=>!s.done&&!s.review),review:L.filter(s=>s.review)}}
const nudgeText=(d,p)=>{const m=[...p.miss,...p.review].filter(s=>!s.review).map(s=>ASK[s.k]);const j=m.length>1?m.slice(0,-1).join(', ')+' and '+m[m.length-1]:m[0]||'';
 return`Hi ${first(d.name)}, it's Konnor from D.A. Logistics. To finish getting set up, please ${j} on your driver page${d.portal?': '+D().portalUrl(d.portal):'.'} Thanks!`};

// ---------- check-ins ----------
const ciId=(id,n)=>'onb_'+id+'_d'+n;
function ciDone(d,n){if(X.checkins[ciId(d.id,n)])return true;const re=new RegExp('^Day '+n+' check-in','i');return Object.values(X.checkins).some(x=>x&&x.driverId===d.id&&re.test(x.text||''))}
function checks(d){const f=firstDay(d),c=cfg();if(!f||!inScope(d)||!c.since||f<c.since||f<add(tod(),-20))return[];return[1,3,7].map(n=>({n,due:add(f,n-1),done:ciDone(d,n)}))}
function dueChecks(){const t=tod(),o=[];(D().S.drivers||[]).filter(inScope).forEach(d=>checks(d).forEach(c=>{if(!c.done&&c.due<=t)o.push({d,...c,late:c.due<add(t,-1)})}));return o.sort((a,b)=>a.due.localeCompare(b.due)||a.n-b.n)}
const ciText=(d,n)=>`Hi ${first(d.name)}! It's ${hrName()} from D.A. Logistics — ${CI[n]}`;

// ---------- ride-alongs ----------
const rides=()=>Object.entries(X.onb).filter(([k,v])=>k.startsWith('ride_')&&v&&v.date&&v.newId&&v.topId).map(([k,v])=>({...v,id:k}));
const upRides=()=>{const t=tod();return rides().filter(r=>r.date>=t&&inScope(drv(r.newId))&&inScope(drv(r.topId))).sort((a,b)=>a.date.localeCompare(b.date))};
function tops(newId){const T=(pubDoc('tiers')||{}).t||{},R={gold:0,silver:1,bronze:2,starter:3};
 return(D().S.drivers||[]).filter(d=>inScope(d)&&d.id!==newId).map(d=>{const t=T[d.id]||{},pk=worked(d).reduce((a,x)=>a+x.pk,0);return{d,tier:t.tier||'',r:t.tier in R?R[t.tier]:4,score:+t.score||0,pk}})
  .sort((a,b)=>a.r-b.r||b.score-a.score||b.pk-a.pk)}
const schPick=(id,dt)=>{const r=(D().S.schedule||[]).find(x=>x.id===dt+'_'+id);return r&&r.pickup||''};

// ---------- first-week bonus ----------
function fwbOf(d){const F=fwbCfg();const x=(D().S.extras||[]).find(e=>e.id==='fwb_'+d.id);
 if(x)return{status:+x.amount>0?'approved':'skipped',amount:+x.amount||0,date:x.date||''};
 if(!F.on||!inScope(d))return null;const W=worked(d);if(F.since&&W.length&&W[0].date<F.since)return null;
 const firstN=W.slice(0,F.n),pk=firstN.reduce((a,x)=>a+x.pk,0),f=firstN.reduce((a,x)=>a+x.f,0),rate=pk+f?Math.round(pk/(pk+f)*1000)/10:null;
 if(W.length<F.n)return{status:'progress',day:W.length,n:F.n,x:F.x,amount:F.amount,rate};
 return rate>=F.x?{status:'pending',day:F.n,n:F.n,x:F.x,amount:F.amount,rate,date:firstN[F.n-1].date}:{status:'missed',day:F.n,n:F.n,x:F.x,amount:F.amount,rate}}
const fwbPending=()=>(D().S.drivers||[]).filter(inScope).map(d=>({d,b:fwbOf(d)})).filter(x=>x.b&&x.b.status==='pending');
const monday=s=>{const p=D().parse(s),n=(p.getDay()+6)%7;return add(s,-n)};

// ---------- driver page data (portal JSON "onb") ----------
function portalPart(d){try{if(!d||D().isBL(d)||!inScope(d))return{show:false};const p=prog(d),c=capInfo(d.id),t=tod();
 const R=upRides().filter(r=>r.newId===d.id||r.topId===d.id).slice(0,3).map(r=>{const o=drv(r.newId===d.id?r.topId:r.newId);return{date:r.date,role:r.newId===d.id?'new':'top',with:short(o&&o.name),pickup:r.pickup||'',note:String(r.note||'').slice(0,120)}});
 const b=fwbOf(d),fw=b&&b.status!=='skipped'?{status:b.status,day:b.day||0,n:b.n||0,x:b.x||0,amount:b.amount||0,rate:b.rate==null?null:b.rate}:null;
 return{show:isNew(d),steps:Object.fromEntries(p.L.map(s=>[s.k,!!s.done])),review:p.review.map(s=>s.k),pct:p.pct,day:dayN(d),first:firstDay(d),newDays:c?c.days:0,ride:R,fwb:fw}}catch(e){console.error('onb portal',e);return{show:false}}}

// ---------- HR summary (hrstats/onboard) ----------
function hrJson(){const H=newHires().map(d=>{const p=prog(d),r=upRides().find(x=>x.newId===d.id),o=r&&drv(r.topId);
 return{id:d.id,name:short(d.name),pct:p.pct,n:p.n,N:p.N,miss:p.miss.map(s=>s.k),review:p.review.map(s=>s.k),first:firstDay(d),day:dayN(d),checks:checks(d).map(c=>({n:c.n,due:c.due})),ride:r?{date:r.date,with:short(o&&o.name),pickup:r.pickup||''}:null}});
 return JSON.stringify({v:1,cap:cfg().cap,days:cfg().days,hires:H})}
function publish(){clearTimeout(pubT);pubT=setTimeout(async()=>{const d=D();if(!d||!d.S||!d.S.loaded||!d.user)return;let js;try{js=hrJson()}catch(e){return}
 const cur=(X.hrstats&&X.hrstats.json)||'';if(js===lastPub||js===cur)return;if(Date.now()-pubAt<60000){publish();return}
 pubAt=Date.now();try{await d.setDoc('hrstats/onboard',{json:js,at:Date.now(),by:me()});lastPub=js}catch(e){console.warn('onb hrstats',e)}},4000)}
// First run: start counting check-ins from today, so drivers who started before this feature don't get a pile of overdue tasks.
async function seedCfg(){if(cfgSeeded||!watched.onb)return;cfgSeeded=true;if(X.onb.config&&X.onb.config.since)return;
 try{await D().setDoc('onb/config',{cap:cfg().cap,days:cfg().days,since:tod(),by:me(),at:Date.now()})}catch(e){}}

// ---------- watch ----------
const watched={};
function startWatch(){if(watching)return;const d=D();if(!d||!d.watch||!d.S||!d.S.loaded)return;watching=true;
 ['w9status','onbv','checkins','onb','settings','hrstats'].forEach(c=>{try{d.watch(c,docs=>{const o={};(docs||[]).forEach(x=>{if(x&&x.id)o[x.id]=x});if(c==='hrstats')X.hrstats=o.onboard||null;else X[c]=o;watched[c]=1;if(c==='onb')seedCfg();if(c!=='hrstats'&&c!=='checkins'&&d.syncPortals)try{d.syncPortals()}catch(e){}refresh()},()=>{watched[c]=1})}catch(e){console.error('onb watch',e)}})}
function refresh(){try{const d=D();render(d.view);d.alertsRefresh&&d.alertsRefresh()}catch(e){}}

// ---------- CSS ----------
const css=`
.onb h3{margin:0;display:flex;align-items:center;gap:8px;flex-wrap:wrap}.onb .onb-sub{color:var(--soft);font-size:13.5px;margin:4px 0 10px}
.onb .onb-row{padding:12px 0;border-top:1px solid var(--line)}.onb .onb-row:first-of-type{border-top:0}
.onb .onb-top{display:flex;justify-content:space-between;align-items:center;gap:10px}.onb .onb-top>div{min-width:0}
.onb .onb-pct{font:800 20px/1 'Space Grotesk',sans-serif;color:var(--gold)}.onb .onb-pct.ok{color:#8fe3a8}
.onb .onb-bar{height:7px;border-radius:99px;background:rgba(255,255,255,.07);overflow:hidden;margin:8px 0 6px}.onb .onb-bar i{display:block;height:100%;border-radius:99px;background:linear-gradient(90deg,#b8902a,var(--gold),#f4dc8a);transition:width .6s cubic-bezier(.2,.8,.2,1)}
.onb .onb-btns{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px}.onb .onb-btns .btn{margin:0;text-decoration:none}
.onbchip{display:inline-flex;align-items:center;gap:4px;font:700 11.5px/1 Inter,sans-serif;padding:5px 8px;border-radius:99px;border:1px solid var(--line);color:var(--soft);white-space:nowrap;vertical-align:middle;margin:2px 2px 0 0}
.onbchip.miss{color:#ffb4a8;border-color:rgba(255,138,128,.45)}.onbchip.rev{color:#f3d77a;border-color:rgba(243,215,122,.45)}.onbchip.ok{color:#8fe3a8;border-color:rgba(143,227,168,.45)}
.onbchip.new{color:#1a1405;background:linear-gradient(135deg,#f4dc8a,#d4af37);border-color:#d4af37}.onbchip.hot{color:#ff8a80;border-color:rgba(255,138,128,.6);background:rgba(255,138,128,.08)}
.onb .onb-form{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:10px}.onb .onb-form .full{grid-column:1/-1}.onb .onb-form label{margin:0;font-size:12.5px}
.onb input,.onb select{width:100%;box-sizing:border-box}
.onb .onb-hl{border-color:rgba(212,175,55,.55);background:radial-gradient(120% 120% at 0 0,rgba(212,175,55,.12),rgba(212,175,55,0) 55%),var(--card,#151515)}
.onb .btn:active{transform:scale(.97)}
.asc .onbNew{display:inline-block;margin-top:3px;font:800 10.5px/1.2 Inter,sans-serif;padding:3px 6px;border-radius:99px;color:#1a1405;background:linear-gradient(135deg,#f4dc8a,#d4af37);font-style:normal}
.asc.onbOver{box-shadow:0 0 0 2px rgba(255,138,128,.75) inset}.asc.onbOver .onbNew{background:#ff8a80;color:#1a0505}
`;
function addCss(){if(document.getElementById('onbCss'))return;const s=document.createElement('style');s.id='onbCss';s.textContent=css;document.head.appendChild(s)}

// ---------- New hires page ----------
function host(){try{return D().section('newhires',{title:'New hires',kicker:'Team',owner:'onb',note:'Paperwork, first week and check-ins for every new driver.',tile:{label:'New hires',num:()=>tile.num(),sub:()=>tile.sub(),hot:()=>tile.hot()}})}catch(e){return null}}
const tile={num:()=>{try{return String(newHires().length)}catch(e){return'0'}},
 sub:()=>{try{const L=newHires(),inc=L.filter(d=>prog(d).pct<100).length,c=dueChecks().length;return[inc?inc+' missing paperwork':'paperwork done',c?c+' check-in'+(c>1?'s':'')+' due':''].filter(Boolean).join(' · ')}catch(e){return''}},
 hot:()=>{try{return dueChecks().some(c=>c.late)||(isOwner()&&fwbPending().length>0)}catch(e){return false}}};
function card(box,id,cls){let el=document.getElementById(id);if(!el){el=document.createElement('div');el.id=id;el.className='card onb'+(cls?' '+cls:'');el.style.marginTop='14px'}if(el.parentNode!==box)box.appendChild(el);return el}
const typing=el=>el&&el.contains(document.activeElement)&&/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName);
const put=(el,h)=>{if(el._h!==h){el.innerHTML=h;el._h=h}};

function ciRow(c,where){const d=c.d;return`<div class="onb-row" data-onbci="${esc(d.id)}|${c.n}"><div class="onb-top"><div><b>${D().dlink(d.name)}</b> <span class="onbchip${c.late?' hot':''}">Day ${c.n} check-in · ${c.late?'overdue since '+esc(D().nice(c.due)):'due '+esc(dayWord(c.due))}</span></div></div>
 <div class="onb-btns">${d.phone?`<a class="btn sm" href="${esc(sms(d.phone,ciText(d,c.n)))}">Text ${esc(first(d.name))}</a>`:'<span class="note">No phone on file</span>'}${KIND.map(([k,l])=>`<button type="button" class="btn ghost sm" data-onb="ci" data-id="${esc(d.id)}" data-n="${c.n}" data-kind="${esc(k)}"${busy.has('ci'+d.id+c.n)?' disabled':''}>${l}</button>`).join('')}</div></div>`}
function renderChecks(box){const L=dueChecks(),el=card(box,'onbChecks',L.some(c=>c.late)?'onb-hl':'');
 put(el,`<h3>Check-ins due ${L.length?`<span class="onbchip${L.some(c=>c.late)?' hot':' new'}">${L.length}</span>`:''}</h3><p class="onb-sub">Day 1, 3 and 7 after a driver's first day. ${esc(hrName())} sees these on her HR page too. Tap how you checked in to log it.</p>
 ${L.map(c=>ciRow(c)).join('')||'<p class="note" style="margin:0">No check-ins due. 🎉</p>'}`)}

function hireRow(d){const p=prog(d),c=capInfo(d.id),f=firstDay(d),r=upRides().find(x=>x.newId===d.id),o=r&&drv(r.topId),b=fwbOf(d);
 const chips=[c?`<span class="onbchip new">New – day ${c.day}</span>`:f?`<span class="onbchip">Started ${esc(D().nice(f))}</span>`:'<span class="onbchip">No route yet</span>',
  ...p.miss.map(s=>`<span class="onbchip miss">✗ ${esc(s.label)}</span>`),...p.review.map(s=>`<span class="onbchip rev">⏳ ${esc(s.label)} to review</span>`),
  b&&b.status==='pending'?`<span class="onbchip rev">💰 First-week bonus earned</span>`:''].join('');
 const form=rideFor===d.id?rideForm(d):'';
 return`<div class="onb-row" data-onbhire="${esc(d.id)}"><div class="onb-top"><div><b>${D().dlink(d.name)}</b><div class="note" style="margin:2px 0 0">${p.n} of ${p.N} done${p.review.length?' · '+p.review.length+' to review':''}</div></div><span class="onb-pct${p.pct===100?' ok':''}">${p.pct}%</span></div>
 <div class="onb-bar"><i style="width:${p.pct}%"></i></div><div>${chips}</div>
 ${r?`<p class="note" style="margin:6px 0 0">🤝 Ride-along ${esc(dayWord(r.date))} with <b>${esc(o?o.name:'?')}</b>${r.pickup?' · pickup '+esc(pk12(r.pickup)):''}</p>`:''}
 <div class="onb-btns">${p.miss.length&&d.phone?`<a class="btn sm" href="${esc(sms(d.phone,nudgeText(d,p)))}" data-onbnudge="${esc(d.id)}">Text what's missing</a>`:''}
 ${!String(d.payMethod||'').trim()?`<select data-onbpay="${esc(d.id)}" aria-label="Payout method for ${esc(d.name)}" style="width:auto;min-height:34px"><option value="">Set payout…</option>${['Zelle','Direct deposit','Check'].map(m=>`<option>${m}</option>`).join('')}</select>`:''}
 <button type="button" class="btn ghost sm" data-onb="ride" data-id="${esc(d.id)}" aria-expanded="${rideFor===d.id}">${r?'Change ride-along':'Ride-along'}</button></div>${form}</div>`}
function rideForm(d){const T=tops(d.id),dt=add(tod(),1),cur=upRides().find(x=>x.newId===d.id);const sel=cur?cur.topId:(T[0]&&T[0].d.id)||'',date=cur?cur.date:dt,pick=cur?cur.pickup:(schPick(sel,date)||schPick(d.id,date));
 const TN={gold:'★ Gold',silver:'Silver',bronze:'Bronze',starter:'Starter'};
 return`<div class="onb-form" id="onbRideForm"><label class="full">Ride with<select id="onbRideTop">${T.map(t=>`<option value="${esc(t.d.id)}"${t.d.id===sel?' selected':''}>${esc(t.d.name)}${t.tier?' · '+TN[t.tier]:''}</option>`).join('')}</select></label>
 <label>Day<input type="date" id="onbRideDate" min="${esc(tod())}" value="${esc(date)}"></label><label>Pickup<select id="onbRidePick"><option value="">No time yet</option>${PICKS.map(v=>`<option value="${v}"${v===pick?' selected':''}>${pk12(v)}</option>`).join('')}</select></label>
 <label class="full">Note (optional)<input id="onbRideNote" maxlength="120" value="${esc(cur&&cur.note||'')}" placeholder="e.g. Meet at the warehouse door"></label>
 <div class="full onb-btns"><button type="button" class="btn sm" data-onb="rsave" data-id="${esc(d.id)}">Save ride-along</button>${cur?`<button type="button" class="btn ghost sm" data-onb="rdel" data-id="${esc(cur.id)}">Remove</button>`:''}<button type="button" class="btn ghost sm" data-onb="rcancel">Cancel</button></div>
 <p class="note full" style="margin:0">It shows on both drivers' pages with the pickup time.</p></div>`}
function renderHires(box){const el=card(box,'onbHires');if(typing(el))return;const L=newHires(),inc=L.filter(d=>prog(d).pct<100).length;
 put(el,`<h3>New hires <span class="onbchip new">${L.length}</span>${inc?`<span class="onbchip miss">${inc} missing paperwork</span>`:''}</h3><p class="onb-sub">Drivers in their first two weeks. Each step taps straight to where it's done on their driver page.</p>
 ${L.map(hireRow).join('')||'<p class="note" style="margin:0">No new drivers right now.</p>'}`)}
function renderRides(box){const L=upRides();let el=document.getElementById('onbRides');if(!L.length){if(el)el.remove();return}el=card(box,'onbRides');
 put(el,`<h3>Ride-alongs</h3><p class="onb-sub">New drivers riding with a top driver. Both see it on their page.</p>${L.map(r=>{const n=drv(r.newId),t=drv(r.topId);
  const txt=(a,b)=>`Hi ${first(a.name)}, it's D.A. Logistics. ${dayWord(r.date)[0].toUpperCase()+dayWord(r.date).slice(1)} (${D().nice(r.date)}) you're riding along with ${b.name}${r.pickup?', pickup at '+pk12(r.pickup):''}.${r.note?' '+r.note:''}`;
  return`<div class="onb-row"><div class="onb-top"><div><b>${esc(n.name)}</b> with <b>${esc(t.name)}</b><div class="note" style="margin:2px 0 0">${esc(dayWord(r.date))} · ${esc(D().nice(r.date))}${r.pickup?' · pickup '+esc(pk12(r.pickup)):''}${r.note?' · '+esc(r.note):''}</div></div></div>
  <div class="onb-btns">${n.phone?`<a class="btn ghost sm" href="${esc(sms(n.phone,txt(n,t)))}">Text ${esc(first(n.name))}</a>`:''}${t.phone?`<a class="btn ghost sm" href="${esc(sms(t.phone,txt(t,n)))}">Text ${esc(first(t.name))}</a>`:''}<button type="button" class="btn ghost sm" data-onb="rdel" data-id="${esc(r.id)}">Remove</button></div></div>`}).join('')}`)}
function renderCap(box){const el=card(box,'onbCap');if(typing(el))return;const c=cfg();
 put(el,`<h3>Easy first week</h3><p class="onb-sub">New drivers get a lighter load. Assign packages shows a “New – day 2” badge and warns above the cap. It never blocks.</p>
 <div class="onb-form"><label>New driver package cap<input type="number" id="onbCapN" inputmode="numeric" min="5" max="400" value="${c.cap}"></label><label>For their first<select id="onbCapD">${[1,2,3,4,5,7].map(n=>`<option value="${n}"${n===c.days?' selected':''}>${n} day${n>1?'s':''} worked</option>`).join('')}</select></label>
 <div class="full"><button type="button" class="btn sm" data-onb="capsave">Save</button></div></div>`)}
function fwbRows(edit){const P=fwbPending(),F=fwbCfg();
 return P.map(({d,b})=>`<div class="onb-row" data-onbfwb="${esc(d.id)}"><div class="onb-top"><div><b>${D().dlink(d.name)}</b> <span class="onbchip rev">Earned – first-week bonus ${esc(D().money(b.amount))}</span><div class="note" style="margin:2px 0 0">First ${b.n} days worked: ${b.rate}% delivered (needed ${b.x}%) · qualified ${esc(D().nice(b.date))}</div></div></div>
 ${edit?`<div class="onb-btns"><button type="button" class="btn sm" data-onb="fwbok" data-id="${esc(d.id)}"${busy.has('f'+d.id)?' disabled':''}>Approve · add ${esc(D().money(b.amount))} to pay</button><button type="button" class="btn ghost sm" data-onb="fwbskip" data-id="${esc(d.id)}">Skip</button></div>`:'<p class="note" style="margin:6px 0 0">Waiting for Konnor to approve.</p>'}</div>`).join('')}
function renderFwb(box){const el=card(box,'onbFwb',fwbPending().length?'onb-hl':'');if(typing(el))return;const F=fwbCfg(),own=isOwner(),P=fwbPending();
 const set=own&&(fwbEdit||!F.raw.amount)?`<div class="onb-form"><label class="full" style="display:flex;gap:10px;align-items:center;font-size:14px"><input type="checkbox" id="onbFwbOn" style="width:22px;height:22px;flex:none"${F.raw.on===true?' checked':''}> Offer a first-week bonus</label>
 <label>Bonus amount ($)<input type="number" id="onbFwbAmt" inputmode="decimal" min="1" max="1000" step="1" value="${F.amount||''}" placeholder="Set an amount"></label><label>First N days worked<input type="number" id="onbFwbN" inputmode="numeric" min="1" max="14" value="${F.n}"></label>
 <label>Delivered at least (%)<input type="number" id="onbFwbX" inputmode="decimal" min="50" max="100" value="${F.x}"></label><span></span>
 <div class="full onb-btns"><button type="button" class="btn sm" data-onb="fwbsave">Save bonus rule</button>${F.raw.amount?'<button type="button" class="btn ghost sm" data-onb="fwbcancel">Cancel</button>':''}</div></div>`:'';
 put(el,`<h3>First-week bonus ${F.on?'<span class="onbchip ok">On</span>':'<span class="onbchip">Off</span>'}${P.length?`<span class="onbchip rev">${P.length} to approve</span>`:''}</h3>
 <p class="onb-sub">${F.on?`${esc(D().money(F.amount))} for completing the first ${F.n} days worked with ${F.x}%+ delivered${F.since?' (drivers starting '+esc(D().nice(F.since))+' or later)':''}. You approve each one; nothing is paid automatically.`:'Off. When it\'s on, new drivers see their progress on their page and qualifying drivers wait here for approval.'}</p>
 ${set||(own?'<div class="onb-btns"><button type="button" class="btn ghost sm" data-onb="fwbedit">Change bonus rule</button></div>':'<p class="note" style="margin:0">Only Konnor can change the bonus or approve it.</p>')}
 ${fwbRows(own)}`)}
function renderPage(){const box=host();if(!box)return;{const hd=box.parentNode&&box.parentNode.querySelector(':scope>.mdhead');if(hd&&hd.nextElementSibling!==box)hd.after(box)}
 renderChecks(box);renderHires(box);renderRides(box);renderCap(box);renderFwb(box)}
// Payroll: earned bonuses waiting for Konnor, at the top of the page.
function renderPayroll(){const sec=document.querySelector('section[data-view="payroll"]');if(!sec)return;let el=document.getElementById('onbPay');const P=fwbPending();
 if(!P.length){if(el)el.remove();return}if(!el){el=document.createElement('div');el.id='onbPay';el.className='card onb onb-hl';el.style.margin='0 0 12px'}
 const at=sec.querySelector(':scope>.mdhead')||sec.querySelector(':scope>.back')||sec.querySelector(':scope>h2');if(at){if(at.nextElementSibling!==el)at.after(el)}else if(el.parentNode!==sec)sec.prepend(el);
 put(el,`<h3>First-week bonus <span class="onbchip rev">${P.length} earned</span></h3><p class="onb-sub">Approve to add it to their pay as extra pay. Never added automatically.</p>${fwbRows(isOwner())}`)}

// ---------- Assign packages: "New – day 2" badge + cap warning ----------
const intakeToday=()=>{const r=(D().S.intake||[]).find(x=>x.id===tod());return r&&r.pk?r.pk:{}};
const cntFor=(id,IN)=>Object.values(IN).filter(v=>v&&v.d===id&&!v.np).length;
function badges(){const IN=intakeToday();document.querySelectorAll('.asc[data-asdrv]').forEach(b=>{const c=capInfo(b.dataset.asdrv);let e=b.querySelector('.onbNew');
 if(!c){if(e)e.remove();b.classList.remove('onbOver');return}const n=cntFor(b.dataset.asdrv,IN),over=n>c.cap,t=`New – day ${c.day}${over?' · over '+c.cap:''}`;
 if(!e){e=document.createElement('em');e.className='onbNew';const s=b.querySelector('small');s?s.after(e):b.appendChild(e)}if(e.textContent!==t)e.textContent=t;b.classList.toggle('onbOver',over);b.title=over?`New driver (day ${c.day}): ${n} packages is above the ${c.cap} cap for the first ${c.days} days`:''})}
// Warn right after an assignment pushes a new driver over the cap (only on the phone that made it).
function capWatch(){let IN;try{IN=intakeToday()}catch(e){return}const m=me(),t=tod();
 (D().S.drivers||[]).forEach(d=>{const c=capInfo(d.id),k=t+'|'+d.id,n=c?cntFor(d.id,IN):0;if(!c){lastCnt[k]=n;return}const was=lastCnt[k];lastCnt[k]=n;
  if(was==null||n<=c.cap||n<=was)return;const mine=Object.values(IN).filter(v=>v&&v.d===d.id&&!v.np).sort((a,b)=>(b.as||0)-(a.as||0))[0];if(!mine||String(mine.aby||'').toLowerCase()!==m)return;
  const w=warned[k]||0;if(was<=c.cap||n>=w+10){warned[k]=n;try{D().toast(assignNote(d.id,n))}catch(e){}}})}
function assignNote(id,n){const c=capInfo(id),d=drv(id);if(!c||!d||n<=c.cap)return'';return`Heads up: ${first(d.name)} is new (day ${c.day}). ${n} packages is over the ${c.cap} cap for new drivers.`}

// ---------- render ----------
function observe(){if(mo)return;const m=document.querySelector('main');if(!m)return;mo=new MutationObserver(()=>{clearTimeout(moT);moT=setTimeout(()=>{const v=D()&&D().view;if(v==='assign'||v==='packages')badges()},40)});mo.observe(m,{childList:true,subtree:true})}
function render(v){try{const d=D();if(!d||!d.S||!d.S.loaded)return;addCss();startWatch();if(!booted){booted=true;host()}observe();capWatch();
 if(v==='newhires')renderPage();if(v==='payroll')renderPayroll();if(v==='assign'||v==='packages')badges();publish()}catch(e){console.error('onb',e)}}

// ---------- actions ----------
async function logCheck(id,n,kind){const d=drv(id);if(!d||!inScope(d))return;const k='ci'+id+n;if(busy.has(k))return;busy.add(k);
 const rec={driverId:id,name:d.name,kind,text:`Day ${n} check-in: ${kind==='call'?'called':kind==='text'?'texted':'talked in person'}.`,by:me(),at:Date.now()};
 try{await D().setDoc('checkins/'+ciId(id,n),rec);X.checkins[ciId(id,n)]={...rec,id:ciId(id,n)};D().toast(`Day ${n} check-in logged for ${first(d.name)}`)}catch(e){D().toast('That didn\'t save. Try again.')}
 busy.delete(k);refresh()}
async function saveRide(newId){const n=drv(newId),top=document.getElementById('onbRideTop').value,date=document.getElementById('onbRideDate').value,pick=document.getElementById('onbRidePick').value,note=(document.getElementById('onbRideNote').value||'').trim().slice(0,120),t=drv(top);
 if(!n||!t||!inScope(n)||!inScope(t))return D().toast('Pick a driver to ride with');if(!/^\d{4}-\d\d-\d\d$/.test(date)||date<tod())return D().toast('Pick today or a later day');
 const old=upRides().filter(r=>r.newId===newId);const id='ride_'+newId+'_'+date,rec={newId,topId:top,date,pickup:PICKS.includes(pick)?pick:'',note,by:me(),at:Date.now()};
 try{await D().setDoc('onb/'+id,rec);X.onb[id]=rec;for(const r of old)if(r.id!==id){await D().delDoc('onb/'+r.id);delete X.onb[r.id]}rideFor='';D().toast(`Ride-along saved: ${first(n.name)} with ${first(t.name)} ${dayWord(date)}`)}catch(e){D().toast('That didn\'t save. Try again.')}refresh()}
async function saveCap(){const n=Math.round(+document.getElementById('onbCapN').value),dd=Math.round(+document.getElementById('onbCapD').value);if(!(n>=5&&n<=400))return D().toast('Use a cap between 5 and 400');
 const c=cfg(),rec={cap:n,days:dd>0?dd:DAYS_DEF,since:c.since||tod(),by:me(),at:Date.now()};document.activeElement&&document.activeElement.blur();
 try{await D().setDoc('onb/config',rec);X.onb.config=rec;D().toast(`Saved: ${n} packages for the first ${rec.days} day${rec.days>1?'s':''}`)}catch(e){D().toast('That didn\'t save. Try again.')}refresh()}
async function saveFwb(){if(!isOwner())return D().toast('Only Konnor can change the bonus');const on=document.getElementById('onbFwbOn').checked,amt=+document.getElementById('onbFwbAmt').value,n=Math.round(+document.getElementById('onbFwbN').value),x=+document.getElementById('onbFwbX').value;
 if(on&&!(amt>0&&amt<=1000))return D().toast('Set the bonus amount first');if(!(n>=1&&n<=14))return D().toast('Days must be 1 to 14');if(!(x>=50&&x<=100))return D().toast('Delivered % must be 50 to 100');
 const old=X.settings.fwb||{},rec={on,amount:amt>0?Math.round(amt*100)/100:null,n,x,since:on?(old.on===true&&old.since?old.since:tod()):(old.since||''),by:me(),at:Date.now()};document.activeElement&&document.activeElement.blur();
 try{await D().setDoc('settings/fwb',rec);X.settings.fwb={...rec,id:'fwb'};fwbEdit=false;D().toast(on?`Saved: first-week bonus ${D().money(rec.amount)} is on`:'Saved: first-week bonus is off')}catch(e){D().toast('That didn\'t save. Only Konnor can change it.')}refresh()}
async function decideFwb(id,yes){if(!isOwner())return D().toast('Only Konnor can approve bonuses');const d=drv(id),b=d&&fwbOf(d);if(!b||b.status!=='pending'||busy.has('f'+id))return;busy.add('f'+id);refresh();
 const paid=D().S.paid||{},date=paid[d.name+'|'+monday(b.date)]?tod():b.date;
 const rec={id:'fwb_'+id,kind:'fwb',driver:d.name,date,amount:yes?b.amount:0,note:yes?'First-week bonus':'First-week bonus (skipped)'};
 const ok=await D().save('extras/fwb_'+id,rec);busy.delete('f'+id);if(ok)D().toast(yes?`Approved ${D().money(b.amount)} first-week bonus for ${first(d.name)}`:`Skipped the first-week bonus for ${first(d.name)}`,()=>D().del('extras/fwb_'+id));refresh()}
async function setPay(id,m){const d=drv(id);if(!d||!m)return;if(await D().saveDrv(id,{payMethod:m}))D().toast(`Updated: ${first(d.name)} is paid by ${m}. Add where to send it on their profile.`)}
document.addEventListener('change',ev=>{const s=ev.target.closest&&ev.target.closest('[data-onbpay]');if(s&&s.value)setPay(s.dataset.onbpay,s.value);
 if(ev.target.id==='onbRideTop'||ev.target.id==='onbRideDate'){const p=document.getElementById('onbRidePick'),v=schPick(document.getElementById('onbRideTop').value,document.getElementById('onbRideDate').value);if(p&&v&&!p.value)p.value=v}});
document.addEventListener('click',async ev=>{const b=ev.target.closest&&ev.target.closest('[data-onb]');if(!b)return;const d=D();if(!d||!d.S)return;const a=b.dataset.onb,id=b.dataset.id;
 try{
  if(a==='ci'){b.disabled=true;await logCheck(id,+b.dataset.n,b.dataset.kind);return}
  if(a==='ride'){rideFor=rideFor===id?'':id;renderPage();return}
  if(a==='rcancel'){rideFor='';renderPage();return}
  if(a==='rsave'){b.disabled=true;await saveRide(id);return}
  if(a==='rdel'){if(b.dataset.sure!=='1'){b.dataset.sure='1';b.textContent='Tap again to remove';setTimeout(()=>{if(b.isConnected){b.dataset.sure='';b.textContent='Remove'}},4000);return}
   try{await d.delDoc('onb/'+id);delete X.onb[id];rideFor='';d.toast('Ride-along removed')}catch(e){d.toast('That didn\'t save. Try again.')}refresh();return}
  if(a==='capsave'){await saveCap();return}
  if(a==='fwbedit'){fwbEdit=true;renderPage();return}
  if(a==='fwbcancel'){fwbEdit=false;renderPage();return}
  if(a==='fwbsave'){await saveFwb();return}
  if(a==='fwbok'||a==='fwbskip'){if(a==='fwbskip'&&b.dataset.sure!=='1'){b.dataset.sure='1';b.textContent='Tap again to skip';setTimeout(()=>{if(b.isConnected){b.dataset.sure='';b.textContent='Skip'}},4000);return}
   b.disabled=true;await decideFwb(id,a==='fwbok');return}
 }catch(e){console.error('onb',e);d.toast('Something went wrong. Try again.')}});

// ---------- alerts ----------
function alertsFn(){const out=[];try{const d=D();if(!d||!d.S||!d.S.loaded)return out;
 dueChecks().forEach(c=>out.push({cat:'Drivers',hot:c.late,html:`📞 <strong>Day ${c.n} check-in ${c.late?'overdue':'due'}</strong> for ${d.dlink(c.d.name)} (${esc(hrName())}). <a href="#newhires">Check in</a>`}));
 if(isOwner())fwbPending().forEach(({d:x,b})=>out.push({cat:'Money',hot:true,html:`💰 ${d.dlink(x.name)} <strong>earned the first-week bonus</strong> (${esc(d.money(b.amount))}). <a href="#newhires">Approve or skip</a>`}));
 const inc=newHires().filter(x=>firstDay(x)&&prog(x).miss.length);if(inc.length)out.push({cat:'Drivers',html:`🧾 ${inc.length} new driver${inc.length>1?'s are':' is'} on the road with paperwork missing (${esc(inc.slice(0,3).map(x=>first(x.name)).join(', '))}${inc.length>3?'…':''}). <a href="#newhires">See what's missing</a>`});
 }catch(e){console.error('onb alerts',e)}return out}

window.DA_ONB={ready:()=>['w9status','onbv','checkins','onb','settings'].every(c=>watched[c]),portalPart,capInfo,assignNote,prog:id=>{const d=drv(id);return d?prog(d):null},checks:id=>{const d=drv(id);return d?checks(d):[]},fwbOf:id=>{const d=drv(id);return d?fwbOf(d):null},hrJson,newHires:()=>newHires().map(d=>d.id),dueChecks:()=>dueChecks().map(c=>({id:c.d.id,n:c.n,due:c.due,late:c.late}))};
(window.DA_RENDER=window.DA_RENDER||[]).push(render);(window.DA_ALERTS=window.DA_ALERTS||[]).push(alertsFn);
(function boot(n){if(window.DA&&window.DA.S&&window.DA.S.loaded&&window.DA.section){render(D().view)}else if(n<300)setTimeout(()=>boot(n+1),100)})(0);
})();

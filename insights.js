// Insights (Money > Insights): profit per account, driver pace & cost, hiring funnel, retention.
// Reads app data through window.DA (set up in index.html). Never writes anything.
(function(){
'use strict';
const D=()=>window.DA;
const PKEY='ins:period';
let period='month';try{period=localStorage.getItem(PKEY)||'month'}catch(e){}
const PERIODS=[['week','This week'],['month','This month'],['30','Last 30 days'],['all','All time']];
const WD=['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
const SMS_FROM='Konnor, D.A. Logistics';

// ---------- small helpers
const num=v=>+v||0;
const ymd=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
const monday=s=>{const d=D().parse(s);d.setDate(d.getDate()-((d.getDay()+6)%7));return ymd(d)};
const wdIdx=s=>(D().parse(s).getDay()+6)%7;
const pct=(a,b)=>b?Math.round(a/b*100):0;
const m0=v=>D().money(v);
const perPk=v=>(v<0?'−':'')+'$'+Math.abs(v).toFixed(2);
const digits=p=>String(p||'').replace(/[^0-9+]/g,'');
const first=n=>String(n||'').split(' ')[0];

function range(p){const t=D().today();
 if(p==='week')return[monday(t),t];
 if(p==='month')return[t.slice(0,8)+'01',t];
 if(p==='30')return[D().addDays(t,-29),t];
 return['0000-00-00',t]}

// Same per-delivery math as the main app (rowCalc). Uses the app's own function when the bridge offers it.
function invId(a,w){return encodeURIComponent(a+'|'+w).replace(/[%.]/g,'_')}
function rowCalc(d){const A=D();if(typeof A.rowCalc==='function')return A.rowCalc(d);
 const S=A.S,r=A.ratesOn(d.date),pk=num(d.packages),f=num(d.failed),cr=(d.rate!=null&&d.rate!=='')?+d.rate:r.clientRate;
 const inv=d.account?S.invoices.find(i=>i.id===invId(d.account,monday(d.date))):null;
 const cb=!f||!inv||!inv.paid?0:Math.max(0,Math.min(f,inv.cb&&inv.cb[d.id]!=null?num(inv.cb[d.id]):f));
 if(d.driver===A.OWNERS)return{pay:0,show:0,profit:pk*cr-cb*r.chargeback,cb};
 const fine=inv&&inv.late&&inv.late.includes(d.id)?0:cb;
 const pay=pk*((d.dRate!=null&&d.dRate!=='')?+d.dRate:A.drvRateFor?A.drvRateFor(d.driver,d.date):r.driverRate)-fine*r.fine;
 const show=(d.onTime&&d.fullRoute&&pk>=r.showUpMin&&f===0)?r.showUp:0;
 return{pay,show,profit:pk*cr-pay-cb*r.chargeback,cb}}
function revOf(d){if(typeof D().revOf==='function')return D().revOf(d);const r=D().ratesOn(d.date);return num(d.packages)*((d.rate!=null&&d.rate!=='')?+d.rate:r.clientRate)}

// ---------- memo
let memo={k:null,v:null};
function compute(){const A=D(),S=A.S,t=A.today();
 const k=[period,t,S.deliveries,S.extras,S.drivers,S.schedule,S.applications,S.invoices,S.settings,S.roles,S.recstats];
 if(memo.k&&memo.k.length===k.length&&memo.k.every((x,i)=>x===k[i]))return memo.v;
 const v={accounts:accounts(),pace:pace(),funnel:funnel(),slip:slipping()};memo={k,v};return v}

// ---------- 1. profit per account
function accounts(){const A=D(),S=A.S,[from,to]=range(period),by={},wd=WD.map(()=>({profit:0,pk:0,days:new Set()}));
 S.deliveries.filter(d=>d.date>=from&&d.date<=to).forEach(d=>{const a=d.account||'No account',c=rowCalc(d),pk=num(d.packages),own=d.driver===A.OWNERS;
  const o=by[a]||(by[a]={name:a,pk:0,f:0,rev:0,pay:0,profit:0,ownPk:0});
  o.pk+=pk;o.f+=num(d.failed);o.rev+=revOf(d);o.pay+=c.pay+c.show;o.profit+=c.profit-c.show;if(own)o.ownPk+=pk;
  const w=wd[wdIdx(d.date)];w.profit+=c.profit-c.show;w.pk+=pk;w.days.add(d.date)});
 const L=Object.values(by).map(o=>({...o,margin:o.rev?o.profit/o.rev*100:0,ppk:o.pk?o.profit/o.pk:0})).sort((a,b)=>b.profit-a.profit);
 return{L,wd:wd.map((w,i)=>({d:WD[i],profit:w.profit,pk:w.pk,days:w.days.size,avg:w.days.size?w.profit/w.days.size:0}))}}

// ---------- 2. driver pace & cost
function dayMap(name,from,to){const m={};D().S.deliveries.forEach(x=>{if(x.driver===name&&x.date>=from&&x.date<=to){const o=m[x.date]||(m[x.date]={pk:0,f:0});o.pk+=num(x.packages);o.f+=num(x.failed)}});return m}
function paceFlags(d){const A=D(),t=A.today(),a=dayMap(d.name,A.addDays(t,-6),t),b=dayMap(d.name,A.addDays(t,-20),A.addDays(t,-7)),c=dayMap(d.name,A.addDays(t,-13),t);
 const avg=m=>{const v=Object.values(m);return v.length?v.reduce((s,x)=>s+x.pk,0)/v.length:0};
 const out=[];const na=Object.keys(a).length,nb=Object.keys(b).length,ra=avg(a),rb=avg(b);
 if(na>=2&&nb>=2&&rb>0&&ra<=rb*0.8)out.push({type:'pace',now:Math.round(ra),before:Math.round(rb),drop:Math.round((1-ra/rb)*100)});
 const cv=Object.values(c),pk=cv.reduce((s,x)=>s+x.pk,0),f=cv.reduce((s,x)=>s+x.f,0);
 if(pk>=50&&f/pk*100>1)out.push({type:'fail',rate:f/pk*100,f,pk});
 return out}
function pace(){const A=D(),S=A.S,[from,to]=range(period);
 return S.drivers.filter(A.working).map(d=>{const rows=S.deliveries.filter(x=>x.driver===d.name&&x.date>=from&&x.date<=to);
  let pk=0,f=0,pay=0,profit=0;const days=new Set();
  rows.forEach(x=>{const c=rowCalc(x);pk+=num(x.packages);f+=num(x.failed);pay+=c.pay+c.show;profit+=c.profit-c.show;days.add(x.date)});
  const ex=S.extras.filter(x=>x.driver===d.name&&x.kind!=='referral'&&x.date>=from&&x.date<=to).reduce((s,x)=>s+num(x.amount),0);
  return{d,pk,f,days:days.size,avg:days.size?pk/days.size:0,fail:pk?f/pk*100:0,cost:pay+ex,cpp:pk?(pay+ex)/pk:0,profit:profit-ex,flags:paceFlags(d)}})
  .sort((a,b)=>b.pk-a.pk||a.d.name.localeCompare(b.d.name))}

// ---------- 3. hiring funnel
function recName(em){const S=D().S,r=(S.roles||[]).find(x=>x.id===em);if(r&&r.name)return r.name;
 const st=(S.recstats||[]).find(x=>x.id===em);if(st){try{const j=JSON.parse(st.json);if(j.name)return j.name}catch(e){}}return String(em||'').split('@')[0]||'Recruiter'}
function recByCode(c){const S=D().S;if(!c)return null;const r=(S.roles||[]).find(x=>x.code===c);if(r)return r.name||r.id;
 for(const st of S.recstats||[]){try{const j=JSON.parse(st.json);if(j.code===c)return j.name||st.id}catch(e){}}return null}
const cleanHeard=h=>{h=String(h||'').trim();return!h||/^none( given)?$/i.test(h)?'':h.charAt(0).toUpperCase()+h.slice(1)};
function funnel(){const A=D(),S=A.S,t=A.today(),[from,to]=range(period),all=period==='all';
 const people=[];
 S.drivers.forEach(d=>{const dt=(d.app&&d.app.received)||d.start||'';if(!(all||(dt&&dt>=from&&dt<=to)))return;
  const dels=S.deliveries.filter(x=>x.driver===d.name&&x.date<=t).map(x=>x.date).sort();
  const worked=dels.length>0,span=worked?Math.round((A.parse(dels[dels.length-1])-A.parse(dels[0]))/864e5):0;
  const hired=d.status==='Trial'||d.status==='Active'||worked||((d.status==='Inactive'||d.status==='Blacklisted')&&!!d.start);
  const src=d.recruitedBy?'Recruiter · '+recName(d.recruitedBy):d.referredBy?'Driver referral':cleanHeard(d.app&&d.app.heard)||'Not recorded';
  const refCost=d.referredBy?S.extras.filter(x=>x.kind==='referral'&&String(x.note||'').includes(d.name)).reduce((s,x)=>s+num(x.amount),0):0;
  people.push({src,hired,worked,two:d.status==='Active'||span>=14,cost:refCost})});
 S.applications.forEach(r=>{const dt=r.at?new Date(r.at).toLocaleDateString('en-CA',{timeZone:A.PHX}):'';if(!(all||(dt&&dt>=from&&dt<=to)))return;
  const m=String(r.text||'').match(/heard about us:\s*(.*)/i),rc=recByCode(r.ref);
  const src=r.ref&&S.drivers.some(x=>x.id===r.ref)?'Driver referral':rc?'Recruiter · '+rc:cleanHeard(m&&m[1])||'Not recorded';
  people.push({src,hired:false,worked:false,two:false,cost:0,pending:true})});
 const c=k=>people.filter(p=>p[k]).length,stages=[['Applied',people.length],['Hired',c('hired')],['Worked a day',c('worked')],['Stayed 2+ weeks',c('two')]];
 const by={};people.forEach(p=>{const o=by[p.src]||(by[p.src]={src:p.src,n:0,hired:0,worked:0,two:0,cost:0});o.n++;o.hired+=p.hired;o.worked+=p.worked;o.two+=p.two;o.cost+=p.cost});
 return{stages,src:Object.values(by).sort((a,b)=>b.two-a.two||b.worked-a.worked||b.n-a.n),pending:people.filter(p=>p.pending).length}}

// ---------- 4. retention
function slipping(){const A=D(),S=A.S,t=A.today(),out=[];
 S.drivers.filter(A.working).forEach(d=>{const dates=[...new Set(S.deliveries.filter(x=>x.driver===d.name&&x.date<=t).map(x=>x.date))].sort();
  const last=dates[dates.length-1]||'',why=[];
  const inR=(a,b)=>dates.filter(x=>x>=a&&x<=b).length;
  const gap=last?Math.round((A.parse(t)-A.parse(last))/864e5):null;
  if(last&&gap>=5&&inR(A.addDays(last,-27),last)>=3)why.push(`No deliveries in ${gap} days`);
  const now=inR(A.addDays(t,-13),t),before=inR(A.addDays(t,-27),A.addDays(t,-14));
  if(before>=4&&now<=before*0.5&&!why.length)why.push(`Worked ${now} ${now===1?'day':'days'} in the last 2 weeks (was ${before})`);
  const nos=S.schedule.filter(x=>x.driverId===d.id&&x.reply==='no'&&x.date>=A.addDays(t,-20)&&x.date<=A.addDays(t,1)).length;
  if(nos>=3)why.push(`Said No ${nos} times in the last 3 weeks`);
  if(why.length)out.push({d,why,last,gap})});
 return out.sort((a,b)=>(b.gap||0)-(a.gap||0))}
function checkInHref(d){const body=`Hi ${first(d.name)}, it's ${SMS_FROM}. Haven't seen you on the road in a bit, just checking in. Everything good? We have packages ready whenever you want to get back out there. Text or call me at 520-370-2162.`;
 return`sms:${digits(d.phone)}?&body=${encodeURIComponent(body)}`}

// ---------- render
const CSS=`#insCard .card{margin-bottom:12px}
.insper{display:flex;gap:6px;flex-wrap:wrap;margin:0 0 12px}
.inshd{display:flex;justify-content:space-between;align-items:baseline;gap:8px;flex-wrap:wrap}
.instip{margin:8px 0 12px;padding:10px 12px;border-radius:12px;background:var(--goldt,rgba(212,175,55,.12));border:1px solid var(--goldl);font-size:14px;line-height:1.4}
.insrow{padding:10px 0;border-top:1px solid var(--line)}
.insrow:first-of-type{border-top:0}
.insname{display:flex;justify-content:space-between;align-items:center;gap:8px;font-weight:600}
.insname b{font:700 17px/1.1 'Space Grotesk',sans-serif;white-space:nowrap}
.insbar{height:8px;border-radius:99px;background:rgba(255,255,255,.06);margin:7px 0 6px;overflow:hidden}
.insbar i{display:block;height:100%;border-radius:inherit;background:linear-gradient(90deg,#b8901f,var(--gold),#f3d77a)}
.insbar i.neg{background:var(--bad)}
.insmeta{display:flex;flex-wrap:wrap;gap:4px 12px;font-size:13px;color:var(--soft)}
.insmeta span b{color:var(--ink);font-weight:600}
.insbest{color:var(--gold);font-size:12px;font-weight:600;margin-inline-start:6px}
.insworst{color:var(--bad);font-size:12px;font-weight:600;margin-inline-start:6px}
.inswd{display:grid;grid-template-columns:repeat(7,1fr);gap:4px;align-items:end;height:96px;margin-top:6px}
.inswd div{display:flex;flex-direction:column;align-items:center;justify-content:flex-end;height:100%;font-size:11px;color:var(--soft);gap:3px}
.inswd i{display:block;width:100%;max-width:30px;border-radius:6px 6px 2px 2px;background:rgba(212,175,55,.35);min-height:3px}
.inswd div.top i{background:linear-gradient(180deg,#f3d77a,var(--gold))}
.inswd div.top{color:var(--gold);font-weight:700}
.insflag{display:inline-block;font-size:12px;padding:1px 8px;border-radius:99px;border:1px solid rgba(255,138,128,.45);color:var(--bad);margin:4px 6px 0 0}
.insfun{display:grid;gap:6px;margin:8px 0 10px}
.insstage{display:grid;grid-template-columns:112px 1fr 44px;gap:8px;align-items:center;font-size:14px}
.insstage .insbar{margin:0;height:12px}
.insstage b{font:700 16px 'Space Grotesk',sans-serif;text-align:end}
.insstage small{color:var(--soft);font-size:12px;display:block;text-align:end}
.inssrc{width:100%;border-collapse:collapse;font-size:13px}
.inssrc th{color:var(--soft);font-weight:500;text-align:end;padding:6px 4px;border-bottom:1px solid var(--line)}
.inssrc th:first-child,.inssrc td:first-child{text-align:start}
.inssrc td{padding:7px 4px;text-align:end;border-bottom:1px solid var(--line)}
.insslip{display:flex;justify-content:space-between;align-items:center;gap:10px}
.insslip .btn{text-decoration:none;flex:none;display:inline-flex;align-items:center}
.insempty{color:var(--soft);font-size:14px;margin:6px 0 0}`;
function css(){if(document.getElementById('insCss'))return;const s=document.createElement('style');s.id='insCss';s.textContent=CSS;document.head.appendChild(s)}

function secAccounts(a){const A=D(),esc=A.esc;
 if(!a.L.length)return`<div class="card" id="insAcct"><h3>Profit per account</h3><p class="insempty">No deliveries in this period yet. Once routes are logged you'll see which accounts make you the most per package.</p></div>`;
 const max=Math.max(...a.L.map(o=>Math.abs(o.profit)),1),best=a.L[0],worst=a.L.length>1?a.L.slice().sort((x,y)=>x.ppk-y.ppk)[0]:null;
 const byPpk=a.L.filter(o=>o.pk>=20&&o.ownPk<o.pk/2).slice().sort((x,y)=>y.ppk-x.ppk);
 let tip='';if(byPpk.length>=2){const hi=byPpk[0],lo=byPpk[byPpk.length-1];tip=hi.ppk-lo.ppk>=0.05?`<b>${esc(hi.name)}</b> makes you ${perPk(hi.ppk)} a package; <b>${esc(lo.name)}</b> makes ${perPk(lo.ppk)}. Push more volume to ${esc(hi.name)} when you can.`:`Your accounts earn about the same per package (${perPk(lo.ppk)}–${perPk(hi.ppk)}). Grow total volume.`}
 const wdMax=Math.max(...a.wd.map(w=>w.avg),0),wdTop=a.wd.reduce((m,w)=>w.avg>m.avg?w:m,a.wd[0]);
 return`<div class="card" id="insAcct"><div class="inshd"><h3>Profit per account</h3><span class="note">after driver pay &amp; chargebacks</span></div>
 ${tip?`<div class="instip">💡 ${tip}</div>`:''}
 ${a.L.map(o=>`<div class="insrow" data-acct-row="${esc(o.name)}"><div class="insname"><span>${esc(o.name)}${o===best&&a.L.length>1?'<span class="insbest">BEST</span>':''}${worst&&o===worst&&o!==best?'<span class="insworst">LOWEST PER PKG</span>':''}</span><b data-profit>${m0(o.profit)}</b></div>
  <div class="insbar"><i class="${o.profit<0?'neg':''}" style="width:${Math.max(2,Math.abs(o.profit)/max*100).toFixed(1)}%"></i></div>
  <div class="insmeta"><span><b>${o.pk.toLocaleString()}</b> pkgs</span><span><b>${perPk(o.ppk)}</b>/pkg</span><span><b>${Math.round(o.margin)}%</b> margin</span><span>Revenue <b>${m0(o.rev)}</b></span>${o.f?`<span>${o.f} failed</span>`:''}${o.ownPk?`<span>${o.ownPk===o.pk?'All':o.ownPk.toLocaleString()} your own</span>`:''}</div></div>`).join('')}
 <div class="insrow"><div class="insname"><span>Best day of the week</span><b style="font-size:14px">${wdTop.avg>0?esc(wdTop.d)+' · '+m0(wdTop.avg)+'/day':'—'}</b></div>
 <div class="inswd" id="insWd">${a.wd.map(w=>`<div class="${w===wdTop&&w.avg>0?'top':''}" title="${esc(w.d)}: ${m0(w.avg)} a day over ${w.days} days"><i style="height:${wdMax>0?Math.max(3,w.avg/wdMax*70):3}px"></i>${esc(w.d)}</div>`).join('')}</div>
 <p class="note" style="margin:6px 0 0">Average profit per day worked, by weekday.</p></div></div>`}

function secPace(L){const A=D(),esc=A.esc;
 const flagged=L.filter(x=>x.flags.length),idle=L.filter(x=>!x.days&&!x.flags.length);L=L.filter(x=>x.days||x.flags.length);
 return`<div class="card" id="insPace"><div class="inshd"><h3>Driver pace &amp; cost</h3><span class="note">${flagged.length?`<b style="color:var(--bad)">${flagged.length} need a look</b>`:'Everyone on pace'}</span></div>
 ${L.length||idle.length?L.map(x=>`<div class="insrow" data-pace-row="${esc(x.d.id)}"><div class="insname"><span>${A.dlink(x.d.name)}</span><b>${x.days?Math.round(x.avg)+'<span class="note" style="font-weight:400"> /day</span>':'—'}</b></div>
  <div class="insmeta"><span><b>${x.days}</b> ${x.days===1?'day':'days'}</span><span><b>${x.pk.toLocaleString()}</b> pkgs</span><span><b>${x.fail.toFixed(1)}%</b> failed</span><span>Costs you <b>${x.pk?perPk(x.cpp):'—'}</b>/pkg</span><span>Made you <b>${m0(x.profit)}</b></span></div>
  ${x.flags.map(f=>f.type==='pace'?`<span class="insflag">↓ Pace down ${f.drop}% (${f.now}/day vs ${f.before})</span>`:`<span class="insflag">${f.rate.toFixed(1)}% failed (last 2 wks)</span>`).join('')}</div>`).join('')+(idle.length?`<div class="insrow"><div class="note">No deliveries this period: ${idle.map(x=>A.dlink(x.d.name)).join(', ')}</div></div>`:''):'<p class="insempty">No active or trial drivers.</p>'}
 <p class="note" style="margin:8px 0 0">Cost per package = driver pay + show-up and extra pay ÷ packages. Pace alerts compare the last 7 days with the 2 weeks before.</p></div>`}

function secFunnel(F){const A=D(),esc=A.esc,top=F.stages[0][1];
 return`<div class="card" id="insFunnel"><div class="inshd"><h3>Hiring funnel</h3><span class="note">by date applied</span></div>
 ${top?`<p class="note" style="margin:4px 0 0">% = how many moved on from the step before.</p><div class="insfun">${F.stages.map(([l,n],i)=>`<div class="insstage" data-stage="${esc(l)}"><span>${esc(l)}</span><div class="insbar"><i style="width:${Math.max(3,n/top*100).toFixed(1)}%"></i></div><b>${n}<small>${i?pct(n,F.stages[i-1][1])+'%':'&nbsp;'}</small></b></div>`).join('')}</div>
 ${F.pending?`<p class="note" style="margin:0 0 8px">${F.pending} still in Applications, not reviewed yet.</p>`:''}
 <div style="overflow-x:auto"><table class="inssrc" id="insSrc"><thead><tr><th>Where they came from</th><th>Applied</th><th>Hired</th><th>Worked</th><th>2+ wks</th><th>Cost</th></tr></thead><tbody>
 ${F.src.map(s=>`<tr><td>${esc(s.src)}</td><td>${s.n}</td><td>${s.hired}</td><td>${s.worked}</td><td>${s.two}</td><td>${s.cost?m0(s.cost):'—'}</td></tr>`).join('')}</tbody></table></div>
 ${(()=>{const good=F.src.filter(s=>s.src!=='Not recorded'&&s.n>=2).sort((a,b)=>b.two/b.n-a.two/a.n)[0];return good&&good.two?`<div class="instip" style="margin-bottom:0">💡 <b>${esc(good.src)}</b> brings your best keepers: ${good.two} of ${good.n} stayed 2+ weeks.</div>`:''})()}`
 :'<p class="insempty">No applications in this period. Share your apply link or a recruiter link to fill the funnel.</p>'}</div>`}

function secSlip(L){const A=D(),esc=A.esc;
 return`<div class="card" id="insSlip"><div class="inshd"><h3>Drivers slipping away</h3><span class="note">${L.length?`<b style="color:var(--bad)">${L.length}</b> to check in with`:'All good'}</span></div>
 ${L.length?L.map(x=>`<div class="insrow insslip" data-slip-row="${esc(x.d.id)}"><div><strong>${A.dlink(x.d.name)}</strong><div class="note">${x.why.map(esc).join(' · ')}${x.last?' · last worked '+esc(A.nice(x.last)):''}</div></div>
  ${x.d.phone?`<a class="btn ghost sm" href="${esc(checkInHref(x.d))}" data-checkin="${esc(x.d.id)}">Check in</a>`:'<span class="note">No phone</span>'}</div>`).join('')
 :'<p class="insempty">Nobody is slipping. Every regular driver has worked recently.</p>'}
 <p class="note" style="margin:8px 0 0">Flags drivers who stopped after working regularly, cut their days in half, or said No 3+ times lately.</p></div>`}

function render(){const el=document.getElementById('insCard');if(!el)return;css();
 let v;try{v=compute()}catch(e){console.error('insights',e);el.innerHTML='<div class="card"><p class="insempty">Insights could not load right now.</p></div>';return}
 const per=`<div class="insper chips" id="insPer">${PERIODS.map(([k,l])=>`<button type="button" class="chip" data-insp="${k}" aria-pressed="${k===period}">${l}</button>`).join('')}</div>`;
 el.innerHTML=per+secAccounts(v.accounts)+secPace(v.pace)+secFunnel(v.funnel)+secSlip(v.slip)}

document.addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('[data-insp]');if(!b)return;period=b.dataset.insp;try{localStorage.setItem(PKEY,period)}catch(x){}render()});

(window.DA_RENDER=window.DA_RENDER||[]).push(view=>{if(view==='money'&&D())render()});

// Home alerts: pace drops, high failure rate, drivers slipping away
(window.DA_ALERTS=window.DA_ALERTS||[]).push(()=>{const A=D();if(!A||!A.S.loaded)return[];const out=[],esc=A.esc,lk=d=>`<a href="#driver/${encodeURIComponent(d.id)}">Open profile</a>`;
 A.S.drivers.filter(A.working).forEach(d=>{let fl=[];try{fl=paceFlags(d)}catch(e){return}
  fl.forEach(f=>out.push({cat:'Drivers',html:f.type==='pace'?`<strong>${esc(d.name)}</strong>'s pace is down ${f.drop}%: ${f.now} packages a day this week vs ${f.before} before. ${lk(d)}`:`<strong>${esc(d.name)}</strong> failed ${f.rate.toFixed(1)}% of packages in the last 2 weeks (${f.f} of ${f.pk}). ${lk(d)}`}))});
 let sl=[];try{sl=slipping()}catch(e){}
 sl.forEach(x=>out.push({cat:'Drivers',html:`<strong>${esc(x.d.name)}</strong> may be slipping away: ${esc(x.why[0].charAt(0).toLowerCase()+x.why[0].slice(1))}. ${x.d.phone?`<a href="${esc(checkInHref(x.d))}">Text a check-in</a>`:lk(x.d)}`}));
 return out});

// If the app painted before this file loaded, draw now
try{if(D()&&D().S.loaded&&D().view==='money')render()}catch(e){}
window.DA_INSIGHTS={render,compute:()=>{memo.k=null;return compute()},rowCalc};
})();

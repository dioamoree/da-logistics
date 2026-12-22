// Efficiency add-on: business pulse line, today's routine, your inbox (Home); payday checklist (Payroll);
// capacity planner (Packages/Ops); mistake guards (alerts). Uses the window.DA bridge and never breaks the app.
(function(){
'use strict';
const D=()=>window.DA;
const PHONE='520-370-2162';
const css=`.pl2{animation:pl2in .35s ease both}@keyframes pl2in{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}
.pl2 .btn:active,.pl2 button:active{transform:scale(.97)}
.pl2line{display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin:0 0 10px;padding:8px 10px;border:1px solid var(--line);border-radius:14px;background:rgba(255,255,255,.02);cursor:pointer;-webkit-tap-highlight-color:transparent}
.pl2line .pl2it{display:inline-flex;align-items:center;gap:5px;font-size:12.5px;color:var(--ink);padding:3px 8px;border-radius:99px;background:rgba(255,255,255,.03)}
.pl2dot{width:9px;height:9px;border-radius:50%;flex:none;box-shadow:0 0 8px currentColor}.pl2dot.g{background:#8fe3a8;color:#8fe3a8}.pl2dot.y{background:#f3d77a;color:#f3d77a}.pl2dot.r{background:#ff8a80;color:#ff8a80}
.pl2line .pl2more{margin-left:auto;color:var(--soft);font-size:12px}
.pl2det{margin:-4px 0 12px;padding:10px 12px;border:1px solid var(--line);border-radius:14px;font-size:13px;color:var(--soft)}.pl2det b{color:var(--ink)}.pl2det div{padding:3px 0}
.pl2card{margin:0 0 12px}.pl2hd{display:flex;justify-content:space-between;align-items:center;gap:8px}.pl2hd h3{margin:0}
.pl2steps{list-style:none;margin:10px 0 0;padding:0;display:flex;flex-direction:column;gap:6px}
.pl2steps li{display:flex;align-items:center;gap:10px;font-size:14px}.pl2steps li i{flex:none;width:22px;height:22px;border-radius:50%;display:grid;place-items:center;font-style:normal;font-size:12px;font-weight:800;border:1.5px solid var(--line);color:var(--soft)}
.pl2steps li.ok i{background:linear-gradient(160deg,#f3d77a,#b8901f);border-color:transparent;color:#0b0b0b}.pl2steps li.ok span{color:var(--soft);text-decoration:line-through;text-decoration-color:rgba(255,255,255,.25)}
.pl2steps li.next span{color:var(--gold);font-weight:700}.pl2steps small{display:block;color:var(--soft);font-size:12px;text-decoration:none}
.pl2bar{height:6px;border-radius:6px;background:rgba(255,255,255,.07);overflow:hidden;margin-top:10px}.pl2bar i{display:block;height:100%;background:linear-gradient(90deg,#b8901f,#f3d77a);transition:width .6s cubic-bezier(.2,.8,.2,1)}
.pl2ibx{list-style:none;margin:8px 0 0;padding:0}.pl2ibx li{padding:8px 0;border-top:1px solid var(--line);font-size:14px}.pl2ibx li:first-child{border-top:0}.pl2ibx li.hot{border-left:3px solid var(--bad,#ff8a80);padding-left:8px}.pl2ibx .pl2cat{display:block;font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:var(--soft)}
.pl2pay{width:100%;border-collapse:collapse;margin-top:8px}.pl2pay td{padding:8px 4px;border-top:1px solid var(--line);vertical-align:middle;font-size:14px}.pl2pay td.num{text-align:right;white-space:nowrap}.pl2pay .note{font-size:12px}
.pl2pay input[type=checkbox]{width:22px;height:22px;accent-color:#d4af37;margin:0}.pl2pay tr.done{opacity:.55}
.pl2cap{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin:10px 0}.pl2cap div{border:1px solid var(--line);border-radius:12px;padding:8px 10px;min-width:0}.pl2cap span{display:block;font-size:11px;letter-spacing:.06em;text-transform:uppercase;color:var(--soft)}.pl2cap b{display:block;font-size:19px;color:var(--gold)}
.pl2ok{color:#8fe3a8}.pl2bad{color:var(--bad,#ff8a80)}
@media (prefers-reduced-motion:reduce){.pl2{animation:none}.pl2bar i{transition:none}}`;
function addCss(){if(document.getElementById('pl2Style'))return;const s=document.createElement('style');s.id='pl2Style';s.textContent=css;document.head.appendChild(s)}
const E=v=>D().esc(v),M=v=>D().money(v);
const ui={pulseOpen:false,routineOpen:null,inboxAll:false};
function phx(){try{const p=new Intl.DateTimeFormat('en-US',{timeZone:'America/Phoenix',hour:'2-digit',hourCycle:'h23',weekday:'short'}).formatToParts(new Date());return{h:+p.find(x=>x.type==='hour').value}}catch(e){return{h:new Date().getHours()}}}
const me=()=>/bryan/i.test((D().user&&D().user.email)||'')?'bryan':'konnor';
function el(id,cls,html){let x=document.getElementById(id);if(!x){x=document.createElement('div');x.id=id}x.className=cls;if(html!=null)x.innerHTML=html;return x}
function intakeOf(dt){const r=(D().S.intake||[]).find(x=>x.id===dt),o={};if(r&&r.pk)for(const [t,v] of Object.entries(r.pk))if(v)o[t]=v;return o}
const isOwnId=id=>/^own:/.test(id||'');

// ---------- data helpers ----------
function dayTotals(from,to){const S=D().S,m={};(S.deliveries||[]).forEach(x=>{if(x.date>=from&&x.date<=to){const r=m[x.date]=m[x.date]||{pk:0,f:0};r.pk+=+x.packages||0;r.f+=+x.failed||0}});return m}
function avgDaily(days){const t=D().today(),from=D().addDays(t,-(days-1)),m=dayTotals(from,t),v=Object.values(m).map(x=>x.pk).filter(x=>x>0);return v.length?v.reduce((a,b)=>a+b,0)/v.length:0}
function capacity(){const S=D().S,t=D().today(),tm=D().addDays(t,1),plan=(S.schedule||[]).find(x=>x.id==='plan_'+tm);
 const planPk=plan&&Array.isArray(plan.routes)?plan.routes.reduce((a,r)=>a+(+r.pk||0),0):0,avg7=avgDaily(7),exp=Math.round(planPk||avg7);
 const yes=(S.drivers||[]).filter(d=>D().working(d)&&(S.schedule||[]).some(x=>x.date===tm&&x.driverId===d.id&&x.reply==='yes'));
 const pace=d=>{try{const a=D().scoreOf(d).avg;return a>0?Math.round(a):100}catch(e){return 100}};
 const cap=yes.reduce((a,d)=>a+pace(d),0),working=(S.drivers||[]).filter(D().working),avgPace=working.length?Math.round(working.reduce((a,d)=>a+pace(d),0)/working.length):100;
 const short=Math.max(0,exp-cap),need=short>0?Math.ceil(short/Math.max(1,avgPace)):0;
 const prev=(()=>{const m=dayTotals(D().addDays(t,-13),D().addDays(t,-7)),v=Object.values(m).map(x=>x.pk).filter(x=>x>0);return v.length?v.reduce((a,b)=>a+b,0)/v.length:0})();
 const g=prev>0&&avg7>0?(avg7-prev)/prev:0,in2w=avg7>0?Math.round(avg7*Math.pow(1+g,2)):exp,need2w=Math.max(0,Math.ceil(in2w/Math.max(1,avgPace))-working.length);
 const driversNeeded=Math.ceil(exp/Math.max(1,avgPace));
 return{tm,exp,fromPlan:!!planPk,yes,cap,need,avgPace,g,in2w,need2w,working:working.length,driversNeeded}}
function failRate7(){const t=D().today(),m=dayTotals(D().addDays(t,-6),t);let pk=0,f=0;Object.values(m).forEach(x=>{pk+=x.pk;f+=x.f});return{pk,f,rate:pk?f/pk*100:0}}
function overdueInv(){try{const L=(window.invList||D().invList);return typeof L==='function'?L().filter(x=>x.st==='overdue'):[]}catch(e){return[]}}
function profitPace(){const t=D().today(),m=t.slice(0,7);let profit=0;try{profit=+D().periodStats(m+'-01',t).profit||0}catch(e){}
 const goal=+((D().R&&D().R().goal)||10000)||10000,dim=new Date(+m.slice(0,4),+m.slice(5,7),0).getDate(),day=+t.slice(8,10),exp=goal*day/dim;return{profit,goal,exp,pct:exp>0?profit/exp*100:0}}

// ---------- 5) Business pulse (top of Home) ----------
function renderPulse(home){const pp=profitPace(),c=capacity(),fr=failRate7(),od=overdueInv();
 const dP=pp.pct>=100?'g':pp.pct>=80?'y':'r',have=c.working,dD=have>=c.driversNeeded?'g':have>=c.driversNeeded-1?'y':'r',dF=fr.rate<=.5?'g':fr.rate<=1?'y':'r',dI=!od.length?'g':od.length===1?'y':'r';
 const items=[[dP,'Profit pace'],[dD,'Drivers'],[dF,'Failures'],[dI,'Invoices']];
 const line=el('pl2Pulse','pl2 pl2line',`${items.map(([d,l])=>`<span class="pl2it"><i class="pl2dot ${d}" aria-hidden="true"></i>${l}</span>`).join('')}<span class="pl2more">${ui.pulseOpen?'Hide ▴':'Details ▾'}</span>`);
 line.setAttribute('role','button');line.setAttribute('tabindex','0');line.setAttribute('aria-expanded',String(ui.pulseOpen));line.dataset.pl2pulse='1';
 line.setAttribute('aria-label','Business pulse: '+items.map(([d,l])=>l+' '+({g:'good',y:'watch',r:'needs attention'})[d]).join(', '));
 const det=el('pl2PulseDet','pl2det',ui.pulseOpen?`<div><b>Profit pace:</b> ${M(pp.profit)} so far vs ${M(pp.exp)} expected by today (${Math.round(pp.pct)}% of pace to the ${M(pp.goal)} goal).</div>
 <div><b>Drivers:</b> ${have} working · about ${c.driversNeeded} needed for ~${c.exp.toLocaleString()} packages a day.</div>
 <div><b>Failures:</b> ${fr.f} of ${fr.pk.toLocaleString()} packages in the last 7 days (${fr.rate.toFixed(2)}%).</div>
 <div><b>Invoices:</b> ${od.length?od.length+' overdue · '+od.slice(0,3).map(x=>E(x.account)+' '+M(x.total)).join(', '):'none overdue'}. <a href="#money">Money →</a></div>`:'');
 det.hidden=!ui.pulseOpen;
 if(line.parentNode!==home||home.firstElementChild!==line)home.insertBefore(line,home.firstChild);
 if(det.previousElementSibling!==line)line.after(det)}

// ---------- 1) Today's routine ----------
function routine(){const S=D().S,t=D().today(),IN=intakeOf(t),vals=Object.values(IN),rec=vals.length,asg=vals.filter(v=>v.d).length;
 const plan=(S.schedule||[]).find(x=>x.id==='plan_'+t),pa=plan&&plan.assign?Object.entries(plan.assign).filter(([id,a])=>a&&!a.noShow):[],sent=plan&&plan.sentAt||{};
 const drv=[...new Set(vals.map(v=>v.d).filter(d=>d&&!isOwnId(d)))];
 const scanned=new Set((S.scans||[]).filter(s=>s.date===t&&(s.items||[]).length).map(s=>s.driverId));
 const und=(S.undeliv||[]).filter(u=>u.date===t);
 const unacc=drv.reduce((a,id)=>{const d=(S.drivers||[]).find(x=>x.id===id);const n=vals.filter(v=>v.d===id).length,u=und.filter(x=>x.driverId===id).length,del=d?(S.deliveries||[]).filter(x=>x.driver===d.name&&x.date===t).reduce((s,x)=>s+(+x.packages||0),0):0;return a+Math.max(0,n-u-del)},0);
 const late=phx().h>=18;
 const steps=[
  {k:'in',l:'Receive packages',sub:rec?rec+' scanned in':'Scan every package from the warehouse',ok:rec>0,href:'#packages'},
  {k:'as',l:'Assign by scanning',sub:rec?(asg+' of '+rec+' assigned'):'After receiving',ok:rec>0&&asg===rec,href:'#packages'},
  {k:'tx',l:'Text routes',sub:pa.length?(pa.filter(([id])=>sent[id]).length+' of '+pa.length+' texted'):'Plan routes on Ops',ok:pa.length>0&&pa.every(([id])=>sent[id]),href:'#log'},
  {k:'so',l:'Drivers scan out',sub:drv.length?(drv.filter(id=>scanned.has(id)).length+' of '+drv.length+' drivers scanned'):'Once packages are assigned',ok:drv.length>0&&drv.every(id=>scanned.has(id)),href:'#packages'},
  {k:'eod',l:'End-of-day check',sub:late?(unacc?unacc+' packages unaccounted':'Everything accounted for'):'After 6 PM',ok:late&&rec>0&&unacc===0,href:'#packages'}];
 return steps}
function renderRoutine(host){const st=routine(),done=st.filter(s=>s.ok).length,next=st.find(s=>!s.ok),all=done===st.length;
 const open=ui.routineOpen==null?!all:ui.routineOpen;
 return el('pl2Routine','pl2 card pl2card',`<div class="pl2hd"><h3>Today's routine</h3><button type="button" class="btn ghost sm" data-pl2rt>${open?'Hide':'Show'}</button></div>
 <p class="note" style="margin:4px 0 0">${all?'<span class="pl2ok">Routine complete ✓</span> Nice work today.':`${done} of ${st.length} done${next?` · Next: <b style="color:var(--gold)">${E(next.l)}</b>`:''}`}</p>
 <div class="pl2bar"><i style="width:${Math.round(done/st.length*100)}%"></i></div>
 ${open?`<ol class="pl2steps">${st.map((s,i)=>`<li class="${s.ok?'ok':next&&s.k===next.k?'next':''}"><i>${s.ok?'✓':i+1}</i><span>${E(s.l)}<small>${E(s.sub)}</small></span></li>`).join('')}</ol>
 ${next?`<a class="btn sm" href="${next.href}" style="margin-top:10px;display:inline-flex;text-decoration:none">${E(next.l)} →</a>`:''}`:''}`)}

// ---------- 4) Your inbox ----------
const ROLE={konnor:['Payroll','Money','Team','Activity'],bryan:['Operations','Drivers']};
function alertItems(){const L=document.getElementById('alertsList'),out=[];if(!L)return out;let cat='';
 [...L.children].forEach(n=>{if(n.matches('h4.acat'))cat=(n.childNodes[0]&&n.childNodes[0].textContent||'').trim();else if(n.matches('ul.alist'))n.querySelectorAll('li').forEach(li=>{const t=li.querySelector('.atext');if(t)out.push({cat,html:t.innerHTML,hot:li.classList.contains('hot')})})});return out}
function renderInbox(){const who=me(),cats=ROLE[who],al=alertItems().filter(a=>cats.includes(a.cat)).sort((a,b)=>b.hot-a.hot);
 const tasks=Array.isArray(D().S.tasks)?D().S.tasks.filter(x=>!x.done&&x.owner===who):[];
 const items=[...tasks.map(x=>({cat:'Task',html:E(x.title)+(x.due?` <span class="note">due ${E(D().nice(x.due))}</span>`:''),hot:x.due&&x.due<=D().today()})),...al];
 const show=ui.inboxAll?items:items.slice(0,5);
 return el('pl2Inbox','pl2 card pl2card',`<div class="pl2hd"><h3>Your inbox</h3><span class="note">${items.length?items.length+' for '+(who==='bryan'?'Bryan':'Konnor'):''}</span></div>
 <p class="note" style="margin:4px 0 0">${who==='bryan'?'Routes, packages and drivers that need you.':'Approvals, pay and money that need you.'}</p>
 ${items.length?`<ul class="pl2ibx">${show.map(a=>`<li class="${a.hot?'hot':''}"><span class="pl2cat">${E(a.cat)}</span>${a.html}</li>`).join('')}</ul>${items.length>5?`<button type="button" class="btn ghost sm" data-pl2all style="margin-top:8px">${ui.inboxAll?'Show less':'See all '+items.length}</button>`:''}`:'<p class="note pl2ok" style="margin:8px 0 0">Nothing waiting on you. ✓</p>'}`)}

// ---------- 3) Payday checklist (Payroll) ----------
function nextFri(){const t=D().today(),d=D().parse(t);d.setDate(d.getDate()+((5-d.getDay()+7)%7));return`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`}
const paydayOf=x=>x.st==='overdue'?nextFri():D().addDays(x.w,11),canPay=x=>!!x&&(x.st==='due'||x.st==='overdue');
function payday(){const L=(D().ledger||window.ledger);if(typeof L!=='function')return null;const pdy=nextFri(),S=D().S;
 const rows=L().filter(x=>x.st==='paid'?(x.paidOn&&x.paidOn>D().addDays(pdy,-7)&&x.paidOn<=pdy):(paydayOf(x)===pdy&&x.owed>0)),per={};
 rows.forEach(x=>{const p=per[x.n]||(per[x.n]={n:x.n,amt:0,paid:0,later:0,due:[],left:0});if(x.st==='paid')p.paid+=+x.owed||0;else if(x.owed>0){p.left++;if(canPay(x)){p.amt+=x.owed;p.due.push({n:x.n,w:x.w})}else p.later+=x.owed}});
 const list=Object.values(per).map(p=>{const d=(S.drivers||[]).find(y=>y.name===p.n)||{};return{...p,done:p.left===0||(p.amt===0&&p.paid>0),m:d.payMethod||'',to:d.payTo||''}}).filter(p=>p.amt>0||p.later>0||p.paid>0).sort((a,b)=>a.done-b.done||(b.amt>0)-(a.amt>0)||a.n.localeCompare(b.n));
 return{pdy,list}}
function renderPayday(){const P=payday(),c=el('pl2Pay','pl2 card pl2card');
 if(!P){c.innerHTML=`<div class="pl2hd"><h3>Friday payday</h3></div><p class="note">Use the payday checklist below to pay drivers.</p>`;return c}
 const {pdy}=P,list=P.list.filter(x=>x.amt>0||x.paid>0),later=P.list.filter(x=>!(x.amt>0||x.paid>0)),done=list.filter(x=>x.done).length,left=list.filter(x=>!x.done),tot=left.reduce((a,x)=>a+x.amt,0),day=D().parse(pdy).toLocaleDateString('en-US',{weekday:'long',month:'short',day:'numeric'}),own=!!D().owner;
 c.innerHTML=`<div class="pl2hd"><h3>Friday payday</h3><span class="note">${E(day)}</span></div>
 <p class="note" style="margin:4px 0 0"><b style="color:var(--gold)">${done} of ${list.length} paid</b>${left.length?` · ${M(tot)} ready to send`:''}</p>
 <div class="pl2bar"><i style="width:${list.length?Math.round(done/list.length*100):0}%"></i></div>
 ${list.length?`<table class="pl2pay"><tbody>${list.map(x=>`<tr class="${x.done?'done':''}"><td><strong>${E(x.n)}</strong><div class="note">${x.m?E(x.m):'<span class="pl2bad">Pay method not set</span>'}${x.to?' · '+E(x.to):''}${x.later>0?` · +${M(x.later)} after the week ends`:''}</div></td>
  <td class="num"><b>${M(x.done?x.paid:x.amt)}</b><div style="margin-top:4px;display:flex;gap:6px;justify-content:flex-end;align-items:center">${!x.done&&x.amt>0?`<button type="button" class="btn ghost sm" data-pl2copy="${x.amt.toFixed(2)}" style="min-height:32px;padding:0 9px">Copy</button>`:''}
  ${x.done?'<span class="pl2ok">Paid ✓</span>':own&&x.due.length?`<label style="display:flex;align-items:center;gap:4px;margin:0;cursor:pointer"><input type="checkbox" data-pl2paid="${E(x.n)}" aria-label="Mark ${E(x.n)} paid"></label>`:''}</div></td></tr>`).join('')}</tbody></table>`:'<p class="note pl2ok" style="margin:8px 0 0">Nobody to pay this Friday.</p>'}
 ${later.length?`<p class="note" style="margin:8px 0 0">Payable after this week ends: ${later.map(x=>E(x.n.split(' ')[0])+' '+M(x.later)).join(' · ')}</p>`:''}
 <p class="note" style="margin:8px 0 0">Send the money first, then tick the box. ${own?'':'Only Konnor can mark pay as paid.'} ${typeof window.openPayList==='function'?`<button type="button" class="linkbtn" data-pl2full="${pdy}">Full checklist</button>`:''}</p>`;return c}

// ---------- 6) Capacity planner ----------
function renderCapacity(){const c=capacity(),tml=D().parse(c.tm).toLocaleDateString('en-US',{weekday:'long'});
 const msg=c.need>0?`<b class="pl2bad">You need ${c.need} more driver${c.need>1?'s':''} for tomorrow.</b>`:c.yes.length?`<b class="pl2ok">You're covered for tomorrow.</b>`:'<b class="pl2bad">Nobody has said Yes for tomorrow yet.</b>';
 return el('pl2Cap','pl2 card pl2card',`<div class="pl2hd"><h3>Driver capacity</h3><span class="note">${E(tml)}</span></div>
 <div class="pl2cap"><div><span>Expected</span><b>${c.exp.toLocaleString()}</b><small class="note">${c.fromPlan?'route plan':'7-day average'}</small></div><div><span>Crew can do</span><b>${c.cap.toLocaleString()}</b><small class="note">${c.yes.length} said Yes</small></div><div><span>Avg pace</span><b>${c.avgPace}</b><small class="note">pkgs/driver/day</small></div></div>
 <p class="note" style="margin:0">${msg}${c.need>0?' Text your backups from Tomorrow\'s crew on Ops.':''}</p>
 <p class="note" style="margin:6px 0 0">${c.g>0.05?`Volume is up ${Math.round(c.g*100)}% week over week. At this pace you'll do ~${c.in2w.toLocaleString()} a day in 2 weeks${c.need2w>0?` — hire about <b>${c.need2w}</b> more driver${c.need2w>1?'s':''}`:' — your team can handle it'}.`:c.g<-0.05?`Volume is down ${Math.round(-c.g*100)}% week over week.`:'Volume is steady week over week.'}</p>`)}

// ---------- 7) Mistake guards ----------
function guards(){const S=D().S,t=D().today(),from=D().addDays(t,-30),out=[],rows=(S.deliveries||[]).filter(x=>x.date>=from&&x.date<=t);
 const byDrv={};(S.deliveries||[]).forEach(x=>{(byDrv[x.driver]=byDrv[x.driver]||[]).push(+x.packages||0)});
 rows.forEach(x=>{const pk=+x.packages||0,f=+x.failed||0,others=(byDrv[x.driver]||[]).slice(),i=others.indexOf(pk);if(i>=0)others.splice(i,1);
  const avg=others.length>=3?others.reduce((a,b)=>a+b,0)/others.length:0,link=`<a href="#log" data-day="${E(x.date)}">Check ${E(D().nice(x.date))}</a>`;
  if(pk>400||(avg>0&&pk>2.5*avg))out.push({cat:'Operations',hot:true,html:`<strong>${E(x.driver)}</strong> has ${pk} packages on ${E(D().nice(x.date))}${avg?` (usually ~${Math.round(avg)})`:''}. Typo? ${link}`});
  if(f>pk||(pk<=0&&f>0))out.push({cat:'Operations',hot:true,html:`<strong>${E(x.driver)}</strong> on ${E(D().nice(x.date))}: ${f} failed with ${pk} packages. ${link}`});});
 // Same driver, day, account AND package count = almost surely entered twice (split routes have different counts).
 const seen={};rows.forEach(x=>{const k=x.driver+'|'+x.date+'|'+(x.account||'')+'|'+(+x.packages||0)+'|'+(+x.failed||0);seen[k]=(seen[k]||0)+1});
 Object.entries(seen).filter(([k,n])=>n>1).forEach(([k,n])=>{const [dr,dt,ac]=k.split('|');out.push({cat:'Operations',hot:true,html:`<strong>${E(dr)}</strong> has ${n} deliveries logged on ${E(D().nice(dt))}${ac?' for '+E(ac):''} — possible duplicate. <a href="#log" data-day="${E(dt)}">Check</a>`})});
 (S.paidDocs||[]).forEach(p=>{if(!p.paid||!p.calc||p.amount==null)return;const max=(+p.calc.earned||0)+(+p.calc.carried||0);if(+p.amount>max+1)out.push({cat:'Payroll',hot:true,html:`<strong>${E(p.driver)}</strong> was paid ${M(+p.amount)} for the week of ${E(D().nice(p.week))} but earned ${M(max)}. <a href="#payroll" data-week="${E(p.week)}">Check payroll</a>`})});
 return out}

// ---------- render ----------
function render(view){try{const S=D().S;if(!S||!S.loaded)return;addCss();
 if(view==='home'){const home=document.querySelector('section[data-view="home"]');if(!home)return;renderPulse(home);
  const anchor=document.getElementById('ceoTasks')||document.getElementById('attn')||home.querySelector('.exec');
  const r=renderRoutine(),ib=renderInbox();if(anchor){if(anchor.nextElementSibling!==r)anchor.after(r);if(r.nextElementSibling!==ib)r.after(ib)}else{home.appendChild(r);home.appendChild(ib)}}
 if(view==='payroll'){const sec=document.querySelector('section[data-view="payroll"]');if(!sec)return;if(sec.contains(document.activeElement)&&document.activeElement.closest('#pl2Pay'))return;const c=renderPayday();const h=sec.querySelector('h2');if(c.parentNode!==sec){if(h)h.after(c);else sec.prepend(c)}}
 if(view==='packages'||view==='log'){const sec=document.querySelector(`section[data-view="${view}"]`);if(!sec)return;const hasPk=!!document.querySelector('section[data-view="packages"]');if(view==='log'&&hasPk)return;
  const c=renderCapacity(),after=view==='packages'?(document.getElementById('scanCard')||sec.querySelector('h2')):document.getElementById('planCard');if(after&&after.parentNode){if(after.nextElementSibling!==c)after.after(c)}else if(c.parentNode!==sec)sec.appendChild(c)}
}catch(e){console.error('pulse',e)}}
document.addEventListener('click',async e=>{try{const t=e.target;let b;
 if(b=t.closest('[data-pl2pulse]')){ui.pulseOpen=!ui.pulseOpen;D().paint();return}
 if(b=t.closest('[data-pl2rt]')){const st=routine(),all=st.every(s=>s.ok),open=ui.routineOpen==null?!all:ui.routineOpen;ui.routineOpen=!open;D().paint();return}
 if(b=t.closest('[data-pl2all]')){ui.inboxAll=!ui.inboxAll;D().paint();return}
 if(b=t.closest('[data-pl2copy]')){const v=b.dataset.pl2copy;try{await navigator.clipboard.writeText(v);D().toast('Copied $'+v)}catch(x){D().toast('$'+v)}return}
 if(b=t.closest('[data-pl2full]')){try{window.openPayList(b.dataset.pl2full);const s=document.getElementById('stub');if(s&&!s.open)s.showModal()}catch(x){}return}
}catch(err){console.error('pulse',err)}});
document.addEventListener('keydown',e=>{const b=e.target.closest&&e.target.closest('[data-pl2pulse]');if(b&&(e.key==='Enter'||e.key===' ')){e.preventDefault();ui.pulseOpen=!ui.pulseOpen;D().paint()}});
document.addEventListener('change',async e=>{const c=e.target.closest&&e.target.closest('[data-pl2paid]');if(!c)return;try{
 if(!D().owner){c.checked=false;return}const n=c.dataset.pl2paid,P=payday(),x=P&&P.list.find(y=>y.n===n);if(!x||!x.due.length){c.checked=false;return}
 const pay=D().payNow||window.payNow;
 if(typeof pay==='function'){c.disabled=true;const ok=await pay(x.due);if(!ok){c.checked=false;c.disabled=false}else D().paint();return}
 // No bridge: open the app's own payday checklist and press its Mark paid button for this driver (same confirm + lock flow).
 c.checked=false;if(typeof window.openPayList==='function'){window.openPayList(P.pdy);const st=document.getElementById('stub');if(st&&!st.open)st.showModal();
  const btn=[...document.querySelectorAll('[data-plpay]')].find(b=>b.dataset.plpay===n);if(btn)btn.click();else D().toast('Open the payday checklist to pay '+n)}else D().toast('Use the payday checklist below')}catch(err){console.error('pulse',err);c.checked=false;c.disabled=false}});
function alertsFn(){try{const S=D().S;if(!S||!S.loaded)return[];return guards()}catch(e){console.error('pulse',e);return[]}}
(window.DA_RENDER=window.DA_RENDER||[]).push(render);
(window.DA_ALERTS=window.DA_ALERTS||[]).push(alertsFn);
function boot(){try{if(window.DA&&D().S&&D().S.loaded){D().alertsRefresh();render(D().view)}}catch(e){}}
if(document.readyState==='complete')boot();else addEventListener('load',boot);
window.DA_PULSE={capacity,routine,guards,profitPace,payday,alertItems};
})();

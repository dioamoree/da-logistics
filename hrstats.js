// HR insights publisher (CEO app add-on). HR can't read deliveries, money or packages directly, so when Konnor or Bryan
// has the app open this writes one summary doc, hrstats/summary, that the HR dashboard (hrdash.html) reads.
// What goes in: operations stats, hiring funnel, recruiter leads/hires and BUSINESS money totals (revenue, payroll,
// expenses, business profit before the owner split). What never goes in: the partner split, Konnor/Bryan shares or
// payouts, transfers/owner draws, owner goals, hourly rates, receipts, phone numbers, emails, addresses.
// Driver names are shortened to "First L.". Writes at most once every 3 minutes and only when something changed.
// Uses window.DA (S, setDoc, user, today) and the app's own money functions (periodStats, ledger) so totals match.
(function(){
'use strict';
const TEAM=['konnorcleveland@gmail.com','bryandalogistics@gmail.com'];
const MIN_GAP=3*60*1000,POLL=60*1000;
const D=()=>window.DA;
const UREASON={address:'Address wrong or missing',access:'Gate, code or building access',closed:'Business closed',signature:'Needs a signature, nobody home',nosafe:'No safe place to leave it',refused:'Customer refused',damaged:'Damaged package',unsafe:'Dog or unsafe',other:'Other'};
const o_levels=t=>t.length;
const DOW=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
const r2=v=>Math.round((+v||0)*100)/100,r1=v=>Math.round((+v||0)*10)/10,pct=(a,b)=>b?r1(a/b*100):null;
const parse=s=>{const[y,m,d]=String(s).split('-').map(Number);return new Date(y,(m||1)-1,d||1,12)};
const ymd=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
const add=(s,n)=>{const d=parse(s);d.setDate(d.getDate()+n);return ymd(d)};
const monday=s=>{const d=parse(s);d.setDate(d.getDate()-(d.getDay()+6)%7);return ymd(d)};
const gap=(a,b)=>Math.round((parse(b)-parse(a))/864e5);
const ms=x=>!x?0:typeof x==='number'?x:x.toMillis?x.toMillis():x.seconds?x.seconds*1000:(+new Date(x)||0);
const short=n=>{const p=String(n||'').trim().split(/\s+/);return p.length>1?p[0]+' '+p[p.length-1][0].toUpperCase()+'.':p[0]||'Driver'};
const phxToday=()=>{try{return D().today?D().today():new Date().toLocaleDateString('en-CA',{timeZone:'America/Phoenix'})}catch(e){return new Date().toLocaleDateString('en-CA',{timeZone:'America/Phoenix'})}};
const GONE=['Fired','Quit','Inactive','Former','Blacklisted'];
let HIRE=[],X={late:[],swaps:[],msgs:[],recagree:[],w9status:[],recquiz:[]},watching=false,last=0,lastJson='',busy=false;

function ops(S,t){
 const isOwn=d=>/&/.test(d.driver||'')&&!S.drivers.some(x=>x.name===d.driver);
 const dels=(S.deliveries||[]).filter(d=>d&&/^\d{4}-\d\d-\d\d$/.test(d.date||'')&&d.date<=t);
 const drvDels=dels.filter(d=>!isOwn(d));
 const sched=(S.schedule||[]).filter(x=>x&&x.date);
 const byName={};S.drivers.forEach(d=>byName[d.id]=d.name);
 const worked=new Set(drvDels.map(d=>d.driver+'|'+d.date));
 const showOf=(from,to,filt)=>{const yes=sched.filter(x=>x.reply==='yes'&&x.date>=from&&x.date<=to&&x.date<t&&(!filt||filt(x)));const came=yes.filter(x=>worked.has(byName[x.driverId]+'|'+x.date)).length;return{yes:yes.length,came,rate:pct(came,yes.length)}};
 const span=(from,to)=>{const L=dels.filter(d=>d.date>=from&&d.date<=to),DL=L.filter(d=>!isOwn(d)),pk=L.reduce((a,d)=>a+(+d.packages||0),0),nd=L.reduce((a,d)=>a+(+d.failed||0),0);
  const dd=new Set(DL.map(d=>d.driver+'|'+d.date)).size,dpk=DL.reduce((a,d)=>a+(+d.packages||0),0),ot=DL.filter(d=>d.onTime!=null&&d.onTime!=='');
  const sh=showOf(from,to);
  return{pk,nd,ndRate:pct(nd,pk),drivers:new Set(DL.map(d=>d.driver)).size,driverDays:dd,avg:dd?r1(dpk/dd):0,showYes:sh.yes,showCame:sh.came,showRate:sh.rate,onTime:ot.length?pct(ot.filter(d=>d.onTime===true).length,ot.length):null}};
 const wk0=monday(t),weeks=[];for(let i=7;i>=0;i--){const w=add(wk0,-7*i);weeks.push({wk:w,...span(w,add(w,6))})}
 const today={date:t,...span(t,t)};
 // not delivered by weekday (last 8 weeks)
 const dow=DOW.map(d=>({d,pk:0,nd:0}));dels.filter(d=>d.date>=add(wk0,-49)).forEach(d=>{const x=dow[parse(d.date).getDay()];x.pk+=+d.packages||0;x.nd+=+d.failed||0});
 dow.forEach(x=>x.rate=pct(x.nd,x.pk));
 // reasons (last 30 days) from the not-delivered list
 const und=(S.undelivAll&&S.undelivAll.length?S.undelivAll:S.undeliv||[]).filter(x=>x&&(x.date||'')>=add(t,-30));
 const rc={};und.forEach(x=>{const k=UREASON[x.reason]?x.reason:'other';rc[k]=(rc[k]||0)+1});
 const reasons=Object.entries(rc).map(([k,n])=>({k,label:UREASON[k],n})).sort((a,b)=>b.n-a.n).slice(0,8);
 const rdow=DOW.map(d=>({d,n:0}));und.forEach(x=>{if(x.date)rdow[parse(x.date).getDay()].n++});
 // tiers: level number only (no bonus amounts)
 const tiers=((S.settings&&S.settings.tiers)||[]).map(x=>+x.min||0).filter(x=>x>0).sort((a,b)=>a-b);
 const from30=add(t,-29);
 const drivers=S.drivers.filter(d=>d&&d.name&&!GONE.includes(d.status||'')&&d.status!=='Applicant').map(d=>{
  const L=drvDels.filter(x=>x.driver===d.name),L30=L.filter(x=>x.date>=from30),days=[...new Set(L30.map(x=>x.date))].sort();
  const pk=L30.reduce((a,x)=>a+(+x.packages||0),0),nd=L30.reduce((a,x)=>a+(+x.failed||0),0);
  const allDays=[...new Set(L.map(x=>x.date))].sort(),lastW=allDays[allDays.length-1]||'';
  let streak=0;if(lastW&&gap(lastW,t)<=1){streak=1;for(let i=allDays.length-1;i>0&&gap(allDays[i-1],allDays[i])===1;i--)streak++}
  const claims=L30.filter(x=>/charge ?back|claim|misdeliver/i.test(x.note||'')).length;
  const sh=showOf(from30,t,x=>x.driverId===d.id);
  const avgIn=(a,b)=>{const X=L.filter(x=>x.date>=a&&x.date<=b),n=new Set(X.map(x=>x.date)).size;return n?X.reduce((s,x)=>s+(+x.packages||0),0)/n:0};
  const recent=avgIn(add(t,-13),t),before=avgIn(add(t,-27),add(t,-14));
  const wkPk=drvDels.filter(x=>x.driver===d.name&&x.date>=add(wk0,-7)&&x.date<wk0).reduce((a,x)=>a+(+x.packages||0),0);
  let tier=0;tiers.forEach((m,i)=>{if(wkPk>=m)tier=i+1});
  const flags=[];const idle=lastW?gap(lastW,t):null;
  if((idle==null&&d.start&&d.start<=add(t,-7))||(idle!=null&&idle>=7))flags.push('idle7');
  if(before&&recent&&recent<before*.7)flags.push('declining');
  if(sh.yes>=3&&sh.rate!=null&&sh.rate<80)flags.push('noshow');
  if(L30.length&&pk&&nd/pk>.03)flags.push('highnd');
  return{id:d.id,name:short(d.name),status:d.status||'',start:d.start||'',firstDay:allDays[0]||'',totalDays:allDays.length,max:o_levels(tiers),days:days.length,pk,avg:days.length?r1(pk/days.length):0,ndPct:pct(nd,pk),claims,
   showYes:sh.yes,showRate:sh.rate,tier,streak,last:lastW,idle,flags}}).sort((a,b)=>b.pk-a.pk);
 return{weeks,today,dow,reasons,rdow,drivers,levels:tiers.length}}

function funnel(S,t){
 const apps=S.applications||[],H={};HIRE.forEach(h=>H[h.id]=h);
 const order=['applied','called','interview','docs','training','hired'],rank=s=>Math.max(0,order.indexOf(s||'applied'));
 const linked=id=>S.drivers.find(d=>d.appId===id);
 const people=apps.map(a=>{const d=linked(a.id),h=H[a.id]||(d&&H[d.id])||{},rj=h.stage==='rejected'&&!(d&&['Trial','Active'].includes(d.status));let r=rank(rj?h.rejectedFrom:h.stage);if(d&&['Trial','Active'].includes(d.status))r=5;else if(d&&d.status==='Applicant')r=Math.max(r,3);
  return{at:ms(a.at),r,rj,iv:!!(h.interview&&h.interview.at),d}});
 const n=k=>people.filter(p=>p.r>=k||(k===2&&p.iv)).length;
 const hiredDrv=S.drivers.filter(d=>d.start&&d.status!=='Applicant');
 const still=days=>{const base=hiredDrv.filter(d=>d.start<=add(t,-days));return{base:base.length,kept:base.filter(d=>['Trial','Active'].includes(d.status)).length,rate:pct(base.filter(d=>['Trial','Active'].includes(d.status)).length,base.length)}};
 const tth=people.filter(p=>p.d&&p.d.start&&p.at).map(p=>gap(new Date(p.at).toLocaleDateString('en-CA',{timeZone:'America/Phoenix'}),p.d.start)).filter(x=>x>=0);
 const last30=people.filter(p=>p.at>=Date.now()-30*864e5).length;
 return{applicants:apps.length,rejected:people.filter(p=>p.rj).length,last30,contacted:n(1),interviewed:n(2),docs:n(3),hired:Math.max(n(5),0),drivers:hiredDrv.length,
  active14:still(14),active30:still(30),timeToHire:tth.length?r1(tth.reduce((a,b)=>a+b,0)/tth.length):null}}

// Recruiters: everything HR needs to coach them (read-only on the HR side). Commission totals come from the app's recEarn().
function recruiters(S,t){
 const m=t.slice(0,7),now=Date.now(),Q=(S.recquiz&&S.recquiz.length?S.recquiz:X.recquiz)||[];
 const L=(S.roles||[]).filter(r=>r&&r.role==='recruiter').map(r=>{const em=String(r.email||r.id||'').toLowerCase(),leads=(S.leads||[]).filter(l=>String(l.recruiter||'').toLowerCase()===em);
  const by=k=>leads.filter(l=>(l.stage||'new')===k).length;
  const apps=(S.applications||[]).filter(a=>r.code&&a.ref===r.code);
  const hd=S.drivers.filter(d=>String(d.recruitedBy||'').toLowerCase()===em),hired=hd.filter(d=>d.start&&d.status!=='Applicant');
  const kept=n=>{const b=hired.filter(d=>d.start<=add(t,-n));return{base:b.length,kept:b.filter(d=>['Trial','Active'].includes(d.status)).length}};
  const q=Q.find(x=>String(x.id||x.email||'').toLowerCase()===em);
  const exam=!q?{state:'none'}:q.passed?{state:'passed',score:q.score,total:q.total,at:ms(q.at),attempts:q.attempts||1}:{state:'failed',score:q.score,total:q.total,at:ms(q.at),attempts:q.attempts||1};
  const acts=[ms(r.addedAt),...leads.map(l=>ms(l.updatedAt)),...apps.map(a=>ms(a.at))].filter(Boolean);
  const stale=leads.filter(l=>!['notfit','recommended'].includes(l.stage||'new')&&ms(l.updatedAt)&&now-ms(l.updatedAt)>48*36e5).length;
  const fuOver=leads.filter(l=>l.followUp&&!['notfit'].includes(l.stage)&&(+new Date(l.followUp)||0)&&+new Date(l.followUp)<now).length;
  let earned=0,paid=0,owed=0;try{if(typeof window.recEarn==='function'){const x=window.recEarn({...r,id:em});earned=x.earned;paid=x.paid;owed=x.owed}}catch(e){}
  const mLeads=leads.filter(l=>ymdms(ms(l.updatedAt)).slice(0,7)===m||ymdms(ms(l.at||l.createdAt)).slice(0,7)===m).length,mHires=hired.filter(d=>(d.recruitedAt||d.start||'').slice(0,7)===m).length;
  return{email:em,name:r.name||'Recruiter',phone:r.phone||'',active:r.active!==false,start:r.addedAt?ymdms(ms(r.addedAt)):'',code:r.code||'',exam,
   agree:(X.recagree||[]).some(x=>String(x.id).toLowerCase()===em),w9:(X.w9status||[]).some(x=>String(x.id).toLowerCase()===em&&x.submitted),
   leads:{total:leads.length,new:by('new'),contacted:by('contacted'),interview:by('interview'),recommended:by('recommended'),notfit:by('notfit')},
   apps:apps.length,hires:hired.length,kept14:kept(14),kept30:kept(30),conv:pct(hired.length,Math.max(leads.length,apps.length)),
   last:acts.length?Math.max(...acts):0,stale,fuOver,mLeads,mHires,earned:r2(earned),paid:r2(paid),owed:r2(owed)}});
 L.slice().sort((a,b)=>b.mHires-a.mHires||b.mLeads-a.mLeads).forEach((x,i)=>x.rank=(x.mHires||x.mLeads)?i+1:0);
 return L.sort((a,b)=>(b.active-a.active)||b.hires-a.hires||b.leads.total-a.leads.total)}
const ymdms=v=>v?new Date(v).toLocaleDateString('en-CA',{timeZone:'America/Phoenix'}):'';

// Business money only. periodStats is the app's own Money-page math; we copy the business fields and drop the owner split.
function money(S,t){
 const ps=window.periodStats;if(typeof ps!=='function')return null;
 const pick=st=>{const pk=st.pk||0,costs=(st.costs||0);return{rev:r2(st.rev),payroll:r2(st.payroll),chargebacks:r2(st.cb),expenses:r2(st.exp),staff:r2(st.hr),costs:r2(costs),profit:r2(st.profit),pk,
  revPk:pk?r2(st.rev/pk):0,costPk:pk?r2(costs/pk):0,profitPk:pk?r2(st.profit/pk):0,payrollPct:st.rev?pct(st.payroll,st.rev):null,margin:st.rev?pct(st.profit,st.rev):null}};
 const wk0=monday(t),weeks=[];for(let i=7;i>=0;i--){const w=add(wk0,-7*i);try{weeks.push({wk:w,...pick(ps(w,add(w,6)))})}catch(e){return null}}
 const m=t.slice(0,7),pm=(()=>{const d=parse(m+'-01');d.setMonth(d.getMonth()-1);return ymd(d).slice(0,7)})();
 let month,prev;try{month={m,...pick(ps(m+'-01',m+'-31'))};prev={m:pm,...pick(ps(pm+'-01',pm+'-31'))}}catch(e){return null}
 const cat=from=>{const o={};(S.expenses||[]).filter(x=>x&&(x.date||'')>=from&&(x.date||'')<=t).forEach(x=>{const k=String(x.category||'Other').slice(0,40);o[k]=r2((o[k]||0)+(+x.amount||0))});return Object.entries(o).map(([k,v])=>({k,v})).sort((a,b)=>b.v-a.v).slice(0,12)};
 let owed=0,next=0,lines=[];
 try{const L=typeof window.ledger==='function'?window.ledger():[];const own=n=>/&/.test(n||'');
  L.forEach(x=>{if(own(x.n))return;if(x.st!=='paid'&&x.owed>0){owed+=x.owed;if(add(x.w,7)<=t)next+=x.owed}});
  lines=L.filter(x=>!own(x.n)&&x.w>=add(wk0,-49)&&(x.owed||x.live)).map(x=>({name:short(x.n),wk:x.w,amount:r2(x.st==='paid'?x.owed:(x.owed!=null?x.owed:x.live)),paid:x.st==='paid'})).slice(-120)}catch(e){}
 return{weeks,month,prev,expMonth:cat(m+'-01'),exp30:cat(add(t,-29)),owed:r2(owed),nextPayday:r2(next),payroll:lines}}

// Ten extra HR stats (Konnor 13:02). Each part is wrapped so one bad record never stops the rest.
function more(S,t,o){const out={},T=(k,f)=>{try{out[k]=f()}catch(e){console.warn('hrstats '+k,e);out[k]=null}};
 const isOwn=d=>/&/.test(d.driver||'')&&!S.drivers.some(x=>x.name===d.driver);
 const DL=(S.deliveries||[]).filter(d=>d&&d.date&&d.date<=t&&!isOwn(d)),nm={};S.drivers.forEach(d=>nm[d.id]=d);
 const byDrvDay={};DL.forEach(d=>{const k=d.driver+'|'+d.date;byDrvDay[k]=(byDrvDay[k]||0)+(+d.packages||0)});
 const scanDay={};(S.scans||[]).forEach(s=>{if(!s||!s.date||!Array.isArray(s.items))return;const ts=s.items.map(x=>ms(x&&x.at)).filter(Boolean).sort((a,b)=>a-b);if(ts.length)scanDay[(s.driverId||'')+'|'+s.date]={first:ts[0],last:ts[ts.length-1],n:ts.length}});
 const hmOf=v=>{const x=new Date(v).toLocaleTimeString('en-GB',{timeZone:'America/Phoenix',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).split(':');return +x[0]*60+ +x[1]};
 const med=a=>{if(!a.length)return null;const b=a.slice().sort((x,y)=>x-y),i=b.length>>1;return b.length%2?b[i]:(b[i-1]+b[i])/2};
 const avg=a=>a.length?a.reduce((x,y)=>x+y,0)/a.length:null;
 // 1 training weak spots
 T('training',()=>{const OB=window.DA_ONBOARD||{lessons:[]},TR=S.training||[];return OB.lessons.filter(l=>Array.isArray(l.quiz)&&l.quiz.length).map(l=>{let taken=0,failed=0;const qs=l.quiz.map(q=>({q:String(q.q||q.question||'').slice(0,90),wrong:0,n:0}));
  TR.forEach(r=>{const a=r.attempts&&r.attempts[l.id],rs=+(r.resets&&r.resets[l.id])||0;if(!a&&!rs)return;taken++;const ok=a&&Array.isArray(a.picks)&&l.quiz.every((q,i)=>a.picks[i]===q.a);if(!ok||rs)failed++;
   if(a&&Array.isArray(a.picks))l.quiz.forEach((q,i)=>{qs[i].n++;if(a.picks[i]!==q.a)qs[i].wrong++});if(rs)qs.forEach(x=>{x.n+=0})});
  return{id:l.id,title:String(l.title||l.id).slice(0,60),taken,failed,failRate:pct(failed,taken),hard:qs.map(x=>({...x,rate:pct(x.wrong,x.n)})).filter(x=>x.n&&x.wrong).sort((a,b)=>b.rate-a.rate).slice(0,3)}}).sort((a,b)=>(b.failRate||0)-(a.failRate||0))});
 // 2 time to productive
 T('productive',()=>{const days={};Object.entries(byDrvDay).forEach(([k,v])=>{const[n,d]=k.split('|');(days[n]=days[n]||[]).push({d,v})});
  const all=Object.values(byDrvDay),fleet=all.length?avg(all):0;
  const L=S.drivers.filter(d=>d.start&&d.status!=='Applicant').map(d=>{const x=(days[d.name]||[]).sort((a,b)=>a.d.localeCompare(b.d));if(!x.length)return{name:short(d.name),start:d.start,first:null,toAvg:null};
   const f=x[0].d,hit=x.find(y=>y.v>=fleet*.9);return{name:short(d.name),start:d.start,first:Math.max(0,gap(d.start,f)),toAvg:hit?Math.max(0,gap(d.start,hit.d)):null}});
  const F=L.map(x=>x.first).filter(x=>x!=null),A=L.map(x=>x.toAvg).filter(x=>x!=null);return{fleetAvg:r1(fleet),avgFirst:F.length?r1(avg(F)):null,avgToAvg:A.length?r1(avg(A)):null,drivers:L.slice(0,40)}});
 // 3 punctuality: chosen pickup vs first scan; late reasons by weekday
 T('punctual',()=>{const rows=[];(S.schedule||[]).filter(x=>x.reply==='yes'&&/^\d\d:\d\d$/.test(x.pickup||'')&&x.date>=add(t,-30)&&x.date<=t).forEach(x=>{const sd=scanDay[x.driverId+'|'+x.date];if(!sd)return;const[h,mi]=x.pickup.split(':').map(Number);rows.push({id:x.driverId,date:x.date,late:hmOf(sd.first)-(h*60+mi)})});
  const per={};rows.forEach(r=>{(per[r.id]=per[r.id]||[]).push(r.late)});
  const lr=DOW.map(d=>({d,n:0})),rs={};(X.late||[]).filter(x=>x&&x.date>=add(t,-56)).forEach(x=>{lr[parse(x.date).getDay()].n++;rs[x.reason||'other']=(rs[x.reason||'other']||0)+1});
  return{days:rows.length,onTime:pct(rows.filter(r=>r.late<=10).length,rows.length),avgLate:rows.length?r1(avg(rows.map(r=>Math.max(0,r.late)))):null,
   drivers:Object.entries(per).map(([id,a])=>({name:short(nm[id]&&nm[id].name),days:a.length,avgLate:r1(avg(a.map(x=>Math.max(0,x)))),onTime:pct(a.filter(x=>x<=10).length,a.length)})).sort((a,b)=>b.avgLate-a.avgLate).slice(0,20),
   lateByDow:lr,lateReasons:Object.entries(rs).map(([k,n])=>({k,n})).sort((a,b)=>b.n-a.n)}});
 // 4 load speed
 T('loadSpeed',()=>{const per={};Object.entries(scanDay).forEach(([k,v])=>{const[id,d]=k.split('|');if(d<add(t,-30)||v.n<10)return;(per[id]=per[id]||[]).push((v.last-v.first)/6e4)});
  const L=Object.entries(per).map(([id,a])=>({name:short(nm[id]&&nm[id].name),days:a.length,mins:r1(avg(a))})).sort((a,b)=>b.mins-a.mins);return{avg:L.length?r1(avg(L.map(x=>x.mins))):null,drivers:L.slice(0,20)}});
 // 5 no-shows by weekday + driver; swaps
 T('noShows',()=>{const W=DOW.map(d=>({d,yes:0,miss:0})),per={};(S.schedule||[]).filter(x=>x.reply==='yes'&&x.date>=add(t,-56)&&x.date<t).forEach(x=>{const d=nm[x.driverId];if(!d)return;const came=byDrvDay[d.name+'|'+x.date]!=null||!!scanDay[x.driverId+'|'+x.date];const w=W[parse(x.date).getDay()];w.yes++;if(!came){w.miss++;per[x.driverId]=(per[x.driverId]||0)+1}});
  W.forEach(w=>w.rate=pct(w.miss,w.yes));const sw=(X.swaps||[]).filter(x=>x&&(x.date||'')>=add(t,-56));
  return{byDow:W,drivers:Object.entries(per).map(([id,n])=>({name:short(nm[id]&&nm[id].name),n})).sort((a,b)=>b.n-a.n).slice(0,10),swaps:sw.length,covered:sw.filter(x=>x.status==='claimed').length,coverRate:pct(sw.filter(x=>x.status==='claimed').length,sw.length)}});
 // 6 workload balance (last 14 days)
 T('balance',()=>{const per={};Object.entries(byDrvDay).forEach(([k,v])=>{const d=k.split('|')[1];if(d>=add(t,-13))(per[d]=per[d]||[]).push(v)});
  const days=Object.entries(per).filter(([,a])=>a.length>=2).sort().map(([d,a])=>{const n=a.length,mean=avg(a);let g=0;a.forEach(x=>a.forEach(y=>g+=Math.abs(x-y)));g=mean?g/(2*n*n*mean):0;return{date:d,drivers:n,min:Math.min(...a),max:Math.max(...a),score:Math.round((1-g)*100)}});
  return{days,score:days.length?Math.round(avg(days.map(x=>x.score))):null}});
 // 7 response times
 T('response',()=>{const gaps=[];(X.msgs||[]).forEach(m=>{const it=Array.isArray(m.items)?m.items:[];it.forEach((x,i)=>{if(x.from!=='driver')return;const r=it.slice(i+1).find(y=>y.from!=='driver');if(r&&ms(r.at)>ms(x.at)&&ms(x.at)>=Date.now()-30*864e5)gaps.push((ms(r.at)-ms(x.at))/6e4)})});
  const H={};HIRE.forEach(h=>H[h.id]=h);const ap=[];(S.applications||[]).forEach(a=>{const h=H[a.id],l=(S.leads||[]).find(x=>x.appId===a.id||x.id===a.id);const c=Math.min(...[h&&ms(h.calledAt),l&&l.stage&&l.stage!=='new'&&ms(l.updatedAt)].filter(Boolean).concat([Infinity]));if(isFinite(c)&&ms(a.at)&&c>ms(a.at))ap.push((c-ms(a.at))/36e5)});
  return{msgMedianMin:gaps.length?Math.round(med(gaps)):null,msgN:gaps.length,appMedianH:ap.length?r1(med(ap)):null,appN:ap.length}});
 // 8 hire quality by source
 T('quality',()=>{const src=d=>{if(d.recruitedBy){const r=(S.roles||[]).find(x=>String(x.email||x.id).toLowerCase()===String(d.recruitedBy).toLowerCase());return r?short(r.name):'Recruiter'}if(d.referredBy)return'Driver referral';return d.appId?'Apply page':'Direct'};
  const G={};S.drivers.filter(d=>d.start&&d.status!=='Applicant').forEach(d=>{const k=src(d),x=G[k]=G[k]||{src:k,n:0,ten:[],pk:0,dd:0,nd:0};x.n++;x.ten.push(Math.max(0,gap(d.start,d.endDate&&GONE.includes(d.status)?d.endDate:t)));
   DL.filter(y=>y.driver===d.name).forEach(y=>{x.pk+=+y.packages||0;x.nd+=+y.failed||0});x.dd+=new Set(DL.filter(y=>y.driver===d.name).map(y=>y.date)).size});
  return Object.values(G).map(x=>({src:x.src,hires:x.n,tenure:Math.round(avg(x.ten)),avg:x.dd?r1(x.pk/x.dd):0,nd:pct(x.nd,x.pk)})).sort((a,b)=>b.hires-a.hires)});
 // 9 cost per hire + monthly turnover
 T('cost',()=>{let comm=0;(S.roles||[]).filter(r=>r.role==='recruiter').forEach(r=>{try{if(typeof window.recEarn==='function')comm+=window.recEarn({...r,id:String(r.email||r.id).toLowerCase()}).earned||0}catch(e){}});
  const h30=S.drivers.filter(d=>d.recruitedBy&&d.start&&d.start<=add(t,-30)&&['Trial','Active'].includes(d.status)).length;
  const months=[];for(let i=5;i>=0;i--){const d=parse(t.slice(0,7)+'-01');d.setMonth(d.getMonth()-i);const m=ymd(d).slice(0,7),end=m+'-31',st=m+'-01';
   const head=S.drivers.filter(x=>x.start&&x.start<=end&&x.status!=='Applicant'&&(!x.endDate||x.endDate>=st)).length,left=S.drivers.filter(x=>(x.endDate||'').slice(0,7)===m).length;months.push({m,head,left,rate:pct(left,head)})}
  return{commission:r2(comm),hires30:h30,perHire:h30?r2(comm/h30):null,turnover:months}});
 return out}

function compute(){const d=D();if(!d||!d.S)return null;const S=d.S,t=phxToday();
 const o=ops(S,t);return{v:1,date:t,ops:{weeks:o.weeks,today:o.today,dow:o.dow,reasons:o.reasons,rdow:o.rdow,levels:o.levels},drivers:o.drivers,funnel:funnel(S,t),recruiters:recruiters(S,t),money:money(S,t),more:more(S,t,o)}}

const isTeam=()=>{try{const u=D()&&D().user;return !!(u&&TEAM.includes(String(u.email||'').toLowerCase()))}catch(e){return false}};
async function publish(force){const d=D();if(busy||!d||!d.S||!d.S.loaded||!isTeam()||typeof d.setDoc!=='function')return false;
 const now=Date.now();if(!force&&now-last<MIN_GAP)return false;
 let sum;try{sum=compute()}catch(e){console.error('hrstats',e);return false}if(!sum)return false;
 const js=JSON.stringify(sum);if(!force&&js===lastJson)return false;
 busy=true;try{await d.setDoc('hrstats/summary',{...sum,at:now,by:String(d.user.email||'').toLowerCase()});last=now;lastJson=js;return true}catch(e){console.warn('hrstats write',e);return false}finally{busy=false}}
function boot(){const d=D();if(!d){setTimeout(boot,500);return}
 if(!watching&&typeof d.watch==='function'&&isTeam()){watching=true;try{d.watch('hiring',L=>{HIRE=L||[]})}catch(e){}
  Object.keys(X).forEach(c=>{try{d.watch(c,L=>{X[c]=L||[]})}catch(e){}})}
 publish();setTimeout(boot,POLL)}
window.DA_HRSTATS={compute,publish:()=>publish(true)};
if(document.readyState==='loading')addEventListener('DOMContentLoaded',()=>setTimeout(boot,4000));else setTimeout(boot,4000);
})();

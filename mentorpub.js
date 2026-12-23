// Mentor link publisher (CEO app add-on). Sensen (mentor) opens mentor.html?k=<token> with NO sign-in, so the team app
// publishes a read-only snapshot of package + ops data to docs keyed by that token:
//   mentor/<token>            {v, kind:'main', date, updatedAt, json}   today + last 14 days, drivers, accounts, trends, alerts
//   mentor/<token>_d<date>    {v, kind:'day',  date, updatedAt, json}   every package row for today and yesterday (search)
//   mentorcfg/main            {token, on, days:[dates with a day doc], at, by}   team only
// Package statuses come from pkgs.js (DAPKG.day / statusOf / timeline / batches / morning) so every number matches the
// Packages page exactly. What NEVER goes in: money of any kind, phone numbers, emails, addresses, notes typed by drivers or
// customers, W-9/SSN, applicants. Driver names are "First L.".
// Throttle: checks every 30 s; writes only when something changed and at most every 2 minutes, plus a refresh every
// 15 minutes so "Updated x min ago" stays fresh. Only Konnor/Bryan's signed-in app publishes.
// Later (business money): add a section builder to SECTIONS below (e.g. money:()=>({...})) — the page renders unknown
// sections as nothing, so adding one is a two-file change (here + mentor.html) plus a rules review.
(function(){
'use strict';
const TEAM=['konnorcleveland@gmail.com','bryandalogistics@gmail.com'];
const MIN_GAP=2*60*1000,POLL=30*1000,REFRESH=15*60*1000,MAXJ=900000,BACK=14;
const OWN={'own:konnor':'Konnor C.','own:bryan':'Bryan C.'};
const REASON={address:'Address wrong',access:'Gate / access',closed:'Business closed',signature:'Needs signature',nosafe:'No safe place',refused:'Refused',damaged:'Damaged',unsafe:'Dog / unsafe',other:'Other'};
const D=()=>window.DA,P=()=>window.DAPKG;
const ms=x=>!x?0:typeof x==='number'?x:x.toMillis?x.toMillis():x.seconds?x.seconds*1000:(+new Date(x)||0);
const short=n=>{const p=String(n||'').trim().split(/\s+/).filter(Boolean);return p.length>1?p[0]+' '+p[p.length-1][0].toUpperCase()+'.':p[0]||'Driver'};
const pct=(a,b)=>b?Math.round(a/b*1000)/10:null;
const hm=v=>v?new Date(v).toLocaleTimeString('en-GB',{timeZone:'America/Phoenix',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}):'';
const nowHM=()=>hm(Date.now());
const GONE=['Fired','Quit','Inactive','Former','Blacklisted','Rejected'];
let XR=new Set(),waiting=false,CFG=null,X={late:[],live:[],disputes:[],clientissues:[],incidents:[],clients:[],claims:[]},watching=false,last=0,lastSig='',lastDays={},busy=false,msg='',cfgReady=false;

const isTeam=()=>{try{const u=D()&&D().user;return !!(u&&TEAM.includes(String(u.email||'').toLowerCase()))}catch(e){return false}};
const ready=()=>{const p=P();return !!(p&&typeof p.day==='function'&&typeof p.statusOf==='function'&&typeof p.timeline==='function')};
function names(){const o={...OWN};(D().S.drivers||[]).forEach(d=>{if(d&&d.id)o[d.id]=short(d.name)});return o}
const isNP=p=>!!(p&&p.in&&p.in.np);
const runs=a=>{const n=[...new Set(a)].sort((x,y)=>x-y),o=[];for(let i=0;i<n.length;i++){let j=i;while(j+1<n.length&&n[j+1]===n[j]+1)j++;o.push(i===j?''+n[i]:n[i]+'–'+n[j]);i=j}return o.join(', ')};
const UND=['und','returned','not_received','stolen','missing'];
// Same grouping as the Packages pie (pkgs.js pieData): delivered / out / not delivered / in warehouse.
const bucket=k=>UND.includes(k)?'und':(k==='delivered'||k==='found')?'del':(k==='out'||k==='wrong')?'out':'wh';
// Clean a line of package history: short names, no emails, no quoted notes (driver/customer notes can hold addresses).
function clean(x,N){let s=String(x||'');s=s.replace(/\s*·\s*“[^”]*”/g,'').replace(/[^\s@]+@[^\s@]+/g,'team');
 Object.entries(N).forEach(([id,n])=>{const full=id.startsWith('own:')?(id==='own:konnor'?'Konnor Cleveland':'Bryan Corredor'):((D().S.drivers.find(d=>d.id===id)||{}).name||'');if(full&&full.includes(' '))s=s.split(full).join(n)});return s.slice(0,160)}

function daySum(dt,N){const p=P(),all=Object.values(p.day(dt)),L=all.filter(x=>!isNP(x)),S=D().S;
 const o={date:dt,total:L.length,np:all.length-L.length,del:0,out:0,und:0,wh:0,wait:0,un:0,k:{},rs:{},drv:{}};
 L.forEach(x=>{const s=p.statusOf(x),b=bucket(s.k),id=x.d||x.by[0]||(x.und&&x.und.driverId)||'';o[b]++;o.k[s.k]=(o.k[s.k]||0)+1;
  if(s.k==='wait')o.wait++;if(s.k==='und'&&x.und)o.rs[x.und.reason||'other']=(o.rs[x.und.reason||'other']||0)+1;
  if(id){const r=o.drv[id]=o.drv[id]||{a:0,g:0,l:0,del:0,out:0,und:0,ret:0,wait:0,nums:[]};r[b==='wh'?'wait':b]++;if(s.k==='returned')r.ret++}
  if(x.d){const r=o.drv[x.d]=o.drv[x.d]||{a:0,g:0,l:0,del:0,out:0,und:0,ret:0,wait:0,nums:[]};r.a++;if(x.in&&x.in.g)r.g++;if(x.by.includes(x.d))r.l++;if(x.num)r.nums.push(+x.num)}});
 const tracked=L.length>0,logged=tracked?S.deliveries.filter(x=>x.date===dt).reduce((a,x)=>a+(+x.packages||0),0):0;o.logged=logged;o.un=Math.max(0,logged-(o.del+o.out+o.und));
 try{const m=p.morning(dt);o.flow={rec:m.rec,asg:m.asg,loaded:m.loaded,drv:m.drv,out:m.out,notLoaded:m.notLoaded.length,unassigned:m.un.length,first:m.first||''}}catch(e){o.flow=null}
 try{o.gaps=(p.batches?p.batches(dt):[]).filter(b=>b.gaps.length||b.L.length).map(b=>({d:N[b.d]||'Driver',range:b.L.map(x=>x.a+'–'+x.b).join(', '),n:b.gaps.length,g:b.gaps.slice(0,40),noNum:b.noNum}))}catch(e){o.gaps=[]}
 o.drivers=Object.entries(o.drv).map(([id,r])=>({id,d:N[id]||'Driver',a:r.a,g:r.g,l:r.l,del:r.del,out:r.out,und:r.und,ret:r.ret,wait:r.wait,n:r.nums.length,runs:runs(r.nums)})).sort((a,b)=>b.a-a.a||b.del-a.del);
 delete o.drv;o.grabbed=o.drivers.reduce((a,r)=>a+r.g,0);o.loaded=o.drivers.reduce((a,r)=>a+r.l,0);o.assigned=o.drivers.reduce((a,r)=>a+r.a,0);return o}
function agg(list,from,to){const S=D().S,L=list.filter(x=>x.date>=from&&x.date<=to),o={from,to,total:0,del:0,out:0,und:0,wh:0,np:0};
 L.forEach(x=>{['total','del','out','und','wh','np'].forEach(k=>o[k]+=x[k])});const tracked=new Set(L.filter(x=>x.total||x.np).map(x=>x.date));
 const logged=S.deliveries.filter(x=>tracked.has(x.date)).reduce((a,x)=>a+(+x.packages||0),0);o.un=Math.max(0,logged-(o.del+o.out+o.und));return o}

function rowsOf(dt,N){const p=P(),R=[];Object.values(p.day(dt)).forEach(x=>{if(!x.t)return;const s=isNP(x)?{k:'np',cls:'np',line:'Not picked up by us'}:p.statusOf(x),id=x.d||x.by[0]||(x.und&&x.und.driverId)||'';
  let tl=[];try{tl=p.timeline(x.t).filter(e=>e.dt>=addD(dt,-3)&&e.dt<=dt).map(e=>[ms(e.at)||0,e.dt,clean(e.x,N),e.bad?1:0]).slice(-14)}catch(e){}
  (D().S.undelivAll||[]).filter(u=>u.tracking===x.t&&u.status==='mistake'&&u.date===dt).forEach(u=>tl.push([ms(u.statusAt||u.at)||0,u.date,'Not-delivered mark was a mistake — put back on '+(N[u.backTo||u.driverId]||'the driver')+"'s list",0]));
  R.push({t:x.t,n:x.num||'',s:clean(s.line,N),k:s.k,c:s.cls,d:id?N[id]||'Driver':'',g:x.in&&x.in.g?1:0,tl})});
 return R.sort((a,b)=>(a.n&&b.n?(+a.n)-(+b.n):a.n?-1:b.n?1:a.t.localeCompare(b.t)))}
const addD=(s,n)=>D().addDays(s,n);

function drivers(t,N,d0){const S=D().S,from=addD(t,-13),tiers=(()=>{try{const x=(S.pub||[]).find(p=>p.id==='tiers');return x?JSON.parse(x.json).t||{}:{}}catch(e){return{}}})();
 const today=Object.fromEntries((d0.drivers||[]).map(r=>[r.id,r]));const ids=new Set(Object.keys(today));
 S.drivers.forEach(d=>{if(d&&d.id&&!/^a_/.test(d.id)&&d.status!=='Applicant'&&!GONE.includes(d.status||''))ids.add(d.id)});
 return [...ids].filter(id=>!/^a_/.test(id)).map(id=>{const d=S.drivers.find(x=>x.id===id)||{},nm=d.name||'',L=nm?S.deliveries.filter(x=>x.driver===nm&&x.date>=from&&x.date<=t):[];
  const days=[...new Set(L.map(x=>x.date))],pk=L.reduce((a,x)=>a+(+x.packages||0),0),nd=L.reduce((a,x)=>a+(+x.failed||0),0);
  const sch=(S.schedule||[]).find(x=>x.driverId===id&&x.date===t),live=X.live.find(l=>l.driverId===id&&l.date===t),late=X.late.find(l=>l.driverId===id&&l.date===t);
  const sc=(S.scans||[]).filter(s=>s.driverId===id&&s.date===t).flatMap(s=>(s.items||[]).map(i=>ms(i.at))).filter(Boolean).sort((a,b)=>a-b);
  const r=today[id]||null,first=sc[0]||0,lastS=sc[sc.length-1]||0;
  const done=r&&live&&Number.isInteger(live.left)&&live.left>=0?Math.max(0,r.a-live.left):null;
  const series=[];for(let i=6;i>=0;i--){const dt=addD(t,-i);series.push(L.filter(x=>x.date===dt).reduce((a,x)=>a+(+x.packages||0),0))}
  return{id,name:N[id]||short(nm),status:id.startsWith('own:')?'Owner':(d.status||''),tier:(tiers[id]&&tiers[id].tier)||'',yes:!!(sch&&sch.reply==='yes'),pickup:(sch&&sch.reply==='yes'&&sch.pickup)||'',
   today:r?{a:r.a,g:r.g,l:r.l,del:r.del,out:r.out,und:r.und,ret:r.ret,wait:r.wait,runs:r.runs}:null,live:live?{status:live.status,left:live.left}:null,late:late?{mins:late.mins,reason:late.reason}:null,
   first:hm(first),last:hm(lastS),firstAt:first||0,done,scans:sc.length,d14:{days:days.length,pk,avg:days.length?Math.round(pk/days.length):0,nd,ndPct:pct(nd,pk)},series}})
  .filter(x=>x.today||x.d14.days||x.yes||!x.id.startsWith('own:')).sort((a,b)=>((b.today?b.today.a:0)-(a.today?a.today.a:0))||b.d14.pk-a.d14.pk||a.name.localeCompare(b.name))}

function accounts(t){const S=D().S,wk=addD(t,-((new Date(t+'T12:00:00Z').getUTCDay()+6)%7)),mo=t.slice(0,8)+'01',from90=addD(t,-89);
 const names=new Set();S.deliveries.forEach(x=>{const a=String(x.account||'').trim();if(a&&x.date>=from90)names.add(a)});X.clients.forEach(c=>{if(c.on!==false&&c.account)names.add(String(c.account).trim())});
 const drvName=id=>id&&id.startsWith('own:')?D().OWNERS:((S.drivers.find(x=>x.id===id)||{}).name||'');
 const accOf=u=>{const n=drvName(u.driverId);if(!n)return'';const a=[...new Set(S.deliveries.filter(x=>x.driver===n&&x.date===u.date).map(x=>String(x.account||'').trim()).filter(Boolean))];return a.length===1?a[0]:''};
 const openU=(S.undeliv||[]).filter(u=>(u.status||'open')==='open');
 const people=new Set([...(S.drivers||[]).map(d=>String(d.name||'').trim()),...(S.team||[]).map(d=>String(d.name||'').trim())].filter(x=>x.includes(' ')));
 return [...names].map(a=>{const R=S.deliveries.filter(x=>String(x.account||'').trim()===a),sp=(f,to)=>{const L=R.filter(x=>x.date>=f&&x.date<=to),pk=L.reduce((s,x)=>s+(+x.packages||0),0),nd=L.reduce((s,x)=>s+(+x.failed||0),0);return{pk,nd,rate:pk?Math.round((pk-nd)/pk*1000)/10:null,days:new Set(L.map(x=>x.date)).size}};
  const ds=X.disputes.filter(x=>String(x.account||'').trim()===a),ci=X.clientissues.filter(x=>String(x.account||'').trim()===a);
  const series=[];for(let i=13;i>=0;i--){const dt=addD(t,-i);series.push(R.filter(x=>x.date===dt).reduce((s,x)=>s+(+x.packages||0),0))}
  return{name:(people.has(a)?short(a):a).slice(0,60),today:sp(t,t),week:sp(wk,t),month:sp(mo,t),d90:sp(from90,t),openUnd:openU.filter(u=>accOf(u)===a).length,
   disputes:{open:ds.filter(x=>(x.status||'open')!=='resolved').length,total:ds.length},issues:{open:ci.filter(x=>(x.status||'open')==='open').length,total:ci.length},series}})
  .sort((x,y)=>y.month.pk-x.month.pk||y.d90.pk-x.d90.pk)}

function trends(t,dayList){const S=D().S,DL=S.deliveries.filter(x=>x&&x.date&&x.date<=t),sum=(L,k)=>L.reduce((a,x)=>a+(+x[k]||0),0);
 const daily=[];for(let i=29;i>=0;i--){const dt=addD(t,-i),L=DL.filter(x=>x.date===dt);daily.push({date:dt,pk:sum(L,'packages'),nd:sum(L,'failed'),drivers:new Set(L.map(x=>x.driver)).size})}
 const mon=s=>addD(s,-((new Date(s+'T12:00:00Z').getUTCDay()+6)%7)),w0=mon(t),weeks=[];
 for(let i=7;i>=0;i--){const a=addD(w0,-7*i),b=addD(a,6),L=DL.filter(x=>x.date>=a&&x.date<=b),pk=sum(L,'packages'),nd=sum(L,'failed');weeks.push({wk:a,pk,nd,rate:pk?Math.round((pk-nd)/pk*1000)/10:null,days:new Set(L.map(x=>x.date)).size})}
 const months=[];for(let i=5;i>=0;i--){const d=new Date(t.slice(0,7)+'-15T12:00:00Z');d.setUTCMonth(d.getUTCMonth()-i);const m=d.toISOString().slice(0,7),L=DL.filter(x=>x.date.slice(0,7)===m),pk=sum(L,'packages'),nd=sum(L,'failed');months.push({m,pk,nd,rate:pk?Math.round((pk-nd)/pk*1000)/10:null})}
 const pkgDays=dayList.slice().reverse().map(x=>({date:x.date,total:x.total,del:x.del,und:x.und,out:x.out,wh:x.wh,np:x.np}));
 const rs={};(S.undeliv||[]).filter(u=>(u.date||'')>=addD(t,-29)).forEach(u=>{const k=REASON[u.reason]?u.reason:'other';rs[k]=(rs[k]||0)+1});
 return{daily,weeks,months,pkgDays,reasons30:Object.entries(rs).map(([k,n])=>({k,label:REASON[k],n})).sort((a,b)=>b.n-a.n)}}

function alerts(t,d0,y,N,drv){const A=[],add=(lvl,cat,text)=>A.push({lvl,cat,text:String(text).slice(0,240)}),S=D().S,f=d0.flow;
 if(f&&f.rec){const n=f.notLoaded+f.unassigned,late=nowHM()>='10:00'||(f.first&&nowHM()>=f.first);if(n)add(late?'hot':'info','Packages',`${n} package${n>1?'s':''} came in today but ${n>1?"haven't":"hasn't"} gone out with a driver${late?' yet':''} (${f.unassigned} not given to a driver, ${f.notLoaded} not scanned by their driver).`)}
 (d0.gaps||[]).filter(g=>g.n).forEach(g=>add('warn','Missing numbers',`${g.d}'s batch is missing ${g.n} number${g.n>1?'s':''}: ${g.g.slice(0,8).map(n=>'#'+n).join(', ')}${g.n>8?'…':''}`));
 if(d0.k.wrong)add('warn','Packages',`${d0.k.wrong} package${d0.k.wrong>1?'s were':' was'} scanned by a different driver than the one assigned.`);
 const und=(S.undeliv||[]).filter(u=>(u.status||'open')==='open'&&u.date>=addD(t,-6));if(und.length)add(und.some(u=>u.date===t)?'warn':'info','Not delivered',`${und.length} not-delivered package${und.length>1?'s':''} still open this week (${und.filter(u=>u.date===t).length} today).`);
 X.late.filter(l=>l.date===t).forEach(l=>add('warn','Running late',`${N[l.driverId]||'A driver'} is running about ${+l.mins||0} min late (${({traffic:'traffic',car:'car trouble',warehouse:'warehouse line',personal:'personal',other:'other'})[l.reason]||'other'}).`));
 drv.filter(d=>d.yes&&d.pickup&&!d.scans&&nowHM()>=addMin(d.pickup,45)).forEach(d=>add('hot','Drivers',`${d.name} said yes for today (pickup ${hm12(d.pickup)}) but hasn't scanned any packages yet.`));
 const oldC=X.claims.filter(c=>['not_received','stolen','missing'].includes(c.status)&&Date.now()-(c.opened||ms(c.at)||0)>=2*864e5);if(oldC.length)add('warn','Cases',`${oldC.length} package case${oldC.length>1?'s':''} (not received / stolen) open 2+ days.`);
 const od=X.disputes.filter(x=>(x.status||'open')!=='resolved');if(od.length)add('info','Disputes',`${od.length} client dispute${od.length>1?'s':''} open.`);
 const ci=X.clientissues.filter(x=>(x.status||'open')==='open');if(ci.length)add('info','Client problems',`${ci.length} problem${ci.length>1?'s':''} reported by clients still open.`);
 const inc=X.incidents.filter(x=>(x.status||'open')==='open');if(inc.length)add('warn','Incidents',`${inc.length} driver incident${inc.length>1?'s':''} open (${[...new Set(inc.map(x=>x.kind||'other'))].join(', ')}).`);
 if(y&&y.k&&y.k.wh)add('warn','Packages',`${y.k.wh} package${y.k.wh>1?'s':''} from yesterday ${y.k.wh>1?'were':'was'} never given to a driver.`);
 if(d0.un)add('info','Packages',`Driver logs today say ${d0.un} more delivered than were scanned in.`);
 const o={hot:0,warn:1,info:2};return A.sort((a,b)=>o[a.lvl]-o[b.lvl])}
const addMin=(h,n)=>{const[a,b]=h.split(':').map(Number),m=a*60+b+n;return String(Math.floor(m/60)%24).padStart(2,'0')+':'+String(m%60).padStart(2,'0')};
const hm12=h=>{const[a,b]=String(h).split(':').map(Number);return(a%12||12)+(b?':'+String(b).padStart(2,'0'):'')+(a<12?' AM':' PM')};

// Sections of the main doc. Each builder is wrapped, so one bad record never stops the rest.
function compute(){const da=D();if(!da||!da.S||!ready())return null;const t=da.today(),N=names(),out={v:1,date:t,back:BACK};
 const wk=addD(t,-((new Date(t+'T12:00:00Z').getUTCDay()+6)%7)),mo=t.slice(0,8)+'01',start=[addD(t,-BACK),wk,mo].sort()[0];
 const all=[];for(let dt=t;dt>=start;dt=addD(dt,-1))all.push(daySum(dt,N));
 out.days=all.filter(x=>x.date>=addD(t,-BACK)).map(x=>{const{drivers:dr,...r}=x;return{...r,drivers:dr.map(({id,...q})=>q)}});
 out.period={day:agg(all,t,t),week:agg(all,wk,t),month:agg(all,mo,t)};
 const W=(k,f)=>{try{out[k]=f()}catch(e){console.warn('mentorpub '+k,e);out[k]=null}};
 const dl=all[0];let drv=[];W('drivers',()=>(drv=drivers(t,N,dl)).map(({id,...x})=>x));W('accounts',()=>accounts(t));W('trends',()=>trends(t,out.days));
 W('alerts',()=>alerts(t,dl,all[1],N,drv));
 const S=da.S;out.kpi={drivers:drv.filter(d=>d.today&&d.today.a).length,yes:drv.filter(d=>d.yes).length,out:drv.filter(d=>d.live&&['out','half','last'].includes(d.live.status)).length,done:drv.filter(d=>d.live&&d.live.status==='done').length,
  openUnd:(S.undeliv||[]).filter(u=>(u.status||'open')==='open').length,openCases:X.claims.filter(c=>['not_received','stolen','missing'].includes(c.status)).length,team:drv.filter(d=>!d.id.startsWith('own:')&&['Active','Trial'].includes(d.status)).length};
 return out}

async function put(p,v){const d=D();return d.setDoc(p,v)}
async function drop(p){const d=D();try{await d.delDoc(p);return true}catch(e){return false}}
async function publish(force){const d=D();
 // A tap on "Update now" while a background update is still waiting/saving waits for it instead of failing.
 if(force&&(busy||waiting))for(let i=0;i<40&&(busy||waiting);i++)await new Promise(r=>setTimeout(r,250));
 if(busy||!d||!d.S||!d.S.loaded||!isTeam()||!CFG||!CFG.token||CFG.on===false)return false;
 if(!ready()){msg='needs-pkgs';return false}
 // wait for the side collections (late, live, disputes…) so the first publish after the app opens is complete
 if(XR.size<Object.keys(X).length){if(waiting)return false;waiting=true;try{for(let i=0;i<30&&XR.size<Object.keys(X).length;i++)await new Promise(r=>setTimeout(r,300))}finally{waiting=false}if(busy)return false}
 const now=Date.now();if(!force&&now-last<MIN_GAP)return false;
 let M,rows={};try{M=compute();if(!M)return false;const N=names();[M.date,addD(M.date,-1)].forEach(dt=>rows[dt]=rowsOf(dt,N))}catch(e){console.error('mentorpub',e);return false}
 const js=JSON.stringify(M),rj={};Object.entries(rows).forEach(([dt,R])=>{let j=JSON.stringify({date:dt,rows:R});if(j.length>MAXJ)j=JSON.stringify({date:dt,rows:R.map(r=>({...r,tl:[]})),trimmed:1});if(j.length>MAXJ)j=JSON.stringify({date:dt,rows:R.slice(0,4000).map(r=>({...r,tl:[]})),trimmed:2});rj[dt]=j});
 const sig=js+'|'+Object.values(rj).join('|');if(!force&&sig===lastSig&&now-last<REFRESH)return false;
 if(js.length>MAXJ){console.warn('mentorpub: main doc too big',js.length);return false}
 busy=true;const tok=CFG.token;try{
  await put('mentor/'+tok,{v:1,kind:'main',date:M.date,updatedAt:now,json:js});
  for(const [dt,j] of Object.entries(rj)){if(force||lastDays[dt]!==j||now-last>=REFRESH){await put('mentor/'+tok+'_d'+dt,{v:1,kind:'day',date:dt,updatedAt:now,json:j});lastDays[dt]=j}}
  const keep=Object.keys(rj).sort(),stale=(CFG.days||[]).filter(x=>!keep.includes(x));
  for(const dt of stale)await drop('mentor/'+tok+'_d'+dt);
  if(stale.length||JSON.stringify((CFG.days||[]).slice().sort())!==JSON.stringify(keep)){CFG={...CFG,days:keep};await put('mentorcfg/main',CFG)}
  last=now;lastSig=sig;msg='';return true}catch(e){console.warn('mentorpub write',e);msg='write';return false}finally{busy=false;paint()}}

// ---------- CEO "Mentor link" card (Team page)
const tok=()=>{const a='ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789',r=new Uint32Array(40);crypto.getRandomValues(r);return[...r].map(x=>a[x%a.length]).join('')};
const linkOf=t=>new URL('mentor.html?k='+t,location.href).href;
const smsOf=t=>'sms:?&body='+encodeURIComponent("Hi Sensen, here's your private D.A. Logistics dashboard. It shows where every package is, live. Please don't share it: "+linkOf(t));
async function killDocs(c){if(!c||!c.token)return;await drop('mentor/'+c.token);for(const dt of (c.days||[]))await drop('mentor/'+c.token+'_d'+dt)}
async function create(){const now=Date.now();CFG={token:tok(),on:true,days:[],at:now,by:String(D().user.email||'').toLowerCase()};await put('mentorcfg/main',CFG);lastSig='';lastDays={};await publish(true);D().toast('Mentor link created');paint();return CFG.token}
async function reset(skipConfirm){if(!CFG||!CFG.token)return false;if(!skipConfirm&&!confirm('Make a new link? The old link stops working right away. You\'ll need to send Sensen the new one.'))return false;
 const old=CFG;await killDocs(old);CFG={...old,token:tok(),days:[],at:Date.now(),by:String(D().user.email||'').toLowerCase()};await put('mentorcfg/main',CFG);lastSig='';lastDays={};if(CFG.on!==false)await publish(true);D().toast('New link made. The old one no longer works.');paint();return CFG.token}
async function setOn(on){if(!CFG||!CFG.token)return false;const now=Date.now();
 if(!on){for(const dt of (CFG.days||[]))await drop('mentor/'+CFG.token+'_d'+dt);await put('mentor/'+CFG.token,{v:1,kind:'main',off:true,updatedAt:now});CFG={...CFG,on:false,days:[]};await put('mentorcfg/main',CFG);D().toast('Mentor link paused');}
 else{CFG={...CFG,on:true};await put('mentorcfg/main',CFG);lastSig='';lastDays={};await publish(true);D().toast('Mentor link is on')}paint();return true}
const ago=t=>{if(!t)return'never';const m=Math.round((Date.now()-t)/6e4);return m<1?'just now':m<60?m+' min ago':Math.round(m/60)+' h ago'};
function paint(){const d=D();try{if(!d||!d.S||!d.S.loaded||d.view!=='team'||!isTeam()||!d.section)return}catch(e){return}
 let box;try{box=d.section('team',{owner:'mentor'})}catch(e){return}if(!box)return;const E=d.esc;let el=box.querySelector('#mnCard');
 if(!el){el=document.createElement('div');el.className='card';el.id='mnCard';el.style.marginTop='16px';box.appendChild(el)}
 const c=CFG,on=c&&c.token&&c.on!==false,lk=c&&c.token?linkOf(c.token):'';
 const h=`<div class="row" style="justify-content:space-between;align-items:center;gap:10px"><h3 style="margin:0">Mentor link · Sensen</h3>${c&&c.token?`<label class="mnsw"><input type="checkbox" id="mnOn" ${on?'checked':''} aria-label="Mentor link on or off"><span>${on?'On':'Off'}</span></label>`:''}</div>
 <p class="note" style="margin:6px 0 8px">A view-only dashboard for Sensen: where every package is right now, search by tracking or # number, drivers, accounts, trends and alerts. No sign-in. No money, pay, phone numbers or addresses.</p>
 <p class="mnwarn" role="note">⚠ Anyone with this link can see package and driver data. Only send it to Sensen and don't post it anywhere. If it gets out, tap Reset link.</p>
 ${!cfgReady?'<p class="note">Loading…</p>':!c||!c.token?`<button type="button" class="btn" id="mnCreate">Create mentor link</button>`:`
 <input id="mnLink" readonly value="${E(lk)}" aria-label="Mentor link" style="width:100%;margin:6px 0 8px;font-size:14px">
 <div class="row" style="gap:8px;flex-wrap:wrap"><button type="button" class="btn sm" id="mnCopy">Copy link</button><a class="btn ghost sm" id="mnText" href="${E(smsOf(c.token))}">Text link</a><a class="btn ghost sm" href="${E(lk+(lk.includes('?')?'&':'?')+'from=app')}">Open</a><button type="button" class="btn ghost sm" id="mnPub"${on?'':' disabled'}>Update now</button><button type="button" class="btn ghost sm" id="mnReset" style="border-color:#e5534b;color:#ff9a92">Reset link</button></div>
 <p class="note" id="mnStat" style="margin:8px 0 0">${!on?'Paused — the link shows "paused" until you turn it back on.':msg==='needs-pkgs'?'Waiting for the Packages add-on to load…':msg==='write'?'Last update didn\'t save. It will try again.':'Updates by itself every couple of minutes while this app is open · last update '+E(ago(last))}</p>`}`;
 if(el.__h!==h){el.innerHTML=h;el.__h=h}}
document.addEventListener('click',async e=>{const b=e.target.closest('#mnCreate,#mnCopy,#mnPub,#mnReset');if(!b)return;e.preventDefault();
 if(b.id==='mnCreate')return create();if(b.id==='mnReset')return reset();if(b.id==='mnPub'){const ok=await publish(true);D().toast(ok?'Mentor page updated':'Not updated — try again');return}
 if(b.id==='mnCopy'){const v=linkOf(CFG.token);try{await navigator.clipboard.writeText(v);D().toast('Link copied')}catch(x){const i=document.getElementById('mnLink');i&&i.select();D().toast('Select and copy the link')}}});
document.addEventListener('change',e=>{if(e.target&&e.target.id==='mnOn')setOn(e.target.checked)});
const css=document.createElement('style');css.textContent=`.mnwarn{margin:0 0 10px;padding:9px 12px;border-radius:12px;border:1px solid rgba(255,179,122,.55);background:rgba(255,179,122,.08);color:#ffd2ad;font-size:13.5px;line-height:1.4}
.mnsw{display:inline-flex!important;flex-direction:row!important;margin:0!important;align-items:center;gap:8px;font-weight:700;font-size:14px;cursor:pointer;min-height:44px}.mnsw input{min-height:0;width:22px;height:22px;accent-color:#d4af37;margin:0}
#mnCard a.btn{text-decoration:none}`;document.head.appendChild(css);

function boot(){const d=D();if(!d||!d.S){setTimeout(boot,500);return}
 if(!watching&&typeof d.watch==='function'&&isTeam()){watching=true;
  try{d.watch('mentorcfg',L=>{CFG=(L||[]).find(x=>x.id==='main')||null;if(CFG){const{id,...r}=CFG;CFG=r}cfgReady=true;paint();publish()},()=>{cfgReady=true;paint()})}catch(e){}
  Object.keys(X).forEach(c=>{try{d.watch(c,L=>{X[c]=L||[];XR.add(c)},()=>XR.add(c))}catch(e){XR.add(c)}})}
 publish();paint();setTimeout(boot,POLL)}
(window.DA_RENDER=window.DA_RENDER||[]).push(v=>{if(v==='team')paint()});
window.DA_MENTOR={compute,publish:()=>publish(true),tick:()=>publish(false),create,reset:()=>reset(true),setOn,rowsOf:dt=>rowsOf(dt,names()),get cfg(){return CFG},linkOf};
if(document.readyState==='loading')addEventListener('DOMContentLoaded',()=>setTimeout(boot,3000));else setTimeout(boot,3000);
})();

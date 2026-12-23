// Public stats publisher (CEO app add-on). When Konnor or Bryan has the app open, this writes ONE public doc,
// public/stats, that the spectator page (stats.html) reads without signing in.
// What goes in (counts only): packages delivered today / this week / this month / all time (Phoenix time),
// delivery success rate, packages out for delivery now, drivers active today, drivers on the team, days in business,
// the last 14 days delivered, the record day.
// What NEVER goes in: money of any kind, client/account names, driver names, addresses, tracking numbers,
// phone numbers, blacklist info, applicant data. Only numbers and dates.
// Writes at most once every 5 minutes, only when a number changed (or once an hour so "updated" stays fresh).
// Uses window.DA (S, setDoc, user, today) and window.DAPKG.status (pkgs.js) for "out for delivery".
(function(){
'use strict';
const TEAM=['konnorcleveland@gmail.com','bryandalogistics@gmail.com'];
const LAUNCH='2026-12-07'; // first route day (matches the first delivery log)
const MIN_GAP=5*60*1000,STALE=60*60*1000,POLL=60*1000,DAYS=14;
const D=()=>window.DA;
const parse=s=>{const[y,m,d]=String(s).split('-').map(Number);return new Date(Date.UTC(y,(m||1)-1,d||1,12))};
const ymd=d=>d.toISOString().slice(0,10);
const add=(s,n)=>{const d=parse(s);d.setUTCDate(d.getUTCDate()+n);return ymd(d)};
const monday=s=>{const d=parse(s);d.setUTCDate(d.getUTCDate()-(d.getUTCDay()+6)%7);return ymd(d)};
const gap=(a,b)=>Math.round((parse(b)-parse(a))/864e5);
const isDate=s=>/^\d{4}-\d{2}-\d{2}$/.test(String(s||''));
const int=v=>Math.max(0,Math.round(+v||0));
const phxToday=()=>{try{return D().today()}catch(e){return new Date().toLocaleDateString('en-CA',{timeZone:'America/Phoenix'})}};
const GONE=['Inactive','Blacklisted','Applicant','Rejected','Fired','Quit','Former'],GONE_L=GONE.map(x=>x.toLowerCase());
const isOwnName=n=>/&/.test(String(n||''))||/^(konnor|bryan)\b/i.test(String(n||''));

// Packages seen today (warehouse intake, driver scans, not-delivered reports) → out for delivery / delivered by tracking.
function tracked(S,t){const T=new Set();
 const r=(S.intake||[]).find(x=>x.id===t);if(r&&r.pk)Object.entries(r.pk).forEach(([k,v])=>{if(v&&!v.np)T.add(k)});
 (S.scans||[]).filter(s=>s.date===t).forEach(s=>(s.items||[]).forEach(i=>i&&i.t&&T.add(i.t)));
 (S.undeliv||[]).filter(u=>u.date===t&&u.tracking).forEach(u=>T.add(u.tracking));
 let out=0,del=0;const P=window.DAPKG;
 T.forEach(k=>{let line='';
  if(P&&typeof P.status==='function'){try{line=String(P.status(k)||'')}catch(e){line=''}}
  else{const v=r&&r.pk&&r.pk[k],und=(S.undeliv||[]).some(u=>u.date===t&&u.tracking===k),sc=(S.scans||[]).some(s=>s.date===t&&(s.items||[]).some(i=>i.t===k));
   line=und?'Not delivered':v&&v.dl?'Delivered':(v&&v.d)||sc?'Out for delivery':''}
  if(/^Out for delivery/.test(line))out++;else if(/^Delivered/.test(line))del++});
 return{out,del}}

function compute(){const d=D();if(!d||!d.S)return null;const S=d.S,t=phxToday();if(!isDate(t))return null;
 const daily={};let all=0,failed=0;
 (S.deliveries||[]).forEach(x=>{if(!isDate(x.date)||x.date>t)return;const pk=int(x.packages);daily[x.date]=(daily[x.date]||0)+pk;all+=pk;failed+=int(x.failed)});
 const sum=(a,b)=>Object.entries(daily).reduce((s,[k,v])=>k>=a&&k<=b?s+v:s,0);
 const tr=tracked(S,t),logged=daily[t]||0;
 const today=Math.max(logged,tr.del);
 // Drivers working today: anyone with a delivery log, a scan, or packages handed to them today. Owners not counted.
 // Hired drivers who came in through the apply page keep their a_<appId> id, so only the status decides who is on the team.
 const drv=(S.drivers||[]).filter(x=>x&&x.id),byName={};drv.forEach(x=>byName[String(x.name||'').trim().toLowerCase()]=x.id);
 const ids=new Set(drv.map(x=>x.id)),act=new Set();
 (S.deliveries||[]).filter(x=>x.date===t&&!isOwnName(x.driver)).forEach(x=>{const id=byName[String(x.driver||'').trim().toLowerCase()];if(id)act.add(id)});
 (S.scans||[]).filter(s=>s.date===t&&ids.has(s.driverId)).forEach(s=>act.add(s.driverId));
 const ir=(S.intake||[]).find(x=>x.id===t);if(ir&&ir.pk)Object.values(ir.pk).forEach(v=>{if(v&&!v.np&&ids.has(v.d))act.add(v.d)});
 const gone=x=>GONE_L.includes(String(x.status||'').trim().toLowerCase())||(typeof d.isBL==='function'&&(()=>{try{return !!d.isBL(x)}catch(e){return false}})());
 const team=drv.filter(x=>!gone(x)).length;
 const first=Object.keys(daily).sort()[0],launch=first&&first<LAUNCH?first:LAUNCH;
 const series=[];for(let i=DAYS-1;i>=0;i--)series.push(int(daily[add(t,-i)]));
 series[DAYS-1]=Math.max(series[DAYS-1],today);
 let best=0,bestDate='';Object.keys(daily).sort().forEach(k=>{if(daily[k]>best){best=daily[k];bestDate=k}});
 if(today>best){best=today;bestDate=t}
 const o={v:1,today:int(today),week:int(sum(monday(t),t)-logged+today),month:int(sum(t.slice(0,8)+'01',t)-logged+today),all:int(all-logged+today),
  out:int(tr.out),active:act.size,team,days:Math.max(1,gap(launch,t)+1),launch,series,seriesEnd:t,best:int(best)};
 if(bestDate)o.bestDate=bestDate;
 if(all>0)o.rate=Math.round(all/(all+failed)*1000)/10;
 return o}

const isTeam=()=>{try{const u=D()&&D().user;return !!(u&&TEAM.includes(String(u.email||'').toLowerCase()))}catch(e){return false}};
let last=0,lastJson='',busy=false;
const strip=o=>{if(!o)return'';const c={...o};delete c.updatedAt;delete c.id;return JSON.stringify(Object.keys(c).sort().reduce((a,k)=>(a[k]=c[k],a),{}))};
async function publish(force){const d=D();if(busy||!d||!d.S||!d.S.loaded||!isTeam()||typeof d.setDoc!=='function')return false;
 const now=Date.now();let o;try{o=compute()}catch(e){console.error('pubstats',e);return false}if(!o)return false;
 const js=strip(o),cur=((d.S.pub||[]).find(p=>p.id==='stats'))||null,curAt=cur?+cur.updatedAt||0:0;
 const same=js===lastJson||(cur&&strip(cur)===js),lastAt=Math.max(last,curAt);
 if(!force){if(now-lastAt<MIN_GAP)return false;if(same&&now-lastAt<STALE)return false}
 busy=true;try{await d.setDoc('public/stats',{...o,updatedAt:now});last=now;lastJson=js;return true}catch(e){console.warn('pubstats write',e);return false}finally{busy=false}}
function boot(){if(D())publish();setTimeout(boot,POLL)}
window.DA_PUBSTATS={compute,publish:f=>publish(f!==false)};
if(document.readyState==='loading')addEventListener('DOMContentLoaded',()=>setTimeout(boot,5000));else setTimeout(boot,5000);
})();

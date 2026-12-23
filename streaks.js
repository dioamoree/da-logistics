// Driver streaks & goals, team side (main app). Reads through window.DA. Recognition only: nothing here touches pay.
// Everything is computed from real records: deliveries (packages/failed per day), undeliv (not-delivered reports),
// schedule (days a driver said Yes). Nothing is stored; the driver page gets its numbers in portal JSON as `strk`
// (index.html portalJson: ...(window.DA_STREAK?{strk:DA_STREAK.portalPart(d)}:{})).
//  Perfect day  = a day worked (packages > 0) with 0 failed and no not-delivered report.
//  Showed up    = a day the driver said Yes on the schedule and has a delivery logged that day (excused days are skipped,
//                 today doesn't count against them until it's over).
//  Perfect week = a Mon–Sun week with at least one day worked, every worked day perfect. Weeks must be back to back.
(function(){
'use strict';
const D=()=>window.DA;
const MS=[100,500,1000,2500,5000,10000];
const css=`
.stkchip{display:inline-flex;align-items:center;gap:3px;font:700 11.5px/1 Inter,sans-serif;padding:5px 8px;border-radius:99px;margin-left:6px;vertical-align:middle;white-space:nowrap;color:#f6e7b0;border:1px solid rgba(212,175,55,.5);background:rgba(212,175,55,.1)}
.stkchip .stkfl{flex:none;display:block}.stkchip.hot .stkfl{stroke:#1a1405}.stkms svg{vertical-align:-2px;margin-right:3px;color:#d4af37}
.stkchip.hot{color:#1a1405;background:linear-gradient(135deg,#f4dc8a,#d4af37 55%,#b8902a);border-color:#d4af37}
.stk .stkrow{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:10px 0;border-top:1px solid var(--line)}.stk .stkrow:first-of-type{border-top:0}
.stk .stkrow>div{min-width:0;flex:1}.stk .stkn{font:700 24px/1 'Space Grotesk',sans-serif;color:var(--gold);text-align:right;flex:none}.stk .stkn small{display:block;font:600 11px Inter,sans-serif;color:var(--soft);margin-top:3px}
.stk .stkms{display:inline-block;font-size:11.5px;font-weight:700;padding:3px 8px;border-radius:99px;border:1px solid rgba(212,175,55,.45);color:#f6e7b0;margin:4px 4px 0 0}
`;
function style(){if(document.getElementById('stkCss'))return;const s=document.createElement('style');s.id='stkCss';s.textContent=css;document.head.appendChild(s)}
const ymd=x=>{const y=x.getUTCFullYear(),m=x.getUTCMonth()+1,d=x.getUTCDate();return y+'-'+(m<10?'0':'')+m+'-'+(d<10?'0':'')+d};
const pd=s=>{const [y,m,d]=String(s).split('-').map(Number);return new Date(Date.UTC(y,m-1,d))};
const plus=(s,n)=>{const x=pd(s);x.setUTCDate(x.getUTCDate()+n);return ymd(x)};
const mon=s=>{const x=pd(s);x.setUTCDate(x.getUTCDate()-((x.getUTCDay()+6)%7));return ymd(x)};
const isD=s=>/^\d{4}-\d\d-\d\d$/.test(s||'');
const hm=v=>{const m=/^(\d{1,2}):(\d\d)$/.exec(String(v||''));return m?(+m[1])*60+(+m[2]):null};
const nf=n=>(+n||0).toLocaleString('en-US');
const msLabel=n=>nf(n)+' packages';

// ---------- the math ----------
let memo=new Map(),memoSig=null;
function sig(){const S=D().S;return [S.deliveries,S.schedule,S.undeliv,D().today()]}
function sameSig(a,b){return a&&b&&a.every((x,i)=>x===b[i])}
function compute(d){if(!d||!d.name)return null;const da=D(),S=da.S,t=da.today();
 const s=sig();if(!sameSig(s,memoSig)){memo=new Map();memoSig=s}
 const mk=d.id+'|'+d.name;if(memo.has(mk))return memo.get(mk);
 const by={};let paceBest=null;
 (S.deliveries||[]).forEach(x=>{if(x.driver!==d.name||!isD(x.date)||x.date>t)return;const o=by[x.date]=by[x.date]||{p:0,f:0,hrs:0,ok:true};o.p+=+x.packages||0;o.f+=+x.failed||0;
  let h=+x.hours>0?+x.hours:null;if(h==null){const a=hm(x.start),b=hm(x.end);if(a!=null&&b!=null&&b>a)h=(b-a)/60}
  if(h!=null&&h>0)o.hrs+=h;else if(+x.packages>0)o.ok=false});
 const und=new Set((S.undeliv||[]).filter(u=>u.driverId===d.id&&isD(u.date)).map(u=>u.date));
 const days=Object.keys(by).filter(k=>by[k].p>0).sort();
 const perfect=k=>by[k].f===0&&!und.has(k);
 // perfect-day streak (days off don't break it)
 let run=0,best=0,bestEnd='';days.forEach(k=>{if(perfect(k)){run++;if(run>best){best=run;bestEnd=k}}else run=0});const perf={cur:run,best};
 // showed-up streak
 const sch=(S.schedule||[]).filter(x=>x.driverId===d.id&&x.reply==='yes'&&!x.excused&&isD(x.date)&&x.date<=t).map(x=>x.date);
 const anyRow=new Set((S.deliveries||[]).filter(x=>x.driver===d.name).map(x=>x.date));
 let sr=0,sb=0,sn=0;[...new Set(sch)].sort().forEach(k=>{const came=anyRow.has(k);if(k===t&&!came)return;sn++;if(came){sr++;if(sr>sb)sb=sr}else sr=0});
 const show={cur:sr,best:sb,n:sn};
 // weeks
 const wk={};days.forEach(k=>{const w=mon(k),o=wk[w]=wk[w]||{p:0,perf:true};o.p+=by[k].p;if(!perfect(k))o.perf=false});
 const W=Object.keys(wk).sort();let pr=0,pb=0,prev='',pbEnd='';
 W.forEach(w=>{if(wk[w].perf){pr=prev&&plus(prev,7)===w&&pr>0?pr+1:1;if(pr>pb){pb=pr;pbEnd=w}}else pr=0;prev=w});
 const thisW=mon(t),lastW=plus(thisW,-7);
 // a run only counts as current if it reaches this week or last week
 const lastWk=W[W.length-1]||'';const pwCur=lastWk&&(lastWk===thisW||lastWk===lastW)&&wk[lastWk].perf?pr:0;
 const pw={cur:pwCur,best:pb};
 // personal bests
 let bd=null;days.forEach(k=>{if(!bd||by[k].p>bd.pk)bd={pk:by[k].p,date:k}});
 let bw=null;W.forEach(w=>{if(!bw||wk[w].p>bw.pk)bw={pk:wk[w].p,w}});
 days.forEach(k=>{const o=by[k];if(o.ok&&o.hrs>0&&o.p>=10){const ph=Math.round(o.p/o.hrs*10)/10;if(!paceBest||ph>paceBest.ph)paceBest={ph,date:k}}});
 // this week vs last week
 const pkW=wk[thisW]?wk[thisW].p:0,pkL=wk[lastW]?wk[lastW].p:0;
 // milestones with the day they were reached
 const tot=days.reduce((a,k)=>a+by[k].p,0);const ms=[];let cum=0,mi=0;
 days.forEach(k=>{cum+=by[k].p;while(mi<MS.length&&cum>=MS[mi]){ms.push({k:'p'+MS[mi],l:msLabel(MS[mi]),d:k});mi++}});
 if(pb>=4){let r=0,pv='',hit='';for(const w of W){if(wk[w].perf){r=pv&&plus(pv,7)===w&&r>0?r+1:1;if(r===4){hit=w;break}}else r=0;pv=w}
  const lastDay=days.filter(k=>mon(k)===hit).pop()||plus(hit,6);ms.push({k:'pw4',l:'4 perfect weeks in a row',d:lastDay})}
 const nx=MS.find(m=>tot<m);
 const out={v:1,perf,show,pw,tot,
  pb:{day:bd,week:bw,pace:paceBest},
  wk:{w:thisW,pk:pkW,last:pkL,auto:pkL>0?pkL+1:0},
  ms:ms.sort((a,b)=>a.d.localeCompare(b.d)),next:nx?{k:'p'+nx,l:msLabel(nx),need:nx-tot,pct:Math.floor(tot/nx*100)}:null,
  ...(pb<4?{pw4:{have:pwCur,need:4}}:{})};
 memo.set(mk,out);return out}
const eligible=d=>!!d&&!D().isBL(d)&&!/^a_/.test(d.id||'')&&d.status!=='Applicant';
// What goes on the driver's page. Blacklisted drivers and applicants get nothing (null), so no streak UI shows.
function portalPart(d){try{return eligible(d)?compute(d):null}catch(e){return null}}
function list(){return (D().S.drivers||[]).filter(d=>eligible(d)&&D().working(d)).map(d=>({d,s:compute(d)})).filter(x=>x.s)}

// ---------- CEO UI ----------
function box(){const da=D();if(da.section){try{return da.section('drivers',{owner:'strk'})}catch(e){}}return document.querySelector('section[data-view="drivers"]')}
function chipHtml(s){const n=s.perf.cur;return`<span class="stkchip${n>=10?' hot':''}" data-stk="${n}" title="${n} perfect ${n===1?'day':'days'} in a row (no failed or not-delivered packages)" aria-label="${n} perfect days in a row"><svg class="stkfl" viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="#d4af37" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M12 2.5c.6 3.2 2.6 4.9 4.3 6.7A7 7 0 0 1 19 14a7 7 0 0 1-14 0c0-2.3 1-4.2 2.4-5.6.3 1.7 1.1 2.9 2.3 3.6C9.6 8.4 10.6 5 12 2.5Z"/><path d="M12 21a3 3 0 0 1-3-3c0-1.7 1.4-2.6 3-4.5 1.6 1.9 3 2.8 3 4.5a3 3 0 0 1-3 3Z"/></svg>${n}</span>`}
function renderDrivers(){const host=box();if(!host)return;const da=D(),E=da.esc,L=list(),M={};L.forEach(x=>M[x.d.id]=x.s);
 document.querySelectorAll('#driverCards a.dl[href^="#driver/"]').forEach(a=>{const id=decodeURIComponent(a.getAttribute('href').slice(8)),s=M[id],h=a.parentElement,old=h.querySelector('.stkchip');
  if(!s||s.perf.cur<2){if(old)old.remove();return}if(old&&old.dataset.stk===String(s.perf.cur))return;if(old)old.remove();h.insertAdjacentHTML('beforeend',chipHtml(s))});
 let el=document.getElementById('stkCard');if(!el){el=document.createElement('div');el.id='stkCard';el.className='card stk';el.style.marginTop='16px';host.appendChild(el)}
 const t=da.today(),recent=da.addDays(t,-7);
 const on=L.filter(x=>x.s.perf.cur>=3||x.s.show.cur>=5||x.s.pw.cur>=2||x.s.ms.some(m=>m.d>=recent)).sort((a,b)=>b.s.perf.cur-a.s.perf.cur||b.s.show.cur-a.s.show.cur);
 const sigS=JSON.stringify(on.map(x=>[x.d.id,x.s.perf,x.s.show,x.s.pw,x.s.ms.filter(m=>m.d>=recent)]));if(el.dataset.sig===sigS)return;el.dataset.sig=sigS;
 el.innerHTML=`<h3 style="margin:0 0 4px">On a streak</h3><p class="note" style="margin:0 0 6px">Perfect day = worked with 0 failed or not-delivered packages. Recognition only, no money attached. Drivers see their own streaks on their page.</p>
 ${on.length?on.map(({d,s})=>{const ms=s.ms.filter(m=>m.d>=recent);return`<div class="stkrow"><div><a href="#driver/${encodeURIComponent(d.id)}"><b>${E(d.name)}</b></a>
  <div class="note" style="margin:2px 0 0">${s.perf.cur?`${s.perf.cur} perfect ${s.perf.cur===1?'day':'days'} in a row · best ${s.perf.best}`:`Best perfect run: ${s.perf.best}`}${s.show.n?` · showed up ${s.show.cur} ${s.show.cur===1?'shift':'shifts'} straight`:''}${s.pw.cur>=2?` · ${s.pw.cur} perfect weeks`:''}</div>
  ${ms.length?`<div>${ms.map(m=>`<span class="stkms"><svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><circle cx="12" cy="15" r="6"/><path d="M8.5 9.5 6 2h4l2 5 2-5h4l-2.5 7.5"/></svg> ${E(m.l)} · ${E(da.nice?da.nice(m.d):m.d)}</span>`).join('')}</div>`:''}</div><div class="stkn">${s.perf.cur}<small>perfect</small></div></div>`}).join(''):'<p class="note" style="margin:6px 0 0">Nobody is on a 3+ day perfect streak right now.</p>'}`}
function render(v){try{style();if(v==='drivers')renderDrivers()}catch(e){console.error('streaks',e)}}

window.DA_STREAK={compute,portalPart,list,MS,_mon:mon};
(window.DA_RENDER=window.DA_RENDER||[]).push(render);
})();

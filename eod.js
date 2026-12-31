// End-of-day package check (Packages page) and profit goal tracker (Home).
// Reads the app's data through window.DA. Writes nothing.
(function(){
'use strict';
const D=()=>window.DA;
const css=`
.eodcard .eodhead{display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap}
.eodcard .eodhead h3{margin:0}
.eodsum{display:flex;gap:6px;flex-wrap:wrap;margin:8px 0 4px}
.eodchip{display:inline-flex;align-items:center;gap:4px;font-size:12px;font-weight:700;padding:5px 10px;border-radius:99px;border:1px solid var(--line);white-space:nowrap}
.eodchip.ok{color:#8fe3a8;border-color:rgba(143,227,168,.5);background:rgba(143,227,168,.07)}
.eodchip.bad{color:#ff8a80;border-color:rgba(255,138,128,.55);background:rgba(255,138,128,.07)}
.eodchip.soft{color:var(--soft)}
.eodrow{padding:12px 0;border-top:1px solid var(--line)}.eodrow:first-of-type{border-top:0}
.eodtop{display:flex;justify-content:space-between;align-items:flex-start;gap:10px}
.eodtop strong{display:block}
.eodnums{display:grid;grid-auto-flow:column;grid-auto-columns:1fr;gap:6px;margin-top:8px}
.eodnums div{padding:6px 4px;border-radius:10px;border:1px solid var(--line);text-align:center;background:rgba(255,255,255,.02)}
.eodnums b{display:block;font:700 17px/1.1 'Space Grotesk',sans-serif;color:var(--gold)}
.eodnums span{font-size:10.5px;color:var(--soft)}
.eodmiss{margin-top:8px;padding:10px;border-radius:12px;border:1px solid rgba(255,138,128,.35);background:rgba(255,138,128,.05)}
.eodmiss p{margin:0 0 6px;font-size:13px}
.eodtrk{display:flex;flex-wrap:wrap;gap:5px;margin-bottom:8px}
.eodtrk span{font-family:ui-monospace,Menlo,monospace;font-size:12px;padding:2px 7px;border-radius:7px;border:1px solid rgba(255,138,128,.5);color:#ffb3ab}
.eodsms{display:inline-flex;align-items:center;text-decoration:none}
.eodday{display:flex;gap:6px;align-items:center}
.eodday input{margin:0;min-height:36px;padding:4px 8px;max-width:160px}
.eodgoal{position:relative;overflow:hidden;border-radius:18px;padding:14px 16px;margin:12px 0;border:1px solid rgba(212,175,55,.4);background:radial-gradient(120% 120% at 100% 0,rgba(243,215,122,.12),transparent 55%),var(--card,#151515)}
.eodgoal .eodgk{font-size:11px;font-weight:800;letter-spacing:.14em;color:#e3c25a}
.eodgoal .eodgrow{display:flex;justify-content:space-between;align-items:baseline;gap:8px;flex-wrap:wrap;margin-top:4px}
.eodgoal .eodgbig{font:700 26px/1.1 'Space Grotesk',sans-serif;color:#f6e7b0}
.eodgoal .eodgof{font-size:13px;color:var(--soft)}
.eodbar{height:10px;border-radius:99px;background:rgba(255,255,255,.07);overflow:hidden;margin:10px 0 8px}
.eodbar i{display:block;height:100%;border-radius:99px;background:linear-gradient(90deg,#b8901f,#f3d77a);box-shadow:0 0 14px rgba(243,215,122,.55);transition:width 1s cubic-bezier(.2,.8,.2,1)}
.eodgfacts{display:grid;grid-template-columns:1fr 1fr;gap:8px;font-size:13px}
.eodgfacts b{display:block;font:700 18px/1.15 'Space Grotesk',sans-serif;color:var(--ink)}
.eodgfacts span{color:var(--soft)}
.eodspark{display:block;width:100%;height:38px;margin-top:10px}
.eodgoal a{color:var(--gold)}
@media (prefers-reduced-motion:reduce){.eodbar i{transition:none}}`;
function addCss(){if(document.getElementById('eodStyle'))return;const s=document.createElement('style');s.id='eodStyle';s.textContent=css;document.head.appendChild(s)}
function phx(){try{const p=new Intl.DateTimeFormat('en-US',{timeZone:D().PHX,hour:'2-digit',hourCycle:'h23'}).format(new Date());return +p}catch(e){return new Date().getHours()}}
const OWN=['own:konnor'],GROUP_OWN='own';
let pick='';
const defDay=()=>phx()>=16?D().today():D().addDays(D().today(),-1);
// Reconcile one day: who had which packages and what happened to them.
function reconcile(dt){const S=D().S,G={},g=id=>{const k=OWN.includes(id)?GROUP_OWN:id;return G[k]=G[k]||{id:k,asg:new Set(),sc:new Set(),und:new Set(),dl:0}};
 const r=(S.intake||[]).find(x=>x.id===dt);if(r&&r.pk)for(const [t,v] of Object.entries(r.pk))if(v&&v.d)g(v.d).asg.add(t);
 (S.scans||[]).filter(x=>x.date===dt).forEach(s=>(s.items||[]).forEach(i=>g(s.driverId).sc.add(i.t)));
 (S.undeliv||[]).filter(u=>u.date===dt).forEach(u=>{const a=r&&r.pk&&r.pk[u.tracking],who=(a&&a.d)||u.driverId;g(who).und.add(u.tracking)});
 (S.deliveries||[]).filter(x=>x.date===dt).forEach(x=>{const pk=+x.packages||0;if(x.driver===D().OWNERS){g(GROUP_OWN).dl+=pk;return}const d=S.drivers.find(y=>y.name===x.driver);if(d)g(d.id).dl+=pk});
 return Object.values(G).map(x=>{const had=new Set([...x.asg,...x.sc]),out=[...had].filter(t=>!x.und.has(t)),need=out.length,short=Math.max(0,need-x.dl);
  const notScanned=x.sc.size?out.filter(t=>x.asg.has(t)&&!x.sc.has(t)):[],suspect=short?(notScanned.length?notScanned:out).slice(0,short):[];
  return{...x,had:had.size,need,short,suspect,notScanned}}).filter(x=>x.had||x.dl).sort((a,b)=>b.short-a.short||b.had-a.had)}
const nameOf=id=>id===GROUP_OWN?'Konnor':((D().S.drivers.find(d=>d.id===id)||{}).name||'Unknown driver');
function smsFor(x,dt){const d=D().S.drivers.find(y=>y.id===x.id);if(!d||!d.phone)return'';const day=D().parse(dt).toLocaleDateString('en-US',{weekday:'long',month:'short',day:'numeric'});
 const body=`Hi ${d.name.split(' ')[0]}, D.A. Logistics here. For ${day} we can't account for ${x.short} package${x.short>1?'s':''}${x.suspect.length?': '+x.suspect.join(', '):''}. Were they delivered, or do you still have them? Please reply or mark them on your driver page. Thanks! Konnor 520-370-2162`;
 return`sms:${String(d.phone).replace(/[^0-9+]/g,'')}?&body=${encodeURIComponent(body)}`}
function eodHtml(){const E=D().esc,dt=pick||defDay(),L=reconcile(dt),bad=L.filter(x=>x.short),tot=L.reduce((a,x)=>a+x.short,0);
 let h=`<div class="eodhead"><h3>End-of-day check</h3><div class="eodday"><input type="date" id="eodDate" value="${E(dt)}" max="${E(D().today())}" aria-label="Day to check"></div></div>
 <p class="note" style="margin:4px 0 0">Every package a driver had should be delivered or marked not delivered. Delivered counts come from the deliveries you log.</p>
 <div class="eodsum">${!L.length?'<span class="eodchip soft">No packages for this day</span>':bad.length?`<span class="eodchip bad">${tot} unaccounted</span><span class="eodchip soft">${bad.length} of ${L.length} driver${L.length>1?'s':''} to check</span>`:'<span class="eodchip ok">All accounted ✓</span>'}</div>`;
 h+=L.map(x=>{const sms=x.short?smsFor(x,dt):'';return`<div class="eodrow"><div class="eodtop"><div><strong>${x.id===GROUP_OWN?E(nameOf(x.id)):D().dlink(nameOf(x.id))}</strong></div>${x.short?`<span class="eodchip bad">${x.short} unaccounted</span>`:'<span class="eodchip ok">Accounted ✓</span>'}</div>
  <div class="eodnums"><div><b>${x.had}</b><span>had</span></div>${x.sc.size?`<div><b>${x.sc.size}</b><span>they scanned</span></div>`:''}<div><b>${x.und.size}</b><span>not delivered</span></div><div><b>${x.dl}</b><span>delivered</span></div></div>
  ${x.short?`<div class="eodmiss"><p>${x.had-x.und.size} should be delivered, but only ${x.dl} ${x.dl===1?'is':'are'} logged.${x.suspect.length?(x.notScanned.length?' Check these first (assigned, never scanned by the driver):':' Packages to ask about:'):''}</p>${x.suspect.length?`<div class="eodtrk">${x.suspect.map(t=>`<span>${E(t)}</span>`).join('')}</div>`:''}${sms?`<a class="btn sm eodsms" href="${E(sms)}" data-eodsms="${E(x.id)}">Text ${E(nameOf(x.id).split(' ')[0])}</a>`:''}</div>`:''}</div>`}).join('');
 return h}
function renderEod(view){const S=D().S;let host=null,before=null;const pk=document.querySelector('section[data-view="packages"]');
 if(pk){if(view!=='packages')return;host=pk;before=null}else{if(view!=='log')return;host=document.getElementById('scanCard')&&document.getElementById('scanCard').parentNode;before=document.getElementById('scanCard')}
 if(!host)return;let el=document.getElementById('eodCard');
 if(!el){el=document.createElement('div');el.id='eodCard';el.className='card eodcard';el.style.marginBottom='12px';if(pk){const sc=document.getElementById('scanCard');if(sc&&sc.parentNode===pk)sc.after(el);else pk.appendChild(el)}else host.insertBefore(el,before)}
 if(el.contains(document.activeElement)&&document.activeElement.id==='eodDate')return;
 el.innerHTML=eodHtml();const di=document.getElementById('eodDate');if(di)di.onchange=()=>{pick=di.value||'';di.blur();renderEod(D().view)}}
// ---------- Profit goal tracker ----------
function goalData(){const t=D().today(),m0=t.slice(0,7)+'-01',st=D().periodStats(m0,t),goal=+(D().R().goal)||10000,profit=+st.profit||0;
 const [y,mo]=t.split('-').map(Number),dim=new Date(y,mo,0).getDate(),day=+t.slice(8,10),left=dim-day;
 const per=left>0?Math.max(0,(goal-profit)/left):0,pace=day?profit/day*dim:0;
 const daily=[];for(let i=1;i<=day;i++){const dt=t.slice(0,8)+String(i).padStart(2,'0');daily.push(+D().periodStats(dt,dt).profit||0)}
 return{goal,profit,dim,day,left,per,pace,daily,pct:goal>0?Math.min(1,Math.max(0,profit/goal)):0}}
function spark(v){if(v.length<2)return'';const W=300,H=38,mx=Math.max(1,...v),mn=Math.min(0,...v),sx=W/(v.length-1),y=x=>H-3-(x-mn)/(mx-mn||1)*(H-6);
 const pts=v.map((x,i)=>`${(i*sx).toFixed(1)},${y(x).toFixed(1)}`).join(' ');
 return`<svg class="eodspark" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-label="Daily profit this month" role="img"><defs><linearGradient id="eodg" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#f3d77a" stop-opacity=".35"/><stop offset="1" stop-color="#f3d77a" stop-opacity="0"/></linearGradient></defs><polygon points="0,${H} ${pts} ${W},${H}" fill="url(#eodg)"/><polyline points="${pts}" fill="none" stroke="#f3d77a" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/></svg>`}
function renderGoal(view){if(view!=='home')return;const home=document.querySelector('section[data-view="home"]');if(!home)return;
 let el=document.getElementById('eodGoal');if(!el){el=document.createElement('div');el.id='eodGoal';el.className='eodgoal';const ex=home.querySelector('.exec');if(ex)ex.after(el);else home.appendChild(el)}
 const g=goalData(),M=D().money,hit=g.profit>=g.goal,mon=D().parse(D().today()).toLocaleDateString('en-US',{month:'long'});
 el.innerHTML=`<span class="eodgk">${mon.toUpperCase()} GOAL</span>
 <div class="eodgrow"><span class="eodgbig">${M(g.profit)}</span><span class="eodgof">of ${M(g.goal)} · ${Math.round(g.pct*100)}%</span></div>
 <div class="eodbar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(g.pct*100)}"><i style="width:${(g.pct*100).toFixed(1)}%"></i></div>
 <div class="eodgfacts">${hit?`<div><b>Goal hit 🎉</b><span>${M(g.profit-g.goal)} over</span></div>`:`<div><b id="eodPer">${M(g.per)}</b><span>a day needed for the last ${g.left} day${g.left===1?'':'s'}</span></div>`}<div><b id="eodPace">${M(g.pace)}</b><span>on pace for this month</span></div></div>
 ${spark(g.daily)}
 <p class="note" style="margin:6px 0 0;font-size:12px">${S0().owner?'Change the goal in <a href="#money">Money → Rates</a>.':'Goal set by Konnor.'}</p>`}
const S0=()=>D().S;
function render(view){try{if(!D()||!D().S||!D().S.loaded)return;addCss();renderEod(view);renderGoal(view)}catch(e){console.error('eod',e)}}
function alertsFn(){try{const out=[];if(!D()||!D().S||!D().S.loaded||phx()<18)return out;const t=D().today();
 reconcile(t).filter(x=>x.short).forEach(x=>out.push({cat:'Drivers',hot:true,html:`<strong>${D().esc(nameOf(x.id))}</strong> has ${x.short} package${x.short>1?'s':''} unaccounted for today. <a href="#${document.querySelector('section[data-view="packages"]')?'packages':'log'}">Check</a>`}));return out}catch(e){console.error('eod',e);return[]}}
(window.DA_RENDER=window.DA_RENDER||[]).push(render);(window.DA_ALERTS=window.DA_ALERTS||[]).push(alertsFn);
function boot(){try{if(window.DA&&D().S&&D().S.loaded){render(D().view);D().alertsRefresh()}}catch(e){}}
if(document.readyState==='complete')boot();else addEventListener('load',boot);
window.DA_EOD={reconcile,goalData,defDay};
})();

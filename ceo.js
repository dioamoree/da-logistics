// CEO tools for Konnor and Bryan: morning briefing + shared tasks (Home), decision log (Team),
// cash forecast + partner split (Money → Cash). Reads app data through window.DA.
// Tasks and decisions live in their own collections (tasks/, decisions/), which this file listens to itself.
(function(){
'use strict';
const D=()=>window.DA;
const FS='https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
const T={tasks:[],decisions:[],ready:false};let started=false,fb=null;
const css=`
.ceocard{animation:ceoIn .35s cubic-bezier(.2,.8,.2,1) both}
@keyframes ceoIn{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}
.ceocard .btn:active,.ceobtn:active,.ceochk:active{transform:scale(.97)}
.ceohead{display:flex;justify-content:space-between;align-items:center;gap:8px}
.ceohead h3{margin:0}
.ceok{font-size:11px;font-weight:800;letter-spacing:.14em;color:#e3c25a}
.ceobrief{position:relative;overflow:hidden;border-radius:20px;padding:14px 16px;margin:0 0 12px;border:1px solid rgba(212,175,55,.45);background:radial-gradient(120% 110% at 100% 0,rgba(243,215,122,.16),transparent 55%),linear-gradient(160deg,#1a150b,#0c0b08)}
.ceobrief .ceodate{font:700 20px/1.15 'Space Grotesk',sans-serif;color:#f6e7b0;margin:2px 0 0}
.ceotog{border:1px solid rgba(212,175,55,.35);background:transparent;color:#e3c25a;border-radius:99px;padding:6px 12px;font:600 12px/1 inherit;cursor:pointer;transition:transform .12s}
.ceogrid{display:grid;grid-template-columns:repeat(2,1fr);gap:8px;margin-top:12px}
.ceogrid a,.ceogrid div{display:block;text-decoration:none;color:inherit;padding:10px 12px;border-radius:14px;border:1px solid var(--line);background:rgba(255,255,255,.03);transition:border-color .2s,transform .12s}
.ceogrid a:active{transform:scale(.97)}
.ceogrid b{display:block;font:700 22px/1.1 'Space Grotesk',sans-serif;color:var(--gold)}
.ceogrid b.bad{color:var(--bad,#ff8a80)}.ceogrid b.ok{color:#8fe3a8}
.ceogrid span{font-size:12px;color:var(--soft)}
.ceowho{margin:10px 0 0;font-size:13px;color:var(--soft)}.ceowho strong{color:var(--ink)}
.ceobrief.min .ceogrid,.ceobrief.min .ceowho{display:none}
.ceoadd{display:grid;grid-template-columns:1fr;gap:8px;margin:10px 0}
.ceoadd .ceorow{display:flex;gap:8px;flex-wrap:wrap}
.ceoadd input,.ceoadd select,.ceoadd textarea{margin:0;min-width:0}
.ceoadd .ceorow>*{flex:1 1 120px}
.ceotask{display:flex;gap:10px;align-items:flex-start;padding:10px 0;border-top:1px solid var(--line)}
.ceotask:first-child{border-top:0}
.ceochk{flex:none;width:26px;height:26px;border-radius:8px;border:2px solid rgba(212,175,55,.6);background:transparent;cursor:pointer;display:grid;place-items:center;color:#0b0b0b;transition:transform .12s,background .2s}
.ceochk.on{background:linear-gradient(160deg,#f3d77a,#c9a227);border-color:transparent}
.ceotask .ceot{flex:1;min-width:0}.ceotask .ceot b{display:block;word-break:break-word}
.ceotask small{display:block;font-size:12px;color:var(--soft)}
.ceotask.over small .due{color:var(--bad,#ff8a80);font-weight:700}
.ceotask.done b{text-decoration:line-through;opacity:.6}
.ceox{flex:none;border:1px solid var(--line);background:transparent;color:var(--soft);border-radius:10px;min-height:32px;padding:0 10px;cursor:pointer;font:600 12px/1 inherit}
.ceox.sure{color:var(--bad,#ff8a80);border-color:var(--bad,#ff8a80)}
.ceopill{display:inline-block;font-size:11px;font-weight:700;padding:2px 8px;border-radius:99px;border:1px solid rgba(212,175,55,.35);color:#f3d77a;margin-right:4px}
.ceodec{padding:10px 0;border-top:1px solid var(--line)}.ceodec:first-child{border-top:0}
.ceodec b{display:block}.ceodec p{margin:4px 0 0;font-size:14px;color:var(--ink);white-space:pre-wrap;word-break:break-word}
.ceodec small{font-size:12px;color:var(--soft)}
.ceobars{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;align-items:end;height:130px;margin:12px 0 6px}
.ceobars div{display:flex;flex-direction:column;align-items:center;justify-content:flex-end;gap:4px;height:100%}
.ceobars i{display:block;width:100%;max-width:44px;border-radius:8px 8px 3px 3px;transform-origin:bottom;animation:ceoGrow .7s cubic-bezier(.2,.8,.2,1) both}
.ceobars i.pos{background:linear-gradient(180deg,#f3d77a,#b8901f)}.ceobars i.neg{background:linear-gradient(180deg,#ff8a80,#a8443c)}
.ceobars em{font-style:normal;font-size:11px;font-weight:700;color:#f3d77a}.ceobars small{font-size:11px;color:var(--soft)}
@keyframes ceoGrow{from{transform:scaleY(0)}to{transform:scaleY(1)}}
.ceotbl{width:100%;border-collapse:collapse;font-size:13px}.ceotbl th,.ceotbl td{padding:7px 4px;border-top:1px solid var(--line);text-align:right}
.ceotbl th:first-child,.ceotbl td:first-child{text-align:left}.ceotbl thead th{border-top:0;color:var(--soft);font-weight:600;font-size:12px}
.ceosplit{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:10px}
.ceosplit div{padding:12px;border-radius:14px;border:1px solid var(--line);background:rgba(255,255,255,.03)}
.ceosplit span{display:block;font-size:12px;color:var(--soft)}.ceosplit b{display:block;font:700 22px/1.15 'Space Grotesk',sans-serif;color:#f6e7b0}
.ceosplit small{display:block;font-size:12px;color:var(--soft);margin-top:4px}
.ceonote{font-size:12px;color:var(--soft);margin:8px 0 0}
@media (prefers-reduced-motion:reduce){.ceocard,.ceobars i{animation:none}}
`;
function addCss(){if(document.getElementById('ceoCss'))return;const s=document.createElement('style');s.id='ceoCss';s.textContent=css;document.head.appendChild(s)}
const me=()=>{try{return /bryan/i.test((D().user||{}).email||'')?'bryan':'konnor'}catch(e){return'konnor'}};
const NM={konnor:'Konnor',bryan:'Bryan'};
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,7);
const phxNow=()=>{try{return new Date(new Date().toLocaleString('en-US',{timeZone:'America/Phoenix'}))}catch(e){return new Date()}};
const monday=s=>{const d=D().parse(s),w=(d.getDay()+6)%7;return D().addDays(s,-w)};
const lsGet=(k,d)=>{try{const v=localStorage.getItem(k);return v==null?d:v}catch(e){return d}},lsSet=(k,v)=>{try{localStorage.setItem(k,v)}catch(e){}};

// ---------- listen to tasks/ and decisions/ ----------
async function listen(){if(started)return;const S=D()&&D().S;if(!S||!S.loaded||!S.owner&&!(D().user&&D().user.email))return;started=true;
 try{fb=await import(FS);const fs=fb.getFirestore();
  ['tasks','decisions'].forEach(c=>fb.onSnapshot(fb.collection(fs,c),q=>{T[c]=q.docs.map(d=>({id:d.id,...d.data()}));T.ready=true;rerender()},()=>{}))}catch(e){console.error('ceo',e);started=false}}
function rerender(){try{const v=D().view;render(v);D().alertsRefresh&&D().alertsRefresh()}catch(e){}}

// ---------- 1. Morning briefing ----------
function briefData(){const S=D().S,t=D().today(),y=D().addDays(t,-1),w0=monday(t);
 const work=(S.schedule||[]).filter(x=>x.date===t&&x.reply==='yes'&&x.driverId).map(x=>(S.drivers.find(d=>d.id===x.driverId)||{}).name).filter(Boolean);
 const ir=(S.intake||[]).find(x=>x.id===t),pk=ir&&ir.pk?Object.values(ir.pk).filter(Boolean):[];
 const openUnd=(S.undeliv||[]).filter(x=>(x.status||'open')==='open').length,tk=tasksFor(me()).filter(x=>x.due&&x.due<=t).length;
 let yp=0,wp=0;try{yp=D().periodStats(y,y).profit}catch(e){}try{wp=D().periodStats(w0,t).profit}catch(e){}
 return{t,work,rec:pk.length,asg:pk.filter(v=>v.d).length,openUnd,tk,yp,wp}}
function briefHtml(){const B=briefData(),min=lsGet('ceo:brief','')==='min',M=D().money,E=D().esc;
 const day=D().parse(B.t).toLocaleDateString('en-US',{weekday:'long',month:'long',day:'numeric'});
 return`<div class="ceobrief ceocard${min?' min':''}" id="ceoBrief"><div class="ceohead"><div><span class="ceok">${E(NM[me()].toUpperCase())}'S BRIEFING</span><div class="ceodate">${E(day)}</div></div><button type="button" class="ceotog" data-ceobrief aria-expanded="${!min}">${min?'Show':'Hide'}</button></div>
 <div class="ceogrid"><a href="#log"><b>${B.work.length}</b><span>working today</span></a><a href="#packages"><b>${B.asg}/${B.rec}</b><span>packages assigned / received</span></a>
 <a href="#log"><b class="${B.openUnd?'bad':'ok'}">${B.openUnd}</b><span>open problem${B.openUnd===1?'':'s'}</span></a><a href="#home" data-ceojump="ceoTasks"><b class="${B.tk?'bad':''}">${B.tk}</b><span>your tasks due</span></a>
 <div><b class="${B.yp<0?'bad':''}">${M(B.yp)}</b><span>yesterday's profit</span></div><div><b class="${B.wp<0?'bad':''}">${M(B.wp)}</b><span>this week so far</span></div></div>
 <p class="ceowho">${B.work.length?'On the road: <strong>'+B.work.map(n=>E(n.split(' ')[0])).join(', ')+'</strong>':'Nobody has said Yes for today yet.'}</p></div>`}

// ---------- 2. Tasks ----------
const openTasks=()=>T.tasks.filter(x=>!x.done);
const tasksFor=who=>openTasks().filter(x=>x.owner===who);
let taskShowDone=false;
function tasksHtml(){const t=D().today(),E=D().esc,who=me(),L=(taskShowDone?T.tasks:openTasks()).slice().sort((a,b)=>(a.done-b.done)||((b.owner===who)-(a.owner===who))||((a.due||'9999').localeCompare(b.due||'9999'))||(a.at||0)-(b.at||0));
 const row=x=>{const over=!x.done&&x.due&&x.due<t,today=!x.done&&x.due===t;return`<div class="ceotask${over?' over':''}${x.done?' done':''}"><button type="button" class="ceochk${x.done?' on':''}" data-ceodone="${E(x.id)}" aria-label="${x.done?'Mark not done':'Mark done'}: ${E(x.title)}">${x.done?'✓':''}</button>
  <div class="ceot"><b>${E(x.title)}</b><small><span class="ceopill">${E(NM[x.owner]||x.owner)}</span>${x.due?`<span class="due">${over?'Overdue · ':today?'Due today · ':'Due '}${E(D().nice(x.due))}</span>`:''}${x.createdBy&&x.createdBy!==x.owner?` · from ${E(NM[x.createdBy]||x.createdBy)}`:''}</small></div>
  <button type="button" class="ceox" data-ceodel="${E(x.id)}" aria-label="Delete ${E(x.title)}">Delete</button></div>`};
 return`<div class="card ceocard" id="ceoTasks" style="margin-bottom:12px"><div class="ceohead"><h3>Tasks</h3><span class="note">${tasksFor(who).length} yours · ${openTasks().length} open</span></div>
 <div class="ceoadd"><input type="text" id="ceoTT" maxlength="140" placeholder="New task, e.g. Call Asma about chargebacks"><div class="ceorow"><select id="ceoTO" aria-label="Who"><option value="konnor" ${who==='konnor'?'selected':''}>Konnor</option><option value="bryan" ${who==='bryan'?'selected':''}>Bryan</option></select><input type="date" id="ceoTD" aria-label="Due date"><button type="button" class="btn sm" data-ceoadd>Add task</button></div></div>
 <div>${L.map(row).join('')||'<p class="muted" style="margin:6px 0 0">No open tasks. Nice.</p>'}</div>
 ${T.tasks.some(x=>x.done)?`<button type="button" class="btn ghost sm" data-ceoshowdone style="margin-top:8px">${taskShowDone?'Hide finished':'Show finished'}</button>`:''}</div>`}

// ---------- 3. Decisions ----------
let decQ='';
function decHtml(){const E=D().esc,q=decQ.trim().toLowerCase(),L=T.decisions.slice().sort((a,b)=>(b.at||0)-(a.at||0)).filter(x=>!q||[x.title,x.why,x.tags].join(' ').toLowerCase().includes(q));
 return`<div class="card ceocard" id="ceoDec" style="margin:16px 0 12px"><div class="ceohead"><h3>Decisions</h3><span class="note">${T.decisions.length} logged</span></div>
 <p class="note" style="margin:4px 0 0">Write down big calls and why, so you two stay on the same page.</p>
 <div class="ceoadd"><input type="text" id="ceoDT" maxlength="140" placeholder="Decision, e.g. Raise driver rate to $0.85"><textarea id="ceoDW" maxlength="1000" rows="2" placeholder="Why?"></textarea><div class="ceorow"><input type="text" id="ceoDG" maxlength="60" placeholder="Tags (optional), e.g. pay, drivers"><button type="button" class="btn sm" data-ceodec>Log decision</button></div></div>
 ${T.decisions.length>3?`<input type="search" id="ceoDQ" placeholder="Search decisions" value="${E(decQ)}" style="margin:0 0 8px">`:''}
 <div>${L.map(x=>`<div class="ceodec"><b>${E(x.title)}</b>${x.why?`<p>${E(x.why)}</p>`:''}<small>${E(NM[x.by]||x.by||'')} · ${E(x.at?new Date(x.at).toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'America/Phoenix'}):'')}${x.tags?' · '+String(x.tags).split(',').map(s=>s.trim()).filter(Boolean).map(s=>`<span class="ceopill">${E(s)}</span>`).join(''):''}</small></div>`).join('')||`<p class="muted" style="margin:6px 0 0">${q?'No matches.':'No decisions logged yet.'}</p>`}</div></div>`}

// ---------- 4. Cash forecast ----------
function revOf(d){const r=D().ratesOn(d.date);return(+d.packages||0)*((d.rate!=null&&d.rate!=='')?+d.rate:+r.clientRate||0)}
const isOwn=d=>d.driver===D().OWNERS;
function invPaid(acct,w){const S=D().S,id=encodeURIComponent(acct+'|'+w).replace(/[%.]/g,'_'),i=(S.invoices||[]).find(x=>x.id===id);return!!(i&&(i.paidOn||i.paid||i.status==='paid'))}
function forecast(){const S=D().S,t=D().today(),w0=monday(t),days=+(S.invDays>=0?S.invDays:7);
 const weeks=[0,1,2,3].map(i=>{const ws=D().addDays(w0,7*i);return{ws,we:D().addDays(ws,6),inKnown:0,inProj:0,outPay:0,outRec:0,outExp:0}});
 // money in already earned but not paid: each account-week is due days after the week ends
 const owed={};S.deliveries.filter(d=>d.account&&d.date<=t).forEach(d=>{const w=monday(d.date),k=d.account+'|'+w;if(invPaid(d.account,w))return;(owed[k]=owed[k]||{a:d.account,w,v:0}).v+=revOf(d)});
 let pastDue=0;Object.values(owed).forEach(o=>{const due=D().addDays(o.w,6+days);const wk=weeks.find(x=>due>=x.ws&&due<=x.we);if(wk)wk.inKnown+=o.v;else if(due<w0)pastDue+=o.v});
 weeks[0].inKnown+=pastDue;
 // recent weekly averages (last 4 full weeks)
 let rev4=0,pay4=0,exp4=0;for(let i=1;i<=4;i++){const a=D().addDays(w0,-7*i),b=D().addDays(a,6);let st;try{st=D().periodStats(a,b)}catch(e){st={}}rev4+=(+st.rev||0);pay4+=(+st.payroll||0);exp4+=(+st.exp||0)+(+st.hr||0)}
 const avgRev=rev4/4,avgPay=pay4/4,avgExp=exp4/4;
 // weeks 3–4 get projected income for work not yet done (the week it's earned + payment lag)
 weeks.forEach((w,i)=>{const earnedWeek=D().addDays(w.ws,-(7+days));if(earnedWeek>=w0)w.inProj=avgRev});
 // payroll: paid each Friday for the week before
 weeks.forEach((w,i)=>{if(i===0){let st;try{st=D().periodStats(D().addDays(w0,-7),D().addDays(w0,-1))}catch(e){st={}}w.outPay=+st.payroll||0}else if(i===1){let st;try{st=D().periodStats(w0,t)}catch(e){st={}}const sofar=+st.payroll||0,dIn=(D().parse(t)-D().parse(w0))/864e5+1;w.outPay=Math.max(sofar,dIn>0?sofar/dIn*7:0)}else w.outPay=avgPay;w.outExp=avgExp});
 let recOwed=0;(S.recstats||[]).forEach(r=>{try{const j=r.json?JSON.parse(r.json):r;recOwed+=+j.owed||0}catch(e){}});weeks[0].outRec=recOwed;
 let bal=0;weeks.forEach(w=>{w.in=w.inKnown+w.inProj;w.out=w.outPay+w.outRec+w.outExp;w.net=w.in-w.out;bal+=w.net;w.bal=bal});
 return{weeks,avgRev,avgPay,avgExp,pastDue,recOwed}}
function forecastHtml(){const F=forecast(),M=D().money,E=D().esc,mx=Math.max(1,...F.weeks.map(w=>Math.abs(w.net)));
 const lbl=w=>D().nice(w.ws);
 return`<div class="card ceocard" id="ceoFc" style="margin-bottom:12px"><div class="ceohead"><h3>Cash forecast</h3><span class="note">next 4 weeks · estimate</span></div>
 <div class="ceobars" role="img" aria-label="Net cash by week">${F.weeks.map((w,i)=>`<div><em>${M(w.net).replace('.00','')}</em><i class="${w.net<0?'neg':'pos'}" style="height:${Math.max(6,Math.abs(w.net)/mx*90)}px;animation-delay:${i*70}ms"></i><small>${E(lbl(w))}</small></div>`).join('')}</div>
 <div class="scroll"><table class="ceotbl"><thead><tr><th>Week of</th><th>In</th><th>Out</th><th>Net</th><th>Running</th></tr></thead><tbody>
 ${F.weeks.map(w=>`<tr><td>${E(lbl(w))}</td><td>${M(w.in)}</td><td>${M(w.out)}</td><td style="color:${w.net<0?'var(--bad,#ff8a80)':'#8fe3a8'}">${M(w.net)}</td><td>${M(w.bal)}</td></tr>`).join('')}</tbody></table></div>
 <p class="ceonote">Estimate. <b>In</b> = client invoices not marked paid, landing ${F.weeks?'':''}after each week ends plus your invoice terms${F.pastDue?` (${M(F.pastDue)} already past due, counted this week)`:''}, then about ${M(F.avgRev)} a week based on the last 4 weeks. <b>Out</b> = driver pay each Friday (about ${M(F.avgPay)} a week), recruiter pay owed now (${M(F.recOwed)}), and other costs (about ${M(F.avgExp)} a week).</p></div>`}

// ---------- 5. Partner split ----------
function splitHtml(){const M=D().money,E=D().esc,t=D().today(),m0=t.slice(0,7)+'-01';let a={},b={};try{a=D().periodStats(m0,t)}catch(e){}try{b=D().periodStats('2000-01-01',t)}catch(e){}
 const S=D().S,share=+(D().ratesOn(t).konnorShare)||.5;
 const kPaid=(S.expenses||[]).filter(x=>/konnor/i.test(x.paidBy||'')).reduce((s,x)=>s+(+x.amount||0),0),bPaid=(S.expenses||[]).filter(x=>/bryan/i.test(x.paidBy||'')).reduce((s,x)=>s+(+x.amount||0),0);
 const box=(n,v,sub)=>`<div><span>${E(n)}</span><b>${M(v)}</b><small>${sub}</small></div>`;
 return`<div class="card ceocard" id="ceoSplit" style="margin-bottom:12px"><div class="ceohead"><h3>Partner split</h3><span class="note">${Math.round(share*100)}/${Math.round((1-share)*100)} Konnor/Bryan</span></div>
 <p class="ceok" style="margin:12px 0 0">THIS MONTH</p>
 <div class="ceosplit">${box('Konnor',+a.kp||0,`${M(+a.k||0)} share${a.tr?` + ${M(a.tr)} payback`:''}`)}${box('Bryan',+a.bp||0,`${M(+a.b||0)} share${a.tr?` − ${M(a.tr)} payback`:''}`)}</div>
 <p class="ceonote">Profit this month ${M(+a.profit||0)}.${a.tr?` Bryan's half of shared costs Konnor paid: ${M(a.tr)}.`:''}</p>
 <p class="ceok" style="margin:14px 0 0">ALL TIME</p>
 <div class="ceosplit">${box('Konnor',+b.kp||0,`${M(+b.k||0)} share${b.tr?` + ${M(b.tr)} payback`:''}`)}${box('Bryan',+b.bp||0,`${M(+b.b||0)} share${b.tr?` − ${M(b.tr)} payback`:''}`)}</div>
 <p class="ceonote">All-time profit ${M(+b.profit||0)}. Bryan owes Konnor ${M(+b.tr||0)} for shared costs.${kPaid||bPaid?` Expenses marked paid by Konnor: ${M(kPaid)}, by Bryan: ${M(bPaid)}.`:''} Read-only. Change payback items in Money → Payback.</p></div>`}

// Keep half-typed text when the app redraws.
const DRAFT={};const KEEP=['ceoTT','ceoTO','ceoTD','ceoDT','ceoDW','ceoDG'];
['input','change'].forEach(ev=>document.addEventListener(ev,e=>{const t=e.target;if(t&&KEEP.includes(t.id))DRAFT[t.id]=t.value},true));
function restore(){KEEP.forEach(k=>{const el=document.getElementById(k);if(el&&DRAFT[k]!=null)el.value=DRAFT[k]})}
const clearDraft=ks=>ks.forEach(k=>{delete DRAFT[k]});
// ---------- placing cards ----------
function place(view){const S=D().S;if(!S||!S.loaded)return;addCss();
 const sec=v=>document.querySelector(`section[data-view="${v}"]`);
 if(view==='home'){const h=sec('home');if(!h)return;let w=document.getElementById('ceoHome');if(!w){w=document.createElement('div');w.id='ceoHome';h.insertBefore(w,h.firstChild)}
  if(w.contains(document.activeElement)&&/INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName))return;w.innerHTML=briefHtml()+tasksHtml();restore()}
 if(view==='team'){const tm=sec('team');if(!tm)return;let w=document.getElementById('ceoTeam');if(!w){w=document.createElement('div');w.id='ceoTeam';tm.appendChild(w)}
  if(w.contains(document.activeElement)&&/INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName))return;w.innerHTML=decHtml();restore();const q=document.getElementById('ceoDQ');if(q)q.oninput=()=>{decQ=q.value;const p=q.selectionStart;q.blur();place('team');const n=document.getElementById('ceoDQ');if(n){n.focus();n.setSelectionRange(p,p)}}}
 if(view==='money'){const mj=document.getElementById('mJump');if(mj&&!mj.querySelector('[data-jump="ceoCash"]')){const a=document.createElement('a');a.href='#money';a.dataset.jump='ceoCash';a.textContent='Cash';const ins=mj.querySelector('[data-jump="insCard"]');ins?ins.after(a):mj.appendChild(a)}
  let p=document.getElementById('ceoCashTab');if(!p){const ref=document.querySelector('.mtab[data-tab="insCard"]')||document.querySelector('.mtab');if(!ref)return;p=document.createElement('div');p.className='mtab';p.dataset.tab='ceoCash';p.id='ceoCashTab';p.innerHTML='<div id="ceoCash"></div>';ref.after(p)}
  document.getElementById('ceoCash').innerHTML=forecastHtml()+splitHtml()}}
function render(view){try{listen();place(view)}catch(e){console.error('ceo',e)}}

// ---------- actions ----------
document.addEventListener('click',async e=>{const b=e.target.closest('[data-ceobrief],[data-ceoadd],[data-ceodone],[data-ceodel],[data-ceoshowdone],[data-ceodec],[data-ceojump]');if(!b)return;
 try{
 if(b.dataset.ceojump){e.preventDefault();const t=document.getElementById(b.dataset.ceojump);if(t)t.scrollIntoView({behavior:'smooth',block:'start'});return}
 if(b.dataset.ceobrief!=null){lsSet('ceo:brief',lsGet('ceo:brief','')==='min'?'':'min');place('home');return}
 if(b.dataset.ceoshowdone!=null){taskShowDone=!taskShowDone;place('home');return}
 if(b.dataset.ceoadd!=null){const ti=document.getElementById('ceoTT'),title=(ti.value||'').trim().slice(0,140);if(!title){D().toast('Type the task first');ti.focus();return}
  const id=uid(),v={id,title,owner:document.getElementById('ceoTO').value,due:document.getElementById('ceoTD').value||'',done:false,doneAt:0,createdBy:me(),at:Date.now(),note:''};
  b.disabled=true;if(await D().save('tasks/'+id,v)){T.tasks=[...T.tasks.filter(x=>x.id!==id),v];ti.value='';document.getElementById('ceoTD').value='';clearDraft(['ceoTT','ceoTD']);D().toast('Added task for '+NM[v.owner])}b.disabled=false;ti.blur();place('home');D().alertsRefresh&&D().alertsRefresh();return}
 if(b.dataset.ceodone){const x=T.tasks.find(y=>y.id===b.dataset.ceodone);if(!x)return;const v={...x,done:!x.done,doneAt:x.done?0:Date.now()};if(await D().save('tasks/'+x.id,v)){T.tasks=T.tasks.map(y=>y.id===x.id?v:y);if(v.done)D().toast('Marked done ✓')}place('home');D().alertsRefresh&&D().alertsRefresh();return}
 if(b.dataset.ceodel){if(b.dataset.sure!=='1'){b.dataset.sure='1';b.textContent='Tap again';b.classList.add('sure');setTimeout(()=>{if(b.isConnected){b.dataset.sure='';b.textContent='Delete';b.classList.remove('sure')}},2500);return}
  const id=b.dataset.ceodel;if(await D().del('tasks/'+id)){T.tasks=T.tasks.filter(y=>y.id!==id)}place('home');D().alertsRefresh&&D().alertsRefresh();return}
 if(b.dataset.ceodec!=null){const ti=document.getElementById('ceoDT'),title=(ti.value||'').trim().slice(0,140);if(!title){D().toast('Type the decision first');ti.focus();return}
  const id=uid(),v={id,title,why:(document.getElementById('ceoDW').value||'').trim().slice(0,1000),tags:(document.getElementById('ceoDG').value||'').trim().slice(0,60),by:me(),at:Date.now()};
  b.disabled=true;if(await D().save('decisions/'+id,v)){T.decisions=[...T.decisions.filter(x=>x.id!==id),v];['ceoDT','ceoDW','ceoDG'].forEach(k=>{const el=document.getElementById(k);if(el)el.value=''});clearDraft(['ceoDT','ceoDW','ceoDG']);D().toast('Added decision')}b.disabled=false;ti.blur();place('team');return}
 }catch(err){console.error('ceo',err)}});

// ---------- alerts: my overdue / due-today tasks ----------
function alertsFn(){try{const t=D().today(),E=D().esc,out=[];tasksFor(me()).forEach(x=>{if(x.due&&x.due<=t)out.push({cat:'Money',hot:x.due<t,html:`<strong>Task ${x.due<t?'overdue':'due today'}:</strong> ${E(x.title)}${x.createdBy&&x.createdBy!==me()?' (from '+E(NM[x.createdBy])+')':''}. <a href="#home">Open tasks</a>`})});return out}catch(e){return[]}}
(window.DA_RENDER=window.DA_RENDER||[]).push(render);
(window.DA_ALERTS=window.DA_ALERTS||[]).push(alertsFn);
function boot(){try{if(window.DA&&D().S&&D().S.loaded){render(D().view)}}catch(e){}}
if(document.readyState==='complete')boot();else addEventListener('load',boot);
window.DA_CEO={forecast,briefData,T};
})();

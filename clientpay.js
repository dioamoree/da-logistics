// Client payments (CEO app, Payroll page + a "Client owes" line on Home). Tracks what the business is paid by its client(s) and what's still owed.
// Billed: the app's own client invoices (DA.invList: one per account per Mon–Sun week = packages × client rate, same-address packages at their
//   rate, minus chargebacks). Paid: an invoice's own "Mark paid" amount (received) plus the payments Konnor records here, applied oldest week first
//   within that account. Partial payments are fine; anything paid beyond what's billed shows as a credit.
// Who pays (optional): settings/payers {id,list:[{name,from,day?,next?}]}. day = weekday they pay (0 Sun..6 Sat), next = no payment expected before this date. Each client pays for every delivery from their date until the next client's date,
//   whatever account it ran under, and gets one balance. With no list, balances stay per account as before.
// Tracking only. Nothing here changes driver pay, chargebacks, fines or profit. An invoice's Paid status stays the manual "Mark paid" on Money ->
//   Client invoices, because marking an invoice paid also settles its failed packages (which chargebacks and driver fines count).
// Data: clientpay/{id} {id,date,account,amount,method,note,by,at}. Owner-only writes (rules), team read.
(function(){'use strict';
const A=()=>window.DA;
const METH=[['ach','Direct deposit / ACH'],['zelle','Zelle'],['check','Check'],['other','Other']],MN=Object.fromEntries(METH);
const X={pays:[],loaded:false,unsub:null,show:'open',edit:'',open:false,msg:'',popen:false,pmsg:'',pedit:''};
const cents=v=>Math.round((+v+Number.EPSILON)*100)/100||0;
const E=s=>A().esc(s),M=v=>A().money(v),N=d=>A().nice(d);
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,7);
const isDate=v=>/^\d{4}-\d\d-\d\d$/.test(v||'');

function start(){const D=A();if(X.unsub||!D||!D.S||!D.S.loaded||typeof D.watch!=='function')return;
 X.unsub=D.watch('clientpay',L=>{X.pays=L.filter(p=>p&&isDate(p.date)&&p.account);X.loaded=true;try{D.alertsRefresh()}catch(e){}paint()},()=>{X.loaded=true;paint()})}

// ---------- math ----------
// One row per account and week: billed, paid (invoice receipt + recorded payments, oldest first), left, status.
function compute(){const D=A();if(!D||typeof D.invList!=='function')return null;return payers().length?computeClients():computeAccts()}
const payers=()=>{const S=A()&&A().S;return((S&&S.payers)||[]).filter(p=>p&&p.name&&isDate(p.from)).slice().sort((a,b)=>a.from.localeCompare(b.from))};
const same=(a,b)=>String(a||'').trim().toLowerCase()===String(b||'').trim().toLowerCase();
// The client for a date: the latest one that had started. Dates before the first client's start belong to the first client.
const payerOn=(dt,L)=>{let n=L[0].name;L.forEach(p=>{if(p.from<=dt)n=p.name});return n};
const DAYS=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
// When a client should pay for a week ending on `end`: their first payday after it, but never before their next expected payment.
function dueOf(p,end){if(!p||!(p.day>=0&&p.day<=6))return'';let d=A().addDays(end,1);for(let i=0;i<7&&A().parse(d).getDay()!==+p.day;i++)d=A().addDays(d,1);return isDate(p.next)&&p.next>d?p.next:d}
function dueFor(dt,end){const L=payers();return L.length&&dt?dueOf(L.find(p=>p.name===payerOn(dt,L)),end):''}
// Months' totals and the summary shared by both views.
function totals(weeks,acc,inv){const m=A().today().slice(0,7),inM=d=>(d||'').slice(0,7)===m;
 const earnedM=cents(inv.reduce((s,x)=>s+x.days.filter(d=>inM(d.date)).reduce((a,d)=>a+d.amt-d.cb,0),0));
 const recvM=cents(X.pays.filter(p=>inM(p.date)).reduce((s,p)=>s+(+p.amount||0),0)+inv.filter(x=>x.doc&&x.doc.paid&&inM(x.doc.paidOn)).reduce((s,x)=>s+(+x.doc.received||0),0));
 const A2=Object.values(acc),owed=cents(A2.reduce((s,a)=>s+a.owed,0)),due=cents(A2.reduce((s,a)=>s+a.due,0)),over=cents(A2.reduce((s,a)=>s+a.over,0));
 const oldest=weeks.filter(w=>w.left>0.004&&w.st!=='open').sort((a,b)=>a.w.localeCompare(b.w))[0]||null;
 return{weeks,acc:A2,owed,due,over,earnedM,recvM,oldest,credit:cents(A2.reduce((s,a)=>s+a.credit,0))}}
// One balance per client. An invoice (account + week) is split by day when the client changes mid-week.
function computeClients(){const D=A(),t=D.today(),L=payers(),inv=D.invList(),units=[],invLeft={};
 inv.forEach(x=>{const g={};x.days.forEach(d=>{const n=payerOn(d.date,L),u=g[n]||(g[n]={inv:x.id,account:x.account,client:n,w:x.w,end:x.end,due:x.due,first:d.date,last:d.date,amt:0});u.amt+=d.amt-d.cb;if(d.date<u.first)u.first=d.date;if(d.date>u.last)u.last=d.date});
  let got=x.doc&&x.doc.paid?cents(x.doc.received!=null?+x.doc.received:x.total):0;const us=Object.values(g).sort((a,b)=>a.first.localeCompare(b.first));
  us.forEach(u=>{u.billed=cents(u.amt);u.inv0=Math.min(got,Math.max(0,u.billed));got=cents(got-u.inv0);units.push(u)});if(us.length&&got>0)us[us.length-1].inv0=cents(us[us.length-1].inv0+got)});
 units.sort((a,b)=>a.w.localeCompare(b.w)||a.first.localeCompare(b.first)||a.account.localeCompare(b.account));
 const pool={},rec={};L.forEach(p=>{pool[p.name]=0});X.pays.forEach(p=>{const n=payClient(p,L,units);pool[n]=cents((pool[n]||0)+(+p.amount||0))});Object.assign(rec,pool);
 const R={};units.forEach(u=>{let left=cents(Math.max(0,u.billed-u.inv0));const take=Math.min(left,Math.max(0,pool[u.client]));pool[u.client]=cents(pool[u.client]-take);left=cents(left-take);
  invLeft[u.inv]=cents((invLeft[u.inv]||0)+left);
  const k=u.client+'|'+u.w,w=R[k]||(R[k]={id:k,account:u.client,accts:[],w:u.w,end:u.end,due:u.due,billed:0,paid:0,left:0,fromInv:0,fromPay:0});
  if(!w.accts.includes(u.account))w.accts.push(u.account);w.billed=cents(w.billed+u.billed);w.left=cents(w.left+left);w.paid=cents(w.paid+u.inv0+take);w.fromInv=cents(w.fromInv+u.inv0);w.fromPay=cents(w.fromPay+take)});
 const weeks=Object.values(R).map(w=>{const i=L.findIndex(p=>p.name===w.account),nx=L[i+1];
  // The part of the week this client covers
  const due=dueOf(L[i],w.end)||w.due,from=i>0&&L[i].from>w.w?L[i].from:w.w,to=nx&&nx.from<=w.end?D.addDays(nx.from,-1):w.end,done=t>w.end;
  const st=w.left<=0.004?'paid':!done?'open':t>due?'overdue':w.paid>0.004?'part':'unpaid';return{...w,due,from,to,st,part:w.paid>0.004&&w.left>0.004}});
 const acc={};L.forEach(p=>{const W=weeks.filter(w=>w.account===p.name),sum=(f,k)=>cents(W.filter(f).reduce((s,w)=>s+w[k],0));
  acc[p.name]={account:p.name,billed:sum(()=>true,'billed'),paid:sum(()=>true,'paid'),owed:sum(()=>true,'left'),due:sum(w=>w.st!=='open','left'),over:sum(w=>w.st==='overdue','left'),credit:cents(Math.max(0,pool[p.name]||0)),recorded:rec[p.name]||0,next:(W.filter(w=>w.left>0.004&&w.due>=t).sort((a,b)=>a.due.localeCompare(b.due))[0]||{}).due||'',
   oldest:(W.filter(w=>w.left>0.004&&w.st!=='open').sort((a,b)=>a.w.localeCompare(b.w))[0]||{}).from||''}});
 return{...totals(weeks,acc,inv),mode:'client',invLeft}}
// Whose payment: the client's name, or (payments recorded per account before clients were set) the client that account's oldest deliveries belong to.
function payClient(p,L,units){const n=L.find(c=>same(c.name,p.account));if(n)return n.name;const u=units.find(u=>same(u.account,p.account));return u?u.client:payerOn(p.date,L)}
// Overdue money per client, for the bell. null = no client list (alerts stay per invoice).
function overClients(){if(!payers().length)return null;const c=X.loaded&&compute();if(!c)return[];
 return c.acc.filter(a=>a.over>0.004).map(a=>{const W=c.weeks.filter(w=>w.account===a.account&&w.st==='overdue').sort((x,y)=>x.w.localeCompare(y.w));return{name:a.account,over:a.over,from:W[0].from,to:W[W.length-1].to,due:W[0].due,weeks:W.length}})}
function computeAccts(){const D=A(),t=D.today();
 const inv=D.invList(),byA={},payA={};inv.forEach(x=>{(byA[x.account]=byA[x.account]||[]).push(x)});
 X.pays.forEach(p=>{(payA[p.account]=payA[p.account]||[]).push(p)});
 const weeks=[],acc={};
 Object.keys({...byA,...payA}).sort((a,b)=>a.localeCompare(b)).forEach(a=>{
  let pool=cents((payA[a]||[]).reduce((s,p)=>s+(+p.amount||0),0));const recorded=pool;
  const W=(byA[a]||[]).slice().sort((x,y)=>x.w.localeCompare(y.w)).map(x=>{const billed=cents(x.total),inv0=x.doc&&x.doc.paid?cents(x.doc.received!=null?+x.doc.received:billed):0;
   let left=cents(Math.max(0,billed-inv0)),take=Math.min(left,pool);pool=cents(pool-take);const paid=cents(inv0+take);left=cents(Math.max(0,billed-paid));
   const done=t>x.end,st=left<=0.004?'paid':!done?'open':t>x.due?'overdue':paid>0.004?'part':'unpaid';
   return{id:x.id,account:a,w:x.w,end:x.end,due:x.due,pk:x.pk,billed,paid,left,fromInv:inv0,fromPay:cents(take),st,part:paid>0.004&&left>0.004}});
  weeks.push(...W);
  acc[a]={account:a,billed:cents(W.reduce((s,w)=>s+w.billed,0)),paid:cents(W.reduce((s,w)=>s+w.paid,0)),owed:cents(W.reduce((s,w)=>s+w.left,0)),
   due:cents(W.filter(w=>w.st!=='open').reduce((s,w)=>s+w.left,0)),over:cents(W.filter(w=>w.st==='overdue').reduce((s,w)=>s+w.left,0)),credit:pool,recorded,
   oldest:(W.find(w=>w.left>0.004&&w.st!=='open')||{}).w||''}});
 return totals(weeks,acc,inv)}
// Left to pay on one invoice (for the invoice-overdue alert), or null before payments have loaded.
function leftOf(id){const c=X.loaded&&compute();if(!c)return null;if(c.mode==='client')return c.invLeft[id]!=null?c.invLeft[id]:null;const w=c.weeks.find(x=>x.id===id);return w?w.left:null}

// ---------- UI ----------
const SN={paid:'Paid',part:'Partly paid',unpaid:'Unpaid',overdue:'Overdue',open:'This week'},SC={paid:'paid',part:'due',unpaid:'pending',overdue:'overdue',open:'pending'};
function css(){if(document.getElementById('cpCss'))return;const s=document.createElement('style');s.id='cpCss';s.textContent=`
#cpCard .cpacc{display:flex;flex-wrap:wrap;gap:6px;margin:0 0 10px}#cpCard .cpacc span{border:1px solid var(--line);border-radius:99px;padding:4px 10px;font-size:13px}
#cpCard .cpacc b{color:var(--gold)}#cpCard .prow[data-cpweek]{display:block}#cpCard .cpw{display:block;width:100%;min-width:0}
#cpCard .cpw .amt{display:flex;flex-wrap:wrap;justify-content:flex-start;align-items:baseline;gap:2px 10px;margin-top:6px;font-variant-numeric:tabular-nums}#cpCard .cpw .amt b{font-size:18px}
#cpCard .cpform{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px;margin:10px 0 0}#cpCard .cpform .full{grid-column:1/-1}
#cpCard .cpp{display:flex;justify-content:space-between;gap:10px;align-items:center;padding:10px 0;border-top:1px solid var(--line)}
#cpCard .cpp .acts{display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end}#cpCard .cperr{color:var(--bad);margin:6px 0 0}
#cpHome{display:flex;justify-content:space-between;align-items:center;gap:10px;text-decoration:none;color:inherit}#cpHome b{color:var(--gold);font-size:20px}
`;document.head.appendChild(s)}
const ownerOf=p=>{const L=payers();if(!L.length)return p.account;const U=[];A().invList().forEach(x=>x.days.forEach(d=>U.push({account:x.account,client:payerOn(d.date,L),first:d.date})));U.sort((a,b)=>a.first.localeCompare(b.first));return payClient(p,L,U)};
// Who pays you: a short list of clients and the date each one started.
function payersHtml(){const L=payers(),own=!!A().owner,ed=L.find(p=>p.name===X.pedit)||{};if(!own&&!L.length)return'';
 return`<details class="add" id="cpWho" ${X.popen?'open':''}><summary class="btn ghost">Who pays you${L.length?' · '+E(L.map(p=>p.name).join(', ')):''}</summary>
 <p class="note" style="margin:10px 0 4px">Each client pays for every delivery from their start date until the next client starts, whatever account it ran under.</p>
 ${L.map((p,i)=>`<div class="cpp"><div><strong>${E(p.name)}</strong> <span class="note">${i?'from '+E(N(p.from)):L[1]?'until '+E(N(A().addDays(L[1].from,-1))):'all deliveries'}${p.day>=0?' · pays '+DAYS[p.day]+'s':''}${isDate(p.next)&&p.next>=A().today()?' · next '+E(N(p.next)):''}</span></div>${own?`<div class="acts"><button type="button" class="btn ghost sm" data-cpwedit="${E(p.name)}">Edit</button><button type="button" class="btn ghost sm" data-cpwdel="${E(p.name)}">Remove</button></div>`:''}</div>`).join('')||'<p class="note">None yet, so balances are kept per account.</p>'}
 ${own?`<form id="cpWhoForm" class="cpform" novalidate><label>Client name<input id="cpwName" maxlength="60" autocomplete="off" value="${E(ed.name||'')}" ${ed.name?'readonly':''}></label><label>Paying since<input type="date" id="cpwFrom" value="${E(ed.from||'')}"></label>
 <label>Pays on<select id="cpwDay"><option value="">No set day</option>${DAYS.map((d,i)=>`<option value="${i}" ${ed.day===i?'selected':''}>${d}</option>`).join('')}</select></label><label>Next payment (optional)<input type="date" id="cpwNext" value="${E(ed.next||'')}"></label>
 <div class="full row" style="gap:8px"><button class="btn">${ed.name?'Save client':'Add client'}</button>${ed.name?'<button type="button" class="btn ghost" data-cpwcancel>Cancel</button>':''}</div>${X.pmsg?`<p class="cperr full" role="alert">${E(X.pmsg)}</p>`:''}</form>`:''}</details>`}
async function savePayers(L){const S=A().S,old=S.payers||[];S.payers=L;const ok=await A().save('settings/payers',{id:'payers',list:L});if(!ok)S.payers=old;return ok}
async function addPayer(){const D=A();if(!D.owner)return;const name=document.getElementById('cpwName').value.trim(),from=document.getElementById('cpwFrom').value,dv=document.getElementById('cpwDay').value,next=document.getElementById('cpwNext').value,ed=X.pedit,L=payers().filter(p=>p.name!==ed);
 X.popen=true;X.pmsg=!name?'Type the client\'s name.':!isDate(from)?'Pick the first delivery day they pay for.':L.some(p=>same(p.name,name))?name+' is already on the list.':L.some(p=>p.from===from)?'Another client already starts on that day.':'';
 if(X.pmsg){render(true);return}
 const v={name,from};if(dv!=='')v.day=+dv;if(isDate(next))v.next=next;
 if(!await savePayers([...L,v])){X.pmsg='Not saved. Check your connection and try again.';render(true);return}
 X.pedit='';D.toast((ed?'Saved ':'Added ')+name);render(true);try{D.alertsRefresh()}catch(e){}}
async function delPayer(name){const D=A();if(!D.owner)return;X.popen=true;
 // A payment saved under this name would silently move to another client
 if(X.pays.some(p=>same(p.account,name))){X.pmsg=name+' has payments recorded. Edit or delete those first.';render(true);return}
 const old=payers();if(!await savePayers(old.filter(p=>p.name!==name))){X.pmsg='Not saved. Check your connection and try again.';render(true);return}
 X.pmsg='';D.toast('Removed '+name,async()=>{await savePayers(old);render(true)});render(true);try{D.alertsRefresh()}catch(e){}}
function formHtml(c){const D=A(),p=X.edit?X.pays.find(x=>x.id===X.edit):null,acc=[...new Set([...c.acc.map(a=>a.account),...X.pays.map(x=>x.account)])];
 const cl=payers(),v=p||{date:D.today(),account:cl.length?cl[cl.length-1].name:acc.length===1?acc[0]:'',amount:'',method:'ach',note:''},cur=cl.length?(p?ownerOf(p):v.account):'';
 return`<form id="cpForm" class="cpform" novalidate><label>Date received<input type="date" id="cpDate" value="${E(v.date)}" required></label>
 ${cl.length?`<label>Who paid<select id="cpAcct">${cl.map(x=>`<option value="${E(x.name)}" ${x.name===cur?'selected':''}>${E(x.name)}</option>`).join('')}</select></label>`:`<label>Account<input id="cpAcct" list="cpAccts" value="${E(v.account)}" maxlength="80" placeholder="Whose account?" required></label><datalist id="cpAccts">${acc.map(a=>`<option value="${E(a)}">`).join('')}</datalist>`}
 <label>Amount ($)<input type="number" id="cpAmt" step="0.01" min="0.01" max="100000" inputmode="decimal" value="${E(v.amount)}" required></label>
 <label>Method<select id="cpMeth">${METH.map(([k,l])=>`<option value="${k}" ${v.method===k?'selected':''}>${E(l)}</option>`).join('')}</select></label>
 <label class="full">Note<input id="cpNote" maxlength="300" value="${E(v.note||'')}" placeholder="Optional, e.g. check #1042"></label>
 <div class="full row" style="gap:8px"><button class="btn" id="cpSave">${p?'Save changes':'Record payment'}</button>${p?'<button type="button" class="btn ghost" data-cp="cancel">Cancel</button>':''}</div>
 ${X.msg?`<p class="cperr full" role="alert">${E(X.msg)}</p>`:''}</form>`}
function render(force){const D=A(),box=D.section('payroll',{owner:'clientpay'});if(!box)return;css();const c=compute();if(!c){box.innerHTML='';return}
 const own=!!D.owner,t=D.today(),W=c.weeks.filter(w=>X.show==='all'||w.left>0.004).sort((a,b)=>b.w.localeCompare(a.w)||a.account.localeCompare(b.account));
 const P=X.pays.slice().sort((a,b)=>b.date.localeCompare(a.date)||(b.at||0)-(a.at||0));
 const ae=document.activeElement,typing=ae&&ae.closest&&ae.closest('#cpForm,#cpWhoForm');if(typing&&!force)return;const CM=c.mode==='client';
 box.innerHTML=`<div class="card" id="cpCard" style="margin-top:16px"><div class="row" style="justify-content:space-between;align-items:baseline;gap:8px"><h3>Client payments</h3><span class="note">What the client paid and what's left</span></div>
 <div class="kpis" style="margin:10px 0 12px">
  <div class="kpi"><span>Earned this month</span><b>${M(c.earnedM)}</b><span class="note">client revenue after chargebacks</span></div>
  <div class="kpi"><span>Received this month</span><b>${M(c.recvM)}</b><span class="note">payments in</span></div>
  <div class="kpi"><span>Still owed</span><b style="${c.over>0.004?'color:var(--bad)':''}">${M(c.owed)}</b><span class="note">${c.over>0.004?M(c.over)+' overdue':c.owed>c.due+0.004?'incl. '+M(c.owed-c.due)+' this week so far':'nothing overdue'}</span></div>
  <div class="kpi"><span>Oldest unpaid week</span><b>${c.oldest?E(N(c.oldest.from||c.oldest.w)):'None'}</b><span class="note">${c.oldest?E(c.oldest.account)+' · '+M(c.oldest.left)+' left':'all caught up'}</span></div></div>
 ${c.acc.some(a=>a.owed>0.004||a.credit>0.004)?`<div class="cpacc" aria-label="Owed per ${CM?'client':'account'}">${c.acc.filter(a=>a.owed>0.004||a.credit>0.004).map(a=>`<span>${E(a.account)} <b>${M(a.owed)}</b>${a.credit>0.004?' · credit '+M(a.credit):''}${a.next&&!(a.over>0.004)?' · due '+E(N(a.next)):''}</span>`).join('')}</div>`:''}
 ${own?`<details class="add" id="cpAdd" ${X.open||X.edit?'open':''}><summary class="btn ghost">${X.edit?'Edit payment':'+ Record a payment'}</summary>${formHtml(c)}</details>`:'<p class="note">Only Konnor can record client payments.</p>'}
 ${payersHtml()}
 <div class="row" style="justify-content:space-between;align-items:center;margin:14px 0 6px;gap:8px"><h4 style="margin:0">By week</h4><div class="chips" role="group" aria-label="Show weeks"><button type="button" class="chip" data-cpshow="open" aria-pressed="${X.show==='open'}">Not paid</button><button type="button" class="chip" data-cpshow="all" aria-pressed="${X.show==='all'}">All</button></div></div>
 ${W.length?W.map(w=>`<div class="prow${w.st==='overdue'?' late-row':''}" data-cpweek="${E(w.id)}"><div class="cpw"><div><strong>${E(w.account)}</strong> <span class="note">${CM?E(N(w.from))+(w.to!==w.from?' – '+E(N(w.to)):'')+' · '+E(w.accts.join(', ')):E(N(w.w))+' – '+E(N(w.end))}</span>
  <div class="pmeta"><span class="spill st-${SC[w.st==='open'&&w.part?'part':w.st]}"><i class="dot"></i>${w.st==='open'&&w.part?'Partly paid':SN[w.st]}</span><span class="note">${w.st==='open'?'week still running':w.st==='paid'?'paid':'due '+E(N(w.due))}${w.fromInv?' · '+M(w.fromInv)+' marked on invoice':''}</span></div></div>
  <div class="amt"><b>${M(w.left)}</b><span class="note">left of ${M(w.billed)}${w.paid>0.004&&w.left>0.004?' · paid '+M(w.paid):''}</span></div></div></div>`).join(''):`<p class="note">${X.show==='open'?'Nothing owed right now.':'No client invoices yet.'}</p>`}
 <h4 style="margin:16px 0 4px">Payments recorded</h4>
 ${P.length?P.map(p=>`<div class="cpp" data-cppay="${E(p.id)}"><div><strong>${M(+p.amount||0)}</strong> <span class="note">${E(ownerOf(p))} · ${E(N(p.date))} · ${E(MN[p.method]||'Other')}</span>${p.note?`<div class="note">${E(p.note)}</div>`:''}</div>
  ${own?`<div class="acts"><button type="button" class="btn ghost sm" data-cpedit="${E(p.id)}">Edit</button><button type="button" class="btn ghost sm" data-cpdel="${E(p.id)}">Delete</button></div>`:''}</div>`).join(''):`<p class="note">None yet. Record each deposit, Zelle or check as it comes in; it applies to the oldest unpaid week of that ${CM?'client':'account'}.</p>`}
 <p class="note" style="margin:10px 0 0">Tracking only: driver pay and profit don't change. If you already marked an invoice paid with the amount received, don't record it again here.</p></div>`}
// Home: one "Client owes" line.
function renderHome(){const D=A(),box=D.section('home',{owner:'cpay'});if(!box)return;const c=compute();
 if(!c||c.owed<=0.004){box.innerHTML='';return}css();const sec=box.parentNode,first=sec&&sec.querySelector(':scope>.hubsec');if(first&&box.nextElementSibling!==first)sec.insertBefore(box,first);
 box.innerHTML=`<a class="card" id="cpHome" href="#payroll" data-cphome style="margin:0 0 12px;${c.over>0.004?'border-color:rgba(255,138,128,.45)':''}"><span><span class="dx-kicker">Client owes</span><br><span class="note">${c.mode==='client'?E(c.acc.filter(a=>a.owed>0.004).map(a=>a.account+' '+M(a.owed)).join(' · '))+'<br>':''}${c.over>0.004?M(c.over)+' overdue · ':''}${c.oldest?'oldest unpaid week '+E(N(c.oldest.from||c.oldest.w)):'this week so far'}</span></span><b>${M(c.owed)}</b></a>`}
function paint(){try{const D=A();if(!D||!D.S||!D.S.loaded)return;start();if(!X.loaded)return;const v=D.view;if(v==='payroll')render();if(v==='hub')renderHome()}catch(e){console.error('clientpay',e)}}

// ---------- writes (owner only; the rules enforce it too) ----------
function readForm(){const g=id=>document.getElementById(id),date=g('cpDate').value,account=g('cpAcct').value.trim(),raw=g('cpAmt').value.trim(),method=g('cpMeth').value,note=g('cpNote').value.trim();
 const amount=Number(raw);
 if(!isDate(date))return{err:'Pick the date the payment came in.',f:'cpDate'};
 if(!account||account.length>80)return{err:payers().length?'Pick who paid.':'Type the account the payment is for.',f:'cpAcct'};
 if(raw===''||!Number.isFinite(amount)||amount<=0||amount>100000)return{err:'Amount must be more than $0 and at most $100,000.',f:'cpAmt'};
 if(!MN[method])return{err:'Pick how it was paid.',f:'cpMeth'};
 if(note.length>300)return{err:'Keep the note under 300 characters.',f:'cpNote'};
 return{v:{date,account,amount:cents(amount),method,note}}}
async function submit(){const D=A();if(!D.owner)return;const r=readForm();if(r.err){X.msg=r.err;render(true);const f=document.getElementById(r.f);f&&f.focus();return}
 X.msg='';const old=X.edit?X.pays.find(x=>x.id===X.edit):null,id=old?old.id:uid(),v={id,...r.v,by:(D.user&&D.user.email)||'',at:old?old.at||Date.now():Date.now()};
 const btn=document.getElementById('cpSave');if(btn)btn.disabled=true;
 const ok=await D.save('clientpay/'+id,v);if(btn)btn.disabled=false;if(!ok){X.msg='Not saved. Check your connection and try again.';render(true);return}
 X.pays=[...X.pays.filter(x=>x.id!==id),v];X.edit='';X.open=false;document.activeElement&&document.activeElement.blur&&document.activeElement.blur();
 if(old){const prev={...old};D.toast('Payment updated',async()=>{await D.save('clientpay/'+id,prev)})}else D.toast('Recorded '+M(v.amount)+' from '+v.account,async()=>{await D.del('clientpay/'+id)});
 try{D.alertsRefresh()}catch(e){}paint()}
async function remove(id){const D=A(),p=X.pays.find(x=>x.id===id);if(!D.owner||!p)return;
 const ok=await D.del('clientpay/'+id);if(!ok){D.toast('Not deleted. Check your connection.');return}X.pays=X.pays.filter(x=>x.id!==id);if(X.edit===id)X.edit='';
 const prev={...p};D.toast('Deleted '+M(+p.amount||0)+' payment',async()=>{await D.save('clientpay/'+id,prev)});try{D.alertsRefresh()}catch(e){}paint()}
document.addEventListener('submit',e=>{if(e.target&&e.target.id==='cpForm'){e.preventDefault();submit()}else if(e.target&&e.target.id==='cpWhoForm'){e.preventDefault();addPayer()}});
document.addEventListener('click',e=>{const t=e.target.closest&&e.target.closest('[data-cpshow],[data-cpedit],[data-cpdel],[data-cpwdel],[data-cpwedit],[data-cpwcancel],[data-cp]');if(!t||!t.closest('#cpCard'))return;
 if(t.dataset.cpshow){X.show=t.dataset.cpshow;render(true);return}
 if(t.dataset.cpwedit||'cpwcancel' in t.dataset){X.pedit=t.dataset.cpwedit||'';X.pmsg='';X.popen=true;render(true);return}
 if(t.dataset.cpwdel){if(t.dataset.sure!=='1'){t.dataset.sure='1';t.textContent='Tap again to remove';return}delPayer(t.dataset.cpwdel);return}
 if(t.dataset.cp==='cancel'){X.edit='';X.msg='';X.open=false;render(true);return}
 if(t.dataset.cpedit){X.edit=t.dataset.cpedit;X.msg='';render(true);const f=document.getElementById('cpAmt');f&&f.focus();return}
 if(t.dataset.cpdel){if(t.dataset.sure!=='1'){t.dataset.sure='1';t.textContent='Tap again to delete';return}remove(t.dataset.cpdel)}});
document.addEventListener('toggle',e=>{if(e.target&&e.target.id==='cpAdd')X.open=e.target.open;if(e.target&&e.target.id==='cpWho')X.popen=e.target.open},true);
(window.DA_RENDER=window.DA_RENDER||[]).push(paint);
window.DACPAY={compute,leftOf,overClients,dueFor,paint,get pays(){return X.pays},get loaded(){return X.loaded}};
})();

// Client payments (CEO app, Payroll page + a "Client owes" line on Home). Tracks what the business is paid by its client(s) and what's still owed.
// Billed: the app's own client invoices (DA.invList: one per account per Mon–Sun week = packages × client rate, same-address packages at their
//   rate, minus chargebacks). Paid: an invoice's own "Mark paid" amount (received) plus the payments Konnor records here, applied oldest week first
//   within that account. Partial payments are fine; anything paid beyond what's billed shows as a credit.
// Tracking only. Nothing here changes driver pay, chargebacks, fines or profit. An invoice's Paid status stays the manual "Mark paid" on Money ->
//   Client invoices, because marking an invoice paid also settles its failed packages (which chargebacks and driver fines count).
// Data: clientpay/{id} {id,date,account,amount,method,note,by,at}. Owner-only writes (rules), team read.
(function(){'use strict';
const A=()=>window.DA;
const METH=[['ach','Direct deposit / ACH'],['zelle','Zelle'],['check','Check'],['other','Other']],MN=Object.fromEntries(METH);
const X={pays:[],loaded:false,unsub:null,show:'open',edit:'',open:false,msg:''};
const cents=v=>Math.round((+v+Number.EPSILON)*100)/100||0;
const E=s=>A().esc(s),M=v=>A().money(v),N=d=>A().nice(d);
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,7);
const isDate=v=>/^\d{4}-\d\d-\d\d$/.test(v||'');

function start(){const D=A();if(X.unsub||!D||!D.S||!D.S.loaded||typeof D.watch!=='function')return;
 X.unsub=D.watch('clientpay',L=>{X.pays=L.filter(p=>p&&isDate(p.date)&&p.account);X.loaded=true;try{D.alertsRefresh()}catch(e){}paint()},()=>{X.loaded=true;paint()})}

// ---------- math ----------
// One row per account and week: billed, paid (invoice receipt + recorded payments, oldest first), left, status.
function compute(){const D=A();if(!D||typeof D.invList!=='function')return null;const t=D.today();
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
 const m=t.slice(0,7),inM=d=>(d||'').slice(0,7)===m;
 const earnedM=cents(inv.reduce((s,x)=>s+x.days.filter(d=>inM(d.date)).reduce((a,d)=>a+d.amt-d.cb,0),0));
 const recvM=cents(X.pays.filter(p=>inM(p.date)).reduce((s,p)=>s+(+p.amount||0),0)+inv.filter(x=>x.doc&&x.doc.paid&&inM(x.doc.paidOn)).reduce((s,x)=>s+(+x.doc.received||0),0));
 const A2=Object.values(acc),owed=cents(A2.reduce((s,a)=>s+a.owed,0)),due=cents(A2.reduce((s,a)=>s+a.due,0)),over=cents(A2.reduce((s,a)=>s+a.over,0));
 const oldest=weeks.filter(w=>w.left>0.004&&w.st!=='open').sort((a,b)=>a.w.localeCompare(b.w))[0]||null;
 return{weeks,acc:A2,owed,due,over,earnedM,recvM,oldest,credit:cents(A2.reduce((s,a)=>s+a.credit,0))}}
// Left to pay on one invoice (for the invoice-overdue alert), or null before payments have loaded.
function leftOf(id){const c=X.loaded&&compute();if(!c)return null;const w=c.weeks.find(x=>x.id===id);return w?w.left:null}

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
function formHtml(c){const D=A(),p=X.edit?X.pays.find(x=>x.id===X.edit):null,acc=[...new Set([...c.acc.map(a=>a.account),...X.pays.map(x=>x.account)])];
 const v=p||{date:D.today(),account:acc.length===1?acc[0]:'',amount:'',method:'ach',note:''};
 return`<form id="cpForm" class="cpform" novalidate><label>Date received<input type="date" id="cpDate" value="${E(v.date)}" required></label>
 <label>Account<input id="cpAcct" list="cpAccts" value="${E(v.account)}" maxlength="80" placeholder="Whose account?" required></label><datalist id="cpAccts">${acc.map(a=>`<option value="${E(a)}">`).join('')}</datalist>
 <label>Amount ($)<input type="number" id="cpAmt" step="0.01" min="0.01" max="100000" inputmode="decimal" value="${E(v.amount)}" required></label>
 <label>Method<select id="cpMeth">${METH.map(([k,l])=>`<option value="${k}" ${v.method===k?'selected':''}>${E(l)}</option>`).join('')}</select></label>
 <label class="full">Note<input id="cpNote" maxlength="300" value="${E(v.note||'')}" placeholder="Optional, e.g. check #1042"></label>
 <div class="full row" style="gap:8px"><button class="btn" id="cpSave">${p?'Save changes':'Record payment'}</button>${p?'<button type="button" class="btn ghost" data-cp="cancel">Cancel</button>':''}</div>
 ${X.msg?`<p class="cperr full" role="alert">${E(X.msg)}</p>`:''}</form>`}
function render(force){const D=A(),box=D.section('payroll',{owner:'clientpay'});if(!box)return;css();const c=compute();if(!c){box.innerHTML='';return}
 const own=!!D.owner,t=D.today(),W=c.weeks.filter(w=>X.show==='all'||w.left>0.004).sort((a,b)=>b.w.localeCompare(a.w)||a.account.localeCompare(b.account));
 const P=X.pays.slice().sort((a,b)=>b.date.localeCompare(a.date)||(b.at||0)-(a.at||0));
 const ae=document.activeElement,typing=ae&&ae.closest&&ae.closest('#cpForm');if(typing&&!force)return;
 box.innerHTML=`<div class="card" id="cpCard" style="margin-top:16px"><div class="row" style="justify-content:space-between;align-items:baseline;gap:8px"><h3>Client payments</h3><span class="note">What the client paid and what's left</span></div>
 <div class="kpis" style="margin:10px 0 12px">
  <div class="kpi"><span>Earned this month</span><b>${M(c.earnedM)}</b><span class="note">client revenue after chargebacks</span></div>
  <div class="kpi"><span>Received this month</span><b>${M(c.recvM)}</b><span class="note">payments in</span></div>
  <div class="kpi"><span>Still owed</span><b style="${c.over>0.004?'color:var(--bad)':''}">${M(c.owed)}</b><span class="note">${c.over>0.004?M(c.over)+' overdue':c.owed>c.due+0.004?'incl. '+M(c.owed-c.due)+' this week so far':'nothing overdue'}</span></div>
  <div class="kpi"><span>Oldest unpaid week</span><b>${c.oldest?E(N(c.oldest.w)):'None'}</b><span class="note">${c.oldest?E(c.oldest.account)+' · '+M(c.oldest.left)+' left':'all caught up'}</span></div></div>
 ${c.acc.some(a=>a.owed>0.004||a.credit>0.004)?`<div class="cpacc" aria-label="Owed per account">${c.acc.filter(a=>a.owed>0.004||a.credit>0.004).map(a=>`<span>${E(a.account)} <b>${M(a.owed)}</b>${a.credit>0.004?' · credit '+M(a.credit):''}</span>`).join('')}</div>`:''}
 ${own?`<details class="add" id="cpAdd" ${X.open||X.edit?'open':''}><summary class="btn ghost">${X.edit?'Edit payment':'+ Record a payment'}</summary>${formHtml(c)}</details>`:'<p class="note">Only Konnor can record client payments.</p>'}
 <div class="row" style="justify-content:space-between;align-items:center;margin:14px 0 6px;gap:8px"><h4 style="margin:0">By week</h4><div class="chips" role="group" aria-label="Show weeks"><button type="button" class="chip" data-cpshow="open" aria-pressed="${X.show==='open'}">Not paid</button><button type="button" class="chip" data-cpshow="all" aria-pressed="${X.show==='all'}">All</button></div></div>
 ${W.length?W.map(w=>`<div class="prow${w.st==='overdue'?' late-row':''}" data-cpweek="${E(w.id)}"><div class="cpw"><div><strong>${E(w.account)}</strong> <span class="note">${E(N(w.w))} – ${E(N(w.end))}</span>
  <div class="pmeta"><span class="spill st-${SC[w.st==='open'&&w.part?'part':w.st]}"><i class="dot"></i>${w.st==='open'&&w.part?'Partly paid':SN[w.st]}</span><span class="note">${w.st==='open'?'week still running':w.st==='paid'?'paid':'due '+E(N(w.due))}${w.fromInv?' · '+M(w.fromInv)+' marked on invoice':''}</span></div></div>
  <div class="amt"><b>${M(w.left)}</b><span class="note">left of ${M(w.billed)}${w.paid>0.004&&w.left>0.004?' · paid '+M(w.paid):''}</span></div></div></div>`).join(''):`<p class="note">${X.show==='open'?'Nothing owed right now.':'No client invoices yet.'}</p>`}
 <h4 style="margin:16px 0 4px">Payments recorded</h4>
 ${P.length?P.map(p=>`<div class="cpp" data-cppay="${E(p.id)}"><div><strong>${M(+p.amount||0)}</strong> <span class="note">${E(p.account)} · ${E(N(p.date))} · ${E(MN[p.method]||'Other')}</span>${p.note?`<div class="note">${E(p.note)}</div>`:''}</div>
  ${own?`<div class="acts"><button type="button" class="btn ghost sm" data-cpedit="${E(p.id)}">Edit</button><button type="button" class="btn ghost sm" data-cpdel="${E(p.id)}">Delete</button></div>`:''}</div>`).join(''):'<p class="note">None yet. Record each deposit, Zelle or check as it comes in; it applies to the oldest unpaid week of that account.</p>'}
 <p class="note" style="margin:10px 0 0">Tracking only: driver pay and profit don't change. If you already marked an invoice paid with the amount received, don't record it again here.</p></div>`}
// Home: one "Client owes" line.
function renderHome(){const D=A(),box=D.section('home',{owner:'cpay'});if(!box)return;const c=compute();
 if(!c||c.owed<=0.004){box.innerHTML='';return}css();const sec=box.parentNode,first=sec&&sec.querySelector(':scope>.hubsec');if(first&&box.nextElementSibling!==first)sec.insertBefore(box,first);
 box.innerHTML=`<a class="card" id="cpHome" href="#payroll" data-cphome style="margin:0 0 12px;${c.over>0.004?'border-color:rgba(255,138,128,.45)':''}"><span><span class="dx-kicker">Client owes</span><br><span class="note">${c.over>0.004?M(c.over)+' overdue · ':''}${c.oldest?'oldest unpaid week '+E(N(c.oldest.w)):'this week so far'}</span></span><b>${M(c.owed)}</b></a>`}
function paint(){try{const D=A();if(!D||!D.S||!D.S.loaded)return;start();if(!X.loaded)return;const v=D.view;if(v==='payroll')render();if(v==='hub')renderHome()}catch(e){console.error('clientpay',e)}}

// ---------- writes (owner only; the rules enforce it too) ----------
function readForm(){const g=id=>document.getElementById(id),date=g('cpDate').value,account=g('cpAcct').value.trim(),raw=g('cpAmt').value.trim(),method=g('cpMeth').value,note=g('cpNote').value.trim();
 const amount=Number(raw);
 if(!isDate(date))return{err:'Pick the date the payment came in.',f:'cpDate'};
 if(!account||account.length>80)return{err:'Type the account the payment is for.',f:'cpAcct'};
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
document.addEventListener('submit',e=>{if(e.target&&e.target.id==='cpForm'){e.preventDefault();submit()}});
document.addEventListener('click',e=>{const t=e.target.closest&&e.target.closest('[data-cpshow],[data-cpedit],[data-cpdel],[data-cp]');if(!t||!t.closest('#cpCard'))return;
 if(t.dataset.cpshow){X.show=t.dataset.cpshow;render(true);return}
 if(t.dataset.cp==='cancel'){X.edit='';X.msg='';X.open=false;render(true);return}
 if(t.dataset.cpedit){X.edit=t.dataset.cpedit;X.msg='';render(true);const f=document.getElementById('cpAmt');f&&f.focus();return}
 if(t.dataset.cpdel){if(t.dataset.sure!=='1'){t.dataset.sure='1';t.textContent='Tap again to delete';return}remove(t.dataset.cpdel)}});
document.addEventListener('toggle',e=>{if(e.target&&e.target.id==='cpAdd')X.open=e.target.open},true);
(window.DA_RENDER=window.DA_RENDER||[]).push(paint);
window.DACPAY={compute,leftOf,paint,get pays(){return X.pays},get loaded(){return X.loaded}};
})();

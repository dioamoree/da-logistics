// One-tap Friday payroll: #payfri — everyone owed right now, how they're paid, copy buttons, tick + "Mark selected paid".
// Uses the app's own pay logic only: DA.ledger() rows (due/overdue = payable), DA.canPay, DA.payPack, DA.confirmPay, DA.lockPay, DA.unlockPay
// (the exact functions the Payroll page's "Mark paid" uses). Never sends money and never opens a bank or Zelle app.
// Only Konnor (S.owner) sees checkboxes / Mark paid; anyone else on the team sees the list read-only (Copy still works). Firestore rules also block non-owner writes.
// window.DAPAYFRI = {rows, totals, copyText, markPaid(names), render}
(function(){'use strict';
const A=()=>window.DA,$=s=>document.querySelector(s);
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const cents=n=>Math.round((+n||0)*100)/100;
const money=n=>{try{return A().money(n)}catch(e){return'$'+cents(n).toFixed(2)}};
const ready=()=>{const D=A();return!!(D&&D.S&&D.S.loaded&&D.ledger&&D.paydayOf)};
const bridged=()=>{const D=A();return!!(D&&D.payPack&&D.lockPay&&D.unlockPay&&D.canPay&&D.confirmPay)};
const canPay=x=>{const D=A();return D.canPay?D.canPay(x):!!x&&(x.st==='due'||x.st==='overdue')};
// This payday: today if it's Friday, otherwise the coming Friday (Phoenix date from DA.today)
function friday(){const D=A(),t=D.today(),d=D.parse(t),k=(5-d.getDay()+7)%7;return D.addDays(t,k)}
const sel=new Set();let lastUndo=null,busy=false;
function drv(n){return(A().S.drivers||[]).find(d=>d.name===n)||null}
// One row per driver: payable now (due + overdue weeks summed), plus anything already paid in this pay cycle
function rows(){const D=A(),fri=friday(),from=D.addDays(fri,-6),per={};
 D.ledger().forEach(x=>{if(x.st==='paid'){if(x.owed>0&&x.paidOn&&x.paidOn>=from&&x.paidOn<=fri&&!(x.doc&&x.doc.carriedTo)){const p=per[x.n]||(per[x.n]={n:x.n,owed:0,paid:0,weeks:[],paidWeeks:[]});p.paid+=+x.owed||0;p.paidWeeks.push(x.w)}return}
  if(!canPay(x)||!(x.owed>0))return;const p=per[x.n]||(per[x.n]={n:x.n,owed:0,paid:0,weeks:[],paidWeeks:[]});p.owed+=x.owed;p.weeks.push({w:x.w,st:x.st,owed:x.owed})});
 const L=Object.values(per).map(p=>{const d=drv(p.n)||{},m=String(d.payMethod||'').trim(),to=String(d.payTo||'').trim();
  return{...p,owed:cents(p.owed),paid:cents(p.paid),method:m||'Not set',to,zelle:/zelle/i.test(m)&&to?to:'',bl:D.isBL?D.isBL(d):d.status==='Blacklisted',over:p.weeks.some(w=>w.st==='overdue')}});
 // owed first, then paid; blacklisted drivers still owed are listed (pay is owed), always last
 return L.sort((a,b)=>(a.bl-b.bl)||((a.owed>0?0:1)-(b.owed>0?0:1))||a.n.localeCompare(b.n))}
function totals(L=rows()){const rem=cents(L.reduce((a,x)=>a+x.owed,0)),paid=cents(L.reduce((a,x)=>a+x.paid,0));return{owed:cents(rem+paid),paid,remaining:rem,count:L.filter(x=>x.owed>0).length}}
const line=x=>`${x.n} — ${x.method}${x.to?' ('+x.to+')':''} — ${money(x.owed)}`;
function copyText(L=rows()){const t=totals(L);return L.filter(x=>x.owed>0).map(line).join('\n')+`\nTotal: ${money(t.remaining)}`}
async function copy(txt,what){let ok=false;try{await navigator.clipboard.writeText(txt);ok=true}catch(e){try{const ta=document.createElement('textarea');ta.value=txt;ta.setAttribute('readonly','');ta.style.cssText='position:fixed;top:0;left:0;opacity:0';document.documentElement.appendChild(ta);ta.select();ok=document.execCommand('copy');ta.remove()}catch(x){}}
 A().toast(ok?'Copied '+what:txt)}
const STY=`.pf-hd{display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:space-between;margin:2px 0 10px}
.pf-tot{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin:0 0 12px}.pf-tot div{background:var(--card,#151515);border:1px solid var(--line,#2b2b2b);border-radius:14px;padding:10px 12px;min-width:0}
.pf-tot span{display:block;font-size:12.5px;color:var(--soft,#a8a29a)}.pf-tot b{display:block;font:700 clamp(18px,5vw,24px)/1.15 'Space Grotesk',system-ui,sans-serif;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}.pf-tot .g b{color:var(--gold,#d4af37)}
.pf-row{display:grid;grid-template-columns:auto minmax(0,1fr) auto;gap:10px;align-items:start;padding:12px 0;border-top:1px solid var(--line,#2b2b2b)}.pf-row:first-child{border-top:0}
.pf-row.done{opacity:.6}.pf-row.bl{opacity:.72}.pf-ck,input[type=checkbox].pf-ck{width:32px;height:32px;margin:4px 0 0;accent-color:#d4af37}.pf-ck[disabled]{opacity:.35}.pf-sp{width:4px}.pf-all{display:flex!important;flex-direction:row!important;gap:10px;align-items:center;justify-content:flex-start;padding:8px 0;margin:0;border-bottom:1px solid var(--line,#2b2b2b);font-size:14px}.pf-all .pf-ck{margin:0}
.pf-n{font-weight:700;font-size:16.5px;overflow-wrap:anywhere}.pf-m{font-size:13.5px;color:var(--soft,#a8a29a);margin-top:2px;overflow-wrap:anywhere}.pf-m b{color:var(--ink,#f5f1e6);font-weight:600}
.pf-amt{font:700 19px 'Space Grotesk',system-ui,sans-serif;font-variant-numeric:tabular-nums;text-align:right;white-space:nowrap}.pf-acts{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px}
.pf-acts .btn{min-height:40px}.pf-tag{display:inline-block;font-size:11.5px;padding:1px 8px;border-radius:99px;border:1px solid rgba(255,138,128,.45);color:var(--bad,#ff8a80);margin-left:6px;vertical-align:middle}.pf-tag.ok{border-color:var(--goldl,rgba(212,175,55,.45));color:var(--gold,#d4af37)}
.pf-bar{position:sticky;bottom:calc(76px + env(safe-area-inset-bottom));z-index:5;display:flex;gap:8px;align-items:center;justify-content:space-between;flex-wrap:wrap;margin:12px 0;padding:10px 12px;border-radius:16px;background:#0f0d09;border:1px solid var(--goldl,rgba(212,175,55,.45));box-shadow:0 10px 30px #000a}
.pf-bar b{font-variant-numeric:tabular-nums}.pf-ro{font-size:13.5px;color:var(--soft,#a8a29a);margin:10px 0}.pf-empty{text-align:center;padding:26px 10px}.pf-empty b{display:block;font-size:20px;color:var(--gold,#d4af37);margin-bottom:4px}
.pf-link{display:flex;align-items:center;justify-content:space-between;gap:10px;margin:0 0 12px;padding:12px 14px;border-radius:14px;border:1px solid var(--goldl,rgba(212,175,55,.45));background:linear-gradient(135deg,rgba(212,175,55,.14),rgba(212,175,55,.03));color:var(--ink,#f5f1e6);text-decoration:none;font-weight:600}.pf-link b{color:var(--gold,#d4af37);font-variant-numeric:tabular-nums}
@media(max-width:380px){.pf-tot{grid-template-columns:1fr 1fr}.pf-tot div:first-child{grid-column:1/-1}}`;
function css(){if($('#pf-css'))return;const s=document.createElement('style');s.id='pf-css';s.textContent=STY;document.head.appendChild(s)}
let box=null;
function mount(){if(box&&box.isConnected)return box;try{box=A().section('payfri',{title:'Payroll Friday',kicker:'One-tap payroll',note:'Everyone owed today, how they get paid, and one tap to mark it done.',owner:'payfri',
 tile:{label:'Payroll Friday',num:()=>{try{return money(totals().remaining).replace('.00','')}catch(e){return''}},sub:()=>{try{const t=totals();return t.count?`${t.count} to pay`:'all paid'}catch(e){return''}},hot:()=>{try{return rows().some(x=>x.over&&x.owed>0)}catch(e){return false}}}})}catch(e){console.error(e)}
 if(box&&!box.dataset.pf){box.dataset.pf='1';box.addEventListener('click',onClick);box.addEventListener('change',onChange)}return box}
function render(){if(!ready())return;css();const el=mount();if(!el)return;const D=A(),own=!!D.owner,L=rows(),t=totals(L),fri=friday(),D0=D.parse(fri);
 [...sel].forEach(n=>{const x=L.find(y=>y.n===n);if(!x||!(x.owed>0))sel.delete(n)});
 const selL=L.filter(x=>sel.has(x.n)),selT=cents(selL.reduce((a,x)=>a+x.owed,0));
 const day=D0.toLocaleDateString('en-US',{weekday:'long',month:'short',day:'numeric'});
 el.innerHTML=`<div class="pf-hd"><span class="note">Payday <b>${esc(day)}</b> · pay for finished weeks</span>${L.some(x=>x.owed>0)?`<button type="button" class="btn ghost sm" data-pfall>📋 Copy all as list</button>`:''}</div>
 <div class="pf-tot" role="group" aria-label="Payday totals"><div><span>Total owed</span><b data-pft="owed">${money(t.owed)}</b></div><div class="g"><span>Paid</span><b data-pft="paid">${money(t.paid)}</b></div><div><span>Remaining</span><b data-pft="rem">${money(t.remaining)}</b></div></div>
 ${L.length?`<div class="card" style="padding-top:6px;padding-bottom:6px">${own&&L.some(x=>x.owed>0&&!x.bl)?`<label class="note pf-all"><input type="checkbox" class="pf-ck" data-pfsall ${L.filter(x=>x.owed>0).every(x=>sel.has(x.n))&&sel.size?'checked':''} aria-label="Select everyone owed"> Select everyone owed</label>`:''}
 ${L.map(x=>{const done=!(x.owed>0);return`<div class="pf-row${done?' done':''}${x.bl?' bl':''}" data-pfrow="${esc(x.n)}">${own&&!done?`<input type="checkbox" class="pf-ck" data-pfsel="${esc(x.n)}" ${sel.has(x.n)?'checked':''} aria-label="Select ${esc(x.n)}, ${esc(money(x.owed))}">`:'<span class="pf-sp"></span>'}
  <div><div class="pf-n">${esc(x.n)}${x.bl?'<span class="pf-tag">Blacklisted · still owed</span>':''}${x.over&&!done?'<span class="pf-tag">Overdue</span>':''}${done?'<span class="pf-tag ok">Paid ✓</span>':''}</div>
  <div class="pf-m"><b>${esc(x.method)}</b>${x.to?' · '+esc(x.to):x.method==='Not set'?' · set it on their driver page':''}${x.weeks.length>1?` · ${x.weeks.length} weeks`:''}</div>
  ${done?'':`<div class="pf-acts"><button type="button" class="btn ghost sm" data-pfamt="${esc(x.n)}" aria-label="Copy amount for ${esc(x.n)}">Copy ${esc(money(x.owed))}</button>${x.zelle?`<button type="button" class="btn ghost sm" data-pfz="${esc(x.n)}" aria-label="Copy Zelle for ${esc(x.n)}">Copy Zelle</button>`:x.to?`<button type="button" class="btn ghost sm" data-pfz="${esc(x.n)}" aria-label="Copy payout details for ${esc(x.n)}">Copy details</button>`:''}</div>`}</div>
  <div class="pf-amt">${money(done?x.paid:x.owed)}</div></div>`}).join('')}</div>`
 :`<div class="card pf-empty"><b>Nobody to pay right now</b><span class="note">Finished weeks show up here on Monday. Payday is Friday.</span></div>`}
 ${own?(sel.size?`<div class="pf-bar" role="region" aria-label="Selected"><span><b data-pfselt>${sel.size}</b> selected · <b>${money(selT)}</b></span><button type="button" class="btn" data-pfpay>Mark selected paid</button></div>`:'')
  :`<p class="pf-ro">View only. Only Konnor can mark pay as paid.</p>`}
 <p class="note">Send the money in your bank or Zelle app first, then mark it paid here. This page never sends money.${own&&!bridged()?' <b style="color:var(--bad)">Update the app to mark paid from here.</b>':''}</p>`}
function onChange(e){const c=e.target.closest('[data-pfsel],[data-pfsall]');if(!c||!A().owner)return;
 if(c.dataset.pfsall!=null){const L=rows().filter(x=>x.owed>0);sel.clear();if(c.checked)L.forEach(x=>sel.add(x.n))}else{c.checked?sel.add(c.dataset.pfsel):sel.delete(c.dataset.pfsel)}render();
 const f=box&&box.querySelector(c.dataset.pfsall!=null?'[data-pfsall]':`[data-pfsel="${CSS.escape(c.dataset.pfsel)}"]`);f&&f.focus()}
async function onClick(e){const q=k=>e.target.closest('[data-'+k+']');let b;
 if(q('pfall')){copy(copyText(),'the list');return}
 if(b=q('pfamt')){const x=rows().find(y=>y.n===b.dataset.pfamt);if(x)copy(cents(x.owed).toFixed(2),money(x.owed)+' for '+x.n);return}
 if(b=q('pfz')){const x=rows().find(y=>y.n===b.dataset.pfz);if(x&&x.to)copy(x.to,x.to);return}
 if(b=q('pfpay')){b.disabled=true;await markPaid([...sel]);b.disabled=false}}
// Same writes as the Payroll page: payPack → confirmPay (total + count) → lockPay per week. Undo reverses every week just locked.
async function markPaid(names){const D=A();if(!D.owner){D.toast('Only Konnor can mark pay as paid');return 0}if(!bridged()){D.toast('Update the app to mark paid from here');return 0}if(busy)return 0;busy=true;
 try{const want=new Set(names),list=D.ledger().filter(x=>want.has(x.n)&&canPay(x)&&x.owed>0).sort((a,b)=>a.n.localeCompare(b.n)||a.w.localeCompare(b.w));
  const packs=list.map(x=>D.payPack(x.n,x.w)).filter(Boolean);if(!packs.length){D.toast('Nothing to pay for that selection');return 0}
  if(!await D.confirmPay(packs))return 0;const done=[];let sum=0;
  for(const p of packs){if(await D.lockPay(p)){done.push({n:p.n,w:p.w});sum+=p.owed}}
  const drivers=new Set(done.map(x=>x.n)).size;done.forEach(x=>sel.delete(x.n));render();
  if(done.length){lastUndo=async()=>{let k=0;for(const x of done.slice().reverse())if(await D.unlockPay(x.n,x.w))k++;render();D.toast(k?'Undone: '+drivers+(drivers===1?' driver':' drivers')+' marked not paid':'Could not undo')};
   D.toast('Paid '+drivers+(drivers===1?' driver ':' drivers ')+money(sum),lastUndo,9000)}
  return done.length}finally{busy=false}}
// Shortcut card on the Payroll page (top), only when someone is payable
function payrollLink(){const sec=$('section[data-view="payroll"]');if(!sec)return;let a=sec.querySelector('#pfLink');const t=totals();
 if(!t.count){a&&a.remove();return}css();if(!a){a=document.createElement('a');a.id='pfLink';a.className='pf-link';a.href='#payfri';const h=sec.querySelector('h2');h?h.after(a):sec.prepend(a)}
 a.innerHTML=`<span>⚡ Payroll Friday · ${t.count} to pay</span><b>${esc(money(t.remaining))} ›</b>`}
(window.DA_RENDER=window.DA_RENDER||[]).push(v=>{if(!ready())return;mount();if(v==='payfri')render();else if(v==='payroll')payrollLink()});
let tries=0;(function boot(){if(ready()){mount();if(A().view==='payfri')render();return}if(++tries<240)setTimeout(boot,250)})();
window.DAPAYFRI={rows,totals,copyText,markPaid,render,friday,get selected(){return[...sel]},select:n=>{(Array.isArray(n)?n:[n]).forEach(x=>sel.add(x));render()},undo:()=>lastUndo&&lastUndo()};
})();

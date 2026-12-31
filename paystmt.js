// Driver pay statements: one clean, printable statement per driver per pay week (Mon–Sun, paid Friday).
// Shared by the CEO app (index.html) and the driver page (driver.html). No pay math of its own:
//  - CEO app: every figure comes from the app's ledger() + weekDetail() (the same numbers as the Payroll page and pay stubs).
//  - Driver page: the statements arrive ready-made in the portal JSON field `stm` (built here by portalPart(), called from index.html's portalJson).
// "Download PDF" = a print-optimized page (one Letter page per statement) for the browser's Save as PDF. No libraries.
// window.DAPAYSTMT = {build(name,w), weeksFor(name,n), forWeek(w), portalPart(d), html(st), open(list,title), close(), mountDriver(pane,P,opts), lastWeek()}
(function(){'use strict';
const A=()=>window.DA,$=s=>document.querySelector(s);
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const cents=v=>Math.round(((+v||0)+Number.EPSILON)*100)/100||0;
const money=n=>(n<0?'−':'')+'$'+Math.abs(+n||0).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
const rate$=n=>'$'+(+n||0).toFixed((Math.round(n*100)===n*100)?2:3).replace(/(\.\d\d)0$/,'$1');
const pd=s=>{const[y,m,d]=String(s||'').split('-').map(Number);return new Date(y,(m||1)-1,d||1)};
const add=(s,n)=>{const d=pd(s);d.setDate(d.getDate()+n);return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')};
const fmt=(s,o)=>s?pd(s).toLocaleDateString('en-US',o):'';
const dShort=s=>fmt(s,{weekday:'short',month:'short',day:'numeric'});
const dMid=s=>fmt(s,{month:'short',day:'numeric'});
const dLong=s=>fmt(s,{weekday:'short',month:'short',day:'numeric',year:'numeric'});
const azToday=()=>{try{return A()&&A().today?A().today():new Date().toLocaleDateString('en-CA',{timeZone:'America/Phoenix'})}catch(e){return new Date().toLocaleDateString('en-CA',{timeZone:'America/Phoenix'})}};
const mondayOf=s=>{const d=pd(s);return add(s,-((d.getDay()+6)%7))};
// Stable statement number: DA-<week yymmdd>-<4 hex of driver name>
function stNo(name,w){let h=2166136261;for(const c of String(name||''))h=Math.imul(h^c.charCodeAt(0),16777619)>>>0;return'DA-'+String(w).replace(/-/g,'').slice(2)+'-'+(h&0xffff).toString(16).toUpperCase().padStart(4,'0')}
const closed=w=>add(w,7)<=azToday();

// ---------- Build (CEO app, from the app's own pay logic) ----------
const bridged=()=>{const D=A();return!!(D&&D.S&&D.ledger&&D.weekDetail&&D.paydayOf&&D.ratesOn)};
function driverOf(name){return((A().S.drivers)||[]).find(d=>d.name===name)||null}
// One statement. Daily rows come from weekDetail (a paid week shows what was paid). Rate = the delivery's own driver rate or the
// driver rate in effect that day (settings history). Any fine the app took off a day is listed as a deduction, so
// rows + extras + deductions always add up to the app's total for the week.
function build(name,w){if(!bridged())return null;const D=A(),x=D.ledger().find(r=>r.n===name&&r.w===w);if(!x)return null;
 const s=D.weekDetail(name,w),drv=driverOf(name)||{},dels=D.S.deliveries||[];
 const byKey={},fines=[],xs=[];
 (s.rows||[]).forEach(r=>{const d=r.d||{},date=d.date,pk=+d.packages||0,f=+d.failed||0,pay=cents(r.pay);
  let own=d.dRate;if(own==null&&!d.id){const m=dels.find(y=>y.driver===name&&y.date===date&&(+y.packages||0)===pk);if(m)own=m.dRate}
  let rate=(own!=null&&own!=='')?+own:+(D.drvRateFor?D.drvRateFor(name,date):D.ratesOn(date).driverRate)||0,gross=cents(pk*rate),fine=cents(gross-pay);
  // Same-address packages: merged into this day's package pay (average rate) unless Konnor shows them to drivers, then their own line.
  {let sm=d.same;if(sm==null&&!d.id){const m=dels.find(y=>y.driver===name&&y.date===date&&(+y.packages||0)===pk);if(m)sm=m.same}
   const n=Math.min(pk,Math.max(0,Math.floor(+sm||0))),sd=(D.ratesOn(date)||{}).sameDriverRate;
   if(n&&sd!=null){const sAmt=cents(n*sd);
    if(D.sameShow&&D.sameShow()){gross=cents((pk-n)*rate);fine=cents(gross+sAmt-pay);xs.push(['Extra packages at the same address: '+n+' × '+money(sd)+' ('+dMid(date)+')',sAmt]);
     if(fine<-0.004||(fine>0.004&&!f)){fine=0}const k=date+'|'+rate,o=byKey[k]||(byKey[k]={date,pk:0,f:0,rate,amt:0});o.pk+=pk-n;o.f+=f;o.amt=cents(o.amt+gross);if(fine>0.004)fines.push([date,fine,f]);return}
    const base=(pk-n)*rate+n*sd;rate=pk?base/pk:rate;gross=cents(base);fine=cents(gross-pay)}}
  if(fine<-0.004||(fine>0.004&&!f)){rate=pk?pay/pk:rate;gross=pay;fine=0} // records don't explain the difference: show what was paid
  const k=date+'|'+rate,o=byKey[k]||(byKey[k]={date,pk:0,f:0,rate,amt:0});o.pk+=pk;o.f+=f;o.amt=cents(o.amt+gross);
  if(fine>0.004)fines.push([date,fine,f])});
 const rows=Object.values(byKey).sort((a,b)=>a.date.localeCompare(b.date)||a.rate-b.rate).map(o=>[o.date,o.pk,o.f,cents(o.rate*1000)/1000,o.amt]);
 const dd=[];
 fines.forEach(([date,amt,f])=>dd.push(['Fine for failed package'+(f>1?'s':'')+' charged back by the client ('+dMid(date)+')',-amt]));
 (s.lines||[]).forEach(l=>{const lab=String(l[0]),amt=cents(l[1]);if(!amt)return;(amt>0?xs:dd).push([lab==='Balance from earlier weeks'?(amt>0?'Balance from earlier weeks':'Negative balance carried from earlier weeks'):lab,amt])});
 const paid=x.st==='paid',tot=cents(paid?x.owed:(s.total!=null?s.total:x.bal));
 const sum=cents(rows.reduce((a,r)=>a+r[4],0)+xs.reduce((a,l)=>a+l[1],0)+dd.reduce((a,l)=>a+l[1],0));
 if(Math.abs(tot-sum)>0.004){const diff=cents(tot-sum),lab=x.doc&&x.doc.carriedTo?'Carried to the week of '+dMid(x.doc.carriedTo):paid?'Adjustment at payment':'Adjustment';(diff>0?xs:dd).push([lab,diff])}
 const pend=+s.pend||0;
 return{no:stNo(name,w),name,w,e:add(w,6),st:x.st||'pending',pd:paid||x.st==='carried'?'':D.paydayOf(x),po:x.paidOn||(x.doc&&x.doc.paidOn)||'',pm:String(drv.payMethod||'').trim()||'Not set',
  gone:D.isBL?D.isBL(drv):drv.status==='Blacklisted',r:rows,x:xs,dd,t:tot,pn:pend}}
// Weeks with a statement for one driver, newest first (finished weeks only unless all=true)
function weeksFor(name,n=12,all=false){if(!bridged())return[];return A().ledger().filter(r=>r.n===name&&(all||closed(r.w))).map(r=>r.w).sort().reverse().slice(0,n)}
// Everyone with a statement for week w (blacklisted/fired drivers included: they're owed or were paid), blacklisted last
function forWeek(w){if(!bridged())return[];const D=A(),names=[...new Set(D.ledger().filter(r=>r.w===w).map(r=>r.n))].sort((a,b)=>a.localeCompare(b));
 const L=names.map(n=>build(n,w)).filter(Boolean);return L.filter(s=>!s.gone).concat(L.filter(s=>s.gone))}
// The week being paid this Friday: last finished Mon–Sun week
const lastWeek=()=>add(mondayOf(azToday()),-7);
// Compact copy for the driver page (portal JSON field `stm`): last 12 finished weeks, only this driver's numbers
function portalPart(d){try{if(!d||!d.name||!bridged())return null;const l=weeksFor(d.name,12).map(w=>{const s=build(d.name,w);if(!s)return null;delete s.name;delete s.pm;delete s.gone;return s}).filter(Boolean);
 return{v:1,pm:String(d.payMethod||'').trim()||'Not set',l}}catch(e){console.error('paystmt',e);return null}}

// ---------- Render ----------
const ST_TXT={paid:'Paid',due:'Due',overdue:'Overdue',pending:'Week in progress',carried:'Carried forward'};
function statusLine(s){if(s.st==='paid')return'Paid'+(s.po?' '+dLong(s.po):'');if(s.st==='carried'||s.t<0)return'Nothing to pay · balance carries forward';return(s.st==='overdue'?'Overdue · ':'')+'Pays '+dLong(s.pd)}
function html(s,o={}){const name=o.name||s.name||'',pm=o.pm||s.pm||'Not set',sub=cents(s.r.reduce((a,r)=>a+r[4],0)),pk=s.r.reduce((a,r)=>a+r[1],0),f=s.r.reduce((a,r)=>a+r[2],0),paid=s.st==='paid',neg=s.t<0;
 const tbl=(L,cls)=>`<table class="ps-t ${cls}"><tbody>${L.map(l=>`<tr><td>${esc(l[0])}</td><td class="n">${money(l[1])}</td></tr>`).join('')}</tbody></table>`;
 return`<article class="ps-sheet" data-psno="${esc(s.no)}" aria-label="Pay statement ${esc(s.no)} for ${esc(name)}">
 <header class="ps-hd"><div class="ps-co"><span class="ps-mark" aria-hidden="true">DA</span><div><b>D.A. Logistics LLC</b><span>Phoenix, Arizona</span></div></div>
 <div class="ps-ttl"><b>Pay statement</b><span>No. ${esc(s.no)}</span><span>Issued ${esc(dLong(azToday()))}</span></div></header>
 <div class="ps-rule"></div>
 <dl class="ps-info"><div><dt>Contractor</dt><dd>${esc(name)}</dd></div><div><dt>Pay period</dt><dd>${esc(dMid(s.w))} – ${esc(dLong(s.e))}</dd></div>
 <div><dt>${paid?'Paid on':'Pay date'}</dt><dd>${esc(paid?(s.po?dLong(s.po):'Paid'):s.pd?dLong(s.pd):'—')}</dd></div><div><dt>Payout method</dt><dd>${esc(pm)}</dd></div>
 <div class="ps-stw"><dt>Status</dt><dd><span class="ps-st ${esc(s.st)}">${esc(statusLine(s))}</span></dd></div></dl>
 <h4 class="ps-h">Daily breakdown</h4>
 <table class="ps-t ps-days"><thead><tr><th>Date</th><th class="n">Delivered</th><th class="n">Failed</th><th class="n">Rate</th><th class="n">Amount</th></tr></thead>
 <tbody>${s.r.map(r=>`<tr><td>${esc(dShort(r[0]))}</td><td class="n">${r[1].toLocaleString()}</td><td class="n">${r[2]}</td><td class="n">${rate$(r[3])}</td><td class="n">${money(r[4])}</td></tr>`).join('')||'<tr><td colspan="5" class="ps-none">No deliveries this week</td></tr>'}</tbody>
 <tfoot><tr><td>Package pay</td><td class="n">${pk.toLocaleString()}</td><td class="n">${f}</td><td></td><td class="n">${money(sub)}</td></tr></tfoot></table>
 ${s.x.length?`<h4 class="ps-h">Extras, bonuses &amp; adjustments</h4>${tbl(s.x,'ps-plus')}`:''}
 ${s.dd.length?`<h4 class="ps-h">Deductions</h4>${tbl(s.dd,'ps-minus')}`:''}
 <div class="ps-tot${neg?' neg':''}"><span>${neg?'Balance (nothing to pay)':paid?'Total paid':'Total for this week'}</span><b data-pstot>${money(s.t)}</b></div>
 ${neg?'<p class="ps-n">This week came out below $0, so nothing is paid for it. The balance comes off your next week\'s pay.</p>':''}
 ${s.pn?`<p class="ps-n">${s.pn} failed ${s.pn===1?'package is':'packages are'} pending: no fine unless the client charges ${s.pn===1?'it':'them'} back.</p>`:''}
 <footer class="ps-ft"><p><b>Independent contractor — no taxes withheld.</b> You're responsible for your own taxes. Keep this statement for your records.</p>
 <p>Questions about this statement? Text D.A. Logistics within 14 days.</p><p class="ps-mini">${esc(s.no)} · Page 1 of 1</p></footer></article>`}

const CSS=`#psOv{position:fixed;inset:0;z-index:2147482000;background:rgba(6,6,6,.92);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);display:flex;flex-direction:column;color:#f5f1e6;font:15px/1.45 Inter,system-ui,sans-serif}
#psOv *{box-sizing:border-box}
.ps-bar{display:flex;align-items:center;gap:8px;padding:calc(10px + env(safe-area-inset-top)) 12px 10px;border-bottom:1px solid #2b2b2b;background:#0b0b0b}
.ps-bar h2{flex:1;min-width:0;margin:0;font:700 17px 'Space Grotesk',Inter,sans-serif;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ps-b{display:inline-flex;align-items:center;justify-content:center;gap:6px;min-height:44px;padding:0 14px;border-radius:12px;border:1px solid #4a4a4a;background:none;color:#d4af37;font:600 15px Inter,sans-serif;cursor:pointer;text-decoration:none;white-space:nowrap}
.ps-b.gold{background:#d4af37;border-color:#d4af37;color:#0b0b0b}.ps-b:focus-visible{outline:3px solid #d4af37;outline-offset:2px}
.ps-scroll{flex:1;overflow:auto;-webkit-overflow-scrolling:touch;padding:14px 12px calc(24px + env(safe-area-inset-bottom))}
.ps-tip{max-width:760px;margin:0 auto 12px;font-size:13px;color:#a8a29a}
.ps-sheet{background:#fff;color:#161616;max-width:760px;margin:0 auto 18px;border-radius:14px;padding:26px 24px;box-shadow:0 18px 50px #000c;font:13px/1.45 Inter,system-ui,sans-serif;overflow-wrap:anywhere}
.ps-hd{display:flex;justify-content:space-between;align-items:flex-start;gap:12px}
.ps-co{display:flex;gap:10px;align-items:center;min-width:0}.ps-co b{display:block;font:700 17px 'Space Grotesk',Inter,sans-serif;color:#111}.ps-co span{display:block;font-size:12px;color:#5d574d}
.ps-mark{flex:none;display:grid;place-items:center;width:40px;height:40px;border-radius:10px;background:#0b0b0b;color:#d4af37;font:700 15px 'Space Grotesk',Inter,sans-serif;letter-spacing:.04em;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.ps-ttl{text-align:right;flex:none}.ps-ttl b{display:block;font:700 12px Inter,sans-serif;letter-spacing:.14em;text-transform:uppercase;color:#9a7a16}.ps-ttl span{display:block;font-size:11.5px;color:#5d574d;font-variant-numeric:tabular-nums}
.ps-rule{height:3px;margin:14px 0 12px;border-radius:3px;background:linear-gradient(90deg,#d4af37,#f3d77a 50%,#b8932a);-webkit-print-color-adjust:exact;print-color-adjust:exact}
.ps-info{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px 14px;margin:0 0 6px}.ps-info div{min-width:0}.ps-info dt{font-size:10.5px;letter-spacing:.08em;text-transform:uppercase;color:#7a7368}.ps-info dd{margin:1px 0 0;font-weight:600;color:#111}
.ps-stw{grid-column:1/-1}.ps-st{display:inline-block;padding:2px 10px;border-radius:99px;border:1px solid #c9c1b2;font-size:12.5px;font-weight:700}
.ps-st.paid{background:#f6ecc8;border-color:#d4af37;color:#6d560c;-webkit-print-color-adjust:exact;print-color-adjust:exact}.ps-st.overdue{border-color:#c0392b;color:#a12a1e}
.ps-h{margin:14px 0 4px;font:700 11px Inter,sans-serif;letter-spacing:.1em;text-transform:uppercase;color:#7a6212}
.ps-t{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums}.ps-t th{font-size:10.5px;letter-spacing:.06em;text-transform:uppercase;color:#7a7368;font-weight:600;text-align:left;padding:5px 4px;border-bottom:1.5px solid #222}
.ps-t td{padding:5px 4px;border-bottom:1px solid #e7e2d8;vertical-align:top}.ps-t .n{text-align:right;white-space:nowrap}.ps-t tfoot td{font-weight:700;border-bottom:0;border-top:1.5px solid #222}
.ps-none{color:#7a7368;text-align:center}.ps-minus td.n{color:#a12a1e}
.ps-tot{display:flex;justify-content:space-between;align-items:center;gap:10px;margin:14px 0 4px;padding:12px 14px;border-radius:12px;background:#0b0b0b;color:#f5f1e6;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.ps-tot span{font-weight:600}.ps-tot b{font:700 24px 'Space Grotesk',Inter,sans-serif;color:#d4af37;font-variant-numeric:tabular-nums;white-space:nowrap}.ps-tot.neg b{color:#ff8a80}
.ps-n{margin:6px 0 0;font-size:12px;color:#5d574d}
.ps-ft{margin-top:14px;padding-top:10px;border-top:1px solid #e7e2d8;font-size:11.5px;color:#4a453d}.ps-ft p{margin:0 0 3px}.ps-ft b{color:#111}.ps-mini{color:#8a8377!important;font-variant-numeric:tabular-nums}
@media (max-width:420px){.ps-sheet{padding:18px 14px;font-size:12.5px}.ps-hd{flex-direction:column;gap:8px}.ps-ttl{text-align:left}.ps-t th,.ps-t td{padding:5px 2px}.ps-days th:nth-child(4),.ps-days td:nth-child(4){font-size:11.5px}.ps-tot b{font-size:21px}.ps-bar .ps-b{padding:0 11px}}
html.uxT1 #psOv .ps-scroll,html.uxT1 #psOv .ps-bar{zoom:1.1}html.uxT2 #psOv .ps-scroll,html.uxT2 #psOv .ps-bar{zoom:1.22}
@media print{@page{size:letter;margin:.45in}
 html.psOpen,html.psOpen body{background:#fff!important}html.psOpen{height:auto!important;min-height:0!important;overflow:visible!important}html.psOpen>:not(#psOv){display:none!important}
 #psOv{position:static!important;inset:auto;display:block!important;height:auto!important;overflow:visible!important;background:none!important;-webkit-backdrop-filter:none;backdrop-filter:none;color:#000}
 #psOv .ps-bar,#psOv .ps-tip{display:none!important}#psOv .ps-scroll{overflow:visible!important;padding:0!important;zoom:1!important}
 .ps-sheet{max-width:none;margin:0;border-radius:0;box-shadow:none;padding:0;font-size:10.5pt;break-after:page;page-break-after:always;break-inside:avoid}
 .ps-sheet:last-child{break-after:auto;page-break-after:auto}.ps-hd{flex-direction:row!important}.ps-ttl{text-align:right!important}}
/* lists (CEO + driver page) */
.psl{display:grid;gap:8px}.psl-row{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:4px 10px;align-items:center;padding:12px 14px;border-radius:14px;border:1px solid var(--line,#2b2b2b);background:var(--card,#151515);color:var(--ink,#f5f1e6);text-align:left;font:inherit;cursor:pointer;width:100%;min-height:56px}
.psl-row:hover{border-color:rgba(212,175,55,.55)}.psl-row:focus-visible{outline:3px solid #d4af37;outline-offset:2px}.psl-row b{font-weight:700;overflow-wrap:anywhere}.psl-row small{grid-column:1;font-size:13px;color:var(--soft,#a8a29a)}
.psl-row .amt{grid-row:1/3;grid-column:2;text-align:right;font:700 18px 'Space Grotesk',Inter,sans-serif;font-variant-numeric:tabular-nums;white-space:nowrap}.psl-row .amt i{display:block;font:600 12px Inter,sans-serif;font-style:normal;color:#d4af37;margin-top:2px}
.psl-pill{display:inline-block;font-size:11.5px;padding:1px 8px;border-radius:99px;border:1px solid rgba(212,175,55,.45);color:#d4af37;margin-left:6px;vertical-align:1px}.psl-pill.bad{border-color:rgba(255,138,128,.5);color:#ff8a80}
.psl-hd{display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:space-between;margin:0 0 10px}.psl-wk{display:flex;gap:6px;overflow-x:auto;padding:2px 0 8px;margin:0 0 6px;scrollbar-width:none}
.psl-wk button{flex:none;min-height:40px;padding:0 12px;border-radius:99px;border:1px solid var(--line,#2b2b2b);background:none;color:var(--ink,#f5f1e6);font:600 13.5px Inter,sans-serif;cursor:pointer}.psl-wk button[aria-pressed="true"]{background:#d4af37;border-color:#d4af37;color:#0b0b0b}
#psDrv{margin-top:22px}#psDrv h2{margin:0 0 4px}`;
function css(){if(document.getElementById('ps-css'))return;const s=document.createElement('style');s.id='ps-css';s.textContent=CSS;document.head.appendChild(s)}

// ---------- Viewer / print ----------
let lastFocus=null;
function open(list,title){css();list=(Array.isArray(list)?list:[list]).filter(Boolean);if(!list.length){toast('No statement for that week');return null}
 close(true);lastFocus=document.activeElement;const ov=document.createElement('div');ov.id='psOv';ov.setAttribute('role','dialog');ov.setAttribute('aria-modal','true');
 const t=title||(list.length===1?'Pay statement':list.length+' pay statements');ov.setAttribute('aria-label',t);
 ov.innerHTML=`<div class="ps-bar"><button type="button" class="ps-b" data-ps="close" aria-label="Close statements">← Back</button><h2>${esc(t)}</h2><button type="button" class="ps-b gold" data-ps="print">Download PDF</button></div>
 <div class="ps-scroll"><p class="ps-tip">Tap <b>Download PDF</b>, then choose <b>Save as PDF</b> (on iPhone: Print → Share → Save to Files). ${list.length>1?'Each statement prints on its own page.':'It prints on one page.'}</p>${list.map(s=>html(s,s)).join('')}</div>`;
 document.documentElement.appendChild(ov);document.documentElement.classList.add('psOpen');
 ov.addEventListener('click',e=>{const b=e.target.closest('[data-ps]');if(!b)return;if(b.dataset.ps==='close')close();else if(b.dataset.ps==='print')print()});
 document.addEventListener('keydown',onKey,true);
 ov.addEventListener('keydown',e=>{if(e.key==='Tab'){const f=[...ov.querySelectorAll('button')];if(!f.length)return;const i=f.indexOf(document.activeElement);if(e.shiftKey&&i<=0){e.preventDefault();f[f.length-1].focus()}else if(!e.shiftKey&&i===f.length-1){e.preventDefault();f[0].focus()}}});
 setTimeout(()=>{const b=ov.querySelector('[data-ps="close"]');b&&b.focus()},30);return ov}
function onKey(e){if(e.key==='Escape'&&document.getElementById('psOv')){e.preventDefault();e.stopPropagation();close()}}
function close(quiet){document.removeEventListener('keydown',onKey,true);const ov=document.getElementById('psOv');if(ov)ov.remove();document.documentElement.classList.remove('psOpen');if(!quiet&&lastFocus&&lastFocus.focus&&lastFocus.isConnected)try{lastFocus.focus()}catch(e){}}
function print(){try{window.print()}catch(e){toast('Printing isn\'t available here. Take a screenshot instead.')}}
function toast(m){try{if(A()&&A().toast)return A().toast(m)}catch(e){}const t=document.createElement('div');t.setAttribute('role','status');t.textContent=m;t.style.cssText='position:fixed;left:50%;bottom:calc(90px + env(safe-area-inset-bottom));transform:translateX(-50%);z-index:2147483000;background:#151515;color:#f5f1e6;border:1px solid #d4af37;border-radius:12px;padding:10px 14px;font:600 14px Inter,sans-serif;max-width:90%';document.documentElement.appendChild(t);setTimeout(()=>t.remove(),2600)}

// ---------- Driver page ----------
// mountDriver(payPane, P): adds "Pay statements" under Weekly pay. Uses P.stm (portal JSON) only.
function mountDriver(pane,P,o={}){css();if(!pane||!P)return;let box=pane.querySelector('#psDrv');if(!box){box=document.createElement('section');box.id='psDrv';pane.appendChild(box)}
 const S=P.stm&&Array.isArray(P.stm.l)?P.stm.l:null;
 if(!S){box.innerHTML='';box.hidden=true;return}box.hidden=false;
 box.innerHTML=`<h2>Pay statements</h2><p class="note" style="margin:-2px 0 10px">One page per week, ready to save as a PDF for your records${P.gone?'':' or a loan or apartment application'}.</p>
 ${S.length?`<div class="psl">${S.map((s,i)=>`<button type="button" class="psl-row" data-psi="${i}" aria-label="Statement for ${esc(dMid(s.w))} to ${esc(dMid(s.e))}, ${esc(money(s.t))}, ${esc(ST_TXT[s.st]||s.st)}"><b>${esc(dMid(s.w))} – ${esc(dMid(s.e))}${s.st==='paid'?'<span class="psl-pill">Paid</span>':s.st==='overdue'?'<span class="psl-pill bad">Overdue</span>':''}</b><small>${esc(s.st==='paid'&&s.po?'Paid '+dMid(s.po):s.pd?'Pays '+dMid(s.pd):statusLine(s))} · ${s.r.reduce((a,r)=>a+r[1],0)} packages</small><span class="amt">${money(s.t)}<i>View</i></span></button>`).join('')}</div>`
 :'<p class="note">Your first statement shows up here after your first full week.</p>'}`;
 if(!box.dataset.ps){box.dataset.ps='1';box.addEventListener('click',e=>{const b=e.target.closest('[data-psi]');if(!b)return;const s=(P.stm.l||[])[+b.dataset.psi];if(s)open({...s,name:P.name||P.first||'',pm:P.stm.pm})})}}

// ---------- CEO app ----------
let selW=null,secBox=null;
function weekChoices(){const lw=lastWeek(),seen=new Set();for(let i=0;i<10;i++)seen.add(add(lw,-7*i));if(bridged())A().ledger().forEach(r=>{if(closed(r.w))seen.add(r.w)});return[...seen].sort().reverse().slice(0,10)}
function renderSection(){const D=A();if(!D||!D.section||!D.S||!D.S.loaded)return;css();
 try{secBox=D.section('stmts',{title:'Pay statements',kicker:'Payroll',note:'Printable weekly statements for every driver. Save as PDF or print.',owner:'paystmt'})}catch(e){return}
 if(!secBox)return;if(D.view!=='stmts'&&secBox.dataset.h)return;if(!bridged()){secBox.innerHTML='<p class="note">Update the app to make pay statements.</p>';return}
 const W=weekChoices();if(!selW||!W.includes(selW))selW=W[0];const L=forWeek(selW);
 const h=`<div class="psl-wk" role="group" aria-label="Pay week">${W.map(w=>`<button type="button" data-psw="${w}" aria-pressed="${w===selW}">${esc(dMid(w))} – ${esc(dMid(add(w,6)))}</button>`).join('')}</div>
 <div class="psl-hd"><span class="note">${L.length} ${L.length===1?'statement':'statements'} · pay date ${esc(dMid(add(selW,11)))}</span>${L.length?`<button type="button" class="btn sm" data-psall>🖨 All statements this week (${L.length})</button>`:''}</div>
 ${L.length?`<div class="psl">${L.map(s=>`<button type="button" class="psl-row" data-psn="${esc(s.name)}" aria-label="Statement for ${esc(s.name)}, ${esc(money(s.t))}"><b>${esc(s.name)}${s.gone?'<span class="psl-pill bad">Blacklisted</span>':''}${s.st==='paid'?'<span class="psl-pill">Paid</span>':s.st==='overdue'?'<span class="psl-pill bad">Overdue</span>':''}</b><small>${s.r.reduce((a,r)=>a+r[1],0)} packages · ${esc(s.pm)} · ${esc(s.no)}</small><span class="amt">${money(s.t)}<i>Statement</i></span></button>`).join('')}</div>`
 :'<div class="card" style="text-align:center;padding:22px"><b>No pay for this week</b><p class="note">Pick another week above.</p></div>'}`;
 if(secBox.dataset.h!==h){secBox.innerHTML=h;secBox.dataset.h=h}
 if(!secBox.dataset.ps){secBox.dataset.ps='1';secBox.addEventListener('click',e=>{const q=k=>e.target.closest('[data-'+k+']');let b;
  if(b=q('psw')){selW=b.dataset.psw;renderSection();const n=secBox.querySelector(`[data-psw="${selW}"]`);n&&n.focus();return}
  if(q('psall')){open(forWeek(selW),'All statements · week of '+dMid(selW));return}
  if(b=q('psn')){const s=build(b.dataset.psn,selW);s&&open(s)}})}}
// Driver profile (#driver/<id>): "Statement" buttons for their recent weeks
function renderProfile(){const D=A(),host=document.getElementById('profile');if(!host||!bridged()||!/^#driver\//.test(location.hash))return;
 const id=decodeURIComponent(location.hash.slice(8)),d=(D.S.drivers||[]).find(x=>x.id===id);let card=host.querySelector('#psProf');if(!d){card&&card.remove();return}
 const W=weeksFor(d.name,6);if(!card){card=document.createElement('div');card.id='psProf';card.className='card';card.style.marginTop='12px';host.appendChild(card)}
 const sig=d.name+'|'+W.join()+'|'+W.map(w=>{const x=D.ledger().find(r=>r.n===d.name&&r.w===w);return x?x.st+(x.owed||0):''}).join();if(card.dataset.sig===sig)return;card.dataset.sig=sig;
 card.innerHTML=`<h3 style="margin:0 0 4px">Pay statements</h3><p class="note" style="margin:0 0 10px">Printable weekly statement for ${esc(d.name.split(' ')[0])}. Save as PDF or print.</p>
 ${W.length?`<div class="psl">${W.map(w=>{const x=D.ledger().find(r=>r.n===d.name&&r.w===w)||{};return`<button type="button" class="psl-row" data-psprof="${w}" aria-label="Statement for week of ${esc(dMid(w))}"><b>${esc(dMid(w))} – ${esc(dMid(add(w,6)))}${x.st==='paid'?'<span class="psl-pill">Paid</span>':''}</b><small>${(+x.pk||0)} packages</small><span class="amt">${money(x.st==='paid'?x.owed:(x.bal!=null?x.bal:0))}<i>Statement</i></span></button>`}).join('')}</div>`:'<p class="note">No finished pay weeks yet.</p>'}`;
 if(!card.dataset.ps){card.dataset.ps='1';card.addEventListener('click',e=>{const b=e.target.closest('[data-psprof]');if(!b)return;const s=build(d.name,b.dataset.psprof);s&&open(s)})}}
// Payroll page: one link to the statements page
function renderPayrollLink(){const sec=document.querySelector('section[data-view="payroll"]');if(!sec||sec.querySelector('#psPayLink'))return;css();
 const a=document.createElement('a');a.id='psPayLink';a.href='#stmts';a.className='card';a.style.cssText='display:flex;justify-content:space-between;align-items:center;gap:10px;margin:0 0 12px;text-decoration:none;color:inherit;border-color:rgba(212,175,55,.45)';
 a.innerHTML='<span><b>🧾 Pay statements</b><span class="note" style="display:block">Printable PDF statement for each driver, or all at once</span></span><span style="color:#d4af37;font-weight:700">›</span>';
 const h=sec.querySelector('h2');h&&h.parentNode===sec?h.after(a):sec.insertBefore(a,sec.children[1]||null)}
function render(v){if(!A()||!A().S||!A().S.loaded)return;renderSection();if(v==='profile'||/^#driver\//.test(location.hash))renderProfile();if(v==='payroll'||v==='drivers')renderPayrollLink()}

window.DAPAYSTMT={build,weeksFor,forWeek,portalPart,html,open,close,print,mountDriver,lastWeek,stNo,render};
// CEO app only (DA bridge present): register with the app's repaint loop
if(document.getElementById('hubTiles')||window.DA){(window.DA_RENDER=window.DA_RENDER||[]).push(render);setTimeout(()=>{try{render(A()&&A().view)}catch(e){}},0)}
})();

// Driver page extras (driver.html). One call: mountDriverExtras(ctx) after the driver's data (P) is loaded.
// ctx = {fs, P, key, fb:{doc,getDoc,setDoc,addDoc,collection,serverTimestamp}, today:()=>'YYYY-MM-DD',
//        home, pay, help (pane elements), shrink:async file=>dataURL, readOnly:bool (owner "view as")}
// Writes: live/{key} · avail/{key} · miles/{key} · tips/{auto} · incidents/{auto} · undeliv/{key}_{tracking} (photo only, within 24h)
// Reads:  announcements/current · public/tips · avail/{key} · miles/{key}
export const IRS_RATE=0.70; // per mile, shown as an estimate. Check the current IRS rate each year.
const LIVE=[['loaded','📦','Loaded'],['out','🚚','On route'],['half','⏱️','Halfway'],['last','🏁','Last stops'],['done','✅','Done'],['issue','⚠️','Need help']];
const INC=[['accident','Car accident'],['injury','Injury'],['dog','Dog / animal'],['vehicle','Car trouble'],['property','Property damage'],['customer','Customer problem'],['other','Something else']];
const CHECK=['Phone charged + car charger','Scanner app opens','Vest / badge','Water + snacks','Gas for the full route','Car seats folded, trunk clear'];
const BADGES=[[3,'Clean 3','3 days in a row, nothing returned'],[7,'Clean week','7 clean days in a row'],[14,'Two clean weeks','14 clean days in a row'],[30,'Spotless 30','30 clean days in a row']];
const css=`
.dx{margin-top:14px}.dx h3{margin:0 0 4px;font-size:16px}.dx .sub{color:var(--soft,#9aa);font-size:12.5px;margin:0 0 10px}
.dxchips{display:flex;flex-wrap:wrap;gap:6px}.dxchip{appearance:none;border:1px solid var(--line,#333);background:rgba(255,255,255,.03);color:inherit;border-radius:99px;padding:8px 12px;font:600 13px/1 inherit;cursor:pointer;transition:transform .15s,background .2s,border-color .2s}
.dxchip:active{transform:scale(.96)}.dxchip.on{border-color:var(--gold,#d4af37);background:rgba(212,175,55,.14);color:var(--gold,#d4af37)}
.dxchip:disabled{opacity:.5;cursor:default}
.dxbar{height:10px;border-radius:99px;background:rgba(255,255,255,.07);overflow:hidden;margin:8px 0}.dxbar i{display:block;height:100%;background:linear-gradient(90deg,#b8902a,var(--gold,#d4af37),#f4dc8a);border-radius:99px;transition:width .6s cubic-bezier(.2,.8,.2,1)}
.dxann{border:1px solid rgba(212,175,55,.45);background:linear-gradient(135deg,rgba(212,175,55,.12),rgba(212,175,55,.03));border-radius:14px;padding:11px 12px;margin-bottom:8px;display:flex;gap:10px;align-items:flex-start}
.dxann p{margin:0;flex:1;font-size:14px;white-space:pre-wrap}.dxann button{appearance:none;border:0;background:none;color:var(--soft,#9aa);font-size:18px;line-height:1;cursor:pointer;padding:0 2px}
.dxwarn{border-color:rgba(255,138,128,.55);background:rgba(255,138,128,.07)}
.dxrow{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:9px 0;border-top:1px solid var(--line,#333)}.dxrow:first-child{border-top:0}
.dxcheck label{display:flex;gap:10px;align-items:center;padding:8px 0;font-size:14px;cursor:pointer}.dxcheck input{width:20px;height:20px;accent-color:var(--gold,#d4af37)}
.dxbadges{display:flex;gap:8px;flex-wrap:wrap}.dxbadge{flex:1 1 70px;text-align:center;border:1px solid var(--line,#333);border-radius:14px;padding:10px 6px;font-size:11.5px;color:var(--soft,#9aa)}
.dxbadge b{display:block;font-size:20px;margin-bottom:2px;filter:grayscale(1);opacity:.45}.dxbadge.got{border-color:rgba(212,175,55,.6);color:inherit;background:rgba(212,175,55,.08)}.dxbadge.got b{filter:none;opacity:1}
.dxcal{display:grid;grid-template-columns:repeat(7,1fr);gap:5px}.dxday{appearance:none;border:1px solid var(--line,#333);background:rgba(255,255,255,.02);color:inherit;border-radius:10px;padding:7px 0;font:600 12px/1.2 inherit;cursor:pointer}
.dxday small{display:block;font-weight:400;font-size:10px;color:var(--soft,#9aa)}.dxday.y{border-color:rgba(143,227,168,.6);background:rgba(143,227,168,.1)}.dxday.n{border-color:rgba(255,138,128,.55);background:rgba(255,138,128,.08);text-decoration:line-through}
.dx input[type=text],.dx input[type=number],.dx input[type=date],.dx select,.dx textarea{width:100%;box-sizing:border-box;background:rgba(255,255,255,.04);border:1px solid var(--line,#333);color:inherit;border-radius:10px;padding:10px;font:inherit;font-size:16px}
.dx textarea{min-height:74px;resize:vertical}.dx .grid2{display:grid;grid-template-columns:1fr 1fr;gap:8px}
.dxtip{padding:9px 0;border-top:1px solid var(--line,#333);font-size:14px}.dxtip:first-child{border-top:0}.dxtip small{color:var(--soft,#9aa);display:block}
.dxbig{font:700 26px/1.1 'Space Grotesk',sans-serif;color:var(--gold,#d4af37)}
.dxmsg{font-size:13px;margin-top:6px;min-height:1em}.dxmsg.bad{color:#ff8a80}.dxmsg.good{color:#8fe3a8}
#dxPrint{position:fixed;inset:0;z-index:9999;background:#fff;color:#111;overflow:auto;padding:24px;font:14px/1.45 -apple-system,Segoe UI,Roboto,sans-serif}
#dxPrint h1{font-size:20px;margin:0}#dxPrint table{width:100%;border-collapse:collapse;margin:12px 0}#dxPrint td,#dxPrint th{border-bottom:1px solid #ddd;padding:6px 4px;text-align:left}#dxPrint td.r,#dxPrint th.r{text-align:right}
#dxPrint .bar{display:flex;gap:8px;margin-bottom:18px}#dxPrint .bar button{padding:10px 14px;border-radius:10px;border:1px solid #111;background:#111;color:#fff;font-weight:700}#dxPrint .bar button.x{background:#fff;color:#111}
#dxPrint .muted{color:#666;font-size:12px}
@media print{body.dxprinting>*:not(#dxPrint){display:none!important}#dxPrint{position:static;padding:0}#dxPrint .bar{display:none}}
`;
const esc=s=>String(s==null?'':s).replace(/[&<>"]/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[x]));
const usd=n=>(n<0?'−':'')+'$'+Math.abs(+n||0).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
const addD=(d,n)=>{const x=new Date(d+'T12:00:00Z');x.setUTCDate(x.getUTCDate()+n);return x.toISOString().slice(0,10)};
const dname=d=>new Date(d+'T12:00:00Z').toLocaleDateString('en-US',{weekday:'short',timeZone:'UTC'});
const nice=d=>new Date(d+'T12:00:00Z').toLocaleDateString('en-US',{month:'short',day:'numeric',timeZone:'UTC'});
const ls={get:(k,d)=>{try{const v=localStorage.getItem(k);return v==null?d:JSON.parse(v)}catch(e){return d}},set:(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}}};

// ---- pure helpers (exported for tests) ----
export function cleanStreak(P){const rows=[];(P.weeks||[]).forEach(w=>(w.rows||[]).forEach(r=>rows.push(r)));const by={};rows.forEach(r=>{if(!by[r.date])by[r.date]={pk:0,f:0};by[r.date].pk+=+r.pk||0;by[r.date].f+=+r.f||0});
 const ds=Object.keys(by).filter(d=>by[d].pk>0).sort().reverse();let n=0;for(const d of ds){if(by[d].f>0)break;n++}return n}
export function weekPay(P){const w=(P.weeks||[]).find(x=>P.wk&&x.w===P.wk.w);return w?+w.total||0:0}
export function yearSummary(P,year,miles){const W=(P.weeks||[]).filter(w=>String(w.end||w.w).slice(0,4)===String(year));
 const paid=W.filter(w=>w.st==='paid').reduce((a,w)=>a+(+w.total||0),0),open=W.filter(w=>w.st!=='paid'&&w.st!=='carried').reduce((a,w)=>a+(+w.total||0),0);
 const pk=W.reduce((a,w)=>a+(+w.pk||0),0),days=new Set();W.forEach(w=>(w.rows||[]).forEach(r=>days.add(r.date)));
 const mi=Object.entries(miles||{}).filter(([d])=>d.slice(0,4)===String(year)).reduce((a,[,m])=>a+(+m||0),0);
 return{year:+year,paid:Math.round(paid*100)/100,open:Math.round(open*100)/100,pk,days:days.size,weeks:W.length,miles:Math.round(mi*10)/10,mileDeduction:Math.round(mi*IRS_RATE*100)/100}}
export function expiring(P,within=30){const o=[];const D=P.docs||{};[['license','Driver\'s license'],['insurance','Car insurance']].forEach(([k,l])=>{const x=D[k];if(x&&x.exp&&x.expDays!=null&&x.expDays<=within)o.push({k,label:l,exp:x.exp,days:x.expDays})});return o}

export function mountDriverExtras(ctx){
 const {fs,key,fb}=ctx;let P=ctx.P;const RO=!!ctx.readOnly,today=()=>ctx.today();
 if(!document.getElementById('dxCss')){const s=document.createElement('style');s.id='dxCss';s.textContent=css;document.head.appendChild(s)}
 const mk=(host,id,where)=>{if(!host)return null;let el=document.getElementById(id);if(!el){el=document.createElement('div');el.id=id;el.className='dx';where==='top'?host.prepend(el):host.appendChild(el)}return el};
 const base=()=>({driverId:P.driverId,portal:key});
 const roNote=RO?'<p class="note sub">View only. The driver\'s answers show here.</p>':'';
 const msg=(el,t,k)=>{if(el){el.textContent=t;el.className='dxmsg'+(k?' '+k:'')}};
 const st={ann:null,tips:[],avail:{},miles:{},live:ls.get('dxLive:'+key,null)};

 // ---------- Home: announcements, boost, document reminders ----------
 const top=mk(ctx.home,'dxTop','top');
 function rTop(){if(!top)return;const hid=ls.get('dxHid',[]),A=st.ann||{},items=(A.items||[]).filter(x=>x&&x.text&&!hid.includes(x.id)&&!(x.expires&&x.expires<today())).slice(0,5);
  const b=A.boost&&+A.boost.amount>0&&(!A.boost.until||A.boost.until>=today())?A.boost:null;
  const ex=expiring(P);
  top.innerHTML=items.map(x=>`<div class="dxann" data-ann="${esc(x.id)}"><span>📣</span><p>${esc(x.text)}</p><button type="button" aria-label="Hide" data-dx="hide" data-id="${esc(x.id)}">×</button></div>`).join('')+
  (b?`<div class="dxann" id="dxBoost"><span>🚀</span><p><b>Referral boost:</b> ${usd(b.amount)} extra for every driver you bring in${b.until?' through '+nice(b.until):''}.${b.note?' '+esc(b.note):''}</p></div>`:'')+
  ex.map(x=>`<div class="dxann dxwarn" data-exp="${x.k}"><span>🪪</span><p><b>${x.label} ${x.days<0?'expired '+nice(x.exp):'expires '+nice(x.exp)}</b> — ${x.days<0?'send a photo of the new one today so you can keep driving.':'send a photo of the new one before then.'}</p></div>`).join('');
  top.style.display=top.innerHTML?'':'none'}

 // ---------- Home: live route status ----------
 const live=mk(ctx.home,'dxLive');
 function rLive(){if(!live)return;const L=st.live&&st.live.date===today()?st.live:null;
  live.innerHTML=`<div class="card"><h3>Route status</h3><p class="sub">Tap where you are. The office sees it right away — no calls needed.</p>${roNote}
  <div class="dxchips">${LIVE.map(([k,i,l])=>`<button type="button" class="dxchip${L&&L.status===k?' on':''}" data-dx="live" data-v="${k}"${RO?' disabled':''}>${i} ${l}</button>`).join('')}</div>
  <div class="grid2" style="margin-top:10px;align-items:end"><label class="sub" style="margin:0">Packages left<input type="number" id="dxLeft" inputmode="numeric" min="0" max="400" value="${L&&L.left!=null?L.left:''}"${RO?' disabled':''}></label>
  <button type="button" class="btn sm" data-dx="left"${RO?' disabled':''}>Update</button></div><div class="dxmsg" id="dxLiveMsg">${L?'Last update '+new Date(L.ms||Date.now()).toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit',timeZone:'America/Phoenix'}):''}</div></div>`}
 async function sendLive(status,left){const L=st.live&&st.live.date===today()?st.live:{};const v={...base(),date:today(),status:status||L.status||'out',left:left!=null?left:(L.left!=null?L.left:-1),at:fb.serverTimestamp()};
  try{await fb.setDoc(fb.doc(fs,'live/'+key),v);st.live={date:v.date,status:v.status,left:v.left,ms:Date.now()};ls.set('dxLive:'+key,st.live);rLive();msg(document.getElementById('dxLiveMsg'),'Sent ✓','good')}
  catch(e){msg(document.getElementById('dxLiveMsg'),'Couldn\'t send — check your signal and try again.','bad')}}

 // ---------- Home: route checklist (this phone only, resets each day) ----------
 const chk=mk(ctx.home,'dxChk');
 function rChk(){if(!chk)return;const s=ls.get('dxChk:'+key,{});const on=s.date===today()?s.on||[]:[];const n=on.length;
  chk.innerHTML=`<div class="card dxcheck"><h3>Before you roll</h3><p class="sub">${n===CHECK.length?'All set — have a great route! 🚀':n+' of '+CHECK.length+' done'}</p><div class="dxbar"><i style="width:${Math.round(n/CHECK.length*100)}%"></i></div>
  ${CHECK.map((t,i)=>`<label><input type="checkbox" data-dx="chk" data-i="${i}"${on.includes(i)?' checked':''}> ${t}</label>`).join('')}</div>`}

 // ---------- Home: earnings goal ----------
 const goal=mk(ctx.home,'dxGoal');
 function rGoal(){if(!goal)return;{const gb=document.getElementById('dskGoals');if(gb&&!gb.hidden&&goal.parentNode!==gb)gb.appendChild(goal)}const g=+ls.get('dxGoal:'+key,0)||0,have=weekPay(P),rate=P.wk&&+P.wk.rate||0,left=Math.max(0,g-have),pct=g?Math.min(100,Math.round(have/g*100)):0;
  goal.innerHTML=`<div class="card"><h3>Pay goal this week</h3>${g?`<div class="dxbig">${usd(have)} <span class="sub" style="font-size:14px">of ${usd(g)}</span></div><div class="dxbar"><i style="width:${pct}%"></i></div>
  <p class="sub" id="dxGoalTxt">${left<=0?'Goal hit! Everything from here is extra.':usd(left)+' to go'+(rate?' — about '+Math.ceil(left/rate)+' more packages.':'.')}</p>`:'<p class="sub">Set a target and watch it fill up as your days are approved.</p>'}
  <div class="grid2"><input type="number" id="dxGoalIn" inputmode="decimal" min="0" placeholder="Weekly goal, e.g. 900" value="${g||''}"><button type="button" class="btn sm ghost" data-dx="goal">${g?'Change goal':'Set goal'}</button></div></div>`}

 // ---------- Home: clean-streak badges ----------
 const bdg=mk(ctx.home,'dxBadges');
 function rBadges(){if(!bdg)return;if(P&&!P.gone&&P.strk&&P.strk.v===1){bdg.hidden=true;bdg.innerHTML='';return}bdg.hidden=false;const n=cleanStreak(P),nx=BADGES.find(b=>n<b[0]);
  bdg.innerHTML=`<div class="card"><h3>Clean streak: ${n} day${n===1?'':'s'}</h3><p class="sub">${nx?(nx[0]-n)+' more clean day'+(nx[0]-n===1?'':'s')+' for “'+nx[1]+'”':'You\'ve earned every streak badge. Legendary.'}</p>
  <div class="dxbadges">${BADGES.map(([k,l,d])=>`<div class="dxbadge${n>=k?' got':''}" title="${d}"><b>${k>=30?'💎':k>=14?'🏆':k>=7?'⭐':'✨'}</b>${l}</div>`).join('')}</div></div>`}

 // ---------- Home: availability (next 14 days) ----------
 const av=mk(ctx.home,'dxAvail');
 function rAvail(){if(!av)return;const t=today(),days=Array.from({length:14},(_,i)=>addD(t,i+1));
  av.innerHTML=`<div class="card"><h3>When can you work?</h3><p class="sub">Tap a day: ✓ available, tap again ✗ off, again to clear. It helps us plan routes.</p>${roNote}
  <div class="dxcal">${days.map(d=>{const v=st.avail[d]||'';return `<button type="button" class="dxday ${v}" data-dx="day" data-d="${d}"${RO?' disabled':''}><small>${dname(d)}</small>${+d.slice(8)}</button>`}).join('')}</div>
  <div class="dxmsg" id="dxAvMsg"></div></div>`}
 let avT=null;function saveAvail(){clearTimeout(avT);avT=setTimeout(async()=>{const t=today(),days={};Object.entries(st.avail).forEach(([d,v])=>{if(d>t&&(v==='y'||v==='n'))days[d]=v});
  try{await fb.setDoc(fb.doc(fs,'avail/'+key),{...base(),days,at:fb.serverTimestamp()});msg(document.getElementById('dxAvMsg'),'Saved ✓','good')}catch(e){msg(document.getElementById('dxAvMsg'),'Couldn\'t save — try again.','bad')}},500)}

 // ---------- Home: route tips ----------
 const tips=mk(ctx.home,'dxTips');
 function rTips(){if(!tips)return;const acc=(P.plan||[]).find(x=>x.date===today())?.account||'';const T=st.tips.slice().sort((a,b)=>(b.area===acc)-(a.area===acc)).slice(0,6);
  tips.innerHTML=`<div class="card"><h3>Route tips</h3><p class="sub">Gate codes stay off here. Share what helps — parking, tricky complexes, best order.</p>
  ${T.length?T.map(x=>`<div class="dxtip">${esc(x.text)}<small>${x.area?esc(x.area)+' · ':''}from ${esc(x.by||'a driver')}</small></div>`).join(''):'<p class="sub">No tips yet. Be the first!</p>'}
  ${RO?'':`<details style="margin-top:8px"><summary class="sub" style="cursor:pointer">Share a tip</summary><input type="text" id="dxTipArea" maxlength="40" placeholder="Area or route (optional)" value="${esc(acc)}" style="margin:8px 0">
  <textarea id="dxTipText" maxlength="280" placeholder="e.g. Park on the north side of Ocotillo Apts — the mailroom opens at 9"></textarea><button type="button" class="btn sm" data-dx="tip" style="margin-top:8px">Send for review</button><div class="dxmsg" id="dxTipMsg"></div></details>`}</div>`}

 // ---------- Pay: stubs, year-end summary, mileage ----------
 const pay=mk(ctx.pay,'dxPay');
 function rPay(){if(!pay)return;const W=(P.weeks||[]).slice().sort((a,b)=>b.w.localeCompare(a.w)),y=+today().slice(0,4),yrs=[y,y-1].filter(x=>(P.weeks||[]).some(w=>String(w.end||w.w).slice(0,4)==x)||x===y);
  const mt=today(),M=Object.entries(st.miles).filter(([d])=>d.slice(0,4)==y),mi=M.reduce((a,[,m])=>a+(+m||0),0);
  pay.innerHTML=`<div class="card"><h3>Pay stubs</h3><p class="sub">Save any week as a PDF (Share → Print → Save to Files, or “Save as PDF”).</p>
  ${W.length?`<div class="grid2"><select id="dxStubW">${W.map(w=>`<option value="${w.w}">${nice(w.w)} – ${nice(w.end||addD(w.w,6))} · ${usd(w.total)}</option>`).join('')}</select><button type="button" class="btn sm" data-dx="stub">Open stub</button></div>`:'<p class="sub">Your first stub shows here after your first approved day.</p>'}</div>
  <div class="card" style="margin-top:14px"><h3>Year-end summary</h3><p class="sub">Totals for your taxes. You're paid as a contractor (1099-NEC). Not tax advice.</p>
  <div class="grid2"><select id="dxYear">${yrs.map(x=>`<option>${x}</option>`).join('')}</select><button type="button" class="btn sm ghost" data-dx="year">Open summary</button></div></div>
  <div class="card" style="margin-top:14px"><h3>Mileage log</h3><p class="sub">Log your route miles each day. ${y}: <b>${Math.round(mi*10)/10} mi</b> ≈ ${usd(mi*IRS_RATE)} at ${Math.round(IRS_RATE*100)}¢/mile (estimate — check the current IRS rate).</p>${roNote}
  <div class="grid2"><input type="date" id="dxMiD" value="${mt}" max="${mt}"${RO?' disabled':''}><input type="number" id="dxMiN" inputmode="decimal" min="0" max="500" step="0.1" placeholder="Miles" value="${st.miles[mt]!=null?st.miles[mt]:''}"${RO?' disabled':''}></div>
  <button type="button" class="btn sm" data-dx="miles" style="margin-top:8px"${RO?' disabled':''}>Save miles</button><div class="dxmsg" id="dxMiMsg"></div>
  ${M.length?`<div style="margin-top:8px">${M.sort((a,b)=>b[0].localeCompare(a[0])).slice(0,7).map(([d,m])=>`<div class="dxrow"><span>${dname(d)} ${nice(d)}</span><b>${m} mi</b></div>`).join('')}</div>`:''}</div>`}
 function printDoc(html){let o=document.getElementById('dxPrint');if(o)o.remove();o=document.createElement('div');o.id='dxPrint';o.setAttribute('role','dialog');
  o.innerHTML=`<div class="bar"><button type="button" data-dx="print">Save as PDF / Print</button><button type="button" class="x" data-dx="closeprint">Close</button></div>${html}`;document.body.appendChild(o);document.body.classList.add('dxprinting');
  try{history.pushState({dxPrint:1},'')}catch(e){}}
 function closePrint(){const o=document.getElementById('dxPrint');if(o)o.remove();document.body.classList.remove('dxprinting')}
 const head=t=>`<h1>D.A. Logistics</h1><div class="muted">Phoenix, AZ · (520) 370-2162</div><h2 style="font-size:16px;margin:16px 0 0">${t}</h2><div>${esc(P.name||'')}</div>`;
 function stub(wk){const w=(P.weeks||[]).find(x=>x.w===wk);if(!w)return;const rows=(w.rows||[]).slice().sort((a,b)=>a.date.localeCompare(b.date));
  printDoc(head('Pay stub · '+nice(w.w)+' – '+nice(w.end||addD(w.w,6))+', '+w.w.slice(0,4))+`<div class="muted">Status: ${w.st==='paid'?'Paid'+(w.paidOn?' '+nice(w.paidOn):''):w.payday?'Pays '+nice(w.payday):esc(w.st)}</div>
  <table><tr><th>Day</th><th class="r">Packages</th><th class="r">Returned</th><th class="r">Pay</th></tr>${rows.map(r=>`<tr><td>${dname(r.date)} ${nice(r.date)}</td><td class="r">${r.pk}</td><td class="r">${r.f||0}</td><td class="r">${usd(r.pay)}</td></tr>`).join('')}
  ${(w.lines||[]).map(l=>`<tr><td colspan="3">${esc(l.label)}</td><td class="r">${usd(l.amount)}</td></tr>`).join('')}
  <tr><th colspan="3">Total</th><th class="r">${usd(w.total)}</th></tr></table><div class="muted">Independent contractor pay. No taxes withheld.</div>`)}
 function yearDoc(y){const s=yearSummary(P,y,st.miles);
  printDoc(head('Year-end summary · '+y)+`<table><tr><td>Paid to you in ${y}</td><td class="r"><b>${usd(s.paid)}</b></td></tr>${s.open?`<tr><td>Earned, not paid yet</td><td class="r">${usd(s.open)}</td></tr>`:''}
  <tr><td>Weeks worked</td><td class="r">${s.weeks}</td></tr><tr><td>Days worked</td><td class="r">${s.days}</td></tr><tr><td>Packages delivered</td><td class="r">${s.pk.toLocaleString()}</td></tr>
  <tr><td>Miles you logged</td><td class="r">${s.miles.toLocaleString()}</td></tr><tr><td>Mileage estimate at ${Math.round(IRS_RATE*100)}¢/mile</td><td class="r">${usd(s.mileDeduction)}</td></tr></table>
  <div class="muted">You'll get a 1099-NEC from D.A. Logistics for amounts paid in ${y}. The mileage figure is an estimate — check the current IRS standard mileage rate and talk to a tax professional. This is not tax advice.</div>`)}

 // ---------- Help: incident report + photo for a not-delivered package ----------
 const help=mk(ctx.help,'dxHelp','top');let incImg='',undImg='';
 function rHelp(){if(!help)return;const t=today(),U=(P.undeliv||[]).filter(x=>x&&x.tracking&&x.date>=addD(t,-1));
  help.innerHTML=`<div class="card"><h3>Report an incident</h3><p class="sub">Accident, injury, dog, car trouble — tell us right away. If anyone is hurt, call 911 first.</p>${roNote}
  ${RO?'':`<div class="dxchips" id="dxIncK">${INC.map(([k,l],i)=>`<button type="button" class="dxchip${i===0?' on':''}" data-dx="inck" data-v="${k}">${l}</button>`).join('')}</div>
  <textarea id="dxIncNote" maxlength="500" placeholder="What happened, where, and is everyone OK?" style="margin-top:8px"></textarea>
  <label class="btn sm ghost" style="margin-top:8px;display:inline-flex">📷 Add photo<input type="file" accept="image/*" capture="environment" id="dxIncPh" hidden></label> <span class="sub" id="dxIncPhS"></span>
  <div><button type="button" class="btn sm" data-dx="inc" style="margin-top:8px">Send report</button></div><div class="dxmsg" id="dxIncMsg"></div>`}</div>
  ${U.length&&!RO?`<div class="card" style="margin-top:14px"><h3>Add a photo to a not-delivered package</h3><p class="sub">Within 24 hours of reporting it. A photo of the door, gate or label helps us fix it fast.</p>
  <select id="dxUndT">${U.map(x=>`<option value="${esc(x.tracking)}">${esc(x.tracking)} · ${nice(x.date)}</option>`).join('')}</select>
  <label class="btn sm ghost" style="margin-top:8px;display:inline-flex">📷 Choose photo<input type="file" accept="image/*" capture="environment" id="dxUndPh" hidden></label> <span class="sub" id="dxUndPhS"></span>
  <div><button type="button" class="btn sm" data-dx="undph" style="margin-top:8px">Send photo</button></div><div class="dxmsg" id="dxUndMsg"></div></div>`:''}`}

 // ---------- events ----------
 const root=document;if(!window.__dxBound){window.__dxBound=true;
  root.addEventListener('change',async ev=>{const t=ev.target;if(!t||!t.id)return;const H=window.__dxH;if(H)await H.change(t)});
  root.addEventListener('click',ev=>{const b=ev.target.closest&&ev.target.closest('[data-dx]');if(!b||b.tagName==='INPUT'&&b.type!=='checkbox')return;const H=window.__dxH;if(H)H.click(b,ev)});
  window.addEventListener('popstate',()=>{if(document.getElementById('dxPrint'))closePrintGlobal()})}
 function closePrintGlobal(){const o=document.getElementById('dxPrint');if(o)o.remove();document.body.classList.remove('dxprinting')}
 window.__dxH={
  async change(t){
   if(t.id==='dxIncPh'||t.id==='dxUndPh'){const f=t.files&&t.files[0];if(!f)return;const s=document.getElementById(t.id+'S');s.textContent='Preparing…';
    try{const img=ctx.shrink?await ctx.shrink(f):await new Promise((ok,no)=>{const r=new FileReader();r.onload=()=>ok(r.result);r.onerror=no;r.readAsDataURL(f)});if(t.id==='dxIncPh')incImg=img;else undImg=img;s.textContent='Photo ready ✓'}catch(e){s.textContent='That photo couldn\'t be read.'}try{t.value=''}catch(e){}}},
  async click(b,ev){const a=b.dataset.dx;
   if(a==='hide'){const h=ls.get('dxHid',[]);h.push(b.dataset.id);ls.set('dxHid',h.slice(-50));rTop();return}
   if(RO&&!['stub','year','print','closeprint','chk'].includes(a))return;
   if(a==='live')return sendLive(b.dataset.v,null);
   if(a==='left'){const n=parseInt(document.getElementById('dxLeft').value,10);if(!(n>=0&&n<=400))return msg(document.getElementById('dxLiveMsg'),'Enter 0–400.','bad');return sendLive(null,n)}
   if(a==='chk'){const s=ls.get('dxChk:'+key,{}),on=s.date===today()?s.on||[]:[],i=+b.dataset.i,n=b.checked?[...new Set([...on,i])]:on.filter(x=>x!==i);ls.set('dxChk:'+key,{date:today(),on:n});setTimeout(rChk,0);return}
   if(a==='goal'){const g=Math.max(0,Math.min(20000,Math.round(+document.getElementById('dxGoalIn').value||0)));ls.set('dxGoal:'+key,g);rGoal();return}
   if(a==='day'){const d=b.dataset.d,v=st.avail[d]||'',n=v===''?'y':v==='y'?'n':'';if(n)st.avail[d]=n;else delete st.avail[d];b.className='dxday '+n;saveAvail();return}
   if(a==='tip'){const tx=document.getElementById('dxTipText').value.trim(),ar=document.getElementById('dxTipArea').value.trim().slice(0,40),m=document.getElementById('dxTipMsg');
    if(tx.length<8)return msg(m,'Write a little more so it helps.','bad');if(/\b(gate|code|door)\s*(code|#|is)?\s*:?\s*#?\d{3,}/i.test(tx))return msg(m,'Leave gate and door codes out — they stay private.','bad');
    b.disabled=true;try{await fb.addDoc(fb.collection(fs,'tips'),{...base(),area:ar,text:tx.slice(0,280),status:'new',at:fb.serverTimestamp()});document.getElementById('dxTipText').value='';msg(m,'Thanks! It shows here once the office approves it.','good')}catch(e){msg(m,'Couldn\'t send — try again.','bad')}b.disabled=false;return}
   if(a==='stub')return stub(document.getElementById('dxStubW').value);
   if(a==='year')return yearDoc(document.getElementById('dxYear').value);
   if(a==='print'){try{window.print()}catch(e){}return}
   if(a==='closeprint'){if(history.state&&history.state.dxPrint)history.back();else closePrint();return}
   if(a==='miles'){const d=document.getElementById('dxMiD').value,n=Math.round((+document.getElementById('dxMiN').value)*10)/10,m=document.getElementById('dxMiMsg');
    if(!/^\d{4}-\d{2}-\d{2}$/.test(d)||d>today())return msg(m,'Pick a day up to today.','bad');if(!(n>=0&&n<=500))return msg(m,'Enter 0–500 miles.','bad');
    const log={...st.miles,[d]:n};const ks=Object.keys(log).sort();while(ks.length>400)delete log[ks.shift()];
    try{await fb.setDoc(fb.doc(fs,'miles/'+key),{...base(),log,at:fb.serverTimestamp()});st.miles=log;rPay();msg(document.getElementById('dxMiMsg'),'Saved ✓','good')}catch(e){msg(m,'Couldn\'t save — try again.','bad')}return}
   if(a==='inck'){document.querySelectorAll('#dxIncK .dxchip').forEach(x=>x.classList.toggle('on',x===b));return}
   if(a==='inc'){const k=(document.querySelector('#dxIncK .dxchip.on')||{}).dataset?.v||'other',n=document.getElementById('dxIncNote').value.trim(),m=document.getElementById('dxIncMsg');
    if(n.length<5)return msg(m,'Tell us briefly what happened.','bad');b.disabled=true;msg(m,'Sending…');
    const v={...base(),date:today(),kind:k,note:n.slice(0,500),status:'open',at:fb.serverTimestamp()};if(incImg)v.img=incImg;
    try{await fb.addDoc(fb.collection(fs,'incidents'),v);incImg='';document.getElementById('dxIncNote').value='';document.getElementById('dxIncPhS').textContent='';msg(m,'Sent ✓ The office has it. If it\'s urgent, call (520) 370-2162.','good')}catch(e){msg(m,'Couldn\'t send. Call (520) 370-2162.','bad')}b.disabled=false;return}
   if(a==='undph'){const t=document.getElementById('dxUndT').value,m=document.getElementById('dxUndMsg');if(!undImg)return msg(m,'Choose a photo first.','bad');b.disabled=true;msg(m,'Sending…');
    try{await fb.setDoc(fb.doc(fs,'undeliv/'+key+'_'+t),{img:undImg,imgAt:fb.serverTimestamp()},{merge:true});undImg='';document.getElementById('dxUndPhS').textContent='';msg(m,'Photo added ✓','good')}catch(e){msg(m,'That one is past 24 hours or already closed — text the photo to (520) 370-2162.','bad')}b.disabled=false;return}
  }};

 // ---------- load ----------
 function renderAll(){rTop();rLive();rChk();rGoal();rBadges();rAvail();rTips();rPay();rHelp()}
 renderAll();
 const get=async p=>{try{const s=await fb.getDoc(fb.doc(fs,p));return s.exists()?s.data():null}catch(e){return null}};
 (async()=>{const [an,tp,avd,mi]=await Promise.all([get('announcements/current'),get('public/tips'),get('avail/'+key),get('miles/'+key)]);
  st.ann=an;try{st.tips=tp&&tp.json?JSON.parse(tp.json).items||[]:[]}catch(e){st.tips=[]}
  if(avd&&avd.days)Object.assign(st.avail,avd.days);if(mi&&mi.log)st.miles=mi.log;renderAll();window.__dxReady=true})();
 return{refresh(p){if(p)P=p;renderAll()},state:st}}

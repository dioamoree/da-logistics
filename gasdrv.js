// Gas-cost helper. One file, two places:
//  - driver.html (loaded with import('./gasdrv.js'), then window.DA_GAS.mountDriver(ctx)): a "Gas & take-home" card on Pay that uses
//    the driver's own mileage log (miles/{key}, kept by drvx.js), their car's MPG (mpg/{key}, strict shape) and the team's Phoenix
//    gas price (public/gas). Shows, per day and per week: miles, estimated gas $, pay for that day (from the pay rows already on their
//    page) and estimated take-home after gas. Everything gas-related is labeled as an estimate; nothing here changes pay.
//  - index.html (classic <script defer>): section #gas — the team sets the gas price (default $3.29/gal) and sees who logs miles.
// ctx = {fs, P, key, fb:{doc,getDoc,setDoc,serverTimestamp}, pay (Pay pane), today:()=>'YYYY-MM-DD', readOnly}
// window.DA_GAS = {DEF, math, mountDriver}
(function(){'use strict';
const DEF=3.29;
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const r2=n=>Math.round((+n||0)*100)/100,r1=n=>Math.round((+n||0)*10)/10;
const usd=n=>(n<0?'−':'')+'$'+Math.abs(+n||0).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
const addD=(d,n)=>{const x=new Date(d+'T12:00:00Z');x.setUTCDate(x.getUTCDate()+n);return x.toISOString().slice(0,10)};
const monday=d=>{const k=(new Date(d+'T12:00:00Z').getUTCDay()+6)%7;return addD(d,-k)};
const dlab=d=>new Date(d+'T12:00:00Z').toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric',timeZone:'UTC'});
const nice=d=>new Date(d+'T12:00:00Z').toLocaleDateString('en-US',{month:'short',day:'numeric',timeZone:'UTC'});
const okPrice=p=>typeof p==='number'&&isFinite(p)&&p>=1&&p<=15;
const okMpg=m=>typeof m==='number'&&isFinite(m)&&m>=5&&m<=150;
const IC={pump:'<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 21V5a2 2 0 0 1 2-2h7a2 2 0 0 1 2 2v16M3 21h13M7 8h5"/><path d="M15 9h2a2 2 0 0 1 2 2v6a1.5 1.5 0 0 0 3 0V8l-3-3"/></svg>',
 info:'<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/></svg>'};

// ---- pure math (used by the driver card and the tests) ----
// P = the driver's page data (weeks[].rows[] = {date,pk,f,pay}); miles = {date: miles}; mpg/price numbers (or null).
function math(P,miles,mpg,price,today){
 const pay={},pk={};(P&&P.weeks||[]).forEach(w=>(w.rows||[]).forEach(r=>{if(!r||!r.date)return;pay[r.date]=r2((pay[r.date]||0)+(+r.pay||0));pk[r.date]=(pk[r.date]||0)+(+r.pk||0)}));
 const M={};Object.entries(miles||{}).forEach(([d,m])=>{if(/^\d{4}-\d\d-\d\d$/.test(d)&&d<=today&&isFinite(+m))M[d]=+m});
 const can=okMpg(mpg)&&okPrice(price),gasOf=m=>can?r2(m/mpg*price):null;
 const day=d=>{const mi=M[d]!=null?M[d]:null,g=mi!=null?gasOf(mi):null,p=pay[d]!=null?pay[d]:null;return{date:d,mi,gas:g,pay:p,pk:pk[d]||0,net:p!=null&&g!=null?r2(p-g):null}};
 const days=[...new Set([...Object.keys(M),...Object.keys(pay)])].filter(d=>d<=today).sort().reverse().map(day);
 function week(from){const to=addD(from,6),L=days.filter(x=>x.date>=from&&x.date<=to);
  const mi=r1(L.reduce((a,x)=>a+(x.mi||0),0)),gas=can?r2(L.reduce((a,x)=>a+(x.gas||0),0)):null,p=r2(L.reduce((a,x)=>a+(x.pay||0),0));
  const noMi=L.filter(x=>x.pay!=null&&x.pay>0&&x.mi==null).length;
  return{from,to,mi,gas,pay:p,net:gas!=null?r2(p-gas):null,noMi,days:L.length,perMile:gas!=null&&mi>0?r2(gas/mi):null}}
 const m0=monday(today);
 return{can,days,week:week(m0),last:week(addD(m0,-7)),anyMiles:Object.keys(M).length>0,gasPerMile:can?r2(price/mpg):null}}

// ================= driver page =================
const css=`
.dgas{margin:14px 0;padding:16px;border-radius:22px;border:1px solid rgba(212,175,55,.42);background:radial-gradient(120% 90% at 100% 0,rgba(212,175,55,.16),transparent 60%),linear-gradient(160deg,#1a1710,#0f0e0b 70%);box-shadow:0 16px 40px rgba(0,0,0,.4);overflow:hidden}
.dgas .k{display:flex;align-items:center;gap:7px;font:700 11px/1 Inter,sans-serif;letter-spacing:.14em;color:#d4af37;text-transform:uppercase}
.dgas h3{margin:7px 0 2px;font:700 20px/1.15 'Space Grotesk',Inter,sans-serif}
.dgas .sub{margin:0;color:var(--soft,#a8a29a);font-size:13px}
.dgas .wk{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin:12px 0 0}
.dgas .wk div{background:rgba(255,255,255,.035);border:1px solid rgba(255,255,255,.08);border-radius:14px;padding:10px 12px;min-width:0}
.dgas .wk span{display:block;font-size:12px;color:var(--soft,#a8a29a)}.dgas .wk b{display:block;font:700 20px/1.2 'Space Grotesk',sans-serif;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}
.dgas .wk .hero{grid-column:1/-1;border-color:rgba(212,175,55,.5);background:rgba(212,175,55,.08)}.dgas .wk .hero b{font-size:28px;color:#f3d77a}
.dgas .seg{display:flex;gap:6px;margin:12px 0 0}.dgas .seg button{flex:1;appearance:none;border:1px solid rgba(255,255,255,.14);background:transparent;color:inherit;border-radius:99px;padding:8px 10px;font:600 13px Inter,sans-serif;cursor:pointer}
.dgas .seg button[aria-pressed=true]{border-color:#d4af37;color:#1a1405;background:linear-gradient(135deg,#f4dc8a,#d4af37 55%,#b8902a)}
.dgas .rows{margin:12px 0 0;border-top:1px solid rgba(255,255,255,.08)}
.dgas .row{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:2px 10px;padding:9px 0;border-bottom:1px solid rgba(255,255,255,.06);font-size:13.5px}
.dgas .row b{font-weight:600}.dgas .row em{font-style:normal;font:700 15px 'Space Grotesk',sans-serif;font-variant-numeric:tabular-nums;text-align:right}
.dgas .row small{grid-column:1/-1;color:var(--soft,#a8a29a);font-size:12.5px;overflow-wrap:anywhere}
.dgas .set{display:flex;gap:8px;align-items:flex-end;flex-wrap:wrap;margin:12px 0 0}.dgas .set label{flex:1 1 140px;font-size:12.5px;color:var(--soft,#a8a29a)}
.dgas input{width:100%;box-sizing:border-box;margin-top:4px;background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.14);color:inherit;border-radius:12px;padding:10px;font:inherit;font-size:16px}
.dgas .btn2{appearance:none;border:0;border-radius:12px;padding:11px 16px;font:700 14px Inter,sans-serif;cursor:pointer;color:#1a1405;background:linear-gradient(135deg,#f4dc8a,#d4af37 55%,#b8902a)}
.dgas .btn2.gh{background:transparent;color:#d4af37;border:1px solid rgba(212,175,55,.55)}.dgas .btn2:disabled{opacity:.5;cursor:default}
.dgas .msg{min-height:1em;font-size:13px;margin:6px 0 0}.dgas .msg.bad{color:#ff8a80}.dgas .msg.good{color:#8fe3a8}
.dgas .tip{display:flex;gap:8px;align-items:flex-start;margin:12px 0 0;padding:10px 12px;border-radius:14px;border:1px dashed rgba(212,175,55,.45);background:rgba(212,175,55,.05);font-size:12.5px;color:#e9e2d0}.dgas .tip svg{flex:none;color:#d4af37;margin-top:1px}
.dgas .empty{margin:12px 0 0;padding:12px;border-radius:14px;background:rgba(255,255,255,.03);border:1px solid rgba(255,255,255,.08);font-size:14px}
`;
function mountDriver(ctx){
 const {fs,key,fb}=ctx;let P=ctx.P;const RO=!!ctx.readOnly,today=()=>ctx.today();
 if(!ctx.pay||(P&&P.gone))return{refresh(){}};
 if(!document.getElementById('dgasCss')){const s=document.createElement('style');s.id='dgasCss';s.textContent=css;document.head.appendChild(s)}
 let box=document.getElementById('dgas');
 if(!box){box=document.createElement('section');box.id='dgas';box.className='dgas';box.setAttribute('aria-label','Gas and take-home');
  const after=ctx.pay.querySelector('#dxPay');after?after.after(box):ctx.pay.appendChild(box)}
 const st={miles:{},mpg:null,price:DEF,priceAt:null,set:false,wk:'this',loaded:false};
 const get=async p=>{try{const s=await fb.getDoc(fb.doc(fs,p));return s.exists()?s.data():null}catch(e){return null}};
 async function load(){const [mi,mp,gp]=await Promise.all([get('miles/'+key),get('mpg/'+key),get('public/gas')]);
  st.miles=mi&&mi.log&&typeof mi.log==='object'?mi.log:{};st.mpg=mp&&okMpg(+mp.mpg)?+mp.mpg:null;
  if(gp&&okPrice(+gp.price)){st.price=+gp.price;st.priceAt=typeof gp.at==='number'?gp.at:null}
  st.loaded=true;render()}
 const priceLine=()=>`Phoenix gas ≈ <b>${usd(st.price)}/gal</b> · team estimate${st.priceAt?', updated '+esc(nice(new Date(st.priceAt).toLocaleDateString('en-CA',{timeZone:'America/Phoenix'}))):''}`;
 function setForm(){return`<div class="set"><label>Your car's MPG (miles per gallon)<input id="dgMpg" type="number" inputmode="decimal" min="5" max="150" step="0.1" placeholder="e.g. 25" value="${st.mpg!=null?st.mpg:''}"${RO?' disabled':''}></label>
  <button type="button" class="btn2" data-dg="mpg"${RO?' disabled':''}>${st.mpg!=null?'Update':'Save MPG'}</button></div><p class="msg" id="dgMsg" role="status"></p>`}
 function place(){const dx=ctx.pay.querySelector('#dxPay');if(dx&&dx.nextElementSibling!==box)dx.after(box)}
 function render(){if(!box||!st.loaded)return;place();const t=today(),M=math(P,st.miles,st.mpg,st.price,t);
  let h=`<span class="k">${IC.pump} Gas &amp; take-home</span><h3>What's left after gas</h3><p class="sub">${priceLine()}</p>`;
  if(RO)h+='<p class="sub" style="margin-top:6px">View only. The driver\'s own MPG and miles show here.</p>';
  if(st.mpg==null||st.set){h+=(st.mpg==null?'<p class="empty">Set your car\'s MPG once and we\'ll estimate what gas costs you each day. Find it on your dashboard trip screen, or use about 25 for a typical sedan.</p>':'')+setForm()}
  if(!M.anyMiles){h+=`<div class="empty"><b>Log your miles to see gas costs.</b><br>Use the Mileage log on this page after each route. <button type="button" class="btn2 gh" data-dg="log" style="margin-top:8px">Log today's miles</button></div>`}
  else if(M.can){const W=st.wk==='last'?M.last:M.week;
   h+=`<div class="seg" role="group" aria-label="Which week"><button type="button" data-dg="wk" data-w="this" aria-pressed="${st.wk!=='last'}">This week</button><button type="button" data-dg="wk" data-w="last" aria-pressed="${st.wk==='last'}">Last week</button></div>
   <div class="wk" id="dgWeek"><div class="hero"><span>Take-home after gas (estimate) · ${esc(nice(W.from))} – ${esc(nice(W.to))}</span><b>${usd(W.net)}</b></div>
   <div><span>Pay</span><b>${usd(W.pay)}</b></div><div><span>Gas ≈</span><b>${usd(W.gas)}</b></div>
   <div><span>Miles</span><b>${W.mi.toLocaleString('en-US')}</b></div><div><span>Gas per mile ≈</span><b>${M.gasPerMile!=null?'$'+M.gasPerMile.toFixed(2):'—'}</b></div></div>
   ${W.noMi?`<p class="sub" style="margin-top:8px">${W.noMi} work day${W.noMi>1?'s':''} this ${st.wk==='last'?'week':'week so far'} ha${W.noMi>1?'ve':'s'} no miles logged — gas for ${W.noMi>1?'those days':'that day'} isn't counted. <button type="button" class="btn2 gh" data-dg="log" style="padding:6px 10px;font-size:12.5px">Log miles</button></p>`:''}
   <div class="rows" id="dgDays">${M.days.slice(0,14).map(x=>`<div class="row" data-dgday="${esc(x.date)}"><b>${esc(dlab(x.date))}</b><em>${x.net!=null?usd(x.net):x.pay!=null?usd(x.pay):'—'}</em>
    <small>${x.mi!=null?x.mi+' mi · gas ≈ '+usd(x.gas):'no miles logged'}${x.pay!=null?' · pay '+usd(x.pay)+(x.pk?' ('+x.pk+' pkgs)':''):' · no pay that day'}${x.net!=null?' · after gas ≈ '+usd(x.net):''}</small></div>`).join('')}</div>
   ${st.mpg!=null&&!st.set?`<p class="sub" style="margin-top:10px">Using ${st.mpg} MPG. <button type="button" class="btn2 gh" data-dg="edit" style="padding:6px 10px;font-size:12.5px"${RO?' disabled':''}>Change MPG</button></p>`:''}`}
  h+=`<div class="tip">${IC.info}<span><b>Keep your mileage log.</b> Independent contractors can often deduct business miles at tax time, so a daily log helps. This is general info, not tax advice — ask a tax pro about your situation. Pay shown is per-package pay for that day, before bonuses, fines or adjustments; gas is an estimate from your MPG and the team's gas price.</span></div>`;
  box.innerHTML=h}
 const msg=(t,k)=>{const m=document.getElementById('dgMsg');if(m){m.textContent=t;m.className='msg'+(k?' '+k:'')}};
 box.addEventListener('click',async ev=>{const b=ev.target.closest('[data-dg]');if(!b)return;const a=b.dataset.dg;
  if(a==='wk'){st.wk=b.dataset.w;render();return}
  if(a==='edit'){st.set=true;render();const i=document.getElementById('dgMpg');i&&i.focus();return}
  if(a==='log'){const i=document.getElementById('dxMiN');if(i){i.scrollIntoView({block:'center',behavior:'smooth'});setTimeout(()=>{try{i.focus()}catch(e){}},350)}return}
  if(a==='mpg'){if(RO)return msg('View only — this is the driver\'s page.','bad');const v=Math.round(parseFloat(document.getElementById('dgMpg').value)*10)/10;
   if(!okMpg(v))return msg('Enter an MPG from 5 to 150.','bad');b.disabled=true;
   try{await fb.setDoc(fb.doc(fs,'mpg/'+key),{driverId:P.driverId,portal:key,mpg:v,at:fb.serverTimestamp()});st.mpg=v;st.set=false;render();msg('Saved','good')}
   catch(e){b.disabled=false;msg('Couldn\'t save — check your connection and try again.','bad')}}});
 // The mileage log (drvx.js) saves on its own button: re-read the log after it saves so the numbers update without a reload.
 const onMi=ev=>{if(ev.target.closest&&ev.target.closest('[data-dx="miles"]'))setTimeout(async()=>{const mi=await get('miles/'+key);if(mi&&mi.log)st.miles=mi.log;render()},900)};
 document.addEventListener('click',onMi);
 load();setTimeout(()=>{if(box.isConnected)place()},2500);
 return{refresh(p){P=p||P;if(P&&P.gone){box.remove();document.removeEventListener('click',onMi);return}render()},state:st,reload:load}}

// ================= team app (index.html) =================
const onDriverPage=/driver\.html/.test(location.pathname);
function ceo(){const A=()=>window.DA,$=s=>document.querySelector(s);
 const ready=()=>{const D=A();return!!(D&&D.S&&D.S.loaded&&D.section)};
 const nf=n=>(+n||0).toLocaleString('en-US');
 let localGas=null; // public/* snapshots don't repaint the app; keep our own save until the snapshot has it
 const doc=()=>{let p=(A().S.pub||[]).find(x=>x.id==='gas');if(localGas){if(p&&+p.at===localGas.at&&+p.price===localGas.price)localGas=null;else if(!p||!(+p.at>localGas.at))p=localGas}return p&&okPrice(+p.price)?p:null};
 const price=()=>{const p=doc();return p?+p.price:DEF};
 let miles=null,mpgs=null,watching=false,msgT='',msgK='';
 const CSS=`.gsc .gs-hero{display:flex;align-items:baseline;gap:10px;flex-wrap:wrap}.gsc .gs-hero b{font:700 clamp(30px,8vw,40px)/1 'Space Grotesk',system-ui,sans-serif;color:var(--gold,#d4af37)}
 .gsc .gs-set{display:flex;gap:8px;align-items:flex-end;flex-wrap:wrap;margin:12px 0 0}.gsc .gs-set label{flex:1 1 160px}
 .gsc table{width:100%;border-collapse:collapse;font-size:14px}.gsc td,.gsc th{padding:8px 6px;border-bottom:1px solid var(--line,#2b2b2b);text-align:left}.gsc td.r,.gsc th.r{text-align:right;font-variant-numeric:tabular-nums}
 .gsc .tw{overflow-x:auto}`;
 function watch(){if(watching)return;watching=true;try{A().watch('miles',L=>{miles=L;paint()},()=>{miles=[]});A().watch('mpg',L=>{mpgs=L;paint()},()=>{mpgs=[]})}catch(e){miles=[];mpgs=[]}}
 function rows(){const D=A(),S=D.S,t=D.today(),from=D.addDays(t,-6),p=price();
  return(S.drivers||[]).filter(d=>D.working(d)&&d.portal).map(d=>{const m=(miles||[]).find(x=>x.id===d.portal),g=(mpgs||[]).find(x=>x.id===d.portal),log=m&&m.log||{};
   const L=Object.entries(log).filter(([k])=>k>=from&&k<=t),mi=r1(L.reduce((a,[,v])=>a+(+v||0),0)),mpg=g&&okMpg(+g.mpg)?+g.mpg:null;
   return{d,mi,n:L.length,mpg,gas:mpg?r2(mi/mpg*p):null,worked:new Set((S.deliveries||[]).filter(x=>x.driver===d.name&&x.date>=from&&x.date<=t).map(x=>x.date)).size}}).sort((a,b)=>b.mi-a.mi||a.d.name.localeCompare(b.d.name))}
 function page(){const D=A(),p=doc(),R=rows();
  return`<div class="card gsc"><span class="wr-k" style="font-size:12px;letter-spacing:.12em;text-transform:uppercase;color:var(--gold);font-weight:700">Phoenix gas price</span>
  <div class="gs-hero"><b id="gsNow">${usd(price())}</b><span>per gallon · estimate</span></div>
  <p class="note">${p?'Set by '+esc(p.by||'the team')+(p.at?' on '+esc(D.nice(new Date(p.at).toLocaleDateString('en-CA',{timeZone:'America/Phoenix'}))):''):'Default price — nobody has set one yet.'} Drivers see this on their Pay page to estimate what gas costs them each day. It's an estimate only; it never changes pay.</p>
  <div class="gs-set"><label>New price ($ per gallon)<input id="gsPrice" type="number" inputmode="decimal" min="1" max="15" step="0.01" value="${price().toFixed(2)}"></label><button type="button" class="btn" data-gs="save">Save price</button></div>
  <p class="note" id="gsMsg" role="status" style="${msgK==='bad'?'color:var(--bad)':''}">${esc(msgT)}</p></div>
  <div class="card gsc" id="gsTbl"><h3>Who logs miles · last 7 days</h3><p class="note">From each driver's own mileage log. Gas is estimated with their MPG and the price above.</p>
  ${miles==null?'<p class="note">Loading…</p>':R.length?`<div class="tw"><table><thead><tr><th>Driver</th><th class="r">Days worked</th><th class="r">Days logged</th><th class="r">Miles</th><th class="r">MPG</th><th class="r">Gas ≈</th></tr></thead><tbody>${R.map(x=>`<tr data-gsrow="${esc(x.d.id)}"><td>${D.dlink?D.dlink(x.d.name):esc(x.d.name)}</td><td class="r">${x.worked}</td><td class="r">${x.n}</td><td class="r">${nf(x.mi)}</td><td class="r">${x.mpg!=null?x.mpg:'—'}</td><td class="r">${x.gas!=null?usd(x.gas):'—'}</td></tr>`).join('')}</tbody></table></div>
  <p class="note">${R.filter(x=>x.worked>x.n).length} driver${R.filter(x=>x.worked>x.n).length===1?'':'s'} worked more days than they logged.</p>`:'<p class="note">No working drivers with a driver page yet.</p>'}</div>`}
 let box=null;
 function mount(){if(box&&box.isConnected)return box;try{box=A().section('gas',{title:'Gas estimate',kicker:'Driver tools',owner:'gas',
  tile:{label:'Gas price',num:()=>{try{return usd(price())}catch(e){return''}},sub:()=>'per gallon · estimate'}})}catch(e){console.error(e)}return box}
 function css(){if(!document.getElementById('gsCss')){const s=document.createElement('style');s.id='gsCss';s.textContent=CSS;document.head.appendChild(s)}}
 function paint(){if(!ready()||A().view!=='gas')return;css();const b=mount();if(!b)return;watch();const h=page(),ae=document.activeElement;
  // don't wipe a half-typed price: if the price box has focus, only redraw the table
  if(ae&&ae.id==='gsPrice'&&b.contains(ae)){const t=b.querySelector('#gsTbl'),w=document.createElement('div');w.innerHTML=h;const n=w.querySelector('#gsTbl');if(t&&n)t.replaceWith(n);return}
  b.innerHTML=h}
 document.addEventListener('click',async ev=>{const b=ev.target.closest('[data-gs="save"]');if(!b)return;const v=Math.round(parseFloat(($('#gsPrice')||{}).value)*100)/100;
  if(!okPrice(v)){msgT='Enter a price from $1.00 to $15.00.';msgK='bad';paint();return}
  const D=A(),u=D.user,by=/konnor/i.test(u&&u.email||'')?'Konnor':/bryan/i.test(u&&u.email||'')?'Bryan':(u&&u.email||'team');b.disabled=true;
  const pd=doc(),gv={price:v,by,at:Math.max(Date.now(),(pd&&+pd.at||0)+1)};try{await D.setDoc('public/gas',gv);localGas={id:'gas',...gv};msgT='Saved. Drivers see '+usd(v)+'/gal next time they open Pay.';msgK='good';D.toast&&D.toast('Gas price saved')}
  catch(e){msgT='Couldn\'t save — try again.';msgK='bad'}paint()});
 (window.DA_RENDER=window.DA_RENDER||[]).push(v=>{if(!ready())return;mount();if(v==='gas')paint()});
 let tries=0;(function boot(){if(ready()){mount();if(A().view==='gas')paint();return}if(++tries<240)setTimeout(boot,250)})();
 return{price,rows,paint,get loaded(){return miles!=null&&mpgs!=null}}}
window.DA_GAS={DEF,math,mountDriver,okMpg,okPrice};
if(!onDriverPage&&typeof document!=='undefined'&&document.querySelector('script[src*="gasdrv.js"]')&&!window.DA_GAS_CEO)window.DA_GAS_CEO=ceo();
})();

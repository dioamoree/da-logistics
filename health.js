// Business health score (index.html add-on): one 0–100 number from six parts, each with its own sub-score, what's pulling it down
// and one thing to do. Home card (after the Monday review / attention strip) + section #health with the weights shown.
// Read-only. Money comes from DA.periodStats (the same math as the Profit page and the Monday review), so Konnor and Bryan see
// exactly what they already see there. The score covers the 7 days ending yesterday (today isn't logged yet), compared with the
// 7 days before. Parts with no data that week are left out and the others are re-weighted (the page says so).
// window.DA_HEALTH = {W, score(endDate, withIssues), series(), render(), home()}
(function(){'use strict';
const A=()=>window.DA,$=s=>document.querySelector(s);
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const nf=n=>(+n||0).toLocaleString('en-US');
const money=n=>{try{return A().money(n)}catch(e){return'$'+(+n||0).toFixed(2)}},m0=n=>money(n).replace('.00','');
const ready=()=>{const D=A();return!!(D&&D.S&&D.S.loaded&&D.periodStats&&D.section)};
const cl=n=>Math.max(0,Math.min(100,Math.round(n)));
const first=n=>String(n||'').split(' ')[0];
// weights (sum 100) — shown on the page
const W=[
 {k:'profit',l:'Profit trend',w:20,how:'Profit for the last 7 days vs. the 7 days before (same math as the Profit page). Same profit = 75; 25% higher or more = 100; every 1% lower takes off 1 point; a loss = 0.'},
 {k:'success',l:'Delivery success',w:25,how:'Packages not failed, last 7 days (100 − failed ÷ packages). 99.5% or better = 100, 95% or lower = 0, straight line between.'},
 {k:'retention',l:'Driver retention',w:15,how:'Drivers who worked in the 2 weeks before this week and came back to work this week (blacklisted drivers left out). Score = the percent who came back.'},
 {k:'show',l:'Show-up rate',w:15,how:'Shifts where a driver said Yes and then delivered (excused days left out). 100% = 100, 70% or lower = 0.'},
 {k:'volume',l:'Client volume',w:15,how:'Packages for the last 7 days vs. the 7 days before. Same = 75; 25% more or better = 100; every 1% fewer takes off 1 point.'},
 {k:'issues',l:'Open issues',w:10,how:'Alerts open right now (the bell). 0 = 100, each open alert takes off 10. Only known for today, so past weeks on the trend leave it out.'}];
function openIssues(){const b=$('#bellN');if(b&&!b.hidden&&/^\d+$/.test(b.textContent.trim()))return+b.textContent.trim();
 let n=0;(window.DA_ALERTS||[]).forEach(f=>{try{n+=(f()||[]).length}catch(e){}});return n}
const trend=(c,p)=>p>0?cl(75+(c/p-1)*100):c>0?100:0;
function score(T,withIssues){const D=A(),S=D.S,from=D.addDays(T,-6),pFrom=D.addDays(T,-13),pTo=D.addDays(T,-7),inR=(d,a,b)=>d>=a&&d<=b;
 const dl=(S.deliveries||[]).filter(x=>inR(x.date||'',from,T)),pdl=(S.deliveries||[]).filter(x=>inR(x.date||'',pFrom,pTo));
 const sum=(L,f)=>L.reduce((a,x)=>a+(+x[f]||0),0),pk=sum(dl,'packages'),f=sum(dl,'failed'),ppk=sum(pdl,'packages');
 const drv=S.drivers||[],byName=Object.fromEntries(drv.map(d=>[d.name,d])),own=x=>x.driver===D.OWNERS;
 const C={};
 // profit
 if(dl.length||pdl.length){let a={},b={};try{a=D.periodStats(from,T);b=D.periodStats(pFrom,pTo)}catch(e){}
  const cur=+a.profit||0,prev=+b.profit||0,s=cur<=0?0:trend(cur,prev);let pull='',act='Review costs and rates on the Profit page.';
  const dRev=(+a.rev||0)-(+b.rev||0),dPay=(+a.payroll||0)-(+b.payroll||0),dExp=(+a.exp||0)-(+b.exp||0);
  if(cur<=0)pull=`Lost ${m0(-cur)} after costs this week.`;else if(prev>0&&cur<prev){const w=[[-dRev,'revenue down '+m0(-dRev)],[dPay,'driver pay up '+m0(dPay)],[dExp,'expenses up '+m0(dExp)]].filter(x=>x[0]>0).sort((p,q)=>q[0]-p[0])[0];pull=w?w[1]+' vs. the week before.':'Profit is lower than the week before.'}
  if(dExp>0&&dExp>=-dRev)act='Check this week\'s expenses on the Profit page.';else if(dRev<0)act='Ask clients for more routes, or line up a new one.';
  C.profit={s,v:`${m0(cur)} profit`,was:`week before ${m0(prev)}`,pull,act,go:'#profit'}}
 // success
 if(pk>0){const rate=Math.round((100-f/pk*100)*10)/10,s=cl((rate-95)/4.5*100),per={};dl.filter(x=>!own(x)&&+x.failed>0).forEach(x=>{per[x.driver]=(per[x.driver]||0)+(+x.failed||0)});
  const w=Object.entries(per).sort((a,b)=>b[1]-a[1])[0];
  C.success={s,v:rate+'%',was:`${nf(f)} failed of ${nf(pk)}`,pull:f?(w?`${first(w[0])} had ${w[1]} of the ${f} failed.`:`${f} failed on routes Konnor & Bryan ran.`):'',act:w?`Ride along or check in with ${first(w[0])}: photo + reason on every failed package.`:'Keep photos and notes on every failed package.',go:w&&byName[w[0]]?'#driver/'+encodeURIComponent(byName[w[0]].id):'#packages'}}
 // retention
 {const b0=D.addDays(T,-20),b1=D.addDays(T,-7),names=n=>[...new Set((S.deliveries||[]).filter(x=>!own(x)&&inR(x.date||'',...n)).map(x=>x.driver))].filter(n=>{const d=byName[n];return!(d&&D.isBL(d))});
  const base=names([b0,b1]),now=new Set(names([from,T])),gone=base.filter(n=>!now.has(n));
  if(base.length){const s=cl((base.length-gone.length)/base.length*100);C.retention={s,v:`${base.length-gone.length} of ${base.length} came back`,was:'drivers from the 2 weeks before',pull:gone.length?`${list(gone.map(first))} ${gone.length===1?'hasn\'t':'haven\'t'} worked this week.`:'',act:gone.length?`Text ${first(gone[0])} to check in and offer a day.`:'Keep the crew busy: offer days early.',go:gone.length&&byName[gone[0]]?'#driver/'+encodeURIComponent(byName[gone[0]].id):'#drivers'}}}
 // show-up
 {const t=D.today(),yes=(S.schedule||[]).filter(x=>x.reply==='yes'&&!x.excused&&inR(x.date||'',from,T)&&x.date<t),miss={};let came=0,n=0;
  yes.forEach(x=>{const d=drv.find(y=>y.id===x.driverId);if(!d||D.isBL(d))return;n++;if((S.deliveries||[]).some(y=>y.driver===d.name&&y.date===x.date))came++;else miss[d.name]=(miss[d.name]||0)+1});
  if(n){const r=Math.round(came/n*1000)/10,s=cl((r-70)/30*100),w=Object.entries(miss).sort((a,b)=>b[1]-a[1]);
   C.show={s,v:r+'%',was:`${came} of ${n} shifts`,pull:w.length?`${list(w.map(([k,v])=>first(k)+(v>1?' ('+v+')':'')))} said Yes and didn't deliver.`:'',act:w.length?`Confirm the crew the night before; talk to ${first(w[0][0])} about the missed day.`:'Keep confirming the crew the night before.',go:'#today'}}}
 // volume
 if(pk||ppk){const s=trend(pk,ppk),acc={},pacc={};dl.forEach(x=>{const a=x.account||'Other';acc[a]=(acc[a]||0)+(+x.packages||0)});pdl.forEach(x=>{const a=x.account||'Other';pacc[a]=(pacc[a]||0)+(+x.packages||0)});
  const drop=Object.keys(pacc).map(a=>[a,pacc[a]-(acc[a]||0)]).filter(x=>x[1]>0).sort((a,b)=>b[1]-a[1])[0];
  C.volume={s,v:`${nf(pk)} packages`,was:`week before ${nf(ppk)}`,pull:pk<ppk?(drop?`${drop[0]} had ${nf(drop[1])} fewer packages.`:'Fewer packages than the week before.'):'',act:pk<ppk&&drop?`Ask ${drop[0]} if routes are coming back, or line up another client.`:'Ask clients about adding routes.',go:'#clients'}}
 // issues (live only)
 if(withIssues){const n=openIssues();C.issues={s:cl(100-n*10),v:`${n} open`,was:'alerts right now',pull:n?`${n} alert${n===1?' is':'s are'} waiting in the bell.`:'',act:n?'Open the bell and clear the oldest alert first.':'Nothing open. Nice.',go:'bell'}}
 const used=W.filter(x=>C[x.k]),tw=used.reduce((a,x)=>a+x.w,0),total=tw?Math.round(used.reduce((a,x)=>a+x.w*C[x.k].s,0)/tw):null;
 return{T,from,parts:C,used:used.map(x=>x.k),total,missing:W.filter(x=>!C[x.k]&&(withIssues||x.k!=='issues')).map(x=>x.k)}}
function list(a){return a.length<=1?a.join(''):a.length===2?a.join(' and '):a.slice(0,-1).join(', ')+' and '+a[a.length-1]}
let serMemo={k:'',v:null};
function series(){const D=A(),S=D.S,T=D.addDays(D.today(),-1),mk=[T,(S.deliveries||[]).length,(S.schedule||[]).length,(S.extras||[]).length,(S.expenses||[]).length,(S.drivers||[]).length,JSON.stringify(D.ratesOn?D.ratesOn(T):'').length].join('|');
 if(serMemo.k===mk&&serMemo.v)return serMemo.v;const out=[];for(let i=7;i>=0;i--){const t=D.addDays(T,-7*i),s=score(t,false);out.push({T:t,v:s.total})}serMemo={k:mk,v:out};return out}
const band=v=>v==null?{l:'Not enough data',c:'mid'}:v>=80?{l:'Strong',c:'ok'}:v>=60?{l:'Okay',c:'mid'}:{l:'Needs attention',c:'bad'};
function spark(S,w=220,h=54){const pts=S.map((p,i)=>({x:Math.round(6+i*(w-12)/Math.max(1,S.length-1)),y:p.v==null?null:Math.round(h-6-(p.v/100)*(h-12)),v:p.v,T:p.T}));
 let d='',on=false;pts.forEach(p=>{if(p.y==null){on=false;return}d+=(on?'L':'M')+p.x+' '+p.y;on=true});const last=[...pts].reverse().find(p=>p.y!=null);
 const lab=S.filter(p=>p.v!=null).map(p=>p.v).join(', ');
 return`<svg class="bh-spark" viewBox="0 0 ${w} ${h}" width="100%" height="${h}" role="img" aria-label="Health score, last 8 weeks: ${esc(lab||'no data')}" preserveAspectRatio="none">
 <line x1="0" x2="${w}" y1="${Math.round(h-6-.6*(h-12))}" y2="${Math.round(h-6-.6*(h-12))}" stroke="rgba(255,255,255,.08)" stroke-dasharray="3 4"/><line x1="0" x2="${w}" y1="${Math.round(h-6-.8*(h-12))}" y2="${Math.round(h-6-.8*(h-12))}" stroke="rgba(212,175,55,.18)" stroke-dasharray="3 4"/>
 ${d?`<path d="${d}" fill="none" stroke="#d4af37" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke"/>`:''}
 ${pts.filter(p=>p.y!=null).map(p=>`<circle cx="${p.x}" cy="${p.y}" r="${p===last?3.6:2.2}" fill="${p===last?'#f4dc8a':'#d4af37'}"><title>Week ending ${esc(p.T)}: ${p.v}</title></circle>`).join('')}</svg>`}
function ring(v,sz=118){const r=sz/2-9,c=2*Math.PI*r,p=v==null?0:v/100,b=band(v);
 return`<svg viewBox="0 0 ${sz} ${sz}" width="${sz}" height="${sz}" role="img" aria-label="Health score ${v==null?'not available':v+' of 100'}"><circle cx="${sz/2}" cy="${sz/2}" r="${r}" fill="none" stroke="rgba(255,255,255,.08)" stroke-width="10"/>
 <circle cx="${sz/2}" cy="${sz/2}" r="${r}" fill="none" stroke="${b.c==='bad'?'#ff8a80':'url(#bhG)'}" stroke-width="10" stroke-linecap="round" stroke-dasharray="${(c*p).toFixed(1)} ${c.toFixed(1)}" transform="rotate(-90 ${sz/2} ${sz/2})"/>
 <defs><linearGradient id="bhG" x1="0" x2="1" y1="0" y2="1"><stop offset="0" stop-color="#f4dc8a"/><stop offset=".6" stop-color="#d4af37"/><stop offset="1" stop-color="#b8902a"/></linearGradient></defs>
 <text x="50%" y="52%" text-anchor="middle" dominant-baseline="middle" fill="#f5f1e6" font-family="Space Grotesk,system-ui,sans-serif" font-weight="700" font-size="${Math.round(sz*.3)}">${v==null?'—':v}</text></svg>`}
const STY=`.bh-card{display:flex;gap:14px;align-items:center;margin:0 0 14px;padding:14px 16px;border-radius:18px;border:1px solid var(--goldl,rgba(212,175,55,.45));background:radial-gradient(120% 90% at 100% 0,rgba(212,175,55,.14),transparent 60%),var(--card,#151515);color:var(--ink,#f5f1e6);text-decoration:none;min-width:0}
.bh-card .bh-n{flex:none;display:grid;place-items:center;width:64px;height:64px;border-radius:50%;border:3px solid var(--gold,#d4af37);font:700 24px/1 'Space Grotesk',system-ui,sans-serif;font-variant-numeric:tabular-nums}
.bh-card.bad .bh-n{border-color:var(--bad,#ff8a80)}.bh-card .bh-m{flex:1;min-width:0}.bh-card .bh-k{font-size:12px;letter-spacing:.12em;text-transform:uppercase;color:var(--gold,#d4af37);font-weight:700}
.bh-card b.bh-b{display:block;font-size:17px;margin:2px 0}.bh-card small{display:block;color:var(--soft,#a8a29a);font-size:12.5px;overflow-wrap:anywhere}.bh-card .bh-spark{display:block;margin-top:4px;max-width:240px}
.bh-card i{font-style:normal;color:var(--gold,#d4af37);flex:none}
.bhp .bh-hero{display:flex;gap:16px;align-items:center;flex-wrap:wrap;padding:16px;border-radius:20px;border:1px solid var(--goldl,rgba(212,175,55,.45));background:radial-gradient(120% 90% at 100% 0,rgba(212,175,55,.16),transparent 60%),var(--card,#151515);margin:0 0 14px}
.bhp .bh-hero .bh-t{flex:1 1 200px;min-width:0}.bhp .bh-hero h3{margin:0;font-size:22px}.bhp .bh-tag{display:inline-block;margin:4px 0 0;padding:3px 10px;border-radius:99px;font:700 12px Inter,sans-serif}
.bhp .bh-tag.ok{background:rgba(127,217,155,.14);color:#7fd99b}.bhp .bh-tag.mid{background:rgba(212,175,55,.14);color:var(--gold,#d4af37)}.bhp .bh-tag.bad{background:rgba(255,138,128,.14);color:var(--bad,#ff8a80)}
.bhp .bh-parts{display:grid;gap:10px}.bhp .bh-p{padding:14px;border-radius:16px;border:1px solid var(--line,#2b2b2b);background:var(--card,#151515);min-width:0}
.bhp .bh-ph{display:flex;justify-content:space-between;align-items:baseline;gap:10px}.bhp .bh-ph b{font-size:16px}.bhp .bh-ph span{font:700 22px 'Space Grotesk',system-ui,sans-serif;font-variant-numeric:tabular-nums}
.bhp .bh-ph small{color:var(--soft,#a8a29a);font-size:12px;margin-left:6px;font-family:Inter,sans-serif;font-weight:600}
.bhp .bh-bar{height:8px;border-radius:99px;background:rgba(255,255,255,.07);margin:8px 0;overflow:hidden}.bhp .bh-bar i{display:block;height:100%;border-radius:99px;background:linear-gradient(90deg,#b8902a,#d4af37,#f4dc8a)}.bhp .bh-p.bad .bh-bar i{background:var(--bad,#ff8a80)}
.bhp .bh-v{font-size:14px;overflow-wrap:anywhere}.bhp .bh-v em{font-style:normal;color:var(--soft,#a8a29a)}
.bhp .bh-pull{margin:6px 0 0;font-size:13.5px;color:#f0c674;overflow-wrap:anywhere}.bhp .bh-act{display:flex;gap:8px;align-items:flex-start;margin:8px 0 0;padding:9px 11px;border-radius:12px;background:rgba(212,175,55,.07);border:1px dashed rgba(212,175,55,.45);font-size:13.5px;color:var(--ink,#f5f1e6);text-decoration:none;overflow-wrap:anywhere}
.bhp .bh-act b{color:var(--gold,#d4af37);flex:none}.bhp .bh-p.na{opacity:.6}
.bhp table{width:100%;border-collapse:collapse;font-size:13.5px}.bhp td,.bhp th{padding:8px 6px;border-bottom:1px solid var(--line,#2b2b2b);text-align:left;vertical-align:top}.bhp .r{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}`;
function css(){if(!document.getElementById('bhCss')){const s=document.createElement('style');s.id='bhCss';s.textContent=STY;document.head.appendChild(s)}}
function cur(){const D=A();return score(D.addDays(D.today(),-1),true)}
function weakest(sc){return W.filter(x=>sc.parts[x.k]).map(x=>({...x,...sc.parts[x.k]})).sort((a,b)=>a.s-b.s||b.w-a.w)[0]}
function card(){const sc=cur(),b=band(sc.total),wk=weakest(sc),S=series();
 return`<a class="bh-card ${b.c}" href="#health" id="bhCard" aria-label="Business health ${sc.total==null?'not available':sc.total+' of 100, '+b.l}"><span class="bh-n">${sc.total==null?'—':sc.total}</span><span class="bh-m"><span class="bh-k">Business health</span><b class="bh-b">${esc(b.l)}</b>
 ${wk&&wk.s<80?`<small>Lowest: ${esc(wk.l)} ${wk.s}${wk.pull?' · '+esc(wk.pull):''}</small>`:'<small>Last 7 days vs. the week before</small>'}${spark(S,200,30)}</span><i aria-hidden="true">›</i></a>`}
function page(){const D=A(),sc=cur(),b=band(sc.total),S=series();
 const act=x=>x.go==='bell'?`<button type="button" class="bh-act" data-hlbell style="width:100%;text-align:left;cursor:pointer;font:inherit"><b>Do this</b><span>${esc(x.act)}</span></button>`:`<a class="bh-act" href="${esc(x.go)}"><b>Do this</b><span>${esc(x.act)}</span></a>`;
 return`<div class="bhp"><div class="bh-hero">${ring(sc.total)}<div class="bh-t"><h3>Business health</h3><span class="bh-tag ${b.c}">${esc(b.l)}</span>
 <p class="note" style="margin:6px 0 0">${esc(D.nice(sc.from))} – ${esc(D.nice(sc.T))} compared with the 7 days before. Today isn't counted until it's logged.</p>
 <div style="margin-top:8px"><span class="note">Last 8 weeks (without open issues)</span>${spark(S)}</div></div></div>
 <div class="bh-parts">${W.map(x=>{const p=sc.parts[x.k];if(!p)return`<div class="bh-p na" data-hlpart="${x.k}"><div class="bh-ph"><b>${esc(x.l)}<small>${x.w}%</small></b><span>—</span></div><p class="bh-v"><em>No data this week, so it's left out and the other parts count for more.</em></p></div>`;
  return`<div class="bh-p${p.s<60?' bad':''}" data-hlpart="${x.k}"><div class="bh-ph"><b>${esc(x.l)}<small>${x.w}%</small></b><span>${p.s}</span></div><div class="bh-bar"><i style="width:${p.s}%"></i></div>
  <p class="bh-v">${esc(p.v)} <em>· ${esc(p.was)}</em></p>${p.pull?`<p class="bh-pull">Pulling it down: ${esc(p.pull)}</p>`:''}${act(p)}</div>`}).join('')}</div>
 <div class="card" style="margin-top:14px"><h3>How the score works</h3><p class="note">Score = each part's 0–100 sub-score × its weight, added up${sc.missing.length?' (parts with no data are left out and the rest re-weighted)':''}. 80+ is Strong, 60–79 Okay, under 60 Needs attention.</p>
 <div style="overflow-x:auto"><table><thead><tr><th>Part</th><th class="r">Weight</th><th>How it's scored</th></tr></thead><tbody>${W.map(x=>`<tr><td>${esc(x.l)}</td><td class="r">${x.w}%</td><td>${esc(x.how)}</td></tr>`).join('')}</tbody></table></div></div></div>`}
let box=null,hsig='',psig='';
function mount(){if(box&&box.isConnected)return box;try{box=A().section('health',{title:'Business health',kicker:'Mini dashboard',owner:'health',
 tile:{label:'Health score',num:()=>{try{const v=cur().total;return v==null?'—':String(v)}catch(e){return''}},sub:()=>{try{return band(cur().total).l}catch(e){return''}},hot:()=>{try{const v=cur().total;return v!=null&&v<60}catch(e){return false}}}})}catch(e){console.error(e)}return box}
function render(){if(!ready())return;css();const b=mount();if(!b)return;const h=page();if(h!==psig||!b.innerHTML){psig=h;b.innerHTML=h}}
function home(){if(!ready())return;const hub=$('section[data-view="hub"]');if(!hub)return;css();if(window.DATAPS&&DATAPS.off&&DATAPS.off('health')){const h=$('#bhHome');h&&h.remove();return}
 let h=$('#bhHome');if(!h){h=document.createElement('div');h.id='bhHome';const at=hub.querySelector('#wrHome')||hub.querySelector('#attn')||hub.querySelector('#todayBar');at?at.after(h):hub.prepend(h)}
 const html=card();if(html!==hsig||!h.innerHTML){hsig=html;h.innerHTML=html}}
document.addEventListener('click',ev=>{if(!ev.target.closest('[data-hlbell]'))return;const b=$('#bell');if(b)b.click()});
(window.DA_RENDER=window.DA_RENDER||[]).push(v=>{if(!ready())return;mount();if(v==='health')render();else if(v==='hub')home()});
let tries=0;(function boot(){if(ready()){mount();const v=A().view;if(v==='health')render();if(v==='hub')home();return}if(++tries<240)setTimeout(boot,250)})();
window.DA_HEALTH={W,score,series,render,home,card,band};
})();

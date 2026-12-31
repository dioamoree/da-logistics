// Earnings what-if (one file, two sides; no exports so it works as a plain <script> in index.html and as import() in driver.html).
//  Team app (index.html): window.DA_WIF.portalPart(d) → portal JSON `wif` for that driver, built only from the real pay rules
//   (DA.ratesOn — dated settings, weekly bonuses use the week's Monday like bonusIdeas()) and their own deliveries.
//  Driver page (driver.html): window.DA_WIF.mount({P, pay (Pay pane), today, readOnly}) → "What if I deliver more?" card.
// Pay math mirrors index.html: package pay = packages × driver rate; the volume bonus is the single highest tier reached that
// week (not added up); clean-week bonus = packages ≥ weekMin with 0 failed; show-up bonus is per day (on time + full route +
// packages ≥ showUpMin + 0 failed). Weekly bonuses only count once Konnor approves them on payday, and failed packages can
// bring fines, so everything here is labeled an estimate. A rule that isn't set (0 / no tiers) isn't shown.
// Tier distance uses the published tier rules (public/tiers, b4.js) and the same 30-day numbers (DA.scoreOf).
(function(){
'use strict';
const isD=s=>/^\d{4}-\d\d-\d\d$/.test(s||'');
const pd=s=>{const [y,m,d]=String(s).split('-').map(Number);return new Date(Date.UTC(y,m-1,d))};
const ymd=x=>x.toISOString().slice(0,10);
const plus=(s,n)=>{const x=pd(s);x.setUTCDate(x.getUTCDate()+n);return ymd(x)};
const mon=s=>{const x=pd(s);x.setUTCDate(x.getUTCDate()-((x.getUTCDay()+6)%7));return ymd(x)};
const tiersOf=r=>(Array.isArray(r&&r.tiers)?r.tiers:[]).map(t=>({min:+t.min,bonus:+t.bonus})).filter(t=>t.min>0&&t.bonus>0).sort((a,b)=>a.min-b.min);
const cleanOf=r=>r&&+r.cleanBonus>0?{b:+r.cleanBonus,min:+r.weekMin||0}:null;
const showOf=r=>r&&+r.showUp>0?{b:+r.showUp,min:+r.showUpMin||0}:null;
const tierAt=(T,pk)=>T.reduce((b,t)=>pk>=t.min&&(!b||t.min>b.min)?t:b,null);

// ---------- team side ----------
function tierPart(da,d){const S=da.S,pub=(S.pub||S.public||[]).find(p=>p.id==='tiers');if(!pub||!da.scoreOf)return null;let J;try{J=JSON.parse(pub.json||'{}')}catch(e){return null}
 const rules=Array.isArray(J.rules)?J.rules.filter(r=>r&&r.k&&r.n):[],me=J.t&&J.t[d.id];if(!rules.length||!me||!me.tier)return null;
 const i=rules.findIndex(r=>r.k===me.tier);if(i<0)return null;const cur=rules[i];
 // Tomorrow's 30-day window is today−28 … tomorrow, so the oldest day drops off.
 const T=da.today(),s=da.scoreOf(d,plus(T,-28));
 const ups=[...new Set([i-1,0].filter(j=>j>=0&&j<i))].map(j=>rules[j]).filter(R=>R.k!=='starter').map(R=>{const d1=s.days+1,o={k:R.k,n:R.n};
  if(d1<+R.days)return{...o,days:+R.days-s.days};
  if(!(s.yes<3||s.showRate==null||s.showRate>=+R.show))return{...o,show:+R.show};
  const na=Math.ceil(+R.avg*d1-s.pk-1e-9),nfl=+R.fail>0?Math.ceil(s.f*100/+R.fail-s.pk-1e-9):(s.f>0?null:0);
  if(nfl===null)return{...o,fail:+R.fail};const n=Math.max(1,na,nfl);return n>600?{...o,avg:+R.avg}:{...o,pk:n}});
 return{cur:cur.k,curN:cur.n,up:ups}}
const eligible=(da,d)=>!!d&&!da.isBL(d)&&d.status!=='Applicant'&&da.working(d);
function portalPart(d){try{const da=window.DA;if(!da||!eligible(da,d))return null;const S=da.S,T=da.today(),w=mon(T),tom=plus(T,1),wT=mon(tom);
 const rN=da.ratesOn(T),rT=da.ratesOn(tom),dr=dt=>+(da.drvRateFor?da.drvRateFor(d.name,dt):da.ratesOn(dt).driverRate)||0,gb=dt=>da.gradBonusOn?da.gradBonusOn(d.name,dt):true,rate=dr(T);if(!(rate>0))return null;
 const rows=(S.deliveries||[]).filter(x=>x.driver===d.name&&isD(x.date)&&x.date>=w&&x.date<=T);
 const pk=rows.reduce((a,x)=>a+(+x.packages||0),0),f=rows.reduce((a,x)=>a+(+x.failed||0),0);
 const o={v:1,w,pk,f,rate,tiers:tiersOf(da.ratesOn(w)),clean:gb(w)?cleanOf(da.ratesOn(w)):null,show:gb(tom)?showOf(rT):null};
 if(dr(tom)>0&&dr(tom)!==rate)o.rateT=dr(tom);
 if(wT!==w){const r2=da.ratesOn(wT);o.nw={w:wT,tiers:tiersOf(r2),clean:gb(wT)?cleanOf(r2):null}}
 if(rows.some(x=>x.dRate!=null&&x.dRate!==''&&+x.dRate!==dr(x.date)))o.cr=1;
 const p=(S.schedule||[]).find(x=>x.id==='plan_'+tom),a=p&&p.assign&&p.assign[d.id];
 if(a&&!a.noShow&&+a.pk>0)o.tom={pk:Math.round(+a.pk),plan:1};else if(da.scoreOf){const s=da.scoreOf(d,plus(T,-29));if(s.days)o.tom={pk:Math.max(5,Math.round(s.avg/5)*5),avg:1}}
 const tp=tierPart(da,d);if(tp)o.tier=tp;
 return o}catch(e){return null}}

// ---------- driver side ----------
const css=`
.wif{margin:0 0 14px;padding:16px;border-radius:20px;border:1px solid rgba(212,175,55,.4);background:linear-gradient(160deg,rgba(212,175,55,.1),rgba(20,18,14,.95) 55%);box-shadow:0 14px 34px rgba(0,0,0,.38)}
.wif h3{margin:0;font:700 19px/1.2 'Space Grotesk',Inter,sans-serif;display:flex;align-items:center;gap:8px}.wif h3 svg{color:#d4af37;flex:none}
.wif .sub{margin:3px 0 0;color:var(--soft,#a8a29a);font-size:13px}
.wif .blk{margin:14px 0 0;border:1px solid rgba(255,255,255,.1);border-radius:16px;padding:12px;background:rgba(0,0,0,.25)}
.wif .lab{display:flex;justify-content:space-between;align-items:center;gap:8px;font-weight:600;font-size:14.5px;flex-wrap:wrap}
.wif .stp{display:flex;align-items:center;gap:8px;margin:10px 0 0}
.wif .stp button{flex:none;width:44px;height:44px;border-radius:12px;border:1px solid rgba(212,175,55,.45);background:transparent;color:#f3d77a;font:700 22px/1 Inter,sans-serif;cursor:pointer}
.wif .stp input[type=range]{flex:1;min-width:0;accent-color:#d4af37;height:44px}
.wif .nv{font:700 20px 'Space Grotesk',sans-serif;color:#f3d77a}
.wif .out{display:flex;align-items:baseline;gap:8px;flex-wrap:wrap;margin:8px 0 0}.wif .out b{font:700 32px/1 'Space Grotesk',sans-serif;color:#f3d77a}.wif .out span{color:var(--soft,#a8a29a);font-size:13.5px}
.wif ul{list-style:none;margin:8px 0 0;padding:0;display:grid;gap:6px}.wif li{display:flex;gap:8px;align-items:flex-start;font-size:14px;line-height:1.4}.wif li svg{flex:none;margin-top:2px;color:#d4af37}.wif li.off svg{color:var(--soft,#a8a29a)}.wif li.off{color:var(--soft,#a8a29a)}
.wif .tierh{font:700 20px/1.2 'Space Grotesk',sans-serif;margin:0}.wif .tierh em{font-style:normal;color:#f3d77a}
.wif .fine{font-size:12px;color:var(--soft,#a8a29a);margin:10px 0 0}
.wif .tag{display:inline-block;font:700 11px/1 Inter,sans-serif;letter-spacing:.08em;padding:4px 8px;border-radius:99px;border:1px solid rgba(212,175,55,.45);color:#f3d77a;text-transform:uppercase}`;
const esc=v=>String(v==null?'':v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const nf=n=>(+n||0).toLocaleString('en-US');
const $$=v=>(Math.round((+v||0)*100)/100).toLocaleString('en-US',{style:'currency',currency:'USD'});
const SV=(d,w)=>`<svg viewBox="0 0 24 24" width="${w||16}" height="${w||16}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${d}</svg>`;
const IC={calc:'<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M8 7h8M8 11h2M12 11h2M16 11v6M8 15h2M12 15h2"/>',up:'<path d="M4 17l6-6 4 4 6-7"/><path d="M14 8h6v6"/>',check:'<circle cx="12" cy="12" r="9"/><path d="m8 12.5 2.8 2.8L16.5 9.5"/>',dot:'<circle cx="12" cy="12" r="3"/>',star:'<path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9Z"/>',sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>'};
// Extra money for N more packages on top of `pk` this week (same rules as the team app)
function weekMath(W,pk,f,N,rate){const T=W.tiers||[],t0=tierAt(T,pk),t1=tierAt(T,pk+N),dT=(t1?t1.bonus:0)-(t0?t0.bonus:0);
 const C=W.clean,cross=!!C&&f===0&&pk<C.min&&pk+N>=C.min,dC=cross?C.b:0;
 return{base:N*rate,t0,t1,dT,dC,cross,total:N*rate+dT+dC,next:T.find(t=>pk+N<t.min)||null}}
function mount(ctx){let P=ctx.P;const pay=ctx.pay;
 if(!document.getElementById('wifCss')){const s=document.createElement('style');s.id='wifCss';s.textContent=css;document.head.appendChild(s)}
 const box=document.createElement('section');box.id='wif';box.hidden=true;
 if(pay){const c=pay.querySelector('#calc');c?c.after(box):pay.appendChild(box)}
 const st={n:50,t:null,pd:150,dd:5};
 const W=()=>P&&!P.gone&&P.wif&&P.wif.v===1&&+P.wif.rate>0?P.wif:null;
 function weekOut(w){const m=weekMath(w,w.pk,w.f,st.n,w.rate),L=[];
  L.push(['up',`${nf(st.n)} × ${$$(w.rate)} = <b>${$$(m.base)}</b>`]);
  if(w.tiers.length){if(m.dT>0)L.push(['star',`Crosses <b>${nf(m.t1.min)}</b> this week: weekly volume bonus ${m.t0?'goes from '+$$(m.t0.bonus)+' to':'of'} <b>${$$(m.t1.bonus)}</b> (+${$$(m.dT)})`]);
   if(m.next)L.push(['dot',`${nf(m.next.min-(w.pk+st.n))} more after that reaches the ${nf(m.next.min)}+ bonus (${$$(m.next.bonus)}${m.t1?' instead of '+$$(m.t1.bonus):''})`]);
   else if(m.t1&&m.dT<=0)L.push(['check',`Top volume bonus (${nf(m.t1.min)}+): ${$$(m.t1.bonus)} — already reached`])}
  if(w.clean){if(w.f>0)L.push(['off',`Clean-week bonus is out this week (${nf(w.f)} failed). Next week is a fresh start.`]);
   else if(m.cross)L.push(['star',`Reaches ${nf(w.clean.min)} with 0 failed: <b>+${$$(w.clean.b)}</b> clean-week bonus`]);
   else if(w.pk>=w.clean.min)L.push(['check',`Clean-week bonus (${$$(w.clean.b)}) already reached — keep it at 0 failed`]);
   else L.push(['dot',`Clean-week bonus: ${nf(w.clean.min-w.pk-st.n)} more packages with 0 failed earns +${$$(w.clean.b)}`])}
  return`<div class="out"><b>+${$$(m.total)}</b><span>more · ${nf(w.pk+st.n)} packages this week</span></div>
  <ul>${L.map(([i,t])=>`<li class="${i==='off'?'off':''}">${SV(IC[i==='off'?'dot':i]||IC.dot)}<span>${t}</span></li>`).join('')}</ul>`}
 function weekHtml(w){return`<div class="blk"><div class="lab"><label for="wifN">If I deliver <span class="nv" id="wifNv">${nf(st.n)}</span> more packages this week</label></div>
  <div class="stp"><button type="button" data-wif="n-" aria-label="10 fewer">−</button><input type="range" id="wifN" min="0" max="800" step="5" value="${st.n}" aria-describedby="wifWOut"><button type="button" data-wif="n+" aria-label="10 more">+</button></div>
  <div id="wifWOut" aria-live="polite">${weekOut(w)}</div></div>`}
 function tomOut(w){const nwk=!!w.nw,base=nwk?w.nw:w,pk=nwk?0:w.pk,f=nwk?0:w.f,rate=w.rateT||w.rate,m=weekMath({tiers:base.tiers||[],clean:base.clean},pk,f,st.t,rate),S=w.show,L=[];
  L.push(['up',`${nf(st.t)} × ${$$(rate)}${w.rateT?' (new rate starting tomorrow)':''} = <b>${$$(m.base)}</b>`]);
  if(m.dT>0)L.push(['star',`Would put you at ${nf(pk+st.t)} ${nwk?'next week':'this week'}: volume bonus +${$$(m.dT)}`]);
  if(m.dC>0)L.push(['star',`Would reach the clean-week bonus (+${$$(m.dC)}) if you keep 0 failed`]);
  if(S){if(st.t>=S.min)L.push(['check',`Plus a <b>${$$(S.b)}</b> show-up bonus if you're on time, finish the full route and have 0 failed`]);
   else L.push(['dot',`Show-up bonus (${$$(S.b)}) starts at ${nf(S.min)} packages in a day`])}
  const tot=m.base+m.dT+m.dC;
  return`<div class="out"><b>about ${$$(tot)}</b><span>for that route${S&&st.t>=S.min?' · '+$$(tot+S.b)+' with the show-up bonus':''}</span></div>
  <ul>${L.map(([i,t])=>`<li>${SV(IC[i]||IC.dot)}<span>${t}</span></li>`).join('')}</ul>`}
 function tomHtml(w){return`<div class="blk"><div class="lab"><label for="wifT">${SV(IC.sun)} Tomorrow: take a route of <span class="nv" id="wifTv">${nf(st.t)}</span></label><span class="tag">Estimate</span></div>
  ${w.tom&&w.tom.plan?`<p class="sub" style="margin:4px 0 0">Your planned route tomorrow is about ${nf(w.tom.pk)} packages.</p>`:w.tom&&w.tom.avg?`<p class="sub" style="margin:4px 0 0">Starts at your recent daily average.</p>`:''}
  <div class="stp"><button type="button" data-wif="t-" aria-label="10 fewer">−</button><input type="range" id="wifT" min="0" max="400" step="5" value="${st.t}" aria-describedby="wifTOut"><button type="button" data-wif="t+" aria-label="10 more">+</button></div>
  <div id="wifTOut" aria-live="polite">${tomOut(w)}</div></div>`}
 // Whole made-up week (folded in from the old "What could I make?" calculator): packages a day × days a week, assuming 0 failed.
 function planOut(w){const wk=st.pd*st.dd,rate=w.rate,tb=(tierAt(w.tiers||[],wk)||{bonus:0}).bonus,C=w.clean,cb=C&&wk>=C.min?C.b:0,S=w.show,sb=S&&st.pd>=S.min?S.b*st.dd:0,tot=wk*rate+tb+cb+sb;
  return{tot,line:[nf(wk)+' packages = '+$$(wk*rate),tb?'+'+$$(tb)+' volume bonus':'',cb?'+'+$$(cb)+' clean week (0 failed)':'',sb?'+'+$$(sb)+' show-up bonus (on time, full route, 0 failed)':''].filter(Boolean).join(' · ')}}
 function planHtml(w){const o=planOut(w);return`<div class="blk"><div class="lab"><span>Plan a full week</span><span class="tag">Estimate</span></div>
  <div class="lab" style="margin-top:10px"><label for="cPk">Packages a day</label><span class="nv" id="cPkV">${nf(st.pd)}</span></div>
  <div class="stp"><button type="button" data-wif="p-" aria-label="10 fewer a day">−</button><input type="range" id="cPk" min="25" max="350" step="5" value="${st.pd}" aria-describedby="wifPOut"><button type="button" data-wif="p+" aria-label="10 more a day">+</button></div>
  <div class="lab" style="margin-top:6px"><label for="cD">Days a week</label><span class="nv" id="cDV">${st.dd}</span></div>
  <div class="stp"><button type="button" data-wif="d-" aria-label="One day fewer">−</button><input type="range" id="cD" min="1" max="7" step="1" value="${st.dd}" aria-describedby="wifPOut"><button type="button" data-wif="d+" aria-label="One day more">+</button></div>
  <div id="wifPOut" aria-live="polite"><div class="out"><b id="cW">${$$(o.tot)}</b><span>a week · <b id="cM" style="font-size:inherit;color:inherit">${$$(o.tot*52/12)}</b> a month</span></div><p class="fine" id="cX" style="margin-top:6px">${esc(o.line)}.</p></div></div>`}
 function tierHtml(w){const t=w.tier;if(!t||!Array.isArray(t.up))return'';
  if(!t.up.length)return`<div class="blk"><p class="tierh">You're <em>${esc(t.curN)}</em> — the top tier.</p><p class="sub" style="margin:4px 0 0">Keep your last 30 days strong to stay there.</p></div>`;
  const line=u=>u.pk?`<b>${nf(u.pk)} packages</b> from <em>${esc(u.n)}</em>`:'';
  const why=u=>u.pk?`${esc(u.n)}: one more day of ${nf(u.pk)}+ packages with 0 failed would get you there.`:u.days?`${esc(u.n)} needs ${u.days} more ${u.days===1?'day':'days'} worked in 30 — packages alone won't do it yet.`:u.show?`${esc(u.n)} needs you to show up ${u.show}%+ of the days you say Yes.`:u.fail!=null?`${esc(u.n)} needs returns at ${u.fail}% or less over 30 days.`:u.avg?`${esc(u.n)} needs a 30-day average of ${nf(u.avg)}+ packages a day.`:'';
  const h=t.up.find(u=>u.pk);
  return`<div class="blk"><p class="tierh">${h?`You're ${line(h)}`:`You're <em>${esc(t.curN)}</em>`}</p><ul>${t.up.map(u=>`<li>${SV(IC.star)}<span>${why(u)}</span></li>`).join('')}</ul>
  <p class="fine" style="margin-top:8px">You're ${esc(t.curN)} now. Tiers use your last 30 days (days worked, packages a day, returns, showing up) and update by themselves. Tier perks are set by Konnor.</p></div>`}
 function paint(){const w=W();if(!w){box.hidden=true;box.innerHTML='';return}box.hidden=false;
  if(st.t==null)st.t=w.tom&&w.tom.pk>0?Math.min(400,Math.round(w.tom.pk/5)*5):100;
  box.innerHTML=`<div class="wif"><h3>${SV(IC.calc,20)} What if I deliver more?</h3><p class="sub">So far this week: ${nf(w.pk)} packages${w.f?' · '+nf(w.f)+' failed':''}. At your rate of ${$$(w.rate)} a package.</p>
  ${weekHtml(w)}${tomHtml(w)}${planHtml(w)}${tierHtml(w)}
  <p class="fine">Estimates from the pay rules set today, before any fines. Weekly bonuses are added when Konnor approves pay on payday.${w.cr?' Some of your days this week had a special rate; this uses your standard rate.':''}</p></div>`;}
 // Update only the numbers while sliding, so the slider keeps working under the finger.
 function upd(){const w=W();if(!w)return;const g=id=>document.getElementById(id);
  if(g('wifN')){g('wifN').value=st.n;g('wifNv').textContent=nf(st.n);g('wifWOut').innerHTML=weekOut(w)}
  if(g('wifT')){g('wifT').value=st.t;g('wifTv').textContent=nf(st.t);g('wifTOut').innerHTML=tomOut(w)}
  if(g('cPk')){const o=planOut(w);g('cPk').value=st.pd;g('cD').value=st.dd;g('cPkV').textContent=nf(st.pd);g('cDV').textContent=st.dd;g('cW').textContent=$$(o.tot);g('cM').textContent=$$(o.tot*52/12);g('cX').textContent=o.line+'.'}}
 box.addEventListener('input',e=>{if(e.target.id==='wifN')st.n=+e.target.value;else if(e.target.id==='wifT')st.t=+e.target.value;else if(e.target.id==='cPk')st.pd=+e.target.value;else if(e.target.id==='cD')st.dd=+e.target.value;else return;upd()},true); // capture: also sees 'input' events that don't bubble
 box.addEventListener('click',e=>{const b=e.target.closest('[data-wif]');if(!b)return;const a=b.dataset.wif;
  if(a[0]==='p')st.pd=Math.max(25,Math.min(350,st.pd+(a[1]==='+'?10:-10)));else if(a[0]==='d')st.dd=Math.max(1,Math.min(7,st.dd+(a[1]==='+'?1:-1)));else if(a[0]==='n')st.n=Math.max(0,Math.min(800,st.n+(a[1]==='+'?10:-10)));else st.t=Math.max(0,Math.min(400,st.t+(a[1]==='+'?10:-10)));upd()});
 paint();return{refresh(np){if(np)P=np;paint()},el:box,_math:weekMath}}
window.DA_WIF={portalPart,mount,weekMath,_mon:mon};
})();

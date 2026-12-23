// Crew challenges, team side (main app add-on). Konnor or Bryan set a team goal for a week (or any dates), the app tracks it
// from the real delivery records, and every active driver's page shows the progress (portal JSON `chal`, see drvchallenge.js).
// The reward is only the text they type ("Team lunch Friday"). Nothing is ever paid automatically: if they want cash, they add
// a normal owner-only extra themselves. Nothing here touches pay.
// Data: challenges/{id}  {title, type:'pk'|'rate'|'zerofail'|'show', target, from, to, reward, hide, own, off, by, at(ms), upd(ms)}
//  pk       = team packages delivered (sum of packages on delivery rows in the dates)
//  rate     = team success rate: 100 − failed ÷ packages × 100 (same as the app's return rate), final at the end date
//  zerofail = days the team worked (packages > 0) with 0 failed packages, counted across everyone
//  show     = show-up rate: days a driver said Yes (not excused) and has a delivery logged that day; today counts only once
//             they've logged it. Final at the end date.
// Konnor & Bryan's own rows count only when "own" is on (never for show-up). Blacklisted drivers' real packages still count
// toward the team total but they are never named and never see anything.
(function(){
'use strict';
const D=()=>window.DA;
const TYPES={pk:'Team packages delivered',rate:'Success rate',zerofail:'Zero-failed days',show:'Everyone shows up'};
const UNIT={pk:'packages',rate:'%',zerofail:'days',show:'%'};
const X={list:[],started:false,v:'list',edit:'',form:null,msg:'',busy:false,seen:{}};
const css=`
.chl .chtop{display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin:0 0 12px}
.chl .kp{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin:0 0 12px}.chl .kp div{border:1px solid var(--line);border-radius:14px;padding:10px 8px;text-align:center;background:rgba(255,255,255,.02)}
.chl .kp b{display:block;font:700 24px/1.1 'Space Grotesk',sans-serif}.chl .kp small{color:var(--soft);font-size:11.5px}
.chl .cc{position:relative;overflow:hidden;border-radius:18px;padding:16px;margin:0 0 12px;border:1px solid rgba(212,175,55,.45);background:linear-gradient(160deg,rgba(212,175,55,.12),rgba(20,18,14,.96) 60%)}
.chl .cc.won{border-color:#d4af37;box-shadow:0 0 0 1px rgba(212,175,55,.35),0 14px 40px rgba(212,175,55,.12)}
.chl .cc.soon{border-color:var(--line);background:rgba(255,255,255,.02)}
.chl .cc h3{margin:0;font:700 19px/1.2 'Space Grotesk',sans-serif;overflow-wrap:anywhere}.chl .cc .sub{color:var(--soft);font-size:13px;margin:3px 0 0}
.chl .big{display:flex;align-items:baseline;gap:8px;flex-wrap:wrap;margin:12px 0 0}.chl .big b{font:700 34px/1 'Space Grotesk',sans-serif;color:#f3d77a}.chl .big span{color:var(--soft);font-size:14px}
.chl .chbar{position:relative;height:12px;border-radius:99px;background:rgba(255,255,255,.08);overflow:visible;margin:10px 0 6px}
.chl .chbar i{display:block;height:100%;border-radius:99px;background:linear-gradient(90deg,#b8902a,#d4af37,#f4dc8a);transition:width .7s cubic-bezier(.2,.8,.2,1)}
.chl .chbar em{position:absolute;top:-4px;width:2px;height:20px;background:#f5f1e6;border-radius:2px;transform:translateX(-1px)}
.chl .meta{display:flex;flex-wrap:wrap;gap:6px;margin:8px 0 0}
.chl .pill2{display:inline-flex;align-items:center;gap:5px;font-size:12px;font-weight:700;padding:4px 10px;border-radius:99px;border:1px solid var(--line);white-space:nowrap;color:var(--soft)}
.chl .pill2.g{color:#1a1405;background:linear-gradient(135deg,#f4dc8a,#d4af37 55%,#b8902a);border-color:#d4af37}.chl .pill2.bad{color:var(--bad);border-color:rgba(255,138,128,.5)}.chl .pill2.gold{color:var(--gold);border-color:rgba(212,175,55,.5)}
.chl .rw{display:flex;gap:8px;align-items:flex-start;margin:10px 0 0;padding:10px 12px;border-radius:12px;border:1px dashed rgba(212,175,55,.5);font-size:14px;overflow-wrap:anywhere}.chl .rw svg{flex:none;color:#d4af37;margin-top:1px}
.chl .who{margin:10px 0 0;display:grid;gap:4px}.chl .who div{display:flex;justify-content:space-between;gap:8px;font-size:13.5px;border-top:1px solid rgba(255,255,255,.06);padding-top:4px}.chl .who div:first-child{border-top:0}
.chl .who b{font-family:'Space Grotesk',sans-serif}
.chl .btns{display:flex;flex-wrap:wrap;gap:8px;margin-top:12px}.chl .btns .btn{flex:1 1 auto}
.chl .hist{border-top:1px solid var(--line);padding:10px 0;display:flex;justify-content:space-between;gap:8px 10px;align-items:center;flex-wrap:wrap}.chl .hist>div:first-child{flex:1 1 180px}.chl .hist:first-of-type{border-top:0}.chl .hist>div{min-width:0}
.chl .hist .note{margin:2px 0 0}
.chl label{display:block;font-weight:600;font-size:14px;margin:12px 0 0}.chl label input,.chl label select{display:block;width:100%;box-sizing:border-box;margin-top:4px}
.chl .seg{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px;margin-top:6px}.chl .seg button{min-height:44px;border-radius:12px;border:1px solid var(--line);background:rgba(255,255,255,.02);color:inherit;font:600 14px Inter,sans-serif;cursor:pointer;padding:6px 8px;text-align:left}
.chl .seg button[aria-pressed="true"]{border-color:#d4af37;background:rgba(212,175,55,.14);color:#f3d77a}
.chl .seg3{grid-template-columns:repeat(3,minmax(0,1fr))}
.chl .g2{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:0 10px}
.chl .tg{display:flex;align-items:center;gap:10px;margin:12px 0 0;font-size:14px;font-weight:600}.chl .tg input{width:22px;height:22px;flex:none;accent-color:#d4af37}
.chl .msg{min-height:1.2em;font-size:13.5px;margin:8px 0 0;color:var(--bad)}
.chl .empty{padding:16px 6px;text-align:center;color:var(--soft)}
.chl .shine{position:absolute;inset:0;pointer-events:none;background:linear-gradient(110deg,transparent 30%,rgba(255,240,190,.22) 50%,transparent 70%);transform:translateX(-100%);animation:chlShine 1.6s ease-out 1}
.chl .cf{position:absolute;top:30%;left:50%;width:7px;height:11px;border-radius:2px;opacity:0;pointer-events:none;animation:chlConf 1.5s cubic-bezier(.2,.7,.3,1) forwards}
@keyframes chlShine{to{transform:translateX(100%)}}
@keyframes chlConf{0%{opacity:1;transform:translate(-50%,-50%) rotate(0)}100%{opacity:0;transform:translate(calc(-50% + var(--x)),calc(-50% + var(--y))) rotate(var(--r))}}
@media (prefers-reduced-motion:reduce){.chl .shine,.chl .cf{display:none}.chl .chbar i{transition:none}}
`;
const SV=(d,w)=>`<svg viewBox="0 0 24 24" width="${w||18}" height="${w||18}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${d}</svg>`;
const IC={trophy:'<path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0V4Z"/><path d="M17 5h3v2a3 3 0 0 1-3 3M7 5H4v2a3 3 0 0 0 3 3"/>',gift:'<rect x="3" y="8" width="18" height="4" rx="1"/><path d="M12 8v13M5 12v9h14v-9M12 8c-2-3-6-3-6-.5S10 8 12 8Zm0 0c2-3 6-3 6-.5S14 8 12 8Z"/>',flag:'<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>'};
function style(){if(document.getElementById('chlCss'))return;const s=document.createElement('style');s.id='chlCss';s.textContent=css;document.head.appendChild(s)}
const isD=s=>/^\d{4}-\d\d-\d\d$/.test(s||'');
const pd=s=>{const [y,m,d]=String(s).split('-').map(Number);return new Date(Date.UTC(y,m-1,d))};
const ymd=x=>x.toISOString().slice(0,10);
const plus=(s,n)=>{const x=pd(s);x.setUTCDate(x.getUTCDate()+n);return ymd(x)};
const mon=s=>{const x=pd(s);x.setUTCDate(x.getUTCDate()-((x.getUTCDay()+6)%7));return ymd(x)};
const span=(a,b)=>Math.round((pd(b)-pd(a))/864e5);
const nf=n=>(+n||0).toLocaleString('en-US');
const r1=v=>Math.round(v*10)/10;
const nice=s=>{try{return D().nice(s)}catch(e){return s}};
const first=n=>String(n||'').trim().split(/\s+/)[0]||'';
const shortN=n=>{const w=String(n||'').trim().split(/\s+/);return w.length>1?w[0]+' '+w[w.length-1][0].toUpperCase()+'.':w[0]||''};
const fmtV=(ty,v)=>v==null?'—':ty==='rate'||ty==='show'?r1(v)+'%':nf(v);
const autoTitle=c=>c.type==='pk'?`Team ${nf(c.target)} packages`:c.type==='rate'?`${r1(+c.target)}% success rate`:c.type==='zerofail'?`${nf(c.target)} zero-failed ${+c.target===1?'day':'days'}`:+c.target>=100?'Everyone shows up':`${r1(+c.target)}% show-up`;
const titleOf=c=>String(c.title||'').trim()||autoTitle(c);

// ---------- the math (real records only) ----------
let memo=new Map(),memoSig=null;
function sig(){const S=D().S;return [S.deliveries,S.schedule,S.drivers,D().today(),X.list]}
function compute(c){if(!c||!TYPES[c.type]||!isD(c.from)||!isD(c.to))return null;const da=D(),S=da.S,T=da.today();
 const s=sig();if(!(memoSig&&s.every((x,i)=>x===memoSig[i]))){memo=new Map();memoSig=s}
 const mk=c.id+'|'+c.upd+'|'+c.type+'|'+c.target+'|'+c.from+'|'+c.to+'|'+!!c.own+'|'+!!c.off;if(memo.has(mk))return memo.get(mk);
 const end=c.to<T?c.to:T,byName={};(S.drivers||[]).forEach(d=>{if(d&&d.name)byName[d.name]=d});
 const named=d=>!!d&&!da.isBL(d)&&!/^a_/.test(d.id||'')&&d.status!=='Applicant';
 const rows=(S.deliveries||[]).filter(x=>isD(x.date)&&x.date>=c.from&&x.date<=end&&(x.driver===da.OWNERS?(!!c.own&&c.type!=='show'):true));
 let v=null,PK=0,F=0,days=0,good=0,yes=0,came=0;const per={};
 const add=(key,lab,n,y)=>{const o=per[key]=per[key]||{lab,n:0,y:0};o.n+=n;o.y+=y||0};
 if(c.type!=='show'){const byDay={};
  rows.forEach(x=>{const p=+x.packages||0,f=+x.failed||0;PK+=p;F+=f;const o=byDay[x.date]=byDay[x.date]||{p:0,f:0};o.p+=p;o.f+=f;
   if(x.driver===da.OWNERS)add('own','Konnor & Bryan',p);else{const d=byName[x.driver];if(named(d))add(d.id,d.name,p);else add('others','Others',p)}});
  Object.values(byDay).forEach(o=>{if(o.p>0){days++;if(o.f===0)good++}});
  v=c.type==='pk'?PK:c.type==='zerofail'?good:PK?r1(100-F/PK*100):null}
 else{const logged=new Set((S.deliveries||[]).filter(x=>isD(x.date)).map(x=>x.driver+'|'+x.date)),seen=new Set();
  (S.schedule||[]).forEach(x=>{if(!x||x.reply!=='yes'||x.excused||!x.driverId||!isD(x.date)||x.date<c.from||x.date>end)return;const d=(S.drivers||[]).find(q=>q.id===x.driverId);if(!named(d))return;
   const k=d.id+'|'+x.date;if(seen.has(k))return;seen.add(k);const ok=logged.has(d.name+'|'+x.date);if(x.date===T&&!ok)return;yes++;if(ok)came++;add(d.id,d.name,ok?1:0,1)});
  v=yes?r1(came/yes*100):null}
 const tgt=+c.target||0,mono=c.type==='pk'||c.type==='zerofail',reached=v!=null&&v>=tgt&&(c.type!=='rate'||PK>0)&&(c.type!=='show'||yes>0);
 let st;if(c.off)st='off';else if(T<c.from)st='soon';else if(T<=c.to)st=mono&&reached?'won':'on';else st=reached?'won':'missed';
 const left=st==='soon'?span(T,c.from):T<=c.to?span(T,c.to)+1:0;
 const pct=v==null?0:mono?Math.min(100,Math.floor(v/Math.max(1,tgt)*100)):Math.max(0,Math.min(100,v));
 const list=Object.entries(per).map(([k,o])=>({k,lab:o.lab,n:o.n,y:o.y})).sort((a,b)=>b.n-a.n||(a.lab>b.lab?1:-1));
 const out={id:c.id,title:titleOf(c),type:c.type,target:tgt,from:c.from,to:c.to,reward:String(c.reward||''),hide:!!c.hide,own:!!c.own,st,v,pct,left,ok:reached,ended:T>c.to,
  pk:PK,f:F,days,good,yes,came,per:list};
 memo.set(mk,out);return out}
const all=()=>X.list.map(c=>({c,r:compute(c)})).filter(x=>x.r);

// What each active driver's page gets. Null for blacklisted drivers, applicants and drivers not working (Trial/Active only).
const eligible=d=>{const da=D();return !!d&&!da.isBL(d)&&!/^a_/.test(d.id||'')&&d.status!=='Applicant'&&da.working(d)};
function portalPart(d){try{if(!eligible(d)||!X.started)return null;const T=D().today(),S=D().S;
  const L=all().filter(({r})=>r.st!=='off'&&(r.st==='soon'||!r.ended||plus(r.to,3)>=T)).sort((a,b)=>(a.r.st==='soon')-(b.r.st==='soon')||a.r.to.localeCompare(b.r.to)||a.r.from.localeCompare(b.r.from)).slice(0,3);
  if(!L.length)return null;
  // first names; add a last initial when two people share one
  const fn={};(S.drivers||[]).forEach(x=>{const f=first(x.name);fn[f]=(fn[f]||0)+1});const lab=p=>p.k==='own'||p.k==='others'?p.lab:fn[first(p.lab)]>1?shortN(p.lab):first(p.lab);
  return L.map(({r})=>{const mine=r.per.find(p=>p.k===d.id),o={id:r.id,ti:r.title,ty:r.type,t:r.target,from:r.from,to:r.to,rw:r.reward.slice(0,120),v:r.v,pct:r.pct,left:r.left,st:r.st};
   if(r.type==='rate')Object.assign(o,{pk:r.pk,f:r.f});if(r.type==='zerofail')o.days=r.days;if(r.type==='show')Object.assign(o,{yes:r.yes,came:r.came});
   o.me=mine?(r.type==='show'?[mine.n,mine.y]:mine.n):(r.type==='show'?[0,0]:0);
   if(!r.hide){const sh=r.per.filter(p=>p.n>0||r.type==='show').slice(0,25);o.ind=sh.map(p=>r.type==='show'?[lab(p),p.n,p.y]:[lab(p),p.n]);const mi=sh.findIndex(p=>p.k===d.id);if(mi>=0)o.mi=mi}
   return o})}catch(e){return null}}

// ---------- watch ----------
let tries=0;
function start(){if(X.started)return;const da=D();if(!da||!da.watch||!da.S||!da.S.loaded||!da.user){if(tries++<60)setTimeout(start,500);return}X.started=true;style();
 try{X.seen=JSON.parse(localStorage.getItem('chl:seen')||'{}')||{}}catch(e){X.seen={}}
 da.watch('challenges',docs=>{X.list=(docs||[]).filter(x=>x&&x.id&&TYPES[x.type]);memoSig=null;paint();try{da.alertsRefresh&&da.alertsRefresh()}catch(e){}try{da.syncPortals&&da.syncPortals()}catch(e){}},()=>{});
 try{da.section('challenges',{owner:'chl',title:'Crew challenges',kicker:'Team goals',note:'Set a team goal and a reward. Every active driver sees the live progress on their page.',
  tile:{label:'Challenges',icon:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0V4Z"/><path d="M17 5h3v2a3 3 0 0 1-3 3M7 5H4v2a3 3 0 0 0 3 3"/></svg>',
   num:()=>String(all().filter(x=>x.r.st==='on'||x.r.st==='won'&&!x.r.ended).length),sub:()=>{const a=all(),on=a.filter(x=>x.r.st==='on').length,w=a.filter(x=>x.r.st==='won'&&!x.r.ended).length;return w?`running · ${w} reached`:on?'running':'none running'},hot:()=>false}})}catch(e){console.error('challenge',e)}}

// ---------- CEO UI ----------
function host(){try{return D().section('challenges',{owner:'chl'})}catch(e){return null}}
function paint(force){if(!X.started||D().view!=='challenges')return;const h=host();if(!h)return;
 let el=document.getElementById('chlApp');if(!el){el=document.createElement('div');el.id='chlApp';el.className='chl';h.appendChild(el)}
 const ae=document.activeElement;if(!force&&el.contains(ae)&&ae.matches('input[type=text],input[type=number],input[type=date]'))return;
 el.innerHTML=X.v==='form'?formHtml():listHtml();if(X.v!=='form')celebrate(el)}
function bar(r){const tgtPos=r.type==='rate'||r.type==='show'?Math.max(0,Math.min(100,r.target)):100;
 return`<div class="chbar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${r.pct}" aria-label="${r.pct}% ${r.type==='rate'||r.type==='show'?'(goal '+r1(r.target)+'%)':'to goal'}"><i style="width:${r.pct}%"></i>${tgtPos<100?`<em style="left:${tgtPos}%" title="Goal ${r1(r.target)}%"></em>`:''}</div>`}
function stPill(r){return r.st==='won'?`<span class="pill2 g">${SV(IC.trophy,13)} ${r.ended?'Won':'Goal reached'}</span>`:r.st==='missed'?'<span class="pill2 bad">Missed</span>':r.st==='off'?'<span class="pill2">Cancelled</span>':r.st==='soon'?`<span class="pill2 gold">Starts in ${r.left} ${r.left===1?'day':'days'}</span>`:`<span class="pill2 gold">${r.left} ${r.left===1?'day':'days'} left</span>`}
function detailLine(r){const E=D().esc;if(r.type==='pk')return`${nf(r.v)} of ${nf(r.target)} packages${r.v<r.target?' · '+nf(r.target-r.v)+' to go':''}`;
 if(r.type==='zerofail')return`${nf(r.v)} of ${nf(r.target)} zero-failed ${r.target===1?'day':'days'} · ${nf(r.days)} ${r.days===1?'day':'days'} worked`;
 if(r.type==='rate')return r.pk?`${nf(r.pk-r.f)} of ${nf(r.pk)} delivered without a fail (${nf(r.f)} failed) · goal ${r1(r.target)}%`:`No deliveries logged yet · goal ${r1(r.target)}%`;
 return r.yes?`${nf(r.came)} of ${nf(r.yes)} scheduled shifts showed up · goal ${r1(r.target)}%`:`No scheduled shifts yet · goal ${r1(r.target)}%`}
function cardHtml(r,c){const E=D().esc,soon=r.st==='soon',T=D().today();
 const big=soon?'':`<div class="big"><b>${E(fmtV(r.type,r.v))}</b><span>${r.type==='pk'||r.type==='zerofail'?r.pct+'% of the goal':'now · goal '+r1(r.target)+'%'}</span></div>${bar(r)}`;
 const who=r.per.filter(p=>p.n>0||r.type==='show');
 return`<div class="cc ${r.st}" data-chl="${E(r.id)}"><div style="display:flex;justify-content:space-between;gap:8px;align-items:flex-start;flex-wrap:wrap"><div style="min-width:0;flex:1"><h3>${E(r.title)}</h3>
 <p class="sub">${E(TYPES[r.type])} · ${E(nice(r.from))} – ${E(nice(r.to))}</p></div>${stPill(r)}</div>
 ${big}<p class="note" style="margin:4px 0 0">${E(detailLine(r))}</p>
 ${r.reward?`<div class="rw">${SV(IC.gift,17)}<div><b>Reward:</b> ${E(r.reward)}${r.st==='won'?' — the team earned it. Set it up when you\'re ready.':''}</div></div>`:''}
 ${!soon&&who.length?`<details${r.st==='on'||r.st==='won'&&!r.ended?' open':''}><summary class="note" style="cursor:pointer;margin:10px 0 0;color:var(--gold);font-weight:600">Who helped (${who.length})${r.hide?' · hidden from drivers':''}</summary><div class="who">${who.map(p=>`<div><span>${E(p.k==='own'||p.k==='others'?p.lab:shortN(p.lab))}</span><b>${r.type==='show'?nf(p.n)+'/'+nf(p.y)+' shifts':nf(p.n)+' pk'}</b></div>`).join('')}</div></details>`:''}
 ${c&&!r.ended&&r.st!=='off'?`<div class="btns"><button type="button" class="btn sm ghost" data-chla="edit" data-id="${E(r.id)}">Edit</button><button type="button" class="btn sm ghost" data-chla="end" data-id="${E(r.id)}">Cancel challenge</button></div>`:''}
 ${c&&(r.ended||r.st==='off')&&D().owner?`<div class="btns"><button type="button" class="btn sm ghost" data-chla="del" data-id="${E(r.id)}">Delete</button></div>`:''}</div>`}
function listHtml(){const E=D().esc,A=all(),T=D().today();
 const live=A.filter(x=>!x.r.ended&&x.r.st!=='off'&&x.r.st!=='soon').sort((a,b)=>a.r.to.localeCompare(b.r.to)),soon=A.filter(x=>x.r.st==='soon').sort((a,b)=>a.r.from.localeCompare(b.r.from));
 const past=A.filter(x=>x.r.ended||x.r.st==='off').sort((a,b)=>b.r.to.localeCompare(a.r.to)),won=past.filter(x=>x.r.st==='won').length,done=past.filter(x=>x.r.st!=='off').length;
 return`<div class="chtop"><p class="note" style="margin:0;flex:1 1 200px">Progress comes from logged deliveries. Rewards are just what you type — nothing is paid automatically.</p><button type="button" class="btn" data-chla="new">${SV(IC.flag,16)} New challenge</button></div>
 <div class="kp"><div><b>${live.length}</b><small>running</small></div><div><b>${won}</b><small>won</small></div><div><b>${done-won}</b><small>missed</small></div></div>
 ${X.msg?`<p class="note" role="status" style="color:var(--gold)">${E(X.msg)}</p>`:''}
 ${live.length?live.map(x=>cardHtml(x.r,x.c)).join(''):`<div class="card empty">No challenge running. Start one and every active driver sees it on their page.</div>`}
 ${soon.length?`<h3 style="margin:18px 0 8px">Coming up</h3>${soon.map(x=>cardHtml(x.r,x.c)).join('')}`:''}
 <div class="card" style="margin-top:16px"><h3 style="margin:0 0 4px">Past challenges</h3>${past.length?`<p class="note" style="margin:0 0 6px">Won ${won} of ${done}. Results are worked out from the records, so they follow any edits to deliveries.</p>${past.map(({r,c})=>`<div class="hist"><div><b>${E(r.title)}</b><p class="note">${E(nice(r.from))} – ${E(nice(r.to))} · ${E(fmtV(r.type,r.v))}${r.type==='pk'||r.type==='zerofail'?' of '+nf(r.target):' (goal '+r1(r.target)+'%)'}${r.reward?' · '+E(r.reward):''}</p></div><div style="display:flex;gap:6px;align-items:center;flex:none">${stPill(r)}${D().owner?`<button type="button" class="btn sm ghost" data-chla="del" data-id="${E(r.id)}" aria-label="Delete ${E(r.title)}">Delete</button>`:''}</div></div>`).join('')}`:'<p class="note" style="margin:0">None yet.</p>'}</div>`}
function blank(){const T=D().today(),w=mon(T);return{type:'pk',target:'',when:'this',from:w,to:plus(w,6),title:'',reward:'',hide:false,own:false}}
function formHtml(){const E=D().esc,f=X.form,T=D().today(),w=mon(T);
 const tl=f.type==='pk'?'Packages to deliver as a team':f.type==='rate'?'Success rate to beat (%)':f.type==='zerofail'?'Zero-failed days needed':'Show-up rate needed (%)';
 const ph=f.type==='pk'?'e.g. 3000':f.type==='rate'?'e.g. 98':f.type==='zerofail'?'e.g. 5':'100';
 return`<button type="button" class="btn sm ghost" data-chla="list">← Back</button>
 <div class="card" style="margin-top:10px"><h3 style="margin:0">${X.edit?'Edit challenge':'New team challenge'}</h3>
 <label id="chlTyL">Goal</label><div class="seg" role="group" aria-labelledby="chlTyL">${Object.entries(TYPES).map(([k,l])=>`<button type="button" data-chlty="${k}" aria-pressed="${f.type===k}">${E(l)}</button>`).join('')}</div>
 <label>${E(tl)}<input type="number" id="chlTgt" inputmode="decimal" min="1" ${f.type==='rate'||f.type==='show'?'max="100" step="0.1"':'step="1"'} placeholder="${ph}" value="${E(f.target)}"></label>
 <label id="chlWhL">When</label><div class="seg seg3" role="group" aria-labelledby="chlWhL">${[['this','This week'],['next','Next week'],['custom','Pick dates']].map(([k,l])=>`<button type="button" data-chlwh="${k}" aria-pressed="${f.when===k}">${l}</button>`).join('')}</div>
 ${f.when==='custom'?`<div class="g2"><label>Starts<input type="date" id="chlFrom" value="${E(f.from)}"></label><label>Ends<input type="date" id="chlTo" value="${E(f.to)}"></label></div>`:`<p class="note" style="margin:6px 0 0">${E(nice(f.from))} – ${E(nice(f.to))}</p>`}
 <label>Reward (what the team gets)<input type="text" id="chlRw" maxlength="120" placeholder="e.g. Team lunch Friday" value="${E(f.reward)}"></label>
 <p class="note" style="margin:4px 0 0">Just text. Nothing is paid automatically — if you want to give cash, add it as an extra on payroll yourself.</p>
 <label>Name (optional)<input type="text" id="chlTi" maxlength="60" placeholder="${E(autoTitle({type:f.type,target:+f.target||(f.type==='rate'?98:f.type==='show'?100:f.type==='zerofail'?5:3000)}))}" value="${E(f.title)}"></label>
 <label class="tg"><input type="checkbox" id="chlHide" ${f.hide?'checked':''}> Hide each driver's count from drivers (they only see the team total and their own)</label>
 ${f.type!=='show'?`<label class="tg"><input type="checkbox" id="chlOwn" ${f.own?'checked':''}> Count Konnor &amp; Bryan's deliveries too</label>`:''}
 <p class="msg" id="chlMsg" role="alert">${E(X.msg)}</p>
 <div class="btns"><button type="button" class="btn" data-chla="save"${X.busy?' disabled':''}>${X.busy?'Saving…':X.edit?'Save changes':'Start challenge'}</button><button type="button" class="btn ghost" data-chla="list">Cancel</button></div></div>`}
function readForm(){const f=X.form,g=id=>document.getElementById(id);if(!f)return;
 if(g('chlTgt'))f.target=g('chlTgt').value;if(g('chlRw'))f.reward=g('chlRw').value;if(g('chlTi'))f.title=g('chlTi').value;
 if(g('chlHide'))f.hide=g('chlHide').checked;if(g('chlOwn'))f.own=g('chlOwn').checked;if(g('chlFrom'))f.from=g('chlFrom').value;if(g('chlTo'))f.to=g('chlTo').value}
function check(f){const T=D().today(),t=Number(String(f.target).trim());
 if(String(f.target).trim()===''||!Number.isFinite(t)||t<=0)return'Type the goal number.';
 if(f.type==='pk'&&(!Number.isInteger(t)||t>100000))return'Packages: a whole number up to 100,000.';
 if((f.type==='rate'||f.type==='show')&&(t<50||t>100))return'Pick a percent from 50 to 100.';
 if(f.type==='zerofail'&&(!Number.isInteger(t)||t>62))return'Days: a whole number.';
 if(!isD(f.from)||!isD(f.to))return'Pick the start and end dates.';if(f.to<f.from)return'The end date is before the start date.';
 if(span(f.from,f.to)>61)return'Keep it to 62 days or less.';if(!X.edit&&f.to<T)return'That date range is already over.';
 if(f.type==='zerofail'&&t>span(f.from,f.to)+1)return`There are only ${span(f.from,f.to)+1} days in those dates.`;
 if(String(f.reward).length>120)return'Keep the reward under 120 characters.';return''}
async function save(){readForm();const f=X.form,err=check(f);X.msg=err;if(err){paint(true);return}
 const da=D(),now=Date.now(),old=X.edit?X.list.find(x=>x.id===X.edit):null,em=(da.user&&da.user.email)||'';
 const id=old?old.id:'ch'+da.today().replace(/-/g,'')+Math.random().toString(36).slice(2,8).padEnd(6,'0');
 const doc={type:f.type,target:Number(f.target),from:f.from,to:f.to,reward:String(f.reward).trim().slice(0,120),hide:!!f.hide,own:f.type==='show'?false:!!f.own,
  by:old?old.by:(em.startsWith('bryan')?'Bryan':'Konnor'),at:old?+old.at||now:now,upd:now};
 const ti=String(f.title).trim().slice(0,60);if(ti)doc.title=ti;if(old&&old.off)doc.off=true;
 X.busy=true;paint(true);try{await da.setDoc('challenges/'+id,doc);X.v='list';X.edit='';X.form=null;X.msg='';da.toast(old?'Challenge updated':'Challenge started. Drivers see it on their page.')}
 catch(e){X.msg='That didn\'t save. Check your connection and try again.'}X.busy=false;paint(true)}
// Celebration on the CEO card the first time this device sees a reached goal
function celebrate(el){const T=D().today();el.querySelectorAll('.cc.won').forEach(c=>{const id=c.dataset.chl;if(!id||X.seen[id])return;X.seen[id]=T;try{localStorage.setItem('chl:seen',JSON.stringify(X.seen))}catch(e){}
 if(matchMedia('(prefers-reduced-motion:reduce)').matches)return;c.insertAdjacentHTML('beforeend','<span class="shine" aria-hidden="true"></span>'+Array.from({length:18},(_,i)=>`<i class="cf" aria-hidden="true" style="background:${['#d4af37','#f4dc8a','#fff3c4','#b8902a'][i%4]};--x:${Math.round(Math.cos(i/18*6.283)*(90+i*4))}px;--y:${Math.round(Math.sin(i/18*6.283)*(60+i*3))}px;--r:${i*40}deg;animation-delay:${i*20}ms"></i>`).join(''));
 setTimeout(()=>c.querySelectorAll('.shine,.cf').forEach(n=>n.remove()),2200)})}
document.addEventListener('click',async ev=>{const b=ev.target.closest&&ev.target.closest('[data-chla],[data-chlty],[data-chlwh]');if(!b||!b.closest('#chlApp'))return;const da=D();
 if(b.dataset.chlty){readForm();X.form.type=b.dataset.chlty;if(X.form.type==='show'&&!X.form.target)X.form.target='100';paint(true);return}
 if(b.dataset.chlwh){readForm();const f=X.form,w=mon(da.today());f.when=b.dataset.chlwh;if(f.when==='this'){f.from=w;f.to=plus(w,6)}else if(f.when==='next'){f.from=plus(w,7);f.to=plus(w,13)}paint(true);return}
 const a=b.dataset.chla,id=b.dataset.id;
 if(a==='new'){X.v='form';X.edit='';X.form=blank();X.msg='';paint(true);const t=document.getElementById('chlTgt');t&&t.focus();return}
 if(a==='list'){X.v='list';X.edit='';X.form=null;X.msg='';paint(true);return}
 if(a==='save'){save();return}
 if(a==='edit'){const c=X.list.find(x=>x.id===id);if(!c)return;const w=mon(da.today());X.v='form';X.edit=id;X.msg='';
  X.form={type:c.type,target:String(c.target),when:c.from===w&&c.to===plus(w,6)?'this':c.from===plus(w,7)&&c.to===plus(w,13)?'next':'custom',from:c.from,to:c.to,title:c.title||'',reward:c.reward||'',hide:!!c.hide,own:!!c.own};paint(true);return}
 if(a==='end'){const c=X.list.find(x=>x.id===id);if(!c)return;if(b.dataset.sure!=='1'){b.dataset.sure='1';b.textContent='Tap again to cancel it';return}
  const {id:_,...rest}=c;try{await da.setDoc('challenges/'+id,{...rest,off:true,upd:Date.now()});da.toast('Challenge cancelled. Drivers no longer see it.')}catch(e){da.toast('That didn\'t save.')}return}
 if(a==='del'){if(!da.owner)return;if(b.dataset.sure!=='1'){b.dataset.sure='1';b.textContent='Tap again to delete';return}
  try{await da.delDoc('challenges/'+id);da.toast('Challenge deleted')}catch(e){da.toast('That didn\'t delete.')}return}
});
function render(v){try{style();if(v==='challenges')paint()}catch(e){console.error('challenge',e)}}
// Alert: a goal was reached (until 3 days after the end date) — so the reward isn't forgotten.
function alerts(){const o=[],da=D(),E=da.esc,T=da.today();all().filter(x=>x.r.st==='won'&&plus(x.r.to,3)>=T).forEach(({r})=>o.push({cat:'Drivers',hot:false,
 html:`<strong>Team challenge reached:</strong> ${E(r.title)}${r.reward?' · reward: '+E(r.reward):''}. <a href="#challenges">Open challenges</a>`}));return o}
window.DA_CHAL={compute,portalPart,list:()=>X.list.slice(),all,TYPES,_mon:mon};
if(window.DA||document.getElementById('hubTiles')){(window.DA_RENDER=window.DA_RENDER||[]).push(render);(window.DA_ALERTS=window.DA_ALERTS||[]).push(alerts);setTimeout(start,0)}
})();

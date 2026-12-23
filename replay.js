// Mistake replay (main app add-on, read-only). From any package — Packages search, the tracker edit sheet, the not-delivered list,
// a dispute — "Replay" opens a step-by-step timeline of everything on record for that package: received (who/when), number written,
// assigned, grabbed, load scan, handoff receipt, baton pass, delivered / not delivered (reason, photo), mistake put-backs, removals,
// notes, claims and disputes. Missing steps are shown as gaps ("No load scan before it went out"), with one plain
// "What went wrong" line and a short coaching note for the driver (editable, one-tap text). Nothing is written anywhere.
// Any element with data-replay="<tracking>" opens it. window.DA_REPLAY = {open(t), close, build(t), coach(t)}
(function(){'use strict';
if(window.DA_REPLAY)return;
const A=()=>window.DA,S=()=>window.DA.S,E=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const $=s=>document.querySelector(s);
const REASON={address:'Address wrong',access:'Gate / access',closed:'Business closed',signature:'Needs signature',nosafe:'No safe place',refused:'Refused',damaged:'Damaged',unsafe:'Dog / unsafe',other:'Other'};
const DTYPE={missing:'Missing package',damaged:'Damaged',address:'Wrong address',late:'Late',chargeback:'Chargeback',other:'Other'};
const OWNN={'own:konnor':'Konnor Cleveland','own:bryan':'Bryan Corredor'};
const X={t:'',note:'',noteFor:''};
const drv=id=>(S().drivers||[]).find(d=>d.id===id);
function dName(id){if(!id)return'';if(OWNN[id])return OWNN[id];const d=drv(id);return d?String(d.name||''):'Unknown driver'}
const dFirst=id=>dName(id).split(' ')[0]||'the driver';
const byName=em=>!em?'':/bryan/i.test(em)?'Bryan':/konnor/i.test(em)?'Konnor':em==='driver'?'the driver':String(em).split('@')[0];
const ms=v=>v&&typeof v==='object'&&v.toMillis?v.toMillis():v&&typeof v==='object'&&v.seconds?v.seconds*1000:+v||0;
const tm=x=>x?new Date(x).toLocaleTimeString('en-US',{timeZone:'America/Phoenix',hour:'numeric',minute:'2-digit'}):'';
const niceD=d=>{try{return A().nice(d)}catch(e){return d}};
const numOK=n=>/^[0-9]{1,6}$/.test(String(n==null?'':n));
const IC={box:'<path d="M3 7l9-4 9 4-9 4-9-4z"/><path d="M3 7v10l9 4 9-4V7M12 11v10"/>',hash:'<path d="M5 9h14M5 15h14M10 4L8 20M16 4l-2 16"/>',user:'<circle cx="12" cy="8" r="3.5"/><path d="M5 20c.8-3.6 3.6-5.5 7-5.5s6.2 1.9 7 5.5"/>',
 grab:'<path d="M5 12.5l4.2 4.2L19 7"/>',scan:'<path d="M4 7V4h3M20 7V4h-3M4 17v3h3M20 17v3h-3M7 12h10"/>',hand:'<path d="M3 12h4l3-3 4 1 4 3-2 2-3-1M7 12v6h4l7-3"/>',
 home:'<path d="M3 11l9-7 9 7v9H3z"/><path d="M9 20v-6h6v6"/>',x:'<path d="M6 6l12 12M18 6L6 18"/>',undo:'<path d="M9 7L4 12l5 5"/><path d="M4 12h10a6 6 0 0 1 0 12"/>',
 note:'<path d="M5 4h10l4 4v12H5z"/><path d="M9 12h6M9 16h4"/>',flag:'<path d="M5 21V4h11l-2 4 2 4H5"/>',gap:'<path d="M12 3l9.5 17h-19z"/><path d="M12 10v4M12 17.2v.3"/>',
 msg:'<path d="M4 5h16v11H8l-4 4z"/>',play:'<path d="M7 5v14l11-7z"/>',ret:'<path d="M20 12H6M11 6l-6 6 6 6"/>',cam:'<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>'};
const SV=(k,s=18)=>`<svg viewBox="0 0 24 24" width="${s}" height="${s}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${IC[k]||IC.note}</svg>`;

// ---------- gather everything on record ----------
function build(t){t=String(t||'').trim().toUpperCase();const ev=[],days=[];
 const add=(o)=>ev.push({tone:'ok',ic:'note',...o});
 (S().intake||[]).forEach(r=>{const v=r.pk&&r.pk[t];if(!v)return;days.push({dt:r.id,v});const at=ms(v.at);
  add({k:'in',dt:r.id,at,ic:'box',ti:'Received at the warehouse',who:byName(v.by)});
  if(numOK(v.num))add({k:'num',dt:r.id,at:ms(v.numAt)||at+1,ic:'hash',ti:'Number #'+v.num+' written on the box'});
  if(v.bt&&v.bt.f)add({k:'as',dt:r.id,at:at+2,noT:1,ic:'user',ti:'Assigned to '+dName(v.bt.f),who:''});
  if(v.d&&!v.bt)add({k:'as',dt:r.id,at:ms(v.as)||at+2,ic:'user',ti:'Assigned to '+dName(v.d),who:byName(v.aby)});
  if(v.rmAt)add({k:'rm',dt:r.id,at:ms(v.rmAt),ic:'undo',ti:'Taken off a driver\'s list',who:byName(v.rmBy),tone:'warn'});
  if(v.g)add({k:'grab',dt:r.id,at:ms(v.g.at),ic:'grab',ti:'Grabbed from the shelf'+(v.d?' for '+dFirst(v.d):''),who:byName(v.g.by)});
  if(v.np)add({k:'np',dt:r.id,at:ms(v.npAt)||at+3,ic:'flag',ti:'Marked "Not picked up by us"',who:byName(v.npBy),tone:'info'});
  if(v.note)add({k:'nt',dt:r.id,at:at+4,noT:1,ic:'note',ti:'Team note',de:'“'+v.note+'”',tone:'info'});
  if(v.dl)add({k:'dl',dt:r.id,at:ms(v.dl.at),ic:'home',ti:'Marked delivered',who:byName(v.dl.by)})});
 (S().scans||[]).forEach(s=>(s.items||[]).forEach(i=>{if(i.t===t)add({k:'scan',dt:s.date,at:ms(i.at),ic:'scan',ti:'Load scan by '+dName(s.driverId)+(i.m?' (typed in)':''),drv:s.driverId})}));
 try{if(window.DAHANDOFF&&DAHANDOFF.events)DAHANDOFF.events(t).forEach(e=>add({k:'ho',dt:e.dt,at:ms(e.at),ic:'hand',ti:e.x,tone:e.bad?'bad':'ok'}))}catch(e){}
 try{if(window.DA_BATON&&DA_BATON.events)DA_BATON.events(t).forEach(e=>add({k:'bt',dt:e.dt,at:ms(e.at),ic:'hand',ti:e.x,tone:e.bad?'warn':'ok'}))}catch(e){}
 const U=(S().undelivAll||S().undeliv||[]).filter(u=>u&&u.tracking===t);
 U.forEach(u=>{const who=dName(u.driverId)||'A driver',mist=u.status==='mistake';
  add({k:'und',dt:u.date,at:ms(u.at),ic:'flag',ti:(mist?'Marked not delivered':'Not delivered')+' — '+(REASON[u.reason]||'Other'),who:u.by?byName(u.by):who,de:u.note?'“'+u.note+'”':'',img:u.img||'',tone:mist?'warn':'bad',u});
  const st=mist?u.prevStatus:u.status;
  if(st==='returned')add({k:'ret',dt:u.date,at:ms(u.statusAt)||ms(u.at)+1,ic:'ret',ti:'Returned to the warehouse',tone:'info'});
  if(st==='redelivered')add({k:'redl',dt:u.date,at:ms(u.statusAt)||ms(u.at)+1,ic:'home',ti:'Delivered later'});
  if(st==='resolved')add({k:'res',dt:u.date,at:ms(u.statusAt)||ms(u.at)+1,ic:'grab',ti:'Not-delivered report resolved',tone:'info'});
  if(mist)add({k:'mist',dt:u.date,at:ms(u.undoneAt),ic:'undo',ti:'Put back on '+dFirst(u.backTo||u.driverId)+'\'s list — it was marked by mistake',who:byName(u.undoneBy),tone:'warn'})});
 const D=(window.DA_DISPUTES&&DA_DISPUTES.list?DA_DISPUTES.list():[]).filter(x=>(x.tracking||[]).includes(t));
 D.forEach(x=>{add({k:'disp',dt:x.date,at:ms(x.at),ic:'flag',ti:'Dispute opened: '+(DTYPE[x.type]||'Other')+(x.account?' ('+x.account+')':''),de:x.desc?'“'+String(x.desc).slice(0,140)+'”':'',tone:'bad'});
  if(x.status==='resolved')add({k:'dres',dt:x.date,at:ms(x.upd)||ms(x.at)+1,ic:'grab',ti:'Dispute resolved'+(x.outcome?' — '+({ours:'our fault',client:'client\'s side',driver:'driver',unresolved:'unresolved'}[x.outcome]||x.outcome):''),tone:'info'})});
 // claims and anything else pkgs.js knows that isn't already above
 let claim=null;try{if(window.DAPKG&&DAPKG.timeline){const known=/^(Received from the warehouse|Number #|Assigned to|Loaded \/ scanned by|.* marked it not delivered|Returned to warehouse|Delivered later|Resolved|Handoff|Baton|.* asked to pass)/;
  DAPKG.timeline(t).forEach(e=>{if(known.test(e.x)||ev.some(x=>x.ti===e.x))return;if(/not received|stolen|missing/i.test(e.x))claim=e;add({k:'pk',dt:e.dt,at:ms(e.at),ic:e.bad?'flag':'note',ti:e.x,tone:e.bad?'bad':'info'})})}}catch(e){}
 ev.sort((a,b)=>String(a.dt).localeCompare(String(b.dt))||(a.at||0)-(b.at||0));
 // ---------- gaps ----------
 const gaps=[],last=days.sort((a,b)=>a.dt.localeCompare(b.dt))[days.length-1],tday=A().today();
 const scans=ev.filter(e=>e.k==='scan'),unds=U.filter(u=>u.status!=='mistake'),openU=unds.find(u=>(u.status||'open')==='open');
 let status='';try{if(window.DAPKG&&DAPKG.status)status=DAPKG.status(t)}catch(e){}
 const gap=(k,txt,after,sev)=>{const a=ev.find(e=>e.k===after&&(!last||e.dt===last.dt))||ev[ev.length-1];gaps.push({k,txt,sev:sev||2,at:a?(a.at||0)+.5:0,dt:a?a.dt:(last&&last.dt)||tday})};
 if(!days.length&&scans.length)gap('neverIn','Never scanned in at the warehouse — only the driver\'s load scan has it.','scan',3);
 if(last){const v=last.v,dt=last.dt,dayPk=Object.values(((S().intake||[]).find(r=>r.id===dt)||{}).pk||{}).filter(Boolean),
   numd=dayPk.filter(x=>numOK(x.num)).length,holder=v.bt?v.bt.f:v.d,out=!!v.d&&!v.np;
  if(!numOK(v.num)&&dayPk.length>1&&numd>=dayPk.length/2)gap('noNum','No number was written on the box ('+numd+' of '+dayPk.length+' that day had one).','in',1);
  if(out&&!/^own:/.test(holder||'')){const sc=scans.filter(e=>e.dt===dt),mineSc=sc.filter(e=>e.drv===holder||e.drv===v.d);
   if(!mineSc.length){const others=(S().scans||[]).filter(s=>s.date===dt&&s.driverId===holder).reduce((a,s)=>a+(s.items||[]).length,0);
    gap('noScan','No load scan before it went out'+(others?' — '+dFirst(holder)+' scanned '+others+' other'+(others===1?'':'s')+' that day, not this one.':'.'),'as',3)}
   sc.filter(e=>e.drv&&e.drv!==v.d&&e.drv!==holder).forEach(e=>gap('wrongScan',dName(e.drv)+' load-scanned it, but it was on '+dFirst(v.d)+'\'s list.','scan',3));
   const gr=dayPk.filter(x=>x.d===v.d&&x.g).length;if(!v.g&&gr>=3)gap('noGrab','Not checked off as grabbed ('+gr+' of '+dFirst(v.d)+'\'s others were).','as',1)}
  if(!v.d&&!v.np&&!v.dl&&dt<tday&&!unds.length)gap('stayed','Never went out — it stayed in the warehouse with no driver.','in',2)}
 unds.forEach(u=>{if(!u.img)gap('noPhoto','No photo with the not-delivered report.','und',2)});
 if(openU&&openU.date<A().addDays(tday,-1))gap('notBack','Not delivered on '+niceD(openU.date)+' and not marked returned to the warehouse yet.','und',2);
 const bad=D.find(x=>x.type==='missing'||x.type==='chargeback')||claim,delivered=(last&&last.v.dl)||/^Delivered/i.test(status);
 if(bad&&delivered)gap('claim','Counted as delivered, but the client says it never arrived.','dl',3);
 gaps.forEach(g=>ev.push({k:'gap',gk:g.k,dt:g.dt,at:g.at,ic:'gap',ti:g.txt,tone:'gap',sev:g.sev}));
 ev.sort((a,b)=>String(a.dt).localeCompare(String(b.dt))||(a.at||0)-(b.at||0));
 // ---------- what went wrong + who to coach ----------
 const holder=last?(last.v.d||''):'',coachId=(openU&&openU.driverId)||(unds[0]&&unds[0].driverId)||(holder&&!/^own:/.test(holder)?holder:'')||(scans[0]&&scans[0].drv)||'';
 const G=k=>gaps.find(g=>g.k===k),num=last&&numOK(last.v.num)?'#'+last.v.num:'…'+t.slice(-6),f=coachId?dFirst(coachId):'';
 let what,key='ok';
 if(bad){key='claim';what='The client says it never arrived'+(f?' after '+f+'\'s route':'')+'.'+(G('noScan')?' It also never got a load scan, so we can\'t show it was in the car.':G('noPhoto')?' There\'s no photo on record.':'')}
 else if(openU){key=G('noPhoto')?'noPhoto':'und_'+openU.reason;what=(f||'The driver')+' couldn\'t deliver it ('+(REASON[openU.reason]||'Other').toLowerCase()+')'+(G('noPhoto')?' and didn\'t take a photo':'')+'.'+(G('notBack')?' It hasn\'t been marked back at the warehouse yet.':'')}
 else if(G('wrongScan')){key='wrongScan';what=G('wrongScan').txt}
 else if(G('neverIn')){key='neverIn';what=G('neverIn').txt}
 else if(G('noScan')){key='noScan';what='It went out without a load scan.'}
 else if(G('stayed')){key='stayed';what=G('stayed').txt}
 else if(U.some(u=>u.status==='mistake')){key='mist';what='It was marked not delivered by mistake, then put back on the list.'}
 else if(gaps.length){key=gaps[0].k;what=gaps[0].txt}
 else what=ev.length?'Nothing went wrong on record — every step is here.':'Nothing on record for this package in the last 45 days.';
 return{t,num,ev,gaps,what,key,coachId,status,last:last?last.dt:'',has:ev.length>0}}
function coach(t,R){R=R||build(t);const id=R.coachId;if(!id||OWNN[id])return'';const f=dFirst(id),day=R.last?niceD(R.last):'',p='package '+R.num+(day?' from '+day:''),k=R.key;
 const start=`Hi ${f}, quick note about ${p}: `,end=' Thanks!';
 if(k==='claim')return start+'the client says it never arrived. Can you tell us where you left it? A photo at every drop-off protects you next time.'+end;
 if(k==='noScan')return start+'it went out without a load scan. Please scan every box before you leave the warehouse — the scan is your proof it was in your car.'+end;
 if(k==='wrongScan')return start+'it was scanned into the wrong car. Please check the number on the box against your list before you load it.'+end;
 if(k==='noPhoto')return start+'when you mark a package not delivered, snap a photo of the door, gate or label. It protects you if the client asks.'+end;
 if(k==='und_access')return start+'if you hit a gate or need a code, text us right away and we\'ll try to get it from the client before you move on.'+end;
 if(k==='und_address')return start+'when an address looks wrong, text us the label photo before leaving the area — we can often fix it with the client.'+end;
 if(k==='und_signature'||k==='und_closed')return start+'if nobody is there, try once more at the end of your route if it\'s close, and text us so we can tell the client.'+end;
 if(k==='notBack')return start+'please bring not-delivered packages back to the warehouse the same day so we can return them.'+end;
 if(k==='noGrab')return start+'please check off each box as you grab it from the shelf so the list stays right.'+end;
 if(k==='mist')return start+'it was marked not delivered by mistake. Double-check the number before you tap Not delivered.'+end;
 if(/^und_/.test(k))return start+'thanks for reporting it. If you\'re ever unsure, text us before you leave the stop.'+end;
 return start+'everything on record looks good. Keep it up!'}

// ---------- the screen ----------
let cssDone=false;function css(){if(cssDone)return;cssDone=true;const s=document.createElement('style');s.id='rpCss';s.textContent=`
.rpov{position:fixed;inset:0;z-index:2147483000;display:flex;flex-direction:column;overflow-y:auto;overscroll-behavior:contain;background:radial-gradient(circle at 50% -10%,rgba(212,175,55,.18),#0b0b0b 58%),#0b0b0b;color:#f5f1e6;padding:calc(env(safe-area-inset-top) + 14px) 16px calc(env(safe-area-inset-bottom) + 24px);font:16px/1.45 Inter,system-ui,sans-serif;box-sizing:border-box}
html.uxT2 .rpov{zoom:1.22}.rpov *{box-sizing:border-box}
.rpov .in{width:100%;max-width:560px;margin:0 auto}
.rpov .hd{display:flex;justify-content:space-between;gap:10px;align-items:flex-start}
.rpov .k{display:flex;align-items:center;gap:6px;font:800 12px/1.2 Inter,sans-serif;letter-spacing:.14em;color:#d4af37;text-transform:uppercase}
.rpov h2{margin:4px 0 0;font:700 30px/1.1 'Space Grotesk',Inter,sans-serif;font-variant-numeric:tabular-nums}
.rpov .tk{display:block;margin-top:2px;font:600 13px ui-monospace,Menlo,monospace;color:#a8a29a;overflow-wrap:anywhere}
.rpov .st{display:inline-block;margin-top:8px;padding:4px 10px;border-radius:99px;border:1px solid rgba(212,175,55,.5);color:#f3d77a;font:700 13px Inter,sans-serif}
.rpov .x{width:48px;height:48px;flex:0 0 auto;border-radius:14px;border:1px solid #333;background:#151515;color:#f5f1e6;display:flex;align-items:center;justify-content:center;cursor:pointer}
.rpov .ww{margin:14px 0 0;padding:14px 16px;border-radius:18px;border:1px solid rgba(143,227,168,.45);background:rgba(143,227,168,.07)}
.rpov .ww.bad{border-color:rgba(229,83,75,.55);background:rgba(229,83,75,.09)}.rpov .ww.warn{border-color:rgba(255,170,90,.55);background:rgba(255,160,70,.08)}
.rpov .ww .l{font:800 11.5px/1.2 Inter,sans-serif;letter-spacing:.12em;text-transform:uppercase;color:#a8a29a}.rpov .ww p{margin:4px 0 0;font:700 18px/1.35 'Space Grotesk',Inter,sans-serif;overflow-wrap:anywhere}
.rpov .ww p.gn{margin:8px 0 0;color:#cfc8bb;font:500 14px/1.4 Inter,sans-serif}
.rpov ol{list-style:none;margin:18px 0 0;padding:0;position:relative}
.rpov ol::before{content:'';position:absolute;left:19px;top:6px;bottom:6px;width:2px;background:linear-gradient(#d4af37,rgba(212,175,55,.15))}
.rpov li{position:relative;display:grid;grid-template-columns:40px minmax(0,1fr);gap:10px;padding:0 0 14px}
.rpov li .dot{position:relative;z-index:1;width:40px;height:40px;border-radius:50%;display:flex;align-items:center;justify-content:center;background:#17150f;border:1.5px solid #d4af37;color:#f3d77a}
.rpov li.bad .dot{border-color:#e5534b;color:#ff9a92;background:#1f0f0d}.rpov li.warn .dot{border-color:#ffb066;color:#ffcf9a;background:#1e140b}.rpov li.info .dot{border-color:#6f6a60;color:#cfc8bb}
.rpov li.gap .dot{border-style:dashed;border-color:#ffb066;color:#ffb066;background:#0b0b0b}
.rpov li .c{min-width:0;padding:8px 12px;border-radius:14px;background:#131313;border:1px solid #232323}
.rpov li.gap .c{background:rgba(255,160,70,.06);border:1px dashed rgba(255,170,90,.6)}.rpov li.bad .c{border-color:rgba(229,83,75,.4)}
.rpov li b{display:block;font-size:15.5px;line-height:1.35;overflow-wrap:anywhere}.rpov li.gap b{color:#ffd7ae}
.rpov li .m{display:block;margin-top:2px;color:#a8a29a;font-size:13px}.rpov li .de{display:block;margin-top:4px;color:#e9e2d0;font-size:14px;font-style:italic;overflow-wrap:anywhere}
.rpov li img{display:block;margin-top:8px;max-width:160px;max-height:160px;border-radius:10px;border:1px solid #333;object-fit:cover}
.rpov li .ph{display:inline-flex;gap:5px;align-items:center;margin-top:5px;color:#bff0cd;font-size:13px}
.rpov .day{margin:6px 0 10px 50px;font:800 12px Inter,sans-serif;letter-spacing:.1em;text-transform:uppercase;color:#d4af37}
.rpov .co{margin:8px 0 0;padding:14px;border-radius:18px;border:1px solid rgba(212,175,55,.45);background:linear-gradient(160deg,rgba(212,175,55,.1),#121110 70%)}
.rpov .co h3{margin:0 0 6px;font:700 17px 'Space Grotesk',Inter,sans-serif}
.rpov .co textarea{width:100%;min-height:110px;border-radius:14px;border:1px solid #333;background:#0f0f0f;color:#f5f1e6;font:16px/1.45 Inter,sans-serif;padding:10px 12px;resize:vertical}
.rpov .bt{display:flex;gap:8px;flex-wrap:wrap;margin:12px 0 0}
.rpov .bt>*{flex:1 1 150px;min-height:52px;border-radius:15px;font:800 16px Inter,sans-serif;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:8px;padding:0 16px;border:1px solid rgba(212,175,55,.5);background:transparent;color:#f3d77a;text-decoration:none}
.rpov .bt .g{border:0;background:linear-gradient(160deg,#f3d77a,#d4af37 55%,#b8901f);color:#0b0b0b}
.rpov .note{color:#a8a29a;font-size:13.5px;margin:8px 0 0}
.rpbtn{display:inline-flex;align-items:center;gap:6px}
.rpbtn svg{flex:0 0 auto}
@media (prefers-reduced-motion:no-preference){.rpov li{animation:rpin .32s ease-out both}.rpov li:nth-child(n+2){animation-delay:calc(var(--i,0)*40ms)}@keyframes rpin{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}}`;document.head.appendChild(s)}
function smsHref(id,body){const d=drv(id),ph=d&&String(d.phone||'').replace(/[^0-9+]/g,'');return ph?`sms:${ph}?&body=${encodeURIComponent(body)}`:''}
function html(R){const tone=R.key==='ok'?'':/^(claim|und_|noPhoto|wrongScan|neverIn|noScan)/.test(R.key)?'bad':'warn';let lastDay='',i=0;
 const rows=R.ev.map(e=>{const d=e.dt!==lastDay?`<li class="dayrow" style="display:block;padding:0"><div class="day">${E(niceD(e.dt))}</div></li>`:'';lastDay=e.dt;i++;
  return d+`<li class="${e.tone}" style="--i:${Math.min(i,12)}" data-rpk="${E(e.gk||e.k)}"><span class="dot">${SV(e.ic,18)}</span><div class="c"><b>${E(e.ti)}</b>${e.tone==='gap'?'<span class="m">Missing step</span>':`<span class="m">${e.noT?'time not recorded':E(tm(e.at))}${e.who?' · '+E(e.who):''}</span>`}${e.de?`<span class="de">${E(e.de)}</span>`:''}${e.k==='und'?(e.img?`<img src="${E(e.img)}" alt="Not-delivered photo">`:''):''}</div></li>`}).join('');
 const note=X.noteFor===R.t?X.note:coach(R.t,R),href=R.coachId?smsHref(R.coachId,note):'';
 return`<div class="hd"><div><span class="k">${SV('play',14)} Replay</span><h2>${E(R.num)}</h2><span class="tk">${E(R.t)}</span>${R.status?`<span class="st">${E(R.status)}</span>`:''}</div><button type="button" class="x" data-rpx aria-label="Close">${SV('x',22)}</button></div>
 <div class="ww ${tone}" role="status"><span class="l">What went wrong</span><p id="rpWhat">${E(R.what)}</p>${R.gaps.length?`<p class="gn">${R.gaps.length} missing ${R.gaps.length===1?'step':'steps'} highlighted below.</p>`:''}</div>
 ${R.ev.length?`<ol id="rpList" aria-label="Everything recorded for this package">${rows}</ol>`:''}
 ${note?`<div class="co"><h3>Coaching note for ${E(dFirst(R.coachId))}</h3><textarea id="rpNote" aria-label="Coaching note" maxlength="600">${E(note)}</textarea>
  <div class="bt">${href?`<a class="g" id="rpText" href="${E(href)}">${SV('msg')} Text ${E(dFirst(R.coachId))}</a>`:`<span class="note">No phone number for ${E(dFirst(R.coachId))}.</span>`}<button type="button" data-rpcopy>Copy</button></div>
  <p class="note">Nothing is sent or saved until you tap Text. Edit it first if you like.</p></div>`:''}
 <div class="bt"><button type="button" data-rpx>Close</button></div>`}
function open(t){t=String(t||'').trim().toUpperCase();if(!t)return false;css();X.t=t;if(X.noteFor!==t){X.noteFor='';X.note=''}
 let ov=$('#rpOv');if(!ov){ov=document.createElement('div');ov.id='rpOv';ov.className='rpov';ov.setAttribute('role','dialog');ov.setAttribute('aria-modal','true');ov.setAttribute('aria-label','Package replay');ov.innerHTML='<div class="in"></div>';document.documentElement.appendChild(ov)}
 const R=build(t);ov.querySelector('.in').innerHTML=html(R);ov.scrollTop=0;const x=ov.querySelector('.x');if(x)x.focus();return R}
function close(){const ov=$('#rpOv');if(ov)ov.remove();X.t=''}
async function copy(text){try{await navigator.clipboard.writeText(text);return true}catch(e){try{const ta=document.createElement('textarea');ta.value=text;ta.style.cssText='position:fixed;top:0;left:0;opacity:0';document.body.appendChild(ta);ta.select();const ok=document.execCommand('copy');ta.remove();return ok}catch(x){return false}}}

document.addEventListener('click',async e=>{const b=e.target.closest('[data-replay],#rpOv [data-rpx],#rpOv [data-rpcopy]');if(!b)return;e.preventDefault();e.stopPropagation();
 if(b.dataset.replay){open(b.dataset.replay);return}
 if(b.matches('[data-rpx]')){close();return}
 if(b.matches('[data-rpcopy]')){const n=$('#rpNote');const ok=await copy(n?n.value:'');try{A().toast(ok?'Copied':'Could not copy')}catch(x){}}},true);
document.addEventListener('input',e=>{if(e.target&&e.target.id==='rpNote'){X.note=e.target.value;X.noteFor=X.t;const R=build(X.t),a=$('#rpText');if(a&&R.coachId){const h=smsHref(R.coachId,X.note);if(h)a.setAttribute('href',h)}}});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&$('#rpOv'))close()});

// ---------- "Replay" buttons on the places a package shows up ----------
const btn=(t,cls)=>`<button type="button" class="${cls||'btn sm'} rpbtn" data-replay="${E(t)}" aria-label="Replay ${E(t)}">${SV('play',14)} Replay</button>`;
function decorate(){
 // Packages search: an opened result
 document.querySelectorAll('.pgres').forEach(r=>{const o=r.querySelector('[data-pgopen]');if(!o||!r.querySelector('.pgtl'))return;const t=String(o.dataset.pgopen||'').split('|')[0];if(!t||t==='n'||r.querySelector('[data-replay]'))return;
  const row=r.querySelector('.pgbtns[style]')||r.querySelector('.pgtl');row.insertAdjacentHTML(row.matches('.pgbtns')?'beforeend':'afterend',btn(t))});
 // Tracker edit sheet
 const sh=$('#trkSheet');if(sh&&!sh.__rp){sh.__rp=1;try{new MutationObserver(soon).observe(sh,{childList:true,subtree:true})}catch(e){}}
 if(sh&&window.DATRK&&DATRK.form&&DATRK.form.t&&!sh.querySelector('[data-replay]')){const m=sh.querySelector('.trkmore');if(m)m.insertAdjacentHTML('afterbegin',btn(DATRK.form.t,'trkb ghost'))}
 // Not-delivered list
 document.querySelectorAll('[data-undrow]').forEach(r=>{if(r.querySelector('[data-replay]'))return;const u=(S().undeliv||[]).find(x=>x.id===r.dataset.undrow);if(!u)return;const f=r.querySelector('.undfix')||r;f.insertAdjacentHTML('beforeend',btn(u.tracking))});
 // Dispute detail: package history
 document.querySelectorAll('.pkg>b.mono').forEach(b=>{const p=b.parentElement;if(p.querySelector('[data-replay]'))return;b.insertAdjacentHTML('afterend',' '+btn(b.textContent.trim()))})}
let q=0;const soon=()=>{if(q)return;q=requestAnimationFrame(()=>{q=0;try{decorate()}catch(e){}})};
let mo=null;function start(){if(mo||!document.body)return;try{mo=new MutationObserver(soon);mo.observe(document.body,{childList:true,subtree:true});const r=document.documentElement;new MutationObserver(m=>{if(m.some(x=>[...x.addedNodes].some(n=>n.id==='trkSheet')))soon()}).observe(r,{childList:true})}catch(e){}soon()}
(window.DA_RENDER=window.DA_RENDER||[]).push(()=>{start();soon()});
document.readyState==='loading'?document.addEventListener('DOMContentLoaded',start):start();
window.DA_REPLAY={open,close,build,coach,decorate};
})();

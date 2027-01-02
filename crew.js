// Getting hired drivers on the road (CEO Home, owner only).
// 1. "Ready but not started": Trial/Active drivers with no packages logged. Call, Text, Set first day. A first day is an ordinary
//    schedule/<date>_<driverId> record (reply yes + pickup, first:true), so Tomorrow's crew, pickups and the driver's page all use it.
//    If the driver answers No on their page, or the day passes with nothing logged, they come back to the list.
// 2. 7 PM crew check: who said yes / no / hasn't answered for tomorrow, one text at a time (never a group text).
// 3. Alert: hired 2+ days with no first day set.
// Writes: schedule (same fields the Deliveries page uses), drivers.startTxt / drivers.noStart (merge). Never changes pay.
(function(){'use strict';
const D=()=>window.DA,DAY=864e5,X={open:'',day:'',pk:'10:00',all:false,busy:false};
const esc=v=>D().esc(v),first=n=>{const f=String(n||'').trim().split(/\s+/)[0]||'They';return f===f.toUpperCase()||f===f.toLowerCase()?f[0].toUpperCase()+f.slice(1).toLowerCase():f};
const nm=n=>{const s=String(n||'').trim();return s&&(s===s.toUpperCase()||s===s.toLowerCase())?s.toLowerCase().replace(/(^|[\s-])\S/g,c=>c.toUpperCase()):s};
const ms=x=>!x?0:typeof x==='number'?x:x.toMillis?x.toMillis():x.seconds?x.seconds*1000:(+new Date(x)||0);
const dg=p=>String(p||'').replace(/[^0-9+]/g,'');
const tod=()=>D().today(),add=(d,n)=>D().addDays(d,n);
const pk12=v=>{const[h,m]=String(v||'').split(':').map(Number);return v?(h%12||12)+':'+String(m).padStart(2,'0')+(h<12?' AM':' PM'):''};
const PICKS=(()=>{const o=[];for(let m=600;m<=900;m+=30)o.push(String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0'));return o})();
const WD=dt=>D().parse(dt).toLocaleDateString('en-US',{weekday:'short'});
const dn=dt=>WD(dt)+', '+D().nice(dt);
const hour=()=>+new Date().toLocaleString('en-US',{timeZone:'America/Phoenix',hour:'numeric',hourCycle:'h23'});
const crew=()=>(D().S.drivers||[]).filter(d=>D().working(d)&&!D().isBL(d));
const packs=d=>(D().S.deliveries||[]).filter(x=>x.driver===d.name&&(+x.packages||0)>0);
const cap=d=>{try{const c=window.DA_ONB&&DA_ONB.capInfo(d.id);return c?c.cap:0}catch(e){return 0}};
const hiredAt=d=>ms(d.hiredAt)||Math.max(0,...(D().S.contracts||[]).filter(c=>c.driverId===d.id&&c.status==='signed').map(c=>ms(c.signedAt)||ms(c.sentAt)))||(d.start?+D().parse(d.start):0);
function facts(d){const t=tod(),R=(D().S.schedule||[]).filter(x=>x.driverId===d.id&&x.reply==='yes').sort((a,b)=>a.date.localeCompare(b.date));
 let miss=[];try{const p=window.DA_ONB&&DA_ONB.ready()&&DA_ONB.prog(d.id);miss=p?p.miss.map(s=>s.label):[]}catch(e){}
 return{d,next:R.find(x=>x.date>=t)||null,missed:R.filter(x=>x.date<t).pop()||null,miss,at:hiredAt(d),days:(d.app&&d.app.days)||'',from:(d.app&&d.app.canStart)||''}}
const notStarted=()=>crew().filter(d=>!d.noStart&&!packs(d).length).map(facts);
const wait=()=>notStarted().filter(f=>!f.next).sort((a,b)=>(a.from>tod())-(b.from>tod())||a.miss.length-b.miss.length||(a.at||0)-(b.at||0)||a.d.name.localeCompare(b.d.name));
const sms=(d,b)=>`sms:${dg(d.phone)}?&body=${encodeURIComponent(b)}`;
const askTxt=f=>{const c=cap(f.d);return`Hi ${first(f.d.name)}, it's Konnor from D.A. Logistics. You're all set to start! I want to get you on your first route.${c?` It's a light first day, ${c} packages max.`:''} Which day works best for you this week or next?`};
const setTxt=(d,r)=>{const c=cap(d);return`Hi ${first(d.name)}, it's Konnor from D.A. Logistics. Your first day is ${dn(r.date)}${r.pickup?', pickup at '+pk12(r.pickup):''}.${c?` It's a light day, ${c} packages max.`:''} Reply YES to confirm!`};
const daysNice=s=>{const L=String(s).split(/,\s*/).filter(Boolean);return L.length===7?'any day':L.join(', ')};

const css=`section[data-view=hub]>.crw{order:4}.crw{margin:12px 0;border-color:rgba(212,175,55,.55)}.crw h3{margin:0;display:flex;align-items:center;gap:8px}.crw h3 b{font:700 12px/1 Inter,sans-serif;padding:5px 9px;border-radius:99px;background:linear-gradient(160deg,#f3d77a,#c9a227);color:#0b0b0b}
.crw .sub{margin:4px 0 0}.crwR{padding:12px 0;border-top:1px solid var(--line)}.crwR:first-of-type{margin-top:10px}.crwR strong{font-size:15.5px}.crwR small{display:block;color:var(--soft);font-size:13px;line-height:1.4;margin-top:2px}.crwR small.w{color:#f0c674}
.crwB{display:flex;gap:8px;margin-top:10px;flex-wrap:wrap}.crwB .btn{margin:0;min-height:44px;text-decoration:none;display:inline-flex;align-items:center;justify-content:center}.crwB .g{flex:1 1 auto}
.crwD{display:grid;grid-template-columns:repeat(4,1fr);gap:6px;margin-top:10px}.crwD button{min-height:52px;border-radius:12px;border:1px solid var(--line);background:transparent;color:inherit;font:600 13px/1.25 Inter,sans-serif;cursor:pointer}.crwD button small{color:var(--soft);font-weight:500}.crwD button[aria-pressed=true]{background:linear-gradient(160deg,#f3d77a,#c9a227);color:#0b0b0b;border-color:transparent}.crwD button[aria-pressed=true] small{color:#3a2f0a}.crwD button.off{opacity:.55}
.crw select{min-height:46px;width:100%;margin-top:4px}.crwG{list-style:none;margin:10px 0 0;padding:0;font-size:14.5px;line-height:1.6}.crwG b{color:var(--gold)}`;
function addCss(){if(document.getElementById('crwCss'))return;const s=document.createElement('style');s.id='crwCss';s.textContent=css;document.head.append(s)}
function box(id,after){let el=document.getElementById(id);if(!el){const a=document.getElementById(after);if(!a)return null;el=document.createElement('div');el.id=id;el.className='card crw';a.after(el)}return el}
const put=(el,h)=>{if(el._h!==h){el._h=h;el.innerHTML=h}};

function row(f){const d=f.d,o=X.open===d.id,t=tod(),tx=d.startTxt?Math.floor((Date.now()-ms(d.startTxt))/DAY):-1,sent=d.startTxt?(tx<1?'texted today ✓':tx===1?'texted yesterday':'texted '+tx+' days ago'):'',rt=tx>=0&&tx<1?'':(()=>{try{return window.DA_HIRING&&DA_HIRING.leadToday(d.appId||d.id)}catch(e){return''}})();
 const info=[f.days?'Can work '+daysNice(f.days):'',f.from>t?'from '+D().nice(f.from):'',rt?rt+' texted today ✓':sent].filter(Boolean).join(' · ');
 return`<div class="crwR" data-crw="${esc(d.id)}"><strong><a href="#driver/${encodeURIComponent(d.id)}" style="color:inherit">${esc(nm(d.name))}</a></strong>${info?`<small>${esc(info)}</small>`:''}${f.missed?`<small class="w">Was set for ${esc(dn(f.missed.date))}, but no packages are logged</small>`:''}${f.miss.length?`<small class="w">Still needs: ${esc(f.miss.join(', '))}</small>`:''}
 ${o?`<div class="crwD" role="group" aria-label="First day">${[0,1,2,3,4,5,6,7].map(n=>{const dt=add(t,n),no=(f.days&&!f.days.includes(WD(dt)))||f.from>dt;return`<button type="button" data-crwday="${dt}" aria-pressed="${X.day===dt}"${no?' class="off"':''}>${n?WD(dt):'Today'}<br><small>${esc(D().nice(dt))}</small></button>`}).join('')}</div>${f.days?'<small>Faded days are ones they didn\'t pick when they applied.</small>':''}
 <label class="note" style="display:block;margin-top:10px">Pickup time<select data-crwpk>${PICKS.map(p=>`<option value="${p}"${p===X.pk?' selected':''}>${pk12(p)}</option>`).join('')}</select></label>
 <div class="crwB"><button type="button" class="btn sm g" data-crwsave="${esc(d.id)}"${X.day&&!X.busy?'':' disabled'}>${X.day?'Save '+esc(dn(X.day)):'Pick a day'}</button><button type="button" class="btn ghost sm" data-crwhide="${esc(d.id)}">Hide</button><button type="button" class="btn ghost sm" data-crwset="${esc(d.id)}">Cancel</button></div>`
 :`<div class="crwB">${d.phone?`<a class="btn ghost sm" href="tel:${esc(dg(d.phone))}" aria-label="Call ${esc(d.name)}">Call</a><a class="btn ghost sm" href="${esc(sms(d,askTxt(f)))}" data-crwtxt="${esc(d.id)}" aria-label="Text ${esc(d.name)}">Text</a>`:'<small class="w">No phone number</small>'}<button type="button" class="btn sm g" data-crwset="${esc(d.id)}">Set first day</button></div>`}</div>`}
function paintStart(){const L=wait(),S=notStarted().filter(f=>f.next).sort((a,b)=>a.next.date.localeCompare(b.next.date));let el=document.getElementById('crewStart');
 if(!L.length&&!S.length){if(el)el.remove();return}el=box('crewStart',document.getElementById('crewCheck')?'crewCheck':'homeQuick');if(!el)return;
 if(document.activeElement&&el.contains(document.activeElement)&&document.activeElement.tagName==='SELECT')return;
 const N=X.all?L.length:3,V=L.slice(0,N);if(X.open&&!V.some(f=>f.d.id===X.open)){const o=L.find(f=>f.d.id===X.open);if(o)V.push(o)}
 put(el,`${L.length?`<h3>Ready but not started <b>${L.length}</b></h3><p class="sub">Hired, but no packages logged yet. Get them on a first route.</p>${V.map(row).join('')}${L.length>3?`<button type="button" class="btn ghost sm" data-crwall style="margin-top:4px">${X.all?'Show fewer':'Show all '+L.length}</button>`:''}`:'<h3>First days coming up</h3>'}
 ${S.length?`<div class="crwR">${L.length?'<small>First days coming up</small>':''}${S.map(f=>`<div style="display:flex;justify-content:space-between;align-items:center;gap:10px;margin-top:8px"><span><strong>${esc(first(f.d.name))}</strong><small>${esc(dn(f.next.date))}${f.next.pickup?' · '+esc(pk12(f.next.pickup)):''}</small></span>${f.d.phone?`<a class="btn ghost sm" style="margin:0;min-height:44px;display:inline-flex;align-items:center;text-decoration:none" href="${esc(sms(f.d,setTxt(f.d,f.next)))}">Text details</a>`:''}</div>`).join('')}</div>`:''}`)}

// ---------- 7 PM crew check ----------
const avg=d=>{const L=packs(d),n=new Set(L.map(x=>x.date)).size;return n?Math.round(L.reduce((a,x)=>a+(+x.packages||0),0)/n):0};
const est=d=>{const c=cap(d),a=avg(d);return c?(a?Math.min(a,c):c):a};
function check(){const dt=add(tod(),1),R=crew().map(d=>({d,r:D().schRec(dt,d)}));return{dt,yes:R.filter(x=>x.r.reply==='yes'),no:R.filter(x=>x.r.reply==='no'),none:R.filter(x=>!x.r.reply)}}
function paintCheck(){let el=document.getElementById('crewCheck');const C=hour()>=19?check():null;if(!C||!(C.yes.length+C.no.length+C.none.length)){if(el)el.remove();return}
 el=box('crewCheck','homeQuick');if(!el)return;const names=L=>L.map(x=>first(x.d.name)).join(', '),un=C.none.filter(x=>!x.r.asked&&x.d.phone),again=C.none.filter(x=>x.r.asked&&x.d.phone).sort((a,b)=>a.r.asked-b.r.asked),nx=un[0]||again[0],pk=C.yes.reduce((a,x)=>a+est(x.d),0);
 put(el,`<h3>Crew for ${esc(dn(C.dt))}</h3><ul class="crwG"><li><b>${C.yes.length} yes</b>${C.yes.length?' · '+esc(names(C.yes)):''}</li><li>${C.no.length} no${C.no.length?' · '+esc(names(C.no)):''}</li><li>${C.none.length} no answer${C.none.length?' · '+esc(names(C.none)):''}</li></ul>
 ${pk?`<p class="sub">Enough for about ${pk} packages</p>`:''}<div class="crwB">${nx?`<a class="btn g" href="${esc(D().smsHref(nx.d,C.dt))}" data-crwask="${esc(nx.d.id)}">${un.length?'Text next: ':'Text again: '}${esc(first(nx.d.name))}${un.length>1?' ('+un.length+' left)':''}</a>`:''}<a class="btn ghost" href="#log" data-jump="schCard">Full crew</a></div>`)}

const paint=()=>{const d=D();if(!d||!d.S||!d.S.loaded||!d.owner)return;addCss();paintCheck();paintStart()};
const saveSch=(dt,d,patch)=>{const k=dt+'_'+d.id,old=(D().S.schedule||[]).find(x=>x.id===k)||{};return D().save('schedule/'+k,{asked:null,reply:'',...old,id:k,date:dt,driverId:d.id,name:d.name,...patch})};
const byId=id=>(D().S.drivers||[]).find(x=>x.id===id);
document.addEventListener('change',e=>{if(e.target.matches&&e.target.matches('[data-crwpk]')){X.pk=e.target.value;e.target.blur();paint()}});
document.addEventListener('click',async e=>{const b=e.target.closest&&e.target.closest('[data-crwset],[data-crwday],[data-crwsave],[data-crwhide],[data-crwall],[data-crwtxt],[data-crwask]');if(!b)return;const s=b.dataset,da=D();
 if('crwall' in s){X.all=!X.all;return paint()}
 if(s.crwset){X.open=X.open===s.crwset?'':s.crwset;X.day='';return paint()}
 if(s.crwday){X.day=s.crwday;return paint()}
 if(s.crwtxt){setTimeout(()=>da.saveDrv(s.crwtxt,{startTxt:Date.now()}).then(paint),300);return}
 if(s.crwask){const d=byId(s.crwask);setTimeout(()=>saveSch(add(tod(),1),d,{asked:Date.now()}).then(paint),300);return}
 if(s.crwhide){const id=s.crwhide,d=byId(id);X.open='';if(await da.saveDrv(id,{noStart:true}))da.toast('Marked '+first(d.name)+' as not starting',async()=>{await da.saveDrv(id,{noStart:false});paint()});return paint()}
 if(s.crwsave&&X.day&&!X.busy){const d=byId(s.crwsave),dt=X.day,k=dt+'_'+d.id,old=(da.S.schedule||[]).find(x=>x.id===k);X.busy=true;paint();
  const ok=await saveSch(dt,d,{reply:'yes',pickup:X.pk,pickupAt:Date.now(),repliedAt:Date.now(),via:'team',first:true});X.busy=false;
  if(ok!==false){X.open='';X.day='';da.toast('Saved '+first(d.name)+'\'s first day: '+dn(dt),async()=>{await(old?da.save('schedule/'+k,old):da.del('schedule/'+k));paint()})}paint()}});

function alertsFn(){try{const d=D();if(!d||!d.S||!d.S.loaded||!d.owner)return[];const out=[],L=wait().filter(f=>f.at&&Date.now()-f.at>=2*DAY&&!(f.from>tod()));
 if(L.length)out.push({cat:'Drivers',hot:true,html:`<strong data-bell>${L.length} hired driver${L.length>1?'s have':' has'} no first day set</strong> (${esc(L.slice(0,3).map(f=>first(f.d.name)).join(', '))}${L.length>3?' and '+(L.length-3)+' more':''}). <a href="#home">Set a day</a>`});
 if(hour()>=19){const C=check();if(C.none.length)out.push({cat:'Drivers',html:`<strong data-bell>${C.none.length} driver${C.none.length>1?"s haven't":" hasn't"} answered</strong> about working tomorrow. <a href="#home">Crew check</a>`})}
 return out}catch(e){console.error('crew',e);return[]}}
(window.DA_RENDER=window.DA_RENDER||[]).push(v=>{if(v==='hub')paint()});(window.DA_ALERTS=window.DA_ALERTS||[]).push(alertsFn);
setInterval(()=>{try{if(D()&&D().view==='hub')paint()}catch(e){}},60000);
window.DA_CREW={saveSch,wait,notStarted,check};
})();

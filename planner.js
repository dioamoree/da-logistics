// Morning route planner + no-show backups. Lives on the Ops page above "Tomorrow's crew".
// The plan for a day is one record: schedule/plan_<date> {kind:'plan', routes, assign, sentAt}.
// It has no driverId or reply, so every other S.schedule filter in the app skips it.
(function(){
'use strict';
const PHONE='520-370-2162';
let plDay='tomorrow',editing=null,draft=null,draftFor='',force=false;
const D=()=>window.DA;
const $p=()=>document.getElementById('planCard');

const css=`#planCard .plhead{display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap}
#planCard .plhead h3{margin:0}
#planCard .plsum{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin:10px 0 12px}
#planCard .plstat{border:1px solid var(--line);border-radius:12px;padding:8px 10px;background:rgba(255,255,255,.02);min-width:0}
#planCard .plstat span{display:block;font-size:11px;letter-spacing:.06em;text-transform:uppercase;color:var(--soft)}
#planCard .plstat b{display:block;font-size:18px;color:var(--gold);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#planCard .plstat small{display:block;font-size:11px;color:var(--soft)}
#planCard .plroutes{display:flex;flex-direction:column;gap:8px;margin:8px 0}
#planCard .plr{display:grid;grid-template-columns:1fr 92px 40px;gap:8px;align-items:center}
#planCard .plr input{width:100%;min-width:0;margin:0}
#planCard .plx{min-height:40px;border-radius:10px;border:1px solid var(--line);background:transparent;color:var(--soft);font-size:18px;cursor:pointer}
#planCard .plbtns{display:flex;gap:8px;flex-wrap:wrap;margin:8px 0}
#planCard .plrow{display:grid;grid-template-columns:1fr;gap:8px;align-items:center;padding:10px 0;border-top:1px solid var(--line)}
#planCard .plrow:first-of-type{border-top:0}
#planCard .plwho{min-width:0}
#planCard .plwho strong{display:block}
#planCard .plmeta{font-size:12px;color:var(--soft)}
#planCard .plact{display:flex;gap:6px;align-items:center;flex-wrap:wrap}
#planCard .plact select{margin:0;flex:1 1 150px;max-width:230px;min-height:38px;padding:6px 8px}
#planCard .plrank{display:inline-flex;align-items:center;justify-content:center;width:22px;height:22px;border-radius:50%;background:rgba(212,175,55,.15);color:var(--gold);font-size:12px;font-weight:700;margin-right:6px}
#planCard .plns{grid-column:1/-1;margin-left:0;border:1px solid rgba(255,107,107,.35);background:rgba(255,107,107,.06);border-radius:12px;padding:10px;margin-top:4px}
#planCard .plns p{margin:0 0 8px}
#planCard .plok{color:var(--gold)}
#planCard .plbad{color:var(--bad,#ff6b6b)}
#planCard .plnext{display:flex;justify-content:center;align-items:center;text-decoration:none;margin:4px 0 10px}
#planCard .plsec{font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:var(--soft);margin:12px 0 2px}
@media (max-width:420px){#planCard .plstat b{font-size:16px}}
@media (min-width:700px){#planCard .plrow{grid-template-columns:1fr auto}#planCard .plact{justify-content:flex-end}}`;
function addCss(){if(document.getElementById('plStyle'))return;const s=document.createElement('style');s.id='plStyle';s.textContent=css;document.head.appendChild(s)}

const dateOf=day=>day==='today'?D().today():D().addDays(D().today(),1);
const planOf=dt=>(D().S.schedule||[]).find(x=>x.id==='plan_'+dt)||null;
const first=d=>String(d.name||'').split(' ')[0];
const digits=p=>String(p||'').replace(/[^0-9+]/g,'');
const dayLong=dt=>D().parse(dt).toLocaleDateString('en-US',{weekday:'long',month:'short',day:'numeric'});
const GR={A:0,B:1,C:2,D:3,New:4};
function phxHour(){try{return +new Intl.DateTimeFormat('en-US',{timeZone:D().PHX,hour:'2-digit',hourCycle:'h23'}).format(new Date())}catch(e){return new Date().getHours()}}
function info(d){const sc=D().scoreOf(d);return{sc,act:d.status==='Active'?0:1,g:GR[sc.grade]??4,avg:sc.avg||0}}
// Business rules: full-time (Active) first, then better scorecard, then more packages a day.
function rankSort(list){const I=new Map(list.map(d=>[d.id,info(d)]));return list.slice().sort((a,b)=>{const x=I.get(a.id),y=I.get(b.id);return x.act-y.act||x.g-y.g||y.avg-x.avg||a.name.localeCompare(b.name)})}
function crew(dt){const S=D().S,W=S.drivers.filter(D().working),rep=d=>(D().schRec(dt,d)||{}).reply||'';
 return{all:W,yes:rankSort(W.filter(d=>rep(d)==='yes')),open:rankSort(W.filter(d=>!rep(d))),rep}}
function suggest(routes,yes){const R=routes.map((r,i)=>({...r,ri:i})).sort((a,b)=>b.pk-a.pk),as={};
 yes.forEach((d,i)=>{const r=R[i];if(r)as[d.id]={account:r.account,pk:r.pk,ri:r.ri}});return as}
const cap=d=>{const a=D().scoreOf(d).avg;return a>0?Math.round(a):100};
const pkOf=(d,dt)=>{const r=(D().S.schedule||[]).find(x=>x.date===dt&&x.driverId===d.id);return r&&r.reply==='yes'&&r.pickup||''};
const pkNice=v=>{if(!v)return'';const[h,m]=String(v).split(':').map(Number);return(h%12||12)+':'+String(m).padStart(2,'0')+(h<12?' AM':' PM')};
const byPk=(L,dt)=>L.map((d,i)=>({d,i,p:pkOf(d,dt)||'99'})).sort((a,b)=>a.p.localeCompare(b.p)||a.i-b.i).map(x=>x.d);
function routeText(d,dt,a){const isT=dt===D().today(),p=pkOf(d,dt);return`Hi ${first(d)}, D.A. Logistics here. You're on ${a.account} ${isT?'today':'tomorrow'} (${dayLong(dt)}), about ${a.pk} packages.${p?` Pickup at ${pkNice(p)}.`:''} Please confirm with a thumbs up. Questions: Konnor ${PHONE}.`}
function openText(d,a){return`Hi ${first(d)}, D.A. Logistics here. A route just opened on ${a.account} today, about ${a.pk} packages. Can you take it? Reply YES ASAP. — Konnor ${PHONE}`}
const sms=(d,t)=>`sms:${digits(d.phone)}?&body=${encodeURIComponent(t)}`;
function accounts(){const c={};(D().S.deliveries||[]).forEach(x=>{if(x.account)c[x.account]=(c[x.account]||0)+1});return Object.keys(c).sort((a,b)=>c[b]-c[a])}
// Who to ask when a route opens: yes-but-unassigned first, then drivers who haven't answered. Never anyone who said No.
function backupFor(plan,dt,skip){const c=crew(dt),as=plan.assign||{},busy=id=>as[id]&&!as[id].noShow;
 return[...c.yes,...c.open].filter(d=>!busy(d.id)&&!(as[d.id]&&as[d.id].noShow)&&!skip.includes(d.id)&&d.phone)[0]||null}

async function savePlan(dt,plan){const p={...plan,id:'plan_'+dt,date:dt,kind:'plan',updatedAt:Date.now()};return D().save('schedule/plan_'+dt,JSON.parse(JSON.stringify(p)))}

function render(view){try{
 const el=$p();if(!el)return;addCss();
 const S=D().S;if(view!=='log'||!S||!S.loaded){return}
 if(!force&&el.contains(document.activeElement)&&/INPUT|SELECT/.test(document.activeElement.tagName))return;force=false;
 const dt=dateOf(plDay),plan=planOf(dt),c=crew(dt),isT=plDay==='today',E=D().esc,money=D().money;
 if(draftFor!==dt){draft=null;editing=null;draftFor=dt}
 const ed=editing===dt||!plan||!(plan.routes||[]).length;
 if(ed&&!draft)draft=(plan&&plan.routes&&plan.routes.length?plan.routes:[{account:'',pk:''}]).map(r=>({...r}));
 const rt=D().ratesOn(dt),margin=(+rt.clientRate||0)-(+rt.driverRate||0);
 const routes=(plan&&plan.routes)||[],pk=routes.reduce((a,r)=>a+(+r.pk||0),0),capy=c.yes.reduce((a,d)=>a+cap(d),0);
 let h=`<div class="plhead"><h3>Route plan</h3><div class="seg sm" style="margin:0"><button type="button" data-plday="today" aria-pressed="${isT}">Today</button><button type="button" data-plday="tomorrow" aria-pressed="${!isT}">Tomorrow</button></div></div>
 <p class="note" style="margin:4px 0 6px">${E(dayLong(dt))} · <b class="plok">${c.yes.length} said Yes</b>${c.open.length?' · '+c.open.length+' no answer':''}</p>`;
 if(ed){const acs=accounts();
  h+=`<div class="plsec">Routes for ${E(isT?'today':'tomorrow')}</div><datalist id="plAcc">${acs.map(a=>`<option value="${E(a)}">`).join('')}</datalist>
  <div class="plroutes">${draft.map((r,i)=>`<div class="plr"><input list="plAcc" placeholder="Account" aria-label="Account ${i+1}" data-pla="${i}" value="${E(r.account)}"><input type="number" inputmode="numeric" min="0" placeholder="Packages" aria-label="Packages ${i+1}" data-plk="${i}" value="${E(r.pk)}"><button type="button" class="plx" data-plrm="${i}" aria-label="Remove route ${i+1}">×</button></div>`).join('')}</div>
  <div class="plbtns"><button type="button" class="btn ghost sm" data-pladd>+ Add route</button><button type="button" class="btn sm" data-plsave>Save and suggest drivers</button>${plan&&routes.length?'<button type="button" class="btn ghost sm" data-plcancel>Cancel</button>':''}</div>
  <p class="note" style="margin:0">Full-time drivers go first, then the best scorecards get the biggest routes.</p>`;
  el.innerHTML=h;return}
 const as=plan.assign||{},sent=plan.sentAt||{};
 h+=`<div class="plsum"><div class="plstat"><span>Packages</span><b>${pk.toLocaleString()}</b><small>${routes.length} route${routes.length===1?'':'s'}</small></div><div class="plstat"><span>Crew pace</span><b class="${capy<pk?'plbad':''}">${capy.toLocaleString()}</b><small>${capy<pk?'short '+(pk-capy):'typical pace'}</small></div><div class="plstat"><span>Est. profit</span><b>${money(pk*margin)}</b><small>before fines</small></div></div>`;
 const opts=(sel)=>`<option value="">Backup</option>`+routes.map((r,i)=>`<option value="${i}" ${String(sel)===String(i)?'selected':''}>${E(r.account)} · ${r.pk}</option>`).join('');
 const ranked=[...byPk(c.yes,dt),...c.all.filter(d=>!c.yes.includes(d))],assigned=ranked.filter(d=>as[d.id]),toText=assigned.filter(d=>!as[d.id].noShow&&!sent[d.id]&&d.phone&&c.rep(d)!=='no'),nx=toText[0];
 if(nx)h+=`<a class="btn plnext" href="${E(sms(nx,routeText(nx,dt,as[nx.id])))}" data-plsent="${E(nx.id)}">Text next route: ${E(first(nx))}${toText.length>1?' ('+toText.length+' left)':''}</a>`;
 else if(assigned.length)h+=`<p class="note plok" style="margin:2px 0 8px">✓ Everyone has been texted their route.</p>`;
 const covered=routes.map((r,i)=>assigned.some(d=>as[d.id].ri===i&&!as[d.id].noShow)),open=routes.filter((r,i)=>!covered[i]);
 if(open.length)h+=`<p class="note plbad" style="margin:0 0 6px">${open.length} route${open.length>1?'s':''} without a driver: ${open.map(r=>E(r.account)).join(', ')}</p>`;
 const rows=[...byPk(c.yes,dt),...c.all.filter(d=>as[d.id]&&!c.yes.includes(d))];
 h+=rows.map((d,n)=>{const a=as[d.id],sc=D().scoreOf(d),said=c.rep(d);
  const meta=[pkOf(d,dt)?'<span class="plok">pickup '+E(pkNice(pkOf(d,dt)))+'</span>':'',d.status==='Active'?'Full-time':'Trial',sc.grade==='New'?'New':'Grade '+sc.grade,sc.avg?Math.round(sc.avg)+'/day':'',said==='no'?'<span class="plbad">said No</span>':'',a&&sent[d.id]?'<span class="plok">texted ✓</span>':''].filter(Boolean).join(' · ');
  let ns='';
  if(a&&a.noShow){if(a.replacedBy){const r=c.all.find(x=>x.id===a.replacedBy);ns=`<div class="plns"><p>No-show. <b class="plok">${E(r?r.name:'Backup')}</b> took the route.</p></div>`}
   else{const b=backupFor(plan,dt,a.skip||[]);ns=`<div class="plns"><p><b class="plbad">No-show</b> · ${E(a.account)} (${a.pk}) needs a driver.</p>${b?`<p>Next best: <b>${E(b.name)}</b> <span class="plmeta">${E(c.rep(b)==='yes'?'said Yes, not on a route':'has not answered')}</span></p><div class="plbtns" style="margin:0"><a class="btn sm" style="text-decoration:none;display:inline-flex;align-items:center" href="${E(sms(b,openText(b,a)))}" data-plask="${E(d.id)}|${E(b.id)}">Text ${E(first(b))}</a><button type="button" class="btn ghost sm" data-pltook="${E(d.id)}|${E(b.id)}">They took it</button><button type="button" class="btn ghost sm" data-plskip="${E(d.id)}|${E(b.id)}">Ask someone else</button></div>`:'<p class="note">No one else is free. Text the crew or take it yourselves.</p>'}<div class="plbtns" style="margin:8px 0 0"><button type="button" class="btn ghost sm" data-plundo="${E(d.id)}">They showed up</button></div></div>`}}
  return`<div class="plrow"><div class="plwho"><strong><span class="plrank">${n+1}</span>${D().dlink(d.name)}</strong><div class="plmeta">${meta}</div></div>
  <div class="plact">${a&&a.noShow?'':`<select data-plsel="${E(d.id)}" aria-label="Route for ${E(d.name)}">${opts(a?a.ri:'')}</select>`}${a&&!a.noShow&&d.phone?`<a class="btn ghost sm" href="${E(sms(d,routeText(d,dt,a)))}" data-plsent="${E(d.id)}" aria-label="Text ${E(d.name)} their route">Text</a>`:''}${a&&!a.noShow&&isT?`<button type="button" class="btn ghost sm" data-plns="${E(d.id)}">No-show</button>`:''}</div>${ns}</div>`}).join('')||'<p class="muted">Nobody has said Yes yet. Ask the crew below first.</p>';
 h+=`<div class="plbtns" style="margin-top:12px"><button type="button" class="btn ghost sm" data-pledit>Edit routes</button><button type="button" class="btn ghost sm" data-plre>Suggest again</button></div>`;
 el.innerHTML=h}catch(e){console.error('planner',e)}}

async function act(e){try{const el=$p();if(!el||!el.contains(e.target))return;const t=e.target,dt=dateOf(plDay),plan=planOf(dt);
 const q=s=>t.closest(s);let b;force=true;
 if(b=q('[data-plday]')){plDay=b.dataset.plday;D().paint();return}
 if(q('[data-pladd]')){draft.push({account:'',pk:''});D().paint();setTimeout(()=>{const i=el.querySelectorAll('[data-pla]');i[i.length-1]&&i[i.length-1].focus()},0);return}
 if(b=q('[data-plrm]')){draft.splice(+b.dataset.plrm,1);if(!draft.length)draft.push({account:'',pk:''});D().paint();return}
 if(q('[data-plcancel]')){editing=null;draft=null;D().paint();return}
 if(q('[data-pledit]')){editing=dt;draft=null;D().paint();return}
 if(q('[data-plsave]')){const routes=draft.map(r=>({account:String(r.account||'').trim(),pk:Math.round(+r.pk||0)})).filter(r=>r.account&&r.pk>0);
  if(!routes.length){D().toast('Add at least one route with packages');return}
  const as=suggest(routes,crew(dt).yes),old=(plan&&plan.sentAt)||{},sent={};
  Object.keys(old).forEach(id=>{const o=plan.assign&&plan.assign[id];if(o&&as[id]&&o.account===as[id].account&&o.pk===as[id].pk)sent[id]=old[id]});
  editing=null;draft=null;if(await savePlan(dt,{...(plan||{}),routes,assign:as,sentAt:sent}))D().toast('Saved. Drivers suggested for '+routes.length+' route'+(routes.length>1?'s':''));return}
 if(q('[data-plre]')&&plan){const keep={};Object.entries(plan.assign||{}).forEach(([k,v])=>{if(v.noShow||v.covers)keep[k]=v});
  const free=crew(dt).yes.filter(d=>!keep[d.id]),taken=new Set(Object.values(keep).filter(v=>!v.noShow).map(v=>v.ri));
  const rs=(plan.routes||[]).map((r,i)=>({...r,i})).filter(r=>!taken.has(r.i)),s2=suggest(rs,free),as={...keep};Object.entries(s2).forEach(([k,v])=>as[k]={account:v.account,pk:v.pk,ri:rs[v.ri].i});
  await savePlan(dt,{...plan,assign:as});D().toast('Updated suggestions');return}
 if(b=q('[data-plsent]')){if(plan){const id=b.dataset.plsent;await savePlan(dt,{...plan,sentAt:{...(plan.sentAt||{}),[id]:Date.now()}})}return}
 if(b=q('[data-plns]')){const id=b.dataset.plns,d=D().S.drivers.find(x=>x.id===id);if(!plan||!d)return;
  await savePlan(dt,{...plan,assign:{...plan.assign,[id]:{...plan.assign[id],noShow:true,at:Date.now()}}});
  const r=D().schRec(dt,d)||{};await D().save('schedule/'+dt+'_'+id,{...r,id:dt+'_'+id,date:dt,driverId:id,name:r.name||d.name,excused:false});D().toast('Marked no-show. Next best backup is shown.');return}
 if(b=q('[data-plundo]')){const id=b.dataset.plundo;if(!plan)return;const a={...plan.assign[id]};delete a.noShow;delete a.skip;delete a.at;await savePlan(dt,{...plan,assign:{...plan.assign,[id]:a}});return}
 if(b=q('[data-plskip]')){const [id,bid]=b.dataset.plskip.split('|');const a=plan.assign[id];await savePlan(dt,{...plan,assign:{...plan.assign,[id]:{...a,skip:[...(a.skip||[]),bid]}}});return}
 if(b=q('[data-plask]')){const [id,bid]=b.dataset.plask.split('|');const a=plan.assign[id];await savePlan(dt,{...plan,assign:{...plan.assign,[id]:{...a,asked:bid,askedAt:Date.now()}}});return}
 if(b=q('[data-pltook]')){const [id,bid]=b.dataset.pltook.split('|'),nd=D().S.drivers.find(x=>x.id===bid);if(!plan||!nd)return;const a=plan.assign[id];
  const as={...plan.assign,[id]:{...a,replacedBy:bid},[bid]:{account:a.account,pk:a.pk,ri:a.ri,covers:id}};
  await savePlan(dt,{...plan,assign:as,sentAt:{...(plan.sentAt||{}),[bid]:Date.now()}});
  const r=D().schRec(dt,nd)||{};await D().save('schedule/'+dt+'_'+bid,{...r,id:dt+'_'+bid,date:dt,driverId:bid,name:r.name||nd.name,reply:'yes',via:'team',repliedAt:Date.now(),...(r.asked?{}:{asked:Date.now()})});
  D().toast(nd.name.split(' ')[0]+' is on '+a.account);return}
}catch(err){console.error('planner',err)}}

function onInput(e){const t=e.target;if(!draft||!t.closest||!t.closest('#planCard'))return;if(t.dataset.pla!=null)draft[+t.dataset.pla].account=t.value;if(t.dataset.plk!=null)draft[+t.dataset.plk].pk=t.value}
async function onChange(e){try{const t=e.target;if(!t.closest||!t.closest('#planCard')||t.dataset.plsel==null)return;const dt=dateOf(plDay),plan=planOf(dt);if(!plan)return;
 const id=t.dataset.plsel,as={...(plan.assign||{})},sent={...(plan.sentAt||{})};
 if(t.value===''){delete as[id];delete sent[id]}else{const r=plan.routes[+t.value];if(!as[id]||as[id].ri!==+t.value)delete sent[id];as[id]={account:r.account,pk:r.pk,ri:+t.value}}
 t.blur();await savePlan(dt,{...plan,assign:as,sentAt:sent})}catch(err){console.error('planner',err)}}

function alertsFn(){try{const S=D().S,E=D().esc,out=[];if(!S||!S.loaded)return out;const t=D().today(),tm=D().addDays(t,1),p=planOf(t);
 if(p)Object.entries(p.assign||{}).forEach(([id,a])=>{if(a.noShow&&!a.replacedBy){const d=S.drivers.find(x=>x.id===id);out.push({cat:'Drivers',hot:true,html:`<strong>${E(d?d.name:'A driver')}</strong> did not show for ${E(a.account)} (${a.pk} packages). <a href="#log">Find a backup</a>`})}});
 if(phxHour()>=18&&!planOf(tm)&&(S.schedule||[]).some(x=>x.date===tm&&x.reply==='yes'&&x.driverId))out.push({cat:'Drivers',html:`<strong>Plan tomorrow's routes.</strong> ${(S.schedule||[]).filter(x=>x.date===tm&&x.reply==='yes'&&x.driverId).length} drivers said Yes. <a href="#log">Plan routes</a>`});
 return out}catch(e){console.error('planner',e);return[]}}

(window.DA_RENDER=window.DA_RENDER||[]).push(render);
(window.DA_ALERTS=window.DA_ALERTS||[]).push(alertsFn);
document.addEventListener('click',act);document.addEventListener('input',onInput);document.addEventListener('change',onChange);
// If the app already painted before this file loaded, draw now.
function boot(){try{if(window.DA&&D().S&&D().S.loaded){render(D().view);D().alertsRefresh()}}catch(e){}}
if(document.readyState==='complete')boot();else addEventListener('load',boot);
window.DA_PLANNER={rankSort,suggest,backupFor,planOf};
})();

// Close the day (CEO app, Deliveries page + a Home reminder from 4 PM). One card that logs everybody at once.
// Drivers who logged their own day wait in approve.js instead and are left out here.
// Each row is filled in from what the app already knows: packages handed out (intake), not-delivered reports (undeliv), the driver's own
// report (reports) and the route plan / last account used. Konnor fixes anything off, adds same-address counts, taps once.
// Writes: deliveries/cd_<date>_<driverId> with the same fields as "Log a delivery" (fixed id = the same day can't be logged twice),
// and marks a used report approved exactly like the Approve button. Undo removes those rows and reopens the reports. No pay math here.
(function(){'use strict';
const D=()=>window.DA,S=()=>window.DA.S,E=v=>D().esc(String(v==null?'':v));
const X={dt:'',v:{},busy:false,man:false,open:''};
const first=n=>String(n||'').trim().split(/\s+/)[0]||'They';
const int=v=>{const s=String(v==null?'':v).trim();return /^\d{1,4}$/.test(s)?+s:null};
const hour=()=>+new Date().toLocaleString('en-US',{timeZone:'America/Phoenix',hour:'numeric',hourCycle:'h23'});
const T=()=>D().today();
const logged=(name,dt)=>S().deliveries.filter(x=>x.driver===name&&x.date===dt);
const accts=()=>{const since=D().addDays(T(),-45),c={},dn=new Set(S().drivers.map(x=>x.name));S().deliveries.forEach(d=>{if(d.account&&d.date>=since&&!dn.has(d.account))c[d.account]=(c[d.account]||0)+1});return Object.keys(c).sort((a,b)=>c[b]-c[a]).slice(0,12)};
const lastAcct=name=>{const L=S().deliveries.filter(x=>x.account&&(!name||x.driver===name)).sort((a,b)=>b.date.localeCompare(a.date));return L.length?L[0].account:''};
function rows(dt){const s=S(),r=(s.intake||[]).find(x=>x.id===dt),pk=(r&&r.pk)||{},G={};
 const g=id=>G[id]=G[id]||{id,had:new Set(),und:new Set(),rep:null};
 Object.entries(pk).forEach(([t,v])=>{if(v&&v.d&&!v.np)g(v.d).had.add(t)});
 (s.undeliv||[]).forEach(u=>{if(!u||u.status==='mistake'||u.date!==dt)return;const a=pk[u.tracking],id=(a&&a.d)||u.driverId;if(id&&G[id]&&G[id].had.has(u.tracking))G[id].und.add(u.tracking)});
 (s.reports||[]).forEach(p=>{if(p.date===dt&&p.status==='sent')g(p.driverId).rep=p});
 (s.schedule||[]).forEach(x=>{if(x.date===dt&&x.driverId&&x.reply==='yes')g(x.driverId)});
 const plan=(s.schedule||[]).find(x=>x.id==='plan_'+dt),any=lastAcct('');
 return Object.values(G).map(x=>{const own=x.id==='own:konnor',d=own?null:s.drivers.find(y=>y.id===x.id);if(!own&&!d)return null;
  const name=own?D().OWNERS:d.name,pa=plan&&plan.assign&&plan.assign[x.id],scan=x.had.size?x.had.size-x.und.size:null,rp=x.rep?Math.max(0,Math.round(+x.rep.packages||0)):null;
  const done=logged(name,dt),off=scan!=null&&rp!=null&&scan!==rp;
  return{id:x.id,own,name,scan,rp,off,und:x.und.size,rep:x.rep,done,pk:off?null:scan!=null?scan:rp,f:x.rep?Math.max(0,Math.round(+x.rep.failed||0)):x.und.size,
   account:(x.rep&&x.rep.account)||(pa&&!pa.noShow&&pa.account)||lastAcct(name)||any,full:!!(x.rep&&x.rep.fullRoute)}}).filter(Boolean)
  .sort((a,b)=>!!a.done.length-!!b.done.length||(b.pk||0)-(a.pk||0)||a.name.localeCompare(b.name))}
// What's on screen: the defaults plus anything Konnor changed.
const key=(dt,id)=>dt+'|'+id;
function val(dt,x){const v=X.v[key(dt,x.id)]||{},pk=v.pk!=null?int(v.pk):x.pk,f=v.f!=null?int(v.f):x.f,same=v.same!=null?int(v.same||'0'):0;
 return{pk,f,same,account:v.account!=null?v.account:x.account,on:!!v.on,full:v.full!=null?v.full:x.full,skip:!!v.skip,touched:v}}
function check(x,o){if(o.skip)return'';if(o.pk==null)return x.off&&o.touched.pk==null?'pick':(x.scan==null&&x.rp==null&&o.touched.pk==null)?'blank':'Type the packages as a whole number';if(o.pk===0)return'blank';
 if(o.f==null||o.f>o.pk)return'Failed can\'t be more than packages';if(o.same==null||o.same>o.pk)return'Same-address can\'t be more than packages';if(!o.account)return'Choose an account';return''}
const defDay=()=>{const t=T(),y=D().addDays(t,-1);return hour()<11&&rows(y).some(x=>!x.done.length&&!x.rep&&x.scan)?y:t};
const day=()=>X.dt||defDay();
function plan(dt){const R=rows(dt).filter(x=>!x.done.length&&!x.rep).map(x=>({x,o:val(dt,x)})).map(z=>({...z,e:check(z.x,z.o)}));
 const rk=z=>z.e==='pick'?0:z.x.scan!=null||z.x.rp!=null?1:2;R.sort((a,b)=>rk(a)-rk(b));
 return{R,wait:rows(dt).filter(x=>!x.done.length&&x.rep),go:R.filter(z=>!z.e&&!z.o.skip),bad:R.filter(z=>z.e&&z.e!=='blank')}}
const doc=(dt,x,o)=>({id:'cd_'+dt+'_'+x.id.replace(/[^A-Za-z0-9_]/g,'_'),date:dt,driver:x.name,packages:o.pk,failed:o.f,same:o.same,account:o.account,note:x.rep&&x.rep.note?'Driver: '+x.rep.note:'',onTime:o.on,fullRoute:o.full,...(x.rep?{fromReport:x.rep.id}:{})});

const css=`.cld{margin:0 0 14px;border-color:rgba(212,175,55,.55)}.cld h3{margin:0}.cldR{padding:14px 0;border-top:1px solid var(--line)}.cldR.off{opacity:.55}.cldT{display:flex;justify-content:space-between;gap:10px;align-items:flex-start}.cldT>div:first-child{min-width:0;flex:1}.cldT strong{font-size:16px}.cldS:disabled{opacity:.5}.cldQ{display:flex;align-items:center;gap:10px;margin-top:8px;font-size:14px;color:var(--soft)}.cldQ input{width:92px;min-height:46px;text-align:center;font:700 18px 'Space Grotesk',sans-serif;margin:0}.cldT small{display:block;color:var(--soft);font-size:13px;line-height:1.4}
.cldG{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-top:10px}.cldG label,.cldA{font-size:13px;color:var(--soft);display:block;margin:0}.cldG input{width:100%;box-sizing:border-box;min-height:48px;text-align:center;font:700 20px 'Space Grotesk',sans-serif;margin-top:4px}.cldA{margin-top:10px}.cldA select{width:100%;min-height:46px;margin-top:4px}
.cldC{display:flex;gap:16px;flex-wrap:wrap;margin-top:8px}.cldC label{display:flex;flex-direction:row;align-items:center;gap:8px;min-height:44px;margin:0;font-size:14.5px}.cldC input{width:22px;height:22px;margin:0}
.cldW{margin:10px 0 0;padding:10px;border-radius:12px;border:1px solid rgba(240,198,116,.5);background:rgba(240,198,116,.07);font-size:14px}.cldW .btn{margin:8px 8px 0 0;min-height:44px}.cldE{color:var(--bad);font-size:13.5px;margin:8px 0 0}
.cldS{margin-top:12px;min-height:54px;width:100%;font-size:17px}.cldX{background:none;border:0;color:var(--soft);text-decoration:underline;min-height:44px;font:inherit;font-size:13.5px;cursor:pointer;padding:0 4px;white-space:nowrap}.cldD{margin:10px 0 0;padding:0;list-style:none;font-size:14.5px;line-height:1.8}
section[data-view=hub]>.cldH{order:4}.cldH{display:flex;justify-content:space-between;align-items:center;gap:10px;text-decoration:none;color:inherit;margin:12px 0;border-color:rgba(212,175,55,.55)}.cldH b{font-size:16px}.cldH small{display:block;color:var(--soft);font-size:13px;margin-top:2px}`;
function addCss(){if(document.getElementById('cldCss'))return;const s=document.createElement('style');s.id='cldCss';s.textContent=css;document.head.append(s)}
function row(dt,{x,o,e}){const k=E(x.id),nm=x.own?'Konnor (you)':x.name,src=x.scan!=null?`${x.scan+x.und} handed out${x.und?`, ${x.und} not delivered`:''}`:x.rp!=null?`Driver reported ${x.rp}`:'Said they\'d work, but nothing was scanned to them';
 if(o.skip)return`<div class="cldR off"><div class="cldT"><div><strong>${E(nm)}</strong><small>Skipped. Won't be logged.</small></div><button type="button" class="cldX" data-cldskip="${k}">Put back</button></div></div>`;
 const v=o.touched;
 // Said yes but nothing scanned: one small line until a count is typed
 if(e==='blank'&&x.scan==null&&x.rp==null)return`<div class="cldR" data-cld="${k}"><div class="cldT"><div><strong>${E(nm)}</strong><small>Said yes, nothing scanned to them</small></div><button type="button" class="cldX" data-cldskip="${k}">Didn't work</button></div><label class="cldQ" style="flex-direction:row">If they worked, packages delivered:<input inputmode="numeric" maxlength="4" data-cldf="${k}|pk" value="${E(v.pk!=null?v.pk:'')}"></label></div>`;
 return`<div class="cldR" data-cld="${k}"><div class="cldT"><div><strong>${E(nm)}</strong><small>${E(src)}</small></div><button type="button" class="cldX" data-cldskip="${k}">Didn't work</button></div>
 ${e==='pick'?`<div class="cldW">Your scans say <b>${x.scan}</b> delivered. ${E(first(x.name))} reported <b>${x.rp}</b>. Which one is right?<br><button type="button" class="btn sm" data-cldpk="${k}|${x.scan}">Use ${x.scan}</button><button type="button" class="btn ghost sm" data-cldpk="${k}|${x.rp}">Use ${x.rp}</button></div>`:''}
 <div class="cldG"><label>Delivered<input inputmode="numeric" maxlength="4" data-cldf="${k}|pk" value="${E(v.pk!=null?v.pk:x.pk!=null?x.pk:'')}"></label><label>Failed<input inputmode="numeric" maxlength="4" data-cldf="${k}|f" value="${E(v.f!=null?v.f:x.f)}"></label><label>Same address<input inputmode="numeric" maxlength="4" data-cldf="${k}|same" value="${E(v.same!=null?v.same:0)}"></label></div>
 <label class="cldA">Account<select data-cldf="${k}|account">${[...new Set([o.account,...accts()])].filter(Boolean).map(a=>`<option${a===o.account?' selected':''}>${E(a)}</option>`).join('')||'<option value="">No accounts yet</option>'}</select></label>
 ${x.own?'':`<div class="cldC"><label><input type="checkbox" data-cldc="${k}|on"${o.on?' checked':''}>On time</label><label><input type="checkbox" data-cldc="${k}|full"${o.full?' checked':''}>Full route</label></div>`}
 ${e&&e!=='pick'&&e!=='blank'?`<p class="cldE">${E(e)}</p>`:''}</div>`}
function foot(P,dt){const n=P.go.length,pk=P.go.reduce((a,z)=>a+z.o.pk,0),pr=P.go.reduce((a,z)=>{try{return a+D().rowCalc(doc(dt,z.x,z.o)).profit}catch(e){return a}},0);
 return`<button type="button" class="btn cldS" data-cldgo${n&&!P.bad.length&&!X.busy?'':' disabled'}>${X.busy?'Saving…':P.bad.length?`Fix ${P.bad.length===1?first(P.bad[0].x.own?'Konnor':P.bad[0].x.name):P.bad.length+' drivers'} first`:n?`Log ${n===1?'1 driver':n+' drivers'} · ${pk} packages`:'Nothing to log yet'}</button>${n?`<p class="note" style="margin:8px 0 0;text-align:center">About ${E(D().money(pr))} profit before bonuses and expenses</p>`:''}`}
function paintCard(force){const sec=document.querySelector('section[data-view="log"]');if(!sec)return;let el=document.getElementById('closeDay');
 if(!el){el=document.createElement('div');el.id='closeDay';el.className='card cld';const a=document.getElementById('opsTiles');a?a.after(el):sec.prepend(el)}
 if(!force&&document.activeElement&&el.contains(document.activeElement)&&/^(INPUT|SELECT)$/.test(document.activeElement.tagName)){return}
 const dt=day(),P=plan(dt),dn=rows(dt).filter(x=>x.done.length),t=T(),y=D().addDays(t,-1),lab=dt===t?'today':dt===y?'yesterday':D().nice(dt);
 const h=`<div class="cldT"><div><h3>Close the day</h3><small>${E(D().parse(dt).toLocaleDateString('en-US',{weekday:'long',month:'short',day:'numeric'}))}</small></div><div class="seg sm" role="group" aria-label="Day to close"><button type="button" data-cldday="${y}" aria-pressed="${dt===y}">Yesterday</button><button type="button" data-cldday="${t}" aria-pressed="${dt===t}">Today</button></div></div>
 ${P.R.length?`<p class="note" style="margin:8px 0 10px">Filled in from what you handed out. Fix anything that's off, then log everyone at once.</p>${P.R.map(z=>row(dt,z)).join('')}<div id="cldFoot">${foot(P,dt)}</div>`:`<p class="note" style="margin:8px 0 0">${P.wait.length?'Nobody else to log for '+lab+'.':dn.length?'Everyone is logged for '+lab+' ✓':'Nobody to log for '+lab+' yet. Drivers show up here when you scan packages to them, or when they say they\'re working.'}</p>`}
 ${P.wait.length?`<p class="note" style="margin:10px 0 0">${E(P.wait.map(x=>first(x.name)).join(', '))} logged their own. <a href="#log" data-jump="repCard" style="color:var(--gold)">Approve above</a></p>`:''}
 ${dn.length?`<ul class="cldD">${dn.map(x=>`<li>✓ ${E(x.own?'Konnor':x.name)} · ${x.done.reduce((a,d)=>a+(+d.packages||0),0)} logged</li>`).join('')}</ul>`:''}`;
 if(force||el._h!==h){el._h=h;el.innerHTML=h}}
const waiting=dt=>rows(dt).filter(x=>!x.done.length&&!x.rep&&x.scan);
function paintHome(){const L=hour()>=16||hour()<11?waiting(defDay()):[];let el=document.getElementById('cldHome');if(!L.length){if(el)el.remove();return}
 if(!el){const a=document.getElementById('homeQuick');if(!a)return;el=document.createElement('a');el.id='cldHome';el.className='card cldH';el.href='#log';el.dataset.jump='closeDay';a.after(el)}
 const h=`<span><b>Close the day</b><small>${L.length} driver${L.length>1?'s':''} to log · ${E(L.slice(0,3).map(x=>x.own?'you':first(x.name)).join(', '))}${L.length>3?'…':''}</small></span><span class="pkgo">Open ›</span>`;if(el._h!==h){el._h=h;el.innerHTML=h}}
function paint(v){const d=D();if(!d||!d.S||!d.S.loaded||!d.owner)return;addCss();v=v||d.view;if(v==='log')paintCard();else if(v==='hub')paintHome()}

const set=(id,k,v)=>{const q=key(day(),id);X.v[q]={...(X.v[q]||{}),[k]:v}};
const refoot=()=>{const f=document.getElementById('cldFoot'),dt=day();if(f)f.innerHTML=foot(plan(dt),dt)};
const cut=s=>{const i=s.lastIndexOf('|');return[s.slice(0,i),s.slice(i+1)]};
document.addEventListener('input',e=>{const t=e.target;if(!t.dataset||!t.dataset.cldf||t.tagName!=='INPUT')return;const[id,k]=cut(t.dataset.cldf);set(id,k,t.value);refoot()});
document.addEventListener('change',e=>{const t=e.target;if(!t.dataset)return;if(t.dataset.cldc){const[id,k]=cut(t.dataset.cldc);set(id,k,t.checked);refoot()}else if(t.dataset.cldf){const[id,k]=cut(t.dataset.cldf);set(id,k,t.value);if(t.tagName==='SELECT'){t.blur();paintCard(true)}else setTimeout(()=>paintCard(),0)}});
document.addEventListener('click',async e=>{const b=e.target.closest&&e.target.closest('[data-cldday],[data-cldskip],[data-cldpk],[data-cldgo]');if(!b)return;const s=b.dataset;
 if(s.cldday){X.dt=s.cldday;return paintCard(true)}
 if(s.cldskip){const q=X.v[key(day(),s.cldskip)]||{};set(s.cldskip,'skip',!q.skip);return paintCard(true)}
 if(s.cldpk){const[id,n]=cut(s.cldpk);set(id,'pk',n);return paintCard(true)}
 if(!('cldgo' in s)||X.busy)return;const dt=day(),P=plan(dt);if(P.bad.length||!P.go.length)return;X.busy=true;refoot();const made=[];let fail=0;
 for(const{x,o}of P.go){if(logged(x.name,dt).length)continue;const v=doc(dt,x,o);
  if(await D().save('deliveries/'+v.id,v)){const m={id:v.id,rep:null,x};if(x.rep&&await D().save('reports/'+x.rep.id,{...x.rep,status:'approved',deliveryId:v.id,decidedAt:Date.now()}))m.rep=x.rep;made.push(m);delete X.v[key(dt,x.id)]}else fail++}
 X.busy=false;paintCard(true);if(!made.length)return;const pk=P.go.filter(z=>made.some(m=>m.x.id===z.x.id)).reduce((a,z)=>a+z.o.pk,0);
 D().toast(`Saved ${pk} packages for ${made.length} driver${made.length>1?'s':''}${fail?`. ${fail} didn't save, try again`:''}`,async()=>{for(const m of made){await D().del('deliveries/'+m.id);if(m.rep)await D().save('reports/'+m.rep.id,m.rep)}paintCard(true)})});
(window.DA_RENDER=window.DA_RENDER||[]).push(v=>{try{paint(v)}catch(e){console.error('closeday',e)}});
(window.DA_ALERTS=window.DA_ALERTS||[]).push(()=>{try{const d=D();if(!d||!d.S||!d.S.loaded||!d.owner||(hour()>=11&&hour()<20))return[];const L=waiting(defDay());return L.length?[{cat:'Drivers',html:`<strong data-bell>${L.length} driver${L.length>1?'s aren\'t':' isn\'t'} logged yet</strong> for ${defDay()===T()?'today':'yesterday'}. <a href="#log" data-jump="closeDay">Close the day</a>`}]:[]}catch(e){return[]}});
window.DA_CLOSE={rows,plan,day,defDay};
})();

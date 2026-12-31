// Deliveries drivers log themselves (driver.html "Log your deliveries" → reports/<portal>_<date>, status sent). Konnor approves here.
// One card (#repCard) at the top of Deliveries + a Home card. Nothing counts toward pay until Approve writes deliveries/cd_<date>_<driverId>
// (same fixed id as Close the day, so one day can't be paid twice) and marks the report approved. Send back = status rejected + `why`, which
// the driver sees and can fix. A day that's already logged asks: keep what's logged, or add on top. No pay math here (DA.rowCalc).
(function(){'use strict';
const D=()=>window.DA,S=()=>D().S,E=v=>D().esc(String(v==null?'':v)),el=i=>document.getElementById(i);
const V={},X={busy:'',back:''};
const WHY=['The photo isn\'t clear','The numbers don\'t match','Wrong day','Please call me'];
const key=r=>r.id+'|'+(r.at&&r.at.toMillis?r.at.toMillis():r.at||0),int=v=>{const s=String(v==null?'':v).trim();return /^\d{1,4}$/.test(s)?+s:null};
const open=()=>S().reports.filter(r=>r.status==='sent').sort((a,b)=>(a.date||'').localeCompare(b.date||'')||(a.at||0)-(b.at||0));
const drv=r=>S().drivers.find(d=>d.id===r.driverId),first=n=>String(n||'They').trim().split(/\s+/)[0];
// What was handed to them that day, minus what they marked not delivered
function handed(r){const s=new Set(),day=(S().intake||[]).find(x=>x.id===r.date);Object.entries(day&&day.pk||{}).forEach(([t,v])=>{if(v&&v.d===r.driverId&&!v.np)s.add(t)});
 (S().scans||[]).filter(x=>x.date===r.date&&x.driverId===r.driverId).forEach(x=>(x.items||[]).forEach(i=>s.add(i.t)));const nd=new Set((S().undeliv||[]).filter(u=>u.date===r.date&&u.driverId===r.driverId&&u.status!=='mistake').map(u=>u.tracking));let n=0;s.forEach(t=>{if(!nd.has(t))n++});return{n,tot:s.size}}
const accts=()=>{const c={},since=D().addDays(D().today(),-45),dn=new Set(S().drivers.map(x=>x.name));S().deliveries.forEach(d=>{if(d.account&&d.date>=since&&!dn.has(d.account))c[d.account]=(c[d.account]||0)+1});return Object.keys(c).sort((a,b)=>c[b]-c[a]).slice(0,12)};
function acct(r,d){if(r.account)return r.account;const p=(S().schedule||[]).find(x=>x.id==='plan_'+r.date),a=p&&p.assign&&p.assign[r.driverId];if(a&&!a.noShow&&a.account)return a.account;const L=S().deliveries.filter(x=>x.account).sort((x,y)=>y.date.localeCompare(x.date)),m=L.find(x=>x.driver===d.name)||L[0];return m?m.account:''}
function info(r){const d=drv(r);if(!d)return{r,d:null};const v=V[key(r)]||{},h=handed(r),n=Math.max(0,Math.round(+r.packages||0)),pk=v.pk!=null?int(v.pk):n,f=v.f!=null?int(v.f):Math.max(0,Math.round(+r.failed||0)),same=v.same!=null?int(v.same||'0'):0;
 const o={pk,f,same,account:v.account!=null?v.account:acct(r,d),on:v.on!=null?v.on:!!r.onTime,full:v.full!=null?v.full:!!r.fullRoute};
 const dup=S().deliveries.filter(x=>x.driver===d.name&&x.date===r.date),err=o.pk==null?'Type the packages as a whole number':o.f==null||o.f>o.pk?'Failed can\'t be more than packages':o.same==null||o.same>o.pk?'Same address can\'t be more than packages':!o.account?'Choose an account':'';
 return{r,d,o,h,n,dup,err,off:h.tot>0&&h.n!==o.pk,clean:!err&&!dup.length&&!(h.tot>0&&h.n!==o.pk)}}
function doc(z,id){const{r,d,o,n}=z,adj=o.pk!==n?'Adjusted from '+n+(z.h.tot&&o.pk===z.h.n?' using scans':''):'';
 return{id,date:r.date,driver:d.name,packages:o.pk,failed:o.f,same:o.same,account:o.account,note:[r.note?'Driver: '+r.note:'',adj].filter(Boolean).join(' · '),onTime:o.on,fullRoute:o.full,fromReport:r.id}}
const money=z=>{if(z.err)return'';try{const c=D().rowCalc(doc(z,'x'));return`Pays ${first(z.d.name)} <b>${D().money(c.pay+c.show)}</b> · you keep <b>${D().money(c.profit)}</b>`}catch(e){return''}};
const css=`#repCard{border-color:rgba(212,175,55,.75)}#repCard h3{margin:0}.apv{padding:14px 0;border-top:1px solid var(--line)}.apv:first-of-type{margin-top:10px}.apvT{display:flex;gap:12px;align-items:center}.apvT>div{min-width:0;flex:1}.apvT strong{font-size:16.5px;overflow-wrap:anywhere}.apvT small{display:block;font-size:13.5px;color:var(--soft);line-height:1.4}
.apvP{flex:none;padding:0;border:1px solid var(--line);border-radius:12px;background:none;cursor:pointer;overflow:hidden;position:relative;width:72px;height:72px}.apvP img{width:100%;height:100%;object-fit:cover;display:block}.apvP span{position:absolute;left:0;right:0;bottom:0;font:600 11px/18px Inter,sans-serif;color:#fff;background:rgba(0,0,0,.7)}
.apvG{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-top:12px}.apvG label,.apvA{font-size:13px;color:var(--soft);display:block;margin:0}.apvG input{width:100%;box-sizing:border-box;min-height:48px;text-align:center;font:700 20px 'Space Grotesk',sans-serif;margin-top:4px}.apvA{margin-top:10px}.apvA select{width:100%;min-height:46px;margin-top:4px}
.apvC{display:flex;gap:16px;flex-wrap:wrap;margin-top:6px}.apvC label{display:flex;flex-direction:row;align-items:center;gap:8px;min-height:44px;margin:0;font-size:14.5px}.apvC input{width:22px;height:22px;margin:0}
.apvW{margin:10px 0 0;padding:10px 12px;border-radius:12px;border:1px solid rgba(240,198,116,.5);background:rgba(240,198,116,.07);font-size:14px;line-height:1.4}.apvW .btn{margin:8px 8px 0 0;min-height:44px}.apvM{margin:10px 0 0;font-size:14px;color:var(--soft)}.apvM b{color:var(--ink)}.apvM.bad{color:var(--bad)}
.apvB{display:grid;grid-template-columns:2fr 1fr;gap:8px;margin-top:10px}.apvB .btn,.apvAll{min-height:50px;margin:0}.apvAll{width:100%;margin-top:4px}
section[data-view=hub]>.apvH{order:4}.apvH{display:flex;justify-content:space-between;align-items:center;gap:10px;text-decoration:none;color:inherit;margin:12px 0;border-color:var(--gold)}.apvH b{font-size:16px}.apvH small{display:block;color:var(--soft);font-size:13px;margin-top:2px}`;
function addCss(){if(el('apvCss'))return;const s=document.createElement('style');s.id='apvCss';s.textContent=css;document.head.append(s)}
const when=dt=>dt===D().today()?'Today':dt===D().addDays(D().today(),-1)?'Yesterday':D().nice(dt);
function msg(z){return z.err?`<p class="apvM bad">${E(z.err)}</p>`:`<p class="apvM">${money(z)}</p>`}
function warn(z){if(z.dup.length||!z.h.tot||!z.off)return'';return`<div class="apvW">You handed out <b>${z.h.tot}</b>${z.h.tot-z.h.n?`, and ${z.h.tot-z.h.n} ${z.h.tot-z.h.n===1?'was':'were'} marked not delivered`:''}. That's <b>${z.h.n}</b> delivered, not ${z.o.pk==null?'this':z.o.pk}.<br><button type="button" class="btn ghost sm" data-repuse="${E(z.r.id)}|${z.h.n}">Use ${z.h.n}</button></div>`}
function row(z){const r=z.r,k=E(r.id),img=/^data:image\/(jpeg|png|webp);base64,/.test(String(r.img||''))?`<button type="button" class="apvP" data-repimg="${k}" aria-label="See the scanner photo"><img src="${E(r.img)}" alt=""><span>View</span></button>`:'';
 const top=`<div class="apvT">${img}<div><strong>${E(z.d?z.d.name:'Unknown driver')}</strong><small>${E(when(r.date))} · says ${+r.packages||0} package${+r.packages===1?'':'s'}${+r.failed?`, ${+r.failed} failed`:''}</small>${r.note?`<small>"${E(r.note)}"</small>`:''}</div></div>`;
 const back=X.back===r.id?`<div class="apvW">What should ${E(first(z.d&&z.d.name))} fix?<br>${WHY.map((w,i)=>`<button type="button" class="btn ghost sm" data-repwhy="${k}|${i}">${E(w)}</button>`).join('')}<button type="button" class="btn ghost sm" data-repno="${k}">Cancel</button></div>`:'';
 if(!z.d)return`<div class="apv">${top}<p class="apvM">This driver isn't in the app anymore.</p>${back||`<div class="apvB"><button type="button" class="btn ghost" data-repno="${k}">Send back</button></div>`}</div>`;
 if(z.dup.length&&!(V[key(r)]||{}).add){const t=z.dup.reduce((a,x)=>a+(+x.packages||0),0);return`<div class="apv">${top}<div class="apvW">You already logged <b>${t}</b> packages for ${E(first(z.d.name))} that day.<br><button type="button" class="btn sm" data-repkeep="${k}">Keep my ${t}</button><button type="button" class="btn ghost sm" data-repadd="${k}">This is a second route</button></div></div>`}
 const o=z.o,v=V[key(r)]||{};
 return`<div class="apv" data-apv="${k}">${top}<div data-apvw>${warn(z)}</div>
 <div class="apvG"><label>Delivered<input inputmode="numeric" maxlength="4" data-reppk="${k}" value="${E(v.pk!=null?v.pk:o.pk)}"></label><label>Failed<input inputmode="numeric" maxlength="4" data-repf="${k}" value="${E(v.f!=null?v.f:o.f)}"></label><label>Same address<input inputmode="numeric" maxlength="4" data-repsame="${k}" value="${E(v.same!=null?v.same:0)}"></label></div>
 <label class="apvA">Account<select data-repacct="${k}">${[...new Set([o.account,...accts()])].filter(Boolean).map(a=>`<option${a===o.account?' selected':''}>${E(a)}</option>`).join('')||'<option value="">No accounts yet</option>'}</select></label>
 <div class="apvC"><label><input type="checkbox" data-repon="${k}"${o.on?' checked':''}>On time</label><label><input type="checkbox" data-repfull="${k}"${o.full?' checked':''}>Full route</label></div>
 ${v.add?'<p class="apvM">This adds to what you already logged that day.</p>':''}<div data-apvm>${msg(z)}</div>${back||`<div class="apvB"><button type="button" class="btn" data-repok="${k}"${z.err||X.busy?' disabled':''}>${X.busy===r.id?'Saving…':'Approve'}</button><button type="button" class="btn ghost" data-repno="${k}">Send back</button></div>`}</div>`}
const allBtn=L=>{const C=L.filter(z=>z.d&&z.clean);return C.length>1?`<button type="button" class="btn apvAll" data-repall${X.busy?' disabled':''}>${X.busy==='all'?'Saving…':`Approve ${C.length===L.length?'all '+C.length:'the '+C.length+' that match'} · ${C.reduce((a,z)=>a+z.o.pk,0)} packages`}</button>`:''};
function paintCard(force){const c=el('repCard');if(!c)return;const a=document.activeElement;if(!force&&a&&c.contains(a)&&/^(INPUT|SELECT)$/.test(a.tagName)&&a.type!=='checkbox')return;
 const L=open().map(info);c.hidden=!L.length;const h=L.length?`<h3>Approve deliveries <span class="note">${L.length} waiting</span></h3><p class="note" style="margin:6px 0 10px">Your drivers logged these. Check the photo and add any same-address packages. Nothing is paid until you approve it.</p><div data-apvall>${allBtn(L)}</div>${L.map(row).join('')}`:'';
 if(force||c._h!==h){c._h=h;c.innerHTML=h}}
function touch(id){const c=el('repCard'),r=S().reports.find(x=>x.id===id);if(!c||!r)return;const b=c.querySelector(`[data-apv="${CSS.escape(id)}"]`),z=info(r);if(b){b.querySelector('[data-apvm]').innerHTML=msg(z);b.querySelector('[data-apvw]').innerHTML=warn(z);const g=b.querySelector('[data-repok]');if(g)g.disabled=!!z.err||!!X.busy}const w=c.querySelector('[data-apvall]');if(w)w.innerHTML=allBtn(open().map(info))}
function paintHome(){const L=open();let c=el('apvHome');if(!L.length){if(c)c.remove();return}if(!c){const a=el('homeQuick');if(!a)return;c=document.createElement('a');c.id='apvHome';c.className='card apvH';c.href='#log';c.dataset.jump='repCard';a.after(c)}
 const h=`<span><b>${L.length} deliver${L.length===1?'y':'ies'} to approve</b><small>${E(L.slice(0,3).map(r=>first((drv(r)||{}).name)+' '+(+r.packages||0)).join(', '))}${L.length>3?'…':''}</small></span><span class="pkgo">Review ›</span>`;if(c._h!==h){c._h=h;c.innerHTML=h}}
function set(id,k,v){const r=S().reports.find(x=>x.id===id);if(r)V[key(r)]={...(V[key(r)]||{}),[k]:v}}
const uid=()=>'rp_'+Date.now().toString(36)+Math.random().toString(36).slice(2,7);
// One approval. Returns what's needed to undo it, or null if it didn't save.
async function approve(z){const base='cd_'+z.r.date+'_'+z.r.driverId.replace(/[^A-Za-z0-9_]/g,'_'),id=z.dup.length||S().deliveries.some(x=>x.id===base)?uid():base,v=doc(z,id);
 if(!await D().save('deliveries/'+id,v))return null;
 if(!await D().save('reports/'+z.r.id,{...z.r,status:'approved',deliveryId:id,decidedAt:Date.now()})){await D().del('deliveries/'+id);return null}
 return{id,rep:z.r}}
const undo=M=>async()=>{for(const m of M){if(m.id)await D().del('deliveries/'+m.id);await D().save('reports/'+m.rep.id,m.rep)}paintCard(true)};
const find=id=>S().reports.find(x=>x.id===id&&x.status==='sent');
document.addEventListener('input',e=>{const t=e.target,s=t.dataset;if(!s||t.tagName!=='INPUT')return;const k=s.reppk!=null?['pk',s.reppk]:s.repf!=null?['f',s.repf]:s.repsame!=null?['same',s.repsame]:null;if(!k)return;set(k[1],k[0],t.value);touch(k[1])});
document.addEventListener('change',e=>{const t=e.target,s=t.dataset;if(!s)return;const k=s.repacct!=null?['account',s.repacct,t.value]:s.repon!=null?['on',s.repon,t.checked]:s.repfull!=null?['full',s.repfull,t.checked]:null;if(k){set(k[1],k[0],k[2]);touch(k[1])}});
document.addEventListener('click',async e=>{const b=e.target.closest&&e.target.closest('[data-repimg],[data-repok],[data-repno],[data-repwhy],[data-repkeep],[data-repadd],[data-repuse],[data-repall]');if(!b)return;const s=b.dataset,cut=x=>{const i=x.lastIndexOf('|');return[x.slice(0,i),x.slice(i+1)]};
 if(s.repimg){const r=S().reports.find(x=>x.id===s.repimg),w=el('imgView');if(r&&w){el('imgViewI').src=r.img;el('imgViewT').textContent='Scanner photo · '+D().nice(r.date);w.showModal()}return}
 if(s.repuse){const[id,n]=cut(s.repuse);set(id,'pk',n);const z=find(id);if(z&&info(z).o.f>+n)set(id,'f','0');return paintCard(true)}
 if(s.repadd){set(s.repadd,'add',true);return paintCard(true)}
 if(s.repno){X.back=X.back===s.repno?'':s.repno;return paintCard(true)}
 if(X.busy)return;
 if(s.repwhy){const[id,i]=cut(s.repwhy),r=find(id);if(!r)return;X.busy=id;const ok=await D().save('reports/'+id,{...r,status:'rejected',why:WHY[+i],decidedAt:Date.now()});X.busy='';X.back='';paintCard(true);if(ok)D().toast('Sent back to '+first((drv(r)||{}).name),undo([{rep:r}]));return}
 if(s.repkeep){const r=find(s.repkeep),z=r&&info(r);if(!z||!z.dup.length)return;X.busy=r.id;const ok=await D().save('reports/'+r.id,{...r,status:'approved',deliveryId:z.dup[0].id,decidedAt:Date.now()});X.busy='';paintCard(true);if(ok)D().toast('Kept what you logged',undo([{rep:r}]));return}
 const L=s.repok?[find(s.repok)].filter(Boolean).map(info):open().map(info).filter(z=>z.d&&z.clean);if(!L.length||s.repok&&(L[0].err||!L[0].d||L[0].dup.length&&!(V[key(L[0].r)]||{}).add))return;
 X.busy=s.repok||'all';paintCard(true);const M=[];let pk=0;for(const z of L){const m=await approve(z);if(m){M.push(m);pk+=z.o.pk;delete V[key(z.r)]}}X.busy='';paintCard(true);
 if(!M.length)return D().toast('It didn\'t save. Check your connection and try again');
 D().toast(`Approved ${pk} packages for ${M.length===1?L.find(z=>z.r.id===M[0].rep.id).d.name:M.length+' drivers'}${M.length<L.length?`. ${L.length-M.length} didn't save, try again`:''}`,undo(M))});
function paint(v){const d=D();if(!d||!d.S||!d.S.loaded)return;addCss();v=v||d.view;if(v==='log')paintCard();else if(v==='hub'&&d.owner)paintHome()}
(window.DA_RENDER=window.DA_RENDER||[]).push(v=>{try{paint(v)}catch(e){console.error('approve',e)}});
window.DA_APPROVE={open,info,paint:()=>paintCard()};
})();

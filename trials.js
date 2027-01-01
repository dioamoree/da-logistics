// Trial tracker (CEO app: top of Drivers, one alert). For every driver on trial it says where they stand and the next step, with the reason.
//   stay  = Decide if they stay: 2+ no-shows, or a high failed rate          → Text, open Let go box
//   help  = Needs a hand: 1 no-show, over 1% failed, gone quiet, too few days → Text
//   active= Ready to be Active: 10+ days, 500+ packages, 1% failed or less, no missed day in 14 days, paperwork done → Make active (two taps)
//   more  = Ready for more: 3 clean days in a row at the current limit       → 50 → 75 → 100 → no limit
//   new   = Still early                                                       → days left before a decision
// When every goal is met the trial finishes by itself (auto()): status Active and gradAt = the day after the goals were reached, which index.html's
// drvRateOf pays at settings gradRate. "Put back on trial" undoes it and sets gradHold so it won't repeat. Everything else only suggests. Numbers come from deliveries you log and crew replies (DA.scoreOf / DA.noShows).
// Writes drivers.{trialCap, trialCapAt, trialTalk, status}. trialCap is read by onbx.js capInfo (Assign / Auto-assign warn above it; 0 = no limit).
(function(){'use strict';
const D=()=>window.DA,X={sure:'',open:''};
const RULE={activeDays:10,activePk:500,missDays:14,stayDays:30,fail:1,badFail:3,badMinPk:100,badMinF:4,clean:3,quiet:4,steps:[50,75,100],reviewDays:8,minDays:3};
const E=v=>D().esc(String(v==null?'':v)),add=(d,n)=>D().addDays(d,n),T=()=>D().today(),nice=d=>D().nice(d);
const first=n=>{const f=String(n||'').trim().split(/\s+/)[0]||'They';return f===f.toUpperCase()||f===f.toLowerCase()?f[0].toUpperCase()+f.slice(1).toLowerCase():f};
const pl=(n,w)=>n+' '+w+(n===1?'':'s'),gap=(a,b)=>Math.round((D().parse(b)-D().parse(a))/864e5);
function facts(d){const t=T(),by={};D().S.deliveries.forEach(x=>{if(x.driver!==d.name||x.date>t)return;const o=by[x.date]||(by[x.date]={date:x.date,pk:0,f:0});o.pk+=+x.packages||0;o.f+=+x.failed||0});
 const W=Object.values(by).filter(x=>x.pk>0).sort((a,b)=>a.date.localeCompare(b.date)),pk=W.reduce((a,x)=>a+x.pk,0),f=W.reduce((a,x)=>a+x.f,0),ns=D().noShows(d,add(t,-RULE.stayDays)),last=W.length?W[W.length-1].date:'';
 const next=D().S.schedule.filter(x=>x.driverId===d.id&&x.reply==='yes'&&x.date>=t).map(x=>x.date).sort()[0]||'';
 let clean=0;for(const x of W.slice().reverse()){if(x.f>0||(d.trialCapAt&&x.date<=d.trialCapAt))break;clean++}
 let cap=null;if(d.trialCap===0)cap=0;else if(+d.trialCap>0)cap=+d.trialCap;else{try{const c=window.DA_ONB&&DA_ONB.capInfo(d.id);cap=c?c.cap:null}catch(e){}}
 return{d,W,n:W.length,pk,f,fr:pk?f/pk*100:0,avg:W.length?Math.round(pk/W.length):0,ns,last,next,clean,cap,since:W.length?gap(W[0].date,t)+1:0}}
// Paperwork still missing (null = not loaded yet)
function papers(d){try{if(window.DA_ONB&&DA_ONB.ready()){const p=DA_ONB.prog(d.id);if(p)return p.L.filter(s=>!s.done).map(s=>s.label)}}catch(e){}return null}
const missed=x=>x.ns.filter(dt=>dt>=add(T(),-RULE.missDays));
// What's still left before they're ready to be Active, in plain words. Empty = every goal met.
function left(x){const R=RULE,o=[];if(x.n<R.activeDays)o.push(pl(R.activeDays-x.n,'more day'));if(x.pk<R.activePk)o.push((R.activePk-x.pk).toLocaleString()+' more packages');if(x.fr>R.fail)o.push('failed packages down to '+R.fail+'%');if(missed(x).length)o.push(R.missDays+' days with no missed day');return o}
// The same progress for the driver's own page (portal JSON "trial"). No pay in here.
const inTrial=d=>d.status==='Trial'||(d.status==='Active'&&!d.gradAt);
function page(d){if(!d||!inTrial(d)||D().isBL(d))return null;const p=papers(d);if(!p){try{const q=D().S.portal.find(y=>y.id===d.portal);return JSON.parse(q.json).trial||null}catch(e){return null}}
 const x=facts(d);return{d:x.n,dn:RULE.activeDays,p:x.pk,pn:RULE.activePk,f:x.f,fm:RULE.fail,ms:missed(x).length,md:RULE.missDays,need:p,gr:D().gradOn(d.name,T())?0:+D().ratesOn(T()).gradRate||0}}
const nextCap=x=>{const now=x.cap==null?RULE.steps[0]:x.cap;if(now===0)return null;const up=RULE.steps.find(s=>s>now);return up||0};
function verdict(x){const R=RULE,pc=Math.round(x.fr*10)/10+'%',w=[];
 if(x.ns.length>=2)w.push(`Said yes but no packages logged ${x.ns.length} times (${x.ns.slice(-3).map(nice).join(', ')})`);
 if(x.pk>=R.badMinPk&&x.fr>R.badFail&&x.f>=R.badMinF)w.push(`${pc} failed (${x.f} of ${x.pk}). The goal is ${R.fail}% or less`);
 if(w.length)return{k:'stay',why:w};
 if(missed(x).length)w.push(`Said yes for ${nice(missed(x)[0])}, but no packages are logged`);
 if(x.f>=2&&x.fr>R.fail)w.push(`${pc} failed (${x.f} of ${x.pk}). The goal is ${R.fail}% or less`);
 if(x.last&&!x.next&&gap(x.last,T())>=R.quiet)w.push(`Last worked ${gap(x.last,T())} days ago, and no next day set`);
 else if(x.since>=R.reviewDays&&x.n<R.minDays)w.push(`Only ${pl(x.n,'day')} worked in ${x.since} days`);
 if(w.length)return{k:'help',why:w};
 const lf=left(x);if(!lf.length){const p=papers(x.d);if(p&&!p.length)return{k:'active',why:[`${pl(x.n,'day')} worked, ${x.pk.toLocaleString()} packages, ${pc} failed, no missed days`]};
  return p?{k:'help',papers:p,why:[`Met every goal. Still needs: ${p.join(', ')}`]}:{k:'new',why:['Met every goal. Checking paperwork…']}}
 const up=nextCap(x);if(x.clean>=R.clean&&up!==null)return{k:'more',up,why:[`${x.clean} days in a row with nothing failed`]};
 return{k:'new',why:[`Left to finish the trial: ${lf.join(', ')}`]}}
const LAB={stay:['Decide if they stay','bad'],help:['Needs a hand','warn'],active:['Trial goals met','ok'],more:['Ready for more packages','ok'],new:['Still early','']},ORD=['stay','help','active','more','new'];
// Trial drivers with a day worked. Someone who has never worked is on Home under "Ready but not started", unless they've missed 2+ days.
// First day at the after-trial rate: the day after the delivery day that met the goals. If paperwork held it up for more than 3 days, it starts today.
// Never inside a week that's already been paid.
function startDay(x){let n=0,pk=0,f=0,hit='';for(const w of x.W){n++;pk+=w.pk;f+=w.f;if(n>=RULE.activeDays&&pk>=RULE.activePk&&f/pk*100<=RULE.fail){hit=w.date;break}}
 let g=add(hit||T(),1);if(g<add(T(),-3))g=T();(D().S.paidDocs||[]).forEach(p=>{if(p.paid&&p.driver===x.d.name&&add(p.week,7)>g)g=add(p.week,7)});return g}
const busy=new Set();
async function finish(x){if(busy.has(x.d.id))return;busy.add(x.d.id);try{if(await D().saveDrv(x.d.id,{status:'Active',gradAt:startDay(x),gradOn:T(),gradHold:false}))D().toast(first(x.d.name)+' finished their trial! Pay is now '+D().money(+D().ratesOn(T()).gradRate)+' a package')}finally{setTimeout(()=>busy.delete(x.d.id),4000)}}
function auto(){const d=D();if(!d||!d.S||!d.S.loaded||!d.owner||!d.user)return;list().filter(x=>x.v.k==='active'&&!x.d.gradHold).forEach(finish)}
const grads=()=>D().S.drivers.filter(d=>d.status==='Active'&&d.gradAt&&d.gradOn&&gap(d.gradOn,T())<14).sort((a,b)=>b.gradOn.localeCompare(a.gradOn));
const gradTxt=d=>`Hi ${first(d.name)}, it's Konnor from D.A. Logistics. You finished your trial! Starting ${nice(d.gradAt)}, you earn ${D().money(+D().ratesOn(d.gradAt).gradRate)} a package. Thank you for the great work!`;
function list(){const S=D().S;return S.drivers.filter(d=>inTrial(d)&&!D().isBL(d)).map(facts).filter(x=>x.n||x.ns.length>=2).map(x=>({...x,v:verdict(x)})).sort((a,b)=>ORD.indexOf(a.v.k)-ORD.indexOf(b.v.k)||b.n-a.n||a.d.name.localeCompare(b.d.name))}
const talked=x=>{const t=x.d.trialTalk;return t&&t.k===x.v.k&&t.at&&gap(t.at,T())<3?t.at:''};
function text(x){const n=first(x.d.name),hi=`Hi ${n}, it's Konnor from D.A. Logistics.`,k=x.v.k;
 if(k==='stay')return x.ns.length>=2?`${hi} You said yes for ${x.ns.slice(-2).map(nice).join(' and ')}, but I don't have any packages logged for you. Do you still want to drive with us? Call or text me today.`:`${hi} I want to talk about the failed packages on your routes (${x.f} so far). When can you talk today?`;
 if(k==='help'&&x.v.papers)return`${hi} Great news, you've hit every goal for your trial! I just need this to finish: ${x.v.papers.join(', ')}. You can do it on your driver page${x.d.portal?': '+D().portalUrl(x.d.portal):'.'}`;
 if(k==='help')return missed(x).length?`${hi} I had you down for ${nice(missed(x)[0])}, but I don't see any packages logged. Is everything OK? Which day can you work next?`:x.f>=2&&x.fr>RULE.fail?`${hi} You've had ${x.f} failed packages so far. What's been giving you trouble? I want to help you get that down.`:`${hi} We haven't seen you in a few days. Which day can you work next?`;
 if(k==='active')return`${hi} Great work on your trial. You're officially an active driver! Thank you for showing up and doing it right.`;
 if(k==='more')return`${hi} Great work, ${x.clean} clean days in a row! I'm ready to give you more packages${x.v.up?`, up to ${x.v.up} a day`:''}. Sound good?`;
 return`${hi} Good start! How are your routes going? Anything I can help with?`}
const sms=x=>`sms:${String(x.d.phone||'').replace(/[^0-9+]/g,'')}?&body=${encodeURIComponent(text(x))}`;
const css=`.trlcard{margin:0 0 16px;border-color:rgba(212,175,55,.55)}.trlcard h3{margin:0;display:flex;align-items:center;gap:8px;flex-wrap:wrap}.trlR{padding:14px 0;border-top:1px solid var(--line)}.trlR:first-of-type{margin-top:10px}.trlT{display:flex;justify-content:space-between;gap:10px;align-items:flex-start}.trlT a{color:inherit;font-weight:700;font-size:16px}
.trlV{font:700 12.5px/1.2 Inter,sans-serif;padding:7px 10px;border-radius:99px;border:1px solid #3a3324;color:var(--soft);white-space:nowrap}.trlV.ok{border-color:#2e5b3d;background:#132318;color:#9fe0b2}.trlV.warn{border-color:rgba(240,198,116,.5);background:rgba(240,198,116,.08);color:#f0c674}.trlV.bad{border-color:rgba(255,138,128,.55);background:rgba(255,138,128,.08);color:#ff9a92}
.trlP{display:grid;grid-template-columns:1fr 1fr;gap:6px;margin:10px 0 0}.trlP span{height:7px;border-radius:9px;background:rgba(255,255,255,.08);overflow:hidden}.trlP i{display:block;height:100%;background:linear-gradient(90deg,#b8901f,#f3d77a)}.trlW{margin:8px 0 0;font-size:14.5px;line-height:1.45}.trlN{margin:6px 0 0;font-size:13px;color:var(--soft)}.trlB{display:flex;gap:8px;flex-wrap:wrap;margin-top:10px}.trlB .btn{margin:0;min-height:44px;display:inline-flex;align-items:center;justify-content:center;text-decoration:none}.trlB .g{flex:1 1 auto}.trlcard details{margin-top:12px;font-size:13.5px;color:var(--soft)}.trlcard summary{cursor:pointer;min-height:40px;display:flex;align-items:center;color:var(--gold)}.trlcard li{margin:4px 0}`;
function addCss(){if(document.getElementById('trkCss'))return;const s=document.createElement('style');s.id='trkCss';s.textContent=css;document.head.append(s)}
function row(x){const d=x.d,k=x.v.k,[lab,cl]=LAB[k],tk=talked(x),id=E(d.id),sure=X.sure===d.id,ref=d.referredBy&&!d.refBonusAt&&+D().S.refBonus>0&&D().S.drivers.find(y=>y.id===d.referredBy);
 const txt=(g,l)=>d.phone?`<a class="btn sm${g?' g':' ghost'}" data-trktx="${id}" href="${E(sms(x))}">${l||'Text '+E(first(d.name))}</a>`:'<span class="note">No phone number</span>';
 const act=k==='active'?(d.gradHold?`<button type="button" class="btn sm g" data-trkact="${id}">${sure?'Tap again to finish the trial':'Finish trial'}</button>${txt(0)}`:'<span class="note">Finishing their trial…</span>')
  :k==='more'?`<button type="button" class="btn sm g" data-trkcap="${id}|${x.v.up}">${x.v.up?(x.cap==null?'Set limit to ':'Raise to ')+x.v.up+' a day':'Remove the limit'}</button>${txt(0)}`
  :k==='stay'?`${txt(!tk)}<a class="btn ghost sm" href="#driver/${encodeURIComponent(d.id)}" data-trkgo>Open profile</a>`:txt(k==='help'&&!tk);
 return`<div class="trlR" data-trk="${id}"><div class="trlT"><a href="#driver/${encodeURIComponent(d.id)}">${E(d.name)}</a><span class="trlV ${cl}">${lab}</span></div>
 ${x.v.why.map(w=>`<p class="trlW">${E(w)}</p>`).join('')}<div class="trlP" role="img" aria-label="${x.n} of ${RULE.activeDays} days, ${x.pk} of ${RULE.activePk} packages"><span><i style="width:${Math.min(100,x.n/RULE.activeDays*100)}%"></i></span><span><i style="width:${Math.min(100,x.pk/RULE.activePk*100)}%"></i></span></div><p class="trlN">${E([x.n+' of '+RULE.activeDays+' days',x.pk.toLocaleString()+' of '+RULE.activePk+' packages',x.n?x.avg+' a day':'',x.pk?x.f+' failed':'',x.cap?'limit '+x.cap+' a day':x.cap===0?'no limit':'starter limit ended',x.next?'next: '+nice(x.next):''].filter(Boolean).join(' · '))}${tk?' · <b style="color:#9fe0b2">you reached out '+(tk===T()?'today':E(nice(tk)))+' ✓</b>':''}</p>
 ${sure&&!(d.license&&d.insurance&&d.contract)?`<p class="trlN" style="color:#ff9a92">Paperwork missing: ${E([!d.license&&'license',!d.insurance&&'insurance',!d.contract&&'contract'].filter(Boolean).join(', '))}.</p>`:''}${sure&&ref?`<p class="trlN" style="color:#f0c674">This also adds the ${E(D().money(+D().S.refBonus))} referral bonus for ${E(ref.name)}.</p>`:''}<div class="trlB">${act}</div></div>`}
function paint(){const d=D();if(!d||!d.S||!d.S.loaded||!d.owner)return;const sec=document.querySelector('section[data-view="drivers"]');if(!sec)return;addCss();const L=list(),G=grads(),wait=d.S.drivers.filter(x=>x.status==='Trial'&&!x.noStart).length-L.filter(x=>x.d.status==='Trial').length;let el=document.getElementById('trialTrack');
 if(!L.length&&!G.length&&wait<=0){if(el)el.remove();return}if(!el){el=document.createElement('div');el.id='trialTrack';el.className='card trlcard';const h=sec.querySelector(':scope>h2');h?h.after(el):sec.prepend(el)}
 const need=L.filter(x=>x.v.k!=='new'&&!talked(x)).length;
 const h=`<h3>Trial drivers${need?` <span class="pill gold">${need} to act on</span>`:''}</h3>${L.map(row).join('')||'<p class="trlW">Nobody on trial has worked a day yet.</p>'}
 ${G.length?`<div class="trlR"><b>Finished their trial</b>${G.map(d=>`<div class="trlT" style="margin-top:10px;align-items:center"><div style="min-width:0"><a href="#driver/${encodeURIComponent(d.id)}">${E(d.name)}</a><p class="trlN" style="margin:2px 0 0">${E(D().money(+D().ratesOn(d.gradAt).gradRate))} a package from ${E(nice(d.gradAt))}</p></div></div><div class="trlB">${d.phone?`<a class="btn sm g" href="${E('sms:'+String(d.phone).replace(/[^0-9+]/g,'')+'?&body='+encodeURIComponent(gradTxt(d)))}">Text the good news</a>`:''}<button type="button" class="btn ghost sm" data-trkback="${E(d.id)}">${X.sure===d.id?'Tap again':'Put back on trial'}</button></div>`).join('')}</div>`:''}
 ${wait>0?`<p class="trlN" style="margin-top:12px">${pl(wait,'more trial driver')} ${wait===1?'hasn\'t':'haven\'t'} started. <a href="#home">Set first days on Home</a></p>`:''}
 <details${X.open?' open':''} data-trkhow><summary>How this works</summary><ul style="margin:0;padding-left:18px"><li><b>Ready for more:</b> ${RULE.clean} days in a row with nothing failed. Limits go ${RULE.steps.join(', then ')}, then none.</li><li><b>Finishing the trial happens by itself:</b> ${RULE.activeDays} days worked, ${RULE.activePk} packages, ${RULE.fail}% failed or less, no missed day in the last ${RULE.missDays} days, and all paperwork done. They become Active and earn ${E(D().money(+D().ratesOn(T()).gradRate))} a package from the next day.</li><li><b>Needs a hand:</b> 1 missed day, over ${RULE.fail}% failed, or gone quiet for ${RULE.quiet} days.</li><li><b>Decide if they stay:</b> 2 missed days in ${RULE.stayDays} days, or over ${RULE.badFail}% failed.</li><li>A missed day means they said yes and no packages were logged. If you just forgot to log it, log it and this fixes itself. You can also excuse a day on their profile.</li><li>Drivers see their own progress on their page.</li></ul></details>`;
 if(el._h!==h){el._h=h;el.innerHTML=h}}
document.addEventListener('toggle',e=>{if(e.target.dataset&&'trkhow' in e.target.dataset&&e.target.isConnected)X.open=e.target.open?'1':''},true);
document.addEventListener('click',async e=>{const b=e.target.closest&&e.target.closest('[data-trktx],[data-trkcap],[data-trkact],[data-trkback]');if(!b)return;const s=b.dataset,da=D();
 if(s.trktx){const x=list().find(y=>y.d.id===s.trktx);if(x)setTimeout(()=>da.saveDrv(x.d.id,{trialTalk:{k:x.v.k,at:T()}}).then(paint),300);return}
 if(s.trkcap){const i=s.trkcap.lastIndexOf('|'),id=s.trkcap.slice(0,i),n=+s.trkcap.slice(i+1),d=da.S.drivers.find(x=>x.id===id);if(!d)return;const was={trialCap:d.trialCap==null?null:d.trialCap,trialCapAt:d.trialCapAt||''};b.disabled=true;
  if(await da.saveDrv(id,{trialCap:n,trialCapAt:T()}))da.toast(`Saved. ${first(d.name)} ${n?'can take up to '+n+' a day':'has no limit now'}`,async()=>{await da.saveDrv(id,was);paint()});return paint()}
 if(s.trkact){const id=s.trkact,d=da.S.drivers.find(x=>x.id===id);if(!d)return;if(X.sure!==id){X.sure=id;paint();setTimeout(()=>{if(X.sure===id){X.sure='';paint()}},5000);return}X.sure='';b.disabled=true;
  const x=list().find(y=>y.d.id===id);if(x)await finish(x);paint()}
 if(s.trkback){const id=s.trkback,d=da.S.drivers.find(x=>x.id===id);if(!d)return;if(X.sure!==id){X.sure=id;paint();setTimeout(()=>{if(X.sure===id){X.sure='';paint()}},5000);return}X.sure='';
  if(await da.saveDrv(id,{status:'Trial',gradAt:'',gradOn:'',gradHold:true}))da.toast(first(d.name)+' is back on trial at the starting rate');paint()}});
(window.DA_RENDER=window.DA_RENDER||[]).push(v=>{try{auto();if(v==='drivers')paint()}catch(e){console.error('trials',e)}});
(window.DA_ALERTS=window.DA_ALERTS||[]).push(()=>{try{const d=D();if(!d||!d.S||!d.S.loaded||!d.owner)return[];const L=list().filter(x=>x.v.k!=='new'&&!talked(x));
 const G=grads().filter(d=>gap(d.gradOn,T())<3).map(d=>({cat:'Drivers',html:`🎉 <strong>${E(first(d.name))} finished their trial.</strong> ${E(D().money(+D().ratesOn(d.gradAt).gradRate))} a package from ${E(nice(d.gradAt))}. <a href="#drivers">Tell them</a>`}));
 return G.concat(L.filter(x=>x.v.k!=='active'||x.d.gradHold).map(x=>({cat:'Drivers',hot:x.v.k==='stay',html:`<strong>${E(first(x.d.name))}: ${LAB[x.v.k][0].toLowerCase()}.</strong> ${E(x.v.why[0])}. <a href="#drivers">Trial drivers</a>`})))}catch(e){console.error('trials',e);return[]}});
window.DA_TRIALS={page,list,verdict,facts,RULE};
})();

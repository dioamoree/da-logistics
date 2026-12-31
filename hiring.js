// Hands-off hiring (main app add-on).
// 1. Every applicant page made by apply.html (portal/<key> with applicant:true, driverId 'a_<appId>') becomes an
//    Applicant driver record drivers/a_<appId>, once, so the driverId on everything they upload stays the same.
// 2. "Ready to approve" card at the top of Applications: license, plate, insurance, contract, training, W-9 per applicant.
// 3. Alerts: "Maria finished everything — approve?" and "stalled 3+ days".
// 4. Approve & hire: one tap → status Trial. Their page then shows "You're hired! Pick your first day".
// Uses window.DA (watch, save, S, toast, paint, esc, today) like hr.js and ceo.js.
(function(){
'use strict';
const D=()=>window.DA;
const ITEMS=[['license','License'],['plate','Plate'],['insurance','Insurance'],['contract','Contract'],['training','Training'],['w9','W-9']];
const W9={};let watching=false,openId='',sure='';const making=new Set(),skipped={};
const esc=v=>D().esc(v);
const ms=x=>!x?0:typeof x==='number'?x:x.toMillis?x.toMillis():x.seconds?x.seconds*1000:(+new Date(x)||0);
const first=n=>String(n||'').trim().split(/\s+/)[0]||'They';
const dig=v=>String(v||'').replace(/\D/g,'').slice(-10);
const pj=p=>{try{return JSON.parse(p.json||'{}')}catch(e){return{}}};
const css=`
.hiR{margin-bottom:12px;border-color:rgba(212,175,55,.55);background:radial-gradient(120% 120% at 0 0,rgba(212,175,55,.12),rgba(212,175,55,0) 55%),var(--card,#151515)}
.hiR h3{margin:0;display:flex;align-items:center;gap:8px}.hiR h3 b{font:700 12px/1 Inter,sans-serif;padding:5px 8px;border-radius:99px;background:linear-gradient(160deg,#f3d77a,#c9a227);color:#0b0b0b}
.hiR .sub{color:var(--soft);font-size:13.5px;margin:4px 0 10px}
.hiA{border:1px solid var(--line);border-radius:14px;padding:12px;margin:8px 0 0;background:#12110e;transition:border-color .2s}
.hiA.ready{border-color:var(--gold)}
.hiTop{display:flex;align-items:center;gap:10px}
.hiRing{flex:0 0 auto;width:42px;height:42px;border-radius:50%;display:grid;place-items:center;font:800 13px/1 'Space Grotesk',sans-serif;background:conic-gradient(#d4af37 calc(var(--p)*1%),#2a261c 0);position:relative}
.hiRing:before{content:"";position:absolute;inset:5px;border-radius:50%;background:#12110e}.hiRing span{position:relative}
.hiTop strong{display:block;font-size:15px}.hiTop small{display:block;color:var(--soft);font-size:12.5px}
.hiChips{display:flex;flex-wrap:wrap;gap:5px;margin:10px 0 0}
.hiChips span{font:600 12px/1 Inter,sans-serif;padding:6px 8px;border-radius:99px;border:1px solid #3a3324;color:var(--soft)}
.hiChips span.y{border-color:#2e5b3d;background:#132318;color:#9fe0b2}
.hiBtns{display:flex;flex-wrap:wrap;gap:6px;margin:10px 0 0}
.hiBtns .btn{margin:0;text-decoration:none}
.hiStall{color:#f0c674;font-size:12.5px;margin:6px 0 0}.hiTx{color:#9fe0b2;font-weight:600}
.hiNext{display:flex;align-items:center;justify-content:center;gap:10px;width:100%;box-sizing:border-box;margin:12px 0 4px;min-height:50px;font-size:16px;text-decoration:none}.hiNext small{font-weight:600;opacity:.75}
.hiSub{margin:18px 0 0;font-size:14px;color:var(--soft)}.hiTw{margin:12px 0 0}
`;
function addCss(){if(document.getElementById('hiCss'))return;const s=document.createElement('style');s.id='hiCss';s.textContent=css;document.head.appendChild(s)}
function startWatch(){if(watching)return;const d=D();if(!d||!d.watch)return;watching=true;
 try{d.watch('hiring',()=>setTimeout(()=>{refresh();try{window.syncRecstats&&syncRecstats()}catch(e){}},120))}catch(e){} // Hailey texted someone: show it here right away
 try{d.watch('w9status',L=>{Object.keys(W9).forEach(k=>delete W9[k]);(L||[]).forEach(x=>{if(x&&x.id)W9[x.id]=x});refresh()})}catch(e){console.error('hiring watch',e)}}
function refresh(){try{const d=D();if(d.view==='apps')paintCard();d.alertsRefresh&&d.alertsRefresh()}catch(e){}}

// The driver page needs applicant/hired flags in its json. index.html's portalJson(d) adds them (one line, see the
// handoff note): {applicant:status==='Applicant', appId, hired:Trial/Active with no delivery days yet}.
// 1. Applicant page → driver record (team only; recruiters never see portal docs).
function autoCreate(){const d=D(),S=d.S;if(!S||!S.loaded||!Array.isArray(S.portal))return;
 S.portal.filter(p=>p&&p.applicant===true&&typeof p.driverId==='string'&&/^a_[A-Za-z0-9]{1,40}$/.test(p.driverId)&&p.appId&&p.driverId==='a_'+p.appId).forEach(async p=>{
  const id=p.driverId;if(making.has(id)||S.drivers.some(x=>x.id===id))return;
  const j=pj(p),app=(S.applications||[]).find(a=>a.id===p.appId),a=app&&typeof window.parseApp==='function'?window.parseApp(app.text||''):null;
  const name=String((a&&a.name)||j.name||(app&&app.name)||'').trim().slice(0,80),phone=(a&&a.phone)||j.phone||'',email=(a&&a.email)||j.email||'';
  if(!name)return;
  // Already on the driver list under another record (same phone): don't make a second one. Shown on the card instead.
  const twin=dig(phone).length>=7&&S.drivers.find(x=>dig(x.phone)===dig(phone));if(twin){skipped[id]={p,twin,name};return}
  making.add(id);
  const ap=(a&&a.app)||{};if(app&&app.at)ap.received=new Date(ms(app.at)).toLocaleDateString('en-CA',{timeZone:'America/Phoenix'});
  const ref=app&&app.ref,src=ref?(S.roles||[]).find(x=>x.code===ref&&x.role==='recruiter'):null;
  const rec={id,name,phone,email,licenseExp:(a&&a.licenseExp)||'',start:'',status:'Applicant',contract:false,license:false,insurance:false,screen:'',app:ap,portal:p.id,appId:p.appId,
   ...(ref&&S.drivers.some(x=>x.id===ref)?{referredBy:ref}:{}),...(src&&src.id?{recruitedBy:src.id,recruitedAt:d.today()}:{})};
  try{await d.save('drivers/'+id,rec)}catch(e){}making.delete(id)})}

// Progress, read from what the applicant sent through their page.
function prog(dr){const S=D().S,info=(S.drvinfo||[]).find(i=>i.driverId===dr.id||i.id===dr.portal)||{},ups=k=>(S.uploads||[]).some(u=>u.driverId===dr.id&&u.kind===k&&u.status!=='rejected');
 const OB=window.DA_ONBOARD||{lessons:[]};let tr=false;
 try{tr=typeof window.trained==='function'?window.trained(dr):false}catch(e){}
 if(!tr){const t=(S.training||[]).find(x=>x.driverId===dr.id)||null;tr=!!t&&OB.lessons.every(l=>{const a=t.attempts&&t.attempts[l.id];return a&&l.quiz.every((q,i)=>a.picks&&a.picks[i]===q.a)})&&(!OB.handbook||(t.hbVer===OB.handbook.version&&!!t.hbName))}
 const w=W9[dr.portal]||{};
 const st={license:!!(info.legalName&&info.address||dr.legalName)&&(ups('license')||!!info.licPhoto||!!dr.license),
  plate:!!(info.plateNo||dr.plate)&&(ups('plate')||!!info.platePhoto||!!dr.platePhoto),
  insurance:ups('insurance')||!!dr.insurance,
  contract:!!dr.contract||(S.contracts||[]).some(c=>c.driverId===dr.id&&c.status==='signed'),
  training:tr,w9:!!w.submitted};
 const times=[ms((S.portal||[]).find(p=>p.id===dr.portal)&&pj((S.portal||[]).find(p=>p.id===dr.portal)).createdAt),ms(info.at),ms(w.at),
  ...(S.uploads||[]).filter(u=>u.driverId===dr.id).map(u=>ms(u.at)),...(S.training||[]).filter(t=>t.driverId===dr.id).map(t=>ms(t.at)),
  ...(S.contracts||[]).filter(c=>c.driverId===dr.id).map(c=>Math.max(ms(c.sentAt),ms(c.signedAt)))].filter(Boolean);
 const last=times.length?Math.max(...times):0,n=ITEMS.filter(i=>st[i[0]]).length;
 return{st,n,all:n===ITEMS.length,last,stalled:n<ITEMS.length&&!!last&&Date.now()-last>3*864e5}}
const applicants=()=>{const S=D().S;return (S.drivers||[]).filter(x=>x.status==='Applicant'&&x.appId&&x.portal)};

// What we know about contact: hiring/{appId} (hirex.js). Phoenix day, same as the rest of the app.
const hx=dr=>{const X=window.DA_HIREX&&DA_HIREX._X;return(X&&X.hiring&&X.hiring[dr.appId])||null};
const phx=t=>new Date(t-7*36e5).toISOString().slice(0,10);
// Their recruiter texted them today (recruiter.html adds a "Texted 12/31/26 1:40 PM" line to the lead's notes).
function leadToday(appId){const l=appId&&(D().S.leads||[]).find(x=>x.id===appId);if(!l)return'';const m=[...String(l.notes||'').matchAll(/Texted (\d{1,2})\/(\d{1,2})\/(\d\d) /g)].pop();
 return m&&'20'+m[3]+'-'+m[1].padStart(2,'0')+'-'+m[2].padStart(2,'0')===D().today()?first(l.recruiterName||'Recruiter'):''}
const txtToday=h=>!!(h&&h.contactedAt&&phx(ms(h.contactedAt))===D().today());
function quizOf(dr){const OB=window.DA_ONBOARD||{lessons:[]},t=(D().S.training||[]).find(x=>x.driverId===dr.id)||{},at=t.attempts||{};const ok=l=>at[l.id]&&l.quiz.every((q,i)=>(at[l.id].picks||[])[i]===q.a);
 return{N:OB.lessons.length,pass:OB.lessons.filter(ok).length,miss:OB.lessons.filter(l=>at[l.id]&&!ok(l))}}
const NEED={license:"your driver's license",plate:'your plate number and a photo of it',insurance:'your insurance card (a screenshot is fine)',contract:'your signed agreement',training:'the short training lessons',w9:'your W-9'};
const pageOf=dr=>new URL('driver.html?k='+encodeURIComponent(dr.portal),location.href.split('#')[0].split('?')[0]).href;
function msgFor(dr,p){const f=first(dr.name),L=ITEMS.filter(i=>!p.st[i[0]]).map(i=>NEED[i[0]]),list=L.length>1?L.slice(0,-1).join(', ')+' and '+L[L.length-1]:L[0];
 if(p.all)return`Hi ${f}, you're all set! We'll text you shortly.`;
 if(!p.n)return`Hi ${f}, it's Konnor from D.A. Logistics. Thanks for applying! Your next step is your sign-up page. You can stop and come back anytime: ${pageOf(dr)}`;
 return`Hi ${f}, it's Konnor from D.A. Logistics. You're ${p.n} of 6 steps done! Still needed: ${list}. Pick up where you left off: ${pageOf(dr)}`}
// The same list for Hailey's Hiring page (hrapps.js). HR can't read uploads, training or driver pages, so the steps are published here.
let hrT=0,hrLast='',hrAt=0;
function pubHR(){if(hrT)return;hrT=setTimeout(async()=>{hrT=0;const d=D();if(!d||!d.S||!d.S.loaded||!d.owner||!d.user)return;
 const js=JSON.stringify({v:1,list:applicants().map(dr=>{const p=prog(dr);return{id:dr.appId,name:dr.name,phone:dr.phone||'',p:dr.portal,n:p.n,st:p.st,last:p.last,rt:leadToday(dr.appId),need:ITEMS.filter(i=>!p.st[i[0]]).map(i=>NEED[i[0]])}})});
 if(js===hrLast)return;if(Date.now()-hrAt<60000){hrT=setTimeout(pubHR,60000-(Date.now()-hrAt));return}
 hrAt=Date.now();try{await d.setDoc('hrstats/applicants',{json:js,at:Date.now()});hrLast=js}catch(e){console.warn('hiring hrstats',e)}},4000)}
const smsFor=(dr,p)=>'sms:'+dig(dr.phone)+'?&body='+encodeURIComponent(msgFor(dr,p));
const hireBtn=(dr,p,tap)=>`<button type="button" class="btn sm${p.all?'':' ghost'}" data-hihire="${esc(dr.id)}">${tap?(p.all?'Tap again to hire':'Not finished · tap again to hire anyway'):p.all?'Approve & hire':'Hire anyway'}</button>`;
// Opening the text logs it (so nobody gets texted twice), with Undo if it wasn't sent.
document.addEventListener('click',e=>{const m=e.target.closest('[data-himore]');if(m){openId=openId===m.dataset.himore?'':m.dataset.himore;paintCard();return}
 const a=e.target.closest('[data-hitext]');if(!a)return;const dr=(D().S.drivers||[]).find(x=>x.id===a.dataset.hitext),H=window.DA_HIREX;if(!dr||!dr.appId||!H||!H.mergeH)return;
 const o=hx(dr)||{},now=Date.now(),who={hid:dr.appId,name:dr.name},log=(Array.isArray(o.contacts)?o.contacts:[]).slice(-19).concat([{at:now,via:'text',by:'Konnor'}]);
 setTimeout(async()=>{const v={contactedAt:now,contactVia:'text',contacts:log};if(!o.stage||o.stage==='applied')v.stage='called';
  if(await H.mergeH(who,v)){paintCard();D().toast('Marked '+first(dr.name)+' as texted',async()=>{await H.mergeH(who,{contactedAt:o.contactedAt||null,contactVia:o.contactVia||'',contacts:o.contacts||[],stage:o.stage||'applied'});paintCard()})}},300)});

// 2. Applicants card on the Applications page.
function paintCard(){const sec=document.querySelector('section[data-view="apps"]');if(!sec)return;const L=applicants(),sk=Object.values(skipped);
 let el=document.getElementById('hiReady');
 if(!L.length&&!sk.length){if(el)el.remove();return}
 if(!el){el=document.createElement('div');el.id='hiReady';el.className='card hiR'}
 const anchor=document.getElementById('hrBoard')||document.getElementById('appBox');if(anchor&&anchor.parentNode===sec){if(el.nextSibling!==anchor)sec.insertBefore(el,anchor)}else if(el.parentNode!==sec)sec.appendChild(el);
// One card per applicant with one clear next move: text them what's missing (with their link), or hire when everything is green.
 const rows=L.map(dr=>({dr,p:prog(dr),h:hx(dr)})).sort((a,b)=>(b.p.all-a.p.all)||(b.p.n-a.p.n)||(b.p.last-a.p.last)),ready=rows.filter(r=>r.p.all).length,none=rows.filter(r=>!r.p.n).length,mid=rows.length-ready-none;
 const queue=rows.filter(r=>!r.p.all&&r.dr.phone&&!txtToday(r.h)&&!leadToday(r.dr.appId)),nx=queue[0];
 const need=ITEMS.map(([k,l])=>[l,rows.filter(r=>!r.p.st[k]).length]).filter(x=>x[1]).sort((a,b)=>b[1]-a[1]).slice(0,2);
 const card=({dr,p,h})=>{const tap=sure===dr.id,ago=p.last?Math.floor((Date.now()-p.last)/864e5):null,q=quizOf(dr),tx=txtToday(h),rt=tx?'':leadToday(dr.appId),lt=h&&h.contactedAt?Math.floor((Date.now()-h.contactedAt)/864e5):null,open=openId===dr.id||tap,F=esc(first(dr.name));
  return`<div class="hiA${p.all?' ready':''}" data-hiid="${esc(dr.id)}"><div class="hiTop"><div class="hiRing" style="--p:${Math.round(p.n/6*100)}"><span>${p.n}/6</span></div><div><strong>${esc(dr.name)}</strong><small>${p.all?'Finished everything':p.n+' of 6 done'}${ago!=null&&p.n?' · last active '+(ago<=0?'today':ago===1?'yesterday':ago+' days ago'):''}${tx?' · <b class="hiTx">texted today ✓</b>':rt?' · <b class="hiTx">'+esc(rt)+' texted today ✓</b>':lt!=null?' · texted '+(lt<=1?'yesterday':lt+' days ago'):''}</small></div></div>
  <div class="hiChips">${ITEMS.map(([k,l])=>`<span class="${p.st[k]?'y':''}">${p.st[k]?'✓ ':''}${l}${k==='training'&&!p.st[k]&&q.pass?' '+q.pass+'/'+q.N:''}</span>`).join('')}</div>
  ${q.miss.map(m=>`<p class="hiStall">Missed the “${esc(m.title)}” quiz, so it's locked. <button type="button" class="btn sm ghost" data-retry="${esc(dr.portal)}|${esc(m.id)}">Allow retry</button></p>`).join('')}
  ${p.stalled?`<p class="hiStall">Stalled ${ago} days${tx?'':'. A quick text usually gets them moving'}.</p>`:''}
  <div class="hiBtns">${p.all?hireBtn(dr,p,tap):dr.phone?`<a class="btn sm${tx||rt?' ghost':''}" data-hitext="${esc(dr.id)}" href="${esc(smsFor(dr,p))}">${tx||rt?'Text again':'Text '+F+' what\'s left'}</a>`:'<span class="note">No phone number</span>'}
  <button type="button" class="btn ghost sm" data-himore="${esc(dr.id)}" aria-expanded="${open}">More</button></div>
  ${open?`<div class="hiBtns">${p.all?(dr.phone?`<a class="btn ghost sm" data-hitext="${esc(dr.id)}" href="${esc(smsFor(dr,p))}">Text</a>`:''):hireBtn(dr,p,tap)}<a class="btn ghost sm" href="driver.html?k=${encodeURIComponent(dr.portal)}&from=app&d=${encodeURIComponent(dr.id)}" target="_blank" rel="noopener">See their page</a><a class="btn ghost sm" href="#driver/${encodeURIComponent(dr.id)}">Profile</a>${dr.phone?`<a class="btn ghost sm" href="tel:${dig(dr.phone)}">Call</a>`:''}</div>`:''}</div>`};
 const html=`<h3>Applicants ${ready?`<b>${ready} ready</b>`:''}</h3><p class="sub">${ready} ready to approve · ${mid} in progress · ${none} not started${need.length&&rows.length>1?`<br>Most still need: ${need.map(x=>esc(x[0].toLowerCase())+' ('+x[1]+')').join(', ')}`:''}</p>
 ${queue.length>1?`<a class="btn hiNext" data-hitext="${esc(nx.dr.id)}" href="${esc(smsFor(nx.dr,nx.p))}">Text next: ${esc(first(nx.dr.name))} <small>${queue.length} left today</small></a>`:''}
 ${rows.filter(r=>r.p.n).map(card).join('')}${none?`<h4 class="hiSub">Not started (${none})</h4>`:''}${rows.filter(r=>!r.p.n).map(card).join('')}
 ${sk.length?`<p class="note hiTw">${sk.map(s=>`${esc(s.name)} applied again (same phone as <a href="#driver/${encodeURIComponent(s.twin.id)}">${esc(s.twin.name)}</a>), so no new record was made.`).join('<br>')}</p>`:''}`;
 if(el._h!==html){el.innerHTML=html;el._h=html}}

async function hire(id){const d=D(),dr=(d.S.drivers||[]).find(x=>x.id===id);if(!dr)return;
 if(await d.saveDrv(id,{status:'Trial',hiredAt:Date.now()})){sure='';d.toast(first(dr.name)+' is hired! Their page now asks them to pick a first day and pickup time.');try{window.syncPortals&&window.syncPortals(true)}catch(e){}}
 paintCard()}
document.addEventListener('click',e=>{const b=e.target.closest('[data-hihire]');if(!b)return;e.preventDefault();const id=b.dataset.hihire;
 if(sure!==id){sure=id;paintCard();setTimeout(()=>{if(sure===id){sure='';paintCard()}},4000);return}
 b.disabled=true;hire(id)});

// 3. Alerts
function alertsFn(){try{const d=D(),S=d.S,out=[];if(!S||!S.loaded)return out;
 applicants().forEach(dr=>{const p=prog(dr);
  if(p.all)out.push({cat:'Drivers',hot:true,html:`<strong>${esc(first(dr.name))} finished everything</strong> (license, plate, insurance, contract, training, W-9). Approve? <a href="#apps">Review and hire</a>`});
  else if(p.stalled)out.push({cat:'Drivers',html:`<strong>${esc(dr.name)}</strong> stalled 3+ days at ${p.n} of 6 steps. <a href="#apps">Nudge them</a>`})});
 return out}catch(e){console.error('hiring',e);return[]}}

function render(view){try{const d=D();if(!d||!d.S||!d.S.loaded)return;addCss();startWatch();autoCreate();pubHR();if(view==='apps')paintCard()}catch(e){console.error('hiring render',e)}}
(window.DA_RENDER=window.DA_RENDER||[]).push(render);(window.DA_ALERTS=window.DA_ALERTS||[]).push(alertsFn);
window.DA_HIRING={leadToday,prog,autoCreate,paintCard};
})();

// CEO side of the HR desk (Hailey works in hrdash.html). Team only: Konnor and Bryan see and do the same things here.
// HR page (#hr, DA.section 'hr' + its More tile): tasks for HR, crew proposals to approve, announcement drafts to approve.
// Injected after render: interview scorecards on applicant cards (Applications page + Ready to approve),
// HR follow-ups under incident reports (Drivers page), check-ins + exit note on the driver profile.
// Data (see hr_batch_spec): hrtasks/{id} · scorecards/{appId} · crewprop/{date} · anndrafts/{id} · incfollow/{incidentId} · checkins/{id} · exitnotes/{driverId}
(function(){
'use strict';
const D=()=>window.DA;
const COLS=['hrtasks','scorecards','crewprop','anndrafts','incfollow','checkins','exitnotes','announcements'];
const X={};COLS.forEach(c=>X[c]={});
let watching=false,booted=false,editTask='',editDraft='',taskSure='',busy=new Set(),mo=null,moT=0;
const esc=v=>D().esc(v);
const tms=v=>!v?0:typeof v==='number'?v:v.toMillis?v.toMillis():v.seconds?v.seconds*1000:(+new Date(v)||0);
const first=n=>String(n||'').trim().split(/\s+/)[0]||'';
const me=()=>{try{return(D().user&&D().user.email)||''}catch(e){return''}};
const nid=p=>p+Date.now().toString(36)+Math.random().toString(36).slice(2,6);
const REC={hire:['Hire','y'],maybe:['Maybe','m'],no:['No','n']};
const REASON={quit:'Quit','no-show':'No-show',fired:'Let go',blacklisted:'Blacklisted',moved:'Moved away',other:'Other'};
const REH={yes:['Would rehire','y'],no:["Don't rehire",'n'],maybe:['Maybe rehire','m']};
const KIND={call:'📞 Call',text:'💬 Text','in person':'🤝 In person'};
// Who wrote it: HR person's name from roles, else Konnor/Bryan, else the email's first part.
function who(em){em=String(em||'').toLowerCase();if(!em)return'';if(em.startsWith('konnor'))return'Konnor';if(em.startsWith('bryan'))return'Bryan';
 const r=(D().S.roles||[]).find(x=>x.id===em||x.email===em);return r&&r.name?first(r.name):em.split('@')[0]}
function hrName(){const r=(D().S.roles||[]).find(x=>x.role==='hr'&&x.active!==false&&x.name);return r?first(r.name):'Hailey'}
const drv=id=>(D().S.drivers||[]).find(x=>x.id===id);
const dayWord=dt=>{const d=D(),t=d.today();return dt===t?'today':dt===d.addDays(t,1)?'tomorrow':d.nice(dt)};
const when=v=>{const m=tms(v);if(!m)return'';return new Date(m).toLocaleDateString('en-US',{month:'short',day:'numeric',timeZone:'America/Phoenix'})};

const css=`
.hl h3{margin:0;display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.hl .hlsub{color:var(--soft);font-size:13.5px;margin:4px 0 10px}
.hl .hlbadge{font:700 12px/1 Inter,sans-serif;padding:5px 8px;border-radius:99px;background:linear-gradient(160deg,#f3d77a,#c9a227);color:#0b0b0b}
.hl .hlrow{display:flex;gap:10px;align-items:flex-start;justify-content:space-between;padding:11px 0;border-top:1px solid var(--line)}.hl .hlrow:first-of-type{border-top:0}
.hl .hlrow>div{flex:1;min-width:0}.hl .hlrow p{margin:3px 0 0;white-space:pre-wrap;overflow-wrap:anywhere}
.hl .hlbtns{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px}.hl .hlbtns .btn{margin:0;text-decoration:none}
.hlchip{display:inline-flex;align-items:center;gap:4px;font:700 11.5px/1 Inter,sans-serif;padding:5px 8px;border-radius:99px;border:1px solid var(--line);color:var(--soft);white-space:nowrap;vertical-align:middle}
.hlchip.y{color:#8fe3a8;border-color:rgba(143,227,168,.5);background:rgba(143,227,168,.07)}
.hlchip.m{color:#f3d77a;border-color:rgba(243,215,122,.5);background:rgba(243,215,122,.06)}
.hlchip.n,.hlchip.hot{color:#ff8a80;border-color:rgba(255,138,128,.55);background:rgba(255,138,128,.07)}
.hlchip.g{color:var(--gold);border-color:rgba(212,175,55,.5)}
.hl .hlform{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:10px}.hl .hlform .full{grid-column:1/-1}.hl .hlform label{margin:0;font-size:12.5px}
.hl textarea,.hl input,.hl select{width:100%;box-sizing:border-box}.hl textarea{min-height:64px}
.hl .hldone{opacity:.78}.hl .hldone b.t{text-decoration:line-through;text-decoration-color:rgba(255,255,255,.35)}
.hl .hlhr{margin:6px 0 0;padding:8px 10px;border-radius:10px;border:1px solid rgba(212,175,55,.3);background:rgba(212,175,55,.05);font-size:13.5px}
.hl.hlprop{border-color:rgba(212,175,55,.55);background:radial-gradient(120% 120% at 0 0,rgba(212,175,55,.12),rgba(212,175,55,0) 55%),var(--card,#151515)}
.hl .hlcrew{display:flex;justify-content:space-between;gap:8px;align-items:center;padding:8px 0;border-top:1px solid var(--line);font-size:14.5px}.hl .hlcrew:first-child{border-top:0}
.hl .hlcrew small{display:block;color:var(--soft);font-size:12.5px}
.hl details summary{cursor:pointer;color:var(--gold);font-weight:700;padding:8px 0}
.hlsc{margin:8px 0 0;padding:9px 10px;border-radius:12px;border:1px solid rgba(212,175,55,.35);background:rgba(212,175,55,.05);font-size:13.5px}
.hlsc summary{cursor:pointer;display:flex;align-items:center;gap:8px;flex-wrap:wrap;list-style:none}.hlsc summary::-webkit-details-marker{display:none}
.hlsc summary b{color:var(--gold);font:800 15px/1 'Space Grotesk',sans-serif}
.hlsc .hlbars{display:grid;grid-template-columns:auto 1fr auto;gap:5px 8px;align-items:center;margin:8px 0 0;font-size:12.5px}
.hlsc .hlbar{height:6px;border-radius:9px;background:#2a261c;overflow:hidden}.hlsc .hlbar i{display:block;height:100%;background:linear-gradient(90deg,#c9a227,#f3d77a)}
.hlsc p{margin:6px 0 0;white-space:pre-wrap;overflow-wrap:anywhere}
.hlfu{margin:8px 0 0;padding:8px 10px;border-left:3px solid var(--gold);background:rgba(212,175,55,.05);border-radius:0 10px 10px 0;font-size:13.5px}
.hlfu b{display:block;font-size:12px;letter-spacing:.04em;text-transform:uppercase;color:var(--gold);margin-bottom:2px}
.hlfu div{padding:4px 0;border-top:1px dashed var(--line)}.hlfu div:first-of-type{border-top:0}.hlfu small{color:var(--soft)}
.hlfu p{margin:2px 0 0;white-space:pre-wrap;overflow-wrap:anywhere}
.hl .hlci{padding:9px 0;border-top:1px solid var(--line)}.hl .hlci:first-of-type{border-top:0}.hl .hlci small{color:var(--soft)}.hl .hlci p{margin:3px 0 0;white-space:pre-wrap;overflow-wrap:anywhere}
.hl .hlexit{padding:10px;border-radius:12px;border:1px solid var(--line);background:rgba(255,255,255,.02);margin-bottom:10px}
.hl .hllink{display:flex;justify-content:space-between;align-items:center;gap:10px;text-decoration:none;color:inherit}
.hl .btn:active{transform:scale(.97)}
`;
function addCss(){if(document.getElementById('hlCss'))return;const s=document.createElement('style');s.id='hlCss';s.textContent=css;document.head.appendChild(s)}
function startWatch(){if(watching)return;const d=D();if(!d||!d.watch||!d.S||!d.S.loaded)return;watching=true;
 COLS.forEach(c=>{try{d.watch(c,docs=>{const o={};(docs||[]).forEach(x=>{if(x&&x.id)o[x.id]=x});X[c]=o;refresh()},()=>{})}catch(e){console.error('hrlink watch',e)}})}
function refresh(){try{const d=D();render(d.view);d.alertsRefresh&&d.alertsRefresh()}catch(e){}}

// ---------- lists ----------
const tasks=()=>Object.values(X.hrtasks).filter(x=>x&&x.title);
const openTasks=()=>tasks().filter(x=>x.status!=='done');
const overdue=()=>{const t=D().today();return openTasks().filter(x=>x.due&&x.due<t)};
const props=()=>{const t=D().today();return Object.values(X.crewprop).filter(x=>x&&x.status==='proposed'&&(x.date||x.id)>=t).sort((a,b)=>String(a.date||a.id).localeCompare(b.date||b.id))};
const drafts=()=>Object.values(X.anndrafts).filter(x=>x&&x.status==='draft'&&x.text).sort((a,b)=>tms(a.at)-tms(b.at));
const avg=s=>{const v=['reliability','car','availability','communication'].map(k=>+s[k]).filter(n=>n>=1&&n<=5);return v.length?v.reduce((a,n)=>a+n,0)/v.length:0};

// ---------- HR page ----------
// index.html already makes the 'hr' section + tile; the tile reads DA_HRLINK.tile. If it didn't, this call makes both.
function host(){try{return D().section('hr',{title:'HR team',kicker:'Team',owner:'hrlink',tile:{label:'HR',num:()=>tile.num(),sub:()=>tile.sub(),hot:()=>tile.hot()}})}catch(e){return null}}
function cardIn(box,id,cls){let el=document.getElementById(id);if(!el){el=document.createElement('div');el.id=id;el.className='card hl'+(cls?' '+cls:'');el.style.marginTop='14px'}if(el.parentNode!==box)box.appendChild(el);return el}
const typing=el=>el&&el.contains(document.activeElement)&&/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName);
function renderHR(){const box=host();if(!box)return;{const hd=box.parentNode&&box.parentNode.querySelector(':scope>.mdhead');if(hd&&hd.nextElementSibling!==box)hd.after(box)}renderProps(box);renderDrafts(box);renderTasks(box);
 // Things waiting for approval go on top, tasks after. Only moves cards when the order is wrong (keeps typing focus).
 const want=[...box.querySelectorAll(':scope>[id^="hlProp_"]'),document.getElementById('hlDrafts'),document.getElementById('hlTasks')].filter(e=>e&&e.parentNode===box),have=[...box.children].filter(e=>want.includes(e));
 if(want.some((e,i)=>have[i]!==e))want.forEach(e=>box.appendChild(e))}

function taskRow(x){const d=D(),t=d.today(),late=x.status!=='done'&&x.due&&x.due<t,done=x.status==='done';
 if(editTask===x.id)return`<div class="hlrow" data-hltask="${esc(x.id)}"><div><div class="hlform"><label class="full">Task<input id="hlTT" maxlength="120" value="${esc(x.title)}"></label><label>Due<input type="date" id="hlTD" value="${esc(x.due||'')}"></label><span></span><label class="full">Details<textarea id="hlTN" maxlength="500">${esc(x.note||'')}</textarea></label></div>
 <div class="hlbtns"><button type="button" class="btn sm" data-hl="tsave" data-id="${esc(x.id)}">Save</button><button type="button" class="btn ghost sm" data-hl="tcancel">Cancel</button></div></div></div>`;
 return`<div class="hlrow${done?' hldone':''}" data-hltask="${esc(x.id)}"><div><b class="t">${esc(x.title)}</b> ${done?`<span class="hlchip y">✓ Done${x.doneAt?' '+esc(when(x.doneAt)):''}</span>`:late?`<span class="hlchip hot">Overdue · ${esc(d.nice(x.due))}</span>`:x.due?`<span class="hlchip${x.due===t?' g':''}">Due ${x.due===t?'today':esc(d.nice(x.due))}</span>`:''}
 ${x.note?`<p class="note" style="margin:3px 0 0">${esc(x.note)}</p>`:''}
 ${x.hrNote?`<div class="hlhr"><b>${esc(who(x.doneBy)||hrName())}:</b> ${esc(x.hrNote)}</div>`:''}
 <small class="note">Added by ${esc(who(x.createdBy)||'team')}${x.createdAt?' · '+esc(when(x.createdAt)):''}</small>
 <div class="hlbtns">${done?`<button type="button" class="btn ghost sm" data-hl="treopen" data-id="${esc(x.id)}">Reopen</button>`:`<button type="button" class="btn ghost sm" data-hl="tedit" data-id="${esc(x.id)}">Edit</button>`}<button type="button" class="btn ghost sm" data-hl="tdel" data-id="${esc(x.id)}">${taskSure===x.id?'Tap again to delete':'Delete'}</button></div></div></div>`}
function renderTasks(box){const el=cardIn(box,'hlTasks');if(typing(el))return;const d=D(),t=d.today();
 const O=openTasks().sort((a,b)=>(a.due||'9999').localeCompare(b.due||'9999')||tms(a.createdAt)-tms(b.createdAt)),
  Dn=tasks().filter(x=>x.status==='done').sort((a,b)=>tms(b.doneAt)-tms(a.doneAt)),late=overdue().length;
 el.innerHTML=`<h3>Tasks for ${esc(hrName())} ${late?`<span class="hlchip hot">${late} overdue</span>`:O.length?`<span class="hlbadge">${O.length} open</span>`:''}</h3>
 <p class="hlsub">She sees these on her HR page and checks them off with a note.</p>
 ${O.map(taskRow).join('')||'<p class="note" style="margin:0">No open tasks.</p>'}
 ${Dn.length?`<details${Dn.some(x=>Date.now()-tms(x.doneAt)<864e5)?' open':''}><summary>Done (${Dn.length})</summary>${Dn.slice(0,15).map(taskRow).join('')}</details>`:''}
 <div class="hlform" id="hlNew"><label class="full">New task<input id="hlNT" maxlength="120" placeholder="e.g. Call the 3 applicants from Friday"></label><label>Due<input type="date" id="hlND" min="${esc(t)}"></label><span></span>
 <label class="full">Details (optional)<textarea id="hlNN" maxlength="500" placeholder="Anything she should know"></textarea></label><div class="full"><button type="button" class="btn sm" data-hl="tadd">Add task for ${esc(hrName())}</button></div></div>`}

function crewLines(p){const d=D(),dt=p.date||p.id;return(p.drivers||[]).map(x=>{const dr=drv(x.driverId),r=dr?(d.S.schedule||[]).find(s=>s.id===dt+'_'+dr.id)||{}:{};
 const bl=dr&&d.isBL(dr),off=dr&&!bl&&!d.working(dr),no=r.reply==='no';return{x,dr,r,bl,off,no,skip:!dr||bl||off||no}})}
function renderProps(box){const P=props();let ids=new Set(P.map(p=>'hlProp_'+(p.date||p.id)));box.querySelectorAll('[id^="hlProp_"]').forEach(e=>{if(!ids.has(e.id))e.remove()});
 const d=D();P.forEach(p=>{const dt=p.date||p.id,el=cardIn(box,'hlProp_'+dt,'hlprop'),L=crewLines(p),A=d.blLast(L,l=>l.dr),go=L.filter(l=>!l.skip).length,
  already=(d.S.schedule||[]).filter(s=>s.date===dt&&s.reply==='yes'&&!(p.drivers||[]).some(x=>x.driverId===s.driverId)).map(s=>drv(s.driverId)).filter(Boolean);
  el.innerHTML=`<h3>${esc(who(p.by)||hrName())} proposed ${esc(dayWord(dt))}'s crew <span class="hlbadge">${L.length} driver${L.length===1?'':'s'}</span></h3>
  <p class="hlsub">${esc(d.nice(dt))}${p.at?' · sent '+esc(when(p.at)):''}. Approve puts them on the crew as Working, with these pickup times.</p>
  ${p.note?`<div class="hlhr" style="margin:0 0 8px">${esc(p.note)}</div>`:''}
  <div>${A.map(l=>`<div class="hlcrew"><div><b>${l.dr?d.dlink(l.dr.name):esc(l.x.driverId||'Unknown')}</b>${l.bl?' <span class="hlchip n">Blacklisted · skipped</span>':''}${!l.dr?' <span class="hlchip n">Not on the list · skipped</span>':''}${l.no?' <span class="hlchip m">Said No · skipped</span>':''}${l.off?' <span class="hlchip m">'+esc(l.dr.status)+' · skipped</span>':''}
   <small>${l.x.note?esc(l.x.note):l.r.reply==='yes'?'Already said Yes':l.r.asked?'Asked, no reply yet':'Not asked yet'}</small></div>${l.x.pickup?`<span class="hlchip g">${esc(pk(l.x.pickup))}</span>`:'<span class="note">no time</span>'}</div>`).join('')||'<p class="note">No drivers in this proposal.</p>'}</div>
  ${already.length?`<p class="note" style="margin:8px 0 0">Also working ${esc(dayWord(dt))} (not in her list, stays as is): ${esc(already.map(x=>first(x.name)).join(', '))}</p>`:''}
  <div class="hlbtns"><button type="button" class="btn sm" data-hl="capprove" data-id="${esc(dt)}"${go&&!busy.has('c'+dt)?'':' disabled'}>Approve · set ${go} working</button><button type="button" class="btn ghost sm" data-hl="cdecline" data-id="${esc(dt)}">Decline</button><a class="btn ghost sm" href="#log" data-jump="schCard">Open crew</a></div>`})}
const pk=v=>{const m=/^(\d\d):(\d\d)$/.exec(v||'');if(!m)return v||'';const h=+m[1];return(h%12||12)+':'+m[2]+(h<12?' AM':' PM')};

function renderDrafts(box){const L=drafts();let el=document.getElementById('hlDrafts');
 if(!L.length){if(el)el.remove();return}el=cardIn(box,'hlDrafts','hlprop');if(typing(el))return;const d=D(),cur=(X.announcements.current||{}).items||[];
 el.innerHTML=`<h3>Announcement drafts <span class="hlbadge">${L.length} to approve</span></h3><p class="hlsub">Written by ${esc(hrName())}. Approve & publish puts it at the top of every driver's page (${cur.length}/5 up now).</p>
 ${L.map(x=>editDraft===x.id?`<div class="hlrow"><div><div class="hlform"><label class="full">Text<textarea id="hlAT" maxlength="500">${esc(x.text)}</textarea></label><label>Shows until<input type="date" id="hlAE" value="${esc(x.expires||'')}"></label><label style="display:flex;gap:8px;align-items:center;align-self:end"><input type="checkbox" id="hlAP" style="width:20px;height:20px"${x.pin?' checked':''}> Pin to top</label></div>
  <div class="hlbtns"><button type="button" class="btn sm" data-hl="asave" data-id="${esc(x.id)}">Save changes</button><button type="button" class="btn ghost sm" data-hl="acancel">Cancel</button></div></div></div>`
 :`<div class="hlrow"><div><span>📣</span> ${esc(x.text)}<div style="margin-top:6px">${x.pin?'<span class="hlchip g">📌 Pinned</span> ':''}${x.expires?`<span class="hlchip">Until ${esc(d.nice(x.expires))}</span> `:''}<small class="note">${esc(who(x.by)||hrName())}${x.at?' · '+esc(when(x.at)):''}</small></div>
  <div class="hlbtns"><button type="button" class="btn sm" data-hl="apub" data-id="${esc(x.id)}"${busy.has('a'+x.id)?' disabled':''}>Approve &amp; publish</button><button type="button" class="btn ghost sm" data-hl="aedit" data-id="${esc(x.id)}">Edit</button><button type="button" class="btn ghost sm" data-hl="adecl" data-id="${esc(x.id)}">Decline</button></div></div></div>`).join('')}`}

// Small link card on the Team page so the HR desk is one tap away.
function renderTeamLink(){const sec=document.querySelector('section[data-view="team"]');if(!sec)return;let el=document.getElementById('hlTeam');
 if(!el){el=document.createElement('div');el.id='hlTeam';el.className='card hl';el.style.marginBottom='12px';sec.insertBefore(el,sec.querySelector('.card')||null)}
 const o=openTasks().length,l=overdue().length,n=props().length+drafts().length,h=`<a class="hllink" href="#hr"><div><b>HR team · ${esc(hrName())}</b><div class="note" style="margin:2px 0 0">${o} open task${o===1?'':'s'}${l?` · <span style="color:#ff8a80">${l} overdue</span>`:''}${n?` · <span style="color:var(--gold)">${n} to approve</span>`:''}</div></div><span class="hlchip g">Open ›</span></a>`;if(el._h!==h){el.innerHTML=h;el._h=h}}

// ---------- injections ----------
function scHtml(s){const a=avg(s),r=REC[s.recommend]||null,B=[['Reliability','reliability'],['Car','car'],['Availability','availability'],['Communication','communication']];
 return`<summary><span>Interview score</span> <b>${a?a.toFixed(1):'–'}</b><span class="note">/5</span>${r?` <span class="hlchip ${r[1]}">${r[1]==='y'?'👍 ':r[1]==='n'?'👎 ':''}${r[0]}</span>`:''}<span class="note" style="margin-left:auto">${esc(who(s.by))}${s.at?' · '+esc(when(s.at)):''} ▾</span></summary>
 <div class="hlbars">${B.map(([l,k])=>{const v=Math.max(0,Math.min(5,+s[k]||0));return`<span>${l}</span><span class="hlbar"><i style="width:${v*20}%"></i></span><b style="font-size:12.5px;color:var(--ink)">${v||'–'}</b>`}).join('')}</div>${s.notes?`<p>${esc(s.notes)}</p>`:''}`}
function putSc(card,s,after){if(!card)return;let el=card.querySelector(':scope>.hlsc');if(!s){if(el)el.remove();return}
 const sig=JSON.stringify([s.reliability,s.car,s.availability,s.communication,s.recommend,s.notes,s.by,tms(s.at)]);if(el&&el.dataset.sig===sig)return;
 if(!el){el=document.createElement('details');el.className='hlsc';const a=after(card);a?a.after(el):card.appendChild(el)}el.dataset.sig=sig;el.innerHTML=scHtml(s)}
function injectApps(){const S=D().S;
 (S.applications||[]).forEach(r=>{const b=document.querySelector(`#appInbox [data-inbox="${CSS.escape(r.id)}"],#appInbox [data-drop="${CSS.escape(r.id)}"]`),card=b&&b.closest('.card');
  putSc(card,X.scorecards[r.id],c=>{const n=c.querySelector(':scope>.note');return n})});
 document.querySelectorAll('#hiReady [data-hiid]').forEach(card=>{const dr=drv(card.dataset.hiid);if(!dr)return;putSc(card,X.scorecards[dr.appId]||X.scorecards[dr.id],c=>c.querySelector(':scope>.hiChips'))})}
function injectInc(){const el=document.getElementById('dxaInc'),XX=window.DA_DRVX&&window.DA_DRVX.X;if(!el||!XX)return;
 const I=Object.values(XX.incidents||{}).sort((a,b)=>(a.status==='open'?0:1)-(b.status==='open'?0:1)||String(b.date).localeCompare(a.date)).slice(0,20),rows=el.querySelectorAll(':scope>.dxarow');
 if(rows.length!==I.length)return;I.forEach((x,i)=>{const f=X.incfollow[x.id],items=(f&&Array.isArray(f.items)?f.items:[]).filter(y=>y&&y.text),box=rows[i].firstElementChild;if(!box)return;
  let e=box.querySelector(':scope>.hlfu');if(!items.length){if(e)e.remove();return}const sig=x.id+JSON.stringify(items);if(e&&e.dataset.sig===sig)return;
  if(!e){e=document.createElement('div');e.className='hlfu';box.appendChild(e)}e.dataset.sig=sig;
  e.innerHTML=`<b>HR follow-up${items.length>1?'s · '+items.length:''}</b>${items.slice().sort((a,b)=>tms(a.at)-tms(b.at)).map(y=>`<div><small>${esc(who(y.by))}${y.at?' · '+esc(when(y.at)):''}</small><p>${esc(y.text)}</p></div>`).join('')}`})}
function profId(){const m=location.hash.match(/^#driver\/(.+)$/);return m?decodeURIComponent(m[1]):''}
function injectProfile(){const id=profId(),hostEl=document.getElementById('profile');if(!id||!hostEl)return;const d=drv(id);let el=document.getElementById('hlProf');if(!d){if(el)el.remove();return}
 const C=Object.values(X.checkins).filter(x=>x&&x.driverId===id).sort((a,b)=>tms(b.at)-tms(a.at)),E=X.exitnotes[id];
 if(!C.length&&!E){if(el)el.remove();return}
 if(!el){el=document.createElement('div');el.id='hlProf';el.className='card hl';el.style.marginTop='14px'}
 const hrn=document.getElementById('hrNotes');if(hrn&&hrn.parentNode===hostEl){if(hrn.nextSibling!==el)hrn.after(el)}else if(el.parentNode!==hostEl)hostEl.appendChild(el);
 const rr=E&&REH[E.rehire];
 const h=`<h3>From HR ${C.length?`<span class="hlchip">${C.length} check-in${C.length===1?'':'s'}</span>`:''}</h3>
 ${E?`<div class="hlexit" style="margin-top:10px"><div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center"><b>Exit note</b><span class="hlchip">${esc(REASON[E.reason]||E.reason||'Other')}</span>${rr?`<span class="hlchip ${rr[1]}">${esc(rr[0])}</span>`:''}</div>${E.text?`<p style="margin:6px 0 0;white-space:pre-wrap;overflow-wrap:anywhere">${esc(E.text)}</p>`:''}<small class="note">${esc(who(E.by))}${E.at?' · '+esc(when(E.at)):''}</small></div>`:''}
 ${C.length?`<div style="margin-top:6px">${C.slice(0,5).map(x=>`<div class="hlci"><small>${esc(KIND[x.kind]||x.kind||'Check-in')} · ${esc(who(x.by))}${x.at?' · '+esc(when(x.at)):''}</small><p>${esc(x.text||'')}</p></div>`).join('')}${C.length>5?`<p class="note" style="margin:6px 0 0">+ ${C.length-5} older check-ins</p>`:''}</div>`:''}`;
 if(el._h!==h){el.innerHTML=h;el._h=h}}
function inject(v){try{if(v==='apps')injectApps();if(v==='drivers')injectInc();if(v==='profile')injectProfile()}catch(e){console.error('hrlink inject',e)}}
// Other add-ons redraw their cards on their own data updates; put ours back right after.
function observe(){if(mo)return;const m=document.querySelector('main');if(!m)return;mo=new MutationObserver(()=>{clearTimeout(moT);moT=setTimeout(()=>{const v=D()&&D().view;if(v==='apps'||v==='drivers'||v==='profile')inject(v)},40)});mo.observe(m,{childList:true,subtree:true})}

function render(v){try{const d=D();if(!d||!d.S||!d.S.loaded)return;addCss();startWatch();if(!booted){booted=true;host()}observe();
 if(v==='hr')renderHR();if(v==='team')renderTeamLink();inject(v)}catch(e){console.error('hrlink',e)}}

// ---------- actions ----------
async function approveCrew(dt){const d=D(),p=X.crewprop[dt];if(!p||p.status!=='proposed'||busy.has('c'+dt))return;busy.add('c'+dt);renderHR();
 const L=crewLines(p).filter(l=>!l.skip);let ok=0,bad=0;
 for(const l of L){const k=dt+'_'+l.dr.id,old=(d.S.schedule||[]).find(s=>s.id===k)||{},pkv=/^([01]\d|2[0-3]):[0-5]\d$/.test(l.x.pickup||'')?l.x.pickup:(old.pickup||''),ch=pkv!==(old.pickup||'');
  const rec={asked:null,reply:'',...old,id:k,date:dt,driverId:l.dr.id,name:l.dr.name,reply:'yes',pickup:pkv,repliedAt:Date.now(),via:'team',...(old.asked?{}:{asked:Date.now()}),...(ch&&pkv?{pickupAt:Date.now(),pickupWas:old.pickup||''}:{})};
  if(old.reply==='yes'&&(old.pickup||'')===pkv){ok++;continue}
  if(await d.save('schedule/'+k,rec))ok++;else bad++}
 if(!bad){try{await d.merge('crewprop/'+dt,{status:'approved',decidedBy:me(),decidedAt:Date.now()});X.crewprop[dt]={...p,status:'approved'}}catch(e){bad++}}
 busy.delete('c'+dt);if(bad)d.toast(`Set ${ok}, ${bad} didn't save. Try again.`);else d.toast(`${dayWord(dt)[0].toUpperCase()+dayWord(dt).slice(1)}: ${ok} working. Text them from the crew card.`);
 try{d.paint()}catch(e){renderHR()}}
async function decideMerge(path,patch,msg){try{await D().merge(path,patch);D().toast(msg);return true}catch(e){D().toast('That could not be saved. You may not have permission.');return false}}
async function publishDraft(id){const d=D(),x=X.anndrafts[id];if(!x||x.status!=='draft'||busy.has('a'+id))return;const t=d.today();
 const A=JSON.parse(JSON.stringify(X.announcements.current||(window.DA_DRVX&&window.DA_DRVX.X.announcements.current)||{items:[]}));delete A.id;
 A.items=(A.items||[]).filter(i=>i&&!(i.expires&&i.expires<t));
 if(A.items.length>=5){d.toast('5 announcements are up. Remove one on the Drivers page first.');return}
 busy.add('a'+id);renderHR();
 const item={id:'a'+Date.now().toString(36),text:String(x.text).slice(0,500),at:Date.now(),...(x.pin?{pin:true}:{}),...(x.expires?{expires:x.expires}:{})};
 const pins=A.items.filter(i=>i.pin),rest=A.items.filter(i=>!i.pin);A.items=x.pin?[item,...pins,...rest]:[...pins,item,...rest];
 A.updatedAt=Date.now();A.by=me();if('boost' in A&&A.boost===undefined)delete A.boost;
 const ok=await d.save('announcements/current',A);
 if(ok){X.announcements.current={...A,id:'current'};if(window.DA_DRVX)window.DA_DRVX.X.announcements.current={...A,id:'current'};
  try{await d.merge('anndrafts/'+id,{status:'approved'});X.anndrafts[id]={...x,status:'approved'};d.toast('Published to every driver page')}catch(e){d.toast('Published, but the draft could not be marked approved')}}
 busy.delete('a'+id);renderHR()}
document.addEventListener('click',async ev=>{const b=ev.target.closest&&ev.target.closest('[data-hl]');if(!b)return;const d=D();if(!d||!d.S)return;const a=b.dataset.hl,id=b.dataset.id;
 try{
 if(a==='tadd'){ev.preventDefault();const tt=(document.getElementById('hlNT').value||'').trim();if(!tt)return d.toast('Write the task first');
  const k=nid('t'),rec={title:tt.slice(0,120),note:(document.getElementById('hlNN').value||'').trim().slice(0,500),due:document.getElementById('hlND').value||'',status:'open',createdBy:me(),createdAt:Date.now(),doneAt:null,doneBy:''};
  b.disabled=true;document.activeElement&&document.activeElement.blur();if(await d.save('hrtasks/'+k,rec)){X.hrtasks[k]={...rec,id:k};d.toast('Task added for '+hrName())}renderHR();return}
 if(a==='tedit'){editTask=id;taskSure='';renderHR();const i=document.getElementById('hlTT');if(i)i.focus();return}
 if(a==='tcancel'){editTask='';renderHR();return}
 if(a==='tsave'){const x=X.hrtasks[id];if(!x)return;const tt=(document.getElementById('hlTT').value||'').trim();if(!tt)return d.toast('The task needs a title');
  const patch={title:tt.slice(0,120),due:document.getElementById('hlTD').value||'',note:(document.getElementById('hlTN').value||'').trim().slice(0,500)};
  document.activeElement&&document.activeElement.blur();editTask='';if(await decideMerge('hrtasks/'+id,patch,'Task updated'))X.hrtasks[id]={...x,...patch};renderHR();return}
 if(a==='treopen'){const x=X.hrtasks[id];if(!x)return;const patch={status:'open',doneAt:null,doneBy:''};if(await decideMerge('hrtasks/'+id,patch,'Reopened'))X.hrtasks[id]={...x,...patch};renderHR();return}
 if(a==='tdel'){if(taskSure!==id){taskSure=id;renderHR();setTimeout(()=>{if(taskSure===id){taskSure='';if(d.view==='hr')renderHR()}},4000);return}
  taskSure='';const x=X.hrtasks[id];if(await d.del('hrtasks/'+id)){delete X.hrtasks[id];d.toast('Task deleted',x?async()=>{const r={...x};delete r.id;if(await d.save('hrtasks/'+id,r)){X.hrtasks[id]=x;renderHR()}}:undefined)}renderHR();return}
 if(a==='capprove'){b.disabled=true;await approveCrew(id);return}
 if(a==='cdecline'){const p=X.crewprop[id];if(!p)return;if(b.dataset.sure!=='1'){b.dataset.sure='1';b.textContent='Tap again to decline';setTimeout(()=>{if(b.isConnected){b.dataset.sure='';b.textContent='Decline'}},4000);return}
  if(await decideMerge('crewprop/'+id,{status:'declined',decidedBy:me(),decidedAt:Date.now()},'Declined. '+hrName()+' will see it on her page.'))X.crewprop[id]={...p,status:'declined'};renderHR();d.alertsRefresh&&d.alertsRefresh();return}
 if(a==='apub'){b.disabled=true;await publishDraft(id);d.alertsRefresh&&d.alertsRefresh();return}
 if(a==='aedit'){editDraft=id;renderHR();const i=document.getElementById('hlAT');if(i)i.focus();return}
 if(a==='acancel'){editDraft='';renderHR();return}
 if(a==='asave'){const x=X.anndrafts[id];if(!x)return;const tx=(document.getElementById('hlAT').value||'').trim();if(!tx)return d.toast('Write the announcement first');
  const patch={text:tx.slice(0,500),expires:document.getElementById('hlAE').value||'',pin:!!document.getElementById('hlAP').checked};document.activeElement&&document.activeElement.blur();editDraft='';
  if(await decideMerge('anndrafts/'+id,patch,'Draft updated. Approve it when ready.'))X.anndrafts[id]={...x,...patch};renderHR();return}
 if(a==='adecl'){const x=X.anndrafts[id];if(!x)return;if(b.dataset.sure!=='1'){b.dataset.sure='1';b.textContent='Tap again to decline';setTimeout(()=>{if(b.isConnected){b.dataset.sure='';b.textContent='Decline'}},4000);return}
  if(await decideMerge('anndrafts/'+id,{status:'declined'},'Draft declined'))X.anndrafts[id]={...x,status:'declined'};renderHR();d.alertsRefresh&&d.alertsRefresh();return}
 }catch(e){console.error('hrlink',e);d.toast('Something went wrong. Try again.')}});

function alertsFn(){const out=[];try{const d=D();if(!d||!d.S||!d.S.loaded)return out;const n=hrName();
 props().forEach(p=>{const L=(p.drivers||[]).length;out.push({cat:'Team',hot:true,html:`👥 <strong>${esc(who(p.by)||n)} proposed ${esc(dayWord(p.date||p.id))}'s crew</strong> (${L} driver${L===1?'':'s'}). <a href="#hr">Review</a>`})});
 const A=drafts().length;if(A)out.push({cat:'Team',hot:true,html:`📣 ${esc(n)} wrote ${A} announcement draft${A>1?'s':''} for drivers. <a href="#hr">Approve or edit</a>`});
 const O=overdue();if(O.length)out.push({cat:'Team',hot:true,html:`⏰ ${O.length===1?`Task for ${esc(n)} is overdue: <strong>${esc(O[0].title)}</strong>`:`${O.length} tasks for ${esc(n)} are overdue`}. <a href="#hr">Tasks</a>`});
 const Dn=tasks().filter(x=>x.status==='done'&&Date.now()-tms(x.doneAt)<864e5);if(Dn.length)out.push({cat:'Team',html:`✅ ${esc(n)} finished ${Dn.length===1?'<strong>'+esc(Dn[0].title)+'</strong>':Dn.length+' tasks'}. <a href="#hr">See notes</a>`})}catch(e){console.error('hrlink alerts',e)}return out}
(window.DA_RENDER=window.DA_RENDER||[]).push(render);(window.DA_ALERTS=window.DA_ALERTS||[]).push(alertsFn);
// Numbers for the HR tile on More (index.html's daSection('hr') tile reads these when this file is loaded).
const tile={num:()=>openTasks().length,sub:()=>{const n=props().length+drafts().length,o=overdue().length;return n?n+' to approve':o?o+' overdue':openTasks().length?'open tasks':'all caught up'},hot:()=>overdue().length>0||props().length>0||drafts().length>0};
window.DA_HRLINK={X,approveCrew,publishDraft,avg,render,inject,tile};
(function boot(n){const d=window.DA;if(d&&d.S&&d.S.loaded&&d.section){render(d.view);try{d.alertsRefresh()}catch(e){}}else if(n<300)setTimeout(()=>boot(n+1),100)})(0);
})();

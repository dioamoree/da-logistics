// HR tools: hiring board + interview scheduler (Applications page), notes & warnings (driver profile),
// HR clock (Team page), and recruiter handoff notes on application cards.
// Data: hiring/{appOrDriverId} {stage,interview:{at,place},updatedAt,by} · hrnotes/{id} · clock/{person} {start}
// Reads them through DA.watch (a bridge helper); if the app doesn't have it yet, local writes still show.
(function(){
'use strict';
const D=()=>window.DA,PHONE='520-370-2162';
const STAGES=[['applied','Applied'],['called','Called'],['interview','Interview'],['docs','Docs'],['training','Training'],['hired','Hired']];
const SN=Object.fromEntries(STAGES);
const NTYPES=[['note','Note','n'],['verbal','Verbal warning','v'],['written','Written warning','w'],['final','Final warning','f']];
const NT=Object.fromEntries(NTYPES.map(x=>[x[0],x]));
const H={hiring:{},hrnotes:{},clock:{}};let rejFor='',watching=false,openCard='',schedFor='',noteSure='',tick=null;
const esc=v=>D().esc(v);
const digits=p=>String(p||'').replace(/[^0-9+]/g,'');
const first=n=>String(n||'').trim().split(/\s+/)[0]||'there';
const placeKey='hr:place',defPlace=()=>{try{return localStorage.getItem(placeKey)||''}catch(e){return''}};
const css=`
.hrcard{margin-bottom:12px}
.hrcard h3{margin:0}
.hrhead{display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap}
.hrboard{display:grid;align-items:start;grid-auto-flow:column;grid-auto-columns:minmax(220px,78%);gap:10px;overflow-x:auto;scroll-snap-type:x mandatory;padding:4px 2px 10px;margin:10px -2px 0;-webkit-overflow-scrolling:touch}
@media(min-width:900px){.hrboard{grid-auto-columns:minmax(200px,1fr)}}
.hrcol{scroll-snap-align:start;background:rgba(255,255,255,.02);border:1px solid var(--line);border-radius:14px;padding:10px;min-height:90px;max-height:62vh;overflow-y:auto}
.hrcol h4{margin:0 0 8px;font:700 13px/1.2 Inter,sans-serif;letter-spacing:.06em;text-transform:uppercase;color:var(--soft);display:flex;justify-content:space-between}
.hrcol h4 b{color:var(--gold);font-size:14px}
.hrc{width:100%;text-align:left;display:block;background:#141210;border:1px solid var(--line);border-radius:12px;padding:9px 10px;margin:0 0 8px;color:inherit;font:inherit;cursor:pointer;transition:transform .12s,border-color .2s,background .2s}
.hrc:active{transform:scale(.97)}.hrc:hover{border-color:rgba(212,175,55,.5)}
.hrc.on{border-color:var(--gold);background:rgba(212,175,55,.08)}
.hrc strong{display:block;font-size:14px}.hrc small{display:block;font-size:12px;color:var(--soft)}
.hrc .hriv{color:#7fe7ff}
.hrpanel{margin:-2px 0 10px;padding:10px;border:1px solid rgba(212,175,55,.35);border-radius:12px;background:rgba(212,175,55,.05);animation:hrin .2s ease both}
@keyframes hrin{from{opacity:0;transform:translateY(-4px)}to{opacity:1;transform:none}}
.hrstages{display:flex;flex-wrap:wrap;gap:6px;margin:6px 0 8px}
.hrst{border:1px solid var(--line);background:transparent;color:var(--ink);border-radius:99px;padding:7px 11px;font:600 12px/1 Inter,sans-serif;cursor:pointer;transition:transform .12s,background .2s}
.hrst:active{transform:scale(.95)}.hrst[aria-pressed="true"]{background:var(--gold);color:#0b0b0b;border-color:var(--gold)}
.hrbtns{display:flex;gap:6px;flex-wrap:wrap}
.hrbtns .btn:active,.hrcard .btn:active{transform:scale(.97)}
.hrsched{display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-top:8px}.hrsched label{margin:0;font-size:12px}.hrsched .full{grid-column:1/-1}
.hrsched input{margin:2px 0 0}
.hrup{display:flex;flex-direction:column;gap:6px;margin-top:8px}
.hrup div{display:flex;justify-content:space-between;gap:8px;align-items:center;padding:8px 10px;border-radius:10px;background:rgba(127,231,255,.06);border:1px solid rgba(127,231,255,.25);font-size:14px}
.hrup div.today{border-color:#7fe7ff;background:rgba(127,231,255,.12)}
.hrup small{color:var(--soft)}
.hrnote{display:flex;gap:10px;align-items:flex-start;padding:10px 0;border-top:1px solid var(--line)}.hrnote:first-child{border-top:0}
.hrnote p{margin:2px 0 0;white-space:pre-wrap}
.hrchip{display:inline-block;font:700 11px/1 Inter,sans-serif;letter-spacing:.04em;padding:5px 8px;border-radius:99px;border:1px solid var(--line);white-space:nowrap}
.hrchip.n{color:var(--soft)}.hrchip.v{color:#f3d77a;border-color:rgba(243,215,122,.5)}.hrchip.w{color:#ffb37a;border-color:rgba(255,179,122,.55)}.hrchip.f{color:#ff8a80;border-color:rgba(255,138,128,.6);background:rgba(255,138,128,.08)}
.hrform{display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-top:10px}.hrform .full{grid-column:1/-1}.hrform label{margin:0;font-size:12px}
.hrform textarea{min-height:64px}
.hrclk{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:12px 0;border-top:1px solid var(--line);flex-wrap:wrap}.hrclk:first-of-type{border-top:0}
.hrclk b.t{font:700 24px/1 'Space Grotesk',sans-serif;color:var(--gold);font-variant-numeric:tabular-nums}
.hrclk .btn{min-width:110px;min-height:48px;font-size:16px}
.hrclk .on{color:#8fe3a8}
.hrdel{background:none;border:0;color:var(--soft);cursor:pointer;font-size:13px;padding:4px;margin-left:auto}.hrdel.sure{color:#ff8a80;font-weight:700}
.hrrej{margin-top:10px;border-top:1px solid var(--line);padding-top:6px}.hrrej>summary{cursor:pointer;font-weight:700;color:var(--soft);min-height:44px;display:flex;align-items:center;gap:8px}
.hrrej .hrrjr{display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;padding:8px 0;border-top:1px solid var(--line)}.hrrej .hrrjr small{display:block;color:var(--soft)}
.hrrjf{margin-top:8px;padding:8px;border:1px solid rgba(255,138,128,.4);border-radius:10px;background:rgba(255,138,128,.05)}.hrrjf input{width:100%;box-sizing:border-box;margin:4px 0 8px}
.hrrjb{color:#ff8a80!important;border-color:rgba(255,138,128,.5)!important}
.hrrec{margin:6px 0 8px;padding:8px 10px;border-radius:10px;border:1px solid rgba(212,175,55,.35);background:rgba(212,175,55,.05);font-size:13px}
.hrrec summary{cursor:pointer;font-weight:700;color:var(--gold)}
.hrrec p{margin:6px 0 0;white-space:pre-wrap;color:var(--ink)}
@media (prefers-reduced-motion:reduce){.hrpanel{animation:none}.hrc,.hrst{transition:none}}
`;
function addCss(){if(document.getElementById('hrCss'))return;const s=document.createElement('style');s.id='hrCss';s.textContent=css;document.head.appendChild(s)}
function startWatch(){if(watching)return;const d=D();if(!d||typeof d.watch!=='function')return;watching=true;
 ['hiring','hrnotes','clock'].forEach(c=>{try{d.watch(c,docs=>{const o={};(docs||[]).forEach(x=>{if(x&&x.id)o[x.id]=x});H[c]=o;try{const v=D().view;if(v==='apps'||v==='profile'||v==='team')render(v);D().alertsRefresh&&D().alertsRefresh()}catch(e){}})}catch(e){console.error('hr watch',e)}})}
async function put(c,id,v){H[c][id]=v;const ok=await D().save(c+'/'+id,v);if(!ok)return false;return true}
async function drop(c,id){const old=H[c][id];delete H[c][id];const ok=await D().del(c+'/'+id);if(!ok&&old)H[c][id]=old;return ok}
const who=()=>{try{return(D().user&&D().user.email)||''}catch(e){return''}};
// ---------- time helpers (Phoenix) ----------
const phx=(ms,o)=>new Date(ms).toLocaleString('en-US',{timeZone:D().PHX,...o});
const hhmm=ms=>{const p=new Intl.DateTimeFormat('en-US',{timeZone:D().PHX,hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(new Date(ms));const g=t=>(p.find(x=>x.type===t)||{}).value||'00';return g('hour')+':'+g('minute')};
const ymd=ms=>new Date(ms).toLocaleDateString('en-CA',{timeZone:D().PHX});
function ivNice(at){const m=String(at||'').match(/^(\d{4})-(\d\d)-(\d\d)T(\d\d):(\d\d)/);if(!m)return'';const d=new Date(+m[1],+m[2]-1,+m[3],+m[4],+m[5]);
 return d.toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric'})+' at '+d.toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit'})}
// ---------- hiring board ----------
function phoneOfApp(r){const m=String(r.text||'').match(/^\s*phone:\s*(.+)$/im);return m?m[1].trim():''}
function cards(){const S=D().S,t=D().today(),out=[];
 (S.applications||[]).forEach(r=>{const h=H.hiring[r.id]||{};out.push({id:r.id,kind:'app',name:r.name||'Applicant',phone:phoneOfApp(r),stage:h.stage==='rejected'?'rejected':SN[h.stage]?h.stage:'applied',h,since:r.at?ymd(r.at):''})});
 (S.drivers||[]).forEach(d=>{const h=H.hiring[d.id]||{};let st;
  if(d.status==='Applicant')st=h.stage==='rejected'?'rejected':h.stage||'called';
  else if(d.status==='Trial')st=h.stage&&h.stage!=='hired'?h.stage:'training';
  else if(d.status==='Active'){const recent=(d.start&&d.start>=D().addDays(t,-14))||(h.stage==='hired'&&h.updatedAt&&h.updatedAt>=Date.now()-14*864e5);if(!recent)return;st='hired'}
  else return;
  out.push({id:d.id,kind:'drv',name:d.name,phone:d.phone||'',stage:st==='rejected'||SN[st]?st:'applied',h,status:d.status,since:d.start||''})});
 return out}
const isRej=id=>!!(H.hiring[id]&&H.hiring[id].stage==='rejected');window.DA_HRREJ=isRej;
function interviews(){const t=D().today(),C=cards().filter(c=>c.stage!=='rejected'),by=Object.fromEntries(C.map(c=>[c.id,c]));
 return Object.entries(H.hiring).filter(([id,h])=>h&&h.interview&&h.interview.at&&h.interview.at.slice(0,10)>=t&&by[id]).map(([id,h])=>({id,c:by[id],at:h.interview.at,place:h.interview.place||''})).sort((a,b)=>a.at.localeCompare(b.at))}
function ivText(c,at,place){return`Hi ${first(c.name)}, this is D.A. Logistics. Your interview is ${ivNice(at)}${place?' at '+place:' by phone'}. Reply YES to confirm. — ${PHONE}`}
const noThx=c=>`Hi ${first(c.name)}, this is D.A. Logistics. Thank you for applying and for your time. We've decided to move forward with other applicants right now, but we wish you the best!`;
const smsTo=(p,t)=>`sms:${digits(p)}?&body=${encodeURIComponent(t)}`;
function renderBoard(){const sec=document.querySelector('section[data-view="apps"]');if(!sec)return;let el=document.getElementById('hrBoard');
 if(!el){el=document.createElement('div');el.id='hrBoard';el.className='card hrcard';const box=document.getElementById('appBox');box?box.parentNode.insertBefore(el,box):sec.appendChild(el)}
 if(el.contains(document.activeElement)&&/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName))return;
 const CA=cards(),C=CA.filter(c=>c.stage!=='rejected'),RJ=CA.filter(c=>c.stage==='rejected').sort((a,b)=>(b.h.rejectedAt||0)-(a.h.rejectedAt||0)),IV=interviews(),t=D().today(),by={};STAGES.forEach(([k])=>by[k]=[]);C.forEach(c=>by[c.stage].push(c));
 const wasOpen=!!(el.querySelector('.hrrej')||{}).open;
 const sc=el.querySelector('.hrboard'),sl=sc?sc.scrollLeft:0;
 const panel=c=>{const h=c.h||{},iv=h.interview;return`<div class="hrpanel" data-hrpanel="${esc(c.id)}"><div class="note" style="margin:0">Move ${esc(first(c.name))} to:</div>
  <div class="hrstages">${STAGES.map(([k,l])=>`<button type="button" class="hrst" data-hrstage="${esc(c.id)}|${k}" aria-pressed="${c.stage===k}"${c.kind==='drv'&&c.status==='Active'?' disabled':''}>${l}</button>`).join('')}</div>
  ${iv&&iv.at?`<p class="note" style="margin:0 0 6px">Interview: <b class="hriv">${esc(ivNice(iv.at))}</b>${iv.place?' · '+esc(iv.place):''}</p>`:''}
  <div class="hrbtns">${c.phone?`<button type="button" class="btn sm" data-hrsched="${esc(c.id)}">${iv&&iv.at?'Reschedule':'Schedule interview'}</button><a class="btn ghost sm" style="text-decoration:none;display:inline-flex;align-items:center" href="tel:${esc(digits(c.phone))}">Call</a>`:'<span class="note">No phone number on file</span>'}${c.kind==='drv'?`<a class="btn ghost sm" style="text-decoration:none;display:inline-flex;align-items:center" href="#driver/${encodeURIComponent(c.id)}">Profile</a>`:''}${c.kind==='drv'&&c.status!=='Applicant'?'':`<button type="button" class="btn ghost sm hrrjb" data-hrrej="${esc(c.id)}" aria-expanded="${rejFor===c.id}">✕ Rejected</button>`}</div>
  ${rejFor===c.id?`<div class="hrrjf"><label style="margin:0;font-size:12px">Reason (optional)<input id="hrRjR" maxlength="120" placeholder="e.g. no car, no-show, not a fit"></label><div class="hrbtns"><button type="button" class="btn sm" data-hrrejok="${esc(c.id)}">Mark rejected</button>${c.phone?`<button type="button" class="btn ghost sm" data-hrrejok="${esc(c.id)}" data-sms="1">Reject + text no-thanks</button>`:''}<button type="button" class="btn ghost sm" data-hrrejx>Cancel</button></div></div>`:''}
  ${schedFor===c.id?`<div class="hrsched"><label>Date<input type="date" id="hrIvDate" value="${esc(iv&&iv.at?iv.at.slice(0,10):D().addDays(t,1))}"></label><label>Time<input type="time" id="hrIvTime" value="${esc(iv&&iv.at?iv.at.slice(11,16):'10:00')}"></label><label class="full">Place<input id="hrIvPlace" maxlength="120" value="${esc(iv&&iv.place||defPlace())}"></label><div class="hrbtns full"><button type="button" class="btn sm" data-hrivsave="${esc(c.id)}">Save and text ${esc(first(c.name))}</button><button type="button" class="btn ghost sm" data-hrivx>Cancel</button></div></div>`:''}</div>`};
 const rjHTML=RJ.length?`<details class="hrrej"${wasOpen?' open':''}><summary>Rejected <span class="hrchip n">${RJ.length}</span></summary>${RJ.map(c=>`<div class="hrrjr"><span><b>${esc(c.name)}</b><small>Rejected${c.h.rejectedAt?' '+esc(D().nice(ymd(c.h.rejectedAt))):''}${c.h.reason?' · '+esc(c.h.reason):''}${c.h.noThanksAt?' · texted':''}</small></span><span class="hrbtns">${c.phone&&!c.h.noThanksAt?`<a class="btn ghost sm" style="text-decoration:none;display:inline-flex;align-items:center" href="${esc(smsTo(c.phone,noThx(c)))}">Text no-thanks</a>`:''}<button type="button" class="btn ghost sm" data-hrunrej="${esc(c.id)}">Undo</button></span></div>`).join('')}</details>`:'';
 el.innerHTML=`<div class="hrhead"><h3>Hiring board</h3><span class="note">${C.length} in progress · tap a card to move it${RJ.length?' · '+RJ.length+' rejected':''}</span></div>
 ${IV.length?`<div class="hrup" aria-label="Upcoming interviews">${IV.slice(0,6).map(x=>`<div class="${x.at.slice(0,10)===t?'today':''}"><span><b>${esc(x.c.name)}</b><br><small>${esc(ivNice(x.at))}${x.place?' · '+esc(x.place):''}</small></span>${x.at.slice(0,10)===t?'<span class="hrchip v">Today</span>':''}</div>`).join('')}</div>`:''}
 <div class="hrboard">${STAGES.map(([k,l])=>`<div class="hrcol" data-hrcol="${k}"><h4>${l}<b>${by[k].length}</b></h4>${by[k].map(c=>`<button type="button" class="hrc${openCard===c.id?' on':''}" data-hrcard="${esc(c.id)}" aria-expanded="${openCard===c.id}"><strong>${esc(c.name)}</strong><small>${c.kind==='app'?'Application':esc(c.status)}${c.since?' · '+esc(D().nice(c.since)):''}</small>${c.h&&c.h.interview&&c.h.interview.at&&c.h.interview.at.slice(0,10)>=t?`<small class="hriv">Interview ${esc(ivNice(c.h.interview.at))}</small>`:''}</button>${openCard===c.id?panel(c):''}`).join('')||'<p class="note" style="margin:0">Nobody here</p>'}</div>`).join('')}</div>${rjHTML}`;
 const nb=el.querySelector('.hrboard');if(nb)nb.scrollLeft=sl}
// ---------- recruiter handoff notes on application cards ----------
function renderHandoff(){const S=D().S;(S.applications||[]).forEach(r=>{const l=(S.leads||[]).find(x=>x.id===r.id);if(!l)return;
 const b=document.querySelector(`#appInbox [data-drop="${CSS.escape(r.id)}"]`)||document.querySelector(`#appInbox [data-inbox="${CSS.escape(r.id)}"]`);const card=b&&b.closest('.card');if(!card||card.querySelector('.hrrec'))return;
 const stage={contacted:'Contacted',interview:'Interview',recommended:'Recommended',notfit:'Not a fit'}[l.stage]||l.stage||'';const upd=l.updatedAt?D().nice(ymd(l.updatedAt)):'';
 const box=document.createElement('details');box.className='hrrec';if(l.stage==='recommended')box.open=true;
 box.innerHTML=`<summary>Recruiter handoff · ${esc(l.recruiterName||l.recruiter||'Recruiter')}</summary><p><b>Stage:</b> ${esc(stage)}${upd?' · updated '+esc(upd):''}</p>${l.reason?`<p><b>Reason:</b> ${esc(l.reason)}</p>`:''}<p><b>Pre-screen notes:</b> ${l.notes?esc(l.notes):'<span class="note">No notes yet.</span>'}</p>`;
 const strong=card.querySelector('strong');(strong&&strong.parentNode===card?strong.nextElementSibling||strong:card.firstChild).after(box)})}
// ---------- notes & warnings on the driver profile ----------
function profId(){const m=location.hash.match(/^#driver\/(.+)$/);return m?decodeURIComponent(m[1]):''}
function renderNotes(){const id=profId(),host=document.getElementById('profile');if(!id||!host)return;const d=(D().S.drivers||[]).find(x=>x.id===id);if(!d)return;
 let el=document.getElementById('hrNotes');if(!el){el=document.createElement('div');el.id='hrNotes';el.className='card hrcard'}if(el.parentNode!==host)host.appendChild(el);
 if(el.contains(document.activeElement)&&/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName))return;
 const L=Object.values(H.hrnotes).filter(n=>n&&n.driverId===id).sort((a,b)=>(b.date||'').localeCompare(a.date||'')||(b.at||0)-(a.at||0)),own=!!D().owner;
 const w=L.filter(n=>n.type!=='note').length;
 el.innerHTML=`<div class="hrhead"><h3>Notes &amp; warnings</h3><span class="note">${L.length?`${L.length} on file${w?' · '+w+' warning'+(w>1?'s':''):''}`:'Nothing on file'}</span></div>
 <div style="margin-top:6px">${L.map(n=>{const t=NT[n.type]||NT.note;return`<div class="hrnote"><span class="hrchip ${t[2]}">${esc(t[1])}</span><div style="flex:1;min-width:0"><small class="note">${esc(D().nice(n.date||D().today()))}${n.by?' · '+esc(n.by.split('@')[0]):''}</small><p>${esc(n.text)}</p></div>${own?`<button type="button" class="hrdel${noteSure===n.id?' sure':''}" data-hrdel="${esc(n.id)}" aria-label="Delete note">${noteSure===n.id?'Delete?':'✕'}</button>`:''}</div>`}).join('')}</div>
 <div class="hrform"><label>Type<select id="hrNType">${NTYPES.map(([k,l])=>`<option value="${k}">${l}</option>`).join('')}</select></label><label>Date<input type="date" id="hrNDate" value="${esc(D().today())}"></label>
 <label class="full">What happened<textarea id="hrNText" maxlength="1000" placeholder="e.g. Late to the warehouse twice this week. Talked with him."></textarea></label>
 <div class="hrbtns full"><button type="button" class="btn sm" data-hrnadd="${esc(id)}">Add to ${esc(first(d.name))}'s file</button></div></div>`}
// ---------- HR clock on the Team page ----------
function clockPeople(){try{return Object.keys(D().R().hrRates||{})}catch(e){return[]}}
const ckId=p=>String(p).replace(/[^A-Za-z0-9]+/g,'_');
const dur=ms=>{const s=Math.max(0,Math.floor(ms/1000)),h=Math.floor(s/3600),m=Math.floor(s%3600/60),x=s%60;return`${h}:${String(m).padStart(2,'0')}:${String(x).padStart(2,'0')}`};
function renderClock(){const sec=document.querySelector('section[data-view="team"]');if(!sec)return;const P=clockPeople();let el=document.getElementById('hrClock');
 if(!P.length){if(el)el.remove();return}
 if(!el){el=document.createElement('div');el.id='hrClock';el.className='card hrcard';const tc=document.getElementById('teamCards');tc?tc.parentNode.insertBefore(el,tc):sec.appendChild(el)}
 const today=D().today(),hrs=(D().S.hours||[]);
 el.innerHTML=`<div class="hrhead"><h3>HR clock</h3><span class="note">Tap Start when you begin, Stop when you're done. Hours save to the hours log.</span></div>
 ${P.map(p=>{const c=H.clock[ckId(p)],run=c&&c.start,done=hrs.filter(h=>h.person===p&&h.date===today).length;return`<div class="hrclk"><div><strong>${esc(p)}</strong><div class="note">${run?`<span class="on">● Clocked in since ${esc(phx(c.start,{hour:'numeric',minute:'2-digit'}))}</span>`:done?`${done} shift${done>1?'s':''} logged today`:'Not clocked in'}</div></div>
 ${run?`<b class="t" data-hrtimer="${esc(c.start)}">${dur(Date.now()-c.start)}</b>`:''}<button type="button" class="btn${run?' bad':''}" data-hrclock="${esc(p)}">${run?'Stop':'Start'}</button></div>`}).join('')}`;
 clearInterval(tick);if(P.some(p=>H.clock[ckId(p)]&&H.clock[ckId(p)].start))tick=setInterval(()=>{document.querySelectorAll('[data-hrtimer]').forEach(b=>{b.textContent=dur(Date.now()-(+b.dataset.hrtimer))})},1000)}
// ---------- render + events ----------
function render(view){try{const d=D();if(!d||!d.S||!d.S.loaded)return;addCss();startWatch();
 if(view==='apps'){renderBoard();renderHandoff()}
 if(view==='profile')renderNotes();
 if(view==='team')renderClock();else clearInterval(tick)}catch(e){console.error('hr',e)}}
document.addEventListener('click',async e=>{try{const t=e.target.closest('[data-hrrej],[data-hrrejok],[data-hrrejx],[data-hrunrej],[data-hrcard],[data-hrstage],[data-hrsched],[data-hrivsave],[data-hrivx],[data-hrnadd],[data-hrdel],[data-hrclock]');if(!t)return;const v=D().view;
 if(t.dataset.hrcard){openCard=openCard===t.dataset.hrcard?'':t.dataset.hrcard;schedFor='';rejFor='';renderBoard();return}
 if(t.dataset.hrrej){rejFor=rejFor===t.dataset.hrrej?'':t.dataset.hrrej;schedFor='';renderBoard();const i=document.getElementById('hrRjR');if(i)i.focus();return}
 if(t.dataset.hrrejx!=null){rejFor='';renderBoard();return}
 if(t.dataset.hrrejok){const id=t.dataset.hrrejok,c=cards().find(x=>x.id===id);if(!c)return;const old=H.hiring[id]||{},why=((document.getElementById('hrRjR')||{}).value||'').trim().slice(0,120),sms=!!t.dataset.sms&&c.phone;
  const v={...old,id,stage:'rejected',rejectedFrom:c.stage==='rejected'?(old.rejectedFrom||'applied'):c.stage,rejectedAt:Date.now(),reason:why,updatedAt:Date.now(),by:who()};if(sms)v.noThanksAt=Date.now();
  if(document.activeElement)document.activeElement.blur();
  if(!await put('hiring',id,v))return;rejFor='';openCard='';renderBoard();D().alertsRefresh&&D().alertsRefresh();
  D().toast(c.name+' moved to Rejected',async()=>{const o=H.hiring[id]||{},b=SN[o.rejectedFrom]?o.rejectedFrom:'applied',w={...o,stage:b,updatedAt:Date.now(),by:who()};delete w.rejectedAt;delete w.reason;delete w.rejectedFrom;if(await put('hiring',id,w))renderBoard();D().alertsRefresh&&D().alertsRefresh()});
  if(sms){const a=document.createElement('a');a.href=smsTo(c.phone,noThx(c));a.style.display='none';document.body.appendChild(a);a.click();a.remove()}return}
 if(t.dataset.hrunrej){const id=t.dataset.hrunrej,o=H.hiring[id]||{},b=SN[o.rejectedFrom]?o.rejectedFrom:'applied',w={...o,id,stage:b,updatedAt:Date.now(),by:who()};delete w.rejectedAt;delete w.reason;delete w.rejectedFrom;
  if(await put('hiring',id,w))D().toast('Back in '+SN[b]);renderBoard();D().alertsRefresh&&D().alertsRefresh();return}
 if(t.dataset.hrstage){const [id,st]=t.dataset.hrstage.split('|'),old=H.hiring[id]||{};if(old.stage===st)return;
  if(await put('hiring',id,{...old,id,stage:st,updatedAt:Date.now(),by:who()}))D().toast('Moved to '+SN[st]);renderBoard();return}
 if(t.dataset.hrsched){schedFor=schedFor===t.dataset.hrsched?'':t.dataset.hrsched;renderBoard();const i=document.getElementById('hrIvDate');if(i)i.focus();return}
 if(t.dataset.hrivx!=null){schedFor='';renderBoard();return}
 if(t.dataset.hrivsave){e.preventDefault();const id=t.dataset.hrivsave,c=cards().find(x=>x.id===id);if(!c)return;const dt=document.getElementById('hrIvDate').value,tm=document.getElementById('hrIvTime').value,pl=(document.getElementById('hrIvPlace').value||'').trim()||defPlace();
  if(!dt||!tm){D().toast('Pick a date and time');return}try{localStorage.setItem(placeKey,pl)}catch(x){}const at=dt+'T'+tm,old=H.hiring[id]||{};
  const ok=await put('hiring',id,{...old,id,stage:(SN[old.stage]&&STAGES.findIndex(s=>s[0]===old.stage)>2)?old.stage:'interview',interview:{at,place:pl},updatedAt:Date.now(),by:who()});
  if(!ok)return;const href=smsTo(c.phone,ivText(c,at,pl));schedFor='';renderBoard();D().alertsRefresh&&D().alertsRefresh();
  const a=document.createElement('a');a.href=href;a.style.display='none';document.body.appendChild(a);a.click();a.remove();D().toast('Interview saved. Text ready to send.');return}
 if(t.dataset.hrnadd){const id=t.dataset.hrnadd,txt=(document.getElementById('hrNText').value||'').trim();if(!txt){D().toast('Write what happened first');return}
  const nid='n'+Date.now().toString(36)+Math.random().toString(36).slice(2,6),n={id:nid,driverId:id,type:document.getElementById('hrNType').value,text:txt.slice(0,1000),date:document.getElementById('hrNDate').value||D().today(),by:who(),at:Date.now()};
  document.getElementById('hrNText').blur();if(await put('hrnotes',nid,n)){D().toast('Added to the file');document.getElementById('hrNText').value=''}renderNotes();return}
 if(t.dataset.hrdel){if(!D().owner)return;const id=t.dataset.hrdel;if(noteSure!==id){noteSure=id;renderNotes();setTimeout(()=>{if(noteSure===id){noteSure='';if(D().view==='profile')renderNotes()}},3000);return}
  noteSure='';if(await drop('hrnotes',id))D().toast('Deleted');renderNotes();return}
 if(t.dataset.hrclock){const p=t.dataset.hrclock,k=ckId(p),c=H.clock[k];t.disabled=true;
  if(!c||!c.start){if(await put('clock',k,{id:k,person:p,start:Date.now()}))D().toast(p+' clocked in');}
  else{const now=Date.now(),hid='h'+now.toString(36),rec={id:hid,person:p,date:ymd(c.start),start:hhmm(c.start),end:hhmm(now),note:'Clocked in app'};
   if(await D().save('hours/'+hid,rec)){await drop('clock',k);const m=Math.round((now-c.start)/60000);D().toast(`Saved ${Math.floor(m/60)}h ${m%60}m for ${p}`)}}
  renderClock();return}}catch(err){console.error('hr',err)}});
function alertsFn(){try{const d=D(),S=d.S,out=[];if(!S||!S.loaded)return out;const t=d.today();
 interviews().filter(x=>x.at.slice(0,10)===t).forEach(x=>out.push({cat:'Drivers',hot:true,html:`<strong>Interview today:</strong> ${esc(x.c.name)} at ${esc(ivNice(x.at).split(' at ')[1]||'')}${x.place?' · '+esc(x.place):''}. <a href="#apps">Hiring board</a>`}));
 Object.values(H.clock).forEach(c=>{if(c&&c.start&&Date.now()-c.start>12*36e5)out.push({cat:'Team',html:`<strong>${esc(c.person)}</strong> has been clocked in for over 12 hours. <a href="#team">Stop the clock</a>`})});
 return out}catch(e){console.error('hr',e);return[]}}
(window.DA_RENDER=window.DA_RENDER||[]).push(render);(window.DA_ALERTS=window.DA_ALERTS||[]).push(alertsFn);
function boot(){try{if(window.DA&&D().S&&D().S.loaded){render(D().view);D().alertsRefresh()}}catch(e){}}
if(document.readyState==='complete')boot();else addEventListener('load',boot);
window.DA_HR={H,cards,interviews,ivText,ckId,start:()=>{watching=false;startWatch()}};
})();

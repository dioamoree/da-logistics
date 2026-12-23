// Owner security check (CEO app). Needs window.DASEC (secrec.js bind(), set up by index.html after sign-in) and the DA bridge.
//  (a) New sign-ins: a new device on Konnor's or Bryan's account, or any account's first sign-in → red card on Home + alert, Konnor only.
//      "That's fine" (records ok on the device) / "Not recognized" (what to do: change password, pause access; nothing is done automatically).
//  (b) Money changes: owner-only money collections + the edit history → "Money changes" feed with who / what / when.
//      Any money change by an account other than Konnor's is flagged loudly (the rules should make that impossible).
//  (c) Team access: roles/ changes (recruiter / HR access granted, paused, changed) in the same feed.
//  (d) My account → Security card: devices, last sign-in times, sign out this device / your other devices.
// Konnor sees everything; Bryan sees only his own devices. No IP addresses or locations (not available to a web page; never guessed).
// window.DASECW = {state, alerts(), feed(days), render(v)}
(function(){'use strict';
const A=()=>window.DA,$=s=>document.querySelector(s);
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const MONEY=['settings','extras','paid','transfers','expenses','invoices'];
const COLN={settings:'Rates & settings',extras:'Bonus / adjustment',paid:'Driver pay',transfers:'Payback',expenses:'Expense',invoices:'Invoice',roles:'Team access'};
const SRC={settings:S=>S.settings&&S.settings.id?[S.settings]:[],extras:S=>S.extras,paid:S=>S.paidDocs,transfers:S=>S.transfers,expenses:S=>S.expenses,invoices:S=>S.invoices,roles:S=>S.roles};
const TZ='America/Phoenix';
const tm=ms=>new Date(ms).toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit',timeZone:TZ});
const dayOf=ms=>new Date(ms).toLocaleDateString('en-CA',{timeZone:TZ});
const when=ms=>{if(!ms)return'—';const d=dayOf(ms),t=dayOf(Date.now());return d===t?tm(ms):new Date(ms).toLocaleDateString('en-US',{month:'short',day:'numeric',timeZone:TZ})+', '+tm(ms)};
const ago=ms=>{const m=Math.round((Date.now()-ms)/6e4);return m<2?'just now':m<60?m+' min ago':m<1440?Math.round(m/60)+' h ago':Math.round(m/1440)+' d ago'};
const st={devs:null,users:[],started:false,unsub:null,base:new Map(),baseUntil:0,events:[],feedDays:1,help:null,flagOk:new Set(),t:0};
try{JSON.parse(localStorage.getItem('sec:flagok')||'[]').forEach(x=>st.flagOk.add(x))}catch(e){}
const team=()=>(window.DA_TEAM||[]).map(x=>String(x).toLowerCase());
const ownerEmail=()=>team()[0]||'';
const isOwner=()=>!!(A()&&A().owner);
function nameOf(email,uid){const D=A(),S=D&&D.S||{};email=String(email||'').toLowerCase();
 const u=st.users.find(x=>(uid&&x.id===uid)||(email&&String(x.email||'').toLowerCase()===email));if(!email&&u)email=String(u.email||'').toLowerCase();
 if(email===ownerEmail())return'Konnor';if(team().includes(email))return email.startsWith('bryan')?'Bryan':(u&&u.name&&u.name!==email?u.name:email);
 const r=(S.roles||[]).find(x=>x.id===email);if(r&&r.name)return r.name;if(u&&u.name&&u.name!==email)return u.name;return email||'Unknown account'}
const roleOf=email=>{const r=((A().S||{}).roles||[]).find(x=>x.id===email);return team().includes(email)?(email===ownerEmail()?'Owner':'Partner'):r?(r.role==='hr'?'HR':r.role==='recruiter'?'Recruiter':r.role):'No role'};
const meUid=()=>window.DASEC&&DASEC.uid||'';

// ---------- (a) sign-in alerts ----------
function alertDevs(){if(!isOwner()||!st.devs)return[];const own=ownerEmail(),mine=st.devs.filter(d=>d.email===own),base=mine.length?Math.min(...mine.map(d=>+d.first||0)):0;
 return st.devs.filter(d=>{if(d.ok||d.revoked)return false;
  if(d.email===own)return+d.first>base; // Konnor's very first recorded device is the baseline
  if(team().includes(d.email))return true;
  return!st.devs.some(x=>x.email===d.email&&x.id!==d.id&&(+x.first||0)<(+d.first||0))}) // any other account: its first sign-in
  .sort((a,b)=>(b.first||0)-(a.first||0))}
// ---------- (b)(c) money + access feed ----------
function snapshot(){const S=A().S,seed=performance.now()<st.baseUntil;Object.keys(SRC).forEach(c=>{let L=[];try{L=SRC[c](S)||[]}catch(e){}
 const prev=st.base.get(c),cur=new Map(L.map(x=>[String(x.id),JSON.stringify(x)]));
 if(prev&&!seed){cur.forEach((v,id)=>{if(!prev.has(id))ev(c,id,'added',JSON.parse(v));else if(prev.get(id)!==v)ev(c,id,'changed',JSON.parse(v))});prev.forEach((v,id)=>{if(!cur.has(id))ev(c,id,'deleted',JSON.parse(v))})}
 st.base.set(c,cur)})}
function ev(col,id,action,v){st.events.push({col,id,action,v,at:Date.now()});if(st.events.length>200)st.events.shift();clearTimeout(st.t);st.t=setTimeout(()=>{try{renderAll()}catch(e){}},9000)}
function descr(col,v){v=v||{};const M=n=>{try{return A().money(+n||0)}catch(e){return'$'+(+n||0).toFixed(2)}};
 if(col==='extras')return(v.driver||'')+(v.note?' · '+v.note:'')+(v.amount!=null?' · '+M(v.amount):'');if(col==='paid')return(v.driver||'')+' · week of '+(v.week||'')+(v.paid?' · paid '+M(v.amount):' · not paid');
 if(col==='roles')return(v.name||v.id||'')+' · '+(v.role==='hr'?'HR':v.role||'role')+(v.active===false?' · paused':' · active');if(col==='transfers'||col==='expenses')return(v.note||v.cat||'')+(v.amount!=null?' · '+M(v.amount):'');
 if(col==='invoices')return(v.account||v.id||'')+(v.paid?' · marked paid':'');if(col==='settings')return'Rates and pay settings';return v.id||''}
function feed(days=st.feedDays){const D=A(),S=D.S,since=days<=1?new Date(dayOf(Date.now())+'T00:00:00-07:00').getTime():Date.now()-days*864e5,k=meUid();
 const H=(S.history||[]).filter(h=>(MONEY.includes(h.col)||h.col==='roles')&&(+h.at||0)>=since).map(h=>{const who=nameOf('',h.by),notK=MONEY.includes(h.col)&&(!h.by||h.by!==k);
  const evm=!h.label&&st.events.find(e=>e.col===h.col&&Math.abs(e.at-(+h.at||0))<180000);
  return{key:'h:'+h.id,at:+h.at,col:h.col,who:h.by?who:'Unknown account',what:(h.action||'changed')+': '+(h.label||(evm?descr(evm.col,evm.v):COLN[h.col])),ch:(h.changes||[]).slice(0,3).map(c=>Array.isArray(c)?c:c&&c.__a||[]).filter(c=>c.length>=3),bad:notK}});
 // Live changes with no edit-history entry near them (an add-on or another device wrote directly). Only Konnor's account can write money.
 const now=Date.now(),U=st.events.filter(e=>e.at>=since&&now-e.at>8000&&!(S.history||[]).some(h=>h.col===e.col&&Math.abs((+h.at||0)-e.at)<180000)).map(e=>({key:'e:'+e.col+e.id+e.at,at:e.at,col:e.col,who:e.col==='roles'?'Konnor or Bryan':'Konnor\'s account',what:e.action+': '+descr(e.col,e.v),ch:[],bad:false,nolog:true}));
 return H.concat(U).sort((a,b)=>b.at-a.at)}
const flagged=()=>isOwner()&&meUid()?feed(7).filter(x=>x.bad&&!st.flagOk.has(x.key)):[];

// ---------- UI ----------
const STYLE=`.sw-alert{position:relative;border:1.5px solid #ff6b5e;background:linear-gradient(135deg,rgba(255,80,64,.18),rgba(255,80,64,.05));border-radius:16px;padding:14px;margin:0 0 12px;color:var(--ink,#f5f1e6)}
.sw-alert h3{margin:0 0 4px;font:700 16.5px 'Space Grotesk',Inter,sans-serif;color:#ff8a80;display:flex;gap:8px;align-items:center}.sw-alert p{margin:0 0 10px;font-size:15px;overflow-wrap:anywhere}
.sw-row{display:flex;flex-wrap:wrap;gap:8px}.sw-row .btn{min-height:44px}.sw-btn-bad{border-color:rgba(255,138,128,.6)!important;color:#ff8a80!important}
.sw-help{margin-top:10px;padding:12px;border-radius:12px;background:#0f0d0d;border:1px solid #3a2a28;font-size:14.5px}.sw-help ol{margin:6px 0 0;padding-left:20px}.sw-help li{margin:5px 0;line-height:1.45}
.sw-feed{display:grid;gap:0}.sw-it{display:grid;grid-template-columns:auto minmax(0,1fr);gap:2px 10px;padding:10px 0;border-top:1px solid var(--line,#2b2b2b)}.sw-it:first-child{border-top:0}
.sw-it time{grid-row:1/3;font:600 13px Inter,sans-serif;color:var(--soft,#a8a29a);min-width:64px;font-variant-numeric:tabular-nums}.sw-it b{font-weight:600;overflow-wrap:anywhere}.sw-it small{color:var(--soft,#a8a29a);font-size:13px;overflow-wrap:anywhere}
.sw-it.bad{background:rgba(255,80,64,.08);border-radius:10px;padding:10px 8px;border:1px solid rgba(255,107,94,.55);margin:4px 0}.sw-it.bad b{color:#ff8a80}
.sw-tag{display:inline-block;font-size:11px;padding:0 7px;border-radius:99px;border:1px solid rgba(212,175,55,.45);color:#d4af37;margin-right:6px;vertical-align:1px}.sw-tag.bad{border-color:#ff6b5e;color:#ff8a80}.sw-tag.dim{border-color:#4a4a4a;color:var(--soft,#a8a29a)}
.sw-dev{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:2px 10px;align-items:center;padding:10px 0;border-top:1px solid var(--line,#2b2b2b)}.sw-dev:first-of-type{border-top:0}.sw-dev b{overflow-wrap:anywhere}.sw-dev small{grid-column:1;color:var(--soft,#a8a29a);font-size:13px}
.sw-dev .btn{grid-row:1/3;grid-column:2;min-height:40px}.sw-who{margin:14px 0 2px;font:700 12px Inter,sans-serif;letter-spacing:.08em;text-transform:uppercase;color:#d4af37}
.sw-seg{display:inline-flex;border:1px solid var(--line,#2b2b2b);border-radius:99px;overflow:hidden}.sw-seg button{min-height:38px;padding:0 14px;background:none;border:0;color:var(--ink,#f5f1e6);font:600 13.5px Inter,sans-serif;cursor:pointer}.sw-seg button[aria-pressed="true"]{background:#d4af37;color:#0b0b0b}
.sw-hd{display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin:0 0 6px}.sw-ok{color:#7fd99b;font-weight:600}
.sw-sec{margin:0 0 12px}`;
function css(){if(document.getElementById('sw-css'))return;const s=document.createElement('style');s.id='sw-css';s.textContent=STYLE;document.head.appendChild(s)}
function alertHtml(L,max=3){if(!L.length&&!flagged().length)return'';const F=flagged();
 return`${L.slice(0,max).map(d=>{const who=nameOf(d.email),mine=d.email===ownerEmail(),here=window.DASEC&&d.id===DASEC.here,first=!team().includes(d.email);
  return`<div class="sw-alert" role="alert" data-swdev="${esc(d.id)}"><h3>⚠ New sign-in</h3><p><b>${esc(who)}</b> on <b>${esc(d.label||'a new device')}</b>, ${esc(when(+d.first))}${here?' (this device)':''}${first?` — first sign-in for this ${esc(roleOf(d.email))} account (${esc(d.email)})`:''}. <b>${mine?'Was this you?':'Was this '+esc(who.split(' ')[0])+'?'}</b></p>
  <div class="sw-row"><button type="button" class="btn sm" data-sw="ok" data-id="${esc(d.id)}">That's fine</button><button type="button" class="btn ghost sm sw-btn-bad" data-sw="help" data-id="${esc(d.id)}" aria-expanded="${st.help===d.id}">Not recognized → what to do</button></div>
  ${st.help===d.id?helpHtml(d):''}</div>`}).join('')}
 ${L.length>max?`<p class="note" style="margin:-4px 0 12px"><a href="#security">${L.length-max} more new sign-ins →</a></p>`:''}
 ${F.length?`<div class="sw-alert" role="alert" data-swflag><h3>⚠ Money changed by another account</h3><p>${F.slice(0,3).map(x=>`<b>${esc(x.who)}</b> · ${esc(x.what)} · ${esc(when(x.at))}`).join('<br>')}</p><p class="note">Only Konnor's account should be able to change money records. If this wasn't expected, publish the latest database rules and change passwords.</p><div class="sw-row"><a class="btn ghost sm" href="#security">Review</a><button type="button" class="btn ghost sm" data-sw="flagok">Mark checked</button></div></div>`:''}`}
function helpHtml(d){const who=nameOf(d.email),mine=d.email===ownerEmail(),tm=team().includes(d.email);
 return`<div class="sw-help"><b>If you don't recognize this sign-in:</b><ol>
 ${mine?`<li><b>Change your password now.</b> Sign out, then on the sign-in screen type your email and tap <b>Forgot password?</b> — use the reset email to set a new password. Changing it signs every other device out within about an hour.</li>`
 :tm?`<li><b>Call or text ${esc(who)}</b> and ask if they just signed in on ${esc(d.label||'a new device')}.</li><li>If not: in the <b>Firebase console → Authentication → Users</b>, find ${esc(d.email)} and use <b>Reset password</b> (or <b>Disable account</b> until it's sorted). That signs every device out within about an hour.</li>`
 :`<li><b>Pause their access right away:</b> <a href="#team">Team page</a> → their name → Pause. Rules stop them as soon as it's paused.</li><li>Ask them if it was them. If not, reset or disable ${esc(d.email)} in the <b>Firebase console → Authentication → Users</b>.</li>`}
 <li>Check <a href="#security">Money changes</a> for anything nobody on the team did.</li>
 <li>Tap <b>That's fine</b> only after you've checked. Nothing is changed automatically.</li></ol></div>`}
function feedHtml(days){const F=feed(days);if(!F.length)return`<p class="note sw-ok">✓ No money or access changes ${days<=1?'today':'in the last '+days+' days'}.</p>`;
 return`<div class="sw-feed">${F.slice(0,80).map(x=>`<div class="sw-it${x.bad?' bad':''}"><time>${esc(days<=1?tm(x.at):when(x.at))}</time><b>${x.bad?'<span class="sw-tag bad">Not Konnor</span>':''}<span class="sw-tag${x.col==='roles'?'':' dim'}">${esc(COLN[x.col]||x.col)}</span>${esc(x.what)}</b>
 <small>by ${esc(x.who)}${x.ch.length?' · '+x.ch.map(c=>esc(c[0])+': '+esc(c[1]===''?'—':c[1])+' → '+esc(c[2]===''?'—':c[2])).join(' · '):''}${x.nolog?' · no edit-history entry':''}</small></div>`).join('')}</div>`}
function devList(L,actions){const here=window.DASEC&&DASEC.here;return L.sort((a,b)=>(b.last||0)-(a.last||0)).map(d=>`<div class="sw-dev"><b>${esc(d.label||'Device')}${d.id===here?' <span class="sw-tag">This device</span>':''}${d.revoked?' <span class="sw-tag dim">Signed out</span>':''}${!d.ok&&isOwner()&&alertDevs().some(x=>x.id===d.id)?' <span class="sw-tag bad">New</span>':''}</b>
 <small>Last sign-in ${esc(when(+d.last))} (${esc(ago(+d.last))}) · first seen ${esc(when(+d.first))}</small>
 ${actions&&d.id===here?`<button type="button" class="btn ghost sm" data-sw="outhere">Sign out this device</button>`:actions&&d.uid===meUid()&&!d.revoked?`<button type="button" class="btn ghost sm" data-sw="revoke" data-id="${esc(d.id)}" aria-label="Sign out ${esc(d.label||'device')}">Sign out</button>`:''}</div>`).join('')}
// Home: red cards at the top (Konnor only)
function renderHub(){const hub=document.querySelector('section[data-view="hub"]');if(!hub)return;let box=hub.querySelector('#swHub');const h=isOwner()?alertHtml(alertDevs()):'';
 if(!h){if(box)box.remove();return}if(!box){box=document.createElement('div');box.id='swHub';const tb=hub.querySelector('#todayBar');tb?tb.after(box):hub.prepend(box)}if(box.dataset.h!==h){box.innerHTML=h;box.dataset.h=h}}
// My account → Security card
function renderMe(){const mb=document.getElementById('meBox');if(!mb||!st.devs)return;let c=mb.querySelector('#swMe');if(!c){c=document.createElement('div');c.id='swMe';c.className='card mecard';const out=mb.querySelector('.meout');out?mb.insertBefore(c,out):mb.appendChild(c)}
 const mine=st.devs.filter(d=>d.uid===meUid()),here=mine.find(d=>window.DASEC&&d.id===DASEC.here),F=isOwner()?feed(1):[],bad=F.filter(x=>x.bad).length,al=alertDevs().length;
 const h=`<div class="sw-hd"><h3 style="margin:0">Security</h3>${isOwner()?`<a href="#security" class="btn ghost sm">Security center</a>`:''}</div>
 <p class="note" style="margin:0 0 6px">This device: <b>${esc(here?here.label:(window.DASEC?DASEC.label():'—'))}</b>${here?' · signed in '+esc(when(+here.first)):''}. Locations and IP addresses aren't recorded.</p>
 ${isOwner()?`<p class="note" style="margin:0 0 6px">${al?`<b style="color:#ff8a80">${al} new sign-in${al>1?'s':''} to check</b> · `:''}${F.length} money/access change${F.length===1?'':'s'} today${bad?` · <b style="color:#ff8a80">${bad} not by you</b>`:''}</p>`:''}
 <div class="sw-who">Your devices</div>${devList(mine,true)||'<p class="note">Recording this device…</p>'}
 <p class="note" style="margin:8px 0 0">Lost a phone? Sign it out here, then change your password (Sign out → Forgot password?). A password change signs out every device within about an hour.</p>`;
 if(c.dataset.h!==h){c.innerHTML=h;c.dataset.h=h}}
// Security center page (#security)
let secBox=null;
function renderPage(){const D=A();try{secBox=D.section('security',{title:'Security',kicker:'Owner check',note:'Sign-ins, money changes and team access.',owner:'secwatch'})}catch(e){return}if(!secBox||!st.devs)return;
 let h;if(!isOwner()){h=`<div class="card sw-sec"><h3 style="margin:0 0 4px">Your devices</h3>${devList(st.devs.filter(d=>d.uid===meUid()),true)||'<p class="note">No sign-ins recorded yet.</p>'}</div><p class="note">Only Konnor sees every account's sign-ins and the money-change feed.</p>`}
 else{const by={};st.devs.forEach(d=>(by[d.email]=by[d.email]||[]).push(d));const order=Object.keys(by).sort((a,b)=>(team().indexOf(a)+1||99)-(team().indexOf(b)+1||99)||a.localeCompare(b));
  h=`${alertHtml(alertDevs(),20)}
  <div class="card sw-sec"><div class="sw-hd"><h3 style="margin:0">Money &amp; access changes</h3><div class="sw-seg" role="group" aria-label="Time range"><button type="button" data-swd="1" aria-pressed="${st.feedDays<=1}">Today</button><button type="button" data-swd="7" aria-pressed="${st.feedDays===7}">7 days</button></div></div>
  <p class="note" style="margin:0 0 6px">Rates, bonuses, pay, paybacks, expenses, invoices and recruiter/HR access. Anything a money record shows from an account other than yours is flagged red.</p>${feedHtml(st.feedDays)}</div>
  <div class="card sw-sec"><h3 style="margin:0 0 2px">Devices by account</h3><p class="note" style="margin:0">Last time each phone or computer opened the app.</p>
  ${order.map(em=>`<div class="sw-who">${esc(nameOf(em))} · ${esc(roleOf(em))}</div>${devList(by[em],em===String((A().user||{}).email||'').toLowerCase())}`).join('')||'<p class="note">No sign-ins recorded yet.</p>'}</div>`}
 if(secBox.dataset.h!==h){secBox.innerHTML=h;secBox.dataset.h=h}}
function renderAll(v){const D=A();if(!D||!D.S||!D.S.loaded)return;css();start();snapshot();v=v||D.view;renderHub();if(v==='me'||document.querySelector('section[data-view="me"].on, #meBox'))renderMe();renderPage()}
function alerts(){if(!isOwner())return[];const L=alertDevs(),F=flagged(),out=[];
 L.forEach(d=>out.push({cat:'Team',html:`<strong>New sign-in:</strong> ${esc(nameOf(d.email))} on ${esc(d.label)}, ${esc(when(+d.first))}. <a href="#security">Was this you?</a>`,hot:true}));
 if(F.length)out.push({cat:'Team',html:`<strong>${F.length} money change${F.length>1?'s':''} not made by Konnor's account.</strong> <a href="#security">Review</a>`,hot:true});return out}
// ---------- actions ----------
document.addEventListener('click',async e=>{const b=e.target.closest('[data-sw],[data-swd]');if(!b)return;const D=A();
 if(b.dataset.swd){st.feedDays=+b.dataset.swd;renderPage();const n=secBox&&secBox.querySelector(`[data-swd="${b.dataset.swd}"]`);n&&n.focus();return}
 const a=b.dataset.sw,id=b.dataset.id;
 if(a==='help'){st.help=st.help===id?null:id;renderAll();const n=document.querySelector(`[data-sw="help"][data-id="${CSS.escape(id)}"]`);n&&n.focus();return}
 if(a==='ok'){if(!isOwner()||!window.DASEC)return;b.disabled=true;try{await DASEC.ack(id,(D.user||{}).email);D.toast('Marked as fine')}catch(x){D.toast('Couldn\'t save. Check your connection.');b.disabled=false}return}
 if(a==='flagok'){feed(7).filter(x=>x.bad).forEach(x=>st.flagOk.add(x.key));try{localStorage.setItem('sec:flagok',JSON.stringify([...st.flagOk].slice(-300)))}catch(x){}renderAll();D.alertsRefresh&&D.alertsRefresh();return}
 if(a==='revoke'){if(!window.DASEC||!confirm('Sign out that device? It will be signed out the next time it opens the app.'))return;b.disabled=true;try{if(await DASEC.revoke(id))D.toast('That device will be signed out');else{D.toast('Couldn\'t sign it out');b.disabled=false}}catch(x){D.toast('Couldn\'t sign it out. Check your connection.');b.disabled=false}return}
 if(a==='outhere'){if(!confirm('Sign out of D.A. Logistics on this device?'))return;try{window.DASEC?await DASEC.signOutHere():(D.user&&D.user.signOut&&D.user.signOut())}catch(x){}}});
// ---------- start ----------
function start(){if(st.started||!window.DASEC||!A()||!A().S||!A().S.loaded)return;st.started=true;st.baseUntil=performance.now()+2500;
 const own=isOwner();
 st.unsub=DASEC.watch(own,L=>{st.devs=L;const me=L.find(d=>d.id===DASEC.here);if(me&&me.revoked){try{A().toast('This device was signed out from another device')}catch(x){}DASEC.signOutHere();return}
  renderAll();try{A().alertsRefresh&&A().alertsRefresh()}catch(x){}},()=>{st.devs=st.devs||[]});
 if(own)try{A().watch('users',L=>{st.users=L},()=>{})}catch(e){}}
window.DASECW={state:st,alerts:alertDevs,flagged,feed,render:renderAll};
if(document.getElementById('hubTiles')||window.DA){(window.DA_RENDER=window.DA_RENDER||[]).push(renderAll);(window.DA_ALERTS=window.DA_ALERTS||[]).push(alerts);
 const tick=setInterval(()=>{if(st.started){clearInterval(tick);return}try{renderAll()}catch(e){}},700);setTimeout(()=>clearInterval(tick),60000)}
})();

// Team side of the driver extras (drvx.js). Reads through window.DA.
// Home: drivers live on route + tonight's leaderboard text. Drivers page: announcements (+ referral boost, Konnor only),
// availability for the next 14 days, route tips to approve, incident reports.
// Data: live/{portal} · avail/{portal} · tips/{id} · incidents/{id} · announcements/current · public/tips
(function(){
'use strict';
const D=()=>window.DA;
const X={live:{},avail:{},tips:{},incidents:{},announcements:{}};let watching=false,boostOpen=false;
const LIVE={loaded:'📦 Loaded',out:'🚚 On route',half:'⏱️ Halfway',last:'🏁 Last stops',done:'✅ Done',issue:'⚠️ Needs help'};
const INC={accident:'Car accident',injury:'Injury',dog:'Dog / animal',vehicle:'Car trouble',property:'Property damage',customer:'Customer problem',other:'Other'};
const css=`
.dxa .dxarow{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:10px 0;border-top:1px solid var(--line)}.dxa .dxarow:first-of-type{border-top:0}
.dxa .pill{display:inline-flex;align-items:center;gap:4px;font-size:12px;font-weight:700;padding:5px 10px;border-radius:99px;border:1px solid var(--line);white-space:nowrap}
.dxa .pill.hot{color:#ff8a80;border-color:rgba(255,138,128,.55);background:rgba(255,138,128,.07)}.dxa .pill.ok{color:#8fe3a8;border-color:rgba(143,227,168,.5)}
.dxa textarea,.dxa input{width:100%;box-sizing:border-box}.dxa textarea{min-height:64px}
.dxa .avg{display:grid;grid-template-columns:110px repeat(14,minmax(22px,1fr));gap:3px;font-size:11px;align-items:center;overflow-x:auto}
.dxa .avg span{text-align:center;padding:4px 0;border-radius:6px}.dxa .avg .y{background:rgba(143,227,168,.18);color:#8fe3a8}.dxa .avg .n{background:rgba(255,138,128,.14);color:#ff8a80}.dxa .avg .h{color:var(--soft);font-size:10px}
.dxa .avg .nm{text-align:left;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.dxa pre{white-space:pre-wrap;background:rgba(255,255,255,.03);border:1px solid var(--line);border-radius:12px;padding:10px;font:13px/1.45 ui-monospace,Menlo,monospace;margin:8px 0}
.dxa img.ph{max-width:100%;max-height:220px;border-radius:10px;margin-top:6px;display:block}
`;
function style(){if(document.getElementById('dxaCss'))return;const s=document.createElement('style');s.id='dxaCss';s.textContent=css;document.head.appendChild(s)}
const nameOf=id=>{const d=(D().S.drivers||[]).find(x=>x.id===id);return d?d.name:id==='own:konnor'?'Konnor':id==='own:bryan'?'Bryan':'Driver'};
const short=n=>{const w=String(n||'').trim().split(/\s+/);return w.length>1?w[0]+' '+w[w.length-1][0].toUpperCase()+'.':w[0]||''};
const tms=v=>v&&v.toMillis?v.toMillis():v&&v.seconds?v.seconds*1000:+v||0;
const ago=ms=>{const m=Math.round((Date.now()-tms(ms))/6e4);return m<1?'just now':m<60?m+' min ago':Math.round(m/60)+' h ago'};
function watch(){if(watching||!D()||!D().watch||!(D().S&&D().S.loaded))return;watching=true;
 Object.keys(X).forEach(c=>{try{D().watch(c,docs=>{const o={};(docs||[]).forEach(x=>{if(x&&x.id)o[x.id]=x});X[c]=o;try{render(D().view);D().alertsRefresh&&D().alertsRefresh()}catch(e){}})}catch(e){}})}
function card(sec,id,where){let el=document.getElementById(id);if(!el){el=document.createElement('div');el.id=id;el.className='card dxa';el.style.marginTop='16px';where==='top'?sec.prepend(el):sec.appendChild(el)}return el}

// ---- tonight's leaderboard text ----
function boardText(dt){const d=D(),day=dt||d.today(),by={};(d.S.deliveries||[]).filter(x=>x.date===day&&x.driver!==d.OWNERS&&!(d.S.drivers||[]).some(y=>y.name===x.driver&&y.status==='Blacklisted')).forEach(x=>by[x.driver]=(by[x.driver]||0)+(+x.packages||0));
 const R=Object.entries(by).filter(([,n])=>n>0).sort((a,b)=>b[1]-a[1]);if(!R.length)return'';const tot=R.reduce((a,[,n])=>a+n,0),medal=['🥇','🥈','🥉'];
 return `D.A. Logistics — ${d.nice?d.nice(day):day} 🏆\n`+R.slice(0,5).map(([n,k],i)=>`${medal[i]||(i+1)+'.'} ${short(n)} — ${k} pkgs`).join('\n')+`\nTeam total: ${tot} packages by ${R.length} driver${R.length===1?'':'s'}. Great work today! 💪`}
window.DA_DRVX={boardText,X};

function renderHome(){const sec=document.querySelector('section[data-view="home"]');if(!sec)return;const t=D().today();
 const L=Object.values(X.live).filter(x=>x.date===t).sort((a,b)=>(b.status==='issue')-(a.status==='issue')||tms(b.at)-tms(a.at));
 const el=card(sec,'dxaLive');
 el.innerHTML=`<h3 style="margin:0 0 6px">Drivers on route today</h3>${L.length?L.map(x=>`<div class="dxarow"><div><b>${D().esc(nameOf(x.driverId))}</b><div class="note" style="margin:0">${ago(x.at)}${x.left>=0?' · '+x.left+' left':''}</div></div><span class="pill${x.status==='issue'?' hot':x.status==='done'?' ok':''}">${LIVE[x.status]||x.status}</span></div>`).join(''):'<p class="note">No updates yet. Drivers tap their status on their page.</p>'}`;
 const txt=boardText(t),b=card(sec,'dxaBoard');
 b.innerHTML=`<h3 style="margin:0 0 6px">Tonight's leaderboard text</h3>${txt?`<pre id="dxaBoardTxt">${D().esc(txt)}</pre><div class="btnrow"><button type="button" class="btn sm" data-dxa="copy">Copy</button><a class="btn sm ghost" href="sms:?&body=${encodeURIComponent(txt)}">Text it</a></div>`:'<p class="note">Shows once today\'s deliveries are logged.</p>'}`}

function renderDrivers(){const sec=document.querySelector('section[data-view="drivers"]');if(!sec)return;const d=D(),t=d.today(),E=d.esc;
 // announcements
 const A=X.announcements.current||{items:[]},items=A.items||[],b=A.boost||null,a=card(sec,'dxaAnn');
 a.innerHTML=`<h3 style="margin:0 0 6px">Announcements to drivers</h3><p class="note" style="margin:0 0 8px">Shows at the top of every driver's page. Up to 5.</p>
 ${items.map(x=>`<div class="dxarow"><span>📣 ${E(x.text)}</span><button type="button" class="btn sm ghost" data-dxa="adel" data-id="${E(x.id)}">Remove</button></div>`).join('')}
 <textarea id="dxaAnnTx" maxlength="300" placeholder="e.g. Warehouse opens 30 min early Friday"></textarea><button type="button" class="btn sm" data-dxa="apost" style="margin-top:8px"${items.length>=5?' disabled':''}>Post</button>
 <div style="margin-top:12px"><b>Referral boost</b> ${b&&+b.amount>0&&(!b.until||b.until>=t)?`<span class="pill ok">+${d.money(b.amount)}${b.until?' through '+E(b.until):''}</span>`:'<span class="note">off</span>'}
 ${d.owner?(boostOpen?`<div class="grid2" style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:8px"><input type="number" id="dxaBA" min="0" max="1000" placeholder="Extra $ per hire" value="${b?+b.amount||'':''}"><input type="date" id="dxaBU" value="${b&&b.until||''}"></div><input id="dxaBN" maxlength="80" placeholder="Note (optional)" value="${E(b&&b.note||'')}" style="margin-top:8px"><div class="btnrow" style="margin-top:8px"><button type="button" class="btn sm" data-dxa="bsave">Save boost</button><button type="button" class="btn sm ghost" data-dxa="boff">Turn off</button></div>`:` <button type="button" class="btn sm ghost" data-dxa="bopen">Edit</button>`):''}</div>`;
 // availability grid
 const days=Array.from({length:14},(_,i)=>d.addDays(t,i+1)),AV=Object.values(X.avail).filter(x=>x.days&&Object.keys(x.days).some(k=>k>t));
 const g=card(sec,'dxaAvail');
 g.innerHTML=`<h3 style="margin:0 0 6px">Driver availability · next 14 days</h3>${AV.length?`<div class="avg"><span></span>${days.map(x=>`<span class="h">${x.slice(8)}</span>`).join('')}
 ${AV.map(x=>`<span class="nm">${E(short(nameOf(x.driverId)))}</span>${days.map(dd=>{const v=x.days[dd];return `<span class="${v||''}">${v==='y'?'✓':v==='n'?'✗':'·'}</span>`}).join('')}`).join('')}</div>
 <p class="note" style="margin:8px 0 0">${days.slice(0,7).map(dd=>{const n=AV.filter(x=>x.days[dd]==='y').length;return n}).reduce((a,n)=>a+n,0)} “available” taps this coming week.</p>`:'<p class="note">No one has marked days yet.</p>'}`;
 // tips
 const T=Object.values(X.tips).filter(x=>x.status==='new'),pub=card(sec,'dxaTips');
 pub.innerHTML=`<h3 style="margin:0 0 6px">Route tips to review ${T.length?`<span class="pill hot">${T.length}</span>`:''}</h3>${T.length?T.map(x=>`<div class="dxarow"><div><b>${E(nameOf(x.driverId))}</b>${x.area?' · '+E(x.area):''}<div>${E(x.text)}</div></div><div class="btnrow"><button type="button" class="btn sm" data-dxa="tok" data-id="${E(x.id)}">Publish</button><button type="button" class="btn sm ghost" data-dxa="tno" data-id="${E(x.id)}">Skip</button></div></div>`).join(''):'<p class="note">Nothing waiting. Approved tips show on every driver\'s page.</p>'}`;
 // incidents
 const I=Object.values(X.incidents).sort((a,b)=>(a.status==='open'?0:1)-(b.status==='open'?0:1)||String(b.date).localeCompare(a.date)).slice(0,20),inc=card(sec,'dxaInc');
 inc.innerHTML=`<h3 style="margin:0 0 6px">Incident reports ${I.filter(x=>x.status==='open').length?`<span class="pill hot">${I.filter(x=>x.status==='open').length} open</span>`:''}</h3>${I.length?I.map(x=>`<div class="dxarow" style="align-items:flex-start"><div style="flex:1"><b>${E(INC[x.kind]||x.kind)}</b> · ${E(nameOf(x.driverId))} · ${E(d.nice?d.nice(x.date):x.date)}<div>${E(x.note)}</div>${x.img?`<img class="ph" src="${E(x.img)}" alt="Incident photo">`:''}</div>${x.status==='open'?`<button type="button" class="btn sm" data-dxa="iok" data-id="${E(x.id)}">Resolved</button>`:'<span class="pill ok">Resolved</span>'}</div>`).join(''):'<p class="note">No incidents. 🙌</p>'}`}

function render(v){try{style();watch();if(v==='home')renderHome();if(v==='drivers')renderDrivers()}catch(e){console.error('drvx-admin',e)}}
function alerts(){const o=[],t=D().today();const I=Object.values(X.incidents).filter(x=>x.status==='open');if(I.length)o.push({cat:'Drivers',hot:true,html:`⚠️ ${I.length} open incident report${I.length>1?'s':''} — <a href="#drivers">review</a>`});
 const H=Object.values(X.live).filter(x=>x.date===t&&x.status==='issue');H.forEach(x=>o.push({cat:'Drivers',hot:true,html:`🆘 ${D().esc(nameOf(x.driverId))} tapped “Need help” on route`}));
 const T=Object.values(X.tips).filter(x=>x.status==='new').length;if(T)o.push({cat:'Drivers',hot:false,html:`💡 ${T} route tip${T>1?'s':''} to review — <a href="#drivers">open</a>`});return o}

async function publishTips(){const T=Object.values(X.tips).filter(x=>x.status==='ok').sort((a,b)=>tms(b.at)-tms(a.at)).slice(0,40).map(x=>({area:String(x.area||'').slice(0,40),text:String(x.text||'').slice(0,280),by:short(nameOf(x.driverId)).split(' ')[0]}));
 return D().save('public/tips',{json:JSON.stringify({items:T}),updatedAt:Date.now()})}
document.addEventListener('click',async ev=>{const b=ev.target.closest&&ev.target.closest('[data-dxa]');if(!b)return;const d=D(),a=b.dataset.dxa,id=b.dataset.id;
 const A=JSON.parse(JSON.stringify(X.announcements.current||{items:[]}));A.items=A.items||[];delete A.id;
 const saveA=async()=>{A.updatedAt=Date.now();A.by=(d.user&&d.user.email)||'';if('boost' in A&&A.boost===undefined)delete A.boost;X.announcements.current={...A,id:'current'};const ok=await d.save('announcements/current',A);renderDrivers();return ok};
 if(a==='copy'){const t=document.getElementById('dxaBoardTxt').textContent;try{await navigator.clipboard.writeText(t);d.toast('Copied — paste it in the group chat')}catch(e){d.toast('Long-press the text to copy')}return}
 if(a==='apost'){const tx=document.getElementById('dxaAnnTx').value.trim();if(!tx)return;if(A.items.length>=5)return d.toast('Remove one first (5 max)');A.items.unshift({id:'a'+Date.now().toString(36),text:tx.slice(0,300),at:Date.now()});if(await saveA())d.toast('Posted to every driver page');return}
 if(a==='adel'){A.items=A.items.filter(x=>x.id!==id);if(await saveA())d.toast('Removed');return}
 if(a==='bopen'){boostOpen=true;renderDrivers();return}
 if(a==='bsave'||a==='boff'){if(!d.owner)return;if(a==='boff')A.boost=null;else{const amt=Math.round(+document.getElementById('dxaBA').value||0);if(!(amt>0&&amt<=1000))return d.toast('Enter $1–$1,000');A.boost={amount:amt,until:document.getElementById('dxaBU').value||'',note:document.getElementById('dxaBN').value.trim().slice(0,80)}}
  boostOpen=false;if(await saveA())d.toast(a==='boff'?'Boost off':'Boost is live on driver pages');return}
 if(a==='tok'||a==='tno'){const x=X.tips[id];if(!x)return;const n={...x,status:a==='tok'?'ok':'no'};delete n.id;X.tips[id]={...n,id};if(await d.save('tips/'+id,n)){if(a==='tok'){await publishTips();d.toast('Published to driver pages')}}renderDrivers();return}
 if(a==='iok'){const x=X.incidents[id];if(!x)return;const n={...x,status:'resolved'};delete n.id;X.incidents[id]={...n,id};if(await d.save('incidents/'+id,n))d.toast('Marked resolved');renderDrivers();return}
});
(window.DA_RENDER=window.DA_RENDER||[]).push(render);(window.DA_ALERTS=window.DA_ALERTS||[]).push(alerts);
if(window.DA)try{render(window.DA.view)}catch(e){}
})();

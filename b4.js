// Batch 4, team side (main app). Reads through window.DA.
// Drivers page: tier board + tier chips on driver cards + training videos editor.
// Today's plan: "Running late" card. Alerts: running late (hot), recruiter leads with no update in 48h.
// Data: late/{portal}_{date} (drivers write) · public/tiers + public/videos (team writes, every driver page reads by its own driverId)
(function(){
'use strict';
const D=()=>window.DA;
const X={late:{}};let watching=false,pubBusy=false,vidEdit='',lastPub='';
const REASON={traffic:'traffic',car:'car trouble',warehouse:'warehouse delay',personal:'personal',other:'other'};
// Tier rules use the last 30 days. Change the numbers here to tune them.
const TIERS=[
 {k:'gold',n:'Gold',days:8,avg:120,fail:1,show:95,perks:['First pick of pickup times','Biggest routes first','Eligible for every bonus']},
 {k:'silver',n:'Silver',days:5,avg:90,fail:2.5,show:85,perks:['Early pick of pickup times','Bigger routes','Bonus eligible']},
 {k:'bronze',n:'Bronze',days:2,avg:60,fail:5,show:75,perks:['Steady routes','Working toward bonus perks']},
 {k:'starter',n:'Starter',days:0,avg:0,fail:100,show:0,perks:['Learning the ropes — a few clean days gets you Bronze']}];
const css=`
.b4 .b4row{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:10px 0;border-top:1px solid var(--line)}.b4 .b4row:first-of-type{border-top:0}
.b4chip{display:inline-flex;align-items:center;gap:4px;font:700 11.5px/1 Inter,sans-serif;padding:5px 9px;border-radius:99px;border:1px solid var(--line);white-space:nowrap;vertical-align:middle;margin-left:6px;letter-spacing:.02em}
.b4chip.gold{color:#1a1405;background:linear-gradient(135deg,#f4dc8a,#d4af37 55%,#b8902a);border-color:#d4af37}.b4chip.silver{color:#111;background:linear-gradient(135deg,#f2f2f2,#c9c9c9);border-color:#ddd}
.b4chip.bronze{color:#1b0f06;background:linear-gradient(135deg,#e7b48a,#b87333);border-color:#c98a55}.b4chip.starter{color:var(--soft);background:rgba(255,255,255,.04)}
.b4 .pill{display:inline-flex;align-items:center;gap:4px;font-size:12px;font-weight:700;padding:5px 10px;border-radius:99px;border:1px solid var(--line);white-space:nowrap}
.b4 .pill.hot{color:#ff8a80;border-color:rgba(255,138,128,.55);background:rgba(255,138,128,.07)}
.b4 .tcount{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;margin:8px 0 4px}.b4 .tcount div{border:1px solid var(--line);border-radius:12px;padding:8px;text-align:center}.b4 .tcount b{display:block;font:700 22px/1.1 'Space Grotesk',sans-serif}.b4 .tcount small{color:var(--soft);font-size:11.5px}
.b4 .bar{height:6px;border-radius:99px;background:rgba(255,255,255,.07);overflow:hidden;margin-top:6px}.b4 .bar i{display:block;height:100%;background:linear-gradient(90deg,#b8902a,var(--gold),#f4dc8a);border-radius:99px}
.b4 .need{font-size:12.5px;color:var(--soft);margin-top:3px}
.b4 details summary{cursor:pointer;color:var(--gold);font-weight:600;margin-top:10px}
.b4 input[type=url],.b4 input[type=text],.b4 input[type=number]{width:100%;box-sizing:border-box}
.b4 .vrow{padding:10px 0;border-top:1px solid var(--line)}.b4 .vrow:first-of-type{border-top:0}
`;
function style(){if(document.getElementById('b4Css'))return;const s=document.createElement('style');s.id='b4Css';s.textContent=css;document.head.appendChild(s)}
const tms=v=>!v?0:typeof v==='number'?v:v.toMillis?v.toMillis():v.seconds?v.seconds*1000:v.__ts?+v.__ts||Date.now():+new Date(v)||0;
const nameOf=id=>{const d=(D().S.drivers||[]).find(x=>x.id===id);return d?d.name:'A driver'};
const firstOf=n=>String(n||'').trim().split(/\s+/)[0]||'';
const clock=ms=>ms?new Date(ms).toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit',timeZone:'America/Phoenix'}):'';
const pubs=()=>D().S.pub||D().S.public||[];
const pubDoc=id=>{const x=pubs().find(p=>p.id===id);if(!x)return null;try{return JSON.parse(x.json||'{}')}catch(e){return null}};

// ---------- embed links (also used by the driver page; keep in sync with b4drv.js) ----------
function embedOf(u){u=String(u||'').trim();let m;if(!/^https:\/\//i.test(u))return null;
 if((m=u.match(/^https:\/\/(?:www\.|m\.)?youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/|embed\/|live\/)([\w-]{11})/i))||(m=u.match(/^https:\/\/youtu\.be\/([\w-]{11})/i)))return{kind:'frame',src:'https://www.youtube-nocookie.com/embed/'+m[1]+'?rel=0&playsinline=1&modestbranding=1'};
 if((m=u.match(/^https:\/\/(?:www\.)?vimeo\.com\/(?:video\/)?(\d{5,12})/i))||(m=u.match(/^https:\/\/player\.vimeo\.com\/video\/(\d{5,12})/i)))return{kind:'frame',src:'https://player.vimeo.com/video/'+m[1]};
 if((m=u.match(/^https:\/\/drive\.google\.com\/(?:file\/d\/|open\?id=)([\w-]{20,})/i)))return{kind:'frame',src:'https://drive.google.com/file/d/'+m[1]+'/preview'};
 if(/^https:\/\/[^\s"'<>]+\.(mp4|webm|mov|m4v)(\?[^\s"'<>]*)?$/i.test(u))return{kind:'video',src:u};
 return null}
window.DA_B4={embedOf};

// ---------- tiers ----------
function streakOf(d){const by={};(D().S.deliveries||[]).filter(x=>x.driver===d.name).forEach(x=>{const k=x.date;if(!by[k])by[k]={p:0,f:0};by[k].p+=+x.packages||0;by[k].f+=+x.failed||0});
 let n=0;for(const k of Object.keys(by).filter(k=>by[k].p>0).sort().reverse()){if(by[k].f>0)break;n++}return n}
const meets=(s,T)=>s.days>=T.days&&s.avg>=T.avg&&s.failRate<=T.fail&&(s.yes<3||s.showRate==null||s.showRate>=T.show);
function tierOf(d){const da=D(),from=da.addDays(da.today(),-29),s=da.scoreOf(d,from),st=streakOf(d);
 const T=TIERS.find(t=>meets(s,t))||TIERS[3],i=TIERS.indexOf(T),nx=i>0?TIERS[i-1]:null;
 const score=!s.days?0:Math.round(40*Math.min(s.avg/150,1)+30*Math.max(0,1-s.failRate/5)+20*(s.yes<3||s.showRate==null?1:s.showRate/100)+10*Math.min(s.days/12,1));
 const need=nx?[s.days<nx.days&&`Work ${nx.days}+ days in 30 (now ${s.days})`,s.avg<nx.avg&&`Average ${nx.avg}+ packages a day (now ${Math.round(s.avg)})`,s.failRate>nx.fail&&`Keep returns at ${nx.fail}% or less (now ${Math.round(s.failRate*10)/10}%)`,s.yes>=3&&s.showRate!=null&&s.showRate<nx.show&&`Show up ${nx.show}% of the days you say Yes (now ${Math.round(s.showRate)}%)`].filter(Boolean):[];
 return{tier:T.k,score,next:nx?nx.k:'',need,streak:st,days:s.days,avg:Math.round(s.avg),fail:Math.round(s.failRate*10)/10,show:s.showRate==null?null:Math.round(s.showRate)}}
const tierDrivers=()=>(D().S.drivers||[]).filter(d=>D().working(d)&&!/^a_/.test(d.id||''));
function tierMap(){const o={};tierDrivers().forEach(d=>{try{o[d.id]=tierOf(d)}catch(e){}});return o}
const chip=k=>{const T=TIERS.find(t=>t.k===k)||TIERS[3];return`<span class="b4chip ${T.k}">${T.k==='gold'?'★ ':''}${T.n}</span>`};
// Publishes only what each driver's page needs, keyed by driver id (no names).
async function publishTiers(M){if(pubBusy||!D().user)return;const json=JSON.stringify({rules:TIERS.map(t=>({k:t.k,n:t.n,days:t.days,avg:t.avg,fail:t.fail,show:t.show,perks:t.perks})),t:M});
 const cur=pubs().find(p=>p.id==='tiers');if((cur&&cur.json===json)||lastPub===json)return;pubBusy=true;try{if(await D().save('public/tiers',{json,updatedAt:Date.now()}))lastPub=json}finally{pubBusy=false}}

// ---------- watch ----------
let wTry=0;function watch(){if(watching)return;if(!D()||!D().watch||!(D().S&&D().S.loaded)||!D().user){if(wTry++<30)setTimeout(()=>{if(!watching){watch();if(watching)render(D().view)}},500);return}watching=true;
 try{D().watch('late',docs=>{const o={};(docs||[]).forEach(x=>{if(x&&x.id)o[x.id]=x});X.late=o;try{render(D().view);D().alertsRefresh&&D().alertsRefresh()}catch(e){}},()=>{watching=false})}catch(e){watching=false}}
function box(id,view){const da=D();if(da.section){try{return da.section(id,{owner:'b4'})}catch(e){}}return document.querySelector(`section[data-view="${view}"]`)}
function card(host,id){let el=document.getElementById(id);if(!el){el=document.createElement('div');el.id=id;el.className='card b4';el.style.marginTop='16px';host.appendChild(el)}return el}
const lateToday=()=>{const t=D().today();return Object.values(X.late).filter(x=>x.date===t).sort((a,b)=>(+b.mins||0)-(+a.mins||0))};

function renderToday(){const host=box('today','home');if(!host)return;const L=lateToday(),E=D().esc;let el=document.getElementById('b4Late');
 if(!L.length){if(el)el.remove();return}el=card(host,'b4Late');
 el.innerHTML=`<h3 style="margin:0 0 6px">Running late today <span class="pill hot">${L.length}</span></h3>${L.map(x=>{const d=(D().S.drivers||[]).find(q=>q.id===x.driverId),ph=d&&d.phone?String(d.phone).replace(/\D/g,''):'';
  return`<div class="b4row"><div><b>${E(nameOf(x.driverId))}</b> · ~${+x.mins>=60?'60+':+x.mins} min${x.reason?' ('+E(REASON[x.reason]||x.reason)+')':''}<div class="note" style="margin:0">Sent ${E(clock(tms(x.at)))}${x.note?' · “'+E(x.note)+'”':''}</div></div>${ph?`<a class="btn sm ghost" href="tel:${E(ph)}">Call</a>`:''}</div>`}).join('')}`}

function renderDrivers(){const host=box('drivers','drivers');if(!host)return;const da=D(),E=da.esc,M=tierMap();
 // chips on driver cards
 document.querySelectorAll('#driverCards a.dl[href^="#driver/"]').forEach(a=>{const id=decodeURIComponent(a.getAttribute('href').slice(8)),t=M[id];const h=a.parentElement;const old=h.querySelector('.b4chip');
  if(!t){if(old)old.remove();return}if(old&&old.dataset.t===t.tier)return;if(old)old.remove();h.insertAdjacentHTML('beforeend',chip(t.tier));h.lastElementChild.dataset.t=t.tier});
 // tier board
 const rows=tierDrivers().map(d=>({d,t:M[d.id]})).filter(x=>x.t).sort((a,b)=>TIERS.findIndex(t=>t.k===a.t.tier)-TIERS.findIndex(t=>t.k===b.t.tier)||b.t.score-a.t.score);
 const cnt=k=>rows.filter(x=>x.t.tier===k).length,tb=card(host,'b4Tiers');
 tb.innerHTML=`<h3 style="margin:0 0 4px">Driver tiers</h3><p class="note" style="margin:0">Last 30 days. Updates by itself and shows on each driver's page.</p>
 <div class="tcount">${TIERS.map(t=>`<div><b>${cnt(t.k)}</b><small>${t.n}</small></div>`).join('')}</div>
 ${rows.length?rows.map(({d,t})=>`<div class="b4row" style="align-items:flex-start"><div style="flex:1;min-width:0"><a href="#driver/${encodeURIComponent(d.id)}"><b>${E(d.name)}</b></a>${chip(t.tier)}
  <div class="note" style="margin:2px 0 0">${t.avg}/day · ${t.fail}% returned${t.show!=null?' · '+t.show+'% show-up':''} · ${t.days} days${t.streak?' · '+t.streak+'-day clean streak':''}</div>
  <div class="bar" aria-label="Score ${t.score} of 100"><i style="width:${t.score}%"></i></div>${t.need.length?`<div class="need">Next (${E((TIERS.find(x=>x.k===t.next)||{}).n||'')}): ${E(t.need[0])}</div>`:''}</div><b style="font-family:'Space Grotesk',sans-serif">${t.score}</b></div>`).join(''):'<p class="note">No active drivers yet.</p>'}
 <details><summary>How tiers work</summary>${TIERS.slice(0,3).map(t=>`<p style="margin:8px 0 0">${chip(t.k)} ${t.days}+ days in 30 · ${t.avg}+ packages a day · returns ${t.fail}% or less · show up ${t.show}%+<br><span class="note">${E(t.perks.join(' · '))}</span></p>`).join('')}</details>`;
 publishTiers(M);
 // training videos
 const L=(window.DA_ONBOARD&&window.DA_ONBOARD.lessons)||[],V=pubDoc('videos')||{},vb=card(host,'b4Vids');
 vb.innerHTML=`<h3 style="margin:0 0 4px">Training videos</h3><p class="note" style="margin:0 0 6px">Paste a YouTube, Vimeo, Google Drive or .mp4 link. It plays inside that lesson on every driver's page.</p>
 ${L.length?L.map(l=>{const v=V[l.id],ed=vidEdit===l.id;return`<div class="vrow"><div class="row" style="justify-content:space-between;gap:8px;align-items:center;display:flex"><div style="min-width:0"><b>${E(l.title)}</b><div class="note" style="margin:0">${v?'▶ '+E(v.title||'Video')+(v.mins?' · '+E(v.mins)+' min':''):'No video yet'}</div></div>
  <button type="button" class="btn sm ${v?'ghost':''}" style="flex-shrink:0" data-b4="vopen" data-id="${E(l.id)}">${v?'Change':'Add video'}</button></div>
  ${ed?`<div style="margin-top:8px;display:grid;gap:8px"><input type="url" id="b4VU" placeholder="https://youtu.be/…" value="${E(v&&v.url||'')}" inputmode="url"><div style="display:grid;grid-template-columns:2fr 1fr;gap:8px"><input type="text" id="b4VT" maxlength="60" placeholder="Title (optional)" value="${E(v&&v.title||'')}"><input type="number" id="b4VM" min="1" max="30" placeholder="Min" value="${v&&v.mins||''}"></div>
  <div class="btnrow"><button type="button" class="btn sm" data-b4="vsave" data-id="${E(l.id)}">Save</button>${v?`<button type="button" class="btn sm ghost" data-b4="vdel" data-id="${E(l.id)}">Remove</button>`:''}<button type="button" class="btn sm ghost" data-b4="vcancel">Cancel</button></div><p class="note" id="b4VMsg" role="status" style="margin:0"></p></div>`:''}</div>`}).join(''):'<p class="note">The training lessons haven\'t loaded.</p>'}`}

function render(v){try{style();watch();if(v==='home')renderToday();if(v==='drivers')renderDrivers()}catch(e){console.error('b4',e)}}
function alerts(){const o=[],da=D(),E=da.esc;
 lateToday().forEach(x=>o.push({cat:'Drivers',hot:true,html:`⏰ <strong>${E(nameOf(x.driverId))}</strong> is running ~${+x.mins>=60?'60+':+x.mins} min late${x.reason?' ('+E(REASON[x.reason]||x.reason)+')':''}. <a href="#today">Today's plan</a>`}));
 const cut=Date.now()-48*36e5;
 (da.S.leads||[]).filter(l=>['contacted','interview'].includes(l.stage)&&tms(l.updatedAt)&&tms(l.updatedAt)<cut).forEach(l=>{const ap=(da.S.applications||[]).find(a=>a.id===l.id);const days=Math.floor((Date.now()-tms(l.updatedAt))/864e5);
  o.push({cat:'Team',hot:false,html:`<strong>${E(firstOf(l.recruiterName)||'A recruiter')}</strong> hasn't updated ${ap?'<strong>'+E(ap.name||'an applicant')+'</strong>':'a lead'} in ${days} days. <a href="#apps">Open hiring</a>`})});
 return o}

document.addEventListener('click',async ev=>{const b=ev.target.closest&&ev.target.closest('[data-b4]');if(!b)return;const da=D(),a=b.dataset.b4,id=b.dataset.id;
 if(a==='vopen'){vidEdit=vidEdit===id?'':id;renderDrivers();const u=document.getElementById('b4VU');u&&u.focus();return}
 if(a==='vcancel'){vidEdit='';renderDrivers();return}
 if(a==='vsave'||a==='vdel'){const V={...(pubDoc('videos')||{})},msg=document.getElementById('b4VMsg');
  if(a==='vdel')delete V[id];else{const url=document.getElementById('b4VU').value.trim(),title=document.getElementById('b4VT').value.trim().slice(0,60),mins=Math.round(+document.getElementById('b4VM').value||0);
   if(!embedOf(url)){if(msg)msg.textContent='Use a YouTube, Vimeo, Google Drive or .mp4 link that starts with https://';return}
   V[id]={url,title,...(mins>0&&mins<=30?{mins}:{})}}
  if(await da.save('public/videos',{json:JSON.stringify(V),updatedAt:Date.now()})){vidEdit='';da.toast(a==='vdel'?'Video removed':'Video saved. Drivers see it in that lesson.')}renderDrivers();return}
});
(window.DA_RENDER=window.DA_RENDER||[]).push(render);(window.DA_ALERTS=window.DA_ALERTS||[]).push(alerts);
})();

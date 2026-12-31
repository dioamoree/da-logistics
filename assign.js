// Assign packages: a fast, one-handed mini dashboard for handing today's packages to drivers.
// Same data as the warehouse scanner: intake/<date>.pk[tracking] = {at,by,d,as,aby,num}. Every action is one merge write.
// Modes: Scan to driver (camera stays open), Tap to assign (multi-select, number ranges, move), Split in order (consecutive number blocks
// per driver so they grab boxes in order), By number ranges (pkgs.js ranges docs).
// "Not picked up by us": a package or number we never took from the warehouse. Not our responsibility, so it's left out of
// missing/gap alerts, cases and counts. Stored as pk[tracking].np=true, or for a number-only gap intake/<date>.nopick[num]={np,at,by}.
(function(){'use strict';
const FS='https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
const A=()=>window.DA,S=()=>window.DA.S,E=s=>window.DA.esc(String(s==null?'':s));
const OWN={'own:konnor':'Konnor Cleveland'};
const me=()=>{const u=A().user;return (u&&u.email)||''},myOwn=()=>'own:konnor';
const today=()=>A().today();
const $=s=>document.querySelector(s);
const st={started:false,sel:'',mode:'scan',src:'un',pick:new Set(),cam:null,camBusy:false,last:{t:'',at:0},undo:null,ask:null,ranges:[],split:{},q:'',pickOpen:false,shell:false,sig:'',more:false,dt:''};
try{st.sel=localStorage.getItem('as:drv')||'';st.mode=localStorage.getItem('as:mode')||'scan'}catch(e){}
if(!['scan','tap','split','ranges'].includes(st.mode))st.mode='scan';

function dName(id){if(!id)return'';if(OWN[id])return OWN[id];const d=S().drivers.find(x=>x.id===id);return d?d.name:'Unknown driver'}
const dFirst=id=>dName(id).split(' ')[0]||'?';
const dayDoc=dt=>S().intake.find(x=>x.id===dt);
function intakeOf(dt){const r=dayDoc(dt),o={};if(r&&r.pk)for(const [t,v] of Object.entries(r.pk))if(v)o[t]=v;return o}
const isUn=v=>v&&!v.d&&!v.np;
function npNums(dt){const r=dayDoc(dt),o={};if(r&&r.nopick)for(const [n,v] of Object.entries(r.nopick))if(v&&v.np)o[n]=v;return o}
// True when a tracking number or a handwritten number was marked "Not picked up by us" on that day.
function isNP(x,dt){dt=dt||today();x=String(x||'').replace(/^#/,'').trim().toUpperCase();if(!x)return false;const IN=intakeOf(dt);
 if(IN[x])return !!IN[x].np;if(/^[0-9]{1,6}$/.test(x)){if(npNums(dt)[x])return true;return Object.values(IN).some(v=>v.np&&String(v.num)===x)}return false}
const label=(t,v)=>v&&v.num?'#'+v.num:'…'+String(t).slice(-6);
const pk12=p=>{if(!p)return'';const [h,m]=String(p).split(':').map(Number);if(isNaN(h))return'';return (h%12||12)+(m?':'+String(m).padStart(2,'0'):'')+(h<12?' AM':' PM')};
async function merge(path,v){const D=A();if(D.merge)return D.merge(path,v);const m=await import(FS);await m.setDoc(m.doc(m.getFirestore(),path),v,{merge:true});return true}

// Drivers shown as chips: everyone who said yes for today (by pickup time), anyone already holding packages today, Konnor.
const bl=id=>(S().drivers||[]).some(d=>d.id===id&&d.status==='Blacklisted');
function drivers(dt){const IN=intakeOf(dt),sch=(S().schedule||[]).filter(x=>x.date===dt),yes={};
 // Blacklisted drivers are never offered work; one still holding packages today shows last so they can be moved off.
 sch.forEach(x=>{if(x.reply==='yes'&&x.driverId&&!bl(x.driverId))yes[x.driverId]=x.pickup||''});
 const has=new Set(Object.values(IN).map(v=>v.d).filter(Boolean)),ids=new Set([...Object.keys(yes),...has]);
 if(st.sel&&!bl(st.sel))ids.add(st.sel);
 const L=[...ids].filter(id=>!OWN[id]&&S().drivers.some(d=>d.id===id)).map(id=>({id,pickup:yes[id]||'',yes:id in yes}));
 L.sort((a,b)=>(bl(a.id)-bl(b.id))||(b.yes-a.yes)||(a.pickup||'99').localeCompare(b.pickup||'99')||dName(a.id).localeCompare(dName(b.id)));
 L.push({id:myOwn(),pickup:'',own:1});return L}
function others(dt){const shown=new Set(drivers(dt).map(x=>x.id)),w=A().working||(()=>true);
 return S().drivers.filter(d=>w(d)&&d.status!=='Applicant'&&!shown.has(d.id)).sort((a,b)=>a.name.localeCompare(b.name))}
// Usual load: average packages per worked day over the last 14 days (deliveries log), so the bar shows how full each driver is.
function usual(id){const n=dName(id),from=A().addDays(today(),-14),R=(S().deliveries||[]).filter(x=>x.driver===n&&x.date>=from&&x.date<today());
 const days=new Set(R.map(x=>x.date)).size;return days?Math.round(R.reduce((a,x)=>a+(+x.packages||0),0)/days):0}

// ---------- ranges (same docs pkgs.js uses: ranges/<date> and ranges/default)
function rangesFor(dt){const r={},add=(doc,def)=>{if(doc&&doc.r)Object.entries(doc.r).forEach(([d,L])=>{if(!r[d])r[d]=(Array.isArray(L)?L:[L]).filter(x=>x&&x.a!=null&&x.b!=null).map(x=>({a:+x.a,b:+x.b,def}))})};
 add(st.ranges.find(x=>x.id===dt),0);add(st.ranges.find(x=>x.id==='default'),1);return r}
function rangeOwner(n,dt){n=+n;const R=rangesFor(dt);for(const [d,L] of Object.entries(R))for(const x of L)if(n>=x.a&&n<=x.b)return d;return null}
function rangePlan(dt){const IN=intakeOf(dt),plan={},none=[];Object.entries(IN).forEach(([t,v])=>{if(!isUn(v))return;const d=v.num?rangeOwner(v.num,dt):null;if(d)(plan[d]=plan[d]||[]).push(t);else none.push(t)});return{plan,none}}

// ---------- writes (one merge per action; undo puts the old values back)
async function write(dt,patch){try{await merge('intake/'+dt,{date:dt,...patch});return true}catch(e){bad('Not saved. Check your connection.');return false}}
function snap(IN,ts){const p={};ts.forEach(t=>{p[t]=IN[t]?{...IN[t]}:null});return p}
function setUndo(dt,prev,msg,verb,nprev,sprev){st.undo={dt,prev,nprev:nprev||null,sprev:sprev||null,at:Date.now(),msg,verb}}
async function assignMany(ts,drv,how){const dt=today(),IN=intakeOf(dt),now=Date.now(),pk={};
 ts=[...new Set(ts)].filter(t=>!(IN[t]&&IN[t].d===drv&&!IN[t].np));if(!ts.length){flash('dup','Already '+dFirst(drv)+'\'s');return 0}
 const prev=snap(IN,ts);ts.forEach(t=>{pk[t]={...(IN[t]||{at:now,by:me()}),d:drv,as:now,aby:me(),np:null}});
 if(!await write(dt,{pk}))return 0;
 const one=ts.length===1?label(ts[0],IN[ts[0]]):'';setUndo(dt,prev,one||ts.length+' packages','assigned');
 beep(true);const n=countFor(drv,dt,pk);flash('ok',(one?one+' → '+dFirst(drv):(how==='move'?'Moved ':'')+ts.length+' → '+dFirst(drv))+' · '+n);
 ts.forEach(t=>st.pick.delete(t));render(true);return ts.length}
function countFor(drv,dt,extra){const IN={...intakeOf(dt),...(extra||{})};return Object.values(IN).filter(v=>v&&v.d===drv&&!v.np).length}
// Not picked up by us: tracking numbers (from today's intake) and/or bare handwritten numbers (gaps).
async function notPickedUp(xs,opt){xs=(Array.isArray(xs)?xs:[xs]).map(x=>String(x||'').replace(/^#/,'').trim().toUpperCase()).filter(Boolean);const dt=(opt&&opt.dt)||today(),IN=intakeOf(dt),now=Date.now(),pk={},np={},prev={},nprev={};
 xs.forEach(x=>{if(IN[x]){prev[x]={...IN[x]};pk[x]={...IN[x],np:true,npAt:now,npBy:me(),d:''};return}
  const hit=Object.entries(IN).find(([t,v])=>/^[0-9]{1,6}$/.test(x)&&String(v.num)===x);
  if(hit){prev[hit[0]]={...hit[1]};pk[hit[0]]={...hit[1],np:true,npAt:now,npBy:me(),d:''};return}
  if(/^[0-9]{1,6}$/.test(x)){nprev[x]=npNums(dt)[x]||null;np[x]={np:true,at:now,by:me()};return}
  prev[x]=null;pk[x]={at:now,by:me(),d:'',np:true,npAt:now,npBy:me()}});
 const n=Object.keys(pk).length+Object.keys(np).length;if(!n)return 0;
 if(!await write(dt,{...(Object.keys(pk).length?{pk}:{}),...(Object.keys(np).length?{nopick:np}:{})}))return 0;
 setUndo(dt,prev,n===1?(xs[0].length<=6?'#'+xs[0]:'…'+xs[0].slice(-6)):n+' packages','marked not picked up by us',nprev);
 Object.keys(pk).forEach(t=>st.pick.delete(t));beep(true);flash('np',n===1?`${n===1&&xs[0].length<=6?'#'+xs[0]:label(Object.keys(pk)[0],pk[Object.keys(pk)[0]])} · Not picked up by us`:`${n} · Not picked up by us`);render(true);return n}
// Take packages off a driver's list: back to Unassigned (keeps at/num), and off that driver's load-out scans for the day.
async function removeFromDriver(ts,opt){ts=(Array.isArray(ts)?ts:[ts]).map(t=>String(t||'').trim().toUpperCase()).filter(Boolean);const dt=(opt&&opt.dt)||today(),IN=intakeOf(dt),now=Date.now(),pk={},prev={},by={};
 ts.forEach(t=>{const v=IN[t];if(!v||!v.d)return;prev[t]={...v};pk[t]={...v,d:'',as:null,aby:null,rmBy:me(),rmAt:now};(by[v.d]=by[v.d]||new Set()).add(t)});
 const n=Object.keys(pk).length;if(!n){flash('dup','Not on a driver\'s list');return 0}
 const sprev={},snew={};Object.entries(by).forEach(([d,set])=>{(S().scans||[]).filter(x=>x.driverId===d&&x.date===dt).forEach(sc=>{const items=(sc.items||[]).filter(i=>!set.has(i.t));if(items.length===(sc.items||[]).length)return;sprev[sc.id]={items:sc.items||[],count:(sc.items||[]).length};snew[sc.id]={items,count:items.length}})});
 if(!await write(dt,{pk}))return 0;
 for(const [id,v] of Object.entries(snew)){try{await merge('scans/'+id,v)}catch(e){bad('Removed from the list, but the driver\'s scans couldn\'t be updated.')}}
 const ds=Object.keys(by),one=n===1?label(Object.keys(pk)[0],prev[Object.keys(pk)[0]]):n+' packages';
 setUndo(dt,prev,one,'removed from '+(ds.length===1?dFirst(ds[0]):'drivers'),null,Object.keys(sprev).length?sprev:null);
 Object.keys(pk).forEach(t=>st.pick.delete(t));beep(true);flash('dup',one+' removed from '+(ds.length===1?dFirst(ds[0]):'their drivers')+' · back to Unassigned');render(true);return n}
async function restoreNP(ts){const dt=today(),IN=intakeOf(dt),pk={},prev={};ts.forEach(t=>{if(IN[t]&&IN[t].np){prev[t]={...IN[t]};pk[t]={...IN[t],np:null,npAt:null,npBy:null}}});
 const n=Object.keys(pk).length;if(!n)return 0;if(!await write(dt,{pk}))return 0;setUndo(dt,prev,n===1?label(ts[0],IN[ts[0]]):n+' packages','put back');ts.forEach(t=>st.pick.delete(t));beep(true);flash('ok',`${n} back to unassigned`);render(true);return n}
// Full-screen pick list (picklist.js): same list, same shared grabbed checks.
function pickItems(dt){const IN=intakeOf(dt);return Object.entries(IN).filter(([t,v])=>st.src==='un'?isUn(v):st.src==='np'?v.np:(v.d===st.src&&!v.np)).sort((a,b)=>{const x=a[1].num,y=b[1].num;return (x&&y)?(+x-+y)||a[0].localeCompare(b[0]):x?-1:y?1:a[0].localeCompare(b[0])}).map(([t,v])=>({t,num:v.num||'',done:!!v.g}))}
function openPick(){if(!window.DAPICK){bad('Full screen is still loading. Try again.');return}const dt=today(),drv=st.src!=='un'&&st.src!=='np';
 const nums=pickItems(dt).map(x=>x.num).filter(Boolean);st.pickOpen=true;
 DAPICK.open({title:drv?dName(st.src)+'\'s packages':st.src==='np'?'Not picked up by us':'Unassigned packages',subtitle:nums.length?runsC(nums):'',items:pickItems(dt),onToggle:(t,done)=>{setGrab([t],!!done,dt)}})}
async function setGrab(ts,on,dt){dt=dt||today();const pk={};ts.forEach(t=>{pk[t]={g:on?{at:Date.now(),by:me()}:null}});if(!await write(dt,{pk}))return false;render(true);return true}
async function undo(){const u=st.undo;if(!u)return false;if(Date.now()-u.at>10000){st.undo=null;render(true);return false}
 const patch={},K=['d','as','aby','np','npAt','npBy','rmBy','rmAt'];if(Object.keys(u.prev).length){patch.pk={};Object.entries(u.prev).forEach(([t,v])=>{if(!v){patch.pk[t]=null;return}const o={...v};K.forEach(k=>{if(!(k in o))o[k]=null});patch.pk[t]=o})}if(u.nprev&&Object.keys(u.nprev).length)patch.nopick=u.nprev;
 if(Object.keys(patch).length&&!await write(u.dt,patch))return false;if(u.sprev)for(const [id,v] of Object.entries(u.sprev)){try{await merge('scans/'+id,v)}catch(e){bad('Not saved. Check your connection.');return false}}st.undo=null;beep(true);flash('dup','Undone: '+u.msg);render(true);return true}

// ---------- list for the client ("this is what we currently have"). No driver names, notes or house info.
const SCOPES={onhand:'On hand now',wh:'In warehouse only',all:'All received'};
function clientList(scope,dt){scope=SCOPES[scope]?scope:'onhand';dt=dt||today();const IN=intakeOf(dt),U={};(S().undeliv||[]).forEach(u=>{if(u&&u.tracking)U[u.tracking]=u});
 const L=Object.entries(IN).filter(([t,v])=>{if(v.np)return false;const u=U[t],st2=u&&(u.status||'open');
  if(scope==='all')return true;
  if(scope==='wh')return !v.d||st2==='returned';
  return !(st2==='redelivered'||st2==='resolved')})
  .sort((a,b)=>{const x=a[1].num,y=b[1].num;return (x&&y)?(+x-+y)||a[0].localeCompare(b[0]):x?-1:y?1:a[0].localeCompare(b[0])});
 const day=new Date(dt+'T12:00:00').toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric',year:'numeric'}),
  now=new Date().toLocaleTimeString('en-US',{timeZone:'America/Phoenix',hour:'numeric',minute:'2-digit'}),
  head=scope==='wh'?'Packages in our warehouse':scope==='all'?'Packages received':'Packages on hand',
  lines=L.map(([t,v])=>t+(v.num?' · #'+v.num:'')),
  text=`D.A. Logistics — ${head}\n${day}${dt===today()?' · '+now:''}\nTotal: ${L.length}\n\n${lines.join('\n')}`,
  tm=v=>v?new Date(v).toLocaleString('en-US',{timeZone:'America/Phoenix',year:'numeric',month:'2-digit',day:'2-digit',hour:'numeric',minute:'2-digit'}).replace(',',''):'',
  csv='tracking,number,received\n'+L.map(([t,v])=>[t,v.num||'',tm(v.at)].map(x=>/[",\n]/.test(x)?'"'+String(x).replace(/"/g,'""')+'"':x).join(',')).join('\n');
 return{scope,dt,n:L.length,text,lines,csv}}
async function copyText(text){try{if(navigator.clipboard&&window.isSecureContext!==false){await navigator.clipboard.writeText(text);return true}}catch(e){}
 try{const ta=document.createElement('textarea');ta.value=text;ta.setAttribute('readonly','');ta.style.cssText='position:fixed;top:0;left:0;opacity:0;font-size:16px';document.body.appendChild(ta);ta.select();ta.setSelectionRange(0,text.length);const ok=document.execCommand('copy');ta.remove();return ok}catch(e){return false}}
async function copyList(scope,dt){const r=clientList(scope,dt);const ok=await copyText(r.text);const m=ok?`Copied ${r.n} ${r.n===1?'package':'packages'}`:'Couldn\'t copy. Use Share or Download instead.';try{A().toast(m)}catch(e){}flash(ok?'ok':'bad',m);return ok?r.text:''}
async function shareList(scope,dt){const r=clientList(scope,dt);if(navigator.share){try{await navigator.share({title:'D.A. Logistics packages',text:r.text});return true}catch(e){if(e&&e.name==='AbortError')return false}}return !!await copyList(scope,dt)}
function csvList(scope,dt){const r=clientList(scope,dt),a=document.createElement('a'),url=URL.createObjectURL(new Blob([r.csv],{type:'text/csv'}));a.href=url;a.download=`DA-Logistics-packages-${r.dt}.csv`;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),4000);return r.csv}
st.cl={open:false,scope:'onhand',dt:''};
function copyHtml(){const c=st.cl,dt=c.dt||today(),r=clientList(c.scope,dt),more=r.n-10;
 return`<div class="ascard ascopy"><div class="asrow" style="justify-content:space-between"><h3 style="margin:0">Copy list for client</h3><button type="button" class="asbtn" data-ascl="x" aria-label="Close">Close</button></div>
 <div class="assrc" style="margin:10px 0 8px">${Object.entries(SCOPES).map(([k,l])=>`<button type="button" data-ascl="${k}" aria-pressed="${c.scope===k}">${l}</button>`).join('')}</div>
 <div class="asrow"><label for="asClDt" class="asnote" style="margin:0">Day</label><input type="date" class="asin" id="asClDt" value="${E(dt)}" style="flex:1;width:auto"></div>
 <pre class="aspre" id="asClPre">${E(r.text.split('\n').slice(0,4+Math.min(10,r.n)).join('\n'))}${more>0?`\n… and ${more} more`:''}</pre>
 <div class="asrow"><button type="button" class="asbtn gold" data-ascl="copy" style="flex:1">Copy ${r.n}</button><button type="button" class="asbtn" data-ascl="share">Share</button><button type="button" class="asbtn" data-ascl="csv">.csv</button></div></div>`}

// ---------- scan to driver
async function code(t){t=String(t||'').toUpperCase().replace(/[^A-Z0-9-]/g,'');const now=Date.now();
 // The driver's own QR code (drvcode.js): pick that driver, then every package scanned goes to them
 if(window.DA_DRVCODE&&DA_DRVCODE.is(t)){if(t===st.last.t&&now-st.last.at<2500)return;st.last={t,at:now};const d=DA_DRVCODE.find(t,S().drivers);
  if(!d||!A().working(d)||bl(d.id)){beep(false);flash('bad',d?dFirst(d.id)+' isn\'t an active driver':'That driver code isn\'t in your team');return}
  st.sel=d.id;st.ask=null;try{localStorage.setItem('as:drv',d.id)}catch(x){}beep(true);render(true);flash('ok',dFirst(d.id)+' is ready. Now scan their packages');return}
 if(t.length<6||t.length>40){beep(false);flash('bad','That didn\'t look like a tracking number');return}
 if(t===st.last.t&&now-st.last.at<2500)return;st.last={t,at:now};
 if(!st.sel){beep(false);flash('bad','Scan the driver\'s code first, or tap their name');return}
 const cur=intakeOf(today())[t];
 if(cur&&cur.d===st.sel&&!cur.np){beep(false);flash('dup','Already '+dFirst(st.sel)+'\'s: '+label(t,cur));return}
 if(cur&&cur.d&&!cur.np){beep(false);st.ask={t,from:cur.d,to:st.sel,at:now};flash('dup',label(t,cur)+' is '+dFirst(cur.d)+'\'s');render(true);return}
 await assignMany([t],st.sel,'scan')}
async function startCam(){if(st.cam||st.camBusy)return;const box=$('#asCam');if(!box||!window.DAScan)return;st.camBusy=true;const m=$('#asCamMsg');if(m)m.textContent='Starting camera…';
 try{st.cam=await window.DAScan.start(box,{onCode:t=>code(t),onNoTrack:()=>{beep(false);flash('bad','No tracking number in that code. Try the barcode.')}});if(m)m.textContent='';
  const tb=$('#asTorch');if(tb&&st.cam.hasTorch)tb.hidden=false}
 catch(x){st.cam=null;if(m)m.textContent=/Permission|NotAllowed/i.test(String(x&&(x.name||x.message||x)))?'Camera is blocked. Allow camera access, or type the number below.':'The camera didn\'t start. Type the number below.'}
 st.camBusy=false;if(!onView()||st.mode!=='scan')stopCam()}
async function stopCam(){const c=st.cam;st.cam=null;if(c)try{await c.stop()}catch(e){}const tb=$('#asTorch');if(tb){tb.hidden=true;tb.classList.remove('on')}}

// ---------- feedback
function beep(ok){try{navigator.vibrate&&navigator.vibrate(ok?50:[40,60,40])}catch(x){}try{const C=window.AudioContext||window.webkitAudioContext;if(!C)return;const c=beep.c||(beep.c=new C()),o=c.createOscillator(),g=c.createGain();o.frequency.value=ok?1320:330;g.gain.value=.08;o.connect(g);g.connect(c.destination);o.start();o.stop(c.currentTime+(ok?.09:.18))}catch(x){}}
function flash(kind,msg){const f=$('#asFlash');if(!f){try{A().toast(msg)}catch(e){}return}f.className='asflash '+kind;f.textContent=msg;f.hidden=false;clearTimeout(flash.tm);flash.tm=setTimeout(()=>{f.hidden=true},kind==='ok'||kind==='np'?2200:3500)}
const bad=m=>{beep(false);flash('bad',m)};

// ---------- view
const onView=()=>A()&&A().view==='assign';
const CSS=`
.as{--g:#d4af37;--g2:#f3d77a}
.as .aschips{position:sticky;top:calc(env(safe-area-inset-top) + 58px);z-index:4;margin:0 -16px 10px;padding:10px 16px;background:rgba(11,11,11,.96);border-bottom:1px solid rgba(212,175,55,.18);display:flex;gap:8px;overflow-x:auto;scrollbar-width:none;-webkit-overflow-scrolling:touch}
.as .aschips::-webkit-scrollbar{display:none}
.as .asc{flex:0 0 auto;min-width:96px;min-height:64px;padding:8px 12px;border-radius:16px;border:1px solid #2b2b2b;background:#151515;color:#f5f1e6;text-align:left;display:flex;flex-direction:column;justify-content:center;gap:2px;cursor:pointer;transition:transform .12s,border-color .15s,box-shadow .15s}
.as .asc:active{transform:scale(.97)}
.as .asc b{font-size:17px;line-height:1.1}.as .asc small{font-size:13px;color:#a8a29a;line-height:1.2}
.as .asc .n{font:700 20px/1 'Space Grotesk',Inter,sans-serif;color:var(--g2)}
.as .asc[aria-pressed="true"]{border-color:var(--g);box-shadow:0 0 0 2px rgba(212,175,55,.45),0 0 22px rgba(212,175,55,.28);background:linear-gradient(180deg,rgba(212,175,55,.16),rgba(212,175,55,.04))}
.as .asc.un{border-style:dashed}.as .asc.un .n{color:#f0a24a}.as .asc.add{min-width:64px;align-items:center;color:var(--g2)}
.as .asbar{height:5px;border-radius:9px;background:#262626;overflow:hidden;margin-top:3px}.as .asbar i{display:block;height:100%;background:linear-gradient(90deg,#b8901f,var(--g2));transform-origin:left}
.as .asbar.over i{background:linear-gradient(90deg,#d97a2b,#f0a24a)}
.as .asmodes{display:grid;grid-template-columns:repeat(4,1fr);gap:6px;margin:0 0 12px;padding:4px;border-radius:16px;background:#121212;border:1px solid #262626}
.as .asmodes button{min-height:48px;border-radius:12px;border:0;background:transparent;color:#cfc8bb;font-weight:600;font-size:14px;line-height:1.15;padding:2px 4px;cursor:pointer}
.as .asblk{margin:0 0 8px;padding:10px 12px;border-radius:12px;border:1px solid rgba(212,175,55,.45);background:rgba(212,175,55,.07);font-size:16px}.as .asblk b{color:var(--g2)}
.as .assp{display:flex;align-items:center;gap:8px;min-height:52px;padding:4px 10px;border-radius:12px;background:#181818;margin:0 0 6px}.as .assp>span{flex:1;min-width:0;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.as .assp button{width:44px;height:44px;border-radius:12px;border:1px solid #333;background:#151515;color:#f1e9d6;font-size:20px;flex:0 0 auto}.as .assp input{width:64px;min-height:44px;text-align:center;font-size:17px;border-radius:10px;border:1px solid #333;background:#0f0f0f;color:#fff}
.as .asblks{display:flex;flex-direction:column;gap:6px;margin:10px 0 12px}.as .asblks div{padding:10px 12px;border-radius:12px;background:#181818;font-size:16px}.as .asblks small{display:block;color:#a8a29a;font-size:13px;margin-top:2px}
.as .asmodes button[aria-pressed="true"]{background:linear-gradient(180deg,#e3c25a,#b8901f);color:#111}
.as .ascard{position:relative;border:1px solid #262626;background:#131313;border-radius:18px;padding:14px;margin:0 0 12px}
.as .ascam{position:relative;border-radius:16px;overflow:hidden;background:#000;aspect-ratio:4/3;max-height:46vh;width:100%}
.as .ascam video,.as .ascam>div{width:100%!important;height:100%!important;object-fit:cover}
.as .astorch{position:absolute;right:24px;top:24px;width:48px;height:48px;border-radius:50%;border:1px solid rgba(212,175,55,.5);background:rgba(0,0,0,.6);color:#f5f5f5;font-size:20px}
.as .astorch.on{background:var(--g);color:#111}
.as .asflash{position:sticky;top:calc(env(safe-area-inset-top) + 146px);z-index:3;margin:0 0 10px;padding:14px 16px;border-radius:16px;font:700 22px/1.2 'Space Grotesk',Inter,sans-serif;text-align:center;border:1px solid}
.as .asflash.ok{background:rgba(212,175,55,.14);border-color:rgba(212,175,55,.6);color:var(--g2)}
.as .asflash.dup{background:rgba(240,162,74,.12);border-color:rgba(240,162,74,.55);color:#f3c07a}
.as .asflash.bad{background:rgba(229,83,75,.12);border-color:rgba(229,83,75,.55);color:#ff9a92}
.as .asflash.np{background:#1c1c1c;border-color:#555;color:#d6d2ca}
.as .asrow{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
.as .asbtn{min-height:48px;padding:0 16px;border-radius:14px;border:1px solid #3a3a3a;background:#1a1a1a;color:#f5f1e6;font-weight:600;font-size:15px;cursor:pointer}
.as .asbtn.gold{background:linear-gradient(180deg,#e3c25a,#b8901f);border-color:transparent;color:#111}
.as .aspre{white-space:pre-wrap;word-break:break-all;font:14px/1.5 ui-monospace,Menlo,monospace;background:#0d0d0d;border:1px solid #262626;border-radius:12px;padding:10px 12px;margin:10px 0;max-height:300px;overflow:auto;color:#e9e4d8}
.as .asbtn.red{background:transparent;border:2px solid #e5534b;color:#ff9a92}
.as .asrm{flex:0 0 auto;min-height:44px;padding:0 12px;border-radius:12px;border:1px solid rgba(229,83,75,.55);background:transparent;color:#ff9a92;font-size:14px;font-weight:600}
.as .asi{touch-action:pan-y}.as .asi.swipe{transform:translateX(-40px);border-color:#e5534b;transition:transform .15s}
.as .asbtn.grey{background:#222;border-color:#555;color:#d6d2ca}
.as .asbtn.big{width:100%;font-size:17px;min-height:56px}
.as .asbtn[disabled]{opacity:.45}
.as .asin{min-height:48px;border-radius:14px;border:1px solid #333;background:#0f0f0f;color:#f5f1e6;padding:0 12px;font-size:16px;width:100%}
.as .asnum{width:88px;flex:0 0 88px;text-align:center}
.as .asask{border-color:rgba(240,162,74,.55);background:rgba(240,162,74,.08)}
.as .asask p{margin:0 0 10px;font-size:17px}
.as .aslist{display:flex;flex-direction:column;gap:6px;margin-top:10px}
.as .asi{display:grid;grid-template-columns:24px 84px minmax(0,1fr) auto auto;align-items:center;gap:10px;min-height:52px;padding:6px 12px;border-radius:14px;border:1px solid #262626;background:#161616;cursor:pointer}
.as .asi input{width:24px;height:24px;accent-color:#d4af37;flex:0 0 auto}
.as .asi b{font:700 21px/1 'Space Grotesk',Inter,sans-serif;font-variant-numeric:tabular-nums;color:var(--g2);text-align:right;white-space:nowrap}.as .asi b.nn{color:#555}.as .asi span{color:#a8a29a;font-size:13px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0}
.as .asg{width:48px;height:48px;border-radius:12px;border:2px solid #5a5240;background:#111;color:transparent;font-size:24px;font-weight:800;line-height:1;flex:0 0 auto;grid-column:-2}.as .asg[aria-pressed="true"]{background:var(--g);border-color:var(--g);color:#111}
.as .asi.grab>span{text-decoration:line-through;opacity:.45}.as .asi.grab b{opacity:.75}
.as .asi.on{border-color:var(--g);background:rgba(212,175,55,.08)}
.asnp{display:inline-block;padding:3px 10px;border-radius:999px;background:#2a2a2a;border:1px solid #4a4a4a;color:#cfcac2;font-size:13px;font-weight:600;white-space:nowrap}
.as .assrc{display:flex;gap:6px;overflow-x:auto;margin:0 0 8px;scrollbar-width:none}.as .assrc button{flex:0 0 auto;min-height:44px;padding:0 14px;border-radius:999px;border:1px solid #333;background:#151515;color:#cfc8bb;font-size:14px}
.as .assrc button[aria-pressed="true"]{border-color:var(--g);color:var(--g2)}
.as .asplan{display:flex;flex-direction:column;gap:6px;margin:8px 0 12px}.as .asplan div{display:flex;justify-content:space-between;align-items:center;min-height:44px;padding:0 12px;border-radius:12px;background:#181818;font-size:16px}.as .asplan b{color:var(--g2);font-size:18px}
.as .asnote{color:#a8a29a;font-size:14px;margin:6px 0 0}
.as .asact{position:sticky;bottom:calc(env(safe-area-inset-bottom) + 78px);z-index:3;margin-top:10px;padding:10px;border-radius:16px;background:rgba(20,20,20,.97);border:1px solid #333;display:flex;gap:8px}
.as .asact .asbtn{flex:1}
.as .asundo{position:fixed;left:50%;transform:translateX(-50%);bottom:calc(env(safe-area-inset-bottom) + 86px);z-index:30;display:flex;gap:10px;align-items:center;padding:8px 8px 8px 16px;border-radius:999px;background:#1d1d1d;border:1px solid rgba(212,175,55,.5);box-shadow:0 8px 28px rgba(0,0,0,.5);font-size:15px;max-width:calc(100vw - 24px)}
.as .asundo span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.as .asundo .asbtn{min-height:44px;flex:0 0 auto}
.asgo{display:flex;align-items:center;justify-content:center;gap:10px;min-height:56px;margin:4px 0 14px;border-radius:16px;background:linear-gradient(180deg,#e3c25a,#b8901f);color:#111!important;font:700 18px/1 'Space Grotesk',Inter,sans-serif;text-decoration:none;box-shadow:0 6px 22px rgba(212,175,55,.25)}
.asgo small{font:600 14px Inter,sans-serif;opacity:.8}
@media (prefers-reduced-motion:reduce){.as .asc{transition:none}}
.as .asside,.as .asmain{display:contents}.as .asstl{display:none}
/* Tablet / laptop: scanner on the left, drivers' list on the right */
@media (min-width:900px){
 .as{display:flex;flex-direction:row-reverse;align-items:flex-start;gap:20px}
 .as .asmain{display:block;flex:1 1 auto;min-width:0}
 .as .asside{display:block;flex:0 0 min(34%,400px);position:sticky;top:calc(env(safe-area-inset-top) + 76px);max-height:calc(100vh - 96px);overflow:auto;border:1px solid rgba(212,175,55,.22);border-radius:18px;padding:12px;background:rgba(20,18,14,.6)}
 .as .asstl{display:block;margin:0 2px 8px;font:700 12px/1.2 Inter,sans-serif;letter-spacing:.12em;text-transform:uppercase;color:#a8a29a}
 .as .asside .aschips{position:static;margin:0;padding:0;border:0;background:none;display:grid;grid-template-columns:repeat(auto-fill,minmax(130px,1fr));overflow:visible}
 .as .asside .asc{width:auto;min-width:0}
}
`;
function css(){if(!document.getElementById('asCss')){const s=document.createElement('style');s.id='asCss';s.textContent=CSS;document.head.appendChild(s)}}
function shell(box){css();
 box.innerHTML=`<div class="as" id="asRoot"><div class="asside"><p class="asstl">Drivers today</p>
 <div class="aschips" id="asChips" role="group" aria-label="Drivers"></div></div><div class="asmain">
 <div class="asflash" id="asFlash" hidden aria-live="polite"></div>
 <div class="asrow" style="margin:0 0 10px"><button type="button" class="asbtn" data-ascl="open" style="flex:1;display:inline-flex;align-items:center;justify-content:center;gap:8px"><svg class="asic" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="#d4af37" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><rect x="8" y="2" width="8" height="4" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><path d="M9 12h6M9 16h4"/></svg>Copy list for client</button></div><div id="asCopy"></div>
 <div class="asmodes" role="group" aria-label="How to assign"><button type="button" data-asmode="scan">Scan</button><button type="button" data-asmode="tap">Tap to assign</button><button type="button" data-asmode="split">Split in order</button><button type="button" data-asmode="ranges">By numbers</button></div>
 <div id="asAsk"></div>
 <div data-aspane="scan"><div class="ascard"><div class="ascam" id="asCam"></div><p class="asnote" id="asCamMsg" style="text-align:center"></p><button type="button" class="astorch" id="asTorch" hidden aria-label="Flashlight" aria-pressed="false">💡</button>
  <div class="asrow" style="margin-top:10px"><input class="asin" id="asType" placeholder="Or type a tracking number" autocomplete="off" autocapitalize="characters" style="flex:1"><button type="button" class="asbtn gold" data-astype>Add</button></div>
  <p class="asnote" id="asScanHelp"></p></div></div>
 <div data-aspane="tap"><div class="ascard"><div class="assrc" id="asSrc"></div>
  <div class="asrow" style="margin:0 0 8px"><input type="search" class="asin" id="asQ" placeholder="Find #580 or tracking" autocomplete="off" aria-label="Find a package by number or tracking" style="flex:1"><button type="button" class="asbtn" data-asfull>⛶ Full screen</button></div>
  <div class="asrow"><input class="asin asnum" id="asFrom" inputmode="numeric" placeholder="450" aria-label="From number"><span>–</span><input class="asin asnum" id="asTo" inputmode="numeric" placeholder="499" aria-label="To number"><button type="button" class="asbtn" data-asrange>Select range</button></div>
  <div class="asrow" style="margin-top:8px"><button type="button" class="asbtn" data-asall>Select all</button><button type="button" class="asbtn" data-asnone>Clear</button></div>
  <p class="asnote" id="asPicked"></p>
  <div class="aslist" id="asList"></div><div id="asAct"></div></div></div>
 <div data-aspane="split"><div class="ascard" id="asSplit"></div></div>
 <div data-aspane="ranges"><div class="ascard" id="asRanges"></div></div>
 <div id="asUndo"></div></div></div>`;
 st.shell=true;st.sig=''}

function chips(dt){const IN=intakeOf(dt),all=Object.values(IN).filter(v=>!v.np),un=all.filter(v=>!v.d).length;
 const L=drivers(dt).map(x=>{const n=all.filter(v=>v.d===x.id).length,u=x.own?0:usual(x.id),pct=u?Math.min(1,n/u):0;
  return`<button type="button" class="asc" data-asdrv="${E(x.id)}" aria-pressed="${st.sel===x.id}"${bl(x.id)?' style="opacity:.55"':''}><b>${E(dFirst(x.id))}${x.own?` <small style="display:inline">(${x.id===myOwn()?'me':'partner'})</small>`:''}</b><span class="n">${n}</span><small>${bl(x.id)?'Blacklisted · move these off':x.pickup?'pickup '+E(pk12(x.pickup)):x.own?'owner route':x.yes?'working':'not on crew'}${u?' · usual '+u:''}</small>${u?`<span class="asbar${n>u?' over':''}"><i style="transform:scaleX(${pct.toFixed(3)})"></i></span>`:''}</button>`}).join('');
 const O=others(dt);
 return`<button type="button" class="asc un" data-assrc="un" aria-pressed="${st.mode==='tap'&&st.src==='un'}"><b>Unassigned</b><span class="n">${un}</span><small>${all.length} received</small></button>${L}${O.length?`<button type="button" class="asc add" data-asmore aria-expanded="${st.more}"><b>${st.more?'Less':'+ '+O.length}</b><small>${st.more?'':'more'}</small></button>`:''}${st.more?O.map(d=>`<button type="button" class="asc" data-asdrv="${E(d.id)}" aria-pressed="${st.sel===d.id}"><b>${E(d.name.split(' ')[0])}</b><span class="n">${all.filter(v=>v.d===d.id).length}</span><small>not on today's crew</small></button>`).join(''):''}`}

// Search: "#580", "580", "# 580" match the handwritten number; 4–6 digits also match the end of a tracking number; letters match anywhere in it.
function qMatch(q,t,v){q=String(q||'').toUpperCase().replace(/[\s#]/g,'');if(!q)return true;if(/^[0-9]{1,6}$/.test(q))return String(v.num||'')===q||(q.length>=4&&t.endsWith(q));return t.includes(q)}
function listFor(dt){const IN=intakeOf(dt);return Object.entries(IN).filter(([t,v])=>(st.src==='un'?isUn(v):st.src==='np'?v.np:(v.d===st.src&&!v.np))&&qMatch(st.q,t,v))
 .sort((a,b)=>{const x=a[1].num,y=b[1].num;return (x&&y)?(+x-+y)||a[0].localeCompare(b[0]):x?-1:y?1:a[0].localeCompare(b[0])})}
// ---------- Split in order: consecutive blocks of handwritten numbers, lowest first, one block per driver.
// Runs of consecutive numbers: [450,451,452,460] → "#450–#452 (3) · #460 (1)".
function runsC(nums){const n=[...new Set(nums.map(Number).filter(x=>x>0))].sort((a,b)=>a-b),R=[];n.forEach(x=>{const r=R[R.length-1];if(r&&x===r[1]+1)r[1]=x;else R.push([x,x])});return R.map(([a,b])=>(a===b?'#'+a:'#'+a+'–#'+b)+' ('+(b-a+1)+')').join(' · ')}
// Top of a driver's list: their numbers as runs, how many are grabbed, and the next box to grab (lowest number not checked off).
// Grabbed is shared (Konnor and the manager see the same checks): intake/<date>.pk[t].g={at,by}, unchecked = null.
function blockLine(id,dt){const IN=intakeOf(dt),L=Object.entries(IN).filter(([t,v])=>v.d===id&&!v.np),nums=L.map(([,v])=>v.num).filter(Boolean);if(!L.length)return'';
 const gN=L.filter(([,v])=>v.g).length,nx=L.filter(([t,v])=>v.num&&!v.g).map(([,v])=>+v.num).sort((a,b)=>a-b)[0];
 return`<div class="asblk" data-asblk><b>${E(dFirst(id))}</b>: ${nums.length?E(runsC(nums)):'no numbers yet'} · ${L.length} total${L.length>nums.length?` <span class="asnote" style="display:inline">(${L.length-nums.length} without a number)</span>`:''}<br><span data-asgrabn>${gN} of ${L.length} grabbed</span>${nums.length?` · <span data-asnext>${nx?`Next to grab: <b>#${nx}</b>`:'✓ All numbered grabbed'}</span>`:''}</div>`}
function splitDrivers(dt){return drivers(dt).filter(x=>!x.own&&!bl(x.id))}
function splitPlan(dt){const IN=intakeOf(dt),npSet=new Set([...Object.keys(npNums(dt)),...Object.values(IN).filter(v=>v.np&&v.num).map(v=>String(v.num))]);
 const un=Object.entries(IN).filter(([t,v])=>isUn(v)&&v.num&&/^[0-9]{1,6}$/.test(String(v.num))).sort((a,b)=>(+a[1].num-+b[1].num)||a[0].localeCompare(b[0])),
  none=Object.entries(IN).filter(([t,v])=>isUn(v)&&!(v.num&&/^[0-9]{1,6}$/.test(String(v.num)))).map(([t])=>t),D=splitDrivers(dt),N=un.length;
 // default counts: usual load if every driver has one (scaled to what's here), else an even split
 const U=D.map(x=>usual(x.id)),w=U.every(u=>u>0)?U:D.map(()=>1),W=w.reduce((a,x)=>a+x,0)||1,def=w.map(x=>Math.floor(N*x/W));let left=N-def.reduce((a,x)=>a+x,0);for(let i=0;left>0&&D.length;i=(i+1)%D.length,left--)def[i]++;
 let i=0;const blocks=D.map((x,k)=>{const c=Math.max(0,st.split[x.id]!=null?st.split[x.id]:def[k]||0),L=un.slice(i,i+c);i+=L.length;
  const nums=L.map(([,v])=>+v.num),a=nums[0],b=nums[nums.length-1],have=new Set(nums),miss=[];if(L.length&&b-a<3000)for(let n=a;n<=b;n++)if(!have.has(n)&&!npSet.has(String(n)))miss.push(n);
  return{id:x.id,count:c,ts:L.map(([t])=>t),a,b,n:L.length,miss}});
 return{blocks,none,left:un.slice(i).map(([t])=>t),N}}
function splitHtml(dt){const P=splitPlan(dt),D=splitDrivers(dt);
 if(!D.length)return`<h3 style="margin:0 0 6px">Split in order</h3><p class="asnote">No drivers on today's crew yet. Drivers who say yes for today show up here.</p>`;
 if(!P.N)return`<h3 style="margin:0 0 6px">Split in order</h3><p class="asnote">No unassigned packages with a handwritten number right now.${P.none.length?` ${P.none.length} without a number: assign ${P.none.length===1?'it':'them'} with Scan or Tap.`:''}</p>`;
 const tot=P.blocks.reduce((a,x)=>a+x.n,0);
 return`<h3 style="margin:0 0 4px">Split in order</h3><p class="asnote" style="margin:0 0 10px">${P.N} unassigned numbered ${P.N===1?'package':'packages'}. Each driver gets the next block of numbers, lowest first, so they grab boxes in order. Change how many each gets with − and +.</p>
 ${P.blocks.map(x=>`<div class="assp"><span>${E(dFirst(x.id))}</span><button type="button" data-assplit="${E(x.id)}|-1" aria-label="One less for ${E(dFirst(x.id))}">−</button><input type="number" inputmode="numeric" min="0" data-assplitn="${E(x.id)}" value="${x.count}" aria-label="How many for ${E(dFirst(x.id))}"><button type="button" data-assplit="${E(x.id)}|1" aria-label="One more for ${E(dFirst(x.id))}">+</button></div>`).join('')}
 ${Object.keys(st.split).length?'<button type="button" class="asbtn" data-assplit="reset" style="width:100%;margin:2px 0 0">Even split again</button>':''}
 <div class="asblks" id="asSplitPre">${P.blocks.filter(x=>x.n).map(x=>`<div><b>${E(dFirst(x.id))}</b> · ${x.a===x.b?'#'+x.a:'#'+x.a+'–#'+x.b} · ${x.n}${x.miss.length?`<small>${x.n} here, ${x.miss.length} missing: ${E(x.miss.slice(0,8).map(n=>'#'+n).join(', '))}${x.miss.length>8?'…':''}</small>`:''}</div>`).join('')}</div>
 ${P.left.length?`<p class="asnote" style="margin:0 0 8px">${P.left.length} numbered ${P.left.length===1?'package is':'packages are'} left over. Add more with + to give ${P.left.length===1?'it':'them'} out.</p>`:''}
 ${P.none.length?`<p class="asnote" style="margin:0 0 10px">${P.none.length} without a number (${E(P.none.slice(0,4).map(t=>'…'+t.slice(-6)).join(', '))}${P.none.length>4?'…':''}): assign with Scan or Tap.</p>`:''}
 <button type="button" class="asbtn gold big" data-assplitgo ${tot?'':'disabled'}>${tot?`Assign ${tot} in blocks`:'Nothing to assign'}</button>`}
function rangesHtml(dt){const {plan,none}=rangePlan(dt),R=rangesFor(dt),E2=Object.entries(plan),tot=E2.reduce((a,[,L])=>a+L.length,0);
 const set=Object.entries(R).map(([d,L])=>`${E(dFirst(d))} ${L.map(x=>'#'+x.a+'–#'+x.b).join(', ')}`).join(' · ');
 if(!Object.keys(R).length)return`<h3 style="margin:0 0 6px">Auto-assign by number</h3><p class="asnote">No number ranges set yet. Set them on the Packages page (Batch check), like Rudy #450–#499. Then every unassigned package with a handwritten number goes to the right driver in one tap.</p>`;
 return`<h3 style="margin:0 0 6px">Auto-assign by number</h3><p class="asnote" style="margin:0 0 8px">Ranges: ${set}</p>
 <div class="asplan">${E2.length?E2.sort((a,b)=>b[1].length-a[1].length).map(([d,L])=>`<div><span>${E(dName(d))}</span><b>${L.length}</b></div>`).join(''):'<div><span>Nothing to auto-assign right now</span><b>0</b></div>'}</div>
 ${none.length?`<p class="asnote" style="margin:0 0 10px">${none.length} unassigned ${none.length===1?'package has':'packages have'} no number or no matching range. Assign ${none.length===1?'it':'them'} with Scan or Tap.</p>`:''}
 <button type="button" class="asbtn gold big" data-asauto ${tot?'':'disabled'}>${tot?`Assign ${tot} by number`:'All set'}</button>`}
const pickedTxt=()=>st.pick.size?`${st.pick.size} selected · ${st.src==='np'?'put them back, or tap a driver to assign':st.src==='un'?'tap a driver at the top to assign':'tap another driver to move them, or remove them below'}`:(st.src==='un'?'Select packages, then tap a driver at the top':st.src==='np'?'Packages we never took from the warehouse':'Select packages to move to another driver');
function actHtml(){if(!st.pick.size)return'';if(st.src!=='un'&&st.src!=='np')return`<div class="asact"><button type="button" class="asbtn red" data-asrmsel>Remove from ${E(dFirst(st.src))} (${st.pick.size})</button></div>`;return st.src==='np'?`<div class="asact"><button type="button" class="asbtn" data-asrestore>Put back (${st.pick.size})</button></div>`:`<div class="asact"><button type="button" class="asbtn grey" data-asnp>Not picked up by us (${st.pick.size})</button></div>`}

function render(force){if(!onView())return;const box=A().section('assign',{title:'Assign packages',kicker:'Packages',owner:'assign'});
 if(!st.shell||!box.querySelector('#asRoot'))shell(box);
 const dt=today();if(st.dt&&st.dt!==dt){st.pick.clear();st.undo=null}st.dt=dt;
 const IN=intakeOf(dt),sig=JSON.stringify([st.cl,(S().undeliv||[]).length,IN,st.sel,st.mode,st.src,[...st.pick],st.more,st.ranges,st.split,st.q,!!st.undo,st.ask&&st.ask.t,(S().schedule||[]).filter(x=>x.date===dt).map(x=>[x.driverId,x.reply,x.pickup])]);
 if(!force&&sig===st.sig)return;st.sig=sig;
 $('#asChips').innerHTML=chips(dt);
 document.querySelectorAll('[data-asmode]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.asmode===st.mode)));
 document.querySelectorAll('[data-aspane]').forEach(p=>p.hidden=p.dataset.aspane!==st.mode);
 const a=st.ask;$('#asAsk').innerHTML=a?`<div class="ascard asask"><p><b>${E(label(a.t,IN[a.t]))}</b> is <b>${E(dFirst(a.from))}</b>'s. Move it to <b>${E(dFirst(a.to))}</b>?</p><div class="asrow"><button type="button" class="asbtn gold" data-asmove style="flex:1">Move to ${E(dFirst(a.to))}</button><button type="button" class="asbtn" data-askeep>Keep</button></div></div>`:'';
 if(st.mode==='scan'){$('#asScanHelp').textContent=st.sel?`Every package you scan goes to ${dFirst(st.sel)}. Scan another driver's code to switch.`:'Scan the driver\'s code (or tap their name), then scan their packages.';if(!st.cam)startCam()}else stopCam();
 if(st.mode==='tap'){const all=Object.values(IN),npn=all.filter(v=>v.np).length+Object.keys(npNums(dt)).length,
  srcs=[['un','Unassigned',all.filter(isUn).length],...drivers(dt).concat(others(dt).map(d=>({id:d.id}))).map(x=>[x.id,dFirst(x.id)+'\'s',all.filter(v=>v.d===x.id&&!v.np).length]).filter(x=>x[2]),...(npn?[['np','Not picked up by us',npn]]:[])];
  if(!srcs.some(x=>x[0]===st.src))st.src='un';
  $('#asSrc').innerHTML=srcs.map(([k,l,n])=>`<button type="button" data-assrc="${E(k)}" aria-pressed="${st.src===k}">${E(l)} · ${n}</button>`).join('');
  const L=listFor(dt);if(!st.q)[...st.pick].forEach(t=>{if(!L.some(([x])=>x===t))st.pick.delete(t)});
  const NP=st.src==='np'?Object.keys(npNums(dt)).sort((a,b)=>+a-+b).map(n=>`<div class="asi" style="cursor:default"><span style="width:24px"></span><b>#${E(n)}</b><span>number only</span><span class="asnp">Not picked up by us</span></div>`).join(''):'';
  $('#asList').innerHTML=(st.src!=='un'&&st.src!=='np'?blockLine(st.src,dt):'')+(L.length||NP?L.map(([t,v])=>`<label class="asi${st.pick.has(t)?' on':''}${v.g&&st.src!=='un'&&st.src!=='np'?' grab':''}" data-ast="${E(t)}"><input type="checkbox" data-aspick="${E(t)}" ${st.pick.has(t)?'checked':''}><b class="${v.num?'':'nn'}">${E(v.num?'#'+v.num:'—')}</b><span>${E(t)}</span>${v.np?'<span class="asnp">Not picked up by us</span>':''}${st.src!=='un'&&st.src!=='np'?`<button type="button" class="asrm" data-asrm="${E(t)}" aria-label="Remove ${E(t)} from ${E(dFirst(st.src))}">✕</button><button type="button" class="asg" data-asgrab="${E(t)}" aria-pressed="${!!v.g}" aria-label="Grabbed ${E(v.num?'#'+v.num:t)}">✓</button>`:''}</label>`).join('')+NP:`<p class="asnote" style="text-align:center;margin:14px 0">${st.q?'No package matching '+E(st.q)+' in this list.':st.src==='un'?'Every package received today is assigned.':'Nothing here.'}</p>`);
  $('#asPicked').textContent=pickedTxt();$('#asAct').innerHTML=actHtml()}
 if(st.mode==='ranges')$('#asRanges').innerHTML=rangesHtml(dt);
 if(st.mode==='split'){const sp=$('#asSplit'),a=document.activeElement,keep=a&&sp.contains(a)&&a.dataset.assplitn;sp.innerHTML=splitHtml(dt);if(keep){const n=sp.querySelector('[data-assplitn="'+window.CSS.escape(keep)+'"]');if(n){n.focus();try{n.select()}catch(x){}}}}
 {const cp=$('#asCopy');if(cp){const h=st.cl.open?copyHtml():'';if(cp.innerHTML!==h)cp.innerHTML=h}}
 if(st.pickOpen){if(window.DAPICK&&DAPICK.isOpen())DAPICK.update(pickItems(dt));else st.pickOpen=false}
 const u=st.undo,live=u&&Date.now()-u.at<10000;$('#asUndo').innerHTML=live?`<div class="asundo" role="status"><span>${E(u.msg)} ${E(u.verb)}</span><button type="button" class="asbtn gold" data-asundo>Undo</button></div>`:'';
 if(live){clearTimeout(render.ut);render.ut=setTimeout(()=>{if(st.undo===u){st.undo=null;render(true)}},10000-(Date.now()-u.at)+50)}}

// Big "Assign packages" button at the top of the Packages page.
function packagesBtn(){const sec=document.querySelector('section[data-view="packages"]');if(!sec)return;css();let a=sec.querySelector('.asgo');
 if(!a){a=document.createElement('a');a.className='asgo';a.href='#assign';const h=sec.querySelector('.pkhead');if(h)h.after(a);else sec.prepend(a)}
 const un=Object.values(intakeOf(today())).filter(isUn).length,h=`Assign packages <small>${un?un+' not assigned':'all assigned'}</small>`;if(a.innerHTML!==h)a.innerHTML=h}

document.addEventListener('click',async e=>{const b=e.target.closest('#asRoot [data-asdrv],#asRoot [data-asmode],#asRoot [data-assrc],#asRoot [data-asmore],#asRoot [data-asall],#asRoot [data-asnone],#asRoot [data-asrange],#asRoot [data-asauto],#asRoot [data-asundo],#asRoot [data-asmove],#asRoot [data-askeep],#asRoot [data-astype],#asRoot [data-asnp],#asRoot [data-asrestore],#asRoot [data-asrm],#asRoot [data-ascl],#asRoot [data-asrmsel],#asRoot [data-assplit],#asRoot [data-assplitgo],#asRoot [data-asgrab],#asRoot [data-asfull],#asRoot #asTorch');if(!b)return;e.preventDefault();
 const dt=today();
 if(b.id==='asTorch'){if(st.cam){const on=await st.cam.torch();b.classList.toggle('on',on);b.setAttribute('aria-pressed',String(on))}return}
 if(b.dataset.asdrv!==undefined){const id=b.dataset.asdrv;
  if(st.mode==='tap'&&st.pick.size){if(id===st.src){flash('dup','Those are already '+dFirst(id)+'\'s');return}const ts=[...st.pick];st.sel=id;try{localStorage.setItem('as:drv',id)}catch(x){}await assignMany(ts,id,st.src==='un'||st.src==='np'?'tap':'move');return}
  st.sel=id;try{localStorage.setItem('as:drv',id)}catch(x){}st.ask=null;if(st.mode==='tap'){st.src=id;st.pick.clear()}render(true);return}
 if(b.dataset.asmode){st.mode=b.dataset.asmode;try{localStorage.setItem('as:mode',st.mode)}catch(x){}st.ask=null;render(true);return}
 if(b.dataset.assrc){st.src=b.dataset.assrc;st.pick.clear();if(st.mode!=='tap'){st.mode='tap';try{localStorage.setItem('as:mode','tap')}catch(x){}}render(true);return}
 if(b.dataset.asmore!==undefined){st.more=!st.more;render(true);return}
 if(b.dataset.asall!==undefined){listFor(dt).forEach(([t])=>st.pick.add(t));render(true);return}
 if(b.dataset.asnone!==undefined){st.pick.clear();render(true);return}
 if(b.dataset.asnp!==undefined){await notPickedUp([...st.pick]);return}
 if(b.dataset.asrestore!==undefined){await restoreNP([...st.pick]);return}
 if(b.dataset.ascl!==undefined){const a=b.dataset.ascl,c=st.cl,dt2=c.dt||today();if(a==='open'){c.open=!c.open;render(true);return}if(a==='x'){c.open=false;render(true);return}if(SCOPES[a]){c.scope=a;render(true);return}
  if(a==='copy'){await copyList(c.scope,dt2);return}if(a==='share'){await shareList(c.scope,dt2);return}if(a==='csv'){csvList(c.scope,dt2);flash('ok','Downloaded .csv');return}return}
 if(b.dataset.asrm!==undefined){await removeFromDriver([b.dataset.asrm]);return}
 if(b.dataset.asrmsel!==undefined){await removeFromDriver([...st.pick]);return}
 if(b.dataset.asrange!==undefined){const a=parseInt(($('#asFrom').value||'').replace(/\D/g,''),10),z=parseInt(($('#asTo').value||'').replace(/\D/g,''),10);
  if(isNaN(a)||isNaN(z)){bad('Type both numbers, like 450 and 499');return}const lo=Math.min(a,z),hi=Math.max(a,z);let n=0;
  listFor(dt).forEach(([t,v])=>{if(v.num&&+v.num>=lo&&+v.num<=hi){st.pick.add(t);n++}});flash(n?'ok':'dup',n?`Selected ${n} (#${lo}–#${hi})`:`No packages numbered #${lo}–#${hi} here`);render(true);return}
 if(b.dataset.asauto!==undefined){const {plan}=rangePlan(dt),IN=intakeOf(dt),now=Date.now(),pk={},prev={};let n=0;
  Object.entries(plan).forEach(([d,L])=>L.forEach(t=>{prev[t]={...IN[t]};pk[t]={...IN[t],d,as:now,aby:me()};n++}));if(!n)return;
  if(!await write(dt,{pk}))return;setUndo(dt,prev,n+' packages','assigned');beep(true);flash('ok',`✓ ${n} assigned by number to ${Object.keys(plan).length} ${Object.keys(plan).length===1?'driver':'drivers'}`);render(true);return}
 if(b.dataset.asfull!==undefined){openPick();return}
 if(b.dataset.asgrab!==undefined){const t=b.dataset.asgrab,IN=intakeOf(dt);if(!IN[t])return;const on=!IN[t].g;await setGrab([t],on,dt);return}
 if(b.dataset.assplit!==undefined){const v=b.dataset.assplit;if(v==='reset'){st.split={};render(true);return}const [id,d]=v.split('|'),bl=splitPlan(dt).blocks.find(x=>x.id===id);if(!bl)return;st.split[id]=Math.max(0,bl.count+(+d));render(true);return}
 if(b.dataset.assplitgo!==undefined){const P=splitPlan(dt),IN=intakeOf(dt),now=Date.now(),pk={},prev={};let n=0;
  P.blocks.forEach(x=>x.ts.forEach(t=>{prev[t]={...IN[t]};pk[t]={...IN[t],d:x.id,as:now,aby:me(),np:null};n++}));if(!n)return;
  if(!await write(dt,{pk}))return;setUndo(dt,prev,n+' packages','split into blocks');st.split={};beep(true);const k=P.blocks.filter(x=>x.n).length;flash('ok',`✓ ${n} assigned in order to ${k} ${k===1?'driver':'drivers'}`);render(true);return}
 if(b.dataset.asundo!==undefined){await undo();return}
 if(b.dataset.asmove!==undefined){const a=st.ask;st.ask=null;if(a)await assignMany([a.t],a.to,'move');else render(true);return}
 if(b.dataset.askeep!==undefined){st.ask=null;flash('dup','Kept with its driver');render(true);return}
 if(b.dataset.astype!==undefined){const i=$('#asType'),v=i.value;i.value='';st.last={t:'',at:0};await code(v);return}});
document.addEventListener('change',e=>{const c=e.target.closest('#asRoot [data-aspick]');if(!c)return;const t=c.dataset.aspick;if(c.checked)st.pick.add(t);else st.pick.delete(t);c.closest('.asi').classList.toggle('on',c.checked);
 const p=$('#asPicked');if(p)p.textContent=pickedTxt();const ac=$('#asAct');if(ac)ac.innerHTML=actHtml();st.sig=''});
document.addEventListener('input',e=>{if(e.target&&e.target.id==='asQ'){st.q=e.target.value;render(true)}});
document.addEventListener('change',e=>{const i=e.target&&e.target.closest&&e.target.closest('#asRoot [data-assplitn]');if(!i)return;const n=parseInt(String(i.value).replace(/\D/g,''),10);st.split[i.dataset.assplitn]=isNaN(n)?0:n;render(true)});
document.addEventListener('change',e=>{if(e.target&&e.target.id==='asClDt'){st.cl.dt=e.target.value||'';render(true)}});
document.addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target&&e.target.id==='asType'){e.preventDefault();const v=e.target.value;e.target.value='';st.last={t:'',at:0};code(v)}});
{let sw=null;document.addEventListener('touchstart',e=>{const r=e.target.closest('#asRoot .asi[data-ast]');sw=r&&st.src!=='un'&&st.src!=='np'?{r,x:e.touches[0].clientX,y:e.touches[0].clientY}:null},{passive:true});
 document.addEventListener('touchmove',e=>{if(!sw)return;const dx=e.touches[0].clientX-sw.x,dy=Math.abs(e.touches[0].clientY-sw.y);if(dy>30){sw.r.classList.remove('swipe');sw=null;return}sw.r.classList.toggle('swipe',dx<-50)},{passive:true});
 document.addEventListener('touchend',()=>{if(!sw)return;const r=sw.r;sw=null;if(r.classList.contains('swipe')){r.classList.remove('swipe');removeFromDriver([r.dataset.ast])}},{passive:true})}
window.addEventListener('hashchange',()=>{if(location.hash!=='#assign')stopCam()});
document.addEventListener('visibilitychange',()=>{if(document.hidden)stopCam();else if(onView()&&st.mode==='scan')startCam()});

// Ranges listener: if it starts before sign-in it is denied, so try again on the next paint.
let rangesW=false;function watchRanges(){if(rangesW)return;rangesW=true;try{A().watch('ranges',L=>{st.ranges=L;st.sig='';if(onView())render()},()=>{rangesW=false})}catch(e){rangesW=false}}
function start(){if(st.started||!window.DA||!A().section)return;st.started=true;
 A().section('assign',{title:'Assign packages',kicker:'Packages',note:'Tap a driver, then scan, tap or auto-assign by number.',owner:'assign',tile:{label:'Assign',num:()=>Object.values(intakeOf(today())).filter(isUn).length,sub:()=>'not assigned yet',hot:()=>false}});
 watchRanges();
 (window.DA_RENDER=window.DA_RENDER||[]).push(v=>{watchRanges();if(v==='assign')render();else if(st.cam)stopCam();if(v==='packages')try{packagesBtn()}catch(e){}});
 if(onView())render(true);else if(A().view==='packages')try{packagesBtn()}catch(e){}}
window.DAASSIGN={setGrab,openPick,copyList,shareList,clientList,csvList,start,code,assignMany,undo,removeFromDriver,notPickedUp,restoreNP,isNP,npNums:dt=>npNums(dt||today()),render:()=>render(true),state:st,drivers:()=>drivers(today()),rangePlan:()=>rangePlan(today()),stopCam};
(function boot(n){if(window.DA&&window.DA.section&&window.DA.S){start()}else if(n<200)setTimeout(()=>boot(n+1),100)})(0);
})();

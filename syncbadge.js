// Offline / waiting-to-send indicator (a pill hanging just under the header, so it never squeezes the header icons). Firestore's persistent cache already keeps writes made offline and sends them later;
// this shows it: a small header badge "3 waiting to send" (amber), "Offline" (grey), then green "All saved" for a moment when
// everything has gone out. On scanner screens while offline: a banner "Offline — scans are saved on this phone…".
// Counts unresolved write promises: DA.save / merge / setDoc / del / delDoc are wrapped here; for writes the app makes straight
// through db.doc() (the warehouse scanner) add the one-line hook in index.html: DASYNC.track(promise).
// window.DASYNC = {track(promise), get pending, get online, flush(), render()}
(function(){'use strict';
const FS='https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
const $=s=>document.querySelector(s);
const st={n:0,saved:0,flashT:0,ctx:0,online:navigator.onLine!==false,wpw:null};
function track(p){if(!p||typeof p.then!=='function')return p;if(st.ctx)return p;// already counted by the DA wrapper around this call
 if(!st.n)st.t0=Date.now();st.n++;render();const done=()=>{st.n=Math.max(0,st.n-1);if(!st.n)flushed();render()};p.then(done,done);return p}
function wrap(D,k){const f=D[k];if(typeof f!=='function'||f.__ds)return;const g=function(){st.ctx++;let r;try{r=f.apply(this,arguments)}finally{st.ctx--}return track(r)};g.__ds=1;try{D[k]=g}catch(e){}}
function flushed(){if(!st.wasPending)return;st.wasPending=false;if(st.online&&!st.wasOff&&Date.now()-(st.t0||0)<800)return;st.wasOff=false;// quick background saves don't flash "All saved" (or restart its timer)
 st.showOk=true;clearTimeout(st.flashT);st.flashT=setTimeout(()=>{st.showOk=false;render()},2600)}
async function fsWait(){try{if(!st.wpw){const m=await import(FS);if(typeof m.waitForPendingWrites!=='function'||typeof m.getFirestore!=='function')return false;st.wpw=()=>m.waitForPendingWrites(m.getFirestore())}await st.wpw();return true}catch(e){return false}}
const CSS=`.dsb{position:absolute;left:50%;top:100%;transform:translate(-50%,6px);z-index:6;box-shadow:0 4px 14px #000a;pointer-events:none;display:inline-flex;align-items:center;gap:6px;height:28px;padding:0 10px;border-radius:14px;font:600 13px/1 -apple-system,system-ui,sans-serif;white-space:nowrap;border:1px solid #555;background:#1a1a1a;color:#ddd;flex:none;align-self:center;cursor:default}
.dsb[hidden]{display:none!important}.dsb i{width:8px;height:8px;border-radius:50%;background:currentColor;flex:none}
.dsb.wait{border-color:#d4af37;color:#ffd970;background:#1d1708}.dsb.wait i{animation:dsp 1s infinite alternate}.dsb.ok{border-color:#3fa75a;color:#9be3ad;background:#12301b}.dsb.off{border-color:#777;color:#ccc}
@keyframes dsp{to{opacity:.3}}
.dsban{position:fixed;left:0;right:0;top:0;z-index:2147483500;padding:calc(8px + env(safe-area-inset-top)) 14px 8px;background:#5a1d1a;color:#fff;font:600 15px/1.3 -apple-system,system-ui,sans-serif;text-align:center;border-bottom:1px solid #e5534b;box-sizing:border-box;pointer-events:none}
.dsban b{color:#ffd970}`;
function css(){if($('#ds-css'))return;const s=document.createElement('style');s.id='ds-css';s.textContent=CSS;document.head.appendChild(s)}
function badge(){let b=$('#dsBadge');if(b)return b;const host=$('header');if(!host)return null;b=document.createElement('span');b.id='dsBadge';b.className='dsb';b.setAttribute('role','status');b.setAttribute('aria-live','polite');b.hidden=true;host.appendChild(b);return b}
const scanning=()=>!!($('#whUI')||document.documentElement.classList.contains('dapk-lock')||(window.DA&&DA.view==='assign')||(document.body&&document.body.classList.contains('scanning')));
function render(){css();const b=badge(),on=st.online,n=st.n;if(n)st.wasPending=true;
 if(b){let cls='',txt='',full='';
  if(n){cls='wait';txt=`${n} waiting`;full=`${n} ${n===1?'change':'changes'} waiting to send${on?'':' — offline, saved on this phone'}`}
  else if(!on){cls='off';txt='Offline';full='Offline — changes are saved on this phone and send when you are back online'}
  else if(st.showOk){cls='ok';txt='All saved';full='All changes saved'}
  b.hidden=!cls;b.className='dsb '+cls;b.innerHTML=cls?`<i aria-hidden="true"></i><span>${txt}</span>`:'';b.title=full;b.setAttribute('aria-label',full||'All saved')}
 let ban=$('#dsBan');const want=!on&&scanning();
 const hostEl=document.fullscreenElement||document.webkitFullscreenElement||document.documentElement;
 if(want&&(!ban||ban.parentNode!==hostEl)){if(ban)ban.remove();ban=document.createElement('div');ban.id='dsBan';ban.className='dsban';ban.setAttribute('role','alert');hostEl.appendChild(ban)}
 if(ban){if(!want)ban.remove();else ban.innerHTML=`Offline — scans are saved on this phone and will send automatically${n?` · <b>${n} waiting</b>`:''}`}}
function setOnline(v){const was=st.online;st.online=v;if(!v)st.wasOff=true;if(v&&!was){st.wasPending=st.wasPending||st.n>0;fsWait().then(ok=>{if(ok&&!st.n){st.wasPending=true;flushed()}render()})}render()}
addEventListener('online',()=>setOnline(true));addEventListener('offline',()=>setOnline(false));
addEventListener('hashchange',()=>setTimeout(render,60));document.addEventListener('fullscreenchange',()=>setTimeout(render,30));
new MutationObserver(()=>{const w=!!$('#whUI')||document.documentElement.classList.contains('dapk-lock');if(w!==st.scanSeen){st.scanSeen=w;render()}}).observe(document.documentElement,{childList:true,subtree:false,attributes:true,attributeFilter:['class']});
const bodyObs=()=>{if(document.body)new MutationObserver(()=>{const w=!!$('#whUI');if(w!==st.wh){st.wh=w;render()}}).observe(document.body,{childList:true})};
(function boot(n){if(window.DA&&window.DA.save){['save','merge','setDoc','del','delDoc'].forEach(k=>wrap(window.DA,k));bodyObs();render()}else if(n<300)setTimeout(()=>boot(n+1),100)})(0);
window.DASYNC={track,get pending(){return st.n},get online(){return st.online},flush:async()=>{const ok=await fsWait();render();return ok},render,_st:st};
})();

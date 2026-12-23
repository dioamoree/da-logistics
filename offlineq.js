// Offline scan queue. Scanners hand each scan here instead of writing straight to Firestore:
//   DAOQ.write(kind, {date, t, v})  →  Promise<{ok:true}|{queued:true}|{ok:false, err}>
// - Online: writes now (DA.merge or the page's own writer) with an 8 s timeout.
// - Offline, or the write timed out / failed for a network reason: stored on the phone (IndexedDB, localStorage if IndexedDB
//   is unavailable) under one key per scan: kind|date|tracking. Scanning the same package twice keeps ONE entry.
// - Back online (and on every app start): sent in the order scanned. Before each write the current value is checked, so a
//   re-send never double counts (already received = skip; already on that driver = skip).
// - Permission errors are NOT queued (they would never succeed); the caller shows its normal "Not saved" message.
// - Pending items show in syncbadge.js ("3 waiting") through DASYNC.track, also after the app was closed and reopened.
// Why on top of Firestore's own offline cache (index.html and driver.html use persistentLocalCache): Firestore keeps offline
// writes too, but its write promise never settles while offline, the app can't count or show them after a restart, a second tab
// or private mode silently falls back to memory-only (lost on close), and a blind replay overwrites changes made meanwhile.
// The queue adds: a visible count that survives closing the app, check-before-write dedupe, and in-order replay.
// Kinds: 'in' (warehouse receive), 'as' (assign to driver) built in; pages add their own with DAOQ.handle(kind, {...}).
// window.DAOQ = {write, add, remove, handle, flush, list, count, clear, onchange, timeout}
(function(){'use strict';
const DB='daoq',STORE='q',LSK='daoq:v1';let TIMEOUT=8000;
const H={},subs=new Set();let mem=new Map(),seq=0,flushing=null,idb=null,ready=null;
const key=(kind,date,t)=>kind+'|'+(date||'')+'|'+String(t||'').toUpperCase();
const online=()=>navigator.onLine!==false;
const netErr=e=>{const c=String(e&&(e.code||e.name)||''),m=String(e&&e.message||'');return c==='unavailable'||c==='deadline-exceeded'||c==='timeout'||/network|offline|fetch|unavailable|timed? ?out/i.test(m)};
const withTimeout=(p,ms)=>new Promise((ok,no)=>{const tm=setTimeout(()=>{const e=new Error('timed out');e.code='timeout';no(e)},ms);Promise.resolve(p).then(v=>{clearTimeout(tm);ok(v)},e=>{clearTimeout(tm);no(e)})});

// ---------- storage: IndexedDB, else localStorage
function openDB(){return new Promise(ok=>{try{if(!window.indexedDB)return ok(null);const r=indexedDB.open(DB,1);r.onupgradeneeded=()=>{r.result.createObjectStore(STORE,{keyPath:'k'})};r.onsuccess=()=>ok(r.result);r.onerror=()=>ok(null);r.onblocked=()=>ok(null)}catch(e){ok(null)}})}
const tx=(mode,f)=>new Promise((ok,no)=>{try{const t=idb.transaction(STORE,mode),s=t.objectStore(STORE),r=f(s);t.oncomplete=()=>ok(r&&r.result);t.onerror=()=>no(t.error);t.onabort=()=>no(t.error)}catch(e){no(e)}});
async function load(){idb=await openDB();let L=[];
 if(idb){try{L=await tx('readonly',s=>s.getAll())||[]}catch(e){idb=null}}
 try{const ls=JSON.parse(localStorage.getItem(LSK)||'[]');if(Array.isArray(ls))L=L.concat(ls)}catch(e){}
 L.forEach(x=>{if(x&&x.k){const o=mem.get(x.k);if(!o||(x.at||0)>(o.at||0))mem.set(x.k,x)}});
 seq=Math.max(0,...[...mem.values()].map(x=>x.seq||0));
 if(idb){try{localStorage.removeItem(LSK)}catch(e){}if(mem.size)await persistAll()}else lsSave();
 mem.forEach(x=>track(x.k));emit()}
function lsSave(){try{localStorage.setItem(LSK,JSON.stringify([...mem.values()]))}catch(e){}}
async function persist(x){if(idb){try{await tx('readwrite',s=>s.put(x));return}catch(e){idb=null}}lsSave()}
async function persistAll(){if(idb){try{await tx('readwrite',s=>{mem.forEach(x=>s.put(x))});return}catch(e){idb=null}}lsSave()}
async function drop(k){mem.delete(k);if(idb){try{await tx('readwrite',s=>s.delete(k));return}catch(e){idb=null}}lsSave()}

// ---------- pending count → syncbadge.js (one tracked promise per queued scan, settles when it's sent or dropped)
const waits=new Map();
function track(k){if(waits.has(k))return;let done;const p=new Promise(r=>done=r);waits.set(k,done);try{window.DASYNC&&DASYNC.track(p)}catch(e){}}
function settle(k){const d=waits.get(k);if(d){waits.delete(k);d()}}
function emit(){const n=mem.size;subs.forEach(f=>{try{f(n)}catch(e){}});try{window.DASYNC&&DASYNC.render&&DASYNC.render()}catch(e){}
 try{document.dispatchEvent(new CustomEvent('daoq',{detail:{count:n}}))}catch(e){}}

// ---------- kinds
const DA=()=>window.DA;
const S=()=>DA()&&DA().S;
function intakeVal(date,t){const s=S();const r=s&&(s.intake||[]).find(x=>x.id===date);return r&&r.pk?r.pk[t]||null:null}
async function daMerge(path,v){if(DA()&&DA().merge)return DA().merge(path,v);const m=await import('https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js');return m.setDoc(m.doc(m.getFirestore(),path),v,{merge:true})}
// Warehouse receive: intake/<date>.pk[t] = {at,by,d:''}. Skip if the package is already received (by anyone).
H.in={cur:x=>intakeVal(x.date,x.t),skip:(x,c)=>!!c,run:x=>daMerge('intake/'+x.date,{date:x.date,pk:{[x.t]:x.v}})};
// Assign: intake/<date>.pk[t] gets d/as/aby. Skip if it's already that driver's; keeps at/by/num already there.
H.as={cur:x=>intakeVal(x.date,x.t),skip:(x,c)=>!!c&&c.d===x.v.d&&!c.np,run:(x,c)=>daMerge('intake/'+x.date,{date:x.date,pk:{[x.t]:c?{...c,...x.v,np:null}:x.v}})};
function handle(kind,h){H[kind]={...(H[kind]||{}),...h};if(online())flush()}

// ---------- API
async function add(kind,item){await ready;const k=key(kind,item.date,item.t),old=mem.get(k);
 const x={k,kind,date:item.date||'',t:String(item.t||'').toUpperCase(),v:item.v===undefined?null:item.v,seq:old?old.seq:++seq,at:Date.now(),tries:old?old.tries:0};
 mem.set(k,x);await persist(x);track(k);emit();return{queued:true,k}}
async function write(kind,item){await ready;const h=H[kind];if(!h)throw new Error('DAOQ: unknown kind '+kind);
 const k=key(kind,item.date,item.t);
 // Something for this package is already waiting: keep the order, replace it with the latest scan.
 if(!online()||mem.has(k))return add(kind,item);
 const x={k,kind,date:item.date||'',t:String(item.t||'').toUpperCase(),v:item.v===undefined?null:item.v};
 try{const c=h.cur?await h.cur(x):null;if(h.skip&&h.skip(x,c))return{ok:true,skipped:true};await withTimeout(h.run(x,c),h.timeout||TIMEOUT);return{ok:true}}
 catch(e){if(!online()||netErr(e))return add(kind,item);return{ok:false,err:e}}}
// Sends everything waiting, oldest first. Stops at the first network failure (tries again when back online).
function flush(){if(flushing)return flushing;flushing=(async()=>{await ready;let sent=0,skipped=0,failed=0;
 const L=[...mem.values()].sort((a,b)=>a.seq-b.seq);
 for(const x of L){if(!online())break;const h=H[x.kind];if(!h)continue;// that page hasn't registered this kind yet
  try{const c=h.cur?await h.cur(x):null;if(h.skip&&h.skip(x,c))skipped++;else{await withTimeout(h.run(x,c),h.timeout||TIMEOUT);sent++}
   await drop(x.k);settle(x.k)}
  catch(e){if(!online()||netErr(e))break;x.tries=(x.tries||0)+1;if(x.tries>=5){failed++;await drop(x.k);settle(x.k);x.err=String(e&&e.message||e);dead.push(x)}else await persist(x)}}
 emit();flushing=null;if(sent||skipped)try{window.DA&&DA.toast&&sent&&DA.toast(`Back online: ${sent} ${sent===1?'scan':'scans'} sent`)}catch(e){}
 return{sent,skipped,failed,left:mem.size}})();return flushing}
const dead=[];
// Drop a waiting scan (undo before it was sent, or the page sent it by itself).
async function remove(kind,date,t){await ready;const k=key(kind,date,t);if(!mem.has(k))return false;await drop(k);settle(k);emit();return true}
window.DAOQ={write,add,handle,flush,remove,list:()=>[...mem.values()].sort((a,b)=>a.seq-b.seq).map(x=>({...x})),get count(){return mem.size},dead,
 clear:async()=>{[...mem.keys()].forEach(settle);mem.clear();if(idb)try{await tx('readwrite',s=>s.clear())}catch(e){}try{localStorage.removeItem(LSK)}catch(e){}emit()},
 onchange:f=>{subs.add(f);return()=>subs.delete(f)},ready:()=>ready,_key:key,get timeout(){return TIMEOUT},set timeout(ms){TIMEOUT=Math.max(500,+ms||8000)}};
ready=load();
addEventListener('online',()=>{setTimeout(flush,400)});
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&online()&&mem.size)flush()});
// First flush once the app's data is in (so the dedupe check sees what's already saved).
(function boot(n){ready.then(()=>{if(!mem.size)return;const s=S();if((s&&s.loaded)||n>=150){if(online())flush()}else setTimeout(()=>boot(n+1),200)})})(0);
setInterval(()=>{if(mem.size&&online()&&!flushing)flush()},30000);
})();

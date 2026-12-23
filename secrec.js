// Device sign-in log (shared by index.html, hrdash.html, recruiter.html). ES module.
// Each team / HR / recruiter sign-in records one doc per browser in devices/{uid}_{deviceId}:
//   {uid, email, label ("iPhone Safari"), first, last (ms), n (opens), revoked?, ok? (Konnor's "That's fine")}
// No IP address or location: a web page can't see those without a server, so none is stored or guessed.
// Usage: const S=bind({fs,fb:{doc,getDoc,setDoc,collection?,query?,where?,onSnapshot?},uid,email,signOut}); S.record();
export function deviceLabel(ua=navigator.userAgent||'',standalone){
 const has=r=>r.test(ua);
 let os=has(/iPad/)||(has(/Macintosh/)&&navigator.maxTouchPoints>1)?'iPad':has(/iPhone|iPod/)?'iPhone':has(/Android/)?'Android':has(/CrOS/)?'Chromebook':has(/Windows/)?'Windows':has(/Macintosh|Mac OS X/)?'Mac':has(/Linux/)?'Linux':'Unknown device';
 let br=has(/EdgiOS|EdgA|Edg\//)?'Edge':has(/SamsungBrowser/)?'Samsung Internet':has(/FxiOS|Firefox\//)?'Firefox':has(/OPR\/|Opera/)?'Opera':has(/CriOS|Chrome\//)?'Chrome':has(/Safari\//)?'Safari':'browser';
 let app=standalone;if(app==null)try{app=matchMedia('(display-mode: standalone)').matches||navigator.standalone===true}catch(e){app=false}
 return(os+' '+br+(app?' (Home Screen app)':'')).slice(0,60)}
const KEY='daDev';
export function deviceId(reset){try{let v=localStorage.getItem(KEY);if(reset||!/^[A-Za-z0-9]{16}$/.test(v||'')){const a='ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';v='';const r=crypto.getRandomValues(new Uint8Array(16));r.forEach(x=>v+=a[x%a.length]);localStorage.setItem(KEY,v)}return v}catch(e){return'NoStorage'+String(Date.now()).slice(-8)}}
export function bind(o){const {fs,fb,uid}=o,email=String(o.email||'').toLowerCase();let here=uid+'_'+deviceId();
 const D=p=>fb.doc(fs,p);
 // Records this sign-in. Updates "last seen" at most every 10 minutes per device. A device signed out from another
 // device (revoked) is signed out here, gets a fresh device id, and shows up as a new sign-in next time.
 async function record(){try{let cur=null;try{const s=await fb.getDoc(D('devices/'+here));cur=s.exists()?s.data():null}catch(e){}
  if(cur&&cur.revoked){deviceId(true);here=uid+'_'+deviceId();try{o.onRevoked&&o.onRevoked()}catch(e){}if(o.signOut)await o.signOut();return{revoked:true}}
  const now=Date.now(),label=deviceLabel();
  if(cur&&cur.label===label&&now-(+cur.last||0)<6e5)return{id:here,isNew:false,doc:cur};
  const v={uid,email,label,first:cur&&+cur.first?+cur.first:now,last:now,n:(cur&&+cur.n||0)+1};
  if(cur&&cur.ok)v.ok=cur.ok;
  await fb.setDoc(D('devices/'+here),v);return{id:here,isNew:!cur,doc:v}}catch(e){console.warn('device log',e&&e.message);return{error:true}}}
 // Konnor (all=true) sees every account's devices; everyone else only their own.
 function watch(all,cb,err){if(!fb.onSnapshot)return()=>{};const ref=all?fb.collection(fs,'devices'):fb.query(fb.collection(fs,'devices'),fb.where('uid','==',uid));
  return fb.onSnapshot(ref,q=>{const L=[];q.docs.forEach(d=>{const v=d.data();L.push({id:d.id,...v})});cb(L)},e=>{try{err&&err(e)}catch(x){}})}
 // Sign out one of your OWN other devices: it is signed out the next time it opens the app (or right away if the app is open there).
 async function revoke(id){if(!id.startsWith(uid+'_')||id===here)return false;const s=await fb.getDoc(D('devices/'+id));if(!s.exists())return false;const v=s.data();
  await fb.setDoc(D('devices/'+id),{...v,revoked:true});return true}
 // Konnor: "That's fine" on a sign-in alert. Only the ok field changes.
 async function ack(id,by){const s=await fb.getDoc(D('devices/'+id));if(!s.exists())return false;const v=s.data();await fb.setDoc(D('devices/'+id),{...v,ok:{at:Date.now(),by:String(by||email).slice(0,80)}});return true}
 async function signOutHere(){if(o.signOut)await o.signOut()}
 return{record,watch,revoke,ack,signOutHere,get here(){return here},uid,email,label:deviceLabel}}

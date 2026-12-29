// Manager dashboard (manager.html). Signed-in role: roles/<email> {role:'manager', email, name, active:true, driverId?}.
// Reuses the CEO app's own package modules (pkgs.js, assign.js, markall.js, autoassign.js, picklist.js, trackedit.js, spots.js,
// pickslot.js, handoff.js, baton.js, replay.js, dlvceo.js) through a window.DA bridge backed by the manager's own Firestore reads.
// No money: settings/rates, paid, extras, transfers, expenses, invoices, payroll and W-9 are never read (the rules block them too).
// The only pay shown is the manager's OWN hourly estimate (settings/mgr rate × her own hours), which is her own pay.
import {initializeApp} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {getAuth,onAuthStateChanged,signInWithEmailAndPassword,createUserWithEmailAndPassword,sendPasswordResetEmail,signOut} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {getFirestore,collection,doc,getDoc,setDoc,deleteDoc,onSnapshot,query,where} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
const app=initializeApp({apiKey:"AIzaSyCGRkutMhlGuoJM7BwE4aK6y8PDvyl0XMk",authDomain:"da-logistics.firebaseapp.com",projectId:"da-logistics",storageBucket:"da-logistics.firebasestorage.app",messagingSenderId:"707736075806",appId:"1:707736075806:web:f114301e38c8d38a57380f"});
const auth=getAuth(app),fs=getFirestore(app);
const $=i=>document.getElementById(i),E=s=>String(s==null?'':s).replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
const PHX='America/Phoenix',TEAMX=['konnorcleveland@gmail.com'];
const today=()=>new Date().toLocaleDateString('en-CA',{timeZone:PHX}),ymd=t=>new Date(t).toLocaleDateString('en-CA',{timeZone:PHX});
const pd=s=>{const[y,m,d]=String(s).split('-').map(Number);return new Date(Date.UTC(y,(m||1)-1,d||1,12))};
const addDays=(s,n)=>{const d=pd(s);d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10)};
const mon=s=>addDays(s,-((pd(s).getUTCDay()+6)%7));
const parse=s=>{const[y,m,d]=String(s).split('-').map(Number);return new Date(y,m-1,d)};
const nice=d=>{if(!d)return'';const x=pd(String(d).slice(0,10));return isNaN(x)?String(d):x.toLocaleDateString('en-US',{month:'short',day:'numeric',timeZone:'UTC'})};
const niceDay=d=>d===today()?'Today':d===addDays(today(),1)?'Tomorrow':d===addDays(today(),-1)?'Yesterday':pd(d).toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric',timeZone:'UTC'});
const hhmm=t=>new Date(t).toLocaleTimeString('en-GB',{timeZone:PHX,hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
const tm=t=>t?new Date(t).toLocaleTimeString('en-US',{timeZone:PHX,hour:'numeric',minute:'2-digit'}):'';
const h12=p=>{if(!p)return'';const[h,m]=String(p).split(':').map(Number);if(isNaN(h))return'';return(h%12||12)+':'+String(m||0).padStart(2,'0')+(h<12?' AM':' PM')};
const ms=v=>!v?0:typeof v==='number'?v:v.toMillis?v.toMillis():v.seconds?v.seconds*1000:+new Date(v)||0;
const dig=p=>String(p||'').replace(/[^0-9+]/g,''),first=n=>String(n||'').trim().split(/\s+/)[0]||'';
const ini=n=>String(n||'?').trim().split(/\s+/).map(x=>x[0]).slice(0,2).join('').toUpperCase()||'?';
const pl=(n,a,b)=>n+' '+(n===1?a:(b||a+'s'));
const working=d=>!!d&&(d.status==='Active'||d.status==='Trial'),isBL=d=>!!d&&d.status==='Blacklisted';
const OWN={'own:konnor':'Konnor Cleveland'};
const SV=(p,s)=>`<svg class="ic" viewBox="0 0 24 24" width="${s||18}" height="${s||18}" aria-hidden="true">${p}</svg>`;
const IC={alert:'<path d="M12 3l10 18H2z"/><path d="M12 10v4M12 17.5v.5"/>',info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>',phone:'<path d="M5 3h4l2 5-2.5 1.5a11 11 0 0 0 6 6L16 13l5 2v4a2 2 0 0 1-2 2A17 17 0 0 1 3 5a2 2 0 0 1 2-2z"/>',msg:'<path d="M4 5h16v11H8l-4 4z"/>',user:'<circle cx="12" cy="8" r="3.5"/><path d="M5 20c.8-3.6 3.6-5.5 7-5.5s6.2 1.9 7 5.5"/>',clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',back:'<path d="M15 5l-7 7 7 7"/>',box:'<path d="M3 7l9-4 9 4-9 4-9-4z"/><path d="M3 7v10l9 4 9-4V7M12 11v10"/>',check:'<path d="M5 12l5 5 9-10"/>',link:'<path d="M10 14a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1 1M14 10a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1-1"/>'};
const REASON={address:'Address wrong',access:'Gate / access',closed:'Business closed',signature:'Needs signature',nosafe:'No safe place',refused:'Refused',damaged:'Damaged',unsafe:'Dog / unsafe',other:'Other'};
const LATE={traffic:'Traffic',car:'Car trouble',warehouse:'Warehouse wait',personal:'Personal',other:'Other'};
const LIVE={loaded:'Loaded',out:'Out delivering',half:'Halfway',last:'Last stops',done:'Done',issue:'Needs help'};
// Manager clock: what she's doing on the clock (task tags). Keys are stored on clock/hours docs; rules check the list.
const TASKS=[['sort','Sorting / labeling'],['scan','Scanning in & tracking packages'],['checkin','Checking drivers in'],['counts','Logging daily counts'],['paper','New-hire paperwork follow-up'],['other','Other']],TN=Object.fromEntries(TASKS);
const DEF_RATE=18;

// ---------- state + bridge for the CEO modules ----------
const S={intake:[],scans:[],undeliv:[],undelivAll:[],schedule:[],replies:[],deliveries:[],drivers:[],team:[],pub:[],roles:[],live:[],late:[],checkins:[],msgs:[],baton:[],handrcpt:[],owner:false,loaded:0};
const MY={hours:[],clock:null,rate:DEF_RATE};
let ME='',UID='',ROLE=null,VIEWAS=false,PANE='today',CURV='home',unsub=[],creating=false,openDrv='',selOn=false,SEL=new Map(),trkDay='',scan=null,openMsg='';
const VIEWS={today:['home'],warehouse:['warehouse'],assign:['assign'],crew:['pickslot'],drivers:['drivers'],search:['packages'],me:['me']};
const ALIAS={home:'today',today:'today',hub:'today',packages:'search',search:'search',assign:'assign',pickslot:'crew',crew:'crew',drivers:'drivers',warehouse:'warehouse',me:'me',profile:'drivers'};
const SECMAP={today:'secToday',packages:'secSearch',assign:'secAssign',pickslot:'secCrew'};
const toast=(t,undo,ms0)=>{let b=document.querySelector('.dx-toast');if(!b){b=document.createElement('div');b.className='dx-toast';b.setAttribute('role','status');b.setAttribute('aria-live','polite');document.body.appendChild(b)}
 b.innerHTML=E(t)+(undo?' <button type="button" class="linkbtn" data-tundo style="color:#0b0b0b;padding:0 0 0 8px">Undo</button>':'');b.classList.add('show');const u=b.querySelector('[data-tundo]');if(u)u.onclick=async()=>{b.classList.remove('show');try{await undo()}catch(x){}};
 clearTimeout(toast.t);toast.t=setTimeout(()=>b.classList.remove('show'),ms0||(undo?8000:2800))};
const fail=()=>toast(navigator.onLine===false?"You're offline — try again when you're back online":"Couldn't save. You may not have access to that.");
async function save(p,v){try{await setDoc(doc(fs,p),v);return true}catch(x){fail();return false}}
async function del(p){try{await deleteDoc(doc(fs,p));return true}catch(x){fail();return false}}
const merge=(p,v)=>setDoc(doc(fs,p),v,{merge:true});
const intakeOf=dt=>{const r=S.intake.find(x=>x.id===dt),o={};if(r&&r.pk)for(const[t,v]of Object.entries(r.pk))if(v)o[t]=v;return o};
const dName=id=>{if(!id)return'';if(OWN[id])return OWN[id];const d=S.drivers.find(x=>x.id===id);return d?d.name:'Unknown driver'},dFirst=id=>first(dName(id));
const dShort=id=>{const n=dName(id).split(/\s+/);return n[0]+(n[1]?' '+n[1][0]+'.':'')};
// Driver reports are never deleted from here: a "delete" of someone else's not-delivered report marks it 'mistake' (kept for history,
// hidden everywhere like the CEO app's own put-back). Only the manager's own team_ entries are really deleted.
async function delDoc(p){const [c,id]=p.split('/');if(c==='undeliv'){const u=S.undelivAll.find(x=>x.id===id);if(!(u&&u.by===ME&&/^team_/.test(id)))return merge(p,{status:'mistake',undoneBy:ME,undoneAt:Date.now()})}return deleteDoc(doc(fs,p))}
async function undPutBack(x,drv){drv=drv||x.driverId;if(!drv)return false;const dt=x.date||today(),prev=intakeOf(dt)[x.tracking]||null,now=Date.now();
 const pk={...(prev||{at:now,by:ME}),d:drv,as:now,aby:ME,np:null};
 try{await merge('intake/'+dt,{date:dt,pk:{[x.tracking]:pk}});await merge('undeliv/'+x.id,{status:'mistake',prevStatus:x.status||'open',undoneBy:ME,undoneAt:now,backTo:drv})}catch(e){fail();return false}
 toast(`Back on ${dFirst(drv)}'s list: ${x.tracking}`,async()=>{try{await save('undeliv/'+x.id,x);await merge('intake/'+dt,{date:dt,pk:{[x.tracking]:prev}});toast('Undone')}catch(e){fail()}},10000);return true}
function section(id,o){o=o||{};const host=$(SECMAP[id]||'secOther');if(!host)return null;let box=host.querySelector(`:scope>.dasec[data-owner="${o.owner||'x'}"]`);
 if(!box){box=document.createElement('div');box.className='dasec';box.dataset.owner=o.owner||'x';host.appendChild(box)}return box}
let pt=0;function paint(){if(pt)return;pt=setTimeout(()=>{pt=0;paintNow()},40)}
function scoreOf(d,from=''){const t=today(),dl=S.deliveries.filter(x=>x.driver===d.name&&x.date>=from&&x.date<=t),pk=dl.reduce((a,x)=>a+(+x.packages||0),0),f=dl.reduce((a,x)=>a+(+x.failed||0),0),days=new Set(dl.map(x=>x.date)).size;return{pk,f,days,perDay:days?pk/days:0,rate:pk?f/pk:0}}
window.DA={watch:(c,cb,er)=>{const u=onSnapshot(collection(fs,c),q=>cb(q.docs.map(d=>({id:d.id,...d.data()}))),e=>{try{er&&er(e)}catch(x){}});unsub.push(u);return u},
 get S(){return S},get view(){return CURV},get route(){return PANE},owner:false,manager:true,get user(){return ME?{email:ME,uid:UID}:null},
 save,del,toast,merge,setDoc:(p,v)=>setDoc(doc(fs,p),v),delDoc,undPutBack,paint,alertsRefresh:()=>paint(),
 today,addDays,parse,nice,esc:E,working,isBL,blLast:(L,f)=>{const g=f||(x=>x);return L.filter(x=>!isBL(g(x))).concat(L.filter(x=>isBL(g(x))))},scoreOf,OWNERS:'Konnor (CEO)',isOwnRow:x=>x.driver==='Konnor (CEO)'||x.driver==='Konnor & Bryan',PHX,
 money:()=>'',ratesOn:()=>false,R:()=>({}),section,syncPortals:()=>{},smsHref:(d)=>'sms:'+dig(d&&d.phone),
 shrinkImg:f=>new Promise((res,rej)=>{const r=new FileReader();r.onload=()=>res(r.result);r.onerror=rej;r.readAsDataURL(f)})};

// ---------- sign in ----------
const showOnly=id=>{['loginBox','loading','dash'].forEach(x=>$(x).hidden=x!==id);$('nav').hidden=id!=='dash'};
function lgErr(t,good){const m=$('lgErr');m.textContent=t||'';m.hidden=!t;m.className=good?'err ok':'err'}
function setMode(c){creating=c;$('lgTitle').textContent=c?'Create your password':'Manager sign in';$('lgSub').textContent=c?'Use the email Konnor set up for you. Pick a password with 6+ characters.':'For the D.A. Logistics operations manager.';$('lgPass2L').hidden=!c;$('lgGo').textContent=c?'Create password and sign in':'Sign in';$('lgMode').textContent=c?'Already have a password? Sign in':'First time? Create your password';$('lgPass').autocomplete=c?'new-password':'current-password'}
$('lgMode').addEventListener('click',()=>{setMode(!creating);lgErr('')});
$('lgShow').addEventListener('click',()=>{const p=$('lgPass'),s=p.type==='password';p.type=s?'text':'password';$('lgPass2').type=p.type;$('lgShow').textContent=s?'Hide':'Show';$('lgShow').setAttribute('aria-label',s?'Hide password':'Show password')});
$('lgForm').addEventListener('submit',async ev=>{ev.preventDefault();const em=$('lgEmail').value.trim().toLowerCase(),pw=$('lgPass').value;lgErr('');
 if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em))return lgErr('Type your email.');if(!pw)return lgErr('Type your password.');
 if(creating&&pw.length<6)return lgErr('Use at least 6 characters.');if(creating&&pw!==$('lgPass2').value)return lgErr("The two passwords don't match.");
 $('lgGo').disabled=true;$('lgGo').textContent=creating?'Creating…':'Signing in…';try{creating?await createUserWithEmailAndPassword(auth,em,pw):await signInWithEmailAndPassword(auth,em,pw)}
 catch(x){const c=x.code||'';lgErr(c.includes('email-already-in-use')?'This email already has a password. Sign in instead, or tap Forgot password.':c.includes('weak-password')?'Use at least 6 characters.':c.includes('too-many')?'Too many tries. Wait a minute, or tap Forgot password.':c.includes('network')?"You're offline. Connect and try again.":/invalid|wrong|not-found|credential/.test(c)?"That email and password don't match. First time? Tap Create your password.":"That didn't work. Try again.")}
 $('lgGo').disabled=false;setMode(creating);$('lgPass').value='';$('lgPass2').value=''});
$('lgForgot').addEventListener('click',async()=>{const em=$('lgEmail').value.trim();if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em))return lgErr('Type your email first, then tap Forgot password.');try{await sendPasswordResetEmail(auth,em)}catch(x){}lgErr('If that email has an account, a reset link is on its way. Check spam too.',true)});
$('outBtn').addEventListener('click',()=>{if(VIEWAS){location.href='./#team';return}if(confirm('Sign out of D.A. Logistics?'))signOut(auth)});
onAuthStateChanged(auth,async u=>{unsub.forEach(f=>{try{f()}catch(x){}});unsub=[];ROLE=null;VIEWAS=false;$('viewBar').hidden=true;
 if(!u){ME='';$('who').innerHTML='';showOnly('loginBox');return}
 showOnly('loading');ME=(u.email||'').toLowerCase();UID=u.uid||'';
 if(TEAMX.includes(ME)){let r=null;try{const s=await getDoc(doc(fs,'roles/'+(new URLSearchParams(location.search).get('as')||'').toLowerCase()));if(s.exists())r=s.data()}catch(x){}
  VIEWAS=true;$('viewBar').hidden=false;ROLE={name:'Konnor',role:'manager',driverId:r&&r.driverId||'',preview:true};start();return}
 let r=null;try{const s=await getDoc(doc(fs,'roles/'+ME));if(s.exists())r=s.data()}catch(x){}
 if(!r||r.role!=='manager'||r.active!==true){await signOut(auth);showOnly('loginBox');setMode(false);$('lgEmail').value=ME;lgErr(r&&r.role==='manager'?'Your manager access is paused. Text Konnor at 520-370-2162.':"Konnor hasn't added this email as manager yet. Text 520-370-2162.");return}
 ROLE={...r,email:ME};start();
 import('./secrec.js?v=1').then(m=>m.bind({fs,fb:{doc,getDoc,setDoc},uid:u.uid,email:ME,signOut:()=>signOut(auth)}).record()).catch(()=>{})});
function start(){showOnly('dash');
 $('who').innerHTML=VIEWAS?`<a href="./#team">${SV(IC.back,16)} Back to CEO dashboard</a>`:`<button type="button" data-page="me" aria-label="My account">${SV(IC.user,16)}<span>${E(first(ROLE.name)||'Account')}</span></button>`;
 const since=addDays(today(),-45),seen=new Set(),CORE=['intake','scans','undeliv','schedule','replies','drivers','deliveries'];
 const on=(c,f,q0)=>unsub.push(onSnapshot(q0||collection(fs,c),q=>{f(q.docs.map(d=>({id:d.id,...d.data()})));seen.add(c);if(!S.loaded&&CORE.every(x=>seen.has(x))){S.loaded=1;syncReplies()}else if(S.loaded&&c==='replies')syncReplies();paint()},()=>{seen.add(c);if(!S.loaded&&CORE.every(x=>seen.has(x)))S.loaded=1;paint()}));
 const sinceQ=c=>query(collection(fs,c),where('date','>=',since));
 on('intake',L=>S.intake=L,sinceQ('intake'));on('scans',L=>S.scans=L,sinceQ('scans'));
 on('undeliv',L=>{S.undelivAll=L;S.undeliv=L.filter(d=>d.status!=='mistake')});on('schedule',L=>S.schedule=L);on('replies',L=>S.replies=L.map(r=>({...r,at:ms(r.at)})));
 on('drivers',L=>S.drivers=L);on('deliveries',L=>S.deliveries=L.map(x=>x.driver==='Konnor & Bryan'?{...x,driver:'Konnor (CEO)'}:x));on('live',L=>S.live=L.map(x=>({...x,at:ms(x.at)})));on('late',L=>S.late=L.map(x=>({...x,at:ms(x.at)})));
 on('checkins',L=>S.checkins=L.map(x=>({...x,at:ms(x.at)})));on('msgs',L=>S.msgs=L);on('baton',L=>S.baton=L.map(x=>({...x,at:ms(x.at)})));
 on('handrcpt',L=>S.handrcpt=L.map(x=>({...x,confirmedAt:ms(x.confirmedAt)})),query(collection(fs,'handrcpt'),where('date','>=',addDays(today(),-2))));
 const who=VIEWAS?'':ME;
 if(who){on('hours',L=>MY.hours=L,query(collection(fs,'hours'),where('by','==',who)));on('clock',L=>MY.clock=L.find(x=>x.kind==='mgr')||null,query(collection(fs,'clock'),where('by','==',who)))}
 getDoc(doc(fs,'settings/mgr')).then(s=>{if(s.exists()&&+s.data().rate>0)MY.rate=+s.data().rate;paint()}).catch(()=>{});
 getDoc(doc(fs,'public/tiers')).then(s=>{if(s.exists())S.pub=[{id:'tiers',...s.data()}]}).catch(()=>{});
 try{$('mgNum').checked=JSON.parse(localStorage.getItem('pkg:num')||'true')!==false}catch(x){}
 route();paint()}

// Copy of the CEO app's syncReplies: a driver's "Working tomorrow?" answer goes onto the crew list (schedule), so the crew is right
// even when Konnor's app isn't open. Same record id (date_driverId) and fields.
const repBusy=new Set();
function syncReplies(){if(!S.loaded||VIEWAS)return;S.replies.forEach(r=>{const d=S.drivers.find(x=>x.id===r.driverId);if(!d||!/^\d{4}-\d\d-\d\d$/.test(r.date||''))return;const k=r.date+'_'+d.id;if(repBusy.has(k))return;
 const rec=S.schedule.find(x=>x.id===k),pk=r.reply==='yes'&&r.pickup?r.pickup:'';if(rec&&((rec.reply===r.reply&&(rec.pickup||'')===pk)||(rec.repliedAt||0)>=(r.at||0)))return;repBusy.add(k);
 const ch=pk&&(!rec||(rec.pickup||'')!==pk);
 setDoc(doc(fs,'schedule/'+k),{asked:null,reply:'',...(rec||{}),id:k,date:r.date,driverId:d.id,name:d.name,reply:r.reply,pickup:pk,...(ch?{pickupAt:Date.now(),pickupWas:(rec&&rec.pickup)||''}:{}),repliedAt:r.at||Date.now(),via:'page'}).catch(()=>{}).finally(()=>repBusy.delete(k))})}

// ---------- routing ----------
function route(){const h=decodeURIComponent((location.hash||'#today').slice(1)).split('/')[0];const p=ALIAS[h]||'today';if(p!==PANE&&scan)closeScan();PANE=p;
 document.querySelectorAll('.pane').forEach(x=>x.classList.toggle('on',x.dataset.pane===p));
 document.querySelectorAll('#nav [data-page]').forEach(b=>{if(b.dataset.page===p)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current')});
 CURV=VIEWS[p][0];paintNow();scrollTo(0,0)}
addEventListener('hashchange',route);
document.addEventListener('click',e=>{const b=e.target.closest('[data-page]');if(!b)return;e.preventDefault();const p=b.dataset.page;if(location.hash==='#'+p)route();else location.hash='#'+p});

// ---------- numbers (same rules as pkgs.js pieData for one day) ----------
function dayCounts(dt){const P=window.DAPKG&&DAPKG.day?DAPKG.day(dt):{},c={total:0,delivered:0,out:0,und:0,wh:0,byDrv:{}};
 Object.values(P).forEach(p=>{if(p.in&&p.in.np)return;c.total++;const s=DAPKG.statusOf(p),d=p.d||p.by[0]||'',x=c.byDrv[d]=c.byDrv[d]||{n:0,delivered:0,out:0,und:0,wh:0};x.n++;
  if(['und','returned','not_received','stolen','missing'].includes(s.k)){c.und++;x.und++}else if(s.k==='delivered'||s.k==='found'){c.delivered++;x.delivered++}else if(s.k==='out'||s.k==='wrong'){c.out++;x.out++}else{c.wh++;x.wh++}});
 const tracked=Object.keys(P).length>0,logged=tracked?S.deliveries.filter(x=>x.date===dt).reduce((s,x)=>s+(+x.packages||0),0):0;c.un=Math.max(0,logged-(c.delivered+c.out+c.und));return c}
function arc(cx,cy,r0,r1,s,e){if(e-s>=Math.PI*2-1e-6)e=s+Math.PI*2-1e-4;const p=(r,a)=>[cx+r*Math.sin(a),cy-r*Math.cos(a)],L=e-s>Math.PI?1:0,[x1,y1]=p(r1,s),[x2,y2]=p(r1,e),[x3,y3]=p(r0,e),[x4,y4]=p(r0,s);
 return`M${x1.toFixed(2)} ${y1.toFixed(2)}A${r1} ${r1} 0 ${L} 1 ${x2.toFixed(2)} ${y2.toFixed(2)}L${x3.toFixed(2)} ${y3.toFixed(2)}A${r0} ${r0} 0 ${L} 0 ${x4.toFixed(2)} ${y4.toFixed(2)}Z`}

// ---------- paint ----------
function setHTML(id,h){const el=$(id);if(!el||el.__h===h)return;const a=document.activeElement;if(a&&el.contains(a)&&/INPUT|TEXTAREA|SELECT/.test(a.tagName)&&a.dataset.k)return;el.innerHTML=h;el.__h=h}
function paintNow(){if(!ME)return;const views=VIEWS[PANE]||['home'];
 for(const v of views){CURV=v;(window.DA_RENDER||[]).forEach(f=>{try{f(v)}catch(e){console.warn('mgr render',e&&e.message)}})}CURV=views[0];
 try{if(!S.loaded){return}
  const R={today:rToday,warehouse:rWarehouse,crew:rCrew,drivers:rDrivers,me:rMe}[PANE];R&&R();rDots()}catch(e){console.warn('mgr paint',e&&e.message)}}
function allAlerts(){const out=[];(window.DA_ALERTS||[]).forEach(f=>{try{(f()||[]).forEach(a=>a&&a.html&&out.push(a))}catch(e){}});
 const t=today();S.late.filter(l=>l.date===t).forEach(l=>out.push({hot:true,html:`<strong>${E(dShort(l.driverId))}</strong> is running about ${E(l.mins)} min late (${E(LATE[l.reason]||'Other')}).`}));
 const und=S.undeliv.filter(u=>(u.status||'open')==='open'&&u.date>=addDays(t,-2)).length;if(und)out.push({html:`<strong>${pl(und,'package')}</strong> marked not delivered in the last 3 days. <a href="#warehouse">Sort them out</a>`});
 S.msgs.forEach(m=>{const n=(m.items||[]).filter(i=>i.from==='driver'&&ms(i.at)>(+m.readTeam||0)).length;if(n){const d=S.drivers.find(x=>x.id===m.driverId);out.push({html:`<strong>${E(d?dShort(d.id):'A driver')}</strong> sent ${pl(n,'message')}. <a href="#drivers">Read</a>`})}});
 return out}
function rToday(){const t=today(),c=dayCounts(t),name=VIEWAS?'Manager view':first(ROLE.name)||'there',h=+new Date().toLocaleString('en-US',{timeZone:PHX,hour:'numeric',hour12:false});
 $('hDate').textContent=niceDay(t)+' · '+nice(t);$('hiName').textContent=(h<12?'Good morning, ':h<17?'Good afternoon, ':'Good evening, ')+name;
 const drvOut=Object.keys(c.byDrv).filter(Boolean).length;
 $('hiSub').textContent=c.total?`${pl(c.total,'package')} today · ${pl(drvOut,'driver')} out`:'No packages scanned in yet today.';
 setHTML('kpis',[['warehouse',c.total,'Received today'],['assign',c.wh,'In warehouse',c.wh>0],['drivers',c.out,'Out for delivery'],['search',c.delivered,'Delivered'],['warehouse',c.und,'Not delivered',c.und>0],['drivers',drvOut,'Drivers out']].map(([g,n,l,hot])=>`<button type="button" data-page="${g}" class="${hot?'hot':''}" data-kpi="${E(l)}"><b>${n}</b><span>${E(l)}</span></button>`).join(''));
 const T=c.total+c.un,sl=[['Delivered (at the house)',c.delivered,'#d4af37'],['Out for delivery',c.out,'#5b8def'],['Not delivered / returned',c.und,'#ff8a80'],['In warehouse',c.wh,'#8a8478'],['Unaccounted',c.un,'#ff3b30']].filter(x=>x[1]>0);
 let svg='',a=0;sl.forEach(([l,n,col])=>{const e=a+n/T*Math.PI*2;svg+=`<path d="${arc(75,75,46,70,a,e)}" fill="${col}"><title>${E(l)}: ${n}</title></path>`;a=e});
 if(!T)svg='<circle cx="75" cy="75" r="58" fill="none" stroke="rgba(255,255,255,.08)" stroke-width="24"/>';
 const pct=T?Math.round(c.delivered/T*100):0;$('pieTot').textContent=T?pl(T,'package'):'';
 setHTML('pie',T?`<div class="pie"><svg viewBox="0 0 150 150" role="img" aria-label="Delivered ${c.delivered} of ${T}, ${pct} percent">${svg}<text x="75" y="72" text-anchor="middle" fill="#f6e7b0" font-family="Space Grotesk" font-size="22" font-weight="700">${pct}%</text><text x="75" y="90" text-anchor="middle" fill="#a8a29a" font-size="10">delivered</text></svg>
  <div class="pleg">${sl.map(([l,n,col])=>`<div><i style="background:${col}"></i>${E(l)}<b>${n}</b></div>`).join('')}</div></div>
  <p class="chk" id="pieChk">Delivered ${c.delivered} of ${T} (${pct}%) · Total ${T} = ${sl.map(x=>x[1]).join(' + ')}</p>`:`<div class="empty"><b>Nothing scanned in yet</b>Open <a href="#warehouse">Warehouse</a> and receive today's packages.</div>`);
 const AL=allAlerts().sort((x,y)=>(y.hot?1:0)-(x.hot?1:0));$('alN').hidden=!AL.length;$('alN').textContent=AL.length;
 setHTML('alerts',AL.length?AL.slice(0,12).map(x=>`<div class="al${x.hot?' hot':''}">${SV(x.hot?IC.alert:IC.info)}<span>${x.html}</span></div>`).join(''):`<div class="empty"><b>All clear</b>Nothing needs you right now.</div>`);
 const ids=Object.keys(c.byDrv).filter(Boolean).sort((x,y)=>c.byDrv[y].n-c.byDrv[x].n);
 setHTML('outList',ids.length?ids.map(id=>{const x=c.byDrv[id],L=S.live.find(l=>l.driverId===id&&l.date===t),sc=S.schedule.find(s=>s.driverId===id&&s.date===t);
  return`<div class="li"><span class="av drv">${E(ini(dName(id)))}</span><div class="grow"><b>${E(dName(id))}</b><small>${x.n} today · ${x.delivered} delivered · ${x.out} out${x.und?` · <span style="color:var(--bad)">${x.und} not delivered</span>`:''}${sc&&(sc.slot||sc.pickup)?' · pickup '+E(h12(sc.slot||sc.pickup)):''}</small></div>${L?`<span class="pill ${L.status==='issue'?'bad':L.status==='done'?'ok':'gold'}">${E(LIVE[L.status]||L.status)}${L.left>0?' · '+L.left+' left':''}</span>`:''}</div>`}).join(''):`<div class="empty"><b>No drivers out yet</b>Assign packages to get the day going.</div>`);
 rClock()}

// ---------- my time (manager hours) ----------
const hrsOf=h=>{if(h.start&&h.end){const[a,b]=h.start.split(':').map(Number),[c2,d]=h.end.split(':').map(Number);let m=(c2*60+d)-(a*60+b);if(m<0)m+=1440;return Math.round(m/6)/10}return+h.hours||0};
const hm=x=>{const m=Math.round(x*60);return Math.floor(m/60)+'h '+(m%60)+'m'};
const fm2=v=>'$'+(+v||0).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
const mine=()=>MY.hours.filter(h=>h.kind==='mgr');
function week(){const w=mon(today()),L=mine().filter(h=>h.date>=w&&h.date<=addDays(w,6));let tot=L.reduce((a,h)=>a+hrsOf(h),0);if(MY.clock&&MY.clock.start)tot+=Math.max(0,(Date.now()-MY.clock.start)/36e5);return{w,L,tot}}
let clkTick=0;
function rClock(){let box=$('clkCard');if(!box){const col=$('secToday');if(!col)return;box=document.createElement('div');box.className='card';box.id='clkCard';col.parentNode.insertBefore(box,col)}
 if(VIEWAS){box.innerHTML=`<h3>My time</h3><p class="note" style="margin:0">The manager clocks in and out here. Approve her hours on Payroll → Manager hours.</p>`;return}
 const c=MY.clock,run=!!(c&&c.start),W=week(),tg=run?(c.tasks||[]):[];
 const h=`<h3>My time <span class="pill ${run?'ok':''}">${run?'On the clock since '+E(tm(c.start)):'Off the clock'}</span></h3>
  <div class="clockbig${run?' run':''}" id="clk">${run?hm((Date.now()-c.start)/36e5):hm(W.tot)}</div><p class="note" style="text-align:center;margin:0 0 10px">${run?'This shift':'This week'} · ${hm(W.tot)} this week · about ${fm2(W.tot*MY.rate)} at ${fm2(MY.rate)}/hr</p>
  <p class="note" style="margin:0 0 6px">What are you working on?</p><div class="chips" id="clkTasks">${TASKS.map(([k,l])=>`<button type="button" class="chip" data-clktask="${k}" aria-pressed="${run?tg.includes(k):!!(clkPick.has(k))}">${E(l)}</button>`).join('')}</div>
  <label>Note (optional)<input id="clkNote" data-k="clkNote" maxlength="200" value="${E(run?(c.note||''):clkNoteV)}" placeholder="What you got done"></label>
  <button type="button" class="btn block" id="clkBtn">${SV(IC.clock)}${run?'Clock out':'Clock in'}</button>
  <p class="note" style="margin:8px 0 0">Manager hours are paid separately from your driving, after Konnor approves them. <a href="#me">See my hours</a></p>`;
 if(box.__h!==h&&!(document.activeElement&&document.activeElement.id==='clkNote')){box.innerHTML=h;box.__h=h}
 clearInterval(clkTick);if(run)clkTick=setInterval(()=>{const el=$('clk');if(el)el.textContent=hm((Date.now()-MY.clock.start)/36e5)},30000)}
const clkPick=new Set();let clkNoteV='';
const clockId=()=>'mgr_'+String(ME).replace(/[^A-Za-z0-9]+/g,'_');
function onRoute(){const d=ROLE&&ROLE.driverId,t=today();return d?S.live.find(l=>l.driverId===d&&l.date===t&&['out','half','last'].includes(l.status)):null}
document.addEventListener('input',e=>{if(e.target.id==='clkNote'){clkNoteV=e.target.value}});
document.addEventListener('click',async e=>{const b=e.target.closest('[data-clktask],#clkBtn');if(!b)return;e.preventDefault();if(VIEWAS)return toast('View only — this is a preview');
 const c=MY.clock,run=!!(c&&c.start);
 if(b.dataset.clktask){const k=b.dataset.clktask;if(run){const tg=new Set(c.tasks||[]);tg.has(k)?tg.delete(k):tg.add(k);if(!tg.size)return toast('Keep at least one task');await save('clock/'+clockId(),{...c,tasks:[...tg]})}else{clkPick.has(k)?clkPick.delete(k):clkPick.add(k);b.setAttribute('aria-pressed',String(clkPick.has(k)))}return}
 const note=($('clkNote')||{}).value||'';b.disabled=true;
 if(!run){if(!clkPick.size){b.disabled=false;return toast('Pick what you are working on first')}
  if(onRoute()&&!confirm("Your driver page says you're out on your own route right now. Manager hours are separate from driving. Clock in anyway?")){b.disabled=false;return}
  const nm=ROLE.clockName||ROLE.name||ME;if(await save('clock/'+clockId(),{id:clockId(),person:nm,start:Date.now(),by:ME,kind:'mgr',tasks:[...clkPick],note:note.slice(0,200)})){toast('Clocked in');clkNoteV=''}}
 else{const now=Date.now(),hid='m'+now.toString(36),start=c.start;const v={id:hid,person:c.person,date:ymd(start),start:hhmm(start),end:hhmm(now),note:(note||c.note||'').slice(0,200),by:ME,kind:'mgr',tasks:(c.tasks||['other']).slice(0,6),fix:false};
  if(ymd(now)!==ymd(start))v.end='23:59';
  if(await save('hours/'+hid,v)){try{await deleteDoc(doc(fs,'clock/'+clockId()))}catch(x){}clkPick.clear();toast('Saved '+hm(hrsOf(v)))}}
 b.disabled=false;paint()});

// ---------- warehouse ----------
const trkOf=v=>String(v||'').toUpperCase().replace(/[^A-Z0-9-]/g,'');
const numOf=v=>/^[0-9]{1,6}$/.test(String(v&&v.num||''))?+v.num:null;
const byNum=(a,b)=>{const x=numOf(a.in),y=numOf(b.in);return x!=null&&y!=null?(x-y)||a.t.localeCompare(b.t):x!=null?-1:y!=null?1:a.t.localeCompare(b.t)};
function rWarehouse(){const dt=trkDay||today();$('trkDay').textContent=niceDay(dt);const P=window.DAPKG?DAPKG.day(dt):{},all=Object.values(P).filter(p=>!(p.in&&p.in.np)),G={};
 all.forEach(p=>{const s=DAPKG.statusOf(p);p.s=s;const k=p.d||'';(G[k]=G[k]||[]).push(p)});
 const ids=Object.keys(G).sort((a,b)=>a===''?-1:b===''?1:G[b].length-G[a].length),selN=SEL.size;
 const chip=p=>{const n=numOf(p.in),cls=p.s.cls==='ok'?'ok':p.s.cls==='bad'?'bad':p.s.cls==='np'?'np':'due';
  if(selOn){const key=p.t+'|'+dt;return`<label class="pkchk"><input type="checkbox" data-sel="${E(key)}" ${SEL.has(key)?'checked':''}><b class="pkn${n==null?' none':''}">${n==null?'—':'#'+n}</b>${E(p.t.slice(-8))}</label>`}
  return`<button type="button" class="pk ${cls}" data-trkopen="${E(p.t)}|${E(dt)}" title="${E(p.s.line)}" aria-label="${E((n!=null?'#'+n+' ':'')+p.t)}, ${E(p.s.line)}. Edit"><b class="pkn${n==null?' none':''}">${n==null?'—':'#'+n}</b>${E(p.t.slice(-8))}</button>`};
 const h=`<div class="row" style="justify-content:space-between;margin:0 0 6px"><div class="row"><button type="button" class="btn ghost sm" data-trkday="-1" aria-label="Previous day">‹</button><button type="button" class="btn ghost sm" data-trkday="0">Today</button><button type="button" class="btn ghost sm" data-trkday="1" aria-label="Next day">›</button></div>
  ${all.length?`<button type="button" class="btn ${selOn?'':'ghost'} sm" data-selmode aria-pressed="${selOn}">${selOn?'Done selecting':'Select'}</button>`:''}</div>
  ${selOn?`<div class="sel"><span class="pill gold">${selN} selected</span><button type="button" class="btn sm" data-selgo ${selN?'':'disabled'}>Mark delivered (${selN})</button><button type="button" class="btn ghost sm" data-selclear>Clear</button></div>`:''}
  ${ids.length?ids.map(id=>{const L=G[id].slice().sort(byNum),o=openDrv===(id||'_un'),dl=L.filter(p=>p.s.k==='delivered').length;
   return`<div class="drvbox"><button type="button" data-trkdrv="${E(id||'_un')}" aria-expanded="${o}"><span><b>${E(id?dName(id):'Not assigned yet')}</b><small class="note" style="display:block">${id?`${dl} delivered · ${L.length-dl} not yet`:'Received, not given to a driver'}</small></span><span class="n">${L.length}</span></button>
   ${o?`<div class="pkrows">${L.map(chip).join('')}</div><div class="row" style="gap:8px;margin-bottom:8px">${selOn?`<button type="button" class="btn ghost sm" data-selall="${E(id||'_un')}">Select all ${L.length}</button>`:`<button type="button" class="btn ghost sm" data-pkfull="${E(id||'_un')}" data-pkdt="${E(dt)}">Full screen pick list</button>${id&&window.DAMARK?`<button type="button" class="btn ghost sm" data-markdrv="${E(id)}">Mark ${E(dFirst(id))}'s delivered</button>`:''}`}</div>`:''}</div>`}).join(''):`<div class="empty"><b>No packages for ${E(niceDay(dt).toLowerCase())}</b>Tap Receive packages when the delivery arrives.</div>`}
  ${all.length?'<p class="note" style="margin:8px 0 0">Tap a package to change its driver, number, status (delivered / not delivered) or grabbed check.</p>':''}`;
 setHTML('trk',h);
 const U=S.undeliv.filter(u=>(u.status||'open')==='open').sort((a,b)=>(b.at||0)-(a.at||0)),IN={};U.forEach(u=>{if(!IN[u.date])IN[u.date]=intakeOf(u.date)});
 $('undN').hidden=!U.length;$('undN').textContent=U.length;
 setHTML('und',U.length?U.slice(0,40).map(u=>{const v=IN[u.date][u.tracking],n=numOf(v)??(/^[0-9]{1,6}$/.test(u.num||'')?+u.num:null);
  return`<div class="li" style="flex-wrap:wrap"><div class="grow"><b>${n!=null?'#'+n+' · ':''}<span style="font:13px ui-monospace,Menlo,monospace">${E(u.tracking)}</span></b><small>${E(dName(u.driverId)||'Team')} · ${E(REASON[u.reason]||'Other')} · ${E(niceDay(u.date))}${u.note?' · “'+E(u.note)+'”':''}</small></div>
  <div class="acts"><button type="button" class="btn ghost sm" data-undback="${E(u.id)}">Back on ${E(dFirst(u.driverId)||'driver')}'s list</button><button type="button" class="btn ghost sm" data-undst="${E(u.id)}|returned">Returned</button><button type="button" class="btn ghost sm" data-undst="${E(u.id)}|redelivered">Delivered later</button></div></div>`}).join(''):`<div class="empty"><b>Nothing open</b>Every not-delivered package is sorted out.</div>`)}
document.addEventListener('click',async e=>{const b=e.target.closest('[data-trkday],[data-trkdrv],[data-selmode],[data-selgo],[data-selclear],[data-selall],[data-markdrv],[data-undback],[data-undst],[data-mgscan]');if(!b)return;e.preventDefault();
 if(b.dataset.trkday!=null){const d=+b.dataset.trkday;trkDay=d?addDays(trkDay||today(),d):today();openDrv='';paint();return}
 if(b.dataset.trkdrv){openDrv=openDrv===b.dataset.trkdrv?'':b.dataset.trkdrv;paintNow();return}
 if(b.matches('[data-selmode]')){selOn=!selOn;if(!selOn)SEL.clear();paintNow();return}
 if(b.matches('[data-selclear]')){SEL.clear();paintNow();return}
 if(b.dataset.selall){const dt=trkDay||today(),P=DAPKG.day(dt);Object.values(P).filter(p=>!(p.in&&p.in.np)&&(p.d||'_un')===b.dataset.selall).forEach(p=>SEL.set(p.t+'|'+dt,{t:p.t,dt}));paintNow();return}
 if(b.matches('[data-selgo]')){if(!window.DAMARK)return toast('Still loading. Try again in a moment.');DAMARK.openFor([...SEL.values()],{dt:trkDay||today(),src:'Warehouse tracker · selected',done:()=>{SEL.clear();selOn=false;paint()}});return}
 if(b.dataset.markdrv){if(window.DAMARK)DAMARK.open(b.dataset.markdrv,{dt:trkDay||today(),src:'Warehouse tracker'});return}
 if(b.dataset.undback){const u=S.undeliv.find(x=>x.id===b.dataset.undback);if(u){b.disabled=true;await undPutBack(u,u.driverId)}return}
 if(b.dataset.undst){const [id,s]=b.dataset.undst.split('|'),u=S.undeliv.find(x=>x.id===id);if(!u)return;b.disabled=true;try{await merge('undeliv/'+id,{status:s,statusAt:Date.now(),statusBy:ME});toast(s==='returned'?'Marked returned to warehouse':'Marked delivered later',async()=>{await merge('undeliv/'+id,{status:u.status||'open',statusAt:u.statusAt||null,statusBy:u.statusBy||null})})}catch(x){fail();b.disabled=false}return}
 if(b.dataset.mgscan)openScan(b.dataset.mgscan)});
document.addEventListener('change',e=>{const c=e.target.closest('[data-sel]');if(c){const[t,dt]=c.dataset.sel.split('|');c.checked?SEL.set(c.dataset.sel,{t,dt}):SEL.delete(c.dataset.sel);const n=SEL.size,g=document.querySelector('[data-selgo]');if(g){g.disabled=!n;g.textContent='Mark delivered ('+n+')'}const p=document.querySelector('.sel .pill');if(p)p.textContent=n+' selected';return}
 if(e.target.id==='mgNum'){try{localStorage.setItem('pkg:num',JSON.stringify(!!e.target.checked))}catch(x){}toast(e.target.checked?'Number pad on after each scan':'Number pad off')}});

// Scanner (Receive / Not delivered), same writes as the CEO warehouse scanner: intake/<date>.pk[t]={at,by,d:''}; undeliv/team_<t>.
const UR={address:"Address wrong or doesn't exist",access:'Gate, code or building access',closed:'Business closed',signature:'Needs a signature, nobody home',nosafe:'No safe place to leave it',refused:'Customer refused',damaged:'Damaged package',unsafe:'Dog or unsafe',other:'Other'};
function beep(ok){try{navigator.vibrate&&navigator.vibrate(ok?50:[40,60,40])}catch(x){}try{const A=window.AudioContext||window.webkitAudioContext;if(!A)return;const c=beep.c||(beep.c=new A()),o=c.createOscillator(),g=c.createGain();o.frequency.value=ok?1320:330;g.gain.value=.08;o.connect(g);g.connect(c.destination);o.start();o.stop(c.currentTime+(ok?.09:.18))}catch(x){}}
function flash(k,t){const f=$('mgFlash');if(!f)return;f.className='flash '+k;f.textContent=t}
async function openScan(mode){if(scan)return;scan={mode,sess:[],cam:null,last:{t:'',at:0},pend:''};const d=document.createElement('div');d.id='mgScan';d.className='scov';d.setAttribute('role','dialog');d.setAttribute('aria-modal','true');d.setAttribute('aria-label',mode==='in'?'Receive packages':'Not delivered');d.dataset.mode=mode;
 d.innerHTML=`<div class="sch"><div><span class="k">${mode==='in'?'RECEIVED TODAY':'NOT DELIVERED TODAY'}</span><b id="mgN">0</b><small id="mgSub"></small></div><button type="button" class="btn sm" data-scx>Done</button></div>
 <div id="mgCam"></div><p class="note" id="mgCamMsg" style="text-align:center"></p><div class="flash" id="mgFlash" role="status" aria-live="polite"></div><div id="mgWhy"></div>
 <div class="row" style="max-width:620px;width:100%;margin:0 auto"><input type="text" id="mgT" aria-label="Tracking number" placeholder="Or type a tracking number" autocapitalize="characters" autocomplete="off" spellcheck="false" maxlength="40" enterkeyhint="done" style="flex:1 1 200px"><button type="button" class="btn sm" data-scadd>Add</button></div>
 <div class="sess" id="mgL"></div>`;document.body.appendChild(d);scanPaint();$('mgT').addEventListener('keydown',ev=>{if(ev.key==='Enter'){ev.preventDefault();typed()}});
 const msg=$('mgCamMsg');if(!navigator.mediaDevices||!navigator.mediaDevices.getUserMedia||!window.DAScan){msg.textContent="The camera isn't available here. Type the numbers below.";return}
 msg.textContent='Starting camera…';try{scan.cam=await DAScan.start($('mgCam'),{onCode:t=>code(t,false),onNoTrack:()=>{beep(false);flash('bad','No tracking number in that code. Try the barcode.')}});msg.textContent=''}
 catch(x){if(scan)msg.textContent=/Permission|NotAllowed/i.test(String(x&&(x.name||x.message||x)))?'Camera is blocked. Allow camera access, or type the numbers below.':"The camera didn't start. Type the numbers below.";if(scan)scan.cam=null}}
async function closeScan(){const s=scan;scan=null;try{s&&s.cam&&await s.cam.stop()}catch(x){}const d=$('mgScan');if(d)d.remove();paint()}
function typed(){const i=$('mgT');code(i.value,true);i.value='';i.focus()}
function scanPaint(){if(!scan)return;const dt=today(),IN=intakeOf(dt),all=Object.values(IN).filter(v=>!v.np);$('mgN').textContent=scan.mode==='in'?all.length:S.undeliv.filter(u=>u.date===dt).length;
 $('mgSub').textContent=scan.mode==='in'?`${all.filter(v=>!v.d).length} not assigned yet`:"Scan a package that came back, then tap why";
 $('mgWhy').innerHTML=scan.pend?`<div class="whwhy" style="max-width:620px;margin:0 auto 8px"><p class="note" style="margin:0 0 6px"><b>${E(scan.pend)}</b>: why wasn't it delivered?</p><div>${Object.entries(UR).map(([k,l])=>`<button type="button" class="chipq" data-scwhy="${k}">${E(l)}</button>`).join('')}<button type="button" class="chipq ghost" data-scwhy="">Cancel</button></div></div>`:'';
 $('mgL').innerHTML=scan.sess.slice(0,60).map((s,i)=>{const v=IN[s.t],n=numOf(v);return`<div class="li"><b class="pkn${n==null?' none':''}" style="flex:none">${n==null?'—':'#'+n}</b><div class="grow"><b style="font:13px ui-monospace,Menlo,monospace">${E(s.t)}</b><small>${s.mode==='in'?'received':'not delivered'}</small></div><button type="button" class="btn ghost sm" data-scundo="${i}" aria-label="Undo ${E(s.t)}">Undo</button></div>`}).join('')||`<p class="note" style="text-align:center;margin:14px 0">${scan.mode==='in'?'Scan every package from the warehouse.':'Scan each package that came back.'}</p>`}
async function code(raw,isTyped){if(!scan)return;const t=trkOf(raw),now=Date.now();if(t.length<6||t.length>40){beep(false);flash('bad',"That didn't look like a tracking number");return}
 if(!isTyped&&t===scan.last.t&&now-scan.last.at<2500)return;scan.last={t,at:now};const dt=today(),cur=intakeOf(dt)[t];
 if(scan.mode==='nd'){if(S.undeliv.some(x=>x.tracking===t&&(x.status||'open')==='open')){beep(false);flash('dup','Already marked not delivered: '+t);return}scan.pend=t;beep(true);flash('dup',"Why wasn't "+t+' delivered?');scanPaint();return}
 if(cur){beep(false);flash('dup','Already received'+(cur.d?' · '+dFirst(cur.d):'')+': '+t);return}
 const en={t,mode:'in'};scan.sess.unshift(en);beep(true);flash('ok','Received '+t);scanPaint();
 try{await merge('intake/'+dt,{date:dt,pk:{[t]:{at:now,by:ME,d:''}}});if(window.DAPKG)DAPKG.afterScan(t,{mode:'in'})}catch(x){beep(false);flash('bad','Not saved. Check your connection.');scan&&(scan.sess=scan.sess.filter(y=>y!==en));scanPaint()}}
document.addEventListener('click',async e=>{const b=e.target.closest('[data-scx],[data-scadd],[data-scwhy],[data-scundo]');if(!b||!scan)return;e.preventDefault();
 if(b.matches('[data-scx]'))return closeScan();if(b.matches('[data-scadd]'))return typed();
 if(b.dataset.scwhy!=null){const t=scan.pend;scan.pend='';if(t&&b.dataset.scwhy){const dt=today(),c=intakeOf(dt)[t],id='team_'+t;if(await save('undeliv/'+id,{id,driverId:(c&&c.d)||'own:konnor',date:dt,tracking:t,reason:b.dataset.scwhy,note:'',status:'open',at:Date.now(),by:ME})){flash('ok','Marked not delivered: '+t);scan.sess.unshift({t,mode:'nd'})}}scanPaint();return}
 const i=+b.dataset.scundo,s=scan.sess[i];if(!s)return;const dt=today();
 try{if(s.mode==='nd')await deleteDoc(doc(fs,'undeliv/team_'+s.t));else await merge('intake/'+dt,{date:dt,pk:{[s.t]:null}});scan.sess.splice(i,1);flash('dup','Undone: '+s.t);scanPaint()}catch(x){fail()}});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&scan&&!document.querySelector('#pgPad:not([hidden]),.dapk'))closeScan()});

// ---------- crew ----------
function crewFor(dt){const yes=[],no=[],none=[];S.drivers.filter(d=>working(d)).forEach(d=>{const s=S.schedule.find(x=>x.driverId===d.id&&x.date===dt),r=S.replies.find(x=>x.driverId===d.id&&x.date===dt);
 const rep=(s&&s.reply)||(r&&r.reply)||'',pk=(s&&(s.slot||s.pickup))||(r&&r.pickup)||'';(rep==='yes'?yes:rep==='no'?no:none).push({d,s,pk})});yes.sort((a,b)=>(a.pk||'99').localeCompare(b.pk||'99')||a.d.name.localeCompare(b.d.name));return{yes,no,none}}
function rCrew(){const t=today(),tom=addDays(t,1),C=crewFor(tom);$('tomN').textContent=C.yes.length+' working';
 const row=(x,k)=>`<div class="li"><span class="av drv">${E(ini(x.d.name))}</span><div class="grow"><b>${E(x.d.name)}</b><small>${k==='yes'?(x.pk?'Picks up at '+E(h12(x.pk)):'No pickup time yet'):k==='no'?'Off tomorrow':'No answer yet'}${x.s&&x.s.backup?' · backup':''}</small></div><div class="acts">${k!=='yes'?`<button type="button" class="btn ghost sm" data-crew="${E(x.d.id)}|yes">Working</button>`:''}${k!=='no'?`<button type="button" class="btn ghost sm" data-crew="${E(x.d.id)}|no">Off</button>`:''}${x.d.phone&&k==='none'?`<a class="btn ghost sm" href="sms:${E(dig(x.d.phone))}?&body=${encodeURIComponent('Hi '+first(x.d.name)+', are you working tomorrow? Tap Yes or No on your driver page.')}">Ask</a>`:''}</div></div>`;
 const pk={};C.yes.forEach(x=>{if(x.pk)pk[x.pk]=(pk[x.pk]||0)+1});
 setHTML('tom',(C.yes.length||C.no.length||C.none.length)?`${Object.keys(pk).length?`<p class="note" style="margin:0 0 6px">Pickups: ${Object.keys(pk).sort().map(k=>E(h12(k))+' ('+pk[k]+')').join(', ')}</p>`:''}<p class="grp">WORKING · ${C.yes.length}</p>${C.yes.map(x=>row(x,'yes')).join('')||'<p class="note">Nobody yet.</p>'}${C.none.length?`<p class="grp">NO ANSWER · ${C.none.length}</p>${C.none.map(x=>row(x,'none')).join('')}`:''}${C.no.length?`<p class="grp">OFF · ${C.no.length}</p>${C.no.map(x=>row(x,'no')).join('')}`:''}`:`<div class="empty"><b>No active drivers</b></div>`);
 const L=S.late.filter(l=>l.date===t);setHTML('late',L.length?L.map(l=>`<div class="li"><div class="grow"><b>${E(dName(l.driverId))}</b><small>About ${E(l.mins)} min late · ${E(LATE[l.reason]||'Other')}${l.note?' · “'+E(l.note)+'”':''} · told us ${E(tm(l.at))}</small></div></div>`).join(''):`<div class="empty"><b>Everyone's on time</b>Drivers tap "I'm running late" on their page.</div>`);
 const RC=S.handrcpt.filter(r=>r.date===t);setHTML('rcpt',RC.length?RC.map(r=>{const m=(r.missing||[]).length;return`<div class="li"><div class="grow"><b>${E(dName(r.driverId))}</b><small>${m?`<span style="color:var(--bad)">${m} missing</span> · `:''}${r.count-m} of ${r.count} received · ${E(r.how==='scan'?'scanned':'tapped')} ${E(tm(r.confirmedAt))}</small></div><span class="pill ${m?'bad':'ok'}">${m?'Check':'All there'}</span></div>`}).join(''):`<div class="empty"><b>No receipts yet today</b>Make a handoff QR from Assign; the driver confirms on their page.</div>`);
 const B=S.baton.filter(b=>b.date===t);setHTML('baton',B.length?B.map(b=>`<div class="li"><div class="grow"><b>${E(dName(b.driverId))}</b><small>${pl(b.count||0,'package')} · ${E(b.reason)}${b.toName?' · passed to '+E(b.toName):''}</small></div>${b.status==='open'?`<button type="button" class="btn sm" data-baton="${E(b.id)}">Give to…</button>`:`<span class="pill ${b.status==='passed'?'ok':''}">${E(b.status)}</span>`}</div>`).join(''):`<div class="empty"><b>No route passes today</b>A driver who can't finish asks from their page.</div>`)}
document.addEventListener('click',async e=>{const b=e.target.closest('[data-crew]');if(!b)return;e.preventDefault();const[id,rep]=b.dataset.crew.split('|'),d=S.drivers.find(x=>x.id===id);if(!d)return;const dt=addDays(today(),1),k=dt+'_'+id,old=S.schedule.find(x=>x.id===k)||{};
 b.disabled=true;if(await save('schedule/'+k,{asked:null,reply:'',pickup:'',...old,id:k,date:dt,driverId:id,name:d.name,reply:rep,repliedAt:Date.now(),via:'manager'}))toast(first(d.name)+(rep==='yes'?' is working tomorrow':' is off tomorrow'),()=>Object.keys(old).length?save('schedule/'+k,old):merge('schedule/'+k,{reply:''}));b.disabled=false});

// ---------- drivers ----------
let dQ='';
function rDrivers(){const t=today(),c=dayCounts(t),q=dQ.trim().toLowerCase(),L=S.drivers.filter(d=>working(d)||c.byDrv[d.id]).filter(d=>!q||d.name.toLowerCase().includes(q)).sort((a,b)=>((c.byDrv[b.id]||{}).n||0)-((c.byDrv[a.id]||{}).n||0)||a.name.localeCompare(b.name));
 $('dCount').textContent=pl(L.length,'driver');
 setHTML('dList',L.length?L.map(d=>{const x=c.byDrv[d.id]||{n:0,delivered:0,out:0,und:0},Lv=S.live.find(l=>l.driverId===d.id&&l.date===t),sc=S.scans.filter(s=>s.driverId===d.id&&s.date===t).reduce((a,s)=>a+(s.items||[]).length,0),ck=S.checkins.filter(k=>k.driverId===d.id).sort((a,b)=>b.at-a.at)[0],sch=S.schedule.find(s=>s.driverId===d.id&&s.date===t),o=openDrv==='d:'+d.id;
  return`<div class="drvbox"><button type="button" data-drvopen="${E(d.id)}" aria-expanded="${o}"><span class="av drv">${E(ini(d.name))}</span><span class="grow" style="flex:1"><b>${E(d.name)}</b><small class="note" style="display:block">${E(d.status)}${sch&&sch.reply==='yes'?' · working today':''}${Lv?' · '+E(LIVE[Lv.status]||Lv.status):''}</small></span><span class="n">${x.n}</span></button>
  ${o?`<div class="mini"><div><b>${x.n}</b>assigned</div><div><b>${sc}</b>scanned by them</div><div><b>${x.delivered}</b>delivered</div><div><b style="${x.und?'color:var(--bad)':''}">${x.und}</b>not delivered</div></div>
   <div class="row" style="margin:10px 0">${d.phone?`<a class="btn ghost sm" href="tel:${E(dig(d.phone))}">${SV(IC.phone,16)}Call</a><a class="btn ghost sm" href="sms:${E(dig(d.phone))}">${SV(IC.msg,16)}Text</a>`:''}<button type="button" class="btn ghost sm" data-ckfor="${E(d.id)}">Log check-in</button></div>
   <p class="note" style="margin:0 0 8px">${ck?`Last check-in: ${E(ck.kind)} · ${E(niceDay(ymd(ck.at)))} — ${E(ck.text)}`:'No check-ins logged yet.'}</p>`:''}</div>`}).join(''):`<div class="empty"><b>No drivers match</b></div>`);
 if(!$('ckForm').__h){$('ckForm').innerHTML=`<div class="g2"><label>Driver<select id="ckD" data-k="ckD"></select></label><label>How<select id="ckK" data-k="ckK"><option value="call">Call</option><option value="text">Text</option><option value="in person">In person</option></select></label></div><label>What happened<textarea id="ckT" data-k="ckT" maxlength="500" placeholder="e.g. Checked in at the warehouse, 42 packages"></textarea></label><button type="button" class="btn sm" id="ckGo">Save check-in</button>`;$('ckForm').__h=1}
 const sel=$('ckD'),opts='<option value="">Choose a driver…</option>'+S.drivers.filter(working).sort((a,b)=>a.name.localeCompare(b.name)).map(d=>`<option value="${E(d.id)}">${E(d.name)}</option>`).join('');if(sel.__o!==opts){const v=sel.value;sel.innerHTML=opts;sel.value=v;sel.__o=opts}
 const CK=S.checkins.slice().sort((a,b)=>b.at-a.at).slice(0,15);setHTML('ckList',CK.length?CK.map(k=>`<div class="li"><div class="grow"><b>${E(k.name||dName(k.driverId))} <span class="pill">${E(k.kind)}</span></b><small>${E(k.text)} · ${E(niceDay(ymd(k.at)))} ${E(tm(k.at))} · ${E(String(k.by||'').split('@')[0])}</small></div></div>`).join(''):`<div class="empty"><b>No check-ins yet</b>Log calls, texts and warehouse check-ins here.</div>`);
 const M=S.msgs.map(m=>{const it=m.items||[],un=it.filter(i=>i.from==='driver'&&ms(i.at)>(+m.readTeam||0)).length,d=S.drivers.find(x=>x.id===m.driverId);return{m,it,un,d,last:it[it.length-1]}}).filter(x=>x.it.length).sort((a,b)=>b.un-a.un||ms(b.last.at)-ms(a.last.at));
 const un=M.reduce((a,x)=>a+x.un,0);$('msgN').hidden=!un;$('msgN').textContent=un;
 setHTML('msgs',M.length?M.slice(0,20).map(x=>{const o=openMsg===x.m.id;return`<div class="drvbox"><button type="button" data-msgopen="${E(x.m.id)}" aria-expanded="${o}"><span><b>${E(x.d?x.d.name:'Driver')}</b><small class="note" style="display:block">${E(String(x.last.text||'').slice(0,70))}</small></span>${x.un?`<span class="pill bad">${x.un} new</span>`:''}</button>
  ${o?`<div class="thread">${x.it.slice(-30).map(i=>`<p class="${i.from==='driver'?'d':'t'}">${E(i.text)}<small>${E(i.from==='driver'?first(x.d&&x.d.name):i.by||'Team')} · ${E(tm(ms(i.at)))}</small></p>`).join('')}</div><label>Reply<textarea id="msgT" data-k="msgT" maxlength="500"></textarea></label><button type="button" class="btn sm" data-msgsend="${E(x.m.id)}">Send</button>`:''}</div>`}).join(''):`<div class="empty"><b>No messages</b>Drivers write from the Help tab on their page.</div>`)}
document.addEventListener('input',e=>{if(e.target.id==='dQ'){dQ=e.target.value;paintNow()}});
document.addEventListener('click',async e=>{const b=e.target.closest('[data-drvopen],[data-ckfor],#ckGo,[data-msgopen],[data-msgsend]');if(!b)return;e.preventDefault();
 if(b.dataset.drvopen){openDrv=openDrv==='d:'+b.dataset.drvopen?'':'d:'+b.dataset.drvopen;paintNow();return}
 if(b.dataset.ckfor){$('ckD').value=b.dataset.ckfor;$('ckT').focus();return}
 if(b.id==='ckGo'){const id=$('ckD').value,d=S.drivers.find(x=>x.id===id),text=$('ckT').value.trim().slice(0,500);if(!d)return toast('Choose a driver');if(!text)return toast('Write what happened');if(VIEWAS&&!confirm('Save this check-in as the team?'))return;
  b.disabled=true;const cid='c'+Date.now().toString(36)+Math.random().toString(36).slice(2,6);if(await save('checkins/'+cid,{driverId:id,name:d.name,kind:$('ckK').value,text,by:ME,at:Date.now()})){$('ckT').value='';toast('Check-in saved')}b.disabled=false;return}
 if(b.dataset.msgopen){const k=b.dataset.msgopen;openMsg=openMsg===k?'':k;paintNow();if(openMsg){const m=S.msgs.find(x=>x.id===k);if(m&&(m.items||[]).some(i=>i.from==='driver'&&ms(i.at)>(+m.readTeam||0))){const n={...m};delete n.id;n.readTeam=Date.now();save('msgs/'+k,n)}}return}
 const k=b.dataset.msgsend,m=S.msgs.find(x=>x.id===k),text=($('msgT')||{}).value.trim().slice(0,500);if(!m)return;if(!text)return toast('Write a message first');
 const n={...m};delete n.id;n.items=[...(m.items||[]),{from:'team',by:first(ROLE.name)||'Manager',text,at:Date.now()}];n.readTeam=Date.now();b.disabled=true;if(await save('msgs/'+k,n)){toast('Sent');$('msgT').value=''}b.disabled=false});

// ---------- account ----------
function rMe(){const nm=VIEWAS?'Preview':ROLE.name||ME;$('meAv').textContent=ini(nm);$('meName').textContent=nm;$('meEmail').textContent=(VIEWAS?'Signed in as ':'')+ME+(VIEWAS?'':' · Manager');
 const t=(()=>{try{return JSON.parse(localStorage.getItem('uxPrefs')||'{}').t||0}catch(e){return 0}})();document.querySelectorAll('#tSize [data-t]').forEach(b=>b.setAttribute('aria-pressed',String(+b.dataset.t===t)));
 const d=ROLE.driverId&&S.drivers.find(x=>x.id===ROLE.driverId);
 setHTML('myDrv',d&&d.portal&&!VIEWAS?`<a class="btn ghost block" href="driver.html?k=${encodeURIComponent(d.portal)}">${SV(IC.link)}My driver page</a><p class="note" style="margin:6px 0 0">Your deliveries, driving pay and crew answers stay on your driver page.</p>`:'');
 if(VIEWAS){setHTML('myHours','<p class="note">The manager\'s own hours show here for her.</p>');return}
 const W=week(),L=mine().slice().sort((a,b)=>b.date.localeCompare(a.date)||(b.start||'').localeCompare(a.start||'')).slice(0,30),byT={};
 W.L.forEach(h=>{const tg=h.tasks&&h.tasks.length?h.tasks:['other'];tg.forEach(k=>byT[k]=(byT[k]||0)+hrsOf(h)/tg.length)});
 setHTML('myHours',`<div class="ik"><div><b>${hm(W.tot)}</b><span>This week (Mon–Sun)</span></div><div><b>${fm2(W.tot*MY.rate)}</b><span>Estimated at ${fm2(MY.rate)}/hr</span></div><div><b>${W.L.filter(h=>h.ok).length}/${W.L.length}</b><span>Shifts approved</span></div></div>
  ${Object.keys(byT).length?`<div style="margin-top:10px">${Object.entries(byT).sort((a,b)=>b[1]-a[1]).map(([k,v])=>`<div class="hb"><span class="lb">${E(TN[k]||k)}</span><span class="tr"><i style="width:${Math.max(4,Math.round(v/Math.max(...Object.values(byT))*100))}%"></i></span><span class="ct">${hm(v)}</span></div>`).join('')}</div>`:''}
  <h4>Shifts</h4>${L.length?L.map(h=>`<div class="li"><div class="grow"><b>${E(niceDay(h.date))} · ${E(h12(h.start))} – ${E(h12(h.end))} <span class="note">(${hm(hrsOf(h))})</span></b><small>${(h.tasks||[]).map(k=>E(TN[k]||k)).join(', ')}${h.note?' · '+E(h.note):''}</small><div class="pills">${h.ok?'<span class="pill ok">Approved</span>':'<span class="pill">Waiting for approval</span>'}${h.fix?'<span class="pill warn">Fixed punch</span>':''}</div></div>${h.ok?'':`<button type="button" class="btn ghost sm" data-hfix="${E(h.id)}">Fix</button>`}</div>`).join(''):'<div class="empty"><b>No shifts yet</b>Clock in on Today.</div>'}
  <h4>Missed a punch?</h4><p class="note" style="margin:0 0 6px">Add or fix a shift. Konnor sees it flagged before he approves.</p>
  <div class="g2"><label>Date<input type="date" id="fxD" data-k="fxD" max="${today()}"></label><label>Task<select id="fxK" data-k="fxK">${TASKS.map(([k,l])=>`<option value="${k}">${E(l)}</option>`).join('')}</select></label><label>Start<input type="time" id="fxS" data-k="fxS"></label><label>End<input type="time" id="fxE" data-k="fxE"></label></div>
  <label>Why (required)<input id="fxN" data-k="fxN" maxlength="200" placeholder="Forgot to clock out"></label><input type="hidden" id="fxId" value=""><button type="button" class="btn sm" id="fxGo">Save shift</button>`)}
document.addEventListener('click',async e=>{const b=e.target.closest('#tSize [data-t],[data-hfix],#fxGo');if(!b)return;e.preventDefault();
 if(b.dataset.t!=null){const t=+b.dataset.t;let p={};try{p=JSON.parse(localStorage.getItem('uxPrefs')||'{}')}catch(x){}p.t=t;try{localStorage.setItem('uxPrefs',JSON.stringify(p))}catch(x){}const h=document.documentElement;h.classList.toggle('uxT1',t===1);h.classList.toggle('uxT2',t===2);rMe();return}
 if(b.dataset.hfix){const h=mine().find(x=>x.id===b.dataset.hfix);if(!h)return;$('fxD').value=h.date;$('fxS').value=h.start||'';$('fxE').value=h.end||'';$('fxK').value=(h.tasks||['other'])[0];$('fxN').value='';$('fxId').value=h.id;$('fxN').focus();return}
 const dt=$('fxD').value,s=$('fxS').value,en=$('fxE').value,why=$('fxN').value.trim().slice(0,200),id=$('fxId').value;
 if(!/^\d{4}-\d\d-\d\d$/.test(dt)||dt>today())return toast('Pick the day (today or earlier)');if(!/^\d\d:\d\d$/.test(s)||!/^\d\d:\d\d$/.test(en)||en<=s)return toast('Start must be before end');if(!why)return toast('Say why you are fixing it');
 const old=id&&mine().find(x=>x.id===id);if(old&&old.ok)return toast('That shift is already approved');const hid=id||'m'+Date.now().toString(36);
 const v={id:hid,person:ROLE.clockName||ROLE.name||ME,date:dt,start:s,end:en,note:why,by:ME,kind:'mgr',tasks:old&&old.tasks&&old.tasks.length?old.tasks:[$('fxK').value],fix:true};
 b.disabled=true;if(await save('hours/'+hid,v)){toast('Saved — flagged for Konnor to check');['fxD','fxS','fxE','fxN','fxId'].forEach(i=>$(i).value='')}b.disabled=false});

function rDots(){const AL=allAlerts().filter(a=>a.hot).length;$('dotToday').hidden=!AL;$('dotToday').textContent=AL>9?'9+':AL;
 const un=S.msgs.reduce((a,m)=>a+(m.items||[]).filter(i=>i.from==='driver'&&ms(i.at)>(+m.readTeam||0)).length,0);$('dotDrv').hidden=!un;$('dotDrv').textContent=un>9?'9+':un}
// assign.js labels Konnor's own route "(me)"; on the manager page that route is Konnor's, not hers.
new MutationObserver(()=>{document.querySelectorAll('#secAssign small').forEach(x=>{if(x.childElementCount===0&&x.textContent.trim()==='(me)')x.textContent='(owner)'})}).observe($('secAssign'),{childList:true,subtree:true,characterData:true});
window.DA_MGR={dayCounts,crewFor,week,get state(){return{PANE,CURV,ROLE,VIEWAS,ME}},paint:paintNow,TASKS};
addEventListener('online',paint);

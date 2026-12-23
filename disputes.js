// Dispute log (main app add-on): client claims and package issues, with evidence and a printable summary for the client.
// Team (Konnor + Bryan) log and work disputes. Only Konnor sees or edits money: the claim amount and the deduction
// decision live in disputemoney/{id}, which only his account can read or write. Nothing here ever changes pay.
// HR (hrdash.html) gets a read-only list through DA_DISPUTES.mountHR(...).
// Data
//  disputes/{id}     {date, account, tracking:[..], num, driverId, type, desc, status, outcome, outcomeNote, timeline:[{s,o,n,by,at}], evN, by, at, upd}
//  disputemoney/{id} {amount (number|absent), deduct (text), at}   Konnor only
//  dispev/{id}_{n}   {did, img (jpeg data URL < 1 MB), cap, by, at}  new photos; team writes, team + HR read
// Existing photos are pulled in automatically (not copied): not-delivered photos (undeliv) for those tracking numbers and
// the driver's end-of-day report photo for that day.
(function(){
'use strict';
const D=()=>window.DA;
const FB='https://www.gstatic.com/firebasejs/10.12.2/';
const TYPES={missing:'Missing package',damaged:'Damaged',address:'Wrong address',late:'Late delivery',chargeback:'Chargeback',other:'Other'};
const STAT={open:'Open',investigating:'Investigating',resolved:'Resolved'};
const OUT={ours:'Our fault',client:'Client error',driver:'Driver fault',unresolved:'Unresolved'};
const UREASON={address:'Address wrong or doesn\'t exist',access:'Gate, code or building access',closed:'Business closed',signature:'Needs a signature, nobody home',nosafe:'No safe place to leave it',refused:'Customer refused',damaged:'Damaged package',unsafe:'Dog or unsafe',other:'Other'};
const CLAIM={not_received:'Customer says not received',stolen:'Marked stolen / missing',found:'Found — delivered',returned:'Returned to warehouse'};
const LIM={trk:50,desc:2000,note:300,onote:1000,deduct:500,ev:40,tl:60};
const X={list:[],money:{},ev:{},evBusy:{},claims:[],claimsOn:false,started:false,v:'list',open:'',f:{st:'active',acct:'',drv:'',q:''},form:null,pend:[],busy:false,tq:'',stEdit:'',stNote:'',stOut:'',moneyEdit:false};
let F=null,FS=null;
async function fbm(){if(F)return F;const A=await import(FB+'firebase-app.js'),M=await import(FB+'firebase-firestore.js');let app=null;try{app=A.getApp?A.getApp():null}catch(e){}FS=app?M.getFirestore(app):M.getFirestore();F=M;return M}
const css=`
.dsp{--dspl:rgba(255,255,255,.08)}
.dsp .kp{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;margin:0 0 12px}.dsp .kp div{border:1px solid var(--line);border-radius:14px;padding:10px 8px;text-align:center;background:rgba(255,255,255,.02)}
.dsp .kp b{display:block;font:700 24px/1.1 'Space Grotesk',sans-serif}.dsp .kp small{color:var(--soft);font-size:11.5px}.dsp .kp .hot b{color:var(--bad)}
@media (max-width:420px){.dsp .kp{grid-template-columns:repeat(2,minmax(0,1fr))}}
.dsp .tb{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:0 0 10px}.dsp .tb select,.dsp .tb input{flex:1 1 140px;min-height:42px;margin:0}
.dsp .seg{display:inline-flex;border:1px solid var(--line);border-radius:12px;overflow:hidden;flex:1 1 100%}.dsp .seg button{flex:1;min-height:40px;border:0;background:transparent;color:var(--soft);font-weight:700;cursor:pointer}.dsp .seg button[aria-pressed="true"]{background:rgba(212,175,55,.16);color:var(--gold)}
.dsp .row{display:block;width:100%;text-align:left;background:transparent;border:0;border-top:1px solid var(--line);padding:12px 2px;color:inherit;cursor:pointer;font:inherit}.dsp .row:first-child{border-top:0}
.dsp .row .l1{display:flex;justify-content:space-between;gap:8px;align-items:center;flex-wrap:wrap}.dsp .row .l2{color:var(--soft);font-size:13.5px;margin-top:3px}
.dsp .ch{display:inline-flex;align-items:center;font-size:12px;font-weight:700;padding:3px 9px;border-radius:99px;border:1px solid var(--line);white-space:nowrap}
.dsp .ch.open{color:var(--warn,#f0c674);border-color:rgba(240,198,116,.5)}.dsp .ch.investigating{color:#9ecbff;border-color:rgba(158,203,255,.5)}.dsp .ch.resolved{color:var(--ok,#7fd99b);border-color:rgba(127,217,155,.5)}
.dsp .ch.old{color:var(--bad);border-color:rgba(255,138,128,.55);background:rgba(255,138,128,.07)}.dsp .ch.gold{color:var(--gold);border-color:rgba(212,175,55,.5)}
.dsp label{display:block;font-weight:600;font-size:14px;margin:10px 0 0}.dsp label input,.dsp label select,.dsp label textarea{display:block;width:100%;box-sizing:border-box;margin-top:4px}
.dsp textarea{min-height:84px;resize:vertical}
.dsp .g2{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:0 10px}@media (max-width:420px){.dsp .g2{grid-template-columns:1fr}}
.dsp .chips{display:flex;flex-wrap:wrap;gap:6px;margin-top:6px}.dsp .tk{display:inline-flex;align-items:center;gap:4px;font:600 12.5px ui-monospace,Menlo,monospace;padding:5px 6px 5px 9px;border-radius:9px;border:1px solid rgba(212,175,55,.45);background:rgba(212,175,55,.08);max-width:100%;overflow-wrap:anywhere}
.dsp .tk button{border:0;background:transparent;color:var(--soft);font-size:16px;line-height:1;cursor:pointer;min-width:28px;min-height:28px}
.dsp .sug{border:1px solid var(--line);border-radius:12px;margin-top:6px;overflow:hidden}.dsp .sug button{display:block;width:100%;text-align:left;border:0;border-top:1px solid var(--line);background:rgba(255,255,255,.02);color:inherit;padding:9px 10px;cursor:pointer;font:inherit;font-size:14px}.dsp .sug button:first-child{border-top:0}
.dsp .sug small{color:var(--soft)}.dsp .mono{font-family:ui-monospace,Menlo,monospace;overflow-wrap:anywhere}
.dsp .btns{display:flex;flex-wrap:wrap;gap:8px;margin-top:12px}.dsp .btns .btn{flex:1 1 auto}
.dsp .tl{list-style:none;margin:8px 0 0;padding:0 0 0 14px;border-left:2px solid rgba(212,175,55,.35)}.dsp .tl li{position:relative;padding:0 0 10px 6px;font-size:14px}.dsp .tl li::before{content:'';position:absolute;left:-21px;top:5px;width:10px;height:10px;border-radius:50%;background:var(--gold)}
.dsp .tl li span{display:block;color:var(--soft);font-size:12.5px}
.dsp .ph{display:grid;grid-template-columns:repeat(auto-fill,minmax(96px,1fr));gap:8px;margin-top:8px}.dsp .ph figure{margin:0;position:relative}.dsp .ph img{width:100%;aspect-ratio:1;object-fit:cover;border-radius:10px;border:1px solid var(--line);display:block;cursor:zoom-in}
.dsp .ph figcaption{font-size:11.5px;color:var(--soft);margin-top:3px;overflow-wrap:anywhere}.dsp .ph .rm{position:absolute;top:4px;right:4px;border:0;border-radius:99px;background:rgba(0,0,0,.7);color:#fff;min-width:30px;min-height:30px;cursor:pointer}
.dsp .pkg{border-top:1px solid var(--line);padding:10px 0}.dsp .pkg:first-child{border-top:0}
.dsp .own{border:1px solid rgba(212,175,55,.45);border-radius:14px;padding:12px;margin-top:12px;background:rgba(212,175,55,.05)}
.dsp .back{display:inline-block;margin:0 0 10px;color:var(--gold);background:none;border:0;font:inherit;font-weight:700;cursor:pointer;padding:6px 0;min-height:40px}
.dsp .empty{padding:18px 6px;text-align:center;color:var(--soft)}
.dspPrint{position:fixed;inset:0;z-index:2147483000;overflow:auto;background:#fff;color:#111;font:14px/1.5 Inter,system-ui,sans-serif;-webkit-overflow-scrolling:touch}
html.uxT2 .dspPrint{zoom:1.22}
.dspPrint .ptb{position:sticky;top:0;display:flex;gap:8px;justify-content:flex-end;padding:10px 14px;background:#0b0b0b;border-bottom:2px solid #d4af37}
.dspPrint .ptb button{min-height:42px;padding:0 16px;border-radius:12px;font:700 15px Inter,sans-serif;cursor:pointer;border:2px solid #d4af37;background:#d4af37;color:#0b0b0b}.dspPrint .ptb button.gh{background:transparent;color:#d4af37}
.dspPrint .doc{max-width:760px;margin:0 auto;padding:24px 18px 40px;box-sizing:border-box}
.dspPrint h1{font:700 24px/1.2 'Space Grotesk',Inter,sans-serif;margin:0}.dspPrint h2{font:700 17px 'Space Grotesk',Inter,sans-serif;margin:22px 0 6px;border-bottom:2px solid #d4af37;padding-bottom:4px}
.dspPrint .lh{display:flex;justify-content:space-between;gap:12px;align-items:flex-end;border-bottom:3px solid #111;padding-bottom:10px;margin-bottom:12px;flex-wrap:wrap}.dspPrint .lh b{font:700 15px 'Space Grotesk',sans-serif;letter-spacing:.04em}
.dspPrint table{width:100%;border-collapse:collapse}.dspPrint td{padding:5px 6px;border-bottom:1px solid #ddd;vertical-align:top}.dspPrint td:first-child{color:#555;width:34%}
.dspPrint ul{margin:6px 0 0;padding-left:18px}.dspPrint .pk{break-inside:avoid;page-break-inside:avoid;margin-top:10px}
.dspPrint .phs{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;margin-top:8px}.dspPrint figure{margin:0;break-inside:avoid;page-break-inside:avoid}.dspPrint figure img{width:100%;max-height:340px;object-fit:contain;border:1px solid #ccc;border-radius:6px;background:#f4f4f4}.dspPrint figcaption{font-size:12px;color:#444}
.dspPrint .mono{font-family:ui-monospace,Menlo,monospace;overflow-wrap:anywhere}.dspPrint .ft{margin-top:24px;font-size:12px;color:#555}
@media print{body{display:none!important}html{background:#fff!important}.dspPrint{position:static;overflow:visible;zoom:1!important}.dspPrint .ptb{display:none}.dspPrint .doc{padding:0;max-width:none}@page{margin:14mm}}
.dspZoom{position:fixed;inset:0;z-index:2147483001;background:rgba(0,0,0,.9);display:flex;align-items:center;justify-content:center;padding:14px}.dspZoom img{max-width:100%;max-height:100%;object-fit:contain;border-radius:8px}
.dspHR .row{display:block;width:100%;text-align:left;background:transparent;border:0;border-top:1px solid var(--line,#2b2b2b);padding:11px 2px;color:inherit;cursor:pointer;font:inherit}.dspHR .row:first-child{border-top:0}
`;
function style(){if(document.getElementById('dspCss'))return;const s=document.createElement('style');s.id='dspCss';s.textContent=css;document.head.appendChild(s)}
const esc=v=>String(v==null?'':v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pd=s=>{const [y,m,d]=String(s).split('-').map(Number);return Date.UTC(y,m-1,d)};
const daysSince=(s,t)=>/^\d{4}-\d\d-\d\d$/.test(s||'')?Math.round((pd(t)-pd(s))/864e5):0;
const niceD=s=>/^\d{4}-\d\d-\d\d$/.test(s||'')?new Date(pd(s)+12*36e5).toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'}):'';
const tm=v=>{v=+v||0;return v?new Date(v).toLocaleTimeString('en-US',{timeZone:'America/Phoenix',hour:'numeric',minute:'2-digit'}):''};
const dtm=v=>{v=+v||0;return v?new Date(v).toLocaleString('en-US',{timeZone:'America/Phoenix',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}):''};
const ms=v=>!v?0:typeof v==='number'?v:v.toMillis?v.toMillis():v.seconds?v.seconds*1000:+v||0;
const me=()=>{const u=D().user,em=String(u&&u.email||'').toLowerCase();return/bryan/.test(em)?'Bryan':/konnor/.test(em)?'Konnor':em.split('@')[0]||'Team'};
const short=n=>{const w=String(n||'').trim().split(/\s+/);return w.length>1?w[0]+' '+w[w.length-1][0].toUpperCase()+'.':w[0]||''};
const TRK=/^[A-Z0-9-]{4,40}$/;
const normT=v=>String(v||'').toUpperCase().replace(/[^A-Z0-9-]/g,'');
const newId=()=>{const a='abcdefghijkmnpqrstuvwxyz23456789',r=new Uint32Array(8);crypto.getRandomValues(r);return'dp'+D().today().replace(/-/g,'')+[...r].map(x=>a[x%a.length]).join('')};
function dName(id){if(!id)return'';if(/^own:/.test(id))return/bryan/.test(id)?'Bryan Corredor':'Konnor Cleveland';const d=(D().S.drivers||[]).find(x=>x.id===id);return d?d.name:'Unknown driver'}

// ---------- data from the app ----------
function accounts(){const c={};(D().S.deliveries||[]).forEach(x=>{const a=String(x.account||'').trim();if(a&&a!==D().OWNERS&&!(D().S.drivers||[]).some(d=>d.name===a))c[a]=(c[a]||0)+(+x.packages||0)});X.list.forEach(x=>{if(x.account&&!(x.account in c))c[x.account]=0});return Object.keys(c).sort((a,b)=>c[b]-c[a]||a.localeCompare(b))}
// Every package the app knows about (intake 45 days, scans, not-delivered reports), by tracking number.
let pkIdx=null,pkSig=null;
function pkIndex(){const S=D().S,sg=[S.intake,S.scans,S.undelivAll||S.undeliv];if(pkIdx&&pkSig&&sg.every((x,i)=>x===pkSig[i]))return pkIdx;const o={};
 const put=(t,v)=>{if(!t)return;const c=o[t]||(o[t]={t,num:'',date:'',driverId:''});if(v.num&&!c.num)c.num=String(v.num);if(v.date&&(!c.date||v.date>c.date))c.date=v.date;if(v.driverId&&!c.driverId)c.driverId=v.driverId;if(v.und)c.und=true};
 (S.intake||[]).forEach(r=>{const pk=r.pk||{};Object.keys(pk).forEach(t=>{const v=pk[t]||{};put(t,{num:/^[0-9]{1,6}$/.test(String(v.num||''))?v.num:'',date:r.date||r.id,driverId:v.d||''})})});
 (S.scans||[]).forEach(s=>(s.items||[]).forEach(i=>i&&i.t&&put(i.t,{date:s.date,driverId:s.driverId})));
 (S.undelivAll||S.undeliv||[]).forEach(u=>put(u.tracking,{num:u.num||'',date:u.date,driverId:u.driverId,und:1}));
 pkIdx=o;pkSig=sg;return o}
function suggest(q){q=String(q||'').trim();if(q.length<2)return[];const I=pkIndex(),num=/^#?\d{1,6}$/.test(q)?q.replace('#',''):'',T=normT(q);
 return Object.values(I).filter(p=>(num&&p.num===num)||(T.length>=3&&p.t.includes(T))).sort((a,b)=>(b.date||'').localeCompare(a.date||'')).slice(0,8)}
// Package history for the evidence summary: warehouse, assignment, driver scans, not-delivered, case changes.
function history(t){const S=D().S,ev=[];
 (S.intake||[]).forEach(r=>{const v=r.pk&&r.pk[t];if(!v)return;const dt=r.date||r.id;const by=/konnor/i.test(v.by||'')?'Konnor':/bryan/i.test(v.by||'')?'Bryan':'the team';
  ev.push({dt,at:ms(v.at),txt:`Received at the warehouse (scanned in by ${by})`});if(v.d)ev.push({dt,at:ms(v.as)||ms(v.at),txt:`Assigned to ${short(dName(v.d))}`,drv:v.d});if(v.np)ev.push({dt,at:ms(v.at),txt:'Marked not picked up by us'})});
 (S.scans||[]).forEach(s=>(s.items||[]).forEach(i=>{if(i&&i.t===t)ev.push({dt:s.date,at:ms(i.at),txt:`Loaded and scanned by ${short(dName(s.driverId))}${i.m?' (typed in)':''}`,drv:s.driverId})}));
 (S.undelivAll||S.undeliv||[]).filter(u=>u.tracking===t).forEach(u=>{ev.push({dt:u.date,at:ms(u.at),txt:`Not delivered — ${UREASON[u.reason]||'Other'}${u.note?' · “'+u.note+'”':''}${u.img?' (photo taken)':''}`,drv:u.driverId});
  if(u.status&&u.status!=='open'&&u.status!=='mistake')ev.push({dt:u.date,at:ms(u.statusAt),txt:({returned:'Returned to warehouse',redelivered:'Delivered later',resolved:'Resolved'})[u.status]||u.status})});
 if(window.DAHANDOFF)DAHANDOFF.events(t).forEach(e=>ev.push({dt:e.dt,at:e.at,txt:e.x,drv:e.drv}));
 if(window.DA_BATON)DA_BATON.events(t).forEach(e=>ev.push({dt:e.dt,at:e.at,txt:e.x,drv:e.drv}));
 X.claims.filter(c=>c.id===t||c.t===t).forEach(c=>ev.push({dt:c.date||'',at:ms(c.at),txt:(CLAIM[c.status]||'Case: '+c.status)+(c.notes?' · '+c.notes:'')}));
 return ev.sort((a,b)=>(a.dt||'').localeCompare(b.dt||'')||(a.at||0)-(b.at||0))}
function curStatus(t){try{if(window.DAPKG&&DAPKG.status)return DAPKG.status(t)}catch(e){}const u=(D().S.undelivAll||[]).filter(x=>x.tracking===t).pop();return u?'Not delivered':''}
// Photos already in the app for these packages.
function autoPhotos(x){const S=D().S,out=[],seen=new Set();
 (x.tracking||[]).forEach(t=>(S.undelivAll||S.undeliv||[]).filter(u=>u.tracking===t&&typeof u.img==='string'&&u.img.startsWith('data:image/')).forEach(u=>{out.push({src:u.img,cap:`Not-delivered photo · ${t} · ${niceD(u.date)} ${tm(ms(u.imgAt)||ms(u.at))}`.trim()})}));
 const who=new Set();(x.tracking||[]).forEach(t=>history(t).forEach(e=>{if(e.drv&&!/^own:/.test(e.drv))who.add(e.drv+'|'+e.dt)}));if(x.driverId)(x.tracking||[]).forEach(t=>{const p=pkIndex()[t];if(p&&p.date)who.add(x.driverId+'|'+p.date)});
 (S.reports||[]).forEach(r=>{if(typeof r.img==='string'&&r.img.startsWith('data:image/')&&who.has(r.driverId+'|'+r.date)&&!seen.has(r.id)){seen.add(r.id);out.push({src:r.img,cap:`End-of-day report photo · ${short(dName(r.driverId))} · ${niceD(r.date)}`})}});
 return out}
async function loadEv(x){const n=+x.evN||0;if(!n)return;const need=[];for(let i=1;i<=n;i++){const k=x.id+'_'+i;if(!(k in X.ev)&&!X.evBusy[k])need.push(k)}if(!need.length)return;
 need.forEach(k=>X.evBusy[k]=1);try{const M=await fbm();await Promise.all(need.map(async k=>{try{const r=await M.getDoc(M.doc(FS,'dispev/'+k));X.ev[k]=r.exists()?{id:k,...r.data()}:null}catch(e){X.ev[k]=null}}))}finally{need.forEach(k=>delete X.evBusy[k])}paint()}
const upPhotos=x=>{const o=[];for(let i=1;i<=(+x.evN||0);i++){const v=X.ev[x.id+'_'+i];if(v&&typeof v.img==='string')o.push(v)}return o};
// Same photo shrinking as the license / insurance uploads (index.html shrinkImg): JPEG under ~0.7 MB, fits one record.
async function shrink(file){if(D().shrinkImg)return D().shrinkImg(file);const img=await new Promise((ok,no)=>{const u=URL.createObjectURL(file),i=new Image();i.onload=()=>ok(i);i.onerror=no;i.src=u});
 for(const [max,q] of [[1600,.72],[1400,.62],[1200,.55],[1000,.5],[800,.5]]){const k=Math.min(1,max/Math.max(img.naturalWidth,img.naturalHeight)),c=document.createElement('canvas');c.width=Math.round(img.naturalWidth*k);c.height=Math.round(img.naturalHeight*k);
  const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.drawImage(img,0,0,c.width,c.height);const u=c.toDataURL('image/jpeg',q);if(u.length<700000)return u}throw new Error('too big')}

// ---------- watch ----------
let tries=0;
function start(){if(X.started)return;const da=D();if(!da||!da.watch||!da.S||!da.S.loaded||!da.user){if(tries++<60)setTimeout(start,500);return}X.started=true;style();
 da.watch('disputes',docs=>{X.list=(docs||[]).map(x=>({...x,at:ms(x.at),upd:ms(x.upd),timeline:Array.isArray(x.timeline)?x.timeline:[],tracking:Array.isArray(x.tracking)?x.tracking:[]}));pkIdx=null;paint();try{da.alertsRefresh&&da.alertsRefresh()}catch(e){}},()=>{});
 if(da.owner)da.watch('disputemoney',docs=>{const o={};(docs||[]).forEach(x=>o[x.id]=x);X.money=o;paint()},()=>{});
 try{da.section('disputes',{owner:'disp',title:'Disputes',kicker:'Client claims',note:'Log a client claim or package issue, keep the evidence, and print a summary for the client.',
  tile:{label:'Disputes',icon:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l8 4v5c0 4.5-3.4 8.3-8 9-4.6-.7-8-4.5-8-9V7z"/><path d="M12 8v5M12 16v.5"/></svg>',num:()=>String(active().length),sub:()=>{const o=old().length,a=active().length;return o?`open · ${o} over 3 days`:a?'open':'none open'},hot:()=>old().length>0}})}catch(e){console.error('disputes',e)}}
function claimsOn(){if(X.claimsOn)return;X.claimsOn=true;try{D().watch('claims',docs=>{X.claims=docs||[];paint()},()=>{})}catch(e){}}
const active=()=>X.list.filter(x=>x.status!=='resolved');
const old=()=>{const t=D().today();return active().filter(x=>daysSince(x.date,t)>3)};

// ---------- render ----------
function host(){try{return D().section('disputes',{owner:'disp'})}catch(e){return null}}
function paint(force){if(!X.started||D().view!=='disputes')return;const h=host();if(!h)return;claimsOn();
 let el=document.getElementById('dspApp');if(!el){el=document.createElement('div');el.id='dspApp';el.className='dsp';h.appendChild(el)}
 const ae=document.activeElement;if(!force&&el.contains(ae)&&ae.matches('input[type=text],input[type=search],input[type=number],textarea')&&!ae.dataset.live)return;
 el.innerHTML=X.v==='new'||X.v==='edit'?formHtml():X.v==='detail'&&X.list.some(x=>x.id===X.open)?detailHtml():listHtml();
 if(X.v==='detail'){const x=X.list.find(y=>y.id===X.open);if(x)loadEv(x)}
 if(X.focus){const f=document.getElementById(X.focus);X.focus='';if(f){f.focus({preventScroll:true});try{const n=f.value.length;f.setSelectionRange(n,n)}catch(e){}}}}
function filtered(){const f=X.f,q=f.q.trim().toLowerCase(),qT=normT(f.q);return X.list.filter(x=>(f.st==='all'||(f.st==='active'?x.status!=='resolved':x.status==='resolved'))&&(!f.acct||x.account===f.acct)&&(!f.drv||x.driverId===f.drv)
  &&(!q||(x.tracking||[]).some(t=>qT.length>=3&&t.includes(qT))||String(x.num||'')===q.replace('#','')||String(x.desc||'').toLowerCase().includes(q)||String(x.account||'').toLowerCase().includes(q)))
 .sort((a,b)=>(a.status==='resolved')-(b.status==='resolved')||(b.date||'').localeCompare(a.date||'')||(b.at||0)-(a.at||0))}
function listHtml(){const t=D().today(),A=active(),O=old(),inv=X.list.filter(x=>x.status==='investigating').length,res30=X.list.filter(x=>x.status==='resolved'&&daysSince(x.date,t)<=30).length;
 const acc=[...new Set(X.list.map(x=>x.account).filter(Boolean))].sort(),drv=[...new Set(X.list.map(x=>x.driverId).filter(Boolean))],L=filtered();
 return`<div class="kp"><div><b>${A.length}</b><small>Open</small></div><div><b>${inv}</b><small>Investigating</small></div><div class="${O.length?'hot':''}"><b>${O.length}</b><small>Over 3 days</small></div><div><b>${res30}</b><small>Resolved · 30 days</small></div></div>
 <div class="btns" style="margin:0 0 12px"><button type="button" class="btn" data-dsp="new">+ Log a dispute</button></div>
 <div class="tb"><div class="seg" role="group" aria-label="Show">${[['active','Open'],['resolved','Resolved'],['all','All']].map(([k,l])=>`<button type="button" data-dspst="${k}" aria-pressed="${X.f.st===k}">${l}</button>`).join('')}</div>
  <select id="dspFAcct" aria-label="Client"><option value="">All clients</option>${acc.map(a=>`<option${a===X.f.acct?' selected':''}>${esc(a)}</option>`).join('')}</select>
  <select id="dspFDrv" aria-label="Driver"><option value="">All drivers</option>${drv.map(d=>`<option value="${esc(d)}"${d===X.f.drv?' selected':''}>${esc(dName(d))}</option>`).join('')}</select>
  <input type="search" id="dspFQ" placeholder="Tracking, #number or words" value="${esc(X.f.q)}" aria-label="Search disputes"></div>
 <div class="card" style="padding:4px 14px">${L.length?L.map(rowHtml).join(''):`<p class="empty">${X.list.length?'No disputes match.':'No disputes logged. When a client claims a package, log it here with the evidence.'}</p>`}</div>`}
function rowHtml(x){const t=D().today(),age=daysSince(x.date,t),n=(x.tracking||[]).length;
 return`<button type="button" class="row" data-dspopen="${esc(x.id)}"><div class="l1"><b>${esc(x.account||'No client')}</b><span><span class="ch">${esc(TYPES[x.type]||x.type)}</span> <span class="ch ${esc(x.status)}">${esc(x.status==='resolved'&&x.outcome?OUT[x.outcome]:STAT[x.status]||x.status)}</span></span></div>
 <div class="l2">${esc(niceD(x.date))} · ${n} ${n===1?'package':'packages'}${x.num?' · #'+esc(x.num):''}${x.driverId?' · '+esc(dName(x.driverId)):''}${x.status!=='resolved'&&age>3?` <span class="ch old">${age} days open</span>`:''}</div></button>`}
function formHtml(){const f=X.form,da=D(),acc=accounts(),drv=da.blLast((da.S.drivers||[]).filter(d=>d.status!=='Applicant'&&!/^a_/.test(d.id||'')).sort((a,b)=>a.name.localeCompare(b.name))),other=f.account&&!acc.includes(f.account);
 const sug=suggest(X.tq).filter(p=>!f.tracking.includes(p.t)),qT=normT(X.tq),typed=TRK.test(qT)&&!f.tracking.includes(qT)&&!pkIndex()[qT];
 return`<button type="button" class="back" data-dsp="list">← ${X.v==='edit'?'Back to dispute':'All disputes'}</button><div class="card"><h3 style="margin:0">${X.v==='edit'?'Edit dispute':'Log a dispute'}</h3>
 <div class="g2"><label>Date of the claim<input type="date" id="dspDate" value="${esc(f.date)}" max="${esc(da.today())}"></label>
 <label>Type<select id="dspType">${Object.entries(TYPES).map(([k,l])=>`<option value="${k}"${f.type===k?' selected':''}>${esc(l)}</option>`).join('')}</select></label></div>
 <label>Client account<select id="dspAcct"><option value="">Choose…</option>${acc.map(a=>`<option${a===f.account?' selected':''}>${esc(a)}</option>`).join('')}<option value="__other"${other||f.accOther?' selected':''}>Other (type it)</option></select></label>
 ${other||f.accOther?`<label>Client name<input type="text" id="dspAcctO" maxlength="60" value="${esc(other?f.account:'')}" data-live="1"></label>`:''}
 <label>Tracking numbers<input type="search" id="dspTq" placeholder="Type or paste tracking, or a handwritten #" value="${esc(X.tq)}" autocomplete="off" data-live="1"></label>
 ${sug.length||typed?`<div class="sug">${sug.map(p=>`<button type="button" data-dspadd="${esc(p.t)}"><span class="mono">${esc(p.t)}</span>${p.num?' · #'+esc(p.num):''}<br><small>${esc(niceD(p.date))}${p.driverId?' · '+esc(dName(p.driverId)):''}${p.und?' · not delivered report':''}</small></button>`).join('')}${typed?`<button type="button" data-dspadd="${esc(qT)}">Add <span class="mono">${esc(qT)}</span><br><small>Not in our records (last 45 days)</small></button>`:''}</div>`:X.tq.trim().length>=2?'<p class="note" style="margin:6px 0 0">No package matches. Paste the full tracking number to add it anyway.</p>':''}
 <div class="chips" id="dspTrk">${f.tracking.map(t=>`<span class="tk">${esc(t)}<button type="button" data-dsprm="${esc(t)}" aria-label="Remove ${esc(t)}">×</button></span>`).join('')}</div>
 <div class="g2"><label>Handwritten number on the box<input type="text" id="dspNum" inputmode="numeric" maxlength="12" value="${esc(f.num)}" placeholder="Optional"></label>
 <label>Driver involved<select id="dspDrv"><option value="">Not sure / none</option>${drv.map(d=>`<option value="${esc(d.id)}"${d.id===f.driverId?' selected':''}>${esc(d.name)}${da.isBL(d)?' (blacklisted)':''}</option>`).join('')}</select></label></div>
 ${da.owner?`<label>Claim amount (only you see this)<input type="number" id="dspAmt" min="0" max="100000" step="0.01" inputmode="decimal" value="${f.amount==null?'':esc(f.amount)}" placeholder="Optional"></label>`:''}
 <label>What happened<textarea id="dspDesc" maxlength="${LIM.desc}" placeholder="What the client says, what you know so far">${esc(f.desc)}</textarea></label>
 ${X.v==='new'?`<label class="btn ghost sm" style="display:inline-flex;cursor:pointer;margin-top:10px;width:auto">+ Add photos<input type="file" accept="image/*" multiple id="dspFiles" hidden></label>
 ${X.pend.length?`<div class="ph">${X.pend.map((u,i)=>`<figure><img src="${esc(u)}" alt="New photo ${i+1}"><button type="button" class="rm" data-dsppend="${i}" aria-label="Remove photo">×</button></figure>`).join('')}</div>`:''}
 <p class="note" style="margin:6px 0 0">Not-delivered photos for these packages are added automatically.</p>`:''}
 <p class="note" id="dspMsg" role="status" style="margin:8px 0 0">${esc(X.msg||'')}</p>
 <div class="btns"><button type="button" class="btn" data-dsp="save"${X.busy?' disabled':''}>${X.busy?'Saving…':X.v==='edit'?'Save changes':'Log dispute'}</button><button type="button" class="btn ghost" data-dsp="${X.v==='edit'?'detail':'list'}">Cancel</button></div></div>`}
function detailHtml(){const da=D(),x=X.list.find(y=>y.id===X.open),t=da.today(),age=daysSince(x.date,t),own=da.owner,m=X.money[x.id]||{};
 const auto=autoPhotos(x),up=upPhotos(x),loading=(+x.evN||0)>0&&up.length<(+x.evN||0)&&Object.keys(X.evBusy).some(k=>k.startsWith(x.id+'_'));
 const st=X.stEdit;
 return`<button type="button" class="back" data-dsp="list">← All disputes</button>
 <div class="card"><div class="l1" style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;align-items:center"><h3 style="margin:0">${esc(x.account||'No client')}</h3><span><span class="ch">${esc(TYPES[x.type]||x.type)}</span> <span class="ch ${esc(x.status)}">${esc(STAT[x.status])}</span>${x.status!=='resolved'&&age>3?` <span class="ch old">${age} days open</span>`:''}</span></div>
 <p class="note" style="margin:4px 0 0">Claim date ${esc(niceD(x.date))} · logged by ${esc(x.by||'')} ${esc(dtm(x.at))}${x.driverId?' · driver: '+esc(dName(x.driverId)):''}${x.num?' · box #'+esc(x.num):''}</p>
 ${x.desc?`<p style="margin:10px 0 0;white-space:pre-wrap">${esc(x.desc)}</p>`:''}
 ${x.status==='resolved'?`<p style="margin:10px 0 0"><span class="ch resolved">${esc(OUT[x.outcome]||'Resolved')}</span>${x.outcomeNote?` <span style="white-space:pre-wrap">${esc(x.outcomeNote)}</span>`:''}</p>`:''}
 <div class="btns"><button type="button" class="btn" data-dsp="print">Evidence summary</button><button type="button" class="btn ghost" data-dsp="edit">Edit</button>${own?`<button type="button" class="btn ghost" data-dsp="del">Delete</button>`:''}</div></div>
 <div class="card"><h3 style="margin:0 0 4px">Status</h3>
 ${st?`<div>${st==='resolved'?`<label>Outcome<select id="dspOut"><option value="">Choose…</option>${Object.entries(OUT).map(([k,l])=>`<option value="${k}"${X.stOut===k?' selected':''}>${esc(l)}</option>`).join('')}</select></label>`:''}
  <label>${st==='resolved'?'Outcome note':'Note (optional)'}<textarea id="dspStNote" maxlength="${st==='resolved'?LIM.onote:LIM.note}">${esc(X.stNote)}</textarea></label>
  <p class="note" id="dspMsg" role="status" style="margin:6px 0 0">${esc(X.msg||'')}</p>
  <div class="btns"><button type="button" class="btn" data-dsp="stsave"${X.busy?' disabled':''}>${st==='resolved'?'Resolve':st==='open'?'Reopen':'Mark investigating'}</button><button type="button" class="btn ghost" data-dsp="stcancel">Cancel</button></div></div>`
 :`<div class="btns">${x.status==='open'?'<button type="button" class="btn ghost" data-dspto="investigating">Mark investigating</button>':''}${x.status!=='resolved'?'<button type="button" class="btn ghost" data-dspto="resolved">Resolve…</button>':'<button type="button" class="btn ghost" data-dspto="open">Reopen</button>'}<button type="button" class="btn ghost" data-dspto="note">Add a note</button></div>`}
 <ul class="tl">${x.timeline.slice().reverse().map(e=>`<li><b>${esc(e.s==='note'?'Note':STAT[e.s]||e.s)}${e.o?' · '+esc(OUT[e.o]||e.o):''}</b>${e.n?` — ${esc(e.n)}`:''}<span>${esc(e.by||'')} · ${esc(dtm(e.at))}</span></li>`).join('')}</ul></div>
 ${own?`<div class="card own"><h3 style="margin:0 0 2px">Money (only you see this)</h3>
  ${X.moneyEdit?`<label>Claim amount<input type="number" id="dspAmtE" min="0" max="100000" step="0.01" inputmode="decimal" value="${m.amount==null?'':esc(m.amount)}"></label><label>Deduction decision note<textarea id="dspDed" maxlength="${LIM.deduct}" placeholder="e.g. No deduction: driver photo shows it at the door">${esc(m.deduct||'')}</textarea></label>
  <div class="btns"><button type="button" class="btn" data-dsp="msave"${X.busy?' disabled':''}>Save</button><button type="button" class="btn ghost" data-dsp="mcancel">Cancel</button></div>`
  :`<p style="margin:6px 0 0">Claim amount: <b>${m.amount!=null&&m.amount!==''?esc(da.money(+m.amount)):'—'}</b></p><p style="margin:4px 0 0;white-space:pre-wrap">Deduction decision: ${m.deduct?esc(m.deduct):'<span class="note">none written</span>'}</p><div class="btns"><button type="button" class="btn ghost sm" data-dsp="medit">Edit</button></div>`}
  <p class="note" style="margin:8px 0 0">Nothing is taken out of anyone's pay automatically. If you decide on a deduction, add it in Payroll yourself.</p></div>`:''}
 <div class="card"><h3 style="margin:0 0 4px">Evidence photos</h3>
  ${auto.length||up.length?`<div class="ph">${auto.map((p,i)=>`<figure><img src="${esc(p.src)}" alt="${esc(p.cap)}" data-dspzoom="1"><figcaption>${esc(p.cap)}</figcaption></figure>`).join('')}${up.map(p=>`<figure><img src="${esc(p.img)}" alt="${esc(p.cap||'Photo')}" data-dspzoom="1"><figcaption>${esc(p.cap||'Added photo')} · ${esc(p.by||'')}</figcaption><button type="button" class="rm" data-dspevrm="${esc(p.id)}" aria-label="Remove photo">×</button></figure>`).join('')}</div>`:loading?'':'<p class="note" style="margin:0">No photos yet.</p>'}
  ${loading?'<p class="note" style="margin:6px 0 0">Loading photos…</p>':''}
  ${(+x.evN||0)<LIM.ev?`<label class="btn ghost sm" style="display:inline-flex;cursor:pointer;margin-top:10px;width:auto">+ Add photos<input type="file" accept="image/*" multiple id="dspEvFiles" hidden></label>`:''}<p class="note" id="dspEvMsg" role="status" style="margin:6px 0 0"></p></div>
 <div class="card"><h3 style="margin:0 0 4px">Package history</h3>${(x.tracking||[]).length?x.tracking.map(tk=>{const H=history(tk),p=pkIndex()[tk],cs=curStatus(tk);return`<div class="pkg"><b class="mono">${esc(tk)}</b>${p&&p.num?' · #'+esc(p.num):''}${cs?` <span class="ch gold">${esc(cs)}</span>`:''}
  ${H.length?`<ul class="tl">${H.map(e=>`<li>${esc(e.txt)}<span>${esc(niceD(e.dt))} ${esc(tm(e.at))}</span></li>`).join('')}</ul>`:'<p class="note" style="margin:4px 0 0">Never scanned in (no warehouse, driver or not-delivered record in the last 45 days).</p>'}</div>`}).join(''):'<p class="note" style="margin:0">No tracking numbers on this dispute.</p>'}</div>`}

// ---------- evidence summary (print) ----------
function printView(x){const da=D(),auto=autoPhotos(x),up=upPhotos(x),o=document.createElement('div');o.className='dspPrint';o.setAttribute('role','dialog');o.setAttribute('aria-label','Evidence summary');
 o.innerHTML=`<div class="ptb"><button type="button" data-dspp="print">Print / Save PDF</button><button type="button" class="gh" data-dspp="close">Close</button></div><div class="doc">
 <div class="lh"><div><b>D.A. LOGISTICS · PHOENIX, AZ</b><h1>Evidence summary</h1></div><div style="text-align:right;font-size:12.5px">Reference ${esc(x.id.toUpperCase())}<br>Prepared ${esc(niceD(da.today()))}</div></div>
 <table><tr><td>Client</td><td>${esc(x.account||'')}</td></tr><tr><td>Claim date</td><td>${esc(niceD(x.date))}</td></tr><tr><td>Claim type</td><td>${esc(TYPES[x.type]||x.type)}</td></tr>
 <tr><td>Tracking number${(x.tracking||[]).length===1?'':'s'}</td><td class="mono">${(x.tracking||[]).map(esc).join('<br>')||'—'}</td></tr>${x.num?`<tr><td>Package number on box</td><td>#${esc(x.num)}</td></tr>`:''}
 ${x.driverId?`<tr><td>Driver</td><td>${esc(short(dName(x.driverId)))}</td></tr>`:''}<tr><td>Status</td><td>${esc(STAT[x.status])}</td></tr></table>
 ${x.desc?`<h2>Claim details</h2><p style="white-space:pre-wrap;margin:0">${esc(x.desc)}</p>`:''}
 <h2>Package history</h2>${(x.tracking||[]).map(tk=>{const H=history(tk),cs=curStatus(tk);return`<div class="pk"><b class="mono">${esc(tk)}</b>${cs?' — '+esc(cs):''}${H.length?`<ul>${H.map(e=>`<li>${esc(niceD(e.dt))}${e.at?' '+esc(tm(e.at)):''}: ${esc(e.txt)}</li>`).join('')}</ul>`:'<p style="margin:4px 0 0">No record of this package in our system (last 45 days).</p>'}</div>`}).join('')||'<p>No tracking numbers.</p>'}
 ${auto.length||up.length?`<h2>Photos</h2><div class="phs">${auto.map(p=>`<figure><img src="${esc(p.src)}" alt=""><figcaption>${esc(p.cap)}</figcaption></figure>`).join('')}${up.map(p=>`<figure><img src="${esc(p.img)}" alt=""><figcaption>${esc(p.cap||'Photo')} · added ${esc(dtm(ms(p.at)))}</figcaption></figure>`).join('')}</div>`:''}
 <p class="ft">Times are Arizona time (MST). Scan and photo times come from D.A. Logistics' delivery app records. Questions: D.A. Logistics, 520-370-2162.</p></div>`;
 const close=()=>{o.remove();document.removeEventListener('keydown',kd)},kd=e=>{if(e.key==='Escape')close()};
 o.addEventListener('click',e=>{const b=e.target.closest('[data-dspp]');if(!b)return;if(b.dataset.dspp==='print')window.print();else close()});document.addEventListener('keydown',kd);
 document.documentElement.appendChild(o);const b=o.querySelector('button');b&&b.focus({preventScroll:true});return o}

// ---------- actions ----------
const blank=()=>({date:D().today(),type:'missing',account:'',accOther:false,tracking:[],num:'',driverId:'',desc:'',amount:null});
function readForm(){const f=X.form,v=id=>{const e=document.getElementById(id);return e?e.value:null};if(!f)return;
 const d=v('dspDate');if(d!=null)f.date=d;const ty=v('dspType');if(ty!=null)f.type=ty;const a=v('dspAcct');if(a!=null){if(a==='__other'){f.accOther=true;const o=v('dspAcctO');f.account=o!=null?o.trim().slice(0,60):''}else{f.accOther=false;f.account=a}}
 const n=v('dspNum');if(n!=null)f.num=n.trim().slice(0,12);const dr=v('dspDrv');if(dr!=null)f.driverId=dr;const ds=v('dspDesc');if(ds!=null)f.desc=ds.slice(0,LIM.desc);const am=v('dspAmt');if(am!=null)f.amount=am===''?null:am}
function addTrk(t){const f=X.form;t=normT(t);if(!TRK.test(t)||f.tracking.includes(t))return;if(f.tracking.length>=LIM.trk){X.msg='Up to 50 tracking numbers per dispute.';return}f.tracking.push(t);const p=pkIndex()[t];
 if(p){if(!f.num&&p.num)f.num=p.num;if(!f.driverId&&p.driverId&&!/^own:/.test(p.driverId))f.driverId=p.driverId;
  if(!f.account&&p.driverId&&p.date){const nm=dName(p.driverId),acc=[...new Set((D().S.deliveries||[]).filter(x=>x.driver===nm&&x.date===p.date).map(x=>String(x.account||'').trim()).filter(Boolean))];if(acc.length===1)f.account=acc[0]}}
 X.tq=''}
function docOf(f,base){const da=D(),tl=base?base.timeline.slice():[{s:'open',by:me(),at:Date.now()}];
 const o={date:f.date,account:f.account,tracking:f.tracking.slice(0,LIM.trk),type:f.type,status:base?base.status:'open',timeline:tl.slice(-LIM.tl),by:base?base.by:me(),at:base?base.at:Date.now(),upd:Date.now(),evN:base?(+base.evN||0):0};
 if(f.num)o.num=f.num;if(f.driverId)o.driverId=f.driverId;if(f.desc.trim())o.desc=f.desc.trim().slice(0,LIM.desc);
 if(base&&base.outcome)o.outcome=base.outcome;if(base&&base.outcomeNote)o.outcomeNote=base.outcomeNote;return o}
async function saveForm(){readForm();const da=D(),f=X.form;X.msg='';
 if(!/^\d{4}-\d\d-\d\d$/.test(f.date))X.msg='Pick the claim date.';else if(!f.account)X.msg='Pick the client account.';else if(!f.tracking.length&&!f.num&&!f.desc.trim())X.msg='Add a tracking number, the box number, or what happened.';
 else if(f.amount!=null&&f.amount!==''&&!(+f.amount>=0&&+f.amount<=100000))X.msg='Claim amount must be between 0 and 100,000.';
 if(X.msg){paint(1);return}
 X.busy=true;paint(1);const edit=X.v==='edit',base=edit?X.list.find(x=>x.id===X.open):null,id=edit?base.id:newId(),o=docOf(f,base);
 try{await da.setDoc('disputes/'+id,o);
  if(da.owner&&(f.amount!=null&&f.amount!==''||(X.money[id]&&X.money[id].amount!=null))){const m=X.money[id]||{},v={at:Date.now()};if(f.amount!=null&&f.amount!=='')v.amount=Math.round(+f.amount*100)/100;if(m.deduct)v.deduct=m.deduct;await da.setDoc('disputemoney/'+id,v);X.money[id]=v}
  if(!edit&&X.pend.length){const items=X.pend.slice(0,LIM.ev);let n=0;for(const img of items){n++;try{await da.setDoc('dispev/'+id+'_'+n,{did:id,img,cap:'Added with the dispute',by:me(),at:Date.now()});X.ev[id+'_'+n]={id:id+'_'+n,did:id,img,cap:'Added with the dispute',by:me(),at:Date.now()}}catch(e){n--}}
   if(n)await da.setDoc('disputes/'+id,{...o,evN:n})}
  X.pend=[];X.busy=false;X.form=null;X.v='detail';X.open=id;da.toast(edit?'Dispute saved':'Dispute logged');paint(1)}
 catch(e){X.busy=false;X.msg=/permission/i.test(String(e&&e.message))?'Not allowed. Only Konnor and Bryan can log disputes.':'Couldn\'t save. Check your connection and try again.';paint(1)}}
async function saveStatus(){const da=D(),x=X.list.find(y=>y.id===X.open);if(!x)return;const to=X.stEdit,note=(document.getElementById('dspStNote')||{}).value||'',out=(document.getElementById('dspOut')||{}).value||'';X.stNote=note;X.stOut=out;X.msg='';
 if(to==='resolved'&&!OUT[out]){X.msg='Pick the outcome.';paint(1);return}
 if(to==='note'&&!note.trim()){X.msg='Write the note first.';paint(1);return}
 const o={...x};delete o.id;o.timeline=[...x.timeline,{s:to,...(to==='resolved'?{o:out}:{}),...(note.trim()?{n:note.trim().slice(0,LIM.note)}:{}),by:me(),at:Date.now()}].slice(-LIM.tl);o.upd=Date.now();
 if(to!=='note')o.status=to;if(to==='resolved'){o.outcome=out;if(note.trim())o.outcomeNote=note.trim().slice(0,LIM.onote);else delete o.outcomeNote}if(to==='open'||to==='investigating'){delete o.outcome;delete o.outcomeNote}
 if(!o.num)delete o.num;if(!o.driverId)delete o.driverId;if(!o.desc)delete o.desc;
 X.busy=true;paint(1);try{await da.setDoc('disputes/'+x.id,o);X.stEdit='';X.stNote='';X.stOut='';da.toast(to==='resolved'?'Dispute resolved':to==='note'?'Note added':to==='open'?'Dispute reopened':'Marked investigating')}catch(e){X.msg='Couldn\'t save. Try again.'}X.busy=false;paint(1)}
async function addPhotos(files,x){const da=D(),msg=document.getElementById('dspEvMsg');let n=+x.evN||0,added=0;
 for(const f of [...files].slice(0,LIM.ev-n)){if(!/^image\//.test(f.type||'image/')){continue}msg&&(msg.textContent='Saving photo '+(added+1)+'…');
  try{const img=await shrink(f);n++;const v={did:x.id,img,cap:String(f.name||'Photo').replace(/\.[a-z0-9]+$/i,'').slice(0,120),by:me(),at:Date.now()};await da.setDoc('dispev/'+x.id+'_'+n,v);X.ev[x.id+'_'+n]={id:x.id+'_'+n,...v};added++}
  catch(e){if(msg)msg.textContent=String(e&&e.message)==='too big'?'That photo is too big. Try a smaller one.':'A photo didn\'t save. Try again.'}}
 if(added){const o={...x,evN:n,upd:Date.now()};delete o.id;if(!o.num)delete o.num;if(!o.driverId)delete o.driverId;if(!o.desc)delete o.desc;if(!o.outcome)delete o.outcome;if(!o.outcomeNote)delete o.outcomeNote;
  try{await da.setDoc('disputes/'+x.id,o);da.toast(added===1?'Photo added':added+' photos added')}catch(e){}}paint(1)}
document.addEventListener('click',async e=>{const b=e.target.closest&&e.target.closest('#dspApp [data-dsp],#dspApp [data-dspst],#dspApp [data-dspopen],#dspApp [data-dspadd],#dspApp [data-dsprm],#dspApp [data-dsppend],#dspApp [data-dspto],#dspApp [data-dspevrm],#dspApp [data-dspzoom]');if(!b)return;const da=D();
 if(b.dataset.dspzoom){const z=document.createElement('div');z.className='dspZoom';z.setAttribute('role','dialog');z.setAttribute('aria-label','Photo');z.innerHTML=`<img src="${esc(b.getAttribute('src'))}" alt="">`;z.addEventListener('click',()=>z.remove());document.documentElement.appendChild(z);return}
 if(b.dataset.dspst){X.f.st=b.dataset.dspst;paint(1);return}
 if(b.dataset.dspopen){X.open=b.dataset.dspopen;X.v='detail';X.stEdit='';X.moneyEdit=false;X.msg='';paint(1);scrollTo(0,0);return}
 if(b.dataset.dspadd){readForm();addTrk(b.dataset.dspadd);X.focus='dspTq';paint(1);return}
 if(b.dataset.dsprm){readForm();X.form.tracking=X.form.tracking.filter(t=>t!==b.dataset.dsprm);paint(1);return}
 if(b.dataset.dsppend){readForm();X.pend.splice(+b.dataset.dsppend,1);paint(1);return}
 if(b.dataset.dspto){X.stEdit=b.dataset.dspto;X.stNote='';X.stOut='';X.msg='';paint(1);const t=document.getElementById(X.stEdit==='resolved'?'dspOut':'dspStNote');t&&t.focus({preventScroll:true});return}
 if(b.dataset.dspevrm){if(!confirm('Remove this photo from the dispute?'))return;const k=b.dataset.dspevrm;try{await da.delDoc('dispev/'+k);X.ev[k]=null;da.toast('Photo removed')}catch(x){da.toast('Couldn\'t remove it')}paint(1);return}
 const a=b.dataset.dsp,x=X.list.find(y=>y.id===X.open);
 if(a==='new'){X.form=blank();X.pend=[];X.tq='';X.msg='';X.v='new';paint(1);scrollTo(0,0);return}
 if(a==='list'){if(X.v==='edit'){X.v='detail';X.form=null}else{X.v='list';X.form=null}X.msg='';paint(1);return}
 if(a==='detail'){X.v='detail';X.form=null;X.msg='';paint(1);return}
 if(a==='edit'&&x){const m=X.money[x.id]||{};X.form={date:x.date,type:x.type,account:x.account||'',accOther:false,tracking:(x.tracking||[]).slice(),num:x.num||'',driverId:x.driverId||'',desc:x.desc||'',amount:m.amount!=null?m.amount:null};X.tq='';X.msg='';X.v='edit';paint(1);return}
 if(a==='save'&&!X.busy){saveForm();return}
 if(a==='stsave'&&!X.busy){saveStatus();return}
 if(a==='stcancel'){X.stEdit='';X.msg='';paint(1);return}
 if(a==='print'&&x){printView(x);return}
 if(a==='medit'){X.moneyEdit=true;paint(1);return}
 if(a==='mcancel'){X.moneyEdit=false;paint(1);return}
 if(a==='msave'&&x&&da.owner){const am=(document.getElementById('dspAmtE')||{}).value,dd=((document.getElementById('dspDed')||{}).value||'').trim().slice(0,LIM.deduct);
  if(am!==''&&am!=null&&!(+am>=0&&+am<=100000)){da.toast('Amount must be between 0 and 100,000');return}const v={at:Date.now()};if(am!==''&&am!=null)v.amount=Math.round(+am*100)/100;if(dd)v.deduct=dd;
  try{await da.setDoc('disputemoney/'+x.id,v);X.money[x.id]=v;X.moneyEdit=false;da.toast('Saved')}catch(err){da.toast('Couldn\'t save')}paint(1);return}
 if(a==='del'&&x&&da.owner){if(!confirm('Delete this dispute and its added photos? This can\'t be undone.'))return;
  try{for(let i=1;i<=(+x.evN||0);i++){try{await da.delDoc('dispev/'+x.id+'_'+i)}catch(e){}}if(X.money[x.id])try{await da.delDoc('disputemoney/'+x.id)}catch(e){}await da.delDoc('disputes/'+x.id);X.v='list';X.open='';da.toast('Dispute deleted')}catch(err){da.toast('Couldn\'t delete it')}paint(1);return}
});
document.addEventListener('input',e=>{const t=e.target;if(!t.closest||!t.closest('#dspApp'))return;
 if(t.id==='dspTq'){readForm();X.tq=t.value;X.focus='dspTq';paint(1);return}
 if(t.id==='dspFQ'){X.f.q=t.value;const el=document.getElementById('dspApp'),c=el&&el.querySelector('.card');if(c){const L=filtered();c.innerHTML=L.length?L.map(rowHtml).join(''):`<p class="empty">${X.list.length?'No disputes match.':'No disputes logged.'}</p>`}return}});
document.addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target&&e.target.id==='dspTq'){e.preventDefault();const s=suggest(X.tq).filter(p=>!X.form.tracking.includes(p.t));readForm();addTrk(s.length===1?s[0].t:X.tq);X.focus='dspTq';paint(1)}});
document.addEventListener('change',async e=>{const t=e.target;if(!t.closest||!t.closest('#dspApp'))return;
 if(t.id==='dspFAcct'){X.f.acct=t.value;paint(1);return}if(t.id==='dspFDrv'){X.f.drv=t.value;paint(1);return}
 if(t.id==='dspAcct'){readForm();paint(1);if(t.value==='__other'){const o=document.getElementById('dspAcctO');o&&o.focus()}return}
 if(t.id==='dspFiles'&&t.files&&t.files.length){readForm();const m=document.getElementById('dspMsg');for(const f of [...t.files].slice(0,LIM.ev-X.pend.length)){try{X.pend.push(await shrink(f))}catch(x){if(m)m.textContent='A photo was too big to add.'}}paint(1);return}
 if(t.id==='dspEvFiles'&&t.files&&t.files.length){const x=X.list.find(y=>y.id===X.open);if(x)addPhotos(t.files,x)}});

function alerts(){if(!X.started)return[];const t=D().today(),O=old().sort((a,b)=>(a.date||'').localeCompare(b.date||''));if(!O.length)return[];const o=O[0],age=daysSince(o.date,t);
 return[{cat:'Money',hot:O.some(x=>daysSince(x.date,t)>7),html:`<strong>${O.length} dispute${O.length>1?'s':''}</strong> open more than 3 days (oldest: ${esc(o.account||'a client')}, ${age} days). <a href="#disputes">Open disputes</a>`}]}
function render(v){try{start();if(v==='disputes')paint()}catch(e){console.error('disputes',e)}}

// ---------- HR (hrdash.html): read-only list. No money, no edits. ----------
// mountHR({fs, fb:{collection,onSnapshot,doc,getDoc}, host, drivers:()=>[{id,name}]})
function mountHR(ctx){style();const H={list:[],open:'',ev:{}};const host=ctx.host;if(!host)return null;
 const el=document.createElement('div');el.className='card dsp dspHR';el.id='dspHR';host.appendChild(el);
 const nm=id=>{const d=(ctx.drivers&&ctx.drivers()||[]).find(x=>x.id===id);return d?d.name:''};
 function paintHR(){const t=new Date().toLocaleDateString('en-CA',{timeZone:'America/Phoenix'}),L=H.list.slice().sort((a,b)=>(a.status==='resolved')-(b.status==='resolved')||(b.date||'').localeCompare(a.date||''));
  const act=L.filter(x=>x.status!=='resolved');
  el.innerHTML=`<h3 style="margin:0 0 2px">Client disputes</h3><p class="note" style="margin:0 0 6px">Read-only. Konnor and Bryan handle these. ${act.length} open.</p>${L.length?L.slice(0,40).map(x=>{const age=daysSince(x.date,t),op=H.open===x.id,ev=Object.values(H.ev).filter(v=>v&&v.did===x.id);
   return`<button type="button" class="row" data-dsphr="${esc(x.id)}" aria-expanded="${op}"><div class="l1" style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap"><b>${esc(x.account||'')}</b><span><span class="ch">${esc(TYPES[x.type]||x.type)}</span> <span class="ch ${esc(x.status)}">${esc(x.status==='resolved'&&x.outcome?OUT[x.outcome]:STAT[x.status]||'')}</span></span></div>
   <div class="l2" style="color:var(--soft,#a8a29a);font-size:13.5px">${esc(niceD(x.date))} · ${(x.tracking||[]).length} pkg${x.num?' · #'+esc(x.num):''}${x.driverId&&nm(x.driverId)?' · '+esc(nm(x.driverId)):''}${x.status!=='resolved'&&age>3?` <span class="ch old">${age} days open</span>`:''}</div></button>
   ${op?`<div style="padding:0 2px 12px">${x.desc?`<p style="margin:4px 0;white-space:pre-wrap">${esc(x.desc)}</p>`:''}${(x.tracking||[]).length?`<p class="mono" style="margin:4px 0;font-size:13px">${x.tracking.map(esc).join(', ')}</p>`:''}${x.outcomeNote?`<p style="margin:4px 0">${esc(x.outcomeNote)}</p>`:''}
    <ul class="tl">${(x.timeline||[]).slice().reverse().map(e=>`<li><b>${esc(e.s==='note'?'Note':STAT[e.s]||e.s)}${e.o?' · '+esc(OUT[e.o]||e.o):''}</b>${e.n?' — '+esc(e.n):''}<span>${esc(e.by||'')} · ${esc(dtm(e.at))}</span></li>`).join('')}</ul>
    ${ev.length?`<div class="ph">${ev.map(p=>`<figure><img src="${esc(p.img)}" alt="${esc(p.cap||'Photo')}"><figcaption>${esc(p.cap||'')}</figcaption></figure>`).join('')}</div>`:''}</div>`:''}`}).join(''):'<p class="note" style="margin:0">No disputes logged.</p>'}`}
 el.addEventListener('click',async e=>{const b=e.target.closest('[data-dsphr]');if(!b)return;const id=b.dataset.dsphr;H.open=H.open===id?'':id;paintHR();
  const x=H.list.find(y=>y.id===id);if(H.open&&x){for(let i=1;i<=(+x.evN||0);i++){const k=id+'_'+i;if(k in H.ev)continue;H.ev[k]=null;try{const r=await ctx.fb.getDoc(ctx.fb.doc(ctx.fs,'dispev/'+k));if(r.exists())H.ev[k]={id:k,...r.data()}}catch(err){}}paintHR()}});
 try{ctx.fb.onSnapshot(ctx.fb.collection(ctx.fs,'disputes'),q=>{H.list=q.docs.map(d=>({id:d.id,...d.data()})).map(x=>({...x,timeline:Array.isArray(x.timeline)?x.timeline.map(e=>({...e,at:ms(e.at)})):[]}));paintHR()},()=>{el.innerHTML='<p class="note" style="margin:0">Disputes aren\'t available.</p>'})}catch(e){}
 paintHR();return{render:paintHR,el}}

window.DA_DISPUTES={start,suggest,history,autoPhotos,list:()=>X.list,open:id=>{X.open=id;X.v='detail';paint(1)},printView,mountHR,TYPES,OUT};
if(window.DA||document.querySelector('script[src^="disputes.js"]')&&document.getElementById('hubTiles')){(window.DA_RENDER=window.DA_RENDER||[]).push(render);(window.DA_ALERTS=window.DA_ALERTS||[]).push(alerts);setTimeout(start,0)}
})();

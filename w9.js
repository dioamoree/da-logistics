// Tax forms & agreements (Team page). Shows who has signed the recruiting partner agreement and sent a W-9.
// w9status/<key> (no tax ID) is readable by the team. The W-9 itself (w9/<key>) is read only by Konnor, one at a time, when he opens it.
(function(){
'use strict';
const FS='https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
const D=()=>window.DA;
let ST={},AG={},started=false,fb=null,open='',openDoc=null,reveal=false,revealT=null,sure='';
const CLASS={individual:'Individual / sole proprietor',ccorp:'C corporation',scorp:'S corporation',partnership:'Partnership',trust:'Trust / estate',llc:'LLC',other:'Other'};
const css=`.w9c h3{margin:0}.w9c .w9r{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:10px 0;border-top:1px solid var(--line);flex-wrap:wrap}.w9c .w9r:first-of-type{border-top:0}
.w9c .w9r>div{min-width:0}.w9c .w9chips{display:flex;gap:6px;flex-wrap:wrap}.w9c .w9chip{font-size:12px;font-weight:700;padding:4px 9px;border-radius:99px;border:1px solid var(--line);white-space:nowrap}
.w9c .w9chip.ok{color:#8fe3a8;border-color:rgba(143,227,168,.5)}.w9c .w9chip.no{color:#f3d77a;border-color:rgba(243,215,122,.45)}
.w9c .w9sec{font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:var(--soft);margin:14px 0 2px}
.w9c .w9doc{flex-basis:100%;margin-top:6px;padding:12px;border-radius:12px;border:1px solid rgba(212,175,55,.35);background:rgba(212,175,55,.05);font-size:14px;line-height:1.6}
.w9c .w9doc b{color:var(--gold2,#e3c25a)}.w9c .w9tin{font-family:ui-monospace,Menlo,monospace;font-size:16px;letter-spacing:.06em}
.w9c .btn:active{transform:scale(.97)}`;
function addCss(){if(document.getElementById('w9Css'))return;const s=document.createElement('style');s.id='w9Css';s.textContent=css;document.head.appendChild(s)}
async function watch(col,cb){try{if(D()&&typeof D().watch==='function'){D().watch(col,cb);return}
 if(!fb)fb=await import(FS);const fs=fb.getFirestore();fb.onSnapshot(fb.collection(fs,col),q=>cb(q.docs.map(x=>({id:x.id,...x.data()}))),()=>{})}catch(e){console.error('w9',e)}}
function start(){if(started)return;started=true;
 watch('w9status',L=>{ST={};L.forEach(x=>ST[x.id]=x);D().alertsRefresh&&D().alertsRefresh();paint()});
 watch('recagree',L=>{AG={};L.forEach(x=>AG[x.id]=x);D().alertsRefresh&&D().alertsRefresh();paint()})}
const paint=()=>{try{if(D().view==='team')render('team')}catch(e){}};
const isOwner=()=>{try{return !!D().owner}catch(e){return false}};
const tsd=v=>{const t=v&&v.toMillis?v.toMillis():v&&v.seconds?v.seconds*1000:+v;return t?new Date(t).toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'America/Phoenix'}):''};
const recs=()=>(D().S.roles||[]).filter(r=>r.role==='recruiter');
const drvKey=d=>d.portal||'';
const w9For=d=>{const k=drvKey(d);if(k&&ST[k])return ST[k];return Object.values(ST).find(x=>x.kind==='driver'&&x.who===d.id)||null};
function firstDay(d){let f='';(D().S.deliveries||[]).forEach(x=>{if(x.driver===d.name&&(!f||x.date<f))f=x.date});return f}
const drivers=()=>(D().S.drivers||[]).filter(d=>d.status==='Active'||d.status==='Trial');
async function loadW9(key){openDoc=null;reveal=false;try{if(!fb)fb=await import(FS);const s=await fb.getDoc(fb.doc(fb.getFirestore(),'w9/'+key));openDoc=s.exists()?s.data():{missing:true}}catch(e){openDoc={denied:true}}paint()}
function docHtml(key){if(!key||open!==key)return'';if(!openDoc)return`<div class="w9doc">Loading…</div>`;
 if(openDoc.denied)return`<div class="w9doc">Only Konnor can open W-9s.</div>`;if(openDoc.missing)return`<div class="w9doc">The W-9 record wasn't found. It may have been deleted for a correction.</div>`;
 const w=openDoc,E=D().esc,tin=String(w.tin||''),shown=reveal?(w.tinType==='ein'?tin.slice(0,2)+'-'+tin.slice(2):tin.slice(0,3)+'-'+tin.slice(3,5)+'-'+tin.slice(5)):(w.tinType==='ein'?'••-•••'+tin.slice(-4):'•••-••-'+tin.slice(-4));
 return`<div class="w9doc"><div><b>${E(w.legalName)}</b>${w.business?' · '+E(w.business):''}</div><div>${E(CLASS[w.taxClass]||w.taxClass)}${w.llcClass?' ('+E(w.llcClass)+')':''}</div><div>${E(w.address)}, ${E(w.city)}, ${E(w.state)} ${E(w.zip)}</div>
 <div>${w.tinType==='ein'?'EIN':'SSN'}: <span class="w9tin" id="w9Tin">${E(shown)}</span> <button type="button" class="btn ghost sm" data-w9reveal>${reveal?'Hide':'Show full'}</button></div>
 <div>Signed by ${E(w.signedName)} · ${E(tsd(w.signedAt))}</div>
 <div class="row" style="gap:6px;margin-top:8px;flex-wrap:wrap"><button type="button" class="btn ghost sm" data-w9print="${E(key)}">Print</button><button type="button" class="btn ghost sm" data-w9del="${E(key)}">${sure===key?'Tap again to delete':'Delete so they can send a corrected one'}</button></div></div>`}
function render(view){try{if(view!=='team')return;const host=document.querySelector('section[data-view="team"]');if(!host||!D().S||!D().S.loaded)return;addCss();start();
 let el=document.getElementById('w9Card');if(!el){el=document.createElement('div');el.id='w9Card';el.className='card w9c';el.style.marginBottom='12px';const anchor=document.getElementById('recCard');if(anchor&&anchor.parentNode===host)anchor.insertAdjacentElement('afterend',el);else host.appendChild(el)}
 if(el.contains(document.activeElement)&&document.activeElement.matches('input,select'))return;
 const E=D().esc,own=isOwner(),R=recs(),DR=drivers();
 const chip=(ok,t)=>`<span class="w9chip ${ok?'ok':'no'}">${ok?'✓':'•'} ${E(t)}</span>`;
 const row=(key,name,sub,chips,canOpen)=>`<div class="w9r"><div><strong>${name}</strong><div class="note">${sub}</div></div><div class="w9chips">${chips}${canOpen&&own?`<button type="button" class="btn ghost sm" data-w9open="${E(key)}">${open===key?'Close':'Open W-9'}</button>`:''}</div>${docHtml(key)}</div>`;
 const recRows=R.map(r=>{const a=AG[r.id],w=ST[r.id];return row(r.id,E(r.name||r.id),E(r.id)+(a?' · signed '+E(tsd(a.signedAt)):''),chip(!!a,a?'Agreement':'No agreement')+chip(!!w,w?'W-9 ··'+String(w.tinLast4||'').slice(-4):'No W-9'),!!w)}).join('');
 const drvRows=DR.map(d=>{const w=w9For(d),k=drvKey(d)||(w&&w.id)||'';return row(w?w.id:k,D().dlink(d.name),E(d.status)+(firstDay(d)?' · first day '+E(D().nice(firstDay(d))):''),chip(!!w,w?'W-9 ··'+String(w.tinLast4||'').slice(-4):'No W-9'),!!w)}).join('');
 const nR=R.filter(r=>!AG[r.id]||!ST[r.id]).length,nD=DR.filter(d=>!w9For(d)).length;
 el.innerHTML=`<div class="row" style="justify-content:space-between;align-items:center"><h3>Tax forms &amp; agreements</h3><span class="note">${nR+nD?nR+nD+' missing':'All set ✓'}</span></div>
 <p class="note" style="margin:4px 0 0">Recruiters sign their agreement and send a W-9 from their dashboard. ${own?'Only you can open a W-9; tax IDs stay hidden until you tap Show full.':'Only Konnor can open W-9s.'}</p>
 <div class="w9sec">Recruiters</div>${recRows||'<p class="muted" style="margin:6px 0">No recruiters yet.</p>'}
 <div class="w9sec">Drivers</div>${drvRows||'<p class="muted" style="margin:6px 0">No active drivers.</p>'}`}catch(e){console.error('w9',e)}}
function printW9(key){const w=openDoc;if(!w||w.missing||w.denied)return;const t=String(w.tin||''),win=window.open('','_blank');if(!win)return;const E=D().esc;
 win.document.write(`<!doctype html><title>W-9 · ${E(w.legalName)}</title><style>body{font:15px/1.6 Arial,sans-serif;max-width:680px;margin:30px auto;padding:0 18px;color:#111}h1{font-size:20px}td{padding:6px 10px;border-bottom:1px solid #ccc;vertical-align:top}td:first-child{color:#555;width:38%}</style><h1>Form W-9 information (summary)</h1><p>Request for Taxpayer Identification Number and Certification — collected electronically by D.A. Logistics LLC.</p><table>
 <tr><td>Name</td><td>${E(w.legalName)}</td></tr><tr><td>Business name</td><td>${E(w.business||'—')}</td></tr><tr><td>Tax classification</td><td>${E(CLASS[w.taxClass]||w.taxClass)}${w.llcClass?' ('+E(w.llcClass)+')':''}</td></tr>
 <tr><td>Address</td><td>${E(w.address)}<br>${E(w.city)}, ${E(w.state)} ${E(w.zip)}</td></tr><tr><td>${w.tinType==='ein'?'EIN':'SSN'}</td><td>${w.tinType==='ein'?E(t.slice(0,2)+'-'+t.slice(2)):E(t.slice(0,3)+'-'+t.slice(3,5)+'-'+t.slice(5))}</td></tr>
 <tr><td>Certification</td><td>Certified under penalties of perjury (correct TIN, not subject to backup withholding, U.S. person). Signed electronically by ${E(w.signedName)} on ${E(tsd(w.signedAt))}.</td></tr></table><p style="font-size:12px;color:#555">Confidential — contains a taxpayer ID. Store securely.</p><script>setTimeout(()=>print(),300)<\/script>`);win.document.close()}
document.addEventListener('click',async e=>{const b=e.target.closest('[data-w9open],[data-w9reveal],[data-w9print],[data-w9del]');if(!b||!b.closest('#w9Card'))return;e.preventDefault();
 if(b.dataset.w9open){const k=b.dataset.w9open;if(open===k){open='';openDoc=null;reveal=false;paint();return}open=k;sure='';paint();loadW9(k);return}
 if(b.dataset.w9reveal!=null){reveal=!reveal;clearTimeout(revealT);if(reveal)revealT=setTimeout(()=>{reveal=false;paint()},10000);paint();return}
 if(b.dataset.w9print){printW9(b.dataset.w9print);return}
 if(b.dataset.w9del){const k=b.dataset.w9del;if(sure!==k){sure=k;paint();setTimeout(()=>{if(sure===k){sure='';paint()}},4000);return}
  sure='';const ok1=await D().del('w9/'+k),ok2=await D().del('w9status/'+k);if(ok1&&ok2){open='';openDoc=null;D().toast('Deleted. They can send a corrected W-9 now.')}else D().toast('Could not delete. Only Konnor can.');paint()}});
function alertsFn(){try{const S=D().S,E=D().esc,out=[];if(!S||!S.loaded||!started)return out;const t=D().today(),wk2=D().addDays(t,-14);
 recs().filter(r=>r.active!==false).forEach(r=>{const miss=[!AG[r.id]&&'agreement',!ST[r.id]&&'W-9'].filter(Boolean);if(miss.length)out.push({cat:'Team',html:`Recruiter <strong>${E(r.name||r.id)}</strong> hasn't sent their ${miss.join(' or ')} yet. <a href="#team">Tax forms</a>`})});
 drivers().forEach(d=>{const f=firstDay(d);if(f&&f<=wk2&&!w9For(d))out.push({cat:'Drivers',html:`<strong>${E(d.name)}</strong> has driven 2+ weeks with no W-9 on file. <a href="#team">Tax forms</a>`})});
 return out}catch(e){return[]}}
(window.DA_RENDER=window.DA_RENDER||[]).push(render);
(window.DA_ALERTS=window.DA_ALERTS||[]).push(alertsFn);
function boot(){try{if(window.DA&&D().S&&D().S.loaded){start();render(D().view);D().alertsRefresh&&D().alertsRefresh()}}catch(e){}}
if(document.readyState==='complete')boot();else addEventListener('load',boot);
})();

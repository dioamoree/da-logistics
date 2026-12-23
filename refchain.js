// Referral chain (index.html add-on): who brought in whom, and how those drivers are doing.
// Read-only — no writes, no payouts. Uses data the app already keeps:
//   drivers/{id}.referredBy  (driver id — set from the apply link ?ref=<driverId> or the "Referred by" picker)
//   drivers/{id}.recruitedBy (recruiter email — set when a recruiter's lead/code is hired)
//   applications/{id}.ref    (not hired yet: a driver id or a recruiter code from roles/{email}.code)
//   extras kind 'referral'   (referral bonuses already paid by the app — shown, never created here)
// Section #refchain (DA.section) with a More tile. window.DA_REFCHAIN = {data(), render()}
(function(){'use strict';
const A=()=>window.DA,$=s=>document.querySelector(s);
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const nf=n=>(+n||0).toLocaleString('en-US');
const ready=()=>{const D=A();return!!(D&&D.S&&D.S.loaded&&D.section)};
const first=n=>String(n||'').trim().split(/\s+/)[0]||'';
const list=a=>a.length<=1?a.join(''):a.length===2?a.join(' and '):a.slice(0,-1).join(', ')+' and '+a[a.length-1];
const IC={user:'<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></svg>',
 star:'<svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" aria-hidden="true"><path d="M12 2.8l2.8 5.8 6.3.9-4.6 4.4 1.1 6.3L12 17.3l-5.6 2.9 1.1-6.3L2.9 9.5l6.3-.9z"/></svg>',
 msg:'<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"/></svg>',
 copy:'<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/></svg>'};

function recInfo(em){const S=A().S,r=(S.roles||[]).find(x=>x.id===em||x.email===em);if(r)return{id:em,name:r.name||em,code:r.code||'',phone:r.phone||''};
 const st=(S.recstats||[]).find(x=>x.id===em);if(st){try{const j=JSON.parse(st.json);return{id:em,name:j.name||em,code:j.code||'',phone:''}}catch(e){}}return{id:em,name:em,code:'',phone:''}}
function recByCode(c){if(!c)return null;const S=A().S,r=(S.roles||[]).find(x=>x.code===c);if(r)return r.id||r.email;
 for(const st of S.recstats||[]){try{if(JSON.parse(st.json).code===c)return st.id}catch(e){}}return null}

// one referred driver's record
function perf(d){const D=A(),S=D.S,t=D.today(),dl=(S.deliveries||[]).filter(x=>x.driver===d.name&&x.date<=t),pk=dl.reduce((a,x)=>a+(+x.packages||0),0),f=dl.reduce((a,x)=>a+(+x.failed||0),0);
 const dates=[...new Set(dl.map(x=>x.date))].sort(),start=d.start||dates[0]||'',bl=D.isBL(d),applicant=d.status==='Applicant',active=!bl&&D.working(d);
 let r30='new',age=null;if(start&&!applicant){age=Math.round((D.parse(t)-D.parse(start))/864e5);
  if(age<30)r30='soon';else r30=active||(dates.length&&dates[dates.length-1]>=D.addDays(start,30))?'yes':'no'}
 return{id:d.id,name:d.name,status:d.status||'',bl,applicant,active,days:dates.length,pk,f,rate:pk?Math.round((100-f/pk*100)*10)/10:null,start,last:dates[dates.length-1]||'',r30,age,phone:d.phone||''}}

function data(){const D=A(),S=D.S,drivers=S.drivers||[],byId=Object.fromEntries(drivers.map(d=>[d.id,d])),nodes={};
 const node=k=>{if(nodes[k])return nodes[k];let n;if(k.startsWith('d:')){const d=byId[k.slice(2)];if(!d)return null;n={k,type:'driver',id:d.id,name:d.name,phone:d.phone||'',bl:D.isBL(d),status:d.status||''}}
  else{const r=recInfo(k.slice(2));n={k,type:'recruiter',id:r.id,name:r.name,phone:r.phone||'',bl:false,status:'Recruiter'}}
  n.kids=[];n.pending=0;n.paid=0;return nodes[k]=n};
 const parentOf={};
 drivers.forEach(d=>{let pk='';if(d.referredBy&&byId[d.referredBy]&&d.referredBy!==d.id)pk='d:'+d.referredBy;else if(d.recruitedBy)pk='r:'+String(d.recruitedBy).toLowerCase();
  if(!pk)return;const p=node(pk);if(!p)return;const x=perf(d);x.also=d.referredBy&&d.recruitedBy?recInfo(String(d.recruitedBy).toLowerCase()).name:'';
  if(x.applicant)p.pending++;else p.kids.push(x);parentOf['d:'+d.id]=pk});
 (S.applications||[]).forEach(a=>{const r=String(a.ref||'');if(!r)return;let k='';if(byId[r])k='d:'+r;else{const em=recByCode(r);if(em)k='r:'+em}if(!k)return;const p=node(k);if(p)p.pending++});
 (S.extras||[]).filter(x=>x.kind==='referral').forEach(x=>{const d=drivers.find(y=>y.name===x.driver);if(d){const p=node('d:'+d.id);if(p)p.paid=Math.round((p.paid+(+x.amount||0))*100)/100}});
 const R=Object.values(nodes).filter(n=>n.kids.length||n.pending);
 R.forEach(n=>{const K=n.kids;n.brought=K.length;n.active=K.filter(x=>x.active).length;n.pk=K.reduce((a,x)=>a+x.pk,0);n.f=K.reduce((a,x)=>a+x.f,0);
  n.days=K.reduce((a,x)=>a+x.days,0);n.rate=n.pk?Math.round((100-n.f/n.pk*100)*10)/10:null;const el=K.filter(x=>x.r30==='yes'||x.r30==='no');n.ret30=el.length?{n:el.filter(x=>x.r30==='yes').length,of:el.length}:null;
  K.sort((a,b)=>(b.active-a.active)||b.pk-a.pk||a.name.localeCompare(b.name))});
 // descendants further down the chain (for "+N more" and loops)
 const desc=(k,seen=new Set())=>{if(seen.has(k))return 0;seen.add(k);const n=nodes[k];if(!n)return 0;return n.kids.reduce((a,x)=>a+1+desc('d:'+x.id,seen),0)};
 R.forEach(n=>{n.chain=desc(n.k)-n.kids.length});
 const rank=R.slice().sort((a,b)=>(a.bl-b.bl)||b.active-a.active||b.pk-a.pk||b.brought-a.brought||a.name.localeCompare(b.name));
 const best=rank.filter(n=>!n.bl&&n.active>0&&n.pk>0).slice(0,3).map(n=>n.k);
 const roots=rank.filter(n=>!parentOf[n.k]||!nodes[parentOf[n.k]]||!(nodes[parentOf[n.k]].kids.length));
 const tot={brought:R.reduce((a,n)=>a+n.brought,0),active:R.reduce((a,n)=>a+n.active,0),pk:R.reduce((a,n)=>a+n.pk,0),pending:R.reduce((a,n)=>a+n.pending,0),referrers:R.length};
 return{nodes,rank,best,roots,tot}}

function thanks(n){const K=n.kids,names=K.slice(0,4).map(x=>first(x.name));if(K.length>4)names.push(K.length-4+' more');
 const u=A().user,e=u&&u.email||'',me=/konnor/i.test(e)?'Konnor':/bryan/i.test(e)?'Bryan':'D.A. Logistics';
 let s=`Hi ${first(n.name)}, thank you for bringing ${list(names)||'new drivers'} to D.A. Logistics!`;
 if(n.active&&n.pk)s+=` ${n.active===K.length?(K.length===1?'They\'re':'All '+K.length+' are'):n.active+' of them are'} still driving with us, and ${K.length===1?'they\'ve':'together they\'ve'} delivered ${nf(n.pk)} packages.`;
 else if(n.pk)s+=` ${K.length===1?'They':'Together they'} delivered ${nf(n.pk)} packages.`;
 return s+` We really appreciate you. — ${me}`}
const smsLink=(ph,body)=>{const p=String(ph||'').replace(/[^0-9+]/g,'');return p.length>=7?`sms:${p}?&body=${encodeURIComponent(body)}`:''};

const STY=`.rfc .rf-kp{display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:8px;margin:0 0 14px}.rfc .rf-kp div{background:#121212;border:1px solid var(--line,#2b2b2b);border-radius:14px;padding:10px 12px;min-width:0}
.rfc .rf-kp span{display:block;font-size:12.5px;color:var(--soft,#a8a29a)}.rfc .rf-kp b{display:block;font:700 22px/1.2 'Space Grotesk',system-ui,sans-serif;font-variant-numeric:tabular-nums}
.rfc .rf-card{position:relative;margin:0 0 10px;padding:14px;border-radius:18px;border:1px solid var(--line,#2b2b2b);background:var(--card,#151515);overflow:hidden}
.rfc .rf-card.best{border-color:var(--goldl,rgba(212,175,55,.5));background:radial-gradient(120% 90% at 100% 0,rgba(212,175,55,.16),transparent 60%),var(--card,#151515)}
.rfc .rf-top{display:flex;align-items:flex-start;justify-content:space-between;gap:10px}.rfc .rf-top h3{margin:0;font-size:17px;overflow-wrap:anywhere}
.rfc .rf-badge{display:inline-flex;align-items:center;gap:5px;padding:4px 9px;border-radius:99px;font:700 11.5px Inter,sans-serif;color:#1a1405;background:linear-gradient(135deg,#f4dc8a,#d4af37 55%,#b8902a);white-space:nowrap}
.rfc .rf-role{font-size:12px;color:var(--soft,#a8a29a)}
.rfc .rf-line{margin:6px 0 0;font-size:15px;overflow-wrap:anywhere}.rfc .rf-line b{color:var(--gold,#d4af37);font-variant-numeric:tabular-nums}
.rfc .rf-sub{margin:4px 0 0;font-size:12.5px;color:var(--soft,#a8a29a);overflow-wrap:anywhere}
.rfc .rf-acts{display:flex;gap:8px;flex-wrap:wrap;margin:10px 0 0}.rfc .rf-acts a,.rfc .rf-acts button{display:inline-flex;align-items:center;gap:6px;text-decoration:none}
.rfc .rf-tree{list-style:none;margin:0;padding:0}.rfc .rf-tree ul{list-style:none;margin:6px 0 0 8px;padding:0 0 0 14px;border-left:1px solid rgba(212,175,55,.35)}
.rfc .rf-tree li{margin:0;padding:6px 0;min-width:0}.rfc .rf-node{display:flex;align-items:center;gap:8px;flex-wrap:wrap}.rfc .rf-node>b{overflow-wrap:anywhere}
.rfc .rf-kid{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:2px 10px;padding:8px 10px;border-radius:12px;background:#121212;border:1px solid var(--line,#2b2b2b)}
.rfc .rf-kid small{grid-column:1/-1;color:var(--soft,#a8a29a);font-size:12.5px;overflow-wrap:anywhere}.rfc .rf-kid em{font-style:normal;font:700 15px 'Space Grotesk',sans-serif;font-variant-numeric:tabular-nums}
.rfc .pill{display:inline-block;font-size:11.5px;padding:2px 8px;border-radius:99px;border:1px solid var(--line,#2b2b2b);white-space:nowrap}
.rfc .pill.on{border-color:rgba(127,217,155,.5);color:#7fd99b}.rfc .pill.off{color:var(--soft,#a8a29a)}.rfc .pill.bl{border-color:rgba(255,138,128,.5);color:var(--bad,#ff8a80)}
.rfc .rf-ic{display:inline-grid;place-items:center;width:26px;height:26px;border-radius:50%;background:rgba(212,175,55,.12);color:var(--gold,#d4af37);flex:none}`;
const R30={yes:'stayed 30 days',no:'left before 30 days',soon:'too new for 30-day check',new:'not started'};
function kidHtml(x){const D=A();return`<div class="rf-kid" data-rfkid="${esc(x.id)}"><span class="rf-node"><b>${D.dlink?D.dlink(x.name):esc(x.name)}</b>${x.bl?'<span class="pill bl">Blacklisted</span>':x.active?'<span class="pill on">Still driving</span>':`<span class="pill off">${esc(x.status||'Not active')}</span>`}</span><em>${nf(x.pk)}</em>
 <small>${x.days} day${x.days===1?'':'s'} worked · ${nf(x.pk)} packages · ${x.rate==null?'no deliveries yet':x.rate+'% success'} · ${esc(R30[x.r30]||'')}${x.r30==='soon'&&x.age!=null?' (day '+(x.age+1)+')':''}${x.also?' · also credited to '+esc(x.also):''}</small></div>`}
function treeHtml(n,dt,seen){if(seen.has(n.k))return'';seen.add(n.k);
 return`<li data-rfnode="${esc(n.k)}"><div class="rf-node"><span class="rf-ic">${IC.user}</span><b>${esc(n.name)}</b><span class="rf-role">${n.type==='recruiter'?'Recruiter':'Driver'}</span>${n.pending?`<span class="pill">${n.pending} applying</span>`:''}</div>
 ${n.kids.length?`<ul>${n.kids.map(x=>{const sub=dt.nodes['d:'+x.id];return`<li>${kidHtml(x)}${sub&&sub.kids.length&&!seen.has(sub.k)?subHtml(sub,dt,seen):''}</li>`}).join('')}</ul>`:''}</li>`}
// a referred driver who also referred people: their drivers hang right under their own row (no repeated name row)
function subHtml(n,dt,seen){seen.add(n.k);return`<ul data-rfnode="${esc(n.k)}">${n.kids.map(x=>{const sub=dt.nodes['d:'+x.id];return`<li>${kidHtml(x)}${sub&&sub.kids.length&&!seen.has(sub.k)?subHtml(sub,dt,seen):''}</li>`}).join('')}${n.pending?`<li><span class="pill">${n.pending} applying</span></li>`:''}</ul>`}
function cardHtml(n,i,dt){const best=dt.best.includes(n.k),txt=thanks(n),sms=n.bl?'':smsLink(n.phone,txt);
 return`<div class="rf-card${best?' best':''}" data-rfcard="${esc(n.k)}"><div class="rf-top"><div><h3>${esc(n.name)}</h3><span class="rf-role">${n.type==='recruiter'?'Recruiter':'Driver'}${n.bl?' · Blacklisted':''}</span></div>${best?`<span class="rf-badge">${IC.star} ${dt.best.indexOf(n.k)===0?'Top referrer':'Best referrer'}</span>`:''}</div>
 <p class="rf-line">Brought <b>${n.brought}</b> driver${n.brought===1?'':'s'}, <b>${n.active}</b> still active, <b>${nf(n.pk)}</b> packages</p>
 <p class="rf-sub">${n.rate==null?'No deliveries yet':n.rate+'% success'} · ${nf(n.days)} day${n.days===1?'':'s'} worked${n.ret30?` · 30-day retention ${n.ret30.n} of ${n.ret30.of}`:''}${n.pending?` · ${n.pending} still applying`:''}${n.chain>0?` · +${n.chain} more down the chain`:''}${n.paid?` · referral bonuses paid ${esc(A().money(n.paid))}`:''}</p>
 ${n.brought&&!n.bl?`<div class="rf-acts">${sms?`<a class="btn sm" href="${esc(sms)}" data-rfthanks="${esc(n.k)}">${IC.msg} Thank you text</a>`:''}<button type="button" class="btn ghost sm" data-rfcopy="${esc(n.k)}">${IC.copy} ${sms?'Copy':'Copy thank-you text'}</button></div>`:''}</div>`}
function page(){const dt=data();cur=dt;if(!dt.rank.length)return`<div class="card rfc"><h3>No referrals yet</h3><p class="note">When a driver applies with someone's link (or you set "Referred by" on a driver), they show up here with how they're doing. Drivers' personal links are on their driver page under Refer.</p></div>`;
 return`<div class="rfc"><div class="rf-kp" role="group" aria-label="Referral totals"><div><span>Drivers referred</span><b>${dt.tot.brought}</b></div><div><span>Still active</span><b>${dt.tot.active}</b></div><div><span>Their packages</span><b>${nf(dt.tot.pk)}</b></div><div><span>Applying now</span><b>${dt.tot.pending}</b></div></div>
 <h3 style="margin:0 0 8px">Referrers</h3>${dt.rank.map((n,i)=>cardHtml(n,i,dt)).join('')}
 <div class="card" style="margin-top:14px"><h3>Who referred whom</h3><p class="note">Each driver is listed under the person who brought them in. Numbers are from delivery records. Nothing here pays anyone; referral bonuses still follow the normal rules.</p><ul class="rf-tree">${(()=>{const seen=new Set();return dt.roots.map(n=>treeHtml(n,dt,seen)).join('')})()}</ul></div></div>`}
let cur=null,box=null;
function mount(){if(box&&box.isConnected)return box;try{box=A().section('refchain',{title:'Referral chain',kicker:'Recruiting',owner:'refchain',
 tile:{label:'Referrals',num:()=>{try{return nf(data().tot.brought)}catch(e){return''}},sub:()=>{try{const t=data().tot;return t.active+' still driving'}catch(e){return''}}}})}catch(e){console.error(e)}return box}
function css(){if(!document.getElementById('rfcCss')){const s=document.createElement('style');s.id='rfcCss';s.textContent=STY;document.head.appendChild(s)}}
let sig='';
function render(){if(!ready())return;css();const b=mount();if(!b)return;const h=page();if(h!==sig||!b.innerHTML){sig=h;b.innerHTML=h}}
document.addEventListener('click',async ev=>{const c=ev.target.closest('[data-rfcopy]');if(!c)return;const dt=cur||data(),n=dt.nodes[c.dataset.rfcopy];if(!n)return;const t=thanks(n);
 let ok=false;try{await navigator.clipboard.writeText(t);ok=true}catch(e){try{const ta=document.createElement('textarea');ta.value=t;document.body.appendChild(ta);ta.select();ok=document.execCommand('copy');ta.remove()}catch(x){}}
 window.__rfCopied=t;A().toast&&A().toast(ok?'Thank-you text copied':'Copy didn\'t work — long-press to copy')});
(window.DA_RENDER=window.DA_RENDER||[]).push(v=>{if(!ready())return;mount();if(v==='refchain')render()});
let tries=0;(function boot(){if(ready()){mount();if(A().view==='refchain')render();return}if(++tries<240)setTimeout(boot,250)})();
window.DA_REFCHAIN={data,render,thanks};
})();

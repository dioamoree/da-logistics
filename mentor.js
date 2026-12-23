// Mentor dashboard (mentor.html?k=<token>). No sign-in: reads the read-only snapshot the team app publishes
// (mentorpub.js) at mentor/<token> and mentor/<token>_d<date>. View only — this page never writes anything.
import {initializeApp} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {getFirestore,doc,getDoc,onSnapshot} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
const app=initializeApp({apiKey:"AIzaSyCGRkutMhlGuoJM7BwE4aK6y8PDvyl0XMk",authDomain:"da-logistics.firebaseapp.com",projectId:"da-logistics",storageBucket:"da-logistics.firebasestorage.app",messagingSenderId:"707736075806",appId:"1:707736075806:web:f114301e38c8d38a57380f"});
const fs=getFirestore(app);
const $=i=>document.getElementById(i),e=s=>String(s==null?'':s).replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
const K=(new URLSearchParams(location.search).get('k')||'').trim();
const PHX='America/Phoenix';
const pd=s=>{const[y,m,d]=String(s).split('-').map(Number);return new Date(Date.UTC(y,(m||1)-1,d||1,12))};
const addD=(s,n)=>{const d=pd(s);d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10)};
const nice=s=>pd(s).toLocaleDateString('en-US',{month:'short',day:'numeric',timeZone:'UTC'});
const wkd=s=>pd(s).toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric',timeZone:'UTC'});
const tm=v=>v?new Date(v).toLocaleTimeString('en-US',{timeZone:PHX,hour:'numeric',minute:'2-digit'}):'';
const hm12=h=>{if(!h)return'';const[a,b]=String(h).split(':').map(Number);return(a%12||12)+(b?':'+String(b).padStart(2,'0'):'')+(a<12?' AM':' PM')};
const n=v=>(+v||0).toLocaleString('en-US');
const pc=(a,b)=>b?Math.round(a/b*100):0;
const ini=s=>String(s||'?').replace(/\./g,'').split(/\s+/).map(x=>x[0]).slice(0,2).join('').toUpperCase();
const ago=t=>{if(!t)return'';const m=Math.round((Date.now()-t)/6e4);return m<1?'just now':m<60?m+' min ago':m<1440?Math.round(m/60)+' h ago':Math.round(m/1440)+' days ago'};
const COLORS=['#d4af37','#7fe7ff','#c792ea','#8fe3a8','#ff9e64','#f78fb3','#89ddff','#e6c07b','#a3be8c','#f6c177','#9ccfd8','#eb6f92'];
const KL={delivered:['Delivered','ok','#d4af37'],found:['Found — delivered','ok','#d4af37'],out:['Out for delivery','ok','#5b8def'],wrong:['Scanned by the wrong driver','bad','#5b8def'],
 und:['Not delivered (being handled)','bad','#ff8a80'],returned:['Returned to warehouse','due','#ff8a80'],not_received:['Customer says not received','bad','#ff8a80'],stolen:['Stolen / missing','bad','#ff8a80'],missing:['Missing — never found','bad','#ff8a80'],
 wait:['Assigned — waiting for pickup','due','#8a8478'],wh:['In warehouse — no driver yet','due','#8a8478'],none:['Never scanned in','bad','#8a8478'],np:['Not picked up by us','np','#5c574d']};
const UND=['und','returned','not_received','stolen','missing'];
const REASON={address:'Address wrong',access:'Gate / access',closed:'Business closed',signature:'Needs signature',nosafe:'No safe place',refused:'Refused',damaged:'Damaged',unsafe:'Dog / unsafe',other:'Other'};
const ICON={hot:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l9 16H3z"/><path d="M12 10v4M12 17v.5"/></svg>',warn:'<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v6M12 16.5v.5"/></svg>',info:'<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 8v.5M11 12h1v5h1"/></svg>',
 ok:'<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M8 12.5l2.5 2.5L16 9.5"/></svg>',box:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7l9-4 9 4v10l-9 4-9-4z"/><path d="M3 7l9 4 9-4M12 11v10"/></svg>',search:'<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>'};
let M=null,UPD=0,ROWS={},TRIM={},PAGE='now',SEL='',PER='day',Q='',OPEN='',DF='all',DOPEN='',AOPEN='',STATE='loading';
const LASTV={},subs={};

// Add to Home Screen keeps this exact link (a manifest whose start_url is this page).
try{const u=location.href,ab=p=>new URL(p,location.href).href;$('mf').href='data:application/manifest+json,'+encodeURIComponent(JSON.stringify({name:'D.A. Logistics · Mentor',short_name:'D.A. Mentor',start_url:u,scope:ab('./'),display:'standalone',background_color:'#0b0b0b',theme_color:'#0b0b0b',icons:[{src:ab('icon-192.png'),sizes:'192x192',type:'image/png'},{src:ab('icon-512.png'),sizes:'512x512',type:'image/png'}]}))}catch(x){}

function setHTML(id,html){const el=$(id);if(!el||el.__h===html)return false;el.innerHTML=html;el.__h=html;count(el);return true}
function count(root){root.querySelectorAll('[data-count]').forEach(el=>{const k=el.dataset.ck||'',to=+el.dataset.count||0;if(k&&LASTV[k]!=null)el.setAttribute('data-v',LASTV[k]);else el.setAttribute('data-v',0);if(k)LASTV[k]=to;if(window.DX&&DX.countUp)DX.countUp(el,to,700);else el.textContent=n(to)})}
const C=(v,k)=>`<b data-count="${+v||0}" data-ck="${e(k)}">${n(v)}</b>`;
const empty=(ic,t,s)=>`<div class="empty">${ICON[ic]||ICON.box}<b>${e(t)}</b>${s?e(s):''}</div>`;
function show(id){STATE=id;['loading','gone','paused','dash'].forEach(x=>$(x).hidden=x!==id);$('rtab').hidden=id!=='dash';$('live').hidden=id!=='dash'}

// ---------- data
function listen(path,cb){if(subs[path])return;let poll=null;const get=()=>getDoc(doc(fs,path)).then(cb,er=>{if(er&&/permission|denied/i.test(er.code||er.message||''))cb({exists:()=>false})});
 const startPoll=()=>{if(!poll){get();poll=setInterval(get,60000)}};let un=()=>{};
 try{un=onSnapshot(doc(fs,path),cb,startPoll)}catch(x){startPoll()}subs[path]=()=>{try{un()}catch(x){}clearInterval(poll)}}
function drop(path){if(subs[path]){subs[path]();delete subs[path]}}
function takeMain(s){if(!s.exists()){M=null;Object.keys(subs).filter(p=>p.includes('_d')).forEach(drop);show('gone');return}
 const v=s.data()||{};if(v.off){M=null;Object.keys(subs).filter(p=>p.includes('_d')).forEach(drop);show('paused');return}
 let m;try{m=JSON.parse(v.json)}catch(x){show('gone');return}M=m;UPD=+v.updatedAt||0;
 if(!SEL||!M.days.some(d=>d.date===SEL))SEL=M.date;
 const want=[M.date,addD(M.date,-1)].map(dt=>'mentor/'+K+'_d'+dt);Object.keys(subs).filter(p=>p.includes('_d')&&!want.includes(p)).forEach(p=>{drop(p);delete ROWS[p.split('_d')[1]]});
 want.forEach(p=>listen(p,s2=>{const dt=p.split('_d')[1];if(s2.exists()){try{const j=JSON.parse(s2.data().json);ROWS[dt]=j.rows||[];TRIM[dt]=j.trimmed||0}catch(x){ROWS[dt]=[]}}else ROWS[dt]=[];render()}));
 if(STATE!=='dash'){show('dash');showPage(location.hash.slice(1)||'now')}render()}
if(!/^[A-Za-z0-9]{32,40}$/.test(K))show('gone');else listen('mentor/'+K,takeMain);

// ---------- helpers
const dayOf=dt=>M.days.find(d=>d.date===dt);
const label=dt=>dt===M.date?'Today':dt===addD(M.date,-1)?'Yesterday':wkd(dt);
function arc(cx,cy,r0,r1,s,en){if(en-s>=Math.PI*2-1e-6)en=s+Math.PI*2-1e-4;const p=(r,a)=>[cx+r*Math.sin(a),cy-r*Math.cos(a)],L=en-s>Math.PI?1:0,[x1,y1]=p(r1,s),[x2,y2]=p(r1,en),[x3,y3]=p(r0,en),[x4,y4]=p(r0,s);
 return`M${x1.toFixed(2)} ${y1.toFixed(2)}A${r1} ${r1} 0 ${L} 1 ${x2.toFixed(2)} ${y2.toFixed(2)}L${x3.toFixed(2)} ${y3.toFixed(2)}A${r0} ${r0} 0 ${L} 0 ${x4.toFixed(2)} ${y4.toFixed(2)}Z`}
// Same circle as the CEO Packages pie: outer ring = statuses (whole = total), inner ring = out for delivery per driver.
function pieHTML(D,drv,cap){const T=(D.total||0)+(D.un||0),outer=[['Delivered (at the house)',D.del,'#d4af37','del'],['Out for delivery',D.out,'#5b8def','out'],['Not delivered / returned',D.und,'#ff8a80','und'],['In warehouse / waiting',D.wh,'#8a8478','wh'],['Unaccounted',D.un,'#ff3b30','un']].filter(x=>x[1]>0);
 const ds=(drv||[]).filter(r=>r.out>0||r.del>0).slice().sort((a,b)=>(b.out+b.del)-(a.out+a.del)),col={};ds.forEach((r,i)=>col[r.d]=COLORS[1+i%(COLORS.length-1)]);
 let svg='',a=0;const cx=110,cy=110;
 if(T){outer.forEach(([l,v,c,k])=>{const en=a+v/T*Math.PI*2;svg+=`<path d="${arc(cx,cy,74,104,a,en)}" fill="${c}"><title>${e(l)}: ${v}</title></path>`;
  if(k==='out'){let a2=a;ds.forEach(r=>{if(!r.out)return;const e2=a2+r.out/T*Math.PI*2;svg+=`<path d="${arc(cx,cy,44,72,a2,e2)}" fill="${col[r.d]}"><title>${e(r.d)}: ${r.out} out for delivery</title></path>`;a2=e2})}a=en})}
 else svg=`<circle cx="${cx}" cy="${cy}" r="89" fill="none" stroke="rgba(255,255,255,.08)" stroke-width="30"/>`;
 const sum=outer.reduce((s,x)=>s+x[1],0),aria=`${cap}: ${T} packages. `+outer.map(x=>x[0]+' '+x[1]).join(', ');
 const leg=outer.map(([l,v,c,k])=>`<div class="li2"><i style="background:${c}"></i><span>${e(l)}</span><b>${n(v)}</b><small>${pc(v,T)}%</small></div>`+(k==='out'?ds.filter(r=>r.out).map(r=>`<div class="li2 sub"><i style="background:${col[r.d]}"></i><span>${e(r.d)}</span><b>${n(r.out)}</b><small>${pc(r.out,T)}%</small></div>`).join(''):'')).join('');
 return`<div class="pie"><svg viewBox="0 0 220 220" role="img" aria-label="${e(aria)}">${svg}<text x="110" y="100" text-anchor="middle" class="ps">Delivered</text><text x="110" y="122" text-anchor="middle" class="pt">${n(D.del)} of ${n(T)}</text><text x="110" y="140" text-anchor="middle" class="ps">${pc(D.del,T)}% · ${e(cap.toLowerCase())}</text></svg>
 <div class="leg">${leg||'<p class="note" style="margin:0">No packages scanned in yet.</p>'}</div></div>
 <div class="sr"><table><caption>${e(cap)} package status</caption><thead><tr><th>Status</th><th>Packages</th><th>Share</th></tr></thead><tbody>${outer.map(x=>`<tr><td>${e(x[0])}</td><td>${x[1]}</td><td>${pc(x[1],T)}%</td></tr>`).join('')}</tbody></table></div>
 ${T?`<p class="check ${sum===T?'ok':'bad'}">${sum===T?'✓':'!'} Total ${n(T)} = ${outer.map(x=>n(x[1])+' '+x[0].toLowerCase()).join(' + ')}${D.np?` · ${n(D.np)} not picked up by us (not counted)`:''}</p>`:''}`}

// ---------- render
function render(){if(!M||STATE!=='dash')return;tick();
 const t=M.date,D0=dayOf(t)||{total:0,del:0,out:0,und:0,wh:0,un:0,k:{},drivers:[],gaps:[]},AL=M.alerts||[],hot=AL.filter(a=>a.lvl==='hot').length;
 $('hDate').textContent=wkd(t);
 const h=+new Date().toLocaleTimeString('en-GB',{timeZone:PHX,hour:'2-digit',hourCycle:'h23'});$('hi').textContent=(h<12?'Good morning':h<17?'Good afternoon':'Good evening')+', Sensen';
 const k=M.kpi||{};$('hiSub').textContent=`${n(D0.total)} package${D0.total===1?'':'s'} today · ${n(k.drivers||0)} driver${k.drivers===1?'':'s'} with packages${k.yes?' · '+n(k.yes)+' said yes for today':''}`;
 setHTML('kpis',`<button type="button" data-go="now|pieCard">${C(D0.total+(D0.un||0),'kT')}<span>Packages today</span></button><button type="button" class="hot" data-go="now|pieCard">${C(D0.del,'kD')}<span>Delivered (${pc(D0.del,D0.total+(D0.un||0))}%)</span></button><button type="button" data-go="drivers|crew">${C(D0.out,'kO')}<span>Out for delivery</span></button><button type="button" class="${D0.und?'bad':''}" data-go="search|undList">${C(D0.und,'kU')}<span>Not delivered / returned</span></button>`);
 $('dotNow').hidden=!hot;$('dotNow').textContent=hot||'';$('dotAl').hidden=!AL.length;$('dotAl').textContent=AL.length||'';
 // day picker + pie
 const sel=$('daySel'),opts=M.days.map(d=>`<option value="${d.date}"${d.date===SEL?' selected':''}>${e(label(d.date))}${d.date===t||d.date===addD(t,-1)?' · '+nice(d.date):''} — ${n(d.total+(d.un||0))} pkgs</option>`).join('');if(sel.__h!==opts){sel.innerHTML=opts;sel.__h=opts}sel.value=SEL;
 if(SEL!==t)PER='day';document.querySelectorAll('#perSeg button').forEach(b=>{b.setAttribute('aria-pressed',String(b.dataset.per===PER));b.disabled=SEL!==t&&b.dataset.per!=='day'});
 const DS=dayOf(SEL)||D0,PD=PER==='day'?DS:{...M.period[PER]},cap=PER==='day'?label(SEL):PER==='week'?'This week':'This month';
 setHTML('pie',pieHTML(PD,PER==='day'?DS.drivers:D0.drivers,cap));
 // flow
 const f=DS.flow||{};$('flowDay').textContent=label(SEL);
 setHTML('flow',DS.total||DS.np?`<div class="flow" role="list" aria-label="Packages from warehouse to doorstep, ${e(label(SEL))}">${[['Received',f.rec],['Assigned',f.asg],['Grabbed',DS.grabbed],['Loaded',f.loaded],['Delivered',DS.del]].map(([l,v],i)=>`<div role="listitem"><b data-count="${+v||0}" data-ck="f${i}">${n(v)}</b><span>${l}</span><em style="width:${pc(v,f.rec||DS.total)}%" aria-hidden="true"></em></div>`).join('')}</div>
  ${SEL===t&&f.rec?`<p class="note" style="margin:10px 0 0">${f.notLoaded+f.unassigned?`<b style="color:var(--warn)">${n(f.notLoaded+f.unassigned)}</b> came in but haven't gone out yet (${n(f.unassigned)} without a driver, ${n(f.notLoaded)} not scanned by their driver).`:'Everything received is with a driver.'}${f.drv?` ${n(f.out)} of ${n(f.drv)} drivers are out.`:''}${f.first?' First pickup '+hm12(f.first)+'.':''}</p>`:''}`:empty('box','No packages scanned in '+(SEL===t?'yet today':'that day'),SEL===t?' They show here the moment the warehouse scan starts.':''));
 // with each driver
 const dl=(DS.drivers||[]).filter(r=>r.a||r.out||r.del||r.und);
 setHTML('withDrv',dl.length?dl.map(r=>`<div class="li"><span class="av drv" aria-hidden="true">${e(ini(r.d))}</span><div class="grow"><b>${e(r.d)}</b><small>${r.a?n(r.a)+' assigned':''}${r.runs?' · #'+e(r.runs):''}</small>
  <div class="st4"><div class="ok"><b>${n(r.del)}</b>Delivered</div><div><b>${n(r.out)}</b>Out</div><div class="${r.und?'bad':''}"><b>${n(r.und)}</b>Not delivered</div><div><b>${n(r.wait)}</b>Waiting</div></div>
  ${r.a?`<small>Grabbed ${n(r.g)} of ${n(r.a)} · loaded ${n(r.l)}</small><div class="bar" role="img" aria-label="${e(r.d)} grabbed ${r.g} of ${r.a}"><i style="width:${pc(r.g,r.a)}%"></i></div>`:''}</div></div>`).join(''):empty('box','No packages with drivers '+(SEL===t?'yet':'that day')));
 setHTML('topAlerts',AL.length?AL.slice(0,3).map(alHTML).join(''):`<div class="al">${ICON.ok}<div>All clear. Nothing needs attention right now.</div></div>`);
 const ks=Object.entries(DS.k||{}).sort((a,b)=>b[1]-a[1]);if(DS.np)ks.push(['np',DS.np]);
 setHTML('statusList',ks.length?ks.map(([kk,v])=>`<div class="li"><div class="grow"><b><span class="pill ${(KL[kk]||[0,''])[1]}">${e((KL[kk]||[kk])[0])}</span></b></div><span class="num">${n(v)}</span></div>`).join(''):empty('box','Nothing to count yet'));
 const g=(DS.gaps||[]);setHTML('gapsBox',g.length?g.map(x=>`<div class="li"><div class="grow"><b>${e(x.d)}</b><small>${x.range?'Batch #'+e(x.range):'No batch set'}${x.noNum?' · '+n(x.noNum)+' without a number':''}</small>${x.n?`<div class="gaps">${x.g.map(v=>`<span>#${v}</span>`).join('')}${x.n>x.g.length?`<span>+${x.n-x.g.length}</span>`:''}</div>`:''}</div><span class="pill ${x.n?'bad':'ok'}">${x.n?n(x.n)+' missing':'Complete'}</span></div>`).join(''):empty('ok','No batches to check '+(SEL===t?'yet':'that day')));
 const rs=Object.entries(DS.rs||{}).sort((a,b)=>b[1]-a[1]),rmax=Math.max(1,...rs.map(x=>x[1]));
 setHTML('whyBox',rs.length?rs.map(([r,v])=>`<div class="hb"><span class="lb">${e(REASON[r]||'Other')}</span><span class="tr" role="img" aria-label="${e(REASON[r]||'Other')}: ${v}"><i style="width:${pc(v,rmax)}%"></i></span><span class="ct">${v}</span></div>`).join(''):empty('ok','No open not-delivered packages '+(SEL===t?'today':'that day')));
 rSearch();rAccounts();rDrivers();rTrends();
 $('aboutUpd').textContent=UPD?'Last updated '+ago(UPD)+' ('+new Date(UPD).toLocaleString('en-US',{timeZone:PHX,weekday:'short',hour:'numeric',minute:'2-digit'})+').':'';
 const tp=(()=>{try{return JSON.parse(localStorage.getItem('uxPrefs')||'{}').t||0}catch(x){return 0}})();document.querySelectorAll('#tSize button').forEach(b=>b.setAttribute('aria-pressed',String(+b.dataset.t===tp)))}
const alHTML=a=>`<div class="al ${e(a.lvl)}">${ICON[a.lvl]||ICON.info}<div><small>${e(a.cat)}</small>${e(a.text)}</div></div>`;

function allRows(){const out=[];Object.entries(ROWS).sort((a,b)=>b[0].localeCompare(a[0])).forEach(([dt,R])=>R.forEach(r=>out.push({...r,dt})));return out}
function match(q){q=String(q||'').trim().toUpperCase().replace(/^#/,'').replace(/[^A-Z0-9-]/g,'');if(!q)return[];const isN=/^[0-9]{1,6}$/.test(q);
 return allRows().filter(r=>isN?(r.n===q||(q.length>=4&&r.t.endsWith(q))):(q.length>=4&&r.t.includes(q))).slice(0,25)}
function rowHTML(r,i){const key=r.dt+'|'+r.t,op=OPEN===key,kl=KL[r.k]||['',r.c||''];
 return`<div class="res"><button type="button" class="resh" data-open="${e(key)}" aria-expanded="${op}"><span class="tag${r.n?'':' none'}">${r.n?'#'+e(r.n):'—'}</span><span class="grow"><span class="pill ${e(kl[1]||r.c)}">${e(r.s)}</span><small>${e(r.t)} · ${e(label(r.dt))}${r.d?' · '+e(r.d):''}${r.g?' · grabbed':''}</small></span><span class="chev" aria-hidden="true" style="color:var(--gold)">›</span></button>
 ${op?`<div class="open"><b style="font-size:14px">Package history</b>${r.tl&&r.tl.length?`<ul class="tl">${r.tl.map(x=>`<li class="${x[3]?'bad':''}"><span>${e(label(x[1])==='Today'||label(x[1])==='Yesterday'?label(x[1]):nice(x[1]))}${x[0]?' · '+e(tm(x[0])):''}</span>${e(x[2])}</li>`).join('')}</ul>`:'<p class="note" style="margin:6px 0 0">No history saved for this package.</p>'}</div>`:''}</div>`}
function rSearch(){const ds=[M.date,addD(M.date,-1)],have=ds.filter(d=>ROWS[d]),tot=have.reduce((s,d)=>s+ROWS[d].length,0);
 $('scope').textContent=have.length<2&&!have.length?'Loading packages…':`Covers today (${nice(ds[0])}) and yesterday (${nice(ds[1])}) · ${n(tot)} packages.${Object.values(TRIM).some(Boolean)?' (History shortened to fit.)':''} Older dates: ask Konnor.`;
 const R=Q.trim()?match(Q):null;
 setHTML('results',R===null?`<div class="empty">${ICON.search}<b>Search any package from today or yesterday</b>Try a box number like 503, or the last 4 digits of a tracking number.</div>`:R.length?`<p class="note" style="margin:6px 0 0">${R.length} match${R.length>1?'es':''}</p>`+R.map(rowHTML).join(''):`<div class="empty">${ICON.search}<b>No package matches “${e(Q.trim())}”</b>It wasn't scanned in today or yesterday. For older packages, ask Konnor.</div>`);
 const U=allRows().filter(r=>UND.includes(r.k));setHTML('undList',U.length?U.map(rowHTML).join(''):empty('ok','Nothing open','Every package today and yesterday was delivered or is still on its way.'))}

function spark(a,lbl){const mx=Math.max(1,...a);return`<span class="spark" role="img" aria-label="${e(lbl)}: ${a.join(', ')}">${a.map(v=>`<i class="${v?'':'z'}" style="height:${v?Math.max(8,v/mx*100):6}%"></i>`).join('')}</span>`}
function rAccounts(){const A=M.accounts||[];$('accN').textContent=A.length?A.length+' account'+(A.length>1?'s':''):'';
 setHTML('accList',A.length?A.map(a=>{const op=AOPEN===a.name,r=a.month.rate;return`<button type="button" class="li tap" data-acc="${e(a.name)}" aria-expanded="${op}"><span class="av" aria-hidden="true">${e(ini(a.name))}</span><span class="grow"><b>${e(a.name)}</b><small>${n(a.month.pk)} this month · ${n(a.today.pk)} today${a.openUnd?' · '+n(a.openUnd)+' open not delivered':''}</small></span>${r!=null?`<span class="pill ${r>=98?'ok':r>=95?'gold':'bad'}">${r}%</span>`:''}${spark(a.series,a.name+' packages, last 14 days')}<span class="chev" aria-hidden="true">›</span></button>
  ${op?`<div class="open"><div class="st4">${[['Today',a.today],['This week',a.week],['This month',a.month],['90 days',a.d90]].map(([l,x])=>`<div><b>${n(x.pk)}</b>${l}${x.rate!=null?' · '+x.rate+'%':''}</div>`).join('')}</div>
   <div class="st4"><div class="${a.openUnd?'bad':''}"><b>${n(a.openUnd)}</b>Open not delivered</div><div class="${a.disputes.open?'bad':''}"><b>${n(a.disputes.open)}</b>Open disputes</div><div><b>${n(a.disputes.total)}</b>Disputes total</div><div class="${a.issues.open?'bad':''}"><b>${n(a.issues.open)}</b>Client problems open</div></div>
   <p class="note" style="margin:6px 0 0">Failed this month: ${n(a.month.nd)} of ${n(a.month.pk)} · worked ${n(a.month.days)} day${a.month.days===1?'':'s'}.</p></div>`:''}`}).join(''):empty('box','No accounts yet','Accounts show up after the first delivery log.'));
 const mx=Math.max(1,...A.map(a=>a.month.pk));setHTML('accBars',A.some(a=>a.month.pk)?A.filter(a=>a.month.pk).map(a=>`<div class="hb"><span class="lb">${e(a.name)}</span><span class="tr" role="img" aria-label="${e(a.name)}: ${a.month.pk} packages"><i style="width:${pc(a.month.pk,mx)}%"></i></span><span class="ct">${n(a.month.pk)}</span></div>`).join(''):empty('box','No deliveries this month yet'))}

const pace=d=>{if(d.done==null||!d.firstAt||d.live&&d.live.status==='done')return null;const h=(Date.now()-d.firstAt)/36e5;return h>=.25&&d.done?Math.round(d.done/h*10)/10:null};
const LIVE={loaded:'Loaded',out:'On route',half:'Halfway',last:'Last stops',done:'Route done',issue:'Needs help'};
const issues=d=>!!((d.today&&d.today.und)||d.late||(d.live&&d.live.status==='issue')||(d.d14&&d.d14.ndPct>3));
function rDrivers(){const L=(M.drivers||[]),F=L.filter(d=>DF==='all'||(DF==='today'?(d.today&&d.today.a)||d.yes:issues(d)));$('drvN').textContent=L.length?L.length+' total':'';
 document.querySelectorAll('#drvF .chip').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.df===DF)));
 setHTML('drvList',F.length?F.map(d=>{const op=DOPEN===d.name,T=d.today;return`<button type="button" class="li tap" data-drv="${e(d.name)}" aria-expanded="${op}"><span class="av drv" aria-hidden="true">${e(ini(d.name))}</span><span class="grow"><b>${e(d.name)}</b><small>${T&&T.a?n(T.a)+' today · '+n(T.del)+' delivered'+(T.und?' · '+n(T.und)+' not delivered':''):d.yes?'Working today'+(d.pickup?' · pickup '+hm12(d.pickup):''):'Off today'}</small>
  <span class="pills">${d.status?`<span class="pill">${e(d.status)}</span>`:''}${d.tier?`<span class="pill gold">${e(d.tier[0].toUpperCase()+d.tier.slice(1))}</span>`:''}${d.live?`<span class="pill ${d.live.status==='issue'?'bad':'ok'}">${e(LIVE[d.live.status]||d.live.status)}${d.live.left>=0&&d.live.status!=='done'?' · '+d.live.left+' left':''}</span>`:''}${d.late?`<span class="pill warn">~${n(d.late.mins)} min late</span>`:''}</span></span>${spark(d.series,d.name+' packages, last 7 days')}<span class="chev" aria-hidden="true">›</span></button>
  ${op?`<div class="open">${T?`<div class="st4"><div><b>${n(T.a)}</b>Assigned</div><div class="ok"><b>${n(T.del)}</b>Delivered</div><div><b>${n(T.out)}</b>Out</div><div class="${T.und?'bad':''}"><b>${n(T.und)}</b>Not delivered</div></div><p class="note" style="margin:4px 0">${T.runs?'Boxes #'+e(T.runs)+' · ':''}Grabbed ${n(T.g)} of ${n(T.a)} · loaded ${n(T.l)}${T.ret?' · '+n(T.ret)+' returned':''}</p>`:'<p class="note" style="margin:0 0 4px">No packages today.</p>'}
   <p class="note" style="margin:4px 0">${d.first?'First scan '+e(hm12(d.first))+(d.last&&d.last!==d.first?' · last '+e(hm12(d.last)):'')+' · ':''}${pace(d)!=null?'Pace '+pace(d)+' packages/hour · ':''}${d.pickup?'Pickup '+hm12(d.pickup):''}</p>
   <div class="st4"><div><b>${n(d.d14.days)}</b>Days worked (14)</div><div><b>${n(d.d14.avg)}</b>Avg per day</div><div><b>${n(d.d14.pk)}</b>Packages (14)</div><div class="${d.d14.ndPct>3?'bad':''}"><b>${d.d14.ndPct!=null?d.d14.ndPct+'%':'—'}</b>Not delivered</div></div></div>`:''}`}).join(''):empty('box',DF==='issues'?'No driver issues right now':'No drivers to show'));
 const crew=L.filter(d=>d.yes||(d.today&&d.today.a)).sort((a,b)=>(a.pickup||'99').localeCompare(b.pickup||'99'));
 setHTML('crew',crew.length?crew.map(d=>`<div class="li"><span class="tag" style="min-width:74px;font-size:13px">${d.pickup?e(hm12(d.pickup)):'—'}</span><div class="grow"><b>${e(d.name)}</b><small>${d.live?e(LIVE[d.live.status]||d.live.status)+(d.live.left>=0&&d.live.status!=='done'?' · '+d.live.left+' left':''):d.scans?'Scanned '+n(d.scans)+' boxes':'Not started'}${d.late?' · running ~'+n(d.late.mins)+' min late':''}</small></div><span class="num">${d.today?n(d.today.a):0}</span></div>`).join(''):empty('box','No crew set for today yet'))}

function barsHTML(items,keys,aria){const mx=Math.max(1,...items.map(x=>keys.reduce((s,k)=>s+(x[k[0]]||0),0))),step=Math.ceil(items.length/7);
 return`<div class="bars" role="img" aria-label="${e(aria)}">${items.map(x=>{const tot=keys.reduce((s,k)=>s+(x[k[0]]||0),0);return`<div title="${e(x.lbl)}: ${tot}">${tot?keys.slice().reverse().filter(k=>x[k[0]]).map(k=>`<i class="${k[1]}" style="height:${(x[k[0]]/mx*100).toFixed(1)}%"></i>`).join(''):'<i class="z"></i>'}</div>`}).join('')}</div>
 <div class="bx" aria-hidden="true">${items.map((x,i)=>`<span>${(items.length-1-i)%step===0?e(x.short):''}</span>`).join('')}</div>
 <div class="sr"><table><caption>${e(aria)}</caption><thead><tr><th>Day</th>${keys.map(k=>`<th>${e(k[2])}</th>`).join('')}</tr></thead><tbody>${items.map(x=>`<tr><td>${e(x.lbl)}</td>${keys.map(k=>`<td>${x[k[0]]||0}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
 <div class="legend">${keys.map(k=>`<span><i class="${k[1]}" style="background:${k[3]}"></i>${e(k[2])}</span>`).join('')}</div>`}
function rTrends(){const T=M.trends;if(!T){setHTML('daily',empty('box','Trends will show after the next update'));return}
 const dy=T.daily.map(x=>({lbl:wkd(x.date),short:String(pd(x.date).getUTCDate()),ok:Math.max(0,x.pk-x.nd),nd:x.nd}));
 const tot30=T.daily.reduce((s,x)=>s+x.pk,0),nd30=T.daily.reduce((s,x)=>s+x.nd,0);
 setHTML('daily',(tot30?`<div class="st4"><div><b data-count="${tot30}" data-ck="t30">${n(tot30)}</b>Packages · 30 days</div><div class="ok"><b>${tot30?Math.round((tot30-nd30)/tot30*1000)/10+'%':'—'}</b>Success</div><div><b>${n(Math.max(...T.daily.map(x=>x.pk)))}</b>Best day</div><div><b>${n(T.daily.filter(x=>x.pk).length)}</b>Days worked</div></div>`:'')+(tot30?barsHTML(dy,[['ok','d','Delivered','#d4af37'],['nd','u','Failed','#ff8a80']],'Packages per day, last 30 days'):empty('box','No delivery logs in the last 30 days')));
 const pk=(T.pkgDays||[]).map(x=>({lbl:wkd(x.date),short:String(pd(x.date).getUTCDate()),del:x.del,out:x.out,und:x.und,wh:x.wh}));
 setHTML('pkgDays',pk.some(x=>x.del+x.out+x.und+x.wh)?barsHTML(pk,[['del','d','Delivered','#d4af37'],['out','o','Out','#5b8def'],['und','u','Not delivered','#ff8a80'],['wh','w','Warehouse','#8a8478']],'Scanned packages by status, last 15 days'):empty('box','No packages scanned in the last 2 weeks'));
 const fromFirst=a=>{const i=a.findIndex(x=>x.pk>0);return i<0?a.slice(-1):a.slice(i)},wk=fromFirst(T.weeks).reverse(),mo=fromFirst(T.months).reverse(),wpk=T.weeks[T.weeks.length-1],wprev=T.weeks[T.weeks.length-2];
 setHTML('weeks',`${wprev&&wprev.pk?`<p class="note" style="margin:0 0 6px">This week ${n(wpk.pk)} vs last week ${n(wprev.pk)} (${wpk.pk>=wprev.pk?'+':''}${Math.round((wpk.pk-wprev.pk)/wprev.pk*100)}%).</p>`:''}
  <table class="dt"><caption class="sr">Packages per week</caption><thead><tr><th>Week of</th><th class="n">Packages</th><th class="n">Failed</th><th class="n">Success</th></tr></thead><tbody>${wk.map(x=>`<tr><td>${e(nice(x.wk))}</td><td class="n">${n(x.pk)}</td><td class="n">${n(x.nd)}</td><td class="n">${x.rate!=null?x.rate+'%':'—'}</td></tr>`).join('')}</tbody></table>
  <table class="dt" style="margin-top:12px"><caption class="sr">Packages per month</caption><thead><tr><th>Month</th><th class="n">Packages</th><th class="n">Failed</th><th class="n">Success</th></tr></thead><tbody>${mo.map(x=>`<tr><td>${e(pd(x.m+'-15').toLocaleDateString('en-US',{month:'long',year:'numeric',timeZone:'UTC'}))}</td><td class="n">${n(x.pk)}</td><td class="n">${n(x.nd)}</td><td class="n">${x.rate!=null?x.rate+'%':'—'}</td></tr>`).join('')}</tbody></table>`);
 const AL=M.alerts||[];$('alN').textContent=AL.length?AL.length+' open':'';setHTML('alerts',AL.length?AL.map(alHTML).join(''):`<div class="al">${ICON.ok}<div>All clear. Nothing needs attention right now.</div></div>`);
 const R=T.reasons30||[],mx=Math.max(1,...R.map(x=>x.n));setHTML('reasons',R.length?R.map(x=>`<div class="hb"><span class="lb">${e(x.label)}</span><span class="tr" role="img" aria-label="${e(x.label)}: ${x.n}"><i style="width:${pc(x.n,mx)}%"></i></span><span class="ct">${x.n}</span></div>`).join(''):empty('ok','No not-delivered packages in 30 days'))}

function tick(){if(!UPD)return;const m=(Date.now()-UPD)/6e4,stale=m>30;$('live').classList.toggle('stale',stale);$('liveT').innerHTML=m<1?'Live<span class="lw"> · just now</span>':'<span class="lw">Updated </span>'+e(ago(UPD));
 $('staleBox').hidden=!stale;if(stale)$('staleBox').textContent=`Last update was ${ago(UPD)}. Numbers refresh whenever Konnor or Bryan has the team app open.`}
setInterval(()=>{if(STATE==='dash'){tick();if(UPD)$('aboutUpd').textContent='Last updated '+ago(UPD)+'.'}},30000);

// ---------- navigation + events
const PAGES=['now','search','accounts','drivers','trends','guide'];
function showPage(p,push){if(!PAGES.includes(p))p='now';const ch=p!==PAGE;PAGE=p;document.querySelectorAll('#dash .pane').forEach(x=>x.classList.toggle('on',x.dataset.pane===p));
 document.querySelectorAll('#rtab button').forEach(x=>{if(x.dataset.page===p)x.setAttribute('aria-current','page');else x.removeAttribute('aria-current')});
 if(push&&location.hash!=='#'+p)history.pushState(null,'','#'+p);if(ch){window.scrollTo(0,0);const pn=document.querySelector(`#dash .pane[data-pane="${p}"]`);if(window.DX&&pn)DX.swap(pn)}}
$('rtab').addEventListener('click',ev=>{const b=ev.target.closest('[data-page]');if(b){if(window.DX)DX.haptic(8);showPage(b.dataset.page,true)}});
addEventListener('popstate',()=>showPage(location.hash.slice(1)||'now'));
document.addEventListener('click',ev=>{const g=ev.target.closest('[data-go]');if(g){const[p,id]=g.dataset.go.split('|');showPage(p,true);const el=id&&$(id);if(el)setTimeout(()=>el.scrollIntoView({behavior:window.DX&&DX.reduced()?'auto':'smooth',block:'start'}),30);return}
 const o=ev.target.closest('[data-open]');if(o){OPEN=OPEN===o.dataset.open?'':o.dataset.open;rSearch();return}
 const a=ev.target.closest('[data-acc]');if(a){AOPEN=AOPEN===a.dataset.acc?'':a.dataset.acc;rAccounts();return}
 const d=ev.target.closest('[data-drv]');if(d){DOPEN=DOPEN===d.dataset.drv?'':d.dataset.drv;rDrivers();return}
 const f=ev.target.closest('[data-df]');if(f){DF=f.dataset.df;rDrivers();return}
 const pr=ev.target.closest('[data-per]');if(pr&&!pr.disabled){PER=pr.dataset.per;render();return}
 const ts=ev.target.closest('#tSize [data-t]');if(ts){const v=+ts.dataset.t;try{const p=JSON.parse(localStorage.getItem('uxPrefs')||'{}');p.t=v;localStorage.setItem('uxPrefs',JSON.stringify(p))}catch(x){}const h=document.documentElement;h.classList.toggle('uxT1',v===1);h.classList.toggle('uxT2',v===2);render()}});
$('daySel').addEventListener('change',ev=>{SEL=ev.target.value;if(SEL!==M.date)PER='day';render()});
$('q').addEventListener('input',ev=>{Q=ev.target.value;OPEN='';const R=match(Q);if(R.length===1)OPEN=R[0].dt+'|'+R[0].t;rSearch()});
window.DA_MENTORPAGE={get M(){return M},get rows(){return ROWS},match};

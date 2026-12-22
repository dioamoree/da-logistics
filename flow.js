// "Morning flow" card at the top of Packages: Receive → Write numbers → Split → Grab → Drivers load.
// Each step shows live progress from today's data (intake/<date>.pk, scans), the current step is highlighted with one big
// button that opens the right tool, plus a "what's left" line. Collapsible (remembered), skip a step (per day), done state.
(function(){'use strict';
const A=()=>window.DA,S=()=>window.DA.S,E=s=>window.DA.esc(String(s==null?'':s)),$=s=>document.querySelector(s);
const ls={get:(k,d)=>{try{const v=localStorage.getItem(k);return v==null?d:JSON.parse(v)}catch(e){return d}},set:(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}}};
const OWN={'own:konnor':'Konnor','own:bryan':'Bryan'};
const numOK=n=>/^[0-9]{1,6}$/.test(String(n||''));
const st={open:'',sig:''};
const first=id=>{if(OWN[id])return OWN[id];const d=S().drivers.find(x=>x.id===id);return d?String(d.name).split(' ')[0]:'?'};
const byNum=(a,b)=>{const x=a[1].num,y=b[1].num;return numOK(x)&&numOK(y)?(+x-+y):numOK(x)?-1:numOK(y)?1:a[0].localeCompare(b[0])};
function data(dt){const r=S().intake.find(x=>x.id===dt),P=Object.entries((r&&r.pk)||{}).filter(([t,v])=>v&&!v.np);
 const sc=new Set();(S().scans||[]).filter(s=>s.date===dt).forEach(s=>(s.items||[]).forEach(i=>sc.add(i.t)));
 const asg=P.filter(([,v])=>v.d),loaded=([t,v])=>sc.has(t)||(OWN[v.d]&&!!v.g);
 return{P,rec:P.length,nonum:P.filter(([,v])=>!numOK(v.num)),un:P.filter(([,v])=>!v.d),asg,ungrab:asg.filter(([,v])=>!v.g),unload:asg.filter(x=>!loaded(x))}}
const pct=(a,b)=>b?Math.round(a*100/b):0;
function steps(dt){const D=data(dt),skip=ls.get('flow:skip:'+dt,[]),R=D.rec,A2=D.asg.length;
 const per=L=>{const m={};L.forEach(([,v])=>{m[v.d]=(m[v.d]||0)+1});return Object.entries(m).sort((a,b)=>b[1]-a[1]).map(([d,n])=>first(d)+' '+n).join(', ')};
 const X=[
 {k:'rec',l:'Receive',pct:R?100:0,n:R?`${R} received`:'0 received',done:R>0&&(D.nonum.length<R||A2>0),left:R?`${R} in so far — keep scanning until the warehouse delivery is all in.`:'Scan every package as the warehouse delivery comes in.',btn:'Scan packages in'},
 {k:'num',l:'Write numbers',pct:pct(R-D.nonum.length,R),n:`${R-D.nonum.length}/${R} numbered`,done:R>0&&!D.nonum.length,left:D.nonum.length?`${D.nonum.length} ${D.nonum.length===1?'package needs':'packages need'} a number written on the box.`:'Every package has its number.',btn:'Write missing numbers'},
 {k:'split',l:'Split',pct:pct(A2,R),n:`${A2}/${R} assigned`,done:R>0&&!D.un.length,left:D.un.length?`${D.un.length} not assigned to a driver yet.`:'Every package has a driver.',btn:'Split in order'},
 {k:'grab',l:'Grab',pct:pct(A2-D.ungrab.length,A2),n:`${A2-D.ungrab.length}/${A2} grabbed`,done:A2>0&&!D.ungrab.length,left:D.ungrab.length?`${D.ungrab.length} assigned but not grabbed yet${D.ungrab.length?' ('+per(D.ungrab)+')':''}.`:'Every assigned package is grabbed.',btn:'Open pick list'},
 {k:'load',l:'Drivers load',pct:pct(A2-D.unload.length,A2),n:`${A2-D.unload.length}/${A2} loaded`,done:A2>0&&!D.unload.length,left:D.unload.length?`${D.unload.length} not loaded yet (${per(D.unload)}).`:'Every driver scanned their packages.',btn:'See who isn\'t loaded'}];
 X.forEach(x=>x.skip=skip.includes(x.k)&&!x.done);
 const cur=R?X.find(x=>!x.done&&!x.skip):X[0];return{X,cur,D}}
const CSS=`.flw{border:1px solid #d4af3755;border-radius:16px;background:linear-gradient(180deg,#15120a,#0c0c0c);padding:12px;margin:0 0 12px;color:#f4ecd8}
.flw .flh{display:flex;align-items:center;gap:8px;width:100%;background:none;border:0;color:inherit;padding:4px 0;min-height:44px;text-align:left;cursor:pointer;font:inherit}
.flw .flh b{font-size:18px;color:#d4af37;flex:1}.flw .flh span{font-size:14px;color:#bba}.flw .flh i{font-style:normal;color:#d4af37;transition:transform .2s}.flw.col .flh i{transform:rotate(-90deg)}
.flw .fls{list-style:none;margin:8px 0 0;padding:0;display:grid;gap:6px}.flw.col .fls,.flw.col .flgo,.flw.col .flx{display:none}
.flw .fli{display:grid;grid-template-columns:28px 1fr auto;gap:2px 10px;align-items:center;padding:8px 10px;border-radius:12px;border:1px solid #2a2a2a;background:#111}
.flw .fli.cur{border-color:#d4af37;background:#1d1708;box-shadow:0 0 0 1px #d4af3755}
.flw .fli .fc{width:26px;height:26px;border-radius:50%;display:grid;place-items:center;font-weight:700;font-size:14px;border:1.5px solid #555;color:#aaa}
.flw .fli.ok .fc{background:#2f6f3e;border-color:#3fa75a;color:#fff}.flw .fli.cur .fc{border-color:#d4af37;color:#d4af37}.flw .fli.sk{opacity:.6}
.flw .fli b{font-size:16px}.flw .fli em{font-style:normal;font-size:14px;color:#cdbf98;white-space:nowrap}
.flw .fbar{grid-column:2/4;height:6px;border-radius:3px;background:#2a2a2a;overflow:hidden}.flw .fbar i{display:block;height:100%;background:#d4af37;border-radius:3px}.flw .fli.ok .fbar i{background:#3fa75a}
.flw .flleft{grid-column:2/4;font-size:14px;color:#c9c0a8;margin:2px 0 0}
.flw .flgo{display:flex;gap:8px;margin:10px 0 0;flex-wrap:wrap}.flw .flgo .go{flex:1 1 200px;min-height:56px;border-radius:14px;border:0;background:#d4af37;color:#111;font-weight:700;font-size:18px;font-family:inherit;cursor:pointer}
.flw .flgo .sk{min-height:56px;border-radius:14px;border:1px solid #555;background:#161616;color:#ddd;font-weight:600;font-size:15px;font-family:inherit;padding:0 14px;cursor:pointer}
.flw .flx{margin:10px 0 0;display:grid;gap:6px}.flw .flx button{display:flex;justify-content:space-between;gap:8px;min-height:48px;padding:0 12px;border-radius:12px;border:1px solid #333;background:#141414;color:#eee;font:inherit;text-align:left;cursor:pointer;align-items:center}
.flw .flx button b{color:#ffd970}.flw .flx p{margin:0;color:#bbb;font-size:14px}
.flw .fldone{margin:10px 0 0;padding:12px;border-radius:12px;background:#12301b;border:1px solid #3fa75a;color:#d6f5de;font-size:16px}`;
function css(){if($('#flw-css'))return;const s=document.createElement('style');s.id='flw-css';s.textContent=CSS;document.head.appendChild(s)}
function box(){const sec=document.querySelector('section[data-view="packages"]');if(!sec)return null;let el=$('#flowCard');
 if(!el){el=document.createElement('div');el.id='flowCard';el.className='flw';
  const anchor=sec.querySelector('.pksteps');if(anchor)anchor.before(el);else sec.appendChild(el)}
 return el}
const pkDay=()=>{const i=$('#pkDate');return (i&&i.value)||A().today()};
function extra(k,D,dt){if(st.open!==k)return'';
 if(k==='num'){const L=D.nonum.slice(0,40);return`<div class="flx">${L.length?L.map(([t])=>`<button type="button" data-flt="${E(t)}"><span>…${E(t.slice(-8))}</span><b>Write #</b></button>`).join('')+(D.nonum.length>40?`<p>…and ${D.nonum.length-40} more</p>`:''):'<p>Nothing left.</p>'}<p>Tip: the number pad pops up by itself after each scan in Receive.</p></div>`}
 if(k==='load'){const m={};D.asg.forEach(([t,v])=>{const o=m[v.d]||(m[v.d]={n:0,left:0});o.n++});D.unload.forEach(([,v])=>m[v.d].left++);
  const L=Object.entries(m).sort((a,b)=>b[1].left-a[1].left);return`<div class="flx">${L.map(([d,o])=>`<button type="button" data-fldrv="${E(d)}"><span>${E(first(d))}</span><b>${o.n-o.left}/${o.n} loaded</b></button>`).join('')||'<p>No one assigned yet.</p>'}</div>`}
 return''}
function render(force){if(A().view!=='packages')return;const el=box();if(!el)return;css();const dt=A().today();
 if(pkDay()!==dt){el.hidden=true;return}el.hidden=false;
 const {X,cur,D}=steps(dt),col=ls.get('flow:col',false),sig=JSON.stringify([X.map(x=>[x.n,x.done,x.skip,x.left]),cur&&cur.k,col,st.open]);if(!force&&sig===st.sig&&el.firstChild)return;st.sig=sig;
 el.classList.toggle('col',!!col);const done=!cur&&D.rec>0;
 el.innerHTML=`<button type="button" class="flh" data-flcol aria-expanded="${!col}"><b>Morning flow</b><span>${done?'✓ All loaded':cur?'Now: '+E(cur.l):''}</span><i aria-hidden="true">▾</i></button>
 <ol class="fls">${X.map((x,i)=>`<li class="fli${x.done?' ok':''}${x===cur?' cur':''}${x.skip?' sk':''}" data-flstep="${x.k}"><span class="fc">${x.done?'✓':i+1}</span><b>${E(x.l)}</b><em>${E(x.skip?'skipped':x.n)}</em><span class="fbar"><i style="width:${x.pct}%"></i></span>${x===cur||x.skip?`<span class="flleft">${E(x.left)}</span>`:''}</li>`).join('')}</ol>
 ${done?`<div class="fldone">All done — ${D.asg.length} packages are with ${new Set(D.asg.map(([,v])=>v.d)).size} drivers.</div>`:cur?`<div class="flgo"><button type="button" class="go" data-flgo="${cur.k}">${E(cur.btn)}</button>${cur.k!=='rec'?`<button type="button" class="sk" data-flskip="${cur.k}">Skip</button>`:''}</div>${extra(cur.k,D,dt)}`:''}`}
function pickList(dt){if(!window.DAPICK){A().toast('Pick list is still loading. Try again.');return}const D=data(dt);
 const items=D.asg.slice().sort(byNum).map(([t,v])=>({t,num:numOK(v.num)?String(v.num):'',done:!!v.g}));
 DAPICK.open({title:'Grab packages',subtitle:`${D.asg.length-D.ungrab.length} of ${D.asg.length} grabbed`,items,onToggle:(t,done)=>{window.DAASSIGN&&DAASSIGN.setGrab([t],!!done,dt)}})}
function go(k){const dt=A().today();
 if(k==='rec'){if(window.DA_WH&&DA_WH.open)DA_WH.open('in');else{const b=document.querySelector('[data-whopen="in"]');b&&b.click()}return}
 if(k==='num'||k==='load'){st.open=st.open===k?'':k;render(true);return}
 if(k==='split'){try{localStorage.setItem('as:mode','split')}catch(e){}if(window.DAASSIGN){DAASSIGN.state.mode='split'}location.hash='#assign';setTimeout(()=>{const b=document.querySelector('#asRoot [data-asmode="split"]');if(b&&b.getAttribute('aria-pressed')!=='true')b.click();else window.DAASSIGN&&DAASSIGN.render()},120);return}
 if(k==='grab')pickList(dt)}
document.addEventListener('click',e=>{const b=e.target.closest('#flowCard [data-flcol],#flowCard [data-flgo],#flowCard [data-flskip],#flowCard [data-flt],#flowCard [data-fldrv],#flowCard [data-flstep]');if(!b)return;
 if(b.dataset.flcol!=null){ls.set('flow:col',!ls.get('flow:col',false));render(true);return}
 if(b.dataset.flgo){go(b.dataset.flgo);return}
 if(b.dataset.flskip){const dt=A().today(),k='flow:skip:'+dt,L=ls.get(k,[]);if(!L.includes(b.dataset.flskip))L.push(b.dataset.flskip);ls.set(k,L);st.open='';render(true);return}
 if(b.dataset.flt){if(window.DATRK)DATRK.open(b.dataset.flt,A().today());return}
 if(b.dataset.fldrv){const d=b.dataset.fldrv;if(OWN[d]){location.hash='#assign';return}location.hash='#driver/'+encodeURIComponent(d);return}
 if(b.dataset.flstep){const dt=A().today(),k='flow:skip:'+dt,L=ls.get(k,[]);if(L.includes(b.dataset.flstep)){ls.set(k,L.filter(x=>x!==b.dataset.flstep));render(true)}}});
(function boot(n){if(window.DA&&window.DA.S&&window.DA.section){(window.DA_RENDER=window.DA_RENDER||[]).push(v=>{if(v==='packages')render()});try{render()}catch(e){}
  document.addEventListener('change',e=>{if(e.target&&e.target.id==='pkDate')render(true)})}else if(n<300)setTimeout(()=>boot(n+1),100)})(0);
window.DAFLOW={render:()=>render(true),steps:()=>steps(A().today()),go};
})();

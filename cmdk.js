// Quick search: the header 🔍 button, "/" or ⌘K opens a full-screen search. Type a name or a number → results grouped:
// Pages, Drivers, Packages (#number or tracking end → package edit sheet), Recruiters, Applicants. Arrow keys + Enter, or tap.
// Remembers recent searches and recently opened results. window.DACMDK = {open, close, results(q)}
(function(){'use strict';
const A=()=>window.DA,S=()=>window.DA.S,$=s=>document.querySelector(s);
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const ls={get:(k,d)=>{try{const v=localStorage.getItem(k);return v==null?d:JSON.parse(v)}catch(e){return d}},set:(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}}};
const PAGES=[['home','Home','briefing, tiles'],['packages','Packages','receive, assign, not delivered'],['assign','Assign packages','split, tap, scan to driver'],['log','Deliveries','log today\'s routes'],['drivers','Drivers','everyone on the team'],['payroll','Payroll','what drivers are owed'],['profit','Profit','this month'],['today',"Today's plan",'alerts to check'],['apps','Hiring','applications'],['money','Money','revenue, expenses'],['team','Team & HR','recruiters, HR, hours'],['more','More','every tool'],['me','My account','appearance, sign out']];
const ACTIONS=[{l:'Scan packages',s:'hand out packages to a driver',kw:'scan receive barcode warehouse',run:()=>window.DA_WH?DA_WH.open('as'):location.hash='#packages'},
 {l:'Not delivered scan',s:'scan a package that came back',kw:'not delivered return came back',run:()=>window.DA_WH?DA_WH.open('nd'):location.hash='#packages'},
 {l:'Settings',s:'text size, Sunlight mode',kw:'settings appearance text size bigger sunlight',run:()=>window.DA_UX&&DA_UX.openSettings?DA_UX.openSettings():location.hash='#me'},
 {l:'Customize Home tiles',s:'reorder or hide',kw:'customize home tiles order hide',run:()=>{location.hash='#home';setTimeout(()=>window.DAHOME&&DAHOME.open(),200)}},
 {l:'Spoken numbers',s:'voice after each scan',kw:'voice speak spoken sound',run:()=>window.DAVOICE&&DAVOICE.openSettings()}];
const norm=s=>String(s||'').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g,'');
const dig=s=>String(s||'').replace(/\D/g,'');
// match score: 3 starts-with, 2 word starts-with, 1 contains
function score(hay,q){hay=norm(hay);if(!q)return 0;if(hay.startsWith(q))return 3;if(hay.split(/[\s@._-]+/).some(w=>w.startsWith(q)))return 2;return hay.includes(q)?1:0}
function pages(){const L=PAGES.map(([id,l,s])=>({id,l,s}));document.querySelectorAll('main > section[data-view]').forEach(sec=>{const id=sec.dataset.view;if(['hub','home','profile'].includes(id)||L.some(x=>x.id===id))return;const h=sec.querySelector('.mdhead h2,h2');if(h)L.push({id,l:h.textContent.trim(),s:'mini dashboard'})});return L}
function results(raw){const q=norm(raw).trim(),qd=dig(raw),G=[];if(!q)return G;const add=(g,items)=>{if(items.length)G.push({g,items})};
 const P=pages().map(p=>({x:p,sc:Math.max(score(p.l,q),score(p.id,q)),})).filter(x=>x.sc).sort((a,b)=>b.sc-a.sc).map(({x})=>({k:'page:'+x.id,l:x.l,s:x.s,go:'#'+(x.id==='today'?'today':x.id)}));
 const AC=ACTIONS.map(a=>({a,sc:Math.max(score(a.l,q),score(a.kw,q))})).filter(x=>x.sc).sort((a,b)=>b.sc-a.sc).map(({a})=>({k:'act:'+a.l,l:a.l,s:a.s,run:a.run}));
 add('Pages',[...P,...AC].slice(0,6));
 let D=[],AP=[],RC=[],PK=[];try{const drv=S().drivers||[];
  const m=d=>Math.max(score(d.name,q),qd.length>=3&&dig(d.phone).includes(qd)?2:0,d.email?score(d.email,q):0);
  D=drv.filter(d=>d.status!=='Applicant').map(d=>({d,sc:m(d)})).filter(x=>x.sc).sort((a,b)=>b.sc-a.sc||a.d.name.localeCompare(b.d.name)).slice(0,8);D=(A().blLast?A().blLast(D,x=>x.d):D).map(({d})=>({k:'drv:'+d.id,l:d.name,s:[d.status,d.phone].filter(Boolean).join(' · '),go:'#driver/'+encodeURIComponent(d.id)}));
  AP=drv.filter(d=>d.status==='Applicant').map(d=>({d,sc:m(d)})).filter(x=>x.sc).slice(0,6).map(({d})=>({k:'drv:'+d.id,l:d.name,s:'Applicant'+(d.phone?' · '+d.phone:''),go:'#driver/'+encodeURIComponent(d.id)}));
  (S().applications||[]).forEach(a=>{const nm=a.name||((String(a.text||'').match(/Name:\s*(.+)/)||[])[1]||'');if(nm&&(score(nm,q)||(qd.length>=3&&dig(a.text).includes(qd))))AP.push({k:'app:'+a.id,l:nm.trim(),s:'New application',go:'#apps'})});
  const roles=(S().roles||[]).filter(r=>r.role==='recruiter'||r.role==='hr');roles.forEach(r=>{if(score(r.name||'',q)||score(r.id||r.email||'',q))RC.push({k:'rol:'+r.id,l:r.name||r.id,s:(r.role==='hr'?'HR':'Recruiter')+(r.active===false?' · inactive':''),go:'#team'})});
  (S().team||[]).forEach(t=>{if(score(t.name,q)&&!RC.some(x=>x.l===t.name))RC.push({k:'team:'+t.id,l:t.name,s:t.role||'Team',go:'#team'})})}catch(e){}
 add('Drivers',D);
 // packages: "#580" / "580" handwritten number, or the end of a tracking number (4+ characters)
 const pq=String(raw).trim().replace(/^#/,'').toUpperCase().replace(/[^A-Z0-9-]/g,'');
 if(window.DAPKG&&pq&&(/^\d{1,6}$/.test(pq)||(pq.length>=4&&/\d/.test(pq)))){try{PK=DAPKG.find(pq).slice(0,8).map(p=>{let line='';try{line=DAPKG.status(p.t)}catch(e){}return{k:'pkg:'+p.t,l:(p.num?'#'+p.num+' · ':'')+(p.t?'…'+p.t.slice(-8):'number only'),s:(p.dt?A().nice(p.dt)+' · ':'')+line,t:p.t,dt:p.dt}})}catch(e){}}
 add('Packages',PK);add('Recruiters & team',RC.slice(0,6));add('Applicants',AP.slice(0,8));
 return G}
const CSS=`.ckov{position:fixed;inset:0;z-index:2147483300;background:#070707;color:#f4ecd8;display:flex;flex-direction:column;font:16px/1.35 -apple-system,system-ui,sans-serif;-webkit-text-size-adjust:100%}
.ckhd{display:flex;gap:8px;align-items:center;padding:calc(10px + env(safe-area-inset-top)) 12px 10px;border-bottom:1px solid #d4af3744;background:#0d0d0d}
.ckhd input{flex:1;min-width:0;height:50px;border-radius:14px;border:1px solid #d4af37;background:#111;color:#fff;font-size:19px;padding:0 14px;box-sizing:border-box}
.ckhd button{height:50px;min-width:64px;border-radius:14px;border:1px solid #555;background:#1a1a1a;color:#eee;font-weight:600;font-size:16px;font-family:inherit;cursor:pointer;flex:none}
.ckbody{flex:1;overflow:auto;padding:6px 12px calc(20px + env(safe-area-inset-bottom));-webkit-overflow-scrolling:touch}
.ckg{margin:12px 0 4px;color:#d4af37;font-size:13px;font-weight:700;letter-spacing:.06em;text-transform:uppercase}
.ckit{display:flex;flex-direction:column;justify-content:center;width:100%;min-height:56px;text-align:left;padding:8px 12px;margin:0 0 6px;border-radius:12px;border:1px solid #262626;background:#121212;color:#f4ecd8;font:inherit;cursor:pointer;box-sizing:border-box}
.ckit b{font-size:17px;font-weight:600}.ckit small{color:#b5a989;font-size:14px;margin-top:2px}.ckit[aria-selected=true]{border-color:#d4af37;background:#1d1708}
.ckrec{display:flex;flex-wrap:wrap;gap:8px}.ckrec button{min-height:44px;padding:0 14px;border-radius:22px;border:1px solid #444;background:#151515;color:#eee;font:inherit;cursor:pointer}
.ckempty{color:#999;margin:24px 4px;text-align:center}`;
function css(){if($('#ck-css'))return;const s=document.createElement('style');s.id='ck-css';s.textContent=CSS;document.head.appendChild(s)}
const st={sel:0,flat:[]};
function open(q){css();if($('#ckOv')){$('#ckIn').focus();return}const ov=document.createElement('div');ov.id='ckOv';ov.className='ckov';ov.setAttribute('role','dialog');ov.setAttribute('aria-label','Search');
 ov.innerHTML=`<div class="ckhd"><input id="ckIn" type="search" placeholder="Name, #580, tracking, page…" autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="go" aria-label="Search" aria-controls="ckBody" role="combobox" aria-expanded="true"><button type="button" data-ck="close">Close</button></div><div class="ckbody" id="ckBody" role="listbox"></div>`;
 document.documentElement.appendChild(ov);document.documentElement.style.overflow='hidden';const i=$('#ckIn');i.value=q||'';
 i.addEventListener('input',()=>{st.sel=0;draw()});
 i.addEventListener('keydown',e=>{if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();if(!st.flat.length)return;st.sel=(st.sel+(e.key==='ArrowDown'?1:-1)+st.flat.length)%st.flat.length;mark()}
  else if(e.key==='Enter'){e.preventDefault();const x=st.flat[st.sel];if(x)pick(x)}else if(e.key==='Escape'){e.preventDefault();close()}});
 ov.addEventListener('click',e=>{const b=e.target.closest('[data-ck],[data-cki],[data-ckq]');if(!b)return;e.preventDefault();
  if(b.dataset.ck==='close'){close();return}if(b.dataset.ckq!=null){i.value=b.dataset.ckq;st.sel=0;draw();i.focus();return}const x=st.flat[+b.dataset.cki];if(x)pick(x)});
 draw();setTimeout(()=>i.focus(),30)}
function draw(){const body=$('#ckBody'),q=$('#ckIn').value;if(!body)return;
 if(!q.trim()){const R=ls.get('ck:recent',[]),O=ls.get('ck:opened',[]);st.flat=O.slice(0,6);
  body.innerHTML=(R.length?`<div class="ckg">Recent searches</div><div class="ckrec">${R.map(r=>`<button type="button" data-ckq="${esc(r)}">${esc(r)}</button>`).join('')}</div>`:'')+
  (O.length?`<div class="ckg">Recently opened</div>`+O.slice(0,6).map((x,n)=>item(x,n)).join(''):'')+(!R.length&&!O.length?'<p class="ckempty">Type a driver, a package number like 580, a tracking number or a page.</p>':'');mark();return}
 const G=results(q);st.flat=[];let n=0;body.innerHTML=G.length?G.map(g=>`<div class="ckg">${esc(g.g)}</div>`+g.items.map(x=>{st.flat.push(x);return item(x,n++)}).join('')).join(''):`<p class="ckempty">Nothing found for “${esc(q)}”.</p>`;
 if(st.sel>=st.flat.length)st.sel=0;mark()}
const item=(x,n)=>`<button type="button" class="ckit" role="option" id="cki${n}" data-cki="${n}" aria-selected="false"><b>${esc(x.l)}</b>${x.s?`<small>${esc(x.s)}</small>`:''}</button>`;
function mark(){document.querySelectorAll('#ckBody .ckit').forEach((b,n)=>b.setAttribute('aria-selected',String(n===st.sel)));const s=$('#cki'+st.sel),i=$('#ckIn');if(i)i.setAttribute('aria-activedescendant',s?s.id:'');if(s&&s.scrollIntoView)s.scrollIntoView({block:'nearest'})}
function remember(q,x){q=String(q||'').trim();if(q){const R=ls.get('ck:recent',[]).filter(r=>r.toLowerCase()!==q.toLowerCase());R.unshift(q);ls.set('ck:recent',R.slice(0,6))}
 if(x&&!x.run){const O=ls.get('ck:opened',[]).filter(o=>o.k!==x.k);O.unshift({k:x.k,l:x.l,s:x.s,go:x.go,t:x.t,dt:x.dt});ls.set('ck:opened',O.slice(0,8))}}
function pick(x){remember($('#ckIn')&&$('#ckIn').value,x);close();
 if(x.run){setTimeout(()=>{try{x.run()}catch(e){console.error(e)}},40);return}
 if(x.t){if(window.DATRK&&DATRK.open){setTimeout(()=>DATRK.open(x.t,x.dt),40)}else{location.hash='#packages';setTimeout(()=>{const q=$('#pgQ');if(q){q.value=x.t;q.dispatchEvent(new Event('input',{bubbles:true}))}},300)}return}
 if(x.go)location.hash=x.go}
function close(){const o=$('#ckOv');if(o){o.remove();document.documentElement.style.overflow=''}}
// Take over the header search button and the "/" / ⌘K shortcut (capture phase, so the old search dialog doesn't open too).
addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('#srchBtn,[data-cmdk]');if(!b)return;e.preventDefault();e.stopImmediatePropagation();open()},true);
addEventListener('keydown',e=>{if($('#ckOv'))return;const t=e.target,typing=t&&t.closest&&t.closest('input,textarea,select,[contenteditable]');
 if((e.key==='/'&&!typing&&!e.metaKey&&!e.ctrlKey)||((e.metaKey||e.ctrlKey)&&String(e.key).toLowerCase()==='k')){if(document.querySelector('dialog[open],.dapk-lock,#whUI'))return;e.preventDefault();e.stopImmediatePropagation();open()}},true);
window.DACMDK={open,close,results};
})();

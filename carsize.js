// Car-size matching (main app add-on). Each driver has a car type (small car / sedan / SUV / minivan / van-truck); each type has a
// usual capacity in packages (team setting, editable), and a driver can have their own max that beats it.
// Data:
//   drivers/{id}.carType  'small'|'sedan'|'suv'|'minivan'|'van'  (set on the driver profile; DA.merge, team only)
//   drivers/{id}.carCap   number 1..800 — optional per-driver override (null = use the type's capacity)
//   carcfg/main           {caps:{small,sedan,suv,minivan,van},at,by}  team setting (team read/write)
// When no type is set, the car the driver typed on their page (drvinfo.car → drivers.car, e.g. "2014 Toyota Sienna") is read as a
// hint ("looks like a Minivan") and used until someone picks the real type.
// window.DA_CAR = {TYPES, DEF, caps(), hint(text), info(driverOrId), capOf(driverOrId), label(k), chip(id), setType, setCap, saveCaps}
// capOf returns 0 when nothing is known (= no car limit). Assign page: car chip on each driver + a heads-up when a driver goes over
// (warn only — never blocks). Auto-assign uses min(car cap, new-driver cap, manual max) through DA_CAR.capOf (integration snippet).
(function(){'use strict';
if(window.DA_CAR)return;
const A=()=>window.DA,S=()=>window.DA.S,E=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const $=s=>document.querySelector(s);
const TYPES=[['small','Small car'],['sedan','Sedan'],['suv','SUV'],['minivan','Minivan'],['van','Van / truck']];
const SHORT={small:'Small',sedan:'Sedan',suv:'SUV',minivan:'Minivan',van:'Van'};
const DEF={small:60,sedan:90,suv:130,minivan:160,van:250};
const X={started:false,cfg:null,prev:{},mo:null,warned:{},edit:false,msg:''};
const label=k=>(TYPES.find(t=>t[0]===k)||[])[1]||'';
const drv=x=>typeof x==='object'&&x?x:(S().drivers||[]).find(d=>d.id===x);
const first=d=>String((d&&d.name)||'').split(' ')[0]||'Driver';
const me=()=>{const u=A().user;return (u&&u.email)||''},who=()=>/bryan/i.test(me())?'Bryan':'Konnor';
function caps(){const c=(X.cfg&&X.cfg.caps)||{},o={};TYPES.forEach(([k])=>{const v=+c[k];o[k]=v>0&&v<=800?Math.round(v):DEF[k]});return o}

// ---------- reading a car description ("2014 Toyota Sienna", "ford transit", "Civic") ----------
const KW=[
 ['minivan',/\b(minivan|mini van|odyssey|sienna|pacifica|caravan|grand caravan|town (and|&) country|sedona|carnival|quest|voyager|routan|mazda ?5|transit connect)\b/],
 ['van',/\b(cargo van|van|sprinter|transit|promaster|pro master|express|savana|nv200|nv ?2500|nv ?3500|metris|e-?150|e-?250|e-?350|box truck|truck|pick ?up|pickup|f-?150|f-?250|f-?350|silverado|sierra|ram ?(1500|2500|3500)|tacoma|tundra|frontier|ranger|colorado|canyon|titan|ridgeline|gladiator|maverick|santa cruz)\b/],
 ['suv',/\b(suv|crossover|rav ?4|cr-?v|hr-?v|explorer|expedition|tahoe|suburban|yukon|escalade|highlander|4 ?runner|sequoia|land cruiser|pilot|passport|rogue|murano|pathfinder|armada|kicks|equinox|traverse|blazer|trailblazer|trax|escape|edge|bronco|ecosport|wrangler|cherokee|grand cherokee|compass|renegade|patriot|liberty|durango|journey|tucson|santa fe|palisade|kona|venue|sorento|sportage|telluride|seltos|soul|outback|forester|ascent|crosstrek|cx-?3|cx-?30|cx-?5|cx-?9|cx-?50|cx-?90|tiguan|atlas|taos|q3|q5|q7|x1|x3|x5|x7|gla|glc|gle|rx ?350|nx|gx|rdx|mdx|xc40|xc60|xc90|model ?[xy]|terrain|acadia|enclave|encore|envision|envista|outlander|eclipse cross|mustang mach|ioniq ?5|ev6|bolt euv|venza|c-?hr|corolla cross|bz4x)\b/],
 ['small',/\b(small car|compact|hatchback|fit|yaris|spark|mirage|versa note|fiesta|sonic|mini cooper|cooper|prius c|rio|accent|golf|smart|fiat|500|aveo|bolt|leaf|i3|cube|xb|scion|kizashi|beetle|veloster|mazda ?2|mx-?5|miata|crz|insight|cr-z)\b/],
 ['sedan',/\b(sedan|civic|corolla|camry|accord|altima|sentra|maxima|elantra|sonata|malibu|cruze|impala|jetta|passat|charger|challenger|300|fusion|focus|taurus|optima|k5|forte|stinger|mazda ?3|mazda ?6|mazda3|mazda6|legacy|impreza|wrx|model ?3|model ?s|prius|avalon|lancer|galant|ilx|tlx|es ?350|is ?250|is ?350|a4|a6|3 series|5 series|c-?class|e-?class|cla|genesis|g70|g80|avenger|dart|versa|mustang|camaro|cts|ats|lacrosse|regal|verano|crown victoria)\b/]];
function hint(text){const s=' '+String(text||'').toLowerCase().replace(/[^a-z0-9&\- ]/g,' ').replace(/\s+/g,' ')+' ';if(!s.trim())return'';
 for(const [k,re] of KW)if(re.test(s))return k;return''}

// info(driver) -> {k, src:'set'|'hint'|'', cap, own (per-driver max), car, label, short}
function info(x){const d=drv(x);if(!d)return{k:'',src:'',cap:0,own:0,car:'',label:'',short:''};
 const set=TYPES.some(t=>t[0]===d.carType)?d.carType:'',h=set?'':hint(d.car),k=set||h,own=+d.carCap>0?Math.round(+d.carCap):0;
 return{k,src:set?'set':h?'hint':'',cap:own||(k?caps()[k]:0),own,car:String(d.car||''),label:label(k),short:SHORT[k]||''}}
const capOf=x=>info(x).cap||0;
function chip(id,n){const i=info(id);if(!i.k&&!i.own)return'';const over=n!=null&&i.cap&&n>i.cap;
 return`<span class="carc${over?' over':''}${i.src==='hint'?' guess':''}" title="${E((i.label||'Max')+' · fits about '+i.cap+(i.src==='hint'?' (guessed from “'+i.car+'”)':''))}">${CARSVG}${E(i.short||'Max')}${over?' · over '+i.cap:''}</span>`}
const CARSVG='<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 16v-3l2-5h11l3 4h2v4z"/><circle cx="7.5" cy="16.5" r="1.8"/><circle cx="16.5" cy="16.5" r="1.8"/></svg>';

// ---------- writes ----------
async function setType(id,k){if(k&&!DEF[k])return false;try{await A().merge('drivers/'+id,{carType:k||null});A().toast('Saved: '+first(drv(id))+' · '+(label(k)||'no car type'));return true}catch(e){A().toast('Could not save. Check your connection.');return false}}
async function setCap(id,n){n=parseInt(String(n==null?'':n).replace(/\D/g,''),10);const v=n>0&&n<=800?n:null;
 try{await A().merge('drivers/'+id,{carCap:v});A().toast(v?'Saved: '+first(drv(id))+' fits '+v:'Saved: uses the car type size');return true}catch(e){A().toast('Could not save. Check your connection.');return false}}
async function saveCaps(o){const c={};for(const [k] of TYPES){const v=parseInt(String(o[k]==null?'':o[k]).replace(/\D/g,''),10);if(!(v>0&&v<=800))return'bad';c[k]=v}
 try{await A().setDoc('carcfg/main',{caps:c,at:Date.now(),by:who()});X.cfg={caps:c};A().toast('Saved car sizes');return true}catch(e){A().toast('Could not save. Check your connection.');return false}}

// ---------- styles ----------
let cssDone=false;function css(){if(cssDone)return;cssDone=true;const s=document.createElement('style');s.id='carCss';s.textContent=`
.carc{display:inline-flex;align-items:center;gap:4px;align-self:flex-start;margin-top:3px;padding:2px 8px;border-radius:99px;border:1px solid rgba(212,175,55,.45);color:#f3d77a;font:700 11.5px/1.3 Inter,sans-serif;white-space:nowrap;max-width:100%;overflow:hidden;text-overflow:ellipsis}
.carc.guess{border-style:dashed;color:#d9cfb4}
.carc.over{border-color:#ffb066;color:#ffcf9a;background:rgba(255,160,70,.12)}
.carwarn{display:flex;gap:10px;align-items:flex-start;margin:0 0 12px;padding:11px 13px;border-radius:14px;border:1px solid rgba(255,170,90,.5);background:rgba(255,160,70,.08);color:#ffd7ae;font:600 14.5px/1.4 Inter,sans-serif;overflow-wrap:anywhere}
.carwarn svg{flex:0 0 auto;margin-top:2px;color:#ffb066}.carwarn b{color:#fff1df}
.carcard h3{margin:0 0 2px}.carcard .cartypes{display:grid;grid-template-columns:repeat(auto-fit,minmax(96px,1fr));gap:8px;margin:10px 0 0}
.carcard .cartypes button{min-height:58px;border-radius:14px;border:1px solid #2b2b2b;background:#151515;color:#f5f1e6;font:700 14.5px/1.2 Inter,sans-serif;cursor:pointer;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;padding:6px 8px}
.carcard .cartypes button small{font:600 12px Inter,sans-serif;color:#a8a29a}
.carcard .cartypes button[aria-pressed=true]{border-color:#d4af37;background:linear-gradient(160deg,rgba(212,175,55,.22),rgba(212,175,55,.06));box-shadow:0 0 0 1px rgba(212,175,55,.35)}
.carcard .carbig{display:flex;align-items:baseline;gap:8px;flex-wrap:wrap;margin:12px 0 0}.carcard .carbig b{font:700 30px/1 'Space Grotesk',Inter,sans-serif;color:#f3d77a;font-variant-numeric:tabular-nums}
.carcard .carhint{margin:10px 0 0;padding:10px 12px;border-radius:12px;border:1px dashed rgba(212,175,55,.45);font-size:14px;color:#d9cfb4;display:flex;gap:10px;align-items:center;flex-wrap:wrap;overflow-wrap:anywhere}
.carcard .carrow{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin:12px 0 0}.carcard .carrow label{font-size:14px;color:#cfc8bb}
.carcard input[type=number]{width:96px;min-height:46px;border-radius:12px;border:1px solid #333;background:#0f0f0f;color:#f5f1e6;font:600 16px Inter,sans-serif;padding:0 10px}
.carcard details{margin:14px 0 0;border-top:1px solid #262626;padding-top:10px}.carcard summary{cursor:pointer;font-weight:700;color:#f3d77a;min-height:40px;display:flex;align-items:center}
.carcard .carcaps{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:8px;margin:8px 0 0}.carcard .carcaps label{display:flex;justify-content:space-between;align-items:center;gap:8px;font-size:14px;padding:6px 10px;border-radius:12px;background:#141414;border:1px solid #242424}
.carcard .carmsg{margin:8px 0 0;font-size:14px;color:#ff9a92}`;document.head.appendChild(s)}

// ---------- driver profile card ----------
function profile(){const id=decodeURIComponent((location.hash||'').replace(/^#driver\//,''));const d=drv(id);if(!d||!A().section)return;css();
 const box=A().section('profile',{owner:'car'}),i=info(d),C=caps(),h=hint(d.car),gone=d.status==='Blacklisted';
 const html=`<div class="card carcard" id="carCard"><h3>Car &amp; how much fits</h3><p class="note" style="margin:0">Used by Auto-assign and the Assign page heads-up. Warn only — you can always assign more.</p>
  <div class="cartypes" role="group" aria-label="Car type for ${E(first(d))}">${TYPES.map(([k,l])=>`<button type="button" data-carset="${k}" aria-pressed="${d.carType===k}">${E(l)}<small>about ${C[k]}</small></button>`).join('')}</div>
  ${!d.carType&&h?`<div class="carhint">${CARSVG}<span>${E(first(d))}'s page says <b>${E(d.car)}</b> — looks like a <b>${E(label(h))}</b>.</span><button type="button" class="btn sm" data-carset="${h}">Use ${E(label(h))}</button></div>`:''}
  ${!d.carType&&!h&&d.car?`<div class="carhint"><span>${E(first(d))}'s page says <b>${E(d.car)}</b>. Pick the type above.</span></div>`:''}
  <div class="carbig">${i.cap?`<b>${i.cap}</b><span class="note">packages fit${i.own?' (their own max)':i.src==='hint'?' (guessed — tap the type to confirm)':''}</span>`:`<span class="note">No car type yet, so no car limit.</span>`}</div>
  <div class="carrow"><label for="carOwn">Their own max</label><input type="number" id="carOwn" inputmode="numeric" min="1" max="800" placeholder="${i.k?C[i.k]:'—'}" value="${i.own||''}"><button type="button" class="btn sm" data-carcap>Save</button>${i.own?`<button type="button" class="btn ghost sm" data-carcapclr>Use car size</button>`:''}${d.carType?`<button type="button" class="btn ghost sm" data-carset="">Clear type</button>`:''}</div>
  ${gone?'<p class="note" style="margin:8px 0 0">Blacklisted — never offered packages.</p>':''}
  <details${X.edit?' open':''} data-cared><summary>Team car sizes</summary><p class="note" style="margin:0">How many packages each type usually fits. Applies to every driver without their own max.</p>
  <div class="carcaps">${TYPES.map(([k,l])=>`<label>${E(l)}<input type="number" inputmode="numeric" min="1" max="800" data-carcfg="${k}" value="${C[k]}" aria-label="${E(l)} capacity"></label>`).join('')}</div>
  <div class="carrow"><button type="button" class="btn sm" data-carcaps>Save sizes</button><button type="button" class="btn ghost sm" data-carreset>Back to defaults</button></div>${X.msg?`<p class="carmsg">${E(X.msg)}</p>`:''}</details></div>`;
 if(box.dataset.sig!==html){box.innerHTML=html;box.dataset.sig=html}}

// ---------- Assign page: chip per driver + over-capacity heads-up ----------
function decorate(){const chips=$('#asChips');if(!chips)return;css();const over=[];
 chips.querySelectorAll('[data-asdrv]').forEach(b=>{const id=b.dataset.asdrv;if(/^own:/.test(id))return;const nEl=b.querySelector('.n'),n=nEl?parseInt(nEl.textContent,10)||0:null,h=chip(id,n);
  let c=b.querySelector('.carc');if(!h){if(c)c.remove();return}
  if(!c||c.outerHTML!==h){const t=document.createElement('span');t.innerHTML=h;const el=t.firstChild;if(c)c.replaceWith(el);else b.appendChild(el)}
  const cap=capOf(id);if(cap&&n>cap){over.push({id,n,cap});if((X.prev[id]||0)<=cap&&X.prev[id]!=null&&!X.warned[id+':'+n]){X.warned[id+':'+n]=1;const i=info(id);try{A().toast(`${first(drv(id))} is over ${i.own?'their max':'a '+i.label+'’s size'}: ${n} of about ${cap}`)}catch(e){}}}
  if(n!=null)X.prev[id]=n});
 const main=$('#asRoot .asmain');if(!main)return;let w=$('#carWarn');
 const html=over.length?`<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l9.5 17h-19z"/><path d="M12 10v4M12 17.2v.3"/></svg><span>${over.map(o=>{const i=info(o.id);return`<b>${E(first(drv(o.id)))}</b> has ${o.n} — ${i.own?'their max is':'a '+E(i.label)+' fits about'} ${o.cap}`}).join('; ')}. Make sure it all fits${over.length>1?'':' in the car'} — you can still assign.</span>`:'';
 if(!html){if(w)w.remove();return}
 if(!w){w=document.createElement('div');w.id='carWarn';w.className='carwarn';w.setAttribute('role','status');const f=$('#asFlash');if(f)f.after(w);else main.prepend(w)}
 if(w.dataset.sig!==html){w.innerHTML=html;w.dataset.sig=html}}
function watchChips(){const chips=$('#asChips');if(!chips||(X.mo&&X.mo.el===chips))return;if(X.mo)X.mo.o.disconnect();
 const o=new MutationObserver(()=>{clearTimeout(X.mo.t);X.mo.t=setTimeout(decorate,40)});o.observe(chips,{childList:true,subtree:true,characterData:true});X.mo={el:chips,o,t:0}}

function render(v){try{v=v||A().view;if(v==='profile')profile();if(v==='assign'){watchChips();decorate()}}catch(e){console.error('carsize',e)}}

document.addEventListener('click',async e=>{const b=e.target.closest('#carCard [data-carset],#carCard [data-carcap],#carCard [data-carcapclr],#carCard [data-carcaps],#carCard [data-carreset]');if(!b)return;e.preventDefault();
 const id=decodeURIComponent((location.hash||'').replace(/^#driver\//,''));if(!drv(id))return;
 if(b.dataset.carset!==undefined){await setType(id,b.dataset.carset);return render('profile')}
 if(b.dataset.carcap!==undefined){await setCap(id,($('#carOwn')||{}).value);return render('profile')}
 if(b.dataset.carcapclr!==undefined){await setCap(id,'');return render('profile')}
 if(b.dataset.carreset!==undefined){X.edit=true;X.msg='';await saveCaps(DEF);return render('profile')}
 if(b.dataset.carcaps!==undefined){X.edit=true;const o={};document.querySelectorAll('#carCard [data-carcfg]').forEach(i=>o[i.dataset.carcfg]=i.value);const r=await saveCaps(o);X.msg=r==='bad'?'Each size must be a number from 1 to 800.':'';render('profile')}});
document.addEventListener('toggle',e=>{if(e.target&&e.target.matches&&e.target.matches('#carCard details[data-cared]'))X.edit=e.target.open},true);

let tries=0;
function start(){if(X.started)return;const da=A();if(!da||!da.S||!da.S.loaded||!da.watch){if(tries++<120)setTimeout(start,500);return}X.started=true;
 try{da.watch('carcfg',L=>{X.cfg=L.find(x=>x.id==='main')||null;render()})}catch(e){}render()}
(window.DA_RENDER=window.DA_RENDER||[]).push(v=>{start();render(v)});
window.DA_CAR={TYPES,DEF,caps,hint,info,capOf,label,chip,setType,setCap,saveCaps,render,state:X};
setTimeout(start,0);
})();

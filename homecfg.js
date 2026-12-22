// Customize the Home hub tiles: "Customize" under the tiles → drag ≡ to reorder (touch), or ↑ ↓, and Show / Hide each tile.
// Saved per person: localStorage home:cfg:<email>, and on your own users/{uid} record (field "home") so it follows you.
// Applied after every Home paint (DA_RENDER 'hub') by moving the existing tile links in #hubTiles — no change to how they render.
// window.DAHOME = {open, close, apply, get cfg, reset}
(function(){'use strict';
const A=()=>window.DA,$=s=>document.querySelector(s);
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const email=()=>{try{const u=A().user;return(u&&u.email||'').toLowerCase()}catch(e){return''}};
const KEY=()=>'home:cfg:'+(email()||'me');
const st={cfg:null,remote:false,sheet:null};
function load(){if(st.cfg&&st.key===KEY())return st.cfg;st.key=KEY();st.cfg=null;try{st.cfg=JSON.parse(localStorage.getItem(KEY())||'null')}catch(e){}if(!st.cfg||typeof st.cfg!=='object')st.cfg={order:[],hide:[],at:0};st.cfg.order=st.cfg.order||[];st.cfg.hide=st.cfg.hide||[];return st.cfg}
async function pullRemote(){if(st.remote)return;try{const u=A().user;if(!u||!u.mine)return;st.remote=true;const m=await u.mine(),h=m&&m.home;if(h&&Array.isArray(h.order)&&(+h.at||0)>(+load().at||0)){st.cfg={order:h.order,hide:h.hide||[],at:+h.at||0};try{localStorage.setItem(KEY(),JSON.stringify(st.cfg))}catch(e){}apply()}}catch(e){}}
async function save(cfg){cfg.at=Date.now();st.cfg=cfg;st.key=KEY();try{localStorage.setItem(KEY(),JSON.stringify(cfg))}catch(e){}apply();
 try{const u=A().user;const uid=u&&u.id?await u.id():'';if(uid&&A().merge)await A().merge('users/'+uid,{home:{order:cfg.order,hide:cfg.hide,at:cfg.at}})}catch(e){}}
const keyOf=a=>(a.getAttribute('href')||'').replace(/^#/,'')+(a.dataset.jump?':'+a.dataset.jump:'');
const tiles=()=>[...document.querySelectorAll('#hubTiles > a.htile')];
function apply(){const box=$('#hubTiles');if(!box)return;const c=load(),T=tiles();if(!T.length)return;
 T.forEach((a,i)=>{if(a.dataset.hco==null)a.dataset.hco=i});// default position, set when Home draws fresh tiles
 const pos=a=>{const i=c.order.indexOf(keyOf(a));return i<0?1e3+(+a.dataset.hco):i};
 const want=T.slice().sort((a,b)=>pos(a)-pos(b));
 if(want.some((a,i)=>T[i]!==a))want.forEach(a=>box.appendChild(a));
 T.forEach(a=>{const h=c.hide.includes(keyOf(a));if(h){a.style.display='none';a.dataset.hcfgHid='1'}else if(a.dataset.hcfgHid){a.style.display='';delete a.dataset.hcfgHid}});
 btn()}
function btn(){const box=$('#hubTiles');if(!box||$('#hcfgBtn'))return;const c=load(),b=document.createElement('button');b.type='button';b.id='hcfgBtn';b.className='hcfgb';b.textContent='Customize tiles';b.addEventListener('click',open);css();box.after(b)}
const CSS=`.hcfgb{display:block;margin:10px auto 4px;min-height:44px;padding:0 18px;border-radius:22px;border:1px solid #d4af3788;background:#141414;color:#ffd970;font:600 15px -apple-system,system-ui,sans-serif;cursor:pointer}
.hcov{position:fixed;inset:0;z-index:2147483400;background:rgba(0,0,0,.7);display:flex;align-items:flex-end;justify-content:center;font:16px/1.35 -apple-system,system-ui,sans-serif;color:#f4ecd8}
.hcbox{width:100%;max-width:560px;box-sizing:border-box;max-height:90%;display:flex;flex-direction:column;background:#0d0d0d;border:1px solid #d4af3766;border-bottom:0;border-radius:20px 20px 0 0;padding:16px 14px calc(14px + env(safe-area-inset-bottom))}
.hcbox h3{margin:0;color:#d4af37;font-size:20px}.hcbox p{margin:4px 0 10px;color:#bbb;font-size:14px}
.hclist{list-style:none;margin:0;padding:0;overflow:auto;flex:1;display:grid;gap:6px}
.hcrow{display:flex;align-items:center;gap:6px;padding:4px 6px;border-radius:12px;background:#151515;border:1px solid #2a2a2a;touch-action:pan-y}
.hcrow.drag{border-color:#d4af37;background:#1d1708;box-shadow:0 6px 18px #000a;position:relative;z-index:2}.hcrow.off .hcl{opacity:.45;text-decoration:line-through}
.hch{width:44px;height:48px;display:grid;place-items:center;color:#d4af37;font-size:22px;touch-action:none;cursor:grab;flex:none;border:0;background:none}
.hcl{flex:1;min-width:0;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.hcrow button.mv{width:44px;height:44px;border-radius:10px;border:1px solid #444;background:#1c1c1c;color:#eee;font-size:18px;cursor:pointer;flex:none}.hcrow button.mv:disabled{opacity:.3}
.hcrow .vis{min-width:64px;height:44px;border-radius:10px;border:1px solid #3fa75a;background:#12301b;color:#bdf0c9;font-weight:600;font-size:14px;font-family:inherit;cursor:pointer;flex:none}.hcrow.off .vis{border-color:#555;background:#1a1a1a;color:#aaa}
.hcbtns{display:flex;gap:8px;margin:12px 0 0}.hcbtns button{flex:1;min-height:52px;border-radius:14px;border:1px solid #555;background:#1a1a1a;color:#eee;font-weight:700;font-size:16px;font-family:inherit;cursor:pointer}.hcbtns .go{background:#d4af37;border-color:#d4af37;color:#111}`;
function css(){if($('#hc-css'))return;const s=document.createElement('style');s.id='hc-css';s.textContent=CSS;document.head.appendChild(s)}
function open(){css();close();const c=load(),T=tiles();if(!T.length)return;
 const cur=T.map(a=>({k:keyOf(a),l:(a.querySelector('.hl')||a).textContent.trim()}));
 st.sheet={list:cur.map(x=>({...x,off:c.hide.includes(x.k)}))};
 const ov=document.createElement('div');ov.className='hcov';ov.id='hcOv';ov.setAttribute('role','dialog');ov.setAttribute('aria-label','Customize Home tiles');
 ov.innerHTML=`<div class="hcbox"><h3>Customize Home</h3><p>Drag ≡ to move a tile, or use ↑ ↓. Tap Shown / Hidden to hide one.</p><ul class="hclist"></ul>
 <div class="hcbtns"><button type="button" data-hc="reset">Reset</button><button type="button" data-hc="cancel">Cancel</button><button type="button" class="go" data-hc="save">Save</button></div></div>`;
 document.documentElement.appendChild(ov);draw();
 ov.addEventListener('click',e=>{if(e.target===ov){close();return}const b=e.target.closest('[data-hc],[data-hcup],[data-hcdn],[data-hcvis]');if(!b)return;e.stopPropagation();const L=st.sheet.list;
  if(b.dataset.hcup!=null||b.dataset.hcdn!=null){const i=+(b.dataset.hcup??b.dataset.hcdn),j=b.dataset.hcup!=null?i-1:i+1;if(j<0||j>=L.length)return;[L[i],L[j]]=[L[j],L[i]];draw(j,b.dataset.hcup!=null?'up':'dn');return}
  if(b.dataset.hcvis!=null){const x=L[+b.dataset.hcvis];x.off=!x.off;if(L.every(y=>y.off)){x.off=false;try{A().toast('Keep at least one tile')}catch(e){}}draw();return}
  const k=b.dataset.hc;if(k==='cancel')close();else if(k==='reset'){save({order:[],hide:[]});close();try{A().toast('Home tiles reset')}catch(e){}}
  else if(k==='save'){save({order:L.map(x=>x.k),hide:L.filter(x=>x.off).map(x=>x.k)});close();try{A().toast('Home tiles saved')}catch(e){}}});
 ov.addEventListener('keydown',e=>{if(e.key==='Escape')close()});
 ov.addEventListener('pointerdown',dragStart)}
function draw(focus,dir){const ul=$('#hcOv .hclist');if(!ul)return;const L=st.sheet.list;
 ul.innerHTML=L.map((x,i)=>`<li class="hcrow${x.off?' off':''}" data-i="${i}"><span class="hch" aria-hidden="true">≡</span><span class="hcl">${esc(x.l)}</span>
 <button type="button" class="mv" data-hcup="${i}" aria-label="Move ${esc(x.l)} up"${i?'':' disabled'}>↑</button><button type="button" class="mv" data-hcdn="${i}" aria-label="Move ${esc(x.l)} down"${i<L.length-1?'':' disabled'}>↓</button>
 <button type="button" class="vis" data-hcvis="${i}" aria-pressed="${!x.off}" aria-label="${esc(x.l)}: ${x.off?'hidden':'shown'}">${x.off?'Hidden':'Shown'}</button></li>`).join('');
 if(focus!=null){const b=ul.querySelector(`[data-hc${dir}="${focus}"]`)||ul.querySelector(`[data-i="${focus}"] .mv:not(:disabled)`);b&&b.focus()}}
function dragStart(e){const h=e.target.closest('.hch');if(!h)return;const row=h.closest('.hcrow'),ul=row.parentNode;e.preventDefault();
 let from=+row.dataset.i,y0=e.clientY;row.classList.add('drag');
 const move=ev=>{const rows=[...ul.children];row.style.transform=`translateY(${ev.clientY-y0}px)`;
  const mid=rows.filter(r=>r!==row).map(r=>{const b=r.getBoundingClientRect();return{r,m:b.top+b.height/2}});
  let to=mid.filter(x=>x.m<ev.clientY).length;if(to!==rows.indexOf(row)){const before=mid[to]?mid[to].r:null;const b0=row.getBoundingClientRect().top;ul.insertBefore(row,before);const b1=row.getBoundingClientRect().top;y0+=b1-b0;row.style.transform=`translateY(${ev.clientY-y0}px)`}
  const b=ul.getBoundingClientRect();if(ev.clientY<b.top+30)ul.scrollTop-=8;else if(ev.clientY>b.bottom-30)ul.scrollTop+=8};
 const up=()=>{removeEventListener('pointermove',move);removeEventListener('pointerup',up);removeEventListener('pointercancel',up);row.classList.remove('drag');row.style.transform='';
  const order=[...ul.children].map(r=>+r.dataset.i),L=st.sheet.list;st.sheet.list=order.map(i=>L[i]);draw()};
 // on window: moving the row in the list drops pointer capture
 addEventListener('pointermove',move);addEventListener('pointerup',up);addEventListener('pointercancel',up)}
function close(){const o=$('#hcOv');if(o)o.remove()}
(function boot(n){if(window.DA&&window.DA.S){(window.DA_RENDER=window.DA_RENDER||[]).push(v=>{if(v==='hub'){apply();pullRemote()}});try{if(A().view==='hub'){apply();pullRemote()}}catch(e){}}else if(n<300)setTimeout(()=>boot(n+1),100)})(0);
window.DAHOME={open,close,apply,get cfg(){return load()},reset:()=>save({order:[],hide:[]})};
})();

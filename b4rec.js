// Batch 4, recruiter page (recruiter.html): "Follow up" card at the top of Home.
// mountRecFollow({state:()=>({APPS,LEADS,ROLE,VIEWAS}), home:<Home pane>, toast:fn}) → {refresh()}
// Shows leads the recruiter claimed (contacted / interview) with no update in 48 hours, and applications from their own link
// that nobody has picked up in 48 hours. One tap opens a text; tapping it or Snooze hides the person for 24 hours (this phone only).
const H48=48*36e5,H24=24*36e5;
const css=`
.b4fu{margin:14px 0 0;border:1px solid rgba(212,175,55,.5);border-radius:18px;padding:14px;background:linear-gradient(150deg,rgba(212,175,55,.13),rgba(212,175,55,.02))}
.b4fu h3{margin:0;font-size:16px;display:flex;align-items:center;gap:8px}.b4fu .cnt{font:700 12px/1 Inter,sans-serif;background:var(--gold,#d4af37);color:#1a1405;border-radius:99px;padding:4px 8px}
.b4fu .sub{color:var(--soft,#9aa);font-size:12.5px;margin:4px 0 6px}
.b4fu .r{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 0;border-top:1px solid rgba(255,255,255,.08)}.b4fu .r:first-of-type{border-top:0}
.b4fu .r b{display:block}.b4fu .r small{color:var(--soft,#9aa);font-size:12.5px}
.b4fu .acts{display:flex;gap:6px;flex-shrink:0}
.b4fu .go{display:inline-flex;align-items:center;justify-content:center;border-radius:99px;padding:9px 13px;font:700 13px/1 Inter,sans-serif;color:#1a1405;background:linear-gradient(135deg,#f4dc8a,#d4af37 55%,#b8902a);text-decoration:none;border:0}
.b4fu .sn{appearance:none;border:1px solid rgba(255,255,255,.18);background:none;color:inherit;border-radius:99px;padding:8px 11px;font:600 12.5px/1 Inter,sans-serif;cursor:pointer}
.b4fu .go[aria-disabled=true],.b4fu .sn:disabled{opacity:.5;pointer-events:none}
.b4fu .more{appearance:none;border:0;background:none;color:var(--gold,#d4af37);font:600 13px inherit;padding:8px 0 0;cursor:pointer}
`;
const esc=s=>String(s==null?'':s).replace(/[&<>"]/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[x]));
const ms=v=>!v?0:typeof v==='number'?v:v.toMillis?v.toMillis():v.seconds?v.seconds*1000:v.__ts?Date.now():+new Date(v)||0;
const first=n=>String(n||'').trim().split(/\s+/)[0]||'';
const digits=p=>String(p||'').replace(/\D/g,'').replace(/^1(?=\d{10}$)/,'');
const ago=t=>{const h=Math.floor((Date.now()-t)/36e5);return h<48?h+' hours':Math.floor(h/24)+' days'};
export function followText(a,R){return`Hi ${first(a.name)||'there'}, it's ${first(R&&R.name)||'your recruiter'} from D.A. Logistics — still interested in delivering with us? Reply YES and I'll get you set up.`}
export function dueList(S,now=Date.now()){const {APPS=[],LEADS={},ROLE}=S;if(!ROLE)return[];const em=ROLE.email,o=[];
 APPS.forEach(a=>{const l=LEADS[a.id];
  if(l&&l.recruiter===em&&['contacted','interview'].includes(l.stage)){const t=ms(l.updatedAt);if(t&&now-t>=H48)o.push({a,t,why:l.stage==='interview'?'Interview stage':'Contacted'})}
  else if(!l&&ROLE.code&&a.ref===ROLE.code&&a.at&&now-a.at>=H48)o.push({a,t:a.at,why:'Applied with your link'})});
 return o.sort((x,y)=>x.t-y.t)}
export function mountRecFollow(ctx){
 if(!document.getElementById('b4fuCss')){const s=document.createElement('style');s.id='b4fuCss';s.textContent=css;document.head.appendChild(s)}
 let all=false;
 const SK=()=>{const S=ctx.state();return'b4fu:'+((S.ROLE&&S.ROLE.email)||'')},snz={get:()=>{try{return JSON.parse(localStorage.getItem(SK())||'{}')}catch(e){return{}}},set:v=>{try{localStorage.setItem(SK(),JSON.stringify(v))}catch(e){}}};
 function el(){const h=ctx.home;if(!h)return null;let x=document.getElementById('b4Fu');if(!x){x=document.createElement('div');x.id='b4Fu';const hero=h.querySelector('#rhero');hero&&hero.parentElement===h?hero.after(x):h.prepend(x)}return x}
 function refresh(){const box=el();if(!box)return;const S=ctx.state();if(!S.ROLE){box.innerHTML='';return}const now=Date.now(),z=snz.get(),RO=!!S.VIEWAS;
  Object.keys(z).forEach(k=>{if(z[k]<now)delete z[k]});const L=dueList(S,now).filter(x=>!z[x.a.id]);
  if(!L.length){box.innerHTML='';box.hidden=true;return}box.hidden=false;const show=all?L:L.slice(0,4);
  box.innerHTML=`<div class="b4fu" role="region" aria-label="Follow up"><h3>📞 Follow up <span class="cnt">${L.length}</span></h3><p class="sub">${RO?'View only. ':''}No update in 48 hours. One text keeps them warm.</p>
  ${show.map(({a,t,why})=>{const ph=digits(a.phone),href=ph?`sms:${ph}?&body=${encodeURIComponent(followText(a,S.ROLE))}`:'';
   return`<div class="r"><div style="min-width:0"><b>${esc(a.name)}</b><small>${esc(why)} · ${esc(ago(t))} ago</small></div><div class="acts">${href?`<a class="go" href="${esc(href)}" data-b4fu="text" data-id="${esc(a.id)}"${RO?' aria-disabled="true" tabindex="-1"':''}>Text</a>`:'<small>No phone</small>'}<button type="button" class="sn" data-b4fu="snooze" data-id="${esc(a.id)}"${RO?' disabled':''}>Snooze</button></div></div>`}).join('')}
  ${L.length>4?`<button type="button" class="more" data-b4fu="all">${all?'Show less':'Show all '+L.length}</button>`:''}</div>`}
 const hide=id=>{const z=snz.get();z[id]=Date.now()+H24;snz.set(z)};
 const onClick=ev=>{const b=ev.target.closest&&ev.target.closest('[data-b4fu]');if(!b)return;const S=ctx.state(),a=b.dataset.b4fu;
  if(a==='all'){all=!all;refresh();return}
  if(S.VIEWAS){ev.preventDefault();ctx.toast&&ctx.toast('View only. '+(first(S.ROLE&&S.ROLE.name)||'The recruiter')+' follows up from their own sign-in.');return}
  if(a==='snooze'){hide(b.dataset.id);refresh();ctx.toast&&ctx.toast('Hidden for 24 hours.');return}
  if(a==='text'){hide(b.dataset.id);setTimeout(refresh,300)}};
 document.addEventListener('click',onClick);refresh();
 return{refresh,destroy(){document.removeEventListener('click',onClick)}}}

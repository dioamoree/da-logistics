// "Applicants" on Hailey's Hiring page: the same who-to-text-next list Konnor has on Applications (hiring.js).
// What each applicant still needs comes from hrstats/applicants, which Konnor's app publishes (HR can't read uploads or training).
// Texts are logged to hiring/{appId} (contactedAt, contacts[]), the same record Konnor's list reads, so nobody gets texted twice.
(function(){'use strict';
const ITEMS=[['license','License'],['plate','Plate'],['insurance','Insurance'],['contract','Contract'],['training','Training'],['w9','W-9']];
let C=null,L=[],at=0,H={},ready=false;
const e=s=>String(s==null?'':s).replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
const first=n=>String(n||'').trim().split(/\s+/)[0]||'there',ms=x=>!x?0:typeof x==='number'?x:x.toMillis?x.toMillis():0;
const day=t=>new Date(t-7*36e5).toISOString().slice(0,10),today=()=>day(Date.now()),did=h=>!!(h&&h.contactedAt&&day(ms(h.contactedAt))===today());
// a.rt = their recruiter texted them (only counts on the day it was published)
const rtd=a=>!!a.rt&&day(at||0)===today();
const page=p=>new URL('driver.html?k='+encodeURIComponent(p),location.href.split('#')[0].split('?')[0]).href;
function msg(a){const me=first(C.name()||'HR'),f=first(a.name),n=a.need||[],list=n.length>1?n.slice(0,-1).join(', ')+' and '+n[n.length-1]:n[0];
 if(a.n===6)return`Hi ${f}, it's ${me} from D.A. Logistics. You finished everything, thank you! Konnor is reviewing your file.`;
 if(!a.n)return`Hi ${f}, it's ${me} from D.A. Logistics. Thanks for applying! Your next step is your sign-up page. You can stop and come back anytime: ${page(a.p)}`;
 return`Hi ${f}, it's ${me} from D.A. Logistics. You're ${a.n} of 6 steps done! Still needed: ${list}. Pick up where you left off: ${page(a.p)}`}
const href=a=>`sms:${String(a.phone||'').replace(/[^0-9+]/g,'')}?&body=${encodeURIComponent(msg(a))}`;
function row(a){const h=H[a.id],tx=did(h),days=a.last?Math.max(0,Math.floor((Date.now()-a.last)/864e5)):null,who=tx&&(h.contacts||[]).slice(-1)[0];
 return`<div class="hraR"><b>${e(a.name)}</b> <span class="note">${a.n===6?'finished, waiting on Konnor':a.n+' of 6 done'}${days!=null&&a.n?' · last active '+(days?days+' day'+(days>1?'s':'')+' ago':'today'):''}</span>
 <div class="pills" style="margin:8px 0">${ITEMS.map(([k,l])=>`<span class="pill ${a.st[k]?'ok':''}">${a.st[k]?'✓':'·'} ${l}</span>`).join('')}</div>
 ${!tx&&rtd(a)?`<p class="note" style="margin:0 0 8px">Texted today ✓ by ${e(a.rt)}</p>`:''}${tx?`<p class="note" style="margin:0 0 8px">Contacted today ✓${who&&who.by?' by '+e(first(String(who.by).split('@')[0])):''}${who&&who.via==='text'?` · <button type="button" class="lnk" data-hraundo="${e(a.id)}">Not sent? Undo</button>`:''}</p>`:''}
 <div class="row">${a.phone?`<a class="btn sm${tx||rtd(a)||a.n===6?' ghost':''}" data-hratx="${e(a.id)}" href="${e(href(a))}">${tx?'Text again':'Text '+e(first(a.name))}</a><a class="btn sm ghost" href="tel:${e(String(a.phone).replace(/[^0-9+]/g,''))}">Call</a>`:'<span class="note">No phone number</span>'}</div></div>`}
function render(){const host=C&&C.host();if(!host)return;let el=document.getElementById('hraCard');if(!el){el=document.createElement('div');el.id='hraCard';el.className='card';host.prepend(el);
  const s=document.createElement('style');s.textContent='#hraCard{margin-bottom:12px}.hraR{padding:14px 0;border-top:1px solid var(--line)}.hraN{width:100%;box-sizing:border-box;justify-content:center;min-height:52px;font-size:16px;margin:10px 0 12px}#hraCard .lnk{background:none;border:0;padding:0;min-height:32px;color:var(--gold);text-decoration:underline;font:inherit;cursor:pointer}';document.head.append(s)}
 const A=L.slice().sort((a,b)=>(b.n===6)-(a.n===6)||b.n-a.n||(b.last||0)-(a.last||0)),Q=A.filter(a=>a.n<6&&a.phone&&!did(H[a.id])&&!rtd(a)),none=A.filter(a=>!a.n).length;
 const h=`<h3>Applicants</h3>${!ready?'<p class="note">Loading…</p>':!A.length?'<p class="note" style="margin:0">No applicants to follow up with right now.</p>':`<p class="note" style="margin:0">${A.filter(a=>a.n===6).length} finished · ${A.filter(a=>a.n&&a.n<6).length} in progress · ${none} not started</p>
 ${Q.length?`<a class="btn hraN" data-hratx="${e(Q[0].id)}" href="${e(href(Q[0]))}">Text next: ${e(first(Q[0].name))} (${Q.length} left today)</a>`:'<p class="note" style="margin:10px 0">Everyone has been contacted today ✓</p>'}${A.map(row).join('')}
 <p class="note" style="margin:10px 0 0">Konnor sees the same list, so nobody gets texted twice. ${at?'Steps updated '+new Date(at).toLocaleString('en-US',{timeZone:'America/Phoenix',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})+'.':''}</p>`}`;
 if(el._h!==h){el._h=h;el.innerHTML=h}}
let undo={};
document.addEventListener('click',ev=>{const b=ev.target.closest&&ev.target.closest('[data-hratx],[data-hraundo]');if(!b||!C)return;const id=b.dataset.hratx||b.dataset.hraundo,o=H[id]||{};
 if(b.dataset.hraundo){const p=undo[id]||{contactedAt:null,contactVia:'',contacts:(o.contacts||[]).slice(0,-1),stage:o.stage||'applied'};delete undo[id];C.merge('hiring/'+id,{...p,updatedAt:Date.now()});return}
 if(C.ro()){ev.preventDefault();C.toast('View only');return}
 const now=Date.now(),v={id,contactedAt:now,contactVia:'text',contacts:(Array.isArray(o.contacts)?o.contacts:[]).slice(-19).concat([{at:now,via:'text',by:first(C.name()||'HR')}]),updatedAt:now};if(!o.stage||o.stage==='applied')v.stage='called';
 undo[id]={contactedAt:o.contactedAt||null,contactVia:o.contactVia||'',contacts:o.contacts||[],stage:o.stage||'applied'};
 setTimeout(async()=>{if(!await C.merge('hiring/'+id,v))C.toast('That didn\'t save. Check your connection.')},300)});
window.DA_HRAPPS={mount(c){C=c;render();c.watch('hrstats',D=>{const x=D.find(y=>y.id==='applicants');ready=true;try{L=x?JSON.parse(x.json).list||[]:[];at=x?ms(x.at):0}catch(z){L=[]}render()},()=>{ready=true;render()});c.watch('hiring',D=>{H=Object.fromEntries(D.map(y=>[y.id,y]));render()})}};
})();

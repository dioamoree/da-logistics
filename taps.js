// Fewer taps (CEO app). Each part can be switched off on My account → Shortcuts (saved per person on this phone).
// (a) remember: last choices per form, prefilled next time (localStorage "taps:mem:<email>").
//     Built in: Deliveries form account per driver (#fAcct after a driver chip), bonus/deduction driver (#xDriver), Payroll filter (#prFilter).
//     Any input/select with data-remember="<form>:<field>" is remembered too. Dates are NOT carried to another day on purpose.
// (b) strip: "Needs action now" at the top of Home — only things to do, one tap each to the exact page; hidden when nothing.
// (c) repeat: "Same crew as yesterday" on the Deliveries crew card — marks yesterday's working drivers Working for the shown day
//     with the same write as tapping Yes on each (confirm first, Undo after).
// window.DATAPS = {off(k), set(k,on), get(form,field), put(form,field,v), items(), strip(), sameCrew(), openSettings()}
(function(){'use strict';
const A=()=>window.DA,$=s=>document.querySelector(s);
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const ready=()=>{const D=A();return!!(D&&D.S&&D.S.loaded)};
const email=()=>{try{const u=A().user;return(u&&u.email||'').toLowerCase()}catch(e){return''}};
const LS={get(k,d){try{const v=JSON.parse(localStorage.getItem(k));return v==null?d:v}catch(e){return d}},set(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}}};
// ---------- settings ----------
const FEAT=[['strip','“Needs action now” on Home','Only things to do right now, one tap each.'],['remember','Remember my last choices','Driver, account, filters. Dates are never carried to another day.'],['repeat','“Same crew as yesterday” button','On the crew card in Deliveries.'],['weekly','Weekly review on Home','Big card on Mondays, a one-line link the rest of the week.']];
const cfgKey=()=>'taps:cfg:'+(email()||'me');
const cfg=()=>LS.get(cfgKey(),{});
const off=k=>cfg()[k]===false;
function set(k,on){const c=cfg();c[k]=!!on;LS.set(cfgKey(),c);apply()}
// ---------- (a) remember ----------
const memKey=()=>'taps:mem:'+(email()||'me');
const get=(f,k)=>{const m=LS.get(memKey(),{});return m[f]&&m[f][k]!=null?m[f][k]:null};
function put(f,k,v){if(off('remember'))return;const m=LS.get(memKey(),{});(m[f]=m[f]||{})[k]=v;m[f].at=Date.now();LS.set(memKey(),m)}
const editing=()=>{const c=$('#fCancel');return!!(c&&!c.hidden)};
function acctFill(){if(off('remember'))return;const dr=$('#fDriver'),ac=$('#fAcct');if(!dr||!ac||editing()||ac.value)return;const v=get('log','acct:'+dr.value);if(v){ac.value=v;ac.dataset.tapsFill='1';ac.dispatchEvent(new Event('input',{bubbles:true}))}}
function prefill(view){if(off('remember'))return;
 if(view==='log')acctFill();
 if(view==='payroll'){const x=$('#xDriver'),v=get('extras','driver');if(x&&v&&!x.value&&!(document.activeElement&&document.activeElement.closest&&document.activeElement.closest('#xForm'))&&[...x.options].some(o=>o.value===v))x.value=v;
  const f=get('payroll','filter'),b=f&&$(`#prFilter [data-s="${f}"]`);if(b&&b.getAttribute('aria-pressed')!=='true'&&!document.body.dataset.tapsPrf){document.body.dataset.tapsPrf='1';b.click()}}
 document.querySelectorAll('[data-remember]').forEach(el=>{if(el.dataset.tapsDone)return;const [f,k]=el.dataset.remember.split(':'),v=get(f,k||'v');el.dataset.tapsDone='1';if(v==null)return;
  if(el.type==='checkbox')el.checked=!!v;else if(!el.value||el.tagName==='SELECT'){if(el.tagName!=='SELECT'||[...el.options].some(o=>o.value===v))el.value=v}el.dispatchEvent(new Event('change',{bubbles:true}))})}
document.addEventListener('change',e=>{const t=e.target;if(!t||!t.closest)return;
 if(t.id==='xDriver')put('extras','driver',t.value);
 const r=t.closest('[data-remember]');if(r&&r===t){const [f,k]=r.dataset.remember.split(':');put(f,k||'v',r.type==='checkbox'?r.checked:r.value)}},true);
document.addEventListener('click',e=>{const t=e.target;if(!t||!t.closest)return;
 if(t.closest('#drvChips'))setTimeout(acctFill,0);
 const pf=t.closest('#prFilter [data-s]');if(pf&&e.isTrusted)put('payroll','filter',pf.dataset.s);
 if(t.closest('#fSave')){const dr=$('#fDriver'),ac=$('#fAcct');if(dr&&ac&&ac.value.trim())put('log','acct:'+dr.value,ac.value.trim())}},true);
// ---------- (b) Needs action now ----------
function items(){const D=A(),S=D.S,t=D.today(),tm=D.addDays(t,1),out=[];
 try{const day=(S.intake||[]).find(x=>x.id===t||x.date===t),pk=day&&day.pk||{},un=Object.values(pk).filter(v=>v&&!v.d&&!v.np).length;
  if(un)out.push({k:'unassigned',n:un,l:un===1?'package not assigned':'packages not assigned',go:window.DAASSIGN?'#assign':'#packages',hot:true})}catch(e){}
 try{const und=(S.undeliv||[]).filter(x=>(x.status||'open')==='open').length;if(und)out.push({k:'undeliv',n:und,l:'not delivered to review',go:'#packages'})}catch(e){}
 try{const hr=+new Date().toLocaleString('en-US',{timeZone:'America/Phoenix',hour:'numeric',hour12:false})%24;
  (hr<12?[t,tm]:[tm]).forEach(day=>{const w=(S.schedule||[]).filter(x=>x.date===day&&x.driverId&&x.asked&&!x.reply).length;if(w)out.push({k:'unconfirmed:'+day,n:w,l:(w===1?'driver hasn’t':'drivers haven’t')+' answered for '+(day===t?'today':'tomorrow'),go:'#log'})})}catch(e){}
 try{if(D.ledger){const L=D.ledger().filter(x=>(x.st==='due'||x.st==='overdue')&&x.owed>0),late=L.some(x=>x.st==='overdue'),n=new Set(L.map(x=>x.n)).size;
  if(n)out.push({k:'pay',n,l:(n===1?'driver':'drivers')+' to pay '+(late?'· overdue':D.parse(t).getDay()===5?'today':'Friday'),go:window.DAPAYFRI?'#payfri':'#payroll',hot:late})}}catch(e){}
 try{const apps=(S.applications||[]).filter(a=>!(window.DA_HRREJ&&DA_HRREJ(a.id))).length;if(apps)out.push({k:'apps',n:apps,l:apps===1?'applicant waiting':'applicants waiting',go:'#apps'})}catch(e){}
 // urgent add-on alerts (DA_ALERTS, hot only) that carry a link to their page
 try{let k=0;(window.DA_ALERTS||[]).forEach(f=>{let L=[];try{L=f()||[]}catch(e){}L.forEach(a=>{if(!a||!a.hot||k>=2)return;const m=String(a.html||'').match(/href="(#[^"]+)"/);if(!m)return;
  const txt=String(a.html).replace(/<a[\s\S]*?<\/a>/g,'').replace(/<[^>]+>/g,'').replace(/&(amp|lt|gt|quot|#39|#x27|nbsp);/g,(m,e)=>({amp:'&',lt:'<',gt:'>',quot:'"','#39':"'",'#x27':"'",nbsp:' '})[e]).replace(/\s+/g,' ').trim().replace(/[.\s]+$/,'');if(!txt)return;k++;out.push({k:'al'+k,n:'!',l:txt.length>70?txt.slice(0,68)+'…':txt,go:m[1],hot:true})})})}catch(e){}
 return out}
const STY=`#tapsNow{display:block;position:static;margin:0 0 12px;min-width:0;max-width:100%;overflow:hidden}#tapsNow h3{margin:0 0 8px;font-size:15px;letter-spacing:.08em;text-transform:uppercase;color:var(--gold,#d4af37)}
.tn-l{display:flex;gap:8px;overflow-x:auto;min-width:0;max-width:100%;contain:paint;padding:2px 2px 6px;scrollbar-width:none;-webkit-overflow-scrolling:touch}.tn-l::-webkit-scrollbar{display:none}
.tn-i{flex:0 0 auto;max-width:78%;display:flex;align-items:center;gap:10px;min-height:52px;padding:8px 14px 8px 8px;border-radius:16px;border:1px solid var(--line,#2b2b2b);background:var(--card,#151515);color:var(--ink,#f5f1e6);text-decoration:none;font-size:14.5px;line-height:1.25}
.tn-i b{flex:none;min-width:34px;height:34px;padding:0 6px;box-sizing:border-box;border-radius:11px;display:grid;place-items:center;background:var(--goldt,rgba(212,175,55,.12));color:var(--gold,#d4af37);font:700 16px 'Space Grotesk',system-ui,sans-serif;font-variant-numeric:tabular-nums}
.tn-i.hot{border-color:rgba(255,138,128,.45)}.tn-i.hot b{background:rgba(255,138,128,.14);color:var(--bad,#ff8a80)}.tn-i:focus-visible{outline:2px solid var(--gold,#d4af37);outline-offset:2px}
.tn-ov{position:fixed;inset:0;z-index:2147483400;background:rgba(0,0,0,.72);display:flex;align-items:flex-end;justify-content:center;font:16px/1.4 -apple-system,system-ui,sans-serif;color:#f5f1e6}
.tn-box{width:100%;max-width:560px;box-sizing:border-box;max-height:90%;overflow:auto;background:#0d0d0d;border:1px solid rgba(212,175,55,.4);border-bottom:0;border-radius:20px 20px 0 0;padding:18px 16px calc(16px + env(safe-area-inset-bottom))}
.tn-box h3{margin:0 0 4px;color:#d4af37;font-size:20px}.tn-box p{margin:4px 0 12px;color:#bbb;font-size:14.5px}
.tn-row{display:flex;gap:12px;align-items:center;padding:12px 0;border-top:1px solid #2b2b2b}.tn-row:first-of-type{border-top:0}.tn-row span{flex:1;min-width:0}.tn-row small{display:block;color:#a8a29a;font-size:13px}
.tn-sw{flex:none;width:28px;height:28px;accent-color:#d4af37}.tn-btns{display:flex;gap:8px;margin-top:14px}.tn-btns button{flex:1;min-height:52px;border-radius:14px;border:1px solid #555;background:#1a1a1a;color:#eee;font:700 16px inherit;font-family:inherit;cursor:pointer}.tn-btns .go{background:#d4af37;border-color:#d4af37;color:#111}
.tn-names{margin:0 0 6px;padding:10px 12px;border-radius:12px;background:#151515;border:1px solid #2b2b2b}`;
function css(){if($('#tn-css'))return;const s=document.createElement('style');s.id='tn-css';s.textContent=STY;document.head.appendChild(s)}
let sig='';
function strip(){const hub=$('section[data-view="hub"]');if(!hub)return;let el=$('#tapsNow');
 const L=off('strip')?[]:items();if(!L.length){if(el){el.hidden=true;el.innerHTML=''}sig='';return}
 css();if(!el){el=document.createElement('div');el.id='tapsNow';el.setAttribute('role','region');el.setAttribute('aria-label','Needs action now');hub.prepend(el)}
 const s=JSON.stringify(L);if(s===sig&&!el.hidden)return;sig=s;el.hidden=false;
 el.innerHTML=`<h3>Needs action now</h3><div class="tn-l">${L.map(x=>`<a class="tn-i${x.hot?' hot':''}" href="${esc(x.go)}" data-tn="${esc(x.k)}"><b aria-hidden="true">${esc(String(x.n))}</b><span>${x.n==='!'?'':`<span class="sr-only" style="position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)">${esc(String(x.n))} </span>`}${esc(x.l)}</span></a>`).join('')}</div>`}
// ---------- (c) Same crew as yesterday ----------
function schDay(){const b=$('#schSel [data-sd][aria-pressed="true"]'),D=A();return b&&b.dataset.sd==='today'?D.today():D.addDays(D.today(),1)}
function crewPlan(dt){const D=A(),S=D.S,prev=D.addDays(dt,-1);const yes=(S.schedule||[]).filter(x=>x.date===prev&&x.reply==='yes'&&x.driverId);
 return yes.map(x=>(S.drivers||[]).find(d=>d.id===x.driverId)).filter(d=>d&&D.working&&D.working(d)&&!(D.isBL&&D.isBL(d))).filter(d=>{const r=(S.schedule||[]).find(y=>y.id===dt+'_'+d.id);return!r||!r.reply})}
function repeatBtn(){const card=$('#schCard');if(!card)return;let b=card.querySelector('#tnSame');if(off('repeat')){b&&b.remove();return}
 const dt=schDay(),L=crewPlan(dt);if(!L.length){b&&b.remove();return}
 if(!b){b=document.createElement('button');b.type='button';b.id='tnSame';b.className='btn ghost sm';b.style.margin='0 0 10px 6px';b.addEventListener('click',()=>sameCrew());const anchor=card.querySelector('[data-bcopen]')||card.querySelector('.note');anchor?anchor.after(b):card.appendChild(b)}
 const pd=A().parse(A().addDays(dt,-1)).toLocaleDateString('en-US',{weekday:'long'});b.textContent=`↻ Same crew as ${pd} (${L.length})`;b.setAttribute('aria-label',`Same crew as ${pd}: mark ${L.length} drivers working`)}
function sheet(html,yes,no){return new Promise(res=>{css();const ov=document.createElement('div');ov.className='tn-ov';ov.setAttribute('role','dialog');ov.setAttribute('aria-modal','true');
 ov.innerHTML=`<div class="tn-box">${html}<div class="tn-btns"><button type="button" data-tnb="0">${esc(no||'Cancel')}</button>${yes?`<button type="button" class="go" data-tnb="1">${esc(yes)}</button>`:''}</div></div>`;
 const done=v=>{ov.remove();document.removeEventListener('keydown',kd,true);res(v)},kd=e=>{if(e.key==='Escape'){e.stopPropagation();done(false)}};
 ov.addEventListener('click',e=>{if(e.target===ov)return done(false);const b=e.target.closest('[data-tnb]');if(b)done(b.dataset.tnb==='1')});document.addEventListener('keydown',kd,true);
 document.documentElement.appendChild(ov);(ov.querySelector('.go')||ov.querySelector('button')).focus()})}
async function sameCrew(dt){const D=A();dt=dt||schDay();const L=crewPlan(dt);if(!L.length){D.toast('Nobody to copy from yesterday');return 0}
 const day=D.parse(dt).toLocaleDateString('en-US',{weekday:'long',month:'short',day:'numeric'});
 if(!await sheet(`<h3>Same crew as the day before?</h3><p>Marks these ${L.length} drivers as <b>Working</b> on ${esc(day)}, same as tapping Yes for each. Only do this if they've told you they're working.</p><div class="tn-names">${L.map(d=>esc(d.name)).join(', ')}</div>`,`Yes, mark ${L.length} working`))return 0;
 const S=D.S,olds=[];let n=0;
 for(const d of L){const k=dt+'_'+d.id,old=(S.schedule||[]).find(x=>x.id===k)||null;olds.push({k,old});
  if(await D.save('schedule/'+k,{asked:null,reply:'',...(old||{}),id:k,date:dt,driverId:d.id,name:d.name,reply:'yes',repliedAt:Date.now(),via:'team',...(old&&old.asked?{}:{asked:Date.now()})}))n++}
 D.toast(`Marked ${n} working for ${day.split(',')[0]}`,async()=>{for(const o of olds){if(o.old)await D.save('schedule/'+o.k,o.old);else await D.del('schedule/'+o.k)}D.toast('Undone')});return n}
// ---------- settings sheet (My account → Shortcuts) ----------
function meRow(){const box=$('#meBox');if(!box||box.querySelector('#tnMe'))return;const card=box.querySelector('.mecard');if(!card)return;
 const b=document.createElement('button');b.type='button';b.className='merow';b.id='tnMe';b.innerHTML='<b>Shortcuts</b><span class="note">Needs action now, remembered choices, weekly review</span><i>›</i>';b.addEventListener('click',openSettings);card.appendChild(b)}
async function openSettings(){css();const c=cfg();const ov=document.createElement('div');ov.className='tn-ov';ov.id='tnSet';ov.setAttribute('role','dialog');ov.setAttribute('aria-modal','true');ov.setAttribute('aria-label','Shortcuts');
 ov.innerHTML=`<div class="tn-box"><h3>Shortcuts</h3><p>Turn any of these off. Saved on this phone for you.</p>${FEAT.map(([k,l,s])=>`<label class="tn-row"><span><b>${esc(l)}</b><small>${esc(s)}</small></span><input type="checkbox" class="tn-sw" data-tnset="${k}" ${c[k]===false?'':'checked'}></label>`).join('')}
 <div class="tn-btns"><button type="button" data-tnclr>Forget remembered choices</button><button type="button" class="go" data-tndone>Done</button></div></div>`;
 ov.addEventListener('change',e=>{const s=e.target.closest('[data-tnset]');if(s)set(s.dataset.tnset,s.checked)});
 ov.addEventListener('click',e=>{if(e.target===ov||e.target.closest('[data-tndone]')){ov.remove();return}if(e.target.closest('[data-tnclr]')){try{localStorage.removeItem(memKey())}catch(x){}A().toast('Forgot remembered choices')}});
 ov.addEventListener('keydown',e=>{if(e.key==='Escape')ov.remove()});document.documentElement.appendChild(ov);ov.querySelector('[data-tndone]').focus()}
function apply(){if(!ready())return;const v=A().view;strip();if(v==='hub'&&window.DAWEEKLY&&DAWEEKLY.home)DAWEEKLY.home();if(v==='log')repeatBtn()}
(window.DA_RENDER=window.DA_RENDER||[]).push(v=>{if(!ready())return;if(v==='hub')strip();if(v==='log')repeatBtn();if(v==='me')meRow();prefill(v)});
let tries=0;(function boot(){if(ready()){const v=A().view;if(v==='hub')strip();if(v==='log')repeatBtn();if(v==='me')meRow();prefill(v);return}if(++tries<240)setTimeout(boot,250)})();
window.DATAPS={off,set,get,put,items,strip,sameCrew,openSettings,crewPlan};
})();

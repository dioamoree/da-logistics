// Client portals: a private, read-only link per delivery account (client.html?c=<token>).
// Each link is one record clients/<token> {account, name, on, json, updatedAt}. The team app
// keeps json up to date: packages, failures, not-delivered packages and on-time days for the
// last 90 days. No driver names, phones, pay or profit ever go in it.
(function(){
'use strict';
const D=()=>window.DA;
const FB='https://www.gstatic.com/firebasejs/10.12.2/';
let F=null,fs=null,CL={},ready=false,syncT=null,busy=new Set(),msg='';
async function fb(){if(F)return F;const A=await import(FB+'firebase-app.js'),M=await import(FB+'firebase-firestore.js');
 let app=null;try{app=A.getApp?A.getApp():null}catch(e){}fs=app?M.getFirestore(app):M.getFirestore();F=M;return M}
async function listen(){try{const M=await fb();M.onSnapshot(M.collection(fs,'clients'),q=>{CL={};q.docs.forEach(d=>{CL[d.id]={id:d.id,...d.data()}});ready=true;paint();queueSync()},()=>{ready=true;paint()})}catch(e){console.error('clients',e)}}
const tok=()=>{const a='ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789',r=new Uint32Array(24);crypto.getRandomValues(r);return[...r].map(x=>a[x%a.length]).join('')};
const linkOf=t=>new URL('client.html?c='+t,location.href).href;
function accounts(){const c={};(D().S.deliveries||[]).forEach(x=>{const a=String(x.account||'').trim();if(a)c[a]=(c[a]||0)+(+x.packages||0)});return Object.keys(c).sort((a,b)=>c[b]-c[a])}
// Which account a not-delivered package belongs to: the account that driver delivered for that day, when there's only one.
function undAccount(u){const S=D().S;let name='';if(String(u.driverId||'').startsWith('own:'))name=D().OWNERS;else{const d=S.drivers.find(x=>x.id===u.driverId);name=d?d.name:''}
 if(!name)return '';const acc=[...new Set(S.deliveries.filter(x=>x.driver===name&&x.date===u.date).map(x=>String(x.account||'').trim()).filter(Boolean))];return acc.length===1?acc[0]:''}
function summary(account){const S=D().S,t=D().today(),from=D().addDays(t,-89),m=t.slice(0,7),pm=D().addDays(m+'-01',-1).slice(0,7);
 const rows=S.deliveries.filter(x=>String(x.account||'').trim()===account&&x.date>=from&&x.date<=t);
 const days={};rows.forEach(x=>{const o=days[x.date]=days[x.date]||{pk:0,f:0,on:0,n:0};o.pk+=+x.packages||0;o.f+=+x.failed||0;o.n++;if(x.onTime)o.on++});
 const sum=(k,f)=>Object.entries(days).filter(([d])=>f(d)).reduce((a,[,o])=>a+o[k],0);
 const mo={pk:sum('pk',d=>d.slice(0,7)===m),f:sum('f',d=>d.slice(0,7)===m)},pmo={pk:sum('pk',d=>d.slice(0,7)===pm),f:sum('f',d=>d.slice(0,7)===pm)};
 const dayList=Object.keys(days).sort(),onDays=dayList.filter(d=>days[d].n&&days[d].on===days[d].n).length;
 const nd=(S.undeliv||[]).filter(u=>u.date>=from&&u.date<=t&&undAccount(u)===account).map(u=>({t:String(u.tracking||''),d:u.date,r:u.reason||'other',s:u.status||'open'})).sort((a,b)=>b.d.localeCompare(a.d)).slice(0,200);
 const tot={pk:sum('pk',()=>true),f:sum('f',()=>true)};
 return{account,asOf:t,month:m,days:dayList.map(d=>[d,days[d].pk,days[d].f,days[d].n&&days[d].on===days[d].n?1:0]),tot,mo,pmo,onDays,workDays:dayList.length,nd}}
function queueSync(){clearTimeout(syncT);syncT=setTimeout(sync,1500)}
async function sync(){try{const S=D()&&D().S;if(!S||!S.loaded||!ready)return;const M=await fb();
 for(const c of Object.values(CL)){if(!c.on||busy.has(c.id))continue;const json=JSON.stringify(summary(c.account));if(json===c.json)continue;busy.add(c.id);
  try{await M.setDoc(M.doc(fs,'clients/'+c.id),{account:c.account,name:c.name||c.account,on:true,json,updatedAt:Date.now()})}catch(e){console.error('clients sync',e)}busy.delete(c.id)}}catch(e){console.error('clients',e)}}
function ensure(){if(document.getElementById('cliCard'))return true;const inv=document.querySelector('.mtab[data-tab="invCard"]'),bar=document.getElementById('mJump');if(!inv)return false;
 const t=document.createElement('div');t.className='mtab';t.dataset.tab='cliCard';t.innerHTML='<h2 style="margin-top:28px">Client portals</h2><div class="card" id="cliCard"></div>';inv.after(t);
 if(bar&&!bar.querySelector('[data-jump="cliCard"]')){const a=document.createElement('a');a.href='#money';a.dataset.jump='cliCard';a.textContent='Clients';const iv=bar.querySelector('[data-jump="invCard"]');iv?iv.after(a):bar.appendChild(a)}
 if(!document.getElementById('cliCss')){const s=document.createElement('style');s.id='cliCss';s.textContent=`#cliCard .clrow{display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;padding:12px 0;border-top:1px solid var(--line)}#cliCard .clrow:first-of-type{border-top:0}
#cliCard .clacts{display:flex;gap:6px;flex-wrap:wrap}#cliCard .clon{color:var(--gold)}#cliCard .cllink{font-size:12px;color:var(--soft);word-break:break-all;margin-top:2px}`;document.head.appendChild(s)}return true}
function paint(){try{const d=D();if(!d||!d.S||!d.S.loaded||d.view!=='money')return;if(!ensure())return;const el=document.getElementById('cliCard'),E=d.esc;
 const byAcc={};Object.values(CL).forEach(c=>{if(!byAcc[c.account]||c.on)byAcc[c.account]=c});const acc=accounts();
 el.innerHTML=`<p class="note" style="margin:0 0 6px">Give each client a private page with their delivered packages, failures and not-delivered packages. It never shows driver pay, profit or phone numbers.</p>
 ${!ready?'<p class="muted">Loading…</p>':acc.map(a=>{const c=byAcc[a],pk=(d.S.deliveries||[]).filter(x=>String(x.account||'').trim()===a).reduce((s,x)=>s+(+x.packages||0),0);
  return`<div class="clrow"><div style="min-width:0"><strong>${E(a)}</strong><div class="note">${pk.toLocaleString()} packages all time${c&&c.on?' · <span class="clon">Link on</span>':c?' · link off':''}</div>${c&&c.on?`<div class="cllink">${E(linkOf(c.id))}</div>`:''}</div>
  <div class="clacts">${c&&c.on?`<button type="button" class="btn sm" data-clcopy="${E(c.id)}">Copy link</button><a class="btn ghost sm" href="${E(linkOf(c.id))}" target="_blank" rel="noopener">Open</a><button type="button" class="btn ghost sm" data-cloff="${E(c.id)}">Turn off</button>`:c?`<button type="button" class="btn sm" data-clon="${E(c.id)}">Turn back on</button><button type="button" class="btn ghost sm" data-clnew="${E(a)}">New link</button>`:`<button type="button" class="btn sm" data-clnew="${E(a)}">Create link</button>`}</div></div>`}).join('')||'<p class="muted">No accounts yet. They show up here after you log deliveries with an account.</p>'}
 ${msg?`<p class="note" role="status" style="margin:8px 0 0">${E(msg)}</p>`:''}`}catch(e){console.error('clients',e)}}
async function copy(t){try{await navigator.clipboard.writeText(t);return true}catch(e){try{const a=document.createElement('textarea');a.value=t;document.body.appendChild(a);a.select();const ok=document.execCommand('copy');a.remove();return ok}catch(x){return false}}}
document.addEventListener('click',async e=>{const b=e.target.closest('[data-clnew],[data-clcopy],[data-cloff],[data-clon]');if(!b||!b.closest('#cliCard'))return;e.preventDefault();
 try{const M=await fb(),d=D();
  if(b.dataset.clnew){const a=b.dataset.clnew;const id=tok();b.disabled=true;
   await M.setDoc(M.doc(fs,'clients/'+id),{account:a,name:a,on:true,json:JSON.stringify(summary(a)),createdAt:Date.now(),updatedAt:Date.now()});
   const ok=await copy(linkOf(id));d.toast(ok?'Link made and copied. Send it to '+a+'.':'Link made. Tap Copy link to share it.');return}
  if(b.dataset.clcopy){const ok=await copy(linkOf(b.dataset.clcopy));d.toast(ok?'Link copied':'Press and hold the link to copy it');return}
  if(b.dataset.cloff){if(b.dataset.sure!=='1'){b.dataset.sure='1';b.textContent='Tap again to turn off';return}const c=CL[b.dataset.cloff];
   await M.setDoc(M.doc(fs,'clients/'+c.id),{account:c.account,name:c.name||c.account,on:false,json:'',updatedAt:Date.now()});d.toast('Link turned off. The client can no longer open it.');return}
  if(b.dataset.clon){const c=CL[b.dataset.clon];await M.setDoc(M.doc(fs,'clients/'+c.id),{account:c.account,name:c.name||c.account,on:true,json:JSON.stringify(summary(c.account)),updatedAt:Date.now()});d.toast('Link is back on');return}
 }catch(err){console.error('clients',err);D().toast('That didn\'t save. Check your connection.')}});
(window.DA_RENDER=window.DA_RENDER||[]).push(v=>{paint();if(ready)queueSync()});
function boot(){if(window.DA&&D().S&&D().S.loaded){listen();paint()}else setTimeout(boot,400)}
if(document.readyState==='complete')boot();else addEventListener('load',boot);
window.DA_CLIENTS={summary,undAccount,sync};
})();

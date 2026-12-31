// Driver mood check (driver.html add-on): "How was your day today? 😀 😐 😞" + optional comment, once per day.
// Shows on the driver's Home after they tap Done on their route, or after 2 PM on a day they worked (scans saved today,
// a "yes" on today's schedule, or a delivery logged today). The HR dashboard reads these to spot unhappy drivers early.
// mountPulse(ctx) with ctx = {fs, P, key, fb:{doc,getDoc,setDoc,serverTimestamp}, today:()=>'YYYY-MM-DD', home (pane element), readOnly}
// Writes: drvpulse/{key}_{YYYY-MM-DD} {driverId, portal, date, score:1|2|3, text (<=300), at:serverTimestamp()}
const FACES=[[3,'😀','Good'],[2,'😐','Okay'],[1,'😞','Rough']];
const css=`
.dpl{margin:0 0 14px;padding:16px;border-radius:20px;border:1px solid rgba(212,175,55,.45);background:linear-gradient(160deg,rgba(212,175,55,.12),rgba(20,18,14,.92) 60%);box-shadow:0 14px 34px rgba(0,0,0,.4);animation:dplIn .35s cubic-bezier(.2,.8,.2,1) both}
.dpl h3{margin:0;font:700 18px/1.2 'Space Grotesk',Inter,sans-serif}.dpl p{margin:4px 0 0;color:var(--soft,#a8a29a);font-size:13.5px}
.dplf{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin:12px 0 0}
.dplf button{display:flex;flex-direction:column;align-items:center;gap:4px;min-height:74px;border-radius:16px;border:1px solid rgba(255,255,255,.14);background:rgba(255,255,255,.04);color:inherit;font:600 13px Inter,sans-serif;cursor:pointer;transition:transform .12s,background .2s,border-color .2s;-webkit-tap-highlight-color:transparent}
.dplf button span{font-size:30px;line-height:1}.dplf button:active{transform:scale(.95)}
.dplf button[aria-pressed="true"]{border-color:#d4af37;background:rgba(212,175,55,.18)}
.dplf button:disabled{opacity:.55;cursor:default}
.dpl textarea{width:100%;min-height:64px;margin:10px 0 0;padding:10px 12px;border-radius:12px;border:1px solid rgba(255,255,255,.14);background:rgba(0,0,0,.35);color:inherit;font:16px Inter,sans-serif;resize:vertical;box-sizing:border-box}
.dpl .go{display:flex;gap:8px;margin-top:8px;flex-wrap:wrap}
.dpl .go button{flex:1;min-height:44px;border:0;border-radius:13px;font:700 15px Inter,sans-serif;cursor:pointer;background:linear-gradient(160deg,#f3d77a,#d4af37 55%,#b8901f);color:#0b0b0b}
.dpl .go button.gh{background:transparent;color:#f3d77a;border:1px solid rgba(212,175,55,.45)}
.dpl.done{padding:12px 14px;display:flex;align-items:center;gap:10px}.dpl.done span.f{font-size:26px}
@keyframes dplIn{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}
@media (prefers-reduced-motion:reduce){.dpl{animation:none}}`;
export function mountPulse(ctx){
 const {fs,key,fb}=ctx;let P=ctx.P,state={doc:null,loaded:false,worked:false,done:false,pick:0,text:'',busy:false,hide:false};
 if(!document.getElementById('dplCss')){const s=document.createElement('style');s.id='dplCss';s.textContent=css;document.head.appendChild(s)}
 const box=document.createElement('div');box.id='dpl';box.hidden=true;
 const home=ctx.home;if(home){const first=home.firstElementChild;home.insertBefore(box,first&&first.nextSibling||null)}
 const day=()=>ctx.today(),id=()=>key+'_'+day();
 const hourAZ=()=>+new Date().toLocaleString('en-US',{timeZone:'America/Phoenix',hour:'numeric',hourCycle:'h23'});
 const esc=v=>String(v==null?'':v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const workedFromP=p=>{const t=day();try{if(Array.isArray(p.sched)&&p.sched.some(x=>x.date===t&&x.reply==='yes'))return true;if(Array.isArray(p.days)&&p.days.some(x=>(x&&x.date||x)===t))return true}catch(e){}return false};
 async function load(){try{const r=await fb.getDoc(fb.doc(fs,'drvpulse/'+id()));state.doc=r.exists()?r.data():null}catch(e){state.doc=null}
  if(!state.worked){state.worked=workedFromP(P);if(!state.worked){try{const s=await fb.getDoc(fb.doc(fs,'scans/'+key+'_'+day()));state.worked=s.exists()&&(+(s.data().count)||0)>0}catch(e){}}}
  state.loaded=true;paint()}
 function due(){return state.done||(state.worked&&hourAZ()>=14)}
 function paint(){if(!state.loaded||state.hide){box.hidden=true;return}
  const d=state.doc;
  if(d&&d.date===day()){const f=FACES.find(x=>x[0]===+d.score)||FACES[1];box.hidden=false;box.className='dpl done';box.innerHTML=`<span class="f">${f[1]}</span><div><b>Thanks for telling us how today went.</b><p>${d.text?'“'+esc(d.text)+'”':'See you next shift!'}</p></div>`;return}
  if(!due()&&!ctx.readOnly){box.hidden=true;return}
  box.hidden=false;box.className='dpl';const ro=!!ctx.readOnly;
  box.innerHTML=`<h3>How was your day today?</h3><p>${ro?'Preview — drivers see this after their route.':'One tap. HR reads these to make the job better.'}</p>
   <div class="dplf" role="group" aria-label="How was your day">${FACES.map(([v,f,l])=>`<button type="button" data-dpl="${v}" aria-pressed="${state.pick===v}"${ro?' disabled':''}><span>${f}</span>${l}</button>`).join('')}</div>
   ${state.pick&&!ro?`<textarea id="dplText" maxlength="300" placeholder="${state.pick===1?'What made it rough? (optional)':'Anything to share? (optional)'}">${esc(state.text)}</textarea><div class="go"><button type="button" data-dplsend="1"${state.busy?' disabled':''}>${state.busy?'Sending…':'Send'}</button><button type="button" class="gh" data-dplskip="1">Not now</button></div>`:''}`}
 box.addEventListener('input',e=>{if(e.target.id==='dplText')state.text=e.target.value.slice(0,300)});
 box.addEventListener('click',async e=>{const b=e.target.closest('[data-dpl],[data-dplsend],[data-dplskip]');if(!b||ctx.readOnly)return;
  if(b.dataset.dpl){state.pick=+b.dataset.dpl;paint();const t=document.getElementById('dplText');if(t)t.focus({preventScroll:true});try{navigator.vibrate&&navigator.vibrate(8)}catch(x){}return}
  if(b.dataset.dplskip){state.hide=true;paint();return}
  if(b.dataset.dplsend&&state.pick&&!state.busy){state.busy=true;paint();const v={driverId:P.driverId,portal:key,date:day(),score:state.pick,text:String(state.text||'').trim().slice(0,300),at:fb.serverTimestamp()};
   try{await fb.setDoc(fb.doc(fs,'drvpulse/'+id()),v);state.doc={...v,at:Date.now()};state.busy=false;paint();ctx.onDone&&ctx.onDone();try{window.DX&&DX.toast&&DX.toast('Thanks! 🙏')}catch(x){}}
   catch(x){state.busy=false;paint();try{window.DX&&DX.toast&&DX.toast(navigator.onLine===false?"You're offline — try again soon":"Couldn't send. Try again.")}catch(y){}}}});
 // Tapping "Done" on the route status asks right away.
 document.addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('[data-dx="live"][data-v="done"],[data-eodsend]');if(b&&!ctx.readOnly){state.done=true;state.worked=true;setTimeout(paint,300)}},true);
 const tm=setInterval(()=>{if(box.isConnected)paint();else clearInterval(tm)},5*60*1000);
 load();
 return{ask(){state.done=state.worked=true;state.hide=false;paint()},get answered(){return!!(state.doc&&state.doc.date===day())},get due(){return state.loaded&&!state.hide&&!(state.doc&&state.doc.date===day())&&due()},refresh(p){if(p)P=p;if(workedFromP(P))state.worked=true;paint()},el:box}}

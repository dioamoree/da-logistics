// D.A. Logistics applicant page: the step-by-step sign-up a new applicant sees on driver.html?k=<key>
// while their portal says applicant:true (or hired:true, before they've opened the full driver page).
// mountApplicant(el,ctx) takes over `el`. ctx = {fs,key,P,INFO,doc,getDoc,setDoc,addDoc,collection,serverTimestamp}.
// Writes the same documents driver.html does: drvinfo/<key>, uploads, contracts, training/<key>, w9 + w9status/<key>, replies.
const E=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const PHONE='520-370-2162',SMS='5203702162';
const azDay=(add=0)=>new Date(Date.now()+add*864e5).toLocaleDateString('en-CA',{timeZone:'America/Phoenix'});
const niceD=s=>{if(!s)return'';const[y,m,d]=s.split('-').map(Number);return new Date(y,m-1,d).toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric'})};
const PK_TIMES=(()=>{const o=[];for(let m=10*60;m<=15*60;m+=30)o.push(String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0'));return o})();
const pkNice=t=>{const[h,m]=t.split(':').map(Number);return((h+11)%12+1)+':'+String(m).padStart(2,'0')+(h<12?' AM':' PM')};
const calm=()=>{try{return matchMedia('(prefers-reduced-motion: reduce)').matches}catch(x){return false}};
const loadJs=(src,test)=>test()?Promise.resolve():new Promise((ok,no)=>{const s=document.createElement('script');s.src=src;s.onload=()=>ok();s.onerror=()=>no(new Error('load'));document.head.append(s)});
async function shrink(file){const img=await new Promise((ok,no)=>{const u=URL.createObjectURL(file),i=new Image();i.onload=()=>ok(i);i.onerror=no;i.src=u});
 for(const [max,q] of [[1600,.72],[1400,.62],[1200,.55],[1000,.5],[800,.5]]){const k=Math.min(1,max/Math.max(img.naturalWidth,img.naturalHeight)),c=document.createElement('canvas');c.width=Math.round(img.naturalWidth*k);c.height=Math.round(img.naturalHeight*k);
  const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.drawImage(img,0,0,c.width,c.height);const u=c.toDataURL('image/jpeg',q);if(u.length<700000)return u}
 throw new Error('too big')}

const CSS=`
.apx{--g:var(--gold,#d4af37);--g2:#f3d77a;--ln:var(--line,#2b2b2b);--cd:var(--card,#151515);--sf:var(--soft,#a8a29a);--okc:var(--ok,#7fd99b);max-width:560px;margin:0 auto;padding:0 0 40px}
.apx *{box-sizing:border-box}
.apx-hero{position:relative;display:flex;align-items:center;gap:16px;padding:18px;border-radius:22px;border:1px solid rgba(212,175,55,.35);background:radial-gradient(120% 140% at 0% 0%,rgba(212,175,55,.18),rgba(212,175,55,0) 60%),linear-gradient(160deg,#17140d,#0e0d0b);overflow:hidden;margin:0 0 12px}
.apx-hero:after{content:"";position:absolute;inset:-40% -10% auto auto;width:220px;height:220px;border-radius:50%;background:radial-gradient(circle,rgba(243,215,122,.16),transparent 65%);pointer-events:none}
.apx-ring{flex:0 0 auto;width:96px;height:96px;position:relative}
.apx-ring svg{width:96px;height:96px;transform:rotate(-90deg)}
.apx-ring circle{fill:none;stroke-width:9}
.apx-ring .bg{stroke:#2a261c}
.apx-ring .fg{stroke:url(#apxG);stroke-linecap:round;transition:stroke-dashoffset .9s cubic-bezier(.2,.8,.2,1)}
.apx-ring b{position:absolute;inset:0;display:grid;place-items:center;font:800 24px/1 'Space Grotesk',Inter,sans-serif;color:#fff}
.apx-ring b small{display:block;font:600 11px/1 Inter,sans-serif;color:var(--sf);margin-top:3px;text-align:center}
.apx-hero h2{font:800 22px/1.15 'Space Grotesk',Inter,sans-serif;margin:0 0 4px}
.apx-hero p{margin:0;color:var(--sf);font-size:14px;line-height:1.4}
.apx-stat{border-radius:18px;border:1px solid var(--ln);background:var(--cd);padding:14px 16px;margin:0 0 12px;display:flex;gap:12px;align-items:flex-start}
.apx-stat .dot{flex:0 0 auto;width:12px;height:12px;border-radius:50%;background:var(--g);margin-top:5px;box-shadow:0 0 0 0 rgba(212,175,55,.6);animation:apxPulse 2s infinite}
.apx-stat b{display:block;font-size:15px}.apx-stat span{display:block;color:var(--sf);font-size:13.5px;margin-top:2px}
.apx-hired{border-color:var(--g);background:linear-gradient(160deg,rgba(212,175,55,.16),rgba(212,175,55,.03));display:block}
.apx-hired h3{font:800 22px/1.15 'Space Grotesk',Inter,sans-serif;margin:0 0 4px}
.apx-steps{list-style:none;margin:0;padding:0;display:grid;gap:10px}
.apx-step{border-radius:18px;border:1px solid var(--ln);background:var(--cd);overflow:hidden;transition:border-color .25s,transform .25s}
.apx-step.on{border-color:rgba(212,175,55,.6);box-shadow:0 10px 30px -18px rgba(212,175,55,.5)}
.apx-step.done{border-color:#2e5b3d}
.apx-sh{width:100%;display:flex;align-items:center;gap:12px;padding:14px 16px;background:transparent;border:0;color:inherit;font:inherit;text-align:left;cursor:pointer;min-height:64px}
.apx-sh:active{transform:scale(.985)}
.apx-n{flex:0 0 auto;width:34px;height:34px;border-radius:50%;display:grid;place-items:center;font:800 15px/1 'Space Grotesk',sans-serif;border:2px solid #3a3324;color:var(--g)}
.apx-step.on .apx-n{background:linear-gradient(160deg,var(--g2),var(--g));color:#0b0b0b;border-color:transparent}
.apx-step.done .apx-n{background:#1d3a27;border-color:#2e5b3d;color:var(--okc)}
.apx-sh b{display:block;font-size:16px}.apx-sh small{display:block;color:var(--sf);font-size:13px;margin-top:2px}
.apx-sh .chev{margin-left:auto;color:var(--sf);transition:transform .25s}.apx-step.on .chev{transform:rotate(90deg)}
.apx-bd{padding:0 16px 16px;animation:apxIn .35s ease both}
.apx-bd p{margin:0 0 10px;color:var(--sf);font-size:14px;line-height:1.45}
.apx label.f{display:block;margin:10px 0 0;font-weight:600;font-size:14px}
.apx label.f input{width:100%;margin-top:6px;min-height:46px;border-radius:12px;border:1px solid #3a3a3a;background:#111;color:#f5f1e6;padding:0 12px;font-size:16px}
.apx .b{display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:48px;padding:0 18px;border-radius:14px;border:0;background:linear-gradient(160deg,var(--g2),var(--g));color:#0b0b0b;font:700 15px/1 Inter,sans-serif;cursor:pointer;text-decoration:none;transition:transform .12s,filter .2s;margin:10px 8px 0 0}
.apx .b:active{transform:scale(.96)}.apx .b[disabled]{opacity:.45;cursor:default}
.apx .b.gh{background:transparent;color:var(--g);border:1px solid rgba(212,175,55,.5)}
.apx .b.full{width:100%;margin-right:0}
.apx .m{font-size:13.5px;margin:8px 0 0;color:var(--sf)}.apx .m.bad{color:var(--bad,#ff8a80)}.apx .m.ok{color:var(--okc)}
.apx .lk{color:var(--g);font-weight:600}
.apx-sum{display:flex;align-items:center;gap:8px;padding:10px 12px;border-radius:12px;background:#101a13;border:1px solid #2e5b3d;color:#cfe9d7;font-size:14px;margin:0 0 6px}
.apx-ls{display:grid;gap:8px}
.apx-l{border:1px solid var(--ln);border-radius:14px;background:#111}
.apx-l>button{width:100%;display:flex;gap:10px;align-items:center;padding:12px;border:0;background:transparent;color:inherit;font:inherit;text-align:left;cursor:pointer;min-height:52px}
.apx-l>button span{margin-left:auto;font-size:13px;color:var(--sf)}.apx-l>button span.ok{color:var(--okc)}.apx-l>button span.no{color:var(--bad,#ff8a80)}
.apx-lb{padding:0 12px 12px;font-size:14.5px;line-height:1.55}.apx-lb img,.apx-lb svg{max-width:100%;height:auto}
.apx-q{margin:14px 0 0;padding:12px;border-radius:12px;background:#0d0c0a;border:1px solid #2a261c}
.apx-q b{display:block;margin:0 0 8px;font-size:14.5px}
.apx-q label{display:flex;gap:10px;align-items:flex-start;padding:9px 6px;border-radius:10px;font-size:14px;cursor:pointer}
.apx-q label input{margin-top:3px;accent-color:#d4af37;width:18px;height:18px;flex:0 0 auto}
.apx-q .why{font-size:13px;color:var(--sf);margin:6px 0 0}
.apx-hb{max-height:46vh;overflow:auto;padding:12px;border-radius:12px;background:#0d0c0a;border:1px solid #2a261c;font-size:14px;line-height:1.55}
.apx-chips{display:flex;gap:6px;overflow-x:auto;padding:4px 0 6px;margin:6px 0 0;-webkit-overflow-scrolling:touch;scrollbar-width:none}
.apx-chips::-webkit-scrollbar{display:none}
.apx-chips button{flex:0 0 auto;min-height:44px;padding:0 14px;border-radius:12px;border:1px solid #3a3324;background:#12100c;color:#f5f1e6;font:600 14px/1.1 Inter,sans-serif;cursor:pointer;transition:transform .12s,background .2s}
.apx-chips button:active{transform:scale(.95)}
.apx-chips button[aria-pressed="true"]{background:linear-gradient(160deg,var(--g2),var(--g));color:#0b0b0b;border-color:transparent}
.apx-help{text-align:center;color:var(--sf);font-size:13.5px;margin:18px 0 0}
.apx-toast{position:fixed;left:50%;bottom:calc(22px + env(safe-area-inset-bottom));transform:translate(-50%,20px);opacity:0;z-index:60;padding:12px 18px;border-radius:14px;background:#1b1810;border:1px solid var(--g);color:#fff;font:600 14.5px/1.2 Inter,sans-serif;box-shadow:0 14px 40px -12px rgba(0,0,0,.8);transition:opacity .25s,transform .3s;pointer-events:none;max-width:calc(100vw - 32px);text-align:center}
.apx-toast.show{opacity:1;transform:translate(-50%,0)}
.apx-spark{position:fixed;width:8px;height:8px;border-radius:2px;pointer-events:none;z-index:59;animation:apxSpark .9s cubic-bezier(.15,.7,.3,1) forwards}
@keyframes apxSpark{from{transform:translate(0,0) rotate(0);opacity:1}to{transform:translate(var(--x),var(--y)) rotate(var(--r));opacity:0}}
@keyframes apxIn{from{opacity:0;transform:translateY(-6px)}to{opacity:1;transform:none}}
@keyframes apxPulse{0%{box-shadow:0 0 0 0 rgba(212,175,55,.55)}70%{box-shadow:0 0 0 10px rgba(212,175,55,0)}100%{box-shadow:0 0 0 0 rgba(212,175,55,0)}}
@keyframes apxPop{0%{transform:scale(1)}40%{transform:scale(1.08)}100%{transform:scale(1)}}
.apx-ring.pop{animation:apxPop .6s ease}
@media (prefers-reduced-motion: reduce){.apx *,.apx-toast{animation:none!important;transition:none!important}.apx-spark{display:none}}
`;
const IC={license:'🪪',plate:'🚗',insurance:'🛡️',contract:'✍️',training:'🎓',w9:'🧾'};

export function mountApplicant(el,ctx){
 const {fs,key,doc,getDoc,setDoc,addDoc,collection,serverTimestamp}=ctx;const P=ctx.P||{};
 if(!document.getElementById('apxCss')){const s=document.createElement('style');s.id='apxCss';s.textContent=CSS;document.head.append(s)}
 const first=(P.first||String(P.name||'').split(' ')[0]||'there');
 const hi=document.getElementById('hi'),sub=document.getElementById('sub');if(hi)hi.textContent=P.hired?'Welcome to the team, '+first+'!':'Welcome, '+first+'!';if(sub)sub.textContent=P.hired?'You\'re hired. Pick your first day below.':'Your applicant page · private to you';
 const LS='apl:'+key;let mem={};try{mem=JSON.parse(localStorage.getItem(LS)||'{}')}catch(x){}
 const remember=()=>{try{localStorage.setItem(LS,JSON.stringify(mem))}catch(x){}};
 const st={info:ctx.INFO||null,scan:null,edit:false,cst:'',cid:'',tr:{attempts:{},hbName:'',hbVer:'',hbDate:''},w9:null,open:'',busy:'',lesson:'',hbOpen:false,loaded:false,picks:{},pd:{},firstDay:mem.firstDay||'',firstPk:mem.firstPk||'',w9shown:false};
 const OB=window.DA_ONBOARD||{lessons:[],handbook:null};
 const docs=P.docs||{},sent=k=>!!(mem.sent&&mem.sent[k]);
 const trScore=(l,p)=>l.quiz.filter((q,i)=>Array.isArray(p)&&p[i]===q.a).length;
 const trDone=l=>{const a=st.tr.attempts[l.id];return!!(a&&trScore(l,a.picks)===l.quiz.length)};
 const hbOk=()=>!OB.handbook||(st.tr.hbVer===OB.handbook.version&&!!st.tr.hbName);
 const S={
  license:()=>!!(st.info&&st.info.legalName&&st.info.address)&&!!((docs.license||{}).onFile||(docs.license||{}).pending||sent('license')||(st.info&&st.info.licPhoto)),
  plate:()=>!!(st.info&&st.info.plateNo)&&!!((docs.plate||{}).onFile||(docs.plate||{}).pending||sent('plate')||(st.info&&st.info.platePhoto)),
  insurance:()=>!!((docs.insurance||{}).onFile||(docs.insurance||{}).pending||sent('insurance')),
  contract:()=>st.cst==='signed'||!!(P.onFile&&P.onFile.contract),
  training:()=>OB.lessons.every(trDone)&&hbOk(),
  w9:()=>!!(st.w9&&st.w9.submitted)};
 const STEPS=[['license','Scan your driver\'s license','Barcode on the back, then a photo of the front'],['plate','Your car and plate','Plate number and car now, photo when you\'re near it'],['insurance','Proof of insurance','A photo or a screenshot from your insurance app'],['contract','Sign your agreement','Filled in from your license · about 5 min'],['training','Training and handbook',(OB.lessons.length||0)+' short lessons with quick quizzes'],['w9','Tax form (W-9)','So we can pay you · about 2 min']];
 const nDone=()=>STEPS.filter(s=>S[s[0]]()).length;
 let prevDone=null;
 function toast(t){let x=document.querySelector('.apx-toast');if(!x){x=document.createElement('div');x.className='apx-toast';x.setAttribute('role','status');document.body.append(x)}x.textContent=t;x.classList.add('show');clearTimeout(x._t);x._t=setTimeout(()=>x.classList.remove('show'),2600)}
 function celebrate(){const r=el.querySelector('.apx-ring');if(r){r.classList.remove('pop');void r.offsetWidth;r.classList.add('pop')}if(calm())return;
  const b=(r||el).getBoundingClientRect(),cx=b.left+b.width/2,cy=b.top+b.height/2,C=['#f3d77a','#d4af37','#7fd99b','#fff'];
  for(let i=0;i<22;i++){const s=document.createElement('i');s.className='apx-spark';const a=Math.random()*Math.PI*2,d=60+Math.random()*90;s.style.cssText=`left:${cx}px;top:${cy}px;background:${C[i%4]};--x:${Math.cos(a)*d}px;--y:${Math.sin(a)*d}px;--r:${Math.random()*540}deg`;document.body.append(s);setTimeout(()=>s.remove(),1000)}}
 function after(){const n=nDone();if(prevDone!=null&&n>prevDone){celebrate();toast(n===6?'All done! Konnor will review your file 🎉':'Step done! '+n+' of 6 ✓');const nx=STEPS.find(s=>!S[s[0]]());st.open=nx?nx[0]:''}prevDone=n;render()}
 const ring=n=>{const R=40,C=2*Math.PI*R;return`<div class="apx-ring" aria-label="${n} of 6 steps done"><svg viewBox="0 0 96 96"><defs><linearGradient id="apxG" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f3d77a"/><stop offset="1" stop-color="#c9a227"/></linearGradient></defs><circle class="bg" cx="48" cy="48" r="${R}"/><circle class="fg" cx="48" cy="48" r="${R}" stroke-dasharray="${C.toFixed(1)}" stroke-dashoffset="${(C*(1-n/6)).toFixed(1)}"/></svg><b><span>${n}/6<small>done</small></span></b></div>`};

 function statusCard(n){
  if(P.hired){const days=[1,2,3,4,5,6,7].map(i=>azDay(i));const team=(P.sched||[]).filter(x=>x.reply==='yes'&&x.date>=azDay()).sort((a,b)=>a.date.localeCompare(b.date))[0]||null,saved=!!(mem.firstSaved&&mem.firstDay>=azDay())||!!team,fd=mem.firstSaved&&mem.firstDay>=azDay()?mem.firstDay:team&&team.date,fp=fd===mem.firstDay&&mem.firstPk||team&&team.pickup||'';
   return`<section class="apx-stat apx-hired" id="apxHired"><h3>You're hired, ${E(first)}! 🎉</h3><p style="margin:0 0 4px;color:#e8e1cf">Pick your first day and what time you'll pick up your packages.</p>
   ${saved?`<div class="apx-sum">✓ Your first day is ${E(niceD(fd))}${fp?', pickup at '+E(pkNice(fp)):''}. Open this page that day to get your packages. You can change the day below.</div>`:''}
   <b style="display:block;margin:10px 0 0;font-size:14px">First day</b><div class="apx-chips" role="group" aria-label="First day">${days.map(d=>`<button type="button" data-apday="${d}" aria-pressed="${d===st.firstDay}">${E(niceD(d))}</button>`).join('')}</div>
   <b style="display:block;margin:8px 0 0;font-size:14px">Pickup time <small style="color:var(--sf);font-weight:500">10:00 AM – 3:00 PM</small></b><div class="apx-chips" role="group" aria-label="Pickup time">${PK_TIMES.map(t=>`<button type="button" data-appk="${t}" aria-pressed="${t===st.firstPk}">${pkNice(t)}</button>`).join('')}</div>
   <button type="button" class="b full" data-apx="first" ${st.firstDay&&st.firstPk&&st.busy!=='first'?'':'disabled'}>${st.busy==='first'?'Saving…':saved?'Update my first day':'Lock in my first day'}</button><p class="m" id="apxFirstM"></p>
   <a class="b gh full" href="driver.html?k=${encodeURIComponent(key)}&full=1">Open my full driver page →</a></section>`}
  if(n===6)return`<section class="apx-stat"><i class="dot"></i><div><b>You're all set. Konnor is reviewing your file.</b><span>Konnor reviews within 24 hours. You'll get a text, and this page will change to "You're hired!" with your first day.</span></div></section>`;
  return`<section class="apx-stat"><i class="dot"></i><div><b>Konnor reviews within 24 hours</b><span>Finish the steps below so we can hire you faster. Everything saves as you go. Questions? <a class="lk" href="sms:${SMS}">Text ${PHONE}</a></span></div></section>`}

 function body(k){const busy=st.busy;
  if(k==='license'){const inf=st.info||{},has=!!(inf.legalName&&inf.address)&&!st.edit,f=st.scan||inf;
   const ph=(docs.license||{}).onFile||(docs.license||{}).pending||sent('license')||inf.licPhoto;
   const top=has?`<div class="apx-sum">✓ ${E(inf.legalName)} · ${E(inf.address)}${inf.licExp?' · exp '+E(niceD(inf.licExp)):''}</div><a href="#" class="lk" data-apx="edit1" style="font-size:13px">Change</a>`
    :`<p>Take a photo of the barcode on the back. We fill in your name and address from it.</p>
     <label class="b">${busy==='scan'?'Reading…':st.scan?'Scan again':'Scan the back of my license'}<input type="file" accept="image/*" capture="environment" data-apf="scan" hidden></label>
     ${st.scan||st.edit?`<label class="f">Legal name (as on your ID)<input id="apxName" maxlength="80" value="${E(f.legalName||'')}" autocomplete="name"></label>
     <label class="f">Home address<input id="apxAddr" maxlength="200" value="${E(f.address||'')}" autocomplete="street-address" placeholder="Street, city, state, ZIP"></label>
     <label class="f">License expires<input type="date" id="apxExp" value="${E(f.licExp||'')}"></label>
     <button type="button" class="b" data-apx="save1">Save</button>`:`<p class="m"><a href="#" class="lk" data-apx="type1">Type it in instead</a></p>`}<p class="m" id="apxM1"></p>`;
   return top+(has?`<div style="margin-top:12px">${ph?`<div class="apx-sum">✓ Photo of the front sent</div>`:`<p>Now a clear photo of the front, every word readable.</p><label class="b">${busy==='license'?'Sending…':'Take a photo of the front'}<input type="file" accept="image/*" capture="environment" data-apf="license" hidden></label><p class="m" id="apxMl"></p>`}</div>`:'')}
  if(k==='plate'){const inf=st.info||{},ph=(docs.plate||{}).onFile||(docs.plate||{}).pending||sent('plate')||inf.platePhoto;
   if(S.plate()&&!st.edit3)return`<div class="apx-sum">✓ ${E(inf.plateNo)}${inf.car?' · '+E(inf.car):''}</div><a href="#" class="lk" data-apx="edit3" style="font-size:13px">Change</a>`;
   return`<label class="f">Plate number<input id="apxPlate" maxlength="12" value="${E(st.pd.p!=null?st.pd.p:inf.plateNo||'')}" style="text-transform:uppercase" autocomplete="off"></label>
   <label class="f">Car (year, make, model, color)<input id="apxCar" maxlength="80" value="${E(st.pd.c!=null?st.pd.c:inf.car||'')}" placeholder="2018 Toyota Camry, silver"></label>
   <label class="b gh">${busy==='plate'?'Sending…':ph?'Photo sent ✓ · Retake':'Add a photo of the plate'}<input type="file" accept="image/*" data-apf="plate" hidden></label><button type="button" class="b" data-apx="save3">Save</button><p class="m" id="apxM3"></p>`}
  if(k==='insurance'){if(S.insurance())return`<div class="apx-sum">✓ Insurance card sent. We'll check it soon.</div>`;
   return`<p>Your current insurance card, with your name and the dates showing. <b>A screenshot from your insurance app is fine.</b></p><label class="f">Policy ends (optional)<input type="date" id="apxInsExp" value="${E(st.pd.i||'')}"></label>
   <label class="b">${busy==='insurance'?'Sending…':'Add my insurance card'}<input type="file" accept="image/*" data-apf="insurance" hidden></label><p class="m" id="apxMi"></p>`}
  if(k==='contract'){if(S.contract())return`<div class="apx-sum">✓ Signed</div>`;const ready=!!(st.info&&st.info.legalName&&st.info.address);
   return`<p>${ready?'Your independent contractor agreement, filled in with your name and address.':'Do step 1 first, so the agreement has your name and address.'}</p><button type="button" class="b" data-apx="sign" ${ready&&busy!=='sign'?'':'disabled'}>${busy==='sign'?'Opening…':'Read and sign'}</button><p class="m bad" id="apxMs"></p>`}
  if(k==='training'){if(!OB.lessons.length)return`<p>Training isn't ready yet. We'll walk you through it on day one.</p>`;
   const rows=OB.lessons.map(l=>{const a=st.tr.attempts[l.id],dn=trDone(l),lk=!!a&&!dn,open=st.lesson===l.id;
    return`<div class="apx-l"><button type="button" data-aplesson="${E(l.id)}" aria-expanded="${open}"><b style="font-size:14.5px">${E(l.title)}</b><span class="${dn?'ok':lk?'no':''}">${dn?'Passed ✓':lk?'Ask to retry':(l.mins||2)+' min ›'}</span></button>${open?`<div class="apx-lb">${l.body||''}${quiz(l,a,dn,lk)}</div>`:''}</div>`}).join('');
   const hb=OB.handbook?`<div class="apx-l"><button type="button" data-aphb aria-expanded="${st.hbOpen}"><b style="font-size:14.5px">Sign the driver handbook</b><span class="${hbOk()?'ok':''}">${hbOk()?'Signed ✓':'3 min ›'}</span></button>${st.hbOpen?`<div class="apx-lb"><div class="apx-hb">${OB.handbook.html}</div>${hbOk()?`<p class="m ok">Signed by ${E(st.tr.hbName)} on ${E(niceD(st.tr.hbDate))}</p>`:`<label class="f">Type your full name to sign<input id="apxHbName" maxlength="80" autocomplete="name" value="${E((st.info&&st.info.legalName)||P.name||'')}"></label><button type="button" class="b" data-apx="hbsign" ${busy==='hb'?'disabled':''}>${busy==='hb'?'Saving…':'I read it · Sign'}</button><p class="m" id="apxMh"></p>`}</div>`:''}</div>`:'';
   return`<p>${OB.lessons.filter(trDone).length} of ${OB.lessons.length} lessons passed. Each quiz can be taken once, so read the lesson first.</p><div class="apx-ls">${rows}${hb}</div>`}
  if(k==='w9'){if(S.w9())return`<div class="apx-sum">✓ W-9 sent · tax ID ending ${E(String(st.w9.tinLast4||'').slice(-4))}</div><p class="m">Only Konnor can see your full form.</p>`;
   return`<p>Your tax info goes straight to Konnor. Nobody else can see the full number.</p><div id="apxW9"><p class="m">Loading the form…</p></div>`}
  return''}
 function quiz(l,a,dn,lk){if(dn||lk)return`<div class="apx-q">${l.quiz.map((q,i)=>{const p=a.picks[i];return`<b>${E(q.q)}</b><p class="m ${p===q.a?'ok':'bad'}">${p===q.a?'✓ ':'✗ Your answer: '+E(q.o[p]||'none')+' · Right answer: '}${E(q.o[q.a])}</p>${q.why?`<p class="why">${E(q.why)}</p>`:''}`}).join('')}${lk?`<p class="m bad">Not passed yet. <a class="lk" href="sms:${SMS}?&body=${encodeURIComponent('Hi Konnor, can I retry the "'+l.title+'" quiz?')}">Text Konnor to unlock a retry</a></p>`:''}</div>`;
  const pk=st.picks[l.id]||[];return`<div class="apx-q">${l.quiz.map((q,i)=>`<fieldset style="border:0;margin:0 0 10px;padding:0"><b>${i+1}. ${E(q.q)}</b>${q.o.map((o,j)=>`<label><input type="radio" name="apq_${E(l.id)}_${i}" data-apq="${E(l.id)}|${i}|${j}" ${pk[i]===j?'checked':''}> ${E(o)}</label>`).join('')}</fieldset>`).join('')}
  <button type="button" class="b" data-apquiz="${E(l.id)}" ${pk.filter(x=>x!=null).length===l.quiz.length&&st.busy!=='quiz'?'':'disabled'}>${st.busy==='quiz'?'Checking…':'Check my answers'}</button><p class="m bad" id="apxMq"></p></div>`}

 function render(){const n=nDone(),y=scrollY;
  if(!st.open&&!P.hired){const nx=STEPS.find(s=>!S[s[0]]());st.open=nx?nx[0]:''}
  el.innerHTML=`<div class="apx">
  <section class="apx-hero">${ring(n)}<div><h2>${P.hired?'You made it, '+E(first)+'!':n===6?'All done, '+E(first)+'!':'Hi '+E(first)+', let\'s get you on the road'}</h2><p>${P.hired?'Your steps are done. Pick your first day below.':n===6?'Every step is finished.':(6-n)+' step'+(6-n===1?'':'s')+' left · about '+Math.max(5,(6-n)*4)+' minutes'}</p></div></section>
  ${statusCard(n)}
  ${st.loaded?`<ol class="apx-steps">${STEPS.map(([k,t,s],i)=>{const d=S[k](),on=st.open===k;return`<li class="apx-step${d?' done':''}${on?' on':''}" data-step="${k}"><button type="button" class="apx-sh" data-apopen="${k}" aria-expanded="${on}"><span class="apx-n">${d?'✓':i+1}</span><span><b>${IC[k]} ${E(t)}</b><small>${d?'Done':E(s)}</small></span><span class="chev" aria-hidden="true">›</span></button>${on?`<div class="apx-bd">${body(k)}</div>`:''}</li>`}).join('')}</ol>`:`<p class="m" style="text-align:center">Loading your steps…</p>`}
  <p class="apx-help">This page is private to you. Save it to your home screen to come back anytime.<br>Questions? <a class="lk" href="sms:${SMS}">Text ${PHONE}</a></p></div>`;
  if(Math.abs(scrollY-y)>2)scrollTo(0,y);
  if(st.open==='w9'&&!S.w9())mountW9()}

 async function mountW9(){const box=el.querySelector('#apxW9');if(!box)return;
  try{await loadJs('w9form.js?v=20261222a',()=>!!window.DAW9)}catch(x){box.innerHTML=`<p class="m bad">The form didn't load. Check your connection and reopen this step.</p>`;return}
  if(!box.isConnected)return;window.DAW9.render(box,{name:(st.info&&st.info.legalName)||P.name||'',kind:'driver',onSave:async d=>{try{
   await setDoc(doc(fs,'w9/'+key),{kind:'driver',who:P.driverId,...d,signedAt:serverTimestamp()});
   await setDoc(doc(fs,'w9status/'+key),{kind:'driver',who:P.driverId,submitted:true,tinLast4:d.tinLast4,at:serverTimestamp()});
   st.w9={submitted:true,tinLast4:d.tinLast4};setTimeout(after,0);return true}catch(x){return false}}})}

 const infoOut=x=>{const v={driverId:P.driverId,portal:key,legalName:'',address:'',licExp:'',plateNo:'',car:'',contractId:'',scanned:false,licPhoto:false,platePhoto:false,...(st.info||{}),...x,at:serverTimestamp()};delete v.updatedAt;['legalName','address','licExp','plateNo','car','contractId'].forEach(k=>v[k]=String(v[k]||''));return v};
 async function saveInfo(x){const v=infoOut(x);await setDoc(doc(fs,'drvinfo/'+key),v);st.info={...v,at:Date.now()}}
 const msg=(id,t,cls='bad')=>{const m=el.querySelector('#'+id);if(m){m.className='m '+cls;m.textContent=t}};

 async function onFile(kind,input){const f=input.files&&input.files[0];if(!f)return;
  if(kind==='scan'){st.busy='scan';render();let r=null,err='';
   try{await loadJs('idscan.js?v=20261222a',()=>!!window.IDScan);r=await window.IDScan.read(f)}catch(x){err=x.message==='notid'?'That barcode isn\'t from a driver\'s license. Scan the barcode on the back.':x.message==='load'?'The scanner didn\'t load. Check your connection, or type it in.':'We couldn\'t read the barcode. Try again in good light, holding the phone flat and close, or type it in.'}
   st.busy='';st.scan=r?{legalName:r.name,address:r.address,licExp:r.exp,scanned:true}:(st.scan||{legalName:'',address:'',licExp:''});if(!r)st.edit=true;render();msg('apxM1',r?'Got it. Check that everything is right, then tap Save.':err,r?'ok':'bad');return}
  const mid={license:'apxMl',plate:'apxM3',insurance:'apxMi'}[kind],exp=kind==='license'?((st.info&&st.info.licExp)||''):kind==='insurance'?((el.querySelector('#apxInsExp')||{}).value||''):'';
  // Adding the plate photo also saves the number and car they typed, so nothing is lost when the step closes
  const typed={};if(kind==='plate'){const pl=((el.querySelector('#apxPlate')||{}).value||'').trim().toUpperCase().replace(/[^A-Z0-9 -]/g,''),car=((el.querySelector('#apxCar')||{}).value||'').trim().slice(0,80);if(pl.length>1)typed.plateNo=pl;if(car)typed.car=car}
  st.busy=kind;render();let err='';
  try{const img=await shrink(f);await addDoc(collection(fs,'uploads'),{driverId:P.driverId,portal:key,kind,img,exp,at:serverTimestamp(),by:'driver'});mem.sent={...(mem.sent||{}),[kind]:1};remember();document.dispatchEvent(new CustomEvent('photo-sent',{detail:kind}));
   if(kind!=='insurance'){try{await saveInfo(kind==='license'?{licPhoto:true}:{platePhoto:true,...typed})}catch(x){}}}
  catch(x){err=x.message==='too big'?'That photo is too large. Try a closer, simpler photo.':'It didn\'t send. Check your connection and try again.'}
  st.busy='';render();
  if(err)msg(mid,err);else after()}

 el.addEventListener('input',ev=>{const t=ev.target,k={apxPlate:'p',apxCar:'c',apxInsExp:'i'}[t.id];if(k)st.pd[k]=t.value});
 el.addEventListener('change',ev=>{const k={apxInsExp:'i'}[ev.target.id];if(k)st.pd[k]=ev.target.value});
 el.addEventListener('change',ev=>{const t=ev.target;if(t.dataset.apf)onFile(t.dataset.apf,t);
  if(t.dataset.apq){const[l,i,j]=t.dataset.apq.split('|');const a=st.picks[l]=st.picks[l]||[];a[+i]=+j;const L=OB.lessons.find(x=>x.id===l),b=el.querySelector(`[data-apquiz="${CSS_ESC(l)}"]`);if(b&&L)b.disabled=a.filter(x=>x!=null).length!==L.quiz.length}});
 el.addEventListener('click',async ev=>{const t=ev.target.closest('[data-apopen],[data-apx],[data-aplesson],[data-aphb],[data-apquiz],[data-apday],[data-appk]');if(!t)return;
  if(t.dataset.apopen){const k=t.dataset.apopen;st.open=st.open===k?'-':k;render();const li=el.querySelector(`[data-step="${k}"]`);if(li&&st.open===k&&li.getBoundingClientRect().top<0)li.scrollIntoView({block:'start',behavior:calm()?'auto':'smooth'});return}
  if(t.dataset.aplesson!=null){st.lesson=st.lesson===t.dataset.aplesson?'':t.dataset.aplesson;st.hbOpen=false;render();return}
  if(t.hasAttribute('data-aphb')){st.hbOpen=!st.hbOpen;st.lesson='';render();return}
  if(t.dataset.apday){st.firstDay=t.dataset.apday;render();return}
  if(t.dataset.appk){st.firstPk=t.dataset.appk;render();return}
  if(t.dataset.apquiz){const id=t.dataset.apquiz,L=OB.lessons.find(x=>x.id===id),pk=st.picks[id]||[];if(!L||pk.filter(x=>x!=null).length!==L.quiz.length)return;st.busy='quiz';render();
   try{const r=await getDoc(doc(fs,'training/'+key)),v=r.exists()?r.data():{};const at=v.attempts&&typeof v.attempts==='object'?v.attempts:{};if(at[id]){st.tr={...st.tr,attempts:at};st.busy='';render();return}
    const att={...at,[id]:{picks:pk.slice(0,L.quiz.length),at:Date.now()}};st.tr={...st.tr,attempts:att,hbName:v.hbName||st.tr.hbName,hbVer:v.hbVer||st.tr.hbVer,hbDate:v.hbDate||st.tr.hbDate};
    const out={driverId:P.driverId,portal:key,lessons:OB.lessons.filter(trDone).map(l=>l.id),attempts:att,hbName:st.tr.hbName||'',hbVer:st.tr.hbVer||'',hbDate:st.tr.hbDate||'',at:serverTimestamp()};if(v.resets&&Object.keys(v.resets).length)out.resets=v.resets;
    await setDoc(doc(fs,'training/'+key),out);st.busy='';if(trDone(L))toast('Passed! ✓ '+L.title);after()}catch(x){st.busy='';render();msg('apxMq','It didn\'t save. Check your connection and try again.')}return}
  ev.preventDefault();const a=t.dataset.apx;
  if(a==='type1'||a==='edit1'){st.edit=true;st.scan=st.scan||{...(st.info||{})};render();return}
  if(a==='edit3'){st.edit3=true;render();return}
  if(a==='save1'){const nm=el.querySelector('#apxName').value.trim().replace(/\s+/g,' '),ad=el.querySelector('#apxAddr').value.trim().replace(/\s+/g,' '),ex=el.querySelector('#apxExp').value;
   if(nm.length<3||ad.length<8)return msg('apxM1','Enter your full legal name and home address.');
   t.disabled=true;try{await saveInfo({legalName:nm,address:ad,licExp:ex,scanned:!!(st.scan&&st.scan.scanned&&st.scan.legalName===nm)});st.edit=false;st.scan=null;after()}catch(x){t.disabled=false;msg('apxM1','It didn\'t save. Check your connection and try again.')}return}
  if(a==='save3'){const pl=el.querySelector('#apxPlate').value.trim().toUpperCase().replace(/[^A-Z0-9 -]/g,''),car=el.querySelector('#apxCar').value.trim().slice(0,80),d3=docs.plate||{};
   if(pl.length<2)return msg('apxM3','Enter your plate number.');
   // The number and car save on their own; the photo can come later
   const hasPh=!!(d3.onFile||d3.pending||sent('plate')||(st.info&&st.info.platePhoto));
   t.disabled=true;try{await saveInfo({plateNo:pl,car});st.edit3=false;st.pd={};after();if(!hasPh)msg('apxM3','Saved ✓ Now add a photo of the plate. You can come back and do it later.','ok')}catch(x){t.disabled=false;msg('apxM3','It didn\'t save. Check your connection and try again.')}return}
  if(a==='hbsign'){const nm=el.querySelector('#apxHbName').value.trim().replace(/\s+/g,' ');if(nm.length<3)return msg('apxMh','Type your full name to sign.');st.busy='hb';render();
   try{const r=await getDoc(doc(fs,'training/'+key)),v=r.exists()?r.data():{};const at=v.attempts&&typeof v.attempts==='object'?v.attempts:st.tr.attempts;
    st.tr={...st.tr,attempts:at,hbName:nm.slice(0,80),hbVer:OB.handbook.version,hbDate:azDay(0)};
    const out={driverId:P.driverId,portal:key,lessons:OB.lessons.filter(trDone).map(l=>l.id),attempts:at,hbName:st.tr.hbName,hbVer:st.tr.hbVer,hbDate:st.tr.hbDate,at:serverTimestamp()};if(v.resets&&Object.keys(v.resets).length)out.resets=v.resets;
    await setDoc(doc(fs,'training/'+key),out);st.busy='';st.hbOpen=false;toast('Handbook signed ✓');after()}catch(x){st.busy='';st.tr.hbName='';render();msg('apxMh','It didn\'t save. Check your connection and try again.')}return}
  if(a==='sign'){st.busy='sign';render();try{let id=st.cst==='sent'&&st.cid?st.cid:'';
    if(!id){await loadJs('contract.js?v=20261222a',()=>!!window.DA_CONTRACT);const C=window.DA_CONTRACT,A='ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789',r=crypto.getRandomValues(new Uint8Array(24));id=Array.from(r,x=>A[x%A.length]).join('');
     await setDoc(doc(fs,'contracts/'+id),{id,driverId:P.driverId,name:st.info.legalName,phone:String(P.phone||''),status:'sent',sentAt:serverTimestamp(),sentBy:'',companySigner:'Konnor Cleveland',version:C.version,title:C.title,body:C.html,portal:key,address:st.info.address,by:'driver'});
     await saveInfo({contractId:id});st.cid=id;st.cst='sent'}
    location.href='sign.html?c='+encodeURIComponent(id)+'#'+new URLSearchParams({n:st.info.legalName,a:st.info.address,k:key}).toString()}
   catch(x){st.busy='';render();msg('apxMs','It didn\'t open. Check your connection and try again.')}return}
  if(a==='first'){if(!st.firstDay||!st.firstPk)return;st.busy='first';render();
   try{await setDoc(doc(fs,'replies/'+st.firstDay+'_'+P.driverId),{date:st.firstDay,driverId:P.driverId,portal:key,reply:'yes',pickup:st.firstPk,at:serverTimestamp()});
    mem.firstDay=st.firstDay;mem.firstPk=st.firstPk;mem.firstSaved=1;remember();st.busy='';render();celebrate();toast('See you '+niceD(st.firstDay)+' at '+pkNice(st.firstPk)+'!')}
   catch(x){st.busy='';render();msg('apxFirstM','It didn\'t save. Check your connection and try again, or text '+PHONE+'.')}return}});
 const CSS_ESC=s=>(window.CSS&&window.CSS.escape)?window.CSS.escape(s):String(s).replace(/"/g,'\\"');

 render();
 (async()=>{const g=async p=>{try{const r=await getDoc(doc(fs,p));return r.exists()?r.data():null}catch(x){return null}};
  const [info,tr,w9]=await Promise.all([st.info?Promise.resolve(st.info):g('drvinfo/'+key),g('training/'+key),g('w9status/'+key)]);
  st.info=info;if(tr)st.tr={attempts:tr.attempts&&typeof tr.attempts==='object'?tr.attempts:{},hbName:tr.hbName||'',hbVer:tr.hbVer||'',hbDate:tr.hbDate||''};st.w9=w9;
  st.cid=(info&&info.contractId)||(P.contract&&P.contract.id)||'';st.cst=P.contract&&P.contract.id===st.cid?P.contract.status:'';
  if(st.cid){const c=await g('contracts/'+st.cid);if(c)st.cst=c.status;else{st.cid='';st.cst=''}}
  st.loaded=true;prevDone=nDone();render()})();
 return{render,state:st}}

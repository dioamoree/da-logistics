// Daily 30-second quiz. One file, two places:
//  - driver.html (import('./dailyq.js') then window.DA_DQ.mountDriver(ctx)): one short multiple-choice safety / procedure question
//    a day on Home (same question for everyone that day), instant feedback + why, and a day streak. One answer per day:
//    dailyq/{key}_{YYYY-MM-DD} = {driverId, portal, date, q, pick, at}. It can't be changed once sent.
//  - index.html (classic <script defer>): section #dailyq — the question bank (team-editable, saved to public/dailyq), today's
//    question, who answered (last 7 days) and the most-missed questions to coach on. Right/wrong is always worked out here from
//    the bank (the driver's answer doc only says which choice they tapped).
// ctx = {fs, P, key, fb:{doc,getDoc,setDoc,serverTimestamp}, home (Home pane), today:()=>'YYYY-MM-DD', readOnly}
// window.DA_DQ = {SEED, CATS, bankOf, qFor, streak, mountDriver}
(function(){'use strict';
const CATS={photos:'Photos & proof',notdel:'Not-delivered reasons',dogs:'Dogs & animals',heat:'Phoenix heat',scan:'Scanning',handle:'Package handling',customer:'Customer conduct',app:'Using the app',safety:'Driving safety'};
// k = index of the right answer. Keep questions short: this is a 30-second check, not a test.
const SEED=[
 {id:'q01',c:'photos',q:'What should a delivery photo show?',a:['Just the house number','The package and where it was left, like the door or mat','Your car parked out front'],k:1,why:'The photo is proof. It needs the package AND the spot it was left so the customer and the client can find it.'},
 {id:'q02',c:'photos',q:'The porch is dark at 7 PM. What do you do for the photo?',a:['Skip the photo','Turn on your phone flash so the package and door show clearly','Take it from the street'],k:1,why:'A dark photo proves nothing. Use the flash and make sure the package is visible.'},
 {id:'q03',c:'photos',q:'Is it OK to have the customer\'s face in the delivery photo?',a:['Yes, it proves they got it','No — photograph the package, not people','Only if they smile'],k:1,why:'Never photograph people. Show the package at the door; that protects the customer\'s privacy and you.'},
 {id:'q04',c:'photos',q:'You left a package with the leasing office. What does the photo show?',a:['The package at the office counter or locker area','The apartment door','Nothing, offices don\'t need photos'],k:0,why:'The photo should show where the package actually is. If it\'s at the office, show it there.'},
 {id:'q05',c:'notdel',q:'The address doesn\'t exist on the street. What do you mark?',a:['Delivered','Wrong address / can\'t find, with a photo of the area','Refused'],k:1,why:'Pick the real reason and add a photo. Never mark a package delivered that you still have.'},
 {id:'q06',c:'notdel',q:'A gated community has no code on the label. First step?',a:['Throw it over the gate','Try the call box or office, then mark gate / access if you can\'t get in','Leave it at the gate'],k:1,why:'Try to get in the right way first. If you can\'t, mark "gate / building access" so the team can get the code.'},
 {id:'q07',c:'notdel',q:'The package needs a signature and nobody is home. What do you do?',a:['Sign for them','Leave it at the door','Mark "needs a signature" and bring it back'],k:2,why:'Signature packages can\'t be left. Mark the reason and return it so it can be re-tried.'},
 {id:'q08',c:'notdel',q:'A customer refuses the package at the door. You should:',a:['Argue until they take it','Mark "refused" and bring it back','Leave it anyway'],k:1,why:'Customers can refuse. Stay polite, mark "refused" and return it with the others.'},
 {id:'q09',c:'notdel',q:'When do you report a not-delivered package?',a:['At the end of the week','The same day, in the app, with the reason','Only if someone asks'],k:1,why:'Same-day reports let the office fix it fast and keep the client happy.'},
 {id:'q10',c:'dogs',q:'A loose dog is in the yard. What\'s the right move?',a:['Walk in slowly','Stay in your car; mark "dog / unsafe" if you can\'t deliver safely','Run to the door fast'],k:1,why:'Your safety comes first. If it\'s not safe, don\'t go in — mark it "dog / unsafe".'},
 {id:'q11',c:'dogs',q:'A dog runs at you. Best thing to do?',a:['Run away','Stand still, stay calm, keep the package between you and the dog','Yell and wave your arms'],k:1,why:'Running can trigger a chase. Stay still and calm and use the package as a shield.'},
 {id:'q12',c:'dogs',q:'There\'s a "Beware of dog" sign but no dog in sight. You should:',a:['Ignore it','Look and listen first, and use a safe spot near the gate if the dog could be loose','Open the gate and call the dog'],k:1,why:'Signs are warnings. Check before you enter, and never open a gate a dog could get out of.'},
 {id:'q13',c:'dogs',q:'A dog bit or scratched you on route. When do you tell the office?',a:['Right away, and file an incident in the app','After the route','Only if it bleeds a lot'],k:0,why:'Report any bite or scratch right away so you get help and the incident is on record.'},
 {id:'q14',c:'heat',q:'It\'s 110°F in Phoenix. How much water should you bring?',a:['One small bottle','Plenty — a gallon or more, and sip all day','None, buy it later'],k:1,why:'Phoenix heat drains you fast. Bring lots of water and drink before you feel thirsty.'},
 {id:'q15',c:'heat',q:'Which is a warning sign of heat exhaustion?',a:['Dizziness, headache, heavy sweating or nausea','Feeling hungry','Wanting music'],k:0,why:'Dizziness, headache, heavy sweat or nausea mean stop, get cool, drink water and tell the office.'},
 {id:'q16',c:'heat',q:'You feel confused and stopped sweating in the heat. What do you do?',a:['Keep going, it\'ll pass','Call 911 — that can be heat stroke','Drink a soda and continue'],k:1,why:'Confusion and no sweat can mean heat stroke, a medical emergency. Call 911, then the office.'},
 {id:'q17',c:'heat',q:'Best way to protect your phone in summer heat?',a:['Leave it on the dashboard in the sun','Keep it out of direct sun, in a vent mount with AC','Put it in the trunk'],k:1,why:'Phones overheat and shut off on hot dashboards. Keep it in the AC airflow, out of the sun.'},
 {id:'q18',c:'heat',q:'Packages and the Phoenix sun: what\'s the best drop spot?',a:['The hottest sunny step','A shaded spot out of sight, like behind a planter or by the door','On top of the mailbox'],k:1,why:'Shade protects what\'s inside and out-of-sight helps prevent theft.'},
 {id:'q19',c:'scan',q:'How do you get your packages at pickup?',a:['Show your code so Konnor can scan it','Grab any pile that looks right','Wait for a text'],k:0,why:'Konnor scans your code, then your packages. They show up on your page, so you know exactly what you have.'},
 {id:'q20',c:'scan',q:'A barcode won\'t scan in the delivery app. What\'s your next step?',a:['Skip the package','Try the QR code or flashlight; if it still won\'t, type the tracking number','Peel off the label'],k:1,why:'Most labels have a barcode and a QR code. Try both, use the flashlight, and type it in as a last resort.'},
 {id:'q21',c:'scan',q:'You find a package that isn\'t on your list. What do you do?',a:['Keep it and deliver it later','Tell the office before you leave the warehouse','Throw it in the back'],k:1,why:'Fix it at the warehouse. Once you drive away it becomes a missing package for someone else.'},
 {id:'q22',c:'scan',q:'The delivery app says "scanned twice". What does that mean?',a:['You owe money','That package was already counted — no need to scan it again','The package is broken'],k:1,why:'A double scan doesn\'t count twice. Move on to the next package.'},
 {id:'q23',c:'handle',q:'How should heavy packages go in your car?',a:['On top of the small ones','On the bottom, small and fragile ones on top','On the passenger seat only'],k:1,why:'Heavy on the bottom keeps fragile packages from getting crushed.'},
 {id:'q24',c:'handle',q:'Best way to lift a heavy box?',a:['Bend your back and pull fast','Bend your knees, keep it close and lift with your legs','Throw it up with one arm'],k:1,why:'Lift with your legs and keep the box close to protect your back.'},
 {id:'q25',c:'handle',q:'A package is ripped open before you deliver it. You should:',a:['Deliver it and say nothing','Take a photo and mark it damaged / tell the office','Tape it and hide the damage'],k:1,why:'Photograph damage before delivery and report it so you aren\'t blamed for it.'},
 {id:'q26',c:'handle',q:'How do you load your car to deliver faster?',a:['Random order','In stop order — first stops easiest to reach','Biggest boxes in front'],k:1,why:'Loading in stop order saves minutes at every stop.'},
 {id:'q27',c:'handle',q:'Is it OK to throw a package over a fence?',a:['Yes, if you\'re in a hurry','No — never throw packages','Only small ones'],k:1,why:'Throwing packages breaks things and causes claims. Place every package by hand.'},
 {id:'q28',c:'customer',q:'A customer is upset their package is late. Best response?',a:['Argue back','Stay calm, be polite, and tell them the office can help','Ignore them'],k:1,why:'Stay calm and kind. You represent D.A. Logistics — give them the office number if they need more help.'},
 {id:'q29',c:'customer',q:'A customer asks you to leave the package with a neighbor. You should:',a:['Do it without telling anyone','Follow the delivery notes; if it\'s not allowed, deliver to the address','Take it home'],k:1,why:'Follow the delivery instructions. If you aren\'t sure, deliver to the address on the label and take a photo.'},
 {id:'q30',c:'customer',q:'Is it OK to walk on a customer\'s lawn or flower beds to save time?',a:['Yes, always','Use walkways and driveways when you can','Only in the rain'],k:1,why:'Respect property. Walkways keep customers happy and complaints down.'},
 {id:'q31',c:'customer',q:'A customer wants to chat during your route. Best move?',a:['Ignore them','Be friendly and brief, then keep moving','Stop for 20 minutes'],k:1,why:'Be polite and keep it short. Your route has a schedule.'},
 {id:'q32',c:'customer',q:'Is it OK to use the customer\'s bathroom or come inside their home?',a:['Yes, if they offer','No — never enter a customer\'s home','Only on hot days'],k:1,why:'Never go inside a customer\'s home. It keeps you and them safe.'},
 {id:'q33',c:'app',q:'Where do you send your end-of-day numbers?',a:['Text a random team member','Your driver page: packages, failed and the scanner photo','Nowhere, the office guesses'],k:1,why:'Your daily report on your driver page is how your pay gets counted. Send it every route day.'},
 {id:'q34',c:'app',q:'You tapped "Yes" for tomorrow but can\'t make it. What do you do?',a:['Just don\'t show up','Tell the office as early as you can','Send a friend instead'],k:1,why:'Early notice lets the team find a backup. A no-show hurts the whole crew.'},
 {id:'q35',c:'app',q:'You\'re running late to pickup. What do you do in the app?',a:['Nothing','Tap "I\'m running late" with the reason and minutes','Turn your phone off'],k:1,why:'The late button tells the team right away so they can plan around it.'},
 {id:'q36',c:'app',q:'Your pay looks wrong this week. What\'s the right step?',a:['Wait a few months','Text the office within 14 days with the day and what looks wrong','Post about it online'],k:1,why:'Reach out within 14 days with the details so the team can check the records.'},
 {id:'q37',c:'safety',q:'Is it OK to text while the car is moving between stops?',a:['Yes, if it\'s short','No — park first, then use your phone','Only at red lights'],k:1,why:'Distracted driving causes crashes. Park first, then use your phone.'},
 {id:'q38',c:'safety',q:'Before you get out at a stop, you should:',a:['Leave the car running and unlocked','Put it in park, check mirrors for traffic and bikes','Open the door fast'],k:1,why:'Park, check for traffic and bikes, and lock up if you go out of sight of the car.'},
 {id:'q39',c:'safety',q:'You have a small car accident on route. First thing to do?',a:['Leave quickly','Make sure everyone is safe, call 911 if needed, then report it in the app','Finish the route first'],k:1,why:'Safety first, then report it right away with photos so the team can help.'},
 {id:'q40',c:'safety',q:'Backing out of a driveway, what\'s safest?',a:['Back out fast','Check around the car first and back out slowly','Use the horn and go'],k:1,why:'Kids, pets and mailboxes hide behind cars. Check first and back out slowly — or pull through when you can.'}
];
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const addD=(d,n)=>{const x=new Date(d+'T12:00:00Z');x.setUTCDate(x.getUTCDate()+n);return x.toISOString().slice(0,10)};
const dayNo=d=>Math.round(Date.UTC(+d.slice(0,4),+d.slice(5,7)-1,+d.slice(8,10))/864e5);
const okQ=x=>x&&typeof x.id==='string'&&/^[a-z0-9]{2,12}$/.test(x.id)&&typeof x.q==='string'&&x.q.trim()&&Array.isArray(x.a)&&x.a.length>=2&&x.a.length<=4&&x.a.every(s=>typeof s==='string'&&s.trim())&&Number.isInteger(x.k)&&x.k>=0&&x.k<x.a.length;
// bank from the public/dailyq doc ({json:'{"qs":[...]}'}); falls back to the starter questions
function bankOf(pub){try{if(pub&&typeof pub.json==='string'){const j=JSON.parse(pub.json);if(j&&Array.isArray(j.qs)){const L=j.qs.filter(okQ);if(L.length)return L}}}catch(e){}return SEED.map(x=>({...x,a:x.a.slice()}))}
// Same question for everyone on a given Phoenix date; walks through the bank without repeats (step 7 when it doesn't divide the size).
function qFor(date,bank){const L=(bank||[]).filter(x=>okQ(x)&&!x.off).slice().sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0);if(!L.length)return null;
 const n=L.length,g=(a,b)=>b?g(b,a%b):a,step=g(7,n)===1?7:1;return L[((dayNo(date)*step)%n+n)%n]}
// answers = {date:{q,pick}}; streak counts days in a row with an answer, ending today (or yesterday if today isn't answered yet)
function streak(answers,today){let d=answers[today]?today:addD(today,-1),n=0,right=0;const bankCheck=arguments[2];
 while(answers[d]&&n<400){n++;if(bankCheck&&bankCheck(answers[d]))right++;d=addD(d,-1)}return{n,right}}

// ================= driver page =================
const css=`
.dq{margin:0 0 14px;padding:16px;border-radius:22px;border:1px solid rgba(212,175,55,.42);background:radial-gradient(120% 90% at 0 0,rgba(212,175,55,.14),transparent 55%),linear-gradient(160deg,#1a1710,#0f0e0b 70%);box-shadow:0 16px 40px rgba(0,0,0,.4);position:relative;overflow:hidden}
.dq .k{display:flex;align-items:center;justify-content:space-between;gap:8px;font:700 11px/1 Inter,sans-serif;letter-spacing:.14em;color:#d4af37;text-transform:uppercase}
.dq .k span{display:inline-flex;align-items:center;gap:6px}
.dq .stk{display:inline-flex;align-items:center;gap:5px;padding:5px 9px;border-radius:99px;border:1px solid rgba(212,175,55,.5);font:700 12px Inter,sans-serif;letter-spacing:0;text-transform:none;color:#f3d77a;white-space:nowrap}
.dq .cat{display:inline-block;margin:10px 0 0;font:600 12px Inter,sans-serif;color:var(--soft,#a8a29a)}
.dq h3{margin:4px 0 0;font:700 19px/1.25 'Space Grotesk',Inter,sans-serif;overflow-wrap:anywhere}
.dq .opts{display:grid;gap:8px;margin:12px 0 0}
.dq .opt{appearance:none;display:flex;gap:10px;align-items:flex-start;text-align:left;width:100%;border:1px solid rgba(255,255,255,.14);background:rgba(255,255,255,.03);color:inherit;border-radius:14px;padding:12px;font:500 15px/1.35 Inter,sans-serif;cursor:pointer;transition:transform .15s,border-color .2s,background .2s}
.dq .opt:active{transform:scale(.985)}.dq .opt:disabled{cursor:default}
.dq .opt i{flex:none;display:inline-grid;place-items:center;width:24px;height:24px;border-radius:50%;border:1px solid rgba(255,255,255,.25);font:700 12px Inter,sans-serif;font-style:normal}
.dq .opt.right{border-color:#7fd99b;background:rgba(127,217,155,.12)}.dq .opt.right i{background:#7fd99b;color:#08170d;border-color:#7fd99b}
.dq .opt.wrong{border-color:#ff8a80;background:rgba(255,138,128,.1)}.dq .opt.wrong i{background:#ff8a80;color:#240806;border-color:#ff8a80}
.dq .res{margin:12px 0 0;padding:11px 12px;border-radius:14px;font-size:14px;line-height:1.4}.dq .res b{display:block;font:700 16px 'Space Grotesk',sans-serif;margin-bottom:2px}
.dq .res.ok{background:rgba(127,217,155,.1);border:1px solid rgba(127,217,155,.45)}.dq .res.no{background:rgba(255,138,128,.08);border:1px solid rgba(255,138,128,.45)}
.dq .fine{margin:10px 0 0;font-size:12px;color:var(--soft,#a8a29a)}.dq .msg{font-size:13px;color:#ff8a80;margin:8px 0 0;min-height:1em}
.dq.pop .res{animation:dqPop .45s cubic-bezier(.2,.8,.2,1)}@keyframes dqPop{from{transform:scale(.96);opacity:0}to{transform:none;opacity:1}}
@media (prefers-reduced-motion:reduce){.dq.pop .res{animation:none}.dq .opt{transition:none}}
`;
const FLAME='<svg viewBox="0 0 24 24" width="13" height="13" fill="currentColor" aria-hidden="true"><path d="M12 2c1 3.5 5 5.6 5 10.5A5 5 0 0 1 7 12.5c0-2 1-3.4 2-4.5.2 1.6 1 2.6 2 3 0-3.2.2-6.2 1-9z"/></svg>';
const QIC='<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 1.5M10 2h4"/></svg>';
function mountDriver(ctx){
 const {fs,key,fb}=ctx;let P=ctx.P;const RO=!!ctx.readOnly,today=()=>ctx.today();
 if(!ctx.home||(P&&P.gone))return{refresh(){}};
 if(!document.getElementById('dqCss')){const s=document.createElement('style');s.id='dqCss';s.textContent=css;document.head.appendChild(s)}
 let box=document.getElementById('dqBox');
 if(!box){box=document.createElement('section');box.id='dqBox';box.className='dq';box.setAttribute('aria-label','Daily quiz');box.hidden=true;place()}
 function place(){const h=ctx.home,a=h.querySelector('#dchBox')||h.querySelector('#today');if(a&&a.parentElement===h)a.after(box);else h.appendChild(box)}
 const LSK='dq:'+key,ls={get(){try{return JSON.parse(localStorage.getItem(LSK)||'{}')||{}}catch(e){return{}}},set(v){try{localStorage.setItem(LSK,JSON.stringify(v))}catch(e){}}};
 const st={bank:null,ans:{},busy:false,err:'',fresh:false};
 const get=async p=>{try{const s=await fb.getDoc(fb.doc(fs,p));return s.exists()?s.data():null}catch(e){return undefined}};
 async function load(){const t=today(),cache=ls.get();
  const [pub,mine]=await Promise.all([get('public/dailyq'),get('dailyq/'+key+'_'+t)]);st.bank=bankOf(pub||null);
  const A={};Object.entries(cache).forEach(([d,v])=>{if(d<t&&v)A[d]=v});if(mine)A[t]={q:mine.q,pick:mine.pick};
  // walk back from yesterday until a day with no answer (past days are final, so they're cached; misses are cached as 0)
  let d=addD(t,-1);for(let i=0;i<60;i++){if(cache[d]===0)break;if(!cache[d]){const x=await get('dailyq/'+key+'_'+d);if(x===undefined)break;cache[d]=x?{q:x.q,pick:x.pick}:0;if(!x)break;A[d]=cache[d]}d=addD(d,-1)}
  const keep={};Object.keys(cache).sort().slice(-90).forEach(k=>{if(k<t)keep[k]=cache[k]});ls.set(keep);
  st.ans=A;render()}
 const isRight=a=>{const q=(st.bank||[]).find(x=>x.id===a.q);return!!q&&q.k===a.pick};
 function render(){if(!st.bank)return;const h0=ctx.home,an=h0.querySelector('#dchBox')||h0.querySelector(':scope>#dslot')||h0.querySelector(':scope>#dho')||h0.querySelector('#today');if(an&&an.parentElement===h0&&an.nextElementSibling!==box)an.after(box);const t=today(),q=qFor(t,st.bank);if(!q){box.hidden=true;return}box.hidden=false;
  const mine=st.ans[t],done=!!mine,sameQ=done&&mine.q===q.id,s=streak(st.ans,t,isRight);
  const L='ABCD';
  let h=`<div class="k"><span>${QIC} Daily 30-second quiz</span>${s.n>1?`<span class="stk" title="Days in a row">${FLAME} ${s.n}-day streak</span>`:''}</div>
  <span class="cat">${esc(CATS[q.c]||'Safety')}</span><h3 id="dqQ">${esc(q.q)}</h3>`;
  if(done&&!sameQ){h+=`<div class="res ok"><b>Answered today</b>Today's question changed after you answered. Come back tomorrow for a new one.</div>`}
  else{h+=`<div class="opts" role="group" aria-labelledby="dqQ">${q.a.map((a,i)=>{const cls=done?(i===q.k?' right':i===mine.pick?' wrong':''):'';
    return`<button type="button" class="opt${cls}" data-dq="${i}"${done||st.busy?' disabled':''}${done&&i===mine.pick?' aria-pressed="true"':''}><i>${L[i]}</i><span>${esc(a)}</span></button>`}).join('')}</div>`;
   if(done){const ok=mine.pick===q.k;h+=`<div class="res ${ok?'ok':'no'}" role="status"><b>${ok?'Right!':'Not quite'}</b>${ok?'':'Answer: '+esc(q.a[q.k])+'. '}${esc(q.why||'')}</div>`}
   else h+=RO?'<p class="fine">View only — the driver answers this on their own page.</p>':'<p class="fine">Tap your answer. One try a day — a new question every morning.</p>'}
  if(done)h+=`<p class="fine">${s.n>1?`${s.n} days in a row · ${s.right} of ${s.n} right.`:'Come back tomorrow to start a streak.'} New question tomorrow.</p>`;
  if(st.err)h+=`<p class="msg" role="alert">${esc(st.err)}</p>`;
  box.innerHTML=h;box.classList.toggle('pop',st.fresh);st.fresh=false}
 box.addEventListener('click',async ev=>{const b=ev.target.closest('[data-dq]');if(!b||st.busy)return;const t=today(),q=qFor(t,st.bank);if(!q||st.ans[t])return;
  if(RO){st.err='View only — this is the driver\'s page.';render();return}
  const pick=+b.dataset.dq;st.busy=true;st.err='';render();
  try{await fb.setDoc(fb.doc(fs,'dailyq/'+key+'_'+t),{driverId:P.driverId,portal:key,date:t,q:q.id,pick,at:fb.serverTimestamp()});st.ans[t]={q:q.id,pick};st.fresh=true}
  catch(e){const x=await get('dailyq/'+key+'_'+t);if(x){st.ans[t]={q:x.q,pick:x.pick}}else st.err='Couldn\'t save your answer — check your connection and tap again.'}
  st.busy=false;render()});
 load();
 return{refresh(p){P=p||P;if(P&&P.gone){box.remove();return}render()},state:st,reload:load}}

// ================= team app (index.html) =================
const onDriverPage=/driver\.html/.test(location.pathname);
function ceo(){const A=()=>window.DA,$=s=>document.querySelector(s);
 const ready=()=>{const D=A();return!!(D&&D.S&&D.S.loaded&&D.section)};
 // public/* snapshots don't repaint the app, so a save is kept here until the snapshot catches up (newest upd wins)
 let localPub=null;
 const pubDoc=()=>{const p=(A().S.pub||[]).find(x=>x.id==='dailyq')||null;if(localPub){if(p&&p.json===localPub.json)localPub=null;else if(!p||!(+p.upd>localPub.upd))return localPub}return p};
 const bank=()=>bankOf(pubDoc());
 let ans=null,watching=false,edit=null,err='',del='',tab='overview';
 function watch(){if(watching)return;watching=true;try{A().watch('dailyq',L=>{ans=L;paint()},()=>{ans=[]})}catch(e){ans=[]}}
 const drivers=()=>{const D=A();return(A().S.drivers||[]).filter(d=>D.working(d)&&d.portal&&!D.isBL(d))};
 function stats(){const D=A(),t=D.today(),B=bank(),Q=Object.fromEntries(B.map(x=>[x.id,x])),drv=drivers(),byP=Object.fromEntries((A().S.drivers||[]).filter(d=>d.portal).map(d=>[d.portal,d]));
  const L=(ans||[]).filter(a=>a&&a.portal&&byP[a.portal]&&!D.isBL(byP[a.portal])&&/^\d{4}-\d\d-\d\d$/.test(a.date||'')&&a.date<=t);
  const right=a=>{const q=Q[a.q];return!!q&&q.k===a.pick};
  const days=[];for(let i=6;i>=0;i--){const d=D.addDays(t,-i),x=L.filter(a=>a.date===d);days.push({d,n:x.length,ok:x.filter(right).length,q:qFor(d,B)})}
  const per=drv.map(d=>{const mine=L.filter(a=>a.portal===d.portal),m={};mine.forEach(a=>m[a.date]={q:a.q,pick:a.pick});const w=mine.filter(a=>a.date>=D.addDays(t,-6));
   return{d,n7:w.length,ok7:w.filter(right).length,streak:streak(m,t).n,today:!!m[t]}}).sort((a,b)=>b.n7-a.n7||b.streak-a.streak||a.d.name.localeCompare(b.d.name));
  const from=D.addDays(t,-29),qs={};L.filter(a=>a.date>=from&&Q[a.q]).forEach(a=>{const o=qs[a.q]||(qs[a.q]={q:Q[a.q],n:0,bad:0,picks:{}});o.n++;if(!right(a)){o.bad++;o.picks[a.pick]=(o.picks[a.pick]||0)+1}});
  const missed=Object.values(qs).filter(o=>o.bad>0).map(o=>({...o,pct:Math.round(o.bad/o.n*100),top:+Object.entries(o.picks).sort((a,b)=>b[1]-a[1])[0][0]})).sort((a,b)=>b.pct-a.pct||b.bad-a.bad).slice(0,5);
  const tot=L.filter(a=>a.date>=from),totOk=tot.filter(right).length;
  return{t,B,days,per,missed,active:drv.length,today:days[6],n30:tot.length,ok30:totOk}}
 const STY=`.dqc .dq-tabs{display:flex;gap:6px;flex-wrap:wrap;margin:0 0 12px}.dqc .dq-tabs button{appearance:none;border:1px solid var(--line,#2b2b2b);background:transparent;color:inherit;border-radius:99px;padding:8px 14px;font:600 13px Inter,sans-serif;cursor:pointer}
 .dqc .dq-tabs button[aria-pressed=true]{border-color:var(--gold,#d4af37);color:#1a1405;background:linear-gradient(135deg,#f4dc8a,#d4af37 55%,#b8902a)}
 .dqc .dq-q{border:1px solid var(--goldl,rgba(212,175,55,.45));border-radius:16px;padding:14px;background:radial-gradient(120% 90% at 100% 0,rgba(212,175,55,.12),transparent 60%),var(--card,#151515);margin:0 0 12px}
 .dqc .dq-q h3{margin:4px 0 8px;font-size:18px;overflow-wrap:anywhere}.dqc ol{margin:0;padding-left:20px}.dqc li{margin:3px 0;overflow-wrap:anywhere}.dqc li.k{color:#7fd99b;font-weight:700}
 .dqc .dq-days{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:5px;align-items:end;height:92px;margin:10px 0 4px}
 .dqc .dq-days div{display:flex;flex-direction:column;justify-content:flex-end;align-items:center;height:100%;min-width:0;font-size:11px;color:var(--soft,#a8a29a)}
 .dqc .dq-days i{display:block;width:100%;max-width:34px;border-radius:7px 7px 3px 3px;background:linear-gradient(180deg,#f4dc8a,#d4af37 60%,#8a6c1c);min-height:3px}.dqc .dq-days b{color:var(--ink,#f5f1e6);font-size:12px}
 .dqc table{width:100%;border-collapse:collapse;font-size:14px}.dqc td,.dqc th{padding:8px 6px;border-bottom:1px solid var(--line,#2b2b2b);text-align:left;vertical-align:top}.dqc .r{text-align:right;font-variant-numeric:tabular-nums}.dqc .tw{overflow-x:auto}
 .dqc .dq-miss{padding:10px 0;border-bottom:1px solid var(--line,#2b2b2b)}.dqc .dq-miss b{display:block;overflow-wrap:anywhere}.dqc .dq-miss small{display:block;color:var(--soft,#a8a29a);overflow-wrap:anywhere}
 .dqc .dq-bar{height:6px;border-radius:99px;background:rgba(255,255,255,.07);margin:6px 0 2px;overflow:hidden}.dqc .dq-bar i{display:block;height:100%;background:var(--bad,#ff8a80);border-radius:99px}
 .dqc .dq-row{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:4px 10px;padding:10px 0;border-bottom:1px solid var(--line,#2b2b2b)}.dqc .dq-row.off{opacity:.55}.dqc .dq-row b{overflow-wrap:anywhere}.dqc .dq-row small{grid-column:1/-1;color:var(--soft,#a8a29a)}
 .dqc .dq-row .acts{display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end}
 .dqc .dq-form label{display:block;margin:10px 0 0}.dqc .dq-form input[type=text],.dqc .dq-form textarea,.dqc .dq-form select{width:100%;box-sizing:border-box}
 .dqc .dq-ans{display:flex;gap:8px;align-items:center;margin:6px 0 0}.dqc .dq-ans input[type=radio]{width:32px;height:32px;margin:0;flex:none;accent-color:var(--gold,#d4af37)}`;
 function overview(){const D=A(),s=stats(),q=s.today.q,mx=Math.max(1,s.active,...s.days.map(x=>x.n));
  return`<div class="dq-q"><span class="note">Today's question · ${esc(CATS[q&&q.c]||'')}</span>${q?`<h3>${esc(q.q)}</h3><ol type="A">${q.a.map((a,i)=>`<li class="${i===q.k?'k':''}">${esc(a)}${i===q.k?' (right answer)':''}</li>`).join('')}</ol><p class="note" style="margin:8px 0 0">${esc(q.why||'')}</p>`:'<p class="note">No questions are turned on.</p>'}
   <p class="note" style="margin:8px 0 0"><b>${s.today.n}</b> of ${s.active} working driver${s.active===1?'':'s'} answered today${s.today.n?` · ${s.today.ok} right`:''}.</p></div>
  <div class="card"><h3>Answers · last 7 days</h3>${ans==null?'<p class="note">Loading…</p>':`<div class="dq-days" role="img" aria-label="Answers per day, last 7 days">${s.days.map(x=>`<div><b>${x.n}</b><i style="height:${Math.round(x.n/mx*70)+3}px"></i><span>${esc(new Date(x.d+'T12:00:00Z').toLocaleDateString('en-US',{weekday:'short',timeZone:'UTC'}))}</span></div>`).join('')}</div>
   <p class="note">Last 30 days: ${s.n30} answer${s.n30===1?'':'s'}${s.n30?`, ${Math.round(s.ok30/s.n30*100)}% right`:''}.</p>`}</div>
  <div class="card"><h3>Most missed · coach these</h3>${ans==null?'<p class="note">Loading…</p>':s.missed.length?s.missed.map(m=>`<div class="dq-miss" data-dqmiss="${esc(m.q.id)}"><b>${esc(m.q.q)}</b><div class="dq-bar"><i style="width:${m.pct}%"></i></div>
   <small>${m.bad} of ${m.n} missed (${m.pct}%) · most picked “${esc(m.q.a[m.top]||'')}” · right answer “${esc(m.q.a[m.q.k])}”</small><small>Say at the morning huddle: ${esc(m.q.why||'')}</small></div>`).join(''):'<p class="note">Nothing missed in the last 30 days.</p>'}</div>
  <div class="card"><h3>Drivers</h3>${ans==null?'<p class="note">Loading…</p>':s.per.length?`<div class="tw"><table><thead><tr><th>Driver</th><th class="r">Today</th><th class="r">Last 7 days</th><th class="r">Right</th><th class="r">Streak</th></tr></thead><tbody>${s.per.map(p=>`<tr data-dqdrv="${esc(p.d.id)}"><td>${D.dlink?D.dlink(p.d.name):esc(p.d.name)}</td><td class="r">${p.today?'Yes':'—'}</td><td class="r">${p.n7} of 7</td><td class="r">${p.ok7}</td><td class="r">${p.streak}</td></tr>`).join('')}</tbody></table></div>`:'<p class="note">No working drivers with a driver page yet.</p>'}</div>`}
 function bankView(){const B=bank(),saved=!!pubDoc(),on=B.filter(x=>!x.off).length;
  if(edit)return form();
  return`<div class="card"><div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap"><h3 style="margin:0">Question bank · ${on} on</h3><button type="button" class="btn sm" data-dqa="new">Add question</button></div>
  <p class="note">${saved?'Edited by '+esc(pubDoc().by||'the team')+'.':'Starter questions. Edit any of them — your changes save for everyone.'} One question a day goes to every driver, in order, so each comes back about every ${on} days.</p>${err?`<p class="note" role="alert" style="color:var(--bad)">${esc(err)}</p>`:''}
  ${B.map(x=>`<div class="dq-row${x.off?' off':''}" data-dqrow="${esc(x.id)}"><b>${esc(x.q)}</b><div class="acts"><button type="button" class="btn ghost sm" data-dqa="edit" data-id="${esc(x.id)}">Edit</button><button type="button" class="btn ghost sm" data-dqa="tog" data-id="${esc(x.id)}">${x.off?'Turn on':'Turn off'}</button><button type="button" class="btn ghost sm" data-dqa="del" data-id="${esc(x.id)}">${del===x.id?'Tap again to delete':'Delete'}</button></div>
   <small>${esc(CATS[x.c]||x.c||'')} · answer: ${esc(x.a[x.k])}${x.off?' · off':''}</small></div>`).join('')}</div>`}
 function form(){const x=edit;return`<div class="card dq-form"><h3>${x.id?'Edit question':'New question'}</h3>
  <label>Topic<select id="dqC">${Object.entries(CATS).map(([k,v])=>`<option value="${k}"${x.c===k?' selected':''}>${esc(v)}</option>`).join('')}</select></label>
  <label>Question (short)<input type="text" id="dqT" maxlength="160" value="${esc(x.q||'')}"></label>
  <p class="note" style="margin:10px 0 0">Answers (2–4). Tap the circle next to the right one.</p>
  ${[0,1,2,3].map(i=>`<div class="dq-ans"><input type="radio" name="dqK" value="${i}" aria-label="Answer ${'ABCD'[i]} is right"${x.k===i?' checked':''}><input type="text" id="dqA${i}" maxlength="80" placeholder="Answer ${'ABCD'[i]}${i>1?' (optional)':''}" value="${esc((x.a||[])[i]||'')}"></div>`).join('')}
  <label>Why (shown after they answer)<textarea id="dqW" maxlength="240" rows="3">${esc(x.why||'')}</textarea></label>
  ${err?`<p class="note" role="alert" style="color:var(--bad)">${esc(err)}</p>`:''}
  <div class="row" style="gap:8px;margin-top:12px;display:flex;flex-wrap:wrap"><button type="button" class="btn" data-dqa="save">Save</button><button type="button" class="btn ghost" data-dqa="cancel">Cancel</button></div></div>`}
 function page(){return`<div class="dqc"><div class="dq-tabs" role="group" aria-label="Daily quiz view"><button type="button" data-dqtab="overview" aria-pressed="${tab==='overview'}">Overview</button><button type="button" data-dqtab="bank" aria-pressed="${tab==='bank'}">Question bank</button></div>${tab==='bank'?bankView():overview()}</div>`}
 const who=()=>{const u=A().user,e=u&&u.email||'';return/konnor/i.test(e)?'Konnor':e||'team'};
 async function saveBank(L){const pd=pubDoc(),v={json:JSON.stringify({qs:L}),by:who(),upd:Math.max(Date.now(),(pd&&+pd.upd||0)+1)};try{await A().setDoc('public/dailyq',v);localPub={id:'dailyq',...v};return true}catch(e){err='Couldn\'t save — try again.';return false}}
 document.addEventListener('click',async ev=>{const tb=ev.target.closest('[data-dqtab]');if(tb){tab=tb.dataset.dqtab;edit=null;err='';del='';paint();return}
  const b=ev.target.closest('[data-dqa]');if(!b||!b.closest('.dqc'))return;const a=b.dataset.dqa,id=b.dataset.id,B=bank();err='';
  if(a!=='del')del='';
  if(a==='new'){edit={c:'safety',q:'',a:['','','',''],k:0,why:''};paint();return}
  if(a==='edit'){const x=B.find(q=>q.id===id);if(x)edit=JSON.parse(JSON.stringify(x));paint();return}
  if(a==='cancel'){edit=null;paint();return}
  if(a==='tog'){const L=B.map(q=>q.id===id?{...q,off:!q.off}:q);if(!L.some(q=>!q.off)){err='Keep at least one question on.';paint();return}if(await saveBank(L))A().toast&&A().toast('Saved');paint();return}
  if(a==='del'){if(del!==id){del=id;paint();return}del='';const L=B.filter(q=>q.id!==id);if(!L.filter(q=>!q.off).length){err='Keep at least one question on.';paint();return}if(await saveBank(L))A().toast&&A().toast('Question deleted');paint();return}
  if(a==='save'){const q=($('#dqT').value||'').trim(),ansL=[0,1,2,3].map(i=>($('#dqA'+i).value||'').trim()),kr=document.querySelector('input[name=dqK]:checked'),why=($('#dqW').value||'').trim(),c=$('#dqC').value;
   if(!q){err='Type the question.';paint();return}
   const idx=ansL.map((s,i)=>s?i:-1).filter(i=>i>=0);if(idx.length<2||idx.some((v,j)=>v!==j)){err='Fill in at least answers A and B, in order.';paint();return}
   if(!kr||!ansL[+kr.value]){err='Pick the right answer.';paint();return}
   const nq={id:edit.id||('u'+Date.now().toString(36).slice(-6)+Math.random().toString(36).slice(2,4)),c,q:q.slice(0,160),a:ansL.slice(0,idx.length).map(s=>s.slice(0,80)),k:+kr.value,why:why.slice(0,240),...(edit.off?{off:true}:{})};
   const L=edit.id?B.map(x=>x.id===edit.id?nq:x):B.concat([nq]);if(await saveBank(L)){edit=null;A().toast&&A().toast('Question saved')}paint()}});
 let box=null;
 function mount(){if(box&&box.isConnected)return box;try{box=A().section('dailyq',{title:'Daily quiz',kicker:'Driver training',owner:'dailyq',
  tile:{label:'Daily quiz',num:()=>{try{if(ans==null)return'';const s=stats();return s.today.n+'/'+s.active}catch(e){return''}},sub:()=>ans==null?'one question a day':'answered today'}})}catch(e){console.error(e)}return box}
 function css(){if(!document.getElementById('dqcCss')){const s=document.createElement('style');s.id='dqcCss';s.textContent=STY;document.head.appendChild(s)}}
 let sig='';
 function paint(){if(!ready()||A().view!=='dailyq')return;css();const b=mount();if(!b)return;watch();const ae=document.activeElement,keep=edit&&ae&&b.contains(ae)&&/INPUT|TEXTAREA|SELECT/.test(ae.tagName);if(keep)return;const h=page();if(h!==sig||!b.innerHTML){sig=h;b.innerHTML=h}}
 (window.DA_RENDER=window.DA_RENDER||[]).push(v=>{if(!ready())return;mount();if(v==='dailyq')paint()});
 let tries=0;(function boot(){if(ready()){mount();if(A().view==='dailyq')paint();return}if(++tries<240)setTimeout(boot,250)})();
 return{stats,bank,paint,watch,get loaded(){return ans!=null}}}
window.DA_DQ={SEED,CATS,bankOf,qFor,streak,mountDriver};
if(!onDriverPage&&typeof document!=='undefined'&&document.querySelector('script[src*="dailyq.js"]')&&!window.DA_DQ_CEO)window.DA_DQ_CEO=ceo();
})();

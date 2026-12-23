// Book-your-own orientation on apply.html (shown on the "You're in" screen right after the application saves).
// Reads only OPEN slots (slots/{id}: date, time, place, cap, count, open, at). Booking = one batch:
//   slots/{id} count+1  +  bookings/{slotId}_{n} {slot,n,appId,at}  +  bookings/app_{appId} {slot,n,appId,at}
// The rules allow exactly that shape (see hiring_integration.txt). Nothing about other applicants is readable here.
const PHX=-7*36e5,DAY=864e5;
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
const today=()=>new Date(Date.now()+PHX).toISOString().slice(0,10);
const pd=s=>Date.parse(s+'T12:00:00Z');
const hm12=t=>{const[h,m]=String(t).split(':').map(Number);return((h%12)||12)+':'+String(m||0).padStart(2,'0')+' '+(h<12?'AM':'PM')};
const dayNice=d=>{const t=today();return d===t?'Today':d===new Date(pd(t)+DAY).toISOString().slice(0,10)?'Tomorrow':new Date(pd(d)).toLocaleDateString('en-US',{weekday:'long',month:'short',day:'numeric',timeZone:'UTC'})};
const isPhone=p=>/^phone( call)?$/i.test(String(p||'').trim());
const nowMin=()=>{const d=new Date(Date.now()+PHX);return d.getUTCHours()*60+d.getUTCMinutes()};
const css=`
.bk{margin:16px 0;padding:16px;border-radius:18px;border:1px solid rgba(212,175,55,.55);background:radial-gradient(120% 120% at 0 0,rgba(212,175,55,.14),rgba(212,175,55,0) 60%),#12110e;text-align:left}
.bk h3{margin:0 0 4px;font:700 19px/1.2 'Space Grotesk',Inter,sans-serif;color:#f3d77a}.bk p{margin:0 0 10px;color:#cfc8b8;font-size:14.5px}
.bkd{margin:12px 0 4px;font:700 12px/1 Inter,sans-serif;letter-spacing:.08em;text-transform:uppercase;color:#a8a29a}
.bkl{display:grid;grid-template-columns:repeat(auto-fill,minmax(140px,1fr));gap:8px}
.bks{min-height:56px;border:1px solid #3a3324;border-radius:14px;background:#171511;color:#f5f1e6;font:600 15px/1.25 Inter,sans-serif;cursor:pointer;padding:9px 10px;text-align:left;transition:border-color .15s,transform .1s,background .15s}
.bks small{display:block;color:#a8a29a;font-weight:500;font-size:12.5px;margin-top:3px}
.bks:active{transform:scale(.97)}.bks[aria-pressed="true"]{border-color:#d4af37;background:rgba(212,175,55,.14)}
.bkgo{margin-top:12px;width:100%}
.bkok{display:flex;flex-direction:column;gap:8px}.bkok b{font-size:17px;color:#f5f1e6}
.bkerr{color:#ff8a80;font-size:14px;margin:8px 0 0}
@media (prefers-reduced-motion:reduce){.bks{transition:none}}`;
export async function mountBooking(el,{db,appId,fb,name}){
 if(!el||!/^[A-Za-z0-9]{1,40}$/.test(appId||''))return;
 const {collection,doc,getDocs,query,where,writeBatch,serverTimestamp}=fb;
 if(!document.getElementById('bkCss')){const s=document.createElement('style');s.id='bkCss';s.textContent=css;document.head.appendChild(s)}
 let slots=[],pick='',busy=false,err='';
 const load=async()=>{try{const q=await getDocs(query(collection(db,'slots'),where('open','==',true)));const t=today(),m=nowMin();
  slots=q.docs.map(d=>({id:d.id,...d.data()})).filter(s=>s.open===true&&/^\d{4}-\d\d-\d\d$/.test(s.date||'')&&/^\d\d:\d\d$/.test(s.time||'')&&(+s.count||0)<(+s.cap||0)&&(s.date>t||(s.date===t&&(+s.time.slice(0,2))*60+(+s.time.slice(3))>m+60)))
   .sort((a,b)=>(a.date+a.time).localeCompare(b.date+b.time)).slice(0,24)}catch(x){slots=[]}};
 const paint=()=>{if(!slots.length){el.hidden=true;el.innerHTML='';return}el.hidden=false;const by={};slots.forEach(s=>(by[s.date]=by[s.date]||[]).push(s));const sel=slots.find(s=>s.id===pick);
  el.innerHTML=`<div class="bk" id="bkBox"><h3>Pick your orientation time</h3><p>A short meet-and-greet so you can start fast. Tap a time that works for you.</p>
  ${Object.entries(by).map(([d,L])=>`<div class="bkd">${esc(dayNice(d))}</div><div class="bkl">${L.map(s=>{const left=(+s.cap||0)-(+s.count||0);return`<button type="button" class="bks" data-bk="${esc(s.id)}" aria-pressed="${pick===s.id}">${esc(hm12(s.time))}<small>${isPhone(s.place)?'📞 Phone call':'📍 '+esc(s.place)}${left<=2?' · '+left+' left':''}</small></button>`}).join('')}</div>`).join('')}
  ${sel?`<button type="button" class="btn bkgo" id="bkGo"${busy?' disabled':''}>${busy?'Booking…':'Book '+esc(dayNice(sel.date))+' at '+esc(hm12(sel.time))}</button>`:''}
  ${err?`<p class="bkerr" role="alert">${esc(err)}</p>`:''}<p style="margin:10px 0 0;font-size:13px">None of these work? No problem, we'll text you to set a time.</p></div>`};
 const ics=s=>{const[y,mo,d]=s.date.split('-').map(Number),[h,m]=s.time.split(':').map(Number),st=Date.UTC(y,mo-1,d,h+7,m),f=x=>new Date(x).toISOString().replace(/[-:]/g,'').slice(0,15)+'Z',cl=v=>String(v||'').replace(/[\r\n,;\\]/g,' ');
  return'data:text/calendar;charset=utf-8,'+encodeURIComponent(['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//DA Logistics//Apply//EN','BEGIN:VEVENT','UID:'+cl(s.id)+'-'+appId+'@dalogistics','DTSTAMP:'+f(Date.now()),'DTSTART:'+f(st),'DTEND:'+f(st+30*6e4),'SUMMARY:D.A. Logistics orientation',
   isPhone(s.place)?'DESCRIPTION:We will call you. Questions? Text 520-370-2162':'LOCATION:'+cl(s.place),'BEGIN:VALARM','TRIGGER:-PT1H','ACTION:DISPLAY','DESCRIPTION:D.A. Logistics orientation in 1 hour','END:VALARM','END:VEVENT','END:VCALENDAR'].join('\r\n'))};
 const done=s=>{el.innerHTML=`<div class="bk" id="bkBox"><div class="bkok"><b>✓ You're booked: ${esc(dayNice(s.date))} at ${esc(hm12(s.time))}</b><span>${isPhone(s.place)?"We'll call you at the number you gave us.":'Place: '+esc(s.place)}</span>
  <a class="btn" id="bkIcs" href="${esc(ics(s))}" download="DA-orientation.ics">📅 Add to my calendar</a><a class="btn ghost" href="sms:5203702162?&body=${encodeURIComponent('Hi, it\'s '+(name||'me')+'. I booked orientation for '+dayNice(s.date)+' at '+hm12(s.time)+'.')}">Text Konnor</a></div></div>`;
  try{localStorage.setItem('daBooked',JSON.stringify({appId,slot:s.id,date:s.date,time:s.time}))}catch(x){}};
 async function book(){const s=slots.find(x=>x.id===pick);if(!s||busy)return;busy=true;err='';paint();
  const n=(+s.count||0)+1;
  try{const b=writeBatch(db),now=serverTimestamp();
   b.set(doc(db,'slots/'+s.id),{date:s.date,time:s.time,place:s.place,cap:s.cap,count:n,open:true,at:s.at});
   b.set(doc(db,'bookings/'+s.id+'_'+n),{slot:s.id,n,appId,at:now});
   b.set(doc(db,'bookings/app_'+appId),{slot:s.id,n,appId,at:now});
   await Promise.race([b.commit(),new Promise((_,no)=>setTimeout(()=>no(new Error('timeout')),12000))]);busy=false;done(s)}
  catch(x){busy=false;await load();pick=slots.some(z=>z.id===pick)?pick:'';err=pick?'Someone just took a seat. Tap Book again.':"That time just filled up or couldn't be booked. Pick another time.";paint()}}
 el.addEventListener('click',e=>{const b=e.target.closest('[data-bk]');if(b){pick=b.dataset.bk;err='';paint();const g=document.getElementById('bkGo');if(g)g.scrollIntoView({block:'nearest',behavior:'smooth'});return}
  if(e.target.closest('#bkGo'))book()});
 await load();paint();
}

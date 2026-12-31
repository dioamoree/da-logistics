// Hiring helper (Konnor 13:01 hiring batch). One file, mounted in BOTH the CEO app (Applications page, auto via window.DA)
// and Hailey's HR dashboard (hrdash.html calls DA_HIREX.mount({...}) with its own Firestore helpers, see hiring_integration.txt).
//  1 Book-your-own orientation: team/HR make slots (slots/{id}); applicants book a seat from apply.html (book.js → bookings/{slot}_{n}
//    + bookings/app_{appId}). Booked list with add-to-calendar (.ics), reminder text, attended / no-show, cancel.
//  2 Auto-sort: application text → "Ready" or "Missing: …" (18+, license, insured car, Phoenix-area ZIP/city); Ready first.
//    Not eligible → one-tap polite no-thanks that uses the SAME Rejected data as hr.js / hrdash (stage 'rejected', reason, noThanksAt, undo there).
//  3 Speed alert: no contact within 2 business hours (Phoenix, only 7am–9pm count) → red "Contact now" + DA_ALERTS. "Texted ✓"/"Called ✓" log it.
//  4 Source tracking: applications.ref (recruiter code or ?src= value) → "Where hires come from" table.
//  5 Waitlist: hiring/{id}.waitlist; group "routes open — reply YES" text (one sms: with many numbers, or one by one).
// 10 Drop-off chart: applied → contacted → orientation booked → attended → first day worked → active after 7 days.
// Data written: hiring/{appId} (merge: contactedAt, contactVia, contacts[], calledAt, stage, waitlist, rejected fields),
// slots/{id}, bookings/{id} (attended), hrstats/hiring {work:{driverId:{f,l}},at} (CEO side only: first/last worked day per driver id, nothing else).
(function(){
'use strict';
const PHX=-7*36e5,DAY=864e5,OPEN=7*60,CLOSE=21*60,SLA=120;
const STG=['applied','called','interview','docs','training','hired'],rank=s=>Math.max(0,STG.indexOf(s||'applied'));
const GONE=['Fired','Quit','Inactive','Former','Blacklisted'];
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
const ms=x=>!x?0:typeof x==='number'?x:x.toMillis?x.toMillis():x.seconds?x.seconds*1000:(+new Date(x)||0);
const ymd=t=>new Date(t+PHX).toISOString().slice(0,10);
const today=()=>ymd(Date.now());
const pd=s=>Date.parse(String(s).slice(0,10)+'T12:00:00Z');
const addD=(s,n)=>new Date(pd(s)+n*DAY).toISOString().slice(0,10);
const dgap=(a,b)=>Math.round((pd(b)-pd(a))/DAY);
const monday=s=>addD(s,-((new Date(pd(s)).getUTCDay()+6)%7));
const dig=p=>String(p||'').replace(/\D/g,'').slice(-10);
const first=n=>String(n||'').trim().split(/\s+/)[0]||'there';
const hm12=t=>{const[h,m]=String(t||'0:0').split(':').map(Number);return((h%12)||12)+':'+String(m||0).padStart(2,'0')+' '+(h<12?'AM':'PM')};
const dayNice=d=>{const t=today();return d===t?'Today':d===addD(t,1)?'Tomorrow':new Date(pd(d)).toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric',timeZone:'UTC'})};
const clock=t=>new Date(t).toLocaleTimeString('en-US',{timeZone:'America/Phoenix',hour:'numeric',minute:'2-digit'});
const isPhone=p=>/^phone( call)?$/i.test(String(p||'').trim());
const PHONE_DA='520-370-2162';

// ---------- 3. business minutes (Phoenix 7am–9pm) ----------
function bizMin(a,b){a=ms(a);b=ms(b);if(!a||!b||b<=a)return 0;let tot=0,d=Math.floor((a+PHX)/DAY);
 for(;;d++){const s=d*DAY-PHX+OPEN*6e4,e=d*DAY-PHX+CLOSE*6e4;if(s>=b)break;const x=Math.max(a,s),y=Math.min(b,e);if(y>x)tot+=(y-x)/6e4}
 return Math.floor(tot)}

// ---------- 2. eligibility from the application text ----------
const CITIES=['phoenix','mesa','tempe','chandler','gilbert','scottsdale','glendale','peoria','surprise','avondale','goodyear','buckeye','tolleson','laveen','queen creek','apache junction','el mirage','litchfield','fountain hills','cave creek','sun city','anthem','maricopa','san tan','paradise valley','ahwatukee','youngtown','waddell','litchfield park'];
function fields(text){const o={},k={'name':'name','phone':'phone','email':'email','zip':'zip','zip code':'zip','city':'city','18 or older':'age','18+':'age',"driver's license":'lic','license':'lic','car insurance':'ins','insurance':'ins','vehicle':'car','heard about us':'heard'};
 String(text||'').split(/\r?\n/).forEach(l=>{const m=l.match(/^\s*([^:]+):\s*(.*)$/);if(m){const key=k[m[1].trim().toLowerCase().replace(/[’`]/g,"'")];if(key&&o[key]==null)o[key]=m[2].trim()}});return o}
function elig(text){const f=fields(text),yn=v=>v==null||v===''?null:/^y(es)?\b/i.test(v)?true:/^no?\b/i.test(v)?false:null;
 const age=yn(f.age),lic=yn(f.lic),ins=yn(f.ins),car=yn(f.car);
 const zip=(String(f.zip||'').match(/\b\d{5}\b/)||[''])[0],cf=(String(f.city||'')+' '+String(f.zip||'')).toLowerCase().trim();
 const area=zip?/^85[0-3]\d\d$/.test(zip):cf?CITIES.some(c=>cf.includes(c)):null;
 const miss=[],no=[];
 const chk=(v,l)=>{if(v!==true)miss.push(l);if(v===false)no.push(l)};
 chk(age,'18+');chk(lic,'license');chk(ins,'insurance');chk(car,'car');chk(area,area===false?'Phoenix area':'ZIP');
 return{ready:!miss.length,miss,no,notEligible:no.length>0,zip,phone:f.phone||'',name:f.name||'',heard:f.heard||''}}

// ---------- 4. sources ----------
const SRC={'flyer-print':'Flyer (printed)','flyer-square':'Flyer (square post)','flyer-story':'Flyer (story)','story':'Story','facebook':'Facebook','indeed':'Indeed','craigslist':'Craigslist','word-of-mouth':'Word of mouth','instagram':'Instagram','tiktok':'TikTok','qr':'QR code'};
function srcLabel(ref,ctx){ref=String(ref||'');if(!ref)return'Direct / not tracked';if(SRC[ref])return SRC[ref];
 const r=(ctx.roles||[]).find(x=>x&&x.code===ref);if(r)return'Recruiter · '+(r.name?first(r.name):ref);
 const d=(ctx.drivers||[]).find(x=>x&&x.id===ref);if(d)return'Driver referral · '+first(d.name);
 if(/^[a-z0-9]+(-[a-z0-9]+)+$/.test(ref))return ref.replace(/-/g,' ').replace(/^./,c=>c.toUpperCase());
 return'Code '+ref}

// ---------- state ----------
const X={apps:[],drivers:[],hiring:{},slots:{},bookings:{},work:{},roles:[]};
let M=null,tab='new',filt='',sure='',slotForm=false,unsubs=[],tick=null,mo=null,period='month',lastPub=0,lastPubJson='',paintQ=0;
const io=()=>M&&M.io;
const apps=()=>{const f=io()&&io().apps;return(f?f():X.apps)||[]};
const drivers=()=>{const f=io()&&io().drivers;return(f?f():X.drivers)||[]};
const work=()=>{const f=io()&&io().work;return(f?f():X.work)||{}};
const roles=()=>{const f=io()&&io().roles;return(f?f():X.roles)||[]};
const ro=()=>!!(io()&&io().ro&&io().ro());
const who=()=>{try{return io().who()||''}catch(e){return''}};
const toast=t=>{try{io().toast(t)}catch(e){}};

function people(){const D=drivers(),H=X.hiring,bk=Object.values(X.bookings);
 return apps().filter(a=>a&&a.id).map(a=>{const e=elig(a.text),ph=dig(e.phone)||'',
  d=D.find(x=>x.appId===a.id)||(ph.length===10?D.find(x=>dig(x.phone)===ph&&x.status!=='Applicant'&&!x.appId):null)||null;
  const hid=H[a.id]||!d||!H[d.id]?a.id:d.id,h=H[hid]||{};
  const seat=bk.find(b=>b.appId===a.id&&!/^app_/.test(b.id)),slot=seat?X.slots[seat.slot]:null;
  const at=ms(a.at),rj=h.stage==='rejected'&&!(d&&['Trial','Active'].includes(d.status));
  const contacted=!!(h.contactedAt||h.calledAt||(+h.tries>0)||rank(h.stage)>=1||(rj&&rank(h.rejectedFrom)>=1)||h.noThanksAt||(h.interview&&h.interview.at));
  const w=d?work()[d.id]:null,gone=!!(d&&GONE.includes(d.status||''));
  const booked=!!(seat||(h.interview&&h.interview.at)||h.orient);
  const attended=!!((seat&&seat.attended===true)||rank(h.stage)>=3||(rj&&rank(h.rejectedFrom)>=3)||(d&&['Trial','Active'].includes(d.status)&&!!(w&&w.f)));
  const started=!!(w&&w.f);
  const after=n=>started&&!gone&&!!w.l&&dgap(w.f,w.l)>=n;
  const wait=contacted||rj?0:bizMin(at,Date.now());
  return{id:a.id,hid,a,e,d,h,at,name:(e.name||a.name||'Applicant').replace(/\s+/g,' ').slice(0,60),phone:e.phone||(d&&d.phone)||'',ref:a.ref||'',
   rj,contacted,booked,attended,started,active7:after(7),active30:after(30),seat,slot,
   wl:!!(h.waitlist&&h.waitlist.at),wait,hot:!contacted&&!rj&&!(h.waitlist&&h.waitlist.at)&&at>Date.now()-7*DAY&&wait>=SLA}})}

// ---------- 10. funnel ----------
const STEPS=[['applied','Applied'],['contacted','Contacted'],['booked','Orientation booked'],['attended','Orientation attended'],['started','First day worked'],['active7','Active after 7 days']];
function funnel(P,per){const t=today(),from=per==='week'?monday(t):per==='month'?t.slice(0,8)+'01':'';
 const L=P.filter(p=>!from||ymd(p.at)>=from);
 // each step implies the ones before it (someone who worked a day was contacted even if nobody logged it)
 const lvl=p=>p.active7?5:p.started?4:p.attended?3:p.booked?2:p.contacted?1:0;
 return STEPS.map(([k,l],i)=>({k,l,n:L.filter(p=>lvl(p)>=i).length}))}
function sources(P){const ctx={roles:roles(),drivers:drivers()},o={};
 P.forEach(p=>{const l=srcLabel(p.ref,ctx),r=o[l]||(o[l]={label:l,ref:p.ref,apps:0,contacted:0,started:0,active30:0});r.apps++;if(p.contacted||p.started)r.contacted++;if(p.started)r.started++;if(p.active30)r.active30++});
 return Object.values(o).sort((a,b)=>b.started-a.started||b.apps-a.apps||a.label.localeCompare(b.label))}

// ---------- 1. calendar + texts ----------
function icsHref(name,phone,slot){const[y,mo,d]=slot.date.split('-').map(Number),[h,m]=slot.time.split(':').map(Number),st=Date.UTC(y,mo-1,d,h+7,m),en=st+30*6e4,f=x=>new Date(x).toISOString().replace(/[-:]/g,'').slice(0,15)+'Z';
 const ph=isPhone(slot.place),cl=s=>String(s||'').replace(/[\r\n,;\\]/g,' ');
 return'data:text/calendar;charset=utf-8,'+encodeURIComponent(['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//DA Logistics//Hiring//EN','BEGIN:VEVENT','UID:'+cl(slot.id||'s')+'-'+f(st)+'-'+dig(phone)+'@dalogistics','DTSTAMP:'+f(Date.now()),'DTSTART:'+f(st),'DTEND:'+f(en),
  'SUMMARY:'+cl('Orientation: '+name),ph?'DESCRIPTION:'+cl('Phone call · '+phone):'LOCATION:'+cl(slot.place),...(ph?[]:['DESCRIPTION:'+cl('Phone '+phone)]),'BEGIN:VALARM','TRIGGER:-PT30M','ACTION:DISPLAY','DESCRIPTION:Orientation in 30 minutes','END:VALARM','END:VEVENT','END:VCALENDAR'].join('\r\n'))}
const smsHref=(nums,body)=>{const L=[].concat(nums).map(dig).filter(x=>x.length===10);if(L.length>1&&/iPhone|iPad|iPod|Macintosh/.test(navigator.userAgent))return'sms://open?addresses='+L.join(',')+'&body='+encodeURIComponent(body);return'sms:'+L.join(',')+'?&body='+encodeURIComponent(body)};
const T={
 hello:p=>`Hi ${first(p.name)}, this is D.A. Logistics about your driver application. Do you have a few minutes to talk today? — ${PHONE_DA}`,
 remind:p=>`Hi ${first(p.name)}, reminder from D.A. Logistics: your orientation is ${dayNice(p.slot.date)} at ${hm12(p.slot.time)}${isPhone(p.slot.place)?' by phone. We\'ll call you at this number.':' at '+p.slot.place+'.'} Reply YES to confirm. — ${PHONE_DA}`,
 // same words as hr.js / hrdash no-thanks
 noThx:p=>`Hi ${first(p.name)}, this is D.A. Logistics. Thank you for applying and for your time. We've decided to move forward with other applicants right now, but we wish you the best!`,
 group:()=>`Hi! It's D.A. Logistics. We have routes open now. Reply YES if you still want to drive with us and we'll get you started. — ${PHONE_DA}`};
const nav=href=>{const a=document.createElement('a');a.href=href;a.style.display='none';document.body.appendChild(a);a.click();a.remove()};

// ---------- writes ----------
async function mergeH(p,v){if(ro()){toast('View only');return false}const id=p.hid||p.id,old=X.hiring[id]||{},nv={id,...v,updatedAt:Date.now(),by:who()};
 X.hiring[id]={...old,...nv};const ok=await io().merge('hiring/'+id,nv);if(!ok){X.hiring[id]=old;toast("Couldn't save. Check your connection.")}paint();return ok}
async function contacted(p,via){const h=X.hiring[p.hid]||{},now=Date.now(),log=(Array.isArray(h.contacts)?h.contacts:[]).slice(-19).concat([{at:now,via,by:who()}]);
 const v={contactedAt:now,contactVia:via,contacts:log};if(rank(h.stage)<1&&h.stage!=='rejected')v.stage='called';if(!h.calledAt&&via==='call')v.calledAt=now;
 if(await mergeH(p,v))toast(first(p.name)+' marked contacted ('+(via==='call'?'called':'texted')+') at '+clock(now))}
async function reject(p){const h=X.hiring[p.hid]||{},why=('Not eligible: '+p.e.no.join(', ')).slice(0,120),now=Date.now();
 const v={stage:'rejected',rejectedFrom:h.stage&&h.stage!=='rejected'?h.stage:'applied',rejectedAt:now,reason:why};if(p.phone)v.noThanksAt=now;
 if(await mergeH(p,v)){toast(first(p.name)+' moved to Rejected · Undo is in the Rejected list');if(p.phone)nav(smsHref(p.phone,T.noThx(p)))}}
async function waitlist(p,on){if(await mergeH(p,{waitlist:on?{at:Date.now(),by:who()}:null}))toast(on?first(p.name)+' added to the waitlist':first(p.name)+' taken off the waitlist')}
async function saveSlot(){if(ro()){toast('View only');return}const g=i=>(M.el.querySelector('#'+i)||{}).value||'';
 const date=g('hxSD'),time=g('hxST'),place=(g('hxSP').trim()||'Phone call').slice(0,120),cap=Math.max(1,Math.min(20,parseInt(g('hxSC'),10)||1));
 if(!/^\d{4}-\d\d-\d\d$/.test(date)||!/^\d\d:\d\d$/.test(time)){toast('Pick a date and time');return}if(date<today()){toast('Pick today or a later day');return}
 try{localStorage.setItem('hx:place',place)}catch(e){}
 const id='s'+Date.now().toString(36)+Math.random().toString(36).slice(2,6),v={date,time,place,cap,count:0,open:true,at:Date.now()};X.slots[id]={id,...v};
 if(await io().set('slots/'+id,v)){slotForm=false;toast('Slot added. Applicants can book it now.')}else{delete X.slots[id];toast("Couldn't save the slot")}paint()}
async function slotOpen(id,on){if(ro()){toast('View only');return}const s=X.slots[id];if(!s)return;s.open=on;if(!await io().merge('slots/'+id,{open:on}))toast("Couldn't save");paint()}
async function slotDel(id){if(ro()){toast('View only');return}const s=X.slots[id];if(!s||+s.count>0)return;delete X.slots[id];if(!await io().del('slots/'+id)){X.slots[id]=s;toast("Couldn't delete")}else toast('Slot deleted');paint()}
async function attend(bid,yes){if(ro()){toast('View only');return}const b=X.bookings[bid];if(!b)return;const v={attended:yes,attAt:Date.now(),attBy:who()};Object.assign(b,v);
 if(!await io().merge('bookings/'+bid,v)){toast("Couldn't save");return paint()}
 const p=people().find(x=>x.id===b.appId);if(p){const h=X.hiring[p.hid]||{};if(yes&&rank(h.stage)<2&&h.stage!=='rejected')await mergeH(p,{stage:'interview'});else if(!yes)await mergeH(p,{noShows:(+h.noShows||0)+1})}
 toast(yes?'Marked attended ✓':'No-show logged');paint()}
async function cancelSeat(bid){if(ro()){toast('View only');return}const b=X.bookings[bid];if(!b)return;const s=X.slots[b.slot];
 const ok=await io().del('bookings/'+bid);if(!ok){toast("Couldn't cancel");return}await io().del('bookings/app_'+b.appId);
 if(s)await io().merge('slots/'+b.slot,{count:Math.max(0,(+s.count||1)-1)});delete X.bookings[bid];delete X.bookings['app_'+b.appId];toast('Booking canceled. The seat is open again.');paint()}

// ---------- CEO side: publish first/last worked day per driver id for the HR dashboard ----------
function ceoWork(){const DA=window.DA;if(!DA||!DA.S)return{};const S=DA.S,by={};(S.drivers||[]).forEach(d=>{if(d&&d.name)by[d.name]=d.id});const o={};
 (S.deliveries||[]).forEach(r=>{const id=r&&by[r.driver];if(!id||!/^\d{4}-\d\d-\d\d$/.test(r.date||'')||!(+r.packages>0||r.packages==null))return;const w=o[id]||(o[id]={f:r.date,l:r.date});if(r.date<w.f)w.f=r.date;if(r.date>w.l)w.l=r.date});return o}
function publish(){const DA=window.DA;if(!DA||!DA.S||!DA.S.loaded||!DA.merge||M&&M.io.side!=='ceo')return;if(Date.now()-lastPub<3*6e4)return;
 const w=ceoWork(),j=JSON.stringify(w);if(j===lastPubJson)return;lastPub=Date.now();Promise.resolve(DA.setDoc?DA.setDoc('hrstats/hiring',{work:w,at:Date.now()}):DA.merge('hrstats/hiring',{work:w,at:Date.now()})).then(()=>{lastPubJson=j},()=>{})}

// ---------- render ----------
const css=`
.hx{margin:12px 0;border-color:rgba(212,175,55,.45);background:radial-gradient(130% 120% at 100% 0,rgba(212,175,55,.10),rgba(212,175,55,0) 55%),var(--card,#141210)}
.hx h3{margin:0;display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.hx .hxsub{color:var(--soft);font-size:13.5px;margin:4px 0 8px}
.hxtabs{display:flex;gap:6px;overflow-x:auto;padding:2px 0 8px;margin:4px 0 6px;scrollbar-width:none}.hxtabs::-webkit-scrollbar{display:none}
.hxtabs button{flex:0 0 auto;min-height:40px;border:1px solid var(--line);background:transparent;color:var(--ink);border-radius:99px;padding:8px 13px;font:600 13px/1 Inter,sans-serif;cursor:pointer;transition:background .2s,transform .1s}
.hxtabs button:active{transform:scale(.96)}.hxtabs button[aria-selected="true"]{background:var(--gold);border-color:var(--gold);color:#0b0b0b}
.hxtabs b{display:inline-block;margin-left:5px;min-width:18px;padding:2px 5px;border-radius:99px;background:#ff8a80;color:#0b0b0b;font-size:11px}
.hxchips{display:flex;gap:6px;flex-wrap:wrap;margin:0 0 8px}.hxchips button{min-height:36px;border:1px solid var(--line);background:transparent;color:var(--soft);border-radius:99px;padding:6px 11px;font:600 12px/1 Inter,sans-serif;cursor:pointer}
.hxchips button[aria-pressed="true"]{color:var(--gold);border-color:var(--gold)}
.hxr{border:1px solid var(--line);border-radius:14px;padding:11px;margin:8px 0 0;background:#12110e}
.hxr.hot{border-color:rgba(255,138,128,.75);box-shadow:inset 3px 0 0 #ff8a80}
.hxr.rdy{border-color:rgba(143,227,168,.5)}
.hxtop{display:flex;align-items:flex-start;gap:8px;justify-content:space-between;flex-wrap:wrap}
.hxtop strong{font-size:15px;display:block}.hxtop small{color:var(--soft);font-size:12.5px;display:block;margin-top:2px}
.hxb{display:inline-flex;align-items:center;gap:4px;font:700 11.5px/1 Inter,sans-serif;padding:5px 8px;border-radius:99px;border:1px solid var(--line);white-space:nowrap;color:var(--soft)}
.hxb.ok{color:#9fe0b2;border-color:#2e5b3d;background:#132318}.hxb.miss{color:#f0c674;border-color:rgba(240,198,116,.5)}
.hxb.no{color:#ff8a80;border-color:rgba(255,138,128,.55)}.hxb.hot{color:#0b0b0b;background:#ff8a80;border-color:#ff8a80}
.hxb.src{color:#7fe7ff;border-color:rgba(127,231,255,.35)}.hxb.wl{color:var(--gold);border-color:rgba(212,175,55,.55)}
.hxbs{display:flex;gap:5px;flex-wrap:wrap;margin-top:7px}
.hxbtns{display:flex;flex-wrap:wrap;gap:6px;margin-top:9px}.hxbtns .btn{margin:0;text-decoration:none;display:inline-flex;align-items:center;justify-content:center}
.hxbad{color:#ff8a80!important;border-color:rgba(255,138,128,.5)!important}
.hxdone{color:#9fe0b2;font-size:12.5px;margin-top:6px}
.hxform{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:8px 0;padding:10px;border:1px solid rgba(212,175,55,.35);border-radius:12px;background:rgba(212,175,55,.05)}
.hxform label{margin:0;font-size:12px;display:block}.hxform input{width:100%;box-sizing:border-box;margin-top:3px}.hxform .full{grid-column:1/-1}
.hxslot{display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;padding:10px 0;border-top:1px solid var(--line)}.hxslot:first-child{border-top:0}
.hxslot small{color:var(--soft);display:block}.hxslot.off{opacity:.6}
.hxseat{font:700 13px/1 'Space Grotesk',sans-serif;color:var(--gold)}
.hxtbl{width:100%;border-collapse:collapse;font-size:13.5px;margin-top:4px}.hxtbl th,.hxtbl td{padding:8px 6px;border-top:1px solid var(--line);text-align:right;font-variant-numeric:tabular-nums}
.hxtbl th:first-child,.hxtbl td:first-child{text-align:left}.hxtbl thead th{border-top:0;color:var(--soft);font-weight:600;font-size:12px}
.hxtw{overflow-x:auto}
.hxf{margin-top:6px}.hxfr{display:grid;grid-template-columns:minmax(92px,32%) 1fr;gap:8px;align-items:center;margin:7px 0}
.hxfr .lb{font-size:13px;line-height:1.2}.hxfr .tr{position:relative;height:30px;border-radius:8px;background:rgba(255,255,255,.05);overflow:hidden}
.hxfr .tr i{position:absolute;inset:0 auto 0 0;background:linear-gradient(90deg,#c9a227,#f3d77a);border-radius:8px;min-width:2px}
.hxfr .tr span{position:absolute;left:8px;top:50%;transform:translateY(-50%);font:700 13px/1 'Space Grotesk',sans-serif;color:#0b0b0b;text-shadow:0 0 2px rgba(243,215,122,.6)}
.hxfr .tr span.out{color:var(--ink);text-shadow:none}
.hxdrop{grid-column:2;font-size:12px;color:#ffb37a;margin:-4px 0 0}
.hxempty{color:var(--soft);font-size:13.5px;margin:8px 0}
.hxurl{display:flex;gap:6px;align-items:center;justify-content:space-between;padding:7px 0;border-top:1px solid var(--line);font-size:12.5px;word-break:break-all}
.hxdeco{margin:5px 0 0;display:flex;gap:4px;flex-wrap:wrap}
@media (prefers-reduced-motion:reduce){.hxtabs button{transition:none}}
`;
function addCss(){if(document.getElementById('hxCss'))return;const s=document.createElement('style');s.id='hxCss';s.textContent=css;document.head.appendChild(s)}
const btn=(attr,label,cls)=>`<button type="button" class="btn sm${cls?' '+cls:' ghost'}" ${attr}>${label}</button>`;
const link=(href,label,cls,extra)=>`<a class="btn sm ${cls||'ghost'}" href="${esc(href)}"${extra||''}>${label}</a>`;
const waitTxt=m=>m<60?m+' min':Math.floor(m/60)+'h '+(m%60?m%60+'m':'');
function badges(p){const ctx={roles:roles(),drivers:drivers()};return(p.hot?`<span class="hxb hot">⚠ Contact now · waiting ${esc(waitTxt(p.wait))}</span>`:'')+
 (p.e.ready?'<span class="hxb ok">✓ Ready</span>':`<span class="hxb ${p.e.notEligible?'no':'miss'}">${p.e.notEligible?'Not eligible: '+esc(p.e.no.join(', ')):'Missing: '+esc(p.e.miss.join(', '))}</span>`)+
 (p.wl?'<span class="hxb wl">Waitlist</span>':'')+`<span class="hxb src">${esc(srcLabel(p.ref,ctx))}</span>`}
function rowNew(p){const h=p.h,last=Array.isArray(h.contacts)&&h.contacts.length?h.contacts[h.contacts.length-1]:null,ago=Math.round((Date.now()-p.at)/36e5);
 return`<div class="hxr${p.hot?' hot':p.e.ready?' rdy':''}" data-hxrow="${esc(p.id)}"><div class="hxtop"><div><strong>${esc(p.name)}</strong><small>Applied ${ago<1?'just now':ago<24?ago+'h ago':Math.round(ago/24)===1?'1 day ago':Math.round(ago/24)+' days ago'}${p.e.zip?' · ZIP '+esc(p.e.zip):''}${p.phone?' · '+esc(p.phone):''}</small></div></div>
 <div class="hxbs">${badges(p)}</div>
 ${last?`<div class="hxdone">✓ Contacted ${esc(dayNice(ymd(last.at)).toLowerCase()==='today'?'today':dayNice(ymd(last.at)))} ${esc(clock(last.at))} by ${last.via==='call'?'call':'text'}${(h.contacts||[]).length>1?' · '+h.contacts.length+' times':''}</div>`:''}
 <div class="hxbtns">${p.phone?link('tel:'+dig(p.phone),'Call')+link(smsHref(p.phone,T.hello(p)),'Text'):''}${btn(`data-hxc="${esc(p.id)}|text"`,'Texted ✓',p.hot?'':'ghost')}${btn(`data-hxc="${esc(p.id)}|call"`,'Called ✓')}
 ${btn(`data-hxwl="${esc(p.id)}"`,p.wl?'Off waitlist':'Waitlist')}
 ${p.e.notEligible?btn(`data-hxno="${esc(p.id)}"`,sure==='no:'+p.id?'Tap again: reject'+(p.phone?' + text':''):'✕ No thanks'+(p.phone?' text':''),'ghost hxbad'):''}</div></div>`}
function paneNew(P){let L=P.filter(p=>!p.rj&&p.at>Date.now()-30*DAY&&rank(p.h.stage)<=2&&!p.wl&&!(p.d&&['Trial','Active'].includes(p.d.status)));
 const n={hot:L.filter(p=>p.hot).length,ready:L.filter(p=>p.e.ready).length,no:L.filter(p=>p.e.notEligible).length};
 if(filt==='hot')L=L.filter(p=>p.hot);else if(filt==='ready')L=L.filter(p=>p.e.ready);else if(filt==='no')L=L.filter(p=>p.e.notEligible);
 L.sort((a,b)=>(b.e.ready-a.e.ready)||(a.e.notEligible-b.e.notEligible)||(b.hot-a.hot)||(b.at-a.at));
 return`<div class="hxchips" role="group" aria-label="Filter applicants">${[['','All'],['hot','Contact now ('+n.hot+')'],['ready','Ready ('+n.ready+')'],['no','Not eligible ('+n.no+')']].map(([k,l])=>`<button type="button" data-hxf="${k}" aria-pressed="${filt===k}">${l}</button>`).join('')}</div>
 ${L.map(rowNew).join('')||'<p class="hxempty">No new applicants here. New ones show up the moment they apply.</p>'}`}
function paneOrient(P){const t=today(),S=Object.values(X.slots).filter(s=>s&&s.date>=t).sort((a,b)=>(a.date+a.time).localeCompare(b.date+b.time));
 const byApp={};P.forEach(p=>byApp[p.id]=p);
 const seats=Object.values(X.bookings).filter(b=>b&&!/^app_/.test(b.id)&&X.slots[b.slot]&&X.slots[b.slot].date>=addD(t,-1)).map(b=>({b,s:X.slots[b.slot],p:byApp[b.appId]})).filter(x=>x.p).sort((a,b)=>(a.s.date+a.s.time).localeCompare(b.s.date+b.s.time));
 const dp=(()=>{try{return localStorage.getItem('hx:place')||''}catch(e){return''}})();
 return`<div class="hxtop"><b>Booked orientations</b>${btn('data-hxsf="1"',slotForm?'Close':'+ Add a slot','')}</div>
 ${slotForm?`<div class="hxform"><label>Date<input type="date" id="hxSD" value="${esc(addD(t,1))}" min="${esc(t)}"></label><label>Time<input type="time" id="hxST" value="10:00" step="900"></label>
  <label class="full">Place (or "Phone call")<input id="hxSP" maxlength="120" list="hxPL" value="${esc(dp||'Phone call')}"><datalist id="hxPL"><option value="Phone call">${dp&&!isPhone(dp)?`<option value="${esc(dp)}">`:''}</datalist></label>
  <label>Seats<input type="number" id="hxSC" min="1" max="20" value="4" inputmode="numeric"></label><div style="display:flex;align-items:end">${btn('data-hxss="1"','Save slot','')}</div></div>`:''}
 ${seats.map(({b,s,p})=>{const past=s.date<t;return`<div class="hxr${b.attended===true?' rdy':''}" data-hxbk="${esc(b.id)}"><div class="hxtop"><div><strong>${esc(p.name)}</strong><small>${esc(dayNice(s.date))} · ${esc(hm12(s.time))} · ${esc(isPhone(s.place)?'Phone call':s.place)}</small></div>
  ${b.attended===true?'<span class="hxb ok">Attended</span>':b.attended===false?'<span class="hxb no">No-show</span>':s.date===t?'<span class="hxb hot">Today</span>':''}</div>
  <div class="hxbtns">${link(icsHref(p.name,p.phone,s),'📅 Add to calendar','ghost',` download="orientation-${esc(first(p.name).toLowerCase())}.ics"`)}${p.phone&&!past?link(smsHref(p.phone,T.remind({...p,slot:s})),'Reminder text'):''}
  ${b.attended==null?btn(`data-hxat="${esc(b.id)}|1"`,'Attended ✓','')+btn(`data-hxat="${esc(b.id)}|0"`,'No-show'):''}${!past&&b.attended==null?btn(`data-hxcx="${esc(b.id)}"`,sure==='cx:'+b.id?'Tap again to cancel':'Cancel booking','ghost hxbad'):''}</div></div>`}).join('')||'<p class="hxempty">No bookings yet. Applicants pick a slot right after they apply.</p>'}
 <div style="margin-top:12px"><b>Open slots</b>${S.map(s=>`<div class="hxslot${s.open?'':' off'}"><span><b>${esc(dayNice(s.date))} · ${esc(hm12(s.time))}</b><small>${esc(isPhone(s.place)?'Phone call':s.place)}${s.open?'':' · closed to booking'}</small></span>
  <span class="hxbtns" style="margin:0"><span class="hxseat" aria-label="${+s.count||0} of ${+s.cap||0} seats booked">${+s.count||0}/${+s.cap||0}</span>${btn(`data-hxso="${esc(s.id)}|${s.open?0:1}"`,s.open?'Close':'Reopen')}${!(+s.count)?btn(`data-hxsd="${esc(s.id)}"`,sure==='sd:'+s.id?'Tap again':'Delete','ghost hxbad'):''}</span></div>`).join('')||'<p class="hxempty">No upcoming slots. Add one so applicants can book.</p>'}</div>`}
function paneWait(P){const L=P.filter(p=>p.wl&&!p.rj).sort((a,b)=>(b.h.waitlist.at||0)-(a.h.waitlist.at||0)),nums=L.map(p=>p.phone).filter(x=>dig(x).length===10);
 return`<p class="hxsub">Good applicants to call back when routes open.</p>
 ${nums.length>1?`<div class="hxbtns">${link(smsHref(nums,T.group()),'💬 Text all '+nums.length+' (group)','')}<span class="hxsub" style="margin:6px 0 0">If your phone opens only one name, use the buttons below one by one.</span></div>`:''}
 ${L.map(p=>`<div class="hxr"><div class="hxtop"><div><strong>${esc(p.name)}</strong><small>On the waitlist since ${esc(dayNice(ymd(p.h.waitlist.at)))}${p.phone?' · '+esc(p.phone):''}</small></div></div><div class="hxbs">${badges(p)}</div>
 <div class="hxbtns">${p.phone?link(smsHref(p.phone,T.group()),'Text "routes open"')+link('tel:'+dig(p.phone),'Call'):''}${btn(`data-hxwl="${esc(p.id)}"`,'Off waitlist')}</div></div>`).join('')||'<p class="hxempty">Nobody on the waitlist. Tap Waitlist on an applicant to add them.</p>'}`}
function paneSrc(P){const R=sources(P),pc=(a,b)=>b?Math.round(a/b*100)+'%':'–';
 return`<p class="hxsub">Every application, by the link or code they used. "Started" = worked a first day. "30 days" = still working 30+ days after their first day.</p>
 <div class="hxtw"><table class="hxtbl"><thead><tr><th scope="col">Source</th><th scope="col">Applied</th><th scope="col">Contacted</th><th scope="col">Started</th><th scope="col">30 days</th></tr></thead><tbody>
 ${R.map(r=>`<tr><td>${esc(r.label)}</td><td>${r.apps}</td><td>${r.contacted}</td><td>${r.started} <small style="color:var(--soft)">${pc(r.started,r.apps)}</small></td><td>${r.active30}</td></tr>`).join('')||'<tr><td colspan="5" class="hxempty">No applications yet</td></tr>'}</tbody></table></div>`}
function paneFun(P){const F=funnel(P,period),mx=Math.max(1,F[0].n);
 return`<div class="hxchips" role="group" aria-label="Time range">${[['week','This week'],['month','This month'],['all','All time']].map(([k,l])=>`<button type="button" data-hxp="${k}" aria-pressed="${period===k}">${l}</button>`).join('')}</div>
 <div class="hxf" role="img" aria-label="${esc(F.map(s=>s.l+' '+s.n).join(', '))}">${F.map((s,i)=>{const w=s.n/mx*100,prev=i?F[i-1].n:0,drop=i&&prev?Math.round((prev-s.n)/prev*100):null;
  return`<div class="hxfr" data-hxstep="${s.k}"><span class="lb">${esc(s.l)}</span><span class="tr"><i style="width:${w}%"></i><span class="${w<22?'out':''}" style="${w<22?'left:calc('+w+'% + 8px)':''}">${s.n}${i?' · '+(F[0].n?Math.round(s.n/F[0].n*100):0)+'%':''}</span></span>${drop!=null&&drop>0?`<p class="hxdrop">▼ ${drop}% dropped from the step before (${prev-s.n} ${prev-s.n===1?'person':'people'})</p>`:''}</div>`}).join('')}</div>
 <p class="hxsub" style="margin-top:10px">Counted by application date. Percent next to each bar = share of everyone who applied.</p>`}
function paint(){if(paintQ)return;paintQ=requestAnimationFrame(()=>{paintQ=0;try{paintNow()}catch(e){console.error('hirex',e)}})}
function paintNow(){if(!M)return;const host=M.io.host&&M.io.host();if(!host)return;addCss();
 let el=M.el;if(!el||!el.isConnected){el=M.el=document.getElementById('hxPanel')||document.createElement('div');el.id='hxPanel';el.className='card hx'}
 if(M.io.place)M.io.place(el,host);else if(el.parentNode!==host)host.appendChild(el);
 if(el.contains(document.activeElement)&&/INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName))return;
 const P=people(),hot=P.filter(p=>p.hot).length,today0=today(),bt=Object.values(X.bookings).filter(b=>!/^app_/.test(b.id)&&X.slots[b.slot]&&X.slots[b.slot].date===today0).length,wl=P.filter(p=>p.wl&&!p.rj).length;
 const tabs=[['new','New applicants',hot],['orient','Orientation',bt],['wait','Waitlist',0,wl],['src','Sources'],['fun','Drop-off']];
 const body=tab==='orient'?paneOrient(P):tab==='wait'?paneWait(P):tab==='src'?paneSrc(P):tab==='fun'?paneFun(P):paneNew(P);
 const html=`<h3>Hiring helper${hot?` <span class="hxb hot">${hot} to contact now</span>`:''}</h3>
 <p class="hxsub">${P.filter(p=>!p.rj&&p.e.ready&&rank(p.h.stage)<=2&&p.at>Date.now()-30*DAY).length} ready · reach new applicants within 2 hours (7am–9pm).</p>
 <div class="hxtabs" role="tablist" aria-label="Hiring helper">${tabs.map(([k,l,b,c])=>`<button type="button" role="tab" data-hxt="${k}" aria-selected="${tab===k}">${l}${c?' ('+c+')':''}${b?`<b>${b}</b>`:''}</button>`).join('')}</div><div role="tabpanel">${body}</div>`;
 if(el._h!==html){el.innerHTML=html;el._h=html}
 decorate(P)}
// Small badges on the existing hiring boards (hr.js cards in the CEO app, hList rows in hrdash) so Ready/Contact-now shows there too.
function decorate(P){const C=document.querySelectorAll('[data-hrcard],#hList [data-open]');if(!C.length||!M)return;P=P||people();const by={};P.forEach(p=>{by[p.id]=p;if(p.hid)by[p.hid]=p});
 C.forEach(c=>{const id=c.dataset.hrcard||c.dataset.open,p=by[id];let x=c.querySelector(':scope .hxdeco');
  if(!p||p.rj){if(x)x.remove();return}
  const h=(p.hot?`<span class="hxb hot">Contact now</span>`:'')+(p.e.ready?'<span class="hxb ok">Ready</span>':`<span class="hxb ${p.e.notEligible?'no':'miss'}">${p.e.notEligible?'Not eligible':'Missing: '+esc(p.e.miss.join(', '))}</span>`)+(p.wl?'<span class="hxb wl">Waitlist</span>':'');
  if(!x){x=document.createElement('span');x.className='hxdeco';const t=c.querySelector('.grow')||c;t.appendChild(x)}if(x._h!==h){x.innerHTML=h;x._h=h}})}

// ---------- alerts ----------
function alerts(){try{if(!M)return[];const P=people(),out=[],H=P.filter(p=>p.hot).sort((a,b)=>b.wait-a.wait),t=today();
 if(H.length>3)out.push({cat:'Drivers',hot:true,html:`<strong>${H.length} applicants waiting over 2 hours</strong> for a first call or text (longest ${esc(waitTxt(H[0].wait))}). <a href="#apps">Contact now</a>`});
 else H.forEach(p=>out.push({cat:'Drivers',hot:true,html:`<strong>Contact now:</strong> ${esc(p.name)} applied and has waited ${esc(waitTxt(p.wait))} (business hours). <a href="#apps">Hiring helper</a>`}));
 Object.values(X.bookings).filter(b=>!/^app_/.test(b.id)&&b.attended==null&&X.slots[b.slot]&&X.slots[b.slot].date===t).forEach(b=>{const p=P.find(x=>x.id===b.appId),s=X.slots[b.slot];if(p)out.push({cat:'Drivers',hot:true,html:`<strong>Orientation today:</strong> ${esc(p.name)} at ${esc(hm12(s.time))}${isPhone(s.place)?' (phone call)':' · '+esc(s.place)}. <a href="#apps">Hiring helper</a>`})});
 return out}catch(e){console.error('hirex alerts',e);return[]}}

// ---------- events ----------
document.addEventListener('click',e=>{const t=e.target.closest('[data-hxt],[data-hxf],[data-hxp],[data-hxc],[data-hxwl],[data-hxno],[data-hxsf],[data-hxss],[data-hxso],[data-hxsd],[data-hxat],[data-hxcx]');if(!t||!M||!M.el||!M.el.contains(t))return;
 const d=t.dataset,P=()=>people(),pf=id=>P().find(p=>p.id===id);
 const twice=(k,fn)=>{if(sure!==k){sure=k;paint();setTimeout(()=>{if(sure===k){sure='';paint()}},4000);return}sure='';fn()};
 if(d.hxt){tab=d.hxt;sure='';return paint()}
 if(d.hxf!=null){filt=d.hxf;return paint()}
 if(d.hxp){period=d.hxp;return paint()}
 if(d.hxc){const[id,via]=d.hxc.split('|'),p=pf(id);if(p)contacted(p,via);return}
 if(d.hxwl){const p=pf(d.hxwl);if(p)waitlist(p,!p.wl);return}
 if(d.hxno){const p=pf(d.hxno);if(!p)return;if(ro())return toast('View only');return twice('no:'+p.id,()=>reject(p))}
 if(d.hxsf){slotForm=!slotForm;paint();setTimeout(()=>{const i=document.getElementById('hxSD');if(i)i.focus()},40);return}
 if(d.hxss){if(document.activeElement)document.activeElement.blur();return saveSlot()}
 if(d.hxso){const[id,on]=d.hxso.split('|');return slotOpen(id,on==='1')}
 if(d.hxsd){return twice('sd:'+d.hxsd,()=>slotDel(d.hxsd))}
 if(d.hxat){const[id,y]=d.hxat.split('|');return attend(id,y==='1')}
 if(d.hxcx){return twice('cx:'+d.hxcx,()=>cancelSeat(d.hxcx))}});

// ---------- mount ----------
const toMap=L=>{const o={};(L||[]).forEach(x=>{if(x&&x.id)o[x.id]=x});return o};
function mount(o){if(!o||!o.watch)throw new Error('DA_HIREX.mount needs io.watch');
 if(M&&M.io===o)return M;unsubs.forEach(f=>{try{typeof f==='function'&&f()}catch(e){}});unsubs=[];
 M={io:o,el:null};const w=(c,f)=>{try{unsubs.push(o.watch(c,L=>{f(L||[]);paint();try{o.changed&&o.changed()}catch(e){}},()=>{}))}catch(e){console.error('hirex watch',c,e)}};
 w('hiring',L=>X.hiring=toMap(L));w('slots',L=>X.slots=toMap(L));w('bookings',L=>X.bookings=toMap(L));
 if(!o.apps)w('applications',L=>X.apps=L);if(!o.drivers)w('drivers',L=>X.drivers=L);
 if(!o.work)w('hrstats',L=>{const h=(L||[]).find(x=>x.id==='hiring');X.work=(h&&h.work)||{}});
 clearInterval(tick);tick=setInterval(()=>{paint();try{o.changed&&o.changed()}catch(e){}},60000);
 if(!mo){mo=new MutationObserver(()=>{if(mo._q)return;mo._q=requestAnimationFrame(()=>{mo._q=0;try{decorate()}catch(e){}})});mo.observe(document.body,{childList:true,subtree:true})}
 paint();return M}

// CEO app: mount automatically on the Applications page through window.DA.
function ceoIO(){const DA=window.DA,b=p=>Promise.resolve(p).then(r=>r!==false,()=>false);return{side:'ceo',
 watch:(c,cb,er)=>DA.watch(c,cb,er),merge:(p,v)=>b(DA.merge(p,v)),set:(p,v)=>b(DA.setDoc?DA.setDoc(p,v):DA.save(p,v)),del:p=>b(DA.delDoc?DA.delDoc(p):DA.del(p)),
 toast:t=>DA.toast(t),who:()=>(DA.user&&DA.user.email)||'',ro:()=>document.body.classList.contains('viewas'),
 apps:()=>DA.S.applications||[],drivers:()=>DA.S.drivers||[],roles:()=>DA.S.roles||[],work:ceoWork,changed:()=>{try{DA.alertsRefresh&&DA.alertsRefresh()}catch(e){}},
 host:()=>document.querySelector('section[data-view="apps"]'),
 place:(el,sec)=>{const a=document.getElementById('hrBoard')||document.getElementById('hiReady');if(a&&a.parentNode===sec){if(a.nextSibling!==el)a.after(el)}else if(el.parentNode!==sec){const box=document.getElementById('appBox');box&&box.parentNode===sec?sec.insertBefore(el,box):sec.appendChild(el)}}}}
function ceoRender(view){try{const DA=window.DA;if(!DA||!DA.S||!DA.S.loaded||!DA.watch)return;if(!M)mount(ceoIO());publish();if(view==='apps')paint()}catch(e){console.error('hirex',e)}}
if(!/hrdash\.html$/.test(location.pathname)){(window.DA_RENDER=window.DA_RENDER||[]).push(ceoRender);(window.DA_ALERTS=window.DA_ALERTS||[]).push(alerts)}

window.DA_HIREX={contacted,mergeH,mount,alerts,people,funnel,sources,elig,bizMin,srcLabel,icsHref,smsHref,paint,ceoWork,_X:X,
 // per-source apply links for flyers/ads (?src= ≤20 chars, a-z 0-9 -)
 urls:(base)=>Object.keys(SRC).filter(k=>!['story','instagram','tiktok','qr'].includes(k)).map(k=>({src:k,label:SRC[k],url:(base||'https://dioamoree.github.io/da-logistics/apply.html')+'?src='+k}))};
})();

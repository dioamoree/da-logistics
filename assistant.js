// Ask D.A.: type (or say) what you need. "add 653 657 660 to Rudy", "how many failed deliveries this week", "how much to make 10k each".
// Free and offline: a rule-based parser, no AI service. Questions use the app's own math (DA.periodStats, DA.rowCalc, ledger) so the
// numbers match the dashboards. Actions always show a card listing exactly what will change; nothing is saved until Confirm, then Undo.
// window.DAASK = {open, close, ask(text,{voice}), parse(text), run(text) → result, history, clear}
(function(){'use strict';
if(window.DAASK)return;
const A=()=>window.DA,S=()=>window.DA.S;
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const $=s=>document.querySelector(s);
const money=n=>A().money(+n||0);
const money0=n=>money(n).replace(/\.00$/,'');
const num=n=>Math.round(+n||0).toLocaleString('en-US');
const pl=(n,w,p)=>num(n)+' '+(Math.round(n)===1?w:(p||w+'s'));
const today=()=>A().today(),addDays=(s,n)=>A().addDays(s,n);
const pd=s=>{const [y,m,d]=s.split('-').map(Number);return new Date(y,m-1,d)};
const ymd=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
const monday=s=>{const d=pd(s);d.setDate(d.getDate()-((d.getDay()+6)%7));return ymd(d)};
const nice=s=>{try{return A().nice(s)}catch(e){return s}};
const dim=s=>new Date(+s.slice(0,4),+s.slice(5,7),0).getDate();
const me=()=>{const u=A()&&A().user;return String((u&&u.email)||'').toLowerCase()};
const isBryan=()=>/bryan/i.test(me());
const myOwn=()=>isBryan()?'own:bryan':'own:konnor';
const OWN={'own:konnor':'Konnor Cleveland','own:bryan':'Bryan Corredor'};
const OWNROW="Konnor & Bryan";
const pk12=p=>{if(!p)return'';const [h,m]=String(p).split(':').map(Number);if(isNaN(h))return'';return (h%12||12)+(m?':'+String(m).padStart(2,'0'):'')+(h<12?' AM':' PM')};
function dName(id){if(!id)return'';if(OWN[id])return OWN[id];const d=(S().drivers||[]).find(x=>x.id===id);return d?d.name:'Unknown driver'}
const first=n=>String(n||'').split(' ')[0];
const dFirst=id=>first(dName(id))||'?';
const lev=(a,b)=>{if(a===b)return 0;if(Math.abs(a.length-b.length)>2)return 9;const v=[...Array(b.length+1).keys()];for(let i=1;i<=a.length;i++){let p=v[0];v[0]=i;for(let j=1;j<=b.length;j++){const t=v[j];v[j]=Math.min(v[j]+1,v[j-1]+1,p+(a[i-1]===b[j-1]?0:1));p=t}}return v[b.length]};

// ---------------------------------------------------------------- words
const TYPO={recieve:'receive',delivred:'delivered',deliverd:'delivered',delivred:'delivered',delieverd:'delivered',deliverys:'deliveries',deliveris:'deliveries',delivieries:'deliveries',
 faild:'failed',failded:'failed',fialed:'failed',failes:'fails',pakage:'package',packge:'package',pacakge:'package',pakages:'packages',packges:'packages',pacakges:'packages',pkgs:'packages',pkg:'package',pkgz:'packages',
 assing:'assign',asign:'assign',assgin:'assign',unasign:'unassign',unassing:'unassign',wharehouse:'warehouse',warehose:'warehouse',werehouse:'warehouse',
 revenu:'revenue',revnue:'revenue',proffit:'profit',profet:'profit',porfit:'profit',tommorow:'tomorrow',tomorow:'tomorrow',tommorrow:'tomorrow',tmrw:'tomorrow',tmr:'tomorrow',tmw:'tomorrow',
 yesterady:'yesterday',yestarday:'yesterday',yday:'yesterday',tdy:'today',tday:'today','2day':'today',thru:'through',throught:'through',wk:'week',mo:'month',mnth:'month',
 dirvers:'drivers',drivres:'drivers',drviers:'drivers',drvier:'driver',grabed:'grabbed',grab:'grab',scheduel:'schedule',schedual:'schedule',pikcup:'pickup',pick_up:'pickup',
 u:'you',ur:'your',r:'are',pls:'please',plz:'please',w:'with',wat:'what',wht:'what',hw:'how',hwo:'how',mutch:'much',muhc:'much',mony:'money',monye:'money',owes:'owe',ow:'owe',
 thousnd:'thousand',thousan:'thousand',grand:'thousand',failure:'failed',failures:'failed'};
const VOCAB=['add','give','assign','unassign','remove','take','put','load','hand','send','move','transfer','reassign','switch','mark','grabbed','pulled','picked','pickup','pickups',
 'where','status','find','lookup','track','locate','warehouse','copy','list','client','unassigned','assigned','failed','failing','delivered','deliveries','delivery','deliver','undelivered','undeliverable',
 'packages','package','numbers','number','today','tomorrow','yesterday','week','month','year','working','schedule','scheduled','driving','drivers','driver','revenue','profit','money','income',
 'earned','earning','earnings','payroll','payday','owe','goal','each','thousand','hundred','through','until','account','please','what','where','which','who','how','much','many','much','make',
 'help','undo','cancel','missing','missed','partner','partners','shift','crew','route','routes','total','tracking','handwritten','returned','return','returns','between','from','with','have',
 'does','take','need','needed','reach','hit','set','show','tell','count','top','best','most','leader','leaderboard','profits','expenses','costs','margin','average','pace','day','days','weekly','monthly','daily'];
const VSET=new Set(VOCAB);
const STOP=new Set(['a','an','the','to','for','from','of','on','in','at','and','or','by','is','are','was','were','be','been','it','its','this','that','these','those','them','him','her','his','their','our','we','us','you','your','do','did','does','done','has','have','had','can','could','would','will','should','shall','may','might','must','please','just','now','so','then','than','up','down','out','off','over','into','onto','as','all','any','some','no','not','yes','ok','okay','hey','hi','hello','yo','um','uh','like','also','too','very','get','got','give','go','going','with','without','about','what','whats','who','whos','where','wheres','when','how','much','many','which','there','here','if','else','more','less','left','right','still','yet','ever','again','back','new','old','same','other','another','one','ones','me','my','mine','myself','i','im','ive','id','let','lets','want','need','know','see','show','tell','put','add','pull','take','set','mark','make','made','did','didnt','dont','doesnt','isnt','wasnt','arent','havent','hasnt','cant','wont','number','numbers','package','packages','pkg','pkgs','today','tomorrow','yesterday','week','month','year','account','driver','drivers','list','last','next','this','past','each','per','every','way','thing','things','stuff','total','both','day','days','time','times','am','pm','morning','tonight','afternoon','evening','tracking','hand','send','load','assign','unassign','remove','move','grab','grabbed','pulled','picked','pickup','route','work','working','by','via','him','she','he','they','ask','could','okay','thanks','thank','sure']);
const FILLER=/\b(please|pls|plz|kindly|hey|hi|hello|yo|um+|uh+|okay|ok|real quick|quickly|can you|could you|would you|will you|i want you to|i need you to|go ahead and|lets|i want to|id like to)\b/g;

// Spoken / written numbers in a token list → digits ("six fifty three" 653, "five oh one" 501, "ten thousand" 10000, "a hundred" 100)
const W1={zero:0,oh:0,one:1,two:2,three:3,four:4,five:5,six:6,seven:7,eight:8,nine:9};
const WT={ten:10,eleven:11,twelve:12,thirteen:13,fourteen:14,fifteen:15,sixteen:16,seventeen:17,eighteen:18,nineteen:19};
const WX={twenty:20,thirty:30,forty:40,fourty:40,fifty:50,sixty:60,seventy:70,eighty:80,ninety:90};
const isW=w=>w in W1||w in WT||w in WX;
function readW(T,i){const w=T[i];if(!isW(w))return null;if(w==='oh'&&!(T[i+1] in W1))return null;let j=i,v=0;
 const small=k=>{const a=T[k];if(a in WX){const x=WX[a];if(T[k+1] in W1&&W1[T[k+1]]>0&&T[k+1]!=='oh')return{x:x+W1[T[k+1]],k:k+2};return{x,k:k+1}}if(a in WT)return{x:WT[a],k:k+1};if(a in W1)return{x:W1[a],k:k+1,d:1};return null};
 if(w in W1&&w!=='oh'&&T[i+1] in W1&&T[i+2]!=='hundred'&&T[i+2]!=='thousand'){let s='';while(j<T.length&&T[j] in W1&&s.length<6){s+=W1[T[j]];j++}if(T[j] in WX||T[j] in WT){const r=small(j);if(r){s+=String(r.x).padStart(2,'0');j=r.k}}return{v:+s,j}}
 const a=small(j);if(!a)return null;v=a.x;j=a.k;
 if(T[j]==='hundred'){v*=100;j++;let k=j;if(T[k]==='and')k++;const b=small(k);if(b){v+=b.x;j=b.k}}
 else if(v>=1&&v<100&&T[j]!=='thousand'){if(T[j]==='oh'&&T[j+1] in W1){v=v*100+W1[T[j+1]];j+=2}else if(T[j] in WX||T[j] in WT){const b=small(j);if(b){v=v*100+b.x;j=b.k}}}
 if(T[j]==='thousand'){v*=1000;j++;const r=readW(T,j);if(r&&r.v<1000){v+=r.v;j=r.j}}
 return{v,j}}
function wordsToDigits(T){const out=[];let i=0;while(i<T.length){const t=T[i];
  if((t==='a'||t==='one')&&(T[i+1]==='hundred'||T[i+1]==='thousand')){T[i]='1';continue}
  const r=readW(T,i);if(r){out.push(String(r.v));i=r.j;continue}
  if(/^\d+(\.\d+)?$/.test(t)&&T[i+1]==='thousand'){let v=+t*1000,j=i+2;const r2=readW(T,j);if(r2&&r2.v<1000){v+=r2.v;j=r2.j}out.push(String(v));i=j;continue}
  if(/^\d{1,2}$/.test(t)&&T[i+1]==='hundred'){let v=+t*100,j=i+2;if(T[j]==='and')j++;if(/^\d{1,2}$/.test(T[j]||'')){v+=+T[j];j++}else{const r2=readW(T,j);if(r2&&r2.v<100){v+=r2.v;j=r2.j}}out.push(String(v));i=j;continue}
  out.push(t);i++}
 return out}

// Driver name words, so the typo fixer leaves names alone
function nameWords(){const s=new Set(['konnor','connor','conner','bryan','brian']);(S().drivers||[]).forEach(d=>{String(d.name||'').toLowerCase().split(/[\s-]+/).forEach(w=>w&&s.add(w.replace(/[^a-z]/g,'')));['nick','nickname'].forEach(k=>d[k]&&String(d[k]).toLowerCase().split(/\s+/).forEach(w=>s.add(w)))});return s}
function norm(text){let s=String(text||'').toLowerCase().replace(/[’‘`]/g,"'").replace(/[“”]/g,'"')
  .replace(/\bwhat's\b/g,'what is').replace(/\bwho's\b/g,'who is').replace(/\bwhere's\b/g,'where is').replace(/\bhow's\b/g,'how is').replace(/\bwe're\b/g,'we are').replace(/\bdidn't\b/g,'didnt').replace(/\bdon't\b/g,'dont').replace(/\bcan't\b/g,'cant').replace(/\bwasn't\b/g,'wasnt').replace(/\bhaven't\b/g,'havent')
  .replace(/(\d),(\d{3})\b/g,'$1$2').replace(/(\d),(\d{3})\b/g,'$1$2').replace(/#\s*/g,' ').replace(/\$\s*/g,' $').replace(/[?!,;:()"]+/g,' ').replace(/\.(?!\d)/g,' ')
  .replace(/(\d)(k)\b/g,'$1 k').replace(/\b([a-z]+)'s\b/g,'$1').replace(/'/g,'');
 const names=nameWords();
 let T=s.split(/\s+/).filter(Boolean).map(t=>TYPO[t]||t);
 T=T.map(t=>{if(t.length<5||VSET.has(t)||names.has(t)||STOP.has(t)||/\d/.test(t))return t;let best=null,bd=9;for(const v of VOCAB){if(Math.abs(v.length-t.length)>2)continue;const d=lev(t,v);if(d<bd){bd=d;best=v}}return bd<=(t.length>=8?2:1)?best:t});
 T=wordsToDigits(T.join(' ').replace(FILLER,' ').split(/\s+/).filter(Boolean));
 return T.join(' ').replace(/\bk\b/g,'k').trim()}

// ---------------------------------------------------------------- dates
const MON=['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec'];
const WDAY=['sunday','monday','tuesday','wednesday','thursday','friday','saturday'];
function when(n,future){const t=today(),r=(from,to,label,src)=>({from,to,label,src,day:from===to?from:''});let m;
 if(m=n.match(/\b(\d{4})-(\d{2})-(\d{2})\b/)){const d=m[0];return r(d,d,'on '+nice(d),m[0])}
 if(m=n.match(/\b(?:on |for )?(?:the )?(jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.? (\d{1,2})(?:st|nd|rd|th)?\b/)){const mo=MON.indexOf(m[1].slice(0,3))+1;let y=+t.slice(0,4);let d=y+'-'+String(mo).padStart(2,'0')+'-'+String(+m[2]).padStart(2,'0');if(d>addDays(t,60))d=(y-1)+d.slice(4);return r(d,d,'on '+nice(d),m[0])}
 if(m=n.match(/\b(?:on |for )?(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/)){let y=m[3]?(m[3].length===2?2000+ +m[3]:+m[3]):+t.slice(0,4);const d=y+'-'+String(+m[1]).padStart(2,'0')+'-'+String(+m[2]).padStart(2,'0');return r(d,d,'on '+nice(d),m[0])}
 if(m=n.match(/\b(?:for |in )?(?:the )?(?:last|past|previous) (\d{1,3}) days?\b/)){const k=Math.max(1,Math.min(400,+m[1]));return r(addDays(t,-(k-1)),t,'in the last '+k+' days',m[0])}
 if(m=n.match(/\b(?:for |on )?(today|tonight|this morning|this afternoon|so far today|right now|now)\b/))return r(t,t,'today',m[0]);
 if(m=n.match(/\b(?:for |on )?tomorrow\b/)){const d=addDays(t,1);return r(d,d,'tomorrow',m[0])}
 if(m=n.match(/\b(?:for |on )?yesterday\b/)){const d=addDays(t,-1);return r(d,d,'yesterday',m[0])}
 if(m=n.match(/\b(?:for |in )?(?:the )?(last|past|previous) week\b/)){const w=addDays(monday(t),-7);return r(w,addDays(w,6),'last week',m[0])}
 if(m=n.match(/\b(?:for |in )?(?:the )?next week\b/)){const w=addDays(monday(t),7);return r(w,addDays(w,6),'next week',m[0])}
 if(m=n.match(/\b(?:for |in )?(?:this|the|current) week\b|\bweekly\b|\bso far this week\b/)){const w=monday(t);return r(w,addDays(w,6),'this week',m[0])}
 if(m=n.match(/\b(?:for |in )?(?:the )?(last|past|previous) month\b/)){const d=pd(t);d.setDate(1);d.setMonth(d.getMonth()-1);const f=ymd(d);return r(f,f.slice(0,7)+'-31','last month',m[0])}
 if(m=n.match(/\b(?:for |in )?(?:this|the|current) month\b|\bmonthly\b|\bso far this month\b/)){const f=t.slice(0,7)+'-01';return r(f,t.slice(0,7)+'-31','this month',m[0])}
 if(m=n.match(/\b(?:for |in )?(?:this|the) year\b/)){const f=t.slice(0,4)+'-01-01';return r(f,t.slice(0,4)+'-12-31','this year',m[0])}
 if(m=n.match(/\b(?:on |for |this |last |next )?(sunday|monday|tuesday|wednesday|thursday|friday|saturday)s?\b/)){const wd=WDAY.indexOf(m[1]),cur=pd(t).getDay(),pre=/^last /.test(m[0]),nxt=/^next /.test(m[0]);let diff=wd-cur;
  if(pre||(!future&&!nxt&&diff>0))diff-=7;if(nxt||(future&&diff<0))diff+=7;const d=addDays(t,diff);return r(d,d,diff===0?'today':'on '+WDAY[wd][0].toUpperCase()+WDAY[wd].slice(1)+' '+nice(d),m[0])}
 return null}

// ---------------------------------------------------------------- package numbers, tracking, money
function pkgNums(n){const T0=n.replace(/(\d)\s*[-–—]\s*(\d)/g,'$1 - $2').split(/\s+/),T=[];
 // speech splits numbers: "6 5 3" → 653, "6 53" → 653
 for(let i=0;i<T0.length;i++){const x=T0[i];if(/^\d$/.test(x)&&/^\d{2}$/.test(T0[i+1]||'')&&+T0[i+1]>=10){T.push(x+T0[i+1]);i++;continue}
  if(/^\d$/.test(x)&&/^\d$/.test(T0[i+1]||'')&&/^\d$/.test(T0[i+2]||'')){let s=x,j=i+1;while(/^\d$/.test(T0[j]||'')&&s.length<6){s+=T0[j];j++}T.push(s);i=j-1;continue}T.push(x)}
 const out=[],RG=new Set(['through','to','till','til','until','-','–','—','thru','dash']);
 for(let i=0;i<T.length;i++){if(!/^\d{1,6}$/.test(T[i]))continue;const a=+T[i];
  if(RG.has(T[i+1])&&/^\d{1,6}$/.test(T[i+2]||'')&&+T[i+2]>a&&+T[i+2]-a<=300){for(let k=a;k<=+T[i+2];k++)out.push(String(k));i+=2;continue}
  out.push(String(a))}
 return [...new Set(out)]}
const trackings=raw=>[...new Set((String(raw||'').toUpperCase().match(/\b[A-Z0-9]{6,40}\b/g)||[]).filter(t=>/\d/.test(t)&&(/[A-Z]/.test(t)?!/^\d+K$/.test(t):t.length>=10)))];
function moneyAmt(n){let m=n.match(/\$?(\d+(?:\.\d+)?)\s*k\b/);if(m)return +m[1]*1000;m=n.match(/\$(\d+(?:\.\d+)?)/);if(m)return +m[1];
 m=n.match(/\b(\d{3,7}(?:\.\d+)?)\b(?!\s*(?:packages?|a day|per day|drivers?))/);return m?+m[1]:0}

// ---------------------------------------------------------------- drivers (fuzzy)
const OWNER_WORDS={konnor:'own:konnor',connor:'own:konnor',conner:'own:konnor',bryan:'own:bryan',brian:'own:bryan',bryant:'own:bryan'};
function people(all){const L=(S().drivers||[]).filter(d=>all||(d.status!=='Inactive'&&d.status!=='Blacklisted')).map(d=>({id:d.id,name:d.name,status:d.status,parts:String(d.name||'').toLowerCase().split(/[\s-]+/).map(w=>w.replace(/[^a-z]/g,'')).filter(Boolean),nick:[d.nick,d.nickname].filter(Boolean).map(x=>String(x).toLowerCase())}));return L}
// → {id,name} | {amb:[...]} | {none:'word'} | null
function findDriver(words,o){o=o||{};const toks=words.filter(w=>w&&!/\d/.test(w)&&!STOP.has(w)&&!VSET.has(w)&&w.length>=2);
 if(o.allowMe&&words.some(w=>['me','myself','mine','my'].includes(w)))return{id:myOwn(),name:OWN[myOwn()],own:true};
 for(const w of toks)if(OWNER_WORDS[w]&&!(S().drivers||[]).some(d=>String(d.name).toLowerCase().split(/\s+/)[0]===w))return{id:OWNER_WORDS[w],name:OWN[OWNER_WORDS[w]],own:true};
 if(!toks.length)return null;
 const score=(p,all)=>{let s=0,hit=0;toks.forEach(w=>{let b=0;[...p.parts,...p.nick].forEach((q,qi)=>{const isLast=qi===p.parts.length-1&&qi>0;let v=0;if(q===w)v=3;else if(w.length>=4&&q.length>=4&&lev(w,q)<=(w.length>=7?2:1))v=2;else if(w.length>=3&&q.startsWith(w))v=1.5;if(v&&isLast)v+=.1;b=Math.max(b,v)});if(b){s+=b;hit++}});return s};
 const pool=people(o.all);let sc=pool.map(p=>({p,s:score(p)})).filter(x=>x.s>0).sort((a,b)=>b.s-a.s);
 if(!sc.length&&!o.all){sc=people(true).map(p=>({p,s:score(p)})).filter(x=>x.s>0).sort((a,b)=>b.s-a.s)}
 if(!sc.length){const cand=toks.filter(w=>w.length>=3&&!/^(and|the)$/.test(w));return cand.length?{none:cand[cand.length-1]}:null}
 const top=sc[0].s,ties=sc.filter(x=>x.s>=top-0.05);
 if(ties.length>1){const work=ties.filter(x=>x.p.status==='Active'||x.p.status==='Trial');if(work.length===1)return{id:work[0].p.id,name:work[0].p.name};return{amb:ties.map(x=>({id:x.p.id,name:x.p.name}))}}
 return{id:sc[0].p.id,name:sc[0].p.name}}

// ---------------------------------------------------------------- intents
const RX={
 help:/^(help|commands|examples|what can (you|i) (do|say|ask)|how does this work|\?)\b|^help\b|\bwhat can you do\b/,
 undo:/^(undo|undo that|undo it|take that back|reverse that|revert)$/,
 setgoal:/\bset\b.*\b(goal|target)\b|\b(goal|target)\b.*\bto \$?\d/,
 paydrv:/\b(mark|pay)\b.*\b(paid)\b|\bpay (rudy|him|her|them|the drivers|drivers|everyone)\b|^pay\b/,
 notpicked:/\bnot (picked|pick) ?up\b|\bdidnt (pick|get)( it| them)? ?up\b|\bnever (picked|got) (it )?up\b|\bwasnt picked ?up\b|\bnot (ours|our responsibility)\b|\bwe (didnt|never) (get|take|grab) (it|them|those)\b|\bnot pickedup\b/,
 ungrab:/\b(ungrab|un ?grabbed|not grabbed|not pulled|unpull|unmark)\b/,
 grab:/\b(grabbed|pulled)\b|\bmark\b.*\b(picked|grab|pulled)\b|^grab\b/,
 unassign:/\b(remove|unassign|unassigned from|take|took|pull|drop|delete)\b.*\b(off|from|away)\b|\b(unassign|remove)\b/,
 assign:/\b(add|give|assign|put|load|hand|send|move|transfer|reassign|switch|attach|load up)\b/,
 where:/\b(where|status|find|look ?up|lookup|track|locate|what happened to|whats up with|check on|info on|history)\b/,
 warehouse:/\bwarehouse\b|\bon hand\b|\bclient list\b|\bcopy (the |a |our )?(list|packages)\b|\bwhat (do we|we) (have|got)\b|\bhow many (do we have|are here)\b|\bpackage list\b/,
 unassigned:/\bunassigned\b|\bnot assigned\b|\b(left|need|needs|still) to (be )?assign|\bwithout (a )?driver\b|\bno driver\b|\bnobody has\b|\bwho needs packages\b/,
 failed:/\bfail|\bnot delivered\b|\bundeliver|\bdidnt (get )?deliver|\bcouldnt deliver|\bcant deliver|\bmissed\b|\bunsuccessful\b|\bbad deliver|\breturns?\b|\breturned\b|\bchargebacks?\b/,
 owe:/\bowe\b|\bowed\b|\bpayroll\b|\bpay ?day\b|\bpay the drivers\b|\bdriver pay\b|\bpay drivers\b|\bdrivers? (get )?paid\b|\bwhen do (they|drivers|we) (get )?pa(y|id)\b|\bwe pay\b|\bunpaid\b/,
 working:/\bwho (is |are )?(working|driving|on|scheduled|coming|in|out|available|confirmed)\b|\bschedule\b|\bscheduled\b|\bcrew\b|\bpick ?up times?\b|\bpickups?\b|\bwho works\b|\bwho said yes\b|\bon the road\b|\bshift\b/,
 top:/\btop\b|\bbest\b|\bmost (packages|deliveries|delivered)\b|\bleader|\bnumber 1\b|\bmvp\b|\bwho (did|delivered|had|ran) the most\b|\brank|\bstandings\b/,
 profit:/\brevenue\b|\bprofit|\bmade\b|\bmake\b|\bearn|\bincome\b|\bmoney\b|\bsales\b|\bgross\b|\bnet\b|\bcash\b|\bbring in\b|\bbrought in\b|\btake home\b|\bsplit\b|\bpayout\b|\bshare\b|\bexpenses\b|\bcosts?\b/,
 delivered:/\bdeliver|\bpackages\b|\bhow many\b|\bcount\b|\bvolume\b|\bstops\b/};
const GOALRX=/\b(make|earn|take home|clear|get|net|hit|reach|goal|target|each|apiece|per person|a piece)\b/;

function parse(text){const raw=String(text||'');const n=norm(raw);const o={raw,n,intent:'unknown'};
 const future=/\bwork|\bschedul|\bcoming|\bpick ?up|\bcrew\b|\bshift\b/.test(n)&&!/\bdeliver/.test(n);
 const w=when(n,future);o.when=w;let rest=w?n.replace(w.src,' '):n;
 o.tracks=trackings(raw).filter(t=>!/^\d{1,7}$/.test(t));
 rest=rest.replace(/\b[a-z0-9]{6,40}\b/g,t=>/\d/.test(t)&&(/[a-z]/.test(t)||t.length>=10)?' ':t);
 const amt=moneyAmt(rest);
 const words=rest.split(/\s+/).filter(Boolean);
 const R=k=>RX[k].test(n);
 const pk=()=>{o.nums=pkgNums(rest)};
 if(R('help')&&n.split(' ').length<=6)o.intent='help';
 else if(R('undo'))o.intent='undo';
 else if(R('setgoal')&&amt>=100){o.intent='setgoal';o.amount=amt}
 else if(amt>=100&&GOALRX.test(n)&&/\b(how much|how many|what|need|take|to make|to earn|goal|target|each|reach|hit|get to)\b/.test(n)&&!/\b(owe|payroll)\b/.test(n)){o.intent='goal';o.amount=amt;o.scope=/\beach\b|\bapiece\b|\bper person\b|\ba piece\b|\bboth\b|\bper partner\b|\bevery one of us\b/.test(n)?'each':/\b(i|me|my|myself)\b/.test(n)&&!/\bus\b|\bwe\b/.test(n)?'me':'total';
  o.per=/\b(a|per|each|every) week\b|\bweekly\b/.test(n)?'week':/\b(a|per|each|every) day\b|\bdaily\b/.test(n)?'day':'month';o.thisMonth=/\bthis month\b|\bby the end of the month\b|\bend of (the )?month\b/.test(n)}
 else if(R('paydrv'))o.intent='paydrv';
 else{pk();const hasPk=o.nums.length||o.tracks.length;
  if(hasPk&&R('notpicked'))o.intent='notpicked';
  else if(hasPk&&R('ungrab'))o.intent='ungrab';
  else if(hasPk&&R('grab')&&!/\b(to|for)\b/.test(rest.replace(/\b(mark|as)\b/g,'')))o.intent='grab';
  else if(hasPk&&R('unassign')&&!/\b(un|re)?assign (\d|.*\bto\b)/.test(n.replace(/\bunassign\b/g,'')))o.intent='unassign';
  else if(hasPk&&R('where'))o.intent='where';
  else if(hasPk&&(R('assign')||/\b(to|for|onto)\b/.test(rest)))o.intent='assign';
  else if(hasPk&&words.every(x=>/^\d{1,6}$/.test(x)||STOP.has(x)||['-','through','is','status','package','number','numbers'].includes(x)))o.intent='where';
  else if(hasPk&&R('notpicked'))o.intent='notpicked';
  else if(R('warehouse'))o.intent='warehouse';
  else if(R('unassigned'))o.intent='unassigned';
  else if(R('owe'))o.intent='owe';
  else if(R('failed'))o.intent='failed';
  else if(R('working'))o.intent='working';
  else if(R('top'))o.intent='top';
  else if(R('profit')&&!/\bpackages\b.*\bdeliver|\bhow many packages\b/.test(n))o.intent='profit';
  else if(R('delivered'))o.intent='delivered';
  else if(hasPk)o.intent='where'}
 // who: drivers, minus number tokens
 const dw=words.filter(x=>!/^\d/.test(x));
 if(['assign','unassign','delivered','failed','top','working','where','grab','notpicked','profit'].includes(o.intent)){
  const toPart=o.intent==='assign'?(rest.match(/\b(?:to|for|onto|on)\b\s+(.*)$/)||[])[1]:null;
  const ws=toPart?toPart.split(/\s+/).filter(x=>!/^\d/.test(x)):dw;
  const fo={allowMe:o.intent==='assign'||o.intent==='unassign',all:o.intent!=='assign'};o.driver=toPart?(findDriver(ws,fo)||findDriver(dw,fo)):findDriver(dw,fo);
  if(o.intent!=='assign'&&o.intent!=='unassign'&&o.driver&&o.driver.none)o.driver=null;
  if(o.intent!=='assign'&&o.intent!=='unassign'&&/\b(me|my|i|mine)\b/.test(n)&&!o.driver)o.mine=true}
 return o}

// ---------------------------------------------------------------- data helpers (same shapes as assign.js / pkgs.js)
const dayDoc=dt=>(S().intake||[]).find(x=>x.id===dt);
function intakeOf(dt){const r=dayDoc(dt),o={};if(r&&r.pk)for(const [t,v] of Object.entries(r.pk))if(v)o[t]=v;return o}
const isUn=v=>v&&!v.d&&!v.np;
const lab=(t,v)=>v&&v.num?'#'+v.num:'…'+String(t).slice(-6);
function runs(nums){const a=[...new Set(nums.map(Number).filter(x=>isFinite(x)))].sort((x,y)=>x-y),out=[];for(let i=0;i<a.length;){let j=i;while(j+1<a.length&&a[j+1]===a[j]+1)j++;out.push(j>i+1?'#'+a[i]+'–'+a[j]:j===i+1?'#'+a[i]+', #'+a[j]:'#'+a[i]);i=j+1}return out.join(', ')}
// Find today's packages by handwritten number or tracking → {hits:[{t,v,n}], missing:[n], dups:{n:count}}
function locate(nums,tracks,dt){const IN=intakeOf(dt),hits=[],missing=[],dups={},seen=new Set();
 nums.forEach(n=>{const L=Object.entries(IN).filter(([t,v])=>String(v.num||'')===String(n));if(!L.length){missing.push(n);return}if(L.length>1)dups[n]=L.length;L.forEach(([t,v])=>{if(!seen.has(t)){seen.add(t);hits.push({t,v,n})}})});
 tracks.forEach(t=>{const u=t.toUpperCase();if(seen.has(u))return;seen.add(u);hits.push({t:u,v:IN[u]||null,n:IN[u]&&IN[u].num||'',fresh:!IN[u]})});
 return{hits,missing,dups,IN}}
const rows=(from,to)=>(S().deliveries||[]).filter(d=>d.date>=from&&d.date<=to);
const stats=(from,to)=>A().periodStats(from,to);
const ownRow=d=>d.driver===OWNROW;
const rangeLabel=w=>w?w.label:'';
const L=(k,v)=>`<div class="dak-kv"><span>${esc(k)}</span><b>${v}</b></div>`;
const btn=(label,attr,cls)=>`<button type="button" class="dak-b${cls?' '+cls:''}" ${attr}>${esc(label)}</button>`;
const link=(label,href)=>`<a class="dak-b ghost" href="${esc(href)}" data-dakgo>${esc(label)}</a>`;

// ---------------------------------------------------------------- answers
const EX=['add 653 657 660 to Rudy','give 653-670 to Jessica','remove 653 from Rudy','653 not picked up by us','mark 653 grabbed','where is 653','copy warehouse list',
 'how many failed deliveries this week','packages delivered this month','who is working tomorrow','how many unassigned packages','top driver this week','profit this month',
 'what do we owe drivers','how much to make 10k each','how many packages to make 5k each this month'];
function help(){const g=[['Packages (today)',EX.slice(0,7)],['Questions',EX.slice(7,14)],['Goals',EX.slice(14)]];
 return{html:`<p>Type or say it the way you'd text it. I'll show what will change before anything is saved.</p>${g.map(([h,l])=>`<h4>${esc(h)}</h4><div class="dak-chips">${l.map(x=>`<button type="button" class="dak-chip" data-dakfill="${esc(x)}">${esc(x)}</button>`).join('')}</div>`).join('')}`,say:'Here are some things you can ask.'}}
function suggest(n){const T=new Set(n.split(/\s+/));const sc=EX.map(x=>{const W=x.toLowerCase().split(/\s+/);let s=0;W.forEach(w=>{if(T.has(w))s+=w.length>3?2:1;else if([...T].some(t=>t.length>=4&&w.length>=4&&lev(t,w)<=1))s+=1});return{x,s}}).sort((a,b)=>b.s-a.s);
 const top=sc.filter(x=>x.s>0).slice(0,3).map(x=>x.x);return top.length?top:[EX[7],EX[0],EX[9]]}
function unknown(p){const s=suggest(p.n);return{html:`<p>I'm not sure what you mean by “${esc(p.raw)}”. Did you mean:</p><div class="dak-chips">${s.map(x=>`<button type="button" class="dak-chip" data-dakfill="${esc(x)}">${esc(x)}</button>`).join('')}<button type="button" class="dak-chip ghost" data-dakfill="help">See everything I can do</button></div>`,say:'Sorry, I did not get that.'}}
function ambiguous(p,amb){return{html:`<p>Which one?</p><div class="dak-chips">${amb.map(d=>`<button type="button" class="dak-chip" data-dakfill="${esc(rewrite(p,d.name))}">${esc(d.name)}</button>`).join('')}</div>`,say:'Which one?'}}
function rewrite(p,name){const f=String(p.raw);const w=p.driver&&p.driver.amb?p.driver.amb[0].name.split(' ')[0]:'';return w&&new RegExp('\\b'+w+'\\b','i').test(f)?f.replace(new RegExp('\\b'+w+'\\b','i'),name):f+' '+name}

function aFailed(p){const t=today(),w=p.when||{from:t.slice(0,7)+'-01',to:t.slice(0,7)+'-31',label:'this month'};const drv=p.driver&&p.driver.id?p.driver:null;
 const R=rows(w.from,w.to),st=stats(w.from,w.to),mine=drv?R.filter(d=>drv.own?ownRow(d):d.driver===drv.name):R;
 const fails=drv?mine.reduce((a,d)=>a+(+d.failed||0),0):st.fails,pk=drv?mine.reduce((a,d)=>a+(+d.packages||0),0):st.pk;
 const by={};R.forEach(d=>{const f=+d.failed||0;if(f)by[d.driver]=(by[d.driver]||0)+f});
 const U=(S().undeliv||[]).filter(u=>u.date>=w.from&&u.date<=w.to&&(!drv||u.driverId===drv.id)),open=U.filter(u=>(u.status||'open')==='open');
 const short=[];if(!p.when){const tw=monday(t);short.push(['Today',stats(t,t).fails],['This week',stats(tw,addDays(tw,6)).fails])}
 const who=drv?first(drv.name):'';
 const head=`<p class="dak-big">${num(fails)} <small>failed ${who?'for '+esc(who)+' ':''}${esc(w.label)}</small></p>`;
 return{html:head+`<div class="dak-kvs">${L('Packages delivered',num(pk))}${L('Fail rate',pk?(fails/pk*100).toFixed(1)+'%':'—')}${short.map(x=>L(x[0],num(x[1]))).join('')}${L('Driver not-delivered reports',num(U.length)+(open.length?' · '+num(open.length)+' still open':''))}</div>${!drv&&Object.keys(by).length?`<h4>By driver</h4><div class="dak-kvs">${Object.entries(by).sort((a,b)=>b[1]-a[1]).map(([n,f])=>L(n,num(f))).join('')}</div>`:''}<div class="dak-acts">${link('Open Packages','#packages')}</div>`,
  say:`${fails} failed ${who?'for '+who+' ':''}${w.label}.`,val:fails}}
function aDelivered(p){const t=today(),w=p.when||(()=>{const m=monday(t);return{from:m,to:addDays(m,6),label:'this week'}})();const drv=p.driver&&p.driver.id?p.driver:null;
 const st=stats(w.from,w.to),R=rows(w.from,w.to);
 if(drv||p.mine){const own=drv?drv.own:true,mine=R.filter(d=>own?ownRow(d):d.driver===drv.name),n=mine.reduce((a,d)=>a+(+d.packages||0),0),f=mine.reduce((a,d)=>a+(+d.failed||0),0),days=new Set(mine.map(d=>d.date)).size;const nm=own?OWNROW:drv.name;
  return{html:`<p class="dak-big">${num(n)} <small>packages · ${esc(nm)} · ${esc(w.label)}</small></p><div class="dak-kvs">${L('Days worked',num(days))}${L('Per day',days?num(n/days):'—')}${L('Failed',num(f))}</div>`,say:`${first(nm)} delivered ${n} packages ${w.label}.`,val:n}}
 const by={};R.filter(d=>!ownRow(d)).forEach(d=>{by[d.driver]=(by[d.driver]||0)+(+d.packages||0)});
 return{html:`<p class="dak-big">${num(st.pk)} <small>packages delivered ${esc(w.label)}</small></p><div class="dak-kvs">${L('By drivers',num(st.drvPk))}${L('By Konnor & Bryan',num(st.ownPk))}${L('Failed',num(st.fails))}</div>${Object.keys(by).length?`<h4>By driver</h4><div class="dak-kvs">${Object.entries(by).sort((a,b)=>b[1]-a[1]).map(([n,v])=>L(n,num(v))).join('')}</div>`:''}${w.from===w.to&&!R.length?'<p class="note">Nothing logged for that day yet. Deliveries are logged at the end of the day.</p>':''}<div class="dak-acts">${link('Open Deliveries','#log')}</div>`,say:`${st.pk} packages delivered ${w.label}.`,val:st.pk}}
function aTop(p){const t=today(),w=p.when||(()=>{const m=monday(t);return{from:m,to:addDays(m,6),label:'this week'}})();const by={};
 rows(w.from,w.to).filter(d=>!ownRow(d)).forEach(d=>{const x=by[d.driver]=by[d.driver]||{pk:0,f:0,days:new Set()};x.pk+=+d.packages||0;x.f+=+d.failed||0;x.days.add(d.date)});
 const L2=Object.entries(by).sort((a,b)=>b[1].pk-a[1].pk);if(!L2.length)return{html:`<p>No driver deliveries logged ${esc(w.label)} yet.</p>`,say:'No deliveries yet.'};
 const [n,x]=L2[0];return{html:`<p class="dak-big">🏆 ${esc(n)} <small>${num(x.pk)} packages ${esc(w.label)}</small></p><div class="dak-kvs">${L2.slice(0,5).map(([nm,v],i)=>L((i+1)+'. '+nm,num(v.pk)+' pk'+(v.f?' · '+v.f+' failed':'')+' · '+pl(v.days.size,'day'))).join('')}</div>`,say:`${first(n)} is on top with ${x.pk} packages ${w.label}.`,val:n}}
function aWorking(p){const t=today(),dt=p.when&&p.when.day?p.when.day:t,lb=dt===t?'today':dt===addDays(t,1)?'tomorrow':nice(dt);
 const L0=(S().schedule||[]).filter(x=>x.date===dt&&x.driverId),nm=x=>{const d=(S().drivers||[]).find(y=>y.id===x.driverId);return d?d.name:(x.name||'Driver')};
 const yes=L0.filter(x=>x.reply==='yes').sort((a,b)=>(a.pickup||'99').localeCompare(b.pickup||'99')),no=L0.filter(x=>x.reply==='no'),wait=L0.filter(x=>x.reply!=='yes'&&x.reply!=='no');
 const IN=dt===t?intakeOf(dt):{},cnt=id=>Object.values(IN).filter(v=>v.d===id&&!v.np).length;
 if(!L0.length)return{html:`<p>Nobody is on the schedule ${esc(lb)} yet.</p><div class="dak-acts">${link('Open the crew schedule','#log')}</div>`,say:`Nobody is scheduled ${lb} yet.`,val:0};
 return{html:`<p class="dak-big">${num(yes.length)} <small>${yes.length===1?'driver':'drivers'} working ${esc(lb)}</small></p><div class="dak-kvs">${yes.map(x=>L(nm(x),(x.pickup?'pickup '+pk12(x.pickup):'no pickup time')+(dt===t&&cnt(x.driverId)?' · '+pl(cnt(x.driverId),'package'):''))).join('')}</div>${wait.length?`<p class="note">Waiting on: ${esc(wait.map(nm).map(first).join(', '))}</p>`:''}${no.length?`<p class="note">Said no: ${esc(no.map(nm).map(first).join(', '))}</p>`:''}<div class="dak-acts">${link('Open the crew schedule','#log')}</div>`,
  say:`${yes.length} working ${lb}${yes.length?': '+yes.map(x=>first(nm(x))+(x.pickup?' at '+pk12(x.pickup):'')).join(', '):''}.`,val:yes.length}}
function aUnassigned(){const dt=today(),IN=intakeOf(dt),U=Object.entries(IN).filter(([t,v])=>isUn(v)),nums=U.map(([t,v])=>v.num).filter(Boolean),noNum=U.length-nums.length,
 by={};Object.values(IN).forEach(v=>{if(v.d&&!v.np)by[v.d]=(by[v.d]||0)+1});
 return{html:`<p class="dak-big">${num(U.length)} <small>unassigned right now</small></p>${nums.length?`<p>${esc(runs(nums))}${noNum?` and ${pl(noNum,'package')} with no number`:''}</p>`:''}${Object.keys(by).length?`<h4>Assigned today</h4><div class="dak-kvs">${Object.entries(by).sort((a,b)=>b[1]-a[1]).map(([d,n])=>L(dName(d),num(n))).join('')}</div>`:''}<div class="dak-acts">${link('Open Assign','#assign')}</div>`,say:`${U.length} unassigned.`,val:U.length}}
function aWarehouse(p){const D=window.DAASSIGN;if(!D||!D.clientList)return{html:'<p>The package list is still loading. Try again in a moment.</p>'};
 const on=D.clientList('onhand'),wh=D.clientList('wh'),IN=intakeOf(today()),whN=Object.entries(IN).filter(([t,v])=>!v.np&&!v.d).map(([t,v])=>v.num).filter(Boolean);
 return{html:`<p class="dak-big">${num(wh.n)} <small>in the warehouse</small></p><div class="dak-kvs">${L('On hand now (warehouse + out with drivers)',num(on.n))}${L('In the warehouse',num(wh.n))}</div>${whN.length?`<p class="note">${esc(runs(whN))}</p>`:''}<div class="dak-acts">${btn('Copy on-hand list','data-dakcopy="onhand"','dak-go')}${btn('Copy warehouse only','data-dakcopy="wh"')}</div>`,say:`${wh.n} in the warehouse, ${on.n} on hand.`,val:wh.n}}
function aProfit(p){const t=today(),w=p.when||{from:t.slice(0,7)+'-01',to:t.slice(0,7)+'-31',label:'this month'};const st=stats(w.from,w.to),q=A().ratesOn(t).konnorShare,kp=Math.round(q*100),bp=100-kp;
 const mine=p.mine?(isBryan()?{n:'Your share (Bryan)',v:st.b,po:st.bp}:{n:'Your share (Konnor)',v:st.k,po:st.kp}):null;
 return{html:`<p class="dak-big">${esc(money(st.profit))} <small>profit ${esc(w.label)}</small></p><div class="dak-kvs">${L('Client revenue',esc(money(st.rev)))}${L('Driver pay & bonuses',esc(money(-st.payroll)))}${st.cb?L('Chargebacks',esc(money(-st.cb))):''}${st.exp?L('Business expenses',esc(money(-st.exp))):''}${st.hr?L('Hourly team pay',esc(money(-st.hr))):''}${L('Packages',num(st.pk))}${L('Profit per package',st.pk?esc(money(st.profit/st.pk)):'—')}</div>
 <h4>Split</h4><div class="dak-kvs">${L('Konnor '+kp+'%',esc(money(st.k)))}${L('Bryan '+bp+'%',esc(money(st.b)))}${st.tr?L('Bryan pays Konnor back',esc(money(st.tr))):''}${L("Konnor's payout",esc(money(st.kp)))}${L("Bryan's payout",esc(money(st.bp)))}</div>${mine?`<p>${esc(mine.n)}: <b>${esc(money(mine.v))}</b>, payout <b>${esc(money(mine.po))}</b></p>`:''}<div class="dak-acts">${link('Open Profit','#profit')}</div>`,
  say:`${money(st.profit)} profit ${w.label} on ${money(st.rev)} revenue.`,val:st.profit,st}}
function aOwe(){const D=A();if(typeof D.ledger!=='function')return{html:`<p>Open Payroll to see what's owed.</p><div class="dak-acts">${link('Open Payroll','#payroll')}</div>`,say:'Open payroll to see what is owed.'};
 const pdOf=D.paydayOf||(x=>addDays(x.w,11)),un=D.ledger().filter(x=>x.st!=='paid'&&x.owed>0),tot=un.reduce((a,x)=>a+x.owed,0);
 if(!un.length)return{html:'<p class="dak-big">$0 <small>everyone is paid up</small></p>',say:'Everyone is paid up.',val:0};
 const next=un.map(pdOf).sort()[0],nx=un.filter(x=>pdOf(x)===next),nxT=nx.reduce((a,x)=>a+x.owed,0),late=un.filter(x=>x.st==='overdue'),per={};nx.forEach(x=>{per[x.n]=(per[x.n]||0)+x.owed});
 return{html:`<p class="dak-big">${esc(money(tot))} <small>owed to drivers</small></p><div class="dak-kvs">${L('Next payday',esc(pd(next).toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric'})))}${L('Due that day',esc(money(nxT)))}${late.length?L('Overdue',esc(money(late.reduce((a,x)=>a+x.owed,0)))):''}</div><h4>Next payday by driver</h4><div class="dak-kvs">${Object.entries(per).sort((a,b)=>b[1]-a[1]).map(([n,v])=>L(n,esc(money(v)))).join('')}</div><div class="dak-acts">${link('Open Payroll','#payroll')}</div>`,
  say:`We owe drivers ${money(tot)}. Next payday is ${nice(next)}, ${money(nxT)}.`,val:tot,next,nxT}}
// Goal math with the real split and recent profit per package
function goalMath(p){const t=today(),r=A().ratesOn(t),q=+r.konnorShare,days=dim(t),dom=+t.slice(8,10),left=days-dom+1;
 const share=p.scope==='each'?Math.min(q,1-q):p.scope==='me'?(isBryan()?1-q:q):1;
 const totalP=p.amount/(share||1);
 const from=addDays(t,-27),st=stats(from,t),ppp=st.pk>=50?st.profit/st.pk:0,margin=r.clientRate-r.driverRate,use=ppp>0?ppp:margin;
 const drvRows=rows(from,t).filter(d=>!ownRow(d)&&(+d.packages||0)>0),perDrvDay=drvRows.length?drvRows.reduce((a,d)=>a+(+d.packages||0),0)/drvRows.length:115;
 const f7=addDays(t,-6),m0=(S().deliveries||[]).map(d=>d.date).filter(d=>d.slice(0,7)===t.slice(0,7)).sort()[0],s7=m0&&m0>f7?m0:f7,d7=Math.max(1,Math.round((pd(t)-pd(s7))/864e5)+1),pace=Math.round(rows(s7,t).reduce((a,d)=>a+(+d.packages||0),0)/d7);
 const working=(S().drivers||[]).filter(d=>d.status==='Active'||d.status==='Trial').length;
 const perMonth=p.per==='week'?totalP*days/7:p.per==='day'?totalP*days:totalP;
 const pkM=Math.ceil(perMonth/use),pkD=Math.ceil(pkM/days),pkW=Math.ceil(pkM/days*7),rev=pkM*r.clientRate;
 const mtd=stats(t.slice(0,7)+'-01',t),remain=Math.max(0,perMonth-mtd.profit),pkRest=Math.ceil(remain/use),pkRestD=Math.ceil(pkRest/left);
 const dash=Math.ceil(2*r.partnerGoal/margin/days);
 return{t,q,share,totalP,perMonth,ppp,margin,use,pkM,pkD,pkW,rev,mtd,remain,pkRest,pkRestD,left,days,pace,working,perDrvDay,drvNeed:Math.ceil(pkD/perDrvDay),dash,partnerGoal:r.partnerGoal,clientRate:r.clientRate,driverRate:r.driverRate}}
function aGoal(p){const g=goalMath(p),kp=Math.round(g.q*100),who=p.scope==='each'?money0(p.amount)+' each':p.scope==='me'?money0(p.amount)+' for you':money0(p.amount)+' total',per=p.per==='month'?'a month':'a '+p.per;
 const canSet=A().owner&&!isBryan()&&p.scope==='each'&&p.per==='month'&&Math.round(p.amount)!==Math.round(g.partnerGoal);
 const head=p.thisMonth?`<p class="dak-big">${num(g.pkRest)} <small>more packages this month for ${esc(who)}</small></p><p>That's about <b>${num(g.pkRestD)} a day</b> for the ${pl(g.left,'day')} left. Profit so far this month: <b>${esc(money(g.mtd.profit))}</b>, still need <b>${esc(money(g.remain))}</b>.</p>`
  :`<p class="dak-big">${esc(money0(Math.round(g.totalP)))} <small>profit ${esc(per)} for ${esc(who)}</small></p>`;
 return{html:head+`<div class="dak-kvs">${L('Total profit needed a month',esc(money0(Math.round(g.perMonth))))}${L('Client revenue needed a month',esc(money0(Math.round(g.rev))))}${L('Packages a month',num(g.pkM))}${L('Packages a week',num(g.pkW))}${L('Packages a day',num(g.pkD))}${L('Your pace lately',num(g.pace)+' a day')}${L('Drivers needed',`${num(g.drvNeed)} at ${num(g.perDrvDay)} a day each (you have ${num(g.working)} working)`)}</div>
 <details class="dak-how"><summary>How I worked it out</summary><p>Split: Konnor ${kp}% · Bryan ${100-kp}%${p.scope==='each'?`, so ${esc(money0(p.amount))} each needs ${esc(money0(Math.round(g.totalP)))} total profit`:''}.</p><p>Profit per package: ${g.ppp>0?`<b>${esc(money(g.ppp))}</b>, your real average over the last 4 weeks after driver pay, bonuses, expenses and hourly pay`:`<b>${esc(money(g.margin))}</b> (client ${esc(money(g.clientRate))} − driver ${esc(money(g.driverRate))}), not enough recent data yet`}. Month = ${g.days} days.</p><p>Home's “Path to ${esc(money0(g.partnerGoal))} each” card uses the simpler ${esc(money(g.margin))} margin: about ${num(g.dash)} a day.</p></details>
 <div class="dak-acts">${canSet?btn('Set '+money0(p.amount)+' each as the monthly goal','data-dakgoal="'+Math.round(p.amount)+'"','dak-go'):''}${link('Open growth simulator','#money')}</div>`,
  say:p.thisMonth?`${g.pkRest} more packages this month, about ${g.pkRestD} a day.`:`${money0(Math.round(g.totalP))} profit ${per}: about ${g.pkM} packages a month, ${g.pkD} a day.`,val:g}}
function aWhere(p){const P=window.DAPKG,q=[...p.nums,...p.tracks];if(!q.length)return unknown(p);
 const out=q.slice(0,12).map(x=>{const lines=P&&P.lookup?P.lookup(x):[];const hit=locate(/^\d{1,6}$/.test(x)?[x]:[],/^\d{1,6}$/.test(x)?[]:[x],today()).hits.filter(h=>!h.fresh);
  return`<div class="dak-where"><b>${/^\d{1,6}$/.test(x)?'#'+esc(x):esc(x)}</b>${lines.length?lines.slice(0,4).map(l=>`<div>${esc(l)}</div>`).join(''):'<div class="note">Not found. Never scanned in.</div>'}${hit.length&&window.DATRK?hit.slice(0,2).map(h=>btn('Edit '+lab(h.t,h.v),'data-daktrk="'+esc(h.t)+'"','sm')).join(''):''}</div>`}).join('');
 return{html:out,say:q.length===1&&P&&P.lookup?(P.lookup(q[0])[0]||'Not found'):'Here is what I found.'}}

// ---------------------------------------------------------------- actions (plan → confirm card → do → undo)
const NEED_DRV='Who should get them? Say “… to Rudy”.';
function planAssign(p){const D=window.DAASSIGN;if(!D)return{html:'<p>Assign is still loading. Try again in a moment.</p>'};
 if(p.when&&p.when.day&&p.when.day!==today())return{html:`<p>I can only assign <b>today's</b> packages (${esc(nice(today()))}). Packages for ${esc(p.when.label)} can be assigned that day.</p>`};
 const dv=p.driver;if(!dv)return{html:`<p>${esc(NEED_DRV)}</p>`,say:NEED_DRV};if(dv.amb)return ambiguous(p,dv.amb);
 if(dv.none)return{html:`<p>I couldn't find a driver named “${esc(dv.none)}”.</p><div class="dak-chips">${people().filter(d=>d.status==='Active'||d.status==='Trial').slice(0,8).map(d=>`<button type="button" class="dak-chip" data-dakfill="${esc(p.raw.replace(new RegExp('\\b'+dv.none+'\\b','i'),first(d.name)))}">${esc(d.name)}</button>`).join('')}</div>`,say:'Which driver?'};
 const loc=locate(p.nums,p.tracks,today()),go=[],skip=[];
 loc.hits.forEach(h=>{if(h.v&&h.v.d===dv.id&&!h.v.np)skip.push(h);else go.push(h)});
 const lines=go.map(h=>`<li><b>${esc(lab(h.t,h.v))}</b> <span>${h.fresh?'not scanned in yet, will be added':h.v.np?'was “not picked up by us”':h.v.d?'now '+esc(dFirst(h.v.d))+"'s → moves":'unassigned'}</span></li>`);
 return{card:{kind:'assign',drv:dv.id,ts:go.map(h=>h.t),title:`Give ${pl(go.length,'package')} to ${dName(dv.id)}`,lines,
  notes:[...(loc.missing.length?[`Not found today: ${runs(loc.missing)}`]:[]),...(skip.length?[`Already ${first(dName(dv.id))}'s: ${skip.map(h=>lab(h.t,h.v)).join(', ')}`]:[]),...Object.entries(loc.dups).map(([n,c])=>`${c} packages have #${n}. Both are listed.`)]}}}
function planRemove(p){const D=window.DAASSIGN;if(!D)return{html:'<p>Assign is still loading. Try again in a moment.</p>'};const loc=locate(p.nums,p.tracks,today()),dv=p.driver&&p.driver.id?p.driver:null,go=[],skip=[];
 loc.hits.forEach(h=>{if(!h.v||!h.v.d)skip.push([h,'not on anyone\'s list']);else if(dv&&h.v.d!==dv.id)skip.push([h,'is '+dFirst(h.v.d)+"'s, not "+first(dv.name)+"'s"]);else go.push(h)});
 return{card:{kind:'remove',ts:go.map(h=>h.t),title:`Take ${pl(go.length,'package')} off ${dv?first(dv.name)+"'s":'drivers\''} list`,lines:go.map(h=>`<li><b>${esc(lab(h.t,h.v))}</b> <span>${esc(dFirst(h.v.d))}'s → back to Unassigned</span></li>`),
  notes:[...(loc.missing.length?[`Not found today: ${runs(loc.missing)}`]:[]),...skip.map(([h,w])=>`${lab(h.t,h.v)} ${w}`)]}}}
function planNP(p){const loc=locate(p.nums,p.tracks,today()),found=new Set(loc.hits.map(h=>h.n).filter(Boolean)),xs=[...loc.hits.filter(h=>!(h.v&&h.v.np)).map(h=>h.t),...loc.missing.filter(n=>!(window.DAASSIGN&&DAASSIGN.isNP(n)))];
 const lines=[...loc.hits.filter(h=>!(h.v&&h.v.np)).map(h=>`<li><b>${esc(lab(h.t,h.v))}</b> <span>${h.v&&h.v.d?'off '+esc(dFirst(h.v.d))+"'s list, ":''}not our responsibility</span></li>`),...loc.missing.filter(n=>!(window.DAASSIGN&&DAASSIGN.isNP(n))).map(n=>`<li><b>#${esc(n)}</b> <span>number only (not scanned in), left out of missing alerts</span></li>`)];
 const already=[...loc.hits.filter(h=>h.v&&h.v.np).map(h=>lab(h.t,h.v)),...loc.missing.filter(n=>window.DAASSIGN&&DAASSIGN.isNP(n)).map(n=>'#'+n)];
 return{card:{kind:'np',ts:xs,title:`Mark ${pl(xs.length,'package')} “Not picked up by us”`,lines,notes:already.length?['Already marked: '+already.join(', ')]:[]}}}
function planGrab(p,on){const loc=locate(p.nums,p.tracks,today()),go=loc.hits.filter(h=>h.v&&(!!h.v.g)!==on),same=loc.hits.filter(h=>h.v&&(!!h.v.g)===on);
 return{card:{kind:on?'grab':'ungrab',ts:go.map(h=>h.t),prevG:Object.fromEntries(go.map(h=>[h.t,h.v.g||null])),title:on?`Mark ${pl(go.length,'package')} grabbed (pulled from the shelf)`:`Clear grabbed on ${pl(go.length,'package')}`,
  lines:go.map(h=>`<li><b>${esc(lab(h.t,h.v))}</b> <span>${h.v.d?esc(dFirst(h.v.d))+"'s":'unassigned'}</span></li>`),notes:[...(loc.missing.length?[`Not found today: ${runs(loc.missing)}`]:[]),...(same.length?[(on?'Already grabbed: ':'Not grabbed: ')+same.map(h=>lab(h.t,h.v)).join(', ')]:[])]}}}
function planGoal(p){if(!A().owner||isBryan())return{html:'<p>Only Konnor can change goals. I can still work out what it takes: try “how much to make 10k each”.</p>',say:'Only Konnor can change goals.'};
 const old=+A().ratesOn(today()).partnerGoal||0,v=Math.round(p.amount);if(v===old)return{html:`<p>The partner goal is already ${esc(money0(v))} each a month.</p>`};
 return{card:{kind:'goal',v,old,title:'Change the monthly partner goal',lines:[`<li><b>${esc(money0(old))} → ${esc(money0(v))}</b> <span>each, a month (Home “Path to … each”)</span></li>`],notes:[]}}}

// ---------------------------------------------------------------- run
function run(text){const p=parse(text);let r;
 switch(p.intent){
  case'help':r=help();break;
  case'undo':r={undoLast:true};break;
  case'assign':r=planAssign(p);break;
  case'unassign':r=planRemove(p);break;
  case'notpicked':r=planNP(p);break;
  case'grab':r=planGrab(p,true);break;
  case'ungrab':r=planGrab(p,false);break;
  case'where':r=aWhere(p);break;
  case'warehouse':r=aWarehouse(p);break;
  case'unassigned':r=aUnassigned(p);break;
  case'failed':r=aFailed(p);break;
  case'delivered':r=p.driver&&p.driver.amb?ambiguous(p,p.driver.amb):aDelivered(p);break;
  case'working':r=aWorking(p);break;
  case'top':r=aTop(p);break;
  case'profit':r=aProfit(p);break;
  case'owe':r=aOwe(p);break;
  case'goal':r=aGoal(p);break;
  case'setgoal':r=planGoal(p);break;
  case'paydrv':r={html:A().owner&&!isBryan()?`<p>I don't mark pay here, so nothing gets paid by mistake. Open Payroll to pay drivers.</p><div class="dak-acts">${link('Open Payroll','#payroll')}</div>`:'<p>Only Konnor can mark drivers paid.</p>',say:'Open payroll to pay drivers.'};break;
  default:r=unknown(p)}
 if(r&&r.card&&!r.card.ts&&r.card.kind!=='goal')r.card.ts=[];
 if(r&&r.card&&r.card.kind!=='goal'&&!r.card.ts.length)r={html:`<p>Nothing to change.</p>${r.card.notes.map(x=>`<p class="note">${esc(x)}</p>`).join('')}`,say:'Nothing to change.'};
 r.intent=p.intent;r.p=p;return r}

// ---------------------------------------------------------------- doing + undo
const CARDS={};let cid=0,lastUndo=null;
async function doCard(c){const D=window.DAASSIGN,dt=today();c.dt=dt;
 const grabU=()=>D&&D.state&&D.state.undo?JSON.parse(JSON.stringify(D.state.undo)):null;const before=D&&D.state?D.state.undo:null;
 if(c.kind==='assign'){const n=await D.assignMany(c.ts,c.drv);if(!n)return{ok:false,msg:'Nothing changed.'};c.u=grabU();const IN=intakeOf(dt),cnt=Object.entries(IN).filter(([t,v])=>v.d===c.drv&&!v.np&&!c.ts.includes(t)).length+c.ts.length;return{ok:true,msg:`Done: ${pl(n,'package')} → ${dFirst(c.drv)}. ${dFirst(c.drv)} has ${num(cnt)} today.`}}
 if(c.kind==='remove'){const n=await D.removeFromDriver(c.ts);if(!n)return{ok:false,msg:'Nothing changed.'};c.u=grabU();return{ok:true,msg:`Done: ${pl(n,'package')} back to Unassigned.`}}
 if(c.kind==='np'){const n=await D.notPickedUp(c.ts);if(!n)return{ok:false,msg:'Nothing changed.'};c.u=grabU();return{ok:true,msg:`Done: ${pl(n,'package')} marked Not picked up by us.`}}
 if(c.kind==='grab'||c.kind==='ungrab'){const ok=await D.setGrab(c.ts,c.kind==='grab',dt);if(!ok)return{ok:false,msg:'Not saved. Check your connection.'};return{ok:true,msg:`Done: ${pl(c.ts.length,'package')} ${c.kind==='grab'?'marked grabbed':'not grabbed'}.`}}
 if(c.kind==='goal'){if(!A().owner||isBryan())return{ok:false,msg:'Only Konnor can change goals.'};const ok=await saveGoal(c.v,c.old);return ok?{ok:true,msg:`Done: partner goal is ${money0(c.v)} each a month.`}:{ok:false,msg:'Not saved.'}}
 return{ok:false,msg:'Nothing changed.'}}
async function saveGoal(v,old){const base={...S().settings};delete base.id;return !!await A().save('settings/rates',{...base,partnerGoal:v},[['Partner goal',money0(old),money0(v)]])}
async function undoCard(c){const D=window.DAASSIGN;
 if(c.kind==='grab'||c.kind==='ungrab'){const pk={};c.ts.forEach(t=>{pk[t]={g:c.prevG[t]||null}});await A().merge('intake/'+c.dt,{date:c.dt,pk});A().paint&&A().paint();return true}
 if(c.kind==='goal')return saveGoal(c.old,c.v);
 if(!c.u||!D)return false;D.state.undo={...c.u,at:Date.now()};return !!await D.undo()}

// ---------------------------------------------------------------- UI
const CSS=`#daAsk{position:fixed;inset:0;z-index:2147483000;display:flex;align-items:flex-end;justify-content:center;background:rgba(0,0,0,.72);font:17px/1.4 Inter,-apple-system,system-ui,sans-serif;color:#f5f1e6;-webkit-text-size-adjust:100%}
#daAsk[hidden]{display:none}html.uxT1 #daAsk{font-size:18.5px}html.uxT2 #daAsk{font-size:20.5px}
#daAsk *{box-sizing:border-box}
#daAsk .dak-b{flex:0 0 auto;width:auto;min-width:120px;white-space:normal;line-height:1.2}
.dak-box{width:100%;max-width:620px;height:100%;max-height:100%;display:flex;flex-direction:column;background:#0b0b0b;border:1px solid rgba(212,175,55,.45);border-bottom:0;border-radius:20px 20px 0 0;overflow:hidden;padding-bottom:env(safe-area-inset-bottom)}
@media(min-height:700px){.dak-box{height:92%}}
.dak-hd{display:flex;align-items:center;gap:10px;padding:12px 14px;border-bottom:1px solid rgba(212,175,55,.2);flex:none}
.dak-hd b{flex:1;font:700 1.15em 'Space Grotesk',Inter,sans-serif;color:#f3d77a;min-width:0}
.dak-log{flex:1;overflow-y:auto;overflow-x:hidden;padding:12px 12px 6px;overscroll-behavior:contain}
.dak-m{margin:0 0 12px;max-width:100%;overflow-wrap:anywhere}.dak-m p{margin:0 0 8px}.dak-m h4{margin:10px 0 6px;font-size:.85em;color:#c9b27a;text-transform:uppercase;letter-spacing:.04em}
.dak-u{margin-left:auto;width:fit-content;max-width:85%;background:#d4af37;color:#111;padding:8px 12px;border-radius:16px 16px 4px 16px;font-weight:600}
.dak-a{background:#151412;border:1px solid rgba(255,255,255,.08);padding:12px;border-radius:16px 16px 16px 4px}
.dak-big{font:700 1.7em/1.15 'Space Grotesk',Inter,sans-serif;color:#f3d77a}.dak-big small{display:block;font:500 .5em/1.3 Inter,sans-serif;color:#d9d2c0;margin-top:2px}
.dak-kvs{display:grid;gap:4px;margin:6px 0}.dak-kv{display:flex;justify-content:space-between;gap:10px;padding:6px 0;border-bottom:1px solid rgba(255,255,255,.06)}.dak-kv span{color:#cfc8b6;min-width:0;flex:1 1 auto}.dak-kv b{text-align:right;font-variant-numeric:tabular-nums;color:#fff;min-width:0;overflow-wrap:normal;word-break:keep-all;flex:0 1 auto}
.dak-m .note,.dak-how p{color:#b9b19c;font-size:.88em}.dak-how{margin:8px 0}.dak-how summary{cursor:pointer;color:#d4af37;min-height:44px;display:flex;align-items:center}
.dak-acts,.dak-chips{display:flex;flex-wrap:wrap;gap:8px;margin-top:8px}
.dak-b{min-height:48px;padding:0 16px;border-radius:14px;border:1px solid #555;background:#1a1a1a;color:#eee;font:600 1em Inter,sans-serif;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;text-decoration:none;max-width:100%;text-align:center}
.dak-b.dak-go{background:#d4af37;border-color:#d4af37;color:#111}.dak-b.ghost{background:transparent;border-color:rgba(212,175,55,.5);color:#f3d77a}.dak-b.sm{min-height:44px;font-size:.9em;margin-top:6px}.dak-b.bad{border-color:#e5534b;color:#ff9a92;background:transparent}.dak-b:disabled{opacity:.5}
.dak-chip{min-height:44px;padding:6px 14px;border-radius:22px;border:1px solid rgba(212,175,55,.55);background:#1d1708;color:#ffd970;font:500 .92em Inter,sans-serif;cursor:pointer;text-align:left;max-width:100%}.dak-chip.ghost{background:transparent;color:#d9d2c0;border-color:#555}
.dak-card{border:1px solid #d4af37;background:#16130a}.dak-card h3{margin:0 0 8px;font-size:1.05em;color:#f3d77a}.dak-card ul{list-style:none;margin:0 0 8px;padding:0;max-height:16em;overflow:auto}.dak-card li{padding:6px 0;border-bottom:1px solid rgba(255,255,255,.07);display:flex;gap:10px;flex-wrap:wrap}.dak-card li b{min-width:4.5em;color:#fff}.dak-card li span{color:#cfc8b6;min-width:0}
.dak-card .dak-st{font-weight:700}.dak-card.done{border-color:#3fb950}.dak-card.done .dak-st{color:#7ee787}.dak-card.off{opacity:.6;border-color:#555}
.dak-where{padding:8px 0;border-bottom:1px solid rgba(255,255,255,.07)}.dak-where b{color:#f3d77a}
.dak-in{flex:none;display:flex;gap:8px;padding:10px 12px;border-top:1px solid rgba(212,175,55,.2);background:#0b0b0b}
.dak-in input{flex:1;min-width:0;min-height:52px;font:inherit;font-size:max(16px,1em);padding:0 14px;border-radius:14px;border:1px solid #d4af37;background:#111;color:#fff}
.dak-mic{min-width:52px;min-height:52px;border-radius:14px;border:1px solid #d4af37;background:#1d1708;color:#ffd970;font-size:1.2em;cursor:pointer;flex:none}.dak-mic.on{background:#e5534b;border-color:#e5534b;color:#fff;animation:dakp 1.2s infinite}
@keyframes dakp{50%{opacity:.7}}
.dak-send{min-height:52px;padding:0 16px;border-radius:14px;border:0;background:#d4af37;color:#111;font:700 1em Inter,sans-serif;cursor:pointer;flex:none}
.dak-x{min-height:44px;min-width:44px;padding:0 12px;border-radius:12px;border:1px solid #555;background:#1a1a1a;color:#eee;font:600 .9em Inter,sans-serif;cursor:pointer}
#dakBtn{gap:2px;font:700 12px Inter,sans-serif;color:#f3d77a;width:auto;padding:0 6px;flex:none}#dakBtn svg{width:20px;height:20px;flex:none}#dakBtn.cmp{padding:0;width:34px;min-width:34px}#dakBtn.cmp span{display:none}#dakBtn[hidden]{display:none!important}#dakBtn.top{display:inline-flex;align-items:center;flex-direction:row;width:auto;height:auto;padding:0 14px 0 10px;gap:6px;border-radius:999px;border:1px solid rgba(212,175,55,.6);background:#1d1708;font-size:14px;min-height:40px}
.dak-hub{display:flex;align-items:center;gap:10px;width:100%;margin:0 0 12px;min-height:56px;padding:10px 14px;border-radius:16px;border:1px solid rgba(212,175,55,.55);background:linear-gradient(180deg,#1d1708,#120f07);color:#f5f1e6;font:600 16px Inter,sans-serif;cursor:pointer;text-align:left;box-sizing:border-box;max-width:100%}
.dak-hub svg{width:26px;height:26px;flex:none;stroke:#f3d77a;fill:none;stroke-width:1.8}.dak-hub span{flex:1;min-width:0}.dak-hub small{display:block;color:#b9b19c;font-weight:400;font-size:13px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.dak-hub i{font-style:normal;color:#ffd970;font-size:20px}`;
const ICON='<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 5.5h16v10H9l-4 3.5v-3.5H4z"/><path d="M9 10.5h.01M12 10.5h.01M15 10.5h.01"/></svg>';
const HK='dak:h';
const hist={load(){try{return JSON.parse(sessionStorage.getItem(HK)||'[]')}catch(e){return[]}},save(L){try{sessionStorage.setItem(HK,JSON.stringify(L.slice(-40)))}catch(e){}},push(m){const L=hist.load();L.push(m);hist.save(L)}};
let el=null,rec=null,fromVoice=false;
function css(){if(document.getElementById('dak-css'))return;const s=document.createElement('style');s.id='dak-css';s.textContent=CSS;document.head.appendChild(s)}
function build(){css();if(el&&el.isConnected)return el;el=document.createElement('div');el.id='daAsk';el.hidden=true;el.setAttribute('role','dialog');el.setAttribute('aria-modal','true');el.setAttribute('aria-label','Ask D.A.');
 el.innerHTML=`<div class="dak-box"><div class="dak-hd"><b>Ask D.A.</b><button type="button" class="dak-x" data-dak="clear">Clear</button><button type="button" class="dak-x" data-dak="close" aria-label="Close">Close</button></div>
 <div class="dak-log" aria-live="polite"></div>
 <form class="dak-in" autocomplete="off"><button type="button" class="dak-mic" data-dak="mic" aria-label="Say it">🎤</button><input type="text" enterkeyhint="send" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="Ask or tell me… e.g. add 653 657 to Rudy" aria-label="Ask D.A."><button type="submit" class="dak-send">Ask</button></form></div>`;
 document.documentElement.appendChild(el);
 el.addEventListener('click',onClick);
 el.querySelector('form').addEventListener('submit',e=>{e.preventDefault();const i=el.querySelector('input'),v=i.value.trim();if(!v)return;i.value='';ask(v,{voice:fromVoice});fromVoice=false});
 el.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();close()}});
 ['pointerdown','touchstart'].forEach(ev=>el.addEventListener(ev,e=>e.stopPropagation(),{passive:true}));
 return el}
const logEl=()=>build().querySelector('.dak-log');
function addMsg(html,who,id){const d=document.createElement('div');d.className='dak-m '+(who==='u'?'dak-u':'dak-a');if(id)d.dataset.dakcard=id;d.innerHTML=html;logEl().appendChild(d);requestAnimationFrame(()=>{const l=logEl();l.scrollTop=l.scrollHeight});return d}
function cardHtml(c){const st=c.state;return`<h3>${esc(c.title)}</h3><ul>${c.lines.join('')}</ul>${c.notes.map(x=>`<p class="note">${esc(x)}</p>`).join('')}
 ${st==='ask'?`<p class="note">Nothing changes until you tap Confirm.</p><div class="dak-acts">${btn('Confirm','data-dakc="ok"','dak-go')}${btn('Cancel','data-dakc="no"')}</div>`:st==='busy'?'<p class="dak-st">Saving…</p>':st==='done'?`<p class="dak-st">✓ ${esc(c.msg)}</p>${c.undoable?`<div class="dak-acts">${btn('Undo','data-dakc="undo"','bad')}</div>`:''}`:st==='undone'?`<p class="dak-st">Undone. Everything is back how it was.</p>`:st==='fail'?`<p class="dak-st" style="color:#ff9a92">${esc(c.msg)}</p>`:'<p class="dak-st">Cancelled. Nothing changed.</p>'}`}
function paintCard(c){const d=el&&el.querySelector(`[data-dakcard="${c.id}"]`);if(!d)return;d.className='dak-m dak-a dak-card'+(c.state==='done'?' done':c.state==='no'||c.state==='undone'?' off':'');d.innerHTML=cardHtml(c);
 if(['done','undone','no','fail'].includes(c.state)){hist.push({w:'a',h:`<p class="note">${esc(c.title)}: ${esc(c.state==='done'?c.msg:c.state==='undone'?'undone':c.state==='no'?'cancelled':c.msg)}</p>`})}}
async function ask(text,o){o=o||{};build();if(el.hidden)open();addMsg(esc(text),'u');hist.push({w:'u',h:esc(text)});
 let r;try{r=run(text)}catch(e){console.error(e);r={html:'<p>Something went wrong working that out. Try saying it another way.</p>'}}
 if(r.undoLast){const c=lastUndo&&CARDS[lastUndo];if(c&&c.state==='done'&&c.undoable){await undoOne(c);r={html:'<p>Undone.</p>',say:'Undone.'}}else r={html:'<p>Nothing to undo.</p>',say:'Nothing to undo.'}}
 if(r.card){const c=r.card;c.id='c'+(++cid);c.state='ask';CARDS[c.id]=c;addMsg(cardHtml(c),'a',c.id).classList.add('dak-card');if(o.voice)say(c.title+'. Tap confirm.');return r}
 addMsg(r.html,'a');hist.push({w:'a',h:r.html.replace(/<button[^>]*data-dak(copy|goal|trk)[^>]*>.*?<\/button>/g,'')});if(o.voice&&r.say)say(r.say);return r}
function say(t){try{if(window.DAVOICE&&DAVOICE.say)DAVOICE.say(t)}catch(e){}}
async function undoOne(c){c.state='busy';paintCard(c);const ok=await undoCard(c);c.state=ok?'undone':'done';if(!ok){c.msg='Couldn\'t undo. '+c.msg;c.undoable=false}paintCard(c);try{A().paint()}catch(e){}return ok}
async function onClick(e){const b=e.target.closest('button,a[data-dakgo]');if(!b||!el.contains(b))return;
 if(b.matches('a[data-dakgo]')){close();return}
 const k=b.dataset.dak;if(k==='close'){close();return}if(k==='clear'){hist.save([]);logEl().innerHTML='';greet();return}if(k==='mic'){mic();return}
 if(b.dataset.dakfill){const v=b.dataset.dakfill;ask(v);return}
 if(b.dataset.dakcopy){b.disabled=true;const t=window.DAASSIGN?await DAASSIGN.copyList(b.dataset.dakcopy):'';b.disabled=false;b.textContent=t?'✓ Copied':'Couldn\'t copy';return}
 if(b.dataset.daktrk){close();window.DATRK&&DATRK.open(b.dataset.daktrk,today());return}
 if(b.dataset.dakgoal){const v=+b.dataset.dakgoal;const r=planGoal({amount:v});if(r.card){const c=r.card;c.id='c'+(++cid);c.state='ask';CARDS[c.id]=c;addMsg(cardHtml(c),'a',c.id).classList.add('dak-card')}else addMsg(r.html,'a');return}
 const card=b.closest('[data-dakcard]'),c=card&&CARDS[card.dataset.dakcard];if(!c)return;
 if(b.dataset.dakc==='no'&&c.state==='ask'){c.state='no';paintCard(c);return}
 if(b.dataset.dakc==='ok'&&c.state==='ask'){c.state='busy';paintCard(c);let r;try{r=await doCard(c)}catch(err){console.error(err);r={ok:false,msg:'Not saved. Check your connection.'}}
  c.msg=r.msg;c.state=r.ok?'done':'fail';c.undoable=r.ok&&(c.kind==='grab'||c.kind==='ungrab'||c.kind==='goal'||!!c.u);c.doneAt=Date.now();if(r.ok)lastUndo=c.id;paintCard(c);try{A().paint()}catch(err){}
  if(c.undoable)setTimeout(()=>{if(c.state==='done'){c.undoable=false;paintCard(c)}},5*60e3);return}
 if(b.dataset.dakc==='undo'&&c.state==='done'&&c.undoable){await undoOne(c);return}}
function greet(){const n=isBryan()?'Bryan':'Konnor';addMsg(`<p>Hi ${esc(n)}. Tell me what to do or ask a question.</p><div class="dak-chips">${['add 653 657 to Rudy','how many failed deliveries this week','who is working tomorrow','how much to make 10k each','help'].map(x=>`<button type="button" class="dak-chip" data-dakfill="${esc(x)}">${esc(x)}</button>`).join('')}</div>`,'a')}
function open(text){build();if(el.hidden){el.hidden=false;const L=hist.load();const lg=logEl();if(!lg.childElementCount){if(L.length)L.forEach(m=>addMsg(m.h,m.w));else greet()}}
 if(text){ask(text)}else setTimeout(()=>{try{el.querySelector('input').focus({preventScroll:true})}catch(e){}},60);return el}
function close(){if(!el)return;el.hidden=true;stopMic()}
function stopMic(){try{rec&&rec.abort()}catch(e){}rec=null;const m=el&&el.querySelector('.dak-mic');m&&m.classList.remove('on')}
// 🎤: the browser's speech recognition straight into the box, then asks. Without it, focus the box so the keyboard 🎤 can be used.
function mic(){const R=window.SpeechRecognition||window.webkitSpeechRecognition,i=el.querySelector('input'),m=el.querySelector('.dak-mic');
 if(rec){stopMic();return}
 if(!R){i.placeholder='Tap the 🎤 on your keyboard and talk';i.focus();fromVoice=true;return}
 let r;try{r=new R()}catch(e){i.focus();return}rec=r;r.lang='en-US';r.interimResults=true;r.continuous=false;m.classList.add('on');let fin='';
 r.onresult=ev=>{let f='',it='';for(let k=0;k<ev.results.length;k++){const x=ev.results[k];if(x.isFinal)f+=x[0].transcript;else it+=x[0].transcript}fin=f;i.value=(f+' '+it).trim()};
 r.onerror=ev=>{if(/not-allowed|service-not-allowed/.test((ev&&ev.error)||'')){i.placeholder='Mic blocked. Use the 🎤 on your keyboard.';i.focus()}};
 r.onend=()=>{const v=(fin||i.value).trim();stopMic();if(v){i.value='';ask(v,{voice:true})}};
 try{r.start()}catch(e){stopMic();i.focus()}}

// Header button + Home card
function team(){const D=A();if(!D||!D.S||!D.S.loaded)return false;return /^(konnorcleveland@gmail\.com|bryandalogistics@gmail\.com)$/.test(me())}
function mount(){if(!window.DA)return;css();const ok=team();
 const h=document.querySelector('header .hicons');let hb=document.getElementById('dakBtn');
 if(h&&!hb){hb=document.createElement('button');hb.type='button';hb.id='dakBtn';hb.className='ibtn';hb.setAttribute('aria-label','Ask D.A.');hb.title='Ask D.A.';hb.innerHTML=ICON+'<span>Ask</span>';hb.dataset.v='1';hb.addEventListener('click',()=>open());const s=document.getElementById('srchBtn');h.insertBefore(hb,s||h.firstChild)}
 if(hb){hb.hidden=!ok;if(ok){const k=[innerWidth,document.documentElement.className,h&&h.children.length,document.body.className.includes('uxT')].join('|');if(hb._fit!==k||!hb.isConnected){fitHdr(hb);hb._fit=k}}}
 const hub=document.querySelector('section[data-view="hub"]');let c=document.getElementById('dakHub');
 if(hub&&!c){c=document.createElement('button');c.type='button';c.id='dakHub';c.className='dak-hub';c.innerHTML=ICON.replace('<svg','<svg class="dakic"')+'<span>Ask D.A.<small>“add 653 657 to Rudy” · “failed this week” · “10k each”</small></span><i aria-hidden="true">🎤</i>';
  c.addEventListener('click',e=>{open();if(e.target.closest('i'))setTimeout(mic,80)});const tb=document.getElementById('todayBar');tb&&tb.parentNode===hub?tb.after(c):hub.prepend(c)}
 if(c)c.hidden=!ok}
// The header is tight with large text: show the icon only, and if a header button would still be squeezed, leave it to the Home card.
function fitHdr(hb){const h=document.querySelector('header .hicons'),br=document.querySelector('header .bar>.brand');if(!h)return;
 hb.classList.remove('cmp','top');hb.style.display='';if(hb.parentNode!==h){const s=document.getElementById('srchBtn');h.insertBefore(hb,s&&s.parentNode===h?s:h.firstChild)}
 // Squeezed = a header item cut off more than it is without this button (badges overflow on purpose, so compare).
 hb.style.display='none';const base=new Map([...h.children].map(x=>[x,x.scrollWidth-x.clientWidth])),hw=h.scrollWidth-h.clientWidth;hb.style.display='';
 const tight=()=>[...h.children].some(x=>x!==hb&&x.offsetParent&&x.scrollWidth-x.clientWidth>(base.get(x)||0)+1)||h.scrollWidth-h.clientWidth>hw+1;if(!tight())return;
 // No room among the icons: sit on the brand's line (top right), where phones have space.
 if(br){br.after(hb);hb.classList.add('top');const a=hb.getBoundingClientRect(),b=br.getBoundingClientRect();if(Math.abs((a.top+a.bottom)/2-(b.top+b.bottom)/2)<b.height/2&&a.right<=document.documentElement.clientWidth+1&&!tight())return}
 hb.classList.remove('top');h.insertBefore(hb,h.firstChild);hb.classList.add('cmp');if(tight())hb.style.display='none'}
addEventListener('resize',()=>{const hb=document.getElementById('dakBtn');if(hb&&!hb.hidden){fitHdr(hb);hb._fit=''}});
(window.DA_RENDER=window.DA_RENDER||[]).push(()=>{try{mount()}catch(e){}});
let tries=0;const iv=setInterval(()=>{try{if(window.DA&&window.DA.S&&window.DA.S.loaded){mount();clearInterval(iv)}}catch(e){}if(++tries>120)clearInterval(iv)},500);

window.DAASK={open,close,ask,parse,run,norm,when,findDriver,goalMath,get history(){return hist.load()},clear(){hist.save([]);if(el)logEl().innerHTML=''},cards:CARDS,mount};
})();

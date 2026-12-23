// Hands-free driver mode (driver.html). One call: mountHandsFree(ctx) after the driver's data (P) is loaded; .refresh(P) after re-renders.
// ctx = {fs, P, key, fb:{doc,getDoc,setDoc,deleteDoc,serverTimestamp}, today:()=>'YYYY-MM-DD', host (#mypk), list:()=>myPkgs(),
//        onUnd(x), onUnundo(t), onLate(v), readOnly}
// Say: "delivered 503" / "done 503" · "can't deliver 504 gate locked" · "undo" · "how many left" · "next" · "running late 20 minutes"
//      · "route done". The phone says it back ("five oh three delivered, 12 left").
// Writes (driver rules): dlv/{key}_{tracking} (new: one per delivered package) · undeliv/{key}_{tracking} (same shape as the
// Not delivered button) · late/{key}_{date} (same as "I'm running late") · live/{key} (same as Route status: packages left).
// Undo: deletes the last dlv doc (10-minute window in the rules) or the last undeliv doc (5-minute window, if the rules allow it).
// No continuous speech (iPhone home-screen apps, Firefox): "Tap and speak" button; no speech at all: big number keypad.
const REC=()=>window.SpeechRecognition||window.webkitSpeechRecognition;
const IOS=/iP(hone|ad|od)/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
const ls={get:(k,d)=>{try{const v=localStorage.getItem(k);return v==null?d:JSON.parse(v)}catch(e){return d}},set:(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}}};
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const REASONS=[['address','Bad address'],['access','Gate / access'],['closed','Business closed'],['signature','Nobody home'],['nosafe','No safe place'],['refused','Refused'],['damaged','Damaged'],['unsafe','Dog / unsafe'],['other','Other']];
const RN=Object.fromEntries(REASONS);
const SAY_R={address:'bad address',access:'gate or access',closed:'business closed',signature:'nobody home',nosafe:'no safe place',refused:'refused',damaged:'damaged',unsafe:'unsafe',other:'other'};
const LATE_R=[['traffic',/traffic|accident|freeway|highway|construction|jam/],['car',/car|flat|tire|tyre|battery|gas|engine|broke down|breakdown/],['warehouse',/warehouse|loading|line|wait(ing)? (for|on) (packages|the van|load)/],['personal',/personal|family|kid|child|doctor|sick|home/]];
const MINS=[10,20,30,45,60];
const IC={mic:'<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>',x:'<path d="M6 6l12 12M18 6L6 18"/>',ok:'<path d="M5 12.5l4.5 4.5L19 7"/>',warn:'<path d="M12 3l10 18H2z"/><path d="M12 10v5M12 18v.5"/>',
 undo:'<path d="M9 7L4 12l5 5"/><path d="M4 12h10a6 6 0 0 1 0 12h-2" transform="translate(0 -6)"/>',del:'<path d="M9 6h11v12H9l-6-6z"/><path d="M12 10l4 4M16 10l-4 4"/>',key:'<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M7 9h1M11 9h1M15 9h1M7 13h1M11 13h1M15 13h1M8 16h8"/>',
 next:'<path d="M5 12h12M13 6l6 6-6 6"/>',list:'<path d="M8 6h12M8 12h12M8 18h12M4 6h.5M4 12h.5M4 18h.5"/>',flag:'<path d="M5 21V4h11l-2 4 2 4H5"/>'};
const svg=k=>`<svg viewBox="0 0 24 24" aria-hidden="true">${IC[k]}</svg>`;
const SAFE='Only use when parked or with a mount\u2014keep eyes on the road.';

// ---------- numbers: speech → digits, digits → words
const W1={zero:0,oh:0,o:0,one:1,won:1,two:2,to:2,too:2,three:3,four:4,for:4,five:5,six:6,seven:7,eight:8,ate:8,nine:9};
const WT={ten:10,eleven:11,twelve:12,thirteen:13,fourteen:14,fifteen:15,sixteen:16,seventeen:17,eighteen:18,nineteen:19};
const WX={twenty:20,thirty:30,forty:40,fourty:40,fifty:50,sixty:60,seventy:70,eighty:80,ninety:90};
const STRICT=new Set(['to','too','for','won','ate','o','oh']);// only count as numbers next to other number words
const isNW=w=>w in W1||w in WT||w in WX||w==='hundred'||w==='thousand';
function toks(s){return String(s||'').toLowerCase().replace(/[’`]/g,"'").replace(/(\d),(\d{3})\b/g,'$1$2').replace(/#/g,' ').replace(/(\d)([a-z])/g,'$1 $2').replace(/([a-z])(\d)/g,'$1 $2').replace(/-/g,' ').replace(/[.,!?;:]+/g,' ').split(/\s+/).filter(Boolean)}
// Every number said, in order, with where it was: [{v:'503',i,j}]
export function numbers(text){const T=toks(text),out=[];let i=0;
 const strictOK=k=>{const w=T[k];if(!STRICT.has(w))return true;const nb=[T[k-1],T[k+1]].filter(Boolean);return nb.some(x=>isNW(x)&&!STRICT.has(x)||/^\d+$/.test(x))};
 while(i<T.length){const w=T[i];
  if(/^\d+$/.test(w)){let s=w,j=i+1;while(j<T.length&&/^\d+$/.test(T[j])&&s.length+T[j].length<=6&&s.length<=2){s+=T[j];j++}out.push({v:s,i,j});i=j;continue}
  if(!isNW(w)||w==='hundred'||w==='thousand'||!strictOK(i)){i++;continue}
  let j=i,s='',hund=null;
  const chunk=k=>{const a=T[k];if(a in WX){let v=WX[a];if(T[k+1] in W1&&W1[T[k+1]]>0&&!STRICT.has(T[k+1])&&T[k+1]!=='oh')return{s:String(v+W1[T[k+1]]),k:k+2};return{s:String(v),k:k+1}}
   if(a in WT)return{s:String(WT[a]),k:k+1};if(a in W1&&(strictOK(k)))return{s:String(W1[a]),k:k+1};return null};
  while(j<T.length&&s.length<6){if(T[j]==='hundred'&&s){hund=+s;s='';j++;if(T[j]==='and')j++;continue}if(T[j]==='thousand'&&s){hund=(hund||0)+(+s)*10;s='';j++;continue}const c=chunk(j);if(!c)break;s+=c.s;j=c.k}
  let v=s;if(hund!=null){const lo=+(s||0);v=String(hund*100+(lo<100?lo:0))}
  if(v!==''){out.push({v,i,j})}i=Math.max(j,i+1)}
 return out}
const ONES=['zero','one','two','three','four','five','six','seven','eight','nine','ten','eleven','twelve','thirteen','fourteen','fifteen','sixteen','seventeen','eighteen','nineteen'];
const TENS=['','','twenty','thirty','forty','fifty','sixty','seventy','eighty','ninety'];
const two=n=>n<20?ONES[n]:TENS[Math.floor(n/10)]+(n%10?' '+ONES[n%10]:'');
export function words(v){const s=String(v==null?'':v).replace(/\D/g,'');if(!s)return'';const n=+s;if(s.length>4)return s.split('').map(d=>ONES[+d]).join(' ');if(n<100)return two(n);
 const hi=Math.floor(n/100),lo=n%100;if(n%1000===0)return two(n/1000)+' thousand';if(lo===0)return two(hi)+' hundred';return two(hi)+' '+(lo<10?'oh '+ONES[lo]:two(lo))}

// ---------- what was said → a command
export function reasonOf(t){t=' '+String(t||'').toLowerCase()+' ';
 if(/\b(no safe|safe place|nowhere (safe|to leave)|can'?t leave it|cannot leave it)\b/.test(t))return'nosafe';
 if(/\b(dog|dogs|unsafe|not safe|dangerous|aggressive|threat)/.test(t))return'unsafe';
 if(/\b(gate|locked|lock|code|access|buzzer|call box|callbox|building|apartment|keypad|fob|door was locked)/.test(t))return'access';
 if(/\b(address|wrong house|doesn'?t exist|does not exist|can'?t find|cannot find|no such|vacant)/.test(t))return'address';
 if(/\b(closed|shut)\b/.test(t))return'closed';
 if(/\b(signature|sign for|nobody home|no one home|nobody's home|not home|no answer|nobody answered)/.test(t))return'signature';
 if(/\b(refus|didn'?t want|rejected|return to sender|turned (it )?down)/.test(t))return'refused';
 if(/\b(damag|broken|crushed|wet|leak|torn|ripped|smashed)/.test(t))return'damaged';
 return'other'}
const snapMins=m=>MINS.reduce((a,b)=>Math.abs(b-m)<Math.abs(a-m)?b:a,MINS[0]);
export function parse(text,o){o=o||{};let t=String(text||'').toLowerCase().trim().replace(/[’`]/g,"'");
 if(o.wake){const m=t.match(/\b(?:hey |ok |okay )?route\b[\s,]*(.*)$/);if(!m)return{cmd:'none'};t=/^(is )?(done|finished|complete)\b/.test(m[1])?'route done':m[1]}
 t=t.replace(/\b(next|this|that|last|the|which|each|every) one\b/g,'$1').replace(/\bone (more|of|at a time)\b/g,' ');
 const N=numbers(t),nums=N.map(x=>x.v);
 if(/\b(undo|oops|scratch that|cancel that|wrong one|take that back|my bad)\b/.test(t))return{cmd:'undo'};
 if(/\b(stop listening|hands ?free off|turn (it )?off|stop hands ?free|go away)\b/.test(t))return{cmd:'off'};
 if(/\b(running late|i'?m late|i am late|gonna be late|going to be late|be late|late by|behind schedule)\b/.test(t)){
  let m=0;const mm=t.match(/(\d+|[a-z]+(?: [a-z]+)?)\s*(?:min|minute)/);if(/half (an )?hour/.test(t))m=30;else if(/\b(an|one) hour\b/.test(t))m=60;else if(/\b(quarter)\b/.test(t))m=15;else if(nums.length)m=+nums[0];
  let r='other';for(const [k,re] of LATE_R)if(re.test(t)){r=k;break}return{cmd:'late',mins:m?snapMins(m):0,reason:r,raw:mm?mm[0]:''}}
 const und=/\b(can'?t|cannot|can not|couldn'?t|could not|unable to|didn'?t|did not|not able to)\s+(deliver|drop|leave)|\bnot delivered\b|\bundeliver|\bfailed\b|\bno delivery\b|\bbring(ing)? (it )?back\b/.test(t);
 if(und){let rest=t;N.forEach(x=>{rest=rest.replace(new RegExp('\\b'+x.v+'\\b'),' ')});
  rest=rest.replace(/\b(i |we )?(can'?t|cannot|can not|couldn'?t|could not|unable to|didn'?t|did not|not able to)\s+(deliver|drop( off)?|leave)( it| package| number)?\b|\bnot delivered\b|\bundeliverable\b|\bfailed\b|\bpackage\b|\bnumber\b|\bbecause\b|\bthe\b/g,' ');
  rest=toks(rest).filter(w=>!(isNW(w)&&!STRICT.has(w))).join(' ').trim();return{cmd:'und',nums,reason:reasonOf(t),note:rest.slice(0,200)}}
 if(/\b(how many|what'?s left|whats left|left to go|how much left|remaining|to go|count)\b/.test(t))return{cmd:'left'};
 if(/\b(route done|route is done|i'?m done|i am done|all done|finished( my)?( route)?|done for the day|route finished|that'?s all|last one done)\b/.test(t)&&!nums.length)return{cmd:'routedone'};
 if(/\b(deliver(ed)?|done|dropped|drop off|dropped off|complete(d)?)\b/.test(t))return{cmd:'dlv',nums};
 if(/\b(next|what'?s next|which one|where to)\b/.test(t))return{cmd:'next'};
 if(/\b(help|what can i say|commands)\b/.test(t))return{cmd:'help'};
 if(nums.length&&o.bare)return{cmd:'dlv',nums};
 return{cmd:'none',nums}}

const CSS=`
.hfc{position:relative;overflow:hidden}
.hfc-top{display:flex;align-items:center;gap:12px}
.hfc-ic{width:46px;height:46px;border-radius:14px;flex:none;display:grid;place-items:center;background:linear-gradient(135deg,rgba(212,175,55,.28),rgba(212,175,55,.06));border:1px solid rgba(212,175,55,.45);color:#f3d77a}
.hfc svg,.hfo svg{width:22px;height:22px;fill:none;stroke:currentColor;stroke-width:1.9;stroke-linecap:round;stroke-linejoin:round;flex:none}
.hfc-t{flex:1;min-width:0}.hfc-t b{display:block;font:700 18px/1.2 'Space Grotesk',Inter,sans-serif}.hfc-t small{display:block;color:var(--soft,#a8a29a);font-size:13.5px;margin-top:2px}
.hfc-go{flex:none;min-height:52px;min-width:96px;padding:0 16px;border-radius:999px;border:0;font:800 16px/1 Inter,system-ui,sans-serif;color:#141005;background:linear-gradient(135deg,#f4dc8a,#d4af37 55%,#b8902a);cursor:pointer;box-shadow:0 6px 18px rgba(212,175,55,.25)}
.hfc-go[aria-checked=true]{background:#1d1708;color:#f3d77a;border:1px solid #d4af37;box-shadow:none}.hfc-go:disabled{opacity:.5}
.hfc-safe{display:flex;gap:8px;align-items:flex-start;margin:10px 0 0;color:#f3d77a;font-size:13px;line-height:1.35}.hfc-safe svg{width:18px;height:18px}
.mprow.hfdone .mpnd{display:none}.hfpill{flex:none;white-space:nowrap;padding:5px 10px;border-radius:999px;border:1px solid rgba(143,227,168,.5);background:rgba(143,227,168,.1);color:#8fe3a8;font:700 12.5px/1.2 Inter,system-ui,sans-serif}
.hfo{position:fixed;inset:0;z-index:2147483500;background:radial-gradient(120% 70% at 50% 0%,#1d1708 0%,#0b0b0b 60%);color:#f5f1e6;font:17px/1.35 Inter,system-ui,sans-serif;display:flex;flex-direction:column;box-sizing:border-box;padding:calc(10px + env(safe-area-inset-top)) 14px calc(10px + env(safe-area-inset-bottom));overflow:auto;overscroll-behavior:contain;-webkit-text-size-adjust:100%}
.hfo *{box-sizing:border-box}
.hfo-hd{display:flex;align-items:center;gap:10px;flex:none}
.hfo-dot{width:14px;height:14px;border-radius:50%;background:#666;flex:none}.hfo.live .hfo-dot{background:#e5534b;box-shadow:0 0 0 0 #e5534b88;animation:hfP 1.3s infinite}
@keyframes hfP{70%{box-shadow:0 0 0 12px #e5534b00}100%{box-shadow:0 0 0 0 #e5534b00}}
.hfo-hd b{flex:1;min-width:0;font:700 20px/1.1 'Space Grotesk',Inter,sans-serif;color:#d4af37}
.hfo-hd .st{display:block;font:600 13px/1.2 Inter,system-ui,sans-serif;color:#a8a29a;margin-top:2px}
.hfo-x{min-height:48px;padding:0 16px;border-radius:999px;border:1px solid #555;background:#161616;color:#eee;font:700 16px/1 Inter,system-ui,sans-serif;cursor:pointer;display:inline-flex;align-items:center;gap:6px}
.hfo-big{flex:none;display:flex;align-items:stretch;gap:10px;margin:14px 0 10px}
.hfo-big>div{flex:1;min-width:0;border-radius:18px;border:1px solid rgba(212,175,55,.35);background:rgba(255,255,255,.03);padding:10px 12px}
.hfo-big .k{display:block;font:700 11.5px/1.2 Inter,system-ui,sans-serif;letter-spacing:.12em;color:#a8a29a}
.hfo-big .v{display:block;font:700 46px/1.05 'Space Grotesk',Inter,sans-serif;color:#f3d77a;font-variant-numeric:tabular-nums;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.hfo-big .v.sm{font-size:30px;line-height:1.5}
.hfo-heard{flex:none;min-height:48px;margin:0 0 8px;padding:10px 12px;border-radius:14px;background:#141414;border:1px solid #2b2b2b;font-size:18px;word-break:break-word}.hfo-heard i{font-style:normal;color:#8a8172}
.hfo-last{flex:none;display:flex;align-items:center;gap:10px;margin:0 0 10px;padding:10px 12px;border-radius:14px;border:1px solid rgba(143,227,168,.45);background:rgba(143,227,168,.07);font-weight:700;font-size:17px}
.hfo-last.bad{border-color:rgba(255,138,128,.5);background:rgba(255,138,128,.08);color:#ffb3ab}.hfo-last.info{border-color:rgba(212,175,55,.4);background:rgba(212,175,55,.06);color:#f3d77a}
.hfo-last span{flex:1;min-width:0}.hfo-last button{flex:none;min-height:44px;padding:0 12px;border-radius:12px;border:1px solid #555;background:#161616;color:#eee;font:700 15px Inter,system-ui,sans-serif;cursor:pointer;display:inline-flex;align-items:center;gap:6px}
.hfo-main{flex:1 0 auto;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;min-height:150px}
.hfo-ring{width:150px;height:150px;border-radius:50%;display:grid;place-items:center;border:2px solid rgba(212,175,55,.5);background:radial-gradient(circle,rgba(212,175,55,.2),rgba(212,175,55,.02) 70%);color:#f3d77a}
.hfo.live .hfo-ring{animation:hfR 2s ease-in-out infinite}@keyframes hfR{50%{transform:scale(1.06);border-color:#d4af37}}
.hfo-ring svg{width:56px;height:56px}
.hfo-tip{margin:0;text-align:center;color:#a8a29a;font-size:15px;max-width:420px}.hfo-tip b{color:#f5f1e6}
.hfo-ptt{width:180px;height:180px;border-radius:50%;border:0;cursor:pointer;color:#141005;background:radial-gradient(circle at 35% 30%,#f8e7a6,#d4af37 55%,#a8821f);box-shadow:0 0 0 6px rgba(212,175,55,.18),0 14px 34px rgba(0,0,0,.6);display:grid;place-items:center;font:800 18px/1.2 Inter,system-ui,sans-serif;-webkit-tap-highlight-color:transparent}
.hfo-ptt span{display:flex;flex-direction:column;align-items:center;gap:8px}.hfo-ptt svg{width:48px;height:48px}
.hfo-ptt[aria-pressed=true]{background:#e5534b;color:#fff;animation:hfR 1.2s ease-in-out infinite}
.hfo-pad{width:100%;max-width:420px}
.hfo-disp{height:64px;border-radius:14px;border:1px solid #d4af37;background:#0b0b0b;display:flex;align-items:center;justify-content:center;font:700 40px/1 'Space Grotesk',Inter,sans-serif;color:#f3d77a;letter-spacing:.06em;margin:0 0 8px}.hfo-disp.empty{font-size:17px;color:#8a8172;letter-spacing:0;font-family:Inter,system-ui,sans-serif;font-weight:600}
.hfo-keys{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}
.hfo-keys button{min-height:62px;border-radius:14px;border:1px solid #3a3528;background:#161411;color:#f5f1e6;font:700 28px/1 'Space Grotesk',Inter,sans-serif;cursor:pointer;display:grid;place-items:center}
.hfo-keys button:active{background:#2a2414}
.hfo-act{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:8px}
.hfo-act button,.hfo-quick button,.hfo-rs button{min-height:58px;border-radius:14px;font:800 17px/1.15 Inter,system-ui,sans-serif;cursor:pointer;border:1px solid #555;background:#161616;color:#eee;padding:4px 8px;display:inline-flex;align-items:center;justify-content:center;gap:8px}
.hfo-act .dl{background:linear-gradient(135deg,#f4dc8a,#d4af37 55%,#b8902a);border-color:#d4af37;color:#141005}.hfo-act .nd{border-color:rgba(255,138,128,.6);color:#ffb3ab;background:rgba(255,138,128,.08)}
.hfo-act button:disabled{opacity:.4}
.hfo-rs{display:grid;grid-template-columns:1fr 1fr;gap:8px;width:100%;max-width:420px}.hfo-rs p{grid-column:1/-1;margin:0;font-weight:700;color:#ffb3ab}
.hfo-rs button{min-height:54px;font-size:15.5px;font-weight:700}
.hfo-cmd{display:flex;gap:8px;width:100%;max-width:420px;margin-top:8px}.hfo-cmd input{flex:1;min-width:0;height:50px;border-radius:12px;border:1px solid #444;background:#111;color:#fff;font-size:17px;padding:0 12px}
.hfo-cmd button{flex:none;min-height:50px;padding:0 14px;border-radius:12px;border:1px solid #555;background:#161616;color:#eee;font:700 15px Inter,system-ui,sans-serif;cursor:pointer}
.hfo-quick{flex:none;display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin:10px 0 8px}.hfo-quick button{min-height:52px;font-size:15px;font-weight:700;flex-direction:column;gap:3px}
.hfo-seg{flex:none;display:flex;gap:6px;padding:4px;border-radius:14px;background:#141414;border:1px solid #2b2b2b}
.hfo-seg button{flex:1;min-height:46px;border-radius:10px;border:0;background:transparent;color:#bbb;font:700 14.5px/1.15 Inter,system-ui,sans-serif;cursor:pointer;padding:2px 4px}.hfo-seg button[aria-pressed=true]{background:#d4af37;color:#111}
.hfo-safe{flex:none;display:flex;gap:8px;align-items:flex-start;margin:10px 0 0;color:#f3d77a;font-size:14px;line-height:1.35}
.hfo-wake{flex:none;display:flex;align-items:center;justify-content:space-between;gap:10px;margin:8px 0 0;color:#a8a29a;font-size:14px}.hfo-wake button{min-height:44px;padding:0 12px;border-radius:999px;border:1px solid #555;background:#161616;color:#eee;font:700 14px Inter,system-ui,sans-serif;cursor:pointer;flex:none}.hfo-wake button[aria-pressed=true]{border-color:#d4af37;color:#f3d77a}
@media (max-height:700px){.hfo-big .v{font-size:36px}.hfo-ring{width:110px;height:110px}.hfo-ptt{width:140px;height:140px}.hfo-keys button{min-height:52px}.hfo-act button{min-height:52px}}
@media (max-width:360px){.hfo-big .v{font-size:36px}.hfo-quick button{font-size:13.5px}}
@media (prefers-reduced-motion:reduce){.hfo-ring,.hfo-dot,.hfo-ptt{animation:none!important}}`;

export function mountHandsFree(ctx){
 const {fs,key,fb}=ctx;let P=ctx.P||{};const RO=!!ctx.readOnly,today=()=>ctx.today();
 if(P.gone)return{refresh(){},destroy(){},get state(){return null}};// let go / blacklisted: nothing new
 if(!document.getElementById('hfCss')){const s=document.createElement('style');s.id='hfCss';s.textContent=CSS;document.head.appendChild(s)}
 const DK=()=>'hf:done:'+key+':'+today();
 const S={und:{},on:false,mode:'',rec:null,recOn:false,restarts:0,heard:'',last:null,undo:[],pad:'',padStep:'',speakUntil:0,spoken:[],writes:0,liveAt:0,liveTm:0,hidden:false,wake:ls.get('hf:wake',false),err:'',done:{}};
 const loadDone=()=>{S.done={...ls.get(DK(),{})};(P.dlv||[]).forEach(t=>{if(!S.done[t])S.done[t]={at:0,via:'sync'}})};loadDone();
 const saveDone=()=>ls.set(DK(),S.done);
 const base=()=>({driverId:P.driverId,portal:key});
 const support={rec:!!REC(),cont:!!REC()&&!IOS};
 const autoMode=()=>support.cont?'listen':support.rec?'ptt':'pad';

 // ---------- packages
 function items(){let L=[];try{L=ctx.list?ctx.list():[]}catch(e){L=[]}
  if(!L.length){const N=P.pkn||{};L=(P.pkgs||[]).map(t=>({t,n:N[t]||'',a:true,s:false,u:null}))}return L}
 const isDone=t=>!!S.done[t];
 function remaining(){const L=items(),assigned=L.some(x=>x.a),pool=assigned?L.filter(x=>x.a):L;return pool.filter(x=>!x.u&&!S.und[x.t]&&!isDone(x.t))}
 const byNum=(a,b)=>a.n&&b.n?(+a.n-+b.n)||a.t.localeCompare(b.t):a.n?-1:b.n?1:a.t.localeCompare(b.t);
 const nextOne=()=>remaining().sort(byNum)[0]||null;
 const label=x=>x.n?'#'+x.n:'…'+x.t.slice(-4);
 const spoken=x=>x.n?words(x.n):'ending in '+x.t.slice(-4).split('').join(' ');
 function find(n){n=String(n);const L=items();let m=L.filter(x=>x.n===n);if(!m.length&&n.length>=4)m=L.filter(x=>x.t.endsWith(n));return m}

 // ---------- voice out
 let voice=null;const SS=()=>window.speechSynthesis;
 function pick(){try{const V=SS().getVoices()||[];voice=V.find(v=>/en[-_]US/i.test(v.lang)&&/samantha|google us|aaron|nicky/i.test(v.name))||V.find(v=>/en[-_]US/i.test(v.lang))||V.find(v=>/^en/i.test(v.lang))||null}catch(e){}}
 function say(t){S.spoken.push(t);if(S.spoken.length>60)S.spoken.shift();S.speakUntil=Date.now()+Math.min(6000,600+t.length*70);if(!SS())return;try{SS().cancel();const u=new SpeechSynthesisUtterance(t);u.lang='en-US';u.rate=1.05;if(!voice)pick();if(voice)u.voice=voice;u.onend=()=>{S.speakUntil=Date.now()+250};SS().speak(u)}catch(e){}}
 function tone(ok){try{navigator.vibrate&&navigator.vibrate(ok?40:[50,60,50])}catch(e){}try{const C=window.AudioContext||window.webkitAudioContext;if(!C)return;const c=tone.c||(tone.c=new C()),o=c.createOscillator(),g=c.createGain();o.frequency.value=ok?990:300;g.gain.value=.07;o.connect(g);g.connect(c.destination);o.start();o.stop(c.currentTime+(ok?.08:.16))}catch(e){}}
 const leftTxt=()=>{const n=remaining().length;return n===0?'all done':n+' left'};

 // ---------- writes (only the driver's own docs; the rules check the private link and that the package is theirs today)
 // Firestore keeps writes on the phone when there's no signal and sends them later; don't make the driver wait for that.
 const settle=p=>Promise.race([p.then(()=>'ok'),new Promise(r=>setTimeout(()=>r('queued'),2500))]);
 async function writeDlv(x,via){const v={...base(),date:today(),tracking:x.t,at:fb.serverTimestamp(),via};S.writes++;return settle(fb.setDoc(fb.doc(fs,'dlv/'+key+'_'+x.t),v))}
 async function writeUnd(x,reason,note){const v={...base(),date:today(),tracking:x.t,reason,note:String(note||'').slice(0,200),status:'open',at:fb.serverTimestamp()};if(/^[0-9]{1,6}$/.test(String(x.n||'')))v.num=String(x.n);S.writes++;return settle(fb.setDoc(fb.doc(fs,'undeliv/'+key+'_'+x.t),v))}
 function liveStatus(){const L=ls.get('dxLive:'+key,null);return L&&L.date===today()?L.status:'out'}
 async function writeLive(status){clearTimeout(S.liveTm);S.liveTm=0;S.liveAt=Date.now();const left=Math.min(400,remaining().length),st=status||liveStatus();
  const v={...base(),date:today(),status:st==='done'&&!status?'out':st,left,at:fb.serverTimestamp()};
  try{await settle(fb.setDoc(fb.doc(fs,'live/'+key),v));ls.set('dxLive:'+key,{date:v.date,status:v.status,left:v.left,ms:Date.now()})}catch(e){}}
 // Keep the office's "packages left" fresh without a write on every package: at most one a minute (and right away at 0).
 function liveSoon(){if(RO)return;const n=remaining().length,gap=Date.now()-S.liveAt;if(n===0||gap>60000){writeLive();return}if(!S.liveTm)S.liveTm=setTimeout(()=>writeLive(),60000-gap)}

 // ---------- actions
 const msg=(text,kind,undo)=>{S.last={text,kind:kind||'ok',undo:!!undo,at:Date.now()};paint()};
 async function deliver(n,via){if(RO){msg('View only. Nothing is saved.','info');return}
  const x=n==null?nextOne():null,m=x?[x]:find(n);
  if(!m.length){tone(false);say("I can't find "+words(n)+' on your list');msg('#'+n+' isn\u2019t on your list','bad');return}
  if(m.length>1){tone(false);say('More than one package ends in '+words(n)+'. Use the keypad.');msg('More than one package matches '+n,'bad');return}
  const p=m[0];if(isDone(p.t)){say(spoken(p)+' is already delivered');msg(label(p)+' was already delivered','info');return}
  if(p.u||S.und[p.t]){say(spoken(p)+' is marked not delivered. Say undo, or tell the office.');msg(label(p)+' is marked not delivered','info');return}
  S.done[p.t]={at:Date.now(),via};saveDone();S.undo.push({k:'dlv',x:p});deco();tone(true);
  let r='ok';try{r=await writeDlv(p,via)}catch(e){delete S.done[p.t];saveDone();S.undo.pop();deco();tone(false);say(spoken(p)+' not saved. Try again.');msg(label(p)+' not saved \u2014 '+(/permission/i.test(String(e&&e.message))?'it isn\u2019t on today\u2019s list for you':'check your signal'),'bad');return}
  say(spoken(p)+' delivered, '+leftTxt()+(r==='queued'?'. Saved on your phone, it sends when you have signal':''));msg(label(p)+' delivered'+(r==='queued'?' \u00b7 sends when you have signal':''),'ok',true);liveSoon()}
 async function notDelivered(n,reason,note,via){if(RO){msg('View only. Nothing is saved.','info');return}
  const m=n==null?[]:find(n);if(n==null){say('Which number? Say can\u2019t deliver, then the number and why.');msg('Say the number too','info');return}
  if(!m.length){tone(false);say("I can't find "+words(n)+' on your list');msg('#'+n+' isn\u2019t on your list','bad');return}
  if(m.length>1){tone(false);say('More than one package matches. Use the keypad.');msg('More than one package matches '+n,'bad');return}
  const p=m[0];if(p.u||S.und[p.t]){say(spoken(p)+' is already reported');msg(label(p)+' was already reported','info');return}
  if(isDone(p.t)){delete S.done[p.t];saveDone();try{await fb.deleteDoc(fb.doc(fs,'dlv/'+key+'_'+p.t))}catch(e){}}
  reason=RN[reason]?reason:'other';tone(true);let r='ok';
  try{r=await writeUnd(p,reason,note)}catch(e){tone(false);say(spoken(p)+' not saved. Try again.');msg(label(p)+' not saved \u2014 check your signal','bad');return}
  const rec={tracking:p.t,date:today(),reason,status:'open'};p.u=rec;S.und[p.t]=1;S.undo.push({k:'und',x:p});try{ctx.onUnd&&ctx.onUnd(rec)}catch(e){}deco();
  say(spoken(p)+' not delivered, '+SAY_R[reason]+'. '+leftTxt()+'. Bring it back to the warehouse.');msg(label(p)+' not delivered \u00b7 '+RN[reason]+(r==='queued'?' \u00b7 sends when you have signal':''),'bad',true);liveSoon()}
 async function undo(){if(RO)return;const u=S.undo.pop();if(!u){say('Nothing to undo');msg('Nothing to undo','info');return}const p=u.x;
  if(u.k==='dlv'){try{await settle(fb.deleteDoc(fb.doc(fs,'dlv/'+key+'_'+p.t)));delete S.done[p.t];saveDone();deco();say('Undone. '+spoken(p)+' is not delivered yet. '+leftTxt());msg('Undone: '+label(p)+' back on your list','info');liveSoon()}
   catch(e){S.undo.push(u);say('I couldn\u2019t undo that. Tell the office.');msg('Couldn\u2019t undo '+label(p)+'. Text the office.','bad')}return}
  if(u.k==='und'){try{await settle(fb.deleteDoc(fb.doc(fs,'undeliv/'+key+'_'+p.t)));p.u=null;delete S.und[p.t];try{ctx.onUnundo&&ctx.onUnundo(p.t)}catch(e){}deco();say('Undone. '+spoken(p)+' is back on your list. '+leftTxt());msg('Undone: '+label(p)+' back on your list','info');liveSoon()}
   catch(e){say('That one can\u2019t be undone from here. Text the office.');msg('Couldn\u2019t undo '+label(p)+'. Text the office at 520-370-2162.','bad')}}}
 async function late(mins,reason){if(RO){msg('View only. Nothing is saved.','info');return}if(!mins){say('How late? Say running late, then the minutes.');msg('Say how many minutes','info');return}
  const v={...base(),date:today(),reason,mins,note:'',at:fb.serverTimestamp()};
  try{await settle(fb.setDoc(fb.doc(fs,'late/'+key+'_'+today()),v));try{ctx.onLate&&ctx.onLate(v)}catch(e){}tone(true);say('Told the office you\u2019re about '+mins+' minutes late');msg('Office told: about '+mins+' min late','info')}
  catch(e){tone(false);say('That didn\u2019t send. Try again.');msg('Late notice didn\u2019t send','bad')}}
 async function routeDone(){if(RO)return;const n=remaining().length;await writeLive('done');tone(true);say(n?'Route marked done. '+n+' still on your list, bring them back to the warehouse.':'Route done. Great work.');msg('Route marked done'+(n?' \u00b7 '+n+' still on your list':''),'ok')}
 function sayLeft(){const n=remaining().length,x=nextOne();say(n===0?'All done. Nothing left.':n+' left. Next is '+spoken(x));msg(n+' left','info')}
 function sayNext(){const x=nextOne();if(!x){say('Nothing left. Say route done when you finish.');msg('Nothing left','info');return}say('Next is '+spoken(x)+'. '+leftTxt());msg('Next: '+label(x),'info')}
 function help(){say('Say delivered and the number. Or can\u2019t deliver, the number, and why. You can also say undo, next, how many left, or running late twenty minutes.');msg('Say \u201cdelivered 503\u201d or \u201ccan\u2019t deliver 504 gate locked\u201d','info')}
 // One thing heard. o.direct: from the keypad / tap to talk (no wake word needed).
 async function heard(text,o){o=o||{};if(!S.on&&!o.force)return;text=String(text||'').trim();if(!text)return;S.heard=text;
  const c=parse(text,{wake:S.wake&&S.mode==='listen'&&!o.direct,bare:o.direct});paint();
  switch(c.cmd){
   case'dlv':if(c.nums.length){for(const n of c.nums.slice(0,6))await deliver(n,o.via||'voice')}else await deliver(null,o.via||'voice');break;
   case'und':await notDelivered(c.nums[0]==null?null:c.nums[0],c.reason,c.note,o.via||'voice');break;
   case'undo':await undo();break;case'left':sayLeft();break;case'next':sayNext();break;case'late':await late(c.mins,c.reason);break;
   case'routedone':await routeDone();break;case'help':help();break;case'off':setOn(false);break;
   default:if(!S.wake||o.direct){tone(false);msg('Didn\u2019t catch a command. Say \u201chelp\u201d.','info')}}}

 // ---------- listening
 function stopRec(){const r=S.rec;S.rec=null;S.recOn=false;try{r&&r.abort()}catch(e){}}
 function startRec(cont){const R=REC();if(!R){setMode('pad');return}stopRec();let r;try{r=new R()}catch(e){setMode('pad');return}
  S.rec=r;r.lang='en-US';r.continuous=!!cont;r.interimResults=true;r.maxAlternatives=1;S.err='';
  r.onstart=()=>{S.recOn=true;paint()};
  r.onresult=ev=>{let fin='',inter='';for(let k=ev.resultIndex||0;k<ev.results.length;k++){const x=ev.results[k];if(x.isFinal)fin+=x[0].transcript+' ';else inter+=x[0].transcript+' '}
   if(Date.now()<S.speakUntil)return;// the phone is talking: don't hear ourselves
   if(inter.trim()&&!fin.trim()){S.heard='';const h=ov&&ov.querySelector('.hfo-heard');if(h)h.innerHTML='<i>'+esc(inter.trim())+'</i>';return}
   if(fin.trim())heard(fin.trim(),{direct:!cont,via:'voice'})};
  r.onerror=ev=>{const e=ev&&ev.error||'';if(/not-allowed|service-not-allowed|audio-capture/.test(e)){S.err=e==='audio-capture'?'No microphone found.':'The microphone is blocked. Allow it in Settings, or use the keypad.';stopRec();setMode('pad')}};
  r.onend=()=>{if(S.rec!==r)return;S.rec=null;S.recOn=false;if(S.on&&S.mode==='listen'&&cont&&!S.hidden){if(S.restarts++<400)setTimeout(()=>{if(S.on&&S.mode==='listen'&&!S.rec&&!S.hidden)startRec(true)},300)}paint()};
  try{r.start();S.recOn=true}catch(e){S.rec=null;S.recOn=false}paint()}
 function setMode(m){if(!['listen','ptt','pad'].includes(m))m=autoMode();if(m==='listen'&&!support.rec)m='pad';if(m==='ptt'&&!support.rec)m='pad';S.mode=m;ls.set('hf:mode:'+(IOS?'i':'a'),m);stopRec();S.restarts=0;S.pad='';S.padStep='';
  if(S.on&&m==='listen')startRec(true);paint()}
 const onVis=()=>{S.hidden=document.visibilityState==='hidden';if(!S.on)return;if(S.hidden)stopRec();else if(S.mode==='listen'&&!S.rec)startRec(true);paint()};
 document.addEventListener('visibilitychange',onVis);

 // ---------- screens
 let card=null,ov=null;
 function renderCard(){const host=ctx.host||document.getElementById('mypk');if(!host||!host.parentNode)return;const L=items();
  if(!card||!card.isConnected){card=document.getElementById('hfCard')||document.createElement('section');card.id='hfCard';host.parentNode.insertBefore(card,host)}
  if(!P.crew||!L.length){card.innerHTML='';card.hidden=true;return}card.hidden=false;
  const h=`<div class="card hfc"><div class="hfc-top"><span class="hfc-ic">${svg('mic')}</span><div class="hfc-t"><b>Hands-free</b><small>${support.rec?'Say \u201cdelivered 503\u201d or \u201ccan\u2019t deliver 504 gate locked\u201d.':'Big keypad: tap the number, then Delivered.'}</small></div>
   <button type="button" class="hfc-go" role="switch" aria-checked="${S.on}" data-hf="toggle"${RO?' disabled':''}>${S.on?'Open':'Start'}</button></div>
   ${RO?'<p class="hfc-safe">View only. The driver uses this on their phone.</p>':`<p class="hfc-safe">${svg('warn')}<span>${SAFE}</span></p>`}</div>`;
  if(card._h!==h){card.innerHTML=h;card._h=h}}
 function padHtml(){const pk=S.pad,step=S.padStep;
  if(step==='why')return`<div class="hfo-rs"><p>Why couldn\u2019t you deliver ${esc(pk?'#'+pk:'it')}?</p>${REASONS.map(([k,l])=>`<button type="button" data-hfr="${k}">${esc(l)}</button>`).join('')}<button type="button" data-hf="padback" style="grid-column:1/-1">Back</button></div>`;
  return`<div class="hfo-pad"><div class="hfo-disp${pk?'':' empty'}" aria-live="polite">${pk?'#'+esc(pk):'Tap the number on the box'}</div>
  <div class="hfo-keys">${[1,2,3,4,5,6,7,8,9].map(n=>`<button type="button" data-hfk="${n}">${n}</button>`).join('')}<button type="button" data-hfk="del" aria-label="Delete">${svg('del')}</button><button type="button" data-hfk="0">0</button><button type="button" data-hf="padnext" aria-label="Fill in the next package">${svg('next')}</button></div>
  <div class="hfo-act"><button type="button" class="dl" data-hf="paddl"${pk?'':' disabled'}>${svg('ok')}Delivered</button><button type="button" class="nd" data-hf="padnd"${pk?'':' disabled'}>${svg('x')}Can\u2019t deliver</button></div>
  ${support.rec?'':`<div class="hfo-cmd"><input type="text" id="hfCmd" autocomplete="off" autocorrect="off" enterkeyhint="send" placeholder="Or type / dictate: delivered 503" aria-label="Type or dictate a command"><button type="button" data-hf="cmd">Send</button></div>`}</div>`}
 function paint(){renderCard();if(!S.on){if(ov){ov.remove();ov=null}return}
  if(!ov||!ov.isConnected){ov=document.createElement('div');ov.id='hfOv';ov.className='hfo';ov.setAttribute('role','dialog');ov.setAttribute('aria-label','Hands-free');ov.addEventListener('click',onClick);ov.addEventListener('keydown',onKey);document.documentElement.appendChild(ov)}
  const live=S.mode==='listen'?S.recOn&&!S.hidden:S.mode==='ptt'?S.recOn:false;ov.classList.toggle('live',!!live);
  const n=remaining().length,x=nextOne(),L=S.last&&Date.now()-S.last.at<60000?S.last:null;
  const stTxt=S.mode==='listen'?(live?(S.wake?'Listening \u00b7 say \u201croute\u201d first':'Listening'):'Paused'):S.mode==='ptt'?(live?'Listening\u2026':'Tap the button and speak'):'Keypad';
  const modes=[support.cont||support.rec?['listen','Voice']:null,support.rec?['ptt','Tap to talk']:null,['pad','Keypad']].filter(Boolean);
  const main=S.mode==='pad'?padHtml():S.mode==='ptt'?`<button type="button" class="hfo-ptt" data-hf="ptt" aria-pressed="${!!live}"><span>${svg('mic')}${live?'Listening\u2026':'Tap and speak'}</span></button><p class="hfo-tip">Say <b>\u201cdelivered 503\u201d</b>, <b>\u201ccan\u2019t deliver 504 gate locked\u201d</b>, <b>\u201cnext\u201d</b> or <b>\u201cundo\u201d</b>.</p>`
   :`<div class="hfo-ring">${svg('mic')}</div><p class="hfo-tip">${S.wake?'Start with <b>\u201croute\u201d</b>: ':''}Say <b>\u201cdelivered 503\u201d</b>, <b>\u201ccan\u2019t deliver 504 gate locked\u201d</b>, <b>\u201chow many left\u201d</b>, <b>\u201cnext\u201d</b>, <b>\u201cundo\u201d</b> or <b>\u201crunning late 20 minutes\u201d</b>.</p>`;
  const keepPad=S.mode==='pad'&&ov.querySelector('.hfo-pad, .hfo-rs');const cmdV=ov.querySelector('#hfCmd')?ov.querySelector('#hfCmd').value:'';
  ov.innerHTML=`<div class="hfo-hd"><span class="hfo-dot" aria-hidden="true"></span><b>Hands-free<span class="st">${esc(stTxt)}</span></b><button type="button" class="hfo-x" data-hf="off">${svg('x')}Stop</button></div>
  <div class="hfo-big"><div><span class="k">NEXT</span><span class="v${x&&!x.n?' sm':''}">${x?esc(label(x)):'\u2014'}</span></div><div><span class="k">LEFT</span><span class="v">${n}</span></div></div>
  ${S.err?`<div class="hfo-last bad">${svg('warn')}<span>${esc(S.err)}</span></div>`:''}
  ${S.mode!=='pad'?`<div class="hfo-heard" aria-live="polite">${S.heard?'\u201c'+esc(S.heard)+'\u201d':'<i>Heard words show here</i>'}</div>`:''}
  ${L?`<div class="hfo-last ${L.kind==='bad'?'bad':L.kind==='info'?'info':''}" role="status">${svg(L.kind==='bad'?'warn':L.kind==='info'?'list':'ok')}<span>${esc(L.text)}</span>${L.undo&&S.undo.length?`<button type="button" data-hf="undo">${svg('undo')}Undo</button>`:''}</div>`:''}
  <div class="hfo-main">${main}</div>
  <div class="hfo-quick"><button type="button" data-hf="next">${svg('next')}Next</button><button type="button" data-hf="left">${svg('list')}How many left</button><button type="button" data-hf="done">${svg('flag')}Route done</button></div>
  ${modes.length>1?`<div class="hfo-seg" role="group" aria-label="How to use it">${modes.map(([k,l])=>`<button type="button" data-hfm="${k}" aria-pressed="${S.mode===k}">${l}</button>`).join('')}</div>`:''}
  ${S.mode==='listen'?`<div class="hfo-wake"><span>Wake word: say \u201croute\u201d before each command</span><button type="button" data-hf="wake" aria-pressed="${S.wake}">${S.wake?'On':'Off'}</button></div>`:''}
  <p class="hfo-safe">${svg('warn')}<span>${SAFE}</span></p>`;
  const ci=ov.querySelector('#hfCmd');if(ci&&cmdV)ci.value=cmdV;
  if(!keepPad&&S.mode==='pad'){const f=ov.querySelector('[data-hfk="1"]');f&&f.focus({preventScroll:true})}}
 function deco(){const host=ctx.host||document.getElementById('mypk');if(!host)return;host.querySelectorAll('.mprow').forEach(r=>{const s=r.querySelector('.mpt span');if(!s)return;const t=s.textContent.trim(),d=isDone(t)&&!r.querySelector('.pill');
  r.classList.toggle('hfdone',d);let p=r.querySelector('.hfpill');if(d&&!p){p=document.createElement('span');p.className='hfpill';p.textContent='Delivered \u2713';r.insertBefore(p,r.querySelector('.mpnd'))}else if(!d&&p)p.remove()})}
 let mo=null;const watchHost=()=>{const host=ctx.host||document.getElementById('mypk');if(!host||mo)return;mo=new MutationObserver(()=>{mo.disconnect();try{deco();renderCard()}finally{mo.observe(host,{childList:true,subtree:true})}});mo.observe(host,{childList:true,subtree:true})};
 function padKey(k){if(k==='del')S.pad=S.pad.slice(0,-1);else if(S.pad.length<6)S.pad+=k;paint()}
 async function onClick(e){const b=e.target.closest('[data-hf],[data-hfk],[data-hfm],[data-hfr]');if(!b)return;e.preventDefault();e.stopPropagation();
  if(b.dataset.hfk)return padKey(b.dataset.hfk);if(b.dataset.hfm)return setMode(b.dataset.hfm);
  if(b.dataset.hfr){const n=S.pad;S.padStep='';S.pad='';paint();return notDelivered(n,b.dataset.hfr,'','keypad')}
  const a=b.dataset.hf;
  if(a==='off')return setOn(false);if(a==='undo')return undo();if(a==='next')return sayNext();if(a==='left')return sayLeft();if(a==='done')return routeDone();
  if(a==='wake'){S.wake=!S.wake;ls.set('hf:wake',S.wake);return paint()}
  if(a==='ptt'){if(S.recOn){stopRec();paint()}else startRec(false);return}
  if(a==='padnext'){const x=nextOne();S.pad=x&&x.n?x.n:'';if(!S.pad&&x)msg('Next ('+label(x)+') has no number on the box. Use My packages.','info');return paint()}
  if(a==='paddl'){const n=S.pad;S.pad='';paint();return deliver(n,'keypad')}
  if(a==='padnd'){S.padStep='why';return paint()}if(a==='padback'){S.padStep='';return paint()}
  if(a==='cmd'){const i=ov.querySelector('#hfCmd');const v=i?i.value:'';if(i)i.value='';return heard(v,{direct:true,via:'keypad'})}}
 function onKey(e){if(e.target&&e.target.id==='hfCmd'){if(e.key==='Enter'){e.preventDefault();const v=e.target.value;e.target.value='';heard(v,{direct:true,via:'keypad'})}return}
  if(S.mode==='pad'&&!S.padStep){if(/^[0-9]$/.test(e.key)){e.preventDefault();padKey(e.key)}else if(e.key==='Backspace'){e.preventDefault();padKey('del')}else if(e.key==='Enter'&&S.pad){e.preventDefault();const n=S.pad;S.pad='';paint();deliver(n,'keypad')}}
  if(e.key==='Escape'){e.preventDefault();setOn(false)}}
 function setOn(on){if(RO&&on){return}on=!!on;if(on===S.on){paint();return}S.on=on;S.err='';
  if(on){try{SS()&&SS().getVoices()}catch(e){}const saved=ls.get('hf:mode:'+(IOS?'i':'a'),'');S.mode='';loadDone();setMode(saved||autoMode());say(S.mode==='pad'?'Keypad ready. '+leftTxt():'Hands free on. '+leftTxt()+'. Say delivered and the number.');document.documentElement.classList.add('hfon')}
  else{stopRec();if(S.liveTm){clearTimeout(S.liveTm);S.liveTm=0;writeLive()}try{SS()&&SS().cancel()}catch(e){}document.documentElement.classList.remove('hfon');if(ov){ov.remove();ov=null}}
  paint()}
 const onDoc=e=>{const b=e.target.closest&&e.target.closest('#hfCard [data-hf="toggle"]');if(!b)return;e.preventDefault();setOn(true)};
 document.addEventListener('click',onDoc);
 renderCard();deco();watchHost();
 const api={refresh(p){if(p){P=p;loadDone()}renderCard();deco();watchHost();if(S.on)paint()},heard:(t,o)=>heard(t,{force:true,...(o||{})}),setOn,setMode,get state(){return S},get support(){return support},parse,numbers,
  isDone,remaining:()=>remaining().map(x=>x.t),destroy(){document.removeEventListener('click',onDoc);document.removeEventListener('visibilitychange',onVis);mo&&mo.disconnect();setOn(false);card&&card.remove()}};
 window.DAHF=api;return api}

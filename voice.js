// Voice for the warehouse: (1) the app SAYS the handwritten number + driver after each scan ("five eighty, Rudy"),
// (2) you SAY package numbers instead of typing them ("number 653 657", "653 through 660").
// window.DAVOICE = {say, onScan, listen, micButton, parse, words, openSettings, get on, set on, rate}
// Works on its own: it watches the warehouse scanner (#whFlash) and Assign (#asFlash) feedback, and adds 🎤 buttons to the
// number pad (pkgs.js), Assign → Tap, the full-screen pick list, package search and the package edit sheet.
// Settings in localStorage: dav:on (speak after scans), dav:rate. iOS only speaks after a tap, so the first tap primes it.
(function(){'use strict';
const ls={get:(k,d)=>{try{const v=localStorage.getItem(k);return v==null?d:JSON.parse(v)}catch(e){return d}},set:(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}}};
const $=s=>document.querySelector(s),A=()=>window.DA;
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const SS=()=>window.speechSynthesis;
// Overlays go on <html>, or inside the full-screen element (the pick list goes full screen; nothing else can show above it).
const host=()=>document.fullscreenElement||document.webkitFullscreenElement||document.documentElement;
const REC=()=>window.SpeechRecognition||window.webkitSpeechRecognition;

// ---------- number → spoken words
const ONES=['zero','one','two','three','four','five','six','seven','eight','nine','ten','eleven','twelve','thirteen','fourteen','fifteen','sixteen','seventeen','eighteen','nineteen'];
const TENS=['','','twenty','thirty','forty','fifty','sixty','seventy','eighty','ninety'];
const two=n=>n<20?ONES[n]:TENS[Math.floor(n/10)]+(n%10?' '+ONES[n%10]:'');
// 580 → "five eighty", 501 → "five oh one", 500 → "five hundred", 1203 → "twelve oh three", 42 → "forty two"
function words(v){const s=String(v==null?'':v).replace(/\D/g,'');if(!s)return'';const n=+s;
 if(s.length>4)return s.split('').map(d=>ONES[+d]).join(' ');
 if(n<100)return two(n);
 const hi=Math.floor(n/100),lo=n%100;
 if(n%1000===0&&n>=1000)return two(n/1000)+' thousand';
 if(lo===0)return two(hi)+' hundred';
 return two(hi)+' '+(lo<10?'oh '+ONES[lo]:two(lo))}

// ---------- speaking
let primed=false,voice=null;
function pickVoice(){try{const V=SS().getVoices()||[];voice=V.find(v=>/en[-_]US/i.test(v.lang)&&/samantha|google us|aaron|nicky/i.test(v.name))||V.find(v=>/en[-_]US/i.test(v.lang))||V.find(v=>/^en/i.test(v.lang))||null}catch(e){}}
function prime(){if(primed||!SS())return;primed=true;try{const u=new SpeechSynthesisUtterance(' ');u.volume=0;SS().speak(u)}catch(e){}pickVoice()}
['pointerdown','touchend','keydown'].forEach(ev=>addEventListener(ev,prime,{capture:true,passive:true}));
try{SS()&&SS().addEventListener&&SS().addEventListener('voiceschanged',pickVoice)}catch(e){}
function say(text,o){o=o||{};if(!text||!SS())return false;if(!o.force&&!DAV.on)return false;
 try{if(!o.queue)SS().cancel();const u=new SpeechSynthesisUtterance(String(text));u.rate=+ls.get('dav:rate',1.05)||1;u.lang='en-US';if(!voice)pickVoice();if(voice)u.voice=voice;SS().speak(u);DAV.last=String(text);return true}catch(e){return false}}
const first=n=>String(n||'').trim().split(/\s+/)[0];
let lastScan={k:'',at:0};
// kind: 'new' (received), 'assigned', 'moved', 'dup' (already that driver's), 'dupin' (already received), 'pick' (pick a driver)
function onScan(o){o=o||{};const k=[o.t,o.kind,o.num,o.driverName].join('|'),now=Date.now();if(k===lastScan.k&&now-lastScan.at<1200)return;lastScan={k,at:now};
 const nm=first(o.driverName),w=o.num?words(o.num):'';let txt='';
 if(o.kind==='new')txt=w?w+', new package':'new package';
 else if(o.kind==='dup')txt=(w?w+', ':'')+(nm?'already '+nm+"'s":'already done');
 else if(o.kind==='dupin')txt=nm?'already '+nm+"'s":(w?w+', ':'')+'already received';
 else if(o.kind==='pick')txt='pick a driver first';
 else if(o.kind==='bad')txt=o.text||'';
 else txt=[w,nm].filter(Boolean).join(', ')||'got it';
 return say(txt)}
function numOf(t){try{const dt=A().today(),r=A().S.intake.find(x=>x.id===dt),v=r&&r.pk&&r.pk[t];return v&&/^[0-9]{1,6}$/.test(String(v.num||''))?String(v.num):''}catch(e){return''}}
// Warehouse scanner (index.html whFlash) messages → onScan
function fromWh(kind,txt){txt=String(txt||'');let m;
 if(m=txt.match(/^✓ Received (\S+)/)){scanned(m[1]);if(HF.on)return;return onScan({t:m[1],kind:'new',num:numOf(m[1])})}
 if(m=txt.match(/^Already received(?: · (.+?))?: (\S+)$/))return onScan({t:m[2],kind:'dupin',driverName:m[1]||'',num:numOf(m[2])});
 if(m=txt.match(/^Moved from .+? to (.+?): (\S+)$/))return onScan({t:m[2],kind:'moved',driverName:m[1],num:numOf(m[2])});
 if(m=txt.match(/^Already (.+?)'s: (\S+)$/))return onScan({t:m[2],kind:'dup',driverName:m[1],num:numOf(m[2])});
 if(m=txt.match(/^✓ (.+?): (\S+)$/))return onScan({t:m[2],kind:'assigned',driverName:m[1],num:numOf(m[2])});
 if(/^Pick a driver/i.test(txt))return onScan({kind:'pick'})}
// Assign (assign.js flash) messages: "#501 → Rudy · 2", "Already Rudy's: #501", "#501 is Rudy's"
function fromAs(kind,txt){txt=String(txt||'');let m;
 if(m=txt.match(/^#(\d{1,6}) → ([^·]+?)(?: ·.*)?$/))return onScan({t:m[1],kind:'assigned',driverName:m[2],num:m[1]});
 if(m=txt.match(/^…(\S+) → ([^·]+?)(?: ·.*)?$/))return onScan({t:m[1],kind:'assigned',driverName:m[2]});
 if(m=txt.match(/^(?:Moved )?(\d+) → ([^·]+?)(?: ·.*)?$/))return say(m[1]+' packages, '+first(m[2]));
 if(m=txt.match(/^Already (.+?)'s: #?(\S+)$/))return onScan({t:m[2],kind:'dup',driverName:m[1],num:/^\d{1,6}$/.test(m[2])?m[2]:''});
 if(m=txt.match(/^Already (\S+)'s$/))return onScan({kind:'dup',driverName:m[1]});
 if(m=txt.match(/^#?(\S+) is (.+?)'s$/))return onScan({t:m[1],kind:'dup',driverName:m[2],num:/^\d{1,6}$/.test(m[1])?m[1]:''});
 if(/^Tap a driver/i.test(txt))return onScan({kind:'pick'})}

// ---------- spoken numbers → [ints]
const W1={zero:0,oh:0,o:0,one:1,won:1,two:2,too:2,three:3,four:4,five:5,six:6,seven:7,eight:8,ate:8,nine:9};
const WT={ten:10,eleven:11,twelve:12,thirteen:13,fourteen:14,fifteen:15,sixteen:16,seventeen:17,eighteen:18,nineteen:19};
const WX={twenty:20,thirty:30,forty:40,fourty:40,fifty:50,sixty:60,seventy:70,eighty:80,ninety:90};
const RANGE=new Set(['through','thru','to','till','til','until','-','–','—','dash']);
const isW=w=>w in W1||w in WT||w in WX||w==='hundred'||w==='thousand';
function tokens(text){return String(text||'').toLowerCase().replace(/[’`]/g,"'").replace(/\b(this|that|the next|next|last|the) one(?:'s| is| was|s)?\b/g,' ').replace(/\b(it's|its|it is|this is|that's|that is|this's)\b/g,' ').replace(/(\d),(\d{3})(?!\d)/g,'$1$2')
 .replace(/(\d)\s*[-–—]\s*(\d)/g,'$1 - $2').replace(/([a-z])-([a-z])/g,'$1 $2').replace(/[,;!?]+/g,' | ').replace(/\.(?!\d)/g,' | ').replace(/[#:/]+/g,' ').replace(/(\d)([a-z])/g,'$1 $2').replace(/([a-z])(\d)/g,'$1 $2')
 .split(/\s+/).filter(Boolean)}
// Reads one number starting at i. Returns {v,j,simple} or null. "six fifty three" 653, "five oh one" 501, "five eighty" 580,
// "four hundred eighty" 480, "twelve thirty four" 1234, "six five three" 653 (digit by digit), "one thousand two hundred" 1200.
function readWords(T,i){const w=T[i];if(!isW(w)||w==='hundred'||w==='thousand')return null;if((w==='o'||w==='oh')&&!(T[i+1] in W1))return null;
 if((w==='too'||w==='won'||w==='ate')&&!isW(T[i+1]||'')&&!/^\d/.test(T[i-1]||'')&&!isW(T[i-1]||''))return null;
 let j=i,v=0;
 if(w in W1&&/^\d{2}$/.test(T[i+1]||'')&&+T[i+1]>=10&&W1[w]>0)return{v:W1[w]*100+ +T[i+1],j:i+2};// "six 53"
 const small=k=>{const a=T[k];if(a in WX){let x=WX[a];if(T[k+1] in W1&&W1[T[k+1]]>0&&!['oh','o'].includes(T[k+1]))return{x:x+W1[T[k+1]],k:k+2};return{x,k:k+1}}if(a in WT)return{x:WT[a],k:k+1};if(a in W1)return{x:W1[a],k:k+1,d:1};return null};
 // digit by digit: "six five three"
 if(w in W1&&T[i+1] in W1&&!(T[i+2]==='hundred')){let s='';while(j<T.length&&T[j] in W1&&s.length<6){s+=W1[T[j]];j++}
  if(T[j] in WX||T[j] in WT){const r=small(j);if(r){s+=String(r.x).padStart(2,'0');j=r.k}}return{v:+s,j}}
 const a=small(j);if(!a)return null;v=a.x;j=a.k;
 if(T[j]==='thousand'){v*=1000;j++;const r=readWords(T,j);if(r&&r.v<1000){v+=r.v;j=r.j}else if(T[j]==='and'&&(r2=>r2&&r2.v<1000)(readWords(T,j+1))){const r2=readWords(T,j+1);v+=r2.v;j=r2.j}return{v,j}}
 if(T[j]==='hundred'){v*=100;j++;let k=j;if(T[k]==='and')k++;const b=small(k);if(b){v+=b.x;j=b.k}return{v,j}}
 if(v>=1&&v<100&&!(a.d&&v===0)){// pair: "six fifty three", "five oh one", "twelve thirty four", "five eighty"
  if((T[j]==='oh'||T[j]==='o')&&T[j+1] in W1){v=v*100+W1[T[j+1]];j+=2;return{v,j}}
  if(T[j] in WX||T[j] in WT){const b=small(j);if(b){v=v*100+b.x;j=b.k}}}
 return{v,j}}
function parse(text){const T=tokens(text),out=[];let i=0,pend=null;// pend: last number, waiting to see a range word
 const push=n=>{if(n==null||!isFinite(n)||n<0)return;out.push(n)};
 const read=k=>{const t=T[k];if(t==null)return null;
  if(/^\d+$/.test(t)){if(t.length>6){const L=[];for(let x=0;x<t.length;x+=3)L.push(+t.slice(x,x+3));return{v:L.pop(),j:k+1,pre:L}}
   // "6 53" → 653 (speech sometimes splits "six fifty-three")
   if(t.length===1&&/^\d{2}$/.test(T[k+1]||'')&&+T[k+1]>=10)return{v:+(t+T[k+1]),j:k+2};
   if(t.length<=3&&T[k+1]==='hundred'){let v=+t*100,j=k+2;const b=T[j]==='and'?j+1:j;if(/^\d{1,2}$/.test(T[b]||'')){v+=+T[b];j=b+1}else{const r=readWords(T,b);if(r&&r.v<100){v+=r.v;j=r.j}}return{v,j}}
   return{v:+t,j:k+1}}
  return readWords(T,k)};
 while(i<T.length){const r=read(i);if(!r){i++;continue}
  (r.pre||[]).forEach(push);
  // range: 653 to / through / - 660, also "from 653 to 660"
  if(RANGE.has(T[r.j])){const b=read(r.j+1);if(b&&b.v>r.v&&b.v-r.v<=300){for(let n=r.v;n<=b.v;n++)push(n);i=b.j;continue}
   if(b&&(T[r.j]==='to'||T[r.j]==='too')&&!(b.v>r.v)){push(r.v);i=r.j;T[r.j]='two';continue}}
  push(r.v);i=r.j}
 return [...new Set(out)]}

// ---------- listening overlay
const CSS=`.dvov{position:fixed;inset:0;z-index:2147483600;background:rgba(0,0,0,.86);display:flex;align-items:flex-end;justify-content:center;font:16px/1.35 -apple-system,system-ui,sans-serif;color:#f4ecd8;-webkit-text-size-adjust:100%}
.dvbox{width:100%;max-width:560px;box-sizing:border-box;background:#0d0d0d;border:1px solid #d4af3766;border-bottom:0;border-radius:20px 20px 0 0;padding:18px 16px calc(16px + env(safe-area-inset-bottom));max-height:92%;overflow:auto}
.dvhd{display:flex;align-items:center;gap:12px;margin:0 0 10px}.dvhd b{font-size:20px;color:#d4af37;flex:1}
.dvdot{width:18px;height:18px;border-radius:50%;background:#e5534b;flex:none;box-shadow:0 0 0 0 #e5534b88;animation:dvp 1.2s infinite}.dvov.idle .dvdot{background:#666;animation:none}
@keyframes dvp{70%{box-shadow:0 0 0 14px #e5534b00}100%{box-shadow:0 0 0 0 #e5534b00}}
.dvtx{min-height:48px;font-size:20px;color:#fff;background:#151515;border:1px solid #333;border-radius:12px;padding:10px 12px;margin:0 0 10px;word-break:break-word}.dvtx i{color:#999;font-style:normal}
.dvhint{color:#bbb;font-size:15px;margin:0 0 10px}
.dvin{width:100%;box-sizing:border-box;font-size:22px;padding:12px;border-radius:12px;border:1px solid #d4af37;background:#111;color:#fff;margin:0 0 10px}
.dvchips{display:flex;flex-wrap:wrap;gap:8px;min-height:52px;margin:0 0 12px}
.dvchip{min-height:48px;min-width:72px;padding:0 14px;border-radius:24px;border:1px solid #d4af37;background:#1d1708;color:#ffd970;font-weight:700;font-size:22px;font-family:inherit;display:inline-flex;align-items:center;gap:8px;cursor:pointer}
.dvchip.off{opacity:.4;text-decoration:line-through;border-color:#555;color:#999;background:#111}.dvchip small{font-size:14px;color:#c9b27a;font-weight:400}
.dvnone{color:#888;align-self:center}
.dvbtns{display:flex;gap:10px}.dvbtns button{flex:1;min-height:56px;border-radius:14px;font-weight:700;font-size:18px;font-family:inherit;border:1px solid #555;background:#1a1a1a;color:#eee;cursor:pointer}
.dvbtns .go{background:#d4af37;border-color:#d4af37;color:#111}.dvbtns .go:disabled{opacity:.45}
.dvmic{min-width:48px;min-height:48px;border-radius:12px;border:1px solid #d4af37;background:#1d1708;color:#ffd970;font-size:20px;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:6px;padding:0 10px;flex:none;font-weight:700}
.dvmic small{font-size:14px}.dvrow{display:flex;gap:8px;flex-wrap:wrap;margin:8px 0}
.dvset{position:fixed;inset:0;z-index:2147483601;background:rgba(0,0,0,.6);display:flex;align-items:center;justify-content:center;font:16px/1.35 -apple-system,system-ui,sans-serif;color:#f4ecd8}
.dvset>div{width:calc(100% - 32px);max-width:380px;box-sizing:border-box;background:#0d0d0d;border:1px solid #d4af3766;border-radius:18px;padding:16px}
.dvset h3{margin:0 0 6px;color:#d4af37;font-size:20px}.dvset p{color:#bbb;margin:0 0 12px;font-size:15px}
.dvset .seg{display:flex;gap:8px;margin:0 0 12px}.dvset .seg button,.dvset .row button{flex:1;min-height:48px;border-radius:12px;border:1px solid #555;background:#1a1a1a;color:#eee;font-weight:600;font-size:16px;font-family:inherit;cursor:pointer}
.dvset .seg button[aria-pressed=true]{background:#d4af37;color:#111;border-color:#d4af37}.dvset .row{display:flex;gap:8px}
.dvmic[aria-pressed=true]{background:#d4af37;color:#111}
.dvhf{position:fixed;left:50%;transform:translateX(-50%);bottom:calc(14px + env(safe-area-inset-bottom));z-index:2147483550;display:flex;align-items:center;gap:8px;max-width:calc(100% - 24px);box-sizing:border-box;padding:4px 4px 4px 12px;border-radius:24px;background:#1d1708;border:1px solid #d4af37;color:#ffd970;font:600 15px/1.2 -apple-system,system-ui,sans-serif;box-shadow:0 6px 18px #000c}
.dvhf .dvdot{width:12px;height:12px}.dvhf .dvdot.off{background:#666;animation:none}.dvhf span:nth-child(2){white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.dvhf button{width:44px;height:44px;border-radius:22px;border:1px solid #555;background:#111;color:#eee;font-size:18px;cursor:pointer;flex:none}
.dvhfbox{position:fixed;left:12px;right:12px;bottom:calc(70px + env(safe-area-inset-bottom));z-index:2147483549}.dvhfbox input{width:100%;box-sizing:border-box;height:48px;border-radius:12px;border:1px solid #d4af37;background:#111;color:#fff;font-size:18px;padding:0 12px}
html:has(#pgPad) .dvhf{bottom:auto;top:calc(8px + env(safe-area-inset-top))}
.dvspk{min-width:44px;min-height:44px;border-radius:12px;border:1px solid #d4af3788;background:#141414;color:#ffd970;font-size:18px;cursor:pointer;padding:0 8px;flex:none}`;
function css(){if(document.getElementById('dv-css'))return;const s=document.createElement('style');s.id='dv-css';s.textContent=CSS;document.head.appendChild(s)}
let cur=null;
// listen(onNumbers, {title, single, hint, onCancel}) → {stop, cancel, el}. onNumbers gets the kept numbers when Done is tapped
// (or right away with opts.single once one number is heard).
function listen(onNumbers,o){o=o||{};css();if(cur)cur.cancel();const R=REC();const hfWas=HF.on&&!HF.fallback;if(hfWas)hfPause(true);
 const ov=document.createElement('div');ov.className='dvov';ov.setAttribute('role','dialog');ov.setAttribute('aria-label',o.title||'Say the numbers');
 ov.innerHTML=`<div class="dvbox"><div class="dvhd"><span class="dvdot" aria-hidden="true"></span><b>${esc(o.title||'Say the numbers')}</b></div>
 ${R?`<div class="dvtx" aria-live="polite"><i>Listening… say “number 653, 657” or “653 through 660”.</i></div>`:`<p class="dvhint">Tap the 🎤 on your keyboard and say the numbers. Or type them.</p><input class="dvin" type="text" inputmode="text" autocomplete="off" autocorrect="off" enterkeyhint="done" placeholder="653 657 or 653 to 660" aria-label="Numbers">`}
 ${o.hint?`<p class="dvhint">${esc(o.hint)}</p>`:''}
 <div class="dvchips" aria-label="Numbers heard"><span class="dvnone">No numbers yet</span></div>
 <div class="dvbtns"><button type="button" data-dv="cancel">Cancel</button><button type="button" class="go" data-dv="done" disabled>Done</button></div></div>`;
 host().appendChild(ov);
 const C={el:ov,text:'',nums:[],off:new Set(),rec:null,live:true,restarts:0};
 const kept=()=>C.nums.filter(n=>!C.off.has(n));
 const paint=interim=>{const tx=ov.querySelector('.dvtx');if(tx)tx.innerHTML=C.text||interim?esc(C.text)+(interim?' <i>'+esc(interim)+'</i>':''):'<i>Listening…</i>';
  const ch=ov.querySelector('.dvchips');ch.innerHTML=C.nums.length?C.nums.map(n=>`<button type="button" class="dvchip${C.off.has(n)?' off':''}" data-dvn="${n}" aria-pressed="${!C.off.has(n)}" aria-label="#${n}, tap to ${C.off.has(n)?'keep':'remove'}">#${n}<small>${C.off.has(n)?'undo':'✕'}</small></button>`).join(''):'<span class="dvnone">No numbers yet</span>';
  ov.querySelector('[data-dv=done]').disabled=!kept().length;const dn=ov.querySelector('[data-dv=done]');dn.textContent=kept().length?`Done (${kept().length})`:'Done'};
 const update=(full)=>{C.nums=parse(full);};
 const end=ok=>{if(!C.live)return;C.live=false;if(hfWas)setTimeout(()=>hfPause(false),300);try{C.rec&&C.rec.abort()}catch(e){}ov.remove();if(cur===C)cur=null;
  if(ok){const k=kept();if(k.length)try{onNumbers&&onNumbers(k,C.text)}catch(e){console.error(e)}}else o.onCancel&&o.onCancel()};
 C.stop=()=>end(true);C.cancel=()=>end(false);
 C.feed=(txt,interim)=>{C.text=txt;update(txt+' '+(interim||''));paint(interim);if(o.single&&!interim&&kept().length)setTimeout(()=>end(true),350)};// for tests + fallback
 ov.addEventListener('click',e=>{const b=e.target.closest('[data-dv],[data-dvn]');if(!b)return;e.preventDefault();e.stopPropagation();
  if(b.dataset.dvn){const n=+b.dataset.dvn;C.off.has(n)?C.off.delete(n):C.off.add(n);paint();return}
  if(b.dataset.dv==='done')end(true);else end(false)});
 ['pointerdown','touchstart','touchend'].forEach(ev=>ov.addEventListener(ev,e=>e.stopPropagation(),{passive:true}));
 ov.addEventListener('keydown',e=>{e.stopPropagation();if(e.key==='Escape'){e.preventDefault();end(false)}if(e.key==='Enter'&&kept().length){e.preventDefault();end(true)}});
 if(R){const start=()=>{let r;try{r=new R()}catch(e){fallback();return}C.rec=r;r.lang='en-US';r.interimResults=true;r.continuous=!o.single;r.maxAlternatives=1;
   let base=C.text?C.text+' ':'';
   r.onresult=ev=>{let fin='',inter='';for(let k=0;k<ev.results.length;k++){const x=ev.results[k];if(x.isFinal)fin+=x[0].transcript+' ';else inter+=x[0].transcript+' '}C.feed((base+fin).trim(),inter.trim())};
   r.onerror=ev=>{if(ev&&/not-allowed|service-not-allowed/.test(ev.error||'')){fallback('The microphone is blocked. Allow it in Settings, or use the 🎤 on your keyboard.')}};
   r.onend=()=>{if(C.live&&C.rec===r&&!ov.querySelector('.dvin')){if(C.restarts++<20)setTimeout(()=>{if(C.live)start()},150);else ov.classList.add('idle')}};
   try{r.start()}catch(e){fallback()}};
  const fallback=msg=>{if(ov.querySelector('.dvin'))return;C.rec=null;const tx=ov.querySelector('.dvtx');const box=document.createElement('div');
   box.innerHTML=`<p class="dvhint">${esc(msg||'Tap the 🎤 on your keyboard and say the numbers. Or type them.')}</p><input class="dvin" type="text" inputmode="text" autocomplete="off" autocorrect="off" enterkeyhint="done" placeholder="653 657 or 653 to 660" aria-label="Numbers" value="${esc(C.text)}">`;
   tx.replaceWith(...box.childNodes);wireIn();ov.classList.add('idle')};
  C.fallback=fallback;start()}
 const wireIn=()=>{const i=ov.querySelector('.dvin');if(!i)return;i.addEventListener('input',()=>{C.text=i.value;update(i.value);paint()});setTimeout(()=>{try{i.focus()}catch(e){}},60)};
 wireIn();if(!R)ov.classList.add('idle');paint();cur=C;return C}
// A 🎤 button. target: element to append into (or null to just return it). onNumbers(nums). opts → listen() opts + label.
function micButton(target,onNumbers,o){o=o||{};css();const b=document.createElement('button');b.type='button';b.className='dvmic';b.innerHTML=o.label?`🎤 <small>${esc(o.label)}</small>`:'🎤';
 b.setAttribute('aria-label',o.aria||o.title||'Say the numbers');b.addEventListener('click',e=>{e.preventDefault();e.stopPropagation();listen(onNumbers,o)});if(target)target.appendChild(b);return b}

// ---------- settings
function openSettings(){css();const old=$('.dvset');if(old)old.remove();const el=document.createElement('div');el.className='dvset';el.setAttribute('role','dialog');el.setAttribute('aria-label','Spoken numbers');
 const draw=()=>{const r=+ls.get('dav:rate',1.05);el.innerHTML=`<div><h3>Spoken numbers</h3><p>After each scan the phone says the number and the driver, like “five eighty, Rudy”.</p>
 <div class="seg"><button type="button" data-dvs="on" aria-pressed="${DAV.on}">On</button><button type="button" data-dvs="off" aria-pressed="${!DAV.on}">Off</button></div>
 <p style="margin:0 0 6px">Speed</p><div class="seg">${[['Slow',.85],['Normal',1.05],['Fast',1.35]].map(([l,v])=>`<button type="button" data-dvr="${v}" aria-pressed="${Math.abs(r-v)<.01}">${l}</button>`).join('')}</div>
 <div class="row"><button type="button" data-dvs="test">▶ Test</button><button type="button" data-dvs="close">Close</button></div></div>`};
 draw();el.addEventListener('click',e=>{if(e.target===el){el.remove();return}const b=e.target.closest('[data-dvs],[data-dvr]');if(!b)return;e.stopPropagation();prime();
  if(b.dataset.dvr){ls.set('dav:rate',+b.dataset.dvr);say('five eighty, Rudy',{force:true});draw();return}
  const k=b.dataset.dvs;if(k==='on'||k==='off'){DAV.on=k==='on';if(DAV.on)say('spoken numbers on',{force:true});draw()}else if(k==='test')say('five eighty, Rudy',{force:true});else el.remove()});
 host().appendChild(el);const esc=e=>{if(e.key==='Escape'){if(el.isConnected){e.preventDefault();el.remove()}document.removeEventListener('keydown',esc,true)}};document.addEventListener('keydown',esc,true)}
const spkBtn=()=>{const b=document.createElement('button');b.type='button';b.className='dvspk';b.dataset.dvspk=1;b.textContent=DAV.on?'🔊':'🔇';b.setAttribute('aria-label','Spoken numbers settings');b.addEventListener('click',e=>{e.preventDefault();e.stopPropagation();openSettings()});return b};


// ---------- hands-free warehouse scan-in: "this one's 509" … scan … "510"
// Mic stays on. After each package scan the NEXT number you say goes on that package (fills + saves the number pad, or saves
// straight to intake/<date>.pk[t].num when the pad is off), with a beep and "five oh nine" said back.
// A number said before a scan is held for the next scan. "undo" / "wrong" clears the last one (and the next number replaces it),
// "skip" leaves the package blank. No continuous recognition (some iPhone home-screen apps): a small box stays focused for the
// keyboard 🎤 between scans. API: DAVOICE.handsFree(on?) → state, DAVOICE.scanned(t,dt), DAVOICE.heard(text) (tests / fallback).
const HF={on:false,fallback:false,rec:null,paused:false,target:null,queue:[],last:null,restarts:0,seen:{},lastScan:{t:'',at:0},hidden:false};
function tone(ok){try{const C=window.AudioContext||window.webkitAudioContext;if(!C)return;const c=tone.c||(tone.c=new C()),o=c.createOscillator(),g=c.createGain();o.frequency.value=ok?990:300;g.gain.value=.07;o.connect(g);g.connect(c.destination);o.start();o.stop(c.currentTime+(ok?.08:.16))}catch(e){}}
const padFor=t=>{const p=document.querySelector('#pgPad .pghd small');return p&&p.textContent.trim()===t?document.querySelector('#pgPad'):null};
async function attach(t,dt,n){HF.target=null;HF.last={t,dt,n:String(n)};hfChip();tone(true);say(words(n),{force:true});
 // the number pad (pkgs.js) opens right after the receive write; give it a moment, then type into it so its checks + save run
 for(let i=0;i<8&&!padFor(t);i++)await new Promise(r=>setTimeout(r,90));
 if(padFor(t)){padSet(n);return}
 try{await A().merge('intake/'+dt,{date:dt,pk:{[t]:{num:String(n),numAt:Date.now()}}})}catch(e){tone(false);say('not saved',{force:true})}}
async function undoLast(){const L=HF.last;if(!L){say('nothing to undo',{force:true});return}HF.last=null;
 try{await A().merge('intake/'+L.dt,{date:L.dt,pk:{[L.t]:{num:''}}})}catch(e){}HF.target={t:L.t,dt:L.dt};tone(false);say('cleared, say it again',{force:true});hfChip()}
function scanned(t,dt){if(!HF.on||!t)return;const now=Date.now();if(HF.lastScan.t===t&&now-HF.lastScan.at<2500)return;HF.lastScan={t,at:now};dt=dt||today();
 if(HF.queue.length){attach(t,dt,HF.queue.shift());return}HF.target={t,dt};hfChip()}
function heard(text){if(!HF.on)return;text=String(text||'').toLowerCase();
 if(/\b(undo|wrong|oops|cancel that|scratch that)\b/.test(text)){HF.queue=[];undoLast();return}
 if(/\bskip\b/.test(text)){if(HF.target){const t=HF.target.t;HF.target=null;const sk=padFor(t)&&document.querySelector('#pgPad [data-pg="skip"]');sk&&sk.click();say('skipped',{force:true});hfChip()}return}
 const N=parse(text).filter(n=>n>0&&n<1e6);if(!N.length)return;// no number → ignore
 N.forEach(n=>{if(HF.target){const g=HF.target;attach(g.t,g.dt,n)}else{HF.queue.push(n);HF.queue=HF.queue.slice(-3);say('holding '+words(n),{force:true});hfChip()}})}
function hfStart(){const R=REC();if(!R||HF.forceFallback){HF.fallback=true;hfBox();return}HF.fallback=false;
 let r;try{r=new R()}catch(e){HF.fallback=true;hfBox();return}HF.rec=r;r.lang='en-US';r.continuous=true;r.interimResults=false;r.maxAlternatives=1;
 r.onresult=ev=>{for(let k=ev.resultIndex||0;k<ev.results.length;k++){const x=ev.results[k];if(!x.isFinal)continue;const key=(HF.sess||0)+':'+k;if(HF.seen[key])continue;HF.seen[key]=1;heard(x[0].transcript)}};
 r.onerror=ev=>{if(ev&&/not-allowed|service-not-allowed/.test(ev.error||'')){HF.rec=null;HF.fallback=true;hfBox()}};
 r.onend=()=>{if(HF.rec!==r)return;HF.rec=null;if(HF.on&&!HF.paused&&!HF.hidden&&!HF.fallback){if(HF.restarts++<200)setTimeout(()=>{if(HF.on&&!HF.rec&&!HF.paused&&!HF.hidden)hfStart()},250)}hfChip()};
 HF.sess=(HF.sess||0)+1;HF.seen={};try{r.start()}catch(e){HF.rec=null}hfChip()}
function hfStop(){const r=HF.rec;HF.rec=null;try{r&&r.abort()}catch(e){}}
function hfPause(p){HF.paused=p;if(!HF.on||HF.fallback)return;if(p)hfStop();else if(!HF.rec)hfStart();hfChip()}
document.addEventListener('visibilitychange',()=>{HF.hidden=document.visibilityState==='hidden';if(!HF.on||HF.fallback)return;if(HF.hidden)hfStop();else if(!HF.paused&&!HF.rec)hfStart();hfChip()});
function handsFree(on,o){if(on==null)on=!HF.on;o=o||{};if(o.fallback!=null)HF.forceFallback=!!o.fallback;prime();
 if(on&&!HF.on){HF.on=true;HF.restarts=0;HF.queue=[];hfStart();say('say each number after you scan',{force:true})}
 else if(!on&&HF.on){HF.on=false;HF.target=null;HF.queue=[];hfStop();const b=document.getElementById('dvHfBox');b&&b.remove()}
 hfChip();document.querySelectorAll('[data-dvhf]').forEach(b=>b.setAttribute('aria-pressed',String(HF.on)));return HF}
function hfChip(){css();let c=document.getElementById('dvHf');if(!HF.on){c&&c.remove();return}
 if(!c||c.parentNode!==host()){c&&c.remove();c=document.createElement('div');c.id='dvHf';c.className='dvhf';c.setAttribute('role','status');c.setAttribute('aria-live','polite');host().appendChild(c);
  c.addEventListener('click',e=>{const b=e.target.closest('[data-dvhfx]');if(b){e.stopPropagation();handsFree(false)}})}
 const live=HF.fallback||(HF.rec&&!HF.paused&&!HF.hidden);
 const st=HF.target?'say the number':HF.queue.length?'holding #'+HF.queue.join(' #'):HF.last?'last: #'+HF.last.n:'scan a package';
 const html=`<span class="dvdot${live?'':' off'}" aria-hidden="true"></span><span>${live?(HF.fallback?'Keyboard 🎤':'Listening…'):'Paused'} · ${esc(st)}</span><button type="button" data-dvhfx aria-label="Stop saying numbers">✕</button>`;
 if(c.dataset.h!==html){c.dataset.h=html;c.innerHTML=html}// only when it changed (this runs from a DOM observer)
 if(HF.fallback)hfBox()}
function hfBox(){if(!HF.on)return;let b=document.getElementById('dvHfBox');if(!b||b.parentNode!==host()){b&&b.remove();b=document.createElement('div');b.id='dvHfBox';b.className='dvhfbox';
  b.innerHTML=`<input type="text" inputmode="text" autocomplete="off" autocorrect="off" enterkeyhint="done" placeholder="Tap 🎤 on the keyboard, say 509" aria-label="Say or type the package number">`;host().appendChild(b);
  const i=b.querySelector('input');let tm=0;const go=()=>{clearTimeout(tm);const v=i.value;if(!v.trim())return;i.value='';heard(v)};
  i.addEventListener('input',()=>{clearTimeout(tm);tm=setTimeout(go,900)});i.addEventListener('keydown',e=>{e.stopPropagation();if(e.key==='Enter'){e.preventDefault();go()}})}
 const i=b.querySelector('input');if(document.activeElement!==i&&!(document.activeElement&&document.activeElement.closest&&document.activeElement.closest('.dvov,#pgPad input,#whT')))try{i.focus({preventScroll:true})}catch(e){}}

// ---------- built-in uses (no edits needed in the other files)
const today=()=>{try{return A().today()}catch(e){return''}};
const dayPk=()=>{try{const r=A().S.intake.find(x=>x.id===today());return(r&&r.pk)||{}}catch(e){return{}}};
const byNums=(nums,filt)=>{const P=dayPk(),set=new Set(nums.map(String)),hit=[],found=new Set();Object.entries(P).forEach(([t,v])=>{if(v&&!v.np&&set.has(String(v.num))&&(!filt||filt(v))){hit.push(t);found.add(String(v.num))}});return{hit,miss:nums.filter(n=>!found.has(String(n)))}};
const toast=m=>{try{A().toast(m)}catch(e){}};
const missMsg=miss=>miss.length?` · not found: ${miss.slice(0,6).map(n=>'#'+n).join(' ')}${miss.length>6?'…':''}`:'';
// (a) number pad after a scan → types the number
function padSet(n){const s=String(n).replace(/\D/g,'').slice(0,6);if(!s)return;const k=x=>{const b=document.querySelector(`#pgPad [data-pgk="${x}"]`);if(b)b.click();return!!b};
 for(let i=0;i<7;i++)k('del');for(const d of s)if(!k(d))return;if(s.length<4)k('ok')}
// (b) Assign → Tap: select packages by number / check off as grabbed
function asSelect(nums){const D=window.DAASSIGN;if(!D)return;const st=D.state,src=st.src,f=src==='un'?(v=>!v.d):src&&src!=='np'?(v=>v.d===src):null;const {hit,miss}=byNums(nums,f);hit.forEach(t=>st.pick.add(t));try{D.render()}catch(e){}
 toast(hit.length?`Selected ${hit.length} — now tap a driver`+missMsg(miss):'None of those numbers are in this list'+missMsg(miss))}
async function asGrab(nums){const D=window.DAASSIGN;if(!D)return;const {hit,miss}=byNums(nums);if(!hit.length){toast('No packages with those numbers today');return}
 const ok=await D.setGrab(hit,true);if(ok!==false)toast(`Checked off ${hit.length} as grabbed`+missMsg(miss))}
// (c) full-screen pick list → mark grabbed
function plGrab(nums){const want=new Set(nums.map(n=>'#'+n)),got=new Set();document.querySelectorAll('.dapk-row').forEach(r=>{const n=(r.querySelector('.dapk-num')||{}).textContent;if(want.has(n)&&!got.has(n)){got.add(n);if(r.getAttribute('aria-checked')!=='true')r.click()}});
 const miss=nums.filter(n=>!got.has('#'+n));const live=document.querySelector('.dapk-sr');if(live)live.textContent=`Marked ${got.size} grabbed`+missMsg(miss);if(miss.length)toast('Not on this list: '+miss.map(n=>'#'+n).join(' '))}
// (d) package search, (e) package edit sheet # field
const fill=(i,v)=>{if(!i)return;i.value=String(v);i.dispatchEvent(new Event('input',{bubbles:true}));i.dispatchEvent(new Event('change',{bubbles:true}))};
function inject(){
 const pad=$('#pgPad .pghd');if(pad&&!pad.querySelector('.dvmic')){const b=micButton(null,n=>padSet(n[0]),{single:true,title:'Say the number on the box'});const x=pad.querySelector('.pgx');x?x.before(b):pad.appendChild(b)}
 const as=$('#asRoot [data-aspane=tap] #asPicked');if(as&&!$('#asRoot .dvas')){const r=document.createElement('div');r.className='dvrow dvas';micButton(r,asSelect,{label:'Say numbers',title:'Say the numbers to select',aria:'Say numbers to select them'});micButton(r,asGrab,{label:'Grabbed',title:'Say the numbers you grabbed',aria:'Say numbers to check off as grabbed'});as.before(r)}
 const pl=$('.dapk-top');if(pl&&!pl.querySelector('.dvmic')){const b=micButton(null,plGrab,{title:'Say the numbers you grabbed',aria:'Say numbers to mark them grabbed'});const ex=pl.querySelector('.dapk-exit');ex?ex.before(b):pl.appendChild(b)}
 const q=$('#pgFind .pgsearch');if(q&&!q.querySelector('.dvmic')){const b=micButton(null,n=>fill($('#pgQ'),n[0]),{single:true,title:'Say a package number',aria:'Say a package number to look it up'});q.appendChild(b)}
 const aq=$('#asRoot #asQ');if(aq&&!aq.parentNode.querySelector('.dvmic')){const b=micButton(null,n=>fill($('#asQ'),n[0]),{single:true,title:'Say a package number',aria:'Say a package number to find it'});aq.after(b)}
 document.querySelectorAll('input[data-tf="num"]').forEach(i=>{const l=i.closest('label')||i;if(l.nextElementSibling&&l.nextElementSibling.classList.contains('dvmic'))return;
  const b=micButton(null,n=>fill(document.querySelector('input[data-tf="num"]'),n[0]),{single:true,title:'Say the handwritten number',aria:'Say the handwritten number'});b.classList.add('dvtf');b.style.marginTop='22px';l.after(b)});
 const hfb=()=>{const b=document.createElement('button');b.type='button';b.className='dvmic';b.dataset.dvhf=1;b.setAttribute('aria-pressed',String(HF.on));b.innerHTML='🎤 <small>Say #s</small>';b.setAttribute('aria-label','Hands-free: say each package number after you scan it');b.addEventListener('click',e=>{e.preventDefault();e.stopPropagation();handsFree()});return b};
 const whs=$('#whUI .whsteps');if(whs&&!$('#whUI [data-dvhf]')){const r=document.createElement('div');r.className='dvrow';r.style.justifyContent='center';r.appendChild(hfb());whs.after(r)}
 if(HF.on){const c=document.getElementById('dvHf');if(!c||c.parentNode!==host())hfChip()}
 const wh=$('#whUI .schead');if(wh&&!wh.querySelector('[data-dvspk]')){const d=wh.querySelector('[data-whclose]');d?d.before(spkBtn()):wh.appendChild(spkBtn())}
 const am=$('#asRoot .asmodes');if(am&&!$('#asRoot [data-dvspk]')){const r=document.createElement('div');r.style.cssText='display:flex;justify-content:flex-end;margin:4px 0';r.appendChild(spkBtn());am.before(r)}}
let qT=0;const soon=()=>{if(qT)return;qT=requestAnimationFrame(()=>{qT=0;try{inject()}catch(e){console.error(e)}})};
const FL={whFlash:fromWh,asFlash:fromAs};
new MutationObserver(ms=>{let any=false;for(const m of ms){const t=m.target.nodeType===3?m.target.parentNode:m.target;if(t&&FL[t.id]&&(m.type==='childList'||m.type==='characterData')){const txt=t.textContent.trim();if(txt&&!t.hidden)try{FL[t.id](t.className,txt)}catch(e){}}else any=true}if(any)soon()})
 .observe(document.documentElement,{childList:true,subtree:true,characterData:true});
const DAV=window.DAVOICE={handsFree,scanned,heard,get hands(){return HF},say:(t,o)=>say(t,{force:true,...(o||{})}),onScan,fromWh,fromAs,listen,micButton,parse,words,openSettings,padSet,asSelect,asGrab,plGrab,
 get on(){return ls.get('dav:on',true)!==false},set on(v){ls.set('dav:on',!!v);document.querySelectorAll('[data-dvspk]').forEach(b=>b.textContent=v?'🔊':'🔇')},
 get rate(){return +ls.get('dav:rate',1.05)},set rate(v){ls.set('dav:rate',+v)},get canListen(){return!!REC()},get listening(){return!!cur},last:''};
soon();
})();

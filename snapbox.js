// Snap a box (CEO warehouse scanner): one camera frame → the barcode AND the handwritten / marker package number.
// - Barcode: the scanner's own fast reader (index.html hands each live read to DASNAP.take while Snap box is on), or the
//   shutter button reads the frame with the same engine (DAScan.detectImage: built-in reader → ZXing WebAssembly → html5-qrcode).
// - Number: on-device OCR (Tesseract.js, digits only, loaded from jsdelivr the first time Snap box is used, then cached).
//   The frame is cleaned up first: grayscale, contrast stretch, threshold, then cropped to the biggest dark-ink area
//   (or to the gold "number area" box the user drags on screen).
// - Result: an editable chip "Tracking …1234 · #512 · 92%". Save runs the normal scanner + number pad flow
//   (DA_WH.code → intake/<date>.pk[t] and the pkgs.js number pad → pk[t].num/numAt, with its duplicate and range checks).
// - Continuous: after a save the chip clears and the next box can be snapped right away. Optional auto-save when sure.
// window.DASNAP = {on, set(on), take(t), snap(), save(), retake(), state, hooks:{detect, ocr}, region, prep, warm}
(function(){'use strict';
const TESS='https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js';
const ls={get:(k,d)=>{try{const v=localStorage.getItem(k);return v==null?d:JSON.parse(v)}catch(e){return d}},set:(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}}};
const $=s=>document.querySelector(s),A=()=>window.DA;
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const numOK=n=>/^[0-9]{1,6}$/.test(String(n||''));
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const IC={cam:'<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.6"/>',gear:'<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1"/>',
 mic:'<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>',x:'<path d="M6 6l12 12M18 6L6 18"/>',ok:'<path d="M5 12.5l4.5 4.5L19 7"/>',warn:'<path d="M12 3l10 18H2z"/><path d="M12 10v5M12 18v.5"/>'};
const svg=k=>`<svg viewBox="0 0 24 24" aria-hidden="true">${IC[k]}</svg>`;
const CSS=`
.snp-tg{position:absolute;left:10px;top:10px;z-index:4;display:inline-flex;align-items:center;gap:6px;height:40px;padding:0 13px 0 10px;border-radius:999px;border:1px solid rgba(212,175,55,.6);background:rgba(0,0,0,.62);color:#f5f1e6;font:700 14px/1 Inter,system-ui,sans-serif;cursor:pointer;-webkit-tap-highlight-color:transparent}
.snp-tg svg,.snp-gear svg,.snp-res svg,.snp-shut svg{width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:1.9;stroke-linecap:round;stroke-linejoin:round;flex:none}
.snp-tg[aria-pressed=true]{background:linear-gradient(135deg,#f4dc8a,#d4af37 55%,#b8902a);color:#141005;border-color:#d4af37}
.snp-gear{position:absolute;left:auto;top:10px;z-index:4;width:40px;height:40px;border-radius:50%;border:1px solid rgba(212,175,55,.5);background:rgba(0,0,0,.62);color:#f5f1e6;display:grid;place-items:center;cursor:pointer}
.snp-tg[hidden],.snp-gear[hidden],.snp-shut[hidden],.snp-res[hidden],.snp-area[hidden]{display:none!important}
.sccam:has(.snp-tg) .dsv-c.tl{display:none}
.sccam.snp-on .dsv-line,.sccam.snp-on .dsv-tip{display:none}
.snp-shut{position:absolute;left:50%;bottom:12px;transform:translateX(-50%);z-index:4;width:68px;height:68px;border-radius:50%;border:4px solid #f5f1e6;background:rgba(212,175,55,.92);box-shadow:0 0 0 3px rgba(0,0,0,.45),0 8px 22px rgba(0,0,0,.6);color:#141005;display:grid;place-items:center;cursor:pointer;-webkit-tap-highlight-color:transparent;transition:transform .12s}
.snp-shut:active{transform:translateX(-50%) scale(.93)}.snp-shut svg{width:28px;height:28px}.snp-shut:disabled{opacity:.5}
label.snp-shut input{position:absolute;width:1px;height:1px;opacity:0;pointer-events:none}
.snp-area{position:absolute;z-index:3;border:2px dashed #f3d77a;border-radius:10px;background:rgba(212,175,55,.08);box-shadow:0 0 0 999px rgba(0,0,0,.28);touch-action:none;cursor:move}
.snp-area span{position:absolute;left:6px;top:-24px;padding:2px 8px;border-radius:999px;background:rgba(0,0,0,.7);color:#f3d77a;font:700 11.5px/1.4 Inter,system-ui,sans-serif;white-space:nowrap}
.snp-area i{position:absolute;right:-12px;bottom:-12px;width:28px;height:28px;border-radius:50%;background:#d4af37;border:2px solid #111;touch-action:none;cursor:nwse-resize}
.snp-res{position:fixed;left:50%;transform:translateX(-50%);width:calc(100% - 20px);max-width:560px;bottom:calc(10px + env(safe-area-inset-bottom));z-index:2147482990;box-sizing:border-box;padding:12px 12px 10px;border-radius:16px;border:1px solid rgba(212,175,55,.55);background:rgba(12,11,9,.94);color:#f5f1e6;font:15px/1.3 Inter,system-ui,sans-serif;box-shadow:0 -6px 30px rgba(0,0,0,.7);max-height:calc(100% - 24px);overflow:auto;animation:snpIn .18s ease-out;-webkit-text-size-adjust:100%}
@keyframes snpIn{from{opacity:0;transform:translate(-50%,8px)}to{opacity:1;transform:translateX(-50%)}}
.snp-row{display:flex;align-items:center;gap:8px;flex-wrap:wrap;min-width:0}
.snp-trk{font:700 15px/1.2 ui-monospace,Menlo,monospace;color:#f5f1e6;white-space:nowrap}
.snp-sep{color:#8a8172}
.snp-numw{display:inline-flex;flex-wrap:nowrap;align-items:center;gap:4px;font:700 24px/1 'Space Grotesk',Inter,sans-serif;color:#f3d77a}
.snp-res input.snp-num{display:inline-block;margin:0;flex:none;width:4.6em;min-width:0;max-width:none;min-height:0;height:44px;box-sizing:border-box;padding:0 8px;border-radius:10px;border:1px solid rgba(212,175,55,.6);background:#0b0b0b;color:#f3d77a;font:700 24px/1 'Space Grotesk',Inter,sans-serif;letter-spacing:.04em}
.snp-res input.snp-num:focus{outline:2px solid #d4af37;outline-offset:1px}
.snp-conf{margin-left:auto;padding:4px 9px;border-radius:999px;font:700 12px/1.2 Inter,system-ui,sans-serif;white-space:nowrap;border:1px solid}
.snp-conf.hi{color:#8fe3a8;border-color:rgba(143,227,168,.5);background:rgba(143,227,168,.08)}.snp-conf.mid{color:#f3d77a;border-color:rgba(243,215,122,.5);background:rgba(243,215,122,.08)}.snp-conf.lo{color:#ff9a92;border-color:rgba(255,138,128,.5);background:rgba(255,138,128,.08)}
.snp-btns{display:flex;gap:8px;margin-top:8px}
.snp-btns button{min-height:48px;border-radius:12px;border:1px solid #4a4436;background:#1a1814;color:#f5f1e6;font:700 15px/1.1 Inter,system-ui,sans-serif;padding:0 12px;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:6px}
.snp-btns .go{flex:1;background:linear-gradient(135deg,#f4dc8a,#d4af37 55%,#b8902a);border-color:#d4af37;color:#141005}
.snp-btns .go:disabled{opacity:.5}
.snp-note{margin:7px 2px 0;color:#a8a29a;font-size:12.5px;line-height:1.35}
.snp-warn{margin:7px 0 0;padding:7px 9px;border-radius:10px;background:rgba(243,215,122,.1);border:1px solid rgba(243,215,122,.4);color:#f3d77a;font-size:13px;display:flex;gap:6px;align-items:flex-start}
.snp-bad{color:#ff9a92}.snp-okx{color:#8fe3a8;font-weight:700}
.snp-busy{display:flex;align-items:center;gap:10px;font-weight:600}
.snp-spin{width:18px;height:18px;border-radius:50%;border:3px solid rgba(212,175,55,.25);border-top-color:#d4af37;animation:snpSp .8s linear infinite;flex:none}
@keyframes snpSp{to{transform:rotate(360deg)}}
.snp-flash{position:absolute;inset:0;z-index:4;background:#fff;opacity:0;pointer-events:none;animation:snpFl .28s ease-out}
@keyframes snpFl{0%{opacity:.75}100%{opacity:0}}
.snp-auto{height:3px;border-radius:2px;background:rgba(212,175,55,.2);margin-top:8px;overflow:hidden}.snp-auto i{display:block;height:100%;width:100%;background:#d4af37;transform-origin:left;animation:snpBar var(--t,1s) linear forwards}
@keyframes snpBar{from{transform:scaleX(0)}to{transform:scaleX(1)}}
.snp-set{position:fixed;inset:0;z-index:2147483602;background:rgba(0,0,0,.62);display:flex;align-items:flex-end;justify-content:center;font:16px/1.4 Inter,system-ui,sans-serif;color:#f5f1e6}
.snp-set>div{width:100%;max-width:520px;box-sizing:border-box;background:#0d0d0d;border:1px solid rgba(212,175,55,.4);border-bottom:0;border-radius:20px 20px 0 0;padding:16px 16px calc(16px + env(safe-area-inset-bottom));max-height:90%;overflow:auto}
.snp-set h3{margin:0 0 4px;color:#d4af37;font:700 20px/1.2 'Space Grotesk',Inter,sans-serif}.snp-set p{margin:0 0 12px;color:#a8a29a;font-size:14px}
.snp-set .lbl{margin:12px 0 6px;font-weight:700;font-size:14px}
.snp-seg{display:flex;gap:8px}.snp-seg button{flex:1;min-height:48px;border-radius:12px;border:1px solid #444;background:#1a1a1a;color:#eee;font:600 15px/1.2 Inter,system-ui,sans-serif;cursor:pointer;padding:4px 8px}
.snp-seg button[aria-pressed=true]{background:#d4af37;border-color:#d4af37;color:#111}
.snp-set .close{width:100%;margin-top:16px;min-height:50px;border-radius:12px;border:1px solid #555;background:#1a1a1a;color:#eee;font:700 16px Inter,system-ui,sans-serif;cursor:pointer}
@media (prefers-reduced-motion:reduce){.snp-res,.snp-flash,.snp-auto i{animation:none}.snp-spin{animation-duration:2s}}
@media (max-width:370px){.snp-tg{padding:0 10px 0 8px;font-size:13px}.snp-res input.snp-num{width:4.2em;font-size:21px}.snp-numw{font-size:21px}.snp-btns button{padding:0 9px;font-size:14px}}`;
function css(){if(document.getElementById('snp-css'))return;const s=document.createElement('style');s.id='snp-css';s.textContent=CSS;document.head.appendChild(s)}

const st={on:ls.get('snap:on',false),auto:ls.get('snap:auto',false),area:ls.get('snap:area',false),box:ls.get('snap:box',{x:.2,y:.15,w:.6,h:.35}),
 res:null,busy:false,touched:false,autoTm:0,worker:null,wErr:'',seq:0,lastTake:{t:'',at:0}};
const hooks={detect:null,ocr:null};

// ---------- frame: exactly the part of the camera the user sees (the viewfinder crops with object-fit:cover)
function grab(){const v=$('#whCam video');if(!v||!v.videoWidth||v.readyState<2)return null;const box=$('#whCam'),W=box.clientWidth||v.clientWidth||v.videoWidth,H=box.clientHeight||v.clientHeight||v.videoHeight;
 const vw=v.videoWidth,vh=v.videoHeight,sc=Math.max(W/vw,H/vh),sw=W/sc,sh=H/sc,sx=(vw-sw)/2,sy=(vh-sh)/2,k=Math.min(1,1600/Math.max(sw,sh));
 const c=document.createElement('canvas');c.width=Math.max(1,Math.round(sw*k));c.height=Math.max(1,Math.round(sh*k));c.getContext('2d').drawImage(v,sx,sy,sw,sh,0,0,c.width,c.height);return c}
async function fromFile(f){const bm=await createImageBitmap(f),k=Math.min(1,1600/Math.max(bm.width,bm.height)),c=document.createElement('canvas');c.width=Math.round(bm.width*k);c.height=Math.round(bm.height*k);c.getContext('2d').drawImage(bm,0,0,c.width,c.height);return c}

// ---------- image clean-up
function grayOf(c){const g=c.getContext('2d',{willReadFrequently:true}),D=g.getImageData(0,0,c.width,c.height).data,n=c.width*c.height,G=new Uint8ClampedArray(n);
 for(let i=0,j=0;i<n;i++,j+=4)G[i]=(D[j]*77+D[j+1]*150+D[j+2]*29)>>8;return G}
// Contrast stretch (2nd–98th percentile → 0–255).
function stretch(G){const h=new Uint32Array(256);for(let i=0;i<G.length;i++)h[G[i]]++;const lo=G.length*.02,hi=G.length*.98;let a=0,b=255,s=0;
 for(let i=0;i<256;i++){s+=h[i];if(s>=lo){a=i;break}}s=0;for(let i=0;i<256;i++){s+=h[i];if(s>=hi){b=i;break}}const r=Math.max(1,b-a);
 const O=new Uint8ClampedArray(G.length);for(let i=0;i<G.length;i++)O[i]=(G[i]-a)*255/r;return O}
function otsu(G,max){const h=new Float64Array(256);let n=0;for(let i=0;i<G.length;i++)if(max==null||G[i]<max){h[G[i]]++;n++}if(!n)return max||128;let sum=0;for(let i=0;i<256;i++)sum+=i*h[i];
 let sB=0,wB=0,best=0,th=128;for(let t=0;t<256;t++){wB+=h[t];if(!wB)continue;const wF=n-wB;if(!wF)break;sB+=t*h[t];const mB=sB/wB,mF=(sum-sB)/wF,v=wB*wF*(mB-mF)*(mB-mF);if(v>best){best=v;th=t}}return th}
// Biggest dark-ink areas (handwritten marker numbers are big, thick strokes). Returns boxes as fractions, best first.
// exclude: [{x,y,w,h}] fractions to ignore (the barcode).
function region(c,exclude){const W0=c.width,H0=c.height,k=Math.min(1,200/Math.max(W0,H0)),w=Math.max(8,Math.round(W0*k)),h=Math.max(8,Math.round(H0*k));
 const s=document.createElement('canvas');s.width=w;s.height=h;s.getContext('2d').drawImage(c,0,0,w,h);const G=stretch(grayOf(s)),M=new Uint8Array(w*h);
 // Cardboard is darker than labels: when the dark side is big (cardboard), split it again to keep only the ink.
 let th=otsu(G),dk=0;for(let i=0;i<G.length;i++)if(G[i]<th)dk++;if(dk>G.length*.3)th=otsu(G,th);
 for(let i=0;i<G.length;i++)M[i]=G[i]<th?1:0;
 (exclude||[]).forEach(b=>{if(!b)return;const x0=Math.max(0,Math.floor((b.x-b.w*.08)*w)),x1=Math.min(w,Math.ceil((b.x+b.w*1.08)*w)),y0=Math.max(0,Math.floor((b.y-b.h*.25)*h)),y1=Math.min(h,Math.ceil((b.y+b.h*1.25)*h));for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++)M[y*w+x]=0});
 // join strokes of one number: dilate by r
 const r=Math.max(1,Math.round(Math.min(w,h)*.02)),Dm=new Uint8Array(w*h);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){if(!M[y*w+x])continue;for(let dy=-r;dy<=r;dy++){const yy=y+dy;if(yy<0||yy>=h)continue;for(let dx=-r*2;dx<=r*2;dx++){const xx=x+dx;if(xx>=0&&xx<w)Dm[yy*w+xx]=1}}}
 const lab=new Int32Array(w*h),out=[];let id=0;const q=new Int32Array(w*h);
 for(let i=0;i<w*h;i++){if(!Dm[i]||lab[i])continue;id++;let qh=0,qt=0;q[qt++]=i;lab[i]=id;let x0=w,y0=h,x1=0,y1=0,ink=0;
  while(qh<qt){const p=q[qh++],x=p%w,y=(p/w)|0;if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y;if(M[p])ink++;
   const nb=[x>0?p-1:-1,x<w-1?p+1:-1,y>0?p-w:-1,y<h-1?p+w:-1];for(const n of nb)if(n>=0&&Dm[n]&&!lab[n]){lab[n]=id;q[qt++]=n}}
  const bw=x1-x0+1,bh=y1-y0+1,area=bw*bh,dens=ink/area,edges=(x0<=0)+(y0<=0)+(x1>=w-1)+(y1>=h-1);
  if(bw<w*.05||bh<h*.07||bh>h*.8||bw>w*.95||edges>=2||dens<.05||dens>.65)continue;
  const ar=bw/bh;if(ar<.35||ar>7)continue;
  out.push({x:x0/w,y:y0/h,w:bw/w,h:bh/h,score:bh*bh*Math.sqrt(bw)*Math.min(1,dens*4)})}
 out.sort((a,b)=>b.score-a.score);return out.slice(0,3).map(b=>{const m=.06;return{x:Math.max(0,b.x-b.w*m),y:Math.max(0,b.y-b.h*m*2),w:Math.min(1,b.w*(1+2*m)),h:Math.min(1,b.h*(1+4*m)),score:b.score}})}
// Crop → ~160px tall → black ink on white, thresholded, with a white margin (what Tesseract reads best).
function prep(c,b){b=b||{x:0,y:0,w:1,h:1};const sx=Math.round(b.x*c.width),sy=Math.round(b.y*c.height),sw=Math.max(4,Math.round(b.w*c.width)),sh=Math.max(4,Math.round(b.h*c.height));
 const k=Math.min(4,160/sh,1000/sw),w=Math.max(8,Math.round(sw*k)),h=Math.max(8,Math.round(sh*k)),pad=24;
 const t=document.createElement('canvas');t.width=w;t.height=h;t.getContext('2d').drawImage(c,sx,sy,sw,sh,0,0,w,h);
 const G=stretch(grayOf(t)),th=otsu(G);let dark=0;for(let i=0;i<G.length;i++)if(G[i]<th)dark++;const inv=dark>G.length*.5;
 const o=document.createElement('canvas');o.width=w+pad*2;o.height=h+pad*2;const g=o.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,o.width,o.height);
 const id=g.getImageData(pad,pad,w,h),D=id.data;for(let i=0,j=0;i<G.length;i++,j+=4){const ink=inv?G[i]>=th:G[i]<th,v=ink?0:255;D[j]=D[j+1]=D[j+2]=v;D[j+3]=255}g.putImageData(id,pad,pad);return o}

// ---------- OCR (Tesseract.js, lazy; worker + language data are cached by the browser / service worker after first use)
let tessP=null;
function tess(){return tessP||(tessP=window.Tesseract?Promise.resolve(window.Tesseract):new Promise((ok,no)=>{const s=document.createElement('script');s.src=TESS;s.async=true;s.onload=()=>window.Tesseract?ok(window.Tesseract):no(new Error('tess'));s.onerror=()=>{tessP=null;no(new Error('tess'))};document.head.appendChild(s)}))}
const race=(p,ms)=>Promise.race([p,wait(ms).then(()=>{throw new Error('slow')})]);
function worker(){if(st.worker)return st.worker;st.worker=(async()=>{const T=await tess();const w=await T.createWorker('eng',1);await w.setParameters({tessedit_char_whitelist:'0123456789',tessedit_pageseg_mode:'7',user_defined_dpi:'300'});st.wErr='';return w})();
 st.worker.catch(e=>{st.worker=null;st.wErr=navigator.onLine===false?'offline':'load'});return st.worker}
function warm(){if(hooks.ocr)return Promise.resolve(true);return worker().then(()=>true,()=>false)}
// Best number on the box. t = tracking (its digits never count as the box number).
async function readNumber(c,t,exclude){
 if(hooks.ocr){const r=await hooks.ocr(c,{t,exclude});if(r==null)return{num:'',conf:0};if(typeof r==='string')return{num:r.replace(/\D/g,''),conf:80};return{num:String(r.num||'').replace(/\D/g,''),conf:+r.conf||0}}
 const boxes=st.area?[st.box]:region(c,exclude).slice(0,2);if(!boxes.length)boxes.push({x:0,y:0,w:1,h:1});
 const w=await race(worker(),12000),tD=String(t||'').replace(/\D/g,''),cands=[];
 for(const b of boxes){try{const r=await race(w.recognize(prep(c,b)),7000),d=r&&r.data||{};
   const words=(d.words||[]).map(x=>({s:String(x.text||'').replace(/\D/g,''),c:+x.confidence||0}));const all=String(d.text||'').replace(/\D/g,'');
   if(all)words.push({s:all,c:+d.confidence||0});
   words.filter(x=>x.s.length>=1&&x.s.length<=6&&!(x.s.length>=4&&tD.includes(x.s))).forEach(x=>cands.push({num:x.s,conf:Math.round(x.c*((x.s.length===3||x.s.length===4)?1:.75))}))}catch(e){if(/slow/.test(e.message)&&!cands.length)throw e}}
 cands.sort((a,b)=>b.conf-a.conf);return cands[0]||{num:'',conf:0}}

// ---------- barcode from a still frame (same engine as the live scanner)
async function readCode(c){if(hooks.detect){const r=await hooks.detect(c);return(r||[])[0]||null}
 if(!window.DAScan)return null;const blob=await new Promise(r=>c.toBlob(r,'image/jpeg',.92));if(!blob)return null;
 const L=await window.DAScan.detectImage(blob);L.sort((a,b)=>(window.DAScan.is1D(b.fmt)?1:0)-(window.DAScan.is1D(a.fmt)?1:0));return L[0]||null}

// ---------- sound
function tone(ok){try{navigator.vibrate&&navigator.vibrate(ok?40:[40,60,40])}catch(e){}try{const C=window.AudioContext||window.webkitAudioContext;if(!C)return;const c=tone.c||(tone.c=new C()),o=c.createOscillator(),g=c.createGain();o.frequency.value=ok?1180:320;g.gain.value=.07;o.connect(g);g.connect(c.destination);o.start();o.stop(c.currentTime+(ok?.07:.16))}catch(e){}}

// ---------- data helpers
const today=()=>{try{return A().today()}catch(e){return''}};
const intake=dt=>{try{const r=A().S.intake.find(x=>x.id===dt);return(r&&r.pk)||{}}catch(e){return{}}};
const dFirst=id=>{try{if(/^own:/.test(id))return id==='own:bryan'?'Bryan':'Konnor';const d=A().S.drivers.find(x=>x.id===id);return d?d.name.split(' ')[0]:''}catch(e){return''}};
const dupOf=(t,n)=>{if(!n)return null;const P=intake(today());for(const [x,v] of Object.entries(P))if(x!==t&&v&&!v.np&&String(v.num||'')===String(n))return{t:x,d:v.d||''};return null};
const mode=()=>{try{return window.DA_WH?window.DA_WH.mode:(($('#whUI')||{}).dataset||{}).mode||'in'}catch(e){return'in'}};
const tail=t=>'…'+String(t).slice(-4);

// ---------- UI in the warehouse scanner
let ui=null;
function mount(){const W=$('#whUI'),cam=W&&W.querySelector('.sccam');if(!cam)return;css();
 if(cam.querySelector('.snp-tg')){paint();return}
 const tg=document.createElement('button');tg.type='button';tg.className='snp-tg';tg.dataset.snp='toggle';tg.setAttribute('aria-pressed','false');tg.innerHTML=svg('cam')+'<span>Snap box</span>';
 const gear=document.createElement('button');gear.type='button';gear.className='snp-gear';gear.dataset.snp='set';gear.setAttribute('aria-label','Snap box settings');gear.innerHTML=svg('gear');gear.hidden=true;
 const shut=document.createElement('button');shut.type='button';shut.className='snp-shut';shut.dataset.snp='snap';shut.setAttribute('aria-label','Snap this box');shut.innerHTML=svg('cam');shut.hidden=true;
 const area=document.createElement('div');area.className='snp-area';area.hidden=true;area.innerHTML='<span>Number area · drag me</span><i aria-label="Resize"></i>';
 const res=document.createElement('div');res.className='snp-res';res.hidden=true;res.setAttribute('role','status');res.setAttribute('aria-live','polite');
 // The result sheet sits on <html> (outside the large-text zoom) at the bottom of the screen, under the camera view.
 document.querySelectorAll('.snp-res').forEach(x=>x.remove());cam.append(tg,gear,area,shut);document.documentElement.appendChild(res);ui={W,cam,tg,gear,shut,area,res};
 cam.addEventListener('click',onClick);res.addEventListener('click',onClick);res.addEventListener('keydown',onKey);res.addEventListener('input',onInput);dragArea(area);
 new MutationObserver(()=>paint()).observe(W,{attributes:true,attributeFilter:['data-mode']});paint();if(st.on)warm()}
function placeGear(){if(!ui)return;ui.gear.style.left=(ui.tg.offsetLeft+ui.tg.offsetWidth+8)+'px'}
function camOK(){const v=$('#whCam video');return !!(v&&v.srcObject!==null&&(v.videoWidth||v.readyState>=1||v.srcObject))}
function paint(){if(!ui||!ui.cam.isConnected){if(ui)ui.res.remove();ui=null;return}const m=mode(),allowed=m==='in'||m==='as',on=st.on&&allowed;
 ui.tg.hidden=!allowed;ui.tg.setAttribute('aria-pressed',String(on));ui.cam.classList.toggle('snp-on',on);ui.gear.hidden=!on;if(on)placeGear();
 const busyOrRes=!!(st.res||st.busy);ui.area.hidden=!(on&&st.area&&!busyOrRes);if(!ui.area.hidden)placeArea();
 // No camera: the shutter becomes "take a photo" (the phone's own camera app).
 const live=camOK();if(on&&!live&&ui.shut.tagName==='BUTTON'){const l=document.createElement('label');l.className='snp-shut';l.setAttribute('aria-label','Take a photo of the box');l.innerHTML=svg('cam')+'<input type="file" accept="image/*" capture="environment" data-snpf>';ui.shut.replaceWith(l);ui.shut=l;l.querySelector('input').addEventListener('change',onFile)}
 else if(live&&ui.shut.tagName==='LABEL'){const b=document.createElement('button');b.type='button';b.className='snp-shut';b.dataset.snp='snap';b.setAttribute('aria-label','Snap this box');b.innerHTML=svg('cam');ui.shut.replaceWith(b);ui.shut=b}
 ui.shut.hidden=!on||busyOrRes;if(!on&&!st.busy&&st.res){st.res=null}renderRes()}
function confCls(c){return c>=85?'hi':c>=60?'mid':'lo'}
function confTxt(c){return c>=85?'Sure':c>=60?'Check it':'Not sure'}
function renderRes(){if(!ui)return;const R=st.res,el=ui.res;if(!R||!st.on){el.hidden=true;el.innerHTML='';el._h='';return}el.hidden=false;if(R.stage!=='res')el._h='';
 if(R.stage==='busy'){el.innerHTML=`<div class="snp-busy"><span class="snp-spin" aria-hidden="true"></span><span>${R.t?`<span class="snp-trk">Tracking ${esc(tail(R.t))}</span> · `:''}${esc(R.msg||'Reading the box…')}</span></div>`;return}
 if(R.stage==='saved'){el.innerHTML=`<div class="snp-row"><span class="snp-okx">${svg('ok')}</span><span class="snp-okx">Saved ${esc(tail(R.t))}${R.num?' · #'+esc(R.num):''}</span></div><p class="snp-note">${R.slow?'Slow signal: it sends in the background. ':''}Snap the next box.</p>`;return}
 if(R.stage==='err'){el.innerHTML=`<div class="snp-row"><span class="snp-bad">${svg('warn')}</span><span class="snp-bad" style="flex:1;min-width:0">${esc(R.msg)}</span></div><div class="snp-btns"><button type="button" class="go" data-snp="retake">Snap again</button><button type="button" data-snp="close" aria-label="Close">${svg('x')}</button></div>`;return}
 const dup=dupOf(R.t,R.num),hasMic=!!(window.DAVOICE&&window.DAVOICE.listen),focusNum=R.conf<60||!R.num;
 const keep=document.activeElement&&document.activeElement.classList.contains('snp-num')?{s:document.activeElement.selectionStart}:null;
 const html=`<div class="snp-row"><span class="snp-trk">Tracking ${esc(tail(R.t))}</span><span class="snp-sep">·</span><span class="snp-numw">#<input class="snp-num" type="text" inputmode="numeric" pattern="[0-9]*" maxlength="6" autocomplete="off" enterkeyhint="done" aria-label="Number on the box" placeholder="—" value="${esc(R.num)}"></span>
 ${R.num&&R.src==='ocr'?`<span class="snp-conf ${confCls(R.conf)}" title="How sure the reader is">${confTxt(R.conf)} · ${Math.round(R.conf)}%</span>`:R.src==='ocr'?`<span class="snp-conf lo">No number found</span>`:''}</div>
 ${dup?`<div class="snp-warn">${svg('warn')}<span>#${esc(R.num)} is already on ${esc(tail(dup.t))}${dup.d?' ('+esc(dFirst(dup.d))+')':''}. Check the box.</span></div>`:''}
 ${R.why?`<div class="snp-warn">${svg('warn')}<span>${esc(R.why)}</span></div>`:''}
 <div class="snp-btns"><button type="button" data-snp="retake">Retake</button>${hasMic?`<button type="button" data-snp="mic" aria-label="Say the number">${svg('mic')}</button>`:''}<button type="button" class="go" data-snp="save"${R.saving?' disabled':''}>${R.saving?'Saving…':R.num?'Save #'+esc(R.num):'Save, no number'}</button></div>
 ${R.autoMs?`<div class="snp-auto" aria-hidden="true"><i style="--t:${R.autoMs}ms"></i></div>`:''}
 <p class="snp-note">${R.ocrErr?esc(R.ocrErr)+' ':''}Handwriting reading may need a fix sometimes. Check the number before saving.</p>`;
 // Repaints from the app (new data) must not wipe what's being typed: only redraw when something changed.
 if(el._h!==html){el.innerHTML=html;el._h=html;const i=el.querySelector('.snp-num');if(keep){i.focus({preventScroll:true});try{i.setSelectionRange(keep.s,keep.s)}catch(e){}}}
 if(focusNum&&!R.focused){R.focused=true;setTimeout(()=>{const i=ui&&ui.res.querySelector('.snp-num');try{i&&(i.focus({preventScroll:true}),i.select())}catch(e){}},30)}}
function onInput(e){if(!e.target.classList.contains('snp-num')||!st.res)return;const v=e.target.value.replace(/\D/g,'').slice(0,6);if(v!==e.target.value)e.target.value=v;st.res.num=v;st.res.src=st.res.src==='ocr'?'ocr-edit':st.res.src;touch();
 const b=ui.res.querySelector('[data-snp=save]');if(b)b.textContent=v?'Save #'+v:'Save, no number';const w=ui.res.querySelector('.snp-conf');if(w)w.remove()}
function onKey(e){e.stopPropagation();if(e.key==='Enter'){e.preventDefault();save()}else if(e.key==='Escape'){e.preventDefault();retake()}}
function touch(){st.touched=true;if(st.autoTm){clearTimeout(st.autoTm);st.autoTm=0;if(st.res){st.res.autoMs=0;const a=ui&&ui.res.querySelector('.snp-auto');a&&a.remove()}}}
function onClick(e){const b=e.target.closest('[data-snp]');if(!b||!ui||!(ui.cam.contains(b)||ui.res.contains(b)))return;e.preventDefault();e.stopPropagation();const k=b.dataset.snp;
 if(k==='toggle')return set(!st.on);if(k==='set')return settings();if(k==='snap')return snap();if(k==='save')return save();if(k==='retake'||k==='close')return retake();
 if(k==='mic'){touch();window.DAVOICE.listen(n=>{if(st.res&&n&&n.length){st.res.num=String(n[0]).slice(0,6);st.res.src='voice';renderRes()}},{single:true,title:'Say the number on the box'})}}
// The gold "number area" box: drag to move, corner to resize. Saved as fractions of the camera view.
function placeArea(){const b=st.box,a=ui.area;a.style.left=(b.x*100)+'%';a.style.top=(b.y*100)+'%';a.style.width=(b.w*100)+'%';a.style.height=(b.h*100)+'%'}
function dragArea(a){let d=null;a.addEventListener('pointerdown',e=>{e.preventDefault();e.stopPropagation();const r=ui.cam.getBoundingClientRect();d={rs:e.target.tagName==='I',x:e.clientX,y:e.clientY,b:{...st.box},W:r.width,H:r.height};try{a.setPointerCapture(e.pointerId)}catch(x){}});
 a.addEventListener('pointermove',e=>{if(!d)return;const dx=(e.clientX-d.x)/d.W,dy=(e.clientY-d.y)/d.H,b={...d.b};
  if(d.rs){b.w=Math.max(.15,Math.min(1-b.x,b.w+dx));b.h=Math.max(.1,Math.min(1-b.y,b.h+dy))}else{b.x=Math.max(0,Math.min(1-b.w,b.x+dx));b.y=Math.max(0,Math.min(1-b.h,b.y+dy))}st.box=b;placeArea()});
 const end=()=>{if(d){d=null;ls.set('snap:box',st.box)}};a.addEventListener('pointerup',end);a.addEventListener('pointercancel',end);a.addEventListener('click',e=>e.stopPropagation())}
function settings(){css();const old=document.querySelector('.snp-set');if(old)old.remove();const el=document.createElement('div');el.className='snp-set';el.setAttribute('role','dialog');el.setAttribute('aria-label','Snap box settings');
 const draw=()=>{const wst=hooks.ocr?'ready':st.worker&&!st.wErr?'ready':st.wErr==='offline'?'offline':'';el.innerHTML=`<div><h3>Snap box</h3><p>One photo reads the barcode and the number written on the box. Handwriting reading may need a fix sometimes, so check the number.</p>
 <div class="lbl">Save by itself when the reader is sure</div><div class="snp-seg"><button type="button" data-ss="auto1" aria-pressed="${st.auto}">On</button><button type="button" data-ss="auto0" aria-pressed="${!st.auto}">Off, I'll tap Save</button></div>
 <div class="lbl">Where the number is</div><div class="snp-seg"><button type="button" data-ss="area0" aria-pressed="${!st.area}">Find it for me</button><button type="button" data-ss="area1" aria-pressed="${st.area}">Inside my box</button></div>
 <p style="margin:8px 0 0">${st.area?'Drag the gold box over the spot where your team writes the number.':'The reader looks for the biggest marker writing on the box.'}</p>
 <div class="lbl">Works without signal</div><p style="margin:0">${wst==='ready'?'Ready. The number reader is saved on this phone.':wst==='offline'?'No signal right now. The number reader downloads the first time you use Snap box with signal (about 5 MB), then works offline.':'The number reader downloads the first time you use Snap box (about 5 MB), then works offline.'}</p>
 <button type="button" class="close" data-ss="close">Done</button></div>`};
 draw();el.addEventListener('click',e=>{if(e.target===el){el.remove();return}const b=e.target.closest('[data-ss]');if(!b)return;e.stopPropagation();const k=b.dataset.ss;
  if(k==='close'){el.remove();return}if(k==='auto1'||k==='auto0'){st.auto=k==='auto1';ls.set('snap:auto',st.auto)}if(k==='area1'||k==='area0'){st.area=k==='area1';ls.set('snap:area',st.area);paint()}draw()});
 el.addEventListener('keydown',e=>{if(e.key==='Escape'){e.stopPropagation();el.remove()}});document.documentElement.appendChild(el);const f=el.querySelector('[aria-pressed=true]');f&&f.focus({preventScroll:true})}
function flashCam(){if(!ui)return;const f=document.createElement('i');f.className='snp-flash';ui.cam.appendChild(f);setTimeout(()=>f.remove(),320)}

// ---------- flow
function set(on){st.on=!!on;ls.set('snap:on',st.on);if(!st.on){clearTimeout(st.autoTm);st.res=null;st.busy=false}else warm();paint();return st.on}
// Live scanner read a barcode while Snap box is on: freeze this frame for the number. Returns true when Snap box takes it.
function take(t){if(!st.on||!ui||!ui.cam.isConnected)return false;const m=mode();if(m!=='in'&&m!=='as')return false;t=String(t||'').toUpperCase();
 const now=Date.now();if(st.res||st.busy){if(st.res&&st.res.t===t)return true;if(now-st.lastTake.at>1500&&ui){ui.res.animate&&ui.res.animate([{transform:'translateX(calc(-50% - 6px))'},{transform:'translateX(calc(-50% + 6px))'},{transform:'translateX(-50%)'}],{duration:240})}st.lastTake={t,at:now};return true}
 st.lastTake={t,at:now};const c=grab();tone(true);flashCam();process(c,{t});return true}
// Shutter: read the barcode and the number from one frame.
function snap(){if(!st.on||st.busy)return;const c=grab();if(!c){st.res={stage:'err',msg:'The camera isn\'t ready. Try again, or take a photo.'};renderRes();return}flashCam();process(c,{})}
async function onFile(e){const f=e.target.files&&e.target.files[0];e.target.value='';if(!f)return;let c=null;try{c=await fromFile(f)}catch(x){}if(!c){st.res={stage:'err',msg:'That photo didn\'t open. Try again.'};renderRes();return}process(c,{})}
async function process(c,o){const my=++st.seq;st.busy=true;st.touched=false;clearTimeout(st.autoTm);st.res={stage:'busy',t:o.t||'',msg:o.t?'Reading the number…':'Reading the barcode…'};paint();
 let t=o.t||'',box=null;
 if(!t&&c){try{const r=await readCode(c);if(r){t=r.t;box=r.box}}catch(e){}if(my!==st.seq)return;
  if(!t){st.busy=false;tone(false);st.res={stage:'err',msg:'No barcode found. Hold the label flat, a little closer, and snap again.'};paint();return}tone(true);st.res={stage:'busy',t,msg:'Reading the number…'};renderRes()}
 let num='',conf=0,ocrErr='';
 if(c){try{const r=await readNumber(c,t,box?[box]:[]);num=numOK(r.num)?r.num:'';conf=num?r.conf:0}catch(e){ocrErr=st.wErr==='offline'||navigator.onLine===false?'The number reader needs signal the first time.':'The number reader didn\'t load.'}}
 if(my!==st.seq)return;st.busy=false;
 const cur=intake(today())[t];
 st.res={stage:'res',t,num,conf,src:'ocr',ocrErr,why:mode()==='in'&&cur?('Already received'+(cur.d?' · '+dFirst(cur.d):'')+(cur.num?' · #'+cur.num+' now':'')+'. Saving only changes the number.'):''};
 if(mode()==='as'&&!window.__snpDrv()){st.res.why='Pick who gets the packages first (above), then Save.'}
 paint();
 if(st.auto&&num&&conf>=85&&(num.length===3||num.length===4)&&!dupOf(t,num)&&!st.res.why){const ms=1100;st.res.autoMs=ms;renderRes();st.autoTm=setTimeout(()=>{st.autoTm=0;if(!st.touched&&st.res&&st.res.t===t&&st.res.stage==='res')save()},ms)}}
window.__snpDrv=()=>{const s=$('#whDrv');return s?s.value:''};
function retake(){clearTimeout(st.autoTm);st.autoTm=0;st.seq++;st.busy=false;st.res=null;paint()}
// Type a number into the pkgs.js number pad, so its own checks (duplicate, range → driver) and save run.
const padFor=t=>{const p=$('#pgPad .pghd small');return p&&p.textContent.trim()===t?$('#pgPad'):null};
function padType(n){const k=x=>{const b=$(`#pgPad [data-pgk="${x}"]`);if(b)b.click();return!!b};for(let i=0;i<7;i++)k('del');for(const d of String(n))if(!k(d))return false;if(String(n).length!==4)k('ok');return true}
// After the scanner's own save: put the number on (through the number pad when it's open, else a merge like voice.js does).
async function addNum(t,num,dt){const fl=$('#whFlash');if(fl&&/\bbad\b/.test(fl.className))return{ok:false,msg:fl.textContent};// red "Not saved…" / "Pick a driver first"
 if(!num)return{ok:true};let pad=padFor(t);if(ls.get('pkg:num',true))for(let i=0;i<6&&!pad;i++){await wait(60);pad=padFor(t)}// number pad on (pkgs.js setting)
 // the pad checks the package is in today's list before saving: let the scanner's save reach it first
 if(pad){for(let i=0;i<50&&!intake(dt)[t];i++)await wait(60);if(padFor(t)){padType(num);return{ok:true}}}
 // Offline the write waits on the phone and is sent later; don't hold the chip for it.
 if(String((intake(dt)[t]||{}).num||'')!==num)await Promise.race([A().merge('intake/'+dt,{date:dt,pk:{[t]:{num,numAt:Date.now()}}}),wait(4000)]);return{ok:true}}
async function save(){const R=st.res;if(!R||R.stage!=='res'||R.saving)return;clearTimeout(st.autoTm);st.autoTm=0;const t=R.t,num=numOK(R.num)?String(R.num):'',m=mode(),dt=today();
 if(m==='as'&&!window.__snpDrv()){R.why='Pick who gets the packages first (above), then Save.';renderRes();return}
 R.saving=true;renderRes();let r={ok:true},slow=false;
 try{const cur=intake(dt)[t];
  if(m==='in'&&cur){if(num&&String(cur.num||'')!==num)await Promise.race([A().merge('intake/'+dt,{date:dt,pk:{[t]:{num,numAt:Date.now()}}}),wait(4000)])}
  else{const P=window.DAPKG,was=P?P.ocrHook:null;if(P&&num)P.ocrHook=async()=>num;
   const job=Promise.resolve(window.DA_WH.code(t,true)).finally(()=>{if(P&&num)setTimeout(()=>{if(P.ocrHook!==was)P.ocrHook=was},1500)}).then(()=>addNum(t,num,dt));
   // A slow connection: the scanner keeps the save (and sends it later); the number follows it. Move on to the next box.
   r=await Promise.race([job,wait(5000).then(()=>null)]);if(!r){slow=true;r={ok:true};job.catch(()=>{})}}}
 catch(e){r={ok:false};st.err=String(e&&e.message||e)}
 if(st.res!==R)return;
 if(!r.ok){R.saving=false;R.why=r.msg||'Not saved. Check your connection and try again.';tone(false);renderRes();return}
 st.res={stage:'saved',t,num,slow};renderRes();setTimeout(()=>{if(st.res&&st.res.stage==='saved'&&st.res.t===t){st.res=null;paint()}},1100)}

// Notice the warehouse scanner opening / closing.
function watch(){const go=()=>{if($('#whUI .sccam'))mount();else if(ui){ui.res.remove();ui=null;st.res=null;st.busy=false}};new MutationObserver(go).observe(document.body,{childList:true});go()}
if(document.body)watch();else document.addEventListener('DOMContentLoaded',watch);
window.DASNAP={get on(){return st.on},set,take,snap,save,retake,warm,region,prep,hooks,get state(){return st},version:'1'};
})();

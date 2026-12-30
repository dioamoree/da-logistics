// Shared fast package scanner for the driver page, the warehouse scanner, Assign and Scan-to-find.
// - Android: the phone's built-in barcode reader (BarcodeDetector), very fast.
// - iPhone / others: the same reader API powered by ZXing-C++ WebAssembly (vendor/bd), reading full-resolution frames.
// - Last resort: the bundled html5-qrcode reader.
// - The viewfinder shows exactly the area that is read (no hidden edges), with corner guides and a green box on each code found.
// - Camera: main rear camera, 1080p, 30fps, continuous focus/exposure, tap to focus and zoom chips when the phone supports them.
// - Reads striped barcodes and QR / Data Matrix codes; from 2D codes it keeps only the tracking number. Barcode wins over QR.
// - Flashlight: ctl.hasTorch is true only when the camera says it can control the light.
(function(){
'use strict';
const ONE_D=['code_128','code_39','code_93','itf','ean_13','upc_a','codabar','CODE_128','CODE_39','CODE_93','ITF','EAN_13','UPC_A','CODABAR'];
const FORMATS=['code_128','code_39','code_93','itf','ean_13','upc_a','codabar','qr_code','data_matrix'];
const is1D=f=>ONE_D.includes(String(f||'code_128'));
const clean=v=>String(v||'').toUpperCase().replace(/[^A-Z0-9-]/g,'');
const LS=(k,v)=>{try{if(v===undefined)return localStorage.getItem(k);if(v===null)localStorage.removeItem(k);else localStorage.setItem(k,v)}catch(e){return null}};
const IOS=/iP(hone|ad|od)/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
const ANDROID=/Android/i.test(navigator.userAgent);
// Viewfinder styles load with the engine so they're ready before the camera opens.
(function css(){try{if(document.querySelector('link[data-dsv]'))return;const l=document.createElement('link');l.rel='stylesheet';l.href='scan.css?v=2';l.setAttribute('data-dsv','');(document.head||document.documentElement).appendChild(l)}catch(e){}})();
// Tracking number from a scanned value. 1D: the value itself. 2D: look for a known tracking pattern.
function trackOf(raw,fmt){const s=String(raw||'');
 if(is1D(fmt)){const t=clean(s);return t.length>=6&&t.length<=40?{t}:{err:'bad'}}
 const U=s.toUpperCase(),pats=[/TBA\d{12}/,/1Z[0-9A-Z]{16}/,/(?:^|\D)(9\d{19,21})(?!\d)/,/(?:^|\D)(\d{12,15})(?!\d)/]; // no lookbehind: iPads before iPadOS 16.4 can't run it
 for(const p of pats){const m=U.match(p);if(m)return{t:m[1]||m[0]}}
 const t=s.trim().toUpperCase();if(/^[A-Z0-9-]{8,40}$/.test(t))return{t};
 return{err:'notrack'}}
let lib=null;function loadLib(){return lib||(lib=window.Html5Qrcode?Promise.resolve():new Promise((ok,no)=>{const s=document.createElement('script');s.src='vendor/html5-qrcode.min.js?v=1';s.onload=ok;s.onerror=()=>{lib=null;no(new Error('lib'))};document.head.appendChild(s)}))}
// ZXing-C++ (WebAssembly) behind the standard BarcodeDetector API, served from this site.
let bd=null;function loadBD(){return bd||(bd=new Promise((ok,no)=>{if(window.BarcodeDetectionAPI)return ok();const s=document.createElement('script');s.src='vendor/bd/ponyfill.js?v=1';s.onload=ok;s.onerror=()=>no(new Error('bd'));document.head.appendChild(s)})
 .then(()=>{const A=window.BarcodeDetectionAPI,base=new URL('vendor/bd/',document.baseURI).href;
  return Promise.resolve(A.prepareZXingModule({overrides:{locateFile:(p,pre)=>p.endsWith('.wasm')?base+p+'?v=1':pre+p},fireImmediately:true})).then(()=>A)})
 .catch(e=>{bd=null;throw e}))}
let natFmts=null;
async function nativeDetector(){try{if(!('BarcodeDetector' in window))return null;const sup=natFmts||(natFmts=await window.BarcodeDetector.getSupportedFormats());if(!sup.includes('code_128'))return null;
 return new window.BarcodeDetector({formats:FORMATS.filter(f=>sup.includes(f))})}catch(e){return null}}
async function wasmDetector(){try{const A=await loadBD();return new A.BarcodeDetector({formats:FORMATS})}catch(e){return null}}
// Best reader for this phone: built-in first, then ZXing WebAssembly.
async function detector(){const n=await nativeDetector();if(n)return{det:n,engine:'native'};const w=await wasmDetector();return w?{det:w,engine:'zxing'}:null}
// Warm the WebAssembly reader early on phones without a built-in one, so the first scan is instant.
function prewarm(){if(!('BarcodeDetector' in window))loadBD().catch(()=>{})}

// ---------- camera ----------
const BASE={width:{ideal:1920},height:{ideal:1080},frameRate:{ideal:30}};
async function openCam(){const md=navigator.mediaDevices,saved=ANDROID?LS('daCamId'):null;
 const get=v=>md.getUserMedia({audio:false,video:v});
 let s=null;
 if(saved){try{s=await get(Object.assign({deviceId:{exact:saved}},BASE))}catch(e){LS('daCamId',null)}}
 if(!s){try{s=await get(Object.assign({facingMode:{ideal:'environment'}},BASE))}catch(e){
  if(e&&(e.name==='NotAllowedError'||e.name==='SecurityError'))throw e;
  s=await get({facingMode:{ideal:'environment'},width:{ideal:1280},height:{ideal:720}}).catch(()=>get({facingMode:'environment'}))}}
 // Android phones with several back lenses: use the main one (sharp focus up close), and remember it.
 if(ANDROID&&!saved){try{const tr=s.getVideoTracks()[0],cur=(tr.getSettings()||{}).deviceId,list=(await md.enumerateDevices()).filter(d=>d.kind==='videoinput'),
   back=list.filter(d=>/back|rear|environment/i.test(d.label)),odd=/ultra|wide|tele|macro|depth|infrared/i,
   pick=back.find(d=>/camera2 0\b|camera 0\b|\b0, facing back/i.test(d.label))||back.find(d=>!odd.test(d.label))||null;
  if(pick&&pick.deviceId&&pick.deviceId!==cur&&odd.test((list.find(d=>d.deviceId===cur)||{}).label||'')){s.getTracks().forEach(t=>t.stop());s=await get(Object.assign({deviceId:{exact:pick.deviceId}},BASE));LS('daCamId',pick.deviceId)}
  else if(cur)LS('daCamId',cur)}catch(e){}}
 return s}
async function tune(track){const c=track.getCapabilities?track.getCapabilities():{},one=k=>c[k]&&c[k].includes&&c[k].includes('continuous')?track.applyConstraints({advanced:[{[k]:'continuous'}]}).catch(()=>{}):null;
 await Promise.all([one('focusMode'),one('exposureMode'),one('whiteBalanceMode')]);return c}

// ---------- viewfinder ----------
function build(el){el.classList.add('dsv');el.innerHTML='<video class="dsv-vid" playsinline muted autoplay disablepictureinpicture></video><div class="dsv-ov"><div class="dsv-line"></div><i class="dsv-c tl"></i><i class="dsv-c tr"></i><i class="dsv-c bl"></i><i class="dsv-c br"></i><span class="dsv-tip">The whole frame scans</span><div class="dsv-zoom" hidden></div></div><i class="dsv-probe" aria-hidden="true"></i>';
 const v=el.querySelector('video');v.muted=true;v.setAttribute('playsinline','');v.setAttribute('webkit-playsinline','');return v}
// Size the frame: as tall as fits without cropping the camera to a sliver. The cap is a CSS length (--dsv-cap, measured
// with a hidden probe) so each screen can say how much room the camera may use. In pop-up scanners (--dsv-fill:1) the
// host box is sized by the layout instead (it shrinks first when the screen is short) and the engine reads the size it got.
// Either way the decoder reads exactly the visible box (G), recomputed whenever the box or the screen changes size.
function fit(el,v,G){const W=el.clientWidth||320,vw=v.videoWidth||16,vh=v.videoHeight||9,cs=getComputedStyle(el),pr=el.querySelector('.dsv-probe');
 let cap=pr?pr.offsetHeight:0;if(!(cap>0)){let mx=parseFloat(cs.getPropertyValue('--dsv-max'));if(!(mx>0))mx=62;cap=Math.min(innerHeight*mx/100,560)}
 const ar=Math.min(1.5,Math.max(.75,vh/vw)),pref=Math.round(Math.max(Math.min(120,cap),Math.min(cap,W*ar))),host=el.parentElement;
 let H;
 if(cs.getPropertyValue('--dsv-fill').trim()==='1'&&host){
  if(Math.abs((G.P||0)-pref)>1){host.style.setProperty('--dsv-pref',pref+'px');G.P=pref}
  if(G.H){el.style.removeProperty('height');G.H=0}H=el.clientHeight||pref}
 else{H=pref;if(G.P){host&&host.style.removeProperty('--dsv-pref');G.P=0}if(Math.abs((G.H||0)-H)>1){el.style.setProperty('height',H+'px','important');G.H=H}}
 const sc=Math.max(W/vw,H/vh),sw=W/sc,sh=H/sc;G.W=W;G.Hv=H;G.sc=sc;G.sx=(vw-sw)/2;G.sy=(vh-sh)/2;G.sw=sw;G.sh=sh;G.vw=vw;G.vh=vh}

// Starts the camera in `el` (an element with an id). opts.onCode(trackingNumber,{fmt,raw}) and opts.onNoTrack(raw)
async function start(el,opts){const o=opts||{},state={stopped:false,last1D:0,pend:null,lastNT:0,seen:new Map()};
 const emit=(raw,fmt)=>{if(state.stopped)return false;const r=trackOf(raw,fmt);
  if(is1D(fmt)){if(r.t){state.last1D=Date.now();if(state.pend){clearTimeout(state.pend.tm);state.pend=null}o.onCode&&o.onCode(r.t,{fmt,raw})}return !!r.t}
  if(!r.t){if(Date.now()-state.lastNT>3000){state.lastNT=Date.now();o.onNoTrack&&o.onNoTrack(raw)}return false}
  if(Date.now()-state.last1D<1000)return true; // a barcode was just read: prefer it
  if(state.pend&&state.pend.t===r.t)return true;
  const tm=setTimeout(()=>{state.pend=null;if(Date.now()-state.last1D<1000)return;o.onCode&&o.onCode(r.t,{fmt,raw})},350);state.pend={t:r.t,tm};return true};
 const ctl={engine:'',hasTorch:false,torchOn:false,hasZoom:false,zoomLevel:1,emit,
  async torch(on){try{const v=on==null?!ctl.torchOn:!!on;await ctl._apply({advanced:[{torch:v}]});ctl.torchOn=v;return v}catch(e){return ctl.torchOn}},
  async zoom(z){return ctl.zoomLevel},
  async stop(){state.stopped=true;if(state.pend)clearTimeout(state.pend.tm);try{await ctl._stop()}catch(e){}}};
 if(!navigator.mediaDevices||!navigator.mediaDevices.getUserMedia)throw new Error('nocam');
 // Camera and reader start together.
 const [found,stream]=await Promise.all([detector(),openCam()]);
 if(found){ctl.engine=found.engine;const det=found.det,G={};
  const v=build(el);v.srcObject=stream;await v.play().catch(()=>{});
  const track=stream.getVideoTracks()[0];
  ctl._apply=c=>track.applyConstraints(c);
  const caps=await tune(track);ctl.hasTorch=caps.torch===true;
  const ov=el.querySelector('.dsv-ov'),tip=el.querySelector('.dsv-tip'),zb=el.querySelector('.dsv-zoom');
  setTimeout(()=>tip&&tip.classList.add('gone'),3500);
  const refit=()=>fit(el,v,G);refit();v.addEventListener('loadedmetadata',refit);v.addEventListener('resize',refit);
  const ro=window.ResizeObserver?new ResizeObserver(refit):null;ro&&ro.observe(el);const onR=()=>refit(),vv=window.visualViewport;addEventListener('orientationchange',onR);addEventListener('resize',onR);vv&&vv.addEventListener('resize',onR);
  // Zoom: helps small labels from a little farther away (sharper focus). Only on cameras that support it.
  if(caps.zoom&&caps.zoom.max>=1.4){ctl.hasZoom=true;const mn=caps.zoom.min||1,mx=caps.zoom.max,steps=[1,1.5,2].filter(z=>z>=mn&&z<=mx);
   const setZ=async z=>{z=Math.max(mn,Math.min(mx,z));try{await track.applyConstraints({advanced:[{zoom:z}]});ctl.zoomLevel=z;LS('daZoom',String(z))}catch(e){}
    zb.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(+b.dataset.z===ctl.zoomLevel)));return ctl.zoomLevel};
   ctl.zoom=setZ;zb.innerHTML=steps.map(z=>`<button type="button" data-z="${z}" aria-pressed="false" aria-label="Zoom ${z}x">${z}\u00d7</button>`).join('');zb.hidden=steps.length<2;
   zb.addEventListener('click',e=>{const b=e.target.closest('button');if(b){e.stopPropagation();setZ(+b.dataset.z)}});
   setZ(+(LS('daZoom')||(steps.includes(1.5)?1.5:1)))}
  // Tap to focus where you point (phones that support it); otherwise the tap just re-triggers autofocus.
  ov.addEventListener('click',async e=>{if(e.target.closest('button'))return;const r=el.getBoundingClientRect(),px=e.clientX-r.left,py=e.clientY-r.top;
   const ring=document.createElement('div');ring.className='dsv-focus';ring.style.left=px+'px';ring.style.top=py+'px';ov.appendChild(ring);setTimeout(()=>ring.remove(),950);
   const x=Math.max(0,Math.min(1,(G.sx+px/G.sc)/G.vw)),y=Math.max(0,Math.min(1,(G.sy+py/G.sc)/G.vh)),fm=caps.focusMode||[];
   try{if(fm.includes('single-shot'))await track.applyConstraints({advanced:[{pointsOfInterest:[{x,y}],focusMode:'single-shot'}]});else await track.applyConstraints({advanced:[{pointsOfInterest:[{x,y}]}]})}catch(x){}
   if(fm.includes('continuous'))setTimeout(()=>track.applyConstraints({advanced:[{focusMode:'continuous'}]}).catch(()=>{}),2200)});
  // Green box on each code found, drawn where it is on screen.
  // One box per code: it follows the code while it's in view and fades out after.
  const boxes=new Map(),hit=(b,ok,k)=>{let e=boxes.get(k);if(!e){e={d:document.createElement('div')};ov.appendChild(e.d);boxes.set(k,e)}const f=G.W/G.dw;
   e.d.className='dsv-hit'+(ok?'':' nt');e.d.style.cssText=`left:${b.x*f-4}px;top:${b.y*f-4}px;width:${b.width*f+8}px;height:${b.height*f+8}px`;
   clearTimeout(e.t1);clearTimeout(e.t2);e.t1=setTimeout(()=>e.d.classList.add('gone'),420);e.t2=setTimeout(()=>{e.d.remove();boxes.delete(k)},900)};
  // Read exactly the visible crop of each frame (downscaled a little on big frames).
  const cv=document.createElement('canvas'),g=cv.getContext('2d',ctl.engine==='zxing'?{willReadFrequently:true,alpha:false}:{alpha:false}),LONG=ctl.engine==='native'?1600:1280;
  let busy=false,frames=0;
  const loop=async()=>{if(state.stopped)return;
   if(!busy&&v.readyState>=2&&v.videoWidth&&!document.hidden){busy=true;try{
    if(G.vw!==v.videoWidth||G.vh!==v.videoHeight||G.W!==el.clientWidth||G.Hv!==el.clientHeight)refit();
    const k=Math.min(1,LONG/Math.max(G.sw,G.sh)),dw=Math.max(1,Math.round(G.sw*k)),dh=Math.max(1,Math.round(G.sh*k));
    if(cv.width!==dw||cv.height!==dh){cv.width=dw;cv.height=dh}G.dw=dw;
    g.drawImage(v,G.sx,G.sy,G.sw,G.sh,0,0,dw,dh);
    const rs=await det.detect(cv);frames++;ctl.frames=frames;
    const now=Date.now();rs.sort((a,b)=>is1D(b.format)-is1D(a.format)).forEach(r=>{const key=r.format+'|'+r.rawValue,ls=state.seen.get(key)||0;state.seen.set(key,now);
     // Same code still in view: don't re-send it for 1.2s (it would beep again), but keep its box on screen.
     const ok=now-ls<1200?!!trackOf(r.rawValue,r.format).t:emit(r.rawValue,r.format);try{r.boundingBox&&hit(r.boundingBox,ok,r.rawValue)}catch(x){}});if(state.seen.size>300)state.seen.clear()}catch(e){}busy=false}
   if(!state.stopped){if(v.requestVideoFrameCallback)v.requestVideoFrameCallback(loop);else requestAnimationFrame(loop)}};
  loop();
  ctl._stop=async()=>{ro&&ro.disconnect();removeEventListener('orientationchange',onR);removeEventListener('resize',onR);vv&&vv.removeEventListener('resize',onR);try{el.parentElement&&el.parentElement.style.removeProperty('--dsv-pref')}catch(e){}stream.getTracks().forEach(t=>t.stop());v.srcObject=null;el.classList.remove('dsv');el.style.removeProperty('height');el.innerHTML=''};
  return ctl}
 // Last resort: html5-qrcode reading the whole visible frame.
 stream.getTracks().forEach(t=>t.stop());
 ctl.engine='zxing';await loadLib();const F=window.Html5QrcodeSupportedFormats;
 const sc=new window.Html5Qrcode(el.id,{formatsToSupport:[F.CODE_128,F.CODE_39,F.CODE_93,F.ITF,F.EAN_13,F.UPC_A,F.CODABAR,F.QR_CODE,F.DATA_MATRIX],useBarCodeDetectorIfSupported:true,verbose:false});
 await sc.start({facingMode:'environment'},{fps:25,qrbox:(w,h)=>({width:Math.max(150,Math.floor(w*.96)),height:Math.max(120,Math.floor(h*.96))}),disableFlip:true},
  (txt,res)=>{let f='CODE_128';try{f=res.result.format.formatName}catch(e){}emit(txt,f)},()=>{});
 try{const caps=sc.getRunningTrackCapabilities();ctl.hasTorch=caps.torch===true;if(caps.focusMode&&caps.focusMode.includes('continuous'))sc.applyVideoConstraints({focusMode:'continuous'}).catch(()=>{})}catch(e){}
 ctl._apply=c=>sc.applyVideoConstraints(c);ctl._stop=async()=>{try{await sc.stop()}catch(e){}try{sc.clear()}catch(e){}};return ctl}

// Finds every code in a photo (group scan). Returns [{t, box:{x,y,w,h} (0..1 of the photo), fmt}]
const cols0=(W,H)=>W>H?4:3,rows0=(W,H)=>W>H?3:4;
async function detectImage(file,onProgress){const bmp=await createImageBitmap(file),W=bmp.width,H=bmp.height,out=new Map(),add=(raw,fmt,box)=>{const r=trackOf(raw,fmt);if(!r.t)return;const ex=out.get(r.t);if(!ex||is1D(fmt)&&!is1D(ex.fmt))out.set(r.t,{t:r.t,fmt,box})};
 // Built-in reader, then ZXing WebAssembly (reads many codes in one go, with exact boxes).
 const dets=[];const n=await nativeDetector();if(n)dets.push(n);const w=await wasmDetector();if(w)dets.push(w);
 for(const det of dets){try{const rs=await det.detect(bmp);rs.forEach(r=>{const b=r.boundingBox;add(r.rawValue,r.format,{x:b.x/W,y:b.y/H,w:b.width/W,h:b.height/H})})}catch(e){}if(out.size)break}
 if(!out.size){await loadLib();let host=document.getElementById('dascanTmp');if(!host){host=document.createElement('div');host.id='dascanTmp';host.style.cssText='position:fixed;left:-99999px;top:0;width:10px;height:10px;overflow:hidden;visibility:hidden;pointer-events:none';document.body.appendChild(host)}
  const sc=new window.Html5Qrcode('dascanTmp',{formatsToSupport:Object.values(window.Html5QrcodeSupportedFormats).filter(v=>typeof v==='number'),verbose:false});
  const k=Math.min(1,4096/Math.max(W,H)),cw=Math.round(W*k),ch=Math.round(H*k),ov=.2,grid=(cols,rows)=>{const tw=cw/cols,th=ch/rows,L=[];for(let r=0;r<rows;r++)for(let c=0;c<cols;c++){const x=Math.max(0,c*tw-tw*ov),y=Math.max(0,r*th-th*ov);L.push({x,y,w:Math.min(cw-x,tw*(1+2*ov)),h:Math.min(ch-y,th*(1+2*ov)),core:{x:(c*tw+tw*.05)/cw,y:(r*th+th*.05)/ch,w:tw*.9/cw,h:th*.9/ch}})}return L};
  // Each tile gives one code, so 3×4 tiles (plus the whole photo) read up to ~12 labels. A busy photo gets a second, finer 5×6 pass.
  let tiles=[...grid(cols0(W,H),rows0(W,H)),{x:0,y:0,w:cw,h:ch}],n=0,fine=false;
  for(let ti=0;ti<tiles.length;ti++){const T=tiles[ti];const cv=document.createElement('canvas');cv.width=Math.round(T.w);cv.height=Math.round(T.h);cv.getContext('2d',{willReadFrequently:true}).drawImage(bmp,T.x/k,T.y/k,T.w/k,T.h/k,0,0,cv.width,cv.height);
   host.style.width=cv.width+'px';host.style.height=cv.height+'px';
   for(const lv of (fine?[0]:[0,.45,.3])){if(lv){const g=cv.getContext('2d'),id=g.getImageData(0,0,cv.width,cv.height),D=id.data;let mx=0;for(let i=0;i<D.length;i+=16){const y=D[i]*.3+D[i+1]*.59+D[i+2]*.11;if(y>mx)mx=y}const th=mx*lv;for(let i=0;i<D.length;i+=4){const y=D[i]*.3+D[i+1]*.59+D[i+2]*.11,v=y>th?255:0;D[i]=D[i+1]=D[i+2]=v}g.putImageData(id,0,0)}
    const blob=await new Promise(r=>cv.toBlob(r,'image/png'));try{const res=await sc.scanFileV2(new File([blob],'t.png',{type:'image/png'}),false);let f='CODE_128';try{f=res.result.format.formatName}catch(e){}add(res.decodedText,f,T.core||null);break}catch(e){}}
   n++;onProgress&&onProgress(n/tiles.length);
   if(ti===tiles.length-1&&!fine&&out.size>=8){fine=true;tiles=tiles.concat(grid(cols0(W,H)+2,rows0(W,H)+2))}}
  try{sc.clear()}catch(e){}}
 onProgress&&onProgress(1);
 return [...out.values()]}
window.DAScan={start,trackOf,detectImage,is1D,prewarm,version:'2'};
// Phones without a built-in reader (iPhone): load the WebAssembly one in the background when idle, so the first scan is instant.
try{(window.requestIdleCallback||(f=>setTimeout(f,1500)))(()=>prewarm(),{timeout:4000})}catch(e){}
})();

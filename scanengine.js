// Shared fast package scanner for the driver page and the warehouse scanner.
// - Uses the phone's built-in barcode reader (BarcodeDetector) when it exists (most Android phones): very fast.
// - Otherwise falls back to the bundled html5-qrcode / ZXing reader at ~25 checks a second.
// - Reads striped barcodes and QR / Data Matrix codes; from 2D codes it keeps only the tracking number.
// - If a barcode and a QR code are both seen, the barcode wins (no doubles).
// - Flashlight: ctl.hasTorch is true only when the camera says it can control the light.
(function(){
'use strict';
const ONE_D=['code_128','code_39','code_93','itf','ean_13','upc_a','codabar','CODE_128','CODE_39','CODE_93','ITF','EAN_13','UPC_A','CODABAR'];
const is1D=f=>ONE_D.includes(String(f||'code_128'));
const clean=v=>String(v||'').toUpperCase().replace(/[^A-Z0-9-]/g,'');
// Tracking number from a scanned value. 1D: the value itself. 2D: look for a known tracking pattern.
function trackOf(raw,fmt){const s=String(raw||'');
 if(is1D(fmt)){const t=clean(s);return t.length>=6&&t.length<=40?{t}:{err:'bad'}}
 const U=s.toUpperCase(),pats=[/TBA\d{12}/,/1Z[0-9A-Z]{16}/,/(?<!\d)9\d{19,21}(?!\d)/,/(?<!\d)\d{12,15}(?!\d)/];
 for(const p of pats){const m=U.match(p);if(m)return{t:m[0]}}
 const t=s.trim().toUpperCase();if(/^[A-Z0-9-]{8,40}$/.test(t))return{t};
 return{err:'notrack'}}
let lib=null;function loadLib(){return lib||(lib=window.Html5Qrcode?Promise.resolve():new Promise((ok,no)=>{const s=document.createElement('script');s.src='vendor/html5-qrcode.min.js?v=1';s.onload=ok;s.onerror=()=>{lib=null;no(new Error('lib'))};document.head.appendChild(s)}))}
async function nativeDetector(){try{if(!('BarcodeDetector' in window))return null;const sup=await window.BarcodeDetector.getSupportedFormats();if(!sup.includes('code_128'))return null;
 const want=['code_128','code_39','code_93','itf','ean_13','upc_a','codabar','qr_code','data_matrix'].filter(f=>sup.includes(f));return new window.BarcodeDetector({formats:want})}catch(e){return null}}
// Starts the camera in `el` (an element with an id). opts.onCode(trackingNumber,{fmt,raw}) and opts.onNoTrack(raw)
async function start(el,opts){const o=opts||{},state={stopped:false,last1D:0,pend:null,lastNT:0};
 const emit=(raw,fmt)=>{if(state.stopped)return;const r=trackOf(raw,fmt);
  if(is1D(fmt)){if(r.t){state.last1D=Date.now();if(state.pend){clearTimeout(state.pend.tm);state.pend=null}o.onCode&&o.onCode(r.t,{fmt,raw})}return}
  if(!r.t){if(Date.now()-state.lastNT>3000){state.lastNT=Date.now();o.onNoTrack&&o.onNoTrack(raw)}return}
  if(Date.now()-state.last1D<1000)return; // a barcode was just read: prefer it
  if(state.pend&&state.pend.t===r.t)return;
  const tm=setTimeout(()=>{state.pend=null;if(Date.now()-state.last1D<1000)return;o.onCode&&o.onCode(r.t,{fmt,raw})},350);state.pend={t:r.t,tm}};
 const ctl={engine:'',hasTorch:false,torchOn:false,emit,
  async torch(on){try{const v=on==null?!ctl.torchOn:!!on;await ctl._apply({advanced:[{torch:v}]});ctl.torchOn=v;return v}catch(e){return ctl.torchOn}},
  async stop(){state.stopped=true;if(state.pend)clearTimeout(state.pend.tm);try{await ctl._stop()}catch(e){}}};
 const det=await nativeDetector();
 if(det){ctl.engine='native';
  const stream=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:'environment'},width:{ideal:1920},height:{ideal:1080}}});
  const v=document.createElement('video');v.setAttribute('playsinline','');v.muted=true;v.autoplay=true;v.srcObject=stream;el.innerHTML='';el.appendChild(v);await v.play().catch(()=>{});
  const track=stream.getVideoTracks()[0],caps=track.getCapabilities?track.getCapabilities():{};
  if(caps.focusMode&&caps.focusMode.includes('continuous'))track.applyConstraints({advanced:[{focusMode:'continuous'}]}).catch(()=>{});
  ctl.hasTorch=caps.torch===true;ctl._apply=c=>track.applyConstraints(c);
  ctl._stop=async()=>{stream.getTracks().forEach(t=>t.stop());v.srcObject=null;v.remove()};
  let busy=false;const loop=async()=>{if(state.stopped)return;if(!busy&&v.readyState>=2){busy=true;try{const rs=await det.detect(v);rs.sort((a,b)=>is1D(b.format)-is1D(a.format)).forEach(r=>emit(r.rawValue,r.format))}catch(e){}busy=false}
   if(v.requestVideoFrameCallback)v.requestVideoFrameCallback(loop);else requestAnimationFrame(loop)};loop();return ctl}
 ctl.engine='zxing';await loadLib();const F=window.Html5QrcodeSupportedFormats;
 const sc=new window.Html5Qrcode(el.id,{formatsToSupport:[F.CODE_128,F.CODE_39,F.CODE_93,F.ITF,F.EAN_13,F.UPC_A,F.CODABAR,F.QR_CODE,F.DATA_MATRIX],useBarCodeDetectorIfSupported:true,verbose:false});
 await sc.start({facingMode:'environment'},{fps:25,qrbox:(w,h)=>({width:Math.max(150,Math.min(w-20,360)),height:Math.max(120,Math.min(220,h-20))}),aspectRatio:1.333,disableFlip:true},
  (txt,res)=>{let f='CODE_128';try{f=res.result.format.formatName}catch(e){}emit(txt,f)},()=>{});
 try{const caps=sc.getRunningTrackCapabilities();ctl.hasTorch=caps.torch===true;if(caps.focusMode&&caps.focusMode.includes('continuous'))sc.applyVideoConstraints({focusMode:'continuous'}).catch(()=>{})}catch(e){}
 ctl._apply=c=>sc.applyVideoConstraints(c);ctl._stop=async()=>{try{await sc.stop()}catch(e){}try{sc.clear()}catch(e){}};return ctl}
// Finds every code in a photo (group scan). Returns [{t, box:{x,y,w,h} (0..1 of the photo), fmt}]
const cols0=(W,H)=>W>H?4:3,rows0=(W,H)=>W>H?3:4;
async function detectImage(file,onProgress){const bmp=await createImageBitmap(file),W=bmp.width,H=bmp.height,out=new Map(),add=(raw,fmt,box)=>{const r=trackOf(raw,fmt);if(!r.t)return;const ex=out.get(r.t);if(!ex||is1D(fmt)&&!is1D(ex.fmt))out.set(r.t,{t:r.t,fmt,box})};
 const det=await nativeDetector();
 if(det){try{const rs=await det.detect(bmp);rs.forEach(r=>{const b=r.boundingBox;add(r.rawValue,r.format,{x:b.x/W,y:b.y/H,w:b.width/W,h:b.height/H})})}catch(e){}}
 if(!out.size){await loadLib();let host=document.getElementById('dascanTmp');if(!host){host=document.createElement('div');host.id='dascanTmp';host.style.cssText='position:fixed;left:-99999px;top:0;width:10px;height:10px;overflow:hidden;visibility:hidden;pointer-events:none';document.body.appendChild(host)}
  const sc=new window.Html5Qrcode('dascanTmp',{formatsToSupport:Object.values(window.Html5QrcodeSupportedFormats).filter(v=>typeof v==='number'),verbose:false});
  const k=Math.min(1,4096/Math.max(W,H)),cw=Math.round(W*k),ch=Math.round(H*k),ov=.2,grid=(cols,rows)=>{const tw=cw/cols,th=ch/rows,L=[];for(let r=0;r<rows;r++)for(let c=0;c<cols;c++){const x=Math.max(0,c*tw-tw*ov),y=Math.max(0,r*th-th*ov);L.push({x,y,w:Math.min(cw-x,tw*(1+2*ov)),h:Math.min(ch-y,th*(1+2*ov)),core:{x:(c*tw+tw*.05)/cw,y:(r*th+th*.05)/ch,w:tw*.9/cw,h:th*.9/ch}})}return L};
  // Each tile gives one code, so 3×4 tiles (plus the whole photo) read up to ~12 labels. A busy photo gets a second, finer 5×6 pass.
  let tiles=[...grid(cols0(W,H),rows0(W,H)),{x:0,y:0,w:cw,h:ch}],n=0,fine=false;
  for(let ti=0;ti<tiles.length;ti++){const T=tiles[ti];const cv=document.createElement('canvas');cv.width=Math.round(T.w);cv.height=Math.round(T.h);cv.getContext('2d',{willReadFrequently:true}).drawImage(bmp,T.x/k,T.y/k,T.w/k,T.h/k,0,0,cv.width,cv.height);
   host.style.width=cv.width+'px';host.style.height=cv.height+'px';
   // Pass 1 as photographed. If nothing reads, retry with the paper whitened at two levels: cardboard or a floor around a label can throw off the reader's black/white split.
   for(const lv of (fine?[0]:[0,.45,.3])){if(lv){const g=cv.getContext('2d'),id=g.getImageData(0,0,cv.width,cv.height),D=id.data;let mx=0;for(let i=0;i<D.length;i+=16){const y=D[i]*.3+D[i+1]*.59+D[i+2]*.11;if(y>mx)mx=y}const th=mx*lv;for(let i=0;i<D.length;i+=4){const y=D[i]*.3+D[i+1]*.59+D[i+2]*.11,v=y>th?255:0;D[i]=D[i+1]=D[i+2]=v}g.putImageData(id,0,0)}
    const blob=await new Promise(r=>cv.toBlob(r,'image/png'));try{const res=await sc.scanFileV2(new File([blob],'t.png',{type:'image/png'}),false);let f='CODE_128';try{f=res.result.format.formatName}catch(e){}add(res.decodedText,f,T.core||null);break}catch(e){}}
   n++;onProgress&&onProgress(n/tiles.length);
   if(ti===tiles.length-1&&!fine&&out.size>=8){fine=true;tiles=tiles.concat(grid(cols0(W,H)+2,rows0(W,H)+2))}}
  try{sc.clear()}catch(e){}}
 return [...out.values()]}
window.DAScan={start,trackOf,detectImage,is1D};
})();

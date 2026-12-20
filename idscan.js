// Reads the barcode on the back of a US driver's license (PDF417, AAMVA format) from a photo.
// Keeps only name, address and expiration. Never returns the license number or birth date.
(function(){
const ZX='https://cdn.jsdelivr.net/npm/@zxing/library@0.21.3/umd/index.min.js';
let zxP=null;const loadZX=()=>zxP||(zxP=new Promise((ok,no)=>{if(window.ZXing)return ok(window.ZXing);const s=document.createElement('script');s.src=ZX;s.onload=()=>ok(window.ZXing);s.onerror=()=>{zxP=null;no(new Error('load'))};document.head.append(s)}));
const loadImg=file=>new Promise((ok,no)=>{const u=URL.createObjectURL(file),i=new Image();i.onload=()=>ok(i);i.onerror=no;i.src=u});
function canvasOf(img,maxW,rot){const k=Math.min(1,maxW/Math.max(img.naturalWidth,img.naturalHeight)),w=Math.round(img.naturalWidth*k),h=Math.round(img.naturalHeight*k),c=document.createElement('canvas');
 const sp=Math.abs(Math.round(rot/90))%2===1,sw=sp?h:w,sh=sp?w:h;c.width=sw;c.height=sh;const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,sw,sh);x.translate(sw/2,sh/2);x.rotate(rot*Math.PI/180);x.drawImage(img,-w/2,-h/2,w,h);return c}
async function decode(file){const img=await loadImg(file);
 if('BarcodeDetector' in window){try{const f=await BarcodeDetector.getSupportedFormats();if(f.includes('pdf417')){const r=await new BarcodeDetector({formats:['pdf417']}).detect(img);if(r&&r[0]&&r[0].rawValue)return r[0].rawValue}}catch(e){}}
 const Z=await loadZX(),hints=new Map();hints.set(Z.DecodeHintType.POSSIBLE_FORMATS,[Z.BarcodeFormat.PDF_417]);hints.set(Z.DecodeHintType.TRY_HARDER,true);
 const rd=new Z.MultiFormatReader();rd.setHints(hints);
 for(const rot of [0,90,270,180,-4,4,86,94,-8,8])for(const mw of [1600,2200,1100]){const c=canvasOf(img,mw,rot);
  for(const B of [Z.HybridBinarizer,Z.GlobalHistogramBinarizer]){try{const r=rd.decode(new Z.BinaryBitmap(new B(new Z.HTMLCanvasElementLuminanceSource(c))));if(r&&r.getText())return r.getText()}catch(e){}}}
 throw new Error('nocode')}
const tc=s=>String(s||'').toLowerCase().replace(/\b([a-z])/g,m=>m.toUpperCase()).replace(/\bMc([a-z])/g,(m,a)=>'Mc'+a.toUpperCase()).trim();
function parse(raw){const t=String(raw||'').replace(/\r/g,'\n'),f={};
 t.split('\n').forEach(l=>{l=l.trim();const m=l.match(/(?:^|DL|ID)(D[A-Z]{2})(.*)$/);if(m&&!(m[1] in f))f[m[1]]=m[2].trim()});
 if(!/ANSI|AAMVA/.test(t)&&!f.DCS&&!f.DAA)throw new Error('notid');
 let first=f.DAC||f.DCT||'',mid=f.DAD||'',last=f.DCS||'';
 if(!last&&f.DAA){const p=f.DAA.split(/[,$]/);last=p[0]||'';first=p[1]||'';mid=p[2]||''}
 if(f.DCT&&!f.DAC){const p=f.DCT.split(/[ ,$]+/);first=p[0]||'';mid=p.slice(1).join(' ')}
 mid=/^(NONE|UNAVL|N\/?A)$/i.test(mid)?'':mid;
 const name=[first,mid,last].map(tc).filter(Boolean).join(' ');
 const zip=(f.DAK||'').replace(/[^0-9]/g,'').slice(0,5);
 const street=[f.DAG,f.DAH].filter(Boolean).map(tc).join(' ');
 const address=[street,tc(f.DAI),[(f.DAJ||'').toUpperCase(),zip].filter(Boolean).join(' ')].filter(Boolean).join(', ');
 let exp='';const e=(f.DBA||'').replace(/[^0-9]/g,'');if(e.length===8){exp=/^(19|20)/.test(e)?`${e.slice(0,4)}-${e.slice(4,6)}-${e.slice(6,8)}`:`${e.slice(4,8)}-${e.slice(0,2)}-${e.slice(2,4)}`}
 if(name.length<3)throw new Error('notid');return{name,address,exp}}
window.IDScan={read:async file=>parse(await decode(file)),parse};
})();

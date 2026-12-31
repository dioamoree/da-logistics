// Driver pickup code (driver.html shows it, Konnor scans it on Assign or in the Scan window).
// QR text: DADR-<12 letters> worked out from the driver's record id. It only says who the driver is: it isn't the private page link,
// opens nothing, and does nothing unless someone signed in to the team app scans it. Letters only, so it can't look like a tracking number.
(function(){'use strict';
function of(id){let a=0xdeadbeef,b=0x41c6ce57;const s='dadr|'+String(id||'');for(let i=0;i<s.length;i++){const c=s.charCodeAt(i);a=Math.imul(a^c,2654435761);b=Math.imul(b^c,1597334677)}
 a=Math.imul(a^(a>>>16),2246822507)^Math.imul(b^(b>>>13),3266489909);b=Math.imul(b^(b>>>16),2246822507)^Math.imul(a^(a>>>13),3266489909);a>>>=0;b>>>=0;
 let o='';for(const v of [a,b]){let x=v;for(let i=0;i<6;i++){o+=String.fromCharCode(65+x%26);x=Math.floor(x/26)}}return'DADR-'+o}
const is=t=>/^DADR-[A-Z]{12}$/.test(String(t||'').trim().toUpperCase());
const find=(t,L)=>{const c=String(t||'').trim().toUpperCase();return(L||[]).find(d=>d&&d.id&&of(d.id)===c)||null};
let p=null;const load=()=>window.qrcode?Promise.resolve():p||(p=new Promise((ok,no)=>{const s=document.createElement('script');s.src='vendor/qrcode.js?v=1';s.onload=()=>window.qrcode?ok():no(new Error('qr'));s.onerror=()=>{p=null;s.remove();no(new Error('qr'))};document.head.appendChild(s)}));
function svg(t){const q=window.qrcode(0,'M');q.addData(t);q.make();const n=q.getModuleCount(),Q=4,N=n+Q*2;let d='';for(let y=0;y<n;y++)for(let x=0;x<n;x++)if(q.isDark(y,x))d+=`M${x+Q} ${y+Q}h1v1h-1z`;
 return`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${N} ${N}" shape-rendering="crispEdges" role="img" aria-label="Your pickup code"><rect width="${N}" height="${N}" fill="#fff"/><path d="${d}" fill="#000"/></svg>`}
window.DA_DRVCODE={of,is,find,load,svg};
})();

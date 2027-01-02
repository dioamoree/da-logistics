// D.A. Logistics offline support.
// HTML: network first, skipping the browser's 10-minute HTTP cache (new deploys show up right away), cached copy when offline.
// Bump VERSION on a deploy that changes this file's caching so old caches are cleared.
// Scripts, styles, images, Firebase SDK, fonts: stale-while-revalidate (instant from cache, refreshed in the background).
// Firestore / sign-in traffic is never cached (Firestore has its own offline storage).
const VERSION='da-v46';
const SHELL=['./','index.html','driver.html','recruiter.html','apply.html','leaderboard.html','stats.html','mentor.html','client.html','preview.html','partners.html','sign.html',
 'onboarding.js','contract.js','idscan.js','back.js','offline.js','insights.js','planner.js','eod.js','clients.js','apps.js','recboard.js',
 'crew.js','closeday.js','approve.js','photos.js','partnerlink.js','partner.html','trials.js','gradfx.js','hrapps.js','drvcode.js','hrdash.html','manager.html','hrstats.js','pubstats.js','mentor.js','mentorpub.js','pulsedrv.js','flow.js','voice.js','syncbadge.js','homecfg.js','cmdk.js','assistant.js','hrlink.js','manager.js','mgrlink.js','clientpay.js','hirex.js','book.js','onbx.js','onbdrv.js','onbhr.js','offlineq.js','autoassign.js','spots.js','markall.js','pkgbulk.js','paystmt.js','secwatch.js','secrec.js','taps.js','weekly.js','payroll.js','streaks.js','drvstreak.js','disputes.js','challenge.js','drvchallenge.js','whatif.js','handoff.js','drvhandoff.js','pickslot.js','drvslot.js','snapbox.js','drvvoice.js','dlvceo.js','carsize.js','baton.js','drvbaton.js','replay.js','refchain.js','gasdrv.js','dailyq.js','health.js','da-theme.css','da-motion.js','ceo.js','ops.js','pkgs.js','pulse.js','ux.js','hr.js','hiring.js','w9.js','w9form.js','scanengine.js','assign.js','picklist.js','trackedit.js','scan.css','vendor/bd/ponyfill.js','vendor/bd/zxing_reader.wasm','b4.js','b4drv.js','b4rec.js','drvx.js','drvops.js','drvx-admin.js','applicant.js','vendor/qrcode.js',
 'vendor/html5-qrcode.min.js','manifest.json','icon-192.png','icon-512.png','icon-maskable-512.png','favicon.png'];
const BYPASS=/(firestore\.googleapis\.com|identitytoolkit\.googleapis\.com|securetoken\.googleapis\.com|firebaseinstallations\.googleapis\.com|googleapis\.com\/(?!css))/;
const SWR=/(gstatic\.com\/firebasejs|fonts\.googleapis\.com\/css|fonts\.gstatic\.com|cdn\.jsdelivr\.net\/npm\/(tesseract\.js@|tesseract\.js-core@|@tesseract\.js-data\/))/;
function route(req){
 const u=new URL(req.url);
 if(req.method!=='GET')return 'bypass';
 if(BYPASS.test(u.href))return 'bypass';
 if(u.protocol!=='https:'&&u.protocol!=='http:')return 'bypass';
 if(req.mode==='navigate'||(req.headers&&String(req.headers.get&&req.headers.get('accept')||'').includes('text/html'))||/\.html$|\/$/.test(u.pathname))return u.origin===self.location.origin?'network':'bypass';
 if(SWR.test(u.href))return 'swr';
 if(u.origin===self.location.origin)return 'swr';
 return 'bypass'}
self.addEventListener('install',e=>{e.waitUntil(caches.open(VERSION).then(c=>Promise.all(SHELL.map(p=>c.add(new Request(p,{cache:'reload'})).catch(()=>{})))))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==VERSION).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
self.addEventListener('message',e=>{if(e.data==='skipWaiting')self.skipWaiting()});
async function networkFirst(req){const c=await caches.open(VERSION);
 try{let q=req;try{q=new Request(req,{cache:'no-cache'})}catch(e){}const r=await fetch(q);if(r&&r.ok)c.put(stripKey(req),r.clone());return r}
 catch(x){const hit=await c.match(stripKey(req),{ignoreSearch:true})||await c.match('index.html');if(hit)return hit;throw x}}
async function swr(req){const c=await caches.open(VERSION),hit=await c.match(req);
 const net=fetch(req).then(r=>{if(r&&(r.ok||r.type==='opaque'))c.put(req,r.clone());return r}).catch(()=>null);
 if(hit){net;return hit}const r=await net;if(r)return r;const alt=await c.match(req,{ignoreSearch:true});if(alt)return alt;return new Response('',{status:504})}
// Pages are cached without their query string so driver.html?k=… works offline too.
function stripKey(req){const u=new URL(req.url);return u.origin+u.pathname}
self.addEventListener('fetch',e=>{const r=route(e.request);if(r==='bypass')return;e.respondWith(r==='network'?networkFirst(e.request):swr(e.request))});
if(typeof module!=='undefined')module.exports={route,VERSION,SHELL};

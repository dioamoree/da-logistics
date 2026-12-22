// Offline banner + service worker registration. Safe on any D.A. Logistics page.
(function(){try{
 var st=document.createElement('style');st.textContent='.daoff{position:fixed;left:0;right:0;top:0;z-index:300;padding:calc(6px + env(safe-area-inset-top)) 12px 6px;background:#2a2210;color:#f3d77a;border-bottom:1px solid rgba(212,175,55,.5);font:600 13px/1.3 system-ui,sans-serif;text-align:center;transform:translateY(-100%);transition:transform .25s}.daoff.on{transform:none}body.daoffpad{padding-top:34px!important}.danew{position:fixed;left:50%;bottom:calc(96px + env(safe-area-inset-bottom));transform:translateX(-50%);z-index:300;padding:10px 16px;border-radius:99px;background:#d4af37;color:#0b0b0b;font:700 14px/1 system-ui,sans-serif;border:0;box-shadow:0 8px 24px rgba(0,0,0,.45);cursor:pointer}';
 document.head.appendChild(st);
 var b=document.createElement('div');b.className='daoff';b.setAttribute('role','status');b.textContent="You're offline — changes will sync when you're back online";
 function show(on){if(!document.body)return;if(!b.isConnected)document.body.appendChild(b);b.classList.toggle('on',on);document.body.classList.toggle('daoffpad',on)}
 addEventListener('offline',function(){show(true)});addEventListener('online',function(){show(false)});
 if(navigator.onLine===false)(document.readyState==='loading'?addEventListener('DOMContentLoaded',function(){show(true)}):show(true));
 window.DA_OFFLINE={show:show};
 var ok=('serviceWorker' in navigator)&&(location.protocol==='https:'||location.hostname==='localhost')&&!window.__FB;
 if(!ok)return;
 var had=!!navigator.serviceWorker.controller,reloading=false;navigator.serviceWorker.addEventListener('controllerchange',function(){if(!had){had=true;return}if(reloading)return;reloading=true;location.reload()});
 function offer(w){if(document.querySelector('.danew'))return;var t=document.createElement('button');t.type='button';t.className='danew';t.textContent='New version ready — tap to refresh';t.onclick=function(){t.disabled=true;w.postMessage('skipWaiting')};document.body.appendChild(t)}
 addEventListener('load',function(){navigator.serviceWorker.register('sw.js',{scope:'./'}).then(function(r){
  if(r.waiting&&navigator.serviceWorker.controller)offer(r.waiting);
  r.addEventListener('updatefound',function(){var w=r.installing;if(!w)return;w.addEventListener('statechange',function(){if(w.state==='installed'&&navigator.serviceWorker.controller)offer(w)})});
 }).catch(function(){})});
}catch(e){}})();

// A "Back" button for pages people reach from another D.A. Logistics page (driver page, app, apply page).
(function(){try{
 var ref=false;try{ref=!!document.referrer&&new URL(document.referrer).origin===location.origin&&document.referrer!==location.href}catch(e){}
 var k=new URLSearchParams(location.hash.slice(1)).get('k'),fb=k&&/^[A-Za-z0-9]{20,40}$/.test(k)?'driver.html?k='+k:'';
 if(!ref&&!fb)return;
 var a=document.createElement('a');a.href=fb||document.referrer;a.className='daback noprint';a.setAttribute('aria-label','Go back');
 a.innerHTML='<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg><span>Back</span>';
 a.addEventListener('click',function(e){if(ref&&history.length>1){e.preventDefault();history.back()}});
 var s=document.createElement('style');s.textContent='.daback{position:fixed;top:calc(10px + env(safe-area-inset-top));left:10px;z-index:60;display:inline-flex;align-items:center;gap:4px;padding:8px 13px 8px 9px;border-radius:99px;background:rgba(17,15,12,.88);color:#e3c25a;border:1px solid rgba(212,175,55,.5);font:600 14px/1 system-ui,sans-serif;text-decoration:none;box-shadow:0 6px 18px rgba(0,0,0,.4);-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px)}@media print{.daback{display:none}}';
 document.head.appendChild(s);document.body.appendChild(a);
}catch(e){}})();

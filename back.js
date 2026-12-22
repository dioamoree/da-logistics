// A "Back" bar for pages people reach from another D.A. Logistics page (driver page, app, apply page).
// It sits at the very top of the page in normal flow, so it never covers anything.
(function(){try{
 var ref=false;try{ref=!!document.referrer&&new URL(document.referrer).origin===location.origin&&document.referrer!==location.href}catch(e){}
 var k=new URLSearchParams(location.hash.slice(1)).get('k'),fb=k&&/^[A-Za-z0-9]{20,40}$/.test(k)?'driver.html?k='+k:'';
 if(!ref&&!fb)return;
 var bar=document.createElement('div');bar.className='dabackbar noprint';
 var a=document.createElement('a');a.href=fb||document.referrer;a.className='daback';a.setAttribute('aria-label','Go back');
 a.innerHTML='<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg><span>Back</span>';
 a.addEventListener('click',function(e){if(ref&&history.length>1){e.preventDefault();history.back()}});
 bar.appendChild(a);
 var s=document.createElement('style');s.textContent='.dabackbar{position:relative;z-index:2;display:flex;align-items:center;padding:calc(8px + env(safe-area-inset-top)) 12px 8px;background:#0b0b0b;border-bottom:1px solid rgba(212,175,55,.25)}.daback{display:inline-flex;align-items:center;gap:4px;padding:8px 13px 8px 9px;border-radius:99px;color:#e3c25a;border:1px solid rgba(212,175,55,.5);font:600 14px/1 system-ui,sans-serif;text-decoration:none;background:rgba(212,175,55,.06)}@media print{.dabackbar{display:none}}';
 document.head.appendChild(s);document.body.insertBefore(bar,document.body.firstChild);
}catch(e){}})();

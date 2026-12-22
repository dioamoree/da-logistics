// D.A. Logistics motion helpers (tiny, safe). All effects are skipped when the phone asks for reduced motion.
(function(){'use strict';
var RM=function(){try{return matchMedia('(prefers-reduced-motion: reduce)').matches}catch(e){return false}};
var raf=window.requestAnimationFrame||function(f){return setTimeout(f,16)};
function fmt(el,v){var f=el.getAttribute('data-fmt');if(f==='money')return (v<0?'−':'')+'$'+Math.abs(v).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});if(f==='pct')return v.toFixed(1)+'%';return Math.round(v).toLocaleString('en-US')}
// Count a number up from its last value. <b data-count="1234" data-fmt="money">
function countUp(el,to,ms){if(!el)return;to=to!=null?+to:+el.getAttribute('data-count')||0;var from=+el.getAttribute('data-v')||0;el.setAttribute('data-v',to);
 if(RM()||from===to){el.textContent=fmt(el,to);return}var t0=0,d=ms||800;raf(function step(t){if(!t0)t0=t;var k=Math.min(1,(t-t0)/d),v=from+(to-from)*(1-Math.pow(1-k,3));el.textContent=fmt(el,v);if(k<1)raf(step)})}
// Fade cards in as they scroll into view, once each.
var io=null,seen=typeof WeakSet!=='undefined'?new WeakSet():null;
function stagger(root,sel){root=root||document;var els=root.querySelectorAll(sel||'.dx-card,.dx-kpi,.dx-row');if(RM()||!('IntersectionObserver' in window))return;
 if(!io)io=new IntersectionObserver(function(es){es.forEach(function(e){if(e.isIntersecting){var el=e.target,i=+el.getAttribute('data-dxi')||0;setTimeout(function(){el.classList.add('in')},Math.min(i,8)*35);io.unobserve(el)}})},{rootMargin:'0px 0px -5% 0px'});
 var n=0;Array.prototype.forEach.call(els,function(el){if(seen&&seen.has(el))return;if(seen)seen.add(el);el.classList.add('dx-stagger');el.setAttribute('data-dxi',n++);io.observe(el)})}
// Page switch: animate the incoming view only (cheap: opacity + transform, one frame of setup).
var swT;function swap(viewEl){if(!viewEl||RM())return;viewEl.classList.remove('dx-enter');void viewEl.offsetWidth;viewEl.classList.add('dx-enter');clearTimeout(swT);swT=setTimeout(function(){viewEl.classList.remove('dx-enter')},240)}
// Press glow + optional haptic on .dx-btn / .btn / [data-dx-press]
var hapticOn=true;function haptic(ms){if(!hapticOn||RM())return;try{navigator.vibrate&&navigator.vibrate(ms||10)}catch(e){}}
document.addEventListener('pointerdown',function(e){var b=e.target.closest&&e.target.closest('.dx-btn,[data-dx-press]');if(!b||RM()||!document.body.classList.contains('dx'))return;
 var r=b.getBoundingClientRect(),s=Math.max(r.width,r.height),sp=document.createElement('span');sp.className='dx-ripple';sp.style.cssText='width:'+s+'px;height:'+s+'px;left:'+(e.clientX-r.left-s/2)+'px;top:'+(e.clientY-r.top-s/2)+'px';
 if(getComputedStyle(b).position==='static')b.style.position='relative';b.style.overflow='hidden';b.appendChild(sp);setTimeout(function(){sp.remove()},480)},{passive:true});
// Toast and sheet helpers for pages that use the dx styles.
var tT;function toast(msg){var t=document.querySelector('.dx-toast');if(!t){t=document.createElement('div');t.className='dx-toast';t.setAttribute('role','status');document.body.appendChild(t)}t.textContent=msg;t.classList.add('show');clearTimeout(tT);tT=setTimeout(function(){t.classList.remove('show')},2600)}
function sheet(el,open){if(!el)return;var s=document.querySelector('.dx-scrim');if(!s){s=document.createElement('div');s.className='dx-scrim';document.body.appendChild(s);s.addEventListener('click',function(){document.querySelectorAll('.dx-sheet.open').forEach(function(x){sheet(x,false)})})}
 el.classList.toggle('open',!!open);s.classList.toggle('open',!!open)}
window.DX={countUp:countUp,stagger:stagger,swap:swap,haptic:haptic,toast:toast,sheet:sheet,setHaptics:function(v){hapticOn=!!v},reduced:RM};
})();

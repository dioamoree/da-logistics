// "Your pickup: 7:30 AM" on the driver page (driver.html add-on). The office staggers pickup times (pickslot.js) so the warehouse
// isn't crowded; the chosen time comes in the portal JSON (P.sched[].slot, next to the time the driver asked for, P.sched[].pickup).
// mountSlot(ctx) with ctx = {P, today:()=>'YYYY-MM-DD', home (pane), office:'5203702162'}. No reads or writes of its own.
// Shows nothing for blacklisted drivers, people not on the crew, or days without a time set.
const css=`
.dsl{display:flex;gap:12px;align-items:center;margin:0 0 14px;padding:14px 16px;border-radius:20px;border:1px solid rgba(212,175,55,.6);background:linear-gradient(160deg,rgba(212,175,55,.18),rgba(20,18,14,.95) 62%);box-shadow:0 14px 34px rgba(0,0,0,.35)}
.dsl .ic{flex:0 0 auto;width:48px;height:48px;border-radius:14px;display:grid;place-items:center;color:#0b0b0b;background:linear-gradient(160deg,#f3d77a,#d4af37 55%,#b8901f)}
.dsl .tx{min-width:0;flex:1}
.dsl .k{display:block;font:700 11.5px/1.2 Inter,sans-serif;letter-spacing:.14em;color:#d4af37}
.dsl b{display:block;font:700 24px/1.15 'Space Grotesk',Inter,sans-serif;color:#f5f1e6;overflow-wrap:anywhere}.dsl b span{color:#f3d77a}
.dsl small{display:block;color:#cfc8bb;font-size:13.5px;margin-top:3px}
.dsl small a{color:#f3d77a}
.dsl+.dsl{margin-top:-6px}
`;
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const nice=v=>{const m=String(v||'').match(/^(\d{1,2}):(\d{2})$/);if(!m)return'';const h=+m[1];return (h%12||12)+':'+m[2]+(h<12?' AM':' PM')};
const add1=dt=>{const [y,m,d]=dt.split('-').map(Number);return new Date(Date.UTC(y,m-1,d+1)).toISOString().slice(0,10)};
const CLK='<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>';
export function mountSlot(ctx){let P=ctx.P;if(!ctx.home)return null;
 if(!document.getElementById('dslCss')){const s=document.createElement('style');s.id='dslCss';s.textContent=css;document.head.appendChild(s)}
 const box=document.createElement('div');box.id='dslot';box.setAttribute('aria-live','polite');
 const place=()=>{const t=ctx.home&&(ctx.home.querySelector(':scope>#dho')||ctx.home.querySelector(':scope>#today'));if(t&&t.parentElement===ctx.home){if(t.nextElementSibling!==box)t.after(box)}else if(box.parentElement!==ctx.home)ctx.home.prepend(box)};
 function paint(){place();if(!P||P.gone||!P.crew){box.innerHTML='';box.hidden=true;return}
  const td=ctx.today(),tm=add1(td),L=[[td,'today'],[tm,'tomorrow']].map(([dt,w])=>{const s=(P.sched||[]).find(x=>x.date===dt);return s&&s.reply==='yes'&&s.slot?{dt,w,slot:s.slot,req:s.pickup||''}:null}).filter(Boolean);
  if(!L.length){box.innerHTML='';box.hidden=true;return}box.hidden=false;
  const tel=String(ctx.office||'').replace(/\D/g,'');
  box.innerHTML=L.map(x=>`<section class="dsl" data-dsl="${esc(x.w)}"><span class="ic">${CLK}</span><span class="tx"><span class="k">PICKUP ${x.w==='today'?'TODAY':'TOMORROW'}</span><b>Your pickup: <span>${esc(nice(x.slot))}</span></b><small>${x.req&&x.req!==x.slot?`You asked for ${esc(nice(x.req))}. We staggered pickups so nobody waits at the warehouse.${tel?` <a href="sms:${tel}">Text us</a> if it doesn't work.`:''}`:'Come at your time and your packages will be ready.'}</small></span></section>`).join('')}
 paint();
 return{refresh(p){if(p)P=p;paint()},el:box}}

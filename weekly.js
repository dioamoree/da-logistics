// Monday business review: #weekly page + a Home card for LAST week (Mon–Sun, Phoenix dates from DA.today()).
// Big card on Mondays, a slim one-line link the rest of the week. Read-only: no writes.
// Money numbers come from DA.periodStats (the same math as the Profit page), so Konnor and Bryan see what they already see there.
// window.DAWEEKLY = {data(), render(), card()}
(function(){'use strict';
const A=()=>window.DA,$=s=>document.querySelector(s);
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const nf=n=>(+n||0).toLocaleString('en-US');
const money=n=>{try{return A().money(n)}catch(e){return'$'+(+n||0).toFixed(2)}},m0=n=>money(n).replace('.00','');
const ready=()=>{const D=A();return!!(D&&D.S&&D.S.loaded&&D.periodStats)};
const DAYS=['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'];
const WHY={address:'wrong address',access:'gate / building access',closed:'business closed',signature:'needs a signature',nosafe:'no safe place',refused:'refused',damaged:'damaged',unsafe:'dog / unsafe',other:'other'};
function monday(t){const D=A(),d=D.parse(t),k=(d.getDay()+6)%7;return D.addDays(t,-k)}
const msDay=ms=>{try{return new Date(+ms).toLocaleDateString('en-CA',{timeZone:'America/Phoenix'})}catch(e){return''}};
const pct=(a,b)=>b?Math.round((a-b)/b*1000)/10:null;
const first=n=>String(n||'').split(' ')[0];
function weekOf(from){const D=A(),S=D.S,to=D.addDays(from,6),inR=d=>d>=from&&d<=to,dl=(S.deliveries||[]).filter(d=>inR(d.date||''));
 const own=d=>d.driver===D.OWNERS,days=DAYS.map((_,i)=>{const dt=D.addDays(from,i);return{dt,pk:0,f:0}}),per={},acct={};
 dl.forEach(d=>{const pk=+d.packages||0,f=+d.failed||0,i=Math.round((D.parse(d.date)-D.parse(from))/864e5);if(days[i]){days[i].pk+=pk;days[i].f+=f}
  if(!own(d)){const p=per[d.driver]||(per[d.driver]={n:d.driver,pk:0,f:0,days:new Set(),und:0});p.pk+=pk;p.f+=f;p.days.add(d.date)}
  if(f){const k=d.date+'|'+(d.account||'');acct[k]=(acct[k]||0)+f}});
 const pk=days.reduce((a,x)=>a+x.pk,0),failed=days.reduce((a,x)=>a+x.f,0);
 const und=(S.undeliv||[]).filter(u=>inR(u.date||'')),why={};und.forEach(u=>{const k=u.reason||'other';why[k]=(why[k]||0)+1;const dr=(S.drivers||[]).find(x=>x.id===u.driverId);if(dr){const p=per[dr.name]||(per[dr.name]={n:dr.name,pk:0,f:0,days:new Set(),und:0});p.und++}});
 let st={};try{st=D.periodStats(from,to)}catch(e){}
 const apps=(S.applications||[]).filter(a=>inR(msDay(a.at))).length+(S.drivers||[]).filter(d=>d.app&&inR(d.app.received||'')).length;
 const hires=(S.drivers||[]).filter(d=>inR(d.start||'')&&d.status!=='Applicant').length;
 return{from,to,days,pk,failed,rate:pk+failed?Math.round(pk/(pk+failed)*1000)/10:null,notDel:und.length,why,per:Object.values(per),acct,rev:+st.rev||0,pay:+st.payroll||0,exp:+st.exp||0,profit:+st.profit||0,apps,hires}}
function openIssues(){const b=$('#bellN');if(b&&!b.hidden&&/^\d+$/.test(b.textContent.trim()))return+b.textContent.trim();
 let n=0;(window.DA_ALERTS||[]).forEach(f=>{try{n+=(f()||[]).length}catch(e){}});return n}
function data(){const D=A(),t=D.today(),from=D.addDays(monday(t),-7),cur=weekOf(from),prev=weekOf(D.addDays(from,-7));
 const top=cur.per.filter(p=>p.pk>0).sort((a,b)=>b.pk-a.pk).slice(0,3);
 const fails=cur.per.map(p=>({...p,bad:p.f+p.und})).filter(p=>p.bad>0).sort((a,b)=>b.bad-a.bad||a.n.localeCompare(b.n)).slice(0,3);
 const reasons=Object.entries(cur.why).sort((a,b)=>b[1]-a[1]).slice(0,3).map(([k,n])=>({k,label:WHY[k]||k,n}));
 return{...cur,prev,change:pct(cur.pk,prev.pk),top,fails,reasons,issues:openIssues(),fixes:fixes(cur,prev,fails,reasons)}}
// Three "Fix this week" ideas, most useful first, from last week's records
function fixes(c,p,fails,reasons){const D=A(),out=[];
 const worst=Object.entries(c.acct).sort((a,b)=>b[1]-a[1])[0];
 if(worst&&worst[1]>=2){const [dt,ac]=worst[0].split('|'),dn=DAYS[(D.parse(dt).getDay()+6)%7];out.push({h:`${dn} had ${worst[1]} failed${ac?' at '+ac:''}.`,s:'Check that route and who drove it before this week’s same day.',go:'#log'})}
 if(reasons[0]&&reasons[0].n>=2)out.push({h:`${reasons[0].n} not delivered for “${reasons[0].label}”.`,s:reasons[0].k==='access'?'Collect gate and building codes before routes go out.':reasons[0].k==='address'?'Double-check addresses with the client before loading.':'Go over this with drivers in the morning.',go:'#packages'});
 if(fails[0]&&fails[0].bad>=3)out.push({h:`${first(fails[0].n)} had ${fails[0].bad} failed or not delivered.`,s:'A quick check-in or ride-along could fix it.',go:'#drivers'});
 if(c.change!=null||p.pk){const ch=pct(c.pk,p.pk);if(ch!=null&&ch<=-10)out.push({h:`Packages down ${Math.abs(ch)}% from the week before.`,s:'Line up more drivers or ask clients for more volume.',go:'#today'})}
 if(c.rate!=null&&c.rate<98&&c.pk)out.push({h:`Success rate was ${c.rate}%.`,s:'Aim for 98%+: photos and notes on every failed package.',go:'#packages'});
 if(!c.apps)out.push({h:'No new applicants last week.',s:'Share the hiring link or post the flyer.',go:'#apps'});
 const busiest=c.days.slice().sort((a,b)=>b.pk-a.pk)[0];if(busiest&&busiest.pk)out.push({h:`${DAYS[c.days.indexOf(busiest)]} was the busiest day (${nf(busiest.pk)}).`,s:'Make sure the crew is confirmed early for that day.',go:'#log'});
 if(c.profit<0)out.push({h:'Last week lost money after costs.',s:'Review expenses and rates on the Profit page.',go:'#profit'});
 return out.slice(0,3)}
const STY=`.wr-card{position:relative;overflow:hidden;margin:0 0 14px;padding:16px;border-radius:18px;border:1px solid var(--goldl,rgba(212,175,55,.45));background:radial-gradient(120% 90% at 100% 0,rgba(212,175,55,.16),transparent 60%),var(--card,#151515)}
.wr-card h3{margin:2px 0 6px;font-size:20px}.wr-k{font-size:12px;letter-spacing:.12em;text-transform:uppercase;color:var(--gold,#d4af37);font-weight:700}
.wr-big{display:flex;align-items:baseline;gap:10px;flex-wrap:wrap}.wr-big b{font:700 clamp(30px,8vw,40px)/1 'Space Grotesk',system-ui,sans-serif;font-variant-numeric:tabular-nums}
.wr-up{color:#7ee2a0;font-weight:700}.wr-dn{color:var(--bad,#ff8a80);font-weight:700}.wr-flat{color:var(--soft,#a8a29a)}
.wr-slim{display:flex;align-items:center;justify-content:space-between;gap:10px;margin:0 0 12px;padding:11px 14px;border-radius:14px;border:1px solid var(--line,#2b2b2b);background:var(--card,#151515);color:var(--ink,#f5f1e6);text-decoration:none}.wr-slim b{font-variant-numeric:tabular-nums}.wr-slim i{font-style:normal;color:var(--gold,#d4af37)}
.wr-kp{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:8px;margin:12px 0}.wr-kp div{background:#121212;border:1px solid var(--line,#2b2b2b);border-radius:14px;padding:10px 12px;min-width:0}
.wr-kp span{display:block;font-size:12.5px;color:var(--soft,#a8a29a)}.wr-kp b{display:block;font:700 20px/1.2 'Space Grotesk',system-ui,sans-serif;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}.wr-kp small{display:block;font-size:12.5px;margin-top:2px}
.wr-fix{list-style:none;margin:8px 0 0;padding:0;display:grid;gap:8px}.wr-fix a{display:grid;grid-template-columns:30px minmax(0,1fr) auto;gap:10px;align-items:center;padding:10px 12px;border-radius:14px;background:#14110a;border:1px solid rgba(212,175,55,.3);color:var(--ink,#f5f1e6);text-decoration:none}
.wr-fix .no{width:30px;height:30px;border-radius:50%;display:grid;place-items:center;background:var(--gold,#d4af37);color:#111;font-weight:800}.wr-fix b{display:block}.wr-fix small{display:block;color:var(--soft,#a8a29a);font-size:13.5px}.wr-fix i{font-style:normal;color:var(--gold,#d4af37)}
.wr-list{list-style:none;margin:6px 0 0;padding:0}.wr-list li{display:flex;justify-content:space-between;gap:10px;padding:8px 0;border-top:1px solid var(--line,#2b2b2b)}.wr-list li:first-child{border-top:0}.wr-list b{font-variant-numeric:tabular-nums}
.wr-ch svg{display:block;width:100%;height:auto}.wr-leg{display:flex;gap:14px;flex-wrap:wrap;font-size:13px;color:var(--soft,#a8a29a);margin:6px 0 0}.wr-leg i{display:inline-block;width:12px;height:12px;border-radius:3px;margin-right:6px;vertical-align:-1px}
.wr-tbl{margin-top:8px;font-size:14px}.wr-tbl td,.wr-tbl th{padding:6px 4px}.wr-2{display:grid;gap:12px}@media(min-width:760px){.wr-2{grid-template-columns:1fr 1fr}}`;
function css(){if($('#wr-css'))return;const s=document.createElement('style');s.id='wr-css';s.textContent=STY;document.head.appendChild(s)}
const chg=(v,label)=>v==null?`<span class="wr-flat">no week before to compare</span>`:`<span class="${v>0?'wr-up':v<0?'wr-dn':'wr-flat'}">${v>0?'▲ +':v<0?'▼ −':''}${Math.abs(v)}%</span> <span class="note">${esc(label||'vs week before')}</span>`;
const range=w=>{const D=A();return D.nice(w.from)+' – '+D.nice(w.to)};
// Grouped bars: last week (gold) vs the week before (gray context). Hover/tap a bar for its value; a table view is one tap away.
function chart(w){const p=w.prev.days,c=w.days,max=Math.max(1,...c.map(x=>x.pk),...p.map(x=>x.pk)),W=340,H=150,b=28,cw=(W-8)/7,bw=Math.min(16,(cw-10)/2);
 const bar=(x,v,fill,lab)=>{const h=Math.round(v/max*(H-b-14));return`<rect x="${x.toFixed(1)}" y="${H-b-h}" width="${bw}" height="${Math.max(h,v?2:0)}" rx="3" fill="${fill}"><title>${esc(lab)}</title></rect>`};
 const g=c.map((d,i)=>{const x0=4+i*cw+(cw-2*bw-2)/2;return bar(x0,p[i].pk,'#6f6a62',`${DAYS[i]} week before: ${nf(p[i].pk)} packages`)+bar(x0+bw+2,d.pk,'#d4af37',`${DAYS[i]} last week: ${nf(d.pk)} packages`)+`<text x="${(4+i*cw+cw/2).toFixed(1)}" y="${H-9}" text-anchor="middle" font-size="11" fill="#a8a29a">${DAYS[i].slice(0,3)}</text>`}).join('');
 return`<div class="wr-ch"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Packages per day, last week versus the week before. Last week ${nf(w.pk)}, week before ${nf(w.prev.pk)}."><line x1="0" x2="${W}" y1="${H-b}" y2="${H-b}" stroke="#2b2b2b"/>${g}</svg>
 <div class="wr-leg"><span><i style="background:#d4af37"></i>Last week · ${nf(w.pk)}</span><span><i style="background:#6f6a62"></i>Week before · ${nf(w.prev.pk)}</span></div>
 <details><summary class="note" style="cursor:pointer;color:var(--gold);margin-top:6px">Show as table</summary><table class="wr-tbl"><thead><tr><th>Day</th><th class="num">Last week</th><th class="num">Week before</th><th class="num">Failed</th></tr></thead><tbody>${c.map((d,i)=>`<tr><td>${DAYS[i]}</td><td class="num">${nf(d.pk)}</td><td class="num">${nf(p[i].pk)}</td><td class="num">${nf(d.f)}</td></tr>`).join('')}</tbody></table></details></div>`}
const fixHtml=w=>w.fixes.length?`<ol class="wr-fix">${w.fixes.map((f,i)=>`<li><a href="${esc(f.go)}"><span class="no" aria-hidden="true">${i+1}</span><span><b>${esc(f.h)}</b><small>${esc(f.s)}</small></span><i aria-hidden="true">›</i></a></li>`).join('')}</ol>`:'<p class="note">Nothing stood out. Keep it rolling.</p>';
function card(){const w=data(),D=A(),mon=D.parse(D.today()).getDay()===1;
 if(!mon)return`<a class="wr-slim" href="#weekly" id="wrSlim"><span>Last week · <b>${nf(w.pk)}</b> packages ${w.change==null?'':`<span class="${w.change>0?'wr-up':w.change<0?'wr-dn':'wr-flat'}">${w.change>0?'+':''}${w.change}%</span>`}</span><i>Review ›</i></a>`;
 return`<div class="wr-card" id="wrCard" role="region" aria-label="Monday business review"><span class="wr-k">Monday review · ${esc(range(w))}</span><h3>Here’s how last week went</h3>
 <div class="wr-big"><b>${nf(w.pk)}</b><span>packages</span>${chg(w.change)}</div>
 <div class="wr-kp"><div><span>Success rate</span><b>${w.rate==null?'—':w.rate+'%'}</b></div><div><span>Profit</span><b>${esc(m0(w.profit))}</b></div><div><span>Open issues</span><b>${nf(w.issues)}</b></div></div>
 <h4 style="margin:6px 0 0">Fix this week</h4>${fixHtml(w)}<a class="btn ghost sm" href="#weekly" style="margin-top:10px">Full review ›</a></div>`}
function page(){const w=data(),D=A();
 return`<p class="note" style="margin:-4px 0 10px">${esc(range(w))} · compared with ${esc(range(w.prev))}</p>
 <div class="wr-card"><span class="wr-k">Packages delivered</span><div class="wr-big"><b>${nf(w.pk)}</b>${chg(w.change)}</div>${chart(w)}</div>
 <div class="wr-kp" role="group" aria-label="Last week numbers">
  <div><span>Success rate</span><b>${w.rate==null?'—':w.rate+'%'}</b><small class="note">${w.prev.rate==null?'':'week before '+w.prev.rate+'%'}</small></div>
  <div><span>Failed</span><b>${nf(w.failed)}</b><small class="note">${nf(w.notDel)} reported not delivered</small></div>
  <div><span>Revenue</span><b>${esc(m0(w.rev))}</b><small class="note">client invoices</small></div>
  <div><span>Driver pay</span><b>${esc(m0(w.pay))}</b></div>
  <div><span>Expenses</span><b>${esc(m0(w.exp))}</b></div>
  <div><span>Profit</span><b style="color:${w.profit<0?'var(--bad)':'var(--gold)'}">${esc(m0(w.profit))}</b><small class="note">after all costs</small></div>
  <div><span>Applicants</span><b>${nf(w.apps)}</b><small class="note">${nf(w.hires)} started</small></div>
  <div><span>Open issues</span><b>${nf(w.issues)}</b><small class="note">alerts right now</small></div></div>
 <div class="card"><h3>Fix this week</h3>${fixHtml(w)}</div>
 <div class="wr-2"><div class="card"><h3>Top drivers</h3>${w.top.length?`<ol class="wr-list">${w.top.map((p,i)=>`<li><span>${['🥇','🥈','🥉'][i]} ${D.dlink?D.dlink(p.n):esc(p.n)}</span><b>${nf(p.pk)}</b></li>`).join('')}</ol>`:'<p class="note">No driver deliveries last week.</p>'}</div>
 <div class="card"><h3>Most failures</h3>${w.fails.length?`<ul class="wr-list">${w.fails.map(p=>`<li><span>${D.dlink?D.dlink(p.n):esc(p.n)}</span><b>${nf(p.bad)}</b></li>`).join('')}</ul>`:'<p class="note">No failed packages. 🎉</p>'}
 ${w.reasons.length?`<h4 style="margin:12px 0 0">Top not-delivered reasons</h4><ul class="wr-list">${w.reasons.map(r=>`<li><span>${esc(r.label)}</span><b>${nf(r.n)}</b></li>`).join('')}</ul>`:''}</div></div>`}
let box=null;
function mount(){if(box&&box.isConnected)return box;try{box=A().section('weekly',{title:'Weekly review',kicker:'Monday review',owner:'weekly',
 tile:{label:'Weekly review',num:()=>{try{return nf(data().pk)}catch(e){return''}},sub:()=>{try{const c=data().change;return c==null?'last week':`last week · ${c>0?'+':''}${c}%`}catch(e){return''}}}})}catch(e){console.error(e)}return box}
function render(){if(!ready())return;css();const b=mount();if(b)b.innerHTML=page()}
let homeSig='';
function home(){if(!ready())return;const hub=$('section[data-view="hub"]');if(!hub)return;css();if(window.DATAPS&&DATAPS.off&&DATAPS.off('weekly')){const h=$('#wrHome');h&&h.remove();return}
 let h=$('#wrHome');if(!h){h=document.createElement('div');h.id='wrHome';const at=hub.querySelector('#attn')||hub.querySelector('#todayBar');at?at.after(h):hub.prepend(h)}
 const html=card();if(html!==homeSig||!h.innerHTML){homeSig=html;h.innerHTML=html}}
(window.DA_RENDER=window.DA_RENDER||[]).push(v=>{if(!ready())return;mount();if(v==='weekly')render();else if(v==='hub')home()});
let tries=0;(function boot(){if(ready()){mount();const v=A().view;if(v==='weekly')render();if(v==='hub')home();return}if(++tries<240)setTimeout(boot,250)})();
window.DAWEEKLY={data,render,card,home};
})();

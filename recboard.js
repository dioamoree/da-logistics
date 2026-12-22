// Recruiter leaderboard: monthly ranking of recruiting partners with a prize for the top one.
// Konnor's or Bryan's app works out the ranking and publishes a privacy-safe summary to the
// world-readable public/recboard doc (first name + last initial and recruiter code only, no
// emails, no earnings). recruiter.html reads it. Also shows a card on the Team page.
(function(){
'use strict';
// Monthly prize for the top recruiter, in dollars (Konnor set $100, Dec 2026).
// If a "recPrize" rate is ever added to settings, that wins.
const PRIZE=100;
// The prize starts with January 2027 (Konnor, Dec 22). Months before this have no prize and no winner.
const PRIZE_START='2027-01';
const D=()=>window.DA;
let syncT=null,busy=false,lastJson='';

const prize=()=>{try{const v=+D().R().recPrize;return v>0?v:PRIZE}catch(e){return PRIZE}};
const short=n=>{const w=String(n||'').trim().split(/\s+/);return w.length>1?w[0]+' '+w[w.length-1][0].toUpperCase()+'.':w[0]||'Recruiter'};
const phxDay=ms=>{try{return new Date(+ms).toLocaleDateString('en-CA',{timeZone:'America/Phoenix'})}catch(e){return ''}};
const prevMonth=m=>{const[y,mo]=m.split('-').map(Number);const d=new Date(y,mo-2,1);return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')};
const monthName=m=>{const[y,mo]=m.split('-').map(Number);return new Date(y,mo-1,15).toLocaleDateString('en-US',{month:'long'})};
const ms=v=>v&&v.toMillis?v.toMillis():(v&&v.seconds?v.seconds*1000:+v||0);

// Ranking for one month (YYYY-MM). Placed = a driver they recruited had their first delivery that month.
function rank(month,onlyActive){const S=D().S,t=D().today();if(!S||!S.loaded)return[];
 const first={};(S.deliveries||[]).forEach(x=>{if(x.date<=t&&(+x.packages||0)>0&&(!first[x.driver]||x.date<first[x.driver]))first[x.driver]=x.date});
 return(S.roles||[]).filter(r=>r.role==='recruiter'&&(!onlyActive||r.active===true)).map(r=>{const em=r.id,code=r.code||'';
  const placed=(S.drivers||[]).filter(d=>d.recruitedBy===em&&first[d.name]&&first[d.name].slice(0,7)===month).length;
  const rec=(S.leads||[]).filter(l=>l.recruiter===em&&l.stage==='recommended'&&phxDay(ms(l.updatedAt)).slice(0,7)===month).length;
  const apps=code?(S.applications||[]).filter(a=>a.ref===code&&phxDay(ms(a.at)).slice(0,7)===month).length:0;
  return{n:short(r.name||em.split('@')[0]),code,placed,rec,apps}})
  .sort((a,b)=>b.placed-a.placed||b.rec-a.rec||b.apps-a.apps||a.n.localeCompare(b.n))}
const scored=r=>r&&(r.placed+r.rec+r.apps)>0;
function board(){const m=D().today().slice(0,7),pm=prevMonth(m),rows=rank(m,true),last=pm>=PRIZE_START?rank(pm,false):[],w=scored(last[0])?last[0]:null;
 return{month:m,prize:prize(),start:PRIZE_START+'-01',pre:m<PRIZE_START,rows,last:{month:pm,winner:w}}}

function sync(){clearTimeout(syncT);syncT=setTimeout(async()=>{try{const S=D().S;if(!S||!S.loaded||busy||!window.fbReady)return;
 const json=JSON.stringify(board());const cur=(S.pub||[]).find(p=>p.id==='recboard');if((cur&&cur.json===json)||json===lastJson)return;
 busy=true;const {db}=await window.fbReady;await db.doc('public/recboard').set({json,updatedAt:Date.now()});lastJson=json}catch(e){console.error('recboard',e)}busy=false},2000)}

// ---------- Team page card ----------
const css=`#rbCard .rbh{display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap}#rbCard h3{margin:0}
#rbCard .rbprize{font-size:12px;font-weight:800;letter-spacing:.06em;color:#0b0b0b;background:linear-gradient(160deg,#f3d77a,#c9a227);padding:5px 10px;border-radius:99px}
#rbCard .rbrow{display:flex;align-items:center;gap:10px;padding:9px 0;border-top:1px solid var(--line)}#rbCard .rbrow:first-of-type{border-top:0}
#rbCard .rbn{flex:none;width:26px;height:26px;border-radius:50%;display:grid;place-items:center;font-weight:800;font-size:13px;background:rgba(255,255,255,.06);color:var(--soft)}
#rbCard .rbn.g1{background:linear-gradient(160deg,#fff3c4,#d4af37);color:#0b0b0b}#rbCard .rbn.g2{background:linear-gradient(160deg,#f4f6f8,#a9b0b8);color:#0b0b0b}#rbCard .rbn.g3{background:linear-gradient(160deg,#f0c39a,#b06a35);color:#0b0b0b}
#rbCard .rbw{flex:1;min-width:0}#rbCard .rbw small{display:block;color:var(--soft);font-size:12px}
#rbCard .rbpay{margin:10px 0 0;padding:10px 12px;border-radius:12px;border:1px solid rgba(143,227,168,.45);background:rgba(143,227,168,.07);font-size:14px}`;
function addCss(){if(document.getElementById('rbStyle'))return;const s=document.createElement('style');s.id='rbStyle';s.textContent=css;document.head.appendChild(s)}
const line=r=>`${r.placed} placed · ${r.rec} recommended · ${r.apps} applied`;
function render(view){try{sync();if(view!=='team')return;const host=document.getElementById('recCard');if(!host)return;addCss();
 let el=document.getElementById('rbCard');if(!el){el=document.createElement('div');el.id='rbCard';el.className='card';el.style.margin='28px 0 0';host.parentNode.insertBefore(el,host)}
 const B=board(),E=D().esc,money=D().money,w=B.last.winner,dleft=(()=>{const t=D().parse(D().today()),e=new Date(t.getFullYear(),t.getMonth()+1,0);return Math.round((e-t)/864e5)})();
 el.innerHTML=`<div class="rbh"><h3>Recruiter leaderboard</h3><span class="rbprize">${money(B.prize).replace('.00','')} PRIZE</span></div>
 ${B.pre?`<p class="note" style="margin:4px 0 8px">🏆 The ${money(B.prize).replace('.00','')} monthly prize starts Jan 1. ${E(monthName(B.month))} is a warm-up: no prize to pay. Ranked by drivers placed, then recommended, then applicants.</p>`:`<p class="note" style="margin:4px 0 8px">${E(monthName(B.month))} · ${dleft} day${dleft===1?'':'s'} left · ranked by drivers placed, then recommended, then applicants.</p>`}
 ${B.rows.length?B.rows.map((r,i)=>`<div class="rbrow"><span class="rbn ${i<3&&scored(r)?'g'+(i+1):''}">${i+1}</span><div class="rbw"><b>${E(r.n)}</b><small>${line(r)}</small></div></div>`).join(''):'<p class="muted" style="margin:0">No active recruiters yet.</p>'}
 ${w?`<div class="rbpay">🏆 <b>${E(w.n)}</b> won ${E(monthName(B.last.month))}. Pay them ${money(B.prize).replace('.00','')}.</div>`:''}`}catch(e){console.error('recboard',e)}}
function alertsFn(){try{const S=D().S;if(!S||!S.loaded)return[];const day=+D().today().slice(8,10);if(day>5)return[];const B=board(),w=B.last.winner;
 if(!w)return[];return[{cat:'Money',html:`<strong>${D().esc(w.n)}</strong> is ${D().esc(monthName(B.last.month))}'s top recruiter. Pay the ${D().money(B.prize).replace('.00','')} prize. <a href="#team">See leaderboard</a>`}]}catch(e){return[]}}
(window.DA_RENDER=window.DA_RENDER||[]).push(render);(window.DA_ALERTS=window.DA_ALERTS||[]).push(alertsFn);
function boot(){try{if(window.DA&&D().S&&D().S.loaded){render(D().view);D().alertsRefresh()}}catch(e){}}
if(document.readyState==='complete')boot();else addEventListener('load',boot);
window.DA_RECBOARD={board,rank,PRIZE,PRIZE_START};
})();

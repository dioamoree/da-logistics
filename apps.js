// Welcome texts for new applicants. The app can't send texts by itself, so each application card
// gets a one-tap "Send welcome text" button that opens a ready-to-send message on this phone.
// Whether it was sent is remembered on this phone (localStorage 'welcome:<application id>').
(function(){
'use strict';
const D=()=>window.DA;
const css=`.wtx{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin:0 0 10px;padding:10px 12px;border-radius:12px;border:1px solid rgba(212,175,55,.35);background:linear-gradient(160deg,rgba(212,175,55,.1),rgba(212,175,55,.02))}
.wtx .wbtn{display:inline-flex;align-items:center;gap:6px;min-height:38px;padding:0 14px;border-radius:10px;background:var(--gold,#d4af37);color:#0b0b0b;font-weight:700;font-size:14px;text-decoration:none;transition:transform .12s}
.wtx .wbtn:active{transform:scale(.97)}.wtx .wbtn.again{background:transparent;color:var(--gold,#d4af37);border:1px solid rgba(212,175,55,.5)}
.wtx .wst{font-size:13px;color:var(--soft,#a8a29a)}.wtx .wst b{color:#8fe3a8}`;
function addCss(){if(document.getElementById('wtxCss'))return;const s=document.createElement('style');s.id='wtxCss';s.textContent=css;document.head.appendChild(s)}
const key=id=>'welcome:'+id;
const sentAt=id=>{try{return +localStorage.getItem(key(id))||0}catch(e){return 0}};
const field=(t,label)=>{const m=String(t||'').match(new RegExp('^\\s*'+label+':\\s*(.*)$','mi'));return m?m[1].trim():''};
function welcomeText(app){const name=field(app.text,'Name')||app.name||'',first=name.split(' ')[0]||'there',url=new URL('preview.html',location.href).href;
 return`Hi ${first}! Thanks for applying to drive with D.A. Logistics 🚚 Your application is in ✓

What's next:
1) We'll call or text you within 24 hours
2) You'll get your private driver page to send license + insurance photos and sign your contract
3) Then your first route

Want a head start? Our 5-minute driver training: ${url}

Questions? Just reply here. — Konnor, D.A. Logistics (520-370-2162)`}
function smsHref(app){const ph=field(app.text,'Phone').replace(/[^0-9+]/g,'');if(ph.replace(/\D/g,'').length<10)return'';return`sms:${ph}?&body=${encodeURIComponent(welcomeText(app))}`}
function render(view){try{if(view!=='apps')return;const box=document.getElementById('appInbox');if(!box||!D()||!D().S)return;addCss();
 const S=D().S,E=D().esc;
 box.querySelectorAll('[data-drop]').forEach(b=>{const id=b.dataset.drop,card=b.closest('.card');if(!card)return;const app=(S.applications||[]).find(a=>a.id===id);if(!app)return;
  const old=card.querySelector('.wtx');if(old)old.remove();
  const href=smsHref(app),at=sentAt(id),row=b.closest('.row');
  const d=document.createElement('div');d.className='wtx';d.dataset.wid=id;
  d.innerHTML=!href?`<span class="wst">No phone number to text a welcome.</span>`
   :at?`<span class="wst"><b>✓ Welcome text sent</b> ${E(new Date(at).toLocaleDateString('en-US',{month:'short',day:'numeric',timeZone:'America/Phoenix'}))}</span><a class="wbtn again" href="${E(href)}" data-welcome="${E(id)}">Send again</a>`
   :`<a class="wbtn" href="${E(href)}" data-welcome="${E(id)}">💬 Send welcome text</a><span class="wst">Next steps + training link, ready to send</span>`;
  if(row)row.parentNode.insertBefore(d,row);else card.appendChild(d)})}catch(e){console.error('apps.js',e)}}
document.addEventListener('click',e=>{const a=e.target.closest('[data-welcome]');if(!a)return;try{localStorage.setItem(key(a.dataset.welcome),String(Date.now()))}catch(x){}setTimeout(()=>{try{render(D().view)}catch(x){}},50)});
(window.DA_RENDER=window.DA_RENDER||[]).push(render);
function boot(){try{if(window.DA&&D().S&&D().S.loaded)render(D().view)}catch(e){}}
if(document.readyState==='complete')boot();else addEventListener('load',boot);
window.DA_WELCOME={welcomeText,smsHref,render};
})();

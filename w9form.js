// D.A. Logistics W-9 form. Used by recruiter.html now and driver.html later.
// window.DAW9.render(container,{name,kind,onSave}) draws the form; onSave(data) must save it and resolve true/false.
// The full tax ID only lives in the form fields and the save call. Nothing else on the page shows it.
(function(){
'use strict';
const E=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const CLASSES=[['individual','Individual / sole proprietor or single-member LLC'],['ccorp','C corporation'],['scorp','S corporation'],['partnership','Partnership'],['trust','Trust / estate'],['llc','LLC (taxed as C, S or partnership)'],['other','Other']];
const STATES='AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY'.split(' ');
const CSS=`.w9f label{display:block;margin:12px 0 0;font-weight:600;font-size:14px}.w9f input,.w9f select{width:100%;margin-top:6px;min-height:46px;border-radius:12px;border:1px solid #3a3a3a;background:#111;color:#f5f1e6;padding:0 12px;font-size:16px;box-sizing:border-box}
.w9f .w9row{display:grid;grid-template-columns:1fr 90px 110px;gap:8px}.w9f .w9row label{min-width:0}
.w9f .w9seg{display:flex;gap:6px;margin-top:6px}.w9f .w9seg button{flex:1;min-height:42px;border-radius:12px;border:1px solid #3a3a3a;background:transparent;color:#f5f1e6;font:600 14px/1 inherit;cursor:pointer;transition:transform .12s}
.w9f .w9seg button[aria-pressed="true"]{background:linear-gradient(160deg,#f3d77a,#c9a227);color:#0b0b0b;border-color:transparent}.w9f .w9seg button:active{transform:scale(.97)}
.w9f .w9cert{margin-top:14px;padding:12px;border-radius:12px;border:1px solid rgba(212,175,55,.35);background:rgba(212,175,55,.05);font-size:13px;line-height:1.5;color:#d9d3c7}
.w9f .w9cert ol{margin:6px 0 0;padding-left:18px}.w9f .w9chk{display:flex;gap:10px;align-items:flex-start;font-weight:500;margin-top:12px}.w9f .w9chk input{width:22px;height:22px;min-height:0;margin:2px 0 0;flex:none;accent-color:#d4af37}
.w9f .w9err{color:#ff8a80;font-size:14px;margin:10px 0 0}.w9f .w9lock{font-size:12px;color:#a8a29a;margin:6px 0 0}
@media(max-width:380px){.w9f .w9row{grid-template-columns:1fr 1fr}.w9f .w9row label:first-child{grid-column:1/-1}}`;
function css(){if(document.getElementById('w9css'))return;const s=document.createElement('style');s.id='w9css';s.textContent=CSS;document.head.appendChild(s)}
const digits=v=>String(v||'').replace(/\D/g,'');
const fmtTin=(v,t)=>{const d=digits(v).slice(0,9);return t==='ein'?(d.length>2?d.slice(0,2)+'-'+d.slice(2):d):(d.length>5?d.slice(0,3)+'-'+d.slice(3,5)+'-'+d.slice(5):d.length>3?d.slice(0,3)+'-'+d.slice(3):d)};
// SSNs never start 000, 666 or 9xx and have no 00 group or 0000 serial. EINs have a valid 2-digit prefix (not 00, 07, 08, 09, 17, 18, 19, 28, 29, 49, 69, 70, 78, 79, 89, 96, 97).
function tinOk(d,t){if(!/^\d{9}$/.test(d))return false;if(t==='ssn')return !/^(000|666|9)/.test(d)&&d.slice(3,5)!=='00'&&d.slice(5)!=='0000';return !['00','07','08','09','17','18','19','28','29','49','69','70','78','79','89','96','97'].includes(d.slice(0,2))}
function render(el,o){css();o=o||{};let tinType='ssn',busy=false;const today=new Date().toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'});
 el.innerHTML=`<form class="w9f" novalidate autocomplete="on">
 <label>Legal name (as shown on your tax return)<input id="w9Name" autocomplete="name" maxlength="80" value="${E(o.name||'')}"></label>
 <label>Business name (only if different)<input id="w9Biz" maxlength="80"></label>
 <label>Tax classification<select id="w9Class">${CLASSES.map(([k,l])=>`<option value="${k}">${E(l)}</option>`).join('')}</select></label>
 <label id="w9LlcL" hidden>LLC tax class<select id="w9Llc"><option value="C">C – C corporation</option><option value="S">S – S corporation</option><option value="P">P – Partnership</option></select></label>
 <label>Street address<input id="w9Addr" autocomplete="street-address" maxlength="120"></label>
 <div class="w9row"><label>City<input id="w9City" autocomplete="address-level2" maxlength="60"></label><label>State<select id="w9State">${STATES.map(s=>`<option ${s==='AZ'?'selected':''}>${s}</option>`).join('')}</select></label><label>ZIP<input id="w9Zip" inputmode="numeric" autocomplete="postal-code" maxlength="10"></label></div>
 <label style="margin-bottom:0">Taxpayer ID type</label><div class="w9seg" role="group" aria-label="Taxpayer ID type"><button type="button" data-w9t="ssn" aria-pressed="true">Social Security number</button><button type="button" data-w9t="ein" aria-pressed="false">EIN</button></div>
 <label><span id="w9TinL">Social Security number</span><input id="w9Tin" inputmode="numeric" autocomplete="off" spellcheck="false" maxlength="11" placeholder="123-45-6789"></label>
 <p class="w9lock">🔒 Only Konnor can see your full number. It's never shown on this page again after you send it.</p>
 <div class="w9cert"><b>Certification</b> — Under penalties of perjury, I certify that:<ol><li>The number shown on this form is my correct taxpayer identification number;</li><li>I am not subject to backup withholding (or the IRS has told me I'm no longer subject to it);</li><li>I am a U.S. citizen or other U.S. person;</li><li>Any FATCA code entered (none) is correct.</li></ol></div>
 <label class="w9chk"><input type="checkbox" id="w9Cert"><span>I certify the statements above are true.</span></label>
 <label>Type your full name to sign<input id="w9Sign" autocomplete="name" maxlength="80"></label>
 <p class="w9lock">Date: ${E(today)}</p>
 <p class="w9err" id="w9Err" role="alert" hidden></p>
 <div style="margin-top:12px"><button type="submit" class="btn" id="w9Go" style="width:100%">Send my W-9</button></div></form>`;
 const $=id=>el.querySelector('#'+id),tin=$('w9Tin');
 $('w9Class').onchange=()=>{$('w9LlcL').hidden=$('w9Class').value!=='llc'};
 el.querySelectorAll('[data-w9t]').forEach(b=>b.onclick=()=>{tinType=b.dataset.w9t;el.querySelectorAll('[data-w9t]').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));$('w9TinL').textContent=tinType==='ssn'?'Social Security number':'Employer ID number (EIN)';tin.placeholder=tinType==='ssn'?'123-45-6789':'12-3456789';tin.value=fmtTin(tin.value,tinType)});
 tin.addEventListener('input',()=>{const p=tin.value.length;tin.value=fmtTin(tin.value,tinType)});
 el.querySelector('form').addEventListener('submit',async ev=>{ev.preventDefault();if(busy)return;const er=$('w9Err'),v=k=>$(k).value.trim().replace(/\s+/g,' ');
  const d=digits(tin.value),zip=v('w9Zip');
  const miss=[v('w9Name').length<3&&'your legal name',v('w9Addr').length<5&&'your street address',v('w9City').length<2&&'your city',!/^\d{5}(-\d{4})?$/.test(zip)&&'a 5-digit ZIP code',
   d.length!==9?'a 9-digit '+(tinType==='ssn'?'Social Security number':'EIN'):!tinOk(d,tinType)&&'a valid '+(tinType==='ssn'?'Social Security number':'EIN'),
   !$('w9Cert').checked&&'the certification checkbox',v('w9Sign').length<3&&'your typed signature'].filter(Boolean);
  if(miss.length){er.textContent='Please add '+miss.join(', ')+'.';er.hidden=false;return}
  er.hidden=true;busy=true;const go=$('w9Go');go.disabled=true;go.textContent='Sending securely…';
  const data={legalName:v('w9Name'),business:v('w9Biz'),taxClass:$('w9Class').value,llcClass:$('w9Class').value==='llc'?$('w9Llc').value:'',address:v('w9Addr'),city:v('w9City'),state:$('w9State').value,zip,tinType,tin:d,tinLast4:d.slice(5),signedName:v('w9Sign')};
  let ok=false;try{ok=await o.onSave(data)}catch(x){ok=false}
  busy=false;if(!ok){go.disabled=false;go.textContent='Send my W-9';er.textContent=o.failText||'It didn\'t send. Check your connection and try again.';er.hidden=false;return}
  tin.value='';el.querySelectorAll('input,select').forEach(i=>{if(i.type!=='checkbox')i.value=''})});
}
const LABEL=Object.fromEntries(CLASSES);
window.DAW9={render,tinOk,classLabel:k=>LABEL[k]||k,mask:l=>'•••-••-'+String(l||'').slice(-4)};
})();

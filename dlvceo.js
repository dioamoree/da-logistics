// Packages drivers confirmed delivered from their page (Hands-free mode / keypad, drvvoice.js) → main app.
// Watches dlv/{portal}_{tracking} {driverId, portal, date, tracking, at, via} (team can list).
// window.DADLV = {of(t, dt) → doc|null, forDriver(driverId, dt) → [tracking], count(dt), list}
// pkgs.js status() calls DADLV.of() so the tracker, pie, batch check, lookup and driver page all say "Delivered".
(function(){'use strict';
const st={list:[],started:false,idx:new Map(),t:0};
const A=()=>window.DA;
function index(){st.idx=new Map();st.list.forEach(x=>{if(x&&x.tracking)st.idx.set(x.tracking+'|'+(x.date||''),x)})}
function start(){if(st.started||!window.DA||!A().watch)return;
 try{A().watch('dlv',L=>{st.list=L||[];index();clearTimeout(st.t);st.t=setTimeout(()=>{try{if(A().view==='packages'||A().route==='packages')A().paint()}catch(e){}},250)},()=>{st.started=false});st.started=true}catch(e){st.err=String(e)}}
const ms=v=>v&&v.toMillis?v.toMillis():+v||0;
window.DADLV={start,
 of(t,dt){const x=dt?st.idx.get(t+'|'+dt):st.list.find(y=>y.tracking===t);return x?{...x,at:ms(x.at)}:null},
 forDriver(id,dt){return st.list.filter(x=>x.driverId===id&&(!dt||x.date===dt)).map(x=>x.tracking).slice(0,800)},
 count(dt){return st.list.filter(x=>!dt||x.date===dt).length},
 get list(){return st.list.slice()},get started(){return st.started},get err(){return st.err||''}};
(window.DA_RENDER=window.DA_RENDER||[]).push(()=>start());
if(window.DA)start();
})();

/* Code refresh: every open page picks up a new build, so a tab left open all day never shows old layouts.
   Without ?live=1 it checks once a minute, quietly, and waits until no tick is being saved. ?live=1 adds the pill and checks every 15 s. */
(()=>{const q=new URLSearchParams(location.search);if(!q.has('live')){let c0=null;const u=new URL('build.json',location.href).href;
 const go=async()=>{try{const r=await fetch(u+'?t='+Date.now(),{cache:'no-store'});if(!r.ok)return;const j=await r.json();if(c0==null){c0=j.stamp;return}
  if(j.stamp!==c0&&!(typeof S!=='undefined'&&S.pending.size)){try{if(typeof S!=='undefined'&&S.prepIdx!=null)sessionStorage.setItem('kl_pi',S.prepIdx)}catch(e){}q.set('v',j.stamp);location.replace(location.pathname+'?'+q.toString()+location.hash)}}catch(e){}};
 go();setInterval(go,60000);return}
let cur=null;const src=new URL('build.json',location.href).href;
const css='position:fixed;z-index:99;left:50%;top:10px;transform:translateX(-50%);font:600 12px/1.2 Manrope,system-ui,sans-serif;padding:6px 12px;border-radius:99px;background:rgba(10,14,20,.72);color:#bff;border:1px solid rgba(120,240,255,.45);backdrop-filter:blur(6px);pointer-events:none;transition:box-shadow .6s,opacity .6s';
const pill=document.createElement('div');pill.style.cssText=css;pill.setAttribute('role','status');
const ago=t=>{const s=Math.round((Date.now()-t)/1000);return s<60?'just now':s<3600?Math.round(s/60)+' min ago':Math.round(s/3600)+' h ago'};
let info=null;const draw=()=>{if(info)pill.textContent='● Live · build '+ago(info.at)+(info.note?' · '+info.note:'')};
const add=()=>{if(!pill.isConnected)document.body.append(pill)};
const fresh=sessionStorage.getItem('kl_updated');
async function chk(){try{const r=await fetch(src+'?t='+Date.now(),{cache:'no-store'});if(!r.ok)return;const j=await r.json();info=j;add();draw();
 if(cur==null){cur=j.stamp;return}
 if(j.stamp!==cur){sessionStorage.setItem('kl_updated','1');q.set('v',j.stamp);location.replace(location.pathname+'?'+q.toString()+location.hash)}}catch(e){}}
if(fresh!=null){sessionStorage.removeItem('kl_updated');addEventListener('load',()=>{add();pill.style.boxShadow='0 0 0 4px rgba(120,240,255,.35),0 0 40px rgba(120,240,255,.8)';setTimeout(()=>pill.style.boxShadow='',2400)})}
chk();setInterval(chk,15000);setInterval(draw,20000)})();

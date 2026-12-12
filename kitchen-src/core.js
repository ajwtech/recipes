/* Kitchen Live core: data, time, demo store, sheet bridge, ticks, routing, speech. Shared by the 3D and flat views. */
(()=>{const m=location.hash.match(/^#k=([A-Za-z0-9_\-]+)/);if(!m)return;
 try{const o=JSON.parse(decodeURIComponent(escape(atob(m[1].replace(/-/g,'+').replace(/_/g,'/')))));
  if(/^https:\/\/script\.google(usercontent)?\.com\//.test(o.url)&&o.key)localStorage.setItem('wk_cfg',JSON.stringify({url:String(o.url),key:String(o.key),names:(o.names||[]).map(String).slice(0,6)}))}catch(e){}
 history.replaceState(null,'',location.pathname+location.search)})();
const CFG=(()=>{try{return JSON.parse(localStorage.getItem('wk_cfg'))}catch(e){return null}})();
const MODE=CFG&&CFG.url&&CFG.key?'sheet':'demo';
const PFX=MODE==='demo'?'wk_demo_':'wk_';
const ls={get(k,d){try{const v=localStorage.getItem(PFX+k);return v==null?d:JSON.parse(v)}catch(e){return d}},set(k,v){try{localStorage.setItem(PFX+k,JSON.stringify(v))}catch(e){}}};
const NAMES=MODE==='sheet'&&CFG.names&&CFG.names.length?CFG.names:['Jules','Theo'];
const PACK=JSON.parse(document.getElementById('data').textContent);const RECIPES=PACK.recipes||{},DEMO=PACK.demo;
const DAY=86400000,STEP=15*60000;
/* The household's menu (../menu.json, built from menu-dates.json) is the current word on which night each dinner is.
   With a connected sheet, a dinner whose recipe is on that menu within two weeks of the sheet's date takes the menu's date,
   so a dinner moved on the calendar and the mirror moves here too. The demo household keeps its own dates. */
let MENU=null;
const menuDate=(slug,dd)=>{if(!MENU||!slug||MODE!=='sheet')return null;let best=null;
 for(const k in MENU.days){if(!String(MENU.days[k].url||'').replace(/\/$/,'').endsWith('/'+slug))continue;const t=new Date(k+'T12:00:00');
  if(dd&&Math.abs(t-dd)>15*DAY)continue;if(!best||(dd&&Math.abs(t-dd)<Math.abs(best-dd)))best=t}
 return best};
const DOW=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'],DOWL=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'],MON3=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const ymd=d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
const label=d=>`${MON3[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`,short=d=>`${DOW[d.getDay()]} ${MON3[d.getMonth()]} ${d.getDate()}`;
const cap3=s=>s.slice(0,1).toUpperCase()+s.slice(1,3).toLowerCase();
const parseWeek=s=>{const m=String(s||'').match(/([A-Za-z]{3})[a-z]*\.?\s+(\d{1,2}),?\s+(\d{4})/);if(!m)return null;const mi=MON3.indexOf(cap3(m[1]));return mi<0?null:new Date(+m[3],mi,+m[2])};
const $=s=>document.querySelector(s);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const isT=v=>v===true||String(v).toUpperCase()==='TRUE';
const nap=ms=>new Promise(r=>setTimeout(r,ms));
const fmtT=t=>{const d=new Date(t);let h=d.getHours(),m=d.getMinutes();const ap=h<12?'AM':'PM';h=h%12||12;return `${DOW[d.getDay()]} ${h}${m?':'+String(m).padStart(2,'0'):''} ${ap}`};
const HOOK={render(){},toast(){},onPartner(){},onWeek(){},onTick(){}};
let D={week:'',batch:'',dinners:[],snap:{}},MON=0,T0=0,MAXS=576;
const S={tabs:{},live:false,err:'',at:null,who:NAMES.includes(ls.get('who',''))?ls.get('who'):NAMES[0],tset:null,view:null,prepIdx:(()=>{try{const v=sessionStorage.getItem('kl_pi');sessionStorage.removeItem('kl_pi');return v==null?null:+v}catch(e){return null}})(),cookStep:0,filter:'all',timer:null,pending:new Set,say:'',focus:null};
let dict=null,tts=null,micFor=null,voiceOn=false;
function setWeek(mon){const y=mon.getFullYear(),mo=mon.getMonth(),d=mon.getDate();MON=new Date(y,mo,d).getTime();T0=new Date(y,mo,d-2).getTime();MAXS=Math.round((new Date(y,mo,d+4).getTime()-T0)/STEP);HOOK.onWeek()}
const now=()=>S.tset!=null?T0+S.tset*STEP:Date.now();
const dinnerDate=d=>{const [y,m,dd]=d.date.split('-').map(Number);return new Date(y,m-1,dd)};
const dayIdx=t=>{const d=new Date(t);return D.dinners.findIndex(x=>{const a=dinnerDate(x);return a.getFullYear()==d.getFullYear()&&a.getMonth()==d.getMonth()&&a.getDate()==d.getDate()})};
const dt=(i,h)=>Math.round((MON+i*DAY+h*3600000-T0)/STEP),S6=h=>dt(-1,h);
const dD=(i,h)=>{const x=D.dinners[i];return x?Math.round((dinnerDate(x).getTime()+h*3600000-T0)/STEP):dt(i,h)};
const dname=i=>D.dinners[i]?DOWL[dinnerDate(D.dinners[i]).getDay()]:'';
/* ---------- sheet tables ---------- */
function tbl(name){const v=S.tabs[name]||[[]];const head=v[0]||[];const rows=[];for(let i=1;i<v.length;i++){const c=v[i]||[];if(String(c[0]||'')!==D.week)continue;rows.push({r:i+1,c,g:h=>c[head.indexOf(h)]??''})}return{head,rows,ix:h=>head.indexOf(h)}}
const dinRow=i=>{const t=tbl('Dinners');return t.rows.find(r=>r.g('Dinner')===D.dinners[i]?.name)||t.rows[i]};
const cooked=i=>{const r=dinRow(i);return !!r&&isT(r.g('Cooked'))};
const moved=i=>{const r=dinRow(i);return !!r&&/meat (?:moved|in) (?:to )?(?:the )?fridge/i.test(r.g('Notes'))};
const frozen=i=>{const r=dinRow(i);return !!r&&/freez/i.test(r.g('Meat is in'))&&!moved(i)};
/* ---------- orders: the household's AI fills carts; people check out and unpack ---------- */
function orders(){const g=tbl('Groceries'),o=tbl('Orders');const stores=[];
 for(const r of g.rows){const s=r.g('Store')||'Other';if(!stores.includes(s))stores.push(s)}
 const list=stores.filter(s=>!/^other$/i.test(s)).map(s=>{const row=o.rows.find(r=>r.g('Store')===s)||null;
  return{store:s,row,items:g.rows.filter(r=>(r.g('Store')||'Other')===s),total:row?row.g('Total'):'',pay:row?row.g('Pay with'):'',why:row?row.g('Why this card'):'',
   delivery:row?row.g('Delivery'):'',link:row&&/^https:\/\//.test(row.g('Cart link'))?row.g('Cart link'):'',tracked:!!row&&o.ix('Checked out')>=0,
   done:row?isT(row.g('Checked out')):true,by:row?row.g('Checked out by'):''}});
 return{list,pantry:g.rows.filter(r=>/^other$/i.test(r.g('Store')||'Other'))}}
const gotIt=r=>isT(r.g('Got it'));
/* ---------- mode from time + data ---------- */
function autoMode(t){const d=new Date(t),h=d.getHours()+d.getMinutes()/60;const sun=MON-DAY;
 if(t<sun+11*3600000)return{mode:'shop'};if(t<MON)return{mode:'prep'};
 const i=dayIdx(t);if(i<0)return{mode:'done'};
 if(h<15)return{mode:'glance',day:i};
 const late=h>=19.5||(h>=17&&cooked(i));
 if(!late)return{mode:'cook',day:i};
 return i<D.dinners.length-1?{mode:'pull',day:i}:{mode:'done'}}
const cur=()=>S.view||autoMode(now());
function jumps(){const n=D.dinners.length,J=[['Now',null],['Orders',S6(9)],['Prep day',S6(13)]];
 if(n){J.push([dname(0).slice(0,3)+' dinner',dD(0,17.75)]);if(n>1)J.push([dname(0).slice(0,3)+' night',dD(0,19.75)]);if(n>2)J.push([dname(2).slice(0,3)+' dinner',dD(2,17.75)]);J.push(['Week done',dD(n-1,20)])}
 return J}
/* ---------- demo household: an in-page store ---------- */
let STORE=null;const saveStore=()=>ls.set('store',{week:D.week,tabs:STORE});
function demoMonday(){const d=new Date(),w=d.getDay();const m=new Date(d.getFullYear(),d.getMonth(),d.getDate()-((w+6)%7));return w>=1&&w<=4?m:new Date(m.getFullYear(),m.getMonth(),m.getDate()+7)}
function demoBoot(){const om=parseWeek(DEMO.week),nm=demoMonday(),wk=label(nm);
 const shift=s=>{const [y,mo,dd]=s.split('-').map(Number);const off=Math.round((new Date(y,mo-1,dd)-om)/DAY);return new Date(nm.getFullYear(),nm.getMonth(),nm.getDate()+off)};
 const dinners=DEMO.dinners.map(x=>({...x,date:ymd(shift(x.date))}));
 const snap=JSON.parse(JSON.stringify(DEMO.snap));for(const t in snap)snap[t].forEach((r,i)=>{if(i&&r[0]===DEMO.week)r[0]=wk});
 const dh=snap.Dinners[0],di=dh.indexOf('Date'),ni=dh.indexOf('Dinner');snap.Dinners.slice(1).forEach(r=>{const x=dinners.find(z=>z.name===r[ni]);if(x)r[di]=short(dinnerDate(x))});
 D={week:wk,batch:DEMO.batch,dinners,snap};setWeek(nm);
 const st=ls.get('store',null);STORE=st&&st.week===wk?st.tabs:JSON.parse(JSON.stringify(snap));saveStore()}
function demoReset(){try{Object.keys(localStorage).filter(k=>k.startsWith('wk_demo_')).forEach(k=>localStorage.removeItem(k))}catch(e){}location.reload()}
/* ---------- the household's own sheet, through its Apps Script web app ---------- */
async function api(body){let r;
 if(body)r=await fetch(CFG.url,{method:'POST',body:JSON.stringify({...body,key:CFG.key}),redirect:'follow'});
 else r=await fetch(CFG.url+(CFG.url.includes('?')?'&':'?')+'action=read&key='+encodeURIComponent(CFG.key),{redirect:'follow'});
 if(!r.ok)throw{code:'http',message:`The sheet did not answer (${r.status})`};
 let j;try{j=await r.json()}catch(e){throw{code:'notjson',message:'That address did not answer like the kitchen script. Check it ends in /exec and is deployed for Anyone.'}}
 if(!j.ok)throw{code:j.error||'error',message:j.message||''};return j}
function buildFromSheet(){const din=S.tabs.Dinners||[];const h=din[0]||[];const ci=h.indexOf('Date'),ni=h.indexOf('Dinner'),ui=h.indexOf('Recipe page'),bi=h.indexOf('Batch');
 const weeks=[...new Set(din.slice(1).map(r=>r[0]).filter(Boolean))].map(w=>[w,parseWeek(w)]).filter(x=>x[1]);
 if(!weeks.length)throw{code:'empty',message:'No weeks found in the Dinners tab yet'};
 const lim=Date.now()+2*DAY;const pick=weeks.filter(x=>x[1].getTime()<=lim).sort((a,b)=>b[1]-a[1])[0]||weeks.sort((a,b)=>a[1]-b[1])[0];
 const [wk,mon]=pick;const rows=din.slice(1).filter(r=>r[0]===wk);
 const dinners=rows.map(r=>{const url=String(r[ui]||'');const slug=(url.match(/([^\/?#]+)\/?(?:[?#].*)?$/)||[])[1]||'';const R=RECIPES[slug]||{};
  const dm=String(r[ci]||'').match(/([A-Za-z]{3})[a-z]*\.?\s+(\d{1,2})\s*$/);let dd=null;
  if(dm){dd=new Date(mon.getFullYear(),MON3.indexOf(cap3(dm[1])),+dm[2]);if(dd<new Date(mon.getFullYear(),mon.getMonth(),mon.getDate()-14))dd.setFullYear(dd.getFullYear()+1)}
  {const md=menuDate(slug,dd);if(md)dd=new Date(md.getFullYear(),md.getMonth(),md.getDate())}
  return{date:dd?ymd(dd):'',slug,name:String(r[ni]||R.name||''),url:/^https:\/\//.test(url)?url:(R.url||''),desc:R.desc||'',parts:R.parts||[],steps:R.steps||[],kcal:R.kcal,pro:R.pro,bkcal:R.bkcal,bpro:R.bpro,boost:R.boost||'',photo:R.photo||'',thumb:R.thumb||''}}).filter(x=>x.date);
 const changed=wk!==D.week;D.week=wk;D.batch=String((rows[0]||[])[bi]||'').replace(/^Batch\s*\d+\s*[:·-]\s*/,'')||'This week';D.dinners=dinners;
 const bk='base_'+wk;let base=ls.get(bk,null);
 if(!base){base={};for(const t of ['Dinners','Prep day','Groceries','Orders']){const v=S.tabs[t]||[[]];const hh=v[0]||[];const clr=hh.map((x,i)=>/^(Got it|Done|Cooked|Checked out)$/.test(x)?i:-1).filter(i=>i>=0),clb=hh.map((x,i)=>/ by$/.test(x)?i:-1).filter(i=>i>=0);
  base[t]=[hh,...v.slice(1).filter(r=>r[0]===wk).map(r=>r.map((c,i)=>clr.includes(i)?'FALSE':clb.includes(i)?'':c))]}ls.set(bk,base)}
 D.snap=base;if(changed)setWeek(mon)}
async function load(manual){
 try{if(MODE==='demo'){S.tabs=JSON.parse(JSON.stringify(STORE))}
  else{const j=await api();S.tabs=j.tabs||{};S.tts=!!j.tts;S.chef=!!j.chef;S.wake=j.wake||null;buildFromSheet()}
  S.live=true;S.err='';S.at=Date.now()}
 catch(e){S.live=false;S.err=errText(e)}
 if(manual)HOOK.toast(S.live?'Sheet refreshed':S.err);HOOK.render()}
function errText(e){const c=e&&e.code;const m={bad_key:'The key does not match. Open Sheet settings and paste it again.',no_key:'Run setKey in the sheet’s Apps Script, then paste the key here.',not_allowed:'That column is not one this page may change.',bad_tab:'That tab is not in the sheet.',bad_row:'That row is not in the sheet any more.'}[c];
 if(m)return m;if(e&&e.message)return e.message;if(e instanceof TypeError)return 'Could not reach the sheet. Check the web app address and that it is deployed for Anyone.';return 'Could not read the sheet'}
async function setCells(tab,row,keyCols,edits,label){
 if(!S.live){HOOK.toast(MODE==='demo'?'One moment':'Read-only right now: the sheet is not reachable');return false}
 const id=tab+row.r;if(S.pending.has(id))return false;S.pending.add(id);HOOK.render();
 try{if(MODE==='demo'){await nap(80);const tr=STORE[tab][row.r-1];if(!tr||keyCols.some(k=>String(tr[k]??'')!==String(row.c[k]??''))){HOOK.toast('That row moved. Refreshing first.');await load();return false}for(const [c,v] of edits){while(tr.length<=c)tr.push('');tr[c]=v}saveStore()}
  else await api({action:'write',tab,row:row.r,check:keyCols.map(k=>[k,String(row.c[k]??'')]),edits});
  for(const [col,val] of edits)row.c[col]=val;
  const h=ls.get('hist',[]);h.unshift({t:Date.now(),who:S.who,label});ls.set('hist',h.slice(0,60));HOOK.onTick({tab,row,label,who:S.who});
  return true}
 catch(e){if(e&&e.code==='moved'){HOOK.toast('That row moved in the sheet. Refreshing first.');await load()}else HOOK.toast('Not saved: '+errText(e));return false}
 finally{S.pending.delete(id);HOOK.render()}}
async function tick(tab,row,tickH,byH,label){const t=tbl(tab),ti=t.ix(tickH),bi=t.ix(byH);if(ti<0)return false;const on=!isT(row.c[ti]);
 const edits=[[ti,MODE==='demo'?on:on]];if(bi>=0)edits.push([bi,on?S.who:'']);
 const keys=[0,1,2,3].filter(k=>k<t.head.length&&k!==ti&&k!==bi);return setCells(tab,row,keys,edits,(on?'':'Unticked ')+label)}
async function markMoved(i){const r=dinRow(i),t=tbl('Dinners'),ni=t.ix('Notes');if(!r||ni<0)return false;const old=String(r.c[ni]||'');
 return setCells('Dinners',r,[t.ix('Date'),t.ix('Dinner')].filter(x=>x>=0),[[ni,(old?old+' · ':'')+`Meat moved to fridge (${S.who}, ${fmtT(Date.now())})`]],'Moved meat for '+D.dinners[i].name)}
/* ---------- what changed ---------- */
function diff(){const out=[];const spec={Orders:{k:['Store'],t:'Checked out',b:'Checked out by',lab:r=>r.g('Store'),verb:'Checked out'},Groceries:{k:['Item'],t:'Got it',b:'Got by',lab:r=>r.g('Item'),verb:'Unpacked'},'Prep day':{k:['Stage','Step'],t:'Done',b:'Done by',lab:r=>r.g('Step'),verb:'Done'},Dinners:{k:['Date'],t:'Cooked',b:'Cooked by',lab:r=>r.g('Dinner'),verb:'Cooked'}};
 for(const tb in spec){const sp=spec[tb],live=tbl(tb);const base=D.snap[tb];if(!base||!base[0])continue;const bh=base[0];const key=c=>sp.k.map(h=>c[bh.indexOf(h)]).join('|');const bmap=new Map(base.slice(1).map(c=>[key(c),c]));
  for(const r of live.rows){const kk=sp.k.map(h=>r.g(h)).join('|'),b=bmap.get(kk);if(sp.lab(r)==='Note')continue;
   if(!b){out.push({tab:tb,id:tb+'+'+kk,who:'',text:`Added: ${sp.lab(r)}`});continue}bmap.delete(kk);
   if(isT(r.g(sp.t)))out.push({tab:tb,id:tb+'✓'+kk,who:String(r.g(sp.b)||''),text:`${sp.verb}: ${sp.lab(r)}`});
   live.head.forEach((h,ci)=>{if([sp.t,sp.b,'Week of'].includes(h))return;const bi2=bh.indexOf(h);if(bi2<0)return;const bv=String(b[bi2]??''),lv=String(r.c[ci]??'');if(bv!==lv)out.push({tab:tb,id:tb+'~'+kk+h+lv,who:'',text:h==='Notes'?`Note on ${sp.lab(r)}: “${lv}”`:`${sp.lab(r)}: ${h} changed from “${bv||'blank'}” to “${lv||'blank'}”`})})}
  for(const [kk,c] of bmap)if(c[bh.indexOf('Step')]!=='Note')out.push({tab:tb,id:tb+'-'+kk,who:'',text:`Removed: ${kk.split('|').pop()}`})}
 return out}
/* ---------- asking ---------- */
const DAYS={monday:'mon',mon:'mon',tuesday:'tue',tue:'tue',wednesday:'wed',wed:'wed',thursday:'thu',thu:'thu',friday:'fri',fri:'fri',saturday:'sat',sunday:'sun'};
const dayOfName=k=>D.dinners.findIndex(x=>DOWL[dinnerDate(x).getDay()].toLowerCase().startsWith(k));
function route(raw){const s=raw.toLowerCase().trim();const who=NAMES.find(n=>s.includes(n.toLowerCase()))||(/\b(me|i|my)\b/.test(s)?S.who:null);
 let day=null;for(const k in DAYS)if(new RegExp('\\b'+k+'\\b').test(s)){const x=dayOfName(DAYS[k]);if(x>=0)day=x}
 const ti=dayIdx(now());if(/tomorrow/.test(s))day=ti>=0?ti+1:0;if(/tonight|today/.test(s))day=ti>=0?ti:0;const LD=Math.max(0,D.dinners.length-1);if(day!=null&&day>LD)day=LD;
 if(/chang|what('s| is) new|did|updated|ticked|who /.test(s)&&!/what('s| is) for/.test(s))return{mode:'changes',person:who};
 if(/\b(live|now|reset|back to now)\b/.test(s))return{live:true};
 if(/order|cart|check ?out|deliver|shop|buy|grocer|store|unpack|missing|left to get/.test(s))return{mode:'shop'};
 if(/prep|sunday|kits?\b|batch/.test(s))return{mode:'prep'};
 if(/thaw|freezer|pull|move .*meat/.test(s)){const pd=/tomorrow|tonight|today/.test(s)||day==null?ti:day-1;return{mode:'pull',day:Math.max(0,Math.min(Math.max(0,LD-1),pd))}}
 if(/cook|dinner|recipe|make|eat|supper|what('s| is) for/.test(s)||day!=null)return{mode:'cook',day:day??Math.max(0,ti)};
 if(/done|recap|week/.test(s))return{mode:'done'};return null}
function apply(r){S.say='';if(r.live){S.view=null;S.tset=null;HOOK.render();return}
 const t={shop:S6(9),prep:S6(13),done:dD(D.dinners.length-1,20)}[r.mode];
 if(r.mode==='cook'){S.cookStep=0;S.tset=dD(r.day,17.75)}else if(r.mode==='pull')S.tset=dD(r.day,19.75);else if(t!=null)S.tset=t;
 if(r.mode==='changes')S.filter=r.person||'all';
 S.view=r.mode==='changes'?{mode:'changes'}:null;HOOK.render()}
function ask(text){if(!text.trim())return;const r=route(text);if(r){apply(r);return}
 S.say=`Try “what's left to unpack”, “prep day”, “cook ${dname(Math.min(2,D.dinners.length-1))||'Wednesday'}”, “move the meat” or “what did ${NAMES[1]||NAMES[0]} change”.`;HOOK.render()}
/* ---------- timer ---------- */
function startTimer(m){S.timer={end:Date.now()+m*60000,total:m*60000,done:false};HOOK.render()}
setInterval(()=>{if(!S.timer||S.timer.done)return;if(Date.now()>=S.timer.end){S.timer.done=true;HOOK.toast('Timer done');if(tts&&voiceOn)tts.speak('Timer done.')}},1000);
/* ---------- voice, from the browser itself ---------- */
(()=>{const SR=window.SpeechRecognition||window.webkitSpeechRecognition;
 if(SR){const rec=new SR();rec.lang=navigator.language||'en-US';rec.interimResults=true;const h={p(){},f(){},s(){}};
  rec.onresult=e=>{let t='',fin=false;for(let i=e.resultIndex;i<e.results.length;i++){t+=e.results[i][0].transcript;if(e.results[i].isFinal)fin=true}(fin?h.f:h.p)({text:t.trim()})};
  rec.onstart=()=>h.s({state:'listening'});rec.onend=()=>h.s({state:'idle'});rec.onerror=e=>{if(e.error==='not-allowed'||e.error==='service-not-allowed')HOOK.toast('The microphone is off for this page')};
  dict={start(){rec.continuous=micFor==='cook';try{rec.start()}catch(e){}return Promise.resolve()},stop(){try{rec.stop()}catch(e){}return Promise.resolve()},onPartial:f=>h.p=f,onFinal:f=>h.f=f,onState:f=>h.s=f}}
 if('speechSynthesis' in window)tts={speak:t=>new Promise(res=>{speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(t);u.onend=u.onerror=()=>res();speechSynthesis.speak(u)})}})();
/* ---------- demo partner: ticks arrive on their own ---------- */
const OTHER=()=>NAMES.find(n=>n!==S.who)||NAMES[0];
const PART={on:true,last:Date.now()};
async function partnerTick(force){if(MODE!=='demo'||(!PART.on&&!force)||S.pending.size)return null;const m=cur().mode,who=OTHER();
 const pick=(tab,tickH,byH,skip)=>{const t=STORE[tab];if(!t)return null;const h=t[0],ti=h.indexOf(tickH),bi=h.indexOf(byH);const rows=t.map((c,i)=>[c,i]).slice(1).filter(([c])=>c[0]===D.week&&!isT(c[ti])&&!(skip&&skip(c,h)));if(!rows.length)return null;const [c,i]=rows[Math.floor(Math.random()*rows.length)];c[ti]=true;c[bi]=who;return{c,h,r:i+1,tab}};
 let p=null,msg='';
 if(m==='prep'){p=pick('Prep day','Done','Done by',(c,h)=>c[h.indexOf('Step')]==='Note');if(p)msg=`${who} finished “${p.c[p.h.indexOf('Step')]}”`}
 if(!p&&(m==='shop'||m==='changes'||force)){p=pick('Groceries','Got it','Got by',(c,h)=>{const o=STORE.Orders,s=c[h.indexOf('Store')];const or=o&&o.find(x=>x[0]===D.week&&x[1]===s);return !!or&&!isT(or[o[0].indexOf('Checked out')])});if(p)msg=`${who} unpacked the ${String(p.c[p.h.indexOf('Item')]).toLowerCase()}`}
 if(!p)return null;saveStore();await load();HOOK.onPartner({who,msg,tab:p.tab,r:p.r});return p}
setInterval(()=>{if(MODE==='demo'&&!window.TOUR_ON&&Date.now()-PART.last>16000){PART.last=Date.now();partnerTick()}},2000);
/* ---------- settings ---------- */
function cfgLink(){if(!CFG)return '';const s=btoa(unescape(encodeURIComponent(JSON.stringify(CFG)))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');return location.origin+location.pathname+'#k='+s}
function saveCfg(url,key,names){url=url.trim();key=key.trim();if(!/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(url))return 'The address should look like https://script.google.com/macros/s/…/exec';if(!key)return 'Paste the key from setKey';
 const n=names.split(',').map(x=>x.trim()).filter(Boolean).slice(0,6);localStorage.setItem('wk_cfg',JSON.stringify({url,key,names:n.length?n:['Me']}));location.reload();return ''}
function useDemo(){localStorage.removeItem('wk_cfg');location.reload()}
async function bootData(){if(MODE==='demo'){demoBoot();await load()}else{fetch('../menu.json',{cache:'no-cache'}).then(r=>r.ok?r.json():null).then(j=>{if(j&&j.days){MENU=j;load()}}).catch(()=>{});await load();if(MODE==='sheet')setInterval(()=>{if(!document.hidden&&!S.pending.size)load()},60000)}}

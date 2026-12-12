# Builds kitchen/index.html (flat Kitchen Live) from page.html + core.js + flat.js + tour.js.
import json, re, hashlib, time, os, sys
K = os.path.dirname(os.path.abspath(__file__)); R = os.path.dirname(K)
rd = lambda f: open(os.path.join(K, f)).read()
p = rd('page.html'); core = rd('core.js'); flat = rd('flat.js'); tour = rd('tour.js'); live = rd('live.js')
def rep(s, a, b, cnt=1):
    assert a in s, ('missing', a[:90]); return s.replace(a, b, cnt)

# ---------- refined look: quiet palette, serif display, no emoji ----------
p = rep(p, 'family=Unbounded:wght@500;700&family=Manrope:wght@400;600;800', 'family=Instrument+Serif:ital@0;1&family=Inter:wght@400;500;600')
p = p.replace('Unbounded', "'Instrument Serif'").replace('Manrope', 'Inter')
p = rep(p, '--gold:light-dark(#b7791f,#f4b942);--tom:light-dark(#d9381c,#ff5a36);--bas:light-dark(#1f8a4c,#5ccf8a);--ice:light-dark(#1f78b8,#7cc8ff);--teal:light-dark(#0d7680,#4fc3cf)',
          '--gold:light-dark(#8a6a2f,#d8b878);--tom:light-dark(#9a4a36,#d99a84);--bas:light-dark(#4d6b55,#a9c4ae);--ice:light-dark(#4a6680,#a8c0d6);--teal:light-dark(#3f6b6e,#9cc3c4)')
p = rep(p, '--bg:light-dark(#ffffff,#120f0d)', '--bg:light-dark(#fbfaf7,#0e0d0c)')
DEPTH = '''
.depth{position:fixed;inset:0;width:100vw;height:100vh;z-index:-1;pointer-events:none;opacity:0;transition:opacity 1.6s ease}
.has3d .depth{opacity:1}
.has3d .aura{opacity:.55}
.has3d .panel,.has3d .ask{background:color-mix(in srgb,var(--pan) 80%,transparent);-webkit-backdrop-filter:blur(14px) saturate(1.1);backdrop-filter:blur(14px) saturate(1.1)}
@media (prefers-reduced-motion:reduce){.depth{display:none}}
'''
REFINED = '''
/* refined: restrained colour, serif display, quiet motion */
h1,h2,h3,.disp{font-weight:400;letter-spacing:-.01em;line-height:1.08}
h1{font-size:clamp(34px,5vw,56px)}
button{font-weight:500;border-radius:999px;transition:border-color .5s,background .5s,color .5s}
button.pri{color:light-dark(#fbfaf7,#0e0d0c)}
.panel{border-radius:18px}
.nm{font-weight:500}.g{font-weight:600}
.aura{opacity:.55;transition:background 1.6s ease}
.order dl{margin:6px 0 4px;display:grid;gap:8px}.order dl div{display:flex;gap:12px;align-items:baseline}
.order dt{font-size:12px;letter-spacing:.12em;text-transform:uppercase;color:var(--mut);width:84px;flex:none}.order dd{margin:0}
.order dd span{display:block;font-size:14px;color:var(--mut)}
.it.ro{cursor:default;opacity:.8}
.lede{color:var(--mut);max-width:62ch;margin:0 0 18px}
'''
WORLD = '''
/* world: the page inside a 3D kitchen (world.js). Nothing scrolls anywhere. */
html,body{scrollbar-width:none}::-webkit-scrollbar{display:none}
.wgl{position:fixed;left:0;top:var(--hud,0px);width:100vw;height:var(--vh,100vh);z-index:0;display:block}
.css3{position:fixed!important;left:0;top:var(--hud,0px);right:auto;bottom:auto;z-index:1;pointer-events:none;overflow:hidden}
html.world,html.world body{overflow:hidden;height:100%;overscroll-behavior:none;touch-action:none}
.world .aura{display:none}
.world .wrap{position:fixed;top:0;left:0;right:0;z-index:3;max-width:none;padding:10px max(3vw,16px) 8px;padding-top:max(10px,env(safe-area-inset-top));background:color-mix(in srgb,var(--bg) 80%,transparent);-webkit-backdrop-filter:blur(18px) saturate(1.1);backdrop-filter:blur(18px) saturate(1.1);border-bottom:1px solid color-mix(in srgb,var(--edge) 70%,transparent);touch-action:manipulation}
.world .wrap>*{max-width:1240px;margin-left:auto;margin-right:auto}
.world .ask{margin:8px auto 6px;padding:4px}.world .ask input{min-height:38px}.world .ask button{min-height:38px}
.world .rib{margin-top:20px}.world .jumps{margin:4px auto 0}
.world .say{margin:0 auto 6px}
.screen>*{zoom:var(--z,1)}
.screen{pointer-events:auto;overflow:hidden;touch-action:none;padding:24px 28px 30px;border-radius:24px;background:color-mix(in srgb,var(--bg) 93%,transparent);border:1px solid var(--edge);box-shadow:0 40px 100px -20px rgba(0,0,0,.35)}
.screen .head{margin-bottom:16px}.screen .head h1{font-size:clamp(30px,3.2vw,48px)}
.screen .foot{margin-top:22px}
.wlabels{position:fixed;inset:0;z-index:2;pointer-events:none;opacity:0;transition:opacity .45s ease}
.wlabels.on{opacity:1}
.wlab{position:absolute;left:0;top:0;pointer-events:none;display:flex;flex-direction:column;align-items:flex-start;gap:2px;min-height:0;padding:8px 13px 9px;border-radius:14px;background:color-mix(in srgb,var(--bg) 88%,transparent);-webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px);border:1px solid var(--edge);color:var(--ink);text-align:left;white-space:nowrap;box-shadow:0 10px 28px -12px rgba(0,0,0,.45);touch-action:manipulation}
.wlabels.on .wlab{pointer-events:auto}
.wlab b{font-family:'Instrument Serif',serif;font-weight:400;font-size:22px;line-height:1.05;letter-spacing:-.005em}
.wlab .sl{font-size:12px;color:var(--mut)}.wlab .sn{font-size:12px}.wlab .sn:empty{display:none}
.wlab:hover{border-color:var(--acc)}.wlab.here{border-color:var(--acc)}.wlab.here b{color:var(--acc)}
.wlabels.st .wlab.here{display:none}
.wbtns{display:inline-flex;gap:6px}.wbtns button,.top>#vset,.top>.hf{min-height:38px;padding:6px 14px}
.wbtns button[aria-pressed=true]{border-color:var(--acc);color:var(--acc)}
.hf{display:inline-flex;align-items:center;gap:8px}.hf i{width:9px;height:9px;border-radius:50%;background:var(--mut)}
.hf[data-state=wait] i{background:var(--bas)}.hf[data-state=awake]{border-color:var(--tom)}.hf[data-state=awake] i{background:var(--tom);animation:pulse 1.2s infinite}
.hf[data-state=speaking] i{background:var(--acc);animation:pulse 1.2s infinite}
.hf[data-state=thinking] i{background:var(--acc);animation:pulse .7s infinite}
#vdlg select{max-width:100%}
/* phone: a compact glass bar on top, the week's jumps along the bottom, the screen edge to edge */
.phone .wrap{padding:6px 10px 6px;padding-top:max(6px,env(safe-area-inset-top))}
.phone .top{flex-wrap:wrap;gap:6px;row-gap:6px}
.phone .top .mark{font-size:18px}
.phone #conn>span{display:none}.phone #conn{padding:6px 8px}
.phone .seg button{min-height:32px;padding:4px 10px;font-size:13px}
.phone .wbtns button,.phone .top>#vset,.phone .top>.hf{min-height:32px;padding:4px 10px;font-size:13px}
.phone .ask{margin:6px 0 2px;padding:3px}.phone .ask input{min-height:34px;font-size:16px}.phone .ask button{min-height:34px}
.phone .rib{display:none}
.phone .say{margin:2px 0 4px;font-size:14px}
.phone #jumps{position:fixed;left:0;right:0;bottom:0;z-index:3;margin:0;max-width:none;display:flex;flex-wrap:nowrap;justify-content:flex-start;overflow-x:auto;gap:6px;padding:8px 10px;padding-bottom:max(8px,env(safe-area-inset-bottom));background:color-mix(in srgb,var(--bg) 84%,transparent);-webkit-backdrop-filter:blur(18px);backdrop-filter:blur(18px);border-top:1px solid color-mix(in srgb,var(--edge) 70%,transparent);touch-action:pan-x}
.phone #jumps>*{flex:none;min-height:36px}
.phone .tour{bottom:calc(var(--bot,0px) + 10px)}
.phone .screen{padding:16px 14px 20px;border-radius:18px}
.phone .screen .head h1{font-size:28px}
/* phone cook and prep: everything on one screen, no dragging; world.js lowers --fit until it fits */
.phone body[data-mode=cook] #foot,.phone body[data-mode=prep] #foot,.phone body[data-mode=prep] .big>aside{display:none}
.phone body[data-mode=cook] .screen .head,.phone body[data-mode=prep] .screen .head{margin-bottom:8px;gap:6px}
.phone body[data-mode=cook] .screen .head h1,.phone body[data-mode=prep] .screen .head h1{font-size:calc(24px * var(--fit,1));flex-basis:auto}
.phone body[data-mode=cook] .screen .head p,.phone body[data-mode=prep] .screen .head p{font-size:13px;margin-top:2px}
.phone body[data-mode=cook] .cthumb{width:38px;height:38px;border-radius:10px}
.phone .screen .panel{padding:14px}
.phone .screen .note{font-size:14px;padding:8px 12px;margin-bottom:8px}
.phone .screen .kit{gap:6px;margin-bottom:10px}
.phone .screen .bub{padding:4px 12px 4px 4px;gap:8px}.phone .screen .bub b{width:28px;height:28px;font-size:13px}
.phone .screen .bub.hot{transform:none}
.phone .screen .cookstep{font-size:calc(26px * var(--fit,1));margin:2px 0}
.phone .screen .ctl{gap:6px;margin-top:12px}.phone .screen .ctl button{min-height:40px;padding:6px 12px;font-size:14px}
.phone .screen .panel:not(.last)>.nut{display:none}.phone .screen .nut{margin-top:10px;gap:14px}.phone .screen .nut b{font-size:18px}
.phone .screen .timer svg{width:56px;height:56px}
.phone .screen .track{margin-bottom:10px}
.phone .screen .step h2{font-size:calc(24px * var(--fit,1));margin:4px 0 8px}
.phone .screen .step .det{font-size:calc(16px * var(--fit,1))}
/* cook and prep on a bigger screen: the same fitting, from the usual sizes */
html.world body[data-mode=cook] #foot,html.world body[data-mode=prep] #foot{display:none}
html.world:not(.phone) body[data-mode=cook] .screen .head h1,html.world:not(.phone) body[data-mode=prep] .screen .head h1{font-size:calc(clamp(26px,2.8vw,42px) * var(--fit,1))}
html.world:not(.phone) .screen .cookstep{font-size:calc(clamp(24px,3vw,36px) * var(--fit,1))}
html.world:not(.phone) .screen .step h2{font-size:calc(clamp(24px,3vw,36px) * var(--fit,1))}
html.world:not(.phone) .screen .step .det{font-size:calc(clamp(16px,1.5vw,19px) * var(--fit,1))}
.phone .wlab{padding:6px 10px 7px;border-radius:12px}.phone .wlab b{font-size:18px}.phone .wlab .sl,.phone .wlab .sn{display:none}
'''
p = rep(p, '</style>', rd('demo.css') + REFINED + DEPTH + WORLD + '</style>')
p = p.replace('🎙', 'Speak')
p = rep(p, '</head>', '<script type="importmap">{"imports":{"three":"https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.min.js","three/addons/":"https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/"}}</script>\n</head>')
p = rep(p, "Ask: “what did Theo change”, “what's left to buy”, “cook Wednesday”", "Ask: “what's left to unpack”, “prep day”, “cook Wednesday”")
p = rep(p, '<p class="foot" id="foot"></p>', '<p class="foot" id="foot"></p>\n<div class="tour" id="tour" role="region" aria-label="Guided tour" hidden></div>')

# ---------- flat view script edits ----------
f = flat
f = rep(f, "const nD=D.dinners.length,J=[['Live',null],['Shopping',S6(9)],['Prep day',S6(13)]];if(nD){J.push([dname(0).slice(0,3)+' dinner',dD(0,17.75)]);if(nD>1)J.push([dname(0).slice(0,3)+' pull',dD(0,19.75)]);if(nD>2)J.push([dname(2).slice(0,3)+' dinner',dD(2,17.75)]);J.push(['Week done',dD(nD-1,20)])}", "const J=jumps();")
f = rep(f, "function render(){const m=cur();", "function render(){if(!D.dinners.length)return renderEmpty();const m=cur();")
f = rep(f, "c.querySelector('span').textContent=MODE==='demo'?'Demo household':S.live?`Live sheet · ${fmtT(S.at)}`:(S.err?S.err:'Connecting…');",
          "c.querySelector('span').textContent=MODE==='demo'?'Demo household':S.live?`Your sheet · ${fmtT(S.at)}`:(S.err?'Sheet not reachable':'Connecting…');")
# shop view -> orders
i0 = f.index('shop(){'); i1 = f.index('prep(){')
SHOP = r'''shop(){const O=orders(),L=O.list;const open=L.filter(o=>!o.done),items=L.filter(o=>o.done).flatMap(o=>o.items),un=items.filter(r=>!gotIt(r)).length;
 const ro=r=>`<div class="it ro"><span><span class="nm">${esc(r.g('Item'))}</span> <span class="g">${esc(r.g('Amount'))}</span><span class="sub">${esc(r.g('Brand and product')||r.g('Used in'))}</span></span></div>`;
 const card=o=>{const n=o.items.length,u=o.items.filter(gotIt).length,w=o.row&&S.pending.has('Orders'+o.row.r);
  return `<section class="panel lane order"><h3>${esc(o.store)}<small>${n} item${n===1?'':'s'}${o.total?' · '+esc(o.total):''}</small></h3>
  <dl>${o.pay?`<div><dt>Card</dt><dd>${esc(o.pay)}${o.why?`<span>${esc(o.why)}</span>`:''}</dd></div>`:''}${o.delivery?`<div><dt>Delivery</dt><dd>${esc(o.delivery)}</dd></div>`:''}</dl>
  ${o.tracked?`<div class="ctl"><button class="${o.done?'':'pri'}" data-order="${o.row.r}" ${w?'disabled':''} aria-pressed="${o.done}">${o.done?`Checked out${o.by?' by '+esc(o.by):''} ✓`:'I checked out'}</button>${o.link&&!o.done?`<a href="${esc(o.link)}" target="_blank" rel="noopener">Open the cart</a>`:''}</div>`:''}
  <div class="sec">${o.done?`Unpack · ${u} of ${n}`:'In the cart'}</div><div class="bar"><i style="width:${n?u/n*100:0}%"></i></div>
  ${o.items.filter(r=>!(S.miss&&gotIt(r))).map(r=>o.done?item('Groceries',r,'Got it','Got by',r.g('Item'),r.g('Amount'),r.g('Brand and product')||r.g('Used in')):ro(r)).join('')}</section>`};
 const pan=O.pantry.length?`<section class="panel lane"><h3>Already on hand<small>${O.pantry.length}</small></h3><div class="sm mut">Not ordered. Tick each one once you've checked it's in the kitchen.</div>${O.pantry.filter(r=>!(S.miss&&gotIt(r))).map(r=>item('Groceries',r,'Got it','Got by',r.g('Item'),r.g('Amount'),r.g('Used in'))).join('')}</section>`:'';
 const title=open.length?(open.length===1?`The ${open[0].store} cart is ready to check out`:`${open.length} carts are ready to check out`):un?`${un} thing${un===1?'':'s'} still to unpack`:'Everything is unpacked';
 return{title,sub:`${D.batch} · groceries for the week of ${D.week}`,
 x:`<button id="miss" aria-pressed="${S.miss}">${S.miss?'Show everything':'Only what is left'}</button>`,
 html:`<p class="lede">${open.length?'The carts are filled and the card for each store is picked. Check out each one, then tick it here.':'The orders are placed. As each delivery arrives, tick items as you put them away.'}</p><div class="grid3">${L.map(card).join('')}${pan}</div>`}},
'''
f = f[:i0] + SHOP + f[i1:]
f = rep(f, "grocery items aren't checked in yet. <a href=\"#\" data-go=\"shop\">See them</a>", "grocery items aren't unpacked yet. <a href=\"#\" data-go=\"shop\">See them</a>")
f = rep(f, "${['Groceries','Prep day','Dinners'].map(", "${['Orders','Groceries','Prep day','Dinners'].filter(tb=>S.tabs[tb]).map(")
f = rep(f, '🔊 Read it', 'Read aloud'); f = rep(f, "'🎙 Hands-free'", "'Hands-free'")
f = rep(f, "if(b.dataset.go){e.preventDefault();apply({mode:b.dataset.go,miss:true});return}", "if(b.dataset.go){e.preventDefault();S.miss=true;apply({mode:b.dataset.go});return}\n if(b.dataset.order){const row=tbl('Orders').rows.find(x=>x.r==b.dataset.order);if(row)await tick('Orders',row,'Checked out','Checked out by','Checked out '+row.g('Store'));return}")
f = rep(f, "case 'moved':{const i=cur().day,r=dinRow(i+1),t=tbl('Dinners'),ni=t.ix('Notes');if(!r||ni<0)break;const old=String(r.c[ni]||'');const d=new Date();await setCells('Dinners',r,[t.ix('Date'),t.ix('Dinner')],[[ni,(old?old+' · ':'')+`Meat moved to fridge (${S.who}, ${fmtT(d.getTime())})`]],'Moved meat for '+D.dinners[i+1].name);break}",
          "case 'moved':await markMoved(cur().day+1);break;\n  case 'reset':demoReset();break;case 'tourbtn':TOUR.on?tourStop():tourStart();break;case 'tnext':tourGo(TOUR.i+1);break;case 'tprev':tourGo(TOUR.i-1);break;\n  case 'partner':PART.on=!PART.on;drawTour();toast(PART.on?OTHER()+'’s ticks will arrive live':'Partner ticks paused');break;\n  case 'su-save':{const m=saveCfg($('#su-url').value,$('#su-key').value,$('#su-names').value);$('#su-msg').textContent=m;break}\n  case 'su-demo':useDemo();break;case 'su-link':{const l=cfgLink();if(!l){$('#su-msg').textContent='Connect first, then copy the link.';break}try{await navigator.clipboard.writeText(l);$('#su-msg').textContent='Link copied. Open it on the other phone once; it remembers.'}catch(err){$('#su-msg').textContent=l}break}")
f = f.replace("$('#tbox').innerHTML=''", "{const tb=$('#tbox');if(tb)tb.innerHTML=''}")
BOOT = r'''
function renderEmpty(){document.body.dataset.mode='shop';const c=$('#conn');c.classList.toggle('on',false);c.querySelector('span').textContent=S.err?'Sheet not reachable':'Connecting…';
 $('#whoseg').innerHTML=NAMES.map((w,k)=>`<button data-who="${k}" aria-pressed="${S.who===w}">${esc(w)}</button>`).join('');
 $('#title').textContent=S.err?'Your sheet did not answer':'Opening your kitchen…';$('#sub').textContent=S.err||'';$('#headx').innerHTML='';$('#jumps').innerHTML='';
 $('#stage').innerHTML=S.err?`<section class="panel"><p>${esc(S.err)}</p><div class="ctl"><button class="pri" id="refresh">Try again</button><button id="connect">Sheet settings</button></div></section>`:'';$('#foot').innerHTML=''}
function openSetup(){const d=$('#setup');$('#su-url').value=CFG?.url||'';$('#su-key').value=CFG?.key||'';$('#su-names').value=(CFG?.names||[]).join(', ');$('#su-msg').textContent='';$('#su-link').hidden=!CFG;$('#su-demo').hidden=MODE==='demo';d.showModal()}
function sceneState(){const T=S.tabs||{},yes=v=>v===true||String(v).toUpperCase()==='TRUE';const cnt=(t,col)=>{const v=T[t]||[];const h=v[0]||[],ci=h.indexOf(col);const rows=v.slice(1).filter(r=>r[0]===D.week);return{n:rows.length,d:ci<0?0:rows.filter(r=>yes(r[ci])).length}};const st={prep:cnt('Prep day','Done'),orders:cnt('Orders','Checked out'),cooked:cnt('Dinners','Cooked'),groc:cnt('Groceries','Got it')};{const v=T['Prep day']||[];const h=v[0]||[],si=h.indexOf('Step'),di=h.indexOf('Done');st.steps=v.slice(1).filter(r=>r[0]===D.week&&r[si]!=='Note').map(r=>({s:String(r[si]||''),d:yes(r[di])}));st.pi=S.prepIdx}const k=JSON.stringify(st);if(k!==sceneState.k){sceneState.k=k;window.KL_STATE=st;dispatchEvent(new CustomEvent('kl:state',{detail:st}))}}
HOOK.render=()=>{render();try{sceneState()}catch(e){}};HOOK.toast=toast;HOOK.onPartner=()=>flash('#conn');
HOOK.onWeek=()=>{const b=$('#bands');if(b)b.innerHTML='';document.querySelectorAll('#rib .ev').forEach(e=>e.remove())};
setInterval(()=>{if(S.timer)drawTimer()},1000);
if(dict){$('#askmic').hidden=false;
 dict.onPartial(({text})=>{if(micFor==='ask')$('#ask').value=text});
 dict.onFinal(({text})=>{if(micFor==='ask'){$('#ask').value='';micFor=null;dict.stop();VOICE.run(text,true)}});
 dict.onState(({state})=>{$('#askmic').classList.toggle('live',state==='listening'&&micFor==='ask');if(state==='idle'&&micFor){micFor=null;render()}})}
window.KL={go(k){const ti=Math.max(0,dayIdx(now()));S.say='';
 if(k==='glance'){S.view={mode:'glance',day:Math.min(ti,D.dinners.length-1)};render();return}
 if(k==='cook')return apply({mode:'cook',day:Math.min(ti,D.dinners.length-1)});if(k==='pull')return apply({mode:'pull',day:Math.min(ti,Math.max(0,D.dinners.length-2))});apply({mode:k})},ask:t=>VOICE.run(t)};
VOICE.ui();
if(MODE==='demo')document.body.classList.add('demo');
renderEmpty();bootData().then(()=>{if(MODE==='demo')tourBoot();VOICE.resume()});
setInterval(()=>{if(S.tset==null&&!S.view&&D.dinners.length)render()},60000);
'''
# tour: drop its own partner code (core has it), rewrite captions for orders
t = tour[tour.index('/* ---------- guided tour'):]
t = t.replace("const TOUR={on:false,i:0,tm:null};", "const TOUR={on:false,i:0,tm:null};function flash(sel){const e=document.querySelector(sel);if(!e)return;e.classList.remove('flash');void e.offsetWidth;e.classList.add('flash')}")
S0 = t.index('const STEPS=['); S1 = t.index('function drawTour')
t = t[:S0] + r'''const STEPS=[
 {cap:'One screen that changes with the week. It shows what matters now, and nothing else.',d:5200,go:async()=>{J(0)();}},
 {cap:'Saturday night the household’s assistant has filled a cart at each store and picked the card that pays best there.',d:6400,go:async()=>{J(1)();}},
 {cap:'Check out each cart and tick it here. The other person sees it at once.',d:5600,go:async()=>{clickSel('[data-order]:not([aria-pressed=true])')()}},
 {cap:'Sunday morning the deliveries arrive. Tick things as they go into the fridge. Theo is unpacking too.',d:6400,go:async()=>{clickSel('[data-order]:not([aria-pressed=true])')();await nap(1400);clickSel('[data-tick]:not(.on)')();await nap(1600);await partnerTick(true)}},
 {cap:'Sunday afternoon it becomes the prep line. Each step, one at a time, ticked as it is done.',d:6800,go:async()=>{J(2)();await nap(1500);clickSel('[data-pdone]')();await nap(1600);await partnerTick(true)}},
 {cap:'At dinner it is a hands-free cook view: the numbered bags for each step, a timer and read-aloud.',d:7200,go:async()=>{J(3)();await nap(2600);clickSel('[data-cv="1"]')()}},
 {cap:'After dinner it says which frozen bag moves to the fridge for tomorrow.',d:5200,go:async()=>{J(4)()}},
 {cap:'Ask it anything. “What did Theo change?” builds that view from every tick.',d:7400,go:typeAsk('what did Theo change')},
 {cap:'By Thursday night it is a quiet recap of the week. That is the tour.',d:5600,go:async()=>{J(6)()}}];
''' + t[S1:]
t = t.replace('▶ Play the tour', 'Play the tour')
t = t.replace("function tourStart(){TOUR.on=true;", "function tourStart(){TOUR.on=true;window.TOUR_ON=true;").replace("function tourStop(){TOUR.on=false;", "function tourStop(){TOUR.on=false;window.TOUR_ON=false;")
t = t.replace("b.hidden=MODE!=='demo';", "b.hidden=MODE!=='demo';").replace("A made-up household, Jules and Theo,", "A made-up household,")
# assemble
import glob
menu = json.load(open(os.path.join(R, 'menu.json'))); RECIPES = {}
for bf in sorted(glob.glob(os.path.join(R, 'data/batches/*.json'))):
    b = json.load(open(bf))
    for slug, k in b['kits'].items():
        r = json.load(open(os.path.join(R, 'data', slug + '.json')))
        m = next((v for v in menu['days'].values() if v.get('url', '').rstrip('/').endswith('/' + slug)), {})
        RECIPES[slug] = dict(name=r['name'], url='https://ajwtech.github.io/recipes/' + slug + '/', desc=r['description'], parts=k['parts'], steps=k['steps'],
            boost=(r.get('boost') or {}).get('how', ''), kcal=m.get('perServing', {}).get('kcal'), pro=m.get('perServing', {}).get('pro'),
            bkcal=m.get('boost', {}).get('perServing', {}).get('kcal'), bpro=m.get('boost', {}).get('perServing', {}).get('pro'))
        # the meal photo, as the small WebP copies the recipe build writes (none for a recipe with no photo)
        if os.path.exists(os.path.join(R, 'images/web', slug + '.webp')):
            RECIPES[slug]['photo'] = '../images/web/' + slug + '.webp'
            if os.path.exists(os.path.join(R, 'images/web', slug + '-thumb.webp')):
                RECIPES[slug]['thumb'] = '../images/web/' + slug + '-thumb.webp'
# proposed batches (not approved yet): only their menu, so Chef can say what is proposed
PROPOSED = []
for bf in sorted(glob.glob(os.path.join(R, 'data/batches/*.json'))):
    b = json.load(open(bf))
    if not b.get('proposed'):
        continue
    names = [json.load(open(os.path.join(R, 'data', sl + '.json')))['name'] for sl in b['recipes']]
    when = b.get('dates') or b.get('days') or [''] * len(names)
    PROPOSED.append({'name': b['name'], 'dinners': [(w + ': ' if w else '') + n for w, n in zip(when, names)]})
for slug, r in RECIPES.items():
    for k in ('photo', 'thumb'):
        if r.get(k):
            assert os.path.exists(os.path.join(K, '..', 'kitchen', r[k])) or os.path.exists(os.path.normpath(os.path.join(R, 'kitchen', r[k]))), r[k]
pack = {'recipes': RECIPES, 'proposed': PROPOSED, 'demo': json.load(open(os.path.join(K, 'demo.json')))}
data = json.dumps(pack, separators=(',', ':'), ensure_ascii=False).replace('<', '\\u003c')
s0 = p.index('<script id="data"'); s1 = p.index('</script>', p.index('<script>', s0)) + len('</script>')
core = core.replace('HOOK.onTick({tab,row,label,who:S.who});', "HOOK.onTick({tab,row,label,who:S.who});dispatchEvent(new CustomEvent('kl:tick'));")
# Live sync: while the page is open, read the sheet every few seconds so the other person's ticks show without a refresh.
OLDPOLL = "setInterval(()=>{if(!document.hidden&&!S.pending.size)load()},60000)"
assert OLDPOLL in core
core = core.replace(OLDPOLL, "setInterval(()=>{if(!document.hidden)poll()},5000);addEventListener('focus',()=>poll());document.addEventListener('visibilitychange',()=>{if(!document.hidden)poll()})")
core = core.replace("S.pending.add(id);HOOK.render();", "S.pending.add(id);POLL.seq++;HOOK.render();", 1)
core = core.replace("async function load(manual){", """const POLL={busy:false,seq:0,last:''};
async function poll(){if(MODE!=='sheet'||POLL.busy||S.pending.size)return;POLL.busy=true;const seq=POLL.seq;
 try{const j=await api();if(seq!==POLL.seq||S.pending.size)return;const k=JSON.stringify(j.tabs||{});
  S.live=true;S.err='';S.at=Date.now();S.tts=!!j.tts;if(k===POLL.last)return;POLL.last=k;S.tabs=j.tabs||{};buildFromSheet();HOOK.render()}
 catch(e){}finally{POLL.busy=false}}
async function load(manual){""", 1)
scene = rd('world.js')
voice = (rd('vp.js').replace("if(typeof module!=='undefined')module.exports=VP;", '') + '\n' + rd('voiceid.js') + '\n'
         + rd('wake.js').replace("if(typeof module!=='undefined')module.exports=WAKE;", '') + '\n' + rd('voice.js'))
import subprocess, shutil
if shutil.which('node'):
    tst = subprocess.run(['node', 'test_wake.js'], cwd=K, capture_output=True, text=True)
    print(tst.stdout.strip()); assert tst.returncode == 0, 'wake word tests failed'
    tst = subprocess.run(['node', 'test_vp.js'], cwd=K, capture_output=True, text=True)
    print(tst.stdout.strip()); assert tst.returncode == 0, 'voiceprint tests failed'
script = f'<script id="data" type="application/json">{data}</script>\n<script>\n{core}\n{f}\n{t}\n{voice}\n{BOOT}\n</script>\n<script>{live}</script>\n<script type="module">{scene}</script>\n<script>setTimeout(()=>{{if(/[?&]wdebug=1/.test(location.search)&&!document.documentElement.dataset.world){{const d=document.createElement("div");d.style.cssText="position:fixed;left:8px;bottom:8px;z-index:9;background:#000;color:#fff;padding:4px 8px;font:12px monospace";d.textContent="world: module did not run";document.body.append(d)}}}},6000)</script>'
out = p[:s0] + script + p[s1:]
# private words (household names and the like) live outside the public repo, one per line
PRIV = os.path.join(R, '..', '.kitchen-private-words')
WORDS = [w.strip() for w in open(PRIV).read().splitlines() if w.strip()] if os.path.exists(PRIV) else []
for bad in WORDS + ['claude.use', 'mcp.']:
    assert bad not in out, bad
dst = os.path.join(R, 'kitchen'); os.makedirs(dst, exist_ok=True)
open(os.path.join(dst, 'index.html'), 'w').write(out)
note = sys.argv[1] if len(sys.argv) > 1 else 'update'
json.dump({'stamp': hashlib.sha1(out.encode()).hexdigest()[:12], 'at': int(time.time()*1000), 'note': note}, open(os.path.join(dst, 'build.json'), 'w'))
print('kitchen ok', len(out))

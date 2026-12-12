const OTHER=()=>NAMES.find(n=>n!==S.who)||NAMES[0];
/* partner ticks arrive on their own */
const PART={on:true,last:0};
function flash(sel){const e=document.querySelector(sel);if(!e)return;e.classList.remove('flash');void e.offsetWidth;e.classList.add('flash')}
async function partnerTick(force){if(MODE!=='demo'||(!PART.on&&!force))return;if(S.pending.size)return;const m=cur().mode,who=OTHER();
 const pick=(tab,tickH,byH,skip)=>{const t=STORE[tab],h=t[0],ti=h.indexOf(tickH),bi=h.indexOf(byH);const rows=t.map((c,i)=>[c,i]).slice(1).filter(([c])=>!isT(c[ti])&&!(skip&&skip(c,h)));if(!rows.length)return null;const [c,i]=rows[Math.floor(Math.random()*rows.length)];c[ti]=true;c[bi]=who;return{c,h,i}};
 let msg=null;
 if(m==='prep'){const r=pick('Prep day','Done','Done by',(c,h)=>c[h.indexOf('Step')]==='Note');if(r)msg=`${who} finished “${r.c[r.h.indexOf('Step')]}”`}
 if(!msg&&(m==='shop'||m==='changes'||force)){const r=pick('Groceries','Got it','Got by');if(r)msg=`${who} got ${r.c[r.h.indexOf('Item')].toLowerCase()}`}
 if(!msg)return;saveStore();await load();toast(msg);flash('#conn')}
setInterval(()=>{if(MODE==='demo'&&!TOUR.on&&Date.now()-PART.last>14000){PART.last=Date.now();partnerTick()}},2000);
/* ---------- guided tour ---------- */
const TOUR={on:false,i:0,tm:null};
const J=i=>()=>document.querySelector(`[data-jump="${i}"]`)?.click();
const clickSel=s=>()=>document.querySelector(s)?.click();
const typeAsk=q=>async()=>{const a=$('#ask');a.value='';for(const ch of q){a.value+=ch;await nap(45)}await nap(350);$('#askf').requestSubmit()};
const STEPS=[
 {cap:'One screen that changes shape with the week. Nothing to navigate: it shows what matters right now.',d:5200,go:async()=>{J(0)();}},
 {cap:'Sunday morning it is the shopping trip, sorted by store, with a ring for how much is in hand.',d:5600,go:async()=>{J(1)();await nap(1600);await partnerTick(true)}},
 {cap:'Tap what is in the cart. Theo is shopping too, and those ticks land here live.',d:6200,go:async()=>{await nap(500);clickSel('[data-tick]:not(.on)')();await nap(1800);await partnerTick(true)}},
 {cap:'One tap hides everything already in hand.',d:4200,go:async()=>{clickSel('#miss')()}},
 {cap:'Sunday afternoon it becomes a prep line. Scrub through the stations, mark each step done.',d:6800,go:async()=>{J(2)();await nap(1500);clickSel('[data-pdone]')();await nap(1600);await partnerTick(true)}},
 {cap:'Monday at dinner it is a hands-free cook view: numbered bags light up for each step, with a timer and read-aloud.',d:7200,go:async()=>{J(3)();await nap(2600);clickSel('[data-cv="1"]')()}},
 {cap:'After dinner it reminds you which frozen bag moves to the fridge for tomorrow.',d:5200,go:async()=>{J(4)()}},
 {cap:'Ask it anything. “What did Theo change?” builds that view from every tick.',d:7400,go:typeAsk('what did Theo change')},
 {cap:'By Thursday night it is a recap of the week. That is the tour. Everything is yours to tap.',d:5600,go:async()=>{J(6)()}}];
function drawTour(){const b=$('#tour');if(!b)return;b.hidden=MODE!=='demo';if(b.hidden)return;b.classList.toggle('mini',!TOUR.on);const n=STEPS.length;
 b.innerHTML=`<div class="tcap">${TOUR.on?esc(STEPS[TOUR.i].cap):'A made-up household, Jules and Theo, on a sample week. Play the tour, or tap around.'}</div>
 <div class="tbar"><button id="tourbtn" class="pri">${TOUR.on?'Pause tour':'▶ Play the tour'}</button>${TOUR.on?`<button id="tprev" aria-label="Back">←</button><button id="tnext" aria-label="Next">→</button>`:''}
 <span class="tdots">${STEPS.map((_,i)=>`<i class="${TOUR.on&&i<=TOUR.i?'on':''}"></i>`).join('')}</span>
 <button id="partner" aria-pressed="${PART.on}">${PART.on?OTHER()+' live: on':OTHER()+' live: off'}</button></div>
 <div class="tprog"><i style="animation-duration:${TOUR.on?STEPS[TOUR.i].d:0}ms" class="${TOUR.on?'run':''}"></i></div>`}
async function tourGo(i){clearTimeout(TOUR.tm);if(i<0)i=0;if(i>=STEPS.length){tourStop();S.view=null;S.tset=null;S.say='';morph();return}
 TOUR.i=i;drawTour();await STEPS[i].go();if(!TOUR.on)return;TOUR.tm=setTimeout(()=>tourGo(TOUR.i+1),STEPS[i].d)}
function tourStart(){TOUR.on=true;ls.set('toured',1);if(S.who!==NAMES[0]){S.who=NAMES[0];render()}tourGo(0)}
function tourStop(){TOUR.on=false;clearTimeout(TOUR.tm);drawTour()}
function tourBoot(){drawTour();if(MODE==='demo'&&!ls.get('toured',0))setTimeout(()=>{if(!TOUR.on)tourStart()},1800)}
document.addEventListener('pointerdown',e=>{if(TOUR.on&&!e.target.closest('#tour')&&e.isTrusted)tourStop()},true);

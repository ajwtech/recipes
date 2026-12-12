const hl=s=>esc(s).replace(/(\d+(?:\.\d+)?(?:\s\d\/\d)?\s?(?:g|kg|°C|minutes?))\b/g,'<span class="g">$1</span>');
const fmtD=s=>{if(!s)return '';const o=[];let ul=[];for(let ln of String(s).split('\n')){ln=ln.trim();if(!ln)continue;if(ln.startsWith('- ')){ul.push('<li>'+hl(ln.slice(2))+'</li>');continue}if(ul.length){o.push('<ul class="dl">'+ul.join('')+'</ul>');ul=[]}o.push(/:$/.test(ln)?'<p class="dh">'+hl(ln)+'</p>':'<p class="dp">'+hl(ln)+'</p>')}if(ul.length)o.push('<ul class="dl">'+ul.join('')+'</ul>');return o.join('')};
/* ---------- render ---------- */
function setView(v,keepTime){S.view=v;if(!keepTime&&v&&v.t!=null)S.tset=v.t;morph()}
function morph(){if(!document.documentElement.classList.contains('world')&&document.startViewTransition&&!matchMedia('(prefers-reduced-motion:reduce)').matches)document.startViewTransition(render);else render()}
function render(){const m=cur();document.body.dataset.mode=m.mode;
 const c=$('#conn');c.classList.toggle('on',S.live);c.querySelector('span').textContent=MODE==='demo'?'Demo household':S.live?`Live sheet · ${fmtT(S.at)}`:(S.err?S.err:'Connecting…');
 $('#whoseg').innerHTML=NAMES.map((w,k)=>`<button data-who="${k}" aria-pressed="${S.who===w}">${esc(w)}</button>`).join('');
 renderRibbon();$('#say').innerHTML=S.say?`<div class="say">${S.say}</div>`:'';
 const v=VIEWS[m.mode](m);$('#title').textContent=v.title;$('#sub').textContent=v.sub||'';$('#headx').innerHTML=v.x||'';
 const keep=document.activeElement&&document.activeElement.id==='pscrub'?document.activeElement:null;$('#stage').innerHTML=v.html;
 if(keep){const nu=$('#pscrub');if(nu){keep.max=nu.max;keep.value=nu.value;nu.replaceWith(keep)}}
 $('#foot').innerHTML=MODE==='demo'?`A made-up household on a sample week. <button id="connect" style="min-height:32px;padding:2px 10px">Connect your own sheet</button> <button id="reset" style="min-height:32px;padding:2px 10px">Reset the demo</button>`:`Ticks save to your sheet as ${esc(S.who)}. <button id="refresh" style="min-height:32px;padding:2px 10px">Refresh</button> <button id="connect" style="min-height:32px;padding:2px 10px">Sheet settings</button>`;
 if(v.after)v.after();
 const sk=m.mode==='prep'?S.prepIdx:m.mode==='cook'?S.cookStep:null;if(render.sk&&render.sk[0]===m.mode&&sk!=null&&render.sk[1]!==sk)dispatchEvent(new CustomEvent('kl:step',{detail:sk-render.sk[1]}));render.sk=[m.mode,sk]}
function renderRibbon(){const t=now(),pos=Math.max(0,Math.min(MAXS,(t-T0)/STEP));
 if(!$('#bands').childElementCount){let b='',last=null,start=0;for(let s=0;s<=MAXS;s++){const md=s<MAXS?autoMode(T0+s*STEP).mode:null;if(md!==last){if(last)b+=`<i style="width:${(s-start)/MAXS*100}%;background:color-mix(in srgb,var(--${({shop:'gold',prep:'bas',cook:'tom',glance:'gold',pull:'ice',done:'bas'})[last]}) ${last==='glance'?22:last==='done'?30:70}%,transparent)" title="${last}"></i>`;last=md;start=s}}
  $('#bands').innerHTML=b;$('#days').innerHTML=Array.from({length:Math.round(MAXS*STEP/DAY)},(_,k)=>{const x=new Date(T0+k*DAY);return `<span>${DOW[x.getDay()]} ${x.getDate()}${k===1?' · prep':''}</span>`}).join('');
  let ev='';D.dinners.forEach(x=>{const a=dinnerDate(x).getTime()+18*3600000;ev+=`<i class="ev" style="left:${(a-T0)/STEP/MAXS*100}%;background:var(--tom)"></i>`});$('#rib').insertAdjacentHTML('beforeend',ev)}
 $('#scrub').value=Math.round(pos);$('#now').style.left=`calc(${pos/MAXS*100}% - 1px)`;$('#nowlbl').textContent=(S.tset==null?'Now · ':'')+fmtT(t);
 const nD=D.dinners.length,J=[['Live',null],['Shopping',S6(9)],['Prep day',S6(13)]];if(nD){J.push([dname(0).slice(0,3)+' dinner',dD(0,17.75)]);if(nD>1)J.push([dname(0).slice(0,3)+' pull',dD(0,19.75)]);if(nD>2)J.push([dname(2).slice(0,3)+' dinner',dD(2,17.75)]);J.push(['Week done',dD(nD-1,20)])}
 $('#jumps').innerHTML=J.map(([l,v],i)=>`<button data-jump="${i}" class="${(v===S.tset&&!S.view)?'cur':''}">${l}</button>`).join('')+`<button data-ch="1" class="${cur().mode==='changes'?'cur':''}">What changed</button>`;
 $('#jumps').J=J}
/* ---------- views ---------- */
const VIEWS={
shop(){const t=tbl('Groceries'),ti=t.ix('Got it');const rows=t.rows;const got=rows.filter(r=>isT(r.c[ti])).length;
 const sl=[...new Set(rows.map(r=>r.g('Store')||'Other'))].filter(s=>s!=='Other');const top=sl.slice(0,2);const stores=[...top.map(s=>[s,'']),['Other','']];
 const laneOf=r=>{const s=r.g('Store')||'Other';return top.includes(s)?s:'Other'};
 const lane=([s,why])=>{const rs=rows.filter(r=>laneOf(r)===s);const g=rs.filter(r=>isT(r.c[ti])).length;let sec='',h='';
  for(const r of rs){if(S.miss&&isT(r.c[ti]))continue;const se=r.g('Section');if(se!==sec){sec=se;h+=`<div class="sec">${esc(se)}</div>`}h+=item('Groceries',r,'Got it','Got by',r.g('Item'),r.g('Amount'),r.g('Brand and product')||r.g('Used in'))}
  return `<section class="panel lane"><h3>${esc(s)}<small>${g} of ${rs.length}</small></h3>${why?`<div class="sm mut">${why}</div>`:''}<div class="bar"><i style="width:${rs.length?g/rs.length*100:0}%"></i></div>${h||'<p class="mut">Everything here is in hand.</p>'}</section>`};
 const p=rows.length?got/rows.length:0,C=2*Math.PI*50;
 return{title:got===rows.length?'Every ingredient is in hand':`${rows.length-got} things still to get or check in`,sub:`${D.batch} · groceries for the week of ${D.week}`,
 x:`<button id="miss" aria-pressed="${S.miss}">${S.miss?'Show everything':'Only what is missing'}</button>`,
 html:`<div class="ring"><svg viewBox="0 0 120 120"><circle cx="60" cy="60" r="50" fill="none" stroke="var(--pan2)" stroke-width="12"/><circle cx="60" cy="60" r="50" fill="none" stroke="var(--acc)" stroke-width="12" stroke-linecap="round" stroke-dasharray="${C*p} ${C}" transform="rotate(-90 60 60)"/><text x="60" y="68" text-anchor="middle" font-family="Unbounded" font-size="24" fill="currentColor">${Math.round(p*100)}%</text></svg><div><div class="disp" style="font-size:22px">${got} of ${rows.length} checked in</div><div class="mut sm">Tap an item as it lands on the counter. Each store lane fills on its own.</div></div></div><div class="grid3">${stores.map(lane).join('')}</div>`}},
prep(){const t=tbl('Prep day'),di=t.ix('Done');const steps=t.rows.filter(r=>r.g('Step')!=='Note');const notes={};t.rows.filter(r=>r.g('Step')==='Note').forEach(r=>notes[r.g('Stage')]=r.g('Details'));
 const done=steps.filter(r=>isT(r.c[di])).length;if(S.prepIdx==null||S.prepIdx>=steps.length){const f=steps.findIndex(r=>!isT(r.c[di]));S.prepIdx=f<0?steps.length-1:f}
 const s=steps[S.prepIdx];if(!s)return{title:'No prep steps in the sheet',html:''};
 const stages=[...new Set(steps.map(r=>r.g('Stage')))];
 const track=stages.map(st=>{const ss=steps.filter(r=>r.g('Stage')===st),d=ss.filter(r=>isT(r.c[di])).length,first=steps.indexOf(ss[0]);return `<button class="stn ${st===s.g('Stage')?'cur':''} ${/raw/i.test(st)?'raw':''}" data-pi="${first}"><i><b style="width:${d/ss.length*100}%"></b></i><span>${esc(st)} ${d}/${ss.length}</span></button>`}).join('');
 const miss=tbl('Groceries');const mi=miss.rows.filter(r=>!isT(r.g('Got it'))).length;
 const on=isT(s.c[di]),raw=/raw/i.test(s.g('Stage'));
 const up=steps.map((r,i)=>({r,i})).slice(Math.max(0,S.prepIdx-2),S.prepIdx+6).map(({r,i})=>`<li class="${isT(r.c[di])?'dn':''}"><span class="k">${i+1}</span><a href="#" data-pi="${i}" style="color:inherit;${i===S.prepIdx?'font-weight:800':''}">${esc(r.g('Step'))}</a></li>`).join('');
 return{title:done===steps.length?`Prep is done. ${D.dinners.length} kits are packed.`:`Prep day: step ${S.prepIdx+1} of ${steps.length}`,sub:`${done} done${done&&steps.some(r=>r.g('Done by'))?' · '+[...new Set(steps.map(r=>r.g('Done by')).filter(Boolean))].join(' and '):''} · drag the bar or use arrow keys to move through the day`,
 html:`${mi?`<div class="note">${mi} grocery items aren't checked in yet. <a href="#" data-go="shop">See them</a></div>`:''}<div class="track">${track}</div>
 <div class="big"><section class="panel step">${notes[s.g('Stage')]?`<div class="note ${raw?'raw':''}">${esc(notes[s.g('Stage')])}</div>`:''}<div class="sm mut">${esc(s.g('Stage'))}</div><h2>${esc(s.g('Step'))}</h2><div class="det">${fmtD(s.g('Details'))||'<span class="mut">No details for this one.</span>'}</div>
 <div class="ctl"><button data-pv="-1" aria-label="Previous step">←</button><button class="pri" data-pdone="1" ${S.pending.has('Prep day'+s.r)?'disabled':''}>${on?'Done ✓ (undo)':'Mark done'}</button><button data-pv="1" aria-label="Next step">→</button>${on&&s.g('Done by')?`<span class="by">by ${esc(s.g('Done by'))}</span>`:''}</div>
 <input class="scrub" type="range" id="pscrub" min="0" max="${steps.length-1}" value="${S.prepIdx}" aria-label="Scrub through prep steps"></section>
 <aside class="panel"><div class="sec" style="margin-top:0">Around this step</div><ul class="list">${up}</ul></aside></div>`,
 after(){S._steps=steps}}},
cook(m){const i=m.day??0,d=D.dinners[i];const steps=[...(d.steps.length?d.steps:['Open the full recipe for the steps.']),d.boost?'Plate it. Protein boost is optional: '+d.boost:'Plate it.'];const k=Math.min(S.cookStep,steps.length-1);
 const txt=steps[k];const refs=new Set();const body=esc(txt).replace(/(?<![\/.\d(])\b([1-9])\b(?!\s*(?:g\b|to\b|minutes?|min\b|Tbsp|tsp|cups?|°|\/|lb|oz|per\b))/g,(a,n)=>{refs.add(+n);return `<span class="ref">${n}</span>`});
 const mm=txt.match(/(\d+) to (\d+) minutes/)||txt.match(/(\d+) minutes/);const mins=mm?+(mm[2]||mm[1]):0;
 const dr=dinRow(i),ck=cooked(i);const meatOk=!/freez/i.test(dr?.g('Meat is in')||'')||i===0||moved(i);
 return{title:`${dname(i)}: ${d.name}`,sub:`Kit ${i+1} · step ${k+1} of ${steps.length}${ck?' · cooked'+(dr.g('Cooked by')?' by '+dr.g('Cooked by'):''):''}`,
 x:`${d.thumb||d.photo?`<img class="cthumb" src="${esc(d.thumb||d.photo)}" alt="" onerror="this.remove()">`:''}${/^https:\/\//.test(d.url)?`<a href="${esc(d.url)}" target="_blank" rel="noopener">Full recipe</a>`:''}`,
 html:`${!meatOk?`<div class="note raw">Bag 1 should have moved to the fridge last night, and nothing here says it did. Check that it's thawed before you start.</div>`:''}${refs.size?`<div class="kit">${d.parts.map((p,j)=>refs.has(j+1)?`<div class="bub hot"><b>${j+1}</b><span>${esc(p[0])}<small>${esc(p[1])}${j===0?', kept outside the kit':''}</small></span></div>`:'').join('')}</div>`:''}
 <section class="panel${k===steps.length-1?' last':''}"><div class="cookstep" id="cstep">${body}</div>
 <div class="ctl"><button data-cv="-1">← Back</button><button class="pri" data-cv="1" ${k===steps.length-1?'disabled':''}>Next →</button>
 ${tts?`<button id="read">🔊 Read it</button>`:''}${dict?`<button id="cmic" aria-pressed="${VOICE.on}">${VOICE.on?'Hands-free is on':'🎙 Hands-free'}</button>`:''}
 ${mins?`<button id="tmr" data-m="${mins}">Start ${mins}:00 timer</button>`:''}
 ${k===steps.length-1?`<button class="pri" id="cooked" ${S.pending.has('Dinners'+dr?.r)?'disabled':''}>${ck?'Cooked ✓ (undo)':'Mark cooked'}</button>`:''}</div>
 <div class="timer" id="tbox"></div>
 ${micFor==='cook'?`<p class="sm mut">Say “next”, “back”, “read it”, “timer 6 minutes”, “stop timer” or “done”.</p>`:''}
 ${d.kcal?`<div class="nut"><span><b>${d.kcal}</b>kcal a plate</span><span><b>${d.pro} g</b>protein a plate</span>${d.bpro?`<span><b>${d.bpro} g</b>with a boost pack (${d.bkcal} kcal)</span>`:''}</div>`:''}</section>`,after:drawTimer}},
glance(m){const i=m.day,d=D.dinners[i];const ck=cooked(i);
 return{title:ck?`${d.name} is already cooked`:`Tonight: ${d.name}`,sub:`Dinner at 6. Kit ${i+1} is in the fridge; bag 1 is the meat.`,x:`<button class="pri" data-cook="${i}">Start cooking</button>`,html:tiles(i)}},
pull(m){const i=m.day,n=D.dinners[i+1];const done=moved(i+1);const bag=n.parts[0]?.[0]||'the meat';
 return{title:done?`${n.name.split(' with ')[0]} meat is thawing`:`Move tomorrow's meat to the fridge`,sub:`So ${n.name} is thawed for ${dname(i+1)}. ${cooked(i)?'Tonight is marked cooked.':''}`,
 html:`<div class="pull"><div class="fz"><h3>Freezer</h3>${done?'<span class="mut">Empty slot</span>':`<div class="bag">Bag 1 · ${esc(bag)}</div>`}</div><div class="arrow">→</div><div class="fz fr"><h3>Fridge</h3>${done?`<div class="bag fly">Bag 1 · ${esc(bag)}</div>`:'<span class="mut">Bottom shelf, on a plate</span>'}</div></div>
 <div class="ctl"><button class="pri" id="moved" ${done?'disabled':''}>${done?'Moved ✓':'I moved it'}</button><span class="mut sm">Saves a line in that dinner's Notes in the sheet.</span></div>${tiles(i)}`}},
done(){const n=D.dinners.filter((_,i)=>cooked(i)).length;const by={};D.dinners.forEach((_,i)=>{const w=dinRow(i)?.g('Cooked by');if(w&&cooked(i))by[w]=(by[w]||0)+1});
 const next=(S.tabs.Dinners||[]).slice(1).some(r=>r[0]&&r[0]!==D.week&&r[0]!=='Week of');
 const tot=D.dinners.length;return{title:n===tot&&tot?`All ${tot} dinners cooked. ${D.batch||'This week'} is a wrap.`:`${n} of ${tot} dinners cooked this week`,sub:Object.entries(by).map(([w,c])=>`${w} cooked ${c}`).join(' · ')||'Nobody has marked a dinner cooked yet.',
 html:`${tiles(-1)}<section class="panel" style="margin-top:16px"><div class="disp" style="font-size:20px">${next?'The next week is already in the sheet.':'Nothing is planned for next week yet.'}</div><p class="mut">${next?'Scrub forward once its dates are set.':'Add next week\'s rows to the sheet and they show up here.'}</p></section>`}},
changes(m){const all=diff();const f=S.filter;const show=all.filter(c=>f==='all'||(f==='none'?!c.who:c.who.toLowerCase()===f.toLowerCase()));
 const cnt=w=>all.filter(c=>w==='none'?!c.who:c.who===w).length,P1=NAMES[0],P2=NAMES[1]||'',A=cnt(P1),M=P2?cnt(P2):0,N=all.length-A-M,T=all.length||1;
 const seen=new Set(ls.get('seen',[]));
 const groups={};show.forEach(c=>(groups[c.tab]=groups[c.tab]||[]).push(c));
 return{title:f==='all'?(all.length?`${all.length} changes since the plan was made`:'Nothing has changed yet'):(show.length?`${f==='none'?'Unsigned':f} changed ${show.length} thing${show.length===1?'':'s'}`:`${f==='none'?'Nobody unsigned':f} hasn't changed anything yet`),
 sub:MODE==='demo'?'Compared with the plan as it was made. Every tick shows who did it.':'Compared with the plan when this device first opened it this week.',
 x:`<div class="seg">${[['all','Everyone'],...NAMES.slice(0,2).map(n=>[n,n]),['none','No name']].map(([k,l])=>`<button data-f="${k}" aria-pressed="${f===k}">${l}</button>`).join('')}</div>`,
 html:`<section class="panel"><div class="meter"><i style="width:${A/T*100}%;background:var(--gold)">${A||''}</i><i style="width:${M/T*100}%;background:var(--teal)">${M||''}</i><i style="width:${N/T*100}%;background:var(--mut)">${N||''}</i></div>
 <div class="legend"><span style="--c:var(--gold)">${esc(P1)} ${A}</span>${P2?`<span style="--c:var(--teal)">${esc(P2)} ${M}</span>`:''}<span style="--c:var(--mut)">No name ${N}</span></div></section>
 <div class="grid3" style="margin-top:14px">${['Groceries','Prep day','Dinners'].map(tb=>`<section class="panel"><h3 style="font-size:18px">${tb}</h3><ul class="list feed">${(groups[tb]||[]).map(c=>`<li><span>${esc(c.text)}${c.who?` <span class="by">${esc(c.who)}</span>`:''}${seen.has(c.id)?'':'<span class="new">new</span>'}</span></li>`).join('')||'<li class="mut">No changes</li>'}</ul></section>`).join('')}</div>
 <div class="ctl"><button id="seen">Mark all as seen</button><span class="sm mut">“New” means new since you last pressed this on this device.</span></div>`}}};
function item(tab,r,tH,bH,name,amt,sub){const on=isT(r.g(tH)),w=S.pending.has(tab+r.r);return `<button class="it ${on?'on':''} ${w?'wait':''}" data-tick="${esc(tab)}|${r.r}" aria-pressed="${on}"><span class="box">${on?'✓':''}</span><span><span class="nm">${esc(name)}</span> <span class="g">${esc(amt)}</span>${on&&r.g(bH)?`<span class="by">${esc(r.g(bH))}</span>`:''}<span class="sub">${esc(sub)}</span></span></button>`}
function tiles(today){return `<div class="tiles">${D.dinners.map((d,i)=>{const r=dinRow(i),ck=cooked(i);return `<div class="tile ${i===today?'today':''}">${d.photo?`<img class="ph" src="${esc(d.photo)}" alt="" loading="lazy" onerror="this.remove()">`:''}<span class="d">${dname(i).slice(0,3)} · Kit ${i+1}</span><h3>${esc(d.name)}</h3><span class="sm">${ck?`<span class="ok">Cooked${r.g('Cooked by')?' by '+esc(r.g('Cooked by')):''}</span>`:`<span class="mut">${!/freez/i.test(r?.g('Meat is in')||'')?'Meat in fridge':moved(i)?'<span class="ok">Meat in fridge</span>':'Meat in freezer until '+esc(r?.g('Move meat to fridge')||'the night before')}</span>`}</span><button data-cook="${i}" style="margin-top:auto">Cook view</button></div>`}).join('')}</div>`}
/* ---------- timer ---------- */
function drawTimer(){const b=$('#tbox');if(!b||!S.timer)return;const left=Math.max(0,S.timer.end-Date.now()),p=left/S.timer.total,C=2*Math.PI*34;const s=Math.ceil(left/1000);
 b.innerHTML=`<svg viewBox="0 0 84 84"><circle cx="42" cy="42" r="34" fill="none" stroke="var(--pan2)" stroke-width="8"/><circle cx="42" cy="42" r="34" fill="none" stroke="var(--tom)" stroke-width="8" stroke-dasharray="${C*p} ${C}" transform="rotate(-90 42 42)"/></svg><div><div class="disp" style="font-size:30px">${Math.floor(s/60)}:${String(s%60).padStart(2,'0')}</div><button id="tstop" style="min-height:34px;padding:2px 12px">${left?'Stop':'Clear'}</button></div>`}
/* ---------- voice ---------- */
function cookCmd(s){s=s.toLowerCase();const m=cur();if(m.mode!=='cook')return ask(s);
 if(/next|continue|go on/.test(s))return cstep(1,true);if(/back|previous|last step/.test(s))return cstep(-1,true);
 if(/read|repeat|again|what/.test(s))return readStep();const t=s.match(/timer.*?(\d+)|(\d+)\s*minute/);if(t)return startTimer(+(t[1]||t[2]));
 if(/stop.*timer|cancel/.test(s)){S.timer=null;render();return}if(/done|finished|cooked/.test(s))return $('#cooked')?.click();ask(s)}
function readStep(){const e=$('#cstep');if(micFor){toast('Tap Listening to stop the mic, then I can read it out');return}if(tts&&e)tts.speak(e.textContent.replace(/\((\d+) °C \/ (\d+) °F\)/,'($2 degrees)')).catch(()=>{})}
function cstep(dlt,speak){const m=cur(),n=D.dinners[m.day??0].steps.length+1;S.cookStep=Math.max(0,Math.min(n-1,S.cookStep+dlt));render();if(speak&&voiceOn&&!micFor)readStep()}
/* ---------- events ---------- */
document.addEventListener('click',async e=>{const b=e.target.closest('button,a[data-pi],a[data-go]');if(!b)return;
 if(b.dataset.who!=null){S.who=NAMES[+b.dataset.who];ls.set('who',S.who);render();return}
 if(b.dataset.jump!=null){const v=$('#jumps').J[+b.dataset.jump][1];S.view=null;S.say='';S.tset=v;S.cookStep=0;morph();return}
 if(b.dataset.ch){S.view={mode:'changes'};S.say='';morph();return}
 if(b.dataset.go){e.preventDefault();apply({mode:b.dataset.go,miss:true});return}
 if(b.dataset.tick){const [tab,r]=b.dataset.tick.split('|');const row=tbl(tab).rows.find(x=>x.r==r);if(row)await tick(tab,row,'Got it','Got by',row.g('Item'));return}
 if(b.dataset.pi!=null){e.preventDefault();S.prepIdx=+b.dataset.pi;render();return}
 if(b.dataset.pv){S.prepIdx=Math.max(0,Math.min((S._steps?.length||1)-1,S.prepIdx+ +b.dataset.pv));render();return}
 if(b.dataset.pdone){const s=S._steps[S.prepIdx];const ok=s&&!isT(s.g('Done'));await tick('Prep day',s,'Done','Done by','Prep: '+s.g('Step'));if(ok&&isT(s.g('Done'))&&S.prepIdx<S._steps.length-1){S.prepIdx++;render()}return}
 if(b.dataset.cv){cstep(+b.dataset.cv,false);return}
 if(b.dataset.cook!=null){apply({mode:'cook',day:+b.dataset.cook});return}
 if(b.dataset.f){S.filter=b.dataset.f;render();return}
 switch(b.id){case 'miss':S.miss=!S.miss;render();break;case 'refresh':load(true);break;case 'connect':openSetup();break;
  case 'read':voiceOn=true;readStep();break;case 'tmr':startTimer(+b.dataset.m);break;case 'tstop':S.timer=null;$('#tbox').innerHTML='';break;
  case 'cooked':{const i=cur().day??0;const r=dinRow(i);if(r)await tick('Dinners',r,'Cooked','Cooked by','Cooked '+D.dinners[i].name);break}
  case 'moved':{const i=cur().day,r=dinRow(i+1),t=tbl('Dinners'),ni=t.ix('Notes');if(!r||ni<0)break;const old=String(r.c[ni]||'');const d=new Date();await setCells('Dinners',r,[t.ix('Date'),t.ix('Dinner')],[[ni,(old?old+' · ':'')+`Meat moved to fridge (${S.who}, ${fmtT(d.getTime())})`]],'Moved meat for '+D.dinners[i+1].name);break}
  case 'seen':ls.set('seen',diff().map(c=>c.id));render();break;
  case 'cmic':VOICE.set(!VOICE.on);break;
  case 'askmic':{if(VOICE.on){VOICE.wake();break}if(!dict)break;if(micFor){dict.stop().catch(()=>{});micFor=null;render();break}micFor='ask';dict.start().catch(err=>{micFor=null;toast(err&&err.code==='not_granted'?'Microphone is off for this page':'Could not start listening');render()});render();break}}});
$('#askf').addEventListener('submit',e=>{e.preventDefault();const v=$('#ask').value;$('#ask').value='';ask(v)});
$('#scrub').addEventListener('input',e=>{S.tset=+e.target.value;S.view=null;S.say='';const m=autoMode(now()).mode;if(m!==document.body.dataset.mode)morph();else render()});
document.addEventListener('keydown',e=>{if(e.target.tagName==='INPUT'&&e.target.id!=='pscrub')return;const m=cur().mode;const d=e.key==='ArrowRight'?1:e.key==='ArrowLeft'?-1:0;if(!d)return;
 if(m==='prep'){e.preventDefault();S.prepIdx=Math.max(0,Math.min(S._steps.length-1,S.prepIdx+d));render();$('#pscrub')?.focus()}else if(m==='cook'){e.preventDefault();cstep(d,false)}});
document.addEventListener('input',e=>{if(e.target.id==='pscrub'){S.prepIdx=+e.target.value;render()}});
let tt;function toast(m){clearTimeout(tt);let t=$('.toast');if(!t){t=document.createElement('div');t.className='toast';t.setAttribute('role','status');document.body.append(t)}t.textContent=m;tt=setTimeout(()=>t.remove(),3200)}

/* ---------- hands-free voice: wake phrase, commands, spoken replies ----------
   Uses the browser's own speech recognition and speech. Off until someone turns it on; the choice is kept in this browser.
   Say "Hey Kitchen" (or "OK Kitchen"), then a command, or both in one breath: "Hey Kitchen, next step".
   Replies are spoken in the voice of the person they answer. Voices are pluggable:
     - browser: speechSynthesis, one voice per person, chosen under Voice.
     - eleven: ElevenLabs through the household's own sheet script (needs the private connect link and a key in
       that script's properties; the page never holds an ElevenLabs key).
   Later, a voice-ID service can say who is speaking: set window.klSpeaker = () => 'Name' (or null).
   When it returns one of the household names, that person's ticks and reply voice are used for the command. */
const VOICE=(()=>{
 const SR=window.SpeechRecognition||window.webkitSpeechRecognition,canTalk='speechSynthesis' in window;
 const st={on:false,awake:0,speaking:false,quiet:0,rec:null,heard:'',state:'off',retry:0,warned:false};
 const WAKE=/\b(?:hey|hi|okay|ok|a)\s*,?\s+kitchen\b[\s,.!?:-]*/i,LEAD=/^kitchen\b[\s,.!?:-]*/i;
 const pref=ls.get('voices',{}),save=()=>ls.set('voices',pref);
 // ---- text to speech providers ----
 const LISTS=[['Google UK English Male','Microsoft Guy','Microsoft Andrew','Microsoft Davis','Microsoft Mark','Microsoft David','Daniel','Alex'],['Google US English','Microsoft Aria','Microsoft Jenny','Microsoft Ava','Google UK English Female','Microsoft Zira','Samantha','Karen']];
 const voices=()=>canTalk?speechSynthesis.getVoices().filter(v=>/^en/i.test(v.lang)):[];
 function voiceFor(who){const vs=voices();if(!vs.length)return null;const k=Math.max(0,NAMES.indexOf(who));
  const want=pref['b:'+who];if(want){const v=vs.find(v=>v.name===want);if(v)return v}
  const list=LISTS[k%2];for(const n of list){const v=vs.find(v=>v.name.startsWith(n));if(v)return v}
  return vs[k%vs.length]}
 const spoken=t=>String(t).replace(/<[^>]+>/g,' ').replace(/\((\d+) °C \/ (\d+) °F\)/g,'($2 degrees)').replace(/(\d)\s?°C\b/g,'$1 degrees Celsius').replace(/(\d)\s?°F\b/g,'$1 degrees')
  .replace(/(\d)\s?kg\b/g,'$1 kilograms').replace(/(\d)\s?g\b/g,'$1 grams').replace(/(\d)\s?ml\b/gi,'$1 milliliters').replace(/\bTbsp\b/g,'tablespoons').replace(/\btsp\b/g,'teaspoons').replace(/\boz\b/g,'ounces').replace(/\blb\b/g,'pounds')
  .replace(/^- /gm,'').replace(/·/g,',').replace(/→/g,' to ').replace(/\s+\n/g,'\n').replace(/\n+/g,'. ').replace(/\.\s*\./g,'.').replace(/:\./g,':').trim();
 const chunks=t=>{const out=[];let cur='';for(const s of t.split(/(?<=[.!?:])\s+/)){if((cur+' '+s).length>380&&cur){out.push(cur);cur=s}else cur=cur?cur+' '+s:s}if(cur)out.push(cur);return out.map(c=>c.slice(0,600))};
 const PROV={
  browser:{name:'Browser voices',ok:()=>canTalk,speak:(text,who)=>new Promise(res=>{const u=new SpeechSynthesisUtterance(text);const v=voiceFor(who);if(v){u.voice=v;u.lang=v.lang}u.rate=1.02;u.onend=u.onerror=()=>res();speechSynthesis.speak(u)}),stop(){if(canTalk)speechSynthesis.cancel()}},
  eleven:{name:'ElevenLabs',ok:()=>MODE==='sheet'&&!!S.tts,audio:null,
   async speak(text,who){const j=await api({action:'tts',text,who,idx:Math.max(0,NAMES.indexOf(who))});const a=this.audio=new Audio('data:'+(j.type||'audio/mpeg')+';base64,'+j.audio);await a.play();await new Promise(r=>{a.onended=a.onerror=r})},
   stop(){if(this.audio){this.audio.pause();this.audio=null}}}};
 const provider=()=>pref.provider==='eleven'&&PROV.eleven.ok()?PROV.eleven:PROV.browser;
 let qid=0;
 async function say(text,who){if(!text)return;who=NAMES.includes(who)?who:S.who;const id=++qid;stopTalk(true);const p=provider();
  st.speaking=true;draw();
  try{for(const c of chunks(spoken(text))){if(id!==qid)break;try{await p.speak(c,who)}catch(e){if(p===PROV.eleven){if(!st.warned){st.warned=true;HOOK.toast('ElevenLabs did not answer'+(e&&e.message?': '+e.message:'')+'. Using the browser voice.')}await PROV.browser.speak(c,who)}}}}
  finally{if(id===qid){st.speaking=false;st.quiet=Date.now()+700;draw()}}}
 function stopTalk(keep){qid+=keep?0:1;PROV.browser.stop();PROV.eleven.stop()}
 if(tts)tts.speak=t=>say(t);
 // ---- listening ----
 function draw(){const b=$('#hf');if(!b)return;const now=Date.now();
  st.state=!st.on?'off':st.speaking?'speaking':now<st.awake?'awake':'wait';
  b.dataset.state=st.state;b.setAttribute('aria-pressed',st.on);
  b.querySelector('span').textContent={off:'Hands-free',wait:'Say “Hey Kitchen”',awake:'Listening…',speaking:'Speaking'}[st.state];
  const c=$('#cmic');if(c)c.textContent=st.on?'Hands-free is on':'Hands-free'}
 setInterval(()=>{if(st.on&&st.awake&&Date.now()>st.awake){st.awake=0;draw()}},500);
 function listen(){if(!SR||!st.on)return;const r=st.rec=new SR();r.lang=navigator.language||'en-US';r.continuous=true;r.interimResults=true;
  r.onresult=e=>{if(st.speaking||Date.now()<st.quiet)return;
   for(let i=e.resultIndex;i<e.results.length;i++){const t=e.results[i][0].transcript.trim(),fin=e.results[i].isFinal;if(!t)continue;
    const w=t.match(WAKE)||t.match(LEAD);
    if(!fin){if(w&&!(Date.now()<st.awake)){st.awake=Date.now()+8000;chime();draw()}continue}
    if(w){const rest=t.slice(w.index+w[0].length).trim();if(rest.length>1){st.awake=0;draw();run(rest,true)}else{st.awake=Date.now()+8000;draw()}}
    else if(Date.now()<st.awake){st.awake=0;draw();run(t,true)}}};
  r.onerror=e=>{if(e.error==='not-allowed'||e.error==='service-not-allowed'){set(false);HOOK.toast('The microphone is blocked for this page. Allow it in the address bar, then turn Hands-free on again.')}};
  r.onend=()=>{if(st.rec!==r)return;if(st.on){st.retry=Math.min(st.retry+1,6);setTimeout(()=>{if(st.on&&st.rec===r)listen()},st.retry>3?2000:250)}};
  r.onstart=()=>{st.retry=0};
  try{r.start()}catch(e){}}
 let ac;function chime(){try{ac=ac||new AudioContext();const o=ac.createOscillator(),g=ac.createGain();o.type='sine';o.frequency.value=880;g.gain.setValueAtTime(.0001,ac.currentTime);g.gain.exponentialRampToValueAtTime(.08,ac.currentTime+.02);g.gain.exponentialRampToValueAtTime(.0001,ac.currentTime+.25);o.connect(g).connect(ac.destination);o.start();o.stop(ac.currentTime+.3)}catch(e){}}
 function set(on){if(!SR){HOOK.toast('This browser cannot listen. Chrome or Edge can.');return}st.on=on;ls.set('hf',on);
  if(on){listen();chime();say(`Hands-free is on. Say “Hey Kitchen”, then what you need.`)}else{const r=st.rec;st.rec=null;try{r&&r.abort()}catch(e){}st.awake=0;stopTalk()}draw()}
 // ---- commands ----
 const NUM={one:1,two:2,three:3,four:4,five:5,six:6,seven:7,eight:8,nine:9,ten:10,twelve:12,fifteen:15,twenty:20,thirty:30};
 const STN=[[/pantry|grocer|order|shopping|unpack|cart/,'shop'],[/prep|counter|cutting board/,'prep'],[/stove|cook|kitchen dinner/,'cook'],[/fridge|freezer|thaw|pull/,'pull'],[/calendar|this week|week plan|the week/,'glance'],[/board|what changed|changes/,'changes'],[/table|recap/,'done']];
 const title=()=>($('#title').textContent||'').trim();
 function stepText(){const m=cur().mode;
  if(m==='prep'){const s=S._steps&&S._steps[S.prepIdx];if(!s)return title();return `Step ${S.prepIdx+1}. ${s.g('Step')}.\n${s.g('Details')||''}`}
  if(m==='cook'){const e=$('#cstep');return e?e.textContent:title()}
  return title()+'. '+(($('#sub').textContent)||'')}
 const after=f=>setTimeout(f,60);
 function run(raw,heard){let s=raw.toLowerCase().replace(/[.!?]+$/,'').replace(/\b(please|can you|could you)\b/g,'').replace(/\s+/g,' ').trim();if(!s)return;
  for(const k in NUM)s=s.replace(new RegExp('\\b'+k+'\\b','g'),NUM[k]);
  const spk=typeof window.klSpeaker==='function'?window.klSpeaker():null;if(spk&&NAMES.includes(spk)&&spk!==S.who){S.who=spk;render()}
  const who=S.who,m=cur().mode,reply=(t,show)=>{S.say=esc(show||t);render();say(t,who)};
  if(heard){S.say='“'+esc(raw)+'”';render()}
  if(/^(stop listening|go to sleep|goodbye|good night|hands[- ]free off|turn off)/.test(s)){reply('Okay, I’ll stop listening.');setTimeout(()=>set(false),2200);return}
  if(/^(stop|quiet|shush|stop talking|be quiet|never ?mind|cancel)$/.test(s)){stopTalk();S.say='';render();return}
  if(/^(repeat|say (it|that) again|read (it|that|the step)|what (do i do|('s| is) (the|this) step))/.test(s)||/^read( it)?$/.test(s))return say(stepText());
  if(/^(next|next step|go on|continue|keep going|ok(ay)? next)$/.test(s)){if(m==='prep'){S.prepIdx=Math.min(S._steps.length-1,S.prepIdx+1);render();return say(stepText())}if(m==='cook'){cstep(1,false);return after(()=>say(stepText()))}}
  if(/^(back|go back|previous( step)?|last step|step back)$/.test(s)){if(m==='prep'){S.prepIdx=Math.max(0,S.prepIdx-1);render();return say(stepText())}if(m==='cook'){cstep(-1,false);return after(()=>say(stepText()))}}
  let g=s.match(/^(?:go to|jump to)? ?step (\d+)$/);if(g&&m==='prep'){S.prepIdx=Math.max(0,Math.min(S._steps.length-1,+g[1]-1));render();return say(stepText())}
  if(/^(done|i'?m done|mark (it|that|this)( as)? done|check (it|that|this) off|finished( that)?|that'?s done|got it|cooked|we'?re done)$/.test(s)){
   if(m==='prep'){const s0=S._steps[S.prepIdx];if(s0&&isT(s0.g('Done')))return reply('That one is already done.');$('[data-pdone]')?.click();return setTimeout(()=>{const n=S._steps&&S._steps[S.prepIdx];say(n&&n!==s0?'Done. Next, '+stepText():'Done.')},700)}
   if(m==='cook'){$('#cooked')?$('#cooked').click():null;return reply('Marked as cooked.')}
   if(m==='pull'){$('#moved')?.click();return reply('Noted: the meat is in the fridge.')}}
  if(/^undo/.test(s)&&m==='prep'){const p=S._steps[Math.max(0,S.prepIdx-1)];if(p&&isT(p.g('Done'))){S.prepIdx=Math.max(0,S.prepIdx-1);render();$('[data-pdone]')?.click();return reply('Undone: '+p.g('Step'))}return reply('Nothing to undo there.')}
  g=s.match(/timer.*?(\d+)|(\d+)\s*min/);if(g){startTimer(+(g[1]||g[2]));return reply(`Timer set for ${g[1]||g[2]} minutes.`)}
  if(/(stop|cancel|clear) (the )?timer/.test(s)){S.timer=null;render();return reply('Timer stopped.')}
  if(/how (long|much time)( is)? left|time left/.test(s)&&S.timer){const l=Math.max(0,S.timer.end-Date.now()),mn=Math.floor(l/60000),sc=Math.round(l%60000/1000);return reply(`${mn?mn+' minute'+(mn===1?'':'s')+' ':''}${sc} seconds left.`)}
  g=s.match(/^(?:go to|take me to|show me|show|open|walk to|let'?s go to|over to|the) ?(?:the )?(.*)$/);
  if(g){for(const [re,k] of STN)if(re.test(g[1])&&!/what|dinner|for /.test(g[1])){KL.go(k);return after(()=>say(title()))}}
  if(/what('s| is) left|how many (things )?left|still to (unpack|get|buy)/.test(s)){const t=tbl('Groceries'),left=t.rows.filter(r=>!isT(r.g('Got it')));apply({mode:'shop'});return after(()=>reply(left.length?`${left.length} thing${left.length===1?' is':'s are'} still to unpack: ${left.slice(0,6).map(r=>r.g('Item')).join(', ')}${left.length>6?', and more':''}.`:'Everything is unpacked.'))}
  if(/what('s| is| are we having| are we eating)|for dinner|tonight|tomorrow/.test(s)){const r=route(s);if(r&&r.mode==='cook'){const d=D.dinners[r.day];apply(r);return after(()=>reply(d?`${dname(r.day)} is ${d.name}.`:title()))}}
  const r=route(s);if(r){apply(r);return after(()=>say(title()))}
  reply('I didn’t catch a command. Try “next step”, “mark it done”, “go to the fridge” or “what’s for Wednesday”.')}
 // ---- UI ----
 function ui(){const top=$('.top');if(!top||$('#hf'))return;
  const b=document.createElement('button');b.type='button';b.id='hf';b.className='hf';b.innerHTML='<i></i><span>Hands-free</span>';b.title='Hands-free: say “Hey Kitchen”, then a command';
  const v=document.createElement('button');v.type='button';v.id='vset';v.textContent='Voice';
  top.insertBefore(v,$('#whoseg'));top.insertBefore(b,v);
  b.addEventListener('click',()=>set(!st.on));v.addEventListener('click',openSet);
  if(!SR&&!canTalk){b.hidden=v.hidden=true}
  draw()}
 function openSet(){let d=$('#vdlg');if(!d){d=document.createElement('dialog');d.id='vdlg';document.body.append(d)}
  const vs=voices(),opt=who=>{const cur=voiceFor(who);return vs.map(v=>`<option ${cur&&v.name===cur.name?'selected':''}>${esc(v.name)}</option>`).join('')};
  d.innerHTML=`<form method="dialog"><h2 style="font-size:24px">Voice</h2>
  <p class="sm mut">Turn on Hands-free, then say “Hey Kitchen” and a command: “next step”, “mark it done”, “repeat”, “go to the fridge”, “what's for Wednesday”, “set a timer for 10 minutes”, “stop listening”. Each person hears replies in their own voice.</p>
  ${NAMES.map(n=>`<label>${esc(n)}'s reply voice<span style="display:flex;gap:8px;margin-top:6px"><select data-vfor="${esc(n)}" style="flex:1;font:inherit;padding:8px;border-radius:12px;background:var(--bg);color:var(--ink);border:1px solid var(--edge)">${opt(n)}</select><button type="button" data-vtest="${esc(n)}">Test</button></span></label>`).join('')}
  <label style="display:flex;gap:10px;align-items:center"><input type="checkbox" id="v11" style="width:auto;margin:0" ${pref.provider==='eleven'?'checked':''} ${PROV.eleven.ok()?'':'disabled'}> Use ElevenLabs voices</label>
  <p class="sm mut" style="margin-top:-6px">${PROV.eleven.ok()?'Through your own sheet script, which holds the ElevenLabs key and a daily limit.':MODE==='sheet'?'Not set up yet: add an ElevenLabs key to your sheet script (see the agents page).':'Only on a connected household sheet.'}</p>
  <div class="ctl"><button value="ok" class="pri">Done</button></div></form>`;
  d.querySelectorAll('[data-vfor]').forEach(s=>s.onchange=()=>{pref['b:'+s.dataset.vfor]=s.value;save()});
  d.querySelectorAll('[data-vtest]').forEach(x=>x.onclick=()=>say(`Hi ${x.dataset.vtest}, this is how I sound.`,x.dataset.vtest));
  const e=d.querySelector('#v11');e.onchange=()=>{pref.provider=e.checked?'eleven':'browser';save();st.warned=false};
  d.showModal()}
 if(canTalk)speechSynthesis.onvoiceschanged=()=>{};
 return{ui,run,say,set,get on(){return st.on},wake(){st.awake=Date.now()+8000;chime();draw()},resume(){if(ls.get('hf',false)&&SR){st.on=true;listen();draw()}}}})();

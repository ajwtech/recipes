/* ---------- hands-free voice: wake phrase, commands, spoken replies ----------
   Uses the browser's own speech recognition and speech. Off until someone turns it on; the choice is kept in this browser.
   Say "Hey Kitchen" (or "OK Kitchen"), then a command, or both in one breath: "Hey Kitchen, next step".
   "Hey Kitchen" is matched on the phone: no AI, no tokens. Both phones hear it; the sheet lets only the first one act on
   anything that changes the plan, and only one of them speaks.
   Each person also has an AI wake word ("Hey Chef" for the first person, "Hey Sous" for the second, changeable under Voice).
   A phone answers only its own person's word. Chef sends what was said, plus what the page shows, to the household's own
   sheet script, which asks the AI provider set up there and keeps one shared, speaker-tagged conversation in the sheet.
   If Chef is asked for something "Hey Kitchen" already does in those words, the phone does it locally and says so.
   Who and to whom. window.klSpeaker() → 'Name' or null comes from voiceid.js (voiceprints kept on this phone).
   window.klAddressed(text,{who}) → a promise of 'assistant', 'other' or 'unclear'. For 8 seconds after Chef answers,
   someone can carry on without the wake word; each line then goes through the gate: a Kitchen command or a line said
   straight to Chef is acted on, a line said to someone else is ignored, and an unclear one gets “That for me?” once,
   with the words held for a few seconds so a “yes” acts on them. Lines that start with a household name are for that
   person. The rest are checked by the household's sheet script, which asks a small, fast AI model; nothing from that
   check is saved. Another person's voice in that window is left to their own phone.
   Replies are spoken in the voice of the person they answer. Voices are pluggable:
     - browser: speechSynthesis, one voice per person, chosen under Voice.
     - eleven: ElevenLabs through the household's own sheet script (needs the private connect link and a key in
       that script's properties; the page never holds an ElevenLabs key).
   When klSpeaker returns one of the household names, that person's ticks and reply voice are used for the command. */
const VOICE=(()=>{
 const SR=window.SpeechRecognition||window.webkitSpeechRecognition,canTalk='speechSynthesis' in window;
 const st={on:false,awake:0,awakeFor:'kitchen',follow:false,held:null,asked:false,recent:[],speaking:false,thinking:false,quiet:0,rec:null,heard:'',state:'off',retry:0,warned:false};
 const pref=ls.get('voices',{}),save=()=>ls.set('voices',pref);
 const DEV=(()=>{let d=ls.get('dev','');if(!d){const u=navigator.userAgent;d=(/iPhone/.test(u)?'iPhone':/iPad/.test(u)?'iPad':/Android/.test(u)?'Android':/Mac/.test(u)?'Mac':/Windows/.test(u)?'Windows':'Browser')+' '+Math.random().toString(16).slice(2,6);ls.set('dev',d)}return d})();
 // wake words: defaults by position, then what the household saved in its sheet script, then this browser's own choice
 const words=()=>Object.assign(WAKE.defaults(NAMES),MODE==='sheet'&&S.wake||{},pref.wake||{});
 const wordOf=n=>words()[n]||'chef';
 const sayWord=w=>'Hey '+String(w).replace(/\b\w/g,c=>c.toUpperCase());
 let HOLD=null;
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
 async function say(text,who){if(!text)return;const h=HOLD;if(h&&!(await h))return;who=NAMES.includes(who)?who:S.who;const id=++qid;stopTalk(true);const p=provider();
  st.speaking=true;draw();
  try{for(const c of chunks(spoken(text))){if(id!==qid)break;try{await p.speak(c,who)}catch(e){if(p===PROV.eleven){if(!st.warned){st.warned=true;HOOK.toast('ElevenLabs did not answer'+(e&&e.message?': '+e.message:'')+'. Using the browser voice.')}await PROV.browser.speak(c,who)}}}}
  finally{if(id===qid){st.speaking=false;st.quiet=Date.now()+700;draw()}}}
 function stopTalk(keep){qid+=keep?0:1;PROV.browser.stop();PROV.eleven.stop()}
 if(tts)tts.speak=t=>say(t);
 // ---- listening ----
 function draw(){const b=$('#hf');if(!b)return;const now=Date.now();
  st.state=!st.on?'off':st.speaking?'speaking':st.thinking?'thinking':now<st.awake?'awake':'wait';
  b.dataset.state=st.state;b.setAttribute('aria-pressed',st.on);
  b.querySelector('span').textContent={off:'Hands-free',wait:'Say “Hey Kitchen”',awake:st.awakeFor==='kitchen'?'Listening…':'Chef is listening…',thinking:'Chef is thinking…',speaking:'Speaking'}[st.state];
  const c=$('#cmic');if(c)c.textContent=st.on?'Hands-free is on':'Hands-free'}
 setInterval(()=>{if(st.on&&st.awake&&Date.now()>st.awake){st.awake=0;draw()}},500);
 function listen(){if(!SR||!st.on)return;const r=st.rec=new SR();r.lang=navigator.language||'en-US';r.continuous=true;r.interimResults=true;
  r.onresult=e=>{if(st.speaking||Date.now()<st.quiet)return;
   for(let i=e.resultIndex;i<e.results.length;i++){const t=e.results[i][0].transcript.trim(),fin=e.results[i].isFinal;if(!t)continue;
    const w=WAKE.match(t,words());
    // another person's AI word: that is their phone's to answer
    if(w&&w.who!=='kitchen'&&w.who!==S.who){if(fin&&st.awake){st.awake=0;draw()}continue}
    if(!fin){if(w&&!(Date.now()<st.awake&&!st.follow)){st.awake=Date.now()+8000;st.awakeFor=w.who;st.follow=false;st.held=null;st.asked=false;chime(w.who!=='kitchen');draw()}continue}
    if(w){st.follow=false;st.held=null;st.asked=false;if(w.rest.length>1){st.awake=0;draw();go(w.who,w.rest)}else{st.awake=Date.now()+8000;st.awakeFor=w.who;draw()}}
    else if(Date.now()<st.awake)gate(t,st.awakeFor)}};
  r.onerror=e=>{if(e.error==='audio-capture'&&VID.clash())return;if(e.error==='not-allowed'||e.error==='service-not-allowed'){set(false);HOOK.toast('The microphone is blocked for this page. Allow it in the address bar, then turn Hands-free on again.')}};
  r.onend=()=>{if(st.rec!==r)return;if(st.on){st.retry=Math.min(st.retry+1,6);setTimeout(()=>{if(st.on&&st.rec===r)listen()},st.retry>3?2000:250)}};
  r.onstart=()=>{st.retry=0};
  try{r.start()}catch(e){}}
 let ac;function chime(ai){try{ac=ac||new AudioContext();const o=ac.createOscillator(),g=ac.createGain();o.type='sine';o.frequency.value=ai?660:880;g.gain.setValueAtTime(.0001,ac.currentTime);g.gain.exponentialRampToValueAtTime(.08,ac.currentTime+.02);g.gain.exponentialRampToValueAtTime(.0001,ac.currentTime+.25);o.connect(g).connect(ac.destination);o.start();o.stop(ac.currentTime+.3)}catch(e){}}
 function set(on){if(!SR){HOOK.toast('This browser cannot listen. Chrome or Edge can.');return}st.on=on;ls.set('hf',on);
  VID.follow(on);if(on){listen();chime();say(`Hands-free is on. Say “Hey Kitchen”, then what you need${MODE==='sheet'&&S.chef?`, or “${sayWord(wordOf(S.who))}” to talk it through`:''}.`)}else{const r=st.rec;st.rec=null;try{r&&r.abort()}catch(e){}st.awake=0;stopTalk()}draw()}
 // ---- commands ----
 const NUM={one:1,two:2,three:3,four:4,five:5,six:6,seven:7,eight:8,nine:9,ten:10,twelve:12,fifteen:15,twenty:20,thirty:30};
 const STN=[[/pantry|grocer|order|shopping|unpack|cart/,'shop'],[/prep|counter|cutting board/,'prep'],[/stove|cook|kitchen dinner/,'cook'],[/fridge|freezer|thaw|pull/,'pull'],[/calendar|this week|week plan|the week/,'glance'],[/board|what changed|changes/,'changes'],[/table|recap/,'done']];
 const title=()=>($('#title').textContent||'').trim();
 function stepText(){const m=cur().mode;
  if(m==='prep'){const s=S._steps&&S._steps[S.prepIdx];if(!s)return title();return `Step ${S.prepIdx+1}. ${s.g('Step')}.\n${s.g('Details')||''}`}
  if(m==='cook'){const e=$('#cstep');return e?e.textContent:title()}
  return title()+'. '+(($('#sub').textContent)||'')}
 const after=f=>setTimeout(f,60);
 const reply=(t,show)=>{S.say=esc(show||t);render();return say(t,S.who)};
 const clean=raw=>String(raw).toLowerCase().replace(/[.!?]+$/,'').replace(/\b(please|can you|could you)\b/g,'').replace(/\s+/g,' ').trim();
 /* cmd(text) → the Kitchen command those words ask for, or null. Nothing runs until go() is called.
    k: what it does (two phones that hear the same thing produce the same k)
    once: only one phone may do it (it changes the sheet, or starts a timer)
    local: this phone only, never logged (stop talking, stop listening)
    loose: the match leans on a keyword, so Chef takes it only from a short utterance */
 function cmd(raw){let s=clean(raw);if(!s)return null;
  for(const k in NUM)s=s.replace(new RegExp('\\b'+k+'\\b','g'),NUM[k]);
  const m=cur().mode,C=(k,go,o)=>Object.assign({k,go},o||{});
  if(/^(stop listening|go to sleep|goodbye|good night|hands[- ]free off|turn off)/.test(s))return C('sleep',()=>{reply('Okay, I’ll stop listening.');setTimeout(()=>set(false),2200)},{local:true});
  if(/^(stop|quiet|shush|stop talking|be quiet|never ?mind|cancel)$/.test(s))return C('hush',()=>{stopTalk();S.say='';render()},{local:true});
  if(/^(repeat|say (it|that) again|read (it|that|the step)|what (do i do|('s| is) (the|this) step))/.test(s)||/^read( it)?$/.test(s))return C('read',()=>say(stepText()));
  if(/^(next|next step|go on|continue|keep going|ok(ay)? next)$/.test(s)&&(m==='prep'||m==='cook'))return C('next',()=>{if(m==='prep'){S.prepIdx=Math.min(S._steps.length-1,S.prepIdx+1);render();say(stepText())}else{cstep(1,false);after(()=>say(stepText()))}});
  if(/^(back|go back|previous( step)?|last step|step back)$/.test(s)&&(m==='prep'||m==='cook'))return C('back',()=>{if(m==='prep'){S.prepIdx=Math.max(0,S.prepIdx-1);render();say(stepText())}else{cstep(-1,false);after(()=>say(stepText()))}});
  let g=s.match(/^(?:go to|jump to)? ?step (\d+)$/);if(g&&m==='prep'){const n=+g[1];return C('step:'+n,()=>{S.prepIdx=Math.max(0,Math.min(S._steps.length-1,n-1));render();say(stepText())})}
  if(/^(done|i'?m done|mark (it|that|this)( as)? done|check (it|that|this) off|finished( that)?|that'?s done|got it|cooked|we'?re done)$/.test(s)){
   if(m==='prep'){const s0=S._steps[S.prepIdx];return C('done:prep:'+(s0?s0.r:''),()=>{if(s0&&isT(s0.g('Done')))return reply('That one is already done.');$('[data-pdone]')?.click();setTimeout(()=>{const n=S._steps&&S._steps[S.prepIdx];say(n&&n!==s0?'Done. Next, '+stepText():'Done.')},700)},{once:true})}
   if(m==='cook'){const i=cur().day??0;return C('done:cook:'+i,()=>{const r=dinRow(i);if(!r)return reply('I can’t find that dinner in the sheet.');if(cooked(i))return reply('That one is already marked cooked.');tick('Dinners',r,'Cooked','Cooked by','Cooked '+D.dinners[i].name);reply('Marked as cooked.')},{once:true})}
   if(m==='pull')return C('done:pull:'+(cur().day??0),()=>{$('#moved')?.click();reply('Noted: the meat is in the fridge.')},{once:true})}
  if(/^undo/.test(s)&&m==='prep'){const p=S._steps[Math.max(0,S.prepIdx-1)];return C('undo:'+(p?p.r:''),()=>{if(p&&isT(p.g('Done'))){S.prepIdx=Math.max(0,S.prepIdx-1);render();$('[data-pdone]')?.click();return reply('Undone: '+p.g('Step'))}reply('Nothing to undo there.')},{once:true})}
  g=s.match(/timer.*?(\d+)|(\d+)\s*min/);if(g){const n=+(g[1]||g[2]);return C('timer:'+n,()=>{startTimer(n);reply(`Timer set for ${n} minutes.`)},{once:true})}
  if(/(stop|cancel|clear) (the )?timer/.test(s))return C('timer:off',()=>{S.timer=null;render();reply('Timer stopped.')});
  if(/how (long|much time)( is)? left|time left/.test(s))return C('timeleft',()=>{if(!S.timer)return reply('No timer is running.');const l=Math.max(0,S.timer.end-Date.now()),mn=Math.floor(l/60000),sc=Math.round(l%60000/1000);reply(`${mn?mn+' minute'+(mn===1?'':'s')+' ':''}${sc} seconds left.`)});
  g=s.match(/^(?:go to|take me to|show me|show|open|walk to|let'?s go to|over to|the) ?(?:the )?(.*)$/);
  if(g){for(const [re,k] of STN)if(re.test(g[1])&&!/what|dinner|for /.test(g[1]))return C('go:'+k,()=>{KL.go(k);after(()=>say(title()))},{loose:true})}
  if(/what('s| is) left|how many (things )?left|still to (unpack|get|buy)/.test(s))return C('left',()=>{const t=tbl('Groceries'),left=t.rows.filter(r=>!isT(r.g('Got it')));apply({mode:'shop'});after(()=>reply(left.length?`${left.length} thing${left.length===1?' is':'s are'} still to unpack: ${left.slice(0,6).map(r=>r.g('Item')).join(', ')}${left.length>6?', and more':''}.`:'Everything is unpacked.'))},{loose:true});
  if(/what('s| is| are we having| are we eating)|for dinner|tonight|tomorrow/.test(s)){const r=route(s);if(r&&r.mode==='cook'){const d=D.dinners[r.day];return C('dinner:'+r.day,()=>{apply(r);after(()=>reply(d?`${dname(r.day)} is ${d.name}.`:title()))},{loose:true})}}
  const r=route(s);if(r)return C('view:'+r.mode+':'+(r.day??''),()=>{apply(r);after(()=>say(title()))},{loose:true});
  return null}
 const log=(o)=>MODE!=='sheet'?Promise.resolve({first:true}):api(Object.assign({action:'log',who:S.who,device:DEV},o)).catch(()=>({first:true}));
 // ask the sheet whether this phone is the first to hear it; no answer within 2.5 s counts as yes
 const first=(k,raw)=>Promise.race([log({channel:'kitchen',act:k,said:raw}).then(j=>j.first!==false),nap(2500).then(()=>true)]);
 async function exec(c,raw,fromChef){
  if(c.local||fromChef||MODE!=='sheet'){c.go();return true}
  const p=first(c.k,raw);
  if(c.once){if(!(await p)){S.say='The other phone has that one.';render();setTimeout(()=>load(),1500);return false}c.go();return true}
  HOLD=p;try{c.go()}finally{setTimeout(()=>{if(HOLD===p)HOLD=null},2500)}return true}
 // ---- who was that said to? (the gate) ----
 const YES=/^(yes|yeah|yep|yup|sure|correct|please|uh huh|it was|that was)\b/i,NO=/^(no|nope|nah|not you|never mind)\b/i;
 const remember=(s,t)=>{st.recent.push({s,t:String(t).slice(0,300)});if(st.recent.length>6)st.recent.shift()};
 async function addressed(text){const t=String(text||'').trim();if(!t)return'other';
  if(cmd(t))return'assistant';
  const first=t.toLowerCase().split(/[\s,.!?]+/)[0];if(NAMES.some(n=>n.toLowerCase()===first))return'other';
  if(MODE!=='sheet'||!S.chef)return'unclear';
  try{const j=await Promise.race([api({action:'addressed',text:t,recent:st.recent.slice(-6)}),nap(4000).then(()=>null)]);return j&&['assistant','other','unclear'].includes(j.addressee)?j.addressee:'unclear'}catch(e){return'unclear'}}
 async function gate(t,f){
  // after this phone's Chef answered, another person's voice is theirs to follow up on their own phone
  if(st.follow&&f!=='kitchen'&&VID.enabled){const s=window.klSpeaker();if(s&&s!==S.who){st.awake=0;draw();return}}
  if(st.held&&Date.now()-st.held.at<=6000){const h=st.held.t;if(YES.test(t)){st.held=null;st.awake=0;draw();return go(f,h)}if(NO.test(t)){st.held=null;st.awake=0;draw();return}}
  if(!st.follow){st.awake=0;draw();return go(f,t)}            // right after a bare wake word: said to us
  const a=await window.klAddressed(t,{who:f});
  if(a==='assistant'){st.held=null;st.asked=false;st.awake=0;draw();return go(f,t)}
  if(a==='unclear'&&!st.asked){st.asked=true;st.held={t,at:Date.now()};await say('That for me?',S.who);st.held&&(st.held.at=Date.now());st.awake=Date.now()+6000;draw();return}
  if(a==='other'){st.held=null;remember('other',t)}}
 window.klAddressed=(text,o)=>addressed(text,o);
 function run(raw,heard){
  const spk=typeof window.klSpeaker==='function'?window.klSpeaker():null;if(spk&&NAMES.includes(spk)&&spk!==S.who){S.who=spk;render()}
  if(heard){S.say='“'+esc(raw)+'”';render()}
  const c=cmd(raw);if(c)return exec(c,raw);
  reply(`I didn’t catch a command. Try “next step”, “mark it done”, “go to the fridge” or “what’s for Wednesday”.${MODE==='sheet'&&S.chef?` For anything else, say “${sayWord(wordOf(S.who))}”.`:''}`)}
 const quiet=async()=>{await nap(400);for(let i=0;i<150&&(st.speaking||st.thinking);i++)await nap(200)};
 // ---- Chef: the household's AI, through its own sheet script ----
 async function chef(text){const who=S.who;
  S.say='“'+esc(text)+'”';render();
  const c=cmd(text),words=text.trim().split(/\s+/).length;
  if(c&&(!c.loose||words<=6)){await exec(c,text);if(c.local)return;await quiet();
   const tip=`Tip: you can just say “Hey Kitchen, ${clean(text)}”. Kitchen understands that, and it costs nothing.`;S.say=esc(tip);render();return say(tip,who)}
  if(MODE!=='sheet')return reply('Chef works with a connected household sheet that has an AI key. Hey Kitchen works without one.');
  if(!S.chef)return reply('Chef isn’t set up yet: the sheet script needs an AI key. Hey Kitchen still works.');
  st.thinking=true;draw();let j;remember('owner',text);
  try{j=await api({action:'chat',text,who,device:DEV,ctx:context()})}
  catch(e){st.thinking=false;draw();const m={ai_off:'Chef isn’t set up yet: the sheet script needs an AI key.',ai_cap:'Chef has reached today’s limit. Hey Kitchen still works.',busy:'Chef is busy. Try again in a moment.'}[e&&e.code];return reply(m||('Chef didn’t answer'+(e&&e.message?': '+e.message:'.')))}
  st.thinking=false;draw();
  if(j.dup)return;
  const said=(j.actions||[]).map(String);
  if(j.reply){S.say=esc(j.reply);render();remember('assistant',j.reply);await say(j.reply,who)}
  const slept=await act(said);
  // a few seconds to carry on without the wake word; the gate decides whether each line was meant for Chef
  if(st.on&&!slept){st.awake=Date.now()+8000;st.awakeFor=who;st.follow=true;st.asked=false;st.held=null;draw()}}
 // Chef's kitchen commands, run through the same code as "Hey Kitchen". Each command is read just before it runs,
 // so "cook Saturday" then "mark it done" ticks Saturday's dinner. Returns true if one of them was "stop listening".
 async function act(said){let slept=false;
  for(const a0 of said||[]){const a=cmd(a0);if(!a)continue;if(a.k==='sleep'){slept=true;continue}await exec(a,a0,true);await nap(150);await quiet()}
  return slept}
 // what the page shows right now, for Chef
 function context(){const m=cur().mode,lines=[`Page: ${({shop:'groceries and orders',prep:'prep day',cook:'cooking dinner',pull:'moving tomorrow’s meat to the fridge',glance:'the week',changes:'what changed',done:'the week is done'})[m]||m}.`,`Screen: ${title()}.`];
  if(D.batch)lines.push(`Batch: ${D.batch}, week of ${D.week}.`);
  if(D.dinners.length)lines.push('Dinners: '+D.dinners.map((d,i)=>`${dname(i)} ${d.name}${typeof cooked==='function'&&cooked(i)?' (cooked)':''}`).join('; ')+'.');
  if(MODE==='sheet'&&typeof MENU!=='undefined'&&MENU&&MENU.days){const t0=Date.now()-8*DAY,t1=Date.now()+15*DAY;
   const md=Object.keys(MENU.days).sort().filter(k=>{const t=new Date(k+'T12:00:00').getTime();return t>=t0&&t<=t1}).map(k=>{const d=new Date(k+'T12:00:00');return `${DOWL[d.getDay()].slice(0,3)} ${MON3[d.getMonth()]} ${d.getDate()} ${MENU.days[k].name}`});
   if(md.length)lines.push('Dinner dates on the household menu (calendar and mirror use these; trust them over any older dates): '+md.join('; ')+'.')}
  for(const b of (PACK.proposed||[]))lines.push(`Proposed batch, not approved yet (nothing bought or prepped for it): ${b.name}: ${b.dinners.join('; ')}.`);
  if(m==='prep'||m==='cook')lines.push('Current step: '+stepText().replace(/\n/g,' '));
  if(m==='prep'&&S._steps)lines.push(`Prep progress: ${S._steps.filter(r=>isT(r.g('Done'))).length} of ${S._steps.length} steps done.`);
  if(S.timer)lines.push(`Timer: ${Math.ceil(Math.max(0,S.timer.end-Date.now())/60000)} minutes left.`);
  lines.push('Time: '+new Date().toLocaleString([], {weekday:'long',hour:'numeric',minute:'2-digit'})+'.');
  return lines.join('\n').slice(0,3200)}
 function go(who,text){if(who==='kitchen')return run(text,true);if(who===S.who)return chef(text)}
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
  <p class="sm mut">Turn on Hands-free, then say “Hey Kitchen” and a command: “next step”, “mark it done”, “repeat”, “go to the fridge”, “what's for Wednesday”, “set a timer for 10 minutes”, “stop listening”. Kitchen commands are matched on this phone and cost nothing. Each person hears replies in their own voice.</p>
  <p class="sm mut">For anything else, each person has a Chef word. Chef is an AI that sees what this page shows and the household's shared conversation, and can run Kitchen commands for you. It needs an AI key in your sheet script. Each phone answers only its own person's word, so two phones in one room don't both reply.</p>
  ${NAMES.map((n,i)=>`<label>${esc(n)}'s Chef word<span style="display:flex;gap:8px;margin-top:6px;align-items:center"><span class="mut">Hey</span><input data-wfor="${esc(n)}" value="${esc(wordOf(n))}" maxlength="24" autocomplete="off" style="flex:1"></span></label>`).join('')}
  <p class="sm mut" style="margin-top:-6px">Pick words that sound different from each other. “Sous” also answers to “sue”, “soo” and “sous chef”. This phone is ${esc(S.who)}'s, so it answers “${esc(sayWord(wordOf(S.who)))}”.${MODE==='sheet'?' Changes are saved in your sheet script, so both phones know them.':''}</p>
  <p class="sm mut">Listening uses the browser's own speech recognition. Some browsers, Chrome included, send the audio to their maker to turn it into text.</p>
  ${NAMES.map(n=>`<label>${esc(n)}'s reply voice<span style="display:flex;gap:8px;margin-top:6px"><select data-vfor="${esc(n)}" style="flex:1;font:inherit;padding:8px;border-radius:12px;background:var(--bg);color:var(--ink);border:1px solid var(--edge)">${opt(n)}</select><button type="button" data-vtest="${esc(n)}">Test</button></span></label>`).join('')}
  <label style="display:flex;gap:10px;align-items:center"><input type="checkbox" id="v11" style="width:auto;margin:0" ${pref.provider==='eleven'?'checked':''} ${PROV.eleven.ok()?'':'disabled'}> Use ElevenLabs voices</label>
  <p class="sm mut" style="margin-top:-6px">${PROV.eleven.ok()?'Through your own sheet script, which holds the ElevenLabs key and a daily limit.':MODE==='sheet'?'Not set up yet: add an ElevenLabs key to your sheet script (see the agents page).':'Only on a connected household sheet.'}</p>
  <div id="vidsec">${VID.section()}</div>
  <p class="sm mut">For a few seconds after Chef answers, you can carry on without the wake word. To check that a line was meant for Chef and not for someone in the room, the phone sends it and the last few lines to your sheet script, which asks a small AI model. Nothing from that check is saved.</p>
  <div class="ctl"><button value="ok" class="pri">Done</button></div></form>`;
  d.querySelectorAll('[data-vfor]').forEach(s=>s.onchange=()=>{pref['b:'+s.dataset.vfor]=s.value;save()});
  d.querySelectorAll('[data-vtest]').forEach(x=>x.onclick=()=>say(`Hi ${x.dataset.vtest}, this is how I sound.`,x.dataset.vtest));
  d.querySelectorAll('[data-wfor]').forEach(x=>x.onchange=async()=>{const n=x.dataset.wfor,w=WAKE.norm(x.value)||WAKE.defaults(NAMES)[n];x.value=w;
   const all=Object.assign({},words(),{[n]:w});const dup=NAMES.find(o=>o!==n&&WAKE.norm(all[o])===w);if(dup){HOOK.toast(`${dup} already uses “${w}”. Pick another word.`);x.value=wordOf(n);return}
   if(MODE==='sheet'){try{const j=await api({action:'setWake',words:all});S.wake=j.wake||all;if(pref.wake){delete pref.wake;save()}HOOK.toast('Saved for both phones')}catch(e){pref.wake=all;save();HOOK.toast('Saved on this phone only: '+(e.message||'the sheet did not answer'))}}
   else{pref.wake=all;save()}});
  VID.bind(d,{get on(){return st.on},pause(){const r=st.rec;st.rec=null;try{r&&r.abort()}catch(e){}VID.follow(false)},resume(){if(st.on){VID.follow(true);listen()}}});
  const e=d.querySelector('#v11');e.onchange=()=>{pref.provider=e.checked?'eleven':'browser';save();st.warned=false};
  d.showModal()}
 if(canTalk)speechSynthesis.onvoiceschanged=()=>{};
 return{ui,run,say,set,chef,cmd,act,words,context,days:()=>D.dinners.map((_,i)=>dname(i)),get on(){return st.on},wake(){st.awake=Date.now()+8000;chime();draw()},resume(){if(ls.get('hf',false)&&SR){st.on=true;listen();VID.follow(true);draw()}}}})();
window.KL_VOICE=VOICE;

/* ---------- who is speaking: voiceprints that stay on this phone ----------
   Each person reads three short passages on this phone; vp.js turns the speech into a voiceprint and keeps only that,
   in this browser's storage. No audio is saved and nothing about anyone's voice is sent anywhere, the sheet included.
   While Hands-free is on and voice recognition is switched on here, the phone keeps the last 8 seconds of microphone
   audio in memory, so it can tell who said a command. window.klSpeaker() answers with a name, or null when the line was
   too short (under 1.5 s of speech) or the voices were too close to call; the page then uses the phone's own person. */
const VID=(()=>{
 const PASS=['Tonight we are making a creamy pasta with roasted garlic and spinach. First bring a large pot of salted water to a rolling boil, then weigh out two hundred grams of penne.',
  'While the water heats, slice the chicken into thin strips and season them with salt, pepper and a little smoked paprika. Warm the olive oil in a wide pan until it shimmers.',
  'When the sauce thickens, stir in the parmesan a handful at a time. Taste it, add a squeeze of lemon, and save a cup of the pasta water in case it needs loosening before we serve.'];
 const WANT=9,MINT=5,END=2.5,CAP=60,RING=8;
 let db=ls.get('vid',{v:1,people:{}}),M=null,last=null;
 const cap={ctx:null,stream:null,proc:null,ring:[],n:0,sr:16000,buf:null,want:false};
 const store=()=>{ls.set('vid',db)};
 const known=()=>NAMES.filter(n=>db.people[n]&&db.people[n].takes&&db.people[n].takes.length);
 function model(){if(!M&&known().length>1){const p={};for(const n of known())p[n]=db.people[n];M=VP.build(p)}return M}
 const enabled=()=>!!ls.get('vidon',false)&&known().length>1;
 // ---- the microphone, captured beside the browser's speech recognition ----
 async function open(){if(cap.ctx)return;
  cap.stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true}});
  const AC=window.AudioContext||window.webkitAudioContext;cap.ctx=new AC();cap.sr=cap.ctx.sampleRate;
  const src=cap.ctx.createMediaStreamSource(cap.stream),p=cap.proc=cap.ctx.createScriptProcessor(4096,1,1),mute=cap.ctx.createGain();mute.gain.value=0;
  p.onaudioprocess=e=>{const d=new Float32Array(e.inputBuffer.getChannelData(0));cap.ring.push(d);cap.n+=d.length;if(cap.buf)cap.buf.push(d);
   while(cap.n-cap.ring[0].length>RING*cap.sr){cap.n-=cap.ring[0].length;cap.ring.shift()}};
  src.connect(p);p.connect(mute);mute.connect(cap.ctx.destination);if(cap.ctx.state!=='running')await cap.ctx.resume()}
 function close(){try{cap.proc&&cap.proc.disconnect()}catch(e){}try{cap.stream&&cap.stream.getTracks().forEach(t=>t.stop())}catch(e){}try{cap.ctx&&cap.ctx.close()}catch(e){}
  cap.ctx=cap.stream=cap.proc=null;cap.ring=[];cap.n=0;cap.buf=null}
 const join=a=>{const n=a.reduce((s,c)=>s+c.length,0),o=new Float32Array(n);let p=0;for(const c of a){o.set(c,p);p+=c.length}return o};
 // Hands-free on or off: listen alongside it only when this phone has two voices and the switch is on
 async function follow(on){cap.want=on;if(on&&enabled()){try{await open()}catch(e){HOOK.toast('Voice recognition could not use the microphone here, so it is off.')}}else if(!cap.buf)close()}
 // the speech recognition gave up on the microphone: some phones can't share it, so step aside
 function clash(){if(!cap.ctx||cap.buf)return false;close();ls.set('vidon',false);HOOK.toast('This phone can’t listen for commands and recognise voices at the same time, so voice recognition is off here.');return true}
 function speaker(){last=null;if(!cap.ctx||!enabled()||!cap.n)return null;
  try{const L=VP.lastLine(join(cap.ring),cap.sr);last=L&&L.frames?VP.decide(model(),L.frames):{who:null,why:'too_short',secs:L?L.secs:0}}catch(e){last={who:null,why:'error'}}
  return last.who||null}
 // ---- teaching a voice: three passages, each until about 9 s of speech, ending after a 2.5 s pause ----
 const sleep=ms=>new Promise(r=>setTimeout(r,ms));
 const rms=ms=>{let need=Math.floor(cap.sr*ms/1000),s=0,n=0;const b=cap.buf||[];for(let i=b.length-1;i>=0&&need>0;i--){const c=b[i];for(let j=c.length-1;j>=0&&need>0;j--,need--){s+=c[j]*c[j];n++}}return n?Math.sqrt(s/n):0};
 let busy=false,stop=false;
 async function teach(name,ui){if(busy)return;busy=true;stop=false;let opened=false;
  try{if(!cap.ctx){await open();opened=true}}catch(e){busy=false;ui.status('The microphone is blocked for this page. Allow it in the address bar, then try again.');return}
  const per=[],dev=ls.get('dev','phone');let added=0;
  try{for(let k=0;k<PASS.length&&!stop;k++){
    ui.read(PASS[k],`Passage ${k+1} of ${PASS.length}: read it aloud at your normal pace. It moves on by itself when you finish.`);
    cap.buf=[];await sleep(1000);const floor=Math.max(.002,rms(900)*3);cap.buf=[];
    let sp=0,sil=0,t=0,talk=false;
    while(t<CAP&&!stop){await sleep(100);t+=.1;const on=rms(100)>floor;if(on){sp+=.1;sil=0;talk=true}else if(talk)sil+=.1;
     ui.meter(sp/WANT,sp<WANT?(on?'Hearing you':talk?'A pause is fine':'Listening for your voice'):'That’s enough: finish the sentence');
     if(sp>=WANT&&sil>=END)break;if(sp>=MINT&&sil>=END*3)break}
    const x=join(cap.buf);cap.buf=null;if(stop)break;
    const tk=VP.take(x,cap.sr);per.push(tk.secs);
    if(tk.secs>=VP.SAMPLE_MIN_S){db.people[name]=VP.add(db.people[name]||{takes:[]},{dev,at:Date.now(),secs:tk.secs,f:tk.f});added++}
    else ui.status(`Passage ${k+1} had only ${tk.secs} s of clear speech, so it was skipped.`);
    if(k+1<PASS.length&&!stop)await sleep(1200)}
   if(added){store();M=null}
  }finally{cap.buf=null;busy=false;if(opened&&!(cap.want&&enabled()))close()}
  const m=model(),secs=(db.people[name]&&db.people[name].takes||[]).reduce((a,t)=>a+t.secs,0);
  ui.done(stop?'Stopped. '+(added?`Kept ${added} passage${added>1?'s':''}.`:'Nothing was kept.'):
   `${name}: ${Math.round(secs)} s of speech on this phone${per.length?` (${per.join(' + ')} s just now)`:''}.`+
   (m?` The two voices separate on ${Math.round(m.ok*100)}% of two-second checks${m.ok<.8?', so expect some “not sure” answers: teaching each voice once more helps':''}.`:' Teach the other voice too, then switch recognition on.'))}
 async function test(ui){if(busy)return;const m=model();if(!m){ui.status('Teach both voices on this phone first.');return}
  busy=true;let opened=false;try{if(!cap.ctx){await open();opened=true}}catch(e){busy=false;ui.status('The microphone is blocked for this page.');return}
  try{ui.read('Say a full sentence, like “what do we need for Thursday’s dinner?”','Testing: speak now');cap.buf=[];
   for(let s=4;s>0;s--){ui.meter((4-s)/4,`${s}…`);await sleep(1000)}
   const L=VP.lastLine(join(cap.buf),cap.sr);cap.buf=null;const d=L&&L.frames?VP.decide(m,L.frames):null;
   ui.done(!d?`Too short to tell (${L?L.secs:0} s of speech; it needs ${VP.MIN_S} s).`:
    d.who?`That sounded like ${d.who} (margin ${d.margin}, needs ${d.need}).`:
    d.why==='too_close'?`Not sure: closest is ${d.best}, but only by ${d.margin} (needs ${d.need}).`:`Not sure: that didn’t sound like anyone taught on this phone.`)}
  finally{cap.buf=null;busy=false;if(opened&&!(cap.want&&enabled()))close()}}
 function forget(){db={v:1,people:{}};M=null;store();ls.set('vidon',false);if(!cap.buf)close()}
 // ---- the section under Voice ----
 function section(){const k=known(),tk=n=>db.people[n]&&db.people[n].takes||[];
  return `<h3 style="font-size:18px;margin-top:8px">Who’s speaking</h3>
  <p class="sm mut">This phone can learn each person’s voice, so a “Hey Kitchen” command is ticked under the right name. The voiceprint stays on this phone: it is never sent anywhere, and no recording is kept. Teach each voice on every phone that will listen.</p>
  ${NAMES.map(n=>`<div style="display:flex;gap:8px;align-items:center;margin:6px 0"><span style="flex:1">${esc(n)}<span class="sm mut"> · ${tk(n).length?Math.round(tk(n).reduce((a,t)=>a+t.secs,0))+' s taught':'not taught yet'}</span></span><button type="button" data-vteach="${esc(n)}">${tk(n).length?'Teach more':'Teach voice'}</button></div>`).join('')}
  <div id="vidread" hidden style="border:1px solid var(--edge);border-radius:14px;padding:12px;margin:8px 0"><p class="sm mut" id="vidstate"></p><p id="vidtext" style="font-size:18px;line-height:1.45"></p>
   <div style="height:6px;border-radius:3px;background:var(--edge);overflow:hidden"><i id="vidbar" style="display:block;height:100%;width:0;background:var(--acc)"></i></div><p class="sm mut" id="vidhint"></p><button type="button" id="vidstop">Stop</button></div>
  <p class="sm" id="vidstatus" aria-live="polite"></p>
  <label style="display:flex;gap:10px;align-items:center"><input type="checkbox" id="vidon" style="width:auto;margin:0" ${ls.get('vidon',false)&&k.length>1?'checked':''} ${k.length>1?'':'disabled'}> Recognise voices on this phone</label>
  <div class="ctl" style="justify-content:flex-start"><button type="button" id="vidtest" ${k.length>1?'':'disabled'}>Test</button><button type="button" id="vidforget" ${k.length?'':'disabled'}>Forget voices on this phone</button></div>`}
 function bind(d,hf){const q=s=>d.querySelector(s),box=q('#vidread');
  const ui={read(t,s){box.hidden=false;q('#vidtext').textContent=t;q('#vidstate').textContent=s;q('#vidbar').style.width='0';q('#vidhint').textContent=''},
   meter(f,h){q('#vidbar').style.width=Math.min(100,Math.round(f*100))+'%';q('#vidhint').textContent=h},
   status(t){q('#vidstatus').textContent=t},
   done(t){box.hidden=true;q('#vidstatus').textContent=t;const s=d.querySelector('#vidsec');if(s){s.innerHTML=section();bind(d,hf);q('#vidstatus').textContent=t}}};
  d.querySelectorAll('[data-vteach]').forEach(b=>b.onclick=async()=>{const was=hf.on;if(was)hf.pause();try{await teach(b.dataset.vteach,ui)}finally{if(was)hf.resume()}});
  q('#vidstop').onclick=()=>{stop=true};
  q('#vidtest').onclick=async()=>{const was=hf.on;if(was)hf.pause();try{await test(ui)}finally{if(was)hf.resume()}};
  q('#vidforget').onclick=()=>{forget();ui.done('Voices forgotten on this phone.')};
  q('#vidon').onchange=e=>{ls.set('vidon',e.target.checked);follow(cap.want)}}
 window.klSpeaker=speaker;
 return{follow,clash,speaker,section,bind,get last(){return last},get enabled(){return enabled()}}})();

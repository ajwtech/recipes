// Checks vp.js on synthetic voices (pulse trains through formant filters): two "people" with different pitch and
// vocal-tract length, enrolled from three takes each, then scored on short lines. It proves the plumbing, not the
// accuracy on real voices, which has to be measured on the phones.
const VP=require('./vp.js');
let seed=42;const rnd=()=>((seed=(seed*1664525+1013904223)>>>0)/4294967296);
const VOW=[[730,1090,2440],[270,2290,3010],[530,1840,2480],[570,840,2410],[440,1020,2240],[300,870,2240],[660,1720,2410],[490,1350,1690]];
function voice(p,secs,sr){const x=new Float32Array(Math.round(secs*sr));let ph=0,i=0;
 while(i<x.length){const seg=Math.round((.12+rnd()*.25)*sr),v=VOW[Math.floor(rnd()*VOW.length)],gap=rnd()<.25?Math.round(.15*sr):0;
  const f=v.map(h=>h*p.tract),bw=[80,110,160].map(b=>b*p.tract),st=f.map(()=>[0,0]);
  const co=f.map((fc,k)=>{const r=Math.exp(-Math.PI*bw[k]/sr),th=2*Math.PI*fc/sr;return[2*r*Math.cos(th),-r*r,1-r]});
  for(let j=0;j<seg&&i<x.length;j++,i++){const f0=p.f0*(1+.08*Math.sin(i/sr*3+p.f0)+.02*(rnd()-.5));ph+=f0/sr;let e=0;if(ph>=1){ph-=1;e=1}
   e+= .02*(rnd()-.5);let y=0;for(let k=0;k<3;k++){const c=co[k],s=st[k],o=c[2]*e+c[0]*s[0]+c[1]*s[1];s[1]=s[0];s[0]=o;y+=o*(k===0?1:k===1?.7:.4)}
   x[i]=y*.05*p.amp}
  for(let j=0;j<gap&&i<x.length;j++,i++)x[i]=.0005*(rnd()-.5)}
 return x}
const A={f0:115,tract:1,amp:1},B={f0:205,tract:1.16,amp:.8},C={f0:160,tract:1.07,amp:.9};
let fail=0;const ok=(c,m)=>{if(!c){fail++;console.log('FAIL',m)}};
for(const sr of[16000,48000]){
 const people={};for(const[n,p]of[['A',A],['B',B]])for(let k=0;k<3;k++){const t=VP.take(voice(p,11,sr),sr);ok(t.secs>=VP.SAMPLE_MIN_S,`take ${n}${k} ${t.secs}s at ${sr}`);VP.add(people[n]=people[n]||{},{dev:'test',at:k,...t})}
 const M=VP.build(people);ok(M.names.length===2,'two models');ok(M.ok>.9,`calibration ${M.ok} thr ${M.thr}`);
 let right=0,wrong=0,unsure=0,n=0;
 for(const[n0,p]of[['A',A],['B',B]])for(let k=0;k<10;k++){const pad=new Float32Array(Math.round(.6*sr)).map(()=>.0005*(rnd()-.5));
  const line=voice(p,2.2,sr),buf=new Float32Array(pad.length*2+line.length);buf.set(pad);buf.set(line,pad.length);buf.set(pad,pad.length+line.length);
  const L=VP.lastLine(buf,sr);n++;if(!L||!L.frames){unsure++;continue}const d=VP.decide(M,L.frames);if(d.who===n0)right++;else if(d.who)wrong++;else unsure++}
 console.log(`sr ${sr}: thr ${M.thr}, calibration ${M.ok}, lines right ${right}/${n}, wrong ${wrong}, not sure ${unsure}`);
 ok(wrong===0,'no wrong names');ok(right>=16,'most lines named');
 const short=VP.lastLine(voice(A,.8,sr),sr);ok(!short||!short.frames,'under 1.5 s is not scored');
 ok(VP.decide({names:['A'],g:{},cal:{}},[]).why==='need_two','one voice is not enough')}
const p={takes:[]};for(let i=0;i<20;i++)VP.add(p,{dev:i<16?'phone':'laptop',at:i,secs:7,f:[]});ok(p.takes.length===15&&p.takes.filter(t=>t.dev==='laptop').length===4,'15 takes, busiest device trimmed');
console.log(fail?`${fail} voiceprint checks failed`:'voiceprint checks pass');process.exit(fail?1:0);

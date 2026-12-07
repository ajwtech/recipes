/* ---------- voiceprints, computed on the phone ----------
   Tells the household's voices apart without sending audio anywhere. Adapted from a speaker-ID module that runs on a
   server with a neural voice encoder; a phone page can't run that, so this uses classic speaker features instead:
   mel cepstra (MFCC) of the speech frames, one small Gaussian mixture per person, and the per-frame log-likelihood
   ratio between the best and the next-best person. Kept from the original: a line needs 1.5 s of speech to be scored,
   a take needs 6 s, at most 15 takes per person (the oldest from the busiest device goes first), and the answer must
   clear both a floor and a margin over the next person, or it is "not sure".
   A voiceprint here is the stored cepstra of the enrolment takes (every second frame, rounded), never the audio. */
const VP=(()=>{
 const NMEL=40,NCEP=19,MIN_S=1.5,SAMPLE_MIN_S=6,MAX_TAKES=15,KMAX=8,STRIDE=2,CHUNK=100;
 // ---- signal ----
 const cache={};
 function fft(re,im){const n=re.length;
  for(let i=1,j=0;i<n;i++){let b=n>>1;for(;j&b;b>>=1)j^=b;j^=b;if(i<j){let t=re[i];re[i]=re[j];re[j]=t;t=im[i];im[i]=im[j];im[j]=t}}
  for(let len=2;len<=n;len<<=1){const a=-2*Math.PI/len,wr=Math.cos(a),wi=Math.sin(a);
   for(let i=0;i<n;i+=len){let cr=1,ci=0;for(let j=0;j<len/2;j++){const u=i+j,v=u+len/2,tr=re[v]*cr-im[v]*ci,ti=re[v]*ci+im[v]*cr;
    re[v]=re[u]-tr;im[v]=im[u]-ti;re[u]+=tr;im[u]+=ti;const nr=cr*wr-ci*wi;ci=cr*wi+ci*wr;cr=nr}}}}
 const mel=f=>2595*Math.log10(1+f/700),imel=m=>700*(Math.pow(10,m/2595)-1);
 function setup(sr){if(cache[sr])return cache[sr];
  const N=Math.round(.025*sr),H=Math.round(.010*sr);let nfft=1;while(nfft<N)nfft<<=1;
  const win=new Float32Array(N);for(let i=0;i<N;i++)win[i]=.54-.46*Math.cos(2*Math.PI*i/(N-1));
  const lo=mel(100),hi=mel(Math.min(7600,sr/2-100)),pts=[];for(let i=0;i<NMEL+2;i++)pts.push(imel(lo+(hi-lo)*i/(NMEL+1))*nfft/sr);
  const fb=[];for(let m=0;m<NMEL;m++){const a=pts[m],b=pts[m+1],c=pts[m+2],row=[];
   for(let k=Math.floor(a);k<=Math.ceil(c)&&k<=nfft/2;k++){const w=k<a||k>c?0:k<=b?(k-a)/Math.max(b-a,1e-9):(c-k)/Math.max(c-b,1e-9);if(w>0)row.push([k,w])}fb.push(row)}
  const dct=[];for(let c=1;c<=NCEP;c++){const r=new Float32Array(NMEL);for(let m=0;m<NMEL;m++)r[m]=Math.sqrt(2/NMEL)*Math.cos(Math.PI*c*(m+.5)/NMEL);dct.push(r)}
  return cache[sr]={N,H,nfft,win,fb,dct}}
 // per-frame loudness in dB (full scale), at 100 frames a second
 function levels(x,sr){const{N,H}=setup(sr),out=[];for(let s=0;s+N<=x.length;s+=H){let e=0;for(let i=0;i<N;i++)e+=x[s+i]*x[s+i];out.push(10*Math.log10(e/N+1e-12))}return out}
 // which frames are speech: well above this stretch's own quiet floor
 function speechMask(db){if(!db.length)return[];const s=[...db].sort((a,b)=>a-b),floor=s[Math.floor(s.length*.05)],top=s[Math.floor(s.length*.9)];
  // quiet room: speech is well above the floor; steady talking: anything within 15 dB of the loud parts
  const thr=Math.max(floor+6,Math.min(floor+9,top-15),-60);
  return db.map(v=>v>thr)}
 function mfcc(x,sr,idx){const{N,H,nfft,win,fb,dct}=setup(sr),re=new Float64Array(nfft),im=new Float64Array(nfft),out=[],lm=new Float64Array(NMEL);
  for(const f of idx){const s=f*H;re.fill(0);im.fill(0);for(let i=0;i<N;i++)re[i]=((x[s+i]||0)-.97*((s+i>0?x[s+i-1]:0)||0))*win[i];fft(re,im);
   for(let m=0;m<NMEL;m++){let e=0;for(const[k,w]of fb[m])e+=w*(re[k]*re[k]+im[k]*im[k]);lm[m]=Math.log(e+1e-10)}
   const c=new Float32Array(NCEP);for(let j=0;j<NCEP;j++){let v=0;const r=dct[j];for(let m=0;m<NMEL;m++)v+=r[m]*lm[m];c[j]=v}out.push(c)}
  return out}
 // a whole enrolment take: every speech frame's cepstra, then every second one kept, rounded
 function take(x,sr){const db=levels(x,sr),mk=speechMask(db),idx=[];mk.forEach((v,i)=>{if(v)idx.push(i)});
  const secs=idx.length/100,fr=mfcc(x,sr,idx.filter((_,i)=>i%STRIDE===0)),f=[];
  for(const c of fr)for(let j=0;j<NCEP;j++)f.push(Math.round(c[j]*100)/100);
  return{secs:Math.round(secs*10)/10,f}}
 // the last thing said in a rolling buffer: speech that ended within the last 2.5 s, back to a gap of more than 0.7 s
 // (its last 4 s of speech are scored, which is plenty and keeps the phone quick)
 function lastLine(x,sr){const db=levels(x,sr),mk=speechMask(db),n=mk.length;let e=n-1;
  while(e>=0&&!mk[e]&&n-1-e<250)e--;if(e<0||!mk[e])return null;
  let s=e,gap=0;for(let i=e;i>=0;i--){if(mk[i]){s=i;gap=0}else if(++gap>70)break}
  let idx=[];for(let i=s;i<=e;i++)if(mk[i])idx.push(i);const secs=idx.length/100;idx=idx.slice(-400);
  return{secs,frames:secs>=MIN_S?mfcc(x,sr,idx):null}}
 // ---- models ----
 const rows=f=>{const o=[];for(let i=0;i+NCEP<=f.length;i+=NCEP)o.push(Float32Array.from(f.slice(i,i+NCEP)));return o};
 function rng(seed){let s=seed>>>0||1;return()=>((s=(s*1664525+1013904223)>>>0)/4294967296)}
 function train(X){const n=X.length,d=NCEP,K=Math.max(1,Math.min(KMAX,Math.floor(n/60)));if(!n)return null;
  const gm=new Float64Array(d),gv=new Float64Array(d);for(const x of X)for(let j=0;j<d;j++)gm[j]+=x[j]/n;for(const x of X)for(let j=0;j<d;j++)gv[j]+=(x[j]-gm[j])**2/n;
  const floor=Array.from(gv,v=>Math.max(v*.01,1e-4)),r=rng(n*31+7);
  let mu=[];for(let k=0;k<K;k++)mu.push(Float64Array.from(X[Math.floor(r()*n)]));
  const lab=new Int32Array(n);
  for(let it=0;it<10;it++){for(let i=0;i<n;i++){let b=0,bd=1e30;for(let k=0;k<K;k++){let dd=0;for(let j=0;j<d;j++)dd+=(X[i][j]-mu[k][j])**2/gv[j];if(dd<bd){bd=dd;b=k}}lab[i]=b}
   const cnt=new Float64Array(K),sm=mu.map(()=>new Float64Array(d));for(let i=0;i<n;i++){cnt[lab[i]]++;for(let j=0;j<d;j++)sm[lab[i]][j]+=X[i][j]}
   for(let k=0;k<K;k++)if(cnt[k])for(let j=0;j<d;j++)mu[k][j]=sm[k][j]/cnt[k];else mu[k]=Float64Array.from(X[Math.floor(r()*n)])}
  let w=new Float64Array(K).fill(1/K),va=mu.map(()=>Float64Array.from(gv));
  const R=new Float64Array(n*K);
  for(let it=0;it<12;it++){const g=prep({w,mu,va});
   for(let i=0;i<n;i++){let m=-1e30;for(let k=0;k<K;k++){const l=comp(g,k,X[i]);R[i*K+k]=l;if(l>m)m=l}let s=0;for(let k=0;k<K;k++){const e=Math.exp(R[i*K+k]-m);R[i*K+k]=e;s+=e}for(let k=0;k<K;k++)R[i*K+k]/=s}
   for(let k=0;k<K;k++){let nk=0;const m=new Float64Array(d),v=new Float64Array(d);for(let i=0;i<n;i++){const q=R[i*K+k];nk+=q;for(let j=0;j<d;j++)m[j]+=q*X[i][j]}
    if(nk<1e-6){w[k]=1e-6;continue}for(let j=0;j<d;j++)m[j]/=nk;for(let i=0;i<n;i++){const q=R[i*K+k];if(q<1e-8)continue;for(let j=0;j<d;j++)v[j]+=q*(X[i][j]-m[j])**2}
    for(let j=0;j<d;j++)v[j]=Math.max(v[j]/nk,floor[j]);w[k]=nk/n;mu[k]=m;va[k]=v}}
  return{w:Array.from(w),mu:mu.map(a=>Array.from(a)),va:va.map(a=>Array.from(a))}}
 function prep(g){if(g._c)return g;g._c=g.w.map((w,k)=>{let c=Math.log(Math.max(w,1e-12));for(const v of g.va[k])c-=.5*Math.log(2*Math.PI*v);return c});g._iv=g.va.map(v=>v.map(x=>1/x));return g}
 function comp(g,k,x){const m=g.mu[k],iv=g._iv[k];let s=0;for(let j=0;j<m.length;j++){const t=x[j]-m[j];s+=t*t*iv[j]}return g._c[k]-.5*s}
 function avgLL(g,X){prep(g);let t=0;const K=g.w.length;for(const x of X){let m=-1e30;const l=[];for(let k=0;k<K;k++){const v=comp(g,k,x);l.push(v);if(v>m)m=v}let s=0;for(const v of l)s+=Math.exp(v-m);t+=m+Math.log(s)}return t/Math.max(1,X.length)}
 const chunks=X=>{const o=[];for(let i=0;i+CHUNK/2<=X.length;i+=CHUNK)o.push(X.slice(i,i+CHUNK));return o};
 const pct=(a,p)=>{if(!a.length)return 0;const s=[...a].sort((x,y)=>x-y);return s[Math.min(s.length-1,Math.floor(p*s.length))]};
 // people: {name:{takes:[{dev,at,secs,f}]}} → models plus a threshold measured from held-out takes
 function build(people){const names=Object.keys(people).filter(n=>people[n].takes&&people[n].takes.length),full={},X={};
  for(const n of names){X[n]=people[n].takes.map(t=>rows(t.f));full[n]=train([].concat(...X[n]))}
  const cal={},all=[];
  for(const n of names){const own=[],llr=[];const tk=X[n];
   tk.forEach((held,i)=>{const g=tk.length>1?train([].concat(...tk.filter((_,j)=>j!==i))):full[n];
    for(const c of chunks(held)){const a=avgLL(g,c);own.push(a);const o=names.filter(m=>m!==n).map(m=>avgLL(full[m],c));if(o.length)llr.push(a-Math.max(...o))}});
   const mean=own.reduce((a,b)=>a+b,0)/Math.max(1,own.length),sd=Math.sqrt(own.reduce((a,b)=>a+(b-mean)**2,0)/Math.max(1,own.length));
   cal[n]={mean,sd,p10:pct(llr,.1),med:pct(llr,.5)};all.push(...llr)}
  const p10=names.length>1?Math.min(...names.map(n=>cal[n].p10)):0,thr=Math.max(.15,Math.min(1.5,.5*p10));
  const ok=all.length?all.filter(v=>v>=thr).length/all.length:0;
  return{names,g:full,cal,thr,ok:Math.round(ok*100)/100}}
 // who said these frames? {who|null, best, score, next, margin, need, why}
 function decide(M,frames){if(!M||M.names.length<2)return{who:null,why:'need_two'};if(!frames)return{who:null,why:'too_short'};
  const sc=M.names.map(n=>[n,avgLL(M.g[n],frames)]).sort((a,b)=>b[1]-a[1]),[best,s1]=sc[0],[next,s2]=sc[1],margin=s1-s2,c=M.cal[best];
  const r={best,score:Math.round(s1*100)/100,next,margin:Math.round(margin*100)/100,need:Math.round(M.thr*100)/100};
  if(margin<M.thr)return{...r,who:null,why:'too_close'};
  if(c&&s1<c.mean-Math.max(4*c.sd,2.5))return{...r,who:null,why:'unlike_anyone'};
  return{...r,who:best,why:'ok'}}
 // add a take, keeping at most 15 per person: when full, the oldest take from the device with the most goes
 function add(person,t){const tk=person.takes=person.takes||[];tk.push(t);
  while(tk.length>MAX_TAKES){const c={};tk.forEach(x=>c[x.dev]=(c[x.dev]||0)+1);const dev=Object.keys(c).sort((a,b)=>c[b]-c[a])[0];tk.splice(tk.findIndex(x=>x.dev===dev),1)}return person}
 return{take,lastLine,build,decide,add,levels,speechMask,mfcc,train,avgLL,MIN_S,SAMPLE_MIN_S}})();
if(typeof module!=='undefined')module.exports=VP;

/* ---------- wake words ----------
   One shared wake word for local commands ("Hey Kitchen") and one AI wake word per person ("Hey Chef", "Hey Sous" by default).
   WAKE.match(text, words) finds the first wake phrase in text and says who it is for.
     words: {kitchen:'kitchen', <person>:'chef', <person>:'sous', ...}  (the kitchen entry is added if missing)
     returns {who, rest, at} or null. who is 'kitchen' or a person's name. rest is what follows the wake phrase.
   Rules:
     - a wake phrase is a prefix (hey, hi, ok, okay; "a" also counts for kitchen, since "hey" is often heard as "a")
       directly followed by the word, with only punctuation or spaces between. "Hey, chef" counts; "hey there chef" does not.
     - speech recognition spellings are accepted: sous = sue, soo, su, sioux, sushi, and any of them with "chef" after it.
     - when two words could match at the same place, the longer match wins, so "hey sous chef" is Sous, never Chef,
       and with custom words "chef bob" beats "chef".
     - "kitchen" at the very start also counts, with no prefix ("Kitchen, next step"). */
const WAKE=(()=>{
 const esc=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
 const norm=w=>String(w||'').toLowerCase().replace(/^\s*(hey|hi|ok|okay)\b[\s,]*/,'').replace(/[^a-z0-9' ]+/g,' ').replace(/\s+/g,' ').trim();
 const SOUS="(?:sous|sue|soo|su|sioux|sushi|zu)";
 function alt(w){w=norm(w);if(!w)return null;
  if(w==='kitchen')return "kitchen";
  if(w==='chef')return "(?:chef|shef)";
  if(w==='sous'||w==='sous chef')return SOUS+"(?:[\\s-]*(?:chef|shef))?";
  return w.split(' ').map(x=>x==='sous'?SOUS:x==='chef'?"(?:chef|shef)":esc(x)).join("[\\s,-]+")}
 function match(text,words){const t=String(text||'');const list=[];const seen=new Set;
  const all=Object.assign({kitchen:'kitchen'},words||{});
  for(const who in all){const a=alt(all[who]);if(!a)continue;
   const pre=who==='kitchen'?"(?:hey|hi|okay|ok|a)":"(?:hey|hi|okay|ok)";
   list.push({who,re:new RegExp("\\b"+pre+"[\\s,.!:-]+("+a+")\\b[\\s,.!?:-]*","ig")});
   if(who==='kitchen')list.push({who,re:/^\s*(kitchen)\b[\s,.!?:-]*/ig,lead:true})}
  let best=null;
  for(const L of list){L.re.lastIndex=0;let m;while((m=L.re.exec(t))){const at=m.index,len=m[1].length;
    if(!best||at<best.at||(at===best.at&&len>best.len)||(at===best.at&&len===best.len&&best.who==='kitchen'&&L.who!=='kitchen'))best={who:L.who,at,len,end:at+m[0].length};
    if(!L.re.global)break}}
  // a longer word that starts inside a shorter match at the same prefix wins ("hey sous chef" vs "hey sous")
  return best?{who:best.who,at:best.at,rest:t.slice(best.end).trim()}:null}
 // the words each person's phone listens for; defaults by position: first person Chef, second Sous
 function defaults(names){const o={};(names||[]).forEach((n,i)=>o[n]=i===1?'sous':i===0?'chef':'chef '+String(n).toLowerCase());return o}
 return{match,defaults,norm}})();
if(typeof module!=='undefined')module.exports=WAKE;

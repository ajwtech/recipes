/* ---------- wake words ----------
   One shared wake word for local commands ("Hey Kitchen") and one AI wake word per person ("Hey Chef", "Hey Sous" by default).
   WAKE.match(text, words) finds the first wake phrase in text and says who it is for.
     words: {kitchen:'kitchen', <person>:'chef', <person>:'sous', ...}  (the kitchen entry is added if missing)
     returns {who, rest, at} or null. who is 'kitchen' or a person's name. rest is what follows the wake phrase.
   Rules:
     - a wake phrase is a prefix (hey, hay, hi, ok, okay) directly followed by the word, with only punctuation or spaces
       between ("hey chef", "Hey, chef", "heychef"). "hey there chef" does not count.
     - speech recognition often hears "hey" as "a", "ay" or "eh": those count only at the start of what was heard
       ("a chef, what's for dinner"), so "she wants to be a chef" or "we need a kitchen timer" does not count.
     - the word alone at the very start counts too ("Chef, what's for dinner", "Kitchen, next step").
     - chef is also heard as shef, sheff, chefs, and after hey/hay/hi/ok also as jeff or chief.
     - speech recognition spellings are accepted: sous = sue, soo, su, sioux, sushi, and any of them with "chef" after it.
     - when two words could match at the same place, the longer match wins, so "hey sous chef" is Sous, never Chef,
       and with custom words "chef bob" beats "chef".
     - "kitchen" at the very start also counts, with no prefix ("Kitchen, next step"). */
const WAKE=(()=>{
 const esc=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
 const norm=w=>String(w||'').toLowerCase().replace(/^\s*(hey|hi|ok|okay)\b[\s,]*/,'').replace(/[^a-z0-9' ]+/g,' ').replace(/\s+/g,' ').trim();
 const SOUS="(?:sous|sue|soo|su|sioux|sushi|zu)";
 const CHEF="(?:chef'?s|chef|sheff|shef)",CHEF_LOOSE="(?:chef'?s|chef|sheff|shef|jeff|chief)",KITCHEN="(?:kitchen'?s|kitchen|kitchin)";
 // the pattern for a word; loose = after a clear "hey", where a few more mishearings are safe
 function alt(w,loose){w=norm(w);if(!w)return null;const C=loose?CHEF_LOOSE:CHEF;
  if(w==='kitchen')return KITCHEN;
  if(w==='chef')return C;
  if(w==='sous'||w==='sous chef')return SOUS+"(?:[\\s-]*"+C+")?";
  return w.split(' ').map(x=>x==='sous'?SOUS:x==='chef'?C:esc(x)).join("[\\s,-]+")}
 // a bare word at the start: only the plain spellings, so "Sue, ..." or "Jeff, ..." said to a person doesn't count
 function bare(w){w=norm(w);if(!w)return null;
  if(w==='kitchen')return KITCHEN;
  if(w==='chef')return CHEF;
  if(w==='sous'||w==='sous chef')return "(?:sous|sue|soo|su)[\\s-]*"+CHEF+"|sous";
  return w.split(' ').map(x=>x==='chef'?CHEF:esc(x)).join("[\\s,-]+")}
 const END="\\b[\\s,.!?:-]*";
 const STRONG="(?:(?:hey|hay)[\\s,.!:-]*|(?:hi|okay|ok)[\\s,.!:-]+)",WEAK="(?:a|ay|eh|uh)[\\s,.!:-]+";
 function match(text,words){const t=String(text||'');const list=[];
  const all=Object.assign({kitchen:'kitchen'},words||{});
  for(const who in all){const a=alt(all[who],true),a0=alt(all[who]),b=bare(all[who]);if(!a)continue;
   list.push({who,re:new RegExp("\\b"+STRONG+"("+a+")"+END,"ig")});
   // "a chef ...", "a kitchen ...": only at the start
   list.push({who,re:new RegExp("^\\s*"+WEAK+"("+a0+")"+END,"ig")});
   if(b)list.push({who,re:new RegExp("^\\s*("+b+")"+END,"ig")})}
  let best=null;
  for(const L of list){L.re.lastIndex=0;let m;while((m=L.re.exec(t))){const at=m.index,len=m[1].length;
    if(!best||at<best.at||(at===best.at&&len>best.len)||(at===best.at&&len===best.len&&best.who==='kitchen'&&L.who!=='kitchen'))best={who:L.who,at,len,end:at+m[0].length};
    if(!L.re.global||m[0].length===0)break}}
  return best?{who:best.who,at:best.at,rest:t.slice(best.end).trim()}:null}
 // the words each person's phone listens for; defaults by position: first person Chef, second Sous
 function defaults(names){const o={};(names||[]).forEach((n,i)=>o[n]=i===1?'sous':i===0?'chef':'chef '+String(n).toLowerCase());return o}
 return{match,defaults,norm}})();
if(typeof module!=='undefined')module.exports=WAKE;

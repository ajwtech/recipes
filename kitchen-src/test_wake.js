// node test_wake.js  (run by make.py on every build)
const W=require('./wake.js');
const P={Ann:'chef',Ben:'sous'};
const cases=[
 ['hey chef what can I make with leftover rice','Ann','what can I make with leftover rice'],
 ['Hey, chef. What goes with salmon?','Ann','What goes with salmon?'],
 ['hey sous chef next step','Ben','next step'],
 ['hey sue chef how long does rice take','Ben','how long does rice take'],
 ['hey soo chef what time is it','Ben','what time is it'],
 ['hey sushi chef thanks','Ben','thanks'],
 ['hey sous what is for dinner','Ben','what is for dinner'],
 ['hey sue what is for dinner','Ben','what is for dinner'],
 ['hey sioux, set a timer','Ben','set a timer'],
 ['okay chef','Ann',''],
 ['hey there chef how are you',null,null],
 ['we need a sous chef in here',null,null],
 ['the chef said hey',null,null],
 ['hey kitchen next step','kitchen','next step'],
 ['a kitchen mark it done','kitchen','mark it done'],
 ['Kitchen, next step','kitchen','next step'],
 ['I think hey kitchen go to the fridge','kitchen','go to the fridge'],
 ['hey chef and hey kitchen','Ann','and hey kitchen'],
 ['hey chef-bob what now','Ann','bob what now'],
 // speech recognition spellings of "hey chef"
 ['Hey Chef.','Ann',''],
 ['hey shef what is for dinner','Ann','what is for dinner'],
 ['hay chef what is for dinner','Ann','what is for dinner'],
 ['heychef what is for dinner','Ann','what is for dinner'],
 ['hey jeff do I have a menu for next week yet','Ann','do I have a menu for next week yet'],
 ['hey chief what is for dinner','Ann','what is for dinner'],
 ['hey chefs what is for dinner','Ann','what is for dinner'],
 ['A chef, what is for dinner?','Ann','what is for dinner?'],
 ['eh chef what is for dinner','Ann','what is for dinner'],
 ['okay chef do I have a menu for next week yet','Ann','do I have a menu for next week yet'],
 ['Chef, what is for dinner?','Ann','what is for dinner?'],
 ['chef what is for dinner','Ann','what is for dinner'],
 ['hey sous chef','Ben',''],
 ['a sous chef what now','Ben','what now'],
 ['sous chef what now','Ben','what now'],
 ['hey kitchens next step','kitchen','next step'],
 ['hey kitchin next step','kitchen','next step'],
 // ordinary kitchen talk must not wake anything
 ['she wants to be a chef someday',null,null],
 ['that chef on TV makes this',null,null],
 ['jeff said the pasta was good',null,null],
 ['Jeff, can you grab the salt',null,null],
 ['Sue, can you grab the salt',null,null],
 ['the chief thing is the sauce',null,null],
 ['ask a chef how long to rest it',null,null],
 ['they chef it up nicely',null,null],
 ['the sushi place was closed',null,null],
 ['we need a kitchen timer',null,null],
 ['a kitchen next step','kitchen','next step'],
];
const C={Ann:'chef',Ben:'chef bob'};
const custom=[
 ['hey chef bob what now','Ben','what now'],
 ['hey chef what now','Ann','what now'],
 ['hey, chef, bob, hello','Ben','hello'],
];
let bad=0;
const run=(set,words)=>{for(const [t,who,rest] of set){const m=W.match(t,words);const got=m?m.who:null,gr=m?m.rest:null;
 if(got!==who||(who&&gr!==rest)){bad++;console.log('FAIL',JSON.stringify(t),'want',who,JSON.stringify(rest),'got',got,JSON.stringify(gr))}}};
run(cases,P);run(custom,C);
const d=W.defaults(['Ann','Ben']);if(d.Ann!=='chef'||d.Ben!=='sous'){bad++;console.log('FAIL defaults',d)}
if(bad){console.log(bad+' wake test(s) failed');process.exit(1)}else console.log('wake tests: '+(cases.length+custom.length+1)+' passed')

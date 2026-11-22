'use strict';
// How people really speak: changes of mind, pauses (|), new lines (||), misheard words
// and stories told in everyday language. "~" means: offered at some point.
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('fs'),path=require('path'),vm=require('vm');
const JS=path.join(__dirname,'..','src','renderer','js')+'/';
const src=['bible','scripture-references','detection-policy','detection-groups','auto-scripture','bible-stories','ai-detection'].map(f=>new vm.Script(fs.readFileSync(JS+f+'.js','utf8')));
let rows;async function run(text){let now=1e12,seq=0;const timers=new Map(),window={},cards=new Map(),order=[];class Clock extends Date{constructor(...a){a.length?super(...a):super(now);}static now(){return now;}}
const c=vm.createContext({window,console:{log(){},warn(){}},Date:Clock,AbortController,setTimeout:(fn,ms=0)=>{timers.set(++seq,{fn,at:now+Math.max(0,ms)});return seq;},clearTimeout:i=>timers.delete(i)});src.forEach(s=>s.runInContext(c));const db=window.BibleDB;
if(!rows){rows=[];db.ALL_BOOKS.forEach((b,i)=>{for(let ch=1;db.isValidReference(b,ch);ch++)for(let v=1;db.isValidReference(b,ch,v);v++)rows.push({b:i+1,c:ch,v,t:`p${i}x${ch}x${v}`});});}db.loadFromJSON(rows,'KJV');
window.AIDetection.init('',d=>{if(d.action==='supersede'){order.push('-'+d.ref);cards.delete(d.eventKey);return true;}if(!d.isUpdate)order.push((d.autoEligible?'':'?')+(d.story?'STORY ':'')+d.ref);cards.set(d.eventKey,d);return true;},{getSettings:()=>({confidenceThreshold:.75})});
const wait=async ms=>{const end=now+ms;for(;;){const n=[...timers].filter(([,t])=>t.at<=end).sort((a,b)=>a[1].at-b[1].at)[0];if(!n)break;timers.delete(n[0]);now=Math.max(now,n[1].at);n[1].fn();await null;await null;}now=end;};
const fix=(t=>window.ScriptureReferences.create(db).repair(t));let line=0;for(const part of text.split('||')){const w=part.replace(/\|/g,' | ').split(/\s+/).filter(Boolean);let s='';for(const x of w){if(x==='|'){window.AIDetection.processText(fix(s),false,{id:'L'+line,live:true,tail:'paused'});await wait(900);continue;}s+=(s?' ':'')+x;window.AIDetection.processText(fix(s),false,{id:'L'+line,live:true,tail:'speaking'});await wait(280);}window.AIDetection.processText(fix(s),false,{id:'L'+line,live:true,tail:'paused'});await wait(500);window.AIDetection.processText(fix(s),false,{id:'L'+line++});await wait(900);}
return order.join('  ');}
const CASES=[
  ["Genesis 1:2", "exodus chapter 3 | oh no it's not exodus | genesis chapter 1 verse 2"],
  ["Genesis 1:1", "open exodus chapter 3 oh no it's not exodus genesis chapter 1 verse 1"],
  ["Exodus 3:1", "i want you to open | genesis | no exodus chapter | three verse one"],
  ["Exodus 3:4", "genesis chapter no open exodus chapter three verse four"],
  ["Genesis 1:3", "open exodus chapter 3 no no no sorry genesis 1 3"],
  ["John 3:16", "let us go to john chapter 3 | verse | 16"],
  ["John 4:16", "john chapter 3 no 4 verse 16"],
  ["John 4:16", "john 3 16 no sorry chapter 4 verse 16"],
  ["Luke 3:16", "john chapter 3 verse 16 no i mean luke chapter 3 verse 16"],
  ["Luke 3:16", "john chapter 3 verse 16 no i mean luke"],
  ["Luke 3:16", "john chapter 3 verse 16 sorry not john luke"],
  ["Genesis 1:1", "exodus 3 || no it's not exodus it's genesis || chapter 1 verse 1"],
  ["Genesis 6:1", "open genesis chapter 5 || verse 2 || no maybe chapter 6"],
  ["Romans 8:28", "romans 8 verse 18 no 28"],
  ["Romans 8:28", "romans 8 verse 18 not 18 verse 28"],
  ["Exodus 3:1", "exodus shippant 3 verse 1"],
  ["Exodus 3:1", "exodus chapter || ture verse 1"],
  ["Exodus 3:1", "exodus chapter tree verse 1"],
  ["Exodus 2:1", "exodus chapter to verse 1"],
  ["Matthew 4:4", "matthew chapter for verse 4"],
  ["Psalms 23:1", "let us read psalm 23 || no leave that open psalm 24 || actually go back to psalm 23"],
  ["Psalms 24:1", "open psalm 23 | no leave that | psalm 24"],
  ["none", "genesis chapter | no open this instead"],
  ["none", "i am not from exodus i am from lagos"],
  ["Genesis 3:1", "genesis chapter | uh | chapter 3 verse 1"],
  ["1 John 1:9", "first john chapter 1 verse 9"],
  ["Acts 2:38", "instead of john 3 open acts 2 38"],
  ["Acts 2:38", "forget john 3 16 let us read acts chapter 2 verse 38"],
  ["Genesis 3:2", "genesis 3 verse 1 || next verse"],
  ["Genesis 3:1", "genesis 3 verse 2 || go back one verse"],
  ["~1 Samuel 17:1", "so david took five smooth stones and he had his sling and he faced the giant"],
  ["~Luke 15", "there was a man who had two sons and the younger one asked for his inheritance and wasted everything and he was feeding pigs and came back to his father"],
  ["~Daniel", "they threw daniel into the den of lions and god shut the mouths of the lions"],
  ["~Jonah", "god told him go to nineveh but he ran away on a ship and a big fish swallowed him three days"],
  ["~Exodus", "moses lifted his rod and the red sea parted and the children of israel walked on dry ground while pharaoh chased them"],
  ["Genesis 1:2", "Open Exodus chapter 30 no it's not Exodus a Genesis a chapter won verse to"],
  ["Exodus 3:1", "I want you to open a Genesis no Exodus a chapter 3 verse one"],
  ["Mark 4:35", "mark chapter 4 verse 35"],
  ["none", "he read the book for two hours and then went to church"],
  ["none", "we thank god for this day because there is no other god"],
  ["~1 Samuel 17:1", "goliath came out every day shouting at the army and david took his sling"],
  ["~Genesis 6:13", "noah built an ark because god said a flood was coming and the animals went in two by two"],
  ["~Luke 19:1", "he was a short man so he climbed a tree to see jesus and he was a tax collector"],
  ["~Matthew 14:22", "peter stepped out of the boat and walked on the water and began to sink"],
  ["~Daniel 3:1", "three hebrew boys refused to bow down and the king threw them in the furnace and there was a fourth man"],
  ["~John 11:1", "he had been dead four days and jesus wept and said roll away the stone"],
  ["~Mark 5:25", "she had been bleeding for twelve years and she touched the hem of his garment"],
  ["~Genesis 22:1", "abraham took his son isaac up the mountain to sacrifice him and god provided a ram in the thicket"],
  ["~Genesis 37:3", "joseph had a coat of many colours and his brothers sold him"],
  ["~Joshua 6:1", "they marched around the wall seven times and blew the trumpets and shouted at jericho"],
];
for(const [want,text] of CASES)test(text,async()=>{
  const got=(await run(text)).split('  ').filter(Boolean),shown=got.filter(x=>!/^[-?]/.test(x));
  if(want.startsWith('~'))assert.ok(got.some(x=>x.includes(want.slice(1))),got.join(', ')||'nothing');
  else assert.equal(shown.at(-1)||'none',want,got.join(', '));
});

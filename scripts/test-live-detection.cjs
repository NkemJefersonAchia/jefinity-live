'use strict';
// Run: node --test scripts/test-live-detection.cjs
// Simulated clock, no microphone, network or API key needed.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const JS=path.resolve(__dirname,'..','src','renderer','js');
const FILES=['bible','scripture-references','detection-policy','detection-groups','auto-scripture','bible-stories','ai-detection'];
const sources=FILES.map(f=>new vm.Script(fs.readFileSync(path.join(JS,f+'.js'),'utf8'),{filename:f+'.js'}));
let verseRows=null;
function start({auto=false}={}){
  let now=1e12,seq=0;const timers=new Map(),window={},log=[],screen=[],cards=new Map();
  class Clock extends Date{constructor(...a){a.length?super(...a):super(now);}static now(){return now;}}
  const context=vm.createContext({window,console:{log(){},warn(){}},Date:Clock,AbortController,
    setTimeout:(fn,ms=0)=>{timers.set(++seq,{fn,at:now+Math.max(0,ms)});return seq;},clearTimeout:id=>timers.delete(id)});
  for(const s of sources)s.runInContext(context);
  // Placeholder text for every verse, so any valid reference can be shown.
  const db=window.BibleDB,rows=verseRows||[];
  if(!verseRows)db.ALL_BOOKS.forEach((book,i)=>{for(let c=1;db.isValidReference(book,c);c++)for(let v=1;db.isValidReference(book,c,v);v++)rows.push({b:i+1,c,v,t:db.getVerse(book,c,v)||`placeholder${i}x${c}x${v}`});});
  verseRows=rows;db.loadFromJSON(rows,'KJV');
  const settings={confidenceThreshold:.75};
  const controller=window.AutoScripture.create({now:()=>now,setTimeout:context.setTimeout,clearTimeout:context.clearTimeout,
    getState:()=>({auto,live:true,settings}),present:d=>{screen.push({ref:d.ref,at:now});return true;}});
  window.AIDetection.init('',d=>{
    if(d.action==='supersede'){log.push({off:d.ref,at:now});cards.delete(d.eventKey);controller.cancel('reference-corrected',false);return true;}
    if(!d.isUpdate){assert(!cards.has(d.eventKey),'duplicate card '+d.eventKey);log.push({on:d.ref,at:now,det:d});}
    cards.set(d.eventKey,d);
    // Same grouping step as handleDetection() in app.js.
    const records=[...cards.values()];window.DetectionGroups.annotate(records,window.DetectionGroups.build(records,settings));
    controller.offer(d);return true;
  },{getSettings:()=>settings});
  async function wait(ms){const end=now+ms;for(;;){const next=[...timers].filter(([,t])=>t.at<=end).sort((a,b)=>a[1].at-b[1].at)[0];if(!next)break;timers.delete(next[0]);now=Math.max(now,next[1].at);next[1].fn();await null;await null;}now=end;}
  let line=0;
  const app={window,log,screen,cards,wait,now:()=>now,
    live:text=>window.AIDetection.processText(text,false,{id:'L'+line,live:true}),
    final:text=>window.AIDetection.processText(text,false,{id:'L'+line++}),
    // One word every 350 ms, then the finished sentence after a pause.
    async say(text,{pace=350,pause=1200}={}){const words=text.split(' ');for(let i=1;i<=words.length;i++){app.live(words.slice(0,i).join(' '));await wait(pace);}await wait(pause);app.final(text);await wait(900);},
    shown:()=>log.filter(e=>e.on).map(e=>e.on),current:()=>[...cards.values()].map(d=>d.ref)};
  return app;
}
test('A verse appears while the sentence is still being spoken',async()=>{
  const a=start();a.live('turn with me to John 3 16 because');await a.wait(150);
  assert.deepEqual(a.shown(),['John 3:16']);
  a.final('Turn with me to John 3:16, because God loves us.');await a.wait(2000);
  assert.deepEqual(a.shown(),['John 3:16'],'finished sentence must not add a duplicate');
});
test('Wording and formatting changes between live and finished text do not duplicate',async()=>{
  const a=start();a.live('first corinthians chapter thirteen verse four says');await a.wait(300);
  a.live('First Corinthians 13 verse 4 says that');await a.wait(300);
  a.final('Amen. First Corinthians 13:4 says that love is patient.');await a.wait(1500);
  assert.deepEqual(a.current(),['1 Corinthians 13:4']);assert.equal(a.shown().length,1);
});
test('Reading the verse aloud after citing it does not send it to the screen twice',async()=>{
  const a=start({auto:true});await a.say('John chapter 3 verse 16 for God so loved the world');await a.wait(3000);
  assert.deepEqual(a.screen.map(s=>s.ref),['John 3:16']);
});
test('A number that grows ("verse 1" to "verse 16") does not flash the wrong verse',async()=>{
  const a=start();a.live('John chapter 3 verse 1');await a.wait(300);a.live('John chapter 3 verse 16');await a.wait(1000);
  assert.deepEqual(a.shown(),['John 3:16']);
});
test('A wrong live guess is withdrawn when the words change',async()=>{
  const a=start();a.live('Romans 8 verse 2 for');await a.wait(800);a.live('Romans 8 verse 28 for we know');await a.wait(800);
  assert.deepEqual(a.current(),['Romans 8:28']);
  a.final('Romans 8, verse 2, for we know.');await a.wait(1000);assert.deepEqual(a.current(),['Romans 8:2'],'a withdrawn verse can return');
});
test('A reference that disappears from the finished sentence is withdrawn',async()=>{
  const a=start();a.live('Mark 5 verse 2 was');await a.wait(800);assert.deepEqual(a.current(),['Mark 5:2']);
  a.final('The mark of five or two was seen.');await a.wait(800);assert.deepEqual(a.current(),[]);
});
test('A misheard live chapter does not become sermon context',async()=>{
  const a=start();a.live('John 1');await a.wait(200);a.live('John 15');await a.wait(200);a.final('John 15.');await a.wait(1000);
  await a.wait(40000);await a.say('look at verse 5 again');assert.equal(a.current().at(-1),'John 15:5');
});
test('Naming a chapter shows verse 1; the later verse replaces it',async()=>{
  const a=start({auto:true});await a.say('Open Genesis chapter 5');assert.deepEqual(a.current(),['Genesis 5:1']);
  await a.wait(3000);await a.say('verse 2');assert.deepEqual(a.current(),['Genesis 5:2']);
  assert.deepEqual(a.screen.map(s=>s.ref),['Genesis 5:1','Genesis 5:2']);
});
test('The pastor changes his mind: verse, then another chapter',async()=>{
  for(const words of ['no maybe chapter 6','No, chapter 6.','wait, actually let\'s go to chapter six','or maybe chapter 6','sorry, chapter 6','chapter 6']){
    const a=start({auto:true});await a.say('Open Genesis chapter 5 verse 2');await a.wait(2000);await a.say(words);
    assert.equal(a.screen.at(-1).ref,'Genesis 6:1',words);
    await a.say('verse 3');assert.equal(a.screen.at(-1).ref,'Genesis 6:3',words);
  }
});
test('Corrections inside one sentence settle on the last choice',async()=>{
  for(const [words,ref] of [['Genesis chapter 5 no maybe chapter 6 verse 4','Genesis 6:4'],['Genesis 5 verse 2, no, verse 4','Genesis 5:4'],['Genesis chapter 5 wait verse 3','Genesis 5:3'],['Genesis 5 verse 2 to 1','Genesis 5:2']]){
    const a=start({auto:true});a.final(words);await a.wait(2500);assert.equal(a.screen.at(-1)?.ref,ref,words);
  }
});
test('Pauses, commas and a book named first are understood',async()=>{
  for(const lines of [['Genesis, chapter 5, verse 2.'],['Genesis.','Chapter 5.','Verse 2.'],['Open the book of Genesis','we will be reading from chapter 5 verse 2']]){
    const a=start();for(const l of lines)await a.say(l);assert.equal(a.current().at(-1),'Genesis 5:2',lines.join('|'));
  }
});
test('Verse ranges and "next verse" work from live words',async()=>{
  const a=start();await a.say('Ephesians chapter 6 verses 10 to 12');assert.deepEqual(a.current().sort(),['Ephesians 6:10','Ephesians 6:11','Ephesians 6:12']);
  const b=start();await b.say('Psalm 23 verse 1');await b.say('next verse please');assert.equal(b.current().at(-1),'Psalms 23:2');
});
test('Passing mentions of a chapter are suggestions, not automatic',async()=>{
  const a=start({auto:true});await a.say('John 3 verse 16');await a.say('as we saw last week in Romans chapter 8');
  assert.equal(a.screen.at(-1).ref,'John 3:16');
});
test('Everyday use of "chapter" and names does not open a passage',async()=>{
  const a=start();
  for(const l of ['John was telling me about his job','this is chapter 2 of my life','a new chapter is starting for you','no wait there are 6 people outside'])await a.say(l);
  assert.deepEqual(a.shown(),[]);
});
test('Impossible references are ignored',async()=>{
  const a=start();await a.say('Mark chapter 30');await a.say('Genesis 5 verse 90');assert(!a.shown().some(r=>r.startsWith('Mark')||r==='Genesis 5:90'));
});
test('Stories are suggested from their details, once, and never shown automatically',async()=>{
  const a=start({auto:true});
  await a.say('so this boy David goes down to the brook and picks five smooth stones');await a.say('and he puts one in his sling and runs at the giant');
  assert.deepEqual(a.shown(),['1 Samuel 17:1']);await a.say('and David hit the giant with the stone from his sling');
  assert.deepEqual(a.shown(),['1 Samuel 17:1']);assert.deepEqual(a.screen,[]);
  const det=a.log[0].det;assert.equal(det.storyTitle,'David and Goliath');assert.equal(det.autoEligible,false);
});
test('Story examples told without naming the story',()=>{
  const {match}=start().window.BibleStories;
  for(const [text,ref] of [
    ['the younger son took his share of the inheritance and ended up eating with the pigs','Luke 15:11'],
    ['a little boy had five loaves and two fish and Jesus fed five thousand','John 6:1'],
    ['Peter got out of the boat and began to sink and said Lord save me','Matthew 14:22'],
    ['she said if I only touch the hem of his garment for twelve years she had been bleeding','Mark 5:25'],
    ['a priest walked by then a Levite but the Samaritan stopped and took him to an inn','Luke 10:25'],
    ['they marched around the city seven times and blew the trumpets and the wall fell at Jericho','Joshua 6:1'],
    ['they threw Daniel to the lions because he prayed three times a day','Daniel 6:1'],
  ]){const h=match(text)[0];assert.equal(h&&`${h.book} ${h.chapter}:${h.verse}`,ref,text);}
});
test('Every story points to a real passage',()=>{
  const {window}=start();for(const s of window.BibleStories.STORIES)assert(window.BibleDB.isValidReference(s.book,s.chapter,s.verse),s.title);
  assert.equal(new Set(window.BibleStories.STORIES.map(s=>s.id)).size,window.BibleStories.STORIES.length);
});
test('Saving or clearing mid-sentence leaves detection usable',async()=>{
  const a=start();a.live('John 3 verse 16');await a.window.AIDetection.flushPending();assert.deepEqual(a.shown(),['John 3:16']);
  a.window.AIDetection.clearCache();await a.say('Romans 8 verse 1');assert.equal(a.shown().at(-1),'Romans 8:1');
});
module.exports={start};
test('Auto mode ends on the corrected passage, not the mistaken one',async()=>{
  for(const [said,want] of [
    ['open First Thessalonians chapter 2 no chapter 3','1 Thessalonians 3:1'],
    ['open First Thessalonians chapter 2 verse 4 sorry verse 6','1 Thessalonians 2:6'],
    ['open First Thessalonians no Second Thessalonians chapter 2 verse 2','2 Thessalonians 2:2']]){
    const a=start({auto:true});await a.say(said);await a.wait(2500);
    assert.equal(a.screen.at(-1)?.ref,want,said);
  }
});

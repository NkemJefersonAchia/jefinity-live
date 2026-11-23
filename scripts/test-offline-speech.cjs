'use strict';
// Run: node --test scripts/test-offline-speech.cjs
// Simulated clock and recogniser: no microphone, Whisper model or network needed.
const test=require('node:test'),assert=require('node:assert/strict');
const {create,agreed}=require('../src/offline-speech.js');
// Every 50 ms frame carries a "loudness"; the fake recogniser gets the raw audio.
function setup({took=300,read}={}){
  let now=0,seq=0;const timers=new Map(),live=[],final=[],calls=[],errors=[];
  const setTimer=(fn,ms)=>{timers.set(++seq,{fn,at:now+ms});return seq;};
  const s=create({now:()=>now,setTimer,clearTimer:id=>timers.delete(id),onError:e=>errors.push(e.message),
    onLive:(t,p)=>live.push({t,p,at:now}),onFinal:t=>final.push({t,at:now}),
    recognize:(pcm,{final:f})=>new Promise((ok,no)=>{const c={pcm,final:f,at:now};calls.push(c);setTimer(()=>{try{ok(read(c,calls.length));}catch(e){no(e);}},typeof took==='function'?took(c):took);})});
  const settle=async()=>{for(let i=0;i<8;i++)await null;};
  async function wait(ms){const end=now+ms;for(;;){const n=[...timers].filter(([,t])=>t.at<=end).sort((a,b)=>a[1].at-b[1].at)[0];if(!n)break;timers.delete(n[0]);now=n[1].at;n[1].fn();await settle();}now=end;await settle();}
  const frame=v=>Int16Array.from({length:800},(_,i)=>i%2?v:-v);
  async function hear(ms,v=2000){for(let i=0;i<ms/50;i++){s.push(frame(v));await wait(50);}}
  return {s,live,final,calls,errors,wait,hear,frame};
}
const spoken=c=>c.pcm.filter(v=>Math.abs(v)>1000).length/800; // frames of speech heard
test('Words show before the sentence ends, and one finished sentence follows',async()=>{
  const a=setup({read:c=>'Turn with me to John chapter 3 verse 16 because'.split(' ').slice(0,Math.floor(spoken(c)/6)).join(' ')});
  await a.hear(1000,20);await a.hear(3000);assert(a.live.length>=2);assert.equal(a.final.length,0);
  await a.hear(1500,20);assert.equal(a.final.length,1);assert.equal(a.final[0].t,'Turn with me to John chapter 3 verse 16 because');
});
test('A number cut off by the end of the audio is not passed on',async()=>{
  const a=setup({read:(c,nth)=>nth<3?'John 3 verse':nth===3?'John 3 verse 6':'John 3 verse 16 because God so loved'});
  await a.hear(500,20);await a.hear(2500);await a.hear(1500,20);
  assert(a.calls.filter(c=>!c.final).length>4,'the cut-off number must be read, then corrected');
  assert(a.live.length);assert(a.live.every(l=>!/verse 6/.test(l.t)));
});
test('After a short pause the last word is trusted without a second reading',async()=>{
  const a=setup({read:c=>spoken(c)>=20?'Genesis 5':'Genesis'});
  await a.hear(500,20);await a.hear(1000);await a.hear(550,20);
  assert.deepEqual([a.live.at(-1).t,a.live.at(-1).p,a.final.length],['Genesis 5',true,0]);
});
test('Silence and room noise are never sent to Whisper',async()=>{
  const a=setup({read:()=>'Thank you.'});await a.hear(4000,20);await a.hear(6000,60);assert.equal(a.calls.length,0);
});
test('Loud steady noise cannot hide speech',async()=>{
  const a=setup({read:()=>'word'});await a.hear(3000,900);await a.hear(2000,2500);assert(a.calls.length>0);
});
test('Speech without a pause is split, losing and repeating nothing',async()=>{
  const a=setup({read:c=>c.final?String(c.pcm.length):''});
  await a.hear(500,20);const n=a.calls.length;await a.hear(20000);await a.hear(1500,20);
  const total=a.calls.slice(n).filter(c=>c.final).reduce((t,c)=>t+spoken(c),0);
  assert.equal(total,400);assert(a.calls.filter(c=>c.final).every(c=>c.pcm.length<=8.05*16000));
});
test('A computer that is too slow falls back to finished sentences',async()=>{
  const a=setup({took:c=>c.final?1500:4000,read:()=>'John 3:16'});
  for(let i=0;i<4;i++){await a.hear(3000);await a.hear(1000,20);}
  await a.wait(20000);const live=a.calls.filter(c=>!c.final).length;assert.ok(live>=1&&live<=4,`${live} live readings`);assert.ok(a.final.length>=2); // short pauses may join sentences, never lose them
});
test('A failed reading keeps the words already shown and recovers',async()=>{
  const a=setup({read:c=>{if(c.final)throw Error('down');return 'Romans 8:28 says';}});
  await a.hear(500,20);await a.hear(2500);await a.hear(1500,20);
  assert.deepEqual(a.final.map(f=>f.t),['Romans 8:28 says']);assert.deepEqual(a.errors,['down']);
  await a.hear(2000);await a.hear(1500,20);assert.equal(a.final.length,2);
});
test('Stopping drops a reading that is still running',async()=>{
  const a=setup({read:()=>'John 3:16'});await a.hear(500,20);await a.hear(1000);a.s.reset();await a.wait(3000);
  assert.deepEqual([a.live.length,a.final.length],[0,0]);
});
test('Audio files are fed no faster than they can be read, to the last word',async()=>{
  const a=setup({took:900,read:c=>c.final?'x':''});let fed=0,done=false;
  const file=(async()=>{for(let i=0;i<30;i++){const x=new Int16Array(40000);for(let k=0;k<50;k++)x.set(a.frame(i%2?2000:k<40?2000:20),k*800);await a.s.push(x);fed++;}await a.s.flush();done=true;})();
  await a.wait(2000);assert(fed<12);await a.wait(120000);await file;assert(done);
  const total=a.calls.filter(c=>c.final).reduce((t,c)=>t+spoken(c),0);assert.equal(total,15*50+15*40);
});
test('Agreement ignores punctuation and capitals but not numbers',()=>{
  assert.equal(agreed('Turn to John 3','turn to John 3:16'),'turn to John');
  assert.equal(agreed('good morning, Church','Good morning church. Please'),'Good morning church.');
});

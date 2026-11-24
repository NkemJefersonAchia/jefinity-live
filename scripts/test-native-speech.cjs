'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {create}=require('../src/native-speech');
function setup(){
  const log=[],timers=new Map();let n=0;
  const s=create({begin:id=>log.push('begin '+id),audio:()=>{},end:id=>log.push('end '+id),
    onLive:(t,p)=>log.push((p?'paused ':'live ')+t),onFinal:t=>log.push('final '+t),
    setTimer:f=>{timers.set(++n,f);return n;},clearTimer:i=>timers.delete(i)});
  const hear=(ms,level)=>{for(let i=0;i<ms/50;i++)s.push(new Int16Array(800).fill(level));};
  hear(1000,10);return {s,log,timers,talk:ms=>hear(ms,3000),quiet:ms=>hear(ms,10)};
}
test('Words show at once, then settle at a short pause',()=>{
  const a=setup();a.talk(1000);a.s.text({id:1,text:'John chapter 3 verse 16'});assert.equal(a.log.at(-1),'live John chapter 3 verse 16');
  a.quiet(300);assert.equal(a.log.at(-1),'paused John chapter 3 verse 16');
  a.quiet(500);assert.equal(a.log.at(-1),'end 1');
  a.s.text({id:1,text:'John chapter 3 verse 16',final:true});assert.equal(a.log.at(-1),'final John chapter 3 verse 16');
});
test('A pause after "chapter" does not cut the sentence',()=>{
  const a=setup();a.talk(1000);a.s.text({id:1,text:'no Exodus chapter'});a.quiet(2500);
  assert.ok(!a.log.includes('end 1'));a.talk(500);a.s.text({id:1,text:'no Exodus chapter 3 verse one'});a.quiet(800);assert.equal(a.log.at(-1),'end 1');
});
test('An unfinished sentence still ends after a long silence',()=>{const a=setup();a.talk(500);a.s.text({id:1,text:'Genesis chapter'});a.quiet(4000);assert.equal(a.log.at(-1),'end 1');});
test('The next sentence can start before the last one is finished',()=>{
  const a=setup();a.talk(500);a.s.text({id:1,text:'amen'});a.quiet(800);a.talk(500);
  a.s.text({id:1,text:'Amen',final:true});a.s.text({id:2,text:'Romans 8'});assert.deepEqual(a.log.slice(-2),['final Amen','live Romans 8']);
});
test('A silent helper still gives back the words already heard',()=>{const a=setup();a.talk(500);a.s.text({id:1,text:'Romans 8'});a.quiet(800);[...a.timers.values()][0]();assert.equal(a.log.at(-1),'final Romans 8');});
test('Flush waits for the last words, and stopping releases it',async()=>{
  const a=setup();a.talk(500);const done=a.s.flush();a.s.text({id:1,text:'Acts 2',final:true});await done;assert.equal(a.log.at(-1),'final Acts 2');
  a.talk(500);const again=a.s.flush();a.s.reset();await again;
});
test('Words that arrive after Stop are ignored',()=>{const a=setup();a.talk(500);a.s.reset();const n=a.log.length;a.s.text({id:1,text:'late',final:true});assert.equal(a.log.length,n);});

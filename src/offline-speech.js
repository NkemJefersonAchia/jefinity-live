'use strict';
// Live words for offline (local Whisper) transcription.
//
// Audio is split into utterances at natural pauses. While an utterance is still
// being spoken it is re-read every half second or so, and the words two readings
// agree on are passed on straight away. A careful reading follows at the pause.
//
//   recognize(Int16Array, {final}) -> Promise<string>
//   onLive(text, paused)  words so far; paused = the last word is complete
//   onFinal(text)         the finished sentence ('' means: drop the live words)

const RATE = 16000;
const FRAME = 800;                 // 50 ms
const PRE_ROLL = 6;                // 300 ms kept from before speech starts
const SETTLED = 4;                 // 200 ms of quiet: the last word is complete
const PAUSE = 12;                  // 600 ms of quiet ends a sentence
const HOLD = 60;                   // ...but up to 3 s when it is clearly unfinished
const KEEP_QUIET = 8;              // store at most 400 ms of any pause
const MAX_FRAMES = 160;            // 8 s: longest stretch without a pause
const CUT_SEARCH = 60;             // then cut at the quietest point of the last 3 s
const MIN_SPEECH = 3;              // ignore clicks shorter than 150 ms
const MIN_NEW = 7;                 // 350 ms of new audio before reading again
const TOO_SLOW = 2500;             // computer cannot keep up: finished sentences only
const MAX_BACKLOG = 4;

const rms = a => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * a[i]; return Math.sqrt(s / (a.length || 1)); };
const key = w => w.toLowerCase().replace(/^[^a-z0-9]+|[^a-z0-9]+$/g, '');

// "Exodus chapter ..." or "no, maybe ...": the speaker is thinking, not finished.
// Heard alone, the next word ("three") is easily mistaken for something else.
const BOOKS = 'genesis|exodus|leviticus|numbers|deuteronomy|joshua|judges|ruth|samuel|kings|chronicles|ezra|nehemiah|esther|job|psalms?|proverbs|ecclesiastes|solomon|isaiah|jeremiah|lamentations|ezekiel|daniel|hosea|joel|amos|obadiah|jonah|micah|nahum|habakkuk|zephaniah|haggai|zechariah|malachi|matthew|mark|luke|john|acts|romans|corinthians|galatians|ephesians|philippians|colossians|thessalonians|timothy|titus|philemon|hebrews|james|peter|jude|revelation';
const UNFINISHED = new RegExp(`(?:^|\\s)(?:${BOOKS}|chapters?|verses?|open|turn|go|read|to|the|of|and|or|no|not|book|maybe|perhaps|actually|wait|sorry|mean|its|from|in|a|first|second|third)$`);
const unfinished = t => UNFINISHED.test(String(t || '').toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9]+/g, ' ').trim());

const words = t => String(t || '').split(/\s+/).filter(Boolean);

function agreed(previous, current) {
  const a = words(previous), b = words(current);
  let n = 0;
  while (n < a.length && n < b.length && key(a[n]) === key(b[n])) n++;
  return b.slice(0, n).join(' ');
}

// Anything clearly above the room's own noise counts as speech. The limit is
// capped so that a loud room can never cause real speech to be thrown away.
function createDetector() {
  const history = [];
  const speech = level => {
    history.push(level); if (history.length > 160) history.shift();
    const floor = [...history].sort((a, b) => a - b)[Math.floor(history.length * 0.1)];
    return level > Math.min(600, Math.max(90, floor * 2.2));
  };
  return frame => speech(typeof frame === 'number' ? frame : rms(frame));
}

function create({ recognize, onLive, onFinal, onError = () => {}, now = Date.now, setTimer = setTimeout, clearTimer = clearTimeout }) {
  let epoch = 0, rest, isSpeech, preRoll, utterance, finals, waiters = [];
  let busy = false, timer = null, average = 0, lastStart = 0, recent = [], retryAt = 0;

  function clear() {
    epoch++;
    rest = new Int16Array(0); isSpeech = createDetector(); preRoll = []; utterance = null; finals = [];
    if (timer) { clearTimer(timer); timer = null; }
    release();
  }
  const fresh = frames => ({ frames: frames.map(f => f.pcm), levels: frames.map(f => f.level), speech: 0, quiet: 0, read: 0, previous: '', shown: '', paused: false, pauseRead: false, heard: null });
  const join = frames => {
    const out = new Int16Array(frames.reduce((n, f) => n + f.length, 0));
    let at = 0; for (const f of frames) { out.set(f, at); at += f.length; }
    return out;
  };
  function release() {
    if (finals.length >= 2) return;
    const ready = waiters; waiters = []; ready.forEach(done => done());
  }

  function finish(carry = null) {
    const done = utterance; utterance = carry;
    if (done.speech < MIN_SPEECH) { if (done.shown) onFinal(done.shown); return; }
    finals.push(done);
    // Far behind: skip the oldest audio, but keep whatever was already heard in it.
    while (finals.length > MAX_BACKLOG) { const old = finals.shift(); onFinal(old.shown); }
  }

  function addFrame(pcm) {
    const level = rms(pcm), speech = isSpeech(level);
    if (!utterance) {
      preRoll.push({ pcm, level });
      if (preRoll.length > PRE_ROLL + 1) preRoll.shift();
      if (!speech) return;
      utterance = fresh(preRoll); preRoll = [];
      utterance.speech = 1;
      return;
    }
    const u = utterance;
    if (speech) { u.speech++; u.quiet = 0; u.pauseRead = false; u.heard = null; } else u.quiet++;
    if (u.quiet <= KEEP_QUIET) { u.frames.push(pcm); u.levels.push(level); }
    if (u.quiet >= PAUSE) {
      const reading = u.heard === null && !tooSlow() && u.speech >= 8 && u.quiet < PAUSE * 3;
      if (!reading && !(u.quiet < HOLD && unfinished(u.heard))) finish();
      return;
    }
    if (u.frames.length < MAX_FRAMES) return;
    let cut = u.frames.length - CUT_SEARCH, best = Infinity;
    for (let i = cut; i < u.frames.length - 6; i++) {
      const v = u.levels[i - 1] + u.levels[i] + u.levels[i + 1];
      if (v < best) { best = v; cut = i; }
    }
    const carry = fresh(u.frames.slice(cut).map((f, i) => ({ pcm: f, level: u.levels[cut + i] })));
    carry.speech = carry.frames.length; carry.quiet = u.quiet;
    u.frames.length = cut;
    finish(carry);
  }

  // Tried again every 20 s: the computer may only have been busy for a moment.
  const tooSlow = () => average > TOO_SLOW && now() < retryAt;

  function liveDue() {
    const u = utterance;
    if (!u || tooSlow() || u.speech < 8) return null;
    const size = u.frames.length;
    const settled = u.quiet >= SETTLED;
    if (settled ? u.pauseRead : size - u.read < MIN_NEW) return null;
    // Leave the processor free about a third of the time for video and projection.
    return settled ? 0 : Math.max(0, lastStart + Math.max(450, average * 1.5) - now());
  }

  function next() {
    if (busy) return;
    if (finals.length) { run(finals.shift(), true); return; }
    const wait = liveDue();
    if (wait === null) return;
    if (wait > 0) { timer ||= setTimer(() => { timer = null; next(); }, wait); return; }
    run(utterance, false);
  }

  async function run(u, final) {
    busy = true;
    const mine = epoch, settled = u.quiet >= SETTLED, started = now();
    if (!final) { u.read = u.frames.length; u.pauseRead = settled; lastStart = started; }
    let text = null;
    try { text = String(await recognize(join(u.frames), { final }) || '').trim(); }
    catch (error) { onError(error); }
    busy = false;
    if (mine === epoch) {
      if (final) onFinal(text || u.shown);
      else {
        const took = now() - started;
        // Middle of the last five, so one hiccup never counts as a slow computer.
        recent.push(took); if (recent.length > 5) recent.shift();
        average = [...recent].sort((a, b) => a - b)[Math.floor((recent.length - 1) / 2)];
        if (recent.length < 3) average = Math.min(average, TOO_SLOW);
        if (average > TOO_SLOW) retryAt = now() + 20000;
        // The sentence may have finished meanwhile; its careful reading is next.
        if (text === null && settled && u.pauseRead) u.heard = '';
        if (text !== null && (u === utterance || finals.includes(u))) {
          const sure = settled ? text : agreed(u.previous, text);
          u.previous = text;
          if (settled && u.pauseRead) u.heard = text;
          if (sure && (sure !== u.shown || settled !== u.paused) && (settled || words(sure).length >= words(u.shown).length)) { u.shown = sure; u.paused = settled; onLive(sure, settled); }
        }
      }
    }
    release();
    next();
  }

  clear();
  return {
    // Resolves once there is room for more, so audio files are not fed too fast.
    push(int16) {
      const all = join([rest, int16]);
      let at = 0;
      for (; at + FRAME <= all.length; at += FRAME) addFrame(all.slice(at, at + FRAME));
      rest = all.slice(at);
      next();
      return finals.length >= 2 ? new Promise(done => waiters.push(done)) : Promise.resolve();
    },
    // Finish what has been heard so far (end of an audio file).
    async flush() {
      if (utterance) finish();
      next();
      const mine = epoch;
      while (mine === epoch && (busy || finals.length)) await new Promise(done => setTimer(done, 50));
    },
    reset: clear,
    stats: () => ({ average, backlog: finals.length }),
  };
}

module.exports = { create, createDetector, agreed, unfinished, RATE };

'use strict';
// Live offline words from the Mac's own speech engine (native/macos-speech).
// create()  cuts the microphone audio into sentences and passes words on.
// launch()  starts the helper app and carries audio and words to and from it.
const { createDetector, unfinished } = require('./offline-speech');

const FRAME = 800, PRE_ROLL = 8;   // 50 ms frames; 400 ms kept from before speech
const SETTLED = 5;                 // 250 ms of quiet: the phrase so far is complete
const PAUSE = 14, HOLD = 70;       // 700 ms ends a sentence; 3.5 s if it is unfinished
const LONG = 240, MAX = 600;       // after 12 s any short pause ends it; 30 s at most

function create({ begin, audio, end, onLive, onFinal, setTimer = setTimeout, clearTimer = clearTimeout }) {
  let idle = [], id = 0, rest, preRoll, isSpeech, current, open;
  function reset() { rest = new Int16Array(0); preRoll = []; isSpeech = createDetector(); current = null; for (const u of open?.values() || []) clearTimer(u.timer); open = new Map(); for (const done of idle) done(); idle = []; }
  function complete(u, text) {
    if (!open.delete(u.id)) return;
    clearTimer(u.timer);
    if (current === u) current = null;
    onFinal(text || u.text);
    if (!open.size) { for (const done of idle) done(); idle = []; }
  }
  function finish(u) {
    current = null; end(u.id);
    u.timer = setTimer(() => complete(u, u.text), 8000);   // helper never answered
  }
  function live(u, paused) {
    if (!u.text || (u.shown === u.text && u.paused === paused)) return;
    u.shown = u.text; u.paused = paused; onLive(u.text, paused);
  }
  function frame(pcm) {
    const speech = isSpeech(pcm);
    let u = current;
    if (!u) {
      preRoll.push(pcm); if (preRoll.length > PRE_ROLL + 1) preRoll.shift();
      if (!speech) return;
      u = current = { id: ++id, frames: 0, quiet: 0, same: 0, text: '', shown: '', paused: false };
      open.set(u.id, u); begin(u.id);
      for (const p of preRoll) audio(p);
      preRoll = [];
      return;
    }
    audio(pcm); u.frames++; u.same++;
    u.quiet = speech ? 0 : u.quiet + 1;
    if (u.quiet >= SETTLED && u.same >= 4) live(u, true);
    if (u.frames >= MAX || (u.frames >= LONG && u.quiet >= SETTLED && !unfinished(u.text)) ||
        (u.quiet >= PAUSE && !(u.quiet < HOLD && unfinished(u.text)))) finish(u);
  }
  reset();
  return {
    push(int16) {
      const all = new Int16Array(rest.length + int16.length); all.set(rest); all.set(int16, rest.length);
      let at = 0; for (; at + FRAME <= all.length; at += FRAME) frame(all.slice(at, at + FRAME));
      rest = all.slice(at);
    },
    text(event) {
      const u = open.get(event.id); if (!u) return;
      if (event.final) { complete(u, event.text); return; }
      if (event.text === u.text) return;
      u.text = event.text; u.same = 0;
      if (current === u) live(u, false);
    },
    // Ends the last sentence and waits for its words (audio files).
    flush() {
      if (current) finish(current);
      return open.size ? new Promise(done => idle.push(done)) : Promise.resolve();
    },
    reset,
  };
}

function launch({ app, locales = 'en-US', onStatus, onEvent, onGone, log = () => {} }) {
  const net = require('net'), crypto = require('crypto'), { execFile } = require('child_process');
  const token = crypto.randomBytes(16).toString('hex');
  let socket = null, closed = false;
  const packet = (type, body = Buffer.alloc(0)) => {
    const head = Buffer.alloc(5); head.write(type, 0, 'latin1'); head.writeUInt32LE(body.length, 1);
    if (socket && !socket.destroyed) socket.write(Buffer.concat([head, body]));
  };
  const server = net.createServer(s => {
    let buffer = '', trusted = false;
    s.setNoDelay(true); s.setEncoding('utf8');
    s.on('error', () => {});
    s.on('data', chunk => {
      buffer += chunk;
      if (!trusted && buffer.length > 4096) return s.destroy();
      let i;
      while ((i = buffer.indexOf('\n')) >= 0) {
        let event; try { event = JSON.parse(buffer.slice(0, i)); } catch { event = {}; }
        buffer = buffer.slice(i + 1);
        if (!trusted) {
          if (event.token !== token || socket) return s.destroy();
          trusted = true; socket = s; continue;
        }
        if (event.event === 'status') onStatus(event); else onEvent(event);
      }
    });
    s.on('close', () => { if (s === socket) { socket = null; if (!closed) { stop(); onGone(); } } });
  });
  function stop() { closed = true; socket?.destroy(); try { server.close(); } catch {} }
  server.on('error', e => { log(e.message); stop(); onGone(); });
  server.listen(0, '127.0.0.1', () => {
    // Opened as its own app so macOS asks once, by its own name, for permission.
    execFile('/usr/bin/open', ['-g', '-n', app, '--args', '--port', String(server.address().port), '--token', token, '--locales', locales],
      e => { if (e && !closed) { log(e.message); stop(); onGone(); } });
  });
  return {
    begin(id) { const b = Buffer.alloc(4); b.writeUInt32LE(id); packet('B', b); },
    audio(pcm) { packet('A', Buffer.from(pcm.buffer, pcm.byteOffset, pcm.byteLength)); },
    end() { packet('E'); },
    drop() { packet('X'); },
    stop,
  };
}
module.exports = { create, launch };

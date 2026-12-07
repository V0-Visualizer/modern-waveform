'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

const source = fs.readFileSync(path.join(__dirname, '../modern-waveform.js'), 'utf8');
const marker = '  const style = document.createElement("style");';
const track = 'spotify:track:' + 'A'.repeat(22);
const other = 'spotify:track:' + 'B'.repeat(22);
const flush = () => new Promise(resolve => setImmediate(resolve));
const payload = {track:{duration:5},segments:[{
  start:0,duration:5,loudness_start:-22,loudness_max:-12,loudness_max_time:1,loudness_end:-20
}]};

function client(get) {
  let now = 1000;
  const timers = new Set();
  const ctx = {
    window:{Spicetify:{CosmosAsync:{get}}}, Date:{now:() => now},
    setTimeout(fn,ms) {
      const timer = {at:now+ms,fn};
      timers.add(timer);
      return timer;
    },
    clearTimeout:timer => timers.delete(timer)
  };
  vm.runInNewContext(source.replace(marker,'  globalThis.entry = providerEntry; return;'),ctx);
  return {
    get:(id=track) => ctx.entry(id,5000),
    advance(ms) {
      now += ms;
      for (const timer of timers) {
        if (timer.at <= now) { timers.delete(timer); timer.fn(); }
      }
    }
  };
}

test('a usable response arriving after the native rail is restored becomes ready',async()=>{
  let deliver;
  const c=client(()=>new Promise(resolve=>{deliver=resolve}));
  const e=c.get();
  await flush(); c.advance(6200);
  assert.equal(e.state,'unavailable');
  deliver(payload); await flush();
  assert.equal(c.get(),e);
  assert.equal(e.state,'ready');
  assert.ok(e.envelope);
});

test('a temporary provider failure retries the current track with backoff',async()=>{
  let calls=0;
  const c=client(()=>++calls===1 ? {code:503} : payload);
  const e=c.get(); await flush();
  assert.equal(e.reason,'Spotify analysis HTTP 503');
  c.advance(7900); assert.equal(c.get(),e);
  c.advance(100); const second=c.get(); await flush();
  assert.equal(second.state,'ready'); assert.equal(calls,2);
});

test('a missing analysis in a wrapped error body is scoped to that recording',async()=>{
  let calls=0;
  const c=client(()=>++calls===1 ? {body:JSON.stringify({code:404})} : payload);
  const missing=c.get(); await flush();
  assert.equal(missing.reason,'Spotify analysis HTTP 404');
  c.advance(14000); assert.equal(c.get(),missing);
  const next=c.get(other); await flush(); assert.equal(next.state,'ready');
});

test('a provider rate limit in the response body also pauses other requests',async()=>{
  let calls=0;
  const c=client(()=>++calls===1 ? {code:429} : payload);
  c.get(); await flush();
  assert.match(c.get(other).reason,/temporarily paused/);
  assert.equal(calls,1);
  c.advance(300000); const next=c.get(other); await flush(); assert.equal(next.state,'ready');
});

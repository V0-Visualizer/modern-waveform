'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync(require('node:path').join(__dirname, '../modern-waveform.js'), 'utf8');
const context = { window:{} };
vm.runInNewContext(source.replace('  const style = document.createElement("style");',
  '  globalThis.wave = {fromSpotify,aggregate,barsFor,pathFor,timeline,waveFraction,scaleFor}; return;'),context);
const {fromSpotify,aggregate,barsFor,pathFor,timeline,waveFraction,scaleFor} = context.wave;
const segment = (start,duration,lo,hi=lo,rise=0,end=lo) => ({
  start,duration,loudness_start:lo,loudness_max:hi,loudness_max_time:rise,loudness_end:end,
});
const bins = (payload,width) => aggregate(fromSpotify(payload,payload.track.duration*1000),width);
const clip = {
  track:{duration:60},
  segments:[segment(0,10.2,-52),segment(10.2,.1,-52,-2,.035),
    segment(10.3,19.7,-52),segment(30,20,-22),segment(50,10,-52)]
};
const near = (x,y,tolerance=1e-8) => assert.ok(Math.abs(x-y)<tolerance, x+' != '+y);
const strokes=(p,n,domain=p.track.duration)=>barsFor(fromSpotify(p,p.track.duration*1000),n,domain);
const at=(s,t)=>s.reduce((a,b)=>Math.abs(a.time-t)<Math.abs(b.time-t)?a:b);
const h = (pulse, data) => {
  const value=pathFor([pulse],data);
  return 16-Number(/^M[0-9.]+ ([0-9.]+)/.exec(value)[1]);
};
const ref=p=>bins(p,540);
test('a brief attack stays in its own evenly spaced time bin at each width', () => {
  for(const width of [29,60,150,260]){
    const s = strokes(clip,width), refBins=ref(clip);
    const punch=at(s,10.235);
    assert.ok(Math.abs(punch.time-10.235)<=30/width);
    assert.ok(h(punch,refBins)>h(at(s,35),refBins)+1);
    assert.ok(h(punch,refBins)>h(at(s,6.0),refBins)+6);
    s.slice(1).forEach((v,i)=>near(v.x-s[i].x,540/width));
  }
});
test('native seek and visible bin use the same second with a cropped tail', () => {
  const clock=timeline(276120,287.12);
  near(waveFraction(169000,clock),169/276.12);
  const p={track:{duration:287.12},segments:[segment(0,169,-40),segment(169,1,-3),segment(170,117.12,-40)]};
  const bars=strokes(p,216,clock/1000);
  const real=bars.reduce((a,b)=>a.peak>=b.peak?a:b);
  assert.ok(Math.abs(real.x/540-waveFraction(169000,clock))<1/216);
  assert.ok(bars.at(-1).time<276.12);
  near(waveFraction(clock,clock),1);
});
test('a measured tail shorter than native playback is not fabricated or stretched', () => {
  const p={track:{duration:12},segments:[segment(0,12,-20)]};
  const bars=strokes(p,24,24);
  assert.equal(bars.length,12);
  assert.ok(bars.at(-1).x<270);
});
test('real positive peaks retain different heights', () => {
  const p={track:{duration:12},segments:[segment(0,2,-35),segment(2,1,-20,0,.5,-20),
    segment(3,4,-35),segment(7,1,-20,2,.5,-20),segment(8,4,-35)]};
  const s=strokes(p,24);
  assert.ok(h(at(s,7.3),ref(p))>h(at(s,2.3),ref(p)));
});
test('power under a Spotify dB ramp matches direct numerical integration', () => {
  const sineRms = bins({track:{duration:1},segments:[segment(0,1,-50,-2,.237,-41)]},1)[0].rms;
  // Independently sample the synthetic signal envelope as linear amplitude.
  const n=48000;
  let energy=0;
  for(let i=0;i<n;i++){
    const t=(i+.5)/n;
    const db=t<=.237 ? -50+48*t/.237 : -2-39*(t-.237)/.763;
    const a=10**(db/20);
    energy+=a*a;
  }
  near(sineRms,Math.sqrt(energy/n),1e-6);
});
test('odd bar counts use exact time buckets with no shift at real crossovers', () => {
  const data=bins({track:{duration:7},segments:[segment(0,4,-50),segment(4,3,-10)]},7);
  near(data[3].rms,10**(-50/20));
  near(data[4].rms,10**(-10/20));
  const j=Math.floor(10.235*29/60), marks=strokes(clip,29);
  near(marks[j].time,(j+.5)*60/29);
  near(marks[j].peak,10**(-2/20));
});
test('gaps remain unknown, zero-time attack is preserved and overlapping starts do not retime a peak', () => {
  const data=bins({track:{duration:4},segments:[
    segment(0,1,-45,-5,0,-45),
    segment(2,2,-45,-4,1.5,-45),
    segment(3,1,-45)
  ]},4);
  near(data[0].peak,10**(-5/20));
  assert.equal(data[1],null);
  assert.ok(data[2].peak<10**(-10/20));
  near(data[3].peak,10**(-45/20));
});

test('a contradictory internal 0 dB end does not make a silent intro loud', () => {
  const p={track:{duration:2},segments:[segment(0,.25,-60,-60,0,0),segment(.25,1.75,-19,-6,.05,-18)]};
  const a=bins(p,8);
  near(a[0].peak,.001);
  assert.ok(a[1].peak>.4);
});
test('a measured sustained ending stays audible through the last slot', () => {
  const p={track:{duration:10},segments:[segment(0,2,-44),segment(2,8,-12,-6,.05,-10)]};
  const s=strokes(p,80), final=s.at(-1);
  assert.ok(final.time>=9.875&&final.time<=10);
  assert.ok(final.rms>.25);
  assert.ok(h(final,ref(p))>h(at(s,1),ref(p))+6);
});
test('a real fade diminishes, while an unmeasured tail remains unmeasured', () => {
  const fade={track:{duration:10},segments:[segment(0,10,-9,-6,.12,-60)]};
  const b=bins(fade,10);
  assert.ok(b[9].rms<b[7].rms && b[7].rms<b[5].rms);
  const gap={track:{duration:10},segments:[segment(0,8,-9)]};
  assert.equal(bins(gap,10)[9],null);
  assert.ok(strokes(gap,80).every(x=>x.time<=8));
});

test('display curve gives louder neighbouring levels more room while staying monotonic', () => {
  const amp=db=>10**(db/20);
  const reference=Array.from({length:81},(_,i)=>amp(-50+i*.6));
  const scale=scaleFor(reference,v=>v);
  assert.ok(scale(amp(-6))-scale(amp(-10)) > scale(amp(-31))-scale(amp(-35)));
  assert.ok(reference.every((x,i)=>i===0 || scale(reference[i-1])<=scale(x)));
  assert.equal(scale(0),0);
  assert.equal(scale(10),1);
  const p={track:{duration:2},segments:[segment(0,1,-35),segment(1,1,-10,2,.1,-10)]};
  assert.ok(strokes(p,100).every(b=>h(b,ref(p))<16));
});

test('a narrow mastered range does not exaggerate a small change', () => {
  const amp=db=>10**(db/20);
  const reference=[...Array(15).fill(amp(-12)),amp(-10),amp(-8)];
  const scale=scaleFor(reference,v=>v);
  const gap=(a,b)=>28.8*(scale(amp(b))-scale(amp(a)));
  assert.ok(gap(-12,-10)>0 && gap(-12,-10)<3.3);
  assert.ok(gap(-10,-8)>0 && gap(-10,-8)<3.3);
  assert.ok(gap(-16,-8)>8);
  assert.equal(scale(0),0);
});

test('a 1 dB change stays within 1.28 SVG units over the full display range', () => {
  const amp = db => 10 ** (db / 20);
  const scale = scaleFor([-12, -10, -8].map(amp), value => value);
  for (let start = -50; start <= 6; start += 0.25) {
    const delta = 28.8 * (scale(amp(start + 1)) - scale(amp(start)));
    assert.ok(delta >= 0 && delta <= 1.28);
  }
});

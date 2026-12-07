// Offline replay only. Local Spotify capture input stays private.
const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const [runtime, captured, pepa, liveFile, output] = process.argv.slice(2);
const read = p => fs.readFileSync(p,'utf8').replace(/^\uFEFF/,'');
const source = read(runtime);
const marker = '  const style = document.createElement("style");';
assert.equal(source.split(marker).length,2);
const ctx={window:{}};
vm.runInNewContext(source.replace(marker,'  globalThis.api={fromSpotify,aggregate,barsFor,displayLevel,pathFor,count}; return;'),ctx);
const {fromSpotify,aggregate,barsFor,displayLevel,pathFor,count} = ctx.api;
const db = a => 20*Math.log10(a);
const height = (stroke, ref) => 2*(16-Number(pathFor([stroke],ref).split(' ')[1].split('h')[0]));
const raw = JSON.parse(read(captured));
const pepas = JSON.parse(Array.from({length:6},(_,i)=>read(pepa+'-'+i+'.jsonpart')).join(''));
const fields = ['start','duration','loudness_start','loudness_max','loudness_max_time','loudness_end'];
pepas.segments=pepas.segments.map(v=>Object.fromEntries(fields.map((k,i)=>[k,v[i]])));
const live=JSON.parse(read(liveFile));
assert.equal(raw[0].uri,live.id);
assert.equal(raw[0].playerDuration,live.duration);
const constant=fromSpotify({track:{duration:1},segments:[{start:0,duration:1,loudness_start:-10,loudness_max:-10,loudness_max_time:.5,loudness_end:-10}]},1000);
for(const bin of aggregate(constant,4,1)){
  assert.ok(Math.abs(db(bin.rms)+10)<1e-10);
  assert.ok(Math.abs(db(bin.peak)+10)<1e-10);
}
const ramp = {total:1,ramps:[{start:0,end:1,db:-20,slope:20}]};
const expected = 10*Math.log10((1-0.01)/Math.log(100));
assert.ok(Math.abs(db(aggregate(ramp,1)[0].rms)-expected)<1e-10);
const tracks = [[raw[0],'Self Aware',185,169741],[pepas,'Pepas',132,276120]].map(([input,name,index,ms])=>{
  const domain=ms/1000,n=216,w=domain/n,e=fromSpotify(input,ms);
  const ref=aggregate(e,count);
  const bins=aggregate(e,n,domain);
  const bars=new Map(barsFor(e,n,domain).map(b=>[Math.floor(b.time/w),b]));
  const rows=bins.map((bin,i)=>{
    const b=bars.get(i); if(!bin||!b)return null;
    const a=i*w,z=(i+1)*w;
    const covered=e.ramps.reduce((s,r)=>s+Math.max(0,Math.min(r.end,z)-Math.max(r.start,a)),0)/w;
    return {i,a,z,rms:db(bin.rms),peak:db(bin.peak),blend:db(displayLevel(bin)),shaped:db(b.level),height:height(b,ref),covered};
  });
  const lo=(index-1)*w,hi=(index+3)*w;
  const marks=input.segments.flatMap(s=>[['onset',s.start,s.loudness_start],['peak',s.start+s.loudness_max_time,s.loudness_max]])
    .filter(([,t,v])=>Number.isFinite(t)&&Number.isFinite(v)&&t>=lo&&t<=hi);
  const ramps=e.ramps.filter(r=>r.start<hi&&r.end>lo).map(r=>{
    const a=Math.max(lo,r.start),z=Math.min(hi,r.end);
    return [[a,r.db+(a-r.start)*r.slope],[z,r.db+(z-r.start)*r.slope]];
  });
  if (name==='Self Aware'){
    for(const [t,rms,peak,blend,h] of live.stats){
      const p=rows[Math.floor(t/w)];
      for(const [actual,wanted,eps] of [[p.rms,rms,1e-7],[p.peak,peak,1e-7],[p.blend,blend,1e-7],[p.height,h,.0011]])
        assert.ok(Math.abs(actual-wanted)<eps,JSON.stringify({t,actual,wanted,eps}));
    }
  }
  return {name,index,domain,analysisDuration:e.total,n,rows,marks,ramps,lo,hi};
});
fs.writeFileSync(output,JSON.stringify(tracks));
console.log('PASS: constant level, analytic ramp, and '+live.stats.length+' Self Aware live bins vs offline replay');

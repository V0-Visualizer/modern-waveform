const {chromium}=require(process.env.PW || 'playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
(async()=>{
 const browser=await chromium.launch({args:['--no-sandbox']});
 try{
 const page=await browser.newPage({viewport:{width:820,height:420},reducedMotion:'reduce'});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.setContent('<main class="playback-bar" style="position:relative;width:600px;margin:45px"><div data-testid="progress-bar" style="width:100%;height:26px"><input aria-label="Seek" type="range" min="0" max="58000" value="10000" style="width:100%;height:22px"></div></main>');
 await page.evaluate(()=>{
  window.T={pos:10000,duration:58000,id:'AAAAAAAAAAAAAAAAAAAAAA',mode:'good'};
  const S=(start,duration,lo,hi,offset,end)=>({start,duration,loudness_start:lo,loudness_max:hi,loudness_max_time:offset,loudness_end:end});
  window.Spicetify={Player:{get data(){return{item:{uri:'spotify:track:'+T.id}}},getProgress:()=>T.pos,getDuration:()=>T.duration},
     CosmosAsync:{get:async()=>{if(T.mode==='unavailable')throw {status:404}; if(T.mode==='delay')await new Promise(r=>setTimeout(r,450));return {track:{duration:60},segments:[S(0,10,-46,-45,.01,-46),S(10,1,-30,-2,.2,-20),S(11,47,-15,-8,.02,-15),S(58,2,-30,-25,.03,-40)]};}}};
  document.querySelector('input').addEventListener('input',e=>T.pos=Number(e.target.value));
 });
 await page.addScriptTag({content:fs.readFileSync(require('node:path').join(__dirname,'../modern-waveform.js'),'utf8')});
 const active=page.locator('[data-mono-wave-active]');
 const wave=page.locator('.mono-wave[data-source=spotify]');
 await wave.waitFor({state:'attached'});
 await page.waitForFunction(()=>document.querySelector('.mono-wave')?.style.getPropertyValue('--mono-wave-progress')==='17.241%');
 assert.equal(await wave.locator('[data-incoming]').count(),0);
 const path=await wave.locator('path[d]').first().getAttribute('d');
 await page.locator('input').focus();
 await page.keyboard.press('End');
 await page.waitForFunction(()=>document.querySelector('.mono-wave')?.style.getPropertyValue('--mono-wave-progress')==='100.000%');
 assert.equal(await wave.locator('path[d]').first().getAttribute('d'),path);
 await page.evaluate(()=>{document.querySelector('main').style.width='250px'});
 await page.waitForFunction(()=>document.querySelector('.mono-wave')?.getBoundingClientRect().width===250);
 assert.notEqual(await wave.locator('path[d]').first().getAttribute('d'),path);
 assert.equal(await active.count(),1);
 await page.evaluate(()=>{T.id='BBBBBBBBBBBBBBBBBBBBBB'; T.mode='delay'; T.pos=3000});
 await page.waitForSelector('.mono-wave[data-waiting]',{state:'attached'});
 assert.equal(await wave.count(),1);
 await page.waitForSelector('.mono-wave[data-waiting]',{state:'detached'});
 assert.equal(await wave.count(),1);
 await page.evaluate(()=>{T.id='CCCCCCCCCCCCCCCCCCCCCC'; T.mode='unavailable'});
 await wave.waitFor({state:'detached'});
 assert.equal(await active.count(),0);
 assert.equal(await page.locator('input').count(),1);
 await page.evaluate(()=>{T.id='DDDDDDDDDDDDDDDDDDDDDD';T.mode='good'});
 await wave.waitFor({state:'attached'});
 assert.equal(await active.count(),1);
 assert.deepEqual(errors,[]);
 console.log('PASS native-like keyboard/end, reduced motion, resize, delayed switch, unavailable fallback, recovery; zero page errors');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});

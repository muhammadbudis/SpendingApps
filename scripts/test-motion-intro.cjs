// Product intro regression: no media request before explicit play; both languages
// responsive and decodable. All routes and network requests are local fixtures.
const assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs'),path=require('node:path'),{chromium}=require('playwright'),{preview}=require('./preview.cjs');
const out=process.env.RAGAD_INTRO_SHOTS;
const server=http.createServer(preview);
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;const browser=await chromium.launch({channel:'chrome'});try{
 if(out)fs.mkdirSync(out,{recursive:true});
 for(const width of [390,1440]){
 const ctx=await browser.newContext({viewport:{width,height:width===390?844:900},serviceWorkers:'block',reducedMotion:'reduce'});await ctx.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());
 const p=await ctx.newPage();p.setDefaultTimeout(30000);const media=[],errs=[];p.on('request',q=>{if(/\.mp4(?:\?|$)/.test(q.url()))media.push(q.url())});p.on('pageerror',e=>errs.push(e.message));
 await p.goto(origin+'/landing.html');await p.waitForSelector('#intro-film-play');assert.equal(await p.locator('#story-daily').innerText(),'Rp70.000');
 assert.deepEqual(media,[],'No video bytes on landing');
 await p.locator('.intro-film-link').click();
 const video=p.locator('#kenalan video');
 for(const lang of ['id','en']){
   if(lang==='en'){await p.locator('#site-language').click();await p.waitForFunction(()=>document.documentElement.lang==='en');}
   assert.equal(await video.getAttribute('src'),null,'No eager MP4');
   assert.match(await video.getAttribute('poster'),new RegExp('ragad-intro-'+lang+'\\.jpg$'));
   assert.equal(await video.evaluate(el=>el.paused),true);
   assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
   const before=media.length;
   if(out)await p.locator('#kenalan').screenshot({path:path.join(out,'landing-film-'+width+'-'+lang+'.png')});
   await p.locator('#intro-film-play').click();await p.waitForFunction(()=>{const v=document.querySelector('#kenalan video');return v.readyState>=2&&!v.paused&&v.videoWidth===1280&&v.videoHeight===720;});
   const info=await video.evaluate(v=>({width:v.videoWidth,height:v.videoHeight,duration:v.duration,muted:v.muted}));
   assert.equal(info.muted,false,'Explicit click starts narration unmuted');
   const tracks=await video.evaluate(v=>({audio:v.captureStream().getAudioTracks().length,captions:[...v.querySelectorAll('track')].map(t=>[t.kind,t.srclang,t.getAttribute('src')])}));
   assert(tracks.audio>0,'MP4 contains decoded audio track');assert.deepEqual(tracks.captions,[['captions',lang,'./assets/ragad-intro-'+lang+'.vtt']]);assert(media.slice(before).every(url=>url.includes('ragad-intro-'+lang+'.mp4')));assert(media.length>before);
   // Chrome fragmented MP4 may expose duration only after reading media; seek a
   // forward sample to verify actual decode rather than a successful request.
   await video.evaluate(async(v)=>{v.pause();await new Promise((resolve,reject)=>{let timer=setTimeout(()=>reject(Error('Seek timed out')),15000);v.addEventListener('seeked',()=>{clearTimeout(timer);resolve()},{once:true});v.currentTime=31;});});
   const decoded=await video.evaluate(v=>{const c=document.createElement('canvas');c.width=64;c.height=36;const x=c.getContext('2d');x.drawImage(v,0,0,64,36);const bytes=x.getImageData(0,0,64,36).data;return {duration:v.duration,time:v.currentTime,colors:new Set(Array.from(bytes)).size};});
   assert(decoded.time>28&&decoded.time<34,'Seek to zakat scene');assert(decoded.colors>40,'Decoded frame not blank');if(Number.isFinite(decoded.duration))assert(decoded.duration>=43&&decoded.duration<46,'Duration around 44s');
   console.log(width+' '+lang+' decoded: '+JSON.stringify({...info,...decoded}));
 }
 assert.deepEqual(errs,[]);await ctx.close();
 }
 // Cache only static poster, not the film, to preserve offline PWA footprint.
 const sw=fs.readFileSync('sw.js','utf8');assert(sw.includes('ragad-intro-id.jpg')&&sw.includes('ragad-intro-en.jpg'));assert(!sw.includes('ragad-intro-id.mp4')&&!sw.includes('ragad-intro-en.mp4'));
 console.log('PASS video: 390/1440, ID/EN, click-to-load only, audio track and captions, seekable H.264 frames, no page errors, poster-only cache');
}finally{await browser.close();await new Promise(r=>server.close(r))}})().catch(e=>{console.error(e);process.exitCode=1});

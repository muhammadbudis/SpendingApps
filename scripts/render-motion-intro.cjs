// Original Ragad product film: native Canvas + browser MP4 recorder. Silent, no external assets.
const fs=require('node:fs'),path=require('node:path'),{chromium}=require('playwright');
const inDir=process.env.RAGAD_MOTION_INPUT,outDir=process.env.RAGAD_MOTION_OUTPUT||'assets';
const videoScenes=[
 {len:4.5,key:'intro'},
 {len:8,key:'review',side:'left'},
 {len:7,key:'home',side:'right'},
 {len:7,key:'plan',side:'left'},
 {len:7,key:'zakat',side:'right'},
 {len:6,key:'backup',side:'left'},
 {len:4.5,key:'outro'},
];
const copy={
 id:{
  intro:['RAGAD','Kelola gaji.','Jaga tujuan keluarga.','Keuangan harian yang membantu kamu merencanakan apa yang berarti.'],
  review:['01 / CATAT','Catat tanpa ribet.','Kopi 25rb, roti 18rb','2 draf · Rp43.000','Pilih kategori dan dompet, lalu tinjau sebelum simpan.','Draf lokal · tanpa AI'],
  home:['02 / PUTUSKAN','Patokan belanja hari ini.','Rp742.666','per hari · contoh demo','Dari catatan yang tersedia, dengan perhitungan sampai akhir bulan atau gajian.','Estimasi, bukan jaminan'],
  plan:['03 / RENCANAKAN','Satu gaji, banyak tujuan.','Tagihan','Utang','Tabungan','Susun prioritas, cek kewajiban dekat, dan tinjau pengeluaran.','Data contoh'],
  zakat:['04 / TUNAIKAN','Rencanakan zakat lebih siap.','124%','contoh posisi terhadap nisab','Lihat acuan harga emas, nisab, haul dan fitrah keluarga.','Premium · pratinjau demo'],
  backup:['05 / LINDUNGI','Cadangan di tanganmu.','File cadangan','Dilindungi frasa sandi','Unduh backup terenkripsi secara lokal. Simpan frasa sandi terpisah.','Enkripsi file unduhan, bukan seluruh database'],
  outro:['RAGAD','Mulai dengan satu catatan.','Coba demo gratis','ragad.id','Tanpa akun untuk demo · Data contoh terpisah']
 },
 en:{
  intro:['RAGAD','Plan your payday.','Make room for family goals.','Everyday money, with room for what matters to your family.'],
  review:['01 / RECORD','Record with less effort.','Coffee 25k, bread 18k','2 drafts · Rp43,000','Choose category and wallet, then review before saving.','Local drafts · no AI'],
  home:['02 / DECIDE','Your daily spending guide.','Rp742,666','per day · sample demo','Based on recorded data, through month-end or your payday.','An estimate, not a guarantee'],
  plan:['03 / PLAN','One salary, many goals.','Bills','Debt','Savings','Set priorities, check upcoming commitments and review spending.','Example data'],
  zakat:['04 / GIVE','Prepare for family zakat.','124%','example wealth against nisab','See gold price references, nisab, haul and family fitrah.','Premium · demo preview'],
  backup:['05 / PROTECT','Keep your backup in hand.','Backup file','Protected by a passphrase','Download an encrypted file locally. Keep your passphrase separately.','File encryption, not the entire database'],
  outro:['RAGAD','Start with a single entry.','Try the free demo','ragad.id','No account for demo · Separate example data']
 }
};
const screens=['review','home','plan','zakat','backup'];
const data=(file,mime)=>'data:'+mime+';base64,'+fs.readFileSync(file).toString('base64');
const img=Object.fromEntries(['id','en'].map(l=>[l,Object.fromEntries(screens.map(k=>[k,data(path.join(inDir,k+'-'+l+'.png'),'image/png')]))]));
const logo=data('assets/icons/icon-192.png','image/png'),font=data('assets/fonts/dm-sans-latin.woff2','font/woff2');
(async()=>{fs.mkdirSync(outDir,{recursive:true});const b=await chromium.launch({channel:'chrome',args:['--disable-background-timer-throttling','--disable-renderer-backgrounding','--disable-features=CalculateNativeWinOcclusion']});try{for(const lang of ['id','en']){
 const p=await b.newPage({viewport:{width:1280,height:720},deviceScaleFactor:1});await p.setContent('<body style="margin:0;background:#173d31"><canvas id="film" width="1280" height="720"></canvas></body>');
 const result=await p.evaluate(async ({lang,copy,scenes,assets,logo,font})=>{
  const W=1280,H=720,canvas=document.querySelector('#film'),g=canvas.getContext('2d',{alpha:false});
  const FF=new FontFace('RagadSans','url('+font+')');await FF.load();document.fonts.add(FF);await document.fonts.ready;
  async function picture(src){const i=new Image();i.src=src;await i.decode();return i}
  const images={};for(const [k,v] of Object.entries(assets))images[k]=await picture(v);const brand=await picture(logo);
  const dark='#123e33',deep='#0a2822',cream='#f7f3e8',ink='#17392e',sub='#567267',green='#246c56',gold='#e8c16c',white='#fffdf8';
  const ease=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x)},clamp=x=>Math.max(0,Math.min(1,x));
  const grad=(x1,y1,x2,y2,a,b)=>{const q=g.createLinearGradient(x1,y1,x2,y2);q.addColorStop(0,a);q.addColorStop(1,b);return q};
  function rect(x,y,w,h,r,fill,stroke){g.beginPath();g.roundRect(x,y,w,h,r);if(fill){g.fillStyle=fill;g.fill()}if(stroke){g.strokeStyle=stroke;g.lineWidth=1.5;g.stroke()}}
  function label(txt,x,y,sz,color,weight=500,align='left',face='RagadSans'){g.font=weight+' '+sz+'px '+face;g.textAlign=align;g.textBaseline='alphabetic';g.fillStyle=color;g.fillText(txt,x,y)}
  function wrap(txt,x,y,max,size,color,weight=500,lh=size*1.27,face='RagadSans'){
    g.font=weight+' '+size+'px '+face;const words=txt.split(/\s+/);let line='',row=0;for(const word of words){const test=line?line+' '+word:word;if(g.measureText(test).width>max&&line){label(line,x,y+row*lh,size,color,weight,'left',face);row++;line=word}else line=test;}if(line)label(line,x,y+row*lh,size,color,weight,'left',face);return y+(row+1)*lh;
  }
  function pill(txt,x,y,color,bg,pad=16,sz=18){g.font='700 '+sz+'px RagadSans';const w=g.measureText(txt).width+pad*2;rect(x,y,w,36,18,bg);label(txt,x+pad,y+24,sz,color,700);return w}
  function background(key,t){
   const light=['home','zakat','backup'].includes(key);g.fillStyle=light?grad(0,0,W,H,'#f9f7f1','#ecf1e7'):grad(0,0,W,H,'#123e33','#0a2822');g.fillRect(0,0,W,H);
   const cx=key==='review'||key==='plan'?180:1120,cy=key==='intro'?340:340;g.save();g.globalAlpha=light?.16:.14;g.strokeStyle=light?'#7da895':'#d7bd72';g.lineWidth=1.2;
   for(let i=0;i<6;i++){g.beginPath();g.ellipse(cx,cy,180+i*59+Math.sin(t*.5)*8,130+i*44,Math.PI/5,0,Math.PI*2);g.stroke()}g.restore();
   return light;
  }
  function phone(key,x,y,scale=1){
    const displayW=258*scale,displayH=558*scale;g.save();g.shadowColor='rgba(6,25,20,.30)';g.shadowBlur=40;g.shadowOffsetY=19;rect(x-10,y-10,displayW+20,displayH+20,33*scale,'#14372e');g.shadowColor='transparent';
    g.beginPath();g.roundRect(x,y,displayW,displayH,23*scale);g.clip();g.drawImage(images[key],x,y,displayW,displayH);g.restore();
  }
  function divider(t){g.fillStyle='rgba(234,199,121,.34)';g.fillRect(65,675,1150,2);g.fillStyle=gold;g.fillRect(65,675,1150*clamp(t/44),2)}
  function draw(t){
    let rem=t,index=0;for(;index<scenes.length-1&&rem>=scenes[index].len;index++)rem-=scenes[index].len;
    const {key,side,len}=scenes[index],c=copy[key],light=background(key,t),fg=light?ink:white,muted=light?sub:'#c8ded4',accent=light?green:gold;
    const enter=ease(rem/.65),out=ease((len-rem)/.45),a=Math.min(enter,out);
    g.save();g.globalAlpha=a;g.translate(0,18*(1-enter));
    if(key==='intro'||key==='outro'){
      g.drawImage(brand,W/2-40,key==='intro'?95:102,80,80);
      label(c[0],W/2,210,24,gold,700,'center');
      if(key==='intro'){
       label(c[1],W/2,330,61,white,700,'center');label(c[2],W/2,407,56,gold,500,'center','Georgia');
       wrap(c[3],305,477,670,24,'#c8ded4',500,34);
      }else{
       label(c[1],W/2,318,lang==='en'?48:52,white,700,'center');
       rect(430,360,420,68,32,gold);label(c[2],640,404,28,ink,700,'center');label(c[3],W/2,491,34,gold,700,'center');label(c[4],W/2,550,20,'#c8ded4',500,'center');
      }
    }else{
      const px=side==='left'?155:880,tx=side==='left'?500:85, max=side==='left'?680:700;
      phone(key,px+(side==='left'?-20:20)*(1-enter),44,1.01);
      label(c[0],tx,100,20,accent,700);
      const next=wrap(c[1],tx,180,max,53,fg,700,62);
      let top=next+18;
      if(key==='review'){
       const n=Math.floor(clamp((rem-.7)/2.0)*c[2].length);
       rect(tx,top,max-35,76,22,'#f8f5e9');label(c[2].slice(0,n)+(n<c[2].length?'|':''),tx+22,top+48,31,ink,600);
       if(rem>2.4){const z=ease((rem-2.4)/.5);g.save();g.globalAlpha*=z;g.translate(0,12*(1-z));pill(c[3],tx,top+94,ink,gold,19,22);g.restore()}
       wrap(c[4],tx,top+177,max-25,24,muted,500,32);pill(c[5],tx,top+252,gold,'#25493b',17,16);
      }else if(key==='home'||key==='zakat'){
       const valueProgress=ease((rem-.4)/1.1),target=key==='home'?742666:124;
       const n=Math.round(target*valueProgress),shown=key==='home'?'Rp'+n.toLocaleString(lang==='id'?'id-ID':'en-US'):n+'%';
       label(shown,tx,top+62,68,accent,700);label(c[3],tx,top+98,23,muted,500);
       if(key==='zakat'){rect(tx,top+125,max-68,14,7,'#d4e3d7');rect(tx,top+125,(max-68)*Math.min(1,valueProgress*1.24),14,7,green);}
       wrap(c[4],tx,top+177,max-35,24,muted,500,32);pill(c[5],tx,top+258,light?green:gold,light?'#e1ebe0':'#25493b',17,16);
      }else if(key==='plan'){
       const names=[c[2],c[3],c[4]],colors=['#adc8b5','#debf72','#79b0a1'];
       for(let i=0;i<3;i++){const z=ease((rem-.8-i*.35)/.6);g.save();g.globalAlpha*=z;g.translate((1-z)*22,0);rect(tx,top+i*61,max-60,50,16,'#204c3d');rect(tx+15,top+13+i*61,24,24,8,colors[i]);label(names[i],tx+60,top+33+i*61,24,white,700);g.restore()}
       wrap(c[5],tx,top+221,max-25,23,muted,500,31);pill(c[6],tx,top+292,gold,'#25493b',14,16);
      }else if(key==='backup'){
       rect(tx,top,max-75,118,22,white,'#d2e2d5');rect(tx+18,top+22,68,67,17,'#e1ede4');label('✓',tx+52,top+69,37,green,700,'center');label(c[2],tx+112,top+47,28,ink,700);label(c[3],tx+112,top+82,22,sub,500);
       wrap(c[4],tx,top+175,max-30,24,muted,500,32);wrap(c[5],tx,top+255,max-35,18,green,700,24);
      }
    }
    g.restore();g.drawImage(brand,62,626,35,35);label('RAGAD',110,651,18,light?ink:white,700);label(lang==='id'?'SIMULASI PRODUK':'PRODUCT DEMO',1210,651,16,light?sub:'#b9d2c4',600,'right');divider(t);
  }
  const posterTime=2.4;draw(posterTime);const poster=canvas.toDataURL('image/jpeg',.9);
  const frames=[];for(const t of [2.4,9,16,24,31,38,42]){draw(t);frames.push([t,canvas.toDataURL('image/jpeg',.9)])}draw(0.2);
  const duration=scenes.reduce((n,s)=>n+s.len,0);
  const mime='video/mp4;codecs=avc1.42001f';if(!MediaRecorder.isTypeSupported(mime))throw Error('MP4 encoder missing');
  let chunks=[];const stream=canvas.captureStream(24);const rec=new MediaRecorder(stream,{mimeType:mime,videoBitsPerSecond:1250000});const finished=new Promise(resolve=>rec.onstop=resolve);rec.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)};
  const started=performance.now();rec.start(1000);await new Promise(resolve=>{function frame(now){const elapsed=(now-started)/1000;draw(Math.min(elapsed,duration-.03));if(elapsed<duration)requestAnimationFrame(frame);else resolve();}requestAnimationFrame(frame)});
  rec.stop();await finished;stream.getTracks().forEach(x=>x.stop());
  const blob=new Blob(chunks,{type:mime});const bytes=await new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=reject;r.readAsDataURL(blob)});
  return {bytes,poster,frames,duration,mime:rec.mimeType};
 },{lang,copy:copy[lang],scenes:videoScenes,assets:img[lang],logo,font});
 const decode=b=>Buffer.from(b.split(',')[1],'base64');fs.writeFileSync(path.join(outDir,'ragad-intro-'+lang+'.mp4'),decode(result.bytes));fs.writeFileSync(path.join(outDir,'ragad-intro-'+lang+'.jpg'),decode(result.poster));
 const evidence=process.env.RAGAD_MOTION_EVIDENCE;if(evidence){fs.mkdirSync(evidence,{recursive:true});for(const [t,frame] of result.frames)fs.writeFileSync(path.join(evidence,lang+'-'+t+'.jpg'),decode(frame));}
 console.log(lang+' MP4 '+result.duration+'s '+decode(result.bytes).length+' bytes; '+result.mime);await p.close();
 }}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});

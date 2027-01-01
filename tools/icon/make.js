// Draws the app icon in the sizes that iPads, phones and the desktop app want. Needs Playwright: PW=path CH=chrome node tools/icon/make.js
const {chromium}=require(process.env.PW||'playwright'),path=require('path'),R=path.join(__dirname,'../..');
(async()=>{const b=await chromium.launch({executablePath:process.env.CH});
for(const [file,size,q] of [['server/pb_public/icon/apple-touch-icon.png',180,''],['server/pb_public/icon/icon-192.png',192,'shape=round&scale=.88'],['server/pb_public/icon/icon-512.png',512,'shape=round&scale=.88'],['server/pb_public/icon/maskable-512.png',512,'scale=.72'],['desktop/build/icon.png',1024,'shape=round&scale=.88']]){
const p=await b.newPage({viewport:{width:size,height:size}});await p.goto(`file://${__dirname}/icon.html?${q}`);await p.evaluate(()=>document.fonts.ready);await p.screenshot({path:path.join(R,file),omitBackground:true});await p.close()}
await b.close()})()

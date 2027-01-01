// Opened from a Home Screen: icon, name, full screen, notch and home bar, and exporting over plain http
const {chromium}=require(process.env.PW),assert=require('assert');
(async()=>{const b=await chromium.launch({executablePath:process.env.CH});const errs=[];const U=`http://127.0.0.1:${process.env.PORT||8090}/`;
const open=async(o,standalone,share)=>{const c=await b.newContext({hasTouch:true,userAgent:'Mozilla/5.0 (iPad; CPU OS 18_4 like Mac OS X) AppleWebKit/605.1.15',...o});
await c.addInitScript(([s,h])=>{Object.defineProperty(navigator,'standalone',{value:s});Object.defineProperty(Navigator.prototype,'canShare',{configurable:true,value:h?()=>true:undefined});Object.defineProperty(Navigator.prototype,'share',{configurable:true,value:async d=>{window.shared=d.files[0].name}})},[standalone,share]);
const p=await c.newPage();p.on('pageerror',e=>errs.push(e.message));await p.goto(U);await p.fill('#user','band');await p.fill('#pass','test-band-12');await p.click('button.main');await p.waitForSelector('main');return p};
// what the device reads when the page is added
const m=await(await fetch(U+'manifest.json')).json();assert.equal(m.display,'standalone');assert.equal(m.name,'Setlist Seisiún');const html=await(await fetch(U)).text();
for(const src of [...m.icons.map(i=>i.src),html.match(/apple-touch-icon" href="([^"]+)/)[1]]){const r=await fetch(U+src);assert.equal(r.headers.get('content-type'),'image/png');const d=Buffer.from(await r.arrayBuffer());const want=+(m.icons.find(i=>i.src===src)?.sizes.split('x')[0]||180);assert.deepEqual([d.readUInt32BE(16),d.readUInt32BE(20)],[want,want],src)}
// over http from the Home Screen no download starts: the page says where to go; the sign-in is still there after reopening
const song=async p=>{await p.goto(U+'#songs');await p.locator('.songs li button').first().click();await p.waitForSelector('.stage')},exp=async p=>{await song(p);await p.click('[data-do=options]');await p.click('[data-go=exportsong]')};
let p=await open({viewport:{width:1180,height:820}},true,false);let down=0;p.on('download',()=>down++);await exp(p);assert.match(await p.locator('dialog').last().textContent(),/Export from Safari.*127\.0\.0\.1/s);assert.equal(await p.locator('[data-ext]').count(),0);await p.click('[data-close]');assert.equal(down,0);
await p.goto(U+'#');await p.reload();await p.waitForSelector('.cards,.home');await p.click('[data-do=settings]');assert.equal((await p.textContent('dialog')).includes('Add to Home Screen'),false);
// with https the share sheet takes the file; in Safari it downloads, and the settings say how to add the app
p=await open({viewport:{width:1180,height:820}},true,true);await exp(p);await p.click('[data-ext=md]');await p.waitForFunction(()=>window.shared);
p=await open({viewport:{width:1180,height:820},acceptDownloads:true},false,false);await exp(p);await Promise.all([p.waitForEvent('download'),p.click('[data-ext=md]')]);await p.goto(U+'#');await p.reload();await p.waitForSelector('.cards,.home');await p.click('[data-do=settings]');assert((await p.textContent('dialog')).includes('Add to Home Screen'));
// a phone with a notch and a home bar: nothing under either, nothing wider than the screen
for(const [w,h,i] of [[390,844,{top:0,bottom:34}],[844,390,{left:59,right:59,bottom:21}]]){
p=await open({viewport:{width:w,height:h}},true,false);const cdp=await p.context().newCDPSession(p);await cdp.send('Emulation.setSafeAreaInsetsOverride',{insets:i});
await song(p);await p.waitForTimeout(300);const r=await p.evaluate(()=>{const q=s=>document.querySelector(s)?.getBoundingClientRect();const words=[...document.querySelectorAll('.stage h1,.stage .row')].map(e=>e.getBoundingClientRect()).filter(r=>r.width&&r.left<innerWidth&&r.left>=0);return{left:Math.min(...words.map(r=>r.left)),wide:document.documentElement.scrollWidth,turn:q('.turn button')?.bottom,pad:getComputedStyle(document.querySelector('.turn button')).paddingBottom,body:getComputedStyle(document.body).paddingLeft}});
assert(r.left>=(i.left||0),JSON.stringify(r));assert(r.wide<=w,JSON.stringify(r));assert.equal(r.pad,i.bottom+'px');await p.screenshot({path:`${process.env.SHOTS||'/tmp'}/home-${w}.png`})}
console.log('errors',errs,'home screen checks passed');assert.equal(errs.length,0);await b.close()})().catch(e=>{console.error(e);process.exit(1)})

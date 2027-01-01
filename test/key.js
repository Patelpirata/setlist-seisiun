// My own key and capo: the singer with a capo and the accordion, each on their own device; nobody else's screen changes
const {chromium}=require(process.env.PW),assert=require('assert'),fs=require('fs');
(async()=>{const b=await chromium.launch({executablePath:process.env.CH}),errs=[],U=`http://127.0.0.1:${process.env.PORT||8090}/`,T='Ye Banks and Braes';
const sign=async(p,u)=>{await p.goto(U);await p.fill('#user',u);await p.fill('#pass',u==='admin'?'test-admin-1':'test-band-12');await p.click('button.main');await p.waitForSelector('.cards')};
const open=async(u,w=1180,h=820)=>{const c=await b.newContext({viewport:{width:w,height:h},acceptDownloads:true}),p=await c.newPage();p.on('pageerror',e=>errs.push(e.message));await sign(p,u);return p};
const song=async p=>{await p.goto(U+'#songs');await p.locator('.songs button',{hasText:T}).first().click();await p.waitForSelector('.stage .chord')};
const head=p=>p.textContent('.stage header p'),chords=p=>p.$$eval('.stage .chord',e=>e.map(x=>x.textContent).join(' ')),tap=async(p,s,n=1)=>{while(n--)await p.click(s)};
const admin=await open('admin');await song(admin);const id=(await admin.evaluate(()=>location.hash)).slice(6);
// a song in E, as the singer plays it
await admin.click('[data-do=options]');await admin.click('[data-go=edit]');await admin.fill('#key','E');await admin.fill('#capo','0');await admin.fill('#body','## Verse 1\n[E]One and [A]two and [B7]three and [C#m]four');await admin.click('[data-do=save]');await admin.waitForSelector('.stage .chord');
const acc=await open('band'),was='E A B7 C♯m';await song(acc);assert.equal(await chords(acc),was);
await acc.click('[data-do=key]');await tap(acc,'[data-key="1"]');assert.equal(await chords(acc),'F B♭ C7 Dm');assert.match(await head(acc),/Key of F$/);await acc.click('[data-close]');
// the singer's capo on 1 keeps the E shapes; tuned down a half step does too
await admin.click('[data-do=key]');await tap(admin,'[data-key="1"]');await tap(admin,'[data-capo="1"]');assert.equal(await chords(admin),was);assert.match(await head(admin),/Key of F · Capo 1, E shapes/);
await tap(admin,'[data-key="-1"]',2);await tap(admin,'[data-capo="-1"]',2);assert.equal(await chords(admin),was);assert.match(await head(admin),/Key of E♭ · Tuned down a half step, E shapes/);
await tap(admin,'[data-capo="-1"]');assert(await admin.locator('[data-capo="-1"]').isDisabled());await admin.click('[data-written]');assert.equal(await chords(admin),was);assert.match(await head(admin),/Key of E$/);await tap(admin,'[data-key="1"]',3);await admin.click('[data-close]');
// the song on the server is as it was, and the editor says which chords it shows
await admin.click('[data-do=options]');await admin.click('[data-go=edit]');assert.match(await admin.inputValue('#body'),/\[E\]One/);assert.match(await admin.textContent('.hint'),/as written/);
// kept after a reload, for this login only
await acc.reload();await acc.waitForSelector('.stage .chord');assert.equal(await chords(acc),'F B♭ C7 Dm');
// exports follow my key; Markdown stays as written
const out=async ext=>{await acc.click('[data-do=options]');await acc.click('[data-go=exportsong]');assert.match(await acc.locator('dialog').last().textContent(),/as written/);const[d]=await Promise.all([acc.waitForEvent('download'),acc.click(`[data-ext=${ext}]`)]);await acc.waitForFunction(()=>!document.querySelector('dialog'));return fs.readFileSync(await d.path(),'utf8')};
const html=await out('html');assert(html.includes('Key of F')&&html.includes('B♭'));const mdown=await out('md');assert(mdown.includes('[E]One')&&mdown.includes('key: "E"'));
await acc.goto(U+'#');await acc.click('[data-do=settings]');await acc.click('[data-go=out]');await sign(acc,'admin');await song(acc);assert.equal(await chords(acc),was);
// a phone: the buttons and the window fit
for(const[w,h]of[[390,844],[844,390],[768,1024]]){const p=await open('band',w,h);await song(p);await p.click('[data-do=key]');await tap(p,'[data-key="1"]');const r=await p.evaluate(()=>{const d=document.querySelector('dialog').getBoundingClientRect();return{wide:document.documentElement.scrollWidth,cut:[...document.querySelectorAll('.turn button,dialog button')].filter(e=>e.scrollWidth>e.clientWidth+1).map(e=>e.textContent),d:[d.left,d.right]}});assert(r.wide<=w&&!r.cut.length&&r.d[0]>=0&&r.d[1]<=w,w+JSON.stringify(r));await p.screenshot({path:`${process.env.SHOTS||'/tmp'}/key-${w}.png`});await p.context().close()}
// no key button on a song without chords
await admin.goto(U+'#new');const leave=admin.locator('[data-do=discard]');if(await leave.count())await leave.click();await admin.waitForSelector('#title');await admin.fill('#title','No chords here');await admin.fill('#body','Only words');await admin.click('[data-do=save]');await admin.waitForSelector('.stage');assert.equal(await admin.locator('[data-do=key]').count(),0);
assert.deepEqual(errs,[]);console.log('key and capo checks passed');await b.close()})().catch(e=>{console.error(e);process.exit(1)});

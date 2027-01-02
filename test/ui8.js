// Import one song at a time, and the highlighted spots to check
const {chromium}=require(process.env.PW),assert=require('assert');
(async()=>{const b=await chromium.launch({executablePath:process.env.CH});const errs=[];const p=await b.newPage({viewport:{width:1280,height:800}});p.on('pageerror',e=>errs.push(e.message));
const U=`http://127.0.0.1:${process.env.PORT||8090}/`;await p.goto(U);await p.fill('#user','admin');await p.fill('#pass','test-admin-1');await p.click('button.main');await p.waitForSelector('main');await p.goto(U+'#import');
const count=()=>p.evaluate(async()=>(await serverStore.list('songs')).length),n0=await count(),box=i=>p.locator('details').nth(i),toast=()=>p.textContent('#toast');
const verse='\n\n## Verse\n'+Array(30).fill('[G]A plain line with no[D]thing odd').join('\n');
await p.fill('#paste','# Spots\n\n## Verse 1\nI kn[G]eel [H7]down and [C]sing\n\n G\nmy turn'+verse+'\n\n## Last\nthe l[Em]ast line\n\n# Second\n[G]Hello\n\n# My Bonnie\n[G]Different words\n');
await p.click('[data-do=read]');await p.waitForSelector('details');await box(0).locator('summary').click();await box(0).locator('textarea').waitFor();
// every spot is marked on the sheet, and nothing else is
assert.equal(await box(0).locator('summary span').innerText(),'4 to check');
assert.deepEqual(await box(0).locator('.sheet .spot').evaluateAll(l=>l.map(e=>e.textContent.trim())),['knGeel','[H7]down','Gmy','lEmast']);
assert(!/[\ue000\u0001]/.test(await p.evaluate(()=>document.body.innerHTML)));
assert.deepEqual((await box(0).locator('.spots button').allInnerTexts()).sort(),['Em in "last"','G at "my"','G in "kneel"','[H7]']);
const chosen=()=>box(0).locator('textarea').evaluate(t=>{const r=t.getBoundingClientRect();return{text:t.value.slice(t.selectionStart,t.selectionEnd),focus:document.activeElement===t,seen:r.bottom>150&&r.top<innerHeight-150,scroll:t.scrollTop}});
const inView=()=>box(0).locator('.spot.on').evaluate(e=>{const r=e.getBoundingClientRect();return r.top>60&&r.bottom<innerHeight});
await p.screenshot({path:'/tmp/s1.png'});
await box(0).locator('.spots button',{hasText:'last'}).click();let c=await chosen();assert.equal(c.text,'l[Em]ast');assert(c.focus&&c.seen&&c.scroll>100,JSON.stringify(c));assert(await inView());await p.screenshot({path:'/tmp/s2.png'});
await box(0).locator('.sheet .spot').first().click();c=await chosen();assert.equal(c.text,'kn[G]eel');assert.equal(c.scroll,0);assert(await inView());
// putting a chord right takes its highlight away
await box(0).locator('textarea').evaluate(t=>{t.value=t.value.replace('kn[G]eel','[G]kneel');t.dispatchEvent(new Event('input',{bubbles:true}))});await p.waitForTimeout(350);
assert.equal(await box(0).locator('.sheet .spot').count(),3);assert.equal(await box(0).locator('summary span').innerText(),'3 to check');
// no title, no import; Skip can be taken back
await box(0).locator('[data-k=title]').fill('');await p.waitForTimeout(300);await box(0).locator('[data-do=importone]').click();assert(/title/.test(await toast()));assert.equal(await count(),n0);
await box(0).locator('[data-k=title]').fill('Spots');await p.waitForTimeout(300);
await box(0).locator('[data-as=skip]').click();assert.equal(await box(0).locator('summary span').innerText(),'Skipped');await box(0).locator('[data-as=skip]').click();assert.equal(await box(0).locator('summary span').innerText(),'3 to check');
// a failed save keeps the song; a second try saves it once, and leaves the others
await p.route('**/songs/records',r=>r.request().method()==='POST'?r.abort():r.continue());await box(0).locator('[data-do=importone]').click();await p.waitForTimeout(500);assert.equal(await p.locator('details').count(),3);assert(await box(0).locator('[data-do=importone]').isEnabled());await p.unroute('**/songs/records');
await box(0).locator('[data-do=importone]').dblclick();await p.waitForFunction(()=>document.querySelectorAll('details').length===2);assert.equal(await toast(),'Spots imported');assert.equal(await count(),n0+1);assert(/\(2\)/.test(await p.textContent('[data-do=finish]')));
await p.reload();await p.waitForSelector('details');assert.equal(await p.locator('details').count(),2);
// a song that is already there is replaced, as chosen; the last one leads to the songs
await box(1).locator('summary').click();await box(1).locator('[data-as=replace][aria-pressed=true]').waitFor();await p.screenshot({path:'/tmp/s3.png'});await box(1).locator('[data-do=importone]').click();await p.waitForFunction(()=>document.querySelectorAll('details').length===1);assert.equal(await count(),n0+1);
await box(0).locator('summary').click();await box(0).locator('[data-do=importone]').click();await p.waitForSelector('.songs li');assert.equal(await count(),n0+2);
const all=await p.evaluate(()=>serverStore.list('songs')),s=all.find(x=>x.title==='Spots');assert(s.checked&&s.body.includes('[G]kneel')&&!/[\ue000\u0001]/.test(s.body+s.notes));assert.equal(all.filter(x=>x.title==='My Bonnie').map(x=>x.body).join(),'[G]Different words');
await p.goto(U+'#import');await p.waitForSelector('#paste');assert.equal(await p.inputValue('#paste'),'');
// phone, dark
const q=await b.newPage({viewport:{width:390,height:800},colorScheme:'dark'});await q.addInitScript(()=>localStorage.setItem('songbook-prefs','{"colours":"dark"}'));q.on('pageerror',e=>errs.push(e.message));await q.goto(`file://${process.env.PREVIEW}/index.html#import`);await q.fill('#paste','# Hi\nI kn[G]eel');await q.click('[data-do=read]');await q.locator('.spots button').click();
assert(await q.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));assert(await q.locator('textarea').evaluate(t=>{const r=t.getBoundingClientRect();return r.top>0&&r.top<innerHeight/2}));await q.screenshot({path:'/tmp/s4.png'});
assert.deepEqual(errs,[]);console.log('one by one import and spot checks passed');await b.close()})().catch(e=>{console.error(e);process.exit(1)});

const {chromium}=require(process.env.PW),assert=require('assert'),fs=require('fs');
(async()=>{const b=await chromium.launch({executablePath:process.env.CH});const errs=[];const p=await b.newPage({viewport:{width:834,height:1112}});p.on('pageerror',e=>errs.push(e.message));
const U=`http://127.0.0.1:${process.env.PORT||8090}/`;await p.goto(U);await p.fill('#user','admin');await p.fill('#pass','test-admin-1');await p.click('button.main');await p.waitForSelector('main');await p.goto(U+'#songs');await p.waitForSelector('.songs li');
const count=async()=>p.evaluate(async()=>(await serverStore.list('songs')).length);const n0=await count();
await p.click('[data-do=import]');await p.click('[data-do=read]');assert.equal(await p.locator('#paste').count(),1);
const old=require('./songs.json').find(s=>s.title==='Down by the Spanner Drawer').body;
await p.fill('#paste','# First Try - Test Band\nKey: G\n\n[Verse 1]\nG        C\nA made up line\n         D\nwith kneeling <img src=x onerror=alert(1)>\n\n# Down by the Spanner Drawer\n'+old+'\n\n# My Biscuit\n[G]Different words\n\n# Odd One\nkn[G]eel [H7]down\n');
await p.reload();await p.waitForSelector('#paste');assert((await p.inputValue('#paste')).includes('First Try'));
await p.click('[data-do=read]');await p.waitForSelector('details');assert.equal(await p.locator('details').count(),4);console.log(await p.locator('summary').allInnerTexts());
assert.equal(await count(),n0,'nothing saved yet');assert(/\(3\)/.test(await p.textContent('[data-do=finish]')));await p.screenshot({path:'/tmp/i1.png'});
await p.locator('summary').nth(0).click();await p.waitForSelector('details[open] textarea');await p.screenshot({path:'/tmp/i2.png'});assert.equal(await p.locator('.sheet img').count(),0);
await p.locator('details').nth(0).locator('[data-k=title]').fill('');await p.waitForTimeout(300);await p.click('[data-do=finish]');assert.equal(await count(),n0);
await p.locator('details').nth(0).locator('[data-k=title]').fill('First Try');await p.waitForTimeout(300);
await p.locator('summary').nth(2).click();await p.locator('details').nth(2).locator('[data-as=new]').click();await p.waitForTimeout(100);
await p.reload();await p.waitForSelector('details');assert.equal(await p.locator('details').count(),4);
// a failure half way: the second save is refused once
let posts=0;await p.route('**/songs/records',(r)=>{if(r.request().method()==='POST'&&++posts===2)return r.abort();return r.continue()});
await p.click('[data-do=finish]');await p.waitForTimeout(700);assert.equal(await count(),n0+1);assert.equal(await p.locator('details').count(),3);
await p.click('[data-do=finish]');await p.waitForSelector('.songs li');assert.equal(await count(),n0+3);
const all=await p.evaluate(()=>serverStore.list('songs'));const g=t=>all.filter(s=>s.title===t);assert.equal(g('First Try').length,1);assert.equal(g('First Try')[0].key,'G');assert.equal(g('First Try')[0].artist,'Test Band');assert(g('First Try')[0].checked);assert.equal(g('My Biscuit').length,2);assert.equal(g('Down by the Spanner Drawer').length,1);assert(!g('Odd One')[0].checked);
// files, replace
await p.click('[data-do=import]');await p.setInputFiles('#files',[{name:'my_file song.txt',mimeType:'text/plain',buffer:Buffer.from('Am\nhello there\nand more words')},{name:'Odd One.md',mimeType:'text/markdown',buffer:Buffer.from('[Am]fixed now')},{name:'x.txt',mimeType:'text/plain',buffer:Buffer.from([0,1,2,0])}]);
await p.waitForSelector('details');assert.equal(await p.locator('details').count(),2);await p.click('[data-do=finish]');await p.waitForSelector('.songs li');
const z=await p.evaluate(()=>serverStore.list('songs'));assert.equal(z.length,n0+4);assert.equal(z.find(s=>s.title==='Odd One').body,'[Am]fixed now');assert(z.find(s=>s.title==='my file song'));
const v=await b.newPage();await v.goto(U);await v.fill('#user','band');await v.fill('#pass','test-band-12');await v.click('button.main');await v.waitForSelector('main');await v.goto(U+'#songs');await v.waitForSelector('.songs li');assert.equal(await v.locator('[data-do=import]').count(),0);await v.goto(U+'#import');await v.waitForTimeout(300);assert.equal(await v.locator('#paste').count(),0);
const q=await b.newPage({viewport:{width:390,height:800}});q.on('pageerror',e=>errs.push(e.message));await q.goto(`file://${process.env.PREVIEW}/index.html#import`);await q.fill('#paste','# Hi\nG  C\nabc def');await q.click('[data-do=read]');await q.waitForSelector('details[open]');assert(await q.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await q.screenshot({path:'/tmp/i3.png'});await q.click('[data-do=finish]');await q.waitForSelector('.songs li');assert.equal(await q.locator('.songs li').count(),31);
console.log('errors',errs,'import screen checks passed');await b.close()})().catch(e=>{console.error(e);process.exit(1)})

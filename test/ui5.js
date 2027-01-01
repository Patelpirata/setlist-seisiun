// The library page, and comments on songs
const {chromium}=require(process.env.PW),assert=require('assert');
(async()=>{const b=await chromium.launch({executablePath:process.env.CH});const errs=[];const U=`http://127.0.0.1:${process.env.PORT||8090}/`;
const inn=async(u,w,o)=>{const c=await b.newContext(o);const p=await c.newPage();p.on('pageerror',e=>errs.push(e.message));await p.goto(U);await p.fill('#user',u);await p.fill('#pass',w);await p.click('button.main');await p.waitForSelector('main');return p};
const tried=(p,f,...a)=>p.evaluate(`(${f})(...${JSON.stringify(a)}).then(()=>'ALLOWED',e=>e.status)`);
const p=await inn('admin','test-admin-1',{viewport:{width:1180,height:820}});assert.equal(await p.textContent('h1'),'Library');
await p.evaluate(async()=>{const s=await serverStore.list('songs');await serverStore.save('playlists',null,{name:'Friday',songs:s.slice(0,4).map(x=>x.id)})});await p.reload();await p.waitForSelector('.card');
await p.click('.card');await p.click('[data-do=play]');await p.waitForSelector('.play');const id=await p.evaluate(()=>location.hash.split('-')[2]),all=()=>p.evaluate(()=>serverStore.list('comments'));
// write one; unsent words are not lost by Escape or a tap outside
await p.click('[data-do=comments]');const text='Slow start <b>x</b>\nWatch the drummer, "ú"';await p.fill('#comnew',text);await p.keyboard.press('Escape');await p.keyboard.press('Escape');await p.mouse.click(5,5);assert.equal(await p.inputValue('#comnew'),text);
await p.click('[data-post]');await p.waitForSelector('.talks .read');assert.equal(await p.textContent('.talks .read'),text);assert.equal(await p.textContent('.by b'),'admin');
let [c]=await all();assert.equal(c.author,'admin');assert(Math.abs(new Date(c.created.replace(' ','T'))-Date.now())<20000);assert.equal(c.edited,'');
assert((await p.textContent('.by time')).includes(String(new Date().getFullYear())));assert.equal(await p.textContent('[data-do=comments]'),'1 comment');await p.click('[data-leave]');await p.waitForSelector('dialog',{state:'detached'});
// a bandmate on a phone reads it, answers, changes and deletes their own, and can't touch the admin's
const v=await inn('band','test-band-12',{viewport:{width:390,height:800}});await v.click('.card');await v.click('[data-do=play]');await v.waitForSelector('.play');await v.click('[data-do=comments]');assert.equal(await v.textContent('.talks .read'),text);assert.equal(await v.locator('.talks [data-edit],.talks [data-remove]').count(),0);
await v.fill('#comnew','I take the second verse');await v.click('[data-post]');await v.waitForSelector('[data-edit]');assert.equal(await v.locator('.talks li').count(),2);
await v.click('[data-edit]');await v.fill('#comedit','I take the last verse');await v.click('[data-change]');await v.waitForSelector('.by span');const his=(await all()).find(c=>c.author==='band');assert.equal(his.text,'I take the last verse');assert(his.edited);
assert(await v.evaluate(()=>document.querySelector('dialog').scrollWidth<=document.querySelector('dialog').clientWidth+1));
const T=(t,i,d)=>serverStore.save(t,i,d),D=(t,i)=>serverStore.remove(t,i);
assert.equal(await tried(v,T,'comments',c.id,{text:'x'}),404);assert.equal(await tried(v,D,'comments',c.id),404);
// names and times can't be made up, and a comment can't be moved
await v.evaluate(({id,c})=>serverStore.save('comments',null,{song:id,text:'forged',user:c.user,author:'admin',edited:'2020-01-01 00:00:00.000Z',created:'2020-01-01 00:00:00.000Z'}),{id,c});let f=(await all()).find(c=>c.text==='forged');assert.equal(f.author,'band');assert.equal(f.user,his.user);assert.equal(f.edited,'');assert(f.created>'2026');
await v.evaluate(({f,c})=>serverStore.save('comments',f.id,{user:c.user,author:'admin',song:'000000000000000',text:'forged',created:'2020-01-01 00:00:00.000Z'}),{f,c});assert.deepEqual((await all()).find(x=>x.id===f.id),f);
assert.equal(await tried(v,T,'songs',id,{title:'x'}),404);assert.equal(await v.evaluate(async()=>(await fetch('/api/collections/comments/records')).json().then(r=>r.items.length)),0);
// the admin sees both without reloading, can't rewrite a bandmate's, can delete it
await p.click('[data-do=comments]');await p.waitForFunction(()=>document.querySelectorAll('.talks li').length===3);assert.equal(await p.locator('[data-edit]').count(),1);assert.equal(await p.locator('[data-remove]').count(),3);assert.equal(await tried(p,T,'comments',his.id,{text:'x'}),404);
await p.locator('[data-remove]').nth(2).click();await p.locator('[data-remove]').nth(2).click();await p.waitForFunction(()=>document.querySelectorAll('.talks li').length===2);assert.equal((await all()).length,2);
// leaving with unsent words asks first
await p.fill('#comnew','half');await p.click('[data-leave]');assert.equal(await p.locator('dialog').count(),1);await p.click('[data-leave]');await p.waitForSelector('dialog',{state:'detached'});
// "notes:" in an imported file becomes a comment, once
await p.goto(U+'#import');const md='---\ntitle: "Brand New"\nnotes: "Start softly"\n---\n\n## Verse\n[G]One line [C]here';
for(let i=0;i<2;i++){await p.goto(U+'#import');await p.evaluate(()=>0);const t=p.locator('textarea').first();await t.fill(md);await p.locator('main button.main, .import button.main').last().click();await p.waitForSelector('details[data-id]');const r=p.locator('button[data-as=replace]');if(await r.count()){if(!await r.first().isVisible())await p.locator('details summary').first().click();await r.first().click()}await p.click('[data-do=finish]');await p.waitForSelector('.songs')}
assert.equal((await all()).filter(c=>c.text==='Start softly').length,1);
// exports leave comments out; deleting a song takes its comments along
assert(!(await p.evaluate(id=>serverStore.get('songs',id).then(s=>SongExport.toMd([s])),id)).includes('Slow start'));
await p.evaluate(id=>serverStore.remove('songs',id),id);assert.equal((await all()).length,1);
await v.click('[data-leave]');await v.click('header [data-do=home]');await v.waitForSelector('.card');assert(await v.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
await v.click('[data-do=menu]');await v.locator('.lib').click();await v.waitForTimeout(300);assert.equal(await v.locator('.home.open').count(),0);
console.log('errors',errs,'library and comment checks passed');assert.equal(errs.length,0);await b.close()})().catch(e=>{console.error(e);process.exit(1)})

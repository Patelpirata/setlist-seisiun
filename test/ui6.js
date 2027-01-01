// People: the admin adds, edits, resets and deletes logins; nobody else can
const {chromium}=require(process.env.PW),assert=require('assert');
(async()=>{const b=await chromium.launch({executablePath:process.env.CH});const errs=[];const U=`http://127.0.0.1:${process.env.PORT||8090}/`;
const page=async()=>{const c=await b.newContext({viewport:{width:820,height:1100}});const p=await c.newPage();p.on('pageerror',e=>errs.push(e.message));await p.goto(U);return p};
const login=async(p,u,w)=>{await p.fill('#user',u);await p.fill('#pass',w);await p.evaluate(()=>{document.querySelector('.err').textContent=''});await p.click('button.main');await p.waitForFunction(()=>document.querySelector('main')||document.querySelector('.err')?.textContent);return !!await p.locator('main').count()};
const tried=(p,f,...a)=>p.evaluate(`(${f})(...${JSON.stringify(a)}).then(()=>'ALLOWED',e=>e.status)`),T=(t,i,d)=>serverStore.save(t,i,d),D=(t,i)=>serverStore.remove(t,i);
const come=p=>p.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
const p=await page();assert(await login(p,'admin','test-admin-1'));await p.click('[data-do=settings]').catch(()=>p.click('[data-do=menu]').then(()=>p.click('[data-do=settings]')));await p.click('[data-go=people]');await p.waitForSelector('[data-person]');await p.waitForFunction(()=>document.querySelectorAll('[data-person]').length===2);
// add: refused names and passwords say why
await p.click('[data-do=addperson]');await p.fill('#puser','band');assert.match(await p.inputValue('#ppass'),/^\w{4}-\w{4}-\w{4}$/);await p.click('dialog .main');await p.waitForSelector('#toast:has-text("already has that username")');
await p.fill('#puser','Seán!');await p.click('dialog .main');await p.waitForSelector('#toast:has-text("only letters")');await p.fill('#puser','Sean');await p.fill('#ppass','short');await p.click('dialog .main');await p.waitForSelector('#toast:has-text("8 characters")');
await p.fill('#ppass','first-pass-1');await p.click('dialog .main');await p.waitForSelector('.pass');assert.match(await p.textContent('.pass'),/sean.*first-pass-1/s);await p.click('[data-close]');await p.waitForFunction(()=>document.querySelectorAll('[data-person]').length===3);
// the new person signs in, has no people screen, and is refused by the server too
const s=await page();assert(await login(s,'Sean','first-pass-1'));await s.click('[data-do=menu]').catch(()=>0);await s.click('[data-do=settings]');assert.equal(await s.locator('[data-go=people]').count(),0);assert.match(await s.textContent('dialog'),/Signed in as sean/);
const me=await s.evaluate(()=>store.session.id),boss=await p.evaluate(()=>store.session.id);
assert.deepEqual(await s.evaluate(()=>serverStore.list('users').then(l=>l.map(u=>u.username))),['sean']);
for(const x of [{role:'admin'},{'role+':'admin'},{'+role':'admin'},{username:'admin2'},{'username+':'x'}])await tried(s,T,'users',me,x);
assert.deepEqual(await p.evaluate(id=>serverStore.get('users',id).then(u=>[u.username,u.role]),me),['sean','viewer']);
assert.notEqual(await tried(s,T,'users',me,{password:'no-old-pass',passwordConfirm:'no-old-pass'}),'ALLOWED');
for(const [f,...a] of [[T,'users',null,{username:'extra',role:'admin',password:'12345678',passwordConfirm:'12345678'}],[T,'users',boss,{password:'12345678',passwordConfirm:'12345678'}],[D,'users',boss],[D,'users',me],[T,'songs',null,{title:'x'}],[T,'playlists',null,{name:'x'}]])assert.notEqual(await tried(s,f,...a),'ALLOWED');
assert.equal(await s.evaluate(async()=>(await fetch('/api/collections/users/records',{method:'POST',headers:{'Content-Type':'application/json'},body:'{"username":"anon","role":"admin","password":"12345678","passwordConfirm":"12345678"}'})).status),400);
assert.equal((await p.evaluate(()=>serverStore.list('users'))).length,3);
// they change their own password
await s.click('[data-go=changepassword]');await s.fill('#oldpass','wrong-one-1');await s.fill('#newpass','second-pass-2');await s.fill('#newpass2','second-pass-2');await s.click('dialog .main');await s.waitForSelector('#toast:has-text("not right")');
await s.fill('#oldpass','first-pass-1');await s.click('dialog .main');await s.waitForSelector('dialog',{state:'detached'});const s2=await page();assert.equal(await login(s2,'sean','first-pass-1'),false);assert(await login(s2,'sean','second-pass-2'));
await s.evaluate(async()=>{const x=(await serverStore.list('songs'))[0];await serverStore.save('comments',null,{song:x.id,text:'mine'})});
// the admin makes them an admin; their screen follows; the new username goes on the old comment
const open=async()=>{await p.locator(`[data-person="${me}"]`).click();await p.waitForSelector('#puser')},com=()=>p.evaluate(()=>serverStore.list('comments').then(l=>l[0]));
await open();await p.fill('#puser','sean-og');await p.selectOption('#prole','admin');await p.click('dialog .main');await p.waitForFunction(()=>document.querySelector('.people').textContent.includes('sean-og'));assert.equal((await com()).author,'sean-og');assert.equal((await com()).edited,'');
await come(s);await s.waitForFunction(()=>store.admin);
// an admin can't demote or delete themselves, but can another admin
for(const x of [{role:'viewer'},{'role+':'viewer'},{'role-':'admin'},{'+role':'viewer'}])await tried(p,T,'users',boss,x);assert.equal(await p.evaluate(id=>serverStore.get('users',id).then(u=>u.role),boss),'admin');assert.notEqual(await tried(p,D,'users',boss),'ALLOWED');
await p.locator(`[data-person="${boss}"]`).click();assert(await p.locator('#prole').isDisabled());assert.equal(await p.locator('[data-delete],#ppass').count(),0);await p.click('[data-close]');
await open();await p.selectOption('#prole','viewer');await p.click('dialog .main');await p.waitForSelector('dialog',{state:'detached'});
// a reset signs them out, deleting too, and the comment stays with its name
await open();await p.fill('#ppass','third-pass-3');await p.click('dialog .main');await p.waitForSelector('.pass');await p.click('[data-close]');await come(s);await s.waitForSelector('form.login');assert(await login(s,'sean-og','third-pass-3'));
await open();await p.click('[data-delete]');await p.click('[data-delete]');await p.waitForSelector('dialog',{state:'detached'});await p.waitForFunction(()=>document.querySelectorAll('[data-person]').length===2);await come(s);await s.waitForSelector('form.login');assert.equal(await login(s,'sean-og','third-pass-3'),false);
const c=await com();assert.deepEqual([c.author,c.text,c.user,c.edited],['sean-og','mine','','']);
// somebody new with the old username does not own the old comment
await p.evaluate(()=>serverStore.save('users',null,{username:'sean-og',role:'viewer',password:'fourth-pass-4',passwordConfirm:'fourth-pass-4'}));assert(await login(s,'sean-og','fourth-pass-4'));assert.equal(await tried(s,D,'comments',c.id),404);
console.log('errors',errs,'people checks passed');assert.equal(errs.length,0);await b.close()})().catch(e=>{console.error(e);process.exit(1)})

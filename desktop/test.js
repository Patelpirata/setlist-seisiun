// Runs the built desktop app against a songbook server: APP=path-to-program URL=http://127.0.0.1:8090 PW=playwright node desktop/test.js
// The server needs the login band / test-band-12, which test/run.sh makes.
const {chromium}=require(process.env.PW||'playwright'),{spawn}=require('child_process'),http=require('http'),fs=require('fs'),os=require('os'),path=require('path'),assert=require('assert');
const URL0=process.env.URL||'http://127.0.0.1:'+(process.env.PORT||8090),data=fs.mkdtempSync(path.join(os.tmpdir(),'seisiun-')),first=9300+Math.floor(Math.random()*500);
const wait=ms=>new Promise(r=>setTimeout(r,ms));let child,said='',last,port=first;
// each start has a port of its own, so that the test never talks to the app that is just closing
const start=async()=>{port++;child=spawn(process.env.APP,[...(process.platform==='linux'?['--no-sandbox']:[]),'--remote-debugging-port='+port],{env:{...process.env,SEISIUN_DATA:data},detached:process.platform!=='win32',stdio:['ignore','ignore','pipe']});said='';child.stderr.on('data',d=>{said+=d});for(let i=0;i<80;i++){await wait(250);try{const b=await chromium.connectOverCDP('http://127.0.0.1:'+port);const p=b.contexts()[0].pages()[0];if(p){last=p;return [b,p]}}catch(e){if(i===79)console.error(e.message)}}throw Error('the app did not start')};
const stop=async b=>{await b.close().catch(()=>0);end();await new Promise(r=>child.exitCode!==null||child.signalCode?r():child.once('exit',r));await wait(2000)};   // the AppImage's wrapper ends before the app has saved its window size
const end=()=>process.platform==='win32'?require('child_process').execSync(`taskkill /pid ${child.pid} /T /F`):process.kill(-child.pid);
const saved=()=>JSON.parse(fs.readFileSync(path.join(data,'settings.json')));
(async()=>{let [b,p]=await start();
// first start asks for the server, and says what is wrong with an address
await p.waitForSelector('#address');const say=async(t,re)=>{await p.fill('#address',t);await p.click('button');await p.waitForFunction(()=>!document.querySelector('button').disabled,null,{timeout:30000});assert.match(await p.textContent('#problem'),re)};
await say('file:///etc/passwd',/doesn’t look like/);await say('127.0.0.1:9',/Nothing answers/);
const other=http.createServer((q,r)=>r.end('<h1>hello</h1>')).listen(0);await new Promise(r=>other.once('listening',r));await say('127.0.0.1:'+other.address().port,/isn’t Setlist Seisiún/);
// the right one, here through a redirect, opens the songbook, which can't reach into the app
const moved=http.createServer((q,r)=>{r.writeHead(302,{location:URL0+q.url});r.end()}).listen(0);await new Promise(r=>moved.once('listening',r));await p.fill('#address','127.0.0.1:'+moved.address().port);await p.click('button');await p.waitForSelector('#user');assert.equal(saved().server,URL0);assert.deepEqual(await p.evaluate(()=>[typeof window.seisiun,typeof require,typeof process]),['undefined','undefined','undefined']);
await p.fill('#user','band');await p.fill('#pass','test-band-12');await p.click('button.main');await p.waitForSelector('main');await p.screenshot({path:(process.env.SHOTS||os.tmpdir())+'/desktop.png'});
// it stays on its own server, and opens no second window
await p.evaluate(u=>{location.href=u},'http://127.0.0.1:'+other.address().port+'/');await wait(700);assert(p.url().startsWith(URL0));
const pages=b.contexts()[0].pages().length;await p.evaluate(()=>{window.open('about:blank')});await wait(400);assert.equal(b.contexts()[0].pages().length,pages);
// next start goes straight to the songbook, still signed in
await wait(process.platform==='win32'?6000:1500);await stop(b);[b,p]=await start();await p.waitForSelector('main');assert.equal(await p.locator('#user').count(),0);await stop(b);
// a server that is away gives a way to try again or change the address
fs.writeFileSync(path.join(data,'settings.json'),JSON.stringify({server:'http://127.0.0.1:9'}));[b,p]=await start();await p.waitForSelector('#address');assert.equal(await p.inputValue('#address'),'http://127.0.0.1:9');assert.equal(await p.textContent('button'),'Try again');
await p.fill('#address',URL0);await p.click('button');await p.waitForSelector('main');await stop(b);other.close();moved.close();fs.rmSync(data,{recursive:true,force:true,maxRetries:10,retryDelay:200});console.log('desktop app checks passed')})().catch(async e=>{console.error(e);console.error('The app said:',said.slice(-3000),'\nIt ended with:',child?.exitCode,child?.signalCode);if(last)console.error('The page:',last.url(),await Promise.race([last.evaluate(()=>document.body.innerText),wait(3000)]).catch(x=>x.message));try{end()}catch{};process.exit(1)})

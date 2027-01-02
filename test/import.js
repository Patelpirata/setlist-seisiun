const I=require('../server/pb_public/import.js'),a=require('assert'),fs=require('fs');
const songs=JSON.parse(fs.readFileSync(__dirname+'/songs.json'));
const norm=b=>b.replace(/\n+/g,'\n').trim(), chords=b=>(b.replace(/```[^]*?```/g,'').match(/\[[^\]]+\]/g)||[]).join('');
// 1. our own Markdown files come back exactly
const E=require('../server/pb_public/export.js');for(const o of songs){const [s,...x]=I.readSongs(E.toMd([o]),'x.md');a.equal(x.length,0);a.equal(s.title,o.title);a.equal(norm(s.body),norm(o.body),o.title);a.equal(s.artist,o.artist);a.equal(s.key,o.key)}
for(const f of fs.readdirSync(__dirname+'/../demo')){const x=I.readSongs(fs.readFileSync(__dirname+'/../demo/'+f,'utf8'),f);a.equal(x.length,1);a(x[0].title&&x[0].artist&&x[0].key,f)}
// 2. chords-above-words text, made from each song, comes back with the same chords
const all=E.toMd(songs);
a.equal(I.readSongs(all).length,30);
// 3. small cases
let [s]=I.readSongs('Amazing Grace - Traditional\r\n\r\nKey: G\r\nCapo 2nd fret\r\n\r\n[VERSE 1]\r\nG            C      G\r\nAmazing grace, how sweet the sound\r\n\r\nChorus:\r\n| G | C |\r\ne|---3---|\r\nB|---0---|\r\n');
a.deepEqual([s.title,s.artist,s.key,s.capo],['Amazing Grace','Traditional','G',2]);a(s.body.startsWith('## Verse 1\n[G]Amazing grace[C], how [G]sweet'),s.body);a(s.body.includes('## Chorus\n| [G] | [C] |\n```\ne|---3---|'));
a.equal(I.readSongs('# One\n[C]x\n\n# Two - Bob\n[D]y').map(x=>x.title+x.artist).join(),'One,TwoBob');
[s]=I.readSongs('I walk alone\nand sing a song\n','my_song.txt');a.equal(s.title,'my song');a.equal(s.body,'I walk alone\nand sing a song');
[s]=I.readSongs('My Song\n\n\nG     C\n\nHello there\n\nD\n\nGoodbye now\n\nG\n\nHello again\n\nC\n\nAnd so on\n');a.equal(s.body,'[G]Hello [C]there\n[D]Goodbye now\n[G]Hello again\n[C]And so on');
a.equal(I.readSongs('T\n\nAm\ngo a-way far\n     Am\nand away')[0].body,'[Am]go a-way far\nand a[Am]way');
a(I.doubts('[H7]x').join().includes('[H7]'));a(I.doubts('kn[G]eel').join().includes('kneel'));a(I.doubts('plain').join().includes('no chords'));a.equal(I.doubts('[G]hi').length,0);
a(I.sameTitle("Finnegan’s Wake","finnegans wake"));a(!I.sameTitle('',''));a.equal(I.readSongs('  \n').length,0);
console.log('import checks passed');
// 4. the spots to check are where the notes say they are
{const body='```\nkn[G]eel\n```\nkn[G]eel and [H7]down\nha[D]ve',at=(b,n)=>I.look(b).flatMap(x=>x.spots).filter(x=>!n||x.name===n).map(x=>b.body.slice(x.at,x.end));
a.deepEqual(at({body}),['[H7]','kn[G]eel','ha[D]ve']);a.deepEqual(I.look({body}).map(n=>n.text),I.doubts(body));
const [m]=I.readSongs('# T\n G      C\nI walk and hear\n\n G\nmy my');a.equal(m.body,'I [G]walk [C]and hear\n\n[G]my my');a.deepEqual(at(m),['[C]and','[G]my']);
m.body=m.body.replace('hear','see');a.deepEqual(at(m),['[G]my'])}
console.log('spot checks passed');

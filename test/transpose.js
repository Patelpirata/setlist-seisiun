// Songs in another key and with a capo. Every move of every chord is checked against a plain table of notes.
const T=require('../server/pb_public/transpose.js'),a=require('assert'),fs=require('fs');
const N={C:0,D:2,E:4,F:5,G:7,A:9,B:11},pc=n=>([...n.slice(1)].reduce((t,c)=>t+(c==='#'?1:-1),N[n[0]])+24)%12,tags=b=>(b.replace(/```[^]*?```/g,'').match(/\[[A-G][^\]]*\]/g)||[]).map(c=>c.slice(1,-1)),cut=c=>/^([A-G][#b]*)([^\/*]*)(?:\/([A-G][#b]*))?(\*?)$/.exec(c);
let moved=0;const songs=JSON.parse(fs.readFileSync(process.argv[2]||__dirname+'/songs.json'));
for(const s of songs){const o=T.start(s);if(!o)continue;const old=tags(s.body);
 for(let n=0;n<12;n++)for(const capo of [-2,-1,0,3]){const v=T.view(s,{at:(o.at+n)%12,capo}),now=tags(v.body),by=n+(s.capo||0)-capo+24;a.equal(now.length,old.length);a.equal(v.body.replace(/\[[^\]]*\]/g,'[]'),s.body.replace(/\[[^\]]*\]/g,'[]'));
  old.forEach((c,i)=>{const x=cut(c),y=cut(now[i]);a(x&&y,c+' '+now[i]);a.equal((pc(x[1])+by)%12,pc(y[1]),s.title+c+now[i]);a.equal(x[2]+x[4],y[2]+y[4]);a.equal(!!x[3],!!y[3]);if(x[3])a.equal((pc(x[3])+by)%12,pc(y[3]));a(!/##|bb|[EB]#|[CF]b/.test(y[1]+' '+(y[3]||'')),now[i]);moved++})}
 a.equal(T.view(s,o).body,s.body)}
// the singer plays E shapes with a capo on 1, or tuned down; the accordion needs what sounds
const s={title:'x',key:'E',body:'[E]a [A]b [B7]c [C#m]d [E/G#]e'},see=(at,capo,x=s)=>{const v=T.view(x,{at,capo});return[v.key,v.shapes,tags(v.body).join(' ')]};
a.deepEqual(see(5,1),['F','E','E A B7 C#m E/G#']);a.deepEqual(see(5,0),['F','F','F Bb C7 Dm F/A']);a.deepEqual(see(3,-1),['Eb','E','E A B7 C#m E/G#']);a.deepEqual(see(3,0),['Eb','Eb','Eb Ab Bb7 Cm Eb/G']);
// a song written with a capo: its key may be the shapes or the sound
const c={key:'G',capo:2,body:'[G]a [C]b [D]c [G]d'};a.deepEqual(T.start(c),{at:9,capo:2});a.deepEqual(T.start({...c,key:'A'}),{at:9,capo:2});a.deepEqual(see(9,0,{...c,key:'A'}),['A','A','A D E A']);
// stars stay, a fingering goes, tablature and things that aren't chords are left alone
const odd={key:'D',body:'[A*]a [G2]b [D|xx0232]c [H7]d\n```\ne|-[A]-3-|\n```\n[A#]e'};a.equal(T.view(odd,{at:4,capo:0}).body,'[B*]a [A2]b [E]c [H7]d\n```\ne|-[A]-3-|\n```\n[B#]e'.replace('B#','C'));
a.equal(T.start({key:'G',body:'no chords'}),null);a.equal(T.keyName(T.guess('[Am]a [G]b [F]c [E7]d [Am]e')),'Am');a.deepEqual(['Bb','F# minor','ebm','C major','H',''].map(k=>{const x=T.readKey(k);return x&&T.keyName(x)}),['Bb','F#m','Ebm','C',null,null]);
console.log('transposing checks passed,',moved,'chords moved');

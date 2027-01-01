const E=require('../server/pb_public/export.js'),I=require('../server/pb_public/import.js'),a=require('assert'),fs=require('fs');
const L='../server/pb_public/lib/',md=require(L+'markdown-it.min.js')({breaks:true}).use(require('../server/pb_public/lib/markdown-it-chords.js'));const {jsPDF}=require(L+'jspdf.umd.min.js');
const S=require('./songs.json');const out=require('os').tmpdir()+'/seisiun-export/';fs.mkdirSync(out,{recursive:true});
const back=I.readSongs(E.toMd(S));a.equal(back.length,S.length);back.forEach((b,i)=>{a.equal(b.title,S[i].title);a.equal(b.body.replace(/\n+/g,'\n'),S[i].body.replace(/\n+/g,'\n'));a.equal(b.key,S[i].key)});
const set=['Home on the Tram','Anchors for Breakfast','Widdershins Fair','Sweet Poppy Overall (Session)','Lowtide Wagon','Dancing Nettle Gate','Locked Lighthouse'].map(t=>S.find(s=>s.title===t));
for(const [n,l,li] of [['set',set,true],['all',S,true],['one',[S.find(s=>s.title==='My Biscuit')],false]]){fs.writeFileSync(out+n+'.pdf',Buffer.from(E.toPdf(jsPDF,md,l,n==='set'?'Friday & <set>':'Songs',li,'letter')));fs.writeFileSync(out+n+'.docx',E.toDocx(md,l,'Friday & <set>',li,'letter'))}
a.deepEqual(E.pdfMissing(S),[]);a.deepEqual(E.pdfMissing([{title:'x',artist:'',body:'Łódź'}]),['x']);a.equal(E.fileName('a/b: c?','pdf'),'a b c.pdf');console.log('export files made');

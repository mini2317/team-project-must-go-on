import {test} from 'node:test';
import assert from 'node:assert/strict';
import {attachment,citation,originalOffset,quoteFrom,prepareAttachment,evidenceSources,validateSources,sourceUrl,FILE_LIMIT} from '../public/evidence-file.mjs';
const input=(name,text)=>new File([text],name);
test('text files keep exact spaces, newlines and independent quote ranges',async()=>{
  const file={id:'file',name:'조사.txt',kind:'text',pages:['  첫 인용\r\n둘째 줄  \n다른 주장']};
  assert.equal(file.kind,'text');assert.equal(file.pages[0],'  첫 인용\r\n둘째 줄  \n다른 주장');
  const quote=quoteFrom(file,1,0,16);
  assert.equal(quote.sourceExcerpt,file.pages[0].slice(0,16));assert.equal(quote.sourceFile.start,0);
  assert.deepEqual(citation(JSON.stringify(quote.sourceFile),quote.sourceExcerpt),quote.sourceFile);
  const other=quoteFrom(file,1,17,file.pages[0].length);assert.equal(other.sourceFile.id,quote.sourceFile.id);assert.notEqual(other.sourceExcerpt,quote.sourceExcerpt);
});
test('attachments keep the original blob without parsing or restricting file content',()=>{
  const binary=input('관찰.png',new Uint8Array([255,0,2])),file=prepareAttachment(binary);
  assert.equal(file.blob,binary);assert.equal(file.kind,'file');assert.equal(file.size,3);assert.equal(file.pages,undefined);
  assert.equal(prepareAttachment(input('scan.pdf','binary')).kind,'pdf');
  for(const f of [input('empty.txt',''),{name:'big.pdf',size:FILE_LIMIT+1},input('a'.repeat(256),'x')])assert.throws(()=>prepareAttachment(f));
  const legacy={id:'file',name:'자료.txt',kind:'text',pages:['문장']};
  for(const [start,end] of [[0,0],[-1,2],[0,20],[0,1.5]])assert.throws(()=>quoteFrom(legacy,1,start,end));
});
test('citation metadata is bounded, whitelisted and matches quote length',()=>{
  const good={id:'file-id',name:'f.pdf',kind:'pdf',page:2,start:4,end:7,extra:'ignore'};
  assert.equal(citation(good,'원 문').extra,undefined);assert.equal(citation(null,''),null);
  for(const patch of [{id:'../x'},{id:undefined},{id:123},{page:101},{kind:'html'},{name:'x'.repeat(256)},{end:8},{start:-1}])assert.throws(()=>citation({...good,...patch},'원 문'));
  assert.throws(()=>citation('{broken','text'));
});
test('textarea selection offsets map back to the original CRLF and CR text',async()=>{
  const raw='앞\r\n  인용\r다음  ',file={id:'file',name:'windows.txt',kind:'text',pages:[raw]},visible=raw.replace(/\r\n?/g,'\n');
  const start=visible.indexOf('  인용'),end=visible.length;
  const quote=quoteFrom(file,1,originalOffset(raw,start),originalOffset(raw,end));
  assert.equal(quote.sourceExcerpt,'  인용\r다음  ');assert.equal(raw.slice(quote.sourceFile.start,quote.sourceFile.end),quote.sourceExcerpt);
  for(const offset of [-1,100,.5])assert.throws(()=>originalOffset(raw,offset));
});

test('attachments carry file identity without requiring or inventing an excerpt',()=>{
  const file={id:'local-file',name:'자료.pdf',kind:'pdf'};
  assert.deepEqual(attachment(JSON.stringify({...file,untrusted:'ignored'})),file);assert.equal(attachment(''),null);
  for(const value of ['bad',{...file,id:12},{...file,name:''},{...file,kind:'html'}])assert.throws(()=>attachment(value));
});

test('multiple typed sources preserve exact quotes and bound incomplete draft input',()=>{
  const sources=[{id:'a',type:'file',file:{id:'file',name:'자료.png',kind:'file',size:3}},{id:'b',type:'url',url:'https://example.com/report'},{id:'c',type:'quote',text:'  인용\r\n둘째 줄  ',reference:'관찰 기록'}];
  assert.deepEqual(validateSources(sources,true),sources);assert.equal(validateSources([{id:'d',type:'url',url:'http'}])[0].url,'http');
  for(const url of ['javascript:alert(1)','data:text/html,a','file:///tmp/a','https://']){assert.equal(sourceUrl(url),null);assert.throws(()=>validateSources([{id:'a',type:'url',url}],true));}
  for(const values of [null,Array(31).fill(sources[0]),[sources[0],sources[0]],[{id:'x',type:'html',text:'a'}],[{id:'x',type:'file',file:null}],[{id:'x',type:'quote',text:1,reference:''}]])assert.throws(()=>validateSources(values));
  assert.throws(()=>validateSources([{id:'a',type:'quote',text:' ',reference:''}],true));
});
test('legacy single citations project as sources without losing original offsets or excerpts',()=>{
  const file={id:'f',name:'자료.txt',kind:'text',page:1,start:2,end:6},node={sourceFile:file,sourceExcerpt:' 원문 ',sourceRef:'자료.txt 1쪽'};
  const sources=evidenceSources(node);assert.equal(sources.length,2);assert.equal(sources[0].file.id,'f');assert.equal(sources[1].text,' 원문 ');assert.deepEqual(node.sourceFile,file);
  assert.equal(evidenceSources({sourceRef:'https://example.com'})[0].type,'url');assert.deepEqual(evidenceSources({...node,sources:[]}),[]);
});

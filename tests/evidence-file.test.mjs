import {test} from 'node:test';
import assert from 'node:assert/strict';
import {attachment,citation,originalOffset,quoteFrom,readEvidenceFile,FILE_LIMIT} from '../public/evidence-file.mjs';
const input=(name,text)=>new File([text],name);
test('text files keep exact spaces, newlines and independent quote ranges',async()=>{
  const file=await readEvidenceFile(input('조사.txt','  첫 인용\r\n둘째 줄  \n다른 주장'));
  assert.equal(file.kind,'text');assert.equal(file.pages[0],'  첫 인용\r\n둘째 줄  \n다른 주장');
  const quote=quoteFrom(file,1,0,16);
  assert.equal(quote.sourceExcerpt,file.pages[0].slice(0,16));assert.equal(quote.sourceFile.start,0);
  assert.deepEqual(citation(JSON.stringify(quote.sourceFile),quote.sourceExcerpt),quote.sourceFile);
  const other=quoteFrom(file,1,17,file.pages[0].length);assert.equal(other.sourceFile.id,quote.sourceFile.id);assert.notEqual(other.sourceExcerpt,quote.sourceExcerpt);
});
test('file boundaries reject unsupported, empty, oversized, invalid UTF-8 and long input',async()=>{
  for(const file of [input('scan.png','image'),input('empty.txt',''),input('bad.txt',new Uint8Array([255])),input('long.md','a'.repeat(200001)),{name:'big.pdf',size:FILE_LIMIT+1}])await assert.rejects(readEvidenceFile(file));
  const file=await readEvidenceFile(input('source.md','문장'));
  for(const [start,end] of [[0,0],[-1,2],[0,20],[0,1.5]])assert.throws(()=>quoteFrom(file,1,start,end));
  assert.throws(()=>quoteFrom(file,2,0,1));assert.throws(()=>quoteFrom({...file,pages:['a'.repeat(4001)]},1,0,4001));
  assert.throws(()=>quoteFrom({...file,pages:[' \n ']},1,0,3));
});
test('citation metadata is bounded, whitelisted and matches quote length',()=>{
  const good={id:'file-id',name:'f.pdf',kind:'pdf',page:2,start:4,end:7,extra:'ignore'};
  assert.equal(citation(good,'원 문').extra,undefined);assert.equal(citation(null,''),null);
  for(const patch of [{id:'../x'},{id:undefined},{id:123},{page:101},{kind:'html'},{name:'x'.repeat(256)},{end:8},{start:-1}])assert.throws(()=>citation({...good,...patch},'원 문'));
  assert.throws(()=>citation('{broken','text'));
});
function fakePdf(pages,{error=null,numPages=pages.length}={}) {
  const state={destroyed:false,cleaned:0};
  const library={GlobalWorkerOptions:{},getDocument:()=>({promise:error?Promise.reject(error):Promise.resolve({numPages,getPage:async i=>({getTextContent:async()=>({items:pages[i-1]}),cleanup:()=>state.cleaned++})}),destroy:async()=>{state.destroyed=true;}})};
  return {state,library};
}
test('PDF text stays page-specific and resources are released on success and errors',async()=>{
  const pdf=fakePdf([[{str:'첫째 줄',hasEOL:true},{str:'다음 문장',hasEOL:false}],[{str:'둘째 쪽',hasEOL:true}]]);
  const file=await readEvidenceFile(input('sample.pdf','%PDF'),async()=>pdf.library);
  assert.deepEqual(file.pages,['첫째 줄\n다음 문장 ','둘째 쪽\n']);assert.equal(quoteFrom(file,2,0,4).sourceFile.page,2);
  assert.equal(pdf.state.destroyed,true);assert.equal(pdf.state.cleaned,2);
  for(const bad of [fakePdf([[]]),fakePdf([],{numPages:101}),fakePdf([],{error:Object.assign(new Error('locked'),{name:'PasswordException'})})]){
    await assert.rejects(readEvidenceFile(input('sample.pdf','%PDF'),async()=>bad.library));assert.equal(bad.state.destroyed,true);
  }
});

test('textarea selection offsets map back to the original CRLF and CR text',async()=>{
  const raw='앞\r\n  인용\r다음  ',file=await readEvidenceFile(input('windows.txt',raw)),visible=raw.replace(/\r\n?/g,'\n');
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

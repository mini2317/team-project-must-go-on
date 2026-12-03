import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readMeetingImport} from '../functions/templates.mjs';
import {changeDocument,meetingDocuments} from '../functions/meeting-documents.mjs';
import {readMeetingFile,MEETING_FILE_ACCEPT} from '../public/meeting-import.mjs';
import {existsSync,readFileSync} from 'node:fs';
import {HELP_EXAMPLES,HELP_GUIDE,helpGuideContent,helpGuidePage,openHelpGuide,setHelpScene} from '../public/help-guide.mjs';
const require=createRequire(new URL('../functions/package.json',import.meta.url)),JSZip=require('jszip');
const pid='a'.repeat(32),path=`projects/${pid}/files/member/회의록.pdf`;
function fixture({markdown='회의에서 정한 내용',buffer=Buffer.from('%PDF-1.7\n%%EOF'),size=buffer.length}={}){
 const project={memberIds:['member'],openingMeeting:{id:'meeting',phase:'active'}},cache=new Map();let downloads=0,parses=0;
 const db={doc:()=>({get:async()=>({data:()=>project}),collection:()=>({doc:key=>({get:async()=>({data:()=>cache.get(key)}),set:async data=>cache.set(key,data)})})})};
 const bucket={file:()=>({getMetadata:async()=>[{size:String(size)}],download:async()=>{downloads++;return [buffer];}})};
 const input={projectId:pid,path,meetingId:'meeting',name:'회의록.pdf'};
 return {project,cache,input,read:async(overrides={})=>readMeetingImport({db,bucket,uid:'member',input,parse:async()=>{parses++;return {markdown,fileType:'pdf',pages:2};},...overrides}),counts:()=>({downloads,parses})};
}

test('meeting import returns the full readable body, caches it and preserves the original file',async()=>{
 const f=fixture({markdown:'본문'.repeat(4500)}),r=await f.read();assert.equal(r.markdown.length,9000,'not the 6,000-character template preview');
 assert.equal(r.sourceFile.path,path);assert.equal(r.sourceFile.type,'application/pdf');assert.equal(r.pages,2);
 assert.deepEqual(await f.read(),r);assert.deepEqual(f.counts(),{downloads:1,parses:1});
 f.project.memberIds=[];await assert.rejects(f.read(),/멤버|팀원|권한/,'cached imports remain private');
});
test('membership, project path and active meeting are checked before a file is read',async()=>{
 const a=fixture();a.project.memberIds=[];await assert.rejects(a.read());assert.equal(a.counts().downloads,0);
 const b=fixture();b.input.path=path.replace(pid,'b'.repeat(32));await assert.rejects(b.read(),/프로젝트/);assert.equal(b.counts().downloads,0);
 const c=fixture();c.input.meetingId='old';await assert.rejects(c.read(),/진행 중/);assert.equal(c.counts().downloads,0);
 const d=fixture();await assert.rejects(d.read({parse:async()=>{d.project.memberIds=[];return {markdown:'private'};}}));assert.equal(d.cache.size,0,'revocation during parsing prevents storage and return');
});
test('failed parsing, oversized files, scans and long documents are never silently imported',async()=>{
 const large=fixture({size:10*1024*1024+1});await assert.rejects(large.read(),/10MB/);assert.equal(large.counts().downloads,0);
 await assert.rejects(fixture({buffer:Buffer.from('not a PDF')}).read(),/올바른 PDF/);
 await assert.rejects(fixture({markdown:''}).read(),/스캔/);
 const long=fixture({markdown:'x'.repeat(20001)});await assert.rejects(long.read(),/20,000/);assert.equal(long.cache.size,0);
 await assert.rejects(fixture().read({parse:async()=>{throw Error('encrypted');}}),/암호/);
});
test('a DOCX has to be a real Word package before conversion',async()=>{
 const zip=new JSZip();zip.file('word/document.xml','<document>회의 문서</document>');const buffer=await zip.generateAsync({type:'nodebuffer'});
 const f=fixture({buffer});f.input.path=path.replace('.pdf','.docx');f.input.name='회의록.docx';const r=await f.read();assert.match(r.sourceFile.type,/wordprocessingml/);
 const wrong=fixture();wrong.input.path=path.replace('.pdf','.docx');await assert.rejects(wrong.read(),/DOCX/);
});
test('browser imports binary documents through the server and keeps text imports readable',async()=>{
 assert.match(MEETING_FILE_ACCEPT,/\.pdf/);assert.match(MEETING_FILE_ACCEPT,/\.docx/);
 const file={name:'회의.docx',size:100,text:async()=>{throw Error('never decode binary as UTF-8');}};
 const result=await readMeetingFile(file,{readDocument:async f=>{assert.equal(f,file);return {markdown:'## 정한 내용\r\n\r\n| 항목 | 값 |',sourceFile:{path:'kept'}};}});
 assert.equal(result.title,'회의');assert.equal(result.sourceFile.path,'kept');assert.doesNotMatch(result.text,/\r/);
 assert.equal((await readMeetingFile({name:'회의.md',size:12,text:async()=>'\uFEFF# 회의\r\n내용'})).text,'# 회의\n내용');
 await assert.rejects(readMeetingFile({...file,name:'bad.exe'}),/회의록/);
 await assert.rejects(readMeetingFile({...file,size:0}),/10MB/);
 await assert.rejects(readMeetingFile({...file,name:'long.txt',text:async()=>'x'.repeat(20001)}),/20,000/);
});
test('source file references survive edits and removal snapshots, with project isolation',()=>{
 const sourceFile={path,name:'원본.pdf',size:100},add={projectId:pid,op:'add',documentId:'pdf1',title:'회의',text:'정한 내용',source:'file',sourceFile};
 const n=changeDocument({meetingId:'meeting',documents:[],revision:0},add),doc=meetingDocuments(n)[0];
 const edited=changeDocument(n,{op:'edit',documentId:doc.id,documentRevision:1,base:doc.text,text:'수정한 내용'});
 assert.equal(edited.documents[0].sourceFile.path,path);
 const removed=changeDocument(edited,{op:'remove',documentId:doc.id,documentRevision:2});assert.equal(removed.removedDocuments[0].sourceFile.path,path);
 assert.throws(()=>changeDocument(n,{...add,documentId:'other',sourceFile:{...sourceFile,path:path.replace(pid,'b'.repeat(32))}}),/프로젝트/);
});
test('help covers the whole path and escapes translated text',()=>{
 const quick=helpGuideContent('start');assert.equal(HELP_GUIDE.start.quick.length,4);
 for(const [id] of HELP_GUIDE.start.quick){assert.ok(HELP_GUIDE[id].mark,id);assert.ok(quick.includes(`data-help-topic="${id}"`),'each quick card opens its topic');}
 assert.deepEqual(HELP_GUIDE.start.quick.map(([id])=>HELP_GUIDE[id].mark),['session','solution','spark','document-outline'],'the sidebar tab icons');
 for(const key of Object.keys(HELP_GUIDE)){const html=helpGuideContent(key);assert.match(html,/<ol/);assert.match(helpGuidePage({topic:key}),/help-mark/);assert.doesNotMatch(html,/undefined/);}
 assert.equal(helpGuideContent('unknown'),helpGuideContent('start'));
 assert.doesNotMatch(helpGuideContent('start',{t:()=>'<script>x</script>'}),/<script>/);
});

test('each guide topic has a shipped example screenshot, caption and translations',()=>{
 for(const topic of Object.keys(HELP_GUIDE)){
  const example=HELP_EXAMPLES[topic];assert.ok(existsSync(new URL('../public/'+example.file,import.meta.url)));
  const html=helpGuideContent(topic);if(topic==='start'){assert.doesNotMatch(html,/help-example/,'the quick start is the four cards only');}else{assert.ok(html.indexOf('help-example')<html.indexOf('help-steps'));assert.match(html,/<figure class="help-example">/);assert.match(html,/target="_blank" rel="noopener"/);assert.ok(html.includes(example.file));}
  for(const lang of ['ko','en','ja','zh']){const dictionary=JSON.parse(readFileSync(new URL('../public/locales/'+lang+'.json',import.meta.url)));for(const key of [example.alt,example.caption,'예시 화면 크게 보기','크게 보기','예시 화면',HELP_GUIDE[topic].label,HELP_GUIDE[topic].title,...(HELP_GUIDE[topic].quick||[]).flatMap(([,...text])=>text)])assert.ok(dictionary[key],lang+': '+key);}
 }
});

test('clicking the usage guide backdrop closes the dialog while clicking inside does not',()=>{
 const listeners={},handlers={close:[]};let closed=0,removed=0;
 const content={innerHTML:'',scrollTop:0,closest:()=>null};
 const dialog={className:'',attributes:{},setAttribute(k,v){this.attributes[k]=v;},set innerHTML(_v){},
  querySelectorAll:()=>[],querySelector:s=>s==='.help-content'?content:null,
  getBoundingClientRect:()=>({left:100,top:100,right:900,bottom:700,width:800,height:600}),
  addEventListener(type,fn){(listeners[type]??=[]).push(fn);},
  showModal(){},close(){closed++;listeners.close?.forEach(fn=>fn());},remove(){removed++;}};
 const doc={activeElement:null,createElement:()=>dialog,body:{append(){}},querySelector:()=>null};
 openHelpGuide({doc});
 listeners.click.forEach(fn=>fn({target:content,clientX:200,clientY:200}));
 assert.equal(closed,0);
 listeners.click.forEach(fn=>fn({target:dialog,clientX:20,clientY:20}));
 assert.equal(closed,1);assert.equal(removed,1);
});
test('the guide start page shows the landing scene once it is registered, and only there',()=>{
 setHelpScene(()=>'<div class="welcome-stage" data-welcome-stage></div>');
 try{
  assert.match(helpGuideContent('start'),/<div class="help-scene" data-help-scene><div class="welcome-stage" data-welcome-stage><\/div><\/div><ol class="help-quick">/);
  assert.doesNotMatch(helpGuideContent('meeting'),/data-help-scene/);
 }finally{setHelpScene(null);}
 assert.doesNotMatch(helpGuideContent('start'),/data-help-scene/);
});

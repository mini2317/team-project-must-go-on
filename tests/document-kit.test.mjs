import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdtemp,readFile,writeFile,readdir,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {DOCUMENT_KIT,DOCUMENT_STYLES} from '../functions/document-styles.mjs';
import {briefInput,briefSnapshot} from '../functions/deck-brief.mjs';
import {placeDocumentKit,DOCUMENT_KIT_SHA,documentPrompt} from '../public/tmgo-document-runner.mjs';
import {pluginFiles,codexPluginFiles,antigravityPluginFiles} from '../functions/tmgo-plugin.mjs';

const body=await readFile(new URL('../public/tmgo-document-kit-v1.json',import.meta.url));
const get=async()=>new Response(body);

test('all three client plugins contain the same audience-writing skill',async()=>{
 const writing=await readFile(new URL('../public/tmgo-document-writing.md',import.meta.url),'utf8');
 for(const make of [pluginFiles,codexPluginFiles,antigravityPluginFiles]){
  const files=make('team skill','runner',writing),path=Object.keys(files).find(p=>p.endsWith('skills/audience-document/SKILL.md'));
  assert.ok(path);assert.equal(files[path],writing);
 }
});

test('the server, standalone runner and packaged document assets name the same verified kit',async()=>{
 assert.equal(DOCUMENT_KIT.sha256,DOCUMENT_KIT_SHA);
 assert.equal(createHash('sha256').update(body).digest('hex'),DOCUMENT_KIT_SHA);
 const kit=JSON.parse(body);
 for(const [id,s] of Object.entries(DOCUMENT_STYLES)){
  assert.equal(kit.styles[id].kind,s.kind);
  const bytes=Buffer.from(kit.files[kit.styles[id].template].data,'base64');
  assert.equal(bytes.subarray(0,2).toString(),'PK','the style is an actual Office template, not a prompt');
  assert.equal(createHash('sha256').update(bytes).digest('hex'),kit.files[kit.styles[id].template].sha256);
 }
 assert.equal(Buffer.from(kit.files['SKILL.md'].data,'base64').toString(),await readFile(new URL('../public/tmgo-document-writing.md',import.meta.url),'utf8'));
});

test('a job receives its selected template and writing skill; the checked cache works offline',async()=>{
 const root=await mkdtemp(join(tmpdir(),'tmgo-kit-')),cache=join(root,'cache');let downloads=0;
 try{
  const first=await placeDocumentKit(join(root,'job1'),{kind:'report',brief:{style:'academic-report'}},{cache,get:async()=>{downloads++;return get();}});
  assert.equal(first.style,'academic-report');assert.equal(first.template,'academic-report.docx');
  assert.deepEqual((await readdir(join(root,'job1','document-kit'))).sort(),['SKILL.md','academic-report.docx','report.typ','selection.json']);
  const second=await placeDocumentKit(join(root,'job2'),{kind:'ppt'},{cache,get:async()=>{throw Error('offline');}});
  assert.equal(second.template,'project-presentation.pptx');assert.equal(downloads,1);
  await writeFile(join(cache,DOCUMENT_KIT_SHA+'.json'),'tampered');
  await assert.rejects(placeDocumentKit(join(root,'bad'),{kind:'ppt'},{cache,get:async()=>new Response('{}')}),/버전을 확인하지 못/);
 }finally{await rm(root,{recursive:true,force:true});}
});

test('an uploaded template or continued version keeps its design while receiving the audience skill',async()=>{
 const root=await mkdtemp(join(tmpdir(),'tmgo-kit-custom-'));
 try{
  for(const [name,extra] of [['uploaded',{brief:{template:{name:'우리 양식.pptx'}}}],['continued',{previous:{version:2}}]]){
   const selected=await placeDocumentKit(join(root,name),{kind:'ppt',...extra},{get,cache:join(root,'cache')});
   assert.equal(selected.custom,true);assert.equal(selected.template,null);
   assert.deepEqual((await readdir(join(root,name,'document-kit'))).sort(),['SKILL.md','report.typ','selection.json']);
  }
 }finally{await rm(root,{recursive:true,force:true});}
});

test('the brief snapshots default styles without requiring a form and rejects cross-kind styles',()=>{
 assert.equal(briefSnapshot('ppt').style,'project-presentation');
 assert.equal(briefSnapshot('report').style,'project-report');
 assert.equal(Object.hasOwn(briefSnapshot('ppt'),'format'),false,'a default style does not force a file type on a legacy request');
 assert.equal(Object.hasOwn(briefSnapshot('report'),'format'),false,'old report requests can still return Markdown');
 const saved=briefInput('report',{style:'academic-report',audience:'팀원'},undefined,'p');
 assert.equal(briefSnapshot('report',{report:saved}).style,'academic-report');
 assert.throws(()=>briefInput('ppt',{style:'academic-report'},undefined,'p'),/문서 종류/);
 assert.equal(briefInput('report',{style:null},saved,'p').style,'project-report');
});

test('writing and continued conversations preserve explicit audience and uploaded-template priorities',()=>{
 const ppt=documentPrompt({kind:'ppt',brief:{audience:'교수와 비전공 학생',template:{name:'학교.pptx'}}},'pptx','result.pptx');
 assert.match(ppt,/교수와 비전공 학생/);assert.match(ppt,/document-kit\/SKILL.md/);
 assert.match(ppt,/장단점은 판단에 영향을/);assert.match(ppt,/편집 가능한|수정 가능한/);
 assert.match(ppt,/내용만 채웁니다/);
 const continued=documentPrompt({kind:'ppt',previous:{version:2}},'pptx','result.pptx');
 assert.match(continued,/draft 파일의 현재 디자인을 유지/);
});

test('style none omits fixed default template files and directs AI to lay out freely',async()=>{
 assert.equal(briefInput('ppt',{style:'none'},undefined,'p').style,'none');
 assert.equal(briefSnapshot('report',{report:{style:'none'}}).style,'none');
 assert.equal(Object.hasOwn(briefSnapshot('ppt',{ppt:{minutes:5}}),'slides'),false,'auto mode sends minutes without auto-locking slide count');
 assert.equal(briefSnapshot('ppt',{ppt:{minutes:5}}).minutes,5);
 assert.deepEqual(briefSnapshot('ppt',{ppt:{minutes:5,slides:{min:6,max:8}}}).slides,{min:6,max:8});
 const root=await mkdtemp(join(tmpdir(),'tmgo-kit-none-'));
 try{
  const selected=await placeDocumentKit(join(root,'job'),{kind:'ppt',brief:{style:'none'}},{get,cache:join(root,'cache')});
  assert.equal(selected.style,'none');assert.equal(selected.template,null);assert.equal(selected.custom,false);
  assert.deepEqual((await readdir(join(root,'job','document-kit'))).sort(),['SKILL.md','selection.json']);
  const prompt=documentPrompt({kind:'ppt',brief:{style:'none'}},'pptx','result.pptx');
  assert.match(prompt,/고정 기본 양식을 선택하지 않았습니다/);
  assert.doesNotMatch(prompt,/document-kit\/selection\.json이 지정한 실제 기본 템플릿을 열어/);
 }finally{await rm(root,{recursive:true,force:true});}
});

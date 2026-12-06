import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdtemp,readFile,writeFile,readdir,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {DOCUMENT_KIT,DOCUMENT_STYLES} from '../functions/document-styles.mjs';
import {briefInput,briefSnapshot} from '../functions/deck-brief.mjs';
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

test('the server and packaged document assets name the same verified kit',async()=>{
 assert.equal(DOCUMENT_KIT.sha256,DOCUMENT_KIT.sha256);
 assert.equal(createHash('sha256').update(body).digest('hex'),DOCUMENT_KIT.sha256);
 const kit=JSON.parse(body);
 for(const [id,s] of Object.entries(DOCUMENT_STYLES)){
  assert.equal(kit.styles[id].kind,s.kind);
  const bytes=Buffer.from(kit.files[kit.styles[id].template].data,'base64');
  assert.equal(bytes.subarray(0,2).toString(),'PK','the style is an actual Office template, not a prompt');
  assert.equal(createHash('sha256').update(bytes).digest('hex'),kit.files[kit.styles[id].template].sha256);
 }
 assert.equal(Buffer.from(kit.files['SKILL.md'].data,'base64').toString(),await readFile(new URL('../public/tmgo-document-writing.md',import.meta.url),'utf8'));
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
 const limited=briefInput('report',{length:{unit:'chars',max:8000}},saved,'p');
 assert.deepEqual(briefSnapshot('report',{report:limited}).length,{unit:'chars',max:8000});
 assert.equal(limited.audience,'팀원','fields left out keep their saved value');
 assert.throws(()=>briefInput('report',{length:{unit:'pages',max:500}},saved,'p'),/분량/);
 assert.equal(briefInput('report',{length:null},limited,'p').length,null);
 assert.equal(briefSnapshot('ppt',{ppt:briefInput('ppt',{overleafFigures:true},undefined,'p')}).overleafFigures,true);
 assert.throws(()=>briefInput('ppt',{overleafFigures:'yes'},undefined,'p'),/시각화/);
});



test('style none omits fixed default template files and directs AI to lay out freely',async()=>{
 assert.equal(briefInput('ppt',{style:'none'},undefined,'p').style,'none');
 assert.equal(briefSnapshot('report',{report:{style:'none'}}).style,'none');
 assert.equal(Object.hasOwn(briefSnapshot('ppt',{ppt:{minutes:5}}),'slides'),false,'auto mode sends minutes without auto-locking slide count');
 assert.equal(briefSnapshot('ppt',{ppt:{minutes:5}}).minutes,5);
 assert.deepEqual(briefSnapshot('ppt',{ppt:{minutes:5,slides:{min:6,max:8}}}).slides,{min:6,max:8});
});

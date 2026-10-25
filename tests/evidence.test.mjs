import {test} from 'node:test';
import assert from 'node:assert/strict';
import {classifyEvidence} from '../functions/evidence-classification.mjs';
import {EVIDENCE_TYPES,validEvidenceType,metadataOnly} from '../functions/evidence-types.mjs';
import {formDraft,formSubmission} from '../public/preparation-form.mjs';
import {preparationInput} from '../functions/workspace.mjs';
import {preparationGraph,graphResources,materialPage} from '../functions/preparation-graph.mjs';
import {mountEvidenceTypes,evidenceType,evidenceAuto,setEvidenceAuto} from '../public/evidence.mjs';
const result=scores=>({model:'jev-1.13.0',answers:Object.fromEntries(EVIDENCE_TYPES.filter(t=>t.id!=='other').map(t=>[t.id,{type:'noul',noul:scores[t.id]??.05}]))});
test('Jev classifies supplied source text through the fixed server adapter, without fetching attachments',async()=>{
 let request,calls=0;const material={text:'사용자 20명에게 설문했다. 15명이 결정 내용을 놓친 적이 있다고 답했다.',blocks:[{kind:'file',file:{name:'survey.pdf',path:'private/storage/path'}},{kind:'link',url:'https://user:private-password@example.test/private-path?token=private-token#secret'}]};
 const out=await classifyEvidence(material,'test-secret',async(url,options)=>{calls++;assert.equal(url,'https://api.typesafe.ai/v1/systemone');assert.equal(options.headers.authorization,'Bearer test-secret');request=JSON.parse(options.body);return {ok:true,text:async()=>JSON.stringify(result({observation:.95}))};});
 assert.equal(out.kind,'observation');assert.equal(calls,1);assert.match(request.state.nodes[0].excerpt,/20명/);assert.doesNotMatch(JSON.stringify(request),/private\/storage|test-secret|private-password|private-token|private-path/);assert.match(request.questions.technical.instructions,/do not pretend/);assert.equal(request.state.focusIds[0],'evidence');
});
test('uncertain or ambiguous Jev scores stay unclassified, and malformed or failed answers are not invented',async()=>{
 for(const scores of [{observation:.65},{research:.9,validation:.85}])assert.equal((await classifyEvidence({text:'관련 자료',blocks:[]},'key',async()=>({ok:true,text:async()=>JSON.stringify(result(scores))}))).kind,null);
 await assert.rejects(classifyEvidence({text:'자료',blocks:[]},'key',async()=>({ok:false})));
 const invalid=result({technical:.9});invalid.answers.technical.noul=2;await assert.rejects(classifyEvidence({text:'자료',blocks:[]},'key',async()=>({ok:true,text:async()=>JSON.stringify(invalid)})));
});
test('optional descriptions and category metadata round-trip independently of the original text and completed graph',()=>{
 const d=formDraft();Object.assign(d.fields,{problem:'문제',solution:'방법',effect:'효과'});d.materials=[{usage:'',text:'',blocks:[{kind:'link',url:'https://example.test'}],category:{kind:'technical',manual:true},target:{role:'solution',index:0}}];d.stage='ready';
 const input=formSubmission(d),prep=preparationInput(input.preparation,input.answer);assert.deepEqual(prep.materials[0].category,d.materials[0].category);assert.equal(prep.materials[0].usage,'');assert.ok(!input.answer.includes('technical'));
 const snapshot=structuredClone(prep),graph=preparationGraph({schema:'purpose-v1',answers:[],sharedMappings:[{id:'m',uid:'u',content:input.answer,preparation:prep}]},'problem-solving'),catalog=graphResources(graph);assert.equal(catalog[0].material.category.kind,'technical');assert.equal(materialPage(catalog[0].material).category.manual,true);
 catalog[0].material.category={kind:'research',manual:false};assert.deepEqual(prep,snapshot,'current categories do not rewrite the completed preparation');
 const bad=structuredClone(input.preparation);bad.materials[0].category={kind:'made-up',manual:true};assert.throws(()=>preparationInput(bad,input.answer));assert.ok(!validEvidenceType({kind:'technical',manual:'yes'}));
});
const tick=()=>new Promise(resolve=>setImmediate(resolve));
function fixture(material,classify,change=()=>{}){const handlers={},root={isConnected:true,querySelectorAll:()=>[],addEventListener:(type,fn)=>handlers[type]=fn,removeEventListener:()=>{}};const control=mountEvidenceTypes(root,{entries:()=>[{key:'one',material}],classify,change});return {handlers,root,control};}
test('automatic classification never overwrites a manual selection or a result edited while the request was running',async t=>{
 t.mock.timers.enable({apis:['setTimeout']});setEvidenceAuto(true);let resolve,calls=0;const material={text:'手動より優先しない',blocks:[]},f=fixture(material,()=>{calls++;return new Promise(r=>resolve=r);});t.mock.timers.tick(800);await tick();
 await f.handlers.change({target:{dataset:{evidenceCategory:'one'},value:'research',matches:()=>false}});resolve({kind:'technical'});await tick();assert.equal(calls,1);assert.deepEqual(material.category,{kind:'research',manual:true});f.control.dispose();
});
test('turning automation off ignores pending results and starts no new calls; stale text is never labeled',async t=>{
 t.mock.timers.enable({apis:['setTimeout']});setEvidenceAuto(true);let resolve,calls=0;const material={text:'stale result test',blocks:[]},f=fixture(material,()=>{calls++;return new Promise(r=>resolve=r);});t.mock.timers.tick(800);await tick();setEvidenceAuto(false);resolve({kind:'validation'});await tick();assert.equal(material.category,undefined);t.mock.timers.tick(5000);assert.equal(calls,1);assert.equal(evidenceAuto(),false);f.control.dispose();
 setEvidenceAuto(true);let next;const changed={text:'different text',blocks:[]},g=fixture(changed,()=>new Promise(r=>next=r));t.mock.timers.tick(800);await tick();changed.text='new text';next({kind:'research'});await tick();assert.equal(changed.category,undefined);g.control.dispose();
});
test('category controls escape keys, offer a compact editable label and render no read-only placeholder',()=>{
 const options={t:x=>x,esc:x=>String(x).replaceAll('"','&quot;')};assert.equal(evidenceType({},options),'');assert.match(evidenceType({category:{kind:'research',manual:true}},{...options,key:'x" onclick="bad'}),/data-evidence-category="x&quot; onclick=&quot;bad"/);assert.match(evidenceType({category:{kind:'technical',manual:false}},options),/기술 참고/);
});

test('editing attachment content clears automatic types but preserves a manual type',async t=>{
 t.mock.timers.enable({apis:['setTimeout']});setEvidenceAuto(false);const material={text:'before',blocks:[],category:{kind:'technical',manual:false}},f=fixture(material,async()=>({kind:'research'}));material.text='after';f.control.refresh();assert.equal(material.category,undefined);
 material.category={kind:'technical',manual:true};material.text='changed again';f.control.refresh();assert.equal(material.category.kind,'technical');f.control.dispose();setEvidenceAuto(true);
});
test('preparation finishes while Jev is pending and never requires a classification',async t=>{
 t.mock.timers.enable({apis:['setTimeout']});const {mountPreparationForm}=await import('../public/preparation-form.mjs');setEvidenceAuto(true);const d=formDraft();Object.assign(d.fields,{problem:'問題',effect:'変化'});d.materials=[{text:'never block saving on this',blocks:[]}];let calls=0,saved;
 const root={isConnected:true,innerHTML:'',querySelectorAll:()=>[],querySelector:()=>null,addEventListener(){},removeEventListener(){}};
 const control=mountPreparationForm(root,d,{t:x=>x,esc:String,icon:()=>'',classify:()=>{calls++;return new Promise(()=>{});},save:async input=>{saved=input;return {answer:{revision:1}};}});t.mock.timers.tick(800);await tick();assert.equal(calls,1);assert.equal(await control.finish(),true);assert.equal(saved.preparation.stage,'ready');assert.equal(saved.preparation.materials[0].category,undefined);control.dispose();
});

test('an outer source list never resets a nested editor category control',()=>{
 const select={dataset:{evidenceCategory:'draft'},value:'research'},root={isConnected:true,querySelectorAll:selector=>selector==='[data-evidence-category]'?[select]:[],addEventListener(){},removeEventListener(){}};
 const controller=mountEvidenceTypes(root,{entries:()=>[]});assert.equal(select.value,'research');controller.dispose();
});

test('enabling automation again applies a pending result without making a duplicate request',async t=>{
 t.mock.timers.enable({apis:['setTimeout']});setEvidenceAuto(true);let resolve,calls=0;const material={text:'resume a pending classification',blocks:[]},f=fixture(material,()=>{calls++;return new Promise(r=>resolve=r);});t.mock.timers.tick(800);await tick();setEvidenceAuto(false);setEvidenceAuto(true);t.mock.timers.tick(800);await tick();assert.equal(calls,1);resolve({kind:'validation'});await tick();t.mock.timers.tick(800);await tick();assert.deepEqual(material.category,{kind:'validation',manual:false});assert.equal(calls,1);f.control.dispose();
});

test('Jev reads the material before the note, sees the attached claim and is never asked about 기타',async()=>{
 let request;const fetcher=async(url,options)=>{request=JSON.parse(options.body);return {ok:true,text:async()=>JSON.stringify(result({limitation:.9}))};};
 const material={usage:'이 자료로 말하려는 것: '+'긴 설명 '.repeat(200),text:'다른 학교 시범 운영에서 알림을 끈 학생이 많았다',blocks:[]};
 const out=await classifyEvidence(material,'key',fetcher,[{label:'해결법',content:'공지를 문자로 보낸다'}]);assert.equal(out.kind,'limitation');
 const node=id=>request.state.nodes.find(n=>n.id===id);assert.match(node('evidence').excerpt,/^다른 학교 시범 운영/);assert.doesNotMatch(node('evidence').excerpt,/긴 설명/,'the note does not crowd the material');
 assert.equal(node('note').role,'author_note');assert.equal(node('claim0').excerpt,'해결법: 공지를 문자로 보낸다');assert.deepEqual(request.state.edges.find(e=>e.to==='claim0'),{from:'evidence',to:'claim0',relation:'attached_to'});
 assert.ok(!('other' in request.questions));assert.match(request.questions.limitation.instructions,/claim node it is attached to/);
 assert.equal((await classifyEvidence({text:'잘 모르겠는 자료',blocks:[]},'key',async()=>({ok:true,text:async()=>JSON.stringify(result({}))}))).kind,null,'nothing fits: left for the person, not 기타');
});
test('a bare link site or a camera-style image name is not sent to Jev, while titled links and named files are',async()=>{
 let calls=0,request;const fetcher=async(url,options)=>{calls++;request=JSON.parse(options.body);return {ok:true,text:async()=>JSON.stringify(result({precedent:.9}))};};
 for(const material of [{blocks:[{kind:'link',url:'https://news.jtbc.co.kr/article/1?id=2'}]},{blocks:[{kind:'image',file:{name:'IMG_2031.JPG',path:'p'}}]},{blocks:[{kind:'image',file:{name:'KakaoTalk_20261025_101010.png',path:'p'}}]}])assert.equal((await classifyEvidence(material,'key',fetcher)).kind,null);
 assert.equal(calls,0);
 await classifyEvidence({blocks:[{kind:'link',name:'대학 공지 앱 비교 기사',url:'https://news.jtbc.co.kr/article/1?id=2'}]},'key',fetcher);assert.match(request.state.nodes[0].excerpt,/Link title: 대학 공지 앱 비교 기사\nLink site: https:\/\/news\.jtbc\.co\.kr$/);assert.doesNotMatch(JSON.stringify(request),/article|id=2/);
 await classifyEvidence({blocks:[{kind:'file',file:{name:'2024 설문 결과.xlsx',path:'p'}}]},'key',fetcher);assert.equal(calls,2);
 assert.ok(metadataOnly({blocks:[{kind:'link',url:'https://example.test'}]}));assert.ok(!metadataOnly({text:'설명',blocks:[{kind:'link',url:'https://example.test'}]}));
});
test('each character has its own icon and color, on the label and the editable control',()=>{
 assert.equal(new Set(EVIDENCE_TYPES.map(t=>t.icon)).size,EVIDENCE_TYPES.length);assert.equal(new Set(EVIDENCE_TYPES.map(t=>t.colors.bg)).size,EVIDENCE_TYPES.length);
 const options={t:x=>x,esc:String,icon:name=>`<svg data-icon="${name}"></svg>`};
 assert.match(evidenceType({category:{kind:'research',manual:true}},options),/class="evidence-type-label evidence-kind-research"><svg data-icon="book">/);
 const control=evidenceType({category:{kind:'limitation',manual:false}},{...options,key:'a'});assert.match(control,/class="evidence-type evidence-kind-limitation" title="자동으로 고른 성격이에요/);assert.match(control,/<svg data-icon="warning">/);
 assert.match(evidenceType({blocks:[{kind:'link',url:'https://example.test'}]},{...options,key:'b'}),/title="설명이나 링크 제목을 적으면 자동으로 분류해요."/);
});
test('the controller sends each material with the node it is attached to, and a new node means a new request',async t=>{
 t.mock.timers.enable({apis:['setTimeout']});setEvidenceAuto(true);const seen=[];let targets=[{label:'문제',content:'공지를 놓친다'}];const material={text:'설문 결과',blocks:[]};
 const handlers={},root={isConnected:true,querySelectorAll:()=>[],addEventListener:(type,fn)=>handlers[type]=fn,removeEventListener:()=>{}};
 const control=mountEvidenceTypes(root,{entries:()=>[{key:'one',material,targets}],classify:(m,c)=>{seen.push(c);return {kind:null};}});t.mock.timers.tick(800);await tick();await tick();
 assert.deepEqual(seen,[[{label:'문제',content:'공지를 놓친다'}]]);
 targets=[{label:'해결법',content:'문자로 보낸다'}];control.refresh();t.mock.timers.tick(800);await tick();await tick();assert.equal(seen.length,2);control.dispose();
});

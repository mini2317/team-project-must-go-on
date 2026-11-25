import {test} from 'node:test';
import assert from 'node:assert/strict';
import {classifyEvidence} from '../functions/evidence-classification.mjs';
import {EVIDENCE_TYPES,OFFERED_TYPES,validEvidenceType,metadataOnly} from '../functions/evidence-types.mjs';
import {formDraft,formSubmission} from '../public/preparation-form.mjs';
import {preparationInput} from '../functions/workspace.mjs';
import {preparationGraph,graphResources,materialPage} from '../functions/preparation-graph.mjs';
import {mountEvidenceTypes,evidenceType} from '../public/evidence.mjs';
const result=scores=>({model:'jev-1.13.0',answers:Object.fromEntries(['limitation'].map(id=>[id,{type:'noul',noul:scores[id]??.05}]))});
test('legacy evidence is listed under the judgment it supports without changing the saved graph',()=>{
 const graph={nodes:[{id:'old:p',role:'problem',content:'주문이 늦다'},{id:'old:e',role:'evidence',content:'설문',material:{text:'설문 결과',blocks:[]}}],edges:[{from:'old:e',to:'old:p'}]},before=structuredClone(graph);
 assert.deepEqual(graphResources(graph)[0].uses.map(u=>u.nodeId),['old:p']);assert.deepEqual(graph,before);
});
test('Jev classifies supplied source text through the fixed server adapter, without fetching attachments',async()=>{
 let request,calls=0;const material={text:'사용자 20명에게 설문했다. 15명이 결정 내용을 놓친 적이 있다고 답했다.',blocks:[{kind:'file',file:{name:'survey.pdf',path:'private/storage/path'}},{kind:'link',url:'https://user:private-password@example.test/private-path?token=private-token#secret'}]};
 const out=await classifyEvidence(material,'test-secret',async(url,options)=>{calls++;assert.equal(url,'https://api.typesafe.ai/v1/systemone');assert.equal(options.headers.authorization,'Bearer test-secret');request=JSON.parse(options.body);return {ok:true,text:async()=>JSON.stringify(result({support:.95}))};});
 assert.equal(out.kind,'support');assert.equal(calls,1);assert.match(request.state.nodes[0].excerpt,/20명/);assert.doesNotMatch(JSON.stringify(request),/private\/storage|test-secret|private-password|private-token|private-path/);assert.match(request.questions.limitation.instructions,/do not pretend/);assert.equal(request.state.focusIds[0],'evidence');
});
test('once Jev answers, a material is 반박과 한계 only when it clearly argues against its node, otherwise 뒷받침; failures are not invented',async()=>{
 const judge=scores=>classifyEvidence({text:'관련 자료',blocks:[]},'key',async()=>({ok:true,text:async()=>JSON.stringify(result(scores))}));assert.equal((await judge({limitation:.65})).kind,'support');assert.equal((await judge({limitation:.9})).kind,'limitation');
 await assert.rejects(classifyEvidence({text:'자료',blocks:[]},'key',async()=>({ok:false})));
 const invalid=result({limitation:.9});invalid.answers.limitation.noul=2;await assert.rejects(classifyEvidence({text:'자료',blocks:[]},'key',async()=>({ok:true,text:async()=>JSON.stringify(invalid)})));
});
test('optional descriptions and category metadata round-trip independently of the original text and completed graph',()=>{
 const d=formDraft();Object.assign(d.fields,{problem:'문제',solution:'방법',effect:'효과'});d.materials=[{usage:'',text:'',blocks:[{kind:'link',url:'https://example.test'}],category:{kind:'technical',manual:true},target:{role:'solution',index:0}}];d.stage='ready';
 const input=formSubmission(d),prep=preparationInput(input.preparation,input.answer);assert.deepEqual(prep.materials[0].category,d.materials[0].category);assert.equal(prep.materials[0].usage,'');assert.ok(!input.answer.includes('technical'));
 const snapshot=structuredClone(prep),graph=preparationGraph({schema:'purpose-v1',answers:[],sharedMappings:[{id:'m',uid:'u',content:input.answer,preparation:prep}]},'problem-solving'),catalog=graphResources(graph);assert.equal(catalog[0].material.category.kind,'technical');assert.equal(materialPage(catalog[0].material).category.manual,true);
 catalog[0].material.category={kind:'research',manual:false};assert.deepEqual(prep,snapshot,'current categories do not rewrite the completed preparation');
 const bad=structuredClone(input.preparation);bad.materials[0].category={kind:'made-up',manual:true};assert.throws(()=>preparationInput(bad,input.answer));assert.ok(!validEvidenceType({kind:'technical',manual:'yes'}));
});
const tick=()=>new Promise(resolve=>setImmediate(resolve));
function fixture(material,classify,change=()=>{},targets){const handlers={},root={isConnected:true,querySelectorAll:()=>[],addEventListener:(type,fn)=>handlers[type]=fn,removeEventListener:()=>{}};const control=mountEvidenceTypes(root,{entries:()=>[{key:'one',material,...(targets?{targets:targets()}:{})}],classify,change});return {handlers,root,control};}
test('automatic classification never overwrites a manual selection or a result edited while the request was running',async t=>{
 t.mock.timers.enable({apis:['setTimeout']});let resolve,calls=0;const material={text:'手動より優先しない',blocks:[]},f=fixture(material,()=>{calls++;return new Promise(r=>resolve=r);});t.mock.timers.tick(800);await tick();
 await f.handlers.change({target:{dataset:{evidenceCategory:'one'},value:'limitation',matches:()=>false}});resolve({kind:'support'});await tick();assert.equal(calls,1);assert.deepEqual(material.category,{kind:'limitation',manual:true});f.control.dispose();
});
test('choosing 자동 분류 hands a manual material back, saves the hand-back and classifies it again; stale text is never labeled',async t=>{
 t.mock.timers.enable({apis:['setTimeout']});const saved=[];let calls=0;const material={text:'설문 결과',blocks:[],category:{kind:'research',manual:true}},f=fixture(material,async()=>{calls++;return {kind:'observation'};},entry=>saved.push(structuredClone(entry.material.category)));
 t.mock.timers.tick(800);await tick();assert.equal(calls,0,'a manual choice is never classified');
 await f.handlers.change({target:{dataset:{evidenceCategory:'one'},value:'auto',matches:()=>false}});assert.equal(saved[0],null,'the hand-back is saved as null');
 t.mock.timers.tick(800);await tick();await tick();assert.equal(calls,1);assert.deepEqual(material.category,{kind:'observation',manual:false});f.control.dispose();
 let next;const changed={text:'different text',blocks:[]},g=fixture(changed,()=>new Promise(r=>next=r));t.mock.timers.tick(800);await tick();changed.text='new text';next({kind:'research'});await tick();assert.ok(!changed.category);g.control.dispose();
});
test('category controls escape keys, offer a compact editable label and render no read-only placeholder',()=>{
 const options={t:x=>x,esc:x=>String(x).replaceAll('"','&quot;')};assert.equal(evidenceType({},options),'');assert.match(evidenceType({category:{kind:'research',manual:true}},{...options,key:'x" onclick="bad'}),/data-evidence-category="x&quot; onclick=&quot;bad"/);assert.match(evidenceType({category:{kind:'technical',manual:false}},options),/기술 참고/);
});

test('editing attachment content clears automatic types but preserves a manual type',async t=>{
 t.mock.timers.enable({apis:['setTimeout']});const material={text:'before',blocks:[],category:{kind:'technical',manual:false}},f=fixture(material,async()=>({kind:'research'}));material.text='after';f.control.refresh();assert.ok(!material.category);
 material.category={kind:'technical',manual:true};material.text='changed again';f.control.refresh();assert.equal(material.category.kind,'technical');f.control.dispose();
});
test('preparation finishes while Jev is pending and never requires a classification',async t=>{
 t.mock.timers.enable({apis:['setTimeout']});const {mountPreparationForm}=await import('../public/preparation-form.mjs');const d=formDraft();Object.assign(d.fields,{problem:'問題',effect:'変化'});d.materials=[{text:'never block saving on this',blocks:[]}];let calls=0,saved;
 const root={isConnected:true,innerHTML:'',querySelectorAll:()=>[],querySelector:()=>null,addEventListener(){},removeEventListener(){}};
 const control=mountPreparationForm(root,d,{t:x=>x,esc:String,icon:()=>'',classify:()=>{calls++;return new Promise(()=>{});},save:async input=>{saved=input;return {answer:{revision:1}};}});t.mock.timers.tick(800);await tick();assert.equal(calls,1);assert.equal(await control.finish(),true);assert.equal(saved.preparation.stage,'ready');assert.equal(saved.preparation.materials[0].category,undefined);control.dispose();
});

test('an outer source list never resets a nested editor category control',()=>{
 const select={dataset:{evidenceCategory:'draft'},value:'research'},root={isConnected:true,querySelectorAll:selector=>selector==='[data-evidence-category]'?[select]:[],addEventListener(){},removeEventListener(){}};
 const controller=mountEvidenceTypes(root,{entries:()=>[]});assert.equal(select.value,'research');controller.dispose();
});


test('Jev reads the source and user description together, sees the attached claim and is asked only whether it rebuts',async()=>{
 let request;const fetcher=async(url,options)=>{request=JSON.parse(options.body);return {ok:true,text:async()=>JSON.stringify(result({limitation:.9}))};};
 const material={usage:'이 자료로 말하려는 것: '+'긴 설명 '.repeat(200),text:'다른 학교 시범 운영에서 알림을 끈 학생이 많았다',blocks:[]};
 const out=await classifyEvidence(material,'key',fetcher,[{label:'해결법',content:'공지를 문자로 보낸다'}]);assert.equal(out.kind,'limitation');
 const node=id=>request.state.nodes.find(n=>n.id===id);assert.match(node('evidence').excerpt,/^다른 학교 시범 운영/);assert.doesNotMatch(node('evidence').excerpt,/긴 설명/,'the note does not crowd the material');
 assert.equal(node('note').role,'author_note');assert.equal(node('claim0').excerpt,'해결법: 공지를 문자로 보낸다');assert.deepEqual(request.state.edges.find(e=>e.to==='claim0'),{from:'evidence',to:'claim0',relation:'attached_to'});
 assert.deepEqual(Object.keys(request.questions),['limitation']);assert.match(request.questions.limitation.instructions,/Claim nodes provide attachment context/);assert.deepEqual(request.state.focusIds,['evidence','note']);assert.match(request.questions.limitation.instructions,/description is substantive classification input/);
 assert.equal((await classifyEvidence({text:'잘 모르겠는 자료',blocks:[]},'key',async()=>({ok:true,text:async()=>JSON.stringify(result({}))}))).kind,'support','nothing argues against the node: 뒷받침');
});
test('a bare link with only the member description is still classified, without inventing a fetched page',async()=>{
 let request;const material={usage:'이 API 공식 문서에는 웹훅 등록 방법과 인증 파라미터가 설명되어 있다.',blocks:[{kind:'link',url:'https://example.test/private?token=secret'}]};
 const out=await classifyEvidence(material,'key',async(_url,o)=>{request=JSON.parse(o.body);return {ok:true,text:async()=>JSON.stringify(result({}))};});
 assert.equal(out.kind,'support');assert.equal(request.state.nodes.find(n=>n.id==='note').excerpt,material.usage);assert.doesNotMatch(JSON.stringify(request),/token=secret|\/private/);
 const noteOnly=await classifyEvidence({usage:material.usage,blocks:[]},'key',async(_url,o)=>{request=JSON.parse(o.body);return {ok:true,text:async()=>JSON.stringify(result({}))};});assert.equal(noteOnly.kind,'support');assert.equal(request.state.nodes[0].excerpt,'No source excerpt is available.');
});
test('a bare link site or a camera-style image name is not sent to Jev, while titled links and named files are',async()=>{
 let calls=0,request;const fetcher=async(url,options)=>{calls++;request=JSON.parse(options.body);return {ok:true,text:async()=>JSON.stringify(result({}))};};
 for(const material of [{blocks:[{kind:'link',url:'https://news.jtbc.co.kr/article/1?id=2'}]},{blocks:[{kind:'image',file:{name:'IMG_2031.JPG',path:'p'}}]},{blocks:[{kind:'image',file:{name:'KakaoTalk_20261025_101010.png',path:'p'}}]}])assert.equal((await classifyEvidence(material,'key',fetcher)).kind,null);
 assert.equal(calls,0);
 await classifyEvidence({blocks:[{kind:'link',name:'대학 공지 앱 비교 기사',url:'https://news.jtbc.co.kr/article/1?id=2'}]},'key',fetcher);assert.match(request.state.nodes[0].excerpt,/Link title: 대학 공지 앱 비교 기사\nLink site: https:\/\/news\.jtbc\.co\.kr$/);assert.doesNotMatch(JSON.stringify(request),/article|id=2/);
 await classifyEvidence({blocks:[{kind:'file',file:{name:'2024 설문 결과.xlsx',path:'p'}}]},'key',fetcher);assert.equal(calls,2);
 assert.ok(metadataOnly({blocks:[{kind:'link',url:'https://example.test'}]}));assert.ok(!metadataOnly({text:'설명',blocks:[{kind:'link',url:'https://example.test'}]}));
});
test('each character has its own icon and color, on the label and the editable control',()=>{
 assert.equal(new Set(OFFERED_TYPES.map(t=>t.icon)).size,OFFERED_TYPES.length);assert.equal(new Set(OFFERED_TYPES.map(t=>t.colors.bg)).size,OFFERED_TYPES.length);assert.deepEqual(OFFERED_TYPES.map(t=>t.label),['뒷받침','반박과 한계']);
 const options={t:(x,v={})=>x.replace(/\{(\w+)\}/g,(_,k)=>v[k]??''),esc:String,icon:name=>`<svg data-icon="${name}"></svg>`};
 assert.match(evidenceType({category:{kind:'research',manual:true}},options),/class="evidence-type-label evidence-kind-research"><svg data-icon="book">/);
 const control=evidenceType({category:{kind:'limitation',manual:false}},{...options,key:'a'});assert.match(control,/class="evidence-type evidence-kind-limitation">/);assert.match(control,/<option value="auto" selected>반박과 한계 \(자동\)<\/option>/);assert.match(evidenceType({category:{kind:'limitation',manual:true}},{...options,key:'a'}),/<option value="limitation" selected>/);assert.match(control,/<svg data-icon="warning">/);
 assert.match(evidenceType({blocks:[{kind:'link',url:'https://example.test'}]},{...options,key:'b'}),/<option value="auto" selected>설명을 적으면 자동 분류<\/option>/);
});
test('the controller sends each material with the node it is attached to, and a new node means a new request',async t=>{
 t.mock.timers.enable({apis:['setTimeout']});const seen=[];let targets=[{label:'문제',content:'공지를 놓친다'}];const material={text:'설문 결과',blocks:[]};
 const handlers={},root={isConnected:true,querySelectorAll:()=>[],addEventListener:(type,fn)=>handlers[type]=fn,removeEventListener:()=>{}};
 const control=mountEvidenceTypes(root,{entries:()=>[{key:'one',material,targets}],classify:(m,c)=>{seen.push(c);return {kind:null};}});t.mock.timers.tick(800);await tick();await tick();
 assert.deepEqual(seen,[[{label:'문제',content:'공지를 놓친다'}]]);
 targets=[{label:'해결법',content:'문자로 보낸다'}];control.refresh();t.mock.timers.tick(800);await tick();await tick();assert.equal(seen.length,2);control.dispose();
});

test('a material on an empty answer waits, and is classified once the answer is written and left; later rewrites re-judge only automatic types',async t=>{
 t.mock.timers.enable({apis:['setTimeout']});let answer='',calls=0;const material={text:'설문 결과',blocks:[]},saved=[];
 const f=fixture(material,async(m,targets)=>{calls++;return {kind:targets[0].content.includes('반대')?'limitation':'observation'};},()=>{},()=>[{label:'문제',content:answer}]);
 t.mock.timers.tick(800);await tick();assert.equal(calls,0,'nothing is sent while the answer is empty');assert.match(evidenceType(material,{t:x=>x,esc:String,key:'one',entry:{material,targets:[{label:'문제',content:''}]}}),/답을 적으면 자동 분류/);
 answer='공지를 놓친다';await f.handlers.change({target:{matches:sel=>sel==='[data-preparation-field]',dataset:{}}});t.mock.timers.tick(800);await tick();await tick();assert.equal(calls,1);assert.equal(material.category.kind,'observation');
 answer='공지를 놓친다는 주장에 반대';await f.handlers.change({target:{matches:sel=>sel==='[data-preparation-field]',dataset:{}}});t.mock.timers.tick(800);await tick();await tick();assert.equal(calls,2);assert.equal(material.category.kind,'limitation');
 material.category={kind:'research',manual:true};answer='다시 고친 답';await f.handlers.change({target:{matches:sel=>sel==='[data-preparation-field]',dataset:{}}});t.mock.timers.tick(800);await tick();assert.equal(calls,2,'a manual type is never re-judged');f.control.dispose();
});
test('the material card itself takes its character class and icon',async()=>{
 const card={dataset:{evidenceCard:'one'},classList:new Set(['question-evidence-page']),mark:{innerHTML:''},querySelector(){return this.mark;}};card.classList.remove=card.classList.delete;
 const root={isConnected:true,querySelectorAll:sel=>sel==='[data-evidence-card]'?[card]:[],addEventListener(){},removeEventListener(){}};const material={text:'x',blocks:[],category:{kind:'precedent',manual:false}};
 const control=mountEvidenceTypes(root,{entries:()=>[{key:'one',material}],icon:name=>`<svg data-icon="${name}"></svg>`});assert.ok(card.classList.has('evidence-kind-precedent'));assert.match(card.mark.innerHTML,/history/);
 material.category={kind:'validation',manual:true};control.refresh();assert.ok(!card.classList.has('evidence-kind-precedent'));assert.ok(card.classList.has('evidence-kind-validation'));control.dispose();
});
test('a failed classification is not remembered, so the same material is tried again',async t=>{
 t.mock.timers.enable({apis:['setTimeout']});let calls=0;const material={text:'retry after a failure',blocks:[]},f=fixture(material,async()=>{calls++;if(calls===1)throw Error('down');return {kind:'technical'};});
 t.mock.timers.tick(800);await tick();await tick();assert.equal(calls,1);assert.ok(!material.category);f.control.dispose();
 const g=fixture(material,async()=>{calls++;return {kind:'technical'};});t.mock.timers.tick(800);await tick();await tick();assert.equal(calls,2);assert.equal(material.category.kind,'technical');g.control.dispose();
});
test('retired characters stay readable on old materials but are neither offered nor judged',async()=>{
 const options={t:(x,v={})=>x.replace(/\{(\w+)\}/g,(_,k)=>v[k]??''),esc:String,icon:name=>`<i data-icon="${name}"></i>`};
 const fresh=evidenceType({category:{kind:'support',manual:true}},{...options,key:'a'});for(const id of ['observation','precedent','validation','research','technical','other'])assert.doesNotMatch(fresh,new RegExp(`value="${id}"`));
 assert.match(evidenceType({category:{kind:'observation',manual:true}},{...options,key:'b'}),/<option value="observation" selected disabled>관찰 자료<\/option>/);assert.match(evidenceType({category:{kind:'precedent',manual:false}},{...options,key:'c'}),/선행 사례 \(자동\)/);
 assert.ok(validEvidenceType({kind:'validation',manual:true}),'old materials still save');
 let request;await classifyEvidence({text:'설문 결과',blocks:[]},'key',async(url,o)=>{request=JSON.parse(o.body);return {ok:true,text:async()=>JSON.stringify(result({support:.9}))};});assert.deepEqual(Object.keys(request.questions),['limitation']);
});


test('source titles and Markdown bodies are separate and legacy text-only evidence remains readable',async()=>{
 const {sourceTitle,renderMaterials,sourceSearchText}=await import('../public/preparation-form.mjs');
 const text='**같은 114장, 같은 채점**\n\n| 항목 | 이전 | 새 |\n| --- | --- | --- |\n| F1 | 91% | 95% |';
 const material={text,blocks:[]},copy=structuredClone(material);assert.equal(sourceTitle(material,s=>s),'같은 114장, 같은 채점');assert.deepEqual(material,copy);
 const html=renderMaterials(material,{t:s=>s,esc:String,icon:()=>''});assert.match(html,/<table>/);assert.match(html,/<strong>같은 114장/);assert.match(html,/95%/);
 assert.equal(materialPage({text:'원문 근거'}).text,'원문 근거');
 const titled={...material,title:'OCR 비교'};assert.equal(materialPage(titled).title,'OCR 비교');assert.equal(sourceTitle(titled,s=>s),'OCR 비교');assert.match(sourceSearchText({material:titled}),/ocr/);
});

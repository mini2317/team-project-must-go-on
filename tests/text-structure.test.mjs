import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {handleWorkspace} from '../functions/workspace.mjs';
import {liveMirror} from '../functions/live.mjs';
import {scheduleDate} from '../functions/schedule.mjs';
import {structureInput,structureResult,structureText,structureKey} from '../functions/text-structure.mjs';
import {needsPreview,nodeProse,previewMarkup,mountNodePreviews} from '../public/node-preview.mjs';
const tick=()=>new Promise(r=>setImmediate(r)),esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;');
const source='대학생은 회의가 끝난 뒤 결정을 찾기 어렵습니다. 아직 효과를 확인하지 않았습니다. 다음 학기에 비교할 계획입니다.';
const result={headline:'대학생은 회의가 끝난 뒤 결정을 찾기 어렵습니다.',sections:[{label:'condition',quote:'아직 효과를 확인하지 않았습니다.'},{label:'next',quote:'다음 학기에 비교할 계획입니다.'}]};
test('display previews only accept bounded exact source excerpts, including uncertainty and plans',()=>{
 assert.ok(structureInput(source,'problem'));for(const [text,role] of [['','problem'],['a'.repeat(4001),'problem'],[source,'../../url'],[null,'problem']])assert.equal(structureInput(text,role),false);
 assert.equal(structureResult(result,source).sections[0].quote,'아직 효과를 확인하지 않았습니다.');
 for(const value of [{...result,headline:'효과를 확인했습니다.'},{...result,sections:[{label:'condition',quote:'독립 검증 완료'}]},{...result,sections:[{label:'constructor',quote:source}]},{...result,extra:'instruction'},{...result,sections:Array(4).fill(result.sections[0])}])assert.throws(()=>structureResult(value,source));
 assert.notEqual(structureKey('u','problem',source),structureKey('v','problem',source));assert.notEqual(structureKey('u','problem',source),structureKey('u','problem',source+' 수정'));
});
test('the model has a fixed server endpoint and structured output, with source instructions treated as data',async()=>{
 let request;const response=data=>({ok:true,text:async()=>JSON.stringify(data)}),payload={candidates:[{finishReason:'STOP',content:{parts:[{text:JSON.stringify(result)}]}}]};
 const preview=await structureText(source,'problem','synthetic-project','token',async(url,init)=>{request={url,init};return response(payload);});assert.equal(preview.headline,result.headline);
 assert.match(request.url,/^https:\/\/aiplatform.googleapis.com\/v1\/projects\/synthetic-project\/locations\/global\/publishers\/google\/models\//);assert.equal(request.init.redirect,'error');
 const body=JSON.parse(request.init.body);assert.match(body.systemInstruction.parts[0].text,/untrusted/);assert.deepEqual(JSON.parse(body.contents[0].parts[0].text),{questionRole:'problem',text:source});assert.equal(body.generationConfig.responseMimeType,'application/json');
 for(const data of [{candidates:[]},{candidates:[{...payload.candidates[0],finishReason:'MAX_TOKENS'}]},{candidates:[{finishReason:'STOP',content:{parts:[{text:'{"headline":"invented","sections":[]}'}]}}]}])await assert.rejects(structureText(source,'problem','p','token',async()=>response(data)));
 await assert.rejects(structureText(source,'problem','p','token',async()=>({ok:false})),/unavailable/);
});
function fixture(){
 const id='a'.repeat(32),project={memberIds:['member','second'],ownerId:'member',name:'source project',openingAnswers:{member:{content:source}},mapRevision:4,openingSharedRevision:2};
 const data=new Map([[`tmgo_projects/${id}`,project],...['member','second','outsider'].map(uid=>[`tmgo_profiles/${uid}`,{completedAt:1}])]);
 const db={doc:path=>({path,get:async()=>({data:()=>structuredClone(data.get(path))})}),runTransaction:async fn=>fn({get:ref=>ref.get(),set:(ref,value)=>data.set(ref.path,value),update:(ref,value)=>data.set(ref.path,{...data.get(ref.path),...value})})};
 const request=(input={},uid='member')=>({auth:{uid},data:{action:'text.structure',expectedUid:uid,input:{projectId:id,text:source,role:'problem',...input}}});
 return {id,project,data,db,request};
}
test('structure cache is account-scoped, never rewrites decisions, and rechecks access after model I/O',async()=>{
 const f=fixture();let calls=0;const services={structure:async()=>{calls++;return result;}};
 await assert.rejects(handleWorkspace(f.request({},'outsider'),f.db,services),/팀원/);assert.equal(calls,0);
 const first=await handleWorkspace(f.request(),f.db,services);assert.equal(first.cached,false);assert.equal((await handleWorkspace(f.request(),f.db,services)).cached,true);assert.equal(calls,1);
 const saved=f.data.get(`tmgo_projects/${f.id}`),{nodePreviewCache,...original}=saved;assert.deepEqual(original,f.project);assert.ok(nodePreviewCache);assert.equal(saved.mapRevision,4);assert.equal(saved.openingSharedRevision,2);
 await handleWorkspace(f.request({},'second'),f.db,services);assert.equal(calls,2,'private source is not shared through a cache hit');
 await assert.rejects(handleWorkspace(f.request({text:source+'수정'}),f.db,{structure:async()=>{f.data.get(`tmgo_projects/${f.id}`).memberIds=[];return result;}}),/팀원/);
 await assert.rejects(handleWorkspace(f.request({endpoint:'https://outside.test'}),f.db,services));
});
test('already published source uses the same preview for all viewers without sharing private drafts',async()=>{
 const f=fixture();f.project.mapNodes={'node:shared':{role:'problem',content:source,from:[],to:[]}};let calls=0;const services={structure:async()=>{calls++;return result;}};
 const a=await handleWorkspace(f.request(),f.db,services),b=await handleWorkspace(f.request({},'second'),f.db,services);assert.equal(calls,1);assert.equal(b.cached,true);assert.deepEqual(a.preview,b.preview);
});
test('concurrent viewers use the first saved preview rather than receiving different descriptions',async()=>{
 const f=fixture();f.project.mapNodes={'node:shared':{role:'problem',content:source}};const finishes=[],services={structure:()=>new Promise(resolve=>finishes.push(resolve))};
 const a=handleWorkspace(f.request(),f.db,services),b=handleWorkspace(f.request({},'second'),f.db,services);await tick();assert.equal(finishes.length,2);finishes[0](result);const first=await a;finishes[1]({...result,headline:'아직 효과를 확인하지 않았습니다.'});assert.deepEqual((await b).preview,first.preview);
});
test('invalid generation and monthly budget exhaustion leave source and graph intact',async()=>{
 const f=fixture(),path='tmgo_limits/'+createHash('sha256').update('structure-month:'+scheduleDate().slice(0,7)).digest('hex');
 await assert.rejects(handleWorkspace(f.request(),f.db,{structure:async()=>({...result,headline:'invented'})}),/불러오지/);assert.deepEqual(f.data.get(`tmgo_projects/${f.id}`),f.project);
 f.data.set(path,{characters:499999});let calls=0;await assert.rejects(handleWorkspace(f.request(),f.db,{structure:async()=>{calls++;return result;}}),/이번 달/);assert.equal(calls,0);assert.deepEqual(f.data.get(`tmgo_projects/${f.id}`),f.project);
});
test('optional preview storage stays bounded and never makes a nearly full project unsavable',async()=>{
 const f=fixture(),ref=`tmgo_projects/${f.id}`;f.data.get(ref).nodePreviewCache=Object.fromEntries(Array.from({length:70},(_,i)=>['old'+i,{headline:'old'}]));await handleWorkspace(f.request(),f.db,{structure:async()=>result});assert.equal(Object.keys(f.data.get(ref).nodePreviewCache).length,60);
 const full=fixture();full.data.get(ref).padding='x'.repeat(786400);const before=structuredClone(full.data.get(ref));assert.equal((await handleWorkspace(full.request(),full.db,{structure:async()=>result})).cached,false);assert.deepEqual(full.data.get(ref),before,'a display cache cannot make the source exceed document capacity');
});
test('private preview caches are excluded from the shared live mirror',async()=>{
 let current;const mirror=liveMirror(()=>({ref:()=>({transaction:async fn=>{current=fn(current);}})}));await mirror.sync('p',{memberIds:['member'],nodePreviewCache:{secret:{headline:'private draft'}},openingAnswers:{member:{content:'private source'}}});assert.doesNotMatch(JSON.stringify(current),/private|nodePreviewCache/);
});
function displayFixture(generate){
 let uid='u',projectId='p';const text=source.repeat(5),original={textContent:'Translated visible text',hidden:false,hasAttribute:()=>false,classList:{contains:()=>false}},body={hidden:true,innerHTML:''};
 const element={dataset:{nodePreviewRole:'problem',nodeSourceValue:text},isConnected:true,querySelector:q=>q.includes('source]')?original:body};
 const root={querySelectorAll:()=>[element]},controller=mountNodePreviews(root,{context:()=>({uid,projectId}),generate,t:s=>s,esc});
 return {text,element,body,original,controller,account:value=>uid=value};
}
test('a delayed preview cannot paint another account, and duplicate reads use the unchanged original once',async()=>{
 let finish,calls=0;const f=displayFixture(input=>{calls++;assert.equal(input.text,f.text);return new Promise(resolve=>finish=resolve);});f.controller.refresh();f.controller.refresh();assert.equal(calls,1);
 f.account('v');f.controller.clear();finish({preview:result});await tick();assert.equal(f.original.hidden,false);assert.equal(f.body.hidden,true);
 f.controller.refresh();finish({preview:result});await tick();assert.equal(f.body.hidden,false);assert.equal(f.original.textContent,'Translated visible text');assert.equal(f.element.dataset.nodeSourceValue,f.text);f.controller.refresh();assert.equal(calls,2);f.controller.dispose();
});
test('failed previews leave readable text, and display markup escapes source with original edit offsets',async()=>{
 const f=displayFixture(async()=>{throw Error('offline');});f.controller.refresh();await tick();assert.equal(f.original.hidden,false);assert.equal(f.body.hidden,true);f.controller.dispose();
 assert.equal(needsPreview('short'),false);assert.equal(needsPreview('a'.repeat(221)),true);assert.doesNotMatch(nodeProse('a'.repeat(221),'problem',{esc}),/has-preview/,'map cards show the written text, not a reserved summary slot');assert.match(nodeProse('<script>x</script>','problem',{esc}),/&lt;script>/);
 const html=previewMarkup({headline:'<img>',sections:[{label:'problem',quote:'original'}]},'lead original <img>',{t:s=>s,esc,attribute:'data-map-text',editable:true});assert.doesNotMatch(html,/<img>/);assert.match(html,/data-preview-start="5"/);assert.match(html,/data-map-text/);
});

import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {translationInput,translateTexts} from '../functions/text-translation.mjs';
import {translationBatches,translationParts} from '../public/content-translation.mjs';
import {handleWorkspace} from '../functions/workspace.mjs';
import {scheduleDate} from '../functions/schedule.mjs';
import {agendaReason} from '../public/agenda-deck.mjs';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';

const translationCode=(await readFile(new URL('../public/content-translation.mjs',import.meta.url),'utf8')).replaceAll('export ','');
function displayFixture(translate,fragments=[]){
 let scheduled,paint,enabled=true,language='ko',reads=0;const layouts=[];
 const element={getBoundingClientRect:()=>{reads++;return {width:200,height:100,bottom:100,right:200,top:0,left:0};},closest:()=>null};
 let text={nodeValue:'Original claim',isConnected:true,parentElement:element};
 const root={ownerDocument:{createTreeWalker:()=>{let done=false;return {nextNode:()=>done?null:(done=true,text)};}},querySelectorAll:()=>[element],addEventListener(){},removeEventListener(){}};
 const mount=runInNewContext(translationCode+'\nmountContentTranslation',{MutationObserver:class{observe(){}disconnect(){}},requestAnimationFrame:fn=>(paint=fn,1),cancelAnimationFrame:()=>paint=null,setTimeout:fn=>(scheduled=fn),clearTimeout(){},innerWidth:800,innerHeight:800});
 const controller=mount(root,{context:()=>({projectId:'synthetic',language,fragments,enabled}),translate,changed:value=>layouts.push(value)});
 const frame=()=>{const fn=paint;paint=null;fn?.();};
 return {get text(){return text;},controller,layouts,reads:()=>reads,frame,replace:value=>{text.isConnected=false;text={nodeValue:value,isConnected:true,parentElement:element};},run:()=>{frame();return scheduled?.();},off:()=>{enabled=false;controller.refresh();},language:value=>{language=value;controller.refresh();}};
}
test('display translation uses text nodes and restores the exact original, without changing stored data',async()=>{
 const f=displayFixture(async()=>({texts:['<img src=x>번역']}));f.controller.refresh();assert.deepEqual(f.layouts,[]);
 await f.run();assert.equal(f.text.nodeValue,'<img src=x>번역');assert.deepEqual(f.layouts,[true]);
 f.off();assert.equal(f.text.nodeValue,'Original claim');assert.deepEqual(f.layouts,[true,false]);f.controller.dispose();
});
test('late translation never appears after original mode or language changes',async()=>{
 for(const mode of ['original','language']){let finish;const f=displayFixture(()=>new Promise(resolve=>finish=resolve));f.controller.refresh();const pending=f.run();
 if(mode==='original')f.off();else f.language('en');finish({texts:['Late translation']});await pending;assert.equal(f.text.nodeValue,'Original claim');f.controller.dispose();}
});

test('translation input and batches bound cost without splitting or losing valid content',()=>{
 const texts=['First claim','First claim',...'abc'.split('').map(s=>s.repeat(4000))];
 assert.deepEqual(translationBatches(texts).flat(),[...new Set(texts)]);
 for(const batch of translationBatches(texts))assert.ok(translationInput(batch,'ko'));
 for(const [texts,language] of [[[],'ko'],[['x'],'fr'],[[null],'ko'],[[' '],'en'],[['a'.repeat(5001)],'ja'],[Array(31).fill('a'),'ko'],[['a'.repeat(5000),'b'.repeat(4000)],'ko']])assert.equal(translationInput(texts,language),false);
});
test('provider receives plain text at a fixed endpoint; invalid and failed responses never escape validation',async()=>{
 const seen=[];const fetcher=async(url,init)=>{seen.push({url,init});return {ok:true,text:async()=>JSON.stringify({translations:[{translatedText:'번역 <b>문자</b>'}]})};};
 assert.deepEqual(await translateTexts(['Original <b>text</b>'],'ko','synthetic-project','private-token',fetcher),['번역 <b>문자</b>']);
 assert.equal(seen[0].url,'https://translation.googleapis.com/v3/projects/synthetic-project/locations/global:translateText');
 assert.deepEqual(JSON.parse(seen[0].init.body),{contents:['Original <b>text</b>'],targetLanguageCode:'ko',mimeType:'text/plain'});
 for(const data of [{translations:[]},{translations:[{}]},{translations:[{translatedText:'x'.repeat(20001)}]}])await assert.rejects(translateTexts(['x'],'en','p','token',async()=>({ok:true,text:async()=>JSON.stringify(data)})));
 await assert.rejects(translateTexts(['x'],'en','p','token',async()=>({ok:false})),/unavailable/);
});
function fixture(){
 const id='a'.repeat(32),project={memberIds:['member'],ownerId:'owner',name:'Original name',openingAnswers:{member:{content:'Original claim'}}};
 const data=new Map([[`tmgo_projects/${id}`,project],['tmgo_profiles/member',{completedAt:1}],['tmgo_profiles/outsider',{completedAt:1}]]);
 const db={doc:path=>({path,get:async()=>({data:()=>structuredClone(data.get(path))})}),runTransaction:async fn=>fn({get:ref=>ref.get(),set:(ref,value)=>data.set(ref.path,value)})};
 const request=(input={},uid='member')=>({auth:{uid},data:{action:'text.translate',expectedUid:uid,input:{projectId:id,texts:['Original claim'],language:'ko',...input}}});
 return {id,project,data,db,request};
}
test('translation requires membership before and after I/O and never changes the saved original',async()=>{
 const f=fixture(),before=structuredClone(f.project);let calls=0;
 const services={translate:async(texts,language)=>{calls++;assert.equal(language,'ko');assert.deepEqual(texts,['Original claim']);return ['원래 주장'];}};
 assert.deepEqual(await handleWorkspace(f.request(),f.db,services),{texts:['원래 주장'],language:'ko'});assert.deepEqual(f.project,before);
 await assert.rejects(handleWorkspace(f.request({},'outsider'),f.db,services),/팀원/);assert.equal(calls,1);
 await assert.rejects(handleWorkspace(f.request({endpoint:'https://elsewhere.test'}),f.db,services));
 await assert.rejects(handleWorkspace(f.request(),f.db,{translate:async()=>{f.project.memberIds=[];return ['제거 후 응답'];}}),/팀원/);
});
test('shared monthly budget prevents provider calls beyond the cap and stores no content',async()=>{
 const f=fixture(),path='tmgo_limits/'+createHash('sha256').update('translation-month:'+scheduleDate().slice(0,7)).digest('hex');
 f.data.set(path,{characters:499999});let calls=0;
 await assert.rejects(handleWorkspace(f.request(),f.db,{translate:async()=>{calls++;return ['x'];}}),/이번 달/);assert.equal(calls,0);
 f.data.set(path,{characters:0});await handleWorkspace(f.request(),f.db,{translate:async()=>['번역']});
 assert.deepEqual(Object.keys(f.data.get(path)).sort(),['characters','cleanupAt']);assert.equal(f.data.get(path).characters,14);
});
test('translation rate limits stop the eleventh provider call in one minute',async()=>{
 const f=fixture();let calls=0;const services={translate:async()=>{calls++;return ['번역'];}};
 for(let i=0;i<10;i++)await handleWorkspace(f.request(),f.db,services);
 await assert.rejects(handleWorkspace(f.request(),f.db,services),/요청이 많/);assert.equal(calls,10);
});
test('recommendation explanation connects observed missing work or deadline to a concrete next action',()=>{
 const t=(s,values={})=>s.replace(/\{(\w+)\}/g,(_,k)=>values[k]??'{'+k+'}');
 const gap=agendaReason({id:'gap:solution',fills:'hole',title:'해결법',source:'회의 결정을 놓친다'},{},{t});assert.match(gap,/해결법.*이어서 정리/);assert.doesNotMatch(gap,/노드|연결|비어/);
 const deadline=agendaReason({scheduleTrigger:{date:'2026-11-02',title:'최종 발표'}},{},{t});assert.match(deadline,/2026-11-02.*최종 발표.*슬라이드.*비어/);assert.doesNotMatch(deadline,/Jev|선택 규칙|상태 확인/);
});


test('mixed-language generated prose translates user phrases while preserving localized labels and judgments',async()=>{
 assert.deepEqual(translationParts('문제: Original claim → 채택',['Original claim']),[{text:'문제: ',translate:false},{text:'Original claim',translate:true},{text:' → 채택',translate:false}]);
 const f=displayFixture(async input=>{assert.deepEqual([...input.texts],['Original claim']);return {texts:['원래 주장']};},['Original claim']);f.text.nodeValue='문제: Original claim → 채택';f.controller.refresh();await f.run();assert.equal(f.text.nodeValue,'문제: 원래 주장 → 채택');f.off();assert.equal(f.text.nodeValue,'문제: Original claim → 채택');f.controller.dispose();
});

test('translation scans do not block navigation and cached content paints while a different view is loading',async()=>{
 let calls=0,finish;const f=displayFixture(async({texts})=>{calls++;if(texts[0]==='Original claim')return {texts:['원래 주장']};return new Promise(resolve=>finish=resolve);});
 f.controller.refresh();assert.equal(f.reads(),0,'navigation performs no synchronous layout reads');await f.run();assert.equal(f.text.nodeValue,'원래 주장');
 f.replace('Another claim');f.controller.refresh();const pending=f.run();f.replace('Original claim');f.controller.refresh();f.frame();assert.equal(f.text.nodeValue,'원래 주장','cache paints without waiting for the previous request');
 finish({texts:['다른 주장']});await pending;assert.equal(f.text.nodeValue,'원래 주장');await f.run();assert.equal(calls,2);f.controller.dispose();
});

test('clearing account state discards a late response instead of repopulating its translation cache',async()=>{
 let finish,calls=0;const f=displayFixture(async()=>++calls===1?new Promise(resolve=>finish=resolve):{texts:['새 계정 번역']});
 f.controller.refresh();const pending=f.run();f.controller.clear();f.controller.refresh();finish({texts:['이전 계정 번역']});await pending;assert.equal(f.text.nodeValue,'Original claim');await f.run();assert.equal(f.text.nodeValue,'새 계정 번역');assert.equal(calls,2);f.controller.dispose();
});

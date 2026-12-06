import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mountProjectData} from '../public/project-data.mjs';
import {renderNodeAssets,sourcePreview,sourceSearchText} from '../public/preparation-form.mjs';
import {layoutOpeningGraph,edgeDirection} from '../public/workspace-graph.mjs';
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;'),ui={t:x=>x,esc,icon:x=>`<svg data-icon="${x}"></svg>`};

test('schedule lists no discussions; the owner opens one main goal of a date in the goal editor',async()=>{
 const {mountRoutePlanner}=await import('../public/route-planner.mjs'),{newGoal}=await import('../functions/goal-planning.mjs'),goal={...newGoal('implementation','plan:11111111-1111-4111-8111-111111111111'),eventId:'event:late'};
 const board={revision:3,events:[{id:'event:late',title:'마지막 발표',date:'2026-12-04'}],conditions:[],goals:[goal],focusGoalId:goal.id},host={innerHTML:'',addEventListener(){},removeEventListener(){},querySelector:()=>null,querySelectorAll:()=>[]};
 const make=owner=>{const root={innerHTML:'',querySelector:q=>q==='[data-route-goal-editor]'?host:null,querySelectorAll:()=>[],contains:()=>true,addEventListener(){},removeEventListener(){}};return {root,c:mountRoutePlanner(root,{...ui,opening:{board},projectType:'problem-solving',owner,save:async()=>assert.fail('opening never saves'),suggest:async()=>({checks:[]})})};};
 const member=make(false);assert.equal(member.root.innerHTML,'');member.c.openGoal(goal.id);assert.equal(member.root.innerHTML,'','members do not edit goals');member.c.dispose();
 const {root,c}=make(true);assert.doesNotMatch(root.innerHTML,/다음 할 일|다른 논의|논의 추가|data-route-step/);
 c.openGoal(null,'event:late');assert.match(root.innerHTML,/<dialog class="route-dialog"[\s\S]*data-route-goal-editor/);assert.match(host.innerHTML,/마지막 발표 \/ 2026-12-04/);assert.doesNotMatch(host.innerHTML,/<select|data-purpose-related/,'the selected date is context, not another question');c.dispose();
});

test('the shared goal editor supports schedule save/cancel without changing the creation flow',async()=>{
 const {mountGoalPlanner}=await import('../public/goal-planner.mjs'),{newGoal}=await import('../functions/goal-planning.mjs'),goal=newGoal('proposal','plan:a'),handlers={};let cancelled=0;
 const board={revision:2,events:[],conditions:[],goals:[goal]},root={innerHTML:'',querySelector:()=>null,querySelectorAll:()=>[],contains:()=>true,addEventListener:(k,fn)=>handlers[k]=fn,removeEventListener(){}};
 const c=mountGoalPlanner(root,{...ui,opening:{board},owner:true,cached:{board:structuredClone(board),revision:2,editId:goal.id},saveLabel:'저장',onCancel:()=>cancelled++});
 assert.match(root.innerHTML,/data-goal-save>저장/);assert.doesNotMatch(root.innerHTML,/이 목표로 논의하기/);
 await handlers.click({target:{closest:()=>({dataset:{},hasAttribute:k=>k==='data-goal-cancel'})},stopPropagation(){}});assert.equal(cancelled,1);assert.deepEqual(board.goals,[goal]);c.dispose();
});

test('editing an existing dated purpose preserves earlier checks and does not rerun interpretation',async()=>{
 const {mountGoalPlanner}=await import('../public/goal-planner.mjs'),{newGoal}=await import('../functions/goal-planning.mjs'),goal=newGoal('implementation','plan:a');goal.checks[1].scope='any';goal.checks[2].required=false;goal.eventId='event:a';
 const board={revision:3,events:[{id:'event:a',title:'중간 발표',date:'2026-11-10'}],conditions:[{id:'c',text:'GPU 없음'}],goals:[goal],focusGoalId:goal.id},handlers={},saved=[];
 const root={innerHTML:'',querySelector:()=>null,querySelectorAll:()=>[],contains:()=>true,addEventListener:(k,fn)=>handlers[k]=fn,removeEventListener(){}};
 const c=mountGoalPlanner(root,{...ui,opening:{board},owner:true,cached:{board:structuredClone(board),revision:3,editId:goal.id},suggest:()=>assert.fail('date changes do not reinterpret the purpose'),save:async input=>{saved.push(input);return {board:{...input.value,revision:4}};}});
 assert.doesNotMatch(root.innerHTML,/준비 수준|data-goal-required|data-goal-scope|data-goal-preset/);
 assert.doesNotMatch(root.innerHTML,/<select|data-purpose-related/);
 await handlers.click({target:{closest:()=>({dataset:{},hasAttribute:k=>k==='data-goal-save'})},stopPropagation(){}});
 assert.equal(saved[0].expectedRevision,3);assert.deepEqual(saved[0].value.events,board.events);assert.equal(saved[0].value.goals[0].eventId,'event:a');assert.deepEqual(saved[0].value.goals[0].checks,goal.checks);assert.deepEqual(saved[0].value.conditions,board.conditions);assert.equal(board.goals[0].eventId,'event:a');c.dispose();
});

test('creation asks only for dated goals (no project-wide goal, D204) and retries the same setup',async()=>{
 const {mountGoalPlanner}=await import('../public/goal-planner.mjs'),handlers={},saved=[];let cached,tries=0,returned=0;
 const root={innerHTML:'',querySelector:()=>null,querySelectorAll:()=>[],contains:()=>true,addEventListener:(k,fn)=>handlers[k]=fn,removeEventListener(){}};
 const options={...ui,opening:{board:{events:[],conditions:[],goals:[]}},owner:true,creation:true,onBack:()=>returned++,remember:v=>cached=v,suggest:()=>assert.fail('explicit choices need no model interpretation'),save:async input=>{saved.push(structuredClone(input));if(!tries++)throw Error('연결 실패');return {board:{...input.value,revision:1}};}};
 let c=mountGoalPlanner(root,options);const click=(attribute,dataset={})=>handlers.click({target:{closest:()=>({dataset,hasAttribute:k=>k===attribute})},stopPropagation(){}}),input=(value,dataset={})=>handlers.input({target:{value,dataset,hasAttribute:()=>false}});
 assert.doesNotMatch(root.innerHTML,/data-goal-check|프로젝트 전체 목표|data-purpose-kind|data-goal-title|<textarea/);await click('data-purpose-add');assert.match(root.innerHTML,/이번 일정에서 어떤 상태에 도달하고 싶나요\?/);input('발표',{purposeEvent:'0',eventKey:'title'});input('2026-12-04',{purposeEvent:'0',eventKey:'date'});const eventId=cached.events[0].id;await click(null,{goalCheck:'problem',goalEvent:eventId});await click('data-goal-back');assert.equal(returned,1);c.dispose();c=mountGoalPlanner(root,{...options,cached});assert.match(root.innerHTML,new RegExp(`data-goal-check="problem" data-goal-event="${eventId}" aria-pressed="true"`));
 await click('data-goal-save');assert.match(root.innerHTML,/연결 실패/);await click('data-goal-save');assert.deepEqual(saved[0],saved[1]);assert.equal(saved[1].value.events.length,1);assert.deepEqual(saved[1].value.goals.map(g=>[g.eventId,g.checks.map(c=>c.type)]),[[eventId,['problem']]]);assert.equal(saved[1].value.focusGoalId,saved[1].value.goals[0].id);c.dispose();
});

test('slides show roles and related problems, keep references, and save additions/removals without copying graph text',async()=>{
 const graph={nodes:[{id:'p',role:'problem',kind:'element',label:'문제',content:'팀의 판단이 늦다'},{id:'s',role:'solution',kind:'element',label:'해결법',content:'비교 기준을 공유한다'}],edges:[{from:'p',to:'s'}]},value={revision:4,sections:[]},handlers={},remembered=[],saved=[];
 const actions={innerHTML:''},preview={value:''},root={innerHTML:'',querySelector:s=>s==='[data-data-actions]'?actions:s==='[data-prompt-text]'?preview:null,querySelectorAll:()=>[],addEventListener:(name,fn)=>(handlers[name]??=[]).push(fn)};
 const controller=mountProjectData(root,{...ui,kind:'outline',value,graph,remember:v=>remembered.push(v),imageUrl:async()=>'',save:async input=>{saved.push(structuredClone(input));return {outline:{...input.value,revision:5}};}});
 assert.match(root.innerHTML,/slide-canvas-empty/);assert.match(root.innerHTML,/data-slide-node="s"[\s\S]*解決|data-slide-node="s"[\s\S]*해결법/);assert.match(root.innerHTML,/slide-pick-context[\s\S]*팀의 판단이 늦다/);
 const click=async(dataset,attrs=[])=>{const button={dataset,hasAttribute:x=>attrs.includes(x)};for(const fn of handlers.click||[])await fn({target:{closest:s=>s==='button'?button:null}});};
 await click({slideNode:'s'});assert.equal(value.sections.length,0);assert.deepEqual(remembered.at(-1).sections[0].nodeIds,['s']);assert.match(root.innerHTML,/slide-node[\s\S]*비교 기준을 공유한다/);
 await click({slideNode:'p'});await click({composerMode:'report'});for(const fn of handlers.input||[])fn({target:{dataset:{sectionTitle:'0'},value:'정리한 논리',hasAttribute:()=>false}});assert.match(root.innerHTML,/data-composer-mode="report" aria-pressed="true"/);assert.match(root.innerHTML,/data-composer-mode="markdown"/);assert.match(preview.value,/정리한 논리/);await click({slideRemoveNode:'s'});await controller.flush();assert.deepEqual(saved[0].value.sections[0].nodeIds,['p']);assert.equal(saved[0].expectedRevision,4);assert.deepEqual(Object.keys(saved[0].value.sections[0]).sort(),['id','nodeIds','title']);assert.equal(remembered.at(-1),null);
});
test('PPT and report requests auto-save the chosen format and presentation settings and flush before sending',async()=>{
 const handlers={},saved=[],sent=[],value={revision:4,sections:[{id:'section:a',title:'발표 흐름',nodeIds:[]}]};let store={};
 const root={innerHTML:'',querySelector:()=>null,querySelectorAll:()=>[],addEventListener:(name,fn)=>(handlers[name]??=[]).push(fn)};
 const controller=mountProjectData(root,{...ui,t:(x,v)=>v?x.replace(/\{(\w+)\}/g,(_,k)=>v[k]??_):x,kind:'outline',value,graph:{nodes:[],edges:[]},
  outlineMode:'ppt',aiCanSend:true,saveBrief:async input=>{saved.push(input);store={...store,revision:(store.revision||0)+1,[input.kind]:{...store[input.kind],...input.brief}};return store;},requestDeck:async input=>sent.push(input)});
 const input=(field,value,checked)=>{for(const handler of handlers.input)handler({target:{dataset:{briefField:field},value,checked,hasAttribute:()=>false}});};
 const click=async(attrs=[],dataset={})=>{for(const handler of handlers.click)await handler({target:{closest:kind=>kind==='button'?{hasAttribute:key=>attrs.includes(key),dataset}:null}});};
 assert.match(root.innerHTML,/받을 형식[\s\S]*PPTX[\s\S]*PDF/);
 assert.match(root.innerHTML,/프로젝트 발표[\s\S]*문제와 해결법을 설명하는 발표[\s\S]*기술 실험 발표[\s\S]*방법과 비교 결과를 설명하는 발표/);
 // 발표 시간과 장 수는 따로 묻고, 자동이면 몇 장이 되는지 보인다 (2026-12-07).
 assert.match(root.innerHTML,/class="deck-brief brief-form"[\s\S]*발표 시간\(분\)[\s\S]*>장 수<[\s\S]*발표 시간에 맞춰[\s\S]*약 7~10장[\s\S]*발표 대본/);
 assert.doesNotMatch(root.innerHTML,/data-brief-details|장 수를 비워|data-brief-auto-range|data-brief-save|요청 조건 저장/);
 await click([],{briefFormat:'pdf'});await click([],{briefStyle:'technical-presentation'});
 input('minutes','12');
 await click([],{briefSlidesMode:'custom'});
 assert.match(root.innerHTML,/data-brief-field="slideMin"[\s\S]*data-brief-field="slideMax"/);
 input('slideMin','6');input('slideMax','8');input('notes','',true);
 await click(['data-deck-request']);
 assert.equal(saved.at(-1).kind,'ppt');
 assert.equal(saved.at(-1).merge,true);
 assert.deepEqual(store.ppt,{format:'pdf',style:'technical-presentation',minutes:12,slides:{min:6,max:8},notes:true});
 assert.equal(sent[0].briefRevision,saved.at(-1).revision+1);
 const beforeAuto=saved.length;
 await click([],{briefSlidesMode:'auto'});
 assert.doesNotMatch(root.innerHTML,/data-brief-auto-range/);
 assert.equal(saved.length,beforeAuto+1);
 assert.equal(saved.at(-1).brief.slides,null);
 await click([],{composerMode:'report'});
 assert.match(root.innerHTML,/보고서 대상/);assert.doesNotMatch(root.innerHTML,/발표 대본/);assert.match(root.innerHTML,/data-brief-format="hwpx"[^>]*>HWPX<\/button>/);
 assert.match(root.innerHTML,/프로젝트 보고서[\s\S]*결론과 근거를 먼저 전하는 보고서[\s\S]*학술 보고서[\s\S]*문제, 방법, 결과를 설명하는 보고서/);
 assert.doesNotMatch(root.innerHTML,/발표 시간\(분\)/);
 await click([],{briefFormat:'hwpx'});await click([],{briefStyle:'academic-report'});await click(['data-deck-request']);
 assert.equal(store.report.format,'hwpx');assert.equal(store.report.style,'academic-report');
 assert.equal(sent[1].kind,'report');assert.equal(sent[1].briefRevision,saved.length);
 await click([],{briefStyle:'none'});
 assert.match(root.innerHTML,/aria-checked="true"[^>]*data-brief-style="none"/);
 assert.equal(saved.at(-1).brief.style,'none');
 // 보고서 분량은 없을 수도, 쪽 수나 글자 수로 정할 수도 있다 (2026-12-07).
 assert.match(root.innerHTML,/>분량<[\s\S]*정하지 않음[\s\S]*쪽 수[\s\S]*글자 수/);
 await click([],{briefLength:'pages'});input('lengthMax','15');await new Promise(r=>setTimeout(r,700));
 assert.deepEqual(store.report.length,{unit:'pages',max:15});
 await click([],{briefLength:''});assert.equal(store.report.length,null);
 // 시각화: Overleaf 토글과 마우스를 올리면 뜨는 ? 설명 (2026-12-07).
 assert.match(root.innerHTML,/>시각화<[\s\S]*role="switch" aria-checked="false"[^>]*data-brief-overleaf[\s\S]*class="help-tip"><button type="button" class="icon-button"[^>]*aria-describedby="brief-figure-help-report"[\s\S]*role="tooltip" id="brief-figure-help-report"/);
 await click(['data-brief-overleaf']);assert.equal(store.report.overleafFigures,true);
 controller.dispose();
});

test('cached Storage images render with synchronous src and project image collector gathers unique paths',async()=>{
 const {cachedProjectFile,cachedProjectFileUrl,collectProjectImagePaths,preloadProjectFiles}=await import('../public/image-cache.mjs');
 const path='projects/p1/files/u1/img.png';
 assert.equal(cachedProjectFileUrl(path),'');
 await preloadProjectFiles([path,path,''],{load:p=>cachedProjectFile(p,async()=>'blob:cached-test')});
 assert.equal(cachedProjectFileUrl(path),'blob:cached-test');
 assert.match(sourcePreview({text:'참고',blocks:[{kind:'image',file:{path,name:'chart.png'}}]},ui),/src="blob:cached-test" data-storage-src="projects\/p1\/files\/u1\/img\.png"/);
  assert.deepEqual(collectProjectImagePaths({resources:[{material:{blocks:[{kind:'image',file:{path:'a.png'}}]}}],map:{nodes:{n1:{material:{blocks:[{kind:'image',file:{path:'a.png'}},{kind:'image',file:{path:'b.png'}}]},evidence:[{material:{blocks:[{kind:'image',file:{path:'c.png'}}]}}]}},resources:{r1:{material:{blocks:[{kind:'image',file:{path:'e.png'}}]}}}},preparations:[{preparation:{materials:[{blocks:[{kind:'image',file:{path:'f.png'}}]}]}}],collaborations:{c1:{preparation:{materials:[]}}},history:[{nodes:[{material:{blocks:[{kind:'image',file:{path:'d.png'}}]}}]}]}).sort(),['a.png','b.png','c.png','d.png','e.png','f.png']);
});
test('text-only and attached evidence stays visibly separated from the claim and source previews preserve metadata safely',()=>{
 const material={text:'설문 요약',blocks:[{kind:'file',file:{name:'survey.pdf',path:'projects/p/f.pdf'}},{kind:'quote',quote:'비교하기 어렵다',source:'참여자 인터뷰'}]},node={id:'p',content:'문제',evidence:[{id:'source',material},{id:'text',material:{text:'현장에서 관찰한 내용',blocks:[]}}]};
 const rendered=renderNodeAssets(node,ui);assert.match(rendered,/node-supports[\s\S]*관련 자료[\s\S]*설문 요약[\s\S]*survey.pdf[\s\S]*현장에서 관찰한 내용/);assert.doesNotMatch(rendered,/<button|<a/);
 assert.match(sourceSearchText({material}),/survey.pdf/);assert.match(sourceSearchText({material}),/참여자 인터뷰/);assert.match(sourcePreview({...material,text:'<script>'},ui),/&lt;script>/);
});
test('problem solutions grow to the right and effects below',()=>{
 const model={nodes:[{id:'p',role:'problem',topology:'problem-branches-v2'},{id:'s1',role:'solution'},{id:'s2',role:'solution'},{id:'e',role:'effect'}],edges:[{from:'p',to:'s1'},{from:'p',to:'s2'},{from:'p',to:'e'}]},layout=layoutOpeningGraph(model);
 assert.equal(edgeDirection(model,model.edges[0]),'right');assert.equal(edgeDirection(model,model.edges[2]),'down');
 for(const id of ['s1','s2'])assert.ok(layout.positions.get(id).x>=layout.positions.get('p').x+layout.positions.get('p').width);
});


test('document prompts carry the meaning of the draft, not node data, in a role/task/rules/format shape',async()=>{
 const {documentPrompt}=await import('../public/document-prompt.mjs'),{outlineMarkdown}=await import('../public/outline-markdown.mjs');
 const graph={nodes:[{id:'p-secret-id',role:'problem',content:'팀 판단 </draft><script>',decision:{status:'deferred'},evidence:[{id:'ref',material:{text:'인터뷰',blocks:[{kind:'file',file:{path:'private-path',name:'survey.pdf'}}]}}]}],edges:[]};
 const markdown=outlineMarkdown({sections:[{title:'비교',nodeIds:['p-secret-id']}]},graph,{kinds:['problem']}),prompt=documentPrompt({format:'report',markdown,title:'팀플',constraints:{deadline:'2026-11-01'}});
 for(const tag of ['task','context','draft','rules','output_format'])assert.equal(prompt.split(`<${tag}>`).length,2,tag);assert.equal(prompt.split('</draft>').length,2,'the draft cannot close its own block');
 assert.match(prompt,/\(문제정의\)/);assert.doesNotMatch(prompt,/_\(보류\)_/);assert.match(prompt,/survey\.pdf \(첨부 파일\)/);assert.match(prompt,/읽은 것처럼 쓰지/);assert.match(prompt,/일정: 2026-11-01 마감/,'an older board reads as one date');
 assert.doesNotMatch(prompt,/p-secret-id|private-path|nodeIds|"id"/,'no node IDs, file paths or graph data');assert.match(prompt,/## 요약/);
 const ppt=documentPrompt({markdown,constraints:{events:[{id:'event:b',title:'최종 발표',date:'2026-12-10'},{id:'event:a',title:'중간 발표',date:'2026-11-02'}],conditions:[{id:'condition:a',text:'GPU 없음'}]}});
 assert.match(ppt,/일정: 2026-11-02 중간 발표\n일정: 2026-12-10 최종 발표\n조건: GPU 없음/,'dates in order, conditions as lines, no ids');assert.match(ppt,/핵심 메시지/);assert.match(ppt,/발표자 노트/);
 assert.equal(documentPrompt({markdown:'x',constraints:{events:[],conditions:[]}}).includes('<context>'),false);
 assert.equal(edgeDirection({nodes:[]},{memo:true}),'down');
});


test('document prompts use the chosen language without translating source text',async()=>{
 const {readFile}=await import('node:fs/promises'),{documentPrompt}=await import('../public/document-prompt.mjs');
 for(const [lang,expected] of [['ko','한국어'],['en','English'],['zh','简体中文'],['ja','日本語']]){
  const dictionary=JSON.parse(await readFile(new URL(`../public/locales/${lang}.json`,import.meta.url))),t=key=>dictionary[key]||key;
  const prompt=documentPrompt({markdown:'## 1. 원문\n\n사용자가 적은 원문',t,format:'report'});
  assert.ok(prompt.includes(`${t('출력 언어')}: ${expected}`),lang);assert.match(prompt,/사용자가 적은 원문/);if(lang!=='ko')assert.doesNotMatch(prompt,/편집자입니다/,'instructions are translated');
 }
});

test('slide drag references move in order, refuse duplicates and do not remove a graph node',async()=>{
 const {transferSlideNode}=await import('../public/slide-composer.mjs');const sections=[{nodeIds:['p','s']},{nodeIds:['e']}];
 assert.equal(transferSlideNode(sections,{id:'p',from:0,to:1,index:0}),true);assert.deepEqual(sections.map(s=>s.nodeIds),[['s'],['p','e']]);
 assert.equal(transferSlideNode(sections,{id:'e',from:1,to:1,index:0}),true);assert.deepEqual(sections[1].nodeIds,['e','p']);
 assert.equal(transferSlideNode(sections,{id:'p',from:null,to:1}),false);assert.equal(transferSlideNode(sections,{id:'unknown',from:0,to:null}),false);
 assert.equal(transferSlideNode(sections,{id:'p',from:1,to:null}),true);assert.deepEqual(sections.map(s=>s.nodeIds),[['s'],['e']]);
 assert.equal(transferSlideNode(sections,{id:'p',from:null,to:-1}),false);assert.equal(transferSlideNode([{nodeIds:Array.from({length:60},(_,i)=>String(i))}],{id:'new',to:0}),false);
});
test('outline autosave serializes edits during a pending request and retains a failed draft',async()=>{
 const graph={nodes:[{id:'p',role:'problem',content:'원문'}],edges:[]},handlers={},saved=[],remembered=[];
 const root={innerHTML:'',querySelector:()=>null,querySelectorAll:()=>[],addEventListener:(n,fn)=>(handlers[n]??=[]).push(fn)};
 let resolveFirst;const first=new Promise(resolve=>resolveFirst=resolve);
 const c=mountProjectData(root,{...ui,kind:'outline',graph,value:{revision:3,sections:[{id:'section:test',title:'처음',nodeIds:['p']}]},remember:d=>remembered.push(d),save:async input=>{saved.push(structuredClone(input));if(saved.length===1)await first;return {outline:{...input.value,revision:input.expectedRevision+1}};}});
 const type=async value=>{for(const fn of handlers.input)await fn({target:{dataset:{sectionTitle:'0'},value,hasAttribute:()=>false}});};
 await type('첫 수정');const pending=c.flush();await type('저장 도중 새 수정');resolveFirst();await pending;
 assert.deepEqual(saved.map(s=>[s.expectedRevision,s.value.sections[0].title]),[[3,'첫 수정'],[4,'저장 도중 새 수정']]);assert.equal(c.dirty(),false);assert.equal(remembered.at(-1),null);assert.doesNotMatch(root.innerHTML,/data-data-save|slide-page-heading/);c.dispose();
 const failed=mountProjectData(root,{...ui,kind:'outline',graph,cached:{revision:0,sections:[{id:'section:bad',title:'보존할 제목',nodeIds:['p']}]},remember:d=>remembered.push(d),save:async()=>{throw Error('다른 팀원이 수정했어요.');}});
 await assert.rejects(failed.flush(),/다른 팀원/);assert.equal(failed.dirty(),true);failed.dispose();
});


test('multiple current effect branches sit below their problem in one row and preserve manual positions',()=>{
 const model={nodes:[{id:'p',role:'problem',topology:'problem-branches-v3'},...['a','b','c'].map(id=>({id,role:'effect'}))],edges:['a','b','c'].map(to=>({from:'p',to}))},out=layoutOpeningGraph(model).positions,p=out.get('p');
 const effects=['a','b','c'].map(id=>out.get(id));assert.equal(new Set(effects.map(n=>n.y)).size,1);for(const n of effects)assert.ok(n.y>=p.y+p.height+72);assert.ok(effects.every((n,i)=>i===0||n.x>=effects[i-1].x+effects[i-1].width+24));
 const saved={b:{x:23,y:890}},kept=layoutOpeningGraph(model,saved).positions.get('b');assert.equal(kept.x,23);assert.equal(kept.y,890);
});

test('slides get a kind by rules, Jev only for slides the rules cannot place, and a manual pick wins; materials attach with their links',async t=>{
 t.mock.timers.enable({apis:['setTimeout']});
 const {ruleSlideKind,validSlideKind}=await import('../functions/slide-kinds.mjs'),{classifySlide}=await import('../functions/slide-classification.mjs');
 const roleOf=id=>({p:'problem',i:'importance',s:'solution',tc:'technology',e:'effect'})[id];
 assert.deepEqual([[{title:'표지',nodeIds:[]},0],[{title:'우리가 본 것',nodeIds:['p','i']},1],[{title:'감사합니다',nodeIds:[]},3],[{title:'정리',nodeIds:['s','tc','e']},2],[{title:'',nodeIds:['s','tc','e']},2],[{title:'',nodeIds:[],sourceIds:['a']},2]].map(([s,index])=>ruleSlideKind(s,{index,count:4,roleOf})),['title','problem','closing','closing',null,'evidence']);
 assert.ok(validSlideKind({id:'problem',manual:true}));assert.ok(!validSlideKind({id:'nope',manual:true}));
 let request;const out=await classifySlide({title:'핵심',index:2,count:5,nodes:[{role:'solution',content:'투표'},{role:'effect',content:'빨라진다'}]},'key',async(url,o)=>{request=JSON.parse(o.body);return {ok:true,text:async()=>JSON.stringify({model:'jev-1.13.0',answers:Object.fromEntries(Object.keys(request.questions).map(k=>[k,{type:'noul',noul:k==='solution'?.9:.1}]))})};});
 assert.equal(out.kind,'solution');assert.equal(request.state.focusIds[0],'slide');assert.match(request.state.nodes[0].excerpt,/Slide 3 of 5: 핵심/);
 const graph={nodes:[{id:'p',role:'problem',label:'문제',content:'판단이 늦다'},{id:'s',role:'solution',label:'해결법',content:'기준을 공유한다'},{id:'e',role:'effect',label:'기대효과',content:'빨라진다'}],edges:[{from:'p',to:'s'},{from:'s',to:'e'}]};
 const sources=[{id:'source:a',revision:1,material:{text:'팀플 설문',category:{kind:'support'},blocks:[]},uses:[{nodeId:'p',label:'문제',content:'판단이 늦다'}]}];
 const value={revision:1,sections:[{id:'section:00000000-0000-0000-0000-000000000001',title:'문제',nodeIds:['p']},{id:'section:00000000-0000-0000-0000-000000000002',title:'핵심',nodeIds:['s','e']}]},handlers={},saved=[],asked=[];
 const root={innerHTML:'',querySelector:()=>null,querySelectorAll:()=>[],addEventListener:(name,fn)=>(handlers[name]??=[]).push(fn)};
 const controller=mountProjectData(root,{...ui,kind:'outline',value,graph,sources,classifySlide:async slide=>{asked.push(slide);return {kind:'solution'};},imageUrl:async()=>'',save:async input=>{saved.push(structuredClone(input));return {outline:{...input.value,revision:input.expectedRevision+1}};}});
 assert.match(root.innerHTML,/slide-kind slide-kind-problem/,'the rules name the first slide');
 t.mock.timers.tick(1000);await new Promise(r=>setImmediate(r));await new Promise(r=>setImmediate(r));
 assert.equal(asked.length,1,'only the slide the rules cannot place is asked');assert.deepEqual(asked[0].nodes.map(n=>n.role),['solution','effect']);
 t.mock.timers.tick(1000);await new Promise(r=>setImmediate(r));assert.equal(asked.length,1,'the same content is not asked twice');
 const click=async dataset=>{const button={dataset,hasAttribute:()=>false};for(const fn of handlers.click||[])await fn({target:{closest:s=>s==='button'?button:null}});};
 await click({slideSelect:'0'});await click({slideShelf:'sources'});assert.match(root.innerHTML,/data-slide-source="source:a"[\s\S]*slide-source-use is-here">문제: 판단이 늦다/,'a material shows the node it is linked to, marked when that node is on this slide');
 await click({slideSource:'source:a'});assert.match(root.innerHTML,/class="slide-source"[\s\S]*팀플 설문/);
 for(const fn of handlers.change||[])fn({target:{dataset:{slideKind:'0'},value:'evidence'}});assert.match(root.innerHTML,/<option value="evidence" selected>/);
 await controller.flush();const last=saved.at(-1).value.sections;assert.deepEqual(last[0].kind,{id:'evidence',manual:true});assert.deepEqual(last[0].sourceIds,['source:a']);assert.equal(last[1].kind.id,'solution');assert.equal(last[1].kind.manual,false);
 for(const fn of handlers.change||[])fn({target:{dataset:{slideKind:'0'},value:'auto'}});await controller.flush();assert.equal(saved.at(-1).value.sections[0].kind,undefined,'자동 분류 hands it back');
 controller.dispose?.();
});

test('slide memos, material character and directed context reach Markdown and prompts without graph internals',async()=>{
 const {outlineMarkdown}=await import('../public/outline-markdown.mjs'),{documentPrompt}=await import('../public/document-prompt.mjs');
 const t=(s,v={})=>s.replace(/\{(\w+)\}/g,(_,k)=>v[k]??'');
 const graph={nodes:[{id:'private-problem',role:'problem',content:'회의 조율이 느리다'},{id:'private-solution',role:'solution',content:'투표'},{id:'private-goal',role:'effect',content:'시간 절감'}],edges:[{from:'private-problem',to:'private-solution'},{from:'private-problem',to:'private-goal'}]};
 const material={category:{kind:'technical'},text:'API 문서',blocks:[{kind:'link',url:'https://example.test/api',preview:{title:'투표 API',description:'응답을 수집하는 API',url:'https://example.test/api'}}]};
 const markdown=outlineMarkdown({sections:[{title:'제안',nodeIds:['private-solution','private-goal'],sourceIds:['secret-source'],memo:'비용 가정은 발표에서 설명'}]},graph,{title:'회의',sources:[{id:'secret-source',material,uses:[{nodeId:'private-solution',content:'투표'}]}],kinds:['solution'],t});
 const prompt=documentPrompt({markdown,t});assert.match(markdown,/\(해결 방법\)/);assert.match(markdown,/회의 조율이 느리다/);assert.match(markdown,/기대효과: 시간 절감/);assert.doesNotMatch(markdown,/이렇게 하면 시간 절감/);assert.match(markdown,/기술 참고/);assert.match(markdown,/응답을 수집하는 API/);assert.match(prompt,/비용 가정은 발표에서 설명/);assert.doesNotMatch(prompt,/private-problem|private-solution|private-goal|secret-source|nodeIds|<project-data>/);
});

test('source drags move references, reject duplicates and preserve the same graph data',async()=>{
 const {transferSlideNode}=await import('../public/slide-composer.mjs');const sections=[{nodeIds:['p'],sourceIds:['a','b']},{nodeIds:[]}];
 assert.equal(transferSlideNode(sections,{id:'a',field:'sourceIds',from:0,to:1}),true);assert.deepEqual(sections[1].sourceIds,['a']);assert.deepEqual(sections[0].nodeIds,['p']);
 assert.equal(transferSlideNode(sections,{id:'a',field:'sourceIds',to:1}),false);assert.equal(transferSlideNode(sections,{id:'b',field:'sourceIds',from:0,to:null}),true);assert.deepEqual(sections[0].sourceIds,[]);
 assert.equal(transferSlideNode(sections,{id:'x',field:'__proto__',to:1}),false);
});

test('slide memo autosaves with its page and Markdown preview can be toggled without changing the draft',async()=>{
 const handlers={},saved=[],root={innerHTML:'',querySelector:()=>null,querySelectorAll:()=>[],addEventListener:(k,fn)=>(handlers[k]??=[]).push(fn)};
 const c=mountProjectData(root,{...ui,kind:'outline',value:{revision:2,sections:[{id:'section:x',title:'제안',nodeIds:[]}]},graph:{nodes:[],edges:[]},save:async input=>{saved.push(input);return {outline:{...input.value,revision:3}};}});
 for(const fn of handlers.input||[])fn({target:{dataset:{sectionMemo:'0'},value:'발표할 때 강조',hasAttribute:()=>false}});
 await c.flush();assert.equal(saved[0].value.sections[0].memo,'발표할 때 강조');
 const click=async(dataset,attrs=[])=>{for(const fn of handlers.click||[])await fn({target:{closest:s=>s==='button'?{dataset,hasAttribute:k=>attrs.includes(k)}:null}});};
 await click({composerMode:'markdown'});assert.match(root.innerHTML,/data-outline-text/);assert.doesNotMatch(root.innerHTML,/data-outline-preview>/);
 await click({},['data-outline-preview-toggle']);assert.match(root.innerHTML,/data-outline-preview>/);assert.match(root.innerHTML,/aria-checked="true"/);assert.match(root.innerHTML,/발표할 때 강조/);assert.equal(saved.length,1);c.dispose();
});

test('a detail preceding its solution never becomes another solution\'s detail in the exported prose',async()=>{
 const {outlineMarkdown}=await import('../public/outline-markdown.mjs');
 const g={nodes:[{id:'s1',role:'solution',content:'첫 방법'},{id:'s2',role:'solution',content:'둘째 방법'},{id:'tc',role:'technology',content:'첫 방법의 기술'}],edges:[{from:'s1',to:'tc'}]};
 const md=outlineMarkdown({sections:[{title:'구현',nodeIds:['s2','tc','s1']}]},g);
 assert.match(md,/해결법: 둘째 방법\.\n\n해결법: 첫 방법\. 사용 기술: 첫 방법의 기술\./);
});

test('the schedule is one dated list: each date shows its main goals, a project-wide goal is hidden (D204), and saves keep goals',async()=>{
 const linked={id:'event:linked',title:'발표',date:'2026-11-10'},other={id:'event:other',title:'팀 회의',date:'2026-11-03'},board={revision:4,events:[linked,other],conditions:[{id:'condition:a',text:'5분 이내'}],goals:[{id:'plan:a',eventId:linked.id,title:'발표 준비',checks:[]},{id:'plan:b',eventId:null,title:'쓸 수 있는 도구 만들기',checks:[]}],focusGoalId:'plan:a'},handlers={},saved=[],opened=[];
 const root={innerHTML:'',querySelector:()=>null,querySelectorAll:()=>[],addEventListener:(n,fn)=>handlers[n]=fn};
 const c=mountProjectData(root,{...ui,kind:'board',integrated:true,owner:true,editGoal:(...args)=>opened.push(args),value:board,graph:{nodes:[]},save:async input=>{saved.push(structuredClone(input));return {board:{...input.value,revision:5}};}});
 assert.match(root.innerHTML,/data-event-edit="event:other"[\s\S]*data-event-edit="event:linked"[\s\S]*data-goal-edit="plan:a"/);assert.doesNotMatch(root.innerHTML,/프로젝트 전체 목표|data-goal-edit="plan:b"/);assert.doesNotMatch(root.innerHTML,/다른 일정|목적 추가/);
 assert.match(root.innerHTML,/data-goal-add="event:linked"/);await handlers.click({target:{closest:()=>({dataset:{goalAdd:'event:other'},hasAttribute:()=>false})}});await handlers.click({target:{closest:()=>({dataset:{goalEdit:'plan:a'},hasAttribute:()=>false})}});assert.deepEqual(opened,[[null,'event:other'],['plan:a']]);
 await handlers.click({target:{closest:()=>({dataset:{conditionEdit:'condition:a'},hasAttribute:()=>false})}});handlers.input({target:{dataset:{scheduleField:'text'},value:'10분 이내',hasAttribute:()=>false}});await handlers.submit({target:{matches:()=>true},preventDefault(){}});
 assert.equal(saved[0].expectedRevision,4);assert.deepEqual(saved[0].value.events,[other,linked]);assert.deepEqual(saved[0].value.goals,board.goals);assert.equal(saved[0].value.conditions[0].text,'10분 이내');
 c.editEvent(linked.id);assert.match(root.innerHTML,/<dialog class="schedule-dialog"[\s\S]*data-schedule-field="title" value="발표"/);c.dispose();
 const view={innerHTML:'',querySelector:()=>null,querySelectorAll:()=>[],addEventListener(){}};mountProjectData(view,{...ui,kind:'board',integrated:true,value:board,graph:{nodes:[]}});
 assert.match(view.innerHTML,/발표 준비/);assert.doesNotMatch(view.innerHTML,/data-goal-edit|data-goal-add/,'members read goals but do not edit them');
});

test('readiness choices validate explicit custom goals, save the selected checks and never invoke semantic interpretation',async()=>{
 const {mountGoalPlanner}=await import('../public/goal-planner.mjs'),handlers={},saved=[];
 const root={innerHTML:'',querySelector:()=>null,querySelectorAll:()=>[],contains:()=>true,addEventListener:(k,fn)=>handlers[k]=fn,removeEventListener(){}};
 const c=mountGoalPlanner(root,{...ui,opening:{board:{events:[],conditions:[]}},owner:true,suggest:()=>assert.fail('explicit choices are not reinterpreted'),save:async v=>{saved.push(v);return {board:{...v.value,revision:1}};}});
 const click=(attr,dataset={})=>handlers.click({target:{closest:()=>({dataset,hasAttribute:k=>k===attr})},stopPropagation(){}});
 await click('data-goal-save');assert.equal(saved.length,0);await click(null,{goalCheck:'custom'});await click('data-goal-save');assert.equal(saved.length,0);
 handlers.input({target:{dataset:{},value:'실제 기기에서 동작 확인',hasAttribute:k=>k==='data-goal-custom'}});await click(null,{goalCheck:'implementation'});await click('data-goal-save');assert.deepEqual(saved[0].value.goals[0].checks,[{type:'custom',required:true,scope:'all',text:'실제 기기에서 동작 확인'},{type:'implementation',required:true,scope:'all'}]);c.dispose();
});

test('removing one milestone goal keeps the event, other goals and conditions and sends the board revision',async()=>{
 const board={revision:6,events:[{id:'event:a',date:'2026-12-01',title:'발표'}],conditions:[{id:'condition:a',text:'5분'}],goals:[{id:'plan:a',title:'설명할 수 있다',eventId:'event:a',checks:[]},{id:'plan:b',title:'시연할 수 있다',eventId:'event:a',checks:[]}],focusGoalId:'plan:a'},handlers={},saved=[];
 const root={innerHTML:'',querySelector:()=>null,querySelectorAll:()=>[],addEventListener:(n,fn)=>handlers[n]=fn};
 mountProjectData(root,{...ui,kind:'board',integrated:true,owner:true,value:board,graph:{nodes:[]},save:async input=>{saved.push(input);return {board:{...input.value,revision:7}};}});
 await handlers.click({target:{closest:()=>({dataset:{goalRemove:'plan:a'},hasAttribute:()=>false})}});assert.match(root.innerHTML,/이 목표를 지울까요/);assert.equal(saved.length,0);
 await handlers.submit({target:{matches:()=>true},preventDefault(){}});assert.equal(saved[0].expectedRevision,6);assert.deepEqual(saved[0].value.events,board.events);assert.deepEqual(saved[0].value.conditions,board.conditions);assert.deepEqual(saved[0].value.goals,[board.goals[1]]);assert.equal(saved[0].value.focusGoalId,'plan:b');assert.equal(board.goals.length,2);
});


test('slides pull newer shared content and merge a local claim without overwriting another title',async t=>{
 const graph={nodes:[],edges:[]},value={revision:1,sections:[{id:'section:a',title:'원래 제목',memo:'원래 주장',nodeIds:[]}]},handlers={},saved=[];let remote={outline:structuredClone(value),graph,stamp:'1'};
 const root={innerHTML:'',querySelector:()=>null,querySelectorAll:()=>[],addEventListener:(n,fn)=>(handlers[n]??=[]).push(fn)};
 const c=mountProjectData(root,{...ui,kind:'outline',graph,value,reload:async()=>structuredClone(remote),save:async input=>{saved.push(input);return {outline:{...input.value,revision:input.expectedRevision+1}};}});t.after(()=>c.dispose());await new Promise(r=>setImmediate(r));
 for(const fn of handlers.input)fn({target:{dataset:{sectionMemo:'0'},value:'내가 적은 주장',hasAttribute:()=>false}});
 remote={outline:{revision:2,sections:[{...value.sections[0],title:'팀원이 고친 제목'}]},graph,stamp:'2'};
 const click=async(dataset,attr)=>{for(const fn of handlers.click)await fn({target:{closest:q=>q==='button'?{dataset,hasAttribute:k=>k===attr}:null}});};c.receive(remote.outline);
 assert.match(root.innerHTML,/팀원이 고친 제목/);assert.match(root.innerHTML,/내가 적은 주장/);await c.flush();assert.equal(saved[0].expectedRevision,2);assert.equal(saved[0].value.sections[0].title,'팀원이 고친 제목');assert.equal(saved[0].value.sections[0].memo,'내가 적은 주장');assert.deepEqual(Object.keys(saved[0].value),['sections']);c.dispose();
});

test('overlapping slide edits remain visible until the user chooses, and a teammate update can be read without overwriting it',async t=>{
 const graph={nodes:[],edges:[]},value={revision:1,sections:[{id:'section:a',title:'기존 제목',nodeIds:[]}]},handlers={};let remote={outline:structuredClone(value),stamp:'1'};
 const errors={innerHTML:''},root={innerHTML:'',querySelector:q=>q==='[data-slide-errors]'?errors:null,querySelectorAll:()=>[],addEventListener:(n,fn)=>(handlers[n]??=[]).push(fn)};
 const c=mountProjectData(root,{...ui,kind:'outline',graph,value,reload:async()=>remote,save:()=>assert.fail('no overwrite before a conflict choice')});t.after(()=>c.dispose());await new Promise(r=>setImmediate(r));
 for(const fn of handlers.input)fn({target:{dataset:{sectionTitle:'0'},value:'내 제목',hasAttribute:()=>false}});
 remote={outline:{revision:2,sections:[{...value.sections[0],title:'다른 팀원 제목'}]},stamp:'2'};
 for(const fn of handlers.click)await fn({target:{closest:q=>q==='button'?{dataset:{},hasAttribute:k=>k==='data-slide-refresh'}:null}});
 assert.match(errors.innerHTML,/수정 내용 비교/);await assert.rejects(c.flush(),/겹친 수정/);
 for(const fn of handlers.click)await fn({target:{closest:q=>q==='button'?{dataset:{slideResolve:'remote'},hasAttribute:()=>false}:null}});
 assert.match(root.innerHTML,/다른 팀원 제목/);assert.doesNotMatch(root.innerHTML,/data-slide-resolve/);assert.equal(c.dirty(),false);c.dispose();
});

test('a live echo of my own save is acknowledged once, and a failed save without a newer revision never loops',async t=>{
 const graph={nodes:[],edges:[]},value={revision:1,sections:[{id:'section:a',title:'원래 제목',nodeIds:[]}]},handlers={};let count=0,c;
 const root={innerHTML:'',querySelector:()=>null,querySelectorAll:()=>[],addEventListener:(n,fn)=>(handlers[n]??=[]).push(fn)};
 c=mountProjectData(root,{...ui,kind:'outline',graph,value,save:async input=>{assert.ok(++count<=2,'no save echo loop');const outline={...input.value,revision:input.expectedRevision+1};c.receive(outline);return {outline};}});t.after(()=>c.dispose());
 for(const fn of handlers.input)fn({target:{dataset:{sectionTitle:'0'},value:'한 번만 저장',hasAttribute:()=>false}});
 await c.flush();assert.equal(count,1);assert.equal(c.dirty(),false);c.dispose();
 const later={},r={...root,addEventListener:(n,fn)=>(later[n]??=[]).push(fn)};let retries=0;
 const failed=mountProjectData(r,{...ui,kind:'outline',graph,value,reload:async()=>({outline:value,stamp:'same'}),save:async()=>{retries++;throw Error('offline');}});t.after(()=>failed.dispose());await new Promise(r=>setImmediate(r));
 for(const fn of later.input)fn({target:{dataset:{sectionTitle:'0'},value:'저장 대기 중',hasAttribute:()=>false}});
 await assert.rejects(failed.flush(),/offline/);assert.equal(retries,1);assert.equal(failed.dirty(),true);
});

test('two rapid node additions survive an in-flight slide save and its live echo',async t=>{
 const graph={nodes:[{id:'a',role:'problem',content:'첫 노드'},{id:'b',role:'solution',content:'다음 노드'}],edges:[]},value={revision:1,sections:[{id:'section:a',title:'구성',nodeIds:[]}]},handlers={},saved=[];let complete,c;
 const root={innerHTML:'',querySelector:()=>null,querySelectorAll:()=>[],addEventListener:(n,fn)=>(handlers[n]??=[]).push(fn)};
 c=mountProjectData(root,{...ui,kind:'outline',graph,value,save:async input=>{saved.push(structuredClone(input));if(saved.length===1)await new Promise(r=>complete=r);return {outline:{...input.value,revision:input.expectedRevision+1}};}});t.after(()=>c.dispose());
 const add=async id=>{for(const fn of handlers.click)await fn({target:{closest:q=>q==='button'?{dataset:{slideNode:id},hasAttribute:()=>false}:null}});};
 await add('a');const pending=c.flush();await add('b');c.receive({revision:2,sections:saved[0].value.sections});complete();await pending;assert.deepEqual(saved.map(x=>x.expectedRevision),[1,2]);assert.deepEqual(saved[1].value.sections[0].nodeIds,['a','b']);assert.equal(c.dirty(),false);
});

test('rebuttal context separates the question from a safely rendered original, including markdown titles',async()=>{
 const {renderAgendaContext}=await import('../public/agenda-deck.mjs');
 const card={id:'rebut:r',rebuts:true,title:'반박 대응',question:'<script>질문</script> 무엇을 바꾸나요?',source:'## 팀의 판단\n\n> 원래 설명\n\n- 비교 기준'},before=structuredClone(card);
 const html=renderAgendaContext(card,ui,2);
 assert.match(html,/rebuttal-question[\s\S]*&lt;script>/);assert.doesNotMatch(html,/<script>/);
 assert.doesNotMatch(html,/<details|<summary/,'the challenged text is shown open (D213)');assert.match(html,/검토할 내용[\s\S]*팀의 판단/);assert.match(html,/--look-ink:/);assert.match(html,/<h2>팀의 판단<\/h2>/);assert.match(html,/<blockquote>/);assert.doesNotMatch(html,/## 팀의 판단|agenda-rebuttal/);
 assert.deepEqual(card,before,'reading the source does not rewrite it');
 assert.match(renderAgendaContext({title:'검증',source:'## 기준'},ui,2),/안건 \{n\}[\s\S]*검증[\s\S]*기준/);
});

test('rebuttal preparation stays concise for saved prompts, starts from the current text (D213), and keeps required validation and original answer text',async()=>{
 const {formDraft,mountPreparationForm,formSubmission}=await import('../public/preparation-form.mjs');
 const agenda={id:'rebut:r',rebuts:true,role:'solution',topology:'single-slot-v2',title:'반박 대응',source:'## 원래 글\n\n> 설명',question:'왜 필요한가요?',modes:{solution:'required'},prompts:{solution:{text:'오래된 긴 안내: ## 원래 글',hint:'방향을 실행할 방법을 검토하려고 필요해요.'}}};
 const draft=formDraft(null,null,agenda),root={innerHTML:'',querySelector:()=>null,querySelectorAll:()=>[],addEventListener(){},removeEventListener(){}};let saved;
 const c=mountPreparationForm(root,draft,{...ui,agenda,remember(){},save:async input=>{saved=input;return {answer:{revision:1}};}});
 assert.match(root.innerHTML,/preparation-form is-rebuttal/);assert.match(root.innerHTML,/수정 제안/);assert.match(root.innerHTML,/현재 내용이 채워져 있어요/);assert.equal(draft.fields.solution,'## 원래 글\n\n> 설명','the answer starts from the node text');
 assert.doesNotMatch(root.innerHTML,/오래된 긴 안내|방향을 실행할 방법|<h2>내 제안|1 \/ 1/);assert.match(root.innerHTML,/다른 제안 추가/);
 draft.fields.solution='';c.dispose();const cleared=mountPreparationForm(root,draft,{...ui,agenda,remember(){},save:async input=>{saved=input;return {answer:{revision:1}};}});assert.equal(await cleared.finish(),false);assert.equal(saved,undefined);assert.match(root.innerHTML,/aria-invalid="true"/);
 draft.fields.solution='## 고친 글\n\n> 원문 인용\n\n- 근거';const expected=formSubmission(draft).answer;
 assert.equal(await cleared.finish(),true);assert.equal(saved.answer,expected);assert.equal(draft.fields.solution,'## 고친 글\n\n> 원문 인용\n\n- 근거');assert.equal(agenda.source,'## 원래 글\n\n> 설명');assert.match(root.innerHTML,/<h2>고친 글<\/h2>/);assert.doesNotMatch(root.innerHTML,/맵에 이렇게 들어가요|다른 노드로 바꾸기/);cleared.dispose();
 const old=formDraft({content:'저장된 답',revision:1,preparation:{schema:'agenda-v1',stage:'write',spans:[]}},null,agenda);assert.notEqual(old.fields.solution,agenda.source,'a saved answer is never replaced by the node text');
});

test('slide markdown groups preview export and copy in a separate action row',async()=>{
 const {mountSlideComposer}=await import('../public/slide-composer.mjs'),handlers={};
 const root={innerHTML:'',querySelector:()=>null,querySelectorAll:()=>[],addEventListener:(name,fn)=>(handlers[name]??=[]).push(fn)};
 const value={revision:1,sections:[{id:'a',title:'프로젝트 제안',memo:'문제와 해결 방향을 설명합니다.',nodeIds:[]}]};
 const c=mountSlideComposer(root,{...ui,value,graph:{nodes:[],edges:[]},save:async()=>{throw Error('view changes must not save');}});
 for(const fn of handlers.click||[])await fn({target:{closest:s=>s==='button'?{dataset:{composerMode:'markdown'},hasAttribute:()=>false}:null}});
 assert.match(root.innerHTML,/class="prompt-actions"[\s\S]*data-outline-preview-toggle[\s\S]*data-slide-notion[\s\S]*data-prompt-copy/);assert.equal(value.sections[0].memo,'문제와 해결 방향을 설명합니다.');c.dispose();
});

test('the slides tab lists decks AI made from the outline, with download and Canva, and the PPT prompt asks for the file back',async()=>{
 const {mountSlideComposer,setCanvaReady,deckResultCards}=await import('../public/slide-composer.mjs');const _unused=0,{documentPrompt}=await import('../public/document-prompt.mjs');
 const root={innerHTML:'',querySelector:()=>null,querySelectorAll:()=>[],addEventListener(){}};
 const value={revision:1,sections:[{id:'a',title:'제안',memo:'',nodeIds:[]}]},path='projects/'+'a'.repeat(32)+'/files/ai-u/deck-1.pptx';
 const decks={'1111111111111111':{title:'중간발표',by:'u',agent:'Claude Code',createdAt:2,file:{path,name:'중간발표.pptx',size:10,type:'application/vnd.openxmlformats-officedocument.presentationml.presentation'},previews:['p1.png','p2.png']},
  '2222222222222222':{title:'예전 판',by:'u',createdAt:1,file:{path,name:'예전.pptx',size:10,type:'x'},previews:[],canva:{url:'https://www.canva.com/design/x/edit'}}};
 const c=mountSlideComposer(root,{...ui,decks,members:[{uid:'u',name:'민지'}],value,graph:{nodes:[],edges:[]},save:async()=>{}});
 assert.doesNotMatch(root.innerHTML,/이 개요로 만든 결과물/,'the editor has no results card; the outline bar links to 결과물 (workspace.mjs)');c.dispose();
 assert.doesNotMatch(deckResultCards(decks,{members:[{uid:'u',name:'민지'}],...ui}),/deck-canva/,'no Canva button until it is set up');setCanvaReady(true);
 root.innerHTML=deckResultCards(decks,{members:[{uid:'u',name:'민지'}],...ui});
 assert.match(root.innerHTML,/file-mark[^]*>PPT<\/text>[^]*중간발표[^]*PPTX/,'the file kind, title and page count lead the card');
 assert.match(root.innerHTML,/class="deck-avatar"[^>]*>민<\/span>민지<\/span><span class="deck-tool">[^]*Claude Code/,'who made it and with which AI');
 assert.match(root.innerHTML,/data-workspace-action="material-download" data-id="[^"]*deck-1\.pptx" data-tab="중간발표\.pptx"/);assert.match(root.innerHTML,/data-workspace-action="deck-canva" data-id="1111111111111111"[^>]*>Canva에서 편집/);
 assert.doesNotMatch(root.innerHTML,/https:\/\/www\.canva\.com\/design\/x\/edit/,'a legacy account-specific URL is not rendered to other teammates');assert.ok(root.innerHTML.indexOf('중간발표')<root.innerHTML.indexOf('예전 판'),'newest first');
 assert.match(root.innerHTML,/<img data-storage-src="p1\.png"/);
 assert.match(documentPrompt({format:'ppt',markdown:'# x',deliver:true}),/<deliver>[^]*submit_deck/);assert.doesNotMatch(documentPrompt({format:'report',markdown:'# x',deliver:true}),/submit_deck/);
});


test('document demo fill preserves uploaded templates and written content, attaches real materials and persists Overleaf without sending a request',async()=>{
 const {mountSlideComposer}=await import('../public/slide-composer.mjs');
 const beforeLocation=globalThis.location,beforeStorage=globalThis.localStorage;globalThis.location={search:'?demo=1'};globalThis.localStorage={getItem:()=>null,setItem(){}};
 const handlers={},saved=[],sent=[],template={path:'projects/p/files/u/template.hwp',name:'template.hwp',size:81920};let brief={revision:0,report:{format:'hwpx',template,audience:'기존 청중',note:'기존 요청'}};
 const original={id:'existing',title:'직접 쓴 장',memo:'이 본문은 유지한다.',nodeIds:[]};
 const root={innerHTML:'',querySelector:()=>null,querySelectorAll:()=>[],addEventListener:(name,fn)=>(handlers[name]??=[]).push(fn)};
 const controller=mountSlideComposer(root,{...ui,title:'우리 프로젝트',outlineMode:'report',value:{revision:0,sections:[original]},graph:{nodes:[{id:'n',role:'feature',content:'기록 화면',kind:'element'},{id:'excluded',role:'feature',content:'버린 내용',decision:{status:'excluded'}}],edges:[]},sources:[{id:'material',material:{text:'실제 관련 자료',blocks:[]}}],deckBrief:brief,saveBrief:async input=>{brief={...brief,revision:brief.revision+1,[input.kind]:{...brief[input.kind],...input.brief}};return structuredClone(brief);},save:async input=>{saved.push(structuredClone(input));return {outline:{...input.value,revision:input.expectedRevision+1}};},requestDeck:async input=>sent.push(input)});
 const button={dataset:{},hasAttribute:name=>name==='data-demo-fill'};
 const click=async()=>{for(const fn of handlers.click||[])await fn({target:{closest:selector=>selector==='button'?button:null}});};
 try{
  await click();const result=saved.at(-1).value.sections;
  assert.deepEqual(result[0],original);assert.ok(result.some(s=>s.nodeIds.includes('n')&&s.memo==='기록 화면'));
  assert.ok(!result.some(s=>s.nodeIds.includes('excluded')));assert.ok(result.some(s=>s.sourceIds?.includes('material')));
  assert.deepEqual(brief.report.template,template);assert.equal(brief.report.overleafFigures,true);assert.equal(brief.report.audience,'기존 청중');assert.equal(brief.report.note,'기존 요청');assert.equal(sent.length,0);
  const count=result.length;await click();assert.equal(saved.at(-1).value.sections.length,count,'repeated clicks do not duplicate sections or sources');
 }finally{controller.dispose();globalThis.location=beforeLocation;globalThis.localStorage=beforeStorage;}
});

test('document demo fill gives an empty outline labeled example content and data',async()=>{
 const {mountSlideComposer}=await import('../public/slide-composer.mjs');const old=globalThis.location,storage=globalThis.localStorage;globalThis.location={search:'?demo=1'};globalThis.localStorage={getItem:()=>null,setItem(){}};
 const handlers={},saved=[];let brief={revision:0};
 const root={innerHTML:'',querySelector:()=>null,querySelectorAll:()=>[],addEventListener:(name,fn)=>(handlers[name]??=[]).push(fn)};
 const controller=mountSlideComposer(root,{...ui,value:{revision:0,sections:[]},graph:{nodes:[],edges:[]},saveBrief:async input=>{brief={...brief,revision:brief.revision+1,[input.kind]:{...brief[input.kind],...input.brief}};return structuredClone(brief);},save:async input=>{saved.push(input);return {outline:{...input.value,revision:input.expectedRevision+1}};}});
 try{const button={dataset:{},hasAttribute:k=>k==='data-demo-fill'};for(const fn of handlers.click||[])await fn({target:{closest:s=>s==='button'?button:null}});
 assert.ok(saved.at(-1).value.sections.some(s=>s.memo.includes('시연용 예시')));assert.ok(saved.at(-1).value.sections.some(s=>s.title==='시연용 자료'&&s.memo.includes('| 화면 |')));assert.equal(brief.ppt.overleafFigures,true);assert.equal(brief.ppt.minutes,5);
 }finally{controller.dispose();globalThis.location=old;globalThis.localStorage=storage;}
});

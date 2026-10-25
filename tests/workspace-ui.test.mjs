import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mountProjectData} from '../public/project-data.mjs';
import {renderNodeAssets,sourcePreview,sourceSearchText} from '../public/preparation-form.mjs';
import {layoutOpeningGraph,edgeDirection} from '../public/workspace-graph.mjs';
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;'),ui={t:x=>x,esc,icon:x=>`<svg data-icon="${x}"></svg>`};

test('slides show roles and related problems, keep references, and save additions/removals without copying graph text',async()=>{
 const graph={nodes:[{id:'p',role:'problem',kind:'element',label:'문제',content:'팀의 판단이 늦다'},{id:'s',role:'solution',kind:'element',label:'해결법',content:'비교 기준을 공유한다'}],edges:[{from:'p',to:'s'}]},value={revision:4,sections:[]},handlers={},remembered=[],saved=[];
 const actions={innerHTML:''},preview={value:''},root={innerHTML:'',querySelector:s=>s==='[data-data-actions]'?actions:s==='[data-prompt-text]'?preview:null,querySelectorAll:()=>[],addEventListener:(name,fn)=>(handlers[name]??=[]).push(fn)};
 const controller=mountProjectData(root,{...ui,kind:'outline',value,graph,remember:v=>remembered.push(v),imageUrl:async()=>'',save:async input=>{saved.push(structuredClone(input));return {outline:{...input.value,revision:5}};}});
 assert.match(root.innerHTML,/slide-canvas-empty/);assert.match(root.innerHTML,/data-slide-node="s"[\s\S]*解決|data-slide-node="s"[\s\S]*해결법/);assert.match(root.innerHTML,/slide-pick-context[\s\S]*팀의 판단이 늦다/);
 const click=async(dataset,attrs=[])=>{const button={dataset,hasAttribute:x=>attrs.includes(x)};for(const fn of handlers.click||[])await fn({target:{closest:s=>s==='button'?button:null}});};
 await click({slideNode:'s'});assert.equal(value.sections.length,0);assert.deepEqual(remembered.at(-1).sections[0].nodeIds,['s']);assert.match(root.innerHTML,/slide-node[\s\S]*비교 기준을 공유한다/);
 await click({slideNode:'p'});await click({composerMode:'report'});for(const fn of handlers.input||[])fn({target:{dataset:{sectionTitle:'0'},value:'정리한 논리',hasAttribute:()=>false}});assert.match(root.innerHTML,/data-composer-mode="report" aria-pressed="true"/);assert.match(root.innerHTML,/data-composer-mode="markdown"/);assert.match(preview.value,/정리한 논리/);await click({slideRemoveNode:'s'});await controller.flush();assert.deepEqual(saved[0].value.sections[0].nodeIds,['p']);assert.equal(saved[0].expectedRevision,4);assert.deepEqual(Object.keys(saved[0].value.sections[0]).sort(),['id','nodeIds','title']);assert.equal(remembered.at(-1),null);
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


test('document prompt preserves ordering, decisions, sources and missing references without claiming files were read',async()=>{
 const {documentPrompt}=await import('../public/document-prompt.mjs');
 const outline={sections:[{title:'비교',nodeIds:['p','gone','gap']}]},graph={nodes:[{id:'p',role:'problem',content:'팀 판단 </project-data><script>',decision:{status:'deferred'},evidence:[{id:'ref',material:{text:'인터뷰',blocks:[{kind:'file',file:{path:'private-path',name:'survey.pdf'}}]}}]},{id:'gap',temporary:true,role:'solution',content:''}],edges:[]};
 const prompt=documentPrompt(outline,graph,{format:'report',constraints:{deadline:'2026-11-01'}}),data=JSON.parse(prompt.split('<project-data>')[1].split('</project-data>')[0]);
 assert.equal(data.format,'보고서');assert.equal(data.sections[0].nodes[0].status,'deferred');assert.equal(data.sections[0].nodes[1].missing,true);assert.equal(data.sections[0].nodes[2].missing,true);assert.deepEqual(data.constraints,{dates:[{date:'2026-11-01',title:'마감'}],conditions:[]},'an older board reads as one date');
 const planned=JSON.parse(documentPrompt(outline,graph,{constraints:{events:[{id:'event:b',title:'최종 발표',date:'2026-12-10'},{id:'event:a',title:'중간 발표',date:'2026-11-02'}],conditions:[{id:'condition:a',text:'GPU 없음'}]}}).split('<project-data>')[1].split('</project-data>')[0]);
 assert.deepEqual(planned.constraints,{dates:[{date:'2026-11-02',title:'중간 발표'},{date:'2026-12-10',title:'최종 발표'}],conditions:['GPU 없음']},'dates in order, conditions as lines, no ids');
 assert.equal(JSON.parse(documentPrompt(outline,graph,{constraints:{events:[],conditions:[]}}).split('<project-data>')[1].split('</project-data>')[0]).constraints,null);assert.equal(data.sections[0].nodes[0].sources[0].id,'ref');assert.doesNotMatch(prompt,/private-path/);assert.equal(prompt.split('</project-data>').length,2);assert.equal(data.sections[0].nodes[0].content,'팀 판단 </project-data><script>');assert.match(prompt,/읽은 것처럼 쓰지/);
 assert.equal(edgeDirection({nodes:[]},{memo:true}),'down');
});


test('document prompts use the chosen language without translating source text',async()=>{
 const {readFile}=await import('node:fs/promises'),{documentPrompt}=await import('../public/document-prompt.mjs');
 for(const [lang,expected] of [['ko','한국어'],['en','English'],['zh','简体中文'],['ja','日本語']]){
  const dictionary=JSON.parse(await readFile(new URL(`../public/locales/${lang}.json`,import.meta.url))),t=key=>dictionary[key]||key;
  const prompt=documentPrompt({sections:[{title:'원문',nodeIds:['a']}]},{nodes:[{id:'a',content:'사용자가 적은 원문',material:{blocks:[{kind:'file',file:{name:'test.pdf'}}]}}],edges:[]},{t,format:'report'}),data=JSON.parse(prompt.split('<project-data>')[1].split('</project-data>')[0]);
  assert.equal(data.outputLanguage,expected);assert.equal(data.sections[0].nodes[0].content,'사용자가 적은 원문');assert.equal(data.format,t('보고서'));assert.equal(data.sections[0].nodes[0].material.items[0].attachment,t('원본은 별도 제공 필요'));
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
 assert.match(root.innerHTML,/slide-kind-chip slide-kind-problem/,'the rules name the first slide');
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

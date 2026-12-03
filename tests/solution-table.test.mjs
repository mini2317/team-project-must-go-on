import test from 'node:test';
import assert from 'node:assert/strict';
import {renderSolutionTable,solutionTableModel} from '../public/solution-table.mjs';

test('table uses only stored ownership and keeps verification results under their method',()=>{
  const node=(id,role,extra={})=>({id,role,content:id,...extra});
  const link=(from,to,extra={})=>({from,to,...extra});
  const graph={nodes:[node('A','solution'),node('B','solution'),node('core','feature'),node('impl','mechanism'),
    node('ambiguous','technology'),node('missing','screen'),node('test','verification'),node('result','result'),
    node('orphan-result','result'),node('gap','feature',{temporary:true}),node('legacy','feasibility')],
    edges:[link('A','core'),link('core','impl'),link('impl','core'),link('A','ambiguous'),link('B','ambiguous',{extra:true}),
      link('A','test'),link('test','result'),link('A','orphan-result'),link('A','B',{alt:true})],alts:[link('A','B')]};
  const {columns:[a,b,unclassified],results,other,alternatives}=solutionTableModel(graph);
  assert.deepEqual(a.cells.get('mechanism').map(n=>n.id),['impl']);
  assert.equal(b.cells.size,0);
  assert.deepEqual(unclassified.cells.get('technology').map(n=>n.id),['ambiguous']);
  assert.deepEqual(unclassified.cells.get('screen').map(n=>n.id),['missing']);
  assert.deepEqual(unclassified.cells.get('result').map(n=>n.id),['orphan-result']);
  assert.deepEqual(results.get('test').map(n=>n.id),['result']);
  assert.equal(alternatives.get('A'),alternatives.get('B'));
  assert.deepEqual(other.map(n=>n.id),['legacy']);
  assert.match(renderSolutionTable(graph,{esc:String}),/미분류/);
});

test('implementation is design context: only saved decisions, reasons and evidence form the tree',async()=>{
 const {implementationTree,renderImplementationTree}=await import('../public/idea-context.mjs');
 const n=(id,role,content,extra={})=>({id,role,content,...extra});
 const graph={nodes:[n('s','solution','음성 주문 앱'),n('f','feature','말로 주문을 받는다',{reason:'전화 주문 누락을 줄인다'}),n('m','mechanism','메뉴 이름을 맞춘다'),n('t','technology','Whisper'),n('r','rule','녹음은 저장하지 않는다'),n('ev','evidence','주문 기록 20건',{material:{text:'주문 기록 20건'}})],
  edges:[{from:'s',to:'f'},{from:'f',to:'m'},{from:'m',to:'t'},{from:'s',to:'r'},{from:'ev',to:'f'}]};
 const opening={map:{rebuttals:{q:{nodeId:'t',outcome:'discuss',question:'오프라인에서도 쓸 수 있나?'}}},work:{records:[{id:'trial',by:'u',summary:'저장소 미적용 시험 패치',items:[{type:'claim',decision:'f',relation:'implements',status:'applied'}]}]}};
 const tree=implementationTree(graph,opening),root=tree.solutions[0];assert.equal(root.node.id,'s');assert.deepEqual(root.items.map(i=>i.node.id),['f','r']);
 assert.equal(root.items[0].children[0].node.id,'m');assert.equal(root.items[0].children[0].children[0].node.id,'t');
 assert.deepEqual(tree,implementationTree(graph,{work:{records:[]}}),'work records do not change the design context');
 const ui={t:s=>s,esc:String,icon:()=>'',nodeButton:(n,l)=>`<b>${l}</b>`};const html=renderImplementationTree(graph,opening,ui);
 for(const text of ['idea-implementation','말로 주문을 받는다','전화 주문 누락을 줄인다','주문 기록 20건','녹음은 저장하지 않는다','오프라인에서도 쓸 수 있나?'])assert.ok(html.includes(text),text);
 assert.doesNotMatch(html,/work-done|work-assign|implementation-filter|구현 끝|진행 중|작업 전|저장소 미적용 시험 패치/);
});

test('the validity checklist groups judgments by kind, checks confirmed ones and splits support from rebuttal',async()=>{
 const {renderValidityTable}=await import('../public/idea-context.mjs');
 const graph={nodes:[{id:'p',role:'problem',content:'전화 주문을 놓친다'},{id:'e',role:'effect',content:'놓치는 주문이 준다'},{id:'e2',role:'effect',content:'시간이 준다'},
  {id:'v1',role:'evidence',content:'통화 기록',material:{text:'통화 기록'}},{id:'v2',role:'evidence',content:'배달 앱 비중',material:{text:'배달 앱 비중',category:{kind:'limitation'}}}],
  edges:[{from:'v1',to:'e'},{from:'v2',to:'e'},{from:'p',to:'e'}]};
 const opening={map:{judgments:{e2:{status:'pending'}},rebuttals:{r:{outcome:'discuss',nodeId:'e',question:'정말?'}}}};
 const ui={t:(s,v={})=>s.replace(/\{(\w+)\}/g,(_,k)=>v[k]??''),esc:String,icon:n=>`[${n}]`,markdown:s=>s,nodeButton:(n,l)=>`<b>${l}</b>`,canReview:()=>true};
 const html=renderValidityTable(graph,opening,'all',ui);
 assert.deepEqual([...html.matchAll(/class="idea-group-name">[^]*?<span>([^<]+)<\/span>/g)].map(m=>m[1]),['해결할 문제','기대효과']);
 assert.doesNotMatch(html,/1\/2 채택/);
 assert.match(html,/class="is-confirmed" aria-pressed="true" data-workspace-action="map-judgment" data-id="e" data-status="confirmed">채택/,'one toggle with three states');
 assert.match(html,/class="is-excluded" aria-pressed="false" data-workspace-action="map-judgment" data-id="e" data-status="excluded">제외/);
 assert.match(html,/class="is-pending" aria-pressed="true" data-workspace-action="map-judgment" data-id="e2" data-status="pending">검토 필요/);
 assert.match(html,/class="judgment-remove" data-workspace-action="map-remove" data-id="e2"/,'a bold X removes the judgment');
 assert.doesNotMatch(html,/idea-row-menu|···|role="switch"/,'no menu to open');
 assert.doesNotMatch(html,/role="checkbox"|맵에서 보기/);
  const effects=renderValidityTable(graph,opening,'all',{...ui,kindFilter:'effect'});
  assert.doesNotMatch(effects,/data-judgment-row="p"/);assert.match(effects,/data-judgment-row="e"/);
  assert.match(html,/class="idea-ev is-materials">[^<]*\[evidence\]<span>자료<\/span><span class="idea-related-count">2<\/span><\/span>[^]*반박\/한계 1/);
  assert.match(html,/idea-evidence-heading"><span class="idea-ev">\[evidence\]자료<\/span>/,'unclassified material says 자료 instead of 뒷받침');
  assert.doesNotMatch(html,/뒷받침 1/);assert.match(html,/논의 중 1/);
  const supported=renderValidityTable({nodes:[{id:'p',role:'problem',content:'문제'},{id:'v',role:'evidence',content:'근거',material:{text:'근거',category:{kind:'support'}}}],edges:[{from:'v',to:'p'}]},{map:{}},'all',ui);
  assert.match(supported,/idea-evidence-heading"><span class="idea-ev is-support">\[evidence\]뒷받침<\/span>/);
 assert.doesNotMatch(html,/work-decide/,'AI proposals are in the 논의 tab, not here');
 assert.doesNotMatch(renderValidityTable(graph,opening,'pending',ui),/data-judgment-row="e"/);
});

test('raw AI proposals and assignee or completion changes never appear as shared design decisions',async()=>{
 const {renderImplementationTree}=await import('../public/idea-context.mjs');
 const graph={nodes:[{id:'s',role:'solution',content:'앱'},{id:'f',role:'feature',content:'문자 확인'}],edges:[{from:'s',to:'f'}]};
 const rec={id:'w',by:'u1',assignee:'u2',summary:'미적용 초안',items:[{type:'new',kind:'data',text:'아직 채택 안 한 구조',status:'recorded'}]};
 const ui={t:s=>s,esc:String,icon:()=>'',nodeButton:(n,l)=>`<b>${l}</b>`};
 assert.equal(renderImplementationTree(graph,{work:{records:[rec]}},ui),renderImplementationTree(graph,{work:{records:[{...rec,assignee:'u3',done:{by:'u3',at:10}}]}},ui));
 assert.doesNotMatch(renderImplementationTree(graph,{work:{records:[rec]}},ui),/미적용 초안|아직 채택 안 한 구조|u[123]/);
});

test('a judgment only one person agreed to says so in the implementation tree, and a team judgment does not',async()=>{
 const {renderImplementationTree}=await import('../public/idea-context.mjs');
 const graph={nodes:[{id:'s',role:'solution',content:'음성 주문 앱'},{id:'f',role:'feature',content:'말로 주문을 받는다'},{id:'p',role:'feature',content:'주문 내역을 다시 듣는다',personal:true,uid:'u1'}],edges:[{from:'s',to:'f'},{from:'s',to:'p'}]};
 const t=(s,v={})=>s.replace(/\{(\w+)\}/g,(_,k)=>v[k]);
 const html=renderImplementationTree(graph,{},{t,esc:String,icon:()=>'',nodeButton:(n,l)=>`<b>${l}</b>`,personMark:n=>`<span class="judgment-author">민지</span>`});
 assert.match(html,/<small class="impl-root-label">해결법<\/small>/,'solution root renders explicit 해결법 label');
 assert.equal((html.match(/judgment-author/g)||[]).length,1);assert.equal((html.match(/impl-node is-person/g)||[]).length,1);
 assert.ok(html.indexOf('judgment-author')>html.indexOf('말로 주문을 받는다'),'the mark sits on the one-person judgment, not the team one');
});

test('implementation judgments take the same three states as validity ones; a team choice ends a one-person agreement; 팀 규칙 has none',async()=>{
 const {handleWorkspace}=await import('../functions/workspace.mjs'),{contextMarkdown}=await import('../functions/mcp-context.mjs');
 const id='b'.repeat(32),key=`tmgo_projects/${id}`,data=new Map([['tmgo_profiles/owner',{completedAt:1}],['tmgo_profiles/member',{completedAt:1}],[key,{name:'앱',ownerId:'owner',memberIds:['owner','member'],projectType:'problem-solving',mapRevision:0,
  mapNodes:{'added:s':{role:'solution',content:'문자로 주문 확인',from:[],to:['added:f'],by:'owner',createdAt:1},'added:f':{role:'feature',content:'주문이 오면 문자를 보낸다',from:['added:s'],to:[],by:'member',uid:'member',personal:true,createdAt:2},'added:r':{role:'rule',content:'PR마다 결정 id를 적는다',from:[],to:[],by:'owner',createdAt:3}}}]]);
 const db={doc:path=>({path,get:async()=>({data:()=>structuredClone(data.get(path))})}),runTransaction:async fn=>fn({get:ref=>ref.get(),set:(ref,value)=>data.set(ref.path,value),update:(ref,value)=>data.set(ref.path,{...data.get(ref.path),...value})})};
 const judge=(uid,nodeId,status)=>handleWorkspace({auth:{uid},data:{expectedUid:uid,action:'map.judgment',input:{projectId:id,nodeId,status,expectedRevision:data.get(key).mapRevision||0,expectedMeetingRevision:0}}},db,{});
 assert.match(contextMarkdown(data.get(key)),/문자를 보낸다/,'a judgment nobody set is 채택, as before');
 await judge('owner','added:f','excluded');
 let p=data.get(key);assert.equal(p.mapJudgments['added:f'].status,'excluded');assert.equal(p.mapEdits['added:f'].personal,false,'the team has now decided it');
 assert.doesNotMatch(contextMarkdown(p).split('## 버리거나')[0],/문자를 보낸다/,'an excluded feature is no longer a decision');
 await judge('member','added:f','pending');assert.match(contextMarkdown(data.get(key)),/## 검토할 결정 \(채택이 아님\)[^#]*문자를 보낸다/);
 await assert.rejects(judge('owner','added:r','excluded'),/결정과 상태/,'팀 규칙 takes no status; the team removes it instead');
 assert.match(contextMarkdown(data.get(key)),/## 팀 규칙[^#]*PR마다 결정 id를 적는다/);
});

test('the implementation tree carries the same toggle and X; a rule has the X only',async()=>{
 const {renderImplementationTree}=await import('../public/idea-context.mjs');
 const graph={nodes:[{id:'s',role:'solution',content:'앱'},{id:'f',role:'feature',content:'문자 확인'},{id:'r',role:'rule',content:'PR마다 id'}],edges:[{from:'s',to:'f'},{from:'s',to:'r'}]};
 const ui={t:(s,v={})=>s.replace(/\{(\w+)\}/g,(_,k)=>v[k]??''),esc:String,icon:n=>`[${n}]`,nodeButton:(n,l)=>`<b>${l}</b>`,canReview:()=>true};
 const html=renderImplementationTree(graph,{map:{judgments:{f:{status:'excluded'}}}},ui);
 assert.match(html,/impl-node is-excluded[^]*class="is-excluded" aria-pressed="true" data-workspace-action="map-judgment" data-id="f"/,'an excluded feature stays in the tree to bring back');
 assert.match(html,/class="is-confirmed" aria-pressed="true" data-workspace-action="map-judgment" data-id="s"/);
 const rule=html.slice(html.indexOf('data-judgment-row="r"'));
 assert.match(rule,/judgment-remove" data-workspace-action="map-remove" data-id="r"/);assert.doesNotMatch(rule.slice(0,rule.indexOf('</li>')),/judgment-toggle/);
 assert.doesNotMatch(renderImplementationTree(graph,{map:{}},{...ui,canReview:()=>false}),/judgment-toggle|judgment-remove/,'no controls for someone who cannot review');
});

test('a job made in conversation shows only sent, received and back in 결과물, without minutes',async()=>{
 const {runTimeline}=await import('../public/slide-composer.mjs'),t=(s,v={})=>s.replace(/\{(\w+)\}/g,(_,k)=>v[k]??'');
 const steps=html=>[...html.matchAll(/<li class="is-(\w+)"><span aria-hidden="true"><\/span><div>([^<]+)/g)].map(m=>[m[1],m[2]]);
 assert.deepEqual(steps(runTimeline({kind:'report',running:false},t)),[['done','요청 보냄'],['active','내 AI가 받기'],['todo','결과물에 올라옴']]);
 const chatting=runTimeline({kind:'ppt',target:'result:abc',running:true,stage:'chatting',chat:'x',startedAt:Date.now()-600000},t);
 assert.deepEqual(steps(chatting),[['done','요청 보냄'],['done','내 AI가 받음'],['waiting','결과물에 올라옴']]);
 const uploading=runTimeline({kind:'ppt',target:'result:abc',running:true,stage:'uploading',chat:'x',startedAt:Date.now()-600000},t);
 assert.deepEqual(steps(uploading),[['done','요청 보냄'],['done','내 AI가 받음'],['active','결과물에 올라옴']]);
 assert.match(chatting,/올려 달라고 하면 결과물에 올라와요/);assert.doesNotMatch(chatting,/분째|요청과 팀 결정 읽기/);
 assert.match(runTimeline({kind:'ppt',running:true,stage:'writing',startedAt:Date.now()},t),/요청과 팀 결정 읽기/,'an AI working alone keeps its steps');
});

test('the implementation tree filters by state and kind but keeps the solution above a match', async () => {
  const {renderImplementationTree}=await import('../public/idea-context.mjs');
  const graph={nodes:[{id:'s',kind:'element',role:'solution',content:'발 분석 추천'},{id:'f',kind:'element',role:'feature',content:'사진 올리기'},{id:'t',kind:'element',role:'technology',content:'OpenCV'}],edges:[{from:'s',to:'f'},{from:'f',to:'t'}]};
  const opening={map:{judgments:{f:{status:'excluded'},t:{status:'confirmed'},s:{status:'confirmed'}}}};
  const ui={t:s=>s,esc:String,icon:()=>'',nodeButton:(n,l)=>`<b>${l}</b>`};
  const tech=renderImplementationTree(graph,opening,{...ui,kindFilter:'technology'});
  assert.match(tech,/OpenCV/);assert.match(tech,/발 분석 추천/,'its solution stays as context');assert.match(tech,/idea-filter-bar/);
  const excluded=renderImplementationTree(graph,opening,ui,'excluded');
  assert.match(excluded,/사진 올리기/);assert.doesNotMatch(excluded,/OpenCV/);
});

test('current project decisions exclude historical rejected candidates but keep an explicitly excluded decision recoverable',async()=>{
  const {renderValidityTable}=await import('../public/idea-context.mjs');
  const graph={nodes:[{id:'current',role:'effect',content:'현재 결정'},{id:'excluded',role:'effect',content:'현재 맥락에서 제외한 결정'},
    {id:'old',role:'effect',content:';',rejectedPreview:true},{id:'alternative',role:'verification',content:'예전 대안',decision:{status:'alternative'}}],edges:[]};
  const ui={t:s=>s,esc:String,icon:()=>'',markdown:s=>s,nodeButton:(n,l)=>`<b>${l}</b>`,canReview:()=>true};
  const opening={map:{judgments:{excluded:{status:'excluded'}}}},before=structuredClone(graph);
  const html=renderValidityTable(graph,opening,'all',ui),excluded=renderValidityTable(graph,opening,'excluded',ui);
  assert.match(html,/data-judgment-row="current"/);
  assert.match(excluded,/data-judgment-row="excluded"/);
  assert.match(excluded,/data-id="excluded" data-status="confirmed"/,'the excluded decision can be adopted again');
  for(const id of ['old','alternative'])assert.doesNotMatch(html,new RegExp(`data-judgment-row="${id}"`));
  assert.deepEqual(graph,before,'display changes never rewrite history or its candidates');
});

test('related decisions are identified by kind and omit historical or excluded targets',async()=>{
  const {renderValidityTable}=await import('../public/idea-context.mjs');
  const graph={nodes:[{id:'e',role:'effect',content:'시간 단축'},{id:'p',role:'problem',content:'결정이 늦다'},
    {id:'v',role:'verification',content:'다음 회의 측정'},{id:'out',role:'problem',content:'제외한 문제'},{id:'past',role:'problem',content:'과거 문제',rejectedPreview:true}],
    edges:[{from:'p',to:'e'},{from:'e',to:'v'},{from:'out',to:'e'},{from:'past',to:'e'}]};
  const ui={t:s=>s,esc:String,icon:()=>'',markdown:s=>s,nodeButton:(n,l)=>`<button data-node="${n.id}">${l}</button>`,canReview:()=>true};
  const html=renderValidityTable(graph,{map:{judgments:{out:{status:'excluded'}}}},'all',{...ui,kindFilter:'effect'});
  assert.match(html,/<details class="idea-related" data-fold="related:[^"]+"><summary[^]*연결된 결정[^]*2/,'closed by default');assert.match(html,/해결할 문제[^]*결정이 늦다/);assert.match(html,/확인 방법[^]*다음 회의 측정/);
  assert.doesNotMatch(html,/<details class="idea-related" open>/,'related decisions stay collapsed by default');
  assert.doesNotMatch(html,/data-related-decision="(?:out|past)"/);
});

test('evidence exposes its title, usage, content and source without a second generic navigation button',async()=>{
  const {renderValidityTable,renderImplementationTree}=await import('../public/idea-context.mjs');
  const material={title:'사용성 자료 <원문>',text:'효과성, 효율성, 만족도를 다루는 자료',blocks:[{kind:'link',url:'https://www.iso.org/standard/63500.html',preview:{title:'ISO 9241-11',site:'ISO'}}]};
  const n={id:'v',role:'verification',content:'사용성을 측정한다',evidence:[{id:'source-1',usage:'측정 항목을 고르는 근거',material}]};
  const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const ui={t:s=>s,esc,icon:()=>'',markdown:s=>s,nodeButton:(n,l)=>l,canReview:()=>true};
  const html=renderValidityTable({nodes:[n],edges:[]},{map:{judgments:{v:{status:'excluded'}}}},'excluded',ui);
  assert.match(html,/<details class="idea-evidence" data-fold="evidence:[^"]+" open>/,'supporting/rebuttal materials are expanded by default');
  assert.match(html,/사용성 자료 &lt;원문&gt;/);assert.match(html,/측정 항목을 고르는 근거/);assert.match(html,/효과성, 효율성, 만족도/);
  assert.match(html,/data-workspace-action="open-material" data-id="source-1">자료 열기/);assert.match(html,/ISO 9241-11/);
  assert.doesNotMatch(html,/자료와 연결된 결정 보기/);
  const attachmentOnly={id:'f',role:'feature',content:'사진 첨부',evidence:[{material:{blocks:[{kind:'file',file:{name:'검증.pdf',path:'projects/p/test.pdf',size:123}}]}}]};
  const tree=renderImplementationTree({nodes:[attachmentOnly],edges:[]},{},ui);
  assert.match(tree,/검증.pdf/);assert.match(tree,/material-download/,'a file-only source must not disappear because it has no description');
});

test('both validity table and implementation tree render 자료 추가 button when editable and omit when read-only',async()=>{
  const {renderValidityTable,renderImplementationTree}=await import('../public/idea-context.mjs');
  const graph={nodes:[{id:'p',role:'problem',content:'문제'},{id:'s',role:'solution',content:'해결법'},{id:'f',role:'feature',content:'기능'}],edges:[{from:'s',to:'f'}]};
  const ui={t:s=>s,esc:String,icon:()=>'',markdown:s=>s,nodeButton:(n,l)=>l,canReview:()=>true};
  const table=renderValidityTable(graph,{map:{}},'all',ui),tree=renderImplementationTree(graph,{map:{}},ui);
  assert.match(table,/class="idea-add-material" data-workspace-action="source-create" data-id="p">[^<]*<span>자료 추가<\/span>/);
  assert.match(tree,/class="idea-add-material" data-workspace-action="source-create" data-id="s">[^<]*<span>자료 추가<\/span>/);
  assert.match(tree,/class="idea-add-material" data-workspace-action="source-create" data-id="f">[^<]*<span>자료 추가<\/span>/);
  assert.doesNotMatch(renderValidityTable(graph,{map:{}},'all',{...ui,canReview:()=>false}),/source-create/);
  assert.doesNotMatch(renderImplementationTree(graph,{map:{}},{...ui,canReview:()=>false}),/source-create/);
});

test('discussion review offers a fresh adopt/exclude choice even for an active personal decision',async()=>{
 const {judgmentControls}=await import('../public/idea-context.mjs');
 const ui={t:s=>s,esc:String,review:true};
 for(const [node,status] of [[{id:'p',content:'개인 결정',personal:true},'confirmed'],[{id:'f',content:'재검토할 결정'},'pending'],[{id:'r',content:'지킬 조건',personal:true},'accepted']]){
  const html=judgmentControls(node,status,ui);
  assert.equal((html.match(/data-workspace-action="context-review"/g)||[]).length,2);
  assert.match(html,/aria-pressed="false" data-workspace-action="context-review" data-id="[^"]+" data-choice="confirm">채택/);
  assert.match(html,/data-choice="exclude">제외/);
  assert.doesNotMatch(html,/검토 필요|data-status=|aria-pressed="true"/);
 }
});

test('discussion adoption confirms an already active personal decision and resolves pending decisions without removing them',async()=>{
 const {handleWorkspace}=await import('../functions/workspace.mjs');
 const id='c'.repeat(32),key=`tmgo_projects/${id}`,data=new Map([['tmgo_profiles/owner',{completedAt:1}],['tmgo_profiles/member',{completedAt:1}],['tmgo_profiles/outsider',{completedAt:1}],[key,{name:'앱',ownerId:'owner',memberIds:['owner','member'],projectType:'problem-solving',mapRevision:0,
  mapNodes:{'added:s':{role:'solution',content:'주문 앱',from:[],to:[],by:'owner',createdAt:1},'added:f':{role:'feature',content:'문자를 보낸다',from:['added:s'],to:[],by:'member',uid:'member',personal:true,createdAt:2},'added:p':{role:'problem',content:'주문 누락',from:[],to:[],by:'owner',createdAt:3}},mapJudgments:{'added:p':{status:'pending'}}}]]);
 const db={doc:path=>({path,get:async()=>({data:()=>structuredClone(data.get(path))})}),runTransaction:async fn=>fn({get:ref=>ref.get(),set:(ref,value)=>data.set(ref.path,value),update:(ref,value)=>data.set(ref.path,{...data.get(ref.path),...value})})};
 const review=(nodeId,choice,uid='owner',expectedRevision=data.get(key).mapRevision||0)=>handleWorkspace({auth:{uid},data:{expectedUid:uid,action:'map.review',input:{projectId:id,nodeId,choice,expectedRevision,expectedMeetingRevision:0}}},db,{});
 await assert.rejects(review('added:f','confirm','outsider'),/프로젝트/);
 await assert.rejects(review('added:f','pending'),/이미 확인/);
 await review('added:f','confirm');
 let p=data.get(key);assert.equal(p.mapEdits['added:f'].personal,false);assert.equal(p.mapJudgments['added:f'].status,'confirmed');assert.equal(p.mapRevision,1);
 await assert.rejects(review('added:p','exclude','owner',0),/맵이나 회의/);
 await review('added:p','exclude','member');p=data.get(key);
 assert.equal(p.mapJudgments['added:p'].status,'excluded');assert.equal(p.mapJudgments['added:p'].by,'member');assert.equal(p.mapRemovals?.['added:p'],undefined,'exclusion preserves the node for state changes');
 await assert.rejects(review('added:f','confirm'),/이미 확인/);
});

test('existing unparented conditions can be attached to a solution without rewriting their content',async()=>{
 const {renderImplementationTree}=await import('../public/idea-context.mjs'),{owners}=await import('../functions/project-schema.mjs');
 const graph={nodes:[{id:'s',role:'solution',content:'주문 앱'},{id:'r',role:'rule',content:'개인 정보 저장 금지'}],edges:[]};
 const ui={t:(s,v={})=>s.replace(/\{(\w+)\}/g,(_,k)=>v[k]??''),esc:String,icon:()=>'',nodeButton:(n,l)=>l,canReview:()=>true};
 assert.match(renderImplementationTree(graph,{map:{}},ui),/data-rule-solution="r"[^]*<option value="s">주문 앱/);
 const linked={...graph,edges:[{from:'s',to:'r'}]};assert.equal(owners(linked).get('r'),'s');assert.doesNotMatch(renderImplementationTree(linked,{map:{}},ui),/data-rule-solution=/);
});

test('the tree folds a judgment\'s reason and materials like the table, and a fold stays as it was left through a re-render',async()=>{
 const {renderImplementationTree,renderValidityTable,rememberFold}=await import('../public/idea-context.mjs');
 const graph={nodes:[{id:'s',role:'solution',content:'시간표 OCR'},{id:'r',role:'mechanism',content:'가로선을 정각으로 잡는다',reason:'50분 수업도 맞게 나온다',personal:true,uid:'u1'},
  {id:'e',role:'evidence',content:'실제 스크린샷 검증',from:['r'],material:{text:'실제 스크린샷 검증',blocks:[]}}],edges:[{from:'s',to:'r'},{from:'e',to:'r'}]};
 const ui={t:(s,v={})=>s.replace(/\{(\w+)\}/g,(_,k)=>v[k]),esc:String,icon:()=>'',nodeButton:(n,l)=>`<b>${l}</b>`,markdown:x=>`<p>${x}</p>`,canReview:()=>false};
 const tree=()=>renderImplementationTree(graph,{},ui),row=tree().slice(tree().indexOf('가로선을'));
 assert.match(row,/<details class="idea-evidence" data-fold="reason:r" open><summary>[^]*정한 이유<\/span><\/summary><article[^>]*><p>50분 수업도 맞게 나온다/,'the reason folds on its own');
 assert.match(row,/<details class="idea-evidence" data-fold="evidence:r" open><summary>[^]*자료[^]*<\/summary><div class="idea-evidence-list">/,'and the materials on their own');assert.doesNotMatch(row,/data-fold="evidence:r"[^]*?<\/summary>(?:(?!<\/details>)[^])*정한 이유/,'the reason is not inside the materials fold');assert.doesNotMatch(tree(),/impl-context-reason/,'no loose reason paragraph');
 rememberFold('evidence:r',false);
 assert.match(tree(),/data-fold="evidence:r">/,'closed stays closed in the tree');assert.match(tree(),/data-fold="reason:r" open>/,'closing the materials leaves the reason open');
 rememberFold('evidence:r',true);assert.match(tree(),/data-fold="evidence:r" open>/);
 rememberFold('related:r',true);assert.doesNotMatch(renderValidityTable(graph,{},'all',ui),/data-fold="related:r">/,'an opened related list is not closed again');
});

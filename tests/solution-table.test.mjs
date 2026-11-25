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
 for(const text of ['구현 맥락','말로 주문을 받는다','전화 주문 누락을 줄인다','주문 기록 20건','녹음은 저장하지 않는다','오프라인에서도 쓸 수 있나?'])assert.ok(html.includes(text),text);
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
 assert.match(html,/1\/2 확정/);
 assert.match(html,/role="switch" aria-checked="true"[^>]*data-id="e" data-status="pending"/,'switching a confirmed one off puts it back to review');
 assert.match(html,/role="switch" aria-checked="false"[^>]*data-id="e2" data-status="confirmed"/);
 assert.match(html,/idea-row-menu[\s\S]*data-id="e2" data-status="excluded">\[close\]이 판단 제외/);
 assert.doesNotMatch(html,/role="checkbox"|맵에서 보기/);
 const effects=renderValidityTable(graph,opening,'all',{...ui,kindFilter:'effect'});
 assert.doesNotMatch(effects,/data-judgment-row="p"/);assert.match(effects,/data-judgment-row="e"/);
 assert.match(html,/뒷받침 1[^]*반박·한계 1/);assert.match(html,/논의 중 1/);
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
 assert.equal((html.match(/judgment-author/g)||[]).length,1);assert.equal((html.match(/impl-node is-person/g)||[]).length,1);
 assert.ok(html.indexOf('judgment-author')>html.indexOf('말로 주문을 받는다'),'the mark sits on the one-person judgment, not the team one');
});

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

test('the implementation tree follows recorded references and keeps work without references detached',async()=>{
 const {implementationTree}=await import('../public/idea-context.mjs');
 const graph={nodes:[{id:'i',role:'issue',content:'저장이 느리다'},{id:'f',role:'feature',content:'캐시를 둔다'},{id:'p',role:'problem',content:'저장할 수 없다'}],edges:[{from:'i',to:'f'}]};
 const artifact=url=>({url}),base='https://github.com/team/app/',open={type:'choice',kind:'technology',status:'open',text:'캐시를 어디에 두나요?',options:['메모리','파일']};
 const opening={work:{records:[
  {id:'a',summary:'캐시',items:[{type:'claim',decision:'f',relation:'implements',status:'applied'},open],artifacts:[artifact(base+'pull/4')]},
  {id:'b',summary:'PR만 있는 작업',items:[open],artifacts:[artifact(base+'pull/7')]},
  {id:'c',summary:'보고된 이슈',agent:'GitHub 이슈',items:[],artifacts:[artifact(base+'issues/4#issuecomment-5')]},
  {id:'d',summary:'타당성 제안',items:[{type:'claim',decision:'p',relation:'refines',text:'새 설명',status:'open'}]}
 ]},map:{implemented:{f:[{url:base+'pull/4',workId:'a',merged:true},{url:base+'pull/8',merged:true}]},rebuttals:{q:{outcome:'discuss',nodeId:'f',work:'a',question:'동시 수정은 어떻게 할까요?'}}}};
 const result=implementationTree(graph,opening);
 assert.deepEqual(result.issues.map(i=>i.work.map(w=>w.record.summary)),[['캐시','team/app #8'],['보고된 이슈']]);
 assert.deepEqual(result.issues[0].work[0].pending.map(w=>w.item.text),['캐시를 어디에 두나요?']);
 assert.equal(result.issues[0].work[0].questions[0].nodeId,'f');
 assert.ok(result.issues[0].work[0].merged);
 assert.equal(result.issues[1].url,base+'issues/4');
 assert.deepEqual(result.detached.map(w=>w.record.id),['b']);
 assert.equal(result.detached[0].merged,false);
});

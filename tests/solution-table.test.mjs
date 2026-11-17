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

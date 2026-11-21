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

test('the implementation tree nests what a 해결법 is built from and shows who is on each work and whether they marked it finished',async()=>{
 const {implementationTree,renderImplementationTree}=await import('../public/idea-context.mjs');
 const n=(id,role,content,from=[])=>({id,role,content,createdAt:1});
 const graph={nodes:[n('s','solution','음성 주문 앱'),n('f','feature','말로 주문을 받는다'),n('m','mechanism','메뉴 이름을 맞춘다'),n('t','technology','Whisper'),n('x','feature','문자 확인'),n('p','problem','전화 주문을 놓친다')],
  edges:[{from:'p',to:'s'},{from:'s',to:'f'},{from:'f',to:'m'},{from:'m',to:'t'},{from:'s',to:'x'}]};
 const base='https://github.com/team/app/',work=(id,by,decision,extra={})=>({id,by,summary:id,artifacts:[],items:[{type:'claim',decision,relation:'implements',status:'applied'}],...extra});
 const opening={work:{records:[work('a','u1','f',{items:[{type:'claim',decision:'f',relation:'implements',status:'applied'},{type:'new',kind:'data',text:'못 알아들은 말 모으기',status:'recorded'},{type:'choice',kind:'rule',text:'고를 것',options:['1','2'],status:'open'}]}),
   work('b','u2','t',{done:{by:'u2',at:2}}),{id:'c',by:'u1',summary:'배포 정리',items:[],artifacts:[{url:base+'issues/3'}]}]},
  map:{implemented:{m:[{url:base+'pull/9',merged:true}]},rebuttals:{k:{work:'b',nodeId:'t',outcome:'discuss',kind:'issue'}}}};
 const tree=implementationTree(graph,opening),[root]=tree.solutions;
 assert.equal(root.node.id,'s');
 assert.deepEqual(root.items.map(i=>i.node.id),['f','x'],'only what hangs right under the 해결법 is at the top');
 assert.equal(root.items[0].children[0].node.id,'m');assert.equal(root.items[0].children[0].children[0].node.id,'t','a 기술 sits under its 처리 방식');
 assert.deepEqual(root.items.map(i=>i.state),['progress','todo']);
 assert.equal(root.items[0].children[0].state,'merged','a merge the hook saw, with no work behind it');assert.equal(root.items[0].children[0].children[0].state,'done');
 const a=root.items[0].works[0];assert.equal(a.by,'u1');assert.equal(a.recorded.length,1);assert.equal(a.team,1,'what the team decides is counted, not listed here');
 assert.deepEqual(tree.detached.map(w=>w.record.id),['c']);
 const refinedOnly=implementationTree(graph,{work:{records:[{id:'r',by:'u1',summary:'다듬기',artifacts:[],items:[{type:'claim',decision:'x',relation:'refines',text:'문자 본문',status:'recorded'}]}]}});
 assert.equal(refinedOnly.solutions[0].items.find(i=>i.node.id==='x').works[0].record.id,'r','a work that refined a decision sits under it');
 assert.deepEqual(tree.counts,{all:5,progress:2,done:2,todo:1});
 const ui={t:(s,v={})=>s.replace(/\{(\w+)\}/g,(_,k)=>v[k]??''),esc:String,icon:()=>'',nodeButton:(node,label)=>`<b>${label}</b>`,member:uid=>({name:uid==='u1'?'민지':'서준',color:'#123456'}),canMark:r=>r.by==='u1'};
 const html=renderImplementationTree(graph,opening,ui);
 assert.match(html,/data-workspace-action="work-done" data-id="a" data-done="true"/,'the 담당자 marks it finished');assert.doesNotMatch(html,/work-done" data-id="b"/,'not someone else\'s');
 assert.match(html,/서준님이 구현 끝을 표시했어요[^]*구현 이슈 논의 보기/);assert.match(html,/data-workspace-action="work-decide" data-id="a\|1\|adopt"/,'the worker places their record');
 const progress=renderImplementationTree(graph,opening,ui,'progress');assert.doesNotMatch(progress,/data-id="b"/);assert.match(progress,/data-id="a"/);assert.match(progress,/배포 정리/);
 assert.match(renderImplementationTree(graph,opening,ui,'todo'),/문자 확인/);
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

test('a work handed on shows its new 담당자, and whoever may hand it on gets the member menu',async()=>{
 const {renderImplementationTree}=await import('../public/idea-context.mjs');
 const graph={nodes:[{id:'s',role:'solution',content:'앱'},{id:'f',role:'feature',content:'문자 확인'}],edges:[{from:'s',to:'f'}]};
 const opening={work:{records:[{id:'w',by:'u1',assignee:'u2',summary:'문자',artifacts:[],items:[{type:'claim',decision:'f',relation:'implements',status:'applied'}]}]}};
 const people={u1:{uid:'u1',name:'민지',color:'#111111'},u2:{uid:'u2',name:'서준',color:'#222222'}};
 const ui=(canAssign)=>({t:(s,v={})=>s.replace(/\{(\w+)\}/g,(_,k)=>v[k]??''),esc:String,icon:n=>`[${n}]`,nodeButton:(n,l)=>`<b>${l}</b>`,member:uid=>people[uid],members:()=>Object.values(people),canMark:r=>(r.assignee||r.by)==='u2',canAssign:()=>canAssign});
 const html=renderImplementationTree(graph,opening,ui(true));
 assert.match(html,/class="impl-owner impl-assign"><summary[^>]*>[^]*?서준/,'the menu opens on the new 담당자');
 assert.match(html,/aria-checked="true" data-workspace-action="work-assign" data-id="w\|u2"/);assert.match(html,/data-workspace-action="work-assign" data-id="w\|u1"/);
 assert.doesNotMatch(renderImplementationTree(graph,opening,ui(false)),/work-assign/,'others see the name only');
});

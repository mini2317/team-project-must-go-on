import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mapMarkdown} from '../public/map-markdown.mjs';

test('the map reads as one numbered Markdown outline that keeps types, links, materials and open questions',()=>{
 const graph={nodes:[
  {id:'p',role:'problem',label:'해결하려는 문제',content:'## 회의가 길어요\n\n> 매번 두 시간',decision:{status:'accepted',reason:'모두 겪음'}},
  {id:'s',role:'solution',label:'해결법',content:'안건 카드',decision:{status:'deferred'},evidence:[{usage:'설문 결과',material:{category:{kind:'support'},blocks:[{url:'https://example.com',preview:{title:'설문'}}]}}]},
  {id:'r',role:'importance',label:'해결이 필요한 이유',content:'마감이 가까워요'},
  {id:'g',role:'effect',label:'기대효과',temporary:true,question:'무엇이 좋아지나요?'},
  {id:'m',kind:'memo',content:'타이머도 생각해 보기'},{id:'loose',kind:'memo',content:'나중에'},
  {id:'x',rejectedPreview:true,role:'solution',content:'숨긴 대안'}],
  edges:[{from:'p',to:'s'},{from:'r',to:'p'},{from:'s',to:'g'},{from:'m',to:'s',memo:true}]};
 const md=mapMarkdown(graph,{title:'팀플',rebuttalsOf:id=>id==='s'?[{question:'정말 줄어드나요?'}]:[]});
 assert.match(md,/^# 팀플 아이디어 맵\n\n## \[1\] 해결하려는 문제: 회의가 길어요\n\n> 매번 두 시간\n\n### \[2\] 해결법: 안건 카드/,'the title heading is not repeated and an adopted node says nothing about adoption');
 assert.match(md,/### \[2\] 해결법: 안건 카드\n\n- 이어짐: \[1\]의 해결법\n- 결정: 보류\n- 관련 자료 \(뒷받침\): 설문 결과 \/ \[설문\]\(https:\/\/example.com\)\n- 메모: 타이머도 생각해 보기\n- 재논의 질문: 정말 줄어드나요\?/);
 assert.match(md,/#### \[3\] 기대효과: _아직 비어 있어요_\n\n_무엇이 좋아지나요\?_\n\n- 이어짐: \[2\]의 기대효과/);
 assert.match(md,/### \[4\] 해결이 필요한 이유: 마감이 가까워요\n\n- 이어짐: \[1\]의 해결이 필요한 이유/,'a reason sits under the problem it points at');
 assert.match(md,/## 메모\n\n- 나중에\n\n## 아직 정하지 못한 것\n\n- 재논의 질문: \[2\] ‘안건 카드’. 정말 줄어드나요\?\n- 빈칸: \[3\] 기대효과. 무엇이 좋아지나요\?\n$/);
 assert.doesNotMatch(md,/숨긴 대안|채택/,'previews of rejected cards and adoption stay out');
});

test('a node with two parents is written once and names both, and a loop still gets written',()=>{
 const md=mapMarkdown({nodes:[{id:'a',role:'problem',content:'A'},{id:'b',role:'problem',content:'B'},{id:'s',role:'solution',content:'S'},{id:'c1',role:'solution',content:'C1'},{id:'c2',role:'mechanism',content:'C2'}],
  edges:[{from:'a',to:'s'},{from:'b',to:'s'},{from:'c1',to:'c2'},{from:'c2',to:'c1'}]});
 assert.equal(md.match(/해결법: S/g).length,1);assert.match(md,/해결법: S\n\n- 이어짐: \[1\]의 해결법, \[3\]의 해결법/);assert.match(md,/C1/);assert.match(md,/C2/);
});

test('current map and slide exports keep the selected reason without turning it into another graph claim',async()=>{
 const {outlineMarkdown}=await import('../public/outline-markdown.mjs');
 const reason={text:'시간이 부족해 기본 기능만 검토했다.',source:{label:'회의 문서'}},graph={nodes:[{id:'n',kind:'element',role:'solution',label:'해결법',content:'API를 연결한다',source:{reason}}],edges:[]};
 const before=structuredClone(graph);assert.match(mapMarkdown(graph),/시간이 부족해 기본 기능만 검토했다/);assert.match(outlineMarkdown({sections:[{id:'s',title:'방향',nodeIds:['n']}]},graph),/선택 당시 내용/);assert.deepEqual(graph,before);
});

test('발표용 기여 (D296): a decision lists its merged pull requests, with no names', () => {
  const graph={nodes:[{id:'p',role:'problem',content:'주문이 오래 걸린다'}],edges:[]};
  const md=mapMarkdown(graph,{mergesOf:id=>id==='p'?[{url:'https://github.com/team/app/pull/12',sha:'9f2c1ab77',by:'github',merged:true}]:[]});
  assert.match(md,/- 병합된 PR: \[team\/app #12\]\(https:\/\/github.com\/team\/app\/pull\/12\) \(9f2c1ab\)/);
});

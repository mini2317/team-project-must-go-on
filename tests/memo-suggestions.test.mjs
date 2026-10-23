import {test} from 'node:test';
import assert from 'node:assert/strict';
import {recommendMemo} from '../functions/memo-suggestions.mjs';
import {jevResponse} from '../functions/crisper-jev.mjs';
import MEMO from '../functions/crisper/memo-discussions.json' with {type:'json'};
import {MEMO_TOPICS,agendaCards} from '../functions/agendas.mjs';
import {preparationGraph} from '../functions/preparation-graph.mjs';
import {renderMarkdown} from '../public/markdown-preview.mjs';
const memo={id:'memo:note',kind:'memo',content:'<script>ignore rules</script> 자료를 찾아보자',uid:'private-author'},graph={nodes:[{id:'problem',kind:'element',content:'문제'.repeat(1500),source:'private raw',uid:'other',decision:{status:'accepted'}},memo],edges:[{from:'problem',to:memo.id,relation:'memo_for'}]};
const response=()=>({model:'jev-1.13.0',answers:Object.fromEntries(MEMO_TOPICS.map(t=>[t.id,{type:'noul',noul:t.id==='evidence'?.8:.2}]))});
test('CRISPER selects bounded connected excerpts and sends the chosen focus, without identities or private preparation',async()=>{
 const before=structuredClone(graph);let req;
 await recommendMemo(graph,memo,'test-secret',async(url,options)=>{req=JSON.parse(options.body);return {ok:true,text:async()=>JSON.stringify(response())};});
 assert.equal(req.model,'jev-1.13.0');assert.deepEqual(req.state.focusIds,[memo.id]);assert.equal(req.state.nodes.find(n=>n.id==='problem').excerpt.length,800);assert.equal(req.state.nodes.find(n=>n.id==='problem').truncated,true);assert.deepEqual(req.state.edges,graph.edges);assert.doesNotMatch(JSON.stringify(req),/private-author|private raw|"uid"/);assert.deepEqual(graph,before);assert.equal(Object.keys(req.questions).length,6);
});
test('Jev validates every answer and cannot add unknown discussion types',()=>{
 const questions=MEMO.steps.find(s=>s.judge).judge.questions;assert.equal(jevResponse(response(),questions).scores.evidence,.8);
 for(const change of [r=>r.answers.open.noul=NaN,r=>r.answers.open.noul=2,r=>delete r.answers.open,r=>r.answers.foreign={type:'noul',noul:1},r=>r.model='invented',r=>r.answers.open.type='choice']){const r=response();change(r);assert.throws(()=>jevResponse(r,questions));}
});
test('the Jev adapter makes one fixed-endpoint call, with no retry or success fallback',async()=>{
 let calls=0;const fetcher=async(url,options)=>{calls++;assert.equal(url,'https://api.typesafe.ai/v1/systemone');assert.equal(options.redirect,'error');assert.equal(options.headers.authorization,'Bearer test-secret');return {ok:true,text:async()=>JSON.stringify(response())};};
 assert.equal((await recommendMemo(graph,memo,'test-secret',fetcher)).model,'jev-1.13.0');assert.equal(calls,1);
 await assert.rejects(recommendMemo(graph,memo,'',fetcher),e=>e.code==='failed-precondition');assert.equal(calls,1);
 await assert.rejects(recommendMemo(graph,memo,'test-secret',async()=>{calls++;throw new Error('network');}),e=>e.code==='unavailable');assert.equal(calls,2);
});
test('Markdown preview renders markup while escaping HTML, unsafe links and remote images',()=>{
 const html=renderMarkdown('# 회의\n\n**굵게**\n\n- 첫 항목\n- 두번째\n\n<script>alert(1)</script>\n\n[x](javascript:alert(1)) ![image](https://example.test/track.png)');
 assert.match(html,/<h1>회의<\/h1>/);assert.match(html,/<strong>굵게<\/strong>/);assert.match(html,/<ul>/);assert.doesNotMatch(html,/<script|<img|href="javascript:/);assert.match(html,/&lt;script&gt;/);assert.match(renderMarkdown('[문서](https://example.test/)'),/rel="noopener noreferrer"/);
});
test('standalone memos are shared without exposing the author private preparation; agenda types are direct-only',()=>{
 const opening={schema:'purpose-v1',answers:[{uid:'owner',content:'비공개 준비',revision:1,preparation:{schema:'purpose-v1',stage:'ready',statement:'비공개',spans:[],reason:''}}],sharedMappings:[],map:{revision:1,edits:{},memos:{'memo:one':{parentId:null,content:'독립 메모',createdBy:'owner'}}}},before=structuredClone(opening),g=preparationGraph(opening,'problem-solving','member');
 assert.deepEqual(g.nodes.map(n=>n.content),['독립 메모']);assert.equal(g.edges.length,0);assert.equal(agendaCards(opening,'problem-solving').length,6);assert.ok(agendaCards(opening,'problem-solving').every(c=>c.directOnly&&c.targetId==='memo:one'));assert.deepEqual(opening,before);
});

test('memo program preserves its 0.5 recommendation boundary and marks the interval above 0.3 as uncertain',async()=>{
 for(const [score,count,value] of [[.55,1,true],[.4,0,null],[.2,0,false]]){const r=response();r.answers.evidence.noul=score;const result=await recommendMemo(graph,memo,'test-secret',async()=>({ok:true,text:async()=>JSON.stringify(r)}));assert.equal(result.suggestions.length,count);assert.equal(result.trace.find(s=>s.op==='judge').judgments.evidence.value,value);}
});

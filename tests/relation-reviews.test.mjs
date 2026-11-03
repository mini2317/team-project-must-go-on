import {test} from 'node:test';
import assert from 'node:assert/strict';
import {reviewRelations} from '../functions/relation-reviews.mjs';
import {judgeRelation} from '../functions/relation-judgment.mjs';

// Map-added nodes only, so decision times come from map.nodes and change times from map.edits.
const graph={nodes:[{id:'p',role:'problem',content:'회의가 길어요'},{id:'s1',role:'solution',content:'안건 카드'},{id:'s2',role:'solution',content:'타이머'},{id:'b',role:'benefit',content:'시간이 줄어요'},{id:'lone',role:'solution',content:'혼자 남은 해결법'}],
 edges:[{from:'p',to:'s1'},{from:'p',to:'s2'},{from:'s1',to:'b'}]};
const opening=(reviews={},reviewChecks={})=>({map:{nodes:{p:{createdAt:1},s1:{createdAt:2},s2:{createdAt:5},b:{createdAt:3},lone:{createdAt:4}},edits:{s1:{content:'안건 카드로 모아요',updatedAt:10}},reviews,reviewChecks}});
const verdicts=(found,needed)=>Object.fromEntries(found.map(r=>[r.id,{fingerprint:r.fingerprint,needed}]));

test('관계 검토: rules find candidates, Jev decides which are shown, and a kept relation stays quiet until its facts change',()=>{
 const pending=reviewRelations(opening(),graph,{pending:true}),by=(list,kind)=>list.filter(r=>r.kind===kind);
 assert.deepEqual(by(pending,'changed').map(r=>[r.upperId,r.targetId]),[['s1','b']],'a child decided before its parent changed');
 assert.deepEqual(by(pending,'parallel').map(r=>[r.targetId,r.solutionIds]),[['s2',['s1','s2']]],'the newest of two solutions is asked');
 assert.deepEqual(reviewRelations(opening(),graph).map(r=>r.kind),['orphan'],'unjudged candidates stay hidden; a node left alone is a fact and shows');
 assert.deepEqual(reviewRelations(opening({},verdicts(pending,false)),graph).map(r=>r.kind),['orphan'],'Jev said no');
 const shown=reviewRelations(opening({},verdicts(pending,true)),graph);assert.deepEqual(shown.map(r=>r.kind).sort(),['changed','orphan','parallel']);
 assert.deepEqual(reviewRelations(opening({},verdicts(pending,true)),graph,{pending:true}),[],'judged candidates are not asked again');
 // Kept with the same fingerprint: quiet. The parent changed again: a new fingerprint, asked again.
 const kept=Object.fromEntries(shown.map(r=>[r.id,{fingerprint:r.fingerprint,outcome:'keep'}])),later=opening(kept,verdicts(pending,true));
 assert.deepEqual(reviewRelations(later,graph),[]);
 later.map.edits.s1.updatedAt=20;assert.deepEqual(reviewRelations(later,graph,{pending:true}).map(r=>r.kind),['changed']);
 // Editing the child after the parent's change answers it.
 const answered=opening();answered.map.edits.b={content:'시간이 많이 줄어요',updatedAt:12};
 assert.ok(!reviewRelations(answered,graph,{pending:true}).some(r=>r.kind==='changed'));
});

test('Jev reads the text before and after the change with the node below, and only a lean toward yes shows it',async()=>{
 let sent;const fetcher=score=>async(_url,options)=>{sent=JSON.parse(options.body);return {ok:true,text:async()=>JSON.stringify({model:'jev-1.13.0',answers:{review:{type:'noul',noul:score}}})};};
 const texts={upperRole:'problem',lowerRole:'effect',before:'회의가 길어요',after:'회의 시간이 길어요',lower:'결정 시간이 줄어요'};
 assert.deepEqual(await judgeRelation({kind:'changed'},texts,'key',fetcher(.4)),{model:'jev-1.13.0',score:.4,needed:false});
 assert.deepEqual(sent.state.nodes.map(n=>[n.id,n.excerpt]),[['upper_before','회의가 길어요'],['upper_after','회의 시간이 길어요'],['lower','결정 시간이 줄어요']]);
 assert.equal((await judgeRelation({kind:'parallel'},{problem:'P',solutions:['A','B']},'key',fetcher(.6))).needed,true);
 assert.equal(await judgeRelation({kind:'orphan'},{},'key',fetcher(.9)),null,'a fact needs no model');
});

test('a change is followed down the graph: Jev checks the children first and goes further only through one it judged affected',()=>{
 const chain={nodes:[{id:'p',role:'problem',content:'P'},{id:'s',role:'solution',content:'S'},{id:'m',role:'mechanism',content:'M'},{id:'late',role:'benefit',content:'L'}],edges:[{from:'p',to:'s'},{from:'s',to:'m'},{from:'s',to:'late'}]};
 const state=checks=>({map:{nodes:{p:{createdAt:1},s:{createdAt:2},m:{createdAt:3},late:{createdAt:20}},edits:{p:{content:'P2',updatedAt:10}},reviews:{},reviewChecks:checks}});
 const first=reviewRelations(state({}),chain,{pending:true});
 assert.deepEqual(first.map(r=>[r.targetId,r.pathIds]),[['s',[]]],'only the child first');
 const verdict=needed=>({[first[0].id]:{fingerprint:first[0].fingerprint,needed}});
 assert.deepEqual(reviewRelations(state(verdict(false)),chain,{pending:true}),[],'not affected: the walk stops');
 assert.deepEqual(reviewRelations(state(verdict(true)),chain,{pending:true}).map(r=>[r.upperId,r.targetId,r.pathIds]),[['p','m',['s']]],'affected: its own children are next, with the path; a node decided after the change is skipped');
});

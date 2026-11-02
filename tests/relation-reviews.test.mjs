import {test} from 'node:test';
import assert from 'node:assert/strict';
import {reviewRelations} from '../functions/relation-reviews.mjs';

// Map-added nodes only, so decision times come from map.nodes and change times from map.edits.
const graph={nodes:[{id:'p',role:'problem',content:'회의가 길어요'},{id:'s1',role:'solution',content:'안건 카드'},{id:'s2',role:'solution',content:'타이머'},{id:'b',role:'benefit',content:'시간이 줄어요'},{id:'lone',role:'solution',content:'혼자 남은 해결법'}],
 edges:[{from:'p',to:'s1'},{from:'p',to:'s2'},{from:'s1',to:'b'}]};
const opening=(reviews={})=>({map:{nodes:{p:{createdAt:1},s1:{createdAt:2},s2:{createdAt:5},b:{createdAt:3},lone:{createdAt:4}},edits:{s1:{content:'안건 카드로 모아요',updatedAt:10}},reviews}});

test('관계 검토 finds changed parents, nodes left alone and parallel solutions, and stays quiet once kept with the same facts',()=>{
 const found=reviewRelations(opening(),graph),by=kind=>found.filter(r=>r.kind===kind);
 assert.deepEqual(by('changed').map(r=>[r.upperId,r.targetId]),[['s1','b']],'a child decided before its parent changed');
 assert.deepEqual(by('orphan').map(r=>r.targetId),['lone']);
 assert.deepEqual(by('parallel').map(r=>r.targetId),['s2'],'the newest of two solutions is asked');
 // Kept with the same fingerprint: quiet. Revised elsewhere or new facts: raised again.
 const kept=Object.fromEntries(found.map(r=>[r.id,{fingerprint:r.fingerprint,outcome:'keep'}]));
 assert.deepEqual(reviewRelations(opening(kept),graph),[]);
 const later={...opening(kept)};later.map.edits.s1.updatedAt=20;
 assert.deepEqual(reviewRelations(later,graph).map(r=>r.kind),['changed'],'the parent changed again');
 // Editing the child after the parent's change answers it.
 const answered=opening();answered.map.edits.b={content:'시간이 많이 줄어요',updatedAt:12};
 assert.ok(!reviewRelations(answered,graph).some(r=>r.kind==='changed'));
});

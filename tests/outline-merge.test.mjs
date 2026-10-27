import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mergeOutline} from '../functions/outline-merge.mjs';

const s=(id,title,nodeIds=[])=>({id,title,nodeIds});
test('two people editing different slides from the same start keep both edits',()=>{
  const base=[s('a','A'),s('b','B')];
  assert.deepEqual(mergeOutline(base,[s('a','A 고침'),s('b','B')],[s('a','A'),s('b','B 고침')]),[s('a','A 고침'),s('b','B 고침')]);
});
test('the same slide changed on both sides takes the later save; adds and deletes are kept',()=>{
  const base=[s('a','A'),s('b','B'),s('c','C')];
  const mine=[s('a','내 A'),s('c','C'),s('m','내 새 장')],theirs=[s('a','남의 A'),s('b','B'),s('t','남의 새 장')];
  assert.deepEqual(mergeOutline(base,mine,theirs),[s('a','내 A'),s('m','내 새 장'),s('t','남의 새 장')],'b was deleted by me, c by them; both new slides stay');
  assert.deepEqual(mergeOutline(base,[s('a','A'),s('c','C')],[s('a','A'),s('b','B 고침'),s('c','C')]),[s('a','A'),s('b','B 고침'),s('c','C')],'a slide they changed is not lost to my delete');
});
test('order follows whoever reordered',()=>{
  const base=[s('a','A'),s('b','B')];
  assert.deepEqual(mergeOutline(base,[s('b','B'),s('a','A')],[s('a','A 고침'),s('b','B')]).map(x=>x.id),['b','a']);
  assert.deepEqual(mergeOutline(base,[s('a','A'),s('b','B 고침')],[s('b','B'),s('a','A')]).map(x=>x.id),['b','a']);
});

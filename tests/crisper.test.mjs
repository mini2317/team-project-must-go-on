import {test} from 'node:test';
import assert from 'node:assert/strict';
import {match,rule,component,checkPlan,additionPlan,nodeState} from '../functions/crisper.mjs';

const node=(id,role,content='')=>({id,kind:content?'element':'gap',role,content,...(content?{}:{temporary:true})});
const model={nodes:[node('p','problem','문제'),node('i','importance','불편'),node('s','solution'),node('e','effect','변화'),node('m','memo','메모')],
  edges:[{from:'p',to:'i'},{from:'i',to:'s'},{from:'s',to:'e'},{from:'e',to:'m',memo:true}]};
model.nodes[4].kind='memo';

test('rules match a hole by the shape around it and bind its neighbors',()=>{
  const found=match(model,rule('bridge'),model.nodes[2]);
  assert.deepEqual(Object.keys(found.bound),['importance','effect']);assert.equal(found.bound.effect.id,'e');
  assert.equal(match(model,rule('bridge-forward'),model.nodes[2]),null,'a filled effect is not a slot to fill');
  assert.equal(match(model,rule('need-check'),model.nodes[2]),null,'the focus role must fit');
  assert.deepEqual([...component(model,'p')].sort(),['e','i','p','s'],'memo links are not part of the judgment chain');
  assert.equal(nodeState(model.nodes[4]),'memo');
});

test('the server check refuses plans that break the type order or fill a slot that is no longer empty',()=>{
  const plan=additionPlan(model,{mode:'link',from:'i',target:'e'});
  assert.equal(plan.drafts[0].gapId,'s');assert.ok(checkPlan(model,plan));
  const filled={...model,nodes:model.nodes.map(n=>n.id==='s'?{...n,temporary:false,content:'해법'}:n)};
  assert.ok(!checkPlan(filled,plan),'the slot was filled meanwhile');
  assert.ok(!checkPlan(model,{drafts:[{role:'effect',from:['p'],to:[]}]}),'문제 → 기대효과 skips two steps');
  assert.ok(checkPlan(model,additionPlan(model,{mode:'append',from:'p',role:'importance'})));
  assert.ok(!checkPlan(model,null));
});

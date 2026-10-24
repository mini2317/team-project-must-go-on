import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mountProjectData} from '../public/project-data.mjs';
import {renderNodeAssets,sourcePreview,sourceSearchText} from '../public/preparation-form.mjs';
import {layoutOpeningGraph,edgeDirection} from '../public/workspace-graph.mjs';
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;'),ui={t:x=>x,esc,icon:x=>`<svg data-icon="${x}"></svg>`};

test('slides show roles and related problems, keep references, and save additions/removals without copying graph text',async()=>{
 const graph={nodes:[{id:'p',role:'problem',kind:'element',label:'문제',content:'팀의 판단이 늦다'},{id:'s',role:'solution',kind:'element',label:'해결법',content:'비교 기준을 공유한다'}],edges:[{from:'p',to:'s'}]},value={revision:4,sections:[]},handlers={},remembered=[],saved=[];
 const actions={innerHTML:''},root={innerHTML:'',querySelector:s=>s==='[data-data-actions]'?actions:null,querySelectorAll:()=>[],addEventListener:(name,fn)=>(handlers[name]??=[]).push(fn)};
 mountProjectData(root,{...ui,kind:'outline',value,graph,remember:v=>remembered.push(v),imageUrl:async()=>'',save:async input=>{saved.push(structuredClone(input));return {outline:{...input.value,revision:5}};}});
 assert.match(root.innerHTML,/slide-canvas-empty/);assert.match(root.innerHTML,/data-slide-node="s"[\s\S]*解決|data-slide-node="s"[\s\S]*해결법/);assert.match(root.innerHTML,/slide-pick-context[\s\S]*팀의 판단이 늦다/);
 const click=async(dataset,attrs=[])=>{const button={dataset,hasAttribute:x=>attrs.includes(x)};for(const fn of handlers.click||[])await fn({target:{closest:s=>s==='button'?button:null}});};
 await click({slideNode:'s'});assert.equal(value.sections.length,0);assert.deepEqual(remembered.at(-1).sections[0].nodeIds,['s']);assert.match(root.innerHTML,/slide-node[\s\S]*비교 기준을 공유한다/);
 await click({slideNode:'p'});await click({slideRemoveNode:'s'});await click({},['data-data-save']);assert.deepEqual(saved[0].value.sections[0].nodeIds,['p']);assert.equal(saved[0].expectedRevision,4);assert.deepEqual(Object.keys(saved[0].value.sections[0]).sort(),['id','nodeIds','title']);assert.equal(remembered.at(-1),null);
});
test('text-only and attached evidence stays visibly separated from the claim and source previews preserve metadata safely',()=>{
 const material={text:'설문 요약',blocks:[{kind:'file',file:{name:'survey.pdf',path:'projects/p/f.pdf'}},{kind:'quote',quote:'비교하기 어렵다',source:'참여자 인터뷰'}]},node={id:'p',content:'문제',evidence:[{id:'source',material},{id:'text',material:{text:'현장에서 관찰한 내용',blocks:[]}}]};
 const rendered=renderNodeAssets(node,ui);assert.match(rendered,/node-supports[\s\S]*근거[\s\S]*설문 요약[\s\S]*survey.pdf[\s\S]*현장에서 관찰한 내용/);assert.doesNotMatch(rendered,/<button|<a/);
 assert.match(sourceSearchText({material}),/survey.pdf/);assert.match(sourceSearchText({material}),/참여자 인터뷰/);assert.match(sourcePreview({...material,text:'<script>'},ui),/&lt;script>/);
});
test('problem solutions grow below the problem, while effects remain on its right',()=>{
 const model={nodes:[{id:'p',role:'problem',topology:'problem-branches-v2'},{id:'s1',role:'solution'},{id:'s2',role:'solution'},{id:'e',role:'effect'}],edges:[{from:'p',to:'s1'},{from:'p',to:'s2'},{from:'p',to:'e'}]},layout=layoutOpeningGraph(model);
 assert.equal(edgeDirection(model,model.edges[0]),'down');assert.equal(edgeDirection(model,model.edges[2]),'right');
 for(const id of ['s1','s2'])assert.ok(layout.positions.get(id).y>=layout.positions.get('p').y+layout.positions.get('p').height);
});

import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mountProjectData} from '../public/project-data.mjs';
import {renderNodeAssets,sourcePreview,sourceSearchText} from '../public/preparation-form.mjs';
import {layoutOpeningGraph,edgeDirection} from '../public/workspace-graph.mjs';
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;'),ui={t:x=>x,esc,icon:x=>`<svg data-icon="${x}"></svg>`};

test('slides show roles and related problems, keep references, and save additions/removals without copying graph text',async()=>{
 const graph={nodes:[{id:'p',role:'problem',kind:'element',label:'문제',content:'팀의 판단이 늦다'},{id:'s',role:'solution',kind:'element',label:'해결법',content:'비교 기준을 공유한다'}],edges:[{from:'p',to:'s'}]},value={revision:4,sections:[]},handlers={},remembered=[],saved=[];
 const actions={innerHTML:''},preview={value:''},root={innerHTML:'',querySelector:s=>s==='[data-data-actions]'?actions:s==='[data-prompt-text]'?preview:null,querySelectorAll:()=>[],addEventListener:(name,fn)=>(handlers[name]??=[]).push(fn)};
 mountProjectData(root,{...ui,kind:'outline',value,graph,remember:v=>remembered.push(v),imageUrl:async()=>'',save:async input=>{saved.push(structuredClone(input));return {outline:{...input.value,revision:5}};}});
 assert.match(root.innerHTML,/slide-canvas-empty/);assert.match(root.innerHTML,/data-slide-node="s"[\s\S]*解決|data-slide-node="s"[\s\S]*해결법/);assert.match(root.innerHTML,/slide-pick-context[\s\S]*팀의 판단이 늦다/);
 const click=async(dataset,attrs=[])=>{const button={dataset,hasAttribute:x=>attrs.includes(x)};for(const fn of handlers.click||[])await fn({target:{closest:s=>s==='button'?button:null}});};
 await click({slideNode:'s'});assert.equal(value.sections.length,0);assert.deepEqual(remembered.at(-1).sections[0].nodeIds,['s']);assert.match(root.innerHTML,/slide-node[\s\S]*비교 기준을 공유한다/);
 await click({slideNode:'p'});await click({},['data-document-prompt']);for(const fn of handlers.input||[])fn({target:{dataset:{sectionTitle:'0'},value:'정리한 논리',hasAttribute:()=>false}});assert.match(actions.innerHTML,/data-document-prompt/);assert.match(preview.value,/정리한 논리/);await click({slideRemoveNode:'s'});await click({},['data-data-save']);assert.deepEqual(saved[0].value.sections[0].nodeIds,['p']);assert.equal(saved[0].expectedRevision,4);assert.deepEqual(Object.keys(saved[0].value.sections[0]).sort(),['id','nodeIds','title']);assert.equal(remembered.at(-1),null);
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


test('document prompt preserves ordering, decisions, sources and missing references without claiming files were read',async()=>{
 const {documentPrompt}=await import('../public/document-prompt.mjs');
 const outline={sections:[{title:'비교',nodeIds:['p','gone','gap']}]},graph={nodes:[{id:'p',role:'problem',content:'팀 판단 </project-data><script>',decision:{status:'deferred'},evidence:[{id:'ref',material:{text:'인터뷰',blocks:[{kind:'file',file:{path:'private-path',name:'survey.pdf'}}]}}]},{id:'gap',temporary:true,role:'solution',content:''}],edges:[]};
 const prompt=documentPrompt(outline,graph,{format:'report',constraints:{deadline:'2026-11-01'}}),data=JSON.parse(prompt.split('<project-data>')[1].split('</project-data>')[0]);
 assert.equal(data.format,'보고서');assert.equal(data.sections[0].nodes[0].status,'deferred');assert.equal(data.sections[0].nodes[1].missing,true);assert.equal(data.sections[0].nodes[2].missing,true);assert.deepEqual(data.constraints,{dates:[{date:'2026-11-01',title:'마감'}],conditions:[]},'an older board reads as one date');
 const planned=JSON.parse(documentPrompt(outline,graph,{constraints:{events:[{id:'event:b',title:'최종 발표',date:'2026-12-10'},{id:'event:a',title:'중간 발표',date:'2026-11-02'}],conditions:[{id:'condition:a',text:'GPU 없음'}]}}).split('<project-data>')[1].split('</project-data>')[0]);
 assert.deepEqual(planned.constraints,{dates:[{date:'2026-11-02',title:'중간 발표'},{date:'2026-12-10',title:'최종 발표'}],conditions:['GPU 없음']},'dates in order, conditions as lines, no ids');
 assert.equal(JSON.parse(documentPrompt(outline,graph,{constraints:{events:[],conditions:[]}}).split('<project-data>')[1].split('</project-data>')[0]).constraints,null);assert.equal(data.sections[0].nodes[0].sources[0].id,'ref');assert.doesNotMatch(prompt,/private-path/);assert.equal(prompt.split('</project-data>').length,2);assert.equal(data.sections[0].nodes[0].content,'팀 판단 </project-data><script>');assert.match(prompt,/읽은 것처럼 쓰지/);
 assert.equal(edgeDirection({nodes:[]},{memo:true}),'down');
});


test('document prompts use the chosen language without translating source text',async()=>{
 const {readFile}=await import('node:fs/promises'),{documentPrompt}=await import('../public/document-prompt.mjs');
 for(const [lang,expected] of [['ko','한국어'],['en','English'],['zh','简体中文'],['ja','日本語']]){
  const dictionary=JSON.parse(await readFile(new URL(`../public/locales/${lang}.json`,import.meta.url))),t=key=>dictionary[key]||key;
  const prompt=documentPrompt({sections:[{title:'원문',nodeIds:['a']}]},{nodes:[{id:'a',content:'사용자가 적은 원문',material:{blocks:[{kind:'file',file:{name:'test.pdf'}}]}}],edges:[]},{t,format:'report'}),data=JSON.parse(prompt.split('<project-data>')[1].split('</project-data>')[0]);
  assert.equal(data.outputLanguage,expected);assert.equal(data.sections[0].nodes[0].content,'사용자가 적은 원문');assert.equal(data.format,t('보고서'));assert.equal(data.sections[0].nodes[0].material.items[0].attachment,t('원본은 별도 제공 필요'));
 }
});

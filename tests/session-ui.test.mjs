import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

// 브라우저 인증 초기화 없이 실제 후속 세션 렌더러의 빈 답변·초안 상태를 검사한다.
const source=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
const renderer=source.slice(source.indexOf('function sessionContent()'),source.indexOf('function historyContent()'));
function render({type='evidence',draft=null,answer=null}={}) {
  const session={id:'session',type,targetId:'target',question:'이 불편을 확인할 경험이나 자료는 무엇인가요?',answers:answer?[answer]:[],submittedCount:answer?1:0,confirmedCount:0};
  const room={id:'room',sessions:[session],nodes:[{id:'target',type:'observation',title:'다음 질문을 정하기 어렵다'}],members:[{id:'me',name:'팀원',preparation:'waiting'}],me:{id:'me',isOwner:true},llmEnabled:false};
  return runInNewContext(renderer+'\nsessionContent()',{
    room,TYPES:{evidence:'근거',solution:'해결안',decision:'결정'},openSession:()=>session,
    readLocal:()=>draft,draftKey:()=>'draft',pendingDraft:()=>false,
    heading:(title,subtitle)=>`<h1>${title}</h1><p>${subtitle}</p>`,badge:type=>type,esc:value=>String(value??''),
    evidenceInputs:value=>`<input name="sourceRef" value="${value?.sourceRef||''}">`
  });
}
test('empty followup sessions render a question and input without a draft',()=>{
  for(const type of ['evidence','solution','decision']) {
    const html=render({type});
    assert.ok(html.includes('이 불편을 확인할 경험이나 자료는 무엇인가요?'));
    assert.ok(html.includes('다음 질문을 정하기 어렵다'));
    assert.ok(html.includes('id="raw-answer"'));
    assert.ok(!html.includes('id="candidate-form"'));
  }
});
test('an analyzed answer without local storage renders evidence confirmation',()=>{
  const answer={memberId:'me',version:'v2',raw:'관찰 기록',candidate:{title:'관찰',detail:'원문',sourceRef:'현재 자료',method:'extractive'}};
  const html=render({answer});
  assert.ok(html.includes('id="candidate-form"'));
  assert.ok(html.includes('value="현재 자료"'));
});
test('evidence draft belongs to its answer version',()=>{
  const answer={memberId:'me',version:'v2',raw:'관찰 기록',candidate:{title:'관찰',detail:'원문',sourceRef:'현재 자료'}};
  const draft={answerVersion:'v2',sourceRef:'작성 중 출처',title:'작성 중 제목'};
  assert.ok(render({answer,draft}).includes('value="작성 중 출처"'));
  assert.ok(render({answer,draft}).includes('value="작성 중 제목"'));
  const stale=render({answer,draft:{...draft,answerVersion:'v1'}});
  assert.ok(stale.includes('value="현재 자료"'));
  assert.ok(!stale.includes('작성 중 출처'));
});
test('fitting an already mounted graph does not multiply its input handlers',()=>{
  const viewport=Object.assign(new EventTarget(),{clientWidth:1000,clientHeight:600,closest:()=>null});
  const context={AbortController,graphEvents:null,graphResize:null,graphView:null,graphScope:'all',graphSelection:null,busy:false,
    room:{id:'r'},graphData:{nodes:[{id:'p',type:'problem'}],edges:[]},graphLayout:{positions:new Map([['p',{x:62,y:62}]])},
    document:{querySelector:()=>viewport},placeGraph(){},applyGraphView(){},fitGraph:()=>({x:0,y:0,zoom:1}),ResizeObserver:class{observe(){}disconnect(){}}};
  const mount=source.slice(source.indexOf('function mountGraph('),source.indexOf('function placeGraph('));
  runInNewContext(mount+'\nmountGraph();mountGraph(true);',context);
  const arrow=new Event('keydown');Object.defineProperty(arrow,'key',{value:'ArrowRight'});viewport.dispatchEvent(arrow);
  assert.equal(context.graphView.x,-40);
  context.document.querySelector=()=>null;runInNewContext(mount+'\nmountGraph();',context);
  viewport.dispatchEvent(arrow);assert.equal(context.graphView.x,-40);
});

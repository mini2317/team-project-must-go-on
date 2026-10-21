import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {layoutGraph,edgeRoute,withRecommendedGaps} from '../public/graph.mjs';
import {createMock} from '../public/mock.mjs';
import {attachment,evidenceSources,sourceUrl} from '../public/evidence-file.mjs';

// 브라우저 인증 초기화 없이 실제 후속 세션 렌더러의 빈 답변·초안 상태를 검사한다.
const source=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
const helpers=source.slice(source.indexOf('function answerPicker('),source.indexOf('function previewGraph('));
const renderer=helpers+source.slice(source.indexOf('function evidenceKey('),source.indexOf('function collectionValues('))+source.slice(source.indexOf('function sessionContent()'),source.indexOf('function historyContent()'));
function render({type='evidence',draft=null,answer=null}={}) {
  const session={id:'session',type,targetId:'target',question:'이 불편을 확인할 경험이나 자료는 무엇인가요?',answers:answer?[answer]:[],submittedCount:answer?1:0,confirmedCount:0};
  const room={id:'room',sessions:[session],nodes:[{id:'target',type:'observation',title:'다음 질문을 정하기 어렵다'}],members:[{id:'me',name:'팀원',preparation:'waiting'}],me:{id:'me',isOwner:true},llmEnabled:false};
  return runInNewContext(renderer+'\nsessionContent()',{
    room,annotationField:null,inputAnswer:()=>answer,icon:()=>'',markedSource:x=>String(x??''),TYPES:{evidence:'근거',solution:'해결안',decision:'결정'},openSession:()=>session,
    readLocal:()=>draft,writeLocal:()=>{},draftKey:()=>'draft',pendingDraft:()=>false,evidenceSources,sourceUrl,recommendationDiagram:()=>'<svg>초안 연결 미리보기</svg>',
    heading:(title,subtitle)=>`<h1>${title}</h1><p>${subtitle}</p>`,badge:type=>type,esc:value=>String(value??''),
    evidenceInputs:value=>`<input name="sourceRef" value="${value?.sourceRef||''}">`
  });
}
test('empty followup sessions render a question and input without a draft',()=>{
  for(const type of ['solution','decision']) {
    const html=render({type});
    assert.ok(html.includes('이 불편을 확인할 경험이나 자료는 무엇인가요?'));
    assert.ok(html.includes('다음 질문을 정하기 어렵다'));
    assert.ok(html.includes('id="raw-answer"'));
    assert.ok(!html.includes('id="candidate-form"'));
  }
});
test('an analyzed followup answer renders its saved candidate',()=>{
  const answer={memberId:'me',version:'v2',raw:'관찰 기록',candidate:{title:'관찰',detail:'원문',sourceRef:'현재 자료',method:'extractive'}};
  const html=render({type:'solution',answer});
  assert.ok(html.includes('id="candidate-form"'));
  assert.ok(html.includes('>관찰</textarea>'));
});
test('a followup draft belongs to its answer version',()=>{
  const answer={memberId:'me',version:'v2',raw:'관찰 기록',candidate:{title:'관찰',detail:'원문',sourceRef:'현재 자료'}};
  const draft={answerVersion:'v2',sourceRef:'작성 중 출처',title:'작성 중 제목'};
  assert.ok(render({type:'solution',answer,draft}).includes('>작성 중 제목</textarea>'));
  const stale=render({type:'solution',answer,draft:{...draft,answerVersion:'v1'}});
  assert.ok(stale.includes('>관찰</textarea>'));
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

test('recommendation diagram uses actual context and keeps long Korean labels within cards',()=>{
  const code=source.slice(source.indexOf('function recommendationDiagram('),source.indexOf('function recommendationCard('));
  const title='가나다라마바사아자차카타파하'.repeat(5);
  const room={nodes:[{id:'a',type:'observation',title},{id:'unrelated',type:'problem',title:'보이면 안 되는 관련 없는 노드'}],edges:[]};
  const rec={key:'a:evidence',contextIds:['a'],reason:'근거가 없다',gap:{id:'g',type:'evidence',title:'근거 연결 필요',temporary:true,edges:[{from:'g',to:'a',relation:'supports',temporary:true}]}};
  const html=runInNewContext(code+'\nrecommendationDiagram(rec)',{room,rec,layoutGraph,edgeRoute,document:{body:{},createElement:()=>({getContext:()=>({measureText:t=>({width:[...t].reduce((sum,c)=>sum+(c.charCodeAt(0)>255?12:6),0)})})})},getComputedStyle:()=>({fontFamily:'sans-serif'}),esc:x=>String(x),TYPES:{observation:'불편',evidence:'근거'},evidenceSources,relationName:()=> '뒷받침'});
  assert.ok(html.includes('근거 연결 필요'));assert.ok(!html.includes('보이면 안 되는'));
  const lines=[...html.matchAll(/class="mini-title"[^>]*>([^<]*)</g)].map(m=>m[1]);assert.ok(lines.every(line=>line.length<=13));assert.ok(!lines.some(line=>line.endsWith('…')));assert.equal(lines.join(''),title+'근거 연결 필요');
  const heights=[...html.matchAll(/class="mini-node"[^>]*height="(\d+)"/g)].map(m=>Number(m[1]));assert.ok(heights.some(h=>h>146));
});
test('session hub shows multiple agendas and retains the selected agenda',()=>{
  const code=source.slice(source.indexOf('const agendaTitle='),source.indexOf('function sourcePanel('));
  const room={sessions:[{id:'one',meetingId:'m',status:'open',flow:'problem-selection',question:'첫 질문'},{id:'two',meetingId:'m',status:'open',flow:'problem-selection',question:'둘째 질문'}],nodes:[]};
  const html=runInNewContext(code+'\nsessionHubContent()',{room,selectedAgendaId:'two',activeMeeting:()=>({id:'m',title:'세션'}),preparingMeeting:()=>null,heading:(t,_subtitle,action)=>t+action,icon:()=>'',esc:x=>String(x??''),TYPES:{},sessionContent:()=>'<p>선택한 안건 입력</p>',recs:()=>'<section>추천 카드</section>'});
  assert.ok(html.includes('value="one"'));assert.ok(html.includes('value="two" selected'));assert.ok(html.includes('세션 마치기</button>'));assert.ok(html.includes('선택한 안건 입력'));
});

test('selected-node panel shows equal title and description once, with a readable source',()=>{
  const code=source.slice(source.indexOf('function nodeInspector('),source.indexOf('function mountGraph('));
  const node={id:'n',type:'subject',title:'대학생 팀원들',detail:'대학생 팀원들',source:'첫 문단.\n\n둘째 문단.',author:'작성자',reason:'범위를 확인하려고'};
  const room={nodes:[node],edges:[],meetings:[{id:'m',title:'세션 1'}],sessions:[]};
  const html=runInNewContext(code+'\nnodeInspector(node)',{node,room,sourceTraces:()=>[],TYPES:{subject:'대상'},icon:()=>'',esc:x=>String(x??''),markedSource:x=>x});
  assert.equal(html.split('대학생 팀원들').length-1,1);assert.ok(html.includes('첫 문단.\n\n둘째 문단.'));assert.ok(html.includes('범위를 확인하려고'));assert.ok(!html.includes('<details>'));
});

test('first experience uses one source document and a right-hand pen guide',()=>{
  const code=source.slice(source.indexOf('function steps('),source.indexOf('function previewGraph('))+source.slice(source.indexOf('function prepareContent('),source.indexOf('function reviewContent('));
  const answer={id:'a',version:'v',raw:'학생은 회의에서 질문을 못 정했다.',candidate:{fields:{who:'학생',when:'회의',what:'질문을 못 정했다'},analysis:{spans:[]}}};
  const session={flow:'problem-selection',answers:[answer],confirmedCount:0};
  const html=runInNewContext(code+'\nprepareContent(session)',{session,room:{},inputAnswer:()=>answer,readLocal:()=>null,draftKey:()=>'',pendingDraft:()=>false,icon:()=>'',esc:x=>String(x??''),markedSource:x=>x,annotationField:null,FIELD_LABELS:{who:'누가',when:'언제',what:'불편'},FOLLOW_UP:{who:'누구?',when:'언제?',what:'무엇?'}});
  assert.equal(html.split(answer.raw).length-1,1);assert.ok(html.includes('id="source-editor"'));assert.equal((html.match(/data-action="annotation-pen"/g)||[]).length,3);assert.ok(html.includes('session-navigator'));assert.ok(!html.includes('id="raw-answer"'));assert.ok(!html.includes('required'));assert.ok(!html.includes('data-action="publish" disabled'));
});


test('followup editor does not repeat equal node content in the optional description',()=>{
  const answer={memberId:'me',version:'v',raw:'질문을 먼저 고른다',candidate:{title:'질문을 먼저 고른다',detail:'질문을 먼저 고른다'}};
  const html=render({type:'solution',answer});
  assert.ok(html.includes('name="detail" maxlength="4000" placeholder="내용에 없는 맥락이 필요하면 덧붙이세요."></textarea>'));
});


test('pointer hit testing finds text and ignores blank space',()=>{
  const code=source.slice(source.indexOf('function strokeHits('),source.indexOf('function sourceGlyphs('));
  const hit=runInNewContext(code+';strokeHits');
  const glyphs=[{id:'a',rects:[{left:0,right:10,top:0,bottom:20}]},{id:'b',rects:[{left:20,right:30,top:0,bottom:20}]},{id:'c',rects:[{left:0,right:10,top:40,bottom:60}]}];
  assert.deepEqual(Array.from(hit(glyphs,{x:2,y:10},{x:28,y:10}),g=>g.id),['a','b']);
  assert.deepEqual(Array.from(hit(glyphs,{x:5,y:10},{x:5,y:50}),g=>g.id),['a','c']);
  assert.equal(hit(glyphs,{x:100,y:10},{x:100,y:50}).length,0);
  assert.equal(hit(glyphs,{x:5,y:30},{x:6,y:30}).length,0);
  assert.equal(hit(glyphs,{x:5,y:10},{x:5,y:10}).length,1);
});


test('confirmed opinions offer a visible next-action invitation to add another opinion',()=>{
  const answer={id:'a',memberId:'me',version:'v',raw:'의견 원문',candidate:{title:'의견',confirmed:true}};
  const html=render({type:'solution',answer});
  assert.ok(html.includes('다른 의견도 있나요?'));assert.equal((html.match(/다른 의견 추가/g)||[]).length,2);
  assert.ok(html.includes('class="answer-add full"'));assert.ok(!render().includes('다른 의견도 있나요?'));
});

test('final confirmation opens the actual graph, while an empty excluded result stays in the session',()=>{
  const code=source.slice(source.indexOf('function showPublishedGraph('),source.indexOf('function saveDraft('));
  for(const [nodes,expected] of [[[{sessionId:'new'}],'map'],[[{sessionId:'old'}],'session'],[[],'session']]){
    const context={room:{nodes},tab:'session',graphProject:'old'};runInNewContext(code+";showPublishedGraph('new');",context);
    assert.equal(context.tab,expected);if(expected==='map')assert.equal(context.graphProject,null);
  }
});


test('missing values show information below each field and the clicked button, then allow proceeding',()=>{
  const code=source.slice(source.indexOf('function showInfoBelow('),source.indexOf('async function saveSource('));
  const element=(id,value='')=>({id,value,attributes:{},className:'',classList:{add(){},contains(){return false;}},
    closest:()=>({classList:{add(){}}}),getAttribute(name){return this.attributes[name]||null;},setAttribute(name,value){this.attributes[name]=value;},
    after(note){this.nextElementSibling=note;},scrollIntoView(){}});
  const who=element('field-who'),when=element('field-when'),button=element('next');
  const form={id:'fields-form',dataset:{answerId:'a'},elements:{who,when,what:element('field-what','말하기 어렵다.')}};
  const context={room:{id:'r'},openSession:()=>({id:'s'}),warnedSteps:new Set(),document:{createElement:()=>element('')},icon:name=>`<svg data-icon="${name}"></svg>`,esc:String};
  const warn=runInNewContext(code+';warnIncomplete',context);
  assert.equal(warn(form,button),true);
  for(const field of [who,when]){
    assert.equal(field.nextElementSibling.className,'inline-info field-notice');
    assert.ok(field.nextElementSibling.innerHTML.includes('data-icon="info"'));
    assert.ok(field.nextElementSibling.innerHTML.includes('다음 논의'));
    assert.equal(field.attributes['aria-describedby'],field.nextElementSibling.id);
  }
  const note=button.nextElementSibling;
  assert.equal(note.className,'inline-info button-notice');assert.ok(note.innerHTML.includes('한 번 더 누르면'));assert.equal(note.attributes.role,'status');
  assert.equal(warn(form,button),false);assert.equal(button.nextElementSibling,note);
  form.dataset.answerId='b';assert.equal(warn(form,button),true);
});


test('moving on saves other answers and an unsubmitted new source without losing IDs or manual changes',async()=>{
  const data=new Map(),storage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)},mock=createMock(storage);
  const {room}=await mock.request('projects',{}),sid=room.sessions[0].id,request=(a,v)=>mock.request(a,v,'POST',room.id);
  for(const raw of ['학생은 회의에서 질문을 정하지 못했다.','팀원들은 온라인 회의에서 의견을 말하기 어렵다.']){
    let r=await request('answers',{sessionId:sid,append:true,raw});await request('summarize',{sessionId:sid,answerId:r.sessions[0].answers.at(-1).id});
  }
  const r=await mock.request('',undefined,'POST',room.id),session=r.sessions[0],[first,selected]=session.answers;
  const drafts=new Map([[first.id,{raw:first.raw,answerVersion:first.version,fields:{...first.candidate.fields,who:'직접 보완한 대상'}}],['new',{raw:'새로운 경험은 회의에서 말을 꺼내기 어렵다.'}]]);
  const code=source.slice(source.indexOf('async function saveOtherDrafts('),source.indexOf('async function prepareToProceed('));
  const context={room:r,session,readLocal:(k,f)=>drafts.get(k)??f,writeLocal:(k,v)=>drafts.set(k,v),draftKey:(_s,a)=>a?.id||'new',inputAnswer:()=>selected,request};
  await runInNewContext(code+';saveOtherDrafts(session)',context);
  const saved=context.room.sessions[0].answers;
  assert.equal(saved.length,3);assert.equal(saved[0].id,first.id);assert.equal(saved[1].id,selected.id);
  assert.equal(saved[0].candidate.fields.who,'직접 보완한 대상');assert.deepEqual(saved[1],selected);
  assert.equal(saved[2].raw,'새로운 경험은 회의에서 말을 꺼내기 어렵다.');assert.equal(drafts.get('new'),null);
  assert.equal(drafts.get(first.id).fields.who,'직접 보완한 대상');
});

function renderHub(room,selectedAgendaId) {
  const code=source.slice(source.indexOf('const agendaTitle='),source.indexOf('function sourcePanel('));
  return runInNewContext(code+';sessionHubContent()',{room,selectedAgendaId,activeMeeting:()=>room.meetings.find(m=>m.status==='open'&&m.phase!=='planning'),preparingMeeting:()=>room.meetings.find(m=>m.status==='open'&&m.phase==='planning'),heading:(t,p,a)=>`<h1>${t}</h1><p>${p}</p>${a}`,icon:()=>'',esc:x=>String(x??''),TYPES:{problem:'문제 정의',evidence:'근거'},sessionContent:()=>'<p>입력 화면</p>',recs:()=>'<section>이어서 살펴볼 주제</section>'});
}
test('without an active session the hub prepares agendas before opening any editor',()=>{
  const room={meetings:[{id:'m',status:'open',phase:'planning'}],sessions:[{id:'a',meetingId:'m',status:'open',type:'problem',flow:true,answers:[]}],nodes:[]};
  const html=renderHub(room,'a');assert.ok(html.includes('<h1>다음 세션 준비</h1>'));assert.ok(html.includes('이 안건으로 세션 시작'));assert.ok(html.includes('준비한 안건'));assert.ok(!html.includes('<p>입력 화면</p>'));assert.ok(!html.includes('data-action="open-agenda"'));assert.ok(!html.includes('세션 정리'));
  room.sessions=[];assert.ok(renderHub(room).includes('data-action="start-session" disabled'));
});
test('a completed agenda keeps its receipt while another agenda is still open',()=>{
  const room={meetings:[{id:'m',title:'세션 1',status:'open',phase:'active'}],sessions:[{id:'a',meetingId:'m',status:'published',type:'problem',flow:true},{id:'pending',meetingId:'m',status:'open',type:'problem',flow:true}],nodes:[{sessionId:'a'}]};
  const html=renderHub(room,'a');assert.ok(html.includes('agenda-receipt'));assert.ok(html.includes('맵에 연결했습니다'));assert.ok(html.includes('세션 마치기'));assert.ok(html.includes('이어서 살펴볼 주제'));assert.ok(!html.includes('guided-layout'));assert.ok(!html.includes('다음 논의를 선택'));assert.ok(!html.includes('wrap-session'));
});
test('selecting a missing node and assigning it leaves the map and current agenda in place',async()=>{
  const data=new Map(),mock=createMock({getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)}),created=await mock.request('projects',{example:true});
  let listener;const context={room:created.room,tab:'map',graphSelection:null,graphPanel:null,selectedAgendaId:created.room.sessions[0].id,busy:false,dirty:false,storageAvailable:true,activeMeeting:()=>null,render(){},toast(){},document:{addEventListener:(_name,fn)=>listener=fn,querySelector:()=>null}};
  context.request=(a,v)=>mock.request(a,v,'POST',context.room.id);
  const code=source.slice(source.indexOf("document.addEventListener('click', async e =>"),source.indexOf("window.addEventListener('beforeunload'"));runInNewContext(code,context);
  const rec=context.room.recommendations.find(r=>r.gap),selected=context.selectedAgendaId;
  await listener({target:{closest:()=>({dataset:{action:'select-gap',id:rec.gap.id}})}});assert.equal(context.tab,'map');assert.equal(context.graphSelection,rec.gap.id);assert.equal(context.graphPanel,'gaps');
  await listener({target:{closest:()=>({dataset:{action:'plan-rec',key:rec.key}})}});assert.equal(context.tab,'map');assert.equal(context.graphSelection,rec.gap.id);assert.equal(context.selectedAgendaId,selected);assert.equal(context.room.recommendations.find(r=>r.key===rec.key).plannedAgendaId,context.room.sessions.at(-1).id);
  const inspector=source.slice(source.indexOf('function gapInspector('),source.indexOf('function sessionContent()'))+source.slice(source.indexOf('function planAgendaButton('),source.indexOf('function recommendationCard('));
  const html=runInNewContext(inspector+';gapInspector(room.recommendations)',{...context,esc:String,icon:()=>'<svg></svg>'});assert.equal((html.match(/<article>/g)||[]).length,1);assert.ok(html.includes('안건으로 지정됨'));assert.ok(html.includes('disabled'));assert.ok(!html.includes('세션에서 안건 보기'));
});

test('the map marks assigned gaps and highlights its missing-content button only for visible gaps',()=>{
  const code=source.slice(source.indexOf('function nodeBody('),source.indexOf('function graphPaths('))+source.slice(source.indexOf('function nodeNote('),source.indexOf('function nodeInspector('));
  const room={id:'r',nodes:[{id:'p',type:'problem',title:'문제'}],edges:[],recommendations:[{targetIds:['p'],plannedAgendaId:'a',gap:{id:'g',type:'solution',title:'해결안 연결 필요',temporary:true,edges:[]}}]};
  const context={room,graphProject:'r',graphScope:'all',graphSelection:null,graphPanel:null,graphView:null,mapMode:'graph',selectedSourceId:null,showGaps:true,sourceTraces:()=>[],withRecommendedGaps,layoutGraph,graphPaths:()=>'',activeMeeting:()=>null,heading:()=>'',icon:name=>`<svg data-icon="${name}"></svg>`,esc:x=>String(x??''),TYPES:{problem:'문제 정의',solution:'해결안'}};
  const render=()=>runInNewContext(code+';function nodeSizes(){return {}};mapContent()',context);
  const html=render();assert.ok(html.includes('small has-gaps'));assert.ok(html.includes('빠진 부분 표시 \/ 1'));assert.ok(/is-empty\s+is-planned/.test(html));assert.ok(html.includes('다음 회의 안건으로 지정됨'));assert.ok(html.includes('data-icon="check"'));assert.ok(html.includes('해결안 누락 \/ 안건으로 지정됨'));
  room.recommendations=[];const complete=render();assert.ok(!complete.includes('has-gaps'));assert.ok(!complete.includes('안건으로 지정됨'));
  room.recommendations=[{targetIds:['not-visible'],gap:{id:'hidden',temporary:true}}];assert.ok(!render().includes('has-gaps'));
});

test('session start follows concise agendas and icon-only removal retains its accessible name',()=>{
  const room={meetings:[{id:'m',status:'open',phase:'planning'}],sessions:[{id:'a',meetingId:'m',status:'open',type:'problem',flow:true,answers:[]}],nodes:[]};
  const html=renderHub(room,'a'),start=html.indexOf('data-action="start-session"'),list=html.indexOf('class="agenda-list"');
  assert.ok(start>list);assert.ok(html.lastIndexOf('<footer class="session-start">',start)>list);assert.equal((html.match(/data-action="start-session"/g)||[]).length,1);
  assert.ok(html.includes('이 안건으로 세션 시작하기'));assert.ok(html.includes('aria-label="안건 1 제외" title="안건 제외"></button>'));assert.ok(html.includes('<h3 class="agenda-kind">문제 정의</h3>'));for(const text of ['어떤 문제를 함께 다룰까요?','준비한 안건을 확인했다면','아래 주제에서 안건을 지정하거나'])assert.ok(!html.includes(text));
  room.sessions.push({id:'e',meetingId:'m',status:'open',type:'evidence',question:'이 불편을 확인한 자료는 무엇인가요?',targetId:'claim',answers:[]});room.nodes.push({id:'claim',title:'다음 질문을 정하기 어렵다'});const specific=renderHub(room,'a');assert.ok(specific.includes('이 불편을 확인한 자료는 무엇인가요?'));assert.ok(specific.includes('다음 질문을 정하기 어렵다'));
});
test('active agenda management explains deferral and recoverable removal behind a named control',()=>{
  const room={meetings:[{id:'m',title:'세션 1',status:'open',phase:'active'}],sessions:[{id:'a',meetingId:'m',status:'open',type:'problem',flow:true}],nodes:[]};
  const html=renderHub(room,'a');assert.ok(html.includes('<details class="agenda-management">'));assert.ok(html.includes('안건 관리</summary>'));assert.ok(html.includes('다음에 이어가기'));assert.ok(html.includes('작성 내용을 보관하고 안건을 보류'));assert.ok(html.includes('이 세션에서 제외'));assert.ok(html.includes('다시 복구할 수 있습니다'));assert.ok(!html.includes('>보류</button>'));assert.ok(!html.includes('aria-label="현재 안건 제외"'));
  room.sessions[0].status='published';const completed=renderHub(room,'a');assert.ok(!completed.includes('data-action="defer-agenda"'));assert.ok(completed.includes('data-action="archive-agenda"'));
});

test('the agenda management menu closes outside and remains open for clicks inside',async()=>{
  let listener;const inside={closest:()=>null},outside={closest:()=>null},menu={open:true,contains:target=>target===inside};
  const code=source.slice(source.indexOf("document.addEventListener('click', async e =>"),source.indexOf("window.addEventListener('beforeunload'"));
  runInNewContext(code,{document:{addEventListener:(_event,fn)=>listener=fn,querySelector:()=>menu.open?menu:null}});
  await listener({target:inside});assert.equal(menu.open,true);await listener({target:outside});assert.equal(menu.open,false);
});

test('prepared agenda footer offers map browsing immediately above the start action',()=>{
  const room={sessions:[],meetings:[],nodes:[]};const html=renderHub(room);
  assert.ok(html.includes('data-action="browse-agendas"'));assert.ok(html.indexOf('data-action="browse-agendas"')<html.indexOf('data-action="start-session"'));
});
test('legacy evidence agendas continue inside their original agenda without extraction or a private step',()=>{
  const html=render({type:'evidence',answer:{id:'old-answer',raw:'이전 설명',attachment:{id:'file',name:'자료.pdf',kind:'pdf'}}});
  assert.ok(html.includes('data-action="collect-evidence"'));assert.ok(!html.includes('id="answer-form"'));assert.ok(!html.includes('파일에서 추출'));assert.ok(!html.includes('id="candidate-form"'));
});
test('the evidence inspector accepts multiple source kinds without a document viewer or duplicate title input',()=>{
  const code=source.slice(source.indexOf('function evidenceSourceRow('),source.indexOf('function collectionValues('));
  const node={id:'e',type:'evidence',status:'draft',title:'근거 설명',sources:[{id:'u',type:'url',url:'javascript:alert(1)'},{id:'q',type:'quote',text:'  인용\n다음  ',reference:'관찰'},{id:'f',type:'file',file:{id:'file',name:'관찰.pdf',kind:'pdf'}}]};
  const html=runInNewContext(code+';evidenceInspector(node)',{node,room:{nodes:[node,{id:'o',type:'observation',title:'불편'}],edges:[{from:'e',to:'o',relation:'supports'}]},evidenceSources,sourceUrl,icon:()=>'',esc:x=>String(x??'').replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;'),TYPES:{observation:'불편'}});
  assert.ok(html.includes('type="file"'));assert.ok(!html.includes('type="file" multiple'));assert.ok(html.includes('작성 중 \/ 맵에 표시됨'));assert.ok(html.includes('  인용\n다음  '));assert.ok(html.includes('관찰.pdf'));assert.ok(!html.includes('href="javascript:'));assert.ok(!html.includes('file-preview'));assert.ok(!html.includes('name="title"'));assert.ok(html.includes('name="description"'));
});

test('editing an attachment note preserves the selected citation without copying it into the note',()=>{
  const code=source.slice(source.indexOf('function saveDraft('),source.indexOf('function chooseAgenda('));
  const file={id:'file',name:'자료.txt',kind:'text'},quote='  파일 인용\n다음 줄  ',ref={...file,page:1,start:0,end:quote.length};
  const mine={raw:'내 설명',version:'v',candidate:{title:'검토한 주장',sourceFile:ref,sourceExcerpt:quote,sourceRef:'자료.txt'}};
  const elements={'raw-answer':{value:'내 설명 수정'},'evidence-attachment':{value:JSON.stringify(file)}};let stored;
  runInNewContext(code+';saveDraft({target:{id:"raw-answer",closest:()=>null}})',{room:{},dirty:false,storageAvailable:true,openSession:()=>({id:'s'}),inputAnswer:()=>mine,readLocal:()=>({raw:mine.raw,attachment:file,...mine.candidate}),draftKey:()=>'',writeLocal:(_key,value)=>stored=value,document:{getElementById:id=>elements[id]},attachment:JSON.parse});
  assert.equal(stored.raw,'내 설명 수정');assert.equal(stored.sourceExcerpt,quote);assert.equal(stored.sourceFile.id,'file');assert.equal(stored.title,'검토한 주장');
});

test('moving an edited attachment note back to review keeps the prepared node and reason',async()=>{
  const code=source.slice(source.indexOf('async function saveSource('),source.indexOf('async function saveCandidate('));
  const file={id:'file',name:'자료.txt',kind:'text'},mine={id:'a',raw:'이전 설명',version:'old',candidate:{title:'준비한 근거',reason:'선택한 이유'}};
  const s={id:'s',type:'evidence',answers:[mine]},saved={...mine,raw:'수정한 설명',version:'new',attachment:file,candidate:{title:'새 분석 제목'}};
  const latest={raw:'수정한 설명',attachment:file,title:'준비한 근거',reason:'선택한 이유',sourceFile:null};let stored;
  const context={s,attachment,inputAnswer:()=>mine,draftKey:()=> 'draft',inputKey:()=> 'input',readLocal:()=>latest,writeLocal:(key,value)=>{if(key==='draft')stored=value;},document:{getElementById:()=>null},getEvidenceFile:async()=>({}),request:async()=>({sessions:[{...s,answers:[saved]}]}),dirty:true,annotationField:null};
  await runInNewContext(code+';saveSource(s,"수정한 설명")',context);
  assert.equal(stored.raw,'수정한 설명');assert.equal(stored.title,'준비한 근거');assert.equal(stored.reason,'선택한 이유');assert.equal(stored.answerVersion,'new');
});

test('a session completed with its final agenda shows next preparation and completed history',()=>{
  const room={meetings:[{id:'done',title:'세션 1',status:'published',phase:'active'}],sessions:[{id:'a',meetingId:'done',status:'published',type:'problem',flow:true,answers:[]}],nodes:[]};
  const html=renderHub(room);assert.ok(html.includes('<h1>다음 세션 준비</h1>'));assert.ok(!html.includes('data-action="close-meeting"'));assert.ok(!html.includes('id="agenda-picker"'));
  const history=source.slice(source.indexOf('function historyContent('),source.indexOf('function render('));
  const rendered=runInNewContext(history+';historyContent()',{room,heading:()=>'',esc:x=>String(x??''),TYPES:{}});assert.ok(rendered.includes('세션 1 \/ 완료'));assert.ok(!rendered.includes('진행 중'));
});

test('an evidence agenda lists independent nodes, edits one at a time and previews all of their live connections',()=>{
  const code=source.slice(source.indexOf('function evidenceKey('),source.indexOf('function collectionValues('));
  const s={id:'agenda',type:'evidence',targetId:'target',question:'근거를 모으자',answers:[]},nodes=[{id:'target',type:'observation',title:'불편'},{id:'e1',type:'evidence',sessionId:'agenda',title:'첫 번째 관찰',status:'draft',sources:[]},{id:'e2',type:'evidence',sessionId:'agenda',title:'두 번째 조사',status:'draft',sources:[{id:'q',type:'quote',text:'정확한 인용',reference:'조사 기록'}]}];
  let previewIds;
  const html=runInNewContext(code+';evidenceAgenda(s)',{s,room:{id:'room',nodes,edges:[{from:'e1',to:'target',relation:'supports'},{from:'e2',to:'target',relation:'challenges'}]},readLocal:()=> 'e2',writeLocal:()=>{},evidenceSources,sourceUrl,icon:()=>'',esc:x=>String(x??''),TYPES:{observation:'불편'},recommendationDiagram:r=>{previewIds=r.contextIds;return '<svg></svg>';}});
  assert.deepEqual(Array.from(previewIds),['target','e1','e2']);assert.equal((html.match(/data-action="select-evidence"/g)||[]).length,2);assert.equal((html.match(/id="evidence-form"/g)||[]).length,1);assert.ok(html.includes('>두 번째 조사</textarea>'));assert.ok(html.includes('data-action="new-agenda-evidence"'));assert.ok(html.includes('data-action="finish-evidence-agenda"'));assert.ok(html.includes('id="agenda-evidence-files" type="file" multiple'));assert.ok(html.includes('근거 2개 \/ 작성 중 2개'));
});

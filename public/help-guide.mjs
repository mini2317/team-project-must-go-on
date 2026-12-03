import {closeCoach} from './coach-marks.mjs';
import {playWelcomeScene} from './welcome-scene.mjs';
const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const HELP_GUIDE={
 start:{mark:'next',label:'빠른 시작',title:'처음 쓸 때 하는 일',intro:'프로젝트를 만들거나, 팀원에게 받은 초대 코드로 들어온 다음에 해요.',quick:[
  ['meeting','회의를 모아요','회의록을 적거나 파일, 노션에서 가져와요.','논의 › 함께 논의하기'],
  ['decisions','결정을 골라요','정리된 후보를 채택하거나 제외해요.','논의 › 회의 내용 정리'],
  ['ai','내 AI를 연결해요','AI가 팀 결정을 읽고 작업해요.','AI 연결'],
  ['documents','결과물을 받아요','보고서와 PPT를 맡기고 파일로 받아요.','보고서 / PPT']
 ]},
 meeting:{mark:'session',label:'회의록 정리',title:'회의록에서 결정을 골라 남겨요.',intro:'회의 문서에 나눈 이야기를 모으고, 정리 결과를 검토한 뒤 반영해요.',steps:[
  ['문서마다 나눠 가져와요','PDF, DOCX, 텍스트 파일, 노션 문서는 문서마다 탭으로 열려요. 본문과 표는 그 자리에서 고치고, 원본 파일은 내려받을 수 있어요.'],
  ['정리 방식과 결과를 확인해요','서비스에서 정리 또는 내 AI로 정리를 고르세요. 결과에서 추출한 문구와 인용한 원문을 확인하고, 잘못 읽었으면 고치세요.'],
  ['연결을 확인한 뒤 마쳐요','추출한 항목은 트리에서 관련 결정 아래로 끌어 놓을 수 있어요. 휴대폰에서는 항목과 연결할 대상을 차례로 고르세요. 마지막 반영 전까지는 현재 맥락이 바뀌지 않아요.']
 ],note:'파일은 10MB, 회의 문서 전체는 합계 20,000자까지예요. 스캔한 PDF는 글자를 선택할 수 있는 PDF로 변환해 가져와 주세요.'},
 decisions:{mark:'solution',label:'결정과 근거',title:'무엇을 정했고 왜 정했는지 함께 읽어요.',intro:'공동 맥락은 팀과 각자가 확인한 결정, 그 이유와 관련 자료를 모아 둔 내용이에요. 아이디어 화면은 이 내용을 읽고 고치는 곳이에요.',steps:[
  ['프로젝트와 구현은 무엇이 다른가요?','프로젝트에서는 해결할 문제, 해결법, 기대효과와 범위 등을 종류별로 봐요. 구현에서는 해결법 아래에 기능, 기술과 규칙 등을 연결한 트리로 봐요.'],
  ['채택, 제외, 검토 필요는 무엇인가요?','채택은 현재 사용할 결정이에요. 제외는 현재 기준에서 빼는 것이며 기록은 남아요. 검토 필요는 다시 확인할 내용이에요. 결정 옆의 관련 자료와 기록을 열면 근거와 바뀐 이유를 읽을 수 있어요.'],
  ['이름이 붙은 동그라미는 무엇인가요?','한 사람이 확인해 올린 결정에는 그 사람의 이름이 붙어요. 공동 맥락에 이미 들어간 결정이지만, 팀원 모두가 동의했다는 뜻은 아니에요. 팀은 논의에서 다시 확인하거나 고칠 수 있어요.']
 ]},
 ai:{mark:'spark',label:'내 AI 연결',title:'팀의 맥락을 내가 쓰는 AI와 함께 써요.',intro:'Claude Code, Codex, Antigravity 중 내가 쓰는 도구를 연결해요. 개인 설정과 프로젝트의 AI 작업에서 같은 연결을 관리할 수 있어요.',steps:[
  ['한 번 연결하고 접근을 정해요','AI 연결에서 도구를 골라 안내대로 연결하세요. 연결 프로그램이 켜져 있어야 서비스에서 보낸 요청을 받아요. 프로젝트별 접근은 설정에서 켜거나 끌 수 있어요.'],
  ['팀이 고른 환경을 적용해요','팀 AI 설정에서 사용할 스킬과 도구를 고르고, 적용하기로 내 환경에 반영해요. 적용이 필요한 항목이나 연결 상태는 AI 작업 화면에서 확인하세요.'],
  ['기준과 다르면 사용자에게 물어요','AI는 작업에 관련된 결정과 자료를 읽어요. 기존 결정과 다르거나 새 선택이 필요하면 원래 AI 대화에서 사용자에게 확인하고, 확인한 결정을 맥락에 올려요. 서비스 안에서 다시 대화할 필요는 없어요.']
 ]},
 documents:{mark:'document-outline',label:'보고서와 PPT',title:'개요와 근거를 정하고 파일로 받아요.',intro:'보고서 / PPT에서 중간 발표나 최종 발표처럼 목적이 다른 개요를 따로 만들 수 있어요.',steps:[
  ['개요와 청중을 정해요','전달할 순서와 내용을 쓰고 관련 결정을 담으세요. 받을 형식과 청중을 고르면 AI가 그 조건에 맞춰 문서를 만들어요.'],
  ['양식을 고르고 내 AI에 요청해요','양식을 넣지 않으면 기본 양식을 적용해요. 학교나 팀이 정한 파일이 있으면 그 양식을 우선해요. 요청을 받을 AI와 모델도 선택할 수 있어요.'],
  ['보고서는 내 AI와 대화하며 만들어요','요청 카드에서 AI 대화를 열거나 표시된 명령을 터미널에 붙여 넣으세요. 함께 고친 뒤 AI에게 올려 달라고 말하면 결과물에 저장돼요.'],
  ['결과물을 확인하고 이어서 고쳐요','결과물에서 파일을 미리 보거나 내려받으세요. 이어서 작업할 수 있는 파일은 이전 요청과 작업 맥락을 함께 가져와 수정하고 다음 버전으로 남겨요. 참고 문서와 회의록은 자료실, 결정의 변경은 기록에서 찾아요.']
 ]}
};
export const HELP_EXAMPLES={
 start:{file:'help-review.webp',width:1100,height:494,alt:'회의에서 나온 결정을 확인하고 기존 결정 아래에 연결하는 예시 화면',caption:'회의록에서 정리한 항목을 확인하고, 오른쪽 트리에서 어디에 연결할지 정해요.'},
 meeting:{file:'help-meeting.webp',width:1100,height:708,alt:'가져온 회의록이 문서별 탭과 표로 열리는 예시 화면',caption:'파일이나 노션에서 가져온 문서는 탭마다 따로 열려요. 본문과 표를 누르면 바로 수정할 수 있어요.'},
 decisions:{file:'help-decisions.webp',width:1100,height:459,alt:'종류별로 정리된 프로젝트 결정과 채택 상태를 보여주는 예시 화면',caption:'아이디어에서 현재 결정과 상태를 읽고 고쳐요. 연결한 자료와 기록에서 근거를 확인할 수 있어요.'},
 ai:{file:'help-ai.webp',width:850,height:491,alt:'AI 도구를 선택하고 연결 안내를 받는 예시 화면',caption:'내가 쓰는 도구를 고르고 연결 프롬프트를 복사해 그 AI에 붙여 넣으세요. 연결이 끝나면 상태를 확인해요.'},
 documents:{file:'help-documents.webp',width:1020,height:655,alt:'발표 양식과 청중 및 출력 형식을 고르는 예시 화면',caption:'개요를 적은 다음 양식과 청중, 받을 파일 형식을 정해요. 내 AI에 요청하면 선택한 조건을 함께 전달해요.'}
};
// Same drawings as the sidebar tabs (app.js ICONS): 논의, 아이디어, AI 작업, 보고서 / PPT.
const ICONS={
 next:'<path d="M4 12h16m-6-6 6 6-6 6"/>',
 session:'<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M8 9h8m-8 6h5M9 2v4m6-4v4"/>',
 solution:'<path d="M8 15a7 7 0 1 1 8 0l-1 3H9l-1-3Zm1 6h6m-6-3h6"/>',
 spark:'<path d="m12 3 2.5 6.5L21 12l-6.5 2.5L12 21l-2.5-6.5L3 12l6.5-2.5L12 3Z"/>',
 'document-outline':'<path d="M14 2H5v20h14V7l-5-5Zm0 0v6h5M8 12h.01m3 0h5m-8 4h.01m3 0h5"/>'
};
export function helpMark(name,size=18){
 return ICONS[name]?`<svg class="help-mark" viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name]}</svg>`:'';
}
const markOf=id=>HELP_GUIDE[id]?.mark;
// The start page shows the landing's moving scene (workspace.mjs registers how to draw it; welcome-scene.mjs plays it).
let scene=null;
export const setHelpScene=draw=>{scene=draw;};
export function playHelpScene(root){
 const stage=root?.querySelector?.('[data-help-scene] [data-welcome-stage]');
 if(!stage||stage.dataset.playing)return;
 stage.dataset.playing='1';playWelcomeScene(stage,{bar:stage.parentElement.querySelector('[data-scene-bar]')});
}
export function helpGuideContent(topic,{t=x=>x}={}){
 const key=Object.hasOwn(HELP_GUIDE,topic)?topic:'start',page=HELP_GUIDE[key],example=HELP_EXAMPLES[key];
 const figure=`<figure class="help-example"><a href="./${example.file}" target="_blank" rel="noopener" aria-label="${escape(t('예시 화면 크게 보기'))}"><img src="./${example.file}" alt="${escape(t(example.alt))}" width="${example.width}" height="${example.height}"></a><figcaption><span>${escape(t('예시 화면'))}<a class="help-image-expand" href="./${example.file}" target="_blank" rel="noopener">${escape(t('크게 보기'))} ↗</a></span>${escape(t(example.caption))}</figcaption></figure>`;
 const head=`<h3>${escape(t(page.title))}</h3><p class="help-intro">${escape(t(page.intro))}</p>`;
 if(page.quick)return `${head}${scene?`<div class="help-scene" data-help-scene>${scene()}</div>`:''}<ol class="help-quick">${page.quick.map(([id,title,line,where],i)=>`<li><button type="button" class="help-quick-card help-tone-${id}" data-help-topic="${id}" title="${escape(t(line))}"><span class="help-quick-top">${helpMark(HELP_GUIDE[id].mark,28)}<small>${i+1}</small></span><strong>${escape(t(title))}</strong><span class="help-quick-where">${escape(t(where))}</span></button></li>`).join('')}</ol>`;
 const steps=`<ol class="help-steps">${page.steps.map(([title,body],i)=>`<li><span class="help-step-number" aria-hidden="true">${i+1}</span><div><h4>${escape(t(title))}</h4><p>${escape(t(body))}</p></div></li>`).join('')}</ol>`;
 return `${head}${figure+steps}${page.note?`<p class="help-note">${escape(t(page.note))}</p>`:''}`;
}
export function helpGuidePage({topic='start',t=x=>x}={}){
 const key=Object.hasOwn(HELP_GUIDE,topic)?topic:'start';
 const nav=Object.entries(HELP_GUIDE).map(([id,page])=>`<button type="button" data-help-topic="${id}" aria-current="${id===key?'page':'false'}">${helpMark(markOf(id),18)}${escape(t(page.label))}</button>`).join('');
 return `<section class="help-inline" data-help-inline><div class="help-layout"><nav aria-label="${escape(t('안내 주제'))}">${nav}</nav><article class="help-content">${helpGuideContent(key,{t})}</article></div></section>`;
}
let active=null;
export function openHelpGuide({topic='start',t=x=>x,doc=globalThis.document,returnFocus}={}){
 closeCoach();if(active){active.close();active.remove();active=null;}
 const before=returnFocus||doc.activeElement,dialog=doc.createElement('dialog');active=dialog;
 dialog.className='help-dialog';dialog.setAttribute('aria-labelledby','help-guide-title');
 dialog.innerHTML=`<header><h2 id="help-guide-title">${escape(t('사용 안내'))}</h2><button type="button" class="icon-button help-close" aria-label="${escape(t('닫기'))}" data-help-close>×</button></header><div class="help-layout"><nav aria-label="${escape(t('안내 주제'))}">${Object.entries(HELP_GUIDE).map(([id,page])=>`<button type="button" data-help-topic="${id}">${helpMark(markOf(id),18)}${escape(t(page.label))}</button>`).join('')}</nav><article class="help-content"></article></div>`;
 const choose=id=>{const key=Object.hasOwn(HELP_GUIDE,id)?id:'start';for(const button of dialog.querySelectorAll('[data-help-topic]'))button.setAttribute('aria-current',button.dataset.helpTopic===key?'page':'false');const content=dialog.querySelector('.help-content');content.innerHTML=helpGuideContent(key,{t});content.scrollTop=0;playHelpScene(content);};
 dialog.addEventListener('click',e=>{
  if(e.target===dialog){
   const r=dialog.getBoundingClientRect?.();
   if(!r||!r.width||e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom){dialog.close();return;}
  }
  const b=e.target.closest('button');if(!b)return;if(b.hasAttribute('data-help-close'))dialog.close();else if(b.dataset.helpTopic)choose(b.dataset.helpTopic);
 });
 dialog.addEventListener('close',()=>{if(active===dialog)active=null;dialog.remove();const focus=before?.isConnected?before:doc.querySelector('[data-workspace-action="help"]');focus?.focus?.({preventScroll:true});},{once:true});
 doc.body.append(dialog);choose(topic);dialog.showModal();dialog.querySelector('[aria-current="page"]')?.focus();return dialog;
}

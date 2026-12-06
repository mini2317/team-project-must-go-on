const anthropic=['anthropics/skills','e4bb5d960d87126ff3b3a8af1a104b7db67560ba'];
const entries=[
  ['inspector','harness','MCP Inspector','MCP 연결 검사','settings','도구 목록과 실제 호출을 확인해요.','modelcontextprotocol/inspector','eb54b447e5377a7a18acaea9602fced5cb4c5b9f'],
  ['promptfoo','harness','promptfoo','프롬프트 회귀 검사','check','입력과 기대 결과를 정해 프롬프트 변경을 비교해요.','promptfoo/promptfoo','0fc519130226bf0d5384856df596300caeef09fe'],
  ['spec-kit','harness','GitHub Spec Kit','개발 작업 흐름','branch','명세, 구현 계획, 작업 목록을 이어서 관리해요.','github/spec-kit','a4d571229e164e440f8950cac034607bae7b7518'],
  ['paper-orchestra','harness','PaperOrchestra','학술 글쓰기','book','아이디어와 실험 기록으로 문헌 검토, 본문, 도표와 LaTeX 논문을 만드는 Python 하네스예요. 별도 모델 API 인증과 PDF를 만들 LaTeX 환경이 필요해요.','google-research/paper-orchestra','d9bae997e793a015ed38bb1605be9eb58c00284f'],
  // 보고서와 발표의 흐름 그림 (2026-11-28, user: "PaperOrchestra 빼고 너가 그 보고서에 들어가는 전체 흐름 그릴 때 쓴 스킬 넣어라", D382: visual-explainer로 전체 흐름 그림). v0.16.0.
  ['visual-explainer','skill','Visual Explainer','흐름 그림','map','개념과 흐름을 한 장의 HTML 그림으로 설명해요. 보고서와 발표의 전체 흐름 그림에 써요.','nicobailon/visual-explainer','147ecdc8c5a096f1ddd6319db8be9ee7f6ee9821','plugins/visual-explainer'],
  ['pptx','skill','PPTX','발표','slides','슬라이드를 만들고 배치와 잘림을 확인해요.',...anthropic,'skills/pptx'],
  ['docx','skill','DOCX','보고서','report','Word 보고서를 만들고 페이지 서식을 확인해요.',...anthropic,'skills/docx'],
  ['frontend-design','skill','Frontend Design','디자인','solution','서비스에 맞는 화면 구성과 시각 방향을 잡아요.',...anthropic,'skills/frontend-design'],
  ['unslop','skill','Unslop','디자인','edit','장식과 자주 반복되는 AI 디자인 패턴을 점검해요.','heydamir/unslop','620163eedb3529d9cd23a3994ed8d287d06f760d','skills/unslop'],
  ['ponytail','plugins','Ponytail','개발','link','필요한 변경과 검증에 집중하는 개발 플러그인이에요.','DietrichGebert/ponytail','96608e078b2d5ea607c5c3b8b5a54d1c1fba6846'],
  // 글 다듬기와 Overleaf (2026-12-07, user: "팀 AI 설정에 /humanize-writing:humanize-writing 이랑 overleaf... 관련 스킬 넣자").
  ['humanize-writing','skill','Humanize Writing','글 다듬기','edit','초안에 없는 내용을 더하지 않고, 기계적으로 쓴 티가 나는 문장을 사람이 쓴 글처럼 다듬어요.','Traction-AI-Labs/skills','a74d98b04a9b15610c07a2550ea90c94a68f0b7c','plugins/humanize-writing/skills/humanize-writing'],
  ['overleaf','skill','Overleaf','LaTeX 문서','book','Overleaf 프로젝트의 LaTeX 파일을 고치고 컴파일해 PDF를 받아요. Node.js 18.17 이상과 Overleaf 계정 인증이 필요해요.','qinshengqian/overleaf-remote-skills','238800b034d75b10b1a5694d0d878d6196c7e4df']
];
// 어디에 쓰나 (2026-11-23, user: "필터별로 뭐 어디에 쓰는 애들인지 볼 수 있게"): the purposes the catalog tab filters by.
export const AI_PURPOSES=['발표','보고서','디자인','개발','검사','조사','기타'];
const PURPOSE={'visual-explainer':'보고서',inspector:'검사',promptfoo:'검사','spec-kit':'개발','paper-orchestra':'보고서',pptx:'발표',docx:'보고서','frontend-design':'디자인',unslop:'디자인',ponytail:'개발','humanize-writing':'보고서',overleaf:'보고서'};
const paperOrchestraSetup={
  requirements:['Python 3.11','Gemini API 또는 Vertex AI 인증(개요 단계에서 필요)','pdflatex와 BibTeX(PDF 생성)'],
  instructions:[
    '이 항목은 Python 하네스다. Claude Code·Codex·Antigravity 플러그인으로 등록하지 않는다.',
    '선택한 ref의 원본을 프로젝트 전용 도구 폴더에 받고 Python 3.11 가상환경에서 requirements.txt를 설치한다. 기존 Python·다른 프로젝트·전역 AI 설정은 바꾸지 않는다. 개인 환경과 인증값은 커밋하지 않는다.',
    '현재 원본의 OutlineAgent는 Gemini를 호출한다. writer_model_name을 OpenAI로 골라도 Gemini API 또는 Vertex AI 인증이 필요하다. Codex·Claude 구독의 로그인만으로 이 API를 대신하지 않는다. 키를 채팅이나 팀 설정에 넣지 않는다.',
    'paper_writing_cli.py --help, 의존성 import, 모델 인증과 pdflatex·bibtex를 확인한다. 빠진 조건은 사용자에게 알리고 모든 선택 항목이 준비되기 전에는 complete_setup_update를 보내지 않는다.',
    '실제 생성은 사용자가 논문 작성을 요청할 때만 한다. 확인된 아이디어와 실험 기록을 idea_sparse.md·experimental_log.md로 준비하고, 원문·수치·출처를 만들어 채우지 않는다. 새 출력 폴더를 쓰며 기존 자료나 결과 폴더를 덮어쓰지 않는다. 종료 코드만으로 성공을 판단하지 말고 실제 LaTeX·PDF 파일의 생성과 열림을 확인한다. 완성한 파일과 검토가 필요한 인용을 사용자에게 돌려준다.'
  ]
};
export const TEAM_AI_CATALOG=Object.fromEntries(entries.map(([id,category,name,area,icon,description,repo,ref,path])=>[id,{
  id,category,name,area,icon,description,repo,ref,purpose:PURPOSE[id]||'기타',
  url:`https://github.com/${repo}/tree/${ref}${path?'/'+path:''}`,...(id==='paper-orchestra'?{hidden:true}:{}),...(path?{path}:{}),...(id==='paper-orchestra'?{setup:paperOrchestraSetup}:{})
}]));

// 팀이 직접 넣은 도구 (2026-11-23, user: "Github 주소같은 거 넣으면 그것도 목록에 추가되는 걸로 하자"): a GitHub address, read as
// owner/repo with an optional /tree/{ref}/{path}. The server pins it to the commit it points to when it is added.
export const CUSTOM_LIMIT=20;
export function parseGithubUrl(value){
  let url;try{url=new URL(String(value||'').trim());}catch{return null;}
  if(url.protocol!=='https:'||!['github.com','www.github.com'].includes(url.hostname))return null;
  const [owner,repo,tree,ref,...path]=url.pathname.replace(/\/+$/,'').split('/').filter(Boolean);
  const name=/^[\w.-]{1,100}$/;
  if(!owner||!repo||!name.test(owner)||!name.test(repo.replace(/\.git$/,'')))return null;
  if(tree&&(tree!=='tree'&&tree!=='blob'||!ref))return null;
  if(path.some(p=>!/^[\w.@-]{1,100}$/.test(p)))return null;
  return {repo:`${owner}/${repo.replace(/\.git$/,'')}`,ref:ref?decodeURIComponent(ref):'',path:path.join('/')};
}

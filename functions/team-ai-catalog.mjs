const anthropic=['anthropics/skills','e4bb5d960d87126ff3b3a8af1a104b7db67560ba'];
const entries=[
  ['inspector','harness','MCP Inspector','MCP 연결 검사','settings','도구 목록과 실제 호출을 확인해요.','modelcontextprotocol/inspector','eb54b447e5377a7a18acaea9602fced5cb4c5b9f'],
  ['promptfoo','harness','promptfoo','프롬프트 회귀 검사','check','입력과 기대 결과를 정해 프롬프트 변경을 비교해요.','promptfoo/promptfoo','0fc519130226bf0d5384856df596300caeef09fe'],
  ['spec-kit','harness','GitHub Spec Kit','개발 작업 흐름','branch','명세, 구현 계획, 작업 목록을 이어서 관리해요.','github/spec-kit','a4d571229e164e440f8950cac034607bae7b7518'],
  ['pptx','skill','PPTX','발표','slides','슬라이드를 만들고 배치와 잘림을 확인해요.',...anthropic,'skills/pptx'],
  ['docx','skill','DOCX','보고서','report','Word 보고서를 만들고 페이지 서식을 확인해요.',...anthropic,'skills/docx'],
  ['frontend-design','skill','Frontend Design','디자인','solution','서비스에 맞는 화면 구성과 시각 방향을 잡아요.',...anthropic,'skills/frontend-design'],
  ['unslop','skill','Unslop','디자인','edit','장식과 자주 반복되는 AI 디자인 패턴을 점검해요.','heydamir/unslop','620163eedb3529d9cd23a3994ed8d287d06f760d','skills/unslop'],
  ['ponytail','plugins','Ponytail','개발','link','필요한 변경과 검증에 집중하는 개발 플러그인이에요.','DietrichGebert/ponytail','96608e078b2d5ea607c5c3b8b5a54d1c1fba6846']
];
export const TEAM_AI_CATALOG=Object.fromEntries(entries.map(([id,category,name,area,icon,description,repo,ref,path])=>[id,{
  id,category,name,area,icon,description,repo,ref,
  url:`https://github.com/${repo}/tree/${ref}${path?'/'+path:''}`,...(path?{path}:{})
}]));

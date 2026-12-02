export const DOCUMENT_STYLES={
  'project-report':{kind:'report',name:'프로젝트 보고서',description:'결론과 근거를 먼저 전하는 보고서',look:'report'},
  'academic-report':{kind:'report',name:'학술 보고서',description:'문제, 방법, 결과를 설명하는 보고서',look:'academic'},
  'project-presentation':{kind:'ppt',name:'프로젝트 발표',description:'문제와 해결법을 설명하는 발표',look:'presentation'},
  'technical-presentation':{kind:'ppt',name:'기술 실험 발표',description:'방법과 비교 결과를 설명하는 발표',look:'technical'}
};
export const NO_DOCUMENT_STYLE='none';
export const defaultDocumentStyle=kind=>kind==='report'?'project-report':'project-presentation';
export const documentStyle=(kind,id)=>id===NO_DOCUMENT_STYLE?NO_DOCUMENT_STYLE:DOCUMENT_STYLES[id]?.kind===kind?id:defaultDocumentStyle(kind);
export const DOCUMENT_KIT={version:'1',url:'https://team-project-must-go-on.web.app/tmgo-document-kit-v1.json',sha256:'eb800461aca83f1f057263598e22c43bcb8d475d5927d6fbfe4df19c57faa535',skill:'https://team-project-must-go-on.web.app/tmgo-document-writing.md'};

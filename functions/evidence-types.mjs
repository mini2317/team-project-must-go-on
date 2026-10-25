// A source's character, independent of its file format or the team's decision.
export const EVIDENCE_TYPES=[
 {id:'observation',label:'관찰 자료'},
 {id:'research',label:'선행 연구'},
 {id:'precedent',label:'선행 사례'},
 {id:'technical',label:'기술 참고'},
 {id:'validation',label:'검증 결과'},
 {id:'limitation',label:'한계와 반례'},
 {id:'other',label:'기타'}
];
export const validEvidenceType=value=>value&&Object.keys(value).every(k=>['kind','manual'].includes(k))&&EVIDENCE_TYPES.some(t=>t.id===value.kind)&&typeof value.manual==='boolean';
const domain=value=>{try{return new URL(value).origin;}catch{return '';}};
export const evidenceExcerpt=material=>[material.usage,material.text,...(material.blocks||[]).flatMap(b=>[b.text,b.quote,b.source,b.url?domain(b.url):'',b.file?.name])].filter(Boolean).join('\n').slice(0,5000);

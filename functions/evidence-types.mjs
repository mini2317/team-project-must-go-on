// A source's character, independent of its file format or the team's decision.
// Each character has its own icon and colors, used wherever the material is shown. Retired characters stay readable on
// materials that already carry them, but are no longer offered or judged.
export const EVIDENCE_TYPES=[
 // Only the direction is chosen: what the source says follows from the node it is attached to (문제, 해결 원리, 기술 …).
 {id:'support',label:'뒷받침',icon:'check',colors:{bg:'#e5f3e3',ink:'#2f6b25'}},
 {id:'limitation',label:'반박과 한계',icon:'warning',colors:{bg:'#fde8e6',ink:'#9b2f27'}},
 {id:'research',label:'선행 연구',icon:'book',colors:{bg:'#e3eef9',ink:'#2f4f74'},retired:true},
 {id:'technical',label:'기술 참고',icon:'settings',colors:{bg:'#dff3f5',ink:'#1e5f69'},retired:true},
 {id:'other',label:'기타',icon:'tag',colors:{bg:'#eef0f3',ink:'#58667a'},retired:true},
 {id:'observation',label:'관찰 자료',icon:'eye',colors:{bg:'#eef0f3',ink:'#58667a'},retired:true},
 {id:'precedent',label:'선행 사례',icon:'history',colors:{bg:'#eef0f3',ink:'#58667a'},retired:true},
 {id:'validation',label:'검증 결과',icon:'check',colors:{bg:'#eef0f3',ink:'#58667a'},retired:true}
];
export const OFFERED_TYPES=EVIDENCE_TYPES.filter(t=>!t.retired);
export const validEvidenceType=value=>value&&Object.keys(value).every(k=>['kind','manual'].includes(k))&&EVIDENCE_TYPES.some(t=>t.id===value.kind)&&typeof value.manual==='boolean';
const domain=value=>{try{return new URL(value).origin;}catch{return '';}};
export const evidenceExcerpt=material=>[material.usage,material.text,...(material.blocks||[]).flatMap(b=>[b.name,b.preview?.title,b.preview?.description,b.text,b.quote,b.source,b.url?domain(b.url):'',b.file?.name])].filter(Boolean).join('\n').slice(0,5000);
// What Jev reads as the material itself: the source's own words first, then labeled metadata. The author's note and the
// claim it is attached to are sent as separate context nodes, so neither crowds the material out of the excerpt.
export function evidenceContent(material){
 const blocks=material.blocks||[],said=[material.text,...blocks.flatMap(b=>[b.quote&&(b.source?`"${b.quote}" (${b.source})`:`"${b.quote}"`),b.text])],
  meta=blocks.flatMap(b=>b.kind==='link'?[b.name&&`Link title: ${b.name}`,b.preview?.title&&`Link page title: ${b.preview.title}`,b.preview?.description&&`Link page description: ${b.preview.description}`,b.url&&domain(b.url)&&`Link site: ${domain(b.url)}`]:b.file?[b.name&&`${b.kind==='image'?'Image':'File'} title: ${b.name}`,`${b.kind==='image'?'Image':'File'} file name: ${b.file.name}`]:[]);
 return [...said,...meta].filter(Boolean).join('\n').slice(0,800);
}
// Pixels are never read and a page only through its fetched title and description, so a bare link site or a camera-style file name says nothing about the material's
// character; such a material is left for the person to classify instead of being guessed.
const generic=/^(img|dsc|pxl|mvimg|kakaotalk|screenshot|screen shot|스크린샷|image|photo|사진)?[\s_\-\d.()]*\.[a-z0-9]{2,5}$/i;
export const metadataOnly=material=>!material.text?.trim()&&!material.usage?.trim()&&(material.blocks||[]).every(b=>!b.name?.trim()&&!b.preview?.title&&!b.preview?.description&&!b.text?.trim()&&!b.quote?.trim()&&(!b.file||generic.test(b.file.name||'')));
export const validTargets=value=>Array.isArray(value)&&value.length<=3&&value.every(v=>v&&typeof v==='object'&&Object.keys(v).every(k=>['label','content'].includes(k))&&typeof v.label==='string'&&v.label.length<=60&&typeof v.content==='string'&&v.content.length<=2000);
// 반박과 한계 materials on a node: a hint that the node may need a rebuttal, never a rebuttal on their own.
export const rebuttalIds=node=>(node?.evidence||[]).filter(e=>e.material?.category?.kind==='limitation').map(e=>e.id);
// Rebuttals are questions members raised against map nodes, any number per node; each stays open until a meeting answers
// it or its author withdraws it. Older entries were keyed by the node itself.
export const openRebuttals=(rebuttals={},nodeId)=>Object.entries(rebuttals||{}).map(([id,r])=>({...r,id,nodeId:r.nodeId||id})).filter(r=>r.outcome==='discuss'&&(nodeId===undefined||r.nodeId===nodeId));

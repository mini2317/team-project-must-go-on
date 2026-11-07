import {DISCUSSION_CATALOG} from './project-types.mjs';
// What a slide is for (제목, 문제정의, …, 마무리). The rules decide first; only a slide they cannot place goes to Jev.
export const SLIDE_KINDS=DISCUSSION_CATALOG.slides,OTHER_SLIDE={id:'other',label:'기타',icon:'tag',colors:{bg:'#f3f4f6',ink:'#5b6473'}};
export const slideKind=id=>SLIDE_KINDS.find(k=>k.id===id)||(id==='other'?OTHER_SLIDE:null);
export const validSlideKind=v=>v===undefined||v&&typeof v==='object'&&Object.keys(v).every(k=>['id','manual','key'].includes(k))&&!!slideKind(v.id)&&typeof v.manual==='boolean'&&(v.key===undefined||typeof v.key==='string'&&v.key.length<=200);
// The nodes' roles decide when most of them agree; else the title's words; else the slide's place (an empty first
// slide is the title, an empty last one the closing; materials alone are 근거 자료). null means the rules cannot tell.
export function ruleSlideKind(section,{index,count,roleOf}){
  const roles=section.nodeIds.map(roleOf).filter(Boolean),tally=new Map();
  for(const r of roles){const k=SLIDE_KINDS.find(k=>k.roles.includes(r));if(k)tally.set(k.id,(tally.get(k.id)||0)+1);}
  const [top,n]=[...tally].sort((a,b)=>b[1]-a[1])[0]||[];if(top&&n/roles.length>=0.6)return top;
  const byWord=SLIDE_KINDS.find(k=>new RegExp(k.words,'i').test(section.title||''));if(byWord)return byWord.id;
  if(!roles.length){if(index===0)return 'title';if(index===count-1&&count>1)return 'closing';if(section.sourceIds?.length)return 'evidence';}
  return null;
}
// A key of what the judgment was made on, so a slide is asked again only when it changes.
export const slideKey=section=>[section.title||'',...section.nodeIds,...(section.sourceIds||[])].join('|').slice(0,200);

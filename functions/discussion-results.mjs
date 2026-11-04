import {HISTRON,AGENDA_ITEMS,KINEXIN} from './project-types.mjs';
import {linkPlan,nodeRole} from './crisper.mjs';
export const DISCUSSION_SCHEMA=KINEXIN.collaboration.schema;
export const DISCUSSION_METHODS=KINEXIN.collaboration.methods;
export const OUTCOME_ROLES=AGENDA_ITEMS.filter(x=>x.id!=='evidence'&&HISTRON.nodes[x.id]).map(x=>({id:x.id,label:HISTRON.nodes[x.id]?.label||x.label}));
export const isDiscussion=m=>m?.schema===DISCUSSION_SCHEMA;
export function resultConnection(graph,role,targetId,id='draft:outcome'){
 if(!targetId)return null;
 const plan=linkPlan({...graph,nodes:[...graph.nodes,{id,kind:'element',role,content:'draft'}]},targetId,id);
 return plan&&!plan.roles.length?{from:plan.start.id,to:plan.end.id}:null;
}
// A preview is the same explicit changes that the server commits; no expected output slots or guessed cross-links.
export function discussionGraph(meeting,graph){
 const model=structuredClone(graph);for(const n of model.nodes)n.context=true;
 for(const r of Object.values(meeting.results||{})){
  if(r.kind==='update'){const n=model.nodes.find(n=>n.id===r.targetId);if(n){n.content=r.text;n.outcome=r.id;n.uid=r.by;n.context=false;}}
  if(r.kind==='add'){model.nodes.push({id:r.nodeId,kind:'element',role:r.role,label:HISTRON.nodes[r.role]?.label||r.role,content:r.text,meetingId:meeting.id,uid:r.by,source:{quote:r.quote},outcome:r.id,added:true});if(r.connection)model.edges.push({...r.connection});}
  if(r.kind==='question') {model.nodes.push({id:r.nodeId,kind:'memo',role:'memo',label:'다음에 확인할 질문',content:r.text,memo:{parentId:r.targetId||null},meetingId:meeting.id,uid:r.by,source:{quote:r.quote},outcome:r.id});if(r.targetId)model.edges.push({from:r.targetId,to:r.nodeId,memo:true});}
 }
 return model;
}
export function discussionMarkdown(m,t=x=>x){
 const kind={add:'새 판단',update:'기존 판단 수정',question:'다음에 확인할 질문'};
 return ['# '+m.question,'',...Object.values(m.results||{}).flatMap(r=>{
  const target=m.resultGraph?.nodes.find(n=>n.id===r.targetId);
  return ['## '+t(kind[r.kind])+(r.kind==='add'?' / '+t(HISTRON.nodes[r.role]?.label||r.role):''),'',r.text,...(target?['',t('관련된 판단')+': '+target.content]:[]),...(r.quote?['',t('출처')+': '+r.quote]:[]),''];
 }),...(m.document?.trim()?['## '+t('회의 문서'),'',m.document]:[])].join('\n');
}

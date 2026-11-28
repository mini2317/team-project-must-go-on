import {NODE_TYPES,AGENDA_ITEMS,DISCUSSION_CATALOG} from './project-types.mjs';
import {linkPlan,nodeRole} from './graph-rules.mjs';
import {workbenchMarkdown} from './workbench-ops.mjs';
import {evidenceContent} from './evidence-types.mjs';
export const DISCUSSION_SCHEMA=DISCUSSION_CATALOG.collaboration.schema;
export const DISCUSSION_METHODS=DISCUSSION_CATALOG.collaboration.methods;
export const OUTCOME_ROLES=AGENDA_ITEMS.filter(x=>x.id!=='evidence'&&NODE_TYPES.nodes[x.id]).map(x=>({id:x.id,label:NODE_TYPES.nodes[x.id]?.label||x.label}));
export const CURRENT_OUTCOME_ROLES=OUTCOME_ROLES.filter(r=>r.id!=='goal'&&!AGENDA_ITEMS.find(x=>x.id===r.id)?.retired);
export const isDiscussion=m=>m?.schema===DISCUSSION_SCHEMA;
// Only published project context and the current shared document are selectable; choosing a source never proves it true.
export function discussionSources(graph,{notes='',notesRevision=0,board={},mapRevision=0}={}){
 const sources=[],add=(key,kind,label,text,revision)=>{text=String(text||'').trim();if(text)sources.push({key,kind,label,text:text.slice(0,4000),revision});};
 for(const [i,p] of notes.split(/\n[ \t]*\n/).entries())add('notes:'+i,'notes','회의 문서',p,notesRevision);
 for(const c of board?.conditions||[])add('condition:'+c.id,'condition','조건',c.text,board.revision||0);
 const materials=new Set();for(const n of graph.nodes.filter(n=>!n.temporary&&!n.removed)){
  add('node:'+n.id,'node',n.label||'관련된 결정',n.content,mapRevision);
  const worked=workbenchMarkdown(n.workbench);if(worked.length)add('workbench:'+n.id,'workbench','함께 비교한 내용',worked.join('\n'),mapRevision);
  for(const e of n.evidence||[])if(!materials.has(e.id)){materials.add(e.id);add('material:'+e.id,'material','관련 자료',evidenceContent(e.material||{}),mapRevision);}
 }
 return sources;
}
export function reasonMarkdown(reason,t=x=>x){
 if(!reason?.text)return [];
 return [`${t('이유')}: ${reason.text}`,...(reason.source?[`${t('참고한 내용')}: ${t(reason.source.label)} (${t('선택 당시 내용')})`]:[])];
}
export function resultConnection(graph,role,targetId,id='draft:outcome'){
 if(!targetId)return null;
 const plan=linkPlan({...graph,nodes:[...graph.nodes,{id,kind:'element',role,content:'draft'}]},targetId,id);
 return plan&&!plan.roles.length?{from:plan.start.id,to:plan.end.id}:null;
}
// A preview is the same explicit changes that the server commits; no expected output slots or guessed cross-links.
export function discussionGraph(meeting,graph){
 const model=structuredClone(graph);for(const n of model.nodes)n.context=true;
 // 제외 never reaches the map; a 검토 필요 change waits as a question on the judgment it would change (discussions.mjs).
 for(const r0 of Object.values(meeting.results||{})){
  if(r0.status==='excluded')continue;const r=r0.kind==='update'&&r0.status==='pending'?{...r0,kind:'question'}:r0;
  const source={meetingId:meeting.id,resultId:r.id,question:meeting.question,quote:r.quote,...(r.reason?{reason:r.reason}:{})};
  if(r.kind==='update'){const n=model.nodes.find(n=>n.id===r.targetId);if(n){n.content=r.text;n.source=source;n.outcome=r.id;n.uid=r.by;n.context=false;}}
  if(r.kind==='add'){model.nodes.push({id:r.nodeId,kind:'element',role:r.role,label:NODE_TYPES.nodes[r.role]?.label||r.role,content:r.text,meetingId:meeting.id,uid:r.by,source,outcome:r.id,added:true,...(r.status==='pending'?{judgment:'pending'}:{})});if(r.connection)model.edges.push({...r.connection});}
  if(r.kind==='question') {model.nodes.push({id:r.nodeId,kind:'memo',role:'memo',label:'다음에 확인할 질문',content:r.text,memo:{parentId:r.targetId||null},meetingId:meeting.id,uid:r.by,source,outcome:r.id});if(r.targetId)model.edges.push({from:r.targetId,to:r.nodeId,memo:true});}
 }
 return model;
}
export function discussionMarkdown(m,t=x=>x){
 const kind={add:'새 결정',update:'기존 결정 수정',question:'다음에 확인할 질문'};
 const state={excluded:'제외',pending:'검토 필요'};
 return ['# '+m.question,'',...Object.values(m.results||{}).flatMap(r=>{
  const target=m.resultGraph?.nodes.find(n=>n.id===r.targetId);
  return ['## '+(state[r.status]?t(state[r.status])+' / ':'')+t(kind[r.kind])+(r.kind==='add'?' / '+t(NODE_TYPES.nodes[r.role]?.label||r.role):''),'',r.text,...(target?['',t('관련된 결정')+': '+target.content]:[]),...reasonMarkdown(r.reason,t).flatMap(s=>['',s]),...(r.quote?['',t('출처')+': '+r.quote]:[]),''];
 }),...(m.document?.trim()?['## '+t('회의 문서'),'',m.document]:[])].join('\n');
}

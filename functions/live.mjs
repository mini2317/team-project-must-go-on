import {sharedPreparationReady} from './project-types.mjs';
// Member-only live copies contain slides, shared preparation and the current public meeting.
// Arrays are stored as JSON text because the Realtime Database drops empty arrays and turns arrays into objects.
export function liveMirror(database){
 return {async sync(id,project){
  const ref=database().ref(`live/${id}`);
  if(!project)return;
  if(project.deletedAt||!project.memberIds?.length)return ref.transaction(current=>(current?.accessRevision||0)>(project.accessRevision||0)?undefined:{accessRevision:project.accessRevision||0,deleted:true});
  const agendas=project.openingAgendas?.length?project.openingAgendas:[project.openingAgenda].filter(Boolean),collaborations=Object.values(project.openingCollaborations||{}).filter(a=>a.roundId===project.openingRoundId&&agendas.some(g=>g.id===a.agendaId)).map(a=>{const agenda=agendas.find(g=>g.id===a.agendaId);return {...a,preparation:{...a.preparation,stage:sharedPreparationReady(a,agenda)?'ready':'write'},uid:'team',shared:true,agenda};}),meeting=project.openingMeeting;
  await ref.transaction(current=>{if(current?.deleted||(current?.accessRevision||0)>(project.accessRevision||0)||(current?.updatedAt||0)>(project.updatedAt||0)&&(current?.accessRevision||0)>=(project.accessRevision||0))return;return {...current,updatedAt:project.updatedAt||0,accessRevision:project.accessRevision||0,members:Object.fromEntries(project.memberIds.map(uid=>[uid,true])),outline:project.outline?{revision:project.outline.revision||0,sections:JSON.stringify(project.outline.sections||[])}:null,collaborations:JSON.stringify(collaborations),meeting:meeting&&['active','preparing'].includes(meeting.phase)?JSON.stringify(meeting):null,activity:{roundId:project.openingRoundId||'',meetingId:meeting?.id||'',meetingPhase:meeting?.phase||'',meetingRevision:meeting?.revision||0,scopeRevision:project.openingRequirements?.revision||0,mapRevision:project.mapRevision||0,sharedRevision:project.openingSharedRevision||0}};});
 }};
}

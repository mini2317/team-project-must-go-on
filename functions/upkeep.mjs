// 정비 (wiki/team-llm-wiki.md ⑤): the upkeep an LLM wiki's lint does, as cards the team answers. Only facts decide a card
// (D225's lesson: no card from a weak reading), and no model is called. A card points at one node; the team keeps it as is
// (upkeep.keep, remembered by fingerprint until the situation changes), fixes the node, or takes it out.
import {decisions} from './mcp-context.mjs';
import {openRebuttals} from './evidence-types.mjs';

const DAY=86400000;
export const UPKEEP_DAYS={proposal:3,rebuttal:7,solution:14};
// Kinds that only make sense inside one 해결법 (해결법 구체화). Project-level kinds such as 확인 방법 under 기대효과 are left
// alone: flagging them was a false positive found on a real map (2026-11-19).
const IN_SOLUTION=new Set(['mechanism','benefit','technology','technologyReason','flow','dataPlan','contribution','feature','issue','screen','data']);

export function upkeepCards(project,{records=[],now=Date.now()}={}){
  const all=decisions(project),log=project.mapLog||[],kept=project.upkeepKept||{},cards=[];
  const lastTouch=id=>Math.max(0,...log.filter(e=>e.nodeId===id||e.before?.id===id||e.after?.id===id).map(e=>e.at||0));
  const add=(kind,nodeId,state,extra={})=>{const key=`${kind}:${nodeId}:${state}`;if(!kept[key])cards.push({key,kind,nodeId,...extra});};
  // Where a decision came from: a meeting, a preparation answer, a discussion, an AI work record, or a material attached to it.
  // Measured on real maps before adding (2026-11-19): nearly every node carries one, so the card is rare and points at nodes
  // typed straight onto the map.
  const attached=new Set(Object.values(project.resourceUses||{}).filter(u=>u?.state==='attached').map(u=>u.nodeId));
  const sourced=id=>{const n=project.mapNodes?.[id];return !n||id.startsWith('purpose:')||!!(n.meetingId||n.source||n.scopeId||n.work||n.material)||attached.has(id);};
  for(const d of all){
    // A 기능, 기술 … that no 해결법 holds: an AI cannot tell which box it belongs to, and the map cannot place it.
    if(!d.solution&&IN_SOLUTION.has(d.kind))add('orphan',d.id,'1');
    if(!sourced(d.id))add('unsourced',d.id,'1');
    // Implemented, then the decision changed: the implementation may follow the old text.
    const marks=project.mapImplemented?.[d.id]||[],built=Math.max(0,...marks.map(m=>m.at||0)),edited=Math.max(0,...log.filter(e=>e.type==='node.edit'&&e.before?.id===d.id).map(e=>e.at||0));
    if(built&&edited>built)add('changed',d.id,String(edited));
    // A 해결법 nothing has touched for two weeks (research: of 31 solutions never mentioned again, none led anywhere).
    if(d.kind==='solution'){const born=project.mapNodes?.[d.id]?.createdAt||0,touched=Math.max(born,lastTouch(d.id),built);if(touched&&now-touched>UPKEEP_DAYS.solution*DAY)add('stale',d.id,String(touched),{days:Math.floor((now-touched)/DAY)});}
  }
  for(const r of openRebuttals(project.mapRebuttals))if(r.createdAt&&now-r.createdAt>UPKEEP_DAYS.rebuttal*DAY)add('rebuttal',r.nodeId,r.id,{days:Math.floor((now-r.createdAt)/DAY),question:r.question});
  for(const w of records)(w.items||[]).forEach((it,i)=>{if(it.status==='open'&&it.type!=='audience'&&now-w.createdAt>UPKEEP_DAYS.proposal*DAY)add('proposal',it.decision||it.solution||'',`${w.id}|${i}`,{days:Math.floor((now-w.createdAt)/DAY),work:`${w.id}|${i}`});});
  // A result an AI built on a decision that has since changed: look at that result again (basis kept per record).
  for(const w of records)if(w.stale?.length)add('basis',w.stale[0].id,`${w.id}`,{work:w.id,summary:w.summary});
  return cards;
}

// The MeetMap dialogue map of a record (AI-Map method: Chen et al. 2025, §§3.3–3.5), shown as it was found, one topic at a
// time. Read only: the team answers on the judgment cards (채택, 보류, 제외), not here (D241).
import {mountOpeningGraph,mapControls} from './workspace-graph.mjs';
export const DIALOGUE_TAGS={Question:'질문',Position:'아이디어',Pro:'찬성',Con:'반대'};
const TAG_ICONS={Question:'question',Position:'solution',Pro:'thumbUp',Con:'thumbDown'};
export function dialogueView(s,{t,esc,icon}){
  const map=s.run.result.dialogueMap,topics=map.topics||[];
  if(!topics.some(x=>x.id===s.dialogueTopic))s.dialogueTopic=topics[0]?.id;
  const nodes=map.nodes.filter(n=>n.topicId===s.dialogueTopic),ids=new Set(nodes.map(n=>n.id));
  const judged=new Set((s.run.result.nodes||[]).flatMap(n=>n.dialogueSources||[]));
  s.dialogueModel={plain:true,nodes:nodes.map(n=>({id:n.id,kind:'element',content:n.summary,label:DIALOGUE_TAGS[n.tag]})),edges:map.links.filter(l=>ids.has(l.from)&&ids.has(l.to)).map(l=>({from:l.to,to:l.from}))};
  const cards=nodes.map(n=>`<div class="cloud-map-node meetmap-node tag-${n.tag}" data-cloud-node="${esc(n.id)}"><span class="meetmap-tag"><i aria-hidden="true">${icon(TAG_ICONS[n.tag])}</i>${esc(t(DIALOGUE_TAGS[n.tag]))}${judged.has(n.id)?`<b>${esc(t('결정'))}</b>`:''}</span><p>${esc(n.summary)}</p><details><summary>${t('원문')}</summary><p>${esc(n.quote)}</p></details></div>`).join('');
  return `${s.run.pending?`<p class="nodify-progress" role="status"><i></i>${t('논의 지도를 만드는 중이에요.')}</p>`:''}${topics.length>1?`<div class="nodify-groups" role="tablist" aria-label="${t('논의 주제')}">${topics.map(x=>`<button type="button" role="tab" aria-selected="${x.id===s.dialogueTopic}" data-dialogue="topic" data-id="${esc(x.id)}">${esc(x.title)}</button>`).join('')}</div>`:''}
  <section class="cloud-map-frame">${mapControls(t,icon).replace('data-workspace-action="graph-align"','data-dialogue="align"')}<div class="cloud-map nodify-graph-map" data-dialogue-map tabindex="0" aria-label="${t('논의 지도')}"><div class="cloud-map-surface" data-cloud-surface><div class="cloud-map-stage" data-cloud-stage><svg aria-hidden="true"><defs><marker id="cloud-arrow" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto"><path d="M1 1 L7 4 L1 7 Z"/></marker></defs><g></g></svg>${cards}</div></div></div></section>`;
}
export function mountDialogue(host,s){const root=host.querySelector('[data-dialogue-map]');if(root&&s.dialogueModel)mountOpeningGraph(root,s.dialogueModel,s.dialoguePositions||={},s.dialogueView||={});}

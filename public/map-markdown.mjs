import {HISTRON,nodeTitle} from '../functions/project-types.mjs';
import {EVIDENCE_TYPES} from '../functions/evidence-types.mjs';
// The idea map as one Markdown document: the team's current state written out so it can be read or pasted into a prompt.
// Unlike the slide text it is not prose: every node keeps its type, judgment, materials and open questions, in map order
// (each node under the node it comes from). Rules only, read only; the map stays the place to edit.
const STATUS={accepted:'채택',deferred:'보류',rejected:'제외',alternative:'대안'};

export function mapMarkdown(graph,{title='',rebuttalsOf=()=>[],checksOf=()=>[],relationsOf=()=>[],t=(x,v={})=>x.replace(/\{(\w+)\}/g,(_,k)=>v[k]??'')}={}){
  const shown=n=>!n.rejectedPreview&&!n.removed&&!['future-discussion','draft','question','memo-add'].includes(n.kind);
  const nodes=graph.nodes.filter(shown),byId=new Map(nodes.map(n=>[n.id,n])),role=n=>n?.span?.label||n?.role;
  const edges=graph.edges.filter(e=>!e.temporary&&byId.has(e.from)&&byId.has(e.to)),links=edges.filter(e=>!e.memo);
  // A supporting node (reason, material, verification) points at what it backs; in the text it sits under that node.
  const supports=(a,b)=>!!HISTRON.nodes[role(a)]?.attachesTo?.includes(role(b));
  const children=new Map(nodes.map(n=>[n.id,[]])),parented=new Set();
  for(const e of links){const [p,c]=supports(byId.get(e.from),byId.get(e.to))?[e.to,e.from]:[e.from,e.to];children.get(p).push(c);parented.add(c);}
  const memosOf=id=>edges.filter(e=>e.memo&&(e.from===id||e.to===id)).map(e=>byId.get(e.from===id?e.to:e.from)).filter(m=>m?.kind==='memo');
  const name=n=>t(n.label||HISTRON.nodes[role(n)]?.label||'제안'),text=n=>String(n.content??n.material?.text??'').trim();
  const material=e=>{const m=e.material||{},kind=EVIDENCE_TYPES.find(k=>k.id===m.category?.kind),said=String(e.usage||m.text||'').trim(),
    where=(m.blocks||[]).map(b=>b.url?`[${b.preview?.title||b.name||b.url}](${b.url})`:b.file?.name||(b.quote?`“${b.quote}”`:'')).filter(Boolean).join(', ');
    return `- ${t('관련 자료')}${kind?` (${t(kind.label)})`:''}: ${[said,where].filter(Boolean).join(' / ')||t('자료')}`;};
  // A node's own headings are moved below its heading so the outline stays intact.
  const demote=(body,level)=>{const levels=[...body.matchAll(/^(#{1,6})\s/gm)].map(m=>m[1].length),shift=levels.length?Math.max(0,level+1-Math.min(...levels)):0;return shift?body.replace(/^(#{1,6})(?=\s)/gm,h=>'#'.repeat(Math.min(6,h.length+shift))):body;};
  const lines=[`# ${title?t('{title} 아이디어 맵',{title}):t('아이디어 맵')}`],done=new Set(),open=[];
  function write(n,depth){
    const level=Math.min(6,depth+2),head='#'.repeat(level);
    if(done.has(n.id)){lines.push('',`${head} ${name(n)}: ${nodeTitle(text(n))} _(${t('위에 적었어요')})_`);return;}
    done.add(n.id);
    if(n.temporary){lines.push('',`${head} ${name(n)}: _${t('아직 비어 있어요')}_`);if(n.question)lines.push('',`_${t(n.question)}_`);open.push(`- ${t('빈칸')}: ${name(n)}. ${t(n.question||'')}`.trim());}
    else{
      const body=text(n),first=nodeTitle(body);lines.push('',`${head} ${name(n)}: ${first||t('제목 없음')}`);
      const rest=body.replace(/^#{1,6}\s+(.*)\n*/,(line,h)=>h.trim()===first?'':line).trim();if(rest&&rest!==first)lines.push('',demote(rest,level));
      const facts=[];
      if(STATUS[n.decision?.status])facts.push(`- ${t('판단')}: ${t(STATUS[n.decision.status])}${n.decision.reason?` (${n.decision.reason.trim()})`:''}`);
      for(const e of n.evidence||[])facts.push(material(e));
      for(const m of memosOf(n.id))facts.push(`- ${t('메모')}: ${text(m)}`);
      for(const [label,items] of [['반박 질문',rebuttalsOf(n.id)],['확인 중',checksOf(n.id)],['검토 필요',relationsOf(n.id)]])for(const q of items){facts.push(`- ${t(label)}: ${q.question}`);open.push(`- ${t(label)}: ‘${first}’. ${q.question}`);}
      if(facts.length)lines.push('',...facts);
    }
    for(const id of children.get(n.id))write(byId.get(id),depth+1);
  }
  // Problems first, then any other starting points; a node only reachable through a loop still gets written.
  const starts=nodes.filter(n=>n.kind!=='memo'&&!parented.has(n.id)).sort((a,b)=>(role(b)==='problem')-(role(a)==='problem'));
  for(const n of starts)write(n,0);
  for(const n of nodes)if(n.kind!=='memo'&&!done.has(n.id))write(n,0);
  const loose=nodes.filter(n=>n.kind==='memo'&&!edges.some(e=>e.memo&&(e.from===n.id||e.to===n.id)));
  if(loose.length)lines.push('',`## ${t('메모')}`,'',...loose.map(m=>`- ${text(m)}`));
  if(open.length)lines.push('',`## ${t('아직 정하지 못한 것')}`,'',...open);
  return lines.join('\n')+'\n';
}

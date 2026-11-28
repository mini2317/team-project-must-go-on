import {NODE_TYPES,nodeTitle} from '../functions/project-types.mjs';
import {EVIDENCE_TYPES} from '../functions/evidence-types.mjs';
import {workbenchMarkdown} from '../functions/workbench-ops.mjs';
import {reasonMarkdown} from '../functions/discussion-results.mjs';
// The idea map as one Markdown document: the team's current state written out so it can be read or pasted into a prompt.
// Unlike the slide text it is not prose: every node keeps its type, materials and open questions, in map order (each node
// under the node it first comes from). Nodes are numbered and each one names every node it comes from ("[1]의 해결법"), so a
// node with two parents and the kind of each link survive outside the nesting. Rules only, read only; the map is for editing.
// What stays on the map is adopted, so only a judgment other than that is written.
const STATUS={deferred:'보류',rejected:'제외',alternative:'대안'};

export function mapMarkdown(graph,{title='',statusOf=()=>null,rebuttalsOf=()=>[],checksOf=()=>[],relationsOf=()=>[],mergesOf=()=>[],t=(x,v={})=>x.replace(/\{(\w+)\}/g,(_,k)=>v[k]??'')}={}){
  const shown=n=>!n.rejectedPreview&&!n.removed&&!['future-discussion','draft','question','memo-add'].includes(n.kind);
  const nodes=graph.nodes.filter(shown),byId=new Map(nodes.map(n=>[n.id,n])),role=n=>n?.span?.label||n?.role;
  const edges=graph.edges.filter(e=>!e.temporary&&byId.has(e.from)&&byId.has(e.to)),links=edges.filter(e=>!e.memo);
  // A supporting node (reason, material, verification) points at what it backs; in the text it sits under that node.
  const supports=(a,b)=>!!NODE_TYPES.nodes[role(a)]?.attachesTo?.includes(role(b));
  const children=new Map(nodes.map(n=>[n.id,[]])),parented=new Set();
  for(const e of links){const [p,c]=supports(byId.get(e.from),byId.get(e.to))?[e.to,e.from]:[e.from,e.to];children.get(p).push(c);parented.add(c);}
  const memosOf=id=>edges.filter(e=>e.memo&&(e.from===id||e.to===id)).map(e=>byId.get(e.from===id?e.to:e.from)).filter(m=>m?.kind==='memo');
  const name=n=>t(n.label||NODE_TYPES.nodes[role(n)]?.label||'제안'),text=n=>String(n.content??n.material?.text??'').trim();
  const material=e=>{const m=e.material||{},kind=EVIDENCE_TYPES.find(k=>k.id===m.category?.kind),said=String(e.usage||m.text||'').trim(),
    where=(m.blocks||[]).map(b=>b.url?`[${b.preview?.title||b.name||b.url}](${b.url})`:b.file?.name||(b.quote?`“${b.quote}”`:'')).filter(Boolean).join(', ');
    return `- ${t('관련 자료')}${kind?` (${t(kind.label)})`:''}: ${[said,where].filter(Boolean).join(' / ')||t('자료')}`;};
  // A node's own headings are moved below its heading so the outline stays intact.
  const demote=(body,level)=>{const levels=[...body.matchAll(/^(#{1,6})\s/gm)].map(m=>m[1].length),shift=levels.length?Math.max(0,level+1-Math.min(...levels)):0;return shift?body.replace(/^(#{1,6})(?=\s)/gm,h=>'#'.repeat(Math.min(6,h.length+shift))):body;};
  // Numbers follow the order nodes are written in: problems first, each node under the first node it comes from.
  const order=[],placed=new Set(),visit=(n,depth)=>{if(placed.has(n.id))return;placed.add(n.id);order.push({n,depth});for(const id of children.get(n.id))visit(byId.get(id),depth+1);};
  const starts=nodes.filter(n=>n.kind!=='memo'&&!parented.has(n.id)).sort((a,b)=>(role(b)==='problem')-(role(a)==='problem'));
  for(const n of [...starts,...nodes.filter(n=>n.kind!=='memo')])visit(n,0);
  const number=new Map(order.map(({n},i)=>[n.id,i+1])),ref=id=>`[${number.get(id)}]`;
  const parentsOf=new Map(nodes.map(n=>[n.id,[]]));for(const [p,list] of children)for(const c of list)if(!parentsOf.get(c).includes(p))parentsOf.get(c).push(p);
  const lines=[`# ${title?t('{title} 아이디어 맵',{title}):t('아이디어 맵')}`],open=[],titled=n=>`${ref(n.id)} ‘${nodeTitle(text(n))||name(n)}’`;
  for(const {n,depth} of order){
    const level=Math.min(6,depth+2),head=`${'#'.repeat(level)} ${ref(n.id)}`,from=parentsOf.get(n.id).map(p=>`${ref(p)}${t('의')} ${name(n)}`),link=from.length?[`- ${t('이어짐')}: ${from.join(', ')}`]:[];
    if(n.temporary){lines.push('',`${head} ${name(n)}: _${t('아직 비어 있어요')}_`);if(n.question)lines.push('',`_${t(n.question)}_`);if(link.length)lines.push('',...link);open.push(`- ${t('빈칸')}: ${ref(n.id)} ${name(n)}. ${t(n.question||'')}`.trim());}
    else{
      const body=text(n),first=nodeTitle(body);lines.push('',`${head} ${name(n)}: ${first||t('제목 없음')}`);
      const rest=body.replace(/^#{1,6}\s+(.*)\n*/,(line,h)=>h.trim()===first?'':line).trim();if(rest&&rest!==first)lines.push('',demote(rest,level));
      const facts=[...link];if(n.original&&n.original.trim()!==body)facts.push(`- ${t('작성한 원문')}: ${n.original.trim().replace(/\s*\n\s*/g,' / ')}`);
      // 발표용 기여 (D296): merged pull requests per decision, never per person.
      for(const m of mergesOf(n.id)){const pr=String(m.url||'').match(/github\.com\/([^/]+\/[^/]+)\/pull\/(\d+)/);facts.push(`- ${t('병합된 PR')}: [${pr?`${pr[1]} #${pr[2]}`:m.url}](${m.url})${m.sha?` (${m.sha.slice(0,7)})`:''}`);}
      facts.push(...reasonMarkdown(n.source?.reason,t).map(s=>'- '+s));
      const state=statusOf(n)||STATUS[n.decision?.status];if(state)facts.push(`- ${t('결정')}: ${t(state)}${n.decision?.reason?` (${n.decision.reason.trim()})`:''}`);
      for(const e of n.evidence||[])facts.push(material(e));
      for(const m of memosOf(n.id)){facts.push(`- ${t('메모')}: ${text(m)}`);facts.push(...reasonMarkdown(m.source?.reason,t).map(s=>'  - '+s));}
      for(const [label,items] of [['재논의 질문',rebuttalsOf(n.id).filter(r=>!['followup','issue'].includes(r.kind))],['후속 논의',rebuttalsOf(n.id).filter(r=>['followup','issue'].includes(r.kind))],['확인 중',checksOf(n.id)],['다시 볼 관계',relationsOf(n.id)]])for(const q of items){facts.push(`- ${t(label)}: ${q.question}`);open.push(`- ${t(label)}: ${titled(n)}. ${q.question}`);}
      if(facts.length)lines.push('',...facts);
      const worked=workbenchMarkdown(n.workbench,t);if(worked.length)lines.push('',...worked);
    }
  }
  const loose=nodes.filter(n=>n.kind==='memo'&&!edges.some(e=>e.memo&&(e.from===n.id||e.to===n.id)));
  if(loose.length)lines.push('',`## ${t('메모')}`,'',...loose.flatMap(m=>[`- ${text(m)}`,...reasonMarkdown(m.source?.reason,t).map(s=>'  - '+s)]));
  if(open.length)lines.push('',`## ${t('아직 정하지 못한 것')}`,'',...open);
  return lines.join('\n')+'\n';
}

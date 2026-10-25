import {EVIDENCE_TYPES} from '../functions/evidence-types.mjs';
// The outline read as a document, like meeting minutes: each node becomes a sentence led in by how it connects to the
// nodes around it (the problem it answers, the solution it comes from), so the sections read as one line of reasoning.
// Rules only, no model: a node written as a clause (…다) is joined into the sentence; a short noun phrase keeps a label.
const clause=text=>/다[.!?]?$/.test(text.trim());
const end=text=>{const s=text.trim();return /[.!?]$/.test(s)?s:s+'.';};
const quote=text=>`‘${text.trim()}’`;

export function outlineMarkdown(outline,graph,{title='',sources=[],t=x=>x}={}){
  const node=id=>graph.nodes.find(n=>n.id===id&&!n.temporary&&!n.removed),role=n=>n?.role||n?.kind;
  const edges=graph.edges.filter(e=>!e.memo),near=(n,r)=>edges.flatMap(e=>e.to===n.id?[e.from]:e.from===n.id?[e.to]:[]).map(node).filter(m=>m&&role(m)===r);
  const told=new Set(),lines=[`# ${title||t('발표 흐름')}`];
  // How this node is introduced, given what has already been said.
  function sentence(n){
    const c=n.content.trim(),said=m=>told.has(m.id),problems=near(n,'problem'),solutions=near(n,'solution');
    const lead=(text,label)=>clause(c)?end(text?`${text} ${c}`:c):`${t(label)}: ${end(c)}`;
    switch(role(n)){
      case 'problem':return lead('',n.label||'문제');
      case 'importance':return lead(problems.some(said)?t('특히'):'',n.label||'해결이 필요한 이유');
      case 'solution':{const other=problems.some(p=>near(p,'solution').some(s=>s.id!==n.id&&said(s)));return other&&!clause(c)?end(t('다른 방법으로 {name}도 검토했다',{name:quote(c)})):lead(other?t('또 다른 방법으로'):problems.some(said)?t('그래서'):problems.length?t('{problem} 문제를 풀기 위해',{problem:quote(problems[0].content)}):'',n.label||'해결법');}
      case 'effect':return lead(solutions.some(said)||solutions.length&&!problems.length?t('이렇게 하면'):t('문제가 해결되면'),n.label||'기대효과');
      case 'technology':return `${t('사용 기술')}: ${end(c)}`;
      case 'technologyReason':return lead(t('이 기술로'),n.label||'기술로 얻는 것');
      case 'difference':return lead(t('기존 방식과 달리'),n.label||'차별점');
      case 'flow':return `${t('사용자는 {flow} 순서로 이용한다.',{flow:c.replace(/[.]$/,'')})}`;
      case 'verification':return `${t('확인 방법')}: ${end(c)}`;
      case 'criterion':return `${t('판단 기준')}: ${end(c)}`;
      case 'result':return `${t('확인 결과')}: ${end(c)}`;
      case 'memo':return `${t('메모')}: ${end(c)}`;
      default:return end(c);
    }
  }
  // Only a deferred judgment is marked; a node without a recorded judgment is not claimed to be undecided.
  const status=n=>n.decision?.status==='deferred'?` _(${t('보류')}${n.decision.reason?`: ${n.decision.reason}`:''})_`:'';
  const material=e=>{const m=e.material||{},kind=EVIDENCE_TYPES.find(k=>k.id===m.category?.kind),said=e.usage||m.text||m.blocks?.map(b=>b.preview?.title||b.name||b.quote).find(Boolean)||t('자료'),links=(m.blocks||[]).filter(b=>b.kind==='link'&&b.url).map(b=>`[${b.preview?.site||new URL(b.url).hostname}](${b.url})`),files=(m.blocks||[]).filter(b=>b.file).map(b=>b.file.name);
    return `> ${kind?`**${t(kind.label)}** · `:''}${said}${[...links,...files].length?` — ${[...links,...files].join(', ')}`:''}`;};
  outline.sections.forEach((section,i)=>{
    lines.push('',`## ${i+1}. ${section.title.trim()||t('제목 없음')}`);
    const nodes=section.nodeIds.map(node).filter(Boolean),attached=(section.sourceIds||[]).map(id=>sources.find(s=>s.id===id)).filter(Boolean);
    // Materials put on the slide itself follow its text, each with the nodes it is linked to.
    const extra=()=>{if(attached.length)lines.push('',...attached.map(s=>material({material:s.material})+(s.uses?.length?` _(${t('연결')}: ${s.uses.map(u=>quote(u.content||'')).join(', ')})_`:'')));};
    if(!nodes.length&&attached.length){extra();return;}
    if(!nodes.length){lines.push('',`_${t('이 장에 담은 노드가 없어요.')}_`);return;}
    // A main step opens a paragraph; a detail joins the paragraph of the step it hangs from in this section (else the
    // latest one), so a technology stays with its own solution whatever order the nodes were dropped in.
    const steps=['problem','solution','verification'],groups=[];
    const owner=n=>{for(const r of steps){const m=near(n,r).find(m=>groups.some(g=>g.step===m));if(m)return groups.find(g=>g.step===m);}
      const via=[...near(n,'technology'),...near(n,'solution')].flatMap(m=>[m,...near(m,'solution')]);return groups.find(g=>via.includes(g.step))||groups.at(-1);};
    for(const n of nodes){let g=steps.includes(role(n))?null:owner(n);if(!g){g={step:n,items:[]};groups.push(g);}g.items.push(n);}
    for(const g of groups){
      let paragraph=[];const flush=()=>{if(paragraph.length)lines.push('',paragraph.join(' '));paragraph=[];};
      // Materials follow the sentence they back.
      for(const n of g.items){paragraph.push(sentence(n)+status(n));told.add(n.id);if(n.evidence?.length){flush();lines.push('',...n.evidence.map(material));}}
      flush();
    }
    extra();
  });
  return lines.join('\n')+'\n';
}

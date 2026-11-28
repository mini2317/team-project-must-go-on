import {EVIDENCE_TYPES} from '../functions/evidence-types.mjs';
import {slideKind} from '../functions/slide-kinds.mjs';
import {workbenchMarkdown} from '../functions/workbench-ops.mjs';
import {reasonMarkdown} from '../functions/discussion-results.mjs';
// The outline read as a document, like meeting minutes: each node becomes a sentence led in by how it connects to the
// nodes around it (the problem it answers, the solution it comes from), so the sections read as one line of reasoning.
// Rules only, no model: a node written as a clause (…다) is joined into the sentence; a short noun phrase keeps a label.
const clause=text=>/다[.!?]?$/.test(text.trim());
const end=text=>{const s=text.trim();return /[.!?]$/.test(s)?s:s+'.';};
const quote=text=>`‘${text.trim()}’`;

export function outlineMarkdown(outline,graph,{title='',sources=[],kinds=[],questions=[],t=x=>x}={}){
  const node=id=>graph.nodes.find(n=>n.id===id&&!n.temporary&&!n.removed),role=n=>n?.role||n?.kind;
  const edges=graph.edges.filter(e=>!e.memo),near=(n,r)=>edges.flatMap(e=>e.to===n.id?[e.from]:e.from===n.id?[e.to]:[]).map(node).filter(m=>m&&role(m)===r);
  const parents=(n,r)=>edges.filter(e=>e.to===n.id).map(e=>node(e.from)).filter(m=>m&&role(m)===r);
  const told=new Set(),lines=[`# ${title||t('발표 흐름')}`];
  // How this node is introduced, given what has already been said.
  function sentence(n){
    const c=n.content.trim(),said=m=>told.has(m.id),problems=parents(n,'problem'),solutions=parents(n,'solution');
    const lead=(text,label)=>clause(c)?end(text?`${text} ${c}`:c):`${t(label)}: ${end(c)}`;
    switch(role(n)){
      case 'problem':return lead('',n.label||'문제');
      case 'importance':return lead(problems.some(said)?t('특히'):'',n.label||'해결이 필요한 이유');
      case 'solution':{const other=problems.some(p=>near(p,'solution').some(s=>s.id!==n.id&&said(s)));return other&&!clause(c)?end(t('다른 방법으로 {name}도 검토했다',{name:quote(c)})):lead(other?t('또 다른 방법으로'):problems.some(said)?t('그래서'):problems.length?t('{problem} 문제를 풀기 위해',{problem:quote(problems[0].content)}):'',n.label||'해결법');}
      case 'effect':return lead(solutions.length&&!problems.length?t('이렇게 하면'):t('문제가 해결되면'),n.label||'기대효과');
      case 'mechanism':return `${t('해결 원리')}: ${end(c)}`;
      case 'benefit':return lead(t('이 방법으로 사용자는'),n.label||'제공하는 변화');
      case 'technology':return `${t('사용 기술')}: ${end(c)}`;
      case 'technologyReason':return lead(t('이 기술로'),n.label||'기술로 얻는 것');
      case 'difference':return lead(t('기존 방식과 달리'),n.label||'차별점');
      case 'flow':return `${t('사용자는 {flow} 순서로 이용한다.',{flow:c.replace(/[.]$/,'')})}`;
      case 'verification':return `${t('확인 방법')}: ${end(c)}`;
      case 'criterion':return `${t('결정 기준')}: ${end(c)}`;
      case 'result':return `${t('확인 결과')}: ${end(c)}`;
      case 'memo':return `${t('메모')}: ${end(c)}`;
      default:return end(c);
    }
  }
  // Only a deferred judgment is marked; a node without a recorded judgment is not claimed to be undecided.
  const status=n=>n.decision?.status==='rejected'?` _(${t(n.decision.status==='rejected'?'제외':'보류')}${n.decision.reason?`: ${n.decision.reason}`:''})_`:'';
  // Materials are cited by number in the text and listed once at the end, so the same source is one reference.
  const refs=[],refKey=m=>JSON.stringify([m.text,m.blocks?.map(b=>b.url||b.file?.path||b.file?.name||b.quote)]),cite=m=>{const key=refKey(m);let at=refs.findIndex(r=>r.key===key);if(at<0){refs.push({key,m});at=refs.length-1;}return `[${at+1}]`;};
  // In the text a material reads as what the team wrote about it, then what it is; the list at the end only says where it is.
  const material=e=>{const m=e.material||{},kind=EVIDENCE_TYPES.find(k=>k.id===m.category?.kind),said=(e.usage||m.text||'').trim(),what=m.blocks?.map(b=>b.preview?.title||b.name||b.file?.name||b.quote).find(Boolean)?.trim();
    return `- ${kind?`**${t(kind.label)}**: `:''}${said&&what&&said!==what?`${said} (${what})`:said||what||t('자료')} ${cite(m)}`;};
  // A page's description is cut to its first sentence, enough to say what the page is.
  const brief=text=>{const first=text.trim().split(/(?<=[.!?。])\s/)[0];return first.length>100?first.slice(0,99)+'…':first;};
  const reference=(m,i)=>{const links=(m.blocks||[]).filter(b=>b.kind==='link'&&b.url).map(b=>`[${b.preview?.title||b.name||b.preview?.site||b.url}](${b.url})${b.preview?.description?` — ${brief(b.preview.description)}`:''}`),files=(m.blocks||[]).filter(b=>b.file).map(b=>`${b.file.name} (${t('첨부 파일')})`),quotes=(m.blocks||[]).filter(b=>b.quote).map(b=>`“${b.quote}”${b.source?` — ${b.source}`:''}`);
    return `${i+1}. ${[...links,...files,...quotes].join(' / ')||m.text||t('자료')}`;};
  // A slide's own text sits under the slide heading, so its headings start one level below it.
  const demote=text=>{const levels=[...text.matchAll(/^(#{1,6})\s/gm)].map(m=>m[1].length),shift=levels.length?Math.max(0,3-Math.min(...levels)):0;return shift?text.replace(/^(#{1,6})(?=\s)/gm,h=>'#'.repeat(Math.min(6,h.length+shift))):text;};
  // What earlier slides established, for an empty 마무리 slide to sum up.
  const summary=upto=>{const said=outline.sections.slice(0,upto).flatMap(s=>s.nodeIds.map(node)).filter(n=>n&&['problem','solution','effect'].includes(role(n))&&n.decision?.status!=='rejected');
    return ['problem','solution','effect'].map(r=>said.filter(n=>role(n)===r)).filter(l=>l.length).map(l=>`- **${t(slideLabel(role(l[0])))}**: ${l.map(n=>n.content.trim().replace(/[.]$/,'')).join(' / ')}`);};
  const slideLabel=r=>({problem:'문제',solution:'해결 방법',effect:'기대효과'})[r];
  outline.sections.forEach((section,i)=>{
    const kind=slideKind(kinds[i]);
    lines.push('',`## ${i+1}. ${section.title?.trim()||t('제목 없음')}${kind?` (${t(kind.label)})`:''}`);
    const nodes=section.nodeIds.map(node).filter(Boolean),attached=(section.sourceIds||[]).map(id=>sources.find(s=>s.id===id)).filter(Boolean);
    // Materials put on the slide itself follow its text, each with what it is linked to.
    // A material already quoted under one of this slide's nodes is not repeated.
    const shown=new Set(nodes.flatMap(n=>(n.evidence||[]).map(e=>refKey(e.material||{})))),own=attached.filter(s=>!shown.has(refKey(s.material)));
    // 예상 질문 kept in 자료실 close the slide as the questions to prepare for, not as supporting material.
    const asked=own.filter(s=>s.material.question),plain=own.filter(s=>!s.material.question);
    const extra=()=>{if(plain.length)lines.push('',...plain.map(s=>material({material:s.material})+(s.uses?.length?` _(${t('관련')}: ${s.uses.map(u=>quote(u.content||'')).join(', ')})_`:'')));
      if(section.memo?.trim())lines.push('',demote(section.memo.trim()));
      if(asked.length)lines.push('',`**${t('예상 질문')}**`,'',...asked.map(s=>`- ${String(s.material.text||'').trim()}`));};
    if(!nodes.length){
      if(kind?.id==='title'&&title&&title.trim()!==section.title.trim())lines.push('',title);
      else if(kind?.id==='closing'){const points=summary(i);if(points.length)lines.push('',...points);}
      else if(!attached.length&&!section.memo?.trim())lines.push('',`_${t('이 장에 담은 내용이 없어요.')}_`);
      extra();return;
    }
    // A main step opens a paragraph; a detail joins the paragraph of the step it hangs from in this section (else the
    // latest one), so a technology stays with its own solution whatever order the nodes were dropped in.
    const steps=['problem','solution','verification'],groups=nodes.filter(n=>steps.includes(role(n))).map(n=>({step:n,items:[n]}));
    const owner=n=>{for(const r of steps){const m=near(n,r).find(m=>groups.some(g=>g.step===m));if(m)return groups.find(g=>g.step===m);}
      const via=[...near(n,'technology'),...near(n,'solution')].flatMap(m=>[m,...near(m,'solution')]);return groups.find(g=>via.includes(g.step));};
    for(const n of nodes){if(steps.includes(role(n)))continue;let g=owner(n);if(!g){g={step:n,items:[]};groups.push(g);}g.items.push(n);}
    for(const g of groups){
      let paragraph=[];const flush=()=>{if(paragraph.length)lines.push('',paragraph.join(' '));paragraph=[];};
      // Materials follow the sentence they back.
      for(const n of g.items){const parent=edges.filter(e=>e.to===n.id).map(e=>node(e.from)).filter(m=>m&&!told.has(m.id)&&!nodes.includes(m));if(parent.length)paragraph.push(parent.map(m=>`${t(m.label||slideLabel(role(m))||'관련 내용')}: ${quote(m.content)}.`).join(' '));paragraph.push(sentence(n)+status(n));told.add(n.id);if(n.evidence?.length){flush();lines.push('',...n.evidence.map(material));}}
      flush();
      // The meeting's scope split and comparison table say more than the node's sentence.
      for(const n of g.items){const worked=workbenchMarkdown(n.workbench,t);if(worked.length)lines.push('',...worked);const reason=reasonMarkdown(n.source?.reason,t);if(reason.length)lines.push('',...reason);}
    }
    extra();
  });
  // The team's 예상 질문 document closes the deck as prepared answers.
  const asked=questions.filter(q=>q.question?.trim());
  if(asked.length)lines.push('',`## ${t('예상 질문')}`,...asked.flatMap((q,i)=>['',`**Q${i+1}. ${q.question.trim()}**`,...(q.answer?.trim()?['',q.answer.trim()]:['',`_${t('아직 답을 적지 않았어요.')}_`])]));
  if(refs.length)lines.push('',`## ${t('참고 자료')}`,'',...refs.map((r,i)=>reference(r.m,i)));
  return lines.join('\n')+'\n';
}

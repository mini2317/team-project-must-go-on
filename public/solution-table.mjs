const sections=[['problem','해결할 문제'],['effect','기대효과'],['difference','기존과 다른 점']];
const rows=[['feature','기능'],['mechanism','처리 방식'],['technology','기술'],['data','데이터'],['screen','화면 흐름'],['verification','검증방법'],['result','검증결과']];
const role=n=>n.span?.label||n.role;
const text=n=>String(n.content||'').trim();

export function solutionTableModel(graph){
  const nodes=graph.nodes.filter(n=>!n.temporary&&!['memo','question','draft','future-discussion'].includes(n.kind)&&role(n)&&text(n));
  const byId=new Map(nodes.map(n=>[n.id,n])),parents=new Map();
  for(const {from,to,alt,memo,temporary} of graph.edges){
    if(alt||memo||temporary||!byId.has(from)||!byId.has(to))continue;
    if(!parents.has(to))parents.set(to,[]);
    parents.get(to).push(from);
  }
  const solutions=nodes.filter(n=>role(n)==='solution'),cols=new Map(solutions.map(s=>[s.id,{solution:s,cells:new Map()}])),unknown={solution:null,cells:new Map()};
  const ancestors=(id,kind)=>{
    const hits=new Set(),seen=new Set([id]),queue=[...(parents.get(id)||[])];
    for(const parent of queue){
      if(seen.has(parent))continue;
      seen.add(parent);
      if(role(byId.get(parent))===kind)hits.add(parent);
      else if(kind==='solution'||role(byId.get(parent))!=='solution')queue.push(...(parents.get(parent)||[]));
    }
    return hits;
  };
  const results=new Map(),common=new Map(sections.map(([kind])=>[kind,[]])),other=[];
  for(const n of nodes){
    const kind=role(n);
    if(kind==='solution')continue;
    if(common.has(kind)){common.get(kind).push(n);continue;}
    if(['audience','feasibility','rule'].includes(kind)||!rows.some(([key])=>key===kind)){other.push(n);continue;}
    if(kind==='result'){
      const methods=ancestors(n.id,'verification');
      if(methods.size===1){const [method]=methods;if(!results.has(method))results.set(method,[]);results.get(method).push(n);continue;}
    }
    const roots=kind==='result'?new Set():ancestors(n.id,'solution');
    const col=roots.size===1?cols.get([...roots][0]):unknown;
    if(!col.cells.has(kind))col.cells.set(kind,[]);
    col.cells.get(kind).push(n);
  }
  const alternatives=new Map(),adjacent=new Map();
  for(const e of graph.alts||[]){
    if(!cols.has(e.from)||!cols.has(e.to))continue;
    for(const [a,b] of [[e.from,e.to],[e.to,e.from]]){
      if(!adjacent.has(a))adjacent.set(a,[]);
      adjacent.get(a).push(b);
    }
  }
  let group=0;
  for(const solution of solutions){
    if(!adjacent.has(solution.id)||alternatives.has(solution.id))continue;
    group++;
    const pending=[solution.id];
    for(const id of pending){
      if(alternatives.has(id))continue;
      alternatives.set(id,group);
      pending.push(...adjacent.get(id));
    }
  }
  return {columns:[...cols.values(),unknown],common,results,other,alternatives};
}

export function renderSolutionTable(graph,{esc,t=s=>s}){
  const {columns,common,results,other,alternatives}=solutionTableModel(graph);
  const empty=()=>`<span class="solution-table-empty">${esc(t('아직 없음'))}</span>`;
  const mark=n=>n.rejectedPreview||['rejected','alternative'].includes(n.decision?.status)?t('대안 / 제외'):n.plan?t('계획'):'';
  const item=n=>`<span class="solution-table-text">${esc(text(n))}</span>${mark(n)?` <small>${esc(mark(n))}</small>`:''}`;
  const list=ns=>ns?.length?`<ul>${ns.map(n=>`<li>${item(n)}</li>`).join('')}</ul>`:empty();
  const verification=col=>{
    const methods=col.cells.get('verification')||[];
    const resultRows=methods.map(n=>results.get(n.id)||[]);
    const loose=col.cells.get('result')||[];
    return {methods,resultRows,loose};
  };
  return `<div class="solution-table">
    <dl class="solution-table-overview">${sections.map(([key,label])=>`<dt>${esc(t(label))}</dt><dd>${list(common.get(key))}</dd>`).join('')}</dl>
    <p class="solution-table-empty">${esc(t('해결법에 연결되지 않았거나 여러 해결법에 연결된 결정은 미분류에 모아요.'))}</p>
    <div class="solution-table-scroll"><table><caption>${esc(t('해결법별 결정'))}</caption>
    <thead><tr><th scope="col">${esc(t('항목'))}</th>${columns.map(({solution})=>`<th scope="col">${solution?`${item(solution)}${alternatives.has(solution.id)?` <small>${esc(t('대안 묶음'))} ${alternatives.get(solution.id)}</small>`:''}`:esc(t('미분류'))}</th>`).join('')}</tr></thead>
    <tbody>${rows.map(([key,label])=>`<tr><th scope="row">${key==='result'?'↳ ':''}${esc(t(label))}</th>${columns.map(col=>{
      if(key!=='result')return `<td>${list(col.cells.get(key))}</td>`;
      const {methods,resultRows,loose}=verification(col);
      return `<td>${methods.length?`<dl>${methods.map((m,i)=>`<dt>${esc(text(m))}</dt><dd>${list(resultRows[i])}</dd>`).join('')}</dl>`:loose.length?'':empty()}${loose.length?list(loose):''}</td>`;
    }).join('')}</tr>`).join('')}</tbody></table></div>
    ${other.length?`<details><summary>${esc(t('다른 결정'))}</summary><ul>${other.map(n=>`<li><strong>${esc(t(n.label||role(n)))}</strong> ${item(n)}</li>`).join('')}</ul></details>`:''}</div>`;
}

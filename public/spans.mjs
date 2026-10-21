// Highlighted source ranges (spans) of the legacy purpose-v1 editor. Kept from the retired mockup unchanged.
export function fail(message, status = 400) { throw Object.assign(new Error(message), { status }); }
export function normalizeSpans(raw,spans,labels=['who','when','what']) {
  if(!Array.isArray(spans)||spans.length>200)fail('원문 구간이 올바르지 않습니다.');
  const result=spans.map(s=>{
    if(!s||!labels.includes(s.label)||!Number.isInteger(s.start)||!Number.isInteger(s.end)||s.start<0||s.end>raw.length||s.end<=s.start)fail('원문 안에서 구간을 선택해 주세요.');
    return {label:s.label,start:s.start,end:s.end,text:raw.slice(s.start,s.end)};
  }).filter(s=>s.text.trim()).sort((a,b)=>a.start-b.start);
  if(result.some((s,i)=>i&&result[i-1].end>s.start))fail('원문 구간이 서로 겹칩니다.');
  return result;
}
export function fieldsFromSpans(raw,spans,labels=['who','when','what']) {
  return Object.fromEntries(labels.map(k=>[k,spans.filter(s=>s.label===k).map(s=>raw.slice(s.start,s.end)).join('\n')]));
}
export function selectSpan(raw,spans,label,start,end,labels) {
  const current=normalizeSpans(raw,spans,labels);
  let cursor=start;
  for(const s of current)if(s.label===label&&s.start<=cursor&&s.end>cursor)cursor=Math.min(end,s.end);
  const erase=cursor===end;
  return paintSpan(raw,current,label,start,end,erase,labels);
}
export function paintSpan(raw,spans,label,start,end,erase=false,labels) {
  const current=normalizeSpans(raw,spans,labels),selection=normalizeSpans(raw,[{label,start,end}],labels)[0];
  if(!selection)return current;
  const next=current.flatMap(s=>s.end<=start||s.start>=end?[s]:[
    ...(s.start<start?[{...s,end:start}]:[]),...(s.end>end?[{...s,start:end}]:[])
  ]);
  if(!erase)next.push(selection);
  const merged=[];
  for(const s of next.sort((a,b)=>a.start-b.start)){
    const previous=merged.at(-1);
    if(previous?.label===s.label&&previous.end===s.start)previous.end=s.end;else merged.push({...s});
  }
  return normalizeSpans(raw,merged,labels);
}

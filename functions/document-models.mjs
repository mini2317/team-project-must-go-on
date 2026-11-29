export const DOCUMENT_MODELS={
  codex:[['gpt-6.2-sol','GPT-6.2 Sol'],['gpt-6.2-astra','GPT-6.2 Astra'],['gpt-6.1-sol','GPT-6.1 Sol'],['gpt-6-luna','GPT-6 Luna']],
  claude:[['sonnet','Claude Sonnet'],['opus','Claude Opus'],['haiku','Claude Haiku']],
  antigravity:[['gemini-4-neon-high','Gemini 4 Neon'],['gemini-4-carbon-medium','Gemini 4 Carbon'],['gemini-4-argon-medium','Gemini 4 Argon'],['gemini-3.8-flash-medium','Gemini 3.8 Flash']],
};
const MODEL_ID=/^[a-zA-Z0-9._:/-]{1,100}$/;
export function sanitizeModels(list){
  if(!Array.isArray(list))return [];
  const out=[],seen=new Set();
  for(const item of list){
    const rawId=Array.isArray(item)?item[0]:item?.id,rawLabel=Array.isArray(item)?item[1]:item?.label;
    const id=typeof rawId==='string'?rawId.trim():'',label=typeof rawLabel==='string'?rawLabel.trim().slice(0,80):'';
    if(!MODEL_ID.test(id)||!label||seen.has(id))continue;
    seen.add(id);out.push({id,label});
    if(out.length>=30)break;
  }
  return out;
}
export function modelAllowed(provider,model,available){
  if(!model)return true;
  if(sanitizeModels(available).some(m=>m.id===model))return true;
  return !!DOCUMENT_MODELS[provider]?.some(([id])=>id===model);
}
export const validDocumentProvider=id=>typeof id==='string'&&Object.hasOwn(DOCUMENT_MODELS,id);
export function documentProvider(label=''){
  if(/codex/i.test(label))return 'codex';
  if(/claude/i.test(label))return 'claude';
  if(/antigravity/i.test(label))return 'antigravity';
  return '';
}

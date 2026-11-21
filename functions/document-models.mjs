export const DOCUMENT_MODELS={
  codex:[['gpt-6.2-sol','GPT-6.2 Sol'],['gpt-6.2-astra','GPT-6.2 Astra'],['gpt-6.1-sol','GPT-6.1 Sol'],['gpt-6-luna','GPT-6 Luna']],
  claude:[['sonnet','Claude Sonnet'],['opus','Claude Opus'],['haiku','Claude Haiku']],
  antigravity:[['gemini-4-carbon-medium','Gemini 4 Carbon'],['gemini-4-argon-medium','Gemini 4 Argon'],['gemini-3.8-flash-medium','Gemini 3.8 Flash']],
};
export const validDocumentProvider=id=>typeof id==='string'&&Object.hasOwn(DOCUMENT_MODELS,id);
export function documentProvider(label=''){
  if(/codex/i.test(label))return 'codex';
  if(/claude/i.test(label))return 'claude';
  if(/antigravity/i.test(label))return 'antigravity';
  return '';
}

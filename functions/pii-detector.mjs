// People's names in a record, from atonlee/koelectra-ko-pii-ner (KoELECTRA-small, Apache-2.0; pii-model/, 8-bit ONNX) run on
// CPU with transformers.js. Only NAME entities at 0.9 or above: on our records (output/anonymize/pii_test.py, 2026-11-17)
// that kept 130 of 141 Korean real names and 3 of 33 tech words the model takes for names. Loaded on first use.
let ner=null;
const load=async()=>{if(ner)return ner;const {pipeline,env}=await import('@huggingface/transformers');
  env.allowRemoteModels=false;env.localModelPath=new URL('./',import.meta.url).pathname;
  ner=await pipeline('token-classification','pii-model',{dtype:'q8'});return ner;};
export async function detectNames(text,threshold=0.9){
  const model=await load(),out=[];
  for(const part of String(text).match(/[^\n]{1,300}/g)||[]){let cur=null;
    const flush=()=>{if(cur&&cur.type==='NAME'&&cur.score>=threshold)out.push(cur.word);cur=null;};
    for(const t of await model(part,{ignore_labels:['O']})){const [bi,type]=t.entity.split('-'),piece=t.word.replace(/^##/,'');
      if(bi==='B'||!cur||cur.type!==type){flush();cur={type,word:piece,score:t.score};}
      else{cur.word+=t.word.startsWith('##')?piece:(/[A-Za-z]/.test(piece)?' '+piece:piece);cur.score=Math.min(cur.score,t.score);}}
    flush();}
  return out;
}

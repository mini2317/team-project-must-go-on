# Embedding server for the idea-map schema (2026-11-18, user: "CPU로 해봐"). Modal app on CPU, separate from the nodify-qwen
# GPU app (whose source is not in this repo). Two models, with the pooling the 11/17 experiment used
# (side-session cmp/embed.py):
#   bge   BAAI/bge-m3, CLS            -> + vs − of two cards' texts (AUC 0.83 on same-slot pairs)
#   qwen  Qwen/Qwen3-Embedding-0.6B, last token -> − vs none of two cards' design questions (AUC 0.89)
# kanana (kakaocorp/kanana-2-1.3b-embedding) is only loaded by the benchmark.
#
#   modal run servers/embed/app.py --pairs <pairs.json>   benchmark on Modal CPU (prints JSON)
#   modal deploy servers/embed/app.py                       the web endpoint (needs the nodify-embed-key secret)
import json,time
import modal

app=modal.App("nodify-embed")
image=(modal.Image.debian_slim(python_version="3.12")
  .pip_install("torch==2.6.0",index_url="https://download.pytorch.org/whl/cpu")
  .pip_install("transformers==4.57.1","fastapi[standard]==0.115.12"))
cache=modal.Volume.from_name("nodify-embed-models",create_if_missing=True)
CPU,MEMORY=4,8192
MODELS={'bge':'BAAI/bge-m3','qwen':'Qwen/Qwen3-Embedding-0.6B','kanana':'kakaocorp/kanana-2-1.3b-embedding'}

def load(name):
  import os,torch
  os.environ['HF_HOME']='/models'
  from transformers import AutoTokenizer,AutoModel
  torch.set_num_threads(CPU)
  if name=='bge':
    tok=AutoTokenizer.from_pretrained(MODELS[name]);m=AutoModel.from_pretrained(MODELS[name])
    pool=lambda h,mask:h[:,0]
  elif name=='qwen':
    tok=AutoTokenizer.from_pretrained(MODELS[name],padding_side='left');m=AutoModel.from_pretrained(MODELS[name],torch_dtype=torch.float32)
    pool=lambda h,mask:h[:,-1]
  else:
    import transformers.models.qwen3.modeling_qwen3 as q3
    from transformers.modeling_attn_mask_utils import _prepare_4d_attention_mask
    def bidir(config=None,input_embeds=None,attention_mask=None,**k):return _prepare_4d_attention_mask(attention_mask,dtype=input_embeds.dtype)
    q3.create_causal_mask=bidir;q3.create_sliding_window_causal_mask=bidir
    rev='107b09b19ea3628acbd42615ee9ad59b82f604a3'
    tok=AutoTokenizer.from_pretrained(MODELS[name],revision=rev,trust_remote_code=True);m=AutoModel.from_pretrained(MODELS[name],revision=rev,trust_remote_code=True,torch_dtype=torch.float32,attn_implementation='eager')
    def pool(h,mask):mk=mask.unsqueeze(-1).to(h.dtype);return (h*mk).sum(1)/mk.sum(1)
  m.eval()
  def embed(texts):
    import torch.nn.functional as F
    out=[]
    with torch.no_grad():
      for i in range(0,len(texts),16):
        x=tok(texts[i:i+16],padding=True,truncation=True,max_length=512,return_tensors='pt')
        out+=F.normalize(pool(m(**x).last_hidden_state,x['attention_mask']),dim=-1).tolist()
    return out
  return embed

@app.function(image=image,cpu=CPU,memory=MEMORY,volumes={'/models':cache},timeout=3600)
def bench(name,texts):
  t0=time.time();embed=load(name);loaded=time.time()-t0;cache.commit()
  t1=time.time();embed([texts[0]]);one=time.time()-t1
  t2=time.time();embed(texts[:16]);sixteen=time.time()-t2
  t3=time.time();vecs=embed(texts);every=time.time()-t3
  return {'name':name,'load_s':round(loaded,1),'one_s':round(one,3),'sixteen_s':round(sixteen,3),'all_s':round(every,1),'texts':len(texts),'vectors':dict(zip(texts,vecs))}

def auc(pos,neg):
  if not pos or not neg:return None
  return round(sum((p>n)+0.5*(p==n) for p in pos for n in neg)/(len(pos)*len(neg)),2)

@app.local_entrypoint()
def main(pairs:str):
  rows=json.load(open(pairs));texts=sorted({t for r in rows for t in (r['a'],r['b'],r['qa'],r['qb'])})
  results=list(bench.starmap([(n,texts) for n in MODELS]))
  table=[]
  for res in results:
    E=res.pop('vectors');dot=lambda a,b:sum(x*y for x,y in zip(E[a],E[b]))
    for scope,keep in [('same-slot',lambda r:r['same_slot']),('all',lambda r:True)]:
      R=[r for r in rows if keep(r)];ans=lambda g:[dot(r['a'],r['b']) for r in R if r['g']==g];q=lambda g:[dot(r['qa'],r['qb']) for r in R if r['g']==g]
      res[scope]={'pairs':len(R),'plus_vs_minus_text':auc(ans('+'),ans('-')),'minus_vs_none_text':auc(ans('-'),ans('none')),'minus_vs_none_question':auc(q('-'),q('none'))}
    table.append(res)
  print(json.dumps(table,ensure_ascii=False,indent=1))

# The web endpoint the relations callable uses: POST {key, texts:[...], questions:[...]} over HTTPS
# (Modal secret nodify-embed-key, EMBED_KEY; the same value is Secret Manager NODIFY_EMBED_KEY). texts go through bge-m3,
# questions through Qwen3-Embedding; vectors come back normalized, rounded to 5 places. Nothing is stored.
@app.cls(image=image,cpu=CPU,memory=MEMORY,volumes={'/models':cache},secrets=[modal.Secret.from_name("nodify-embed-key")],scaledown_window=300,timeout=600)
class Embedder:
  @modal.enter()
  def start(self):
    self.bge=load('bge');self.qwen=load('qwen')

  @modal.fastapi_endpoint(method="POST")
  def embed(self,body:dict):
    import hmac,os
    from fastapi import HTTPException
    if not hmac.compare_digest(str(body.get('key') or ''),os.environ['EMBED_KEY']):raise HTTPException(401)
    texts,questions=body.get('texts') or [],body.get('questions') or []
    if not all(isinstance(x,str) and len(x)<=2000 for x in texts+questions) or len(texts)+len(questions)>400:raise HTTPException(400)
    r=lambda vs:[[round(v,5) for v in vec] for vec in vs]
    return {'texts':r(self.bge(texts)) if texts else [],'questions':r(self.qwen(questions)) if questions else []}


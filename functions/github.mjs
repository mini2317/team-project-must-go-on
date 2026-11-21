// GitHub 연동 2단계 (D293, wiki/github-integration.md): a merged pull request confirms decisions. The owner adds a plain
// repository webhook (no GitHub App, no GitHub API call) whose secret only the server keeps in tmgo_github/{projectId}, a
// collection no client can read. A merged PR raises 구현됨 to 병합 확인: marks whose link is that PR, and decisions the PR body
// names on a "결정: [id] [id]" line (the team-decisions skill writes it). Closed-without-merge and other events are ignored.
import {createHmac,randomBytes,timingSafeEqual} from 'node:crypto';
import {error,joined,logged} from './workspace-common.mjs';
import {decisions} from './mcp-context.mjs';

export const GITHUB_ACTIONS=['github.hook'];
const HOOK_URL='https://team-project-must-go-on.web.app/mcp/github';

export const decisionIds=body=>{
  const ids=new Set();
  for(const line of String(body||'').split('\n')){const m=line.match(/^\s*[-*]?\s*결정\s*[:：](.*)$/);if(m)for(const x of m[1].matchAll(/\[([^\]\s]{1,80})\]/g))ids.add(x[1]);}
  return [...ids];
};
// GitHub signs the raw body with HMAC-SHA256 (X-Hub-Signature-256); compare in constant time.
export const signed=(secret,raw,header)=>{
  const want=Buffer.from('sha256='+createHmac('sha256',secret).update(raw).digest('hex')),got=Buffer.from(String(header||''));
  return want.length===got.length&&timingSafeEqual(want,got);
};

// Owner only (D226 프로젝트 관리): create shows the secret once; remove deletes it so later deliveries fail the signature.
export async function githubAction(action,input,{db,uid}){
  const id=typeof input?.projectId==='string'&&/^[a-f\d]{32}$/.test(input.projectId)?input.projectId:error('invalid-argument','프로젝트를 확인해 주세요.');
  const ref=db.doc(`tmgo_projects/${id}`),project=(await ref.get()).data();joined(project,uid);
  if(project.ownerId!==uid)error('permission-denied','GitHub 연결은 프로젝트 소유자만 바꿀 수 있어요.');
  const now=Date.now();
  if(input.op==='create'){
    const secret=randomBytes(24).toString('hex');
    await db.doc(`tmgo_github/${id}`).set({secret,createdAt:now});
    await ref.update({github:{connectedAt:now,by:uid},...logged(project,uid,now,{type:'github.connect'})});
    return {url:`${HOOK_URL}?p=${id}`,secret};
  }
  if(input.op==='remove'){
    await db.doc(`tmgo_github/${id}`).delete();
    await ref.update({github:null,...logged(project,uid,now,{type:'github.disconnect'})});
    return {ok:true};
  }
  error('invalid-argument','GitHub 연결 동작을 확인해 주세요.');
}

export async function githubWebhook(req,res,db){
  const id=String(req.query?.p||'');
  if(req.method!=='POST'||!/^[a-f\d]{32}$/.test(id)){res.status(404).send('');return;}
  const hook=(await db.doc(`tmgo_github/${id}`).get()).data();
  if(!hook||!req.rawBody||!signed(hook.secret,req.rawBody,req.get('x-hub-signature-256'))){res.status(401).json({error:'서명이 맞지 않아요.'});return;}
  const event=req.get('x-github-event'),pr=req.body?.pull_request;
  if(event==='ping'){res.status(200).json({ok:true});return;}
  if(event!=='pull_request'||req.body?.action!=='closed'||pr?.merged!==true||typeof pr.html_url!=='string'){res.status(202).json({ignored:true});return;}
  const ref=db.doc(`tmgo_projects/${id}`),now=Date.now();
  const done=await db.runTransaction(async tx=>{
    const project=(await tx.get(ref)).data();if(!project?.github)return [];
    const known=new Set(decisions(project,undefined,{includeReview:true}).map(d=>d.id)),merge={merged:true,pr:pr.number,sha:String(pr.merge_commit_sha||''),url:pr.html_url};
    const marks={...project.mapImplemented},hit=new Set();
    for(const [k,list] of Object.entries(marks))marks[k]=list.map(m=>m.url===pr.html_url?(hit.add(k),{...m,...merge}):m);
    for(const d of decisionIds(pr.body))if(known.has(d)&&!hit.has(d)){marks[d]=[...(marks[d]||[]),{...merge,summary:String(pr.title||'').slice(0,200),by:'github',at:now}].slice(-20);hit.add(d);}
    if(!hit.size)return [];
    tx.update(ref,{mapImplemented:marks,workRevision:(project.workRevision||0)+1,updatedAt:now,...logged(project,'github',now,{type:'github.merge',pr:pr.number,url:pr.html_url,decisions:[...hit]})});
    return [...hit];
  });
  res.status(200).json({decisions:done});
}

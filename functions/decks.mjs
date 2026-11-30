// 발표 자료 from a teammate's AI (2026-11-20, user: "슬라이드 탭 → AI한테 직접 이대로 뽑아달라고 보내고 결과를 보여줍니다. Canva와 연동").
// The AI gets the requested outline from MCP and sends it back with submit_deck: the .pptx (or .pdf)
// and a PNG per slide for the preview. Files go to the project's storage under ai-{uid}; the project keeps the 10 latest.
import {randomBytes} from 'node:crypto';
import {error,joined,logged} from './workspace-common.mjs';
import {checkFormat,inspectDeckFile} from './deck-brief.mjs';

const DECK_TYPES={'application/vnd.openxmlformats-officedocument.presentationml.presentation':'pptx','application/pdf':'pdf','application/vnd.openxmlformats-officedocument.wordprocessingml.document':'docx','text/markdown':'md','application/hwp+zip':'hwpx','application/vnd.hancom.hwpx':'hwpx'};
const str=(v,max)=>typeof v==='string'&&v.trim()&&v.length<=max;
export const deckExt=d=>DECK_TYPES[d?.file?.type]||String(d?.file?.name||'').toLowerCase().match(/\.([a-z0-9]+)$/)?.[1]||'';
// 이어서 작업 (2026-11-27, user: "결과물 탭에 AI가 만든 것과 그 맥락을 넣게 하는 건 어떨까? 굳이 팀 맥락까지 갈 필요는 없고.. 그냥 다른
// 사람이 그 맥락에서 세션 열기 누르면 그거대로 다시 추가로 받아서 작업할 수 있도록.. 버전도 그 결과물 탭에서 관리하며 올릴 수 있고"):
// a result keeps the folder's working context beside its file: the request as the AI read it, its plan, and what changed and why.
// It stays with the result (결과물 탭) and is not a team source. A teammate continues from any version (mcp-work.mjs decks.continue);
// what comes back is the next version of that line (root, version, parent; the project keeps each line's last number in deckLines).
export const BUNDLE_FILES={request:['request.json','application/json',1024*1024],plan:['plan.md','text/markdown; charset=utf-8',100*1024],changes:['changes.md','text/markdown; charset=utf-8',100*1024]};
export const CONTINUABLE=['pptx','docx','hwpx','md'];
function bundleOf(input){
  if(input==null)return {};
  if(typeof input!=='object'||Array.isArray(input))error('invalid-argument','bundle(작업 맥락)을 확인해 주세요.');
  return Object.fromEntries(Object.entries(input).map(([key,text])=>{
    const spec=BUNDLE_FILES[key];if(!spec)error('invalid-argument','bundle에는 request, plan, changes만 넣어요.');
    if(typeof text!=='string'||!text.trim()||Buffer.byteLength(text)>spec[2])error('invalid-argument',`bundle.${key}(${spec[0]})를 확인해 주세요.`);
    return [key,text];
  }));
}
const bytes=(data,max,what)=>{if(typeof data!=='string'||data.length>Math.ceil(max*4/3)+16)error('invalid-argument',`${what}이 너무 커요.`);const b=Buffer.from(data.replace(/^data:[^,]*,/,''),'base64');if(!b.length||b.length>max)error('invalid-argument',`${what}을 확인해 주세요.`);return b;};

export async function submitDeck(db,projectId,uid,input,{bucket,recipient,runner=false}){
  if(!str(input?.title,120))error('invalid-argument','title(120자 이내)을 적어 주세요.');
  const ext=DECK_TYPES[input.type];if(!ext)error('invalid-argument','PPTX, PDF, DOCX, HWPX 또는 Markdown 파일을 올려 주세요.');
  const file=bytes(input.data,20*1024*1024,'발표 파일');
  const slides=input.slides??[];if(!Array.isArray(slides)||slides.length>40)error('invalid-argument','slides(장마다 PNG 미리보기)는 40장까지예요.');
  const ref=db.doc(`tmgo_projects/${projectId}`),request=input.request;
  const checkRequest=project=>{
    joined(project,uid);
    if(request!=null&&(typeof request!=='string'||!/^[a-f0-9]{24}$/.test(request)||project.deckRequests?.[request]?.uid!==uid))error('failed-precondition','내 발표 자료 요청을 확인해 주세요.');
    const job=project.deckRequests?.[request],assigned=job?.recipient;
    if(['record','fix'].includes(job?.kind))error('failed-precondition','문서 요청이 아니에요.');
    if(runner&&!job?.runner)error('permission-denied','자동 실행 요청을 확인해 주세요.');
    if(job?.runner&&(!job.run||job.run.id!==input.run||job.run.until<=Date.now()))error('failed-precondition','실행 중인 자동 요청을 다시 확인해 주세요.');
    if(assigned&&assigned!==recipient)error('permission-denied','이 요청에 선택한 AI 연결에서 결과를 올려 주세요.');
  };
  const project=(await ref.get()).data();checkRequest(project);
  const kind=request?project.deckRequests[request].kind||'ppt':['docx','md','hwpx'].includes(ext)?'report':'ppt';
  if(!(kind==='report'?['hwpx','docx','pdf','md']:['pptx','pdf']).includes(ext))error('invalid-argument','요청한 문서 종류에 맞는 파일을 올려 주세요.');
  // 돌려받을 형식 (deck-brief.mjs): a request that named a format takes only that; a PPT's slides are counted against the range asked.
  const queued=request?project.deckRequests[request]:null,asked=queued?.brief?.slides||null;
  checkFormat(queued,ext);
  const slideCount=queued?.brief?.format||ext==='pptx'?
    await inspectDeckFile(file,ext,{strict:!!queued?.brief?.format,countPages:kind==='ppt'&&!!asked}):null;
  const pngs=slides.map((s,i)=>bytes(s,1.5*1024*1024,`${i+1}번째 미리보기`));
  // A PPTX can come with a PDF of itself so the team reads it in the service (2026-11-22, user: "PPTX도 보이게").
  const previewPdf=input.previewPdf==null?null:bytes(input.previewPdf,20*1024*1024,'PDF 미리보기');
  if(previewPdf&&previewPdf.subarray(0,5).toString()!=='%PDF-')error('invalid-argument','PDF 미리보기를 확인해 주세요.');
  // 발표 대본 (deck-brief.mjs script): the spoken script as Markdown, kept beside the file.
  if(input.script!=null&&(typeof input.script!=='string'||!input.script.trim()||input.script.length>60000))error('invalid-argument','script(발표 대본)는 60,000자 이내의 Markdown이에요.');
  const script=input.script?.trim()||null,bundle=bundleOf(input.bundle);
  if(!bucket)error('failed-precondition','지금은 파일을 받을 수 없어요.');
  const id=randomBytes(8).toString('hex'),base=`projects/${projectId}/files/ai-${uid}/deck-${id}`,name=`${input.title.trim().slice(0,80)}.${ext}`;
  const previews=pngs.map((_,i)=>`${base}-${i+1}.png`),path=`${base}.${ext}`,kept=Object.fromEntries(Object.keys(bundle).map(k=>[k,`${base}-${BUNDLE_FILES[k][0]}`]));
  try{
    await bucket.file(path).save(file,{contentType:input.type,resumable:false});
    for(const [i,png] of pngs.entries())await bucket.file(previews[i]).save(png,{contentType:'image/png',resumable:false});
    if(previewPdf)await bucket.file(`${base}-preview.pdf`).save(previewPdf,{contentType:'application/pdf',resumable:false});
    if(script)await bucket.file(`${base}-script.md`).save(Buffer.from(script),{contentType:'text/markdown; charset=utf-8',resumable:false});
    for(const [k,p] of Object.entries(kept))await bucket.file(p).save(Buffer.from(bundle[k]),{contentType:BUNDLE_FILES[k][1],resumable:false});
    const now=Date.now();
    return await db.runTransaction(async tx=>{
      const project=(await tx.get(ref)).data();checkRequest(project);
      if(((await tx.get(db.doc(`tmgo_private/${uid}`))).data()?.aiDisabledProjects||[]).includes(projectId))error('permission-denied','이 프로젝트의 내 AI 접근이 꺼져 있어요.');
      const archive=ref.collection('deckResults'),from=queued?.from,parent=from?(await tx.get(archive.doc(from))).data()||project.decks?.[from]:null;
      if(from&&!parent)error('failed-precondition','이어서 작업한 결과물을 찾지 못했어요.');
      const branched=!!queued?.branch;
      const root=parent&&!branched?parent.root||from:null,version=parent&&!branched?Math.max(project.deckLines?.[root]||1,parent.version||1)+1:null;
      const line=parent?(branched?{branchedFrom:{id:from,title:parent.title,version:parent.version||1},...(parent.outlineId?{outlineId:parent.outlineId,outlineName:parent.outlineName}:{})}:{root,version,parent:from,...(parent.outlineId?{outlineId:parent.outlineId,outlineName:parent.outlineName}:{})}):{};
      const deck={...(queued?.outlineId?{outlineId:queued.outlineId,outlineName:queued.title}:{}),...line,...(kind==='report'?{kind}:{}),title:input.title.trim(),by:uid,agent:typeof input.agent==='string'?input.agent.slice(0,80):'',note:typeof input.note==='string'?input.note.slice(0,1000):'',createdAt:now,file:{path:`${base}.${ext}`,name,size:file.length,type:input.type},previews,...(previewPdf?{previewPdf:`${base}-preview.pdf`}:{}),...(script?{script:`${base}-script.md`}:{}),...(Object.keys(kept).length?{bundle:kept}:{}),...(queued?.brief?{brief:queued.brief}:{}),...(slideCount!=null?{slideCount}:{}),...(asked?{asked}:{})};
      const decks=Object.fromEntries(Object.entries({...project.decks,[id]:deck}).sort((a,b)=>b[1].createdAt-a[1].createdAt).slice(0,10));
      const requests={...project.deckRequests};if(request)delete requests[request];
      if(!project.deckArchiveReady)for(const [key,existing] of Object.entries(project.decks||{}))tx.set(archive.doc(key),existing);
      tx.set(archive.doc(id),deck);
      tx.update(ref,{decks,deckArchiveReady:true,...(request?{deckRequests:requests}:{}),...(root?{[`deckLines.${root}`]:version}:{}),workRevision:(project.workRevision||0)+1,updatedAt:now,...logged(project,uid,now,{type:'deck.submit',deckId:id,summary:deck.title.slice(0,120)})});
      return {deckId:id,previews:previews.length,slideCount,asked,...(version?{version}:{})};
    });
  }catch(err){await Promise.allSettled([path,...previews,`${base}-preview.pdf`,`${base}-script.md`,...Object.values(kept)].map(async p=>bucket.file(p).delete({ignoreNotFound:true})));throw err;}
}

import {dialogueView,mountDialogue} from './meetmap-view.mjs';
// "기록에서 노드" view of the idea map (test MVP, wiki/nodification-pipeline.md): paste or upload minutes, a chat log or an
// AI summary, run the nodification function, and look at the proposed judgments, their links, the discussion that changed
// them, the materials and what they would mean for the current map. Nothing here edits the map.
// The extractor answers with its trained label names; the screen shows the service's names (v8 draft, 2026-11-12).
const SHOWN={'불편':'해결할 문제','만들 것':'해결법','좋아지는 것':'기대효과','만들다 생긴 문제':'개발 중 이슈'},typeName=x=>SHOWN[x]||x;
const TYPES=['누구','불편','만들 것','기존과 다른 점','기능','작동 방식','기술','규칙','좋아지는 것','범위','확인 방법','확인 결과','만들다 생긴 문제'];
const COLOR={'누구':'#2f6fdd','불편':'#d64545','만들 것':'#1d8a55','기존과 다른 점':'#8a4fd6','기능':'#0f8b8d','작동 방식':'#5b6b7d','기술':'#b7791f','규칙':'#c2410c','좋아지는 것':'#16a34a','범위':'#7c3aed','확인 방법':'#0369a1','확인 결과':'#0e7490','만들다 생긴 문제':'#be123c','자료':'#64748b','고침':'#ca8a04','버림':'#6b7280','확정':'#15803d','찬성':'#15803d','반대':'#b91c1c','질문':'#2563eb','대상 사용자':'#2f6fdd','해결할 문제':'#d64545','해결법':'#1d8a55','기대효과':'#16a34a','화면과 흐름':'#24476b','데이터':'#7a5c22','처리 방식':'#5b6b7d','지킬 조건':'#c2410c','개발 중 이슈':'#be123c'};
const KINDS=[['minutes','회의록'],['chat','채팅 기록'],['summary','AI 요약본']];
// Gemini first and default: the fine-tuned Qwen still returns empty lists (wiki/nodification-pipeline.md).
// Qwen3.5-4B with the run-3 LoRA adapter (D235); the GPU server takes minutes to wake from zero.
// Gemini reads the record with the v8d criteria (functions/nodify-v8d.mjs) and is the default since 2026-11-14.
// Who organizes the record (2026-11-20, user: "모델 논의 지도도 빼고 기본값으로 할지, 자기가 연결된 MCP가 있으면 자기 모델로 정리해달라고
// 할지 정하게 하자"): the system (Gemini), or the person's own connected AI, which gets one line to paste and sends what it finds
// back as proposals for the team. 논의 지도 (meetmap) is no longer offered; old runs still open.
const ENGINES=[['gemini','시스템'],['mine','내 AI']];
// Organizing is finding what the team already decided in the record, not deciding anything new.
const minePrompt=(text,t)=>t('팀 회의 기록에서 팀이 이미 정한 것만 찾아 tmgo에 올려 줘. 새로 판단하거나 덧붙이지 말고, 기록에 정했다고 적힌 것만 골라 submit_work의 new_judgments(종류와 글)로 올리고 summary는 "회의 기록 정리"로 적어 줘. 정하지 못하고 남은 것은 claims의 questions로 올려 줘.')+'\n\n---\n'+text;
const STATE_LABEL={'제안':'제안','열림':'다시 이야기할 것','확정':'확정','바뀜':'바뀜','버림':'버림'};
const PROPOSAL={same:'맵에 같은 내용이 있어요',update:'맵의 내용을 고칠 수도 있어요',drop:'맵에서 뺄 수도 있어요',replace:'맵의 내용을 바꿀 수도 있어요',add:'맵에 새로 넣을 수 있어요','new-type':'맵에 맞는 칸이 아직 없어요'};
import {restore,TOKEN} from '../functions/anonymize.mjs';
// A run comes back masked (functions/anonymize.mjs): its judgments, talk and materials are shown with the originals put back;
// the record text stays masked so the found places still line up, and the source view puts the originals back after marking.
const unmask=run=>run&&run.anonymized?{...run,result:restore(run.result,run.anonymized)}:run;
import {pickable,resolvable,resolution,ROLE_OF,RUN_ID,editedLinks,locate} from '../functions/nodify-map.mjs';
// A card the team can check: a new judgment to add, or a fix to a node already there (checked from the start, so the team
// only confirms it).
const gone=n=>n.state==='버림'||n.state==='바뀜',takeable=(r,n)=>pickable(r,n.id)&&!gone(n)||resolvable(r,n.id);
const fixes=r=>r.nodes.filter(n=>resolvable(r,n.id)).map(n=>n.id);
// Only alternatives are asked (2026-11-19, user: "대안 관계 아닌거는 채택/제외도 묻지마 걍"): every other card the team can
// take is taken from the start and shows no buttons; a member of a 대안 set waits for the team's 채택 or 제외.
const inAlt=(r,id)=>(r.sets||[]).some(st=>st.kind==='alt'&&st.nodes.includes(id));
const settled=r=>r.nodes.filter(n=>takeable(r,n)&&!inAlt(r,n.id)).map(n=>n.id);
import {NODE_TYPES} from '../functions/project-types.mjs';
import {mountOpeningGraph,nodeCard,mapControls} from './workspace-graph.mjs';
import {mountDocumentWriters,focusWriting} from './document-writer.mjs';
import {pickNotionPage,notionAvailable} from './notion.mjs';
import {renderMarkdown} from './markdown-preview.mjs';
const store=new Map();
// In the meeting wrap-up (pick:true), checked judgments are previewed on the map and saved when the meeting finishes (D234).
// Edited texts (s.edits) replace what was found, in the preview and in what the meeting saves.
export const nodifyPicks=projectId=>{const s=store.get(projectId);if(!s?.run||!s.picks?.length)return null;const edits=Object.fromEntries(Object.entries(s.edits||{}).filter(([id])=>s.picks.includes(id)));
  const anchors=Object.fromEntries(Object.entries(s.anchors||{}).filter(([c])=>(s.run.result.clusters||[]).some(x=>x.id===c)));
  return {runId:s.run.id,picks:s.picks,edits,anchors,links:{add:(s.linkEdits?.add||[]).filter(([a,b])=>s.picks.includes(b)&&(!RUN_ID.test(a)||s.picks.includes(a))),remove:s.linkEdits?.remove||[]},followUps:(s.follows||[]).filter(id=>s.picks.includes(id)),plans:[],result:{...s.run.result,nodes:s.run.result.nodes.map(n=>edits[n.id]?{...n,text:edits[n.id]}:n)}};};
export const clearNodifyPicks=projectId=>{const s=store.get(projectId);if(s){s.picks=[];s.follows=[];s.plans=[];}};

// Waking the GPU server ahead of a run: one knock when the record step opens and when someone works on the record (typing,
// a file, the meeting document), at most once every 90 s per project; nothing on a timer, so an idle page wakes nothing.
const lastWake=new Map();
const wakeServer=(call,projectId,engine)=>{if(engine!=='qwen'||Date.now()-(lastWake.get(projectId)||0)<90000)return;lastWake.set(projectId,Date.now());call('nodify.wake',{projectId}).catch(()=>{});};
export function mountNodify(host,{call,projectId,t,esc,icon,pick=false,notes=null,baseMap=null,stage='record',mine=false,scope}){
  // The workspace may run its mount hook again on the same host; listeners must be attached once or a click toggles twice.
  if(host.nodifyMounted)return;host.nodifyMounted=true;
  // Remembered per meeting, not per project (2026-11-22, user: "다음 회의 시작했을 때 이전 회의에서 정리한게 그대로 남아서 중복").
  const key=scope||projectId,s=store.get(key)||{kind:'minutes',engine:'gemini',title:'',text:'',run:null,runs:null,busy:false,error:'',tab:'graph'};store.set(key,s);s.host=host;s.notes=notes;s.baseMap=baseMap;s.mine=mine;if(s.engine==='meetmap'||!mine&&s.engine==='mine')s.engine='gemini';
  // A re-render remounts into a new host; a run that finishes afterwards paints the newest one.
  // stage: the meeting wrap-up shows the record (record) and the 다시 이야기할 것 (follow) as separate steps.
  s.pick=pick;s.stage=stage;const picked=()=>host.dispatchEvent(new CustomEvent('nodify-picks',{bubbles:true}));
  // Answering a card answers the cards under it too (its links, all the way down), as checking a root did before (2026-11-15).
  const decide=(id,choice)=>{const r=s.run.result,links=editedLinks(r,s.linkEdits||{}),ids=[id],c=s.decisions?.[id]===choice?undefined:choice;
    for(let i=0;i<ids.length;i++)for(const l of links)if(l.from===ids[i]&&!ids.includes(l.to)){const n=r.nodes.find(x=>x.id===l.to);if(n&&takeable(r,n))ids.push(l.to);}
    s.decisions={...s.decisions};for(const x of ids)s.decisions[x]=c;
    // A set of alternatives is answered member by member: one, several or none can be taken (2026-11-18, user: "묶음마다
    // 고르게 하고", "서로 동시에 될 수도 있는 경우가 있잖아"). 계획 is gone (2026-11-18, user: "계획 없애").
    const touched=ids;
    s.picks=(s.picks||[]).filter(x=>!touched.includes(x));s.follows=(s.follows||[]).filter(x=>!touched.includes(x));s.plans=(s.plans||[]).filter(x=>!touched.includes(x));if(c==='adopt')s.picks.push(...ids);};
  const keepScroll=()=>{const map=s.host.querySelector('[data-nodify-map]');if(map&&s.view){s.view.left=map.scrollLeft;s.view.top=map.scrollTop;}};
  // Editing a found judgment: its text turns into the block editor in place; leaving the card saves, Esc puts it back.
  const startEdit=p=>{const id=p.dataset.nodifyText,card=p.closest('.cloud-map-node'),before=s.edits?.[id]??s.run.result.nodes.find(n=>n.id===id)?.text??'';card.classList.add('is-editing-card');
    const area=document.createElement('textarea');area.dataset.nodifyEditArea=id;area.maxLength=4000;area.setAttribute('aria-label',t('글 고치기'));area.value=before;p.replaceWith(area);const writer=mountDocumentWriters(card,{t,esc,icon,selector:'textarea[data-nodify-edit-area]'});if(area.documentWriter?.focusText)area.documentWriter.focusText(Number.MAX_SAFE_INTEGER);else focusWriting(area);
    let ended=false;const end=keep=>{if(ended)return;ended=true;const text=area.value.trim();writer?.dispose();card.removeEventListener('focusout',out);
      if(keep&&text&&text!==before){s.edits={...s.edits,[id]:text.slice(0,4000)};}keepScroll();render();if(keep&&text!==before&&s.picks?.includes(id))picked();};
    const out=e=>{if(!card.contains(e.relatedTarget))setTimeout(()=>{if(!card.contains(card.ownerDocument.activeElement))end(true);},0);};
    card.addEventListener('focusout',out);card.addEventListener('keydown',k=>{if(k.key==='Escape'){k.preventDefault();end(false);}});};
  const render=()=>{const h=s.host;s.writers?.dispose();h.innerHTML=view(s,{t,esc,icon});s.writers=h.querySelector('textarea[name=nodify-text]')?mountDocumentWriters(h,{t,esc,icon,selector:'textarea[name=nodify-text]'}):null;const root=s.run&&s.tab==='graph'&&h.querySelector('[data-nodify-map]');if(root){if(s.layoutFor!==s.run.id){s.layoutFor=s.run.id;s.positions={};s.view={};}
      // Redraws (a pick also redraws the wrap-up map above) keep the cards where they were: same layout, zoom and scroll,
      // and no jump to the card that was just clicked.
      delete s.view.focusId;delete s.view.revealId;mountOpeningGraph(root,s.model,s.positions,s.view);
}mountDialogue(h,s);placePills(h,true);h.ownerDocument?.fonts?.ready.then(()=>placePills(h,true));};
  const addText=(text,title)=>{s.text=((s.text.trim()?s.text.trim()+'\n\n':'')+text).slice(0,30000);if(!s.title&&title)s.title=title;};
  const readFile=async f=>{addText(await f.text());if(!s.title)s.title=f.name.replace(/\.[^.]+$/,'');render();toast(host.ownerDocument,t('{name} 파일을 가져왔어요.',{name:f.name}),'done',icon('check'));};
  host.addEventListener('dragover',e=>{const box=e.target.closest?.('[data-nodify-drop]');if(!box||![...(e.dataTransfer?.types||[])].includes('Files'))return;e.preventDefault();box.classList.add('is-dropping');},true);
  host.addEventListener('dragleave',e=>{const box=e.target.closest?.('[data-nodify-drop]');if(box&&!box.contains(e.relatedTarget))box.classList.remove('is-dropping');});
  host.addEventListener('drop',e=>{const box=e.target.closest?.('[data-nodify-drop]'),f=e.dataTransfer?.files?.[0];if(!box||!f)return;e.preventDefault();e.stopPropagation();box.classList.remove('is-dropping');void readFile(f);},true);
  host.addEventListener('input',e=>{if(e.target.name==='nodify-text'){s.text=e.target.value;busyWith();const c=host.querySelector('[data-nodify-count]');if(c)c.textContent=`${s.text.length.toLocaleString()} / 30,000`;}if(e.target.name==='nodify-title')s.title=e.target.value;const go=host.querySelector('[data-nodify="run"]');if(go)go.disabled=s.busy||!s.text.trim();const mine=host.querySelector('[data-handoff="record"]');if(mine){mine.dataset.value=minePrompt(s.text,t);mine.disabled=!s.text.trim();}});
  host.addEventListener('change',async e=>{
    if(e.target.name==='nodify-kind')s.kind=e.target.value;
    if(e.target.name==='nodify-engine'){s.engine=e.target.value;busyWith();}
    if(e.target.dataset.nodifyPick){const id=e.target.dataset.nodifyPick;s.picks=e.target.checked?[...new Set([...(s.picks||[]),id])]:(s.picks||[]).filter(x=>x!==id);if(!e.target.checked)s.follows=(s.follows||[]).filter(x=>x!==id);keepScroll();render();picked();return;}
    // 후속 논의로 담기: the judgment also goes on the map (a follow-up needs a node), and the meeting opens a follow-up on it.
    if(e.target.dataset.nodifyFollow){const id=e.target.dataset.nodifyFollow;s.follows=e.target.checked?[...new Set([...(s.follows||[]),id])]:(s.follows||[]).filter(x=>x!==id);if(e.target.checked)s.picks=[...new Set([...(s.picks||[]),id])];s.decisions={...s.decisions,[id]:e.target.checked?'hold':'adopt'};keepScroll();render();picked();return;}
    if(e.target.name==='nodify-file'&&e.target.files?.[0]){busyWith();await readFile(e.target.files[0]);}
  });
  host.addEventListener('click',e=>{const b=e.target.closest('[data-dialogue]');if(!b)return;
    if(b.dataset.dialogue==='topic'){s.dialogueTopic=b.dataset.id;s.dialoguePositions={};render();}
    if(b.dataset.dialogue==='align'){s.dialoguePositions={};render();}});
  // 채택, 보류, 제외 on each card (D241): adopted and held cards go on the map, held ones also open a 후속 논의.
  host.addEventListener('click',e=>{const b=e.target.closest('[data-nodify-decide]');if(!b||s.busy)return;e.stopPropagation();decide(b.dataset.id,b.dataset.nodifyDecide);keepScroll();render();picked();},true);
  // The map captures the pointer on a card (to drag it), so the click lands on the card itself: remember what was pressed.
  host.addEventListener('pointerdown',e=>{s.down={el:e.target,at:Date.now()};},true);
  host.addEventListener('click',async e=>{
    const card=e.target.closest?.('[data-cloud-node]'),hit=card===e.target&&s.down&&Date.now()-s.down.at<1500&&card.contains(s.down.el)?s.down.el:e.target;
    if(s.more&&!e.target.closest('.nodify-split')){s.more=false;render();}
    if(hit.closest('.is-editing-card'))return;
    const ln=e.target.closest('[data-nodify="link-node"]');if(ln&&s.linking){keepScroll();const from=ln.dataset.id,to=s.linking,c=(s.run.result.clusters||[]).find(x=>x.top===to);s.linking=null;s.linkEdits??={add:[],remove:[]};
      // A card hangs under one node (the idea map is a tree): its other upper links and its group's map anchor go.
      s.linkEdits.add=s.linkEdits.add.filter(([,b])=>b!==to);for(const l of s.run.result.links)if(l.to===to&&l.from!==from&&!s.linkEdits.remove.some(([a,b])=>a===l.from&&b===to))s.linkEdits.remove.push([l.from,to]);
      if(c&&RUN_ID.test(from))s.anchors={...s.anchors,[c.id]:null};
      if(!RUN_ID.test(from)&&c){s.anchors={...s.anchors,[c.id]:from};s.follow=c.id;}
      else{s.linkEdits.remove=s.linkEdits.remove.filter(([a,b])=>!(a===from&&b===to));if(!s.run.result.links.some(l=>l.from===from&&l.to===to))s.linkEdits.add=[...s.linkEdits.add.filter(([a,b])=>!(a===from&&b===to)),[from,to]];}
      s.positions={};render();if(s.picks?.length)picked();return;}
    const body=hit.closest('[data-nodify-text]');if(body&&body.closest('[data-nodify-node]')){startEdit(body);return;}
    const g=e.target.closest('[data-nodify="group"]');if(g){keepScroll();s.root=g.dataset.root;s.cluster=null;s.picking=null;s.positions={};render();return;}
    const an=e.target.closest('[data-nodify="anchor"],[data-nodify="anchor-node"]');if(an){keepScroll();s.picking=null;s.anchors={...s.anchors,[s.cluster]:an.dataset.id||null};s.follow=s.cluster;s.positions={};render();if(s.picks?.length)picked();return;}
    const all=e.target.closest('[data-nodify="pick-all"]');if(all){const r=s.run.result,ids=r.nodes.filter(n=>takeable(r,n)).map(n=>n.id);
      s.picks=all.dataset.on==='1'?ids:[];if(!s.picks.length)s.follows=[];keepScroll();render();picked();return;}
    const ap=e.target.closest('[data-nodify="anchor-pick"]');if(ap){keepScroll();const c=ap.dataset.cluster||s.cluster;s.cluster=c;s.picking=s.picking===c?null:c;render();return;}
    // Connecting a card to any node above it (a found card or a map node), and taking a link away (2026-11-13).
    const ls=e.target.closest('[data-nodify="link-start"]');if(ls){keepScroll();s.linking=s.linking===ls.dataset.id?null:ls.dataset.id;s.picking=null;render();return;}
    const un=e.target.closest('[data-nodify="unlink"]');if(un){keepScroll();const {from,to}=un.dataset,c=(s.run.result.clusters||[]).find(x=>x.top===to);s.linkEdits??={add:[],remove:[]};
      if(c&&s.anchors[c.id]===from)s.anchors={...s.anchors,[c.id]:null};
      else if(s.linkEdits.add.some(([a,b])=>a===from&&b===to))s.linkEdits.add=s.linkEdits.add.filter(([a,b])=>!(a===from&&b===to));
      else s.linkEdits.remove=[...s.linkEdits.remove,[from,to]];
      s.positions={};render();if(s.picks?.length)picked();return;}
    // Opening a discussion makes the card taller: lay the map out again so it does not cover the card under it.
    const talk=e.target.closest('[data-nodify="talk"]');
    if(talk){const id=talk.dataset.id;if(!(s.talk instanceof Set))s.talk=new Set();s.talk.has(id)?s.talk.delete(id):s.talk.add(id);keepScroll();s.positions={};render();return;}
    
    const b=e.target.closest('[data-nodify]');if(!b)return;const a=b.dataset.nodify;
    if(a==='align'){keepScroll();s.positions={};render();return;}
    // 정리하기: switch to the result at once (a grey, loading map) and show judgments as the server finds them.
    if(a==='run'){s.dialoguePositions={};s.dialogueView={};if(s.busy||!s.text.trim())return;s.busy=true;s.error='';s.picks=[];s.follows=[];s.decisions={};s.tab=s.engine==='meetmap'?'dialogue':'graph';
      const runId=[...crypto.getRandomValues(new Uint8Array(12))].map(b=>b.toString(16).padStart(2,'0')).join('');
      s.edits={};s.anchors={};s.linkEdits={add:[],remove:[]};s.linking=null;s.cluster=null;s.run={id:runId,pending:true,title:s.title,kind:s.kind,engine:s.engine,text:s.text,result:{...(s.engine==='meetmap'?{dialogueMap:{nodes:[],links:[],topics:[],turns:[]}}:{}),nodes:[],links:[],discussion:[],materials:[],followUps:[],proposals:[],stats:{seconds:0,mapNodes:0}}};s.shown=new Set();render();
      const poll=async()=>{if(s.run?.id!==runId||!s.run.pending)return;try{const got=(await call('nodify.get',{projectId,runId})).run;const nodes=restore(got.partial?.nodes||[],got.anonymized);
          if(s.run?.id===runId&&s.run.pending&&got.partial?.dialogueMap&&s.tab==='dialogue'){s.run.result.dialogueMap=got.partial.dialogueMap;render();}else if(s.run?.id===runId&&s.run.pending&&got.partial?.dialogueMap)s.run.result.dialogueMap=got.partial.dialogueMap;
          if(s.run?.id===runId&&s.run.pending&&nodes.length>s.run.result.nodes.length){s.run.result.nodes=nodes.map(n=>({...n,state:'제안'}));render();}}catch{}
        if(s.run?.id===runId&&s.run.pending)setTimeout(poll,1000);};
      setTimeout(poll,1500);
      try{const done=(await call('nodify.run',{projectId,runId,text:s.text,kind:s.kind,engine:s.engine,title:s.title})).run;if(s.run?.id===runId){s.run=unmask(done);s.tab='graph';s.shown=new Set(done.result.nodes.map(n=>n.id));s.decisions={};s.picks=[];s.follows=[];for(const id of fixes(done.result))decide(id,'adopt');for(const id of settled(done.result)){s.decisions[id]='adopt';if(!s.picks.includes(id))s.picks.push(id);}if(s.picks.length)picked();}}
      catch(err){if(s.run?.id===runId){s.run=null;s.error=err?.message||t('찾지 못했어요.');}}
      s.busy=false;render();return;}
    if(a==='open'){s.busy=true;render();try{s.run=unmask((await call('nodify.get',{projectId,runId:b.dataset.id})).run);s.tab='graph';s.decisions={};s.picks=[];s.follows=[];for(const id of fixes(s.run.result))decide(id,'adopt');for(const id of settled(s.run.result)){s.decisions[id]='adopt';if(!s.picks.includes(id))s.picks.push(id);}if(s.picks.length)picked();}catch(err){s.error=err?.message||'';}s.busy=false;render();return;}
    // Going back while a run is still working cancels it: the server stops at its next step and saves nothing.
    if(a==='new'){if(s.run?.pending){call('nodify.cancel',{projectId,runId:s.run.id}).catch(()=>{});s.busy=false;}s.run=null;const had=s.picks?.length;s.picks=[];render();if(had)picked();return;}
    if(a==='tab'){if(s.tab===b.dataset.id)return;s.tab=b.dataset.id;b.parentElement.querySelectorAll('[role=tab]').forEach(x=>x.setAttribute('aria-checked',String(x===b)));placePills(s.host);setTimeout(render,240);return;}
    // 회의 문서 가져오기: the text the team wrote in this meeting's document, added after what is already in the box.
    if(a==='notes'){busyWith();const text=String(s.notes?.()||'').trim();if(!text){toast(host.ownerDocument,t('회의 문서에 적은 글이 없어요.'),'empty',icon('info'));return;}s.text=(s.text.trim()?s.text.trim()+'\n\n':'')+text;if(!s.title)s.title=t('회의 문서');s.kind='minutes';render();toast(host.ownerDocument,t('회의 문서를 가져왔어요.'),'done',icon('check'));return;}
    if(a==='more'){s.more=!s.more;render();return;}
    if(a==='notion'){busyWith();s.more=false;render();if(!notionAvailable()){toast(host.ownerDocument,t('설정에서 노션을 먼저 연결해 주세요.'),'empty',icon('info'));return;}
      const page=await pickNotionPage({t,esc,icon});if(!page?.markdown?.trim())return;addText(page.markdown.replace(/\n{3,}/g,'\n\n').trim(),page.title);render();toast(host.ownerDocument,t('노션 글을 가져왔어요.'),'done',icon('check'));return;}
    if(a==='engine'){s.engine=b.dataset.id;render();return;}
    if(a==='kind'){s[a]=b.dataset.id;b.parentElement.querySelectorAll('[role=radio]').forEach(x=>x.setAttribute('aria-checked',String(x===b)));placePills(s.host);
      return;}
    if(a==='focus'){s.host.querySelector(`[data-cloud-node="${CSS.escape(b.dataset.id)}"]`)?.scrollIntoView({block:'center',inline:'center',behavior:'smooth'});}
  });
  render();if(!s.run&&s.stage==='record')wakeServer(call,projectId,s.engine);
  const busyWith=()=>{if(!s.run)wakeServer(call,projectId,s.engine);};
  host.addEventListener('focusin',e=>{if(e.target.closest?.('[data-nodify-drop]'))busyWith();});
}

// A short note at the bottom of the screen that leaves on its own (import done, nothing to import).
function toast(doc,text,kind='done',mark=''){doc.querySelector('.nodify-toast')?.remove();const el=doc.createElement('div');el.className=`nodify-toast is-${kind}`;el.setAttribute('role','status');el.innerHTML=mark;el.append(doc.createTextNode(text));doc.body.append(el);setTimeout(()=>{el.classList.add('is-leaving');setTimeout(()=>el.remove(),250);},2400);}

// The discussion rows (and materials) on one found judgment, folded under a line at the bottom of its card (2026-11-12, user:
// a separate panel under the map was messy). A row that only repeats the card's words shows its action alone.
function talkList(n,rows,mats,{t,esc}){const same=d=>d.text.replace(/\s+/g,' ').trim()===n.text.replace(/\s+/g,' ').trim();
  return `<ul class="nodify-card-talk">${rows.map(d=>`<li><b>${esc(t(d.action))}</b>${same(d)?'':` ${esc(d.text)}`}</li>`).join('')}${mats.map(m=>`<li><b>${t('자료')}</b> ${esc(m.text)}</li>`).join('')}</ul>`;}

function placePills(root,instant=false){for(const g of root.querySelectorAll('.nodify-toggle')){const on=g.querySelector('[aria-checked="true"]'),pill=g.querySelector('.nodify-toggle-pill');if(!on||!pill)continue;if(instant)pill.style.transition='none';pill.style.width=on.offsetWidth+'px';pill.style.transform=`translateX(${on.offsetLeft}px)`;if(instant){void pill.offsetWidth;pill.style.transition='';}}}

function view(s,{t,esc,icon}){
  // A sliding pill marks the chosen option; switching moves it instead of redrawing the form (placePills).
  const toggle=(label,action,items,current)=>`<div class="nodify-row"><span class="nodify-label" id="nodify-${action}">${t(label)}</span><div class="nodify-toggle" role="radiogroup" aria-labelledby="nodify-${action}"><span class="nodify-toggle-pill" aria-hidden="true"></span>${items.map(([id,l])=>`<button type="button" role="radio" aria-checked="${current===id}" data-nodify="${action}" data-id="${id}">${t(l)}</button>`).join('')}</div></div>`;
  const form=`<form class="nodify-form" onsubmit="return false">
    <label class="nodify-field"><span class="nodify-label">${t('제목 (선택)')}</span><input name="nodify-title" maxlength="80" value="${esc(s.title)}" placeholder="${t('예: 10월 11일 주제 회의')}"></label>
    ${s.mine?toggle('정리','engine',ENGINES,s.engine):''}
    <div class="nodify-text" data-nodify-drop><div class="nodify-text-head"><span class="nodify-label">${t('글')}</span><div class="nodify-sources">${s.notes?`<button type="button" class="nodify-source" data-nodify="notes">${icon('edit')} ${t('회의 문서 가져오기')}</button>`:''}<div class="nodify-split"><label class="nodify-source">${icon('file')} ${t('파일 올리기')}<input type="file" name="nodify-file" accept=".txt,.md,.markdown,.csv,.vtt,.srt,text/plain"></label><button type="button" class="nodify-source nodify-caret" data-nodify="more" aria-haspopup="menu" aria-expanded="${!!s.more}" aria-label="${t('다른 곳에서 가져오기')}">${icon('down')}</button>${s.more?`<div class="nodify-menu" role="menu"><button type="button" role="menuitem" data-nodify="notion">${icon('notion')} ${t('노션에서 가져오기')}</button></div>`:''}</div></div></div><textarea name="nodify-text" rows="12" maxlength="30000" aria-label="${t('글')}" placeholder="${t('회의록, 채팅, AI 요약을 붙여 넣어 주세요.')}">${esc(s.text)}</textarea></div>
    <div class="nodify-form-actions"><span data-nodify-count>${s.text.length.toLocaleString()} / 30,000</span>${s.mine&&s.engine==='mine'?`<button type="button" class="primary" data-workspace-action="copy-code" data-handoff="record" data-value="${esc(minePrompt(s.text,t))}" ${!s.text.trim()?'disabled':''}>${icon('spark')} ${t('내 AI에게 맡길 글 복사')}</button>`:`<button type="button" class="primary" data-nodify="run" ${s.busy||!s.text.trim()?'disabled':''}>${s.busy?t('정리하는 중…'):t('정리하기')}</button>`}</div>
    ${s.error?`<p class="nodify-error" role="alert">${esc(s.error)}</p>`:''}
  </form>`;
  if(s.stage==='follow')return `<div class="nodify nodify-follow-step">${followStep(s,{t,esc,icon})}</div>`;
  return `<div class="nodify">${s.run?result(s,{t,esc,icon}):`<div class="nodify-start">${form}</div>`}</div>`;
}

// The record as Markdown with the found spans highlighted (2026-11-12): marks go in as private-use markers before the Markdown
// is rendered (it escapes raw HTML) and become <mark> after. A span is cut at line ends so a mark never crosses a block, and
// one that starts on a list, quote or heading marker starts after it.
export function markedSource(text,spans,open,label){
  const OPEN='\uE000',SHUT='\uE002',END='\uE001',ins=[];let at=0;
  for(const [i,sp] of spans.entries()){if(sp.start<at)continue;at=sp.end;
    let first=true;for(let a=sp.start;a<sp.end;){const nl=text.indexOf('\n',a),b=nl<0||nl>=sp.end?sp.end:nl;
      const lineStart=text.lastIndexOf('\n',a-1)+1,marker=text.slice(lineStart).match(/^\s*(?:#{1,6}\s+|>\s*|[-*+]\s+|\d+[.)]\s+)/)?.[0].length||0,from=Math.max(a,lineStart+marker);
      if(from<b){ins.push([from,`${OPEN}${i}${first?'L':''}${END}`],[b,SHUT]);first=false;}a=b+1;}}
  ins.sort((x,y)=>x[0]-y[0]||(x[1]===SHUT?-1:1));let out='',pos=0;for(const [p,m] of ins){out+=text.slice(pos,p)+m;pos=p;}out+=text.slice(pos);
  return renderMarkdown(out).replace(new RegExp(`${OPEN}(\\d+)(L?)${END}`,'g'),(_,i,l)=>open(spans[i])+(l?label(spans[i]):'')).replaceAll(SHUT,'</mark>');
}
// The record with what was found marked in it: the wrap-up's 원문 tab and the 기록 tab's original (2026-11-13).
// focus: places of one map node (sourceRanges) drawn stronger, with what overlaps them left unmarked so they are never skipped.
export function sourceView(run,{t,esc,focus=null}){
  const r=run.result||{nodes:[],discussion:[],materials:[]},hit=sp=>focus?.some(f=>f.start===sp.start&&f.end===sp.end),over=sp=>focus?.some(f=>sp.start<f.end&&f.start<sp.end);
  const found=[...(r.dialogueMap&&!r.nodes.length?r.dialogueMap.nodes.map(n=>({...n,label:({Question:'질문',Position:'아이디어',Pro:'찬성',Con:'반대'})[n.tag]})):[]),...r.nodes.flatMap(n=>(n.sourceSpans||[n]).map(sp=>({...sp,label:n.type}))),...(r.discussion||[]).map(d=>({...d,label:d.action})),...(r.materials||[]).map(m=>({...m,label:'자료'}))];
  const spans=[...found.filter(sp=>!over(sp)),...(focus||[])].sort((a,b)=>a.start-b.start);
  const map=run.anonymized||{},html=`<div class="nodify-text-view"><p class="nodify-legend">${['정한 것: 종류 이름', '말: 찬성, 반대, 질문, 고침, 버림, 확정', '자료'].map(x=>`<span>${t(x)}</span>`).join('')}</p><div class="markdown-body">${markedSource(run.text,spans,sp=>`<mark style="--c:${COLOR[sp.label]||'#2f6fdd'}"${hit(sp)?' class="is-source-focus"':''} title="${esc(t(typeName(sp.label)))}">`,sp=>`<sup>${esc(t(typeName(sp.label)))}</sup>`)}</div></div>`;
  // The n-th place of a token shows what was written there (anonymizedForms), else the full name.
  const forms=run.anonymizedForms||{},at={};
  return Object.keys(map).length?html.replace(TOKEN,k=>{const i=at[k]=(at[k]??-1)+1,v=forms[k]?.[i]??map[k];return v?esc(v):k;}):html;
}
// Where a map node came from in its record (원문 보기, 2026-11-18): the run's judgment whose text the node was added with
// (whitespace aside; the run is masked, the node holds the originals), then each of its places — a grouped judgment has one
// per member. A place without offsets is found from its quote (exactly, then ignoring whitespace). [] when nothing matches,
// e.g. a text the team edited before adding it.
export function sourceRanges(run,content){
  const same=x=>String(x||'').replace(/\s+/g,' ').trim(),nodes=run.result?.nodes||[],shown=run.anonymized?restore(nodes,run.anonymized):nodes;
  const i=shown.findIndex(n=>same(n.text)===same(content)),n=nodes[i];if(!n||!same(content))return [];
  return (n.blocks||n.sourceSpans||[n]).flatMap(b=>{const f=Number.isInteger(b.start)&&b.end>b.start?b:locate(run.text||'',b.quote??b.text);return f?[{start:f.start,end:f.end,label:n.type}]:[];}).sort((a,b)=>a.start-b.start).filter((f,j,all)=>!j||f.start>=all[j-1].end);
}
// 다시 이야기할 것 as its own wrap-up step: each open judgment drawn as its map card (type color and icon) with the objection or
// question still open on it beside it; checking the card puts it on the map with a 후속 논의 badge (preview in the next step).
function followStep(s,{t,esc,icon}){
  const r=s.run?.result,N=Object.fromEntries((r?.nodes||[]).map(n=>[n.id,n])),found=s.run&&!s.run.pending?r.followUps||[]:[],list=s.run&&!s.run.pending?[...found,...(s.follows||[]).filter(id=>!found.some(f=>f.node===id)).map(node=>({node}))]:[];
  if(!list.length)return `<p class="nodify-follow-empty">${t(s.run?.pending?'회의 기록을 정리하는 중이에요.':s.run?'반대나 질문이 남은 채 끝난 내용이 없어요.':'회의 기록을 정리하지 않았어요. 앞 단계에서 기록을 넣으면 여기서 남은 것을 골라요.')}</p>`;
  return `<p class="nodify-note">${t('체크한 노드는 맵에 들어가고, 후속 논의로 다음에 준비할 주제가 돼요.')}</p><ul class="follow-pairs">${list.map(f=>{
    const n=N[f.node],d=r.discussion.find(x=>x.id===f.from),role=ROLE_OF[n.type]?.[0],c=NODE_TYPES.nodes[role]?.colors||{},can=s.pick&&pickable(r,f.node)&&role,on=!!s.follows?.includes(f.node);
    const card=`<span class="follow-node-head">${role?icon(NODE_TYPES.nodes[role].icon):''}<b>${esc(t(typeName(n.type)))}</b>${can?`<input type="checkbox" data-nodify-follow="${esc(f.node)}" ${on?'checked':''} aria-label="${esc(t('후속 논의로 담기'))}">`:''}</span><span class="follow-node-text">${esc(s.edits?.[n.id]??n.text)}</span>`;
    return `<li class="follow-pair${on?' is-on':''}">${can?`<label class="follow-node" style="--node-head:${c.head||'#eef0f4'};--node-ink:${c.ink||'#1f2940'};--node-line:${c.line||'#d5d9e0'}">${card}</label>`:`<div class="follow-node" style="--node-head:${c.head||'#eef0f4'};--node-ink:${c.ink||'#1f2940'};--node-line:${c.line||'#d5d9e0'}">${card}</div>`}<span class="follow-link" aria-hidden="true"></span>${d?`<div class="follow-talk" style="--c:${COLOR[d.action]}"><b>${t(d.action)}</b><span>${esc(d.text)}</span></div>`:''}</li>`;}).join('')}</ul>`;
}
function result(s,{t,esc,icon}){
  const r=s.run.result,nodes=r.nodes,N=Object.fromEntries(nodes.map(n=>[n.id,n]));
  // Header: what was read and how long it took; 노드/원문 as a sliding toggle; starting over is a small text button.
  const head=`<button type="button" class="nodify-again" data-nodify="new">${icon('back')} ${t('다른 글로 찾기')}</button><header class="nodify-head"><div class="nodify-head-title"><h3>${esc(s.run.title||t(KINDS.find(k=>k[0]===s.run.kind)?.[1]||''))}</h3><p>${s.run.pending?t('생각하는 중…'):t('{count}초간 생각함',{count:r.stats.seconds})}</p></div>
    <div class="nodify-head-side"><div class="nodify-toggle" role="tablist" aria-label="${t('보기')}"><span class="nodify-toggle-pill" aria-hidden="true"></span>${[['graph',r.dialogueMap?'판단':'노드'],...(r.dialogueMap?[['dialogue','논의 지도']]:[]),['source','원문']].map(([id,l])=>`<button type="button" role="tab" aria-checked="${s.tab===id}" aria-selected="${s.tab===id}" data-nodify="tab" data-id="${id}">${t(l)}</button>`).join('')}</div></div></header>`;
  const source=sourceView(s.run,{t,esc});
  if(s.tab==='source')return head+source;
  if(s.tab==='dialogue'&&r.dialogueMap)return head+dialogueView(s,{t,esc,icon});
  const disc=id=>r.discussion.filter(d=>d.targets.includes(id)),mats=id=>r.materials.filter(m=>m.node===id);
  const openIds=new Set((r.followUps||[]).map(f=>f.node)),st=n=>openIds.has(n.id)?'열림':n.state;
  const prop=Object.fromEntries((r.proposals||[]).map(p=>[p.node,p])),role=n=>ROLE_OF[n.type]?.[0];
  const quote=x=>`‘${String(x||'').replace(/\s+/g,' ').slice(0,24)}’`,fix=n=>{const f=resolution(r,n.id);if(!f)return '';if(!s.picks?.includes(n.id))return t('맵은 그대로 둬요');return `${t(f.kind==='remove'?'맵에서 빼요':'맵의 글을 이 글로 고쳐요')}: ${quote(prop[n.id].mapText)}`;};
  // A group top whose place is a map gap fills that gap (clusterAnchors fill).
  const fillsGap=n=>{const c=groups.find(c=>c.top===n.id);return c&&(c.anchors||[]).some(a=>a.fill&&a.mapId===s.anchors?.[c.id]);};
  const note=n=>resolvable(r,n.id)?fix(n):fillsGap(n)?t('맵의 빈 자리를 채워요'):gone(n)?'회의에서 뺐어요':['same','update'].includes(prop[n.id]?.kind)?'맵에 이미 있어요':st(n)==='열림'?'다시 이야기할 것':n.state==='확정'?'확정':'';
  const fresh=s.run.pending?nodes.filter(n=>!s.shown?.has(n.id)).map(n=>n.id):[];for(const id of fresh)s.shown?.add(id);
  const groups=s.run.pending?[]:clustersOf(r);
  for(const c of groups)if(!(c.id in (s.anchors||={})))s.anchors[c.id]=c.anchors?.[0]?.mapId??null;
  // The canvas: the idea map as it stands (nodeCard's static-node class is dropped: it would lay the cards out in flow) and the
  // judgments that hang under one root of it. Tabs are the map's roots (2026-11-11: one tab per connected group was too many),
  // found from where each group attaches; groups attached nowhere share one tab. Only the open root's judgments are drawn.
  const base=!s.run.pending&&s.baseMap?s.baseMap():{nodes:[],edges:[]},baseIds=new Set(base.nodes.map(n=>n.id));
  const {rootKey,roots}=rootGroups(groups,s.anchors,base);
  // A group whose anchor just changed is followed to its new root.
  if(s.follow){const c=groups.find(x=>x.id===s.follow);if(c)s.root=rootKey(c);s.follow=null;}
  if(roots.length&&!roots.includes(s.root))s.root=roots[0];
  const inRoot=groups.filter(c=>rootKey(c)===s.root);
  if(inRoot.length&&!inRoot.some(c=>c.id===s.cluster))s.cluster=inRoot[0].id;
  const current=groups.find(c=>c.id===s.cluster);
  const shown=s.run.pending?nodes:nodes.filter(n=>inRoot.some(c=>c.nodes.includes(n.id)));
  const fid=id=>'f:'+id,inShown=new Set(shown.map(n=>n.id));
  // Card footer under a line: the discussion toggle, and on a group's top judgment where it hangs on the map (the arrow from
  // that map node already shows it, so the footer only offers to change it).
  const topOf=Object.fromEntries(groups.map(c=>[c.top,c])),open=s.talk instanceof Set?s.talk:(s.talk=new Set());
  // Links of the run (minus removed) and the team's added ones.
  const links=editedLinks(r,s.linkEdits||{});
  // A link is taken away with the X on its edge (2026-11-15, user: no ↑ list on the card, one X in the middle of the edge).
  const foot=(n,d,m)=>{const talk=d.length||m.length,canLink=s.pick&&!s.run.pending&&role(n)&&!gone(n);if(!talk&&!canLink)return '';
    const on=open.has(n.id);
    return `<div class="nodify-card-foot">${talk?`<button type="button" class="nodify-talk" data-nodify="talk" data-id="${n.id}" aria-expanded="${on}">${icon('next')} ${t('논의')} ${d.length}${m.length?`, ${t('자료')} ${m.length}`:''}</button>`:'<span></span>'}${canLink?`<button type="button" class="nodify-anchor-change" data-nodify="link-start" data-id="${n.id}" aria-pressed="${s.linking===n.id}">${t('다른 노드와 연결하기')}</button>`:''}</div>${talk&&on?talkList(n,d,m,{t,esc}):''}`;};
  const linkRole=s.linking&&role(N[s.linking]),below=new Set();if(s.linking){const todo=[s.linking];while(todo.length){const x=todo.pop();for(const l of links)if(l.from===x&&!below.has(l.to)){below.add(l.to);todo.push(l.to);}}}
  const linkable_=n=>!!linkRole&&n.id!==s.linking&&!below.has(n.id)&&!gone(n);
  // A card in a set says so: 대안 (pick one; the rest become 제외) or 같은 대상 (judged one by one, kept together on the map).
  const setOf=id=>(r.sets||[]).find(st=>st.nodes.includes(id));
  const setLine=n=>{const st=setOf(n.id);if(!st)return '';const k=st.nodes.indexOf(n.id)+1;
    return `<small class="nodify-set is-${st.kind}">${icon(st.kind==='alt'?'branch':'link')}${esc(t(st.kind==='alt'?'대안':'같은 대상'))} ${k}/${st.nodes.length}${st.topic?` · ${esc(st.topic)}`:''}${st.kind==='alt'?`<span>${esc(t('이 중 할 것을 채택해요. 여러 개도 돼요'))}</span>`:''}</small>`;};
  const card=n=>{const r0=role(n),canPick=!s.run.pending&&s.pick&&takeable(r,n),on=!!s.picks?.includes(n.id),d=disc(n.id),m=mats(n.id),why=note(n),elsewhere=false;
    return `<div class="cloud-map-node ${r0?'element role-'+r0:'memo'} preview-new nodify-found${fresh.includes(n.id)?' is-arriving':''}${canPick?' preview-pick':''}${on?' is-picked':''}${elsewhere?' is-elsewhere':''}${gone(n)?' record-removed':''}${s.linking?linkable_(n)?' anchor-pickable':n.id===s.linking?' is-linking':' anchor-dimmed':''}" data-cloud-node="${fid(n.id)}"${s.linking&&linkable_(n)?` data-nodify="link-node" data-id="${n.id}"`:''} ${fresh.includes(n.id)?`style="animation-delay:${fresh.indexOf(n.id)*140}ms"`:''} ${canPick?`data-nodify-node="${n.id}" aria-checked="${on}"`:''}><span class="nodify-card-head">${r0?icon(NODE_TYPES.nodes[r0].icon):''} ${esc(t(r0?NODE_TYPES.nodes[r0].label:n.type))}</span><p data-nodify-text="${n.id}" ${canPick?`title="${esc(t('눌러서 고치기'))}"`:''}>${esc(s.edits?.[n.id]??(n.grouped||!(n.blocks?.length>1)?n.text:n.blocks.map(b=>'• '+b.text).join('\n')))}</p>${why?`<small class="nodify-card-note">${t(why)}</small>`:''}${setLine(n)}${canPick&&inAlt(r,n.id)?`<div class="nodify-decide" role="group" aria-label="${esc(t('판단'))}">${[['adopt','채택','check'],['exclude','제외','close']].map(([k,l,ic])=>`<button type="button" data-nodify-decide="${k}" data-id="${n.id}" aria-pressed="${s.decisions?.[n.id]===k}">${icon(ic)}${t(l)}</button>`).join('')}</div>`:''}${foot(n,d,m)}</div>`;};
  const canCut=s.pick&&!s.run.pending,cut=(from,to)=>canCut&&!gone(N[to])?{cut:{from,to,label:t('연결 지우기'),icon:icon('close')}}:{};
  // The group's place also holds the set members nothing in the group leads to.
  const loose=c=>c.nodes.filter(id=>id===c.top||setOf(id)&&!links.some(l=>l.to===id&&c.nodes.includes(l.from)));
  const anchorEdges=groups.filter(c=>s.anchors[c.id]&&baseIds.has(s.anchors[c.id])).flatMap(c=>loose(c).filter(id=>inShown.has(id)).map(id=>({from:s.anchors[c.id],to:fid(id),...cut(s.anchors[c.id],id)})));
  s.model={plain:true,nodes:[...base.nodes,...shown.map(n=>({id:fid(n.id),kind:'element',role:role(n),label:n.type,content:s.edits?.[n.id]??n.text}))],
    edges:[...base.edges,...links.filter(l=>inShown.has(l.to)&&(inShown.has(l.from)||baseIds.has(l.from))).map(l=>({from:inShown.has(l.from)?fid(l.from):l.from,to:fid(l.to),...cut(l.from,l.to)})),...anchorEdges]};
  // No 해결할 문제 on the map or among the found judgments: each found 해결법 that hangs from nothing gets its own 해결할 문제 gap,
  // as the meeting's end will add them (the server's problemGaps does the same with the picks).
  const isProblem=n=>(n.span?.label||n.role)==='problem'&&!n.temporary&&!['memo','question'].includes(n.kind);
  const noProblem=!s.run.pending&&shown.length&&!base.nodes.some(isProblem)&&!nodes.some(n=>role(n)==='problem');
  const orphans=noProblem&&!base.nodes.some(isProblem)&&!nodes.some(n=>role(n)==='problem')?shown.filter(n=>role(n)==='solution'&&!links.some(l=>l.to===n.id)&&!groups.some(c=>c.top===n.id&&s.anchors[c.id]&&baseIds.has(s.anchors[c.id]))):[];
  for(const n of orphans){s.model.nodes.unshift({id:'f:gap:'+n.id,kind:'gap',temporary:true,role:'problem',label:'해결할 문제',content:''});s.model.edges.push({from:'f:gap:'+n.id,to:fid(n.id),temporary:true});}
  // No 해결법 to hang one under: one gap alone, as on the server.
  const gapIds=orphans.length?orphans.map(n=>'f:gap:'+n.id):noProblem?['f:gap']:[];if(!orphans.length&&noProblem)s.model.nodes.unshift({id:'f:gap',kind:'gap',temporary:true,role:'problem',label:'해결할 문제',content:''});
  const gapCard=gapIds.map(gid=>`<div class="cloud-map-node gap role-problem nodify-gap" data-cloud-node="${gid}"><span>${icon(NODE_TYPES.nodes.problem?.icon||'info')} ${t('해결할 문제')}</span><strong>${t('아직 없어요')}</strong><small>${t('회의를 마치면 맵에 빈 자리로 남아요.')}</small></div>`).join('');
  const label=c=>{const top=N[c.top];return esc(String(s.edits?.[top.id]??top.text).slice(0,18));};
  const mapText=id=>{const m=base.nodes.find(n=>n.id===id);return m?esc(String(m.content||m.label||'').slice(0,24)):'';};
  // What to do here, in one line, with picking everything at once (2026-11-12, user: nobody would know what to do).
  const all=s.pick&&!s.run.pending?nodes.filter(n=>takeable(r,n)).map(n=>n.id):[],allOn=all.length&&all.every(id=>s.picks?.includes(id));
  const asked=all.filter(id=>inAlt(r,id)),answered=asked.filter(id=>s.decisions?.[id]).length;
  const openSets=(r.sets||[]).filter(st=>st.kind==='alt'&&st.nodes.some(id=>asked.includes(id)&&!s.decisions?.[id])).length;
  const guide=all.length?`<div class="nodify-guide"><p>${asked.length?`${t('대안 묶음마다 할 것을 채택하거나 제외해 주세요. 여러 개를 채택해도 돼요.')}${openSets?` ${t('아직 다 고르지 않은 묶음 {n}개.',{n:openSets})}`:''} `:''}${t('나머지 판단은 모두 맵에 들어가요. 글은 눌러서 고칠 수 있어요.')}</p>${asked.length?`<span>${t('{count} / {total}개 고름',{count:answered,total:asked.length})}</span>`:''}</div>`:'';
  const tabs=roots.length>1||roots[0]?`<div class="nodify-groups" role="tablist" aria-label="${t('붙을 곳')}">${roots.map(key=>{const k=groups.filter(c=>rootKey(c)===key).flatMap(c=>c.nodes).filter(id=>s.picks?.includes(id)).length;return `<button type="button" role="tab" aria-selected="${key===s.root}" data-nodify="group" data-root="${esc(key)}">${key?`<span title="${mapText(key)}">${esc(String(base.nodes.find(n=>n.id===key)?.content||'').slice(0,12))}${String(base.nodes.find(n=>n.id===key)?.content||'').length>12?'…':''}</span>`:t('연결 없음')}${k?`<span class="nodify-group-count">${k}</span>`:''}</button>`;}).join('')}</div>`:'';
  // Where the open group hangs on the idea map: the system's recommendation, a node the team picks on the map, or nowhere.
  const topRole=current&&role(N[current.top]),rec=current&&(current.anchors||[]).find(a=>baseIds.has(a.mapId))?.mapId,chosen=current&&s.anchors[current.id],picking=current&&s.picking===current.id;
  const canHang=n=>!!topRole;
  // While choosing: one line above the map. The recommendation is the arrow drawn at first; it can be taken back here.
  const anchorBar=picking?`<div class="nodify-anchor" role="status"><span class="nodify-anchor-hint">${t('연결할 노드를 눌러 주세요.')}</span>${rec&&chosen!==rec?`<button type="button" data-nodify="anchor" data-id="${esc(rec)}">${t('추천으로 되돌리기')}</button>`:''}${chosen?`<button type="button" data-nodify="anchor" data-id="">${t('붙이지 않기')}</button>`:''}<button type="button" data-nodify="anchor-pick" data-cluster="${current.id}">${t('취소')}</button></div>`:'';
  const linkBar=s.linking?`<div class="nodify-anchor" role="status"><span class="nodify-anchor-hint">${t('이 카드가 이어질 위 노드를 눌러 주세요.')}</span><button type="button" data-nodify="link-start" data-id="${s.linking}">${t('취소')}</button></div>`:'';
  const picked=(s.picks||[]).length,status=s.run.pending?`<p class="nodify-progress" role="status"><i></i>${t('정리하는 중이에요. 찾는 대로 하나씩 보여 줘요.')}${nodes.length?'':` ${t('서버가 꺼져 있었다면 켜는 데 몇 분 걸려요.')}`}${nodes.length?` · ${t('정한 것 {count}개',{count:nodes.length})}`:''}</p>`
    :'';
  const controls=mapControls(t,icon).replace(/<button type="button" class="map-align" data-workspace-action="graph-align">/,'<button type="button" class="map-align" data-nodify="align">');
  const graph=`${guide}${tabs}${anchorBar}${linkBar}<section class="cloud-map-frame nodify-map-frame">${s.run.pending?'':controls}<div class="cloud-map preview-map nodify-graph-map${s.run.pending?' is-loading':''}" data-nodify-map tabindex="0" aria-label="${t('찾은 것')}"><div class="cloud-map-surface" data-cloud-surface><div class="cloud-map-stage" data-cloud-stage><svg aria-hidden="true"><defs><marker id="cloud-arrow" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto"><path d="M1 1 L7 4 L1 7 Z"/></marker></defs><g></g></svg>${base.nodes.map(n=>nodeCard(n,{t,esc,icon}).replace('class="cloud-map-node ','class="cloud-map-node nodify-base ').replace(' static-node"',`${picking?canHang(n)?' anchor-pickable':' anchor-dimmed':s.linking?linkRole?' anchor-pickable':' anchor-dimmed':''}" data-cloud-node="${esc(n.id)}"${picking&&canHang(n)?` data-nodify="anchor-node" data-id="${esc(n.id)}" role="button" tabindex="0"`:s.linking&&linkRole?` data-nodify="link-node" data-id="${esc(n.id)}" role="button" tabindex="0"`:''}`)).join('')}${gapCard}${shown.map(card).join('')}</div></div></div></section>${status}`;
  return head+graph;
}
// Groups for runs saved before the server grouped them: the parts the links join, no places on the map.
// Which idea-map root each found group hangs under (its anchor, then up the map's links), and the roots in map order with ''
// (attached nowhere) last.
export function rootGroups(groups,anchors,base){
  const ids=new Set(base.nodes.map(n=>n.id));
  const rootOf=id=>{const seen=new Set();while(!seen.has(id)){seen.add(id);const up=base.edges.find(e=>e.to===id&&ids.has(e.from));if(!up)break;id=up.from;}return id;};
  const rootKey=c=>anchors[c.id]&&ids.has(anchors[c.id])?rootOf(anchors[c.id]):'';
  return {rootKey,roots:[...new Set([...base.nodes.map(n=>n.id).filter(id=>groups.some(c=>rootKey(c)===id)),...(groups.some(c=>!rootKey(c))?['']:[])])]};
}
function clustersOf(r){if(r.clusters?.length)return r.clusters;const g=Object.fromEntries(r.nodes.map(n=>[n.id,n.id])),f=x=>g[x]===x?x:(g[x]=f(g[x]));for(const l of r.links)g[f(l.from)]=f(l.to);
  const by={};for(const n of r.nodes)(by[f(n.id)]??=[]).push(n.id);return Object.values(by).map((ids,i)=>({id:`c${i+1}`,top:ids.find(id=>!r.links.some(l=>l.to===id&&ids.includes(l.from)))||ids[0],nodes:ids,anchors:[]}));}


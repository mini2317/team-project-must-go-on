import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mergeDraft,fieldChanges} from '../public/draft-merge.mjs';
import {handleWorkspace} from '../functions/workspace.mjs';
import {formDraft,formSubmission} from '../public/preparation-form.mjs';
import {agendaCards} from '../functions/agendas.mjs';
import {agendaModes,answerKey} from '../functions/project-types.mjs';

test('shared drafts merge disjoint fields but overlapping text and ordered lists require a choice',()=>{
 assert.equal(mergeDraft([{a:1,b:2}],[{b:2,a:1}],[{a:2,b:2}]).conflict,undefined,'JSON key order is not an edit');
 const base={fields:{technology:'기술',effect:'효과'},materials:[]},mine={...structuredClone(base),fields:{technology:'새 기술',effect:'효과'}},theirs={...structuredClone(base),fields:{technology:'기술',effect:'새 효과'}};
 assert.deepEqual(mergeDraft(base,mine,theirs),{value:{fields:{technology:'새 기술',effect:'새 효과'},materials:[]},conflict:false});
 theirs.fields.technology='다른 기술';assert.equal(mergeDraft(base,mine,theirs).conflict,true);
 assert.deepEqual(mergeDraft(base,mine,theirs,'local').value,{fields:{technology:'새 기술',effect:'새 효과'},materials:[]});assert.equal(mergeDraft(base,mine,theirs,'remote').value.fields.technology,'다른 기술');
 assert.equal(mergeDraft({ids:['a']},{ids:['a','b']},{ids:['c','a']}).conflict,true);assert.deepEqual(base.fields,{technology:'기술',effect:'효과'});
});
// An elaboration card stored before the v6 node types (2026-11-10): these tests cover how a shared preparation saves and starts.
const legacyElaboration=card=>({...card,roles:['mechanism','technology','technologyReason','difference','benefit'],modes:{mechanism:'optional',technology:'required',technologyReason:'optional',difference:'optional',benefit:'optional'}});
function fixture(){
 const d=formDraft();Object.assign(d.fields,{problem:'결정을 놓친다',solution:'결정을 공유한다',effect:'놓치는 내용이 줄어든다'});d.stage='ready';const f=formSubmission(d),mapping={id:'original',uid:'owner',revision:1,content:f.answer,preparation:f.preparation,decision:{status:'accepted'}},agenda=legacyElaboration(agendaCards({schema:'purpose-v1',sharedMappings:[mapping],answers:[]},'problem-solving').find(c=>c.definitionId==='solution-detail')),id='a'.repeat(32),roundId='b'.repeat(24);
 const project={ownerId:'owner',memberIds:['owner','member'],projectType:'problem-solving',openingSharedMappings:{original:mapping},openingRoundId:roundId,openingAgenda:agenda,openingAgendas:[agenda],openingRequirements:{items:agendaModes(agenda),revision:1,startedAt:1},openingAnswers:{owner:{agendaId:'old-private',content:'공유하지 않은 원문',revision:1}},accessRevision:0};
 const data=new Map([[`tmgo_projects/${id}`,project],...['owner','member','outsider'].map(uid=>['tmgo_profiles/'+uid,{name:uid,email:uid+'@example.test',completedAt:1,visibility:{name:true,email:false,github:false,phone:false}}])]);
 const doc=path=>({path,id:path.split('/').at(-1),get:async()=>({id:path.split('/').at(-1),exists:data.has(path),data:()=>structuredClone(data.get(path))})}),db={doc,getAll:async(...refs)=>Promise.all(refs.map(r=>r.get())),runTransaction:async fn=>fn({get:ref=>ref.get(),set:(ref,value)=>data.set(ref.path,value),update:(ref,value)=>data.set(ref.path,{...data.get(ref.path),...value})})};
 const call=(uid,action,input)=>handleWorkspace({auth:{uid},data:{expectedUid:uid,action,input}},db),draft=formDraft(null,null,agenda);draft.fields.technology='Firestore로 동기화';return {id,roundId,agenda,data,call,draft,input:()=>({projectId:id,roundId,agendaId:agenda.id,...formSubmission(draft)})};
}
test('members edit one shared elaboration with strict revisions while private preparation and meeting authority remain protected',async()=>{
 const f=fixture();await assert.rejects(f.call('outsider','elaborations.save',f.input()),/팀원/);await assert.rejects(f.call('member','elaborations.save',{...f.input(),roundId:'c'.repeat(24)}),/안건/);
 const first=await f.call('owner','elaborations.save',f.input());assert.equal(first.answer.revision,1);assert.equal(first.answer.shared,true);
 const read=await f.call('member','projects.get',{projectId:f.id});assert.equal(read.opening.collaborations[0].content,first.answer.content);assert.equal(read.opening.answers.length,0);assert.ok(!JSON.stringify(read).includes('공유하지 않은 원문'));
 await assert.rejects(f.call('member','elaborations.save',f.input()),/팀원.*공동 준비/);
 f.draft.revision=1;f.draft.fields.benefit='모든 팀원이 같은 결정을 본다';f.draft.stage='ready';const second=await f.call('member','elaborations.save',f.input());assert.equal(second.answer.revision,2);assert.equal(second.answer.proposalId,first.answer.proposalId);
 const start={projectId:f.id,roundId:f.roundId,expectedRevision:0,scopeRevision:1,accessRevision:0,answerRevisions:{[answerKey(second.answer)]:2}};
 const result=await f.call('owner','meetings.start',start);assert.equal(result.meeting.candidates.length,1);assert.equal(result.meeting.candidates[0].shared,true);assert.match(result.meeting.candidates[0].content,/모든 팀원/);
 assert.equal(f.data.get(`tmgo_projects/${f.id}`).openingAnswers.owner.content,'공유하지 않은 원문');
});
test('shared elaboration rejects a non-solution agenda, missing required technology and forged source files',async()=>{
 const f=fixture();await assert.rejects(f.call('member','elaborations.save',{...f.input(),agendaId:'main:problem-definition'}),/구체화 안건/);
 f.draft.fields.technology='';f.draft.stage='ready';await assert.rejects(f.call('member','elaborations.save',f.input()),/필수/);
 f.draft.fields.technology='기술';f.draft.materials=[{text:'출처',target:{role:'technology',index:0},blocks:[{kind:'file',file:{path:`projects/${f.id}/files/outsider/11111111-1111-4111-8111-111111111111.pdf`,name:'other.pdf',size:5,type:'application/pdf'}}]}];await assert.rejects(f.call('member','elaborations.save',f.input()),/프로젝트 자료/);
});

test('a shared preparation saves edits typed during an in-flight save with the new revision',async()=>{
 const {mountSharedPreparation}=await import('../public/shared-preparation.mjs'),f=fixture(),saved=[],rootHandlers={};let form,finish;
 const element=()=>({innerHTML:'',querySelector:()=>null,querySelectorAll:()=>[],handlers:{},addEventListener(n,fn){(this.handlers[n]??=[]).push(fn);}}),status={innerHTML:''},root={querySelector:q=>q==='[data-shared-form]'?form:status,addEventListener:(n,fn)=>rootHandlers[n]=fn};
 Object.defineProperty(root,'innerHTML',{set(){form=element();}});
 const controller=mountSharedPreparation(root,{agenda:f.agenda,cacheKey:'shared-test',t:x=>x,esc:String,icon:()=>'',save:async input=>{saved.push(structuredClone(input));if(saved.length===1)await new Promise(r=>finish=r);return {answer:{uid:'team',shared:true,content:input.answer,preparation:input.preparation,revision:input.expectedRevision+1}};},pull:async()=>null});
 const type=(key,value)=>{for(const fn of form.handlers.input)fn({target:{dataset:{preparationField:key,index:'0'},value}});};
 type('technology','공동 기술');const pending=controller.flush();type('benefit','다른 팀원이 볼 효과');finish();await pending;await controller.flush();
 assert.deepEqual(saved.map(s=>s.expectedRevision),[0,1]);assert.match(saved[1].answer,/다른 팀원이 볼 효과/);assert.equal(controller.dirty(),false);controller.dispose();
});


test('a live save echo preserves an optional card opened before typing',async()=>{
 const {mountSharedPreparation}=await import('../public/shared-preparation.mjs'),f=fixture();let form;
 const root={querySelector:q=>q==='[data-shared-form]'?form:{innerHTML:''},addEventListener(){}};
 Object.defineProperty(root,'innerHTML',{set(){form={innerHTML:'',querySelector:()=>null,querySelectorAll:()=>[],handlers:{},addEventListener(n,fn){(this.handlers[n]??=[]).push(fn);}};}});
 const c=mountSharedPreparation(root,{agenda:f.agenda,cacheKey:'opened-test',t:x=>x,esc:String,icon:()=>'',save:async()=>{},pull:async()=>null});
 for(const fn of form.handlers.click||[])await fn({preventDefault(){},target:{closest:q=>q==='[data-preparation-action]'?{dataset:{preparationAction:'elab-add',role:'benefit'}}:null}});
 assert.match(form.innerHTML,/aria-label="제공하는 변화"/);
 const d=formDraft(null,null,f.agenda);d.fields.technology='팀원이 쓴 기술';c.receive({revision:1,content:formSubmission(d).answer,preparation:formSubmission(d).preparation});
 assert.match(form.innerHTML,/aria-label="제공하는 변화"/);c.dispose();
});

test('a disposed shared editor does not erase the next editor cache when its in-flight save finishes',async t=>{
 const {mountSharedPreparation}=await import('../public/shared-preparation.mjs'),f=fixture(),previous=globalThis.localStorage,cache=new Map();globalThis.localStorage={getItem:k=>cache.get(k),setItem:(k,v)=>cache.set(k,v),removeItem:k=>cache.delete(k)};t.after(()=>{globalThis.localStorage=previous;});
 let form,complete;const status={innerHTML:''},root={querySelector:q=>q==='[data-shared-form]'?form:status,addEventListener(){}};
 Object.defineProperty(root,'innerHTML',{set(){form={innerHTML:'',querySelector:()=>null,querySelectorAll:()=>[],handlers:{},addEventListener(n,fn){(this.handlers[n]??=[]).push(fn);}};}});
 const c=mountSharedPreparation(root,{agenda:f.agenda,cacheKey:'lifecycle-test',t:x=>x,esc:String,icon:()=>'',save:input=>new Promise(r=>complete=()=>r({answer:{revision:1,content:input.answer,preparation:input.preparation}})),pull:async()=>null,changed:()=>assert.fail('an old editor never redraws the new one')});
 for(const fn of form.handlers.input)fn({target:{dataset:{preparationField:'technology',index:'0'},value:'저장 중인 기술'}});
 const pending=c.flush();c.dispose();cache.set('lifecycle-test','next editor pending content');complete();await pending;assert.equal(cache.get('lifecycle-test'),'next editor pending content');
});

test('verification scope is owner/revision checked, survives queueing and drives required preparation',async()=>{
 const f=fixture(),opening=(await f.call('owner','projects.get',{projectId:f.id})).opening,card=agendaCards(opening,'problem-solving').find(c=>c.definitionId==='verification'),modes={verification:'required',result:'required'};
 const input={projectId:f.id,cardId:card.id,expectedRevision:0,modes};
 await assert.rejects(f.call('owner','agendas.scope',{...input,modes:{...modes,verification:'optional'}}),/첫 질문/);
 const scoped=await f.call('owner','agendas.scope',input);assert.deepEqual(scoped.plan.scopes[card.id],modes);await assert.rejects(f.call('owner','agendas.scope',input),/바뀌/);
 const queued=await f.call('owner','agendas.choose',{projectId:f.id,meetingId:null,cardId:card.id,choice:'queued',expectedRevision:1});assert.deepEqual(queued.plan.scopes[card.id],modes);
 const started=await f.call('owner','agendas.start',{projectId:f.id,meetingId:null,cardIds:[card.id],mapRevision:0,expectedRevision:2});assert.deepEqual(started.agendas[0].modes,modes);assert.equal(started.requirements.items.result,'required');const incomplete=formDraft(null,null,started.agenda);incomplete.fields.verification='팀원 인터뷰';incomplete.stage='ready';await assert.rejects(f.call('owner','projects.answer',{projectId:f.id,roundId:started.roundId,agendaId:card.id,...formSubmission(incomplete)}),/필수/);
});

test('technical cards are judged independently, rejected technology is absent while an accepted effect publishes',async()=>{
 const {cardTargets,preparationGraph}=await import('../functions/preparation-graph.mjs'),f=fixture();f.draft.fields.benefit='팀원이 결정을 바로 확인한다';f.draft.stage='ready';const saved=await f.call('member','elaborations.save',f.input()),start=await f.call('owner','meetings.start',{projectId:f.id,roundId:f.roundId,expectedRevision:0,scopeRevision:1,accessRevision:0,answerRevisions:{[answerKey(saved.answer)]:1}});let m=start.meeting;
 assert.equal(m.cardDecisions,true);const targets=cardTargets(m.candidates[0]),technology=targets.find(n=>n.role==='technology'),effect=targets.find(n=>n.role==='benefit');
 const input=()=>({projectId:f.id,roundId:f.roundId,meetingId:m.id,expectedRevision:m.revision});await assert.rejects(f.call('owner','meetings.finish',input()),/각 카드/);
 m=(await f.call('owner','meetings.review',{...input(),nodeId:technology.id,status:'rejected',reason:''})).meeting;assert.equal(m.decisions[effect.id],undefined);
 m=(await f.call('owner','meetings.review',{...input(),nodeId:effect.id,status:'accepted',reason:''})).meeting;
 await f.call('owner','meetings.finish',input());const after=(await f.call('owner','projects.get',{projectId:f.id})).opening,graph=preparationGraph(after,'problem-solving');assert.ok(graph.nodes.some(n=>n.content==='팀원이 결정을 바로 확인한다'));assert.ok(!graph.nodes.some(n=>n.id===technology.id));assert.equal(after.history[0].decisions[technology.id].status,'rejected');const {historyGraph}=await import('../public/history.mjs');assert.equal(historyGraph(after.history[0]).nodes.find(n=>n.id===effect.id).decision.status,'accepted');
});
test('a card left for later (다음에 정하기) stays on the map and opens a 후속 논의 card on it',async()=>{
 const {cardTargets,preparationGraph}=await import('../functions/preparation-graph.mjs'),f=fixture();f.draft.fields.benefit='팀원이 결정을 바로 확인한다';f.draft.stage='ready';const saved=await f.call('member','elaborations.save',f.input()),start=await f.call('owner','meetings.start',{projectId:f.id,roundId:f.roundId,expectedRevision:0,scopeRevision:1,accessRevision:0,answerRevisions:{[answerKey(saved.answer)]:1}});let m=start.meeting;
 assert.equal(m.cardDecisions,true);const targets=cardTargets(m.candidates[0]),technology=targets.find(n=>n.role==='technology'),effect=targets.find(n=>n.role==='benefit');
 const input=()=>({projectId:f.id,roundId:f.roundId,meetingId:m.id,expectedRevision:m.revision});
 for(const n of targets.filter(n=>n.id!==effect.id))m=(await f.call('owner','meetings.review',{...input(),nodeId:n.id,status:'accepted',reason:''})).meeting;
 m=(await f.call('owner','meetings.review',{...input(),nodeId:effect.id,status:'deferred',reason:''})).meeting;assert.equal(m.decisions[effect.id].status,'deferred');
 await f.call('owner','meetings.finish',input());const after=(await f.call('owner','projects.get',{projectId:f.id})).opening;
 const follow=Object.entries(after.map.rebuttals||{}).find(([,r])=>r.kind==='followup'&&r.nodeId===effect.id);assert.ok(follow,'the deferred card opens a follow-up');
 assert.ok(preparationGraph(after,'problem-solving').nodes.some(n=>n.id===effect.id),'the deferred card stays on the map');
 const card=agendaCards(after,'problem-solving').find(c=>c.id===`rebut:${follow[0]}`);assert.ok(card);assert.equal(card.title,'후속 논의');assert.equal(after.plan.choices[card.id],'queued');
});

test('choosing one problem preserves its shared dependencies and frozen records without deleting source mappings',async()=>{
 const {preparationGraph}=await import('../functions/preparation-graph.mjs'),f=fixture(),p=f.data.get(`tmgo_projects/${f.id}`),d=formDraft();Object.assign(d.fields,{problem:'다른 문제',solution:'다른 해결법',effect:'다른 효과'});d.stage='ready';const sub=formSubmission(d);p.openingSharedMappings.second={id:'second',uid:'member',revision:1,content:sub.answer,preparation:sub.preparation,decision:{status:'accepted'}};
 const original=structuredClone(p.openingSharedMappings);const input={projectId:f.id,expectedRevision:0,mapRevision:0};let meeting=(await f.call('owner','problems.start',input)).meeting;
 assert.equal(meeting.problemIds.length,2);const winner=meeting.problemIds[0];await assert.rejects(f.call('owner','problems.choose',{projectId:f.id,expectedRevision:1,meetingId:meeting.id,winnerId:'forged'}),/확인/);
 meeting=(await f.call('owner','problems.choose',{projectId:f.id,expectedRevision:1,meetingId:meeting.id,winnerId:winner})).meeting;
 await f.call('owner','problems.finish',{projectId:f.id,expectedRevision:meeting.revision,meetingId:meeting.id,winnerId:winner});const after=(await f.call('owner','projects.get',{projectId:f.id})).opening,graph=preparationGraph(after,'problem-solving');assert.equal(graph.nodes.filter(n=>n.role==='problem'&&!n.temporary).length,1);assert.ok(graph.nodes.some(n=>n.id===winner));assert.deepEqual(f.data.get(`tmgo_projects/${f.id}`).openingSharedMappings,original);assert.equal(after.history[0].selectionGraph.nodes.filter(n=>n.role==='problem').length,2);
});

test('shared live echo acknowledges an in-flight save without discarding later typing',async()=>{
 const {mountSharedPreparation}=await import('../public/shared-preparation.mjs'),f=fixture(),saves=[];let form,resolve;
 const root={querySelector:q=>q==='[data-shared-form]'?form:{innerHTML:''},addEventListener(){}};
 Object.defineProperty(root,'innerHTML',{set(){form={innerHTML:'',querySelector:()=>null,querySelectorAll:()=>[],handlers:{},addEventListener(n,fn){(this.handlers[n]??=[]).push(fn);}};}});
 const c=mountSharedPreparation(root,{agenda:f.agenda,cacheKey:'live-echo',t:x=>x,esc:String,icon:()=>'',save:async input=>{saves.push(structuredClone(input));if(saves.length===1)await new Promise(r=>resolve=r);return {answer:{content:input.answer,preparation:input.preparation,revision:input.expectedRevision+1}};},pull:async()=>null});
 const type=(key,value)=>{for(const fn of form.handlers.input)fn({target:{dataset:{preparationField:key,index:'0'},value}});};
 type('technology','첫 번째');const saving=c.flush();type('technology','첫 번째와 두 번째');const sent=saves[0];c.receive({content:sent.answer,preparation:{...sent.preparation,stage:'ready'},revision:1});resolve();await saving;assert.equal(saves.length,2);assert.equal(saves[1].expectedRevision,1);assert.match(saves[1].answer,/첫 번째와 두 번째/);assert.equal(c.dirty(),false);c.dispose();
});

test('valid shared preparation is ready automatically, and a meeting freezes further shared writes',async()=>{
 const f=fixture(),saved=await f.call('member','elaborations.save',f.input());assert.equal(saved.answer.preparation.stage,'ready');const result=await f.call('owner','meetings.start',{projectId:f.id,roundId:f.roundId,expectedRevision:0,scopeRevision:1,accessRevision:0,answerRevisions:{[answerKey(saved.answer)]:1}});assert.equal(result.meeting.phase,'active');f.draft.revision=1;f.draft.fields.technology='늦게 저장한 내용';await assert.rejects(f.call('member','elaborations.save',f.input()),/회의가 시작/);assert.equal((await f.call('owner','projects.get',{projectId:f.id})).opening.meeting.phase,'active');
});

test('an older valid shared draft can start without forcing a new edit or changing stored data',async()=>{
 const f=fixture(),saved=await f.call('member','elaborations.save',f.input()),project=f.data.get(`tmgo_projects/${f.id}`),stored=Object.values(project.openingCollaborations)[0];stored.preparation.stage='write';const view=await f.call('owner','projects.get',{projectId:f.id});assert.equal(view.opening.preparations.find(p=>p.shared).stage,'ready');assert.equal(stored.preparation.stage,'write');const started=await f.call('owner','meetings.start',{projectId:f.id,roundId:f.roundId,expectedRevision:0,scopeRevision:1,accessRevision:0,answerRevisions:{[answerKey(saved.answer)]:1}});assert.equal(started.meeting.candidates[0].content,saved.answer.content);
});

test('a remote field update waits for composition to finish and then keeps the completed local word',async()=>{
 const {readFile}=await import('node:fs/promises'),{runInNewContext}=await import('node:vm');const code=(await readFile(new URL('../public/shared-preparation.mjs',import.meta.url),'utf8')).replace(/^import .*;\n/gm,'').replaceAll('export ','');
 const f=fixture(),draft=formDraft(null,null,f.agenda);draft.fields.technology='Firestore';draft.fields.benefit='원래 효과';const input=formSubmission(draft),answer={content:input.answer,preparation:input.preparation,revision:1};
 const callbacks={},timers=[],mounted=[],remember=[],status={},root={ownerDocument:{activeElement:null},querySelector:q=>q==='[data-shared-status]'?status:{},addEventListener:(n,fn)=>callbacks[n]=fn};let composing=true,saves=0;
 const mount=runInNewContext(code+'\nmountSharedPreparation',{formDraft,formSubmission,mergeDraft,fieldChanges,sameDraft:(a,b)=>JSON.stringify(a)===JSON.stringify(b),structuredClone,focusWriting(){},setTimeout:(fn,ms)=>(timers.push({fn,ms}),timers.length),clearTimeout(){},mountPreparationForm:(_root,d,ui)=>{mounted.push(d);remember.push(ui.remember);return {composing:()=>composing,dispose(){}};}});
 const controller=mount(root,{answer,agenda:f.agenda,t:x=>x,icon:()=>'',esc:String,save:async()=>{saves++;return {answer:{revision:3}};},pull:async()=>null});mounted[0].fields.technology='Firestore 동';remember[0]();timers.find(t=>t.ms===450).fn();assert.equal(saves,0,'composition is not autosaved halfway through a word');
 const remote=formDraft(answer,null,f.agenda);remote.fields.benefit='팀원이 바꾼 효과';const update=formSubmission(remote);controller.receive({content:update.answer,preparation:update.preparation,revision:2});assert.equal(mounted.length,1,'no DOM replacement during composition');
 mounted[0].fields.technology='Firestore 동기화';composing=false;callbacks.compositionend();timers.find(t=>t.ms===80).fn();assert.equal(mounted.length,2);assert.equal(mounted[1].fields.technology,'Firestore 동기화');assert.equal(mounted[1].fields.benefit,'팀원이 바꾼 효과');timers.find(t=>t.ms===40).fn();await new Promise(resolve=>setImmediate(resolve));assert.equal(saves,1,'the completed word saves after composition');controller.dispose();
});


test('text-only shared patches avoid replacing editor instances, while structural changes require a render',()=>{
 const before={fields:{technology:'기술',effect:'효과'},extras:{technology:[],effect:[]},materials:[],stage:'write'},after=structuredClone(before);after.fields.effect='팀원이 바꾼 효과';assert.deepEqual(fieldChanges(before,after),[{role:'effect',index:0,value:'팀원이 바꾼 효과'}]);after.materials=[{text:'새 자료'}];assert.equal(fieldChanges(before,after),null);after.materials=[];after.extras.technology=['다른 기술'];assert.equal(fieldChanges(before,after),null);
});

test('D201: members merge and rewrite cards, the owner keeps alternatives and checks, and a check opens and closes a verification topic',async()=>{
 const {cardTargets,preparationGraph}=await import('../functions/preparation-graph.mjs'),f=fixture();Object.assign(f.draft.fields,{difference:'실시간으로 본다',benefit:'팀원이 결정을 바로 확인한다'});f.draft.extras.difference=['기록이 남는다'];f.draft.stage='ready';
 const saved=await f.call('member','elaborations.save',f.input());let m=(await f.call('owner','meetings.start',{projectId:f.id,roundId:f.roundId,expectedRevision:0,scopeRevision:1,accessRevision:0,answerRevisions:{[answerKey(saved.answer)]:1}})).meeting;
 const targets=cardTargets(m.candidates[0]),[d0,d1]=targets.filter(n=>n.role==='difference'),technology=targets.find(n=>n.role==='technology'),benefit=targets.find(n=>n.role==='benefit');assert.ok(d0&&d1);
 const input=()=>({projectId:f.id,roundId:f.roundId,meetingId:m.id,expectedRevision:m.revision});
 await assert.rejects(f.call('member','meetings.review',{...input(),nodeId:d0.id,mergeIds:[technology.id]}),/같은 종류/);
 m=(await f.call('member','meetings.review',{...input(),nodeId:d0.id,mergeIds:[d1.id]})).meeting;assert.equal(m.edits[d0.id].content,'실시간으로 본다\n\n기록이 남는다');assert.deepEqual(m.decisions[d1.id].status,'merged');
 m=(await f.call('member','meetings.review',{...input(),nodeId:d0.id,unmerge:true})).meeting;assert.equal(m.edits[d0.id],undefined);assert.equal(m.decisions[d1.id],undefined);
 m=(await f.call('member','meetings.review',{...input(),nodeId:d0.id,mergeIds:[d1.id]})).meeting;
 m=(await f.call('member','meetings.review',{...input(),nodeId:d0.id,text:'실시간으로 보고 기록이 남는다'})).meeting;assert.equal(m.edits[d0.id].content,'실시간으로 보고 기록이 남는다');assert.deepEqual(m.edits[d0.id].mergedFrom,[d1.id]);
 
 await assert.rejects(f.call('owner','meetings.review',{...input(),nodeId:d1.id,status:'accepted',reason:''}),/합친 카드/);
 await assert.rejects(f.call('owner','meetings.review',{...input(),nodeId:benefit.id,check:'확인'}),/채택한 카드/);
 m=(await f.call('owner','meetings.review',{...input(),nodeId:technology.id,status:'accepted',reason:'',check:'무료 한도로 되는지'})).meeting;assert.equal(m.decisions[technology.id].check,'무료 한도로 되는지');
 m=(await f.call('owner','meetings.review',{...input(),nodeId:d0.id,status:'alternative',reason:''})).meeting;
 await assert.rejects(f.call('owner','meetings.finish',input()),/각 카드/);
 m=(await f.call('owner','meetings.review',{...input(),nodeId:benefit.id,status:'accepted',reason:''})).meeting;
 const finished=await f.call('owner','meetings.finish',input()),[checkId,check]=Object.entries(finished.map.checks)[0];
 assert.equal(check.question,'무료 한도로 되는지');assert.equal(check.outcome,'open');assert.equal(check.nodeId,technology.id);assert.equal(finished.plan.choices[`check:${checkId}`],'queued');
 const after=(await f.call('owner','projects.get',{projectId:f.id})).opening,graph=preparationGraph(after,'problem-solving');
 assert.ok(graph.nodes.some(n=>n.id===technology.id));assert.ok(!graph.nodes.some(n=>n.id===d0.id||n.id===d1.id));
 const {historyGraph,meetingMarkdown}=await import('../public/history.mjs'),record=historyGraph(after.history[0]);assert.equal(record.nodes.find(n=>n.id===d0.id).decision.status,'alternative');assert.ok(!record.nodes.some(n=>n.id===d1.id));
 const card=agendaCards(after,'problem-solving').find(c=>c.id===`check:${checkId}`);assert.equal(card.question,'무료 한도로 되는지');assert.equal(card.targetId,technology.id);
 const started=await f.call('owner','agendas.start',{projectId:f.id,meetingId:after.meeting.id,cardIds:[card.id],mapRevision:after.map.revision,expectedRevision:after.plan.revision});
 const d=formDraft(null,null,started.agenda);Object.assign(d.fields,{verification:'무료 요금제로 일주일 써 본다',criterion:'한도 안에서 동기화된다'});d.stage='ready';
 const answer=await f.call('owner','projects.answer',{projectId:f.id,roundId:started.roundId,agendaId:card.id,...formSubmission(d)});
 const ready=(await f.call('owner','projects.get',{projectId:f.id})).opening;let v=(await f.call('owner','meetings.start',{projectId:f.id,roundId:started.roundId,expectedRevision:ready.meeting?.revision||0,scopeRevision:started.requirements.revision,accessRevision:0,answerRevisions:Object.fromEntries(ready.preparations.filter(p=>p.stage==='ready').map(p=>[answerKey(p),p.revision]))})).meeting;assert.ok(answer.answer);
 v=(await f.call('owner','meetings.review',{projectId:f.id,roundId:started.roundId,meetingId:v.id,expectedRevision:v.revision,nodeId:`purpose:${v.candidates[0].id}`,status:'accepted',reason:''})).meeting;
 const closed=await f.call('owner','meetings.finish',{projectId:f.id,roundId:started.roundId,meetingId:v.id,expectedRevision:v.revision});assert.equal(closed.map.checks[checkId].outcome,'done');
});
test('해결법 구체화 is queued and started like any other card, and opens the shared elaboration',async()=>{
 const f=fixture(),p=f.data.get(`tmgo_projects/${f.id}`);delete p.openingAgenda;delete p.openingAgendas;delete p.openingRoundId;delete p.openingRequirements;
 const opening=(await f.call('owner','projects.get',{projectId:f.id})).opening,card=agendaCards(opening,'problem-solving').find(c=>c.main&&c.definitionId==='solution-detail');
 assert.ok(card,'a 해결법 구체화 card for the solution');
 const queued=await f.call('owner','agendas.choose',{projectId:f.id,meetingId:null,cardId:card.id,choice:'queued',expectedRevision:opening.plan?.revision||0});
 const started=await f.call('owner','agendas.start',{projectId:f.id,meetingId:null,cardIds:[card.id],mapRevision:opening.map?.revision||0,expectedRevision:queued.plan.revision});
 assert.equal(started.agendas[0].topology,card.topology);assert.ok(started.roundId);
});

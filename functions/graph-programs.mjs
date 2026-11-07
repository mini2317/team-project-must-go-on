// Graph programs v1: bounded JSON programs. Graph input is data; no JavaScript, network URL or write operation is executable here.
import {nodeRole,nodeState,additionPlan,checkPlan} from './graph-rules.mjs';

const name=/^[a-zA-Z][\w-]{0,47}$/;
const bad=message=>{throw Error(`Graph program: ${message}`);};
const keys=(value,allowed)=>{if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).some(k=>!allowed.includes(k)))bad('unknown or invalid fields');};
const text=(value,max=2000)=>{if(typeof value!=='string'||!value.trim()||value.length>max)bad('invalid text');};
const list=(value,max=32)=>{if(!Array.isArray(value)||value.length>max)bad('invalid list');};
const names=value=>{text(value,48);if(!name.test(value)||['constructor','prototype','__proto__'].includes(value))bad('invalid name');};

export function compileProgram(source){
  const p=typeof source==='string'?JSON.parse(source):structuredClone(source),known=new Set(['focus']);
  const ref=value=>{text(value,180);const [variable,...path]=value.slice(1).split('.');if(!value.startsWith('$')||!known.has(variable))bad(`unknown reference ${value}`);path.forEach(names);};
  const condition=(c,depth=0)=>{
    if(depth>8)bad('condition nesting exceeds 8');keys(c,['all','any','not','is','gte','lte','exists']);if(Object.keys(c).length!==1)bad('one condition operator required');
    const [op,arg]=Object.entries(c)[0];
    if(op==='all'||op==='any'){list(arg);if(!arg.length)bad('empty condition');arg.forEach(v=>condition(v,depth+1));}
    else if(op==='not')condition(arg,depth+1);
    else if(op==='exists')ref(arg);
    else{list(arg,2);if(arg.length!==2)bad('comparison needs two values');ref(arg[0]);if(!['string','number','boolean'].includes(typeof arg[1])||typeof arg[1]==='number'&&!Number.isFinite(arg[1]))bad('comparison needs a literal');}
  };
  keys(p,['version','id','why','steps']);if(p.version!==1)bad('unsupported version');names(p.id);text(p.why);list(p.steps);if(!p.steps.length)bad('empty program');let calls=0;
  for(const [i,step] of p.steps.entries())try{
    keys(step,['let','select','walk','union','count','judge','plan','when','emit']);
    if(step.emit){
      if(step.let||Object.keys(step).some(k=>!['when','emit'].includes(k)))bad('emit cannot bind a variable');if(step.when)condition(step.when);
      keys(step.emit,['recommend','plan']);if(Object.keys(step.emit).length!==1)bad('one output required');
      if(step.emit.plan)ref(step.emit.plan);
      else{const out=step.emit.recommend;keys(out,['id','topic','role','target','question','because','score']);names(out.id);names(out.topic);names(out.role);ref(out.target);text(out.question);list(out.because);out.because.forEach(ref);if(out.score)ref(out.score);}
      continue;
    }
    names(step.let);if(known.has(step.let))bad('variable already bound');
    const ops=Object.keys(step).filter(k=>k!=='let');if(ops.length!==1)bad('one binding operator required');const op=ops[0],arg=step[op];
    if(op==='select'){
      keys(arg,['from','role','state','decision','limit']);if(arg.from)ref(arg.from);if(arg.role)names(arg.role);
      if(arg.state&&!['filled','empty','memo','question','blank'].includes(arg.state))bad('invalid node state');
      if(arg.decision&&!['accepted','deferred','rejected'].includes(arg.decision))bad('invalid decision');
      if(arg.limit!==undefined&&(!Number.isInteger(arg.limit)||arg.limit<1||arg.limit>32))bad('limit must be 1..32');
    }else if(op==='walk'){
      keys(arg,['from','direction','depth','limit','relations']);ref(arg.from);
      if(!['in','out','both'].includes(arg.direction)||!Number.isInteger(arg.depth)||arg.depth<1||arg.depth>4||!Number.isInteger(arg.limit)||arg.limit<1||arg.limit>32)bad('walk needs direction, depth 1..4 and limit 1..32');
      if(arg.relations){list(arg.relations);arg.relations.forEach(names);}
    }else if(op==='union'){list(arg);arg.forEach(ref);}
    else if(op==='count')ref(arg);
    else if(op==='judge'){
      keys(arg,['context','questions','threshold']);list(arg.context);arg.context.forEach(ref);keys(arg.threshold,['yes','no']);
      if(!Number.isFinite(arg.threshold?.yes)||!Number.isFinite(arg.threshold?.no)||arg.threshold.no<0||arg.threshold.yes>1||arg.threshold.no>=arg.threshold.yes)bad('judge needs 0 <= no < yes <= 1');
      keys(arg.questions,Object.keys(arg.questions||{}));const entries=Object.entries(arg.questions);if(!entries.length||entries.length>16||++calls>4)bad('judge call budget exceeded');
      for(const [id,q] of entries){names(id);keys(q,['ask','yes','no']);text(q.ask);text(q.yes);text(q.no);}
    }else if(op==='plan'){
      keys(arg,['mode','from','target','role']);ref(arg.from);if(arg.target)ref(arg.target);if(arg.role)names(arg.role);
      if(!['append','prepend','sibling','link'].includes(arg.mode)||arg.mode==='link'&&!arg.target||['append','prepend'].includes(arg.mode)&&!arg.role)bad('invalid plan');
    }else bad(`unknown operator ${op}`);
    known.add(step.let);
  }catch(error){bad(`${p.id} step ${i+1}: ${error.message}`);}
  return p;
}

// A judge returns scores only. Each program decides the uncertainty interval; unknown is never silently false.
export async function runProgram(program,{graph,focus,judge}={}){
  const p=compileProgram(program),env=Object.create(null),trace=[],outputs=[],partial=new Set();
  if(!graph||!Array.isArray(graph.nodes)||!Array.isArray(graph.edges)||graph.nodes.length>1000||graph.edges.length>5000||new Set(graph.nodes.map(n=>n.id)).size!==graph.nodes.length)bad('invalid or oversized graph');
  const ordered=nodes=>[...new Map(nodes.map(n=>[n.id,n])).values()].sort((a,b)=>a.id.localeCompare(b.id,'en'));
  env.focus=focus?[graph.nodes.find(n=>n.id===focus.id)].filter(Boolean):[];
  const ref=path=>{let value=env;for(const key of path.slice(1).split('.')){if(!value||!Object.hasOwn(value,key))bad(`missing value ${path}`);value=value[key];}return value;};
  const nodes=value=>{if(!Array.isArray(value)||value.some(n=>!n||!graph.nodes.includes(n)))bad('node set required');return value;};
  const ids=value=>nodes(value).map(n=>n.id);
  const single=path=>{const found=nodes(ref(path));return found.length===1?found[0]:null;};
  const condition=c=>{
    const [op,arg]=Object.entries(c)[0];
    if(op==='all'||op==='any'){const values=arg.map(condition);return op==='all'?values.includes(false)?false:values.includes(null)?null:true:values.includes(true)?true:values.includes(null)?null:false;}
    if(op==='not'){const value=condition(arg);return value===null?null:!value;}
    if(op==='exists')return nodes(ref(arg)).length?true:partial.has(arg.slice(1).split('.')[0])?null:false;
    const value=ref(arg[0]);if(value===null)return null;
    if(op==='is')return value===arg[1];
    if(typeof value!=='number'||typeof arg[1]!=='number')bad('numeric comparison required');
    return op==='gte'?value>=arg[1]:value<=arg[1];
  };
  for(const [i,step] of p.steps.entries()){
    const entry={step:i+1,op:step.emit?'emit':Object.keys(step).find(k=>k!=='let'),status:'ok'};trace.push(entry);
    if(step.emit){
      const passes=step.when?condition(step.when):true;entry.condition=passes;
      if(passes!==true){entry.status=passes===null?'uncertain':'skipped';continue;}
      if(step.emit.plan){const plan=ref(step.emit.plan);if(plan){if(!Array.isArray(plan.drafts)||!checkPlan(graph,plan))bad('valid change plan required');outputs.push({kind:'plan',plan});}else entry.status='blocked';}
      else{const out=step.emit.recommend,target=single(out.target);if(!target){entry.status='ambiguous';continue;}const score=out.score?ref(out.score):null;
        outputs.push({kind:'recommend',id:out.id,topic:out.topic,role:out.role,targetId:target.id,question:out.question,contextIds:ordered(out.because.flatMap(r=>nodes(ref(r)))).map(n=>n.id),...(Number.isFinite(score)?{score}:{})});}
      continue;
    }
    const op=entry.op,arg=step[op],refs=op==='judge'?arg.context:op==='union'?arg:op==='select'?(arg.from?[arg.from]:[]):op==='walk'?[arg.from]:op==='count'?[arg]:[];let value;
    const incomplete=refs.some(path=>partial.has(path.slice(1).split('.')[0]));
    if(op==='select'){const all=ordered(arg.from?nodes(ref(arg.from)):graph.nodes).filter(n=>(!arg.role||nodeRole(n)===arg.role)&&(!arg.state||nodeState(n)===arg.state)&&(!arg.decision||n.decision?.status===arg.decision));value=all.slice(0,arg.limit||32);entry.truncated=all.length>value.length;}
    if(op==='walk'){
      const roots=ordered(nodes(ref(arg.from)));entry.truncated=roots.length>arg.limit;const found=new Map(roots.slice(0,arg.limit).map(n=>[n.id,n]));let frontier=[...found.keys()];
      for(let depth=0;depth<arg.depth&&frontier.length;depth++){
        const candidates=new Set();for(const e of graph.edges){if(arg.relations&&!arg.relations.includes(e.relation))continue;if(arg.direction!=='in'&&frontier.includes(e.from))candidates.add(e.to);if(arg.direction!=='out'&&frontier.includes(e.to))candidates.add(e.from);}
        const next=ordered(graph.nodes.filter(n=>candidates.has(n.id)&&!found.has(n.id)));frontier=[];
        for(const n of next){if(found.size===arg.limit){entry.truncated=true;break;}found.set(n.id,n);frontier.push(n.id);}
      }
      value=ordered([...found.values()]);
    }
    if(op==='union')value=ordered(arg.flatMap(r=>nodes(ref(r))));
    if(op==='count')value=incomplete?null:nodes(ref(arg)).length;
    if(op==='plan'){const from=single(arg.from),target=arg.target?single(arg.target):null;value=from&&(!arg.target||target)?additionPlan(graph,{mode:arg.mode,from:from.id,target:target?.id,role:arg.role}):null;if(!value)entry.status='blocked';}
    if(op==='judge'){
      const context=ordered(arg.context.flatMap(r=>nodes(ref(r))));if(context.length>32)bad('judge context exceeds 32 nodes');entry.nodeIds=ids(context);
      try{
        if(incomplete){entry.status='incomplete';value=Object.fromEntries(Object.keys(arg.questions).map(id=>[id,{score:null,value:null}]));}
        else{if(!judge)throw Error('judge unavailable');const result=await judge({graph,nodes:context,focusIds:env.focus.map(n=>n.id),questions:arg.questions});
        if(!result?.scores||Object.keys(result.scores).length!==Object.keys(arg.questions).length)throw Error('invalid judge result');
        value=Object.fromEntries(Object.keys(arg.questions).map(id=>{const score=result.scores[id];if(!Number.isFinite(score)||score<0||score>1)throw Error('invalid judge score');return [id,{score,value:score>=arg.threshold.yes?true:score<=arg.threshold.no?false:null}];}));
        entry.judgments=value;}
      }catch{entry.status='failed';value=Object.fromEntries(Object.keys(arg.questions).map(id=>[id,{score:null,value:null}]));}
    }
    if(entry.truncated||incomplete){partial.add(step.let);entry.incomplete=true;}
    env[step.let]=value;entry.bind=step.let;if(Array.isArray(value))entry.nodeIds=ids(value);else if(op==='count')entry.count=value;
  }
  return {program:p.id,outputs,trace};
}

import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,readFile,rm,access} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {execFileSync} from 'node:child_process';
import {repositorySkills,placeSkills,mergeGuide,applySetup,prepareDocumentRuntime} from '../public/tmgo-document-runner.mjs';
import {setupManifest,setupUpdate} from '../functions/mcp-work.mjs';
import {hash} from '../functions/workspace-common.mjs';

test('selected skills and their scripts are discoverable by all clients; only managed copies are removed',async()=>{
 const root=await mkdtemp(join(tmpdir(),'tmgo-native-skills-')),ref='a'.repeat(40),repo=join(root,'repo');
 try{
  const source=join(root,'source','snapshot','skills','writing');await mkdir(join(source,'scripts'),{recursive:true});
  await writeFile(join(source,'SKILL.md'),'---\nname: writing\ndescription: Write a report.\n---\nUse scripts/check.js.');
  await writeFile(join(source,'scripts','check.js'),'console.log("verified");');
  execFileSync('tar',['-czf',join(root,'bundle.tgz'),'-C',join(root,'source'),'snapshot']);
  const get=async()=>({ok:true,arrayBuffer:async()=>{const b=await readFile(join(root,'bundle.tgz'));return b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength);}});
  const selected=[{id:'writing',name:'Writing',repo:'team/skills',ref,path:'skills/writing'}];
  const placed=await repositorySkills(repo,selected,{cache:join(root,'cache'),get});
  await applySetup(repo,{version:'test',setup:{},packages:selected,skillFiles:placed});
  for(const folder of ['.agents/skills','.claude/skills']){
   assert.equal(execFileSync('node',[join(repo,folder,'tmgo-writing','scripts','check.js')],{encoding:'utf8'}).trim(),'verified');
   await mkdir(join(repo,folder,'personal'),{recursive:true});await writeFile(join(repo,folder,'personal','SKILL.md'),'personal skill');
  }
  assert.match(await readFile(join(repo,'AGENTS.md'),'utf8'),/\.tmgo\/team-skills\/writing\/SKILL\.md/);
  await repositorySkills(repo,[],{cache:join(root,'cache'),get});
  for(const folder of ['.agents/skills','.claude/skills']){
   await assert.rejects(access(join(repo,folder,'tmgo-writing')));
   assert.equal(await readFile(join(repo,folder,'personal','SKILL.md'),'utf8'),'personal skill');
  }
  await mkdir(join(repo,'.agents','skills','tmgo-writing'),{recursive:true});await writeFile(join(repo,'.agents','skills','tmgo-writing','SKILL.md'),'my original');
  await assert.rejects(repositorySkills(repo,selected,{cache:join(root,'cache'),get}),/기존 개인 스킬/);
  assert.equal(await readFile(join(repo,'.agents','skills','tmgo-writing','SKILL.md'),'utf8'),'my original');
 }finally{await rm(root,{recursive:true,force:true});}
});

test('a missing selected skill fails visibly instead of returning an empty successful list',async()=>{
 const root=await mkdtemp(join(tmpdir(),'tmgo-missing-skill-'));
 try{await assert.rejects(placeSkills(root,[{id:'writing',repo:'team/skills',ref:'b'.repeat(40),name:'Writing'}],{cache:join(root,'cache'),get:async()=>({ok:false,status:404})}),/Writing.*404/);}
 finally{await rm(root,{recursive:true,force:true});}
});

test('a new skill protocol invalidates a previously applied catalog without changing the team selection',()=>{
 const project={aiTeamPackages:['docx']},manifest=setupManifest(project),legacy=hash(JSON.stringify({setup:manifest.setup,packages:manifest.packages})).slice(0,16);
 const own={aiSetupApplied:{p:{version:legacy,packages:['docx'],refs:{docx:manifest.packages[0].ref},setupHash:hash(JSON.stringify(manifest.setup))}}};
 assert.notEqual(manifest.version,legacy);assert.equal(setupUpdate(project,own,'p').applied,false);
});

test('the shared guide upgrades only its own block and never downgrades a newer guide',()=>{
 const guide='<!-- tmgo:start v24 -->\nnew guide\n<!-- tmgo:end -->\n',before='personal intro\n<!-- tmgo:start v23 -->\nold guide\n<!-- tmgo:end -->\npersonal footer';
 assert.equal(mergeGuide(before,guide),'personal intro\n'+guide+'personal footer');
 assert.equal(mergeGuide(before.replace('v23','v25'),guide),before.replace('v23','v25'));
});

test('document runtime preparation is scoped to selected document skills and fails before marking readiness',async()=>{
 const root=await mkdtemp(join(tmpdir(),'tmgo-doc-runtime-')),calls=[];
 try{
  assert.deepEqual(await prepareDocumentRuntime(root,[{id:'frontend-design'}],{run:async()=>{throw Error('not needed');}}),{});
  await assert.rejects(prepareDocumentRuntime(root,[{id:'docx'}],{run:async(cmd,args)=>{calls.push([cmd,args]);throw Error('offline');}}),/실행 환경.*offline/);
  assert.equal(calls.length,1);assert.ok(calls[0][1].includes('docx@9.6.1'));assert.ok(!calls[0][1].includes('pptxgenjs@4.0.1'));
  assert.ok(calls[0][1].includes(root));await assert.rejects(access(join(root,'.tmgo-runtime.json')));
 }finally{await rm(root,{recursive:true,force:true});}
});

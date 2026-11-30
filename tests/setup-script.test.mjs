import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdirSync,symlinkSync,writeFileSync} from 'node:fs';
import {mkdtemp,readFile,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {SETUP_VERSION} from '../functions/mcp.mjs';
import {marketplace,claudeSetup,pluginFiles,codexPluginFiles,antigravityPluginFiles,MCP_LOADER} from '../functions/tmgo-plugin.mjs';
import {TEAM_AI_CATALOG} from '../functions/team-ai-catalog.mjs';
import {setupManifest} from '../functions/mcp-work.mjs';

test('PaperOrchestra is an opt-in, pinned Python harness with prerequisites sent to the AI',()=>{
  assert.ok(!setupManifest({}).packages.some(p=>p.id==='paper-orchestra'));
  const {packages}=setupManifest({aiTeamPackages:['paper-orchestra']}),[paper]=packages;
  assert.equal(paper.category,'harness');assert.equal(paper.purpose,'보고서');
  assert.equal(paper.repo,'google-research/paper-orchestra');assert.match(paper.ref,/^[a-f0-9]{40}$/);
  assert.match(paper.setup.requirements.join(' '),/Python 3\.11.*Gemini.*pdflatex/);
  assert.match(paper.setup.instructions.join(' '),/complete_setup_update/);
  assert.deepEqual(claudeSetup(packages).other,['paper-orchestra']);
  assert.ok(!marketplace('a'.repeat(64)).plugins.some(p=>p.name==='paper-orchestra'),'it is not an installable Claude plugin');
});

test('the marketplace pins every catalog skill and plugin, and a single anthropics skill is its own plugin root',()=>{
  const m=marketplace('a'.repeat(64)),byName=Object.fromEntries(m.plugins.map(p=>[p.name,p]));
  assert.equal(byName.tmgo.source.source,'archive');assert.equal(byName.tmgo.version,`${SETUP_VERSION.slice(1)}.0.0`);
  assert.deepEqual(byName.docx.source,{source:'git-subdir',url:'https://github.com/anthropics/skills.git',path:'skills/docx',sha:TEAM_AI_CATALOG.docx.ref});
  assert.deepEqual(byName.docx.skills,['./'],'naming the folder from the repo root also loads the repo\'s skills/ (19 skills)');
  assert.deepEqual(byName.ponytail.source,{source:'github',repo:'DietrichGebert/ponytail',sha:TEAM_AI_CATALOG.ponytail.ref});
  assert.equal(byName.inspector,undefined,'a harness tool is not a plugin');
  // The plugin's MCP server is the local connector that uses the runner's approval (one connection per person and AI).
  const files=pluginFiles('# skill'),server=JSON.parse(files['.mcp.json']).mcpServers.tmgo;
  assert.equal(server.command,'node');assert.deepEqual(server.args.slice(-1),['claude']);assert.match(server.args[1],/\.tmgo.*tmgo-runner\.mjs.*serveMcp/);
  const s=claudeSetup([TEAM_AI_CATALOG.docx,TEAM_AI_CATALOG.inspector],['docx','unslop']);
  assert.deepEqual(Object.keys(s.settings.enabledPlugins),['tmgo@tmgo','docx@tmgo']);
  assert.ok(s.commands.includes('claude plugin uninstall unslop@tmgo --scope project'));
  assert.deepEqual(s.other,['inspector']);
});

test('the Codex marketplace resolves the packaged skill and MCP from the installed plugin root',()=>{
  const files=codexPluginFiles('# skill');
  const catalog=JSON.parse(files['.agents/plugins/marketplace.json']);
  assert.equal(catalog.name,'tmgo-codex');
  const [entry]=catalog.plugins,root=entry.source.path.slice(2);
  const plugin=JSON.parse(files[root+'/.codex-plugin/plugin.json']);
  assert.equal(plugin.name,entry.name);
  assert.equal(plugin.version,JSON.parse(pluginFiles('# skill')['.claude-plugin/plugin.json']).version,'every client advances with the same setup version');
  assert.equal(files[root+'/'+plugin.skills.slice(2)+'team-decisions/SKILL.md'],'# skill');
  assert.deepEqual(JSON.parse(files[root+'/'+plugin.mcpServers.slice(2)]).mcpServers.tmgo.args.slice(-1),['codex']);
});

test('the Antigravity package contains its own manifest, remote MCP and shared skill',()=>{
  const files=antigravityPluginFiles('# skill');
  assert.equal(JSON.parse(files['plugin.json']).name,'tmgo');
  assert.deepEqual(Object.keys(JSON.parse(files['mcp_config.json']).mcpServers),['team'],'the tool keeps its name (tmgo_team)');
  assert.equal(files['skills/team-decisions/SKILL.md'],'# skill');
});

const pubUrl=new URL('../public',import.meta.url),pub=fileURLToPath(pubUrl),script=join(pub,'setup.sh');
const run=cwd=>execFileSync('sh',[script],{cwd,env:{PATH:'/usr/bin:/bin',TMGO_BASE:pubUrl.href},encoding:'utf8'});

test('setup.sh replaces an older tmgo block, keeps the rest, and adds the .gitignore lines once',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'tmgo-setup-'));
  await writeFile(join(dir,'AGENTS.md'),'# 우리 규칙\n\n<!-- tmgo:start v6 -->\n옛 안내\n<!-- tmgo:end -->\n\n<!-- tmgo:team:start x -->\n팀 설정\n<!-- tmgo:team:end -->\n\n끝 문단\n');
  await writeFile(join(dir,'.gitignore'),'node_modules\n.env\n');
  run(dir);run(dir);
  const agents=await readFile(join(dir,'AGENTS.md'),'utf8'),ignore=await readFile(join(dir,'.gitignore'),'utf8');
  assert.match(agents,new RegExp(`<!-- tmgo:start ${SETUP_VERSION} -->`));
  assert.doesNotMatch(agents,/옛 안내|tmgo:start v6/);
  assert.equal(agents.match(/<!-- tmgo:start/g).length,1);
  assert.match(agents,/^# 우리 규칙[\s\S]*팀 설정[\s\S]*끝 문단\n$/,'outside the block stays, the team block too');
  for(const line of ['.claude/settings.local.json','CLAUDE.local.md','.env','.env.*','!.env.example'])assert.equal(ignore.split('\n').filter(l=>l===line).length,1,line);
  assert.match(await readFile(join(dir,'.claude/skills/team-decisions/SKILL.md'),'utf8'),new RegExp(`tmgo-setup ${SETUP_VERSION}`));
  assert.match(await readFile(join(dir,'.mcp.json'),'utf8'),/"tmgo"/);
});

test('the plugin loader starts the connector from ~/.tmgo on any system, and Antigravity names its own AI', async()=>{
  const ag=JSON.parse(antigravityPluginFiles('# skill')['mcp_config.json']).mcpServers.team;
  assert.deepEqual(ag.args,['-e',MCP_LOADER,'antigravity']);
  // Without the runner file it says what to do instead of hanging (stdout stays clean for the MCP channel).
  const home=await mkdtemp(join(tmpdir(),'tmgo-home-'));
  let err='';try{execFileSync(process.execPath,['-e',MCP_LOADER,'claude'],{env:{HOME:home,USERPROFILE:home},encoding:'utf8',stdio:['ignore','pipe','pipe']});}catch(e){err=e.stderr;assert.equal(e.stdout,'');}
  assert.match(err,/연결 프롬프트를 다시 실행/);
});

test('MCP_LOADER resolves custom install dir via pointer file, ignores symlinks and stale pointers, and honors TMGO_STATE_DIR', async()=>{
  const home=await mkdtemp(join(tmpdir(),'tmgo-ptr-home-'));
  const xdg=join(home,'.config'),customDir=join(home,'tools','tmgo'),defaultDir=join(home,'.tmgo');
  mkdirSync(join(xdg,'tmgo'),{recursive:true});
  mkdirSync(customDir,{recursive:true});
  mkdirSync(defaultDir,{recursive:true});
  writeFileSync(join(customDir,'tmgo-runner.mjs'),"export function serveMcp(p){process.stdout.write('CUSTOM:'+p+'\\n');}\n");
  writeFileSync(join(defaultDir,'tmgo-runner.mjs'),"export function serveMcp(p){process.stdout.write('DEFAULT:'+p+'\\n');}\n");
  const ptr=join(xdg,'tmgo','install-dir');
  writeFileSync(ptr,customDir+'\n');
  const outCustom=execFileSync(process.execPath,['-e',MCP_LOADER,'claude'],{env:{HOME:home,USERPROFILE:home,XDG_CONFIG_HOME:xdg},encoding:'utf8'});
  assert.equal(outCustom,'CUSTOM:claude\n');

  // Symlinked pointer is ignored for safety.
  const alt=join(home,'alt-target');writeFileSync(alt,customDir+'\n');
  execFileSync('rm',['-f',ptr]);symlinkSync(alt,ptr);
  const outSym=execFileSync(process.execPath,['-e',MCP_LOADER,'claude'],{env:{HOME:home,USERPROFILE:home,XDG_CONFIG_HOME:xdg},encoding:'utf8'});
  assert.equal(outSym,'DEFAULT:claude\n');

  // Stale pointer (missing tmgo-runner.mjs) falls back to default ~/.tmgo.
  execFileSync('rm',['-f',ptr,join(customDir,'tmgo-runner.mjs')]);
  writeFileSync(ptr,customDir+'\n');
  const outStale=execFileSync(process.execPath,['-e',MCP_LOADER,'codex'],{env:{HOME:home,USERPROFILE:home,XDG_CONFIG_HOME:xdg},encoding:'utf8'});
  assert.equal(outStale,'DEFAULT:codex\n');

  // Explicit TMGO_STATE_DIR wins over pointer and default.
  writeFileSync(join(customDir,'tmgo-runner.mjs'),"export function serveMcp(p){process.stdout.write('ENV:'+p+'\\n');}\n");
  const outEnv=execFileSync(process.execPath,['-e',MCP_LOADER,'antigravity'],{env:{HOME:home,USERPROFILE:home,XDG_CONFIG_HOME:xdg,TMGO_STATE_DIR:customDir},encoding:'utf8'});
  assert.equal(outEnv,'ENV:antigravity\n');
});

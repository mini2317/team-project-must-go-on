// Claude Code gets the team setup as plugins (2026-11-21, user: "플러그인으로 바꾸고", wiki/team-setup-distribution.md).
// One public marketplace on our site lists the tmgo plugin (the MCP server and the team decisions skill, served as a zip
// because the service repository is private) and every catalog skill or plugin pinned to its commit. A team turns on what
// its owner picked with enabledPlugins in the repository's .claude/settings.json; the selection itself stays private.
import {TEAM_AI_CATALOG} from './team-ai-catalog.mjs';

// The setup files' version (public/tmgo-skill.md, tmgo-agents.md, the tmgo plugin). Raising it makes every connected AI offer to update them.
export const SETUP_VERSION='v33',ORIGIN_URL='https://team-project-must-go-on.web.app';
export const MARKETPLACE='tmgo',MARKETPLACE_URL=`${ORIGIN_URL}/marketplace.json`,PLUGIN_ZIP=`${ORIGIN_URL}/plugins/tmgo.zip`;
const PLUGIN_VERSION=`${SETUP_VERSION.slice(1)}.0.0`;
// Repositories with no plugin.json of their own: the plugin root is the one skill folder (git-subdir) and the entry is the
// manifest. Naming the folder in skills from the repository root is not enough: the repository's skills/ loads too (tried
// 2026-11-21: docx brought all 19 anthropics/skills skills).
const ENTRY_MANIFEST=new Set(['anthropics/skills']);

export const isPlugin=p=>['skill','plugins'].includes(p.category);

// One connection per person and AI (2026-11-22, user: "여전히 플러그인 연결이 2개인거니..? 하나로 하라니까"): the plugin's MCP server is
// the connector in the runner file the setup puts at ~/.tmgo/tmgo-runner.mjs (public/tmgo-document-runner.mjs serveMcp). It uses
// the runner's browser approval, so the AI app does not sign in on its own and the person's connection list shows one line.
// node -e finds the file from the home folder on every system without the app expanding ~ or $HOME.
export const MCP_LOADER="const fs=require('fs'),path=require('path'),os=require('os');let d=process.env.TMGO_STATE_DIR||'';if(!d){const ptr=process.platform==='win32'?path.join(process.env.APPDATA||path.join(os.homedir(),'AppData','Roaming'),'tmgo','install-dir'):path.join(process.env.XDG_CONFIG_HOME||path.join(os.homedir(),'.config'),'tmgo','install-dir');try{if(!fs.lstatSync(ptr).isSymbolicLink()){const s=fs.readFileSync(ptr,'utf8').trim();if(path.isAbsolute(s)&&fs.existsSync(path.join(s,'tmgo-runner.mjs')))d=s;}}catch{}}const p=path.join(d||path.join(os.homedir(),'.tmgo'),'tmgo-runner.mjs');if(!fs.existsSync(p)){console.error('내 AI 연결이 없어요. 팀플의 AI 연결 프롬프트를 다시 실행해 주세요.');process.exit(1)}import(require('url').pathToFileURL(p).href).then(m=>m.serveMcp(process.argv[1])).catch(e=>{console.error(e.message);process.exit(1)})";
export const mcpServer=provider=>({command:'node',args:['-e',MCP_LOADER,provider]});
const mcpJson=(provider,name='tmgo')=>JSON.stringify({mcpServers:{[name]:mcpServer(provider)}},null,2)+'\n';

// The tmgo plugin's files, by path inside the zip.
export function pluginFiles(skill,runner,writingSkill){
  return {
    '.claude-plugin/plugin.json':JSON.stringify({name:'tmgo',version:PLUGIN_VERSION,description:'팀고(TMGO): 팀 결정을 읽고 작업을 돌려주는 MCP 서버와 팀 결정 스킬',homepage:ORIGIN_URL},null,2)+'\n',
    '.mcp.json':mcpJson('claude'),
    'skills/team-decisions/SKILL.md':skill,
    ...(writingSkill?{'skills/audience-document/SKILL.md':writingSkill}:{}),
    ...(runner?{'scripts/tmgo-document-runner.mjs':runner}:{})
  };
}

export function codexPluginFiles(skill,runner,writingSkill){
  const name='tmgo',displayName='팀고(TMGO)',root='plugins/tmgo';
  const manifest={name,version:PLUGIN_VERSION,description:'팀 결정과 슬라이드·보고서 요청을 읽고 결과를 올립니다.',homepage:ORIGIN_URL,
    skills:'./skills/',mcpServers:'./.mcp.json',interface:{displayName}};
  const catalog={name:'tmgo-codex',interface:{displayName},
    plugins:[{name,source:{source:'local',path:'./'+root},policy:{installation:'AVAILABLE',authentication:'ON_INSTALL'},category:'Productivity'}]};
  const shared=pluginFiles(skill);
  return {
    '.agents/plugins/marketplace.json':JSON.stringify(catalog,null,2)+'\n',
    [root+'/.codex-plugin/plugin.json']:JSON.stringify(manifest,null,2)+'\n',
    [root+'/.mcp.json']:mcpJson('codex'),
    [root+'/skills/team-decisions/SKILL.md']:shared['skills/team-decisions/SKILL.md'],
    ...(writingSkill?{[root+'/skills/audience-document/SKILL.md']:writingSkill}:{}),
    ...(runner?{[root+'/scripts/tmgo-document-runner.mjs']:runner}:{})
  };
}

export function antigravityPluginFiles(skill,runner,writingSkill){
  const manifest={$schema:'https://antigravity.google/schemas/v1/plugin.json',name:'tmgo',displayName:'팀고(TMGO)',version:PLUGIN_VERSION,
    description:'팀 결정과 슬라이드·보고서 요청을 읽고 결과를 올립니다.',homepage:ORIGIN_URL};
  return {
    'plugin.json':JSON.stringify(manifest,null,2)+'\n',
    'mcp_config.json':mcpJson('antigravity','team'),
    'skills/team-decisions/SKILL.md':skill,
    ...(writingSkill?{'skills/audience-document/SKILL.md':writingSkill}:{}),
    ...(runner?{'scripts/tmgo-document-runner.mjs':runner}:{})
  };
}

export function marketplace(zipSha256){
  const entry=p=>ENTRY_MANIFEST.has(p.repo)
    ?{name:p.id,description:p.description,source:{source:'git-subdir',url:`https://github.com/${p.repo}.git`,path:p.path,sha:p.ref},strict:false,skills:['./']}
    :{name:p.id,description:p.description,source:{source:'github',repo:p.repo,sha:p.ref}};
  return {name:MARKETPLACE,owner:{name:'팀고(TMGO)',url:ORIGIN_URL},metadata:{description:'팀고(TMGO)의 팀 결정 연결과 팀 AI 카탈로그'},
    plugins:[{name:'tmgo',description:'팀 결정 MCP 서버와 팀 결정 스킬',version:PLUGIN_VERSION,source:{source:'archive',url:PLUGIN_ZIP,sha256:zipSha256}},
      ...Object.values(TEAM_AI_CATALOG).filter(isPlugin).map(entry)]};
}

// What get_setup_update tells Claude Code for this project's picks: the settings to merge and the same as commands.
export function claudeSetup(packages,previous=[]){
  // A tool the team added by its GitHub address is not in the marketplace; the AI applies it from its pinned source (other).
  const picked=packages.filter(p=>isPlugin(p)&&!p.custom).map(p=>p.id),dropped=previous.filter(id=>!picked.includes(id)&&isPlugin(TEAM_AI_CATALOG[id]||{}));
  const scope='--scope project';
  return {
    settings:{extraKnownMarketplaces:{[MARKETPLACE]:{source:{source:'url',url:MARKETPLACE_URL}}},
      enabledPlugins:Object.fromEntries(['tmgo',...picked].map(id=>[`${id}@${MARKETPLACE}`,true]))},
    commands:[`claude plugin marketplace add ${MARKETPLACE_URL} ${scope}`,`claude plugin marketplace update ${MARKETPLACE}`,
      ...['tmgo',...picked].map(id=>`claude plugin install ${id}@${MARKETPLACE} ${scope}`),
      ...dropped.map(id=>`claude plugin uninstall ${id}@${MARKETPLACE} ${scope}`)],
    other:packages.filter(p=>!isPlugin(p)||p.custom).map(p=>p.id)
  };
}

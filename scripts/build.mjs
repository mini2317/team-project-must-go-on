import {EVIDENCE_TYPES} from '../functions/evidence-types.mjs';
import {DISCUSSION_LOOKS} from '../functions/project-types.mjs';
import {SLIDE_KINDS,OTHER_SLIDE} from '../functions/slide-kinds.mjs';
import {mkdir,readFile,readdir,writeFile,rm} from 'node:fs/promises';
import {dirname} from 'node:path';
import {createHash} from 'node:crypto';
import {loadFirebaseConfig} from './firebase-config.mjs';
import {build as bundle} from 'esbuild';
import {execFileSync} from 'node:child_process';
import {pluginFiles,codexPluginFiles,antigravityPluginFiles,marketplace} from '../functions/tmgo-plugin.mjs';
export const assets=['pretendard-400.woff2','pretendard-500.woff2','pretendard-600.woff2','pretendard-700.woff2','pretendard.LICENSE.txt','tmgo-logo.png','tmgo-logo-wide.png','local-project-folder.mjs','help-review.webp','help-meeting.webp','help-decisions.webp','help-ai.webp','help-documents.webp','help-guide.mjs','welcome-scene.mjs','claude-mark.svg','notion-mark.svg','image-cache.mjs','meeting-import.mjs','demo-mode.mjs','document-styles.mjs','tmgo-document-writing.md','tmgo-document-kit-v1.json','tmgo-document-kit-v2.json','decision-placement.mjs','text-merge.mjs','meeting-documents.mjs','team-ai-catalog.mjs','document-models.mjs','tmgo-document-runner.mjs','setup-consent-claude.png','setup-consent-codex.png','setup-consent-antigravity.png','setup-run-claude.png','setup-run-codex.png','setup-run-antigravity.png','setup-runner-on.png','setup-timeline.png','codex-mark.png','antigravity-mark.svg','inspector-mark.svg','promptfoo-mark.svg','spec-kit-mark.webp','ponytail-mark.png','setup.sh','setup.ps1','tmgo-skill.md','tmgo-agents.md','solution-table.mjs','solution-table.css','idea-context.mjs','delegate-control.mjs','workspace-tabs.mjs','anonymize.mjs','meetmap-view.mjs','coach-marks.mjs','discussion-workspace.mjs','discussion-results.mjs','editor-kit.mjs','editor.LICENSE.txt','node-preview.mjs','document-writer.mjs','notion.mjs','index.html','review-guide.mjs','privacy.html','terms.html','app.js','style.css','account.mjs','workspace.mjs','project-schema.mjs','project-data.mjs','source-document.mjs','document-prompt.mjs','outline-markdown.mjs','method-preparation.mjs','meeting-workbench.mjs','map-markdown.mjs','nodify-view.mjs','nodify-map.mjs','slide-composer.mjs','shared-preparation.mjs','draft-merge.mjs','problem-choice.mjs','live-project.mjs','live-slides.mjs','outline-merge.mjs','workspace-graph.mjs','first-session.mjs','spans.mjs','preparation-form.mjs','evidence.mjs','evidence-types.mjs','slide-kinds.mjs','image-editor.mjs','reorder.mjs','meeting.mjs','history.mjs','markdown-preview.mjs','marked.mjs','marked.LICENSE.txt','schedule-import.mjs','pdf.mjs','pdf.worker.mjs','pdf.LICENSE.txt','agenda-deck.mjs','presentation-questions.mjs','weight-triangle.mjs','qa-document.mjs','meeting-notes.mjs','content-translation.mjs','goal-planner.mjs','route-planner.mjs','route-plan.mjs','goal-planning.mjs','dagre.mjs','dagre.LICENSE.txt','qrcode.mjs','locale.mjs','project-types.mjs','preparation-graph.mjs','agendas.mjs','relation-reviews.mjs','mindmap-method.mjs','workbench-ops.mjs','graph-rules.mjs','schedule.mjs','firebase-config.mjs','firebase-app.js','firebase-auth.js','firebase-functions.js','firebase-storage.js','firebase-database.js'];
const localeDictionaries=Object.fromEntries(await Promise.all(['ko','en','zh','ja'].map(async lang=>[lang,JSON.parse(await readFile(`public/locales/${lang}.json`,'utf8'))])));
const emulators=!process.argv.includes('--production')&&process.env.FIREBASE_EMULATORS==='1';
const config=emulators?{apiKey:'demo-key',authDomain:'demo-teamflow.firebaseapp.com',projectId:'demo-teamflow',storageBucket:'demo-teamflow.appspot.com',appId:'1:123:web:demo'}:await loadFirebaseConfig();
const editor=await bundle({entryPoints:['public/editor-kit.mjs'],bundle:true,write:false,format:'esm',platform:'browser',minify:true,metafile:true,legalComments:'none'});
const packages=[...new Set(Object.keys(editor.metafile.inputs).map(path=>path.match(/^(.*node_modules\/(?:@[^/]+\/)?[^/]+)/)?.[1]).filter(Boolean))].sort();
const notices=await Promise.all(packages.map(async dir=>{const pkg=JSON.parse(await readFile(dir+'/package.json','utf8'));for(const file of ['LICENSE','LICENSE.txt','LICENSE.md','LICENSE-MIT.txt'])try{return pkg.name+' '+pkg.version+'\n'+await readFile(dir+'/'+file,'utf8');}catch{}throw Error('Missing editor dependency license: '+pkg.name);}));
const sources=await Promise.all(assets.map(async file=>{
  if(/\.(?:png|webp|woff2)$/.test(file))return readFile(`public/${file}`);
  if(file==='editor-kit.mjs')return editor.outputFiles[0].text;
  if(file==='editor.LICENSE.txt')return notices.join('\n\n');
  if(file==='firebase-config.mjs')return `export const firebaseConfig=${JSON.stringify(config)};\nexport const firebaseRuntime=${JSON.stringify({emulators})};\n`;
  if(file==='locale.mjs')return (await readFile('public/locale.mjs','utf8')).replace('__LOCALE_DICTIONARIES__',JSON.stringify(localeDictionaries));
  if(file==='dagre.mjs')return (await readFile('node_modules/@dagrejs/dagre/dist/dagre.esm.js','utf8')).replaceAll('dagre.esm.js.LEGAL.txt','dagre.LICENSE.txt').replace(/^\/\/# sourceMappingURL=.*$/gm,'');
  if(file==='dagre.LICENSE.txt')return await readFile('node_modules/@dagrejs/dagre/dist/dagre.esm.js.LEGAL.txt','utf8');
  if(file==='marked.LICENSE.txt')return await readFile('node_modules/marked/LICENSE','utf8');
  if(file==='marked.mjs')return await readFile('node_modules/marked/lib/marked.esm.js','utf8');
  // pdf.js reads a picked PDF for 일정 가져오기; it is fetched only then.
  if(file==='pdf.mjs'||file==='pdf.worker.mjs')return (await readFile(`node_modules/pdfjs-dist/build/${file.replace('.mjs','.min.mjs')}`,'utf8')).replace(/^\/\/# sourceMappingURL=.*$/gm,'');
  if(file==='pdf.LICENSE.txt')return await readFile('node_modules/pdfjs-dist/LICENSE','utf8');
  if(file==='qrcode.mjs')return await readFile('node_modules/qrcode-generator/dist/qrcode.mjs','utf8');
  const vendor=['firebase-app.js','firebase-auth.js','firebase-functions.js','firebase-storage.js','firebase-database.js'].includes(file);
  const source=await readFile(vendor?`node_modules/firebase/${file}`:['project-types.mjs','document-styles.mjs','meeting-documents.mjs','text-merge.mjs','team-ai-catalog.mjs','anonymize.mjs','discussion-results.mjs','preparation-graph.mjs','agendas.mjs','relation-reviews.mjs','mindmap-method.mjs','workbench-ops.mjs','graph-rules.mjs','schedule.mjs','evidence-types.mjs','slide-kinds.mjs','goal-planning.mjs','route-plan.mjs','outline-merge.mjs','problem-choice.mjs','nodify-map.mjs','project-schema.mjs','review-guide.mjs','document-models.mjs'].includes(file)?`functions/${file}`:`public/${file}`,'utf8');
  // Browsers get the session definition and the NODE_TYPES node files inlined, so no JSON-module import support is needed.
  if(file==='project-types.mjs'){const imports=[...source.matchAll(/^import (\w+) from '\.\/([\w/-]+\.json)' with \{type:'json'\};$/gm)];if(!imports.some(m=>m[2]==='session-definition.json'))throw new Error('project-types.mjs: session definition import not found');let out=source;for(const [line,name,path] of imports)out=out.replace(line,`const ${name}=${JSON.stringify(JSON.parse(await readFile(`functions/${path}`,'utf8')))};`);return out;}
  // Node colors are declared once in NODE_TYPES; the stylesheet gets one rule per role for map cards and link symbols.
  if(file==='style.css'){const marker='/* NODE_TYPES node colors (filled in by the build from functions/node-types/) */',dir='functions/node-types',nodes=(await Promise.all((await readdir(dir)).filter(f=>f.endsWith('.json')).sort().map(async f=>JSON.parse(await readFile(`${dir}/${f}`,'utf8'))))).filter(n=>n.role);if(!source.includes(marker))throw new Error('style.css: NODE_TYPES marker not found');return source.replace(marker,nodes.filter(n=>n.colors).map(({role,colors:c})=>`.cloud-map-node.role-${role},.elab-card.role-${role}{--node-head:${c.head};--node-ink:${c.ink};--node-line:${c.line}}.neighbor-symbol.role-${role}{background:${c.line};color:${c.ink}}`).join('\n')+'\n'+EVIDENCE_TYPES.map(({id,colors:c})=>`.evidence-kind-${id}{--kind-bg:${c.bg};--kind-ink:${c.ink}}`).join('\n')+'\n'+Object.entries(DISCUSSION_LOOKS).map(([id,{colors:c}])=>`.discussion-look-${id}{--look-bg:${c.bg};--look-ink:${c.ink}}`).join('\n')+'\n'+[...SLIDE_KINDS,OTHER_SLIDE].map(({id,colors:c})=>`.slide-kind-${id}{--look-bg:${c.bg};--look-ink:${c.ink}}`).join('\n'));}
  return vendor?source.replace(/https:\/\/www\.gstatic\.com\/firebasejs\/[^/]+\/firebase-app\.js/g,'./firebase-app.js').replace(/^\/\/# sourceMappingURL=.*$/gm,''):source;
}));
const hash=createHash('sha256');
for(const source of sources)hash.update(source).update('\0');
const version=hash.update(process.env.FUNCTION_SUFFIX||'').digest('hex').slice(0,12);
await rm('dist',{recursive:true,force:true});
await mkdir('dist',{recursive:true});
for(const [index,file] of assets.entries()){
  if(Buffer.isBuffer(sources[index])){await writeFile(`dist/${file}`,sources[index]);continue;}
  const suffixed=file==='account.mjs'&&process.env.FUNCTION_SUFFIX?sources[index].replace("const FUNCTION_SUFFIX='';",`const FUNCTION_SUFFIX=${JSON.stringify(process.env.FUNCTION_SUFFIX)};`):sources[index];
  const source=suffixed.replaceAll('../node_modules/pdfjs-dist/build/pdf.min.mjs','./pdf.mjs').replaceAll('../node_modules/pdfjs-dist/build/pdf.worker.min.mjs','./pdf.worker.mjs').replaceAll('../node_modules/marked/lib/marked.esm.js','./marked.mjs').replaceAll('../node_modules/@dagrejs/dagre/dist/dagre.esm.js','./dagre.mjs').replace(/\.\.\/functions\/([\w-]+\.mjs)/g,'./$1').replace(/\.\/(local-project-folder\.mjs|help-guide\.mjs|welcome-scene\.mjs|image-cache\.mjs|meeting-import\.mjs|demo-mode\.mjs|document-styles\.mjs|decision-placement\.mjs|text-merge\.mjs|meeting-documents\.mjs|team-ai-catalog\.mjs|document-models\.mjs|anonymize\.mjs|meetmap-view\.mjs|solution-table\.mjs|solution-table\.css|idea-context\.mjs|delegate-control\.mjs|workspace-tabs\.mjs|coach-marks\.mjs|discussion-workspace\.mjs|discussion-results\.mjs|editor-kit\.mjs|node-preview\.mjs|document-writer\.mjs|notion\.mjs|app\.js|style\.css|account\.mjs|workspace\.mjs|project-data\.mjs|source-document\.mjs|document-prompt\.mjs|outline-markdown\.mjs|map-markdown\.mjs|nodify-view\.mjs|nodify-map\.mjs|slide-kinds\.mjs|route-plan\.mjs|route-planner\.mjs|slide-composer\.mjs|shared-preparation\.mjs|draft-merge\.mjs|problem-choice\.mjs|live-project\.mjs|live-slides\.mjs|outline-merge\.mjs|workspace-graph\.mjs|project-schema\.mjs|review-guide\.mjs|first-session\.mjs|spans\.mjs|preparation-form\.mjs|evidence\.mjs|evidence-types\.mjs|image-editor\.mjs|reorder\.mjs|meeting\.mjs|history\.mjs|markdown-preview\.mjs|marked\.mjs|schedule-import\.mjs|pdf\.mjs|agenda-deck\.mjs|presentation-questions\.mjs|weight-triangle\.mjs|qa-document\.mjs|meeting-notes\.mjs|content-translation\.mjs|goal-planner\.mjs|goal-planning\.mjs|dagre\.mjs|qrcode\.mjs|locale\.mjs|project-types\.mjs|preparation-graph\.mjs|agendas\.mjs|relation-reviews\.mjs|mindmap-method\.mjs|workbench-ops\.mjs|meeting-workbench\.mjs|method-preparation\.mjs|graph-rules\.mjs|schedule\.mjs|firebase-config\.mjs|firebase-app\.js|firebase-auth\.js|firebase-functions\.js)(?=["'])/g,`./$1?v=${version}`);
  await writeFile(`dist/${file}`,source);
}
await writeFile('dist/.nojekyll','');
async function zipPlugin(name,entries){
  const stage=`dist/plugins/${name}`;
  for(const [path,contents] of Object.entries(entries)){
    const file=`${stage}/${path}`;
    await mkdir(dirname(file),{recursive:true});
    await writeFile(file,contents);
  }
  execFileSync('zip',['-q','-X','-r',`../${name}.zip`,'.'],{cwd:stage});
  await rm(stage,{recursive:true});
}
const [teamSkill,runner,writingSkill]=await Promise.all(['tmgo-skill.md','tmgo-document-runner.mjs','tmgo-document-writing.md'].map(file=>readFile('public/'+file,'utf8')));
await zipPlugin('tmgo',pluginFiles(teamSkill,runner,writingSkill));
await zipPlugin('tmgo-codex',codexPluginFiles(teamSkill,runner,writingSkill));
await zipPlugin('tmgo-antigravity',antigravityPluginFiles(teamSkill,runner,writingSkill));
await writeFile('dist/marketplace.json',JSON.stringify(marketplace(createHash('sha256').update(await readFile('dist/plugins/tmgo.zip')).digest('hex')),null,2)+'\n');
console.log(`정적 앱 빌드 완료: dist/ / Firebase 로그인 ${config?'설정됨':'미설정'}`);

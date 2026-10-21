import {mkdir,readFile,writeFile,rm} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {loadFirebaseConfig} from './firebase-config.mjs';
export const assets=['index.html','app.js','style.css','graph.mjs','mock.mjs','evidence-file.mjs','differentiation.mjs','differentiation-ui.mjs','account.mjs','workspace.mjs','workspace-graph.mjs','first-session.mjs','preparation-form.mjs','meeting.mjs','history.mjs','markdown-preview.mjs','marked.mjs','marked.LICENSE.txt','agenda-deck.mjs','dagre.mjs','dagre.LICENSE.txt','qrcode.mjs','locale.mjs','project-types.mjs','preparation-graph.mjs','agendas.mjs','firebase-config.mjs','firebase-app.js','firebase-auth.js','firebase-functions.js'];
const localeDictionaries=Object.fromEntries(await Promise.all(['ko','en','zh','ja'].map(async lang=>[lang,JSON.parse(await readFile(`public/locales/${lang}.json`,'utf8'))])));
const emulators=!process.argv.includes('--production')&&process.env.FIREBASE_EMULATORS==='1';
const config=emulators?{apiKey:'demo-key',authDomain:'demo-teamflow.firebaseapp.com',projectId:'demo-teamflow',appId:'1:123:web:demo'}:await loadFirebaseConfig();
const sources=await Promise.all(assets.map(async file=>{
  if(file==='firebase-config.mjs')return `export const firebaseConfig=${JSON.stringify(config)};\nexport const firebaseRuntime=${JSON.stringify({emulators})};\n`;
  if(file==='locale.mjs')return (await readFile('public/locale.mjs','utf8')).replace('__LOCALE_DICTIONARIES__',JSON.stringify(localeDictionaries));
  if(file==='dagre.mjs')return (await readFile('node_modules/@dagrejs/dagre/dist/dagre.esm.js','utf8')).replaceAll('dagre.esm.js.LEGAL.txt','dagre.LICENSE.txt').replace(/^\/\/# sourceMappingURL=.*$/gm,'');
  if(file==='dagre.LICENSE.txt')return await readFile('node_modules/@dagrejs/dagre/dist/dagre.esm.js.LEGAL.txt','utf8');
  if(file==='marked.LICENSE.txt')return await readFile('node_modules/marked/LICENSE','utf8');
  if(file==='marked.mjs')return await readFile('node_modules/marked/lib/marked.esm.js','utf8');
  if(file==='qrcode.mjs')return await readFile('node_modules/qrcode-generator/dist/qrcode.mjs','utf8');
  const vendor=['firebase-app.js','firebase-auth.js','firebase-functions.js'].includes(file);
  const source=await readFile(vendor?`node_modules/firebase/${file}`:['project-types.mjs','preparation-graph.mjs','agendas.mjs'].includes(file)?`functions/${file}`:`public/${file}`,'utf8');
  // Browsers get the session definition inlined, so no JSON-module import support is needed.
  if(file==='project-types.mjs'){const definition=await readFile('functions/session-definition.json','utf8'),line="import SESSION from './session-definition.json' with {type:'json'};";if(!source.includes(line))throw new Error('project-types.mjs: session definition import not found');return source.replace(line,`const SESSION=${JSON.stringify(JSON.parse(definition))};`);}
  return vendor?source.replace(/https:\/\/www\.gstatic\.com\/firebasejs\/[^/]+\/firebase-app\.js/g,'./firebase-app.js').replace(/^\/\/# sourceMappingURL=.*$/gm,''):source;
}));
const version=createHash('sha256').update(sources.join('\0')).digest('hex').slice(0,12);
await rm('dist',{recursive:true,force:true});
await mkdir('dist',{recursive:true});
for(const [index,file] of assets.entries()){
  const source=sources[index].replaceAll('../node_modules/marked/lib/marked.esm.js','./marked.mjs').replaceAll('../node_modules/@dagrejs/dagre/dist/dagre.esm.js','./dagre.mjs').replaceAll('../functions/project-types.mjs','./project-types.mjs').replaceAll('../functions/preparation-graph.mjs','./preparation-graph.mjs').replaceAll('../functions/agendas.mjs','./agendas.mjs').replace(/\.\/(app\.js|style\.css|graph\.mjs|mock\.mjs|evidence-file\.mjs|differentiation\.mjs|differentiation-ui\.mjs|account\.mjs|workspace\.mjs|workspace-graph\.mjs|first-session\.mjs|preparation-form\.mjs|meeting\.mjs|history\.mjs|markdown-preview\.mjs|marked\.mjs|agenda-deck\.mjs|dagre\.mjs|qrcode\.mjs|locale\.mjs|project-types\.mjs|preparation-graph\.mjs|agendas\.mjs|firebase-config\.mjs|firebase-app\.js|firebase-auth\.js|firebase-functions\.js)(?=["'])/g,`./$1?v=${version}`);
  await writeFile(`dist/${file}`,source);
}
await writeFile('dist/.nojekyll','');
console.log(`정적 앱 빌드 완료: dist/ / Firebase 로그인 ${config?'설정됨':'미설정'}`);

import {mkdir,readFile,writeFile,rm} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {loadFirebaseConfig} from './firebase-config.mjs';
export const assets=['index.html','app.js','style.css','graph.mjs','mock.mjs','evidence-file.mjs','differentiation.mjs','differentiation-ui.mjs','account.mjs','firebase-config.mjs','firebase-app.js','firebase-auth.js'];
const config=await loadFirebaseConfig();
const sources=await Promise.all(assets.map(async file=>{
  if(file==='firebase-config.mjs')return `export const firebaseConfig=${JSON.stringify(config)};\n`;
  const vendor=['firebase-app.js','firebase-auth.js'].includes(file);
  const source=await readFile(vendor?`node_modules/firebase/${file}`:`public/${file}`,'utf8');
  return vendor?source.replace(/https:\/\/www\.gstatic\.com\/firebasejs\/[^/]+\/firebase-app\.js/g,'./firebase-app.js').replace(/^\/\/# sourceMappingURL=.*$/gm,''):source;
}));
const version=createHash('sha256').update(sources.join('\0')).digest('hex').slice(0,12);
await rm('dist',{recursive:true,force:true});
await mkdir('dist',{recursive:true});
for(const [index,file] of assets.entries()){
  const source=sources[index].replace(/\.\/(app\.js|style\.css|graph\.mjs|mock\.mjs|evidence-file\.mjs|differentiation\.mjs|differentiation-ui\.mjs|account\.mjs|firebase-config\.mjs|firebase-app\.js|firebase-auth\.js)(?=["'])/g,`./$1?v=${version}`);
  await writeFile(`dist/${file}`,source);
}
await writeFile('dist/.nojekyll','');
console.log(`정적 앱 빌드 완료: dist/ · Firebase 로그인 ${config?'설정됨':'미설정'}`);

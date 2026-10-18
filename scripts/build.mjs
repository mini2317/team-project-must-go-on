import {mkdir,readFile,writeFile,rm} from 'node:fs/promises';
import {createHash} from 'node:crypto';
export const assets=['index.html','app.js','style.css','graph.mjs','mock.mjs','evidence-file.mjs','differentiation.mjs','differentiation-ui.mjs'];
const sources=await Promise.all(assets.map(file=>readFile(`public/${file}`,'utf8')));
const version=createHash('sha256').update(sources.join('\0')).digest('hex').slice(0,12);
await rm('dist',{recursive:true,force:true});
await mkdir('dist',{recursive:true});
for(const [index,file] of assets.entries()){
  const source=sources[index].replace(/\.\/(app\.js|style\.css|graph\.mjs|mock\.mjs|evidence-file\.mjs|differentiation\.mjs|differentiation-ui\.mjs)(?=["'])/g,`./$1?v=${version}`);
  await writeFile(`dist/${file}`,source);
}
await writeFile('dist/.nojekyll','');
console.log('정적 목업 빌드 완료: dist/');

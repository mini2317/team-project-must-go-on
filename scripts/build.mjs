import {mkdir,readFile,writeFile,rm,cp,readdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const ownAssets=['index.html','app.js','style.css','graph.mjs','mock.mjs','evidence-file.mjs'];
const pdfAssets=['pdf.min.mjs','pdf.worker.min.mjs'];
const cmaps=(await readdir('node_modules/pdfjs-dist/cmaps')).filter(name=>name.endsWith('.bcmap')).map(name=>'cmaps/'+name);
export const assets=[...ownAssets,...pdfAssets,'pdfjs-LICENSE',...cmaps];
const sources=await Promise.all(ownAssets.map(file=>readFile(`public/${file}`,'utf8')));
const version=createHash('sha256').update(sources.join('\0')+await readFile('node_modules/pdfjs-dist/package.json','utf8')).digest('hex').slice(0,12);
await rm('dist',{recursive:true,force:true});
await mkdir('dist/cmaps',{recursive:true});
for(const [index,file] of ownAssets.entries()){
  const source=sources[index].replace(/\.\/(app\.js|style\.css|graph\.mjs|mock\.mjs|evidence-file\.mjs|pdf\.min\.mjs|pdf\.worker\.min\.mjs)(?=["'])/g,`./$1?v=${version}`);
  await writeFile(`dist/${file}`,source);
}
for(const file of pdfAssets)await cp(`node_modules/pdfjs-dist/build/${file}`,`dist/${file}`);
for(const file of cmaps)await cp(`node_modules/pdfjs-dist/${file}`,`dist/${file}`);
await cp('node_modules/pdfjs-dist/LICENSE','dist/pdfjs-LICENSE');
await writeFile('dist/.nojekyll','');
console.log('정적 목업 빌드 완료: dist/');

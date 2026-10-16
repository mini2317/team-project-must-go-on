import {mkdir,copyFile,writeFile,rm} from 'node:fs/promises';
export const assets=['index.html','app.js','style.css','graph.mjs','mock.mjs'];
await rm('dist',{recursive:true,force:true});
await mkdir('dist',{recursive:true});
for(const file of assets)await copyFile(`public/${file}`,`dist/${file}`);
await writeFile('dist/.nojekyll','');
console.log('정적 목업 빌드 완료: dist/');

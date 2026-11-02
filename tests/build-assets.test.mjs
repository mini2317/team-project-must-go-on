import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readdir,readFile} from 'node:fs/promises';

// A public module imported by another but missing from the build list ships as a 404 and blanks the app (happened once with notion.mjs).
test('every public module that the app imports is in the build asset list',async()=>{
 const build=await readFile(new URL('../scripts/build.mjs',import.meta.url),'utf8'),assets=JSON.parse(build.match(/export const assets=(\[[^\]]*\])/)[1].replace(/'/g,'"'));
 const files=(await readdir(new URL('../public/',import.meta.url))).filter(f=>f.endsWith('.mjs')||f==='app.js'),missing=new Set();
 for(const file of files){const source=await readFile(new URL('../public/'+file,import.meta.url),'utf8');for(const [,name] of source.matchAll(/(?:from|import\()\s*['"]\.\/([\w.-]+\.m?js)['"]/g))if(!name.startsWith('firebase-')&&!assets.includes(name))missing.add(`${file} -> ${name}`);}
 assert.deepEqual([...missing],[]);
});

// A module the browser loads also needs its cache-busting version in import paths, and a shared functions module must be copied.
test('every module the browser imports gets a version suffix, and shared functions modules are copied into the build',async()=>{
 const build=await readFile(new URL('../scripts/build.mjs',import.meta.url),'utf8'),versioned=new Set(build.match(/\.replace\(\/\\\.\\\/\(([^)]*)\)/)[1].split('|').map(n=>n.replace(/\\\./g,'.'))),copied=JSON.parse(build.match(/\[('project-types\.mjs'[^\]]*)\]/)[0].replace(/'/g,'"'));
 const files=(await readdir(new URL('../public/',import.meta.url))).filter(f=>f.endsWith('.mjs')),missing=new Set(),seen=new Set(),queue=files.map(f=>['public',f]);
 while(queue.length){const [dir,file]=queue.pop();if(seen.has(dir+'/'+file))continue;seen.add(dir+'/'+file);const source=await readFile(new URL(`../${dir}/${file}`,import.meta.url),'utf8');
  for(const [,rel,name] of source.matchAll(/(?:from|import\()\s*['"](\.\.\/functions\/|\.\/)([\w.-]+\.mjs)['"]/g)){if(name.startsWith('firebase-'))continue;const inFunctions=rel==='../functions/'||dir==='functions';
   if(!versioned.has(name))missing.add(`${dir}/${file} -> ${name} (no version)`);if(inFunctions&&!copied.includes(name))missing.add(`${dir}/${file} -> ${name} (not copied)`);if(inFunctions)queue.push(['functions',name]);}}
 assert.deepEqual([...missing],[]);
});


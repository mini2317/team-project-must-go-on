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

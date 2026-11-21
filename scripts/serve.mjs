import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {assets} from './build.mjs';
const types={html:'text/html; charset=utf-8',js:'text/javascript; charset=utf-8',mjs:'text/javascript; charset=utf-8',css:'text/css; charset=utf-8',png:'image/png',webp:'image/webp',svg:'image/svg+xml',bcmap:'application/octet-stream',zip:'application/zip',json:'application/json'};
const hostedAssets=new Set([...assets,'marketplace.json','plugins/tmgo.zip','plugins/tmgo-codex.zip','plugins/tmgo-antigravity.zip']);
const port=Number(process.env.PORT||4317);
http.createServer(async(req,res)=>{
  const url=new URL(req.url,'http://localhost');
  const name=url.pathname.endsWith('/')?'index.html':url.pathname.slice(1);
  if(!['GET','HEAD'].includes(req.method)||!hostedAssets.has(name)){res.writeHead(404);res.end('Not found');return;}
  try{const data=await readFile(new URL(`../dist/${name}`,import.meta.url));res.writeHead(200,{'Content-Type':types[name.split('.').at(-1)]||'text/plain; charset=utf-8','Cache-Control':'no-cache','X-Content-Type-Options':'nosniff'});res.end(req.method==='HEAD'?undefined:data);}
  catch{res.writeHead(500);res.end('Build failed');}
}).listen(port,'127.0.0.1',()=>console.log(`로컬 앱: http://localhost:${port}/ (기존 127.0.0.1 주소도 유지)`));

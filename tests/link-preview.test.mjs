import {test} from 'node:test';
import assert from 'node:assert/strict';
import {publicAddress,previewUrl,safeLookup,parsePreview,fetchLinkPreview} from '../functions/link-preview.mjs';
import {evidenceContent,metadataOnly} from '../functions/evidence-types.mjs';
import {formDraft,formSubmission,mountPreparationForm,renderMaterial} from '../public/preparation-form.mjs';
import {preparationInput} from '../functions/workspace.mjs';

test('only public addresses and plain public http(s) links may be fetched',()=>{
 for(const a of ['127.0.0.1','10.0.0.1','172.16.5.4','192.168.0.1','169.254.169.254','100.64.0.1','0.0.0.0','224.0.0.1','::1','::','fe80::1','fd12::1','::ffff:127.0.0.1','2002:7f00::1','64:ff9b::a00:1'])assert.equal(publicAddress(a),false,a);
 for(const a of ['8.8.8.8','1.1.1.1','2606:4700::1111'])assert.equal(publicAddress(a),true,a);
 for(const u of ['http://localhost/','http://127.0.0.1/','http://127.1/','http://2130706433/','http://0x7f000001/','http://[::1]/','http://169.254.169.254/latest/','https://u:p@example.com/','https://example.com:8443/','ftp://example.com/','http://metadata.google.internal/','http://intranet/','file:///etc/passwd','javascript:alert(1)'])assert.equal(previewUrl(u),null,u);
 assert.equal(previewUrl('https://news.example.com/a?b=1#frag').href,'https://news.example.com/a?b=1');
});
test('a name that resolves to an internal address is refused when connecting',async()=>{
 const err=await new Promise(resolve=>safeLookup('localhost',{all:true},e=>resolve(e)));assert.equal(err?.code,'EBLOCKED');
});
test('redirects are checked hop by hop, and pages that are not readable HTML give no preview',async()=>{
 const page=html=>({status:200,type:'text/html; charset=utf-8',body:Buffer.from(html)});
 const hops=(...steps)=>{const seen=[];return {seen,send:async url=>{seen.push(url.href);return steps.shift();}};};
 let h=hops({status:302,location:'http://169.254.169.254/latest/meta-data'});await assert.rejects(fetchLinkPreview('https://example.com/',{send:h.send}),e=>e.reason==='blocked');assert.equal(h.seen.length,1,'the internal target is never requested');
 h=hops({status:301,location:'/next'},page('<title>Moved</title>'));assert.deepEqual(await fetchLinkPreview('https://example.com/',{send:h.send}),{title:'Moved'});assert.deepEqual(h.seen,['https://example.com/','https://example.com/next']);
 h=hops(...Array(5).fill({status:302,location:'https://example.com/loop'}));await assert.rejects(fetchLinkPreview('https://example.com/',{send:h.send}),e=>e.reason==='unavailable');assert.equal(h.seen.length,4);
 assert.equal(await fetchLinkPreview('https://example.com/a.pdf',{send:async()=>({status:200,type:'application/pdf',body:Buffer.alloc(0)})}),null);
 await assert.rejects(fetchLinkPreview('https://example.com/',{send:async()=>({status:404,type:'text/html',body:Buffer.alloc(0)})}),e=>e.reason==='unavailable');
 await assert.rejects(fetchLinkPreview('https://example.com/',{send:async()=>{throw Object.assign(new Error('x'),{code:'EBLOCKED'});}}),e=>e.reason==='blocked');
 await assert.rejects(fetchLinkPreview('http://127.0.0.1/',{send:async()=>{throw Error('never sent');}}),e=>e.reason==='blocked');
});
test('only the title, description and site name are read, as plain text within limits',()=>{
 const p=parsePreview(Buffer.from(`<head><title>문서 제목</title><meta content="OG &amp; 제목" property="og:title"><meta name='description' content='설명 &#xD55C;&#44544; <b>x</b>'><meta property="og:site_name" content="사이트"><script>alert(1)</script></head>`),'text/html');
 assert.deepEqual(p,{title:'OG & 제목',description:'설명 한글 x',site:'사이트'});
 assert.deepEqual(parsePreview(Buffer.from([0x3c,0x74,0x69,0x74,0x6c,0x65,0x3e,0xc7,0xd1,0xb1,0xdb,0x3c,0x2f,0x74,0x69,0x74,0x6c,0x65,0x3e]),'text/html; charset=euc-kr'),{title:'한글'});
 assert.equal(parsePreview(Buffer.from(`<title>${'가'.repeat(500)}\u0007</title>`)).title.length,200);assert.equal(parsePreview(Buffer.from('<p>no head</p>')),null);
});
test('a stored preview must belong to that exact link and stays within limits',()=>{
 const d=formDraft();Object.assign(d.fields,{problem:'문제',effect:'효과'});const preview={url:'https://news.example.com/a',title:'공지 앱 비교',description:'세 앱을 비교했다'};
 d.materials=[{text:'',blocks:[{kind:'link',url:'https://news.example.com/a',preview}],target:{role:'problem',index:0}}];d.stage='ready';
 let input=formSubmission(d);assert.deepEqual(preparationInput(input.preparation,input.answer).materials[0].blocks[0].preview,preview);
 d.materials[0].blocks[0].url='https://news.example.com/b';input=formSubmission(d);assert.equal(input.preparation.materials[0].blocks[0].preview,undefined,'a changed address drops the old preview');
 for(const bad of [{...preview,url:'https://other.example.com/'},{...preview,title:'x'.repeat(201)},{url:preview.url},{...preview,html:'<b>'}]){const forged=structuredClone(formSubmission({...d,materials:[{...d.materials[0],blocks:[{kind:'link',url:preview.url}]}]}));forged.preparation.materials[0].blocks[0].preview=bad;assert.throws(()=>preparationInput(forged.preparation,forged.answer),undefined,JSON.stringify(bad));}
});
test('the fetched title and description show on the card and are what Jev reads about a link',()=>{
 const m={kind:'link',url:'https://news.example.com/a',preview:{url:'https://news.example.com/a',title:'공지 앱 비교',description:'세 앱을 비교했다',site:'뉴스'}};
 const card=renderMaterial(m,{t:x=>x,esc:String,icon:()=>''});assert.match(card,/<strong>공지 앱 비교<\/strong><small>뉴스<\/small><small class="material-link-desc">세 앱을 비교했다<\/small>/);
 assert.match(evidenceContent({blocks:[m]}),/Link page title: 공지 앱 비교\nLink page description: 세 앱을 비교했다\nLink site: https:\/\/news\.example\.com/);
 assert.equal(metadataOnly({blocks:[m]}),false);assert.equal(metadataOnly({blocks:[{kind:'link',url:m.url}]}),true);
});
test('typing a link fetches its preview after a pause, and a changed address replaces it',async t=>{
 t.mock.timers.enable({apis:['setTimeout']});const calls=[],slots={};const d=formDraft(null,null,{role:'evidence'});d.materials=[{text:'',blocks:[{kind:'link',url:''}]}];const handlers={};
 const root={isConnected:true,innerHTML:'',querySelectorAll:()=>[],querySelector:sel=>{const m=sel.match(/data-link-preview="(\d+)"/);return m?(slots[m[1]]??={innerHTML:''}):null;},addEventListener:(type,fn)=>(handlers[type]??=[]).push(fn),removeEventListener(){}};
 const control=mountPreparationForm(root,d,{t:x=>x,esc:String,icon:()=>'',sourceMode:true,agenda:{role:'evidence'},linkPreview:async url=>{calls.push(url);return {url,title:'제목 '+calls.length};},save:async()=>({answer:{revision:1}})});
 const type=value=>{for(const fn of handlers.input)fn({target:{value,dataset:{blockField:'url',index:'0'},closest:()=>null,matches:()=>false}});};
 type('https://a.example.com/x');type('https://a.example.com/xy');t.mock.timers.tick(700);await new Promise(r=>setImmediate(r));
 assert.deepEqual(calls,['https://a.example.com/xy'],'only the address left after typing stops');assert.equal(d.materials[0].blocks[0].preview.title,'제목 1');assert.match(slots[0].innerHTML,/제목 1/);
 type('https://b.example.com/');assert.equal(d.materials[0].blocks[0].preview,undefined);t.mock.timers.tick(700);await new Promise(r=>setImmediate(r));assert.equal(d.materials[0].blocks[0].preview.url,'https://b.example.com/');control.dispose?.();
});

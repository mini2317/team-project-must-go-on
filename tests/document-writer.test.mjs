import {test} from 'node:test';
import assert from 'node:assert/strict';
import {EditorState,TextSelection,schema,parseDocument,serializeDocument,writerPlugins,changeBlock,addBlock,moveBlock,removeBlock,selectBlock,appendBlock} from '../public/editor-kit.mjs';
import {undo,redo} from 'prosemirror-history';
import {tableCommands} from '../public/editor-kit.mjs';
const fixture=text=>{let state=EditorState.create({doc:parseDocument(text),plugins:writerPlugins()});return {get state(){return state;},send:tr=>{state=state.apply(tr);},text:()=>serializeDocument(state.doc)};};

test('Markdown tables retain cells, emphasis, alignment, escaped pipes and hard breaks after editing',()=>{
 const input='설명\n\n| 비교 | 기존 | 새 |\n| --- | ---: | :---: |\n| **F1** | 91% | 95% |\n| a\\|b | 첫줄<br>다음줄 | |\n\n끝';
 const f=fixture(input);f.state.doc.check();const table=f.state.doc.child(1);assert.equal(table.type.name,'table');assert.equal(table.childCount,3);assert.equal(table.firstChild.child(1).attrs.align,'right');assert.match(table.textContent,/a\|b/);
 const saved=f.text(),again=parseDocument(saved);again.check();assert.deepEqual(again.toJSON(),f.state.doc.toJSON());
 const firstCell=table.firstChild.firstChild;f.send(f.state.tr.setSelection(TextSelection.create(f.state.doc,f.state.doc.firstChild.nodeSize+4)));
 assert(tableCommands.row(f.state,f.send));assert.equal(f.state.doc.child(1).childCount,4);
 assert(tableCommands.column(f.state,f.send));assert.equal(f.state.doc.child(1).firstChild.childCount,4);
 parseDocument(f.text()).check();assert.equal(firstCell.type.name,'table_header');
});

test('table insertion creates an editable table and unsafe HTML in cells stays text',()=>{
 const f=fixture('');assert(changeBlock('table',f.state,f.send));f.state.doc.check();assert.equal(f.state.doc.firstChild.type.name,'table');assert.equal(parseDocument(f.text()).firstChild.childCount,3);
 const unsafe=parseDocument('| 자료 |\n| --- |\n| <script>alert(1)</script> |');assert.match(unsafe.textContent,/<script>/);
});
test('existing prose, headings, nested lists and emphasis load as visual blocks without changing their text',()=>{
 const source='## 관찰\n\n회의가 끝나면 **결정**을 찾기 어렵다.\n\n- 카톡을 다시 읽는다.\n- 담당자도 찾는다.\n\n> 아직 확인하지 않았다.';const doc=parseDocument(source);assert.equal(doc.child(0).type.name,'heading');assert.equal(doc.child(2).type.name,'bullet_list');assert.equal(doc.child(3).type.name,'blockquote');assert.match(doc.textContent,/아직 확인하지 않았다/);assert.equal(serializeDocument(parseDocument(serializeDocument(doc))),serializeDocument(doc));
});
test('block conversion changes the rendered type and unwraps a list when turning it into a heading',()=>{
 const f=fixture('확정된 문제');changeBlock('heading',f.state,f.send);assert.equal(f.state.doc.firstChild.type.name,'heading');assert.match(f.text(),/^## 확정된 문제/);
 changeBlock('bullet',f.state,f.send);assert.equal(f.state.doc.firstChild.type.name,'bullet_list');assert.equal(f.state.doc.firstChild.firstChild.firstChild.type.name,'paragraph');
 changeBlock('heading',f.state,f.send);assert.equal(f.state.doc.firstChild.type.name,'heading');assert.equal(f.state.doc.textContent,'확정된 문제');
 changeBlock('quote',f.state,f.send);assert.equal(f.state.doc.firstChild.type.name,'blockquote');changeBlock('text',f.state,f.send);assert.equal(f.state.doc.firstChild.type.name,'paragraph');assert.equal(f.text(),'확정된 문제');
});
test('adding and moving document blocks preserves all text and undo restores their original order',()=>{
 const f=fixture('첫 내용\n\n둘째 내용\n\n셋째 내용'),before=f.text();f.send(moveBlock(f.state,0,2));assert.equal(f.state.doc.child(0).textContent,'둘째 내용');assert.equal(f.state.doc.child(2).textContent,'첫 내용');assert.ok(undo(f.state,f.send));assert.equal(f.text(),before);assert.ok(redo(f.state,f.send));assert.equal(f.state.doc.child(2).textContent,'첫 내용');assert.equal(moveBlock(f.state,2,3),null);
 const g=fixture('보존할 글');g.send(addBlock(g.state,0));assert.equal(g.state.doc.childCount,2);g.send(g.state.tr.insertText('새 문단'));assert.equal(g.state.doc.child(1).textContent,'새 문단');g.send(removeBlock(g.state,1));assert.equal(g.text(),'보존할 글');g.send(removeBlock(g.state,0));assert.equal(g.state.doc.childCount,1);assert.equal(g.text(),'');assert.ok(selectBlock(g.state,0) instanceof TextSelection);
});
test('pasted HTML remains text, unsafe links are not rendered, and inline images never load remote resources',()=>{
 const raw='<img src=x onerror=alert(1)>\n\n<script>alert(1)</script>';const d=parseDocument(raw);assert.match(d.textContent,/<script>/);assert.equal(d.child(0).type.name,'paragraph');
 assert.equal(schema.nodes.image.spec.toDOM(schema.nodes.image.create({src:'https://image.test/tracker',alt:'설명'}))[0],'span');assert.equal(schema.marks.link.spec.toDOM(schema.marks.link.create({href:'javascript:alert(1)'}))[0],'span');assert.equal(schema.marks.link.spec.toDOM(schema.marks.link.create({href:'https://example.test'}))[0],'a');
 const unsafe={getAttribute:name=>name==='href'?'data:text/html,unsafe':null};assert.equal(schema.marks.link.spec.parseDOM[0].getAttrs(unsafe),false);
});


test('formatting an empty heading or list cannot satisfy a required answer',()=>{
 for(const kind of ['text','heading','bullet','number','quote']){const f=fixture('');changeBlock(kind,f.state,f.send);assert.equal(f.text(),'');}
});

test('typed Markdown turns into blocks and marks, and a click below the page continues it',()=>{
 const typed=(text,start='')=>{const f=fixture(start);for(const ch of text){const view={state:f.state,composing:false,dispatch:f.send},{from,to}=f.state.selection;if(!f.state.plugins.some(p=>p.props.handleTextInput?.(view,from,to,ch,()=>f.state.tr.insertText(ch,from,to))))f.send(f.state.tr.insertText(ch,from,to));}return f;};
 const end=f=>f.send(f.state.tr.setSelection(TextSelection.atEnd(f.state.doc)));
 assert.equal(typed('# 관찰').state.doc.firstChild.type.name,'heading');
 assert.equal(typed('- 하나').state.doc.firstChild.type.name,'bullet_list');
 assert.equal(typed('1. 첫째').state.doc.firstChild.type.name,'ordered_list');
 assert.equal(typed('> 인용').state.doc.firstChild.type.name,'blockquote');
 assert.equal(typed('---').state.doc.firstChild.type.name,'horizontal_rule');
 const bold=typed('말은 **결정**이다');assert.equal(bold.text(),'말은 **결정**이다');assert.ok(bold.state.doc.firstChild.child(1).marks.some(m=>m.type.name==='strong'));
 const f=fixture('끝');end(f);f.send(appendBlock(f.state));assert.equal(f.state.doc.childCount,2);f.send(appendBlock(f.state));assert.equal(f.state.doc.childCount,2);
});

test('D207: text already in the reader language is not sent for translation',async()=>{
 const {alreadyIn}=await import('../public/document-writer.mjs');
 assert.equal(alreadyIn('전용 워크스페이스를 만든다','ko'),true);assert.equal(alreadyIn('전용 워크스페이스를 만든다','en'),false);
 assert.equal(alreadyIn('Already in English.','en'),true);assert.equal(alreadyIn('Already in English.','ko'),false);
 assert.equal(alreadyIn('ワークスペースを作る','ja'),true);assert.equal(alreadyIn('建立工作空间','zh'),true);assert.equal(alreadyIn('建立工作空间','ja'),false);
 assert.equal(alreadyIn('2026 / 10%','en'),true,'numbers and symbols need no translation');
});

test('resized table columns survive Markdown save/reload without changing cell text',()=>{
 const f=fixture('| 이름 | 값 |\n|---|---|\n| F1 | 95.6% |');let tr=f.state.tr;
 f.state.doc.descendants((n,pos)=>{if(n.type.name==='table_header'||n.type.name==='table_cell')tr=tr.setNodeMarkup(pos,null,{...n.attrs,colwidth:[n.textContent==='이름'||n.textContent==='F1'?260:140]});});f.send(tr);
 const text=f.text();assert.match(text,/<!-- tmgo:columns=260,140 -->/);
 const restored=parseDocument(text);assert.deepEqual(restored.firstChild.firstChild.firstChild.attrs.colwidth,[260]);assert.equal(restored.textContent,f.state.doc.textContent);assert.equal(serializeDocument(restored),text);
 assert.doesNotMatch(serializeDocument(parseDocument('| a | b |\n|---|---|\n| c | d |')),/tmgo:columns/,'ordinary tables acquire no metadata');
});

test('table presentation metadata stays out of reading views and short titles',async()=>{
 const {renderMarkdown}=await import('../public/markdown-preview.mjs'),{nodeTitle}=await import('../functions/project-types.mjs'),text='<!-- tmgo:columns=260,140 -->\n\n| 이름 | 값 |\n|---|---|\n| F1 | 95.6% |';
 assert.doesNotMatch(renderMarkdown(text),/tmgo:columns/);assert.match(renderMarkdown(text),/<table>/);assert.doesNotMatch(nodeTitle(text),/tmgo:columns/);assert.match(renderMarkdown('<script>x()</script>'),/&lt;script/);
});

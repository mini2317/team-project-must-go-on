import {test} from 'node:test';
import assert from 'node:assert/strict';
import {EditorState,TextSelection,schema,parseDocument,serializeDocument,writerPlugins,changeBlock,addBlock,moveBlock,removeBlock,selectBlock} from '../public/editor-kit.mjs';
import {undo,redo} from 'prosemirror-history';
const fixture=text=>{let state=EditorState.create({doc:parseDocument(text),plugins:writerPlugins()});return {get state(){return state;},send:tr=>{state=state.apply(tr);},text:()=>serializeDocument(state.doc)};};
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

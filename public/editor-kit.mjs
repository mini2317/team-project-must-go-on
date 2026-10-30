import {Schema,Fragment} from 'prosemirror-model';
import {schema as markdownSchema,MarkdownParser,defaultMarkdownParser,defaultMarkdownSerializer} from 'prosemirror-markdown';
import {EditorState,TextSelection,Selection} from 'prosemirror-state';
import {EditorView} from 'prosemirror-view';
import {baseKeymap,setBlockType,wrapIn,lift,toggleMark} from 'prosemirror-commands';
import {wrapInList,splitListItem,liftListItem} from 'prosemirror-schema-list';
import {history,undo,redo} from 'prosemirror-history';
import {keymap} from 'prosemirror-keymap';

// Existing Markdown stays readable; images remain attachments rather than remote requests inside the editor.
const image={...markdownSchema.spec.nodes.get('image'),toDOM:n=>['span',{'data-inline-attachment':''},n.attrs.alt||n.attrs.src]};
const link={...markdownSchema.spec.marks.get('link'),parseDOM:[{tag:'a[href]',getAttrs:el=>/^https?:\/\//i.test(el.getAttribute('href')||'')?{href:el.getAttribute('href'),title:el.getAttribute('title')}:false}],toDOM:m=>/^https?:\/\//i.test(m.attrs.href)?['a',{href:m.attrs.href,rel:'noopener noreferrer',tabindex:'-1'},0]:['span',0]};
export const schema=new Schema({nodes:markdownSchema.spec.nodes.update('image',image),marks:markdownSchema.spec.marks.update('link',link)});
const parser=new MarkdownParser(schema,defaultMarkdownParser.tokenizer,defaultMarkdownParser.tokens);
export const parseDocument=text=>parser.parse(text||'');
export const serializeDocument=doc=>{let content=!!doc.textContent.trim();doc.descendants(n=>{if(n.type.name==='image')content=true;});return content?defaultMarkdownSerializer.serialize(doc):'';};
export {EditorState,EditorView,TextSelection,toggleMark};
export const writerPlugins=()=>[history(),keymap({'Mod-z':undo,'Mod-Shift-z':redo,'Mod-y':redo,Enter:splitListItem(schema.nodes.list_item),'Shift-Enter':(s,d)=>{d?.(s.tr.replaceSelectionWith(schema.nodes.hard_break.create()).scrollIntoView());return true;}}),keymap(baseKeymap)];
export function blockAt(state){const pos=state.selection.$from;return {index:pos.index(0),start:pos.depth?pos.before(1):0,node:state.doc.child(pos.index(0))};}
export function selectBlock(state,index){let pos=0;for(let i=0;i<index;i++)pos+=state.doc.child(i).nodeSize;return TextSelection.near(state.doc.resolve(Math.min(pos+1,state.doc.content.size)));}
export function changeBlock(kind,state,dispatch){
 let current=state;const send=tr=>{current=current.apply(tr);dispatch?.(tr);};
 // Unwrap the selected paragraph first, so turning a list into a heading does not leave a heading inside a bullet.
 while(liftListItem(schema.nodes.list_item)(current,send)){}
 while(lift(current,send)){}
 setBlockType(kind==='heading'?schema.nodes.heading:schema.nodes.paragraph,kind==='heading'?{level:2}:{})(current,send);
 if(kind==='bullet'||kind==='number')wrapInList(kind==='bullet'?schema.nodes.bullet_list:schema.nodes.ordered_list)(current,send);
 else if(kind==='quote')wrapIn(schema.nodes.blockquote)(current,send);
 return true;
}

export function addBlock(state,index){let at=0;for(let i=0;i<=index;i++)at+=state.doc.child(i).nodeSize;const tr=state.tr.insert(at,schema.nodes.paragraph.create());return tr.setSelection(TextSelection.near(tr.doc.resolve(at+1)));}
export function moveBlock(state,from,to){
 if(from===to||from<0||to<0||from>=state.doc.childCount||to>=state.doc.childCount)return null;
 const nodes=[];state.doc.forEach(n=>nodes.push(n));nodes.splice(to,0,nodes.splice(from,1)[0]);const tr=state.tr.replaceWith(0,state.doc.content.size,Fragment.from(nodes));return tr.setSelection(selectBlock({doc:tr.doc},to));
}
export function removeBlock(state,index){let at=0;for(let i=0;i<index;i++)at+=state.doc.child(i).nodeSize;const node=state.doc.child(index),tr=state.tr.delete(at,at+node.nodeSize);return tr.setSelection(Selection.near(tr.doc.resolve(Math.min(at,tr.doc.content.size))));}

import {Schema,Fragment} from 'prosemirror-model';
import {schema as markdownSchema,MarkdownParser,defaultMarkdownParser,defaultMarkdownSerializer} from 'prosemirror-markdown';
import {EditorState,TextSelection,Selection,Plugin} from 'prosemirror-state';
import {EditorView,Decoration,DecorationSet} from 'prosemirror-view';
import {baseKeymap,setBlockType,wrapIn,lift,toggleMark} from 'prosemirror-commands';
import {wrapInList,splitListItem,liftListItem} from 'prosemirror-schema-list';
import {history,undo,redo} from 'prosemirror-history';
import {keymap} from 'prosemirror-keymap';
import {inputRules,InputRule,textblockTypeInputRule,wrappingInputRule,undoInputRule} from 'prosemirror-inputrules';

// Existing Markdown stays readable; images remain attachments rather than remote requests inside the editor.
const image={...markdownSchema.spec.nodes.get('image'),toDOM:n=>['span',{'data-inline-attachment':''},n.attrs.alt||n.attrs.src]};
const link={...markdownSchema.spec.marks.get('link'),parseDOM:[{tag:'a[href]',getAttrs:el=>/^https?:\/\//i.test(el.getAttribute('href')||'')?{href:el.getAttribute('href'),title:el.getAttribute('title')}:false}],toDOM:m=>/^https?:\/\//i.test(m.attrs.href)?['a',{href:m.attrs.href,rel:'noopener noreferrer',tabindex:'-1'},0]:['span',0]};
export const schema=new Schema({nodes:markdownSchema.spec.nodes.update('image',image),marks:markdownSchema.spec.marks.update('link',link)});
const parser=new MarkdownParser(schema,defaultMarkdownParser.tokenizer,defaultMarkdownParser.tokens);
export const parseDocument=text=>parser.parse(text||'');
export const serializeDocument=doc=>{let content=!!doc.textContent.trim();doc.descendants(n=>{if(n.type.name==='image')content=true;});return content?defaultMarkdownSerializer.serialize(doc):'';};
export {EditorState,EditorView,TextSelection,toggleMark,Decoration,DecorationSet};
// Markdown typed at the start of a block turns into that block, as in Notion; `**bold**` and friends become marks.
const mark=(pattern,type)=>new InputRule(pattern,(state,match,start,end)=>{const text=match[1],tr=state.tr.replaceWith(start,end,schema.text(text,[type.create()]));return tr.removeStoredMark(type);});
const markdownRules=()=>inputRules({rules:[
 textblockTypeInputRule(/^(#{1,3})\s$/,schema.nodes.heading,m=>({level:m[1].length})),
 wrappingInputRule(/^\s*([-+*])\s$/,schema.nodes.bullet_list),
 wrappingInputRule(/^(\d+)\.\s$/,schema.nodes.ordered_list,m=>({order:+m[1]}),(m,n)=>n.childCount+n.attrs.order===+m[1]),
 wrappingInputRule(/^\s*>\s$/,schema.nodes.blockquote),
 new InputRule(/^---$/,(state,_m,start,end)=>{if(state.doc.resolve(start).depth!==1)return null;const tr=state.tr.replaceWith(start-1,end+1,[schema.nodes.horizontal_rule.create(),schema.nodes.paragraph.create()]);return tr.setSelection(TextSelection.near(tr.doc.resolve(start+1)));}),
 mark(/\*\*([^*\s](?:[^*]*[^*\s])?)\*\*$/,schema.marks.strong),
 mark(/(?<![*\w])\*([^*\s](?:[^*]*[^*\s])?)\*$/,schema.marks.em),
 mark(/`([^`]+)`$/,schema.marks.code)
]});
// The empty block under the caret shows a hint, so a block opened by a click below the text is visible before anything is typed.
const emptyHint=(hint,headingHint)=>new Plugin({props:{decorations(state){const {$from,empty}=state.selection,block=$from.parent;if(!empty||!block.isTextblock||block.content.size||block.type===schema.nodes.paragraph&&state.doc.childCount===1&&!state.doc.textContent)return null;return DecorationSet.create(state.doc,[Decoration.node($from.before(),$from.after(),{class:'is-empty-block','data-hint':block.type===schema.nodes.heading?headingHint+' '+block.attrs.level:hint})]);}}});
export const writerPlugins=(hint='',headingHint='제목')=>[...(hint?[emptyHint(hint,headingHint)]:[]),history(),markdownRules(),keymap({Backspace:undoInputRule,'Mod-z':undo,'Mod-Shift-z':redo,'Mod-y':redo,'Mod-b':toggleMark(schema.marks.strong),'Mod-i':toggleMark(schema.marks.em),Enter:splitListItem(schema.nodes.list_item),'Shift-Enter':(s,d)=>{d?.(s.tr.replaceSelectionWith(schema.nodes.hard_break.create()).scrollIntoView());return true;}}),keymap(baseKeymap)];
export function blockAt(state){const pos=state.selection.$from;return {index:pos.index(0),start:pos.depth?pos.before(1):0,node:state.doc.child(pos.index(0))};}
export function selectBlock(state,index){let pos=0;for(let i=0;i<index;i++)pos+=state.doc.child(i).nodeSize;return TextSelection.near(state.doc.resolve(Math.min(pos+1,state.doc.content.size)));}
export function changeBlock(kind,state,dispatch){
 let current=state;const send=tr=>{current=current.apply(tr);dispatch?.(tr);};
 // Unwrap the selected paragraph first, so turning a list into a heading does not leave a heading inside a bullet.
 while(liftListItem(schema.nodes.list_item)(current,send)){}
 while(lift(current,send)){}
 // heading1~3 pick a level; plain 'heading' stays a level-2 소제목.
 const level=kind==='heading'?2:+(/^heading([1-3])$/.exec(kind)?.[1]||0);
 setBlockType(level?schema.nodes.heading:schema.nodes.paragraph,level?{level}:{})(current,send);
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

// A click under the last block continues the page: an empty last paragraph is reused, otherwise one is added.
export function appendBlock(state){const last=state.doc.lastChild,end=state.doc.content.size;if(last.type===schema.nodes.paragraph&&!last.content.size)return state.tr.setSelection(TextSelection.near(state.doc.resolve(end-1)));const tr=state.tr.insert(end,schema.nodes.paragraph.create());return tr.setSelection(TextSelection.near(tr.doc.resolve(end+1)));}

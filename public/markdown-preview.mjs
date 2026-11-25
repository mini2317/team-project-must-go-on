import {Marked,Renderer} from '../node_modules/marked/lib/marked.esm.js';
const escape=text=>String(text).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const renderer=new Renderer();
renderer.html=({text})=>/^<!-- tmgo:columns=([0-9,]+) -->\s*$/.test(text)?'':escape(text);
renderer.image=({text})=>escape(text);
renderer.link=function({href,tokens}){
  const body=this.parser.parseInline(tokens);
  return /^https?:\/\//i.test(href)?`<a href="${escape(href)}" target="_blank" rel="noopener noreferrer">${body}</a>`:body;
};
const markdown=new Marked({renderer});
export const renderMarkdown=text=>markdown.parse(text);

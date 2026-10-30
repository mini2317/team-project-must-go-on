import {nodeRole} from './preparation-graph.mjs';

// How another screen names a node: its first heading, else its first sentence, without Markdown marks. Saved text is unchanged.
export function nodeTitle(text){
 const lines=String(text||'').split('\n').map(l=>l.trim()).filter(Boolean),heading=lines.find(l=>/^#{1,6}\s+\S/.test(l));
 const plain=(heading||lines[0]||'').replace(/^#{1,6}\s+|^(?:[-+*]|\d+[.)]|>)\s+/g,'').replace(/\[([^\]]*)\]\([^)]*\)/g,'$1').replace(/(\*\*|__|\*|_|`|~~)(.+?)\1/g,'$2').trim();
 const sentence=heading?plain:plain.split(/(?<=[.!?。])\s/)[0];
 return sentence.length>80?sentence.slice(0,80)+'…':sentence;
}

// 발표 예상 질문: rules pick where to ask and a fixed template phrases it with the nodes' own words (wiki/presentation-questions.md).
// Not a model: the same map always gives the same cards, and every quote is a node's title, so nothing is invented.
// ponytail: template questions only test the claim's kind, not its content (pilot: 0 of 46 read the content); a generator is a later decision.
// A quote sits inside a sentence, so its own closing period is dropped.
const said=n=>nodeTitle(n.content).replace(/[.!?。]+$/,''),q=n=>`‘${said(n)}’`;
export const QUESTION_KINDS=['원리 연결','효과 확인','문제 실재','대안·차별','실행 가능성','부작용·부담'];
const hash=s=>{let h=0x811c9dc5;for(const c of s){h^=c.codePointAt(0);h=Math.imul(h,0x01000193)>>>0;}return h.toString(16).padStart(8,'0');};
export function questionCards(graph){
 const nodes=graph.nodes.filter(n=>!n.temporary&&n.content?.trim()&&!['memo','question'].includes(n.kind)&&n.decision?.status!=='rejected'),of=role=>nodes.filter(n=>nodeRole(n)===role);
 const near=(node,role)=>nodes.filter(n=>nodeRole(n)===role&&graph.edges.some(e=>!e.memo&&(e.from===node.id&&e.to===n.id||e.to===node.id&&e.from===n.id)));
 const problems=of('problem'),cards=[],add=(kind,text,used)=>{const ids=used.map(n=>n.id);cards.push({key:hash(kind+'|'+ids.join('|')),kind,question:text,quotes:used.map(n=>({nodeId:n.id,role:nodeRole(n),label:n.label||nodeRole(n),quote:said(n)}))});};
 for(const p of problems){
  const pain=near(p,'importance')[0];
  if(p.evidence?.length)add('문제 실재',`${q(p)}라는 문제에 붙인 자료가 이 문제가 실제로 있다는 것을 충분히 보여 주나요?`,[p]);
  else if(pain)add('문제 실재',`${q(pain)}라는 어려움이 실제로 있다는 것을 무엇으로 보여 줄 수 있나요?`,[pain,p]);
  else add('문제 실재',`${q(p)}라는 문제가 실제로 있다는 것을 무엇으로 보여 줄 수 있나요?`,[p]);
 }
 for(const s of of('solution')){
  const p=near(s,'problem')[0]||problems[0],mechanism=near(s,'mechanism')[0],difference=near(s,'difference')[0],tech=near(s,'technology')[0];
  if(p)add('원리 연결',mechanism?`${q(mechanism)}라는 원리로 ${q(p)}라는 문제가 정말 줄어드나요?`:`${q(s)}라는 방법이 ${q(p)}라는 문제를 어떤 과정으로 줄이나요?`,mechanism?[mechanism,p]:[s,p]);
  if(difference)add('대안·차별',`${q(difference)}라는 차이가 사용자에게 왜 중요한가요?`,[difference,s]);
  else if(p)add('대안·차별',`${q(p)}라는 문제에 지금 쓰는 방법과 비교하면 ${q(s)}라는 방법은 무엇이 다른가요?`,[s,p]);
  add('실행 가능성',tech?`${q(tech)}로 ${q(s)}를 주어진 기간 안에 만들 수 있나요? 가장 어려운 부분은 무엇인가요?`:`${q(s)}를 주어진 기간과 인원으로 만들 수 있나요? 가장 어려운 부분은 무엇인가요?`,tech?[tech,s]:[s]);
  add('부작용·부담',`${q(s)}라는 방법 때문에 사용자에게 새로 생기는 부담이나 위험은 없나요?`,[s]);
 }
 for(const e of [...of('benefit'),...of('effect')])add('효과 확인',`${q(e)}라는 변화가 실제로 생겼는지 무엇으로 확인하나요?`,[e]);
 // Kinds take turns so the first few cards are not all the same question about different solutions.
 const queues=QUESTION_KINDS.map(k=>cards.filter(c=>c.kind===k)),order=[];
 while(queues.some(x=>x.length))for(const x of queues)if(x.length)order.push(x.shift());
 return {cards:order,missing:problems.length?null:'no-problem'};
}
// A saved card is an ordinary 자료: the question is its description and each quoted node is a quote block, so slides attach it like any 자료.
export const questionMaterial=card=>({text:card.question,blocks:card.quotes.map(x=>({kind:'quote',quote:x.quote,source:x.label}))});

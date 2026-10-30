// Two people edited the same text from one starting point (base). Line changes that do not overlap both stay;
// where both changed the same lines, mine comes first and theirs follows, so nothing typed is lost.
// ponytail: line-level three-way merge; same-line simultaneous typing needs a CRDT.
function changes(base,next){
 // Longest common subsequence of lines, then the runs of base lines each side replaced.
 const n=base.length,m=next.length,L=Array.from({length:n+1},()=>new Uint32Array(m+1));
 for(let i=n-1;i>=0;i--)for(let j=m-1;j>=0;j--)L[i][j]=base[i]===next[j]?L[i+1][j+1]+1:Math.max(L[i+1][j],L[i][j+1]);
 const hunks=[];let i=0,j=0,start=null;
 const close=()=>{if(start){hunks.push({from:start.i,to:i,lines:next.slice(start.j,j)});start=null;}};
 while(i<n||j<m){
  if(i<n&&j<m&&base[i]===next[j]){close();i++;j++;}
  else{start??={i,j};if(j<m&&(i===n||L[i][j+1]>=L[i+1][j]))j++;else i++;}
 }
 close();return hunks;
}
export function mergeText(base='',mine='',theirs=''){
 if(mine===theirs||theirs===base)return mine;if(mine===base)return theirs;
 const B=base.split('\n'),a=changes(B,mine.split('\n')),b=changes(B,theirs.split('\n')),out=[];let at=0;
 const all=[...a.map(h=>({...h,side:0})),...b.map(h=>({...h,side:1}))].sort((x,y)=>x.from-y.from||x.side-y.side);
 for(let k=0;k<all.length;){
  // Group hunks whose base ranges touch, so overlapping edits are resolved together.
  let group=[all[k]],to=all[k].to;k++;
  while(k<all.length&&(all[k].from<to||all[k].from===to&&(all[k].to===all[k].from||group.some(h=>h.to===h.from)))){group.push(all[k]);to=Math.max(to,all[k].to);k++;}
  const from=group[0].from;out.push(...B.slice(at,from));
  const mineH=group.filter(h=>h.side===0),theirsH=group.filter(h=>h.side===1),side=(hs)=>{const r=[];let p=from;for(const h of hs){r.push(...B.slice(p,h.from),...h.lines);p=h.to;}r.push(...B.slice(p,to));return r;};
  if(!theirsH.length)out.push(...side(mineH));else if(!mineH.length)out.push(...side(theirsH));
  else{const x=side(mineH),y=side(theirsH);out.push(...x);if(y.join('\n')!==x.join('\n'))out.push(...y);}
  at=to;
 }
 out.push(...B.slice(at));return out.join('\n');
}

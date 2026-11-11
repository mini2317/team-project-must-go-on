// Compact answers of the run-4 extractor (output/nodify/compact.py is the Python twin used for training data).
// The text goes in with numbered lines; each answer row is one span:
//   "<label> <line>"  whole line without list marks · "<label> <line> <head>…<tail>"  part of the line
//   "<label> <line> =<text>"  written out · "<label> <a>-<b> <head>…<tail>"  over lines a..b · "없음"  nothing found
const MARK=/^[\s>*\-+#]*(?:\d+[.)]\s+)?/;
export const numberLines=text=>text.split('\n').map((l,i)=>`${i+1}| ${l}`).join('\n');
export function decodeRows(text,answer){
  const lines=text.split('\n'),starts=[0];for(const l of lines.slice(0,-1))starts.push(starts.at(-1)+l.length+1);
  const spans=[];
  for(const raw of String(answer||'').split('\n')){
    const m=raw.trim().match(/^(\S+(?: \S+)*?) (\d+)(?:-(\d+))?(?: (.*))?$/);if(!m)continue;
    const label=m[1],a=+m[2]-1,b=+(m[3]||m[2])-1,rest=m[4];if(!(0<=a&&a<=b&&b<lines.length))continue;
    const at=starts[a],seg=lines.slice(a,b+1).join('\n');let t,i;
    if(rest===undefined){const lo=lines[a].match(MARK)[0].length;t=lines[a].slice(lo).trimEnd();i=at+lo;}
    else if(rest.startsWith('=')){const k=seg.indexOf(rest.slice(1));if(k<0)continue;t=rest.slice(1);i=at+k;}
    else{const cut=rest.indexOf('…');if(cut<0)continue;const head=rest.slice(0,cut),tail=rest.slice(cut+1),k=seg.indexOf(head);if(k<0)continue;
      const e=seg.indexOf(tail,head.length>=tail.length?k+head.length-tail.length:k);if(e<0)continue;t=seg.slice(k,e+tail.length);i=at+k;}
    if(!t)continue;let c=0,j=text.indexOf(t);while(j>=0&&j<=i){c++;j=text.indexOf(t,j+1);}
    spans.push({label,text:t,occurrence:Math.max(1,c)});
  }
  return spans;
}

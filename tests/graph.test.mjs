import {test} from 'node:test';
import assert from 'node:assert/strict';
import {graphSlice,withMissingElements,withRecommendedGaps,layoutGraph,dragPosition,edgeRoute,fitGraph,NODE_WIDTH,NODE_HEIGHT} from '../public/graph.mjs';

const nodes=[{id:'p1',type:'problem'},{id:'p2',type:'problem'},{id:'who',type:'subject'},{id:'where',type:'context'},{id:'what',type:'observation'},{id:'solution',type:'solution'},{id:'evidence',type:'evidence'},{id:'decision',type:'decision'}];
const edges=[{from:'p1',to:'who',relation:'has_subject'},{from:'p2',to:'who',relation:'has_subject'},{from:'p1',to:'where',relation:'occurs_in'},{from:'p1',to:'what',relation:'manifests_as'},{from:'p1',to:'solution',relation:'considers'},{from:'solution',to:'decision',relation:'selected_by'},{from:'evidence',to:'who',relation:'supports'},{from:'evidence',to:'solution',relation:'supports'}];

test('one session can branch at one layer and retain deeper semantic relationships',()=>{
 const nodes=['direction','goal','importance','mechanism','technology'].map(id=>({id,sessionId:'same-session'}));
 const edges=[{from:'direction',to:'goal'},{from:'direction',to:'importance'},{from:'goal',to:'mechanism'},{from:'mechanism',to:'technology'},{from:'importance',to:'technology'}];
 const {positions}=layoutGraph(nodes,edges);
 assert.equal(positions.get('goal').x,positions.get('importance').x);
 assert.ok(positions.get('mechanism').x>positions.get('goal').x);
 assert.ok(positions.get('technology').x>positions.get('mechanism').x);
 assert.equal(positions.size,nodes.length);
});

test('a shared node appears once and a problem view retains exact evidence links',()=>{
  const graph=graphSlice(nodes,edges,'p1');
  assert.equal(graph.nodes.filter(n=>n.id==='who').length,1);
  assert.ok(!graph.nodes.some(n=>n.id==='p2'));
  assert.ok(graph.nodes.some(n=>n.id==='evidence'));
  assert.equal(graph.edges.filter(e=>e.from==='evidence').length,2);
  assert.deepEqual(graphSlice(nodes,edges),{nodes,edges});
});

test('missing elements are visible prompts and never alter stored nodes or connections',()=>{
  const original=structuredClone({nodes,edges});
  const graph=withMissingElements({nodes,edges});
  const prompts=graph.nodes.filter(n=>n.temporary);
  assert.deepEqual(prompts.map(n=>n.type),['context','observation']);
  assert.ok(prompts.every(n=>n.parentId==='p2'));
  assert.deepEqual({nodes,edges},original);
  assert.equal(withMissingElements(graph).nodes.length,graph.nodes.length);
});

test('graph layout has no overlapping cards and every drawn route fits its canvas',()=>{
  const graph=withMissingElements({nodes,edges}),layout=layoutGraph(graph.nodes,graph.edges);
  const positions=[...layout.positions.values()];
  assert.equal(positions.length,graph.nodes.length);
  for(let i=0;i<positions.length;i++) for(let j=i+1;j<positions.length;j++) {
    const a=positions[i],b=positions[j];
    assert.ok(a.x+NODE_WIDTH<=b.x || b.x+NODE_WIDTH<=a.x || a.y+NODE_HEIGHT<=b.y || b.y+NODE_HEIGHT<=a.y);
  }
  let long=0;
  for(const e of graph.edges) {
    const route=edgeRoute(layout.positions.get(e.from),layout.positions.get(e.to),layout);
    if(route.long)long++;
    assert.ok(!route.path.includes('NaN'));
    assert.ok(route.label.x>=0 && route.label.x<=layout.width && route.label.y>=0 && route.label.y<=layout.height);
  }
  const view=fitGraph(layout,1200,800);
  assert.ok(view.zoom>0 && view.zoom<=1);
  assert.ok(Number.isFinite(view.x) && Number.isFinite(view.y));
});

test('empty graphs still have finite layout and fit values',()=>{
  const layout=layoutGraph([],[]),view=fitGraph(layout,350,440);
  assert.equal(layout.positions.size,0);
  assert.ok(Number.isFinite(view.zoom) && Number.isFinite(view.x) && Number.isFinite(view.y));
});

test('automatic alignment follows every directed connection left to right',()=>{
  const layout=layoutGraph(nodes,edges);
  for(const e of edges)assert.ok(layout.positions.get(e.from).x+NODE_WIDTH<layout.positions.get(e.to).x);
  assert.deepEqual(layoutGraph(nodes,edges),layout);
});

test('drag distances use canvas zoom and preserve moved, backwards and vertical connections',()=>{
  assert.deepEqual(dragPosition({x:62,y:62},100,50,.5),{x:262,y:162});
  assert.deepEqual(dragPosition({x:62,y:62},-100,-100,1),{x:24,y:24});
  for(const p of [{x:1200,y:24},{x:422,y:500},{x:62,y:700}]) {
    const layout=layoutGraph(nodes,edges,{p1:p});assert.deepEqual(layout.positions.get('p1'),p);
    let index=0;
    for(const e of edges) {
      const route=edgeRoute(layout.positions.get(e.from),layout.positions.get(e.to),layout);if(route.long)index++;
      for(const [,command,values] of route.path.matchAll(/([MLHVCQ])([^MLHVCQ]+)/g)) {
        const coordinates=values.match(/-?\d+(?:\.\d+)?/g).map(Number);
        coordinates.forEach((value,i)=>assert.ok(value>=0&&value<=(command==='V'||command!=='H'&&i%2?layout.height:layout.width)));
      }
      assert.ok(route.label.x<=layout.width&&route.label.y<=layout.height);
    }
  }
  assert.doesNotThrow(()=>layoutGraph(nodes,[...edges,{from:'who',to:'p1',relation:'cycle'}]));
});

test('dragged edges use the facing card sides and do not change when unrelated nodes move',()=>{
  const a={x:62,y:62};
  for(const x of [290,294,298,359,361,363,900]) {
    const route=edgeRoute(a,{x:a.x+x,y:a.y});
    assert.ok(route.path.startsWith(`M ${a.x+NODE_WIDTH} ${a.y+NODE_HEIGHT/2} C`));
    assert.equal(route.label.y,a.y+NODE_HEIGHT/2);
    assert.deepEqual(route,edgeRoute(a,{x:a.x+x,y:a.y},{positions:new Map([['unrelated',{x:999,y:9000}]])}));
  }
  assert.ok(edgeRoute(a,{x:62,y:500}).path.startsWith('M 186 208 C'));
  assert.ok(edgeRoute({x:62,y:500},a).path.endsWith('186 208'));
  assert.ok(edgeRoute({x:600,y:62},a).path.endsWith('310 135'));
});

test('a dragged edge detours around a card between its endpoints',()=>{
  const a={x:810,y:254},b={x:62,y:24},blocker={x:422,y:254};
  const layout={positions:new Map([['a',a],['b',b],['blocker',blocker]])};
  const route=edgeRoute(a,b,layout);
  assert.ok(route.path.includes(' Q '));
  assert.ok(!route.path.includes(' C '));
  assert.ok(route.path.startsWith('M 810 327'));
  assert.ok(route.path.endsWith('L 310 97'));
  assert.ok(Number.isFinite(route.label.x)&&Number.isFinite(route.label.y));
  let previous;
  for(const [,command,args] of route.path.matchAll(/([MLQ])([^MLQ]+)/g)) {
    const v=args.match(/-?\d+(?:\.\d+)?/g).map(Number),end={x:v.at(-2),y:v.at(-1)};
    if(command!=='M')for(let i=0;i<=20;i++){
      const t=i/20,u=1-t;
      const p=command==='Q'?{x:u*u*previous.x+2*u*t*v[0]+t*t*end.x,y:u*u*previous.y+2*u*t*v[1]+t*t*end.y}:{x:previous.x+(end.x-previous.x)*t,y:previous.y+(end.y-previous.y)*t};
      assert.ok(!(p.x>blocker.x&&p.x<blocker.x+NODE_WIDTH&&p.y>blocker.y&&p.y<blocker.y+NODE_HEIGHT));
    }
    previous=end;
  }
});

test('displayed gaps are temporary, point at exact claims, and never overlap saved cards',()=>{
  const original={nodes:[{id:'p',type:'problem'},{id:'o',type:'observation'}],edges:[{from:'p',to:'o',relation:'manifests_as'}]};
  const gap={id:'g',type:'evidence',temporary:true,edges:[{from:'g',to:'o',relation:'supports',temporary:true}]};
  const graph=withRecommendedGaps(original,[{targetIds:['o'],gap}]);assert.equal(original.nodes.length,2);assert.equal(original.edges.length,1);assert.equal(graph.nodes.length,3);
  assert.equal(graph.edges.at(-1).to,'o');assert.equal(withRecommendedGaps(graph,[{targetIds:['o'],gap}]).nodes.length,3);
  assert.equal(withRecommendedGaps(original,[{targetIds:['missing'],gap}]).nodes.length,2);
  const layout=layoutGraph(graph.nodes,graph.edges,{p:{x:62,y:62},o:{x:422,y:62}}),g=layout.positions.get('g');
  for(const id of ['p','o']){const p=layout.positions.get(id);assert.ok(Math.abs(g.x-p.x)>=248||Math.abs(g.y-p.y)>=146);}
});

test('variable-height cards retain their measured bounds during alignment and dragging',()=>{
  const nodes=[{id:'a'},{id:'b'},{id:'c'}],edges=[{from:'a',to:'b'},{from:'a',to:'c'}];
  const sizes={a:{width:248,height:440},b:{width:248,height:720},c:{width:248,height:180}};
  const layout=layoutGraph(nodes,edges,{},sizes),a=layout.positions.get('a'),b=layout.positions.get('b'),c=layout.positions.get('c');
  assert.ok(b.y+b.height<c.y);assert.ok(layout.height>=b.y+b.height);assert.ok(layout.height>=c.y+c.height);
  assert.equal(edgeRoute(a,b).path.split(' C')[0],`M ${a.x+a.width} ${a.y+a.height/2}`);
  const moved=dragPosition(a,50,30,1);assert.equal(moved.height,440);assert.equal(moved.width,248);
  const saved=layoutGraph(nodes,edges,{a:{x:800,y:900}},sizes);assert.equal(saved.positions.get('a').height,440);assert.ok(saved.height>=1440);
});

test('planned gap markings follow recommendation state without changing saved graph or gap sources',()=>{
  const original={nodes:[{id:'p',type:'problem'}],edges:[]},gap={id:'g',type:'solution',temporary:true,edges:[{from:'p',to:'g',relation:'considers',temporary:true}]};
  const rec={gap,targetIds:['p'],plannedAgendaId:'agenda'},before=structuredClone(original);
  const planned=withRecommendedGaps(original,[rec]);assert.equal(planned.nodes.at(-1).plannedAgendaId,'agenda');assert.equal(planned.nodes.at(-1).id,gap.id);
  assert.deepEqual(original,before);assert.equal(gap.plannedAgendaId,undefined);
  const unassigned=withRecommendedGaps(original,[{...rec,plannedAgendaId:null}]);assert.equal(unassigned.nodes.at(-1).plannedAgendaId,null);assert.equal(unassigned.nodes.length,planned.nodes.length);
});

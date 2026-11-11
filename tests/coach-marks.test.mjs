import {test} from 'node:test';
import assert from 'node:assert/strict';

test('coach marks show each step once and keep steps whose target is not on screen for a later visit', async () => {
  const store={};globalThis.localStorage={getItem:k=>store[k]??null,setItem:(k,v)=>{store[k]=v;}};
  globalThis.setInterval=()=>0;globalThis.clearInterval=()=>{};
  const el=()=>({getClientRects:()=>[1],getBoundingClientRect:()=>({top:0,left:0,right:10,bottom:10,width:10,height:10}),scrollIntoView(){}});
  const doc={createElement:()=>({style:{},setAttribute(){},remove(){},addEventListener(){},querySelector:()=>({focus(){}}),offsetWidth:300,offsetHeight:100}),body:{append(){}},addEventListener(){},removeEventListener(){},
    defaultView:{innerWidth:1200,innerHeight:800,addEventListener(){},removeEventListener(){}}};
  let present=['.a'];const root={ownerDocument:doc,querySelectorAll:sel=>present.includes(sel)?[el()]:[]};
  const {coachTour,closeCoach}=await import('../public/coach-marks.mjs');
  const steps=[{target:'.a',title:'A',body:''},{target:'.b',title:'B',body:''}];
  assert.equal(coachTour('m',steps,{root}),true);closeCoach();
  assert.equal(coachTour('m',steps,{root}),false,'a seen step is not shown again');
  present=['.a','.b'];assert.equal(coachTour('m',steps,{root}),true,'the step that was missing shows later');closeCoach();
  assert.equal(coachTour('m',steps,{root}),false);
  globalThis.localStorage={getItem(){throw Error('blocked');},setItem(){throw Error('blocked');}};
  assert.equal(coachTour('n',steps,{root}),false,'blocked storage shows nothing rather than every time');
});

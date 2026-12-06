import test from 'node:test';
import assert from 'node:assert/strict';
import {saveVerifiedSnapshot} from '../src/sync.js';
const state=(trendIssues=[])=>({projects:[],tasks:[],sessions:[],trendIssues});
function mock(initialRow,{corrupt=false}={}){
 let row=initialRow,writes=0,reads=0;
 const write=async patch=>{writes++;row={...patch,data:corrupt?state():patch.data};return {data:[{updated_at:patch.updated_at}],error:null}};
 const client={from:()=>({
  select:()=>({eq:()=>({maybeSingle:async()=>{reads++;return {data:row,error:null}}})}),
  update:patch=>({eq:()=>({eq:()=>({select:()=>write(patch)})})}),
  insert:patch=>({select:()=>write(patch)})
 })};
 return {client,get reads(){return reads},get writes(){return writes},get row(){return row}};
}
const timestamp='2026-12-06T00:00:00.000Z';
test('unchanged manual backup reads actual server without rewriting',async()=>{
 const data=state([{id:'a'}]),m=mock({data,updated_at:timestamp});
 assert.deepEqual(await saveVerifiedSnapshot(m.client,'u',data,data),data);
 assert.equal(m.reads,1);assert.equal(m.writes,0);
});
test('changed trend records are written and read back',async()=>{
 const old=state(),next=state([{id:'a'}]),m=mock({data:old,updated_at:timestamp});
 assert.deepEqual(await saveVerifiedSnapshot(m.client,'u',old,next),next);
 assert.equal(m.reads,2);assert.equal(m.writes,1);
});
test('missing server row preserves local records',async()=>{
 const data=state([{id:'a'}]),m=mock(null);
 assert.deepEqual(await saveVerifiedSnapshot(m.client,'u',data,data),data);
 assert.equal(m.writes,1);
});
test('a corrupted read-back cannot be reported as successful',async()=>{
 const old=state(),next=state([{id:'a'}]),m=mock({data:old,updated_at:timestamp},{corrupt:true});
 await assert.rejects(saveVerifiedSnapshot(m.client,'u',old,next),/검증/);
});

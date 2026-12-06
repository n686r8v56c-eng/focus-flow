import test from 'node:test';
import assert from 'node:assert/strict';
import {mergeState} from '../src/sync.js';
const report=(date,body)=>({date,sections:[['회의록',body]]});
const state=fromCReports=>({projects:[],tasks:[],...(fromCReports===undefined?{}:{fromCReports})});
const a=report('2026-11-10','첫 기록'),b=report('2026-12-06','오늘'),c=report('2026-12-07','다음 날');
test('Safari and home-screen independently add ID-less reports',()=>{
  const merged=mergeState(state(),state([a,b]),state([a,c]));
  assert.deepEqual(merged.fromCReports,[a,b,c]);
});
test('same-date conflicting text retains both full versions, repeatably',()=>{
 const l=report(a.date,'내 기록'),r=report(a.date,'서버 기록');
 const merged=mergeState(state([a]),state([l]),state([r]));
 assert.deepEqual(merged.fromCReports,[r,l]);
 assert.deepEqual(mergeState(state([a]),state([l]),merged),merged);
});
test('normal one-sided edit is not duplicated',()=>{
 const updated=report(a.date,'수정');
 assert.deepEqual(mergeState(state([a]),state([updated]),state([a,b])).fromCReports,[updated,b]);
});
test('concurrent edits on distinct dates merge and preserve other data',()=>{
 const updated=report(a.date,'수정'),updatedB=report(b.date,'다른 수정');
 const merged=mergeState(state([a,b]),{...state([updated,b]),tasks:[{id:'t'}]},state([a,updatedB]));
 assert.deepEqual(merged.fromCReports,[updated,updatedB]);
 assert.deepEqual(merged.tasks,[{id:'t'}]);
});
test('a deletion racing with an edit retains the edited report',()=>{
 const updated=report(a.date,'수정');
 assert.deepEqual(mergeState(state([a,b]),state([b]),state([updated,b])).fromCReports,[updated,b]);
});
test('unrelated task conflict still remains explicit',()=>{
 assert.throws(()=>mergeState({tasks:[{id:'t',title:'base'}]},{tasks:[{id:'t',title:'left'}]},{tasks:[{id:'t',title:'right'}]}));
});

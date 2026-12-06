import test from 'node:test';
import assert from 'node:assert/strict';
import 'fake-indexeddb/auto';
import {importLegacyTrend, readLegacyTrend, mergeState} from '../src/sync.js';
const item=(id,title=id)=>({id,title,saved:true});
const state=trendIssues=>({projects:[],tasks:[],sessions:[],...(trendIssues===undefined?{}:{trendIssues})});
test('legacy migration preserves current and older records and is repeatable',()=>{
  const current=state([item('current'),item('same','new')]);
  const legacy=[item('old'),item('same','old version')];
  const migrated=importLegacyTrend(current,legacy);
  assert.equal(migrated.trendIssues.length,4);
  assert.ok(migrated.trendIssues.some(x=>x.id==='same'&&x.title==='new'));
  assert.ok(migrated.trendIssues.some(x=>x.recoveredFrom==='same'&&x.title==='old version'));
  assert.deepEqual(importLegacyTrend(migrated,legacy),migrated);
  assert.deepEqual(current,state([item('current'),item('same','new')]));
});
test('empty migration never clears an existing server snapshot',()=>{
  const current=state([item('server')]);
  assert.equal(importLegacyTrend(current,[]),current);
});
test('first saves from two devices merge rather than erase',()=>{
  const merged=mergeState(state(),state([item('a')]),state([item('b')]));
  assert.deepEqual(merged.trendIssues.map(x=>x.id).sort(),['a','b']);
});
test('normal deletes remain deleted; concurrent edits are recovered',()=>{
  const before=state([item('a')]);
  assert.deepEqual(mergeState(before,state([]),before),state([]));
  const merged=mergeState(before,state([]),state([item('a','edited')]));
  assert.equal(merged.trendIssues[0].title,'edited');
  assert.equal(merged.trendIssues[0].recoveredFrom,'a');
});
test('legacy reads are scoped to the account and preserve the original',async()=>{
  const db=await new Promise((resolve,reject)=>{const req=indexedDB.open('focus-flow-trend-v1',1);req.onupgradeneeded=()=>req.result.createObjectStore('workspaces');req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);});
  await new Promise((resolve,reject)=>{const tx=db.transaction('workspaces','readwrite');tx.objectStore('workspaces').put([item('old')],'entertainment:alice');tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);});
  db.close();
  assert.deepEqual(await readLegacyTrend('alice'),[item('old')]);
  assert.deepEqual(await readLegacyTrend('bob'),[]);
  assert.deepEqual(await readLegacyTrend('alice'),[item('old')]);
});

import { useEffect, useRef, useState, useCallback } from "react";
const equal = (a, b) => {const order=x=>Array.isArray(x)?x.map(order):x&&typeof x==='object'?Object.fromEntries(Object.keys(x).sort().map(k=>[k,order(x[k])])):x;return JSON.stringify(order(a))===JSON.stringify(order(b))};
const object = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
// Three-way merge: preserve independent edits; never silently pick a winner.
// Resolve concurrent running-timer edits by event time, while preserving both
// devices' completed entries. The active value is never merged field by field.
const actionTime = (state) => {
  const action = state?.lastAction;
  const value = action?.at || state?.active?.updatedAt || state?.active?.start;
  const parsed = Date.parse(value || "");
  return Number.isFinite(parsed) ? parsed : 0;
};
function mergeTimeLog(base, local, remote, path) {
  const result = {};
  for (const key of new Set([...Object.keys(base || {}), ...Object.keys(local || {}), ...Object.keys(remote || {})])) {
    if (key === "active" || key === "lastAction") continue;
    if (key === "activities" && Array.isArray(local?.activities) && Array.isArray(remote?.activities)) {
      result.activities = [...new Set([...remote.activities, ...local.activities])];
      continue;
    }
    const merged = mergeState(base?.[key], local?.[key], remote?.[key], `${path}.${key}`);
    if (merged !== undefined) result[key] = merged;
  }
  const lChanged = !equal(local?.active, base?.active) || !equal(local?.lastAction, base?.lastAction);
  const rChanged = !equal(remote?.active, base?.active) || !equal(remote?.lastAction, base?.lastAction);
  // When one side only edited history or the activity list, keep the
  // other side's active session unchanged.
  let winner;
  if (!lChanged) winner = remote;
  else if (!rChanged) winner = local;
  else {
    const lt = actionTime(local), rt = actionTime(remote);
    winner = lt > rt ? local : rt > lt ? remote
      : String(local?.lastAction?.id || local?.active?.id || "") >= String(remote?.lastAction?.id || remote?.active?.id || "") ? local : remote;
  }
  if (winner?.active) result.active = winner.active;
  else result.active = null;
  if (winner?.lastAction) result.lastAction = winner.lastAction;
  return result;
}
// Preserve an edited version when a record was deleted or changed on another
// device. The deterministic ID makes retrying pending saves idempotent.
function inboxRecoveryCopy(item, path) {
  const canonical = value => object(value)
    ? Object.fromEntries(Object.keys(value).sort().map(key => [key, canonical(value[key])]))
    : Array.isArray(value) ? value.map(canonical) : value;
  const text = JSON.stringify(canonical(item));
  let hash = 2166136261;
  for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 16777619) >>> 0;
  return {...item, id:`${item.id}~recovery-${hash.toString(16)}`, ...(path === "data.trendIssues" ? {} : {archived:true}), recoveredFrom:item.id};
}
function mergeInbox(base, local, remote, path) {
  const b = new Map((base || []).map(item => [item.id,item]));
  const l = new Map((local || []).map(item => [item.id,item]));
  const r = new Map((remote || []).map(item => [item.id,item]));
  const result = new Map();
  for (const id of new Set([...r.keys(),...l.keys()])) {
    const before=b.get(id), left=l.get(id), right=r.get(id);
    try {
      const item=mergeState(before,left,right,`${path}.${id}`);
      if(item!==undefined) result.set(item.id,item);
    } catch (error) {
      // A true concurrent edit keeps the server record plus a recoverable local
      // version. Delete/edit conflicts keep only the recoverable edited version.
      if (right && left) result.set(right.id,right);
      const copy=inboxRecoveryCopy(left || right, path);
      if(!l.has(copy.id) && !r.has(copy.id)) result.set(copy.id,copy);
    }
  }
  return [...result.values()];
}
// From C records predate ID-based collections. Merge by date, preserving
// both complete report versions on same-day conflicts rather than blocking
// the backup or silently choosing one device's text.
export function mergeFromCReports(base, local, remote) {
  const group = rows => {
    const byDate = new Map();
    for (const row of rows || []) {
      if (!object(row) || typeof row.date !== "string" || !row.date)
        throw new Error("From C 기록 날짜 형식을 확인해 줘. 원본은 유지했어.");
      const entries = byDate.get(row.date) || [];
      if (!entries.some(item=>equal(item,row))) entries.push(row);
      byDate.set(row.date,entries);
    }
    return byDate;
  };
  const b=group(base), l=group(local), r=group(remote);
  return [...new Set([...r.keys(),...l.keys(),...b.keys()])].sort().flatMap(date=>{
    const before=b.get(date)||[], left=l.get(date)||[], right=r.get(date)||[];
    if(equal(left,before))return right;
    if(equal(right,before)||equal(left,right))return left;
    // Server version first; additional conflicting versions stay visible.
    return [...right,...left.filter(row=>!right.some(item=>equal(item,row)))];
  });
}
export function mergeState(base, local, remote, path = "data") {
  if (path === "data.timeLog" && object(local) && object(remote)) return mergeTimeLog(base, local, remote, path);
  if (path.startsWith("data.timeLog.entries.") && object(local) && object(remote)) {
    // Same running session ended on both devices: retain one completed record.
    const l = Date.parse(local.end || ""), r = Date.parse(remote.end || "");
    return (Number.isFinite(l) ? l : 0) >= (Number.isFinite(r) ? r : 0) ? local : remote;
  }
  if (equal(local, base)) return remote;
  if (equal(remote, base) || equal(local, remote)) return local;
  if (path === "data.fromCReports" && [base,local,remote].every(v=>v===undefined||Array.isArray(v)))
    return mergeFromCReports(base,local,remote);
  if ((path === "data.inboxItems" || path === "data.opportunityItems" || path === "data.trendIssues") && (local === undefined || Array.isArray(local)) && (remote === undefined || Array.isArray(remote)))
    return mergeInbox(base,local,remote,path);
  if (
    Array.isArray(local) &&
    Array.isArray(remote) &&
    [...(base || []), ...local, ...remote].every(
      (v) => object(v) && typeof v.id === "string",
    )
  ) {
    const b = new Map((base || []).map((v) => [v.id, v])),
      l = new Map(local.map((v) => [v.id, v])),
      r = new Map(remote.map((v) => [v.id, v]));
    return [...new Set([...r.keys(), ...l.keys()])]
      .map((id) => mergeState(b.get(id), l.get(id), r.get(id), path + "." + id))
      .filter((v) => v !== undefined);
  }
  if (object(local) && object(remote) && (base === undefined || object(base))) {
    const result = {};
    for (const k of new Set([
      ...Object.keys(base || {}),
      ...Object.keys(local),
      ...Object.keys(remote),
    ])) {
      const v = mergeState(base?.[k], local[k], remote[k], path + "." + k);
      if (v !== undefined) result[k] = v;
    }
    return result;
  }
  throw new Error(
    "다른 기기에서 같은 항목을 수정했어. 현재 변경은 이 기기에 보관했어. 다른 기기의 변경을 확인해 줘. (" +
      path +
      ")",
  );
}
export function normalizeState(value) {
  if (
    !value ||
    !Array.isArray(value.projects) ||
    !Array.isArray(value.tasks) ||
    (value.sessions !== undefined && !Array.isArray(value.sessions)) ||
    (value.trendIssues !== undefined && (!Array.isArray(value.trendIssues) || value.trendIssues.some(item => !item || typeof item.id !== "string" || !item.id)))
  )
    throw new Error("저장된 데이터 형식을 확인해야 해. 덮어쓰지 않았어.");
  return {
    ...value,
    tasks: value.tasks.map((t) => ({ ...t, subtasks: t.subtasks || [] })),
    sessions: value.sessions || [],
  };
}

// Read the old account-specific TREND database without deleting or rewriting it.
export async function readLegacyTrend(userId) {
  const db = await new Promise((resolve, reject) => {
    const req = indexedDB.open("focus-flow-trend-v1", 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains("workspaces")) req.result.createObjectStore("workspaces");
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
    req.onblocked = () => reject(new Error("TREND 저장소가 다른 탭에서 열려 있어."));
  });
  try {
    return await new Promise((resolve, reject) => {
      const req = db.transaction("workspaces", "readonly").objectStore("workspaces").get("entertainment:" + userId);
      req.onsuccess = () => {
        const rows = req.result;
        if (rows === undefined) return resolve([]);
        if (!Array.isArray(rows) || rows.some(row => !row || typeof row.id !== "string" || !row.id))
          return reject(new Error("기존 TREND 기록 형식을 확인해 줘. 원본은 그대로 유지했어."));
        resolve(rows);
      };
      req.onerror = () => reject(req.error);
    });
  } finally { db.close(); }
}
export function importLegacyTrend(state, legacy) {
  if (!legacy.length) return state;
  // Prefer the existing snapshot's record on an ID collision and retain a
  // recoverable copy of a divergent legacy version. Never replace the array.
  const issues = mergeState(undefined, legacy, state.trendIssues || [], "data.trendIssues");
  return {...state, trendIssues:issues};
}

const DB_NAME = "focus-flow-local-v1";
const STORE = "snapshots";
function openDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}
async function diskRead(key) {
  const db = await openDatabase();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, "readonly");
      const req = tx.objectStore(STORE).get(key);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
  } finally { db.close(); }
}
async function diskWrite(key, value) {
  const db = await openDatabase();
  try {
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, "readwrite");
      tx.objectStore(STORE).put(value, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } finally { db.close(); }
}
// A manual backup checks the real server even with no pending edits.
export async function saveVerifiedSnapshot(client, userId, base, local) {
  const fetchRemote = async () => {
    const {data:row,error} = await client.from("focus_flow_states").select("data,updated_at").eq("user_id",userId).maybeSingle();
    if(error)throw error;
    return row;
  };
  const row=await fetchRemote();
  const remote=row?normalizeState(row.data):null;
  const merged=row?mergeState(base||remote,local,remote):local;
  if(row && equal(merged,remote))return remote;
  let result;
  if(row) result=await client.from("focus_flow_states").update({data:merged,updated_at:new Date(Math.max(Date.now(),Date.parse(row.updated_at)+1)).toISOString()}).eq("user_id",userId).eq("updated_at",row.updated_at).select("updated_at");
  else result=await client.from("focus_flow_states").insert({user_id:userId,data:merged,updated_at:new Date().toISOString()}).select("updated_at");
  if(result.error)throw result.error;
  if(!result.data?.length)throw new Error("서버 데이터가 변경됐어. 다시 백업해 줘.");
  const checked=await fetchRemote();
  if(!checked || !equal(normalizeState(checked.data),normalizeState(merged)))throw new Error("서버에 저장된 기록의 검증에 실패했어. 다시 백업해 줘.");
  return normalizeState(checked.data);
}

const dayStamp = () => new Date().toLocaleDateString("en-CA");
export function useSyncedState(client, userId, initial) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [backupInfo, setBackupInfo] = useState({status:"loading",lastBackup:null});
  const context = useRef(null);
  useEffect(() => {
    const ctx = {active:true,userId,local:null,base:null,dirty:false,busy:false,lastBackup:null,backupDay:null,trendMigrated:false,write:Promise.resolve()};
    context.current = ctx;
    setLoading(true);setData(null);setError("");
    if (!userId) {setLoading(false);return ()=>{ctx.active=false;};}
    const key = "state:"+userId;
    const legacyKey = "focus-flow-pending:"+userId;
    const persist = () => {
      const snapshot = {local:ctx.local,base:ctx.base,dirty:ctx.dirty,lastBackup:ctx.lastBackup,backupDay:ctx.backupDay,trendMigrated:ctx.trendMigrated};
      ctx.write = ctx.write.catch(()=>{}).then(()=>diskWrite(key,snapshot)).catch(e=>{
        if(ctx.active)setError("기기 저장 실패: "+e.message);
        throw e;
      });
      return ctx.write;
    };
    const fetchRemote = async () => {
      const {data:row,error:e} = await client.from("focus_flow_states").select("data,updated_at").eq("user_id",userId).maybeSingle();
      if(e)throw e;
      return row;
    };
    ctx.backup = async (manual=false) => {
      if (!ctx.active || ctx.busy || !ctx.local || (!manual && (!ctx.dirty || ctx.backupDay===dayStamp()))) return;
      ctx.busy=true;
      setBackupInfo({status:"backing-up",lastBackup:ctx.lastBackup});
      try {
        for(let attempt=0;attempt<3;attempt++){
          await ctx.write;
          const localAtStart=ctx.local;
          const merged=await saveVerifiedSnapshot(client,userId,ctx.base,localAtStart);
          const next=mergeState(localAtStart,ctx.local,merged);
          ctx.base=merged;
          ctx.local=next;
          ctx.dirty=!equal(ctx.local,merged);
          ctx.lastBackup=new Date().toISOString();
          ctx.backupDay=dayStamp();
          await persist();
          if(ctx.active)setData(ctx.local);
          if(!ctx.dirty)break;
        }
        if(ctx.active){setError("");setBackupInfo({status:ctx.dirty?"pending":"saved",lastBackup:ctx.lastBackup,...(ctx.dirty?{error:"백업 중 새 변경이 생겼어. 다시 백업해 줘."}:{})});}
      }catch(e){
        if(ctx.active){const message=e?.message||String(e);setError("백업 실패 (로컬 데이터 유지): "+message);setBackupInfo({status:"failed",lastBackup:ctx.lastBackup,error:message});}
      }finally{ctx.busy=false;}
    };
    ctx.change=(fn)=>{
      const next=typeof fn==="function"?fn(ctx.local):fn;
      if(equal(next,ctx.local))return;
      ctx.local=next;ctx.dirty=true;
      setData(next);setBackupInfo({status:ctx.busy?"backing-up":"pending",lastBackup:ctx.lastBackup});
      void persist().catch(()=>{});
    };
    (async()=>{
      try {
        const saved=await diskRead(key);
        if(saved) {
          ctx.local=normalizeState(saved.local);
          ctx.base=saved.base?normalizeState(saved.base):null;
          ctx.dirty=Boolean(saved.dirty);
          ctx.lastBackup=saved.lastBackup||null;
          ctx.backupDay=saved.backupDay||null;
          ctx.trendMigrated=Boolean(saved.trendMigrated);
        } else {
          // First migration: import the authoritative Supabase snapshot BEFORE enabling local writes.
          const row=await fetchRemote();
          const remote=row?normalizeState(row.data):structuredClone(initial);
          let local=remote,base=remote,dirty=false;
          const pending=localStorage.getItem(legacyKey);
          if(pending){
            const parsed=JSON.parse(pending);
            base=normalizeState(parsed.base);
            local=normalizeState(parsed.local);
            dirty=true;
          }
          ctx.local=local;ctx.base=base;ctx.dirty=dirty;
          await persist();
          // Verify the persisted snapshot before declaring migration successful.
          const verified=await diskRead(key);
          if(!verified||!equal(verified.local,local))throw new Error("IndexedDB 이전 검증 실패");
          if(pending)localStorage.removeItem(legacyKey);
        }
        let migrated=false;
        if (!ctx.trendMigrated) {
          const legacy=await readLegacyTrend(userId);
          const next=importLegacyTrend(ctx.local,legacy);
          migrated=!equal(next,ctx.local);
          ctx.local=next;
          ctx.dirty=ctx.dirty||migrated;
          ctx.trendMigrated=true;
          await persist();
          const verified=await diskRead(key);
          if(!verified?.trendMigrated || !equal(verified.local,ctx.local))throw new Error("TREND 이전 검증 실패. 기존 기록은 유지했어.");
        }
        if(ctx.active){
          setData(ctx.local);
          setBackupInfo({status:ctx.dirty?"pending":"saved",lastBackup:ctx.lastBackup});
          if(ctx.dirty && (migrated || ctx.backupDay!==dayStamp()))void ctx.backup(migrated);
        }
      }catch(e){if(ctx.active)setError("데이터 이전/불러오기 실패 (서버 데이터 보존): "+e.message);}
      finally{if(ctx.active)setLoading(false);}
    })();
    const onResume=()=>{if(document.visibilityState==="visible"&&ctx.dirty&&ctx.backupDay!==dayStamp())void ctx.backup();};
    const dailyCheck=setInterval(onResume,60000);
    window.addEventListener("focus",onResume);
    window.addEventListener("online",onResume);
    document.addEventListener("visibilitychange",onResume);
    return ()=>{ctx.active=false;clearInterval(dailyCheck);window.removeEventListener("focus",onResume);window.removeEventListener("online",onResume);document.removeEventListener("visibilitychange",onResume);};
  },[client,userId,initial]);
  const change=useCallback(fn=>context.current?.change?.(fn),[]);
  const backupNow=useCallback(()=>context.current?.backup?.(true),[]);
  const canLogout=useCallback(async()=>{const ctx=context.current;if(!ctx)return true;try{await ctx.write;}catch{return false;}return !ctx.dirty && !ctx.busy;},[]);
  return {data,change,loading,error,canLogout,backupNow,backupInfo};
}

import React,{useState,useRef,useEffect} from "react";
import {ChevronLeft,ChevronRight,Plus,X,Check,Trash2,Eraser} from "lucide-react";
import "./macro-plan.css";
import "./daily-plan.css";

const PALETTES=[
 {name:"보라",colors:["#EDE2FA","#D7BCEF","#BD99E5","#9B72D1","#7749B2","#523083"]},
 {name:"민트",colors:["#E0F7EE","#B8EAD8","#8BD6BE","#5BBB9D","#368F75","#216956"]},
 {name:"핑크",colors:["#FCE9F1","#F7CBDD","#EBA8C6","#DB80AD","#BD568C","#8D3567"]},
 {name:"블루",colors:["#E7F2FC","#C3DDF8","#99C4EF","#6BA6E2","#427EBD","#285D94"]},
 {name:"옐로",colors:["#FFF6DA","#FBE8B3","#F3D480","#DFB451","#AE8335","#77581F"]},
 {name:"코랄",colors:["#FDE9E1","#F8CFC0","#F2AA91","#E48768","#BE624A","#914434"]},
 {name:"인디고",colors:["#E9E9FA","#C9CAF2","#A6AAE3","#858BD0","#5E65AF","#41477E"]},
 {name:"그린",colors:["#EDF5DE","#D3E8B2","#B0D68B","#89BA62","#609642","#3E702E"]},
 {name:"흑백",colors:["#F5F5F5","#DEDEDE","#BDBDBD","#949494","#666666","#343434"]},
 {name:"오렌지",colors:["#FFF0DF","#FFD8B0","#FFBC80","#F49A50","#D87627","#995018"]},
 {name:"레드",colors:["#FCE6E6","#F7BFC1","#EA9298","#D9646C","#B83D49","#81232D"]},
 {name:"브라운",colors:["#F3EAE2","#E3CEBC","#CDAE91","#AE886B","#896448","#60432F"]}
];
const paletteOf=family=>PALETTES.find(p=>p.name===family)||PALETTES[0];
const swatchOf=(family,shade)=>paletteOf(family).colors[Math.max(0,Math.min(5,Number(shade)||0))];
const colorText=hex=>{
 const rgb=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255);
 const light=rgb.map(v=>v<=0.04045?v/12.92:((v+0.055)/1.055)**2.4);
 const luminance=0.2126*light[0]+0.7152*light[1]+0.0722*light[2];
 return luminance<0.31?"#FFFFFF":"#30243D";
};
const pad=n=>String(n).padStart(2,"0");
const dateString=d=>`${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
const dayFromKey=s=>{const [y,m,d]=s.split("-").map(Number);return new Date(y,m-1,d,12)};
const addDay=(s,n)=>{const d=dayFromKey(s);d.setDate(d.getDate()+n);return dateString(d)};
const slotHours=Array.from({length:17},(_,i)=>String((6+i)%24).padStart(2,"0")+":00");
const uid=()=>Math.random().toString(36).slice(2,11);
const dailyPeriods=[
 {id:"morning",name:"아침",range:"06:00–12:00",start:0,end:6},
 {id:"afternoon",name:"점심",range:"12:00–18:00",start:6,end:12},
 {id:"evening",name:"저녁",range:"18:00–23:00",start:12,end:17}
];
const slotTime=i=>pad(6+Math.floor(i/4))+":"+pad((i%4)*15);

export function DailyPlan({data,onDataChange}){
 const [day,setDay]=useState(()=>dateString(new Date()));
 const [selected,setSelected]=useState(null);
 const [expanded,setExpanded]=useState(()=>{
  const hour=new Date().getHours();
  return {[hour<12?"morning":hour<18?"afternoon":"evening"]:true};
 });
 const [modal,setModal]=useState(false);
 const [editing,setEditing]=useState(null);
 const [draft,setDraft]=useState("");
 const [shade,setShade]=useState(0);
 const [family,setFamily]=useState("보라");
 const [error,setError]=useState("");
 const [erase,setErase]=useState(false);
 const [noteCell,setNoteCell]=useState(null);
 const [noteDraft,setNoteDraft]=useState("");
 const cellHoldTimer=useRef(null);
 const cellHoldTriggered=useRef(false);
 const pendingTap=useRef(null);
 useEffect(()=>()=>{if(pendingTap.current)clearTimeout(pendingTap.current.timer);},[]);
 useEffect(()=>()=>clearTimeout(cellHoldTimer.current),[]);
 const cancelCellHold=()=>clearTimeout(cellHoldTimer.current);
 const longPressTimer=useRef(null);
 const longPressTriggered=useRef(false);
 const holdId=useRef(null);
 useEffect(()=>()=>clearTimeout(longPressTimer.current),[]);
 const cancelHold=()=>{clearTimeout(longPressTimer.current);holdId.current=null;};
 const startHold=(e,item)=>{
  if(e.pointerType==="mouse"&&e.button!==0)return;
  cancelHold();
  holdId.current=item.id;
  longPressTriggered.current=false;
  longPressTimer.current=setTimeout(()=>{
   longPressTriggered.current=true;
   holdId.current=null;
   openEdit(item);
  },550);
 };
 const selectCategory=id=>{
  if(longPressTriggered.current){longPressTriggered.current=false;return;}
  setSelected(id);setErase(false);
 };
 const plan=data.dailyPlan||{};
 const categories=plan.categories||[];
 const assignments=plan.assignments?.[day]||{};
 const chosen=categories.find(c=>c.id===selected);
 const allocationSummary=categories.map(category=>({
  ...category,
  count:Object.values(assignments).filter(id=>id===category.id).length
 })).filter(item=>item.count>0);
 const allocatedCount=allocationSummary.reduce((sum,item)=>sum+item.count,0);
 const notes=(plan.notes?.[day]||{});
 const noteEntries=Object.entries(notes).filter(([index,value])=>Number.isInteger(Number(index))&&Number(index)>=0&&Number(index)<68&&typeof value==="string"&&value.trim()).sort((a,b)=>Number(a[0])-Number(b[0])).map(([index,value])=>{
  const slot=Number(index);
  const hour=String((6+Math.floor(slot/4))%24).padStart(2,"0");
  const minute=String((slot%4)*15).padStart(2,"0");
  const category=categories.find(item=>item.id===assignments[slot]);
  return {slot,time:hour+":"+minute,category,text:value};
 });
 const openCellNote=i=>{setNoteCell(i);setNoteDraft(notes[i]||"");};
 const startCellHold=(e,i)=>{
  if(e.pointerType==="mouse"&&e.button!==0)return;
  cancelCellHold();cellHoldTriggered.current=false;
  cellHoldTimer.current=setTimeout(()=>{cellHoldTriggered.current=true;openCellNote(i);},550);
 };
 const clearCell=i=>update(m=>{
  const all={...(m.assignments||{})};
  const next={...(all[day]||{})};
  delete next[i];delete next[i+1];
  all[day]=next;
  return {...m,assignments:all};
 });
 const clickCell=i=>{
  if(cellHoldTriggered.current){cellHoldTriggered.current=false;return;}
  const key=`${day}:${i}`;
  if(pendingTap.current?.key===key){
   clearTimeout(pendingTap.current.timer);pendingTap.current=null;
   clearCell(i);
   return;
  }
  if(pendingTap.current){
   clearTimeout(pendingTap.current.timer);
   pendingTap.current.action();
  }
  const action=()=>paint(i);
  const timer=setTimeout(()=>{
   if(pendingTap.current?.key===key){pendingTap.current=null;action();}
  },300);
  pendingTap.current={key,timer,action};
 };
 const deleteCellNote=()=>{
  update(m=>{
   const all={...(m.notes||{})};
   const key=day;
   const next={...(all[key]||{})};
   delete next[noteCell];
   if(Object.keys(next).length)all[key]=next;else delete all[key];
   return {...m,notes:all};
  });
  setNoteCell(null);setNoteDraft("");
 };
 const saveCellNote=e=>{
  e.preventDefault();
  const value=noteDraft.trim();
  update(m=>{
   const all={...(m.notes||{})};
   const next={...(all[day]||{})};
   if(value)next[noteCell]=value;else delete next[noteCell];
   if(Object.keys(next).length)all[day]=next;else delete all[day];
   return {...m,notes:all};
  });
  setNoteCell(null);
 };
 const update=fn=>onDataChange(old=>({...old,dailyPlan:fn(old.dailyPlan||{})}));
 const openNew=()=>{setEditing(null);setDraft("");setFamily(PALETTES[categories.length%PALETTES.length].name);setShade(0);setError("");setModal(true);};
 const openEdit=c=>{setEditing(c.id);setDraft(c.name);setShade(c.shade??0);setFamily(c.family||"보라");setError("");setModal(true);};
 const save=e=>{
  e.preventDefault();
  const name=draft.trim();
  if(!name){setError("이름을 입력해 줘.");return;}
  if(categories.some(c=>c.id!==editing&&c.name.toLowerCase()===name.toLowerCase())){setError("같은 이름이 있어.");return;}
  if(editing){
   update(m=>({...m,categories:(m.categories||[]).map(c=>c.id===editing?{...c,name,shade,family}:c)}));
  }else{
   const id=uid();update(m=>({...m,categories:[...(m.categories||[]),{id,name,shade,family}]}));setSelected(id);setErase(false);
  }
  setModal(false);
 };
 const deleteCategory=()=>{
  if(!editing||!window.confirm("이 항목과 배정된 주차를 모두 지울까?"))return;
  update(m=>({...m,categories:(m.categories||[]).filter(c=>c.id!==editing),assignments:Object.fromEntries(Object.entries(m.assignments||{}).map(([y,cells])=>[y,Object.fromEntries(Object.entries(cells||{}).filter(([,id])=>id!==editing))]))}));
  if(selected===editing)setSelected(null);
  setModal(false);
 };
 const paint=i=>{
  const target=erase?null:selected;
  if(!erase&&!chosen)return;
  update(m=>{
   const all={...(m.assignments||{})};
   const next={...(all[day]||{})};
   if(!target||(next[i]===target&&next[i+1]===target)){delete next[i];delete next[i+1];}
   else {next[i]=target;next[i+1]=target;}
   all[day]=next;
   return {...m,assignments:all};
  });
 };
 return <section className="macro-board daily-board" aria-label="데일리 17시간 계획">
  <style>{`
   .daily-board .daily-period-grid{gap:10px}
   .daily-board .daily-period-toggle{width:100%;display:flex;align-items:center;justify-content:space-between;gap:5px;border:0;border-radius:10px;background:#eee7f6;color:#654785;padding:9px 10px;font:inherit;font-size:13px;font-weight:800;text-align:left;cursor:pointer}
   .daily-board .daily-period-toggle small{display:block;margin-top:2px;font-size:10px;font-weight:600;opacity:.8;font-variant-numeric:tabular-nums}
   .daily-board .daily-period-chevron{font-size:19px;line-height:1}
   .daily-board .daily-period-rows{display:flex;flex-direction:column;gap:var(--macro-gap,5px);margin-top:6px}
   .daily-board .daily-half-hour-row{grid-template-columns:repeat(2,minmax(0,1fr))}
   .daily-board .daily-half-hour-tile{height:74px;min-height:74px;max-height:74px;border-radius:10px;overflow:hidden;gap:5px}
   .daily-board .daily-half-hour-label{font-size:10px;line-height:1.1;font-weight:700;opacity:.78;font-variant-numeric:tabular-nums;white-space:nowrap}
   .daily-board .daily-half-hour-tile .macro-week-name{font-size:13px}
   .daily-board .daily-half-hour-tile .macro-week-placeholder{font-size:22px}
   .daily-board .daily-half-hour-mixed{padding:0}
   .daily-board .daily-half-hour-split{display:grid;grid-template-columns:1fr 1fr;width:100%;height:100%;overflow:hidden}
   .daily-board .daily-half-hour-segment{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;min-width:0;padding:3px 1px;overflow:hidden}
   .daily-board .daily-half-hour-segment small{font-size:9px;opacity:.8;font-variant-numeric:tabular-nums}
   .daily-board .daily-half-hour-segment .macro-week-name{font-size:11px}
   .daily-board .daily-note-slot-switch{display:flex;gap:6px}
   .daily-board .daily-note-slot-switch button{flex:1;border:1px solid #e4d8ee;background:#fbf8ff;border-radius:8px;padding:8px;color:#6c5485;font:inherit;font-size:12px}
   .daily-board .daily-note-slot-switch button[aria-pressed=true]{background:#e9dcf5;border-color:#9570c7;font-weight:750}
   @media(max-width:390px){.daily-board .daily-half-hour-tile{height:70px;min-height:70px;max-height:70px}.daily-board .daily-half-hour-label{font-size:9px}}
   @media(min-width:700px){.daily-board .daily-half-hour-tile{height:100px;min-height:100px;max-height:100px}.daily-board .daily-half-hour-label{font-size:12px}}
  `}</style>
  <div className="macro-board-header">
   <div className="macro-board-heading"><span>DAILY PLAN</span><h2>17 Hours</h2></div>
   <div className="macro-year-nav"><button type="button" aria-label="이전 날짜" onClick={()=>setDay(d=>addDay(d,-1))}><ChevronLeft size={19}/></button><strong>{day.slice(5).replace("-",".")}</strong><button type="button" aria-label="다음 날짜" onClick={()=>setDay(d=>addDay(d,1))}><ChevronRight size={19}/></button></div>
  </div>
  <div className="macro-board-body">
   <div className="macro-week-side">
    
    <div className="macro-week-grid daily-period-grid">
     {dailyPeriods.map(period=><div className="daily-period" key={period.id}>
      <button type="button" className="daily-period-toggle" aria-expanded={Boolean(expanded[period.id])}
       onClick={()=>setExpanded(prev=>({...prev,[period.id]:!prev[period.id]}))}>
       <span>{period.name}<small>{period.range}</small></span>
       <span className="daily-period-chevron" aria-hidden="true">{expanded[period.id]?"⌃":"⌄"}</span>
      </button>
      {expanded[period.id]&&<div className="daily-period-rows">
       {slotHours.slice(period.start,period.end).map((hour,offset)=>{
        const row=period.start+offset;
        return <div className="macro-week-row daily-half-hour-row" key={hour}>
         <span className="macro-row-date">{hour}</span>
         {[0,1].map(col=>{
          const i=row*4+col*2;
          const a=categories.find(c=>c.id===assignments[i]);
          const b=categories.find(c=>c.id===assignments[i+1]);
          const mixed=a?.id!==b?.id;
          const assigned=a||b;
          const swatch=assigned?swatchOf(assigned.family,assigned.shade):null;
          const label=slotTime(i)+"–"+slotTime(i+2);
          return <button type="button" key={i} onClick={()=>clickCell(i)}
           onPointerDown={e=>startCellHold(e,notes[i+1]&&!notes[i]?i+1:i)}
           onPointerUp={cancelCellHold} onPointerLeave={cancelCellHold} onPointerCancel={cancelCellHold}
           onContextMenu={e=>e.preventDefault()}
           aria-label={label+" "+(mixed?[a?.name||"미배정",b?.name||"미배정"].join(" / "):assigned?.name||"미배정")}
           aria-pressed={Boolean(assigned)}
           className={`macro-week-tile daily-half-hour-tile ${assigned?"is-assigned":""} ${mixed?"daily-half-hour-mixed":""}`}
           style={assigned&&!mixed?{backgroundColor:swatch,color:colorText(swatch)}:undefined}>
           {mixed?<span className="daily-half-hour-split">{[a,b].map((c,j)=>{
            const color=c?swatchOf(c.family,c.shade):null;
            return <span key={j} className="daily-half-hour-segment" style={c?{backgroundColor:color,color:colorText(color)}:undefined}><small>{slotTime(i+j)}</small><span className="macro-week-name">{c?.name||"+"}</span></span>;
           })}</span>:<><span className="daily-half-hour-label">{label}</span>{assigned?<span className="macro-week-name">{assigned.name}</span>:<span className="macro-week-placeholder">+</span>}</>}
           {(notes[i]||notes[i+1])&&<span className="macro-cell-note-dot" aria-hidden="true" style={{backgroundColor:assigned&&!mixed&&Number(assigned.shade??0)>=3?"#FFFFFF":"#523083"}}/>}
          </button>;
         })}
        </div>;
       })}
      </div>}
     </div>)}
    </div>
   </div>
   <aside className="macro-palette" aria-label="컬러 항목">
    {categories.map(c=><div key={c.id} className="macro-palette-item">
     <button type="button" className={`macro-palette-choice ${selected===c.id&&!erase?"selected":""}`}
      style={{backgroundColor:swatchOf(c.family,c.shade),color:colorText(swatchOf(c.family,c.shade))}}
      aria-pressed={selected===c.id&&!erase}
      aria-label={c.name+" 선택, 길게 눌러 수정"}
      onPointerDown={e=>startHold(e,c)}
      onPointerUp={cancelHold}
      onPointerCancel={cancelHold}
      onPointerLeave={cancelHold}
      onContextMenu={e=>e.preventDefault()}
      onClick={()=>selectCategory(c.id)} title={c.name}>
      <span>{c.name}</span>{selected===c.id&&!erase&&<Check size={15} strokeWidth={3}/>}
     </button>
    </div>)}
    <button type="button" className="macro-palette-add" onClick={openNew} aria-label="컬러 항목 추가"><Plus size={25}/></button>
    <button type="button" className={`macro-palette-eraser ${erase?"selected":""}`} onClick={()=>{setErase(true);setSelected(null)}} aria-pressed={erase}><Eraser size={19}/></button>
   </aside>
  </div>
  <div className="macro-allocation-summary" aria-label="시간별 배분 요약">
   <div className="macro-allocation-total">배분 합계 <strong>{(allocatedCount*0.25).toLocaleString("ko-KR",{maximumFractionDigits:2})+"시간"}</strong></div>
   <div className="macro-allocation-items">{allocationSummary.map(item=><div key={item.id} className="macro-allocation-item">
    <span className="macro-allocation-swatch" style={{backgroundColor:swatchOf(item.family,item.shade)}}/>
    <span className="macro-allocation-name">{item.name}</span>
    <strong>{(item.count*0.25).toLocaleString("ko-KR",{maximumFractionDigits:2})+"시간"}</strong>
   </div>)}</div>
  </div>
  <details className="daily-notes-accordion">
   <summary><span>시간 메모 <strong>{noteEntries.length}</strong></span><span className="daily-notes-chevron" aria-hidden="true">⌄</span></summary>
   <div className="daily-notes-list">
    {noteEntries.length?noteEntries.map(entry=><div className="daily-notes-entry" key={entry.slot}>
     <span className="daily-notes-time">{entry.time}</span>
     <div className="daily-notes-body">
      {entry.category&&<div className="daily-notes-category"><span className="macro-allocation-swatch" style={{backgroundColor:swatchOf(entry.category.family,entry.category.shade)}}/>{entry.category.name}</div>}
      <div className="daily-notes-text">{entry.text}</div>
     </div>
     <button type="button" className="daily-notes-edit" aria-label={entry.time+" 메모 수정"} onClick={()=>openCellNote(entry.slot)}>수정</button>
    </div>):<div className="daily-notes-empty">작성된 시간 메모가 없어</div>}
   </div>
  </details>
  <div className="macro-board-footer"><span>{(allocatedCount/2).toLocaleString("ko-KR",{maximumFractionDigits:1})} / 34칸 배정</span><span>{erase?"지울 칸을 눌러줘":chosen?`${chosen.name} 선택 중 · 칸을 눌러 배정`:"오른쪽에서 항목을 선택해 줘"}</span></div>
  {noteCell!==null&&<div className="macro-modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)setNoteCell(null)}}>
   <form className="macro-modal macro-cell-note-modal" onSubmit={saveCellNote} role="dialog" aria-modal="true" aria-label="칸 메모 편집">
    <div className="macro-modal-heading"><h3>시간 메모</h3><button type="button" aria-label="닫기" onClick={()=>setNoteCell(null)}><X size={21}/></button></div>
    <div className="daily-note-slot-switch" aria-label="30분 안의 메모 시간">{[Math.floor(noteCell/2)*2,Math.floor(noteCell/2)*2+1].map(i=><button type="button" key={i} aria-pressed={noteCell===i} onClick={()=>{if(i!==noteCell&&(noteDraft.trim()===(notes[noteCell]||"").trim()||window.confirm("저장하지 않은 메모 변경을 버릴까?")))openCellNote(i);}}>{slotTime(i)}{notes[i]?" · 메모":""}</button>)}</div>
    <textarea autoFocus rows={5} aria-label="상세 계획" placeholder="무엇을 할까?" value={noteDraft} onChange={e=>setNoteDraft(e.target.value)}/>
    <div className="macro-modal-actions">{notes[noteCell]&&<button type="button" className="macro-delete" onClick={deleteCellNote}><Trash2 size={16}/> 삭제</button>}<button type="button" className="macro-cancel" onClick={()=>setNoteCell(null)}>취소</button><button type="submit" className="macro-save">저장</button></div>
   </form>
  </div>}
  {modal&&<div className="macro-modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)setModal(false)}}>
   <form className="macro-modal" onSubmit={save} role="dialog" aria-modal="true" aria-label={editing?"항목 수정":"항목 추가"}>
    <div className="macro-modal-heading"><h3>{editing?"항목 수정":"새 항목"}</h3><button type="button" aria-label="닫기" onClick={()=>setModal(false)}><X size={21}/></button></div>
    <label htmlFor="macro-category-name">이름</label>
    <input id="macro-category-name" autoFocus maxLength={30} value={draft} onChange={e=>{setDraft(e.target.value);setError("")}} placeholder="예: 논점 진도"/>
    <div className="macro-modal-color-label">컬러 계열</div>
    <div className="macro-family-options" role="group" aria-label="컬러 계열 선택">
     {PALETTES.map(p=><button type="button" key={p.name} className={family===p.name?"active":""} aria-pressed={family===p.name}
      onClick={()=>setFamily(p.name)}>
      <span className="macro-family-dot" style={{background:p.colors[3]}}/>
      <span>{p.name}</span>
     </button>)}
    </div>
    <div className="macro-modal-color-label">명도 6단계</div>
    <div className="macro-color-options">{paletteOf(family).colors.map((hex,i)=><button type="button" key={i} aria-label={family+" "+(i+1)+"단계"} aria-pressed={shade===i} className={shade===i?"active":""} style={{backgroundColor:hex,color:colorText(hex)}} onClick={()=>setShade(i)}>{shade===i&&<Check size={22} strokeWidth={3}/>}</button>)}</div>
    <div className="macro-modal-preview" style={{background:swatchOf(family,shade),color:colorText(swatchOf(family,shade))}}>{draft||"미리보기"}</div>
    {error&&<p className="macro-modal-error" role="alert">{error}</p>}
    <div className="macro-modal-actions">{editing&&<button type="button" className="macro-delete" onClick={deleteCategory}><Trash2 size={16}/> 삭제</button>}<button type="button" className="macro-cancel" onClick={()=>setModal(false)}>취소</button><button type="submit" className="macro-save">저장</button></div>
   </form>
  </div>}
 </section>;
}
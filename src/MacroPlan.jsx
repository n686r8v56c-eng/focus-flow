import React,{useState,useRef,useEffect} from "react";
import {ChevronDown,Plus,X,Check,Pencil,Trash2,Eraser} from "lucide-react";
import "./macro-plan.css";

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
const monday=d=>{const result=new Date(d);result.setHours(12,0,0,0);result.setDate(result.getDate()-(result.getDay()+6)%7);return result;};
const weekDates=(year,anchor)=>{const base=monday(new Date(year,anchor.getMonth(),anchor.getDate(),12));return Array.from({length:52},(_,i)=>{const d=new Date(base);d.setDate(base.getDate()+i*7);return d;});};
const short=d=>`${d.getMonth()+1}/${d.getDate()}`;
const uid=()=>Math.random().toString(36).slice(2,11);
const macroGroups=[{id:"body",name:"몸"},{id:"face",name:"얼굴"},{id:"income",name:"돈벌이"},{id:"atm",name:"ATM멘"}];
const isMemoryBoard=name=>/^(메모리\s*랩|memory\s*lab)$/i.test(String(name||"").trim());
const inferMacroGroup=name=>{
 const n=String(name||"").trim();
 if(/body|몸|체중|운동|건강|다이어트/i.test(n))return "body";
 if(/beauty|face|얼굴|미용|피부|메이크업/i.test(n))return "face";
 if(/atm/i.test(n))return "atm";
 if(/income|market|sourcing|돈벌이|사업|수익|소싱/i.test(n))return "income";
 return null;
};

export function MacroPlan({data,onDataChange}){
 const [year,setYear]=useState(()=>new Date().getFullYear());
 const [groupId,setGroupId]=useState("body");
 const [requestedBoardId,setBoardId]=useState(null);
 const [boardsOpen,setBoardsOpen]=useState(false);
 const [boardEditing,setBoardEditing]=useState(null);
 const [boardDraft,setBoardDraft]=useState("");
 const [boardError,setBoardError]=useState("");
 const boardMenuRef=useRef(null);
 const [selected,setSelected]=useState(null);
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
 const macro=data.macroPlan||{};
 const boards=macro.boards||[];
 const baseName=macro.baseBoardName||"메모리랩";
 const storedBoards=[...(!isMemoryBoard(baseName)?[{id:"default",name:baseName,groupId:macro.baseBoardGroupId}]:[]),...boards.filter(b=>!isMemoryBoard(b.name))];
 const effectiveGroup=b=>macroGroups.some(g=>g.id===b.groupId)?b.groupId:inferMacroGroup(b.name);
 const groupBoards=storedBoards.filter(b=>effectiveGroup(b)===groupId);
 const ungroupedBoards=storedBoards.filter(b=>!effectiveGroup(b));
 const fallbackId="macro-group-"+groupId+"-base";
 const showFallback=!groupBoards.length||Boolean(macro.boardData?.[fallbackId]);
 const visibleBoards=[...groupBoards,...(showFallback&&!storedBoards.some(b=>b.id===fallbackId)?[{id:fallbackId,name:"기본",groupId,virtual:true}]:[]),...ungroupedBoards];
 const activeBoard=visibleBoards.find(b=>b.id===requestedBoardId)||visibleBoards[0];
 const boardId=activeBoard.id;
 const customBoard=macro.boardData?.[boardId];
 const categories=boardId==="default"?(macro.categories||[]):(customBoard?.categories||[]);
 const assignments=boardId==="default"?(macro.assignments?.[year]||{}):(customBoard?.assignments||{});
 useEffect(()=>{
  if(!boardsOpen)return;
  const outside=e=>{if(boardMenuRef.current&&!boardMenuRef.current.contains(e.target))setBoardsOpen(false)};
  document.addEventListener("pointerdown",outside);
  return()=>document.removeEventListener("pointerdown",outside);
 },[boardsOpen]);
 // Keep the 52-week board anchored to its initial start week, not Jan 1.
 // For the current plan the first row starts November 9, 2026.
 const anchorDate=macro.anchorWeek?new Date(macro.anchorWeek+"T12:00:00"):monday(new Date());
 const weeks=weekDates(year,anchorDate);
 const currentMonday=monday(new Date());
 const currentIndex=weeks.findIndex(d=>dateString(d)===dateString(currentMonday));
 const chosen=categories.find(c=>c.id===selected);
 const allocationSummary=categories.map(category=>({
  ...category,
  count:Object.values(assignments).filter(id=>id===category.id).length
 })).filter(item=>item.count>0);
 const allocatedCount=allocationSummary.reduce((sum,item)=>sum+item.count,0);
 const notes=(boardId==="default"?(macro.notes?.[year]||{}):(customBoard?.notes||{}));
 const openCellNote=i=>{setNoteCell(i);setNoteDraft(notes[i]||"");};
 const startCellHold=(e,i)=>{
  if(e.pointerType==="mouse"&&e.button!==0)return;
  cancelCellHold();cellHoldTriggered.current=false;
  cellHoldTimer.current=setTimeout(()=>{cellHoldTriggered.current=true;openCellNote(i);},550);
 };
 const clearCell=i=>update(m=>{
  const all={...(m.assignments||{})};
  const next={...(all[year]||{})};
  delete next[i];
  all[year]=next;
  return {...m,assignments:all};
 });
 const clickCell=i=>{
  if(cellHoldTriggered.current){cellHoldTriggered.current=false;return;}
  const key=`${boardId}:${year}:${i}`;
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
   const key=year;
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
   const next={...(all[year]||{})};
   if(value)next[noteCell]=value;else delete next[noteCell];
   if(Object.keys(next).length)all[year]=next;else delete all[year];
   return {...m,notes:all};
  });
  setNoteCell(null);
 };
 const update=fn=>onDataChange(old=>{
  const m={...old.macroPlan,anchorWeek:old.macroPlan?.anchorWeek||dateString(anchorDate)};
  if(boardId==="default")return {...old,macroPlan:fn(m)};
  const item=m.boardData?.[boardId]||{categories:[],assignments:{}};
  const view={...m,categories:item.categories||[],assignments:{[year]:item.assignments||{}},notes:{[year]:item.notes||{}}};
  const changed=fn(view);
  return {...old,macroPlan:{...m,boardData:{...(m.boardData||{}),[boardId]:{...item,categories:changed.categories||[],assignments:changed.assignments?.[year]||{},notes:changed.notes?.[year]||{}}}}};
 });
 const saveBoard=e=>{
  e.preventDefault();
  const title=boardDraft.trim();
  if(!title){setBoardError("이름을 입력해 줘.");return;}
  if(isMemoryBoard(title)){setBoardError("다른 이름을 입력해 줘.");return;}
  if(visibleBoards.some(b=>b.id!==boardEditing&&b.name.toLowerCase()===title.toLowerCase())){setBoardError("이미 같은 이름이 있어.");return;}
  if(boardEditing==="default"){
   onDataChange(old=>({...old,macroPlan:{...old.macroPlan,baseBoardName:title,baseBoardGroupId:groupId}}));
  }else{
   const id=boardEditing||uid();
   onDataChange(old=>{
    const m=old.macroPlan||{},existing=m.boards||[];
    const nextBoards=existing.some(b=>b.id===id)?existing.map(b=>b.id===id?{...b,name:title,groupId}:b):[...existing,{id,name:title,groupId}];
    return {...old,macroPlan:{...m,boards:nextBoards,boardData:{...(m.boardData||{}),[id]:m.boardData?.[id]||{categories:[],assignments:{}}}}};
   });
   if(!boardEditing){setSelected(null);setErase(false);}
   setBoardId(id);
  }
  setBoardEditing(null);setBoardDraft("");setBoardError("");setBoardsOpen(false);
 };
 const deleteBoard=id=>{
  const target=boards.find(b=>b.id===id);
  if(!target||!window.confirm(`"${target.name}" 계획과 모든 배정 데이터를 삭제할까?`))return;
  onDataChange(old=>{
   const m=old.macroPlan||{},next={...(m.boardData||{})};
   delete next[id];
   return {...old,macroPlan:{...m,boards:(m.boards||[]).filter(b=>b.id!==id),boardData:next}};
  });
  if(boardId===id){setBoardId(null);setSelected(null);setErase(false)}
 };
 const selectBoard=id=>{setBoardId(id);setSelected(null);setErase(false);setBoardsOpen(false);setBoardEditing(null)};
 const selectGroup=id=>{setGroupId(id);setBoardId(null);setSelected(null);setErase(false);setBoardsOpen(false);setBoardEditing(null);setBoardError("")};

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
   const next={...(all[year]||{})};
   if(!target||next[i]===target)delete next[i];else next[i]=target;
   all[year]=next;
   return {...m,assignments:all};
  });
 };
 return <section className="macro-board" aria-label="매크로 52주 계획">
  <div className="macro-board-header">
   <div className="macro-board-heading"><span>MACRO PLAN</span><h2>52 Weeks</h2></div>
   <div className="macro-group-selectors" style={{display:"grid",gap:6,width:"min(52%,240px)",minWidth:0}}>
    <label style={{display:"flex",alignItems:"center",gap:6,minWidth:0,color:"#987bb5",fontSize:10,fontWeight:800,whiteSpace:"nowrap"}}>
     대분류
     <div style={{position:"relative",flex:1,minWidth:0}}>
      <select aria-label="대분류" value={groupId} onChange={e=>selectGroup(e.target.value)} style={{display:"block",width:"100%",height:39,minWidth:0,border:0,background:"#f5f0f9",borderRadius:12,padding:"7px 30px",color:"#654785",fontSize:16,fontWeight:800,textAlign:"center",textAlignLast:"center",lineHeight:"25px",appearance:"none",WebkitAppearance:"none"}}>
       {macroGroups.map(g=><option key={g.id} value={g.id}>{g.name}</option>)}
      </select>
      <ChevronDown size={18} aria-hidden="true" style={{position:"absolute",right:10,top:"50%",transform:"translateY(-50%)",color:"#654785",pointerEvents:"none"}}/>
     </div>
    </label>
    <div style={{display:"flex",alignItems:"center",gap:6,minWidth:0}}>
     <span style={{color:"#987bb5",fontSize:10,fontWeight:800,whiteSpace:"nowrap"}}>소분류</span>
     <div className="macro-board-switch" style={{width:"auto",flex:1}} ref={boardMenuRef}>
    <button type="button" className="macro-board-switch-trigger" style={{position:"relative",display:"block",width:"100%",height:39,minWidth:0,border:0,background:"#f5f0f9",borderRadius:12,padding:"7px 30px",color:"#654785",fontSize:16,fontWeight:800,textAlign:"center",lineHeight:"25px"}} aria-expanded={boardsOpen} aria-label="소분류 선택 및 관리" onClick={()=>{setBoardsOpen(v=>!v);setBoardEditing(null);setBoardError("")}}>
     <span style={{display:"block",width:"100%",textAlign:"center",overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{activeBoard.name}</span><ChevronDown size={18} aria-hidden="true" style={{position:"absolute",right:10,top:"50%",transform:"translateY(-50%)",color:"#654785",pointerEvents:"none"}}/>
    </button>
    {boardsOpen&&<div className="macro-board-menu">
      {visibleBoards.map(b=><div key={b.id} className="macro-board-menu-row">
        <button type="button" className={boardId===b.id?"current":""} onClick={()=>selectBoard(b.id)}><span>{b.name}{!effectiveGroup(b)?" · 기존":""}</span>{boardId===b.id&&<Check size={16}/>}</button>
        <button type="button" aria-label={b.name+" 이름 수정"} title="이름 수정" onClick={()=>{setBoardEditing(b.id);setBoardDraft(b.name);setBoardError("")}}><Pencil size={15}/></button>
        {b.id!=="default"&&!b.virtual&&<button type="button" aria-label={b.name+" 삭제"} title="삭제" onClick={()=>deleteBoard(b.id)}><Trash2 size={15}/></button>}
      </div>)}
      {boardEditing!==null?<form className="macro-board-menu-form" onSubmit={saveBoard}>
       <input autoFocus maxLength={28} aria-label="계획 이름 수정" value={boardDraft} onChange={e=>{setBoardDraft(e.target.value);setBoardError("")}}/>
       <button type="submit" aria-label="저장"><Check size={17}/></button>
       <button type="button" aria-label="취소" onClick={()=>setBoardEditing(null)}><X size={17}/></button>
      </form>:<button type="button" className="macro-board-menu-add" onClick={()=>{setBoardEditing("");setBoardDraft("");setBoardError("")}}><Plus size={17}/> 소분류 추가</button>}
      {boardError&&<p className="macro-board-menu-error">{boardError}</p>}
     </div>}
     </div>
    </div>
   </div>
  </div>
  <div className="macro-board-body">
   <div className="macro-week-side">
    
    <div className="macro-week-grid">
     {Array.from({length:13},(_,row)=><div className="macro-week-row" key={row}>
      <span className="macro-row-date" title={dateString(weeks[row*4])}>{pad(weeks[row*4].getMonth()+1)}.{pad(weeks[row*4].getDate())}</span>
      {weeks.slice(row*4,row*4+4).map((d,col)=>{
       const i=row*4+col;
       const assigned=categories.find(c=>c.id===assignments[i]);
       const swatch=swatchOf(assigned?.family,assigned?.shade);
       return <button type="button" key={i} onClick={()=>clickCell(i)}
        onPointerDown={e=>startCellHold(e,i)}
        onPointerUp={cancelCellHold}
        onPointerLeave={cancelCellHold}
        onPointerCancel={cancelCellHold}
        onContextMenu={e=>e.preventDefault()}
        aria-label={`${i+1}주차 ${short(d)}부터 ${assigned?.name||"미배정"}`}
        aria-pressed={Boolean(assigned)}
        className={`macro-week-tile ${i===currentIndex?"is-current":""} ${assigned?"is-assigned":""}`}
        style={assigned?{backgroundColor:swatch,color:colorText(swatch)}:undefined}>
        {assigned?<span className="macro-week-name">{assigned.name}</span>:<span className="macro-week-placeholder">+</span>}
        {notes[i]&&<span className="macro-cell-note-dot" aria-hidden="true" style={{backgroundColor:assigned?(Number(assigned.shade??0)>=3?"#FFFFFF":paletteOf(assigned.family).colors[5]):"#523083"}}/>}
       </button>;
      })}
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
  <div className="macro-allocation-summary" aria-label="주차별 배분 요약">
   <div className="macro-allocation-total">배분 합계 <strong>{allocatedCount+"주"}</strong></div>
   <div className="macro-allocation-items">{allocationSummary.map(item=><div key={item.id} className="macro-allocation-item">
    <span className="macro-allocation-swatch" style={{backgroundColor:swatchOf(item.family,item.shade)}}/>
    <span className="macro-allocation-name">{item.name}</span>
    <strong>{item.count+"주"}</strong>
   </div>)}</div>
  </div>
  <div className="macro-board-footer"><span>{Object.keys(assignments).filter(k=>categories.some(c=>c.id===assignments[k])).length} / 52주 배정</span><span>{erase?"지울 주차를 눌러줘":chosen?`${chosen.name} 선택 중 · 주차를 눌러 배정`:"오른쪽에서 항목을 선택해 줘"}</span></div>
  {noteCell!==null&&<div className="macro-modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)setNoteCell(null)}}>
   <form className="macro-modal macro-cell-note-modal" onSubmit={saveCellNote} role="dialog" aria-modal="true" aria-label="칸 메모 편집">
    <div className="macro-modal-heading"><h3>주차 메모</h3><button type="button" aria-label="닫기" onClick={()=>setNoteCell(null)}><X size={21}/></button></div>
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
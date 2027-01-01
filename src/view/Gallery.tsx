import {t} from "../i18n";
import { useRef, useState } from "react";
import {FiGrid,FiPlus,FiTrash2,FiX} from "react-icons/fi";
import type {Graph} from "../model";

export const prefix="gameofgame.v3";
const presets=[
  {id:prefix+".physical",name:"终末地物理"},
  {id:prefix+".endfield",name:"终末地"},
  {id:prefix+".combat",name:"范围攻击与自伤"},
];
const custom=prefix+".graph.";
type Entry={id:string;name:string};

function displayName(item:Entry){
  return item.id.startsWith(custom) ? item.name : t(item.name);
}

/** Store names separately so graph edits can use the existing autosave format. */
function entries():Entry[]{
  const items:Entry[]=[];
  if(localStorage.getItem(prefix+".import")) items.push({id:prefix+".import",name:"导入的图"});
  for(let i=0;i<localStorage.length;i++){
    const id=localStorage.key(i);
    if(!id?.startsWith(custom) || !id.endsWith(".name"))continue;
    const graph=id.slice(0,-5);
    if(localStorage.getItem(graph))items.push({id:graph,name:localStorage.getItem(id)!});
  }
  return items.sort((a,b)=>a.name.localeCompare(b.name,"zh"));
}

/** Create the minimal runnable graph with one template and one input-free instance. */
function blank():Graph{
  return {version:3,permissions:"explicit",blocks:[],wires:[],
    layers:[{name:"模板 1",values:{},off:[],receiveOff:[]}],
    units:[{id:1,layer:"模板 1",team:1,position:0}]};
}

/** Protect presets at the command boundary as well as in the toolbar. */
export function Gallery({slot,open}:{slot:string;open:(id:string,g?:Graph)=>void}){
  const [items,setItems]=useState(entries);
  const [deleting,setDeleting]=useState(false);
  const [error,setError]=useState("");
  const dialog=useRef<HTMLDialogElement>(null);
  const input=useRef<HTMLInputElement>(null);
  const selected=items.find(item=>item.id===slot);
  const all=[...presets,...items];
  /** Ask for a name or confirm deletion of the selected custom entry. */
  function begin(remove:boolean){
    setError("");
    if(input.current)input.current.value="";
    setDeleting(remove);
    dialog.current?.showModal();
    if(!remove)requestAnimationFrame(()=>input.current?.focus());
  }
  /** Apply a confirmed change without touching any other graph or backup. */
  function commit(){
    try{
      if(deleting){
        if(!selected || presets.some(p=>p.id===slot))return;
        open(presets[0].id);
        localStorage.removeItem(selected.id);
        if(selected.id.startsWith(custom))localStorage.removeItem(selected.id+".name");
      }else{
        const name=input.current?.value.trim();
        if(!name || all.some(p=>p.name===name || displayName(p)===name))return setError(t("请填写不重复的图名"));
        const id=custom+crypto.randomUUID(),g=blank();
        localStorage.setItem(id+".name",name);
        localStorage.setItem(id,JSON.stringify(g));
        open(id,g);
      }
      setItems(entries());
      dialog.current?.close();
    }catch(err){setError(String(err));}
  }
  return <div className="panel gallery">
    <h3><FiGrid/>{t("图库")}
      <button className="tool" aria-label={t("新建图")} data-tip={t("新建图")} onClick={()=>begin(false)}><FiPlus/></button>
      <button className="tool" aria-label={t("删除图")} disabled={!selected} data-tip={selected?t("删除所选图"):undefined} onClick={()=>begin(true)}><FiTrash2/></button>
    </h3>
    <div className="list">{all.map(item=>
      <button key={item.id} className="row" aria-pressed={item.id===slot} onClick={()=>{if(item.id!==slot)open(item.id);}}>
        {displayName(item)}{presets.includes(item)&&<small>{t("预设")}</small>}
      </button>)}</div>
    <dialog ref={dialog} className="galleryDialog">
      <form onSubmit={ev=>{ev.preventDefault();commit();}}>
        <h3>{t(deleting?"删除图":"新建图")}<button type="button" className="tool" aria-label={t("关闭")} onClick={()=>dialog.current?.close()}><FiX/></button></h3>
        {deleting?<p>{t("确定删除「{0}」？",selected && displayName(selected))}{t("此操作无法撤销。")}</p>:
          <input ref={input} placeholder={t("图名")} maxLength={60} aria-label={t("图名")} required/>}
        {error&&<p role="alert">{error}</p>}
        <footer><button type="button" onClick={()=>dialog.current?.close()}>{t("取消")}</button>
          <button type="submit" className={deleting?"danger":"action"}>{t(deleting?"删除":"创建")}</button></footer>
      </form>
    </dialog>
  </div>;
}

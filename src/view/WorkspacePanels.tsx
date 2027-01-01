import {t} from "../i18n";
import { useRef, useState } from "react";
import { FiBox,FiGlobe,FiPlus,FiX,FiMap } from "react-icons/fi";
import { colors } from "../model";
import type { Engine } from "../runtime";
import { arts } from "../endfield";

export function navigateMenu(ev:React.KeyboardEvent<HTMLElement>){
  const buttons=Array.from(ev.currentTarget.querySelectorAll("button"));
  const index=buttons.indexOf(ev.target as HTMLButtonElement);
  let next:number;
  switch(ev.key){
    case "ArrowDown": next=index+1; break;
    case "ArrowUp": next=index-1; break;
    case "Home": next=0; break;
    case "End": next=buttons.length-1; break;
    default: return;
  }
  ev.preventDefault();
  buttons[(next+buttons.length)%buttons.length].focus();
}

const lines = [
  ["index","角色索引","指定读取或修改哪个实例的记录"],
  ["value","数值","计算时读取一个数值"],
  ["trigger","信号","到达时触发执行"],
  ["pulse","携值信号","触发执行，同时传递一个数值"],
  ["effect","作用量","对状态执行加、减、乘或赋值"],
] as const;

/** Use a native modal to trap focus and support Escape without canvas gestures. */
export function Legend(){
  const dialog=useRef<HTMLDialogElement>(null);
  return <>
    <button aria-label={t("端口与连线图例")} data-tip={t("端口与连线图例")} onClick={()=>dialog.current?.showModal()}><FiMap/></button>
    <dialog className="popupSurface keyDialog" ref={dialog} aria-labelledby="legendTitle"
      onClick={ev=>{if(ev.target===dialog.current)dialog.current.close();}}>
      <div>
        <h2 id="legendTitle">{t("端口与连线")}<button aria-label={t("关闭图例")} onClick={()=>dialog.current?.close()}><FiX/></button></h2>
        <h3>{t("端口")}</h3>
        <div className="portKey">
          {["输入 · 单一来源","输入 · 可多接","输出 · 可多接","空闲 · 分接"].map((text,i)=>
            <span key={text}><i className={"pinKey pin"+i}/>{t(text)}</span>)}
        </div>
        <p className="keyNote">{t("白色菱形每个角首次接线后固定为输入（空心）或输出（实心），断开全部连线后恢复空闲。分接之间按拖线方向传递。同组只能接一种线。数值和索引每个模板只接一个来源，信号、携值信号和作用量逐次转发。")}</p>
        <h3>{t("连线")}</h3>
        {lines.map(([kind,name,desc])=><div key={kind} className="lineKey">
          <svg width="72" height="16" viewBox="0 0 72 16" stroke={colors[kind]} aria-hidden="true">
            <path d="M2 8H64" strokeWidth="1.7" strokeDasharray={kind==="pulse"||kind==="trigger"?"6 4":undefined}/>
            <path d="M62 4L70 8L62 12Z" fill={colors[kind]}/>
          </svg>
          <b>{t(name)}</b><span>{t(desc)}</span>
        </div>)}
      </div>
    </dialog>
  </>;
}

/** Read status chips from per-instance dictionaries and timers, including stacked effects. */
function StatusChips({e,id}:{e:Engine;id:number}){
  const stacks=e.state.get("破防")?.get(id)??0;
  const count=e.state.get("层数")?.get(id)??0;
  const element=arts[(e.state.get("附着")?.get(id)??0)-1];
  const timers=e.g.blocks.filter(b=>b.k==="timer" && e.remaining(b.id,id)>0);
  if(!stacks && !count && !timers.length)return null;
  return <span className="statusChips">
    {stacks>0 && <span>{t("破防")} ×{stacks}</span>}
    {count>0 && element && <span>{t(element)} ×{count}</span>}
    {timers.map(b=><span key={b.id} data-tip={[t(b.label),"·",t("剩余"),e.remaining(b.id,id),t("帧")].join(" ")}>
      {t(b.label)} <b>{(Math.ceil(e.remaining(b.id,id)/3)/10).toFixed(1)}s</b>
    </span>)}
  </span>;
}

/** Render the roster and let the observer clear focus without changing simulation state. */
export function Roster({e,focus,select,spawn}:{e:Engine;focus:number|null;select:(id:number|null)=>void;spawn:(name:string)=>void}){
  const [open,setOpen]=useState(false);
  const menu=useRef<HTMLButtonElement>(null);
  const states=e.g.blocks.filter(n=>n.k==="state");
  const hp=states.find(n=>n.id==="hp"||n.id==="生命");
  const atk=states.find(n=>n.id==="atk"||n.id==="攻击力");
  return <div className="panel unitsPanel">
    <h3><FiBox/>{t("实例")}
      <button className="world" aria-pressed={focus===null} onClick={()=>select(null)}><FiGlobe/>{t("全局")}</button>
      <span className="spawn" onBlur={ev=>{if(!ev.currentTarget.contains(ev.relatedTarget))setOpen(false);}}
        onKeyDown={ev=>{if(ev.key==="Escape"){setOpen(false);menu.current?.focus();}}}>
        <button ref={menu} disabled={!e.g.layers.length} className="tool" aria-label={t("添加实例")} data-tip={open?undefined:t("添加实例")} aria-haspopup="menu" aria-expanded={open} onClick={()=>setOpen(!open)}><FiPlus/></button>
        {open && <span className="popupSurface popupMenu spawnList" role="menu" aria-label={t("添加实例")} onKeyDown={navigateMenu}>
          {e.g.layers.map((layer,i)=>
            <button key={layer.name} role="menuitem" tabIndex={-1} autoFocus={i===0}
              onClick={()=>{setOpen(false);menu.current?.focus();spawn(layer.name);}}>{t(layer.name)}</button>)}</span>}
      </span>
    </h3>
    <div className="unitGrid">{e.g.units.map(a=>{
      const life=hp?e.dictionary(hp.id).get(a.id)??0:0;
      const maximum=hp?e.param(hp,a.id):0;
      return <button key={a.id} className="unitCard" aria-pressed={focus===a.id} onClick={()=>select(a.id)}>
        <span className="unitName"><strong>{t(a.layer)}</strong><small>#{a.id}</small></span>
        {hp && <span className="healthTrack"><i style={{width:Math.min(100,Math.max(0,life/Math.max(1,maximum)*100))+"%"}}/></span>}
        {[hp,atk,...(!hp&&!atk?states.slice(0,2):[])].map(n=>n && <span className="unitStat" key={n.id}>
          {t(n.label)}<b>{+e.dictionary(n.id).get(a.id)!.toFixed(2)}</b></span>)}
        <StatusChips e={e} id={a.id}/>
      </button>;
    })}</div>
  </div>;
}

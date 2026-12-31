import { createContext, useContext, type ComponentProps } from "react";
import { mode } from "../model";
import { Handle as FlowHandle } from "@xyflow/react";

export const PortFocus = createContext<Record<string, number>>({});
export const Preview = createContext(false);

/** Keep library previews out of the graph's connection registry. */
export function Handle(props: ComponentProps<typeof FlowHandle>) {
  const preview = useContext(Preview);
  const focus = useContext(PortFocus);
  const multi=props.type==="source" || !["索引","值","范围","时长","左","右","条件"].includes(props.id??"");
  if (!preview) {
    const {title, ...rest} = props;
    const both=!!title && ["top","bottom","left","right"].includes(props.id??"");
    const direction = both?title!.slice(0,2):props.type === "target" ? "输入" : "输出";
    const opacity = focus[(props.type === "target" ? "input" : "output") + props.id!];
    const kind=props.type==="source"?mode(props.id??""):props.id==="索引"?"index":props.id==="修改"?"effect":multi?"trigger":"value";
    const label={trigger:"信号",pulse:"携值信号",value:"数值",effect:"作用量",index:"角色索引"}[kind];
    const hint = "端口\t" + direction + " · " + (both?title?.slice(2):title ?? props.id) + "\n类型\t" + (both?title?.slice(2):title==="携值输入"?"携值信号":label) + "\n连接\t" + (both && direction!=="输出" && ["数值","索引"].includes(title!.slice(2))?direction==="输入"?"单一来源":"单一来源 · 可多路输出":both || multi?"可多接":"单一来源") + (props.id === "写入" ? "\n读取\t优先数值线，否则取信号携值" : "") +
      (opacity === undefined ? "" : "\n视图\t" + (opacity === 1 ? "参与" : opacity === 0.35 ? "其他视图" : "未参与"));
    return <FlowHandle {...rest} id={props.type==="target"?"in:"+props.id:props.id} data-multi={multi} style={props.className === "hiddenHandle" ? props.style : {...props.style, opacity:"max(var(--port-min, 1), "+(opacity??1)+")"}} data-tip={hint} aria-label={hint} />;
  }
  if (props.className === "hiddenHandle") return null;
  return (
    <i
      className={"react-flow__handle react-flow__handle-" + props.position}
      data-multi={multi} style={props.style}
    />
  );
}

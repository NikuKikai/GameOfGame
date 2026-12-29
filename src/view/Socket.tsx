import { createContext, useContext, type ComponentProps } from "react";
import { Handle as FlowHandle } from "@xyflow/react";

export const Preview = createContext(false);

/** Keep library previews out of the graph's connection registry. */
export function Handle(props: ComponentProps<typeof FlowHandle>) {
  const preview = useContext(Preview);
  if (!preview) return <FlowHandle {...props} />;
  if (props.className === "hiddenHandle") return null;
  return (
    <i
      className={"react-flow__handle react-flow__handle-" + props.position}
      style={props.style}
    />
  );
}

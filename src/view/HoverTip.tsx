import { useEffect, useRef } from "react";

/** Share a single immediate tooltip without re-rendering the graph on pointer movement. */
export function HoverTip() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const tip = ref.current!;
    let owner: Element | null = null;
    let previous = "";
    let width = 0, height = 0;

    /** Clear stale hints while dragging, zooming or leaving the window. */
    function hide() {
      owner = null;
      tip.hidden = true;
    }

    /** Prefer the innermost port over its parent node and stay inside the viewport. */
    function show(event: PointerEvent) {
      if (event.pointerType === "touch") return hide();
      const next = event.buttons
        ? document.elementsFromPoint(event.clientX,event.clientY).find(el => el.matches(".react-flow__handle[data-tip]"))
          ?? document.querySelector(".react-flow__handle.connectingto[data-tip]")
        : event.target instanceof Element ? event.target.closest("[data-tip]") : null;
      const text = next?.getAttribute("data-tip");
      if (!text) return hide();
      if (owner !== next || previous !== text) {
        owner = next;
        previous = text;
        tip.replaceChildren();
        for (const line of text.split("\n")) {
          const row = document.createElement("div");
          const index = line.indexOf("\t");
          if (index >= 0) {
            const key = document.createElement("span");
            key.textContent = line.slice(0,index);
            row.append(key);
          }
          row.append(line.slice(index + 1));
          tip.append(row);
        }
        tip.hidden = false;
        width = tip.offsetWidth;
        height = tip.offsetHeight;
      }
      const x = Math.max(6, Math.min(event.clientX + 14, innerWidth - width - 6));
      const y = event.clientY + 20 + height < innerHeight - 6
        ? event.clientY + 20 : Math.max(6, event.clientY - height - 12);
      tip.style.transform = `translate(${x}px,${y}px)`;
    }

    document.addEventListener("pointerover", show, true);
    document.addEventListener("pointermove", show, true);
    document.addEventListener("pointerdown", hide, true);
    document.addEventListener("pointerup", hide, true);
    document.addEventListener("pointerleave", hide);
    document.addEventListener("wheel", hide, true);
    window.addEventListener("blur", hide);
    return () => {
      document.removeEventListener("pointerover", show, true);
      document.removeEventListener("pointermove", show, true);
      document.removeEventListener("pointerdown", hide, true);
      document.removeEventListener("pointerup", hide, true);
      document.removeEventListener("pointerleave", hide);
      document.removeEventListener("wheel", hide, true);
      window.removeEventListener("blur", hide);
    };
  }, []);
  return <div className="hoverTip" ref={ref} role="tooltip" hidden />;
}

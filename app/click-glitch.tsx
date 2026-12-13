"use client";
import { useEffect } from "react";

export default function ClickGlitch() {
  useEffect(() => {
    function trigger(event: PointerEvent | MouseEvent) {
      if (event.button !== 0 || (event.type === "click" && event.detail !== 0)) return;
      const control = event.target instanceof Element && event.target.closest<HTMLElement>("button:not(:disabled),a[href],[role=button],.play-math");
      if (!control || control.closest("[aria-disabled=true]")) return;
      const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches &&
        !document.querySelector(".play-math input:checked");
      const split = "4px 0 #ff198e, -4px 0 #00e9ff";
      const reverse = "-3px 1px #ff198e, 3px -1px #00e9ff";
      for (const a of control.getAnimations()) if (a.id === "ysl-click") a.cancel();
      control.animate(reduced ? [
        {boxShadow:split}, {boxShadow:"none"}
      ] : [
        {translate:"-3px 1px",boxShadow:split,textShadow:reverse},
        {translate:"4px 0",boxShadow:reverse,clipPath:"polygon(0 0,100% 0,100% 42%,93% 42%,93% 55%,100% 55%,100% 100%,0 100%)"},
        {translate:"-2px 0",textShadow:split,boxShadow:split,clipPath:"inset(0)"},
        {translate:"1px 1px",boxShadow:reverse},
        {translate:"0 0"}
      ], {id:"ysl-click", duration:reduced ? 160 : 260, easing:reduced ? "linear" : "steps(5,end)"});
    }
    document.addEventListener("pointerdown",trigger,true);
    document.addEventListener("click",trigger,true);
    return () => {
      document.removeEventListener("pointerdown",trigger,true);
      document.removeEventListener("click",trigger,true);
    };
  }, []);
  return null;
}

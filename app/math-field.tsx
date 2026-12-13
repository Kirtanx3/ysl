import type { CSSProperties } from "react";

const marks = ["∑","÷","∫","Δ","×","√","±","∞","∂","≠","π","∇","∏","≈","θ","λ","∝","−","+","∴","∅","⊕","√x","Δt","∫dx","x²","∑","÷","×","±","π","∞","≡","∂","∇","+"];
export default function MathField() {
  return <><label className="play-math"><input type="checkbox"/> Play FX</label><div aria-hidden="true" className="math-field">
    <style>{`.math-field {
  position:fixed; inset:0; overflow:hidden; pointer-events:none;
  user-select:none; z-index:0;
  background-image:radial-gradient(#1919de29 .85px,transparent 1px);
  background-size:24px 24px;
}
.desk-gate > section,.atlas > :not(.math-field) {position:relative; z-index:1}
.desk-gate > section {background:#fdfdfa;box-shadow:5px 5px #1717de,-3px -3px #00dada}
.atlas .math-field {opacity:.94; mask-image:linear-gradient(90deg,black, #000a 12%,#0009 40%,black 56%,#0008 80%,black)}
.math-field span {position:absolute; color:#1717de; opacity:.76; animation:math-drift var(--speed) ease-in-out var(--phase) infinite alternate}
.math-field span:nth-child(3n) {color:#008490;opacity:.84}
.math-field span:nth-child(5n) {color:#d0106d}
.math-field b {position:relative;display:block;font:600 1em/1 "Cambria Math",monospace;text-shadow:-1.5px 0 #00f5ff,1.5px 0 #ff2786}
.math-field b::after {content:attr(data-mark);position:absolute;inset:0;color:#ff0078;text-shadow:-6px 0 #00cede;clip-path:inset(40% 0 41%);animation:math-tear 3.4s steps(1) var(--phase) infinite}
@keyframes math-drift {
  from {transform:translate(-50%, -1vh)}
  50% {transform:translate(calc(-50% + var(--drift)), -5vh)}
  to {transform:translate(calc(-50% - var(--drift)), 4vh)}
}
@keyframes math-tear {
  0%,15%,100% {opacity:0}
  3% {opacity:1;transform:translateX(9px);clip-path:inset(15% 0 54%)}
  7% {transform:translateX(-7px);clip-path:inset(58% 0 20%)}
  12% {transform:translateX(4px);clip-path:inset(40% 0 41%)}
}
@media(max-width:600px){.math-field span:nth-child(3n){display:none}.math-field span{font-size:27px!important}}
.play-math {display:none}
@media(prefers-reduced-motion:reduce){
  .atlas .play-math,.desk-gate .play-math {display:flex;align-items:center;gap:8px;position:fixed;right:16px;bottom:16px;z-index:20;background:#1717de;color:white;font:700 13px monospace;padding:10px 16px;cursor:pointer;border-bottom:3px solid cyan}
  .play-math:not(:has(input:checked)) + .math-field span,.play-math:not(:has(input:checked)) + .math-field b::after{animation:none}
  .play-math:not(:has(input:checked)) + .math-field b::after{display:none}
}
`}</style>{marks.map((symbol,i) => <span key={i} style={{
      left: (4 + (i%6)*17 + ((i*13)%9)-4 + (i%6===0?3:0))+"%",
      top: (7 + Math.floor(i/6)*17 + (i*7)%11-5)+"%",
      fontSize: (i%4===0?"clamp(34px,4.3vw,74px)":(19+i*17%21)+"px"),
      "--phase": -(i*1.73)+"s", "--speed": (7+i%7)+"s",
      "--drift": (i%2?1:-1)*(12+i%23)+"px"
    } as CSSProperties}><b data-mark={symbol}>{symbol}</b></span>)}
  </div></>
}
